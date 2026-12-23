(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  // Mock mode is for local testing only and never runs on the deployed site.
  const MOCK = IS_LOCAL && params.has('mock');
  const SLOW_MS = (MOCK && Number(params.get('slow')) * 1000) || 2 * 60 * 1000;
  // Washington's data set has no address fields, so its adapter can't filter by city.
  const NO_CITY_STATES = new Set(['WA']);
  const usesCity = (code) => !NO_CITY_STATES.has(code);
  // Same characters the adapters accept, so a typo is caught here instead of becoming a failed lookup.
  const NAME_OK = /^[A-Za-z][A-Za-z' .-]*$/;
  const LICENSE_OK = /^[A-Za-z0-9][A-Za-z0-9 .-]*$/;
  const PENDING = new Set(['queued', 'searching']);
  const HISTORY_PAGE = 50;

  const $ = (sel) => document.querySelector(sel);
  const els = {
    boot: $('#boot'), bootText: $('#boot-text'), skip: $('.skip-link'),
    signinScreen: $('#signin-screen'), signinMain: $('#main-signin'), signinForm: $('#signin-form'),
    signinEmail: $('#signin-email'), signinPassword: $('#signin-password'), signinError: $('#signin-error'), signinSubmit: $('#signin-submit'),
    appScreen: $('#app-screen'), main: $('#main'), signout: $('#signout'),
    live: $('#live-indicator'), liveText: $('#live-text'),
    searchForm: $('#search-form'), fState: $('#f-state'), fFirst: $('#f-first'), fLast: $('#f-last'),
    fLicense: $('#f-license'), fCity: $('#f-city'), cityField: $('#city-field'), searchError: $('#search-error'), searchSubmit: $('#search-submit'),
    results: $('#results'), tiles: $('#tiles'),
    historyFilters: $('#history-filters'), hState: $('#h-state'), hStatus: $('#h-status'), history: $('#history-list'),
    states: $('#states-list'), announcer: $('#announcer')
  };

  const state = {
    db: null,
    user: null,
    view: 'search',
    states: [],
    statesByCode: new Map(),
    session: [],            // lookups started on this page, newest first
    licenses: new Map(),    // lookup id -> license rows
    licenseErrors: new Set(),
    history: [],
    historyLoaded: false,
    historyHasMore: false,
    historyError: false,
    expanded: new Set(),
    stats: null,
    statsError: false,
    unsubscribe: null,
    liveStatus: 'connecting',
    pollTimer: null,
    tickTimer: null,
    slowShown: new Set()
  };

  /* ---------- helpers ---------- */

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clean = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');
  const safeUrl = (u) => {
    try { const url = new URL(u); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null; } catch { return null; }
  };
  const announce = (msg) => { els.announcer.textContent = ''; setTimeout(() => { els.announcer.textContent = msg; }, 50); };

  const fmtDate = (d) => {
    if (!d) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
    if (!m) return esc(d);
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  };
  const fmtWhen = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (sameDay) return `Today, ${time}`;
    return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' })}, ${time}`;
  };
  const fmtDuration = (ms) => {
    if (ms == null || !isFinite(ms)) return '';
    if (ms < 1000) return 'Under 1 s';
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s} s`;
    return `${Math.floor(s / 60)} min ${s % 60} s`;
  };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const stateName = (code) => state.statesByCode.get(code)?.name || code;

  const querySummary = (l) => {
    if (l.license_number) return `License ${l.license_number}`;
    const name = [l.first_name, l.last_name].filter(Boolean).join(' ');
    return l.city ? `${name}, ${l.city}` : name;
  };

  const lookupStatus = {
    queued: { label: 'Queued', cls: 'muted' },
    searching: { label: 'Searching', cls: 'info' },
    complete: { label: 'Found', cls: 'good' },
    no_match: { label: 'No match', cls: 'muted' },
    error: { label: 'Error', cls: 'critical' }
  };
  const licenseStatusCls = { Active: 'good', Expired: 'muted', Inactive: 'muted', Suspended: 'critical', Revoked: 'critical', Probation: 'warn', Other: 'muted' };
  const methodLabel = { open_data: 'Open data', api: 'Official API', search_page: 'Search page' };

  const isSlow = (l) => PENDING.has(l.status) && Date.now() - new Date(l.created_at).getTime() > SLOW_MS;

  /* ---------- data backend (Supabase) ---------- */

  function supabaseBackend(cfg) {
    const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    const must = ({ data, error }) => { if (error) throw error; return data; };
    const LOOKUP_COLS = 'id, created_at, state, first_name, last_name, license_number, city, status, result_count, error_message, started_at, finished_at, duration_ms';
    return {
      async getUser() { const { data } = await client.auth.getSession(); return data.session?.user || null; },
      onAuth(cb) { client.auth.onAuthStateChange((_event, session) => cb(session?.user || null)); },
      async signIn(email, password) {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return data.user;
      },
      async signOut() { await client.auth.signOut(); },
      async listStates() { return must(await client.from('states').select('*').order('name')); },
      async listLookups({ offset = 0, limit = HISTORY_PAGE, stateCode, status } = {}) {
        let q = client.from('lookups').select(LOOKUP_COLS).order('created_at', { ascending: false }).range(offset, offset + limit - 1);
        if (stateCode) q = q.eq('state', stateCode);
        if (status) q = q.eq('status', status);
        return must(await q);
      },
      async lookupsSince(iso) {
        return must(await client.from('lookups').select('status, result_count, duration_ms, created_at').gte('created_at', iso).limit(5000));
      },
      async getLookups(ids) { return must(await client.from('lookups').select(LOOKUP_COLS).in('id', ids)); },
      async getLicenses(lookupId) {
        return must(await client.from('licenses').select('*').eq('lookup_id', lookupId).order('result_rank', { ascending: true, nullsFirst: false }).order('status').order('last_name'));
      },
      async insertLookup(row) { return must(await client.from('lookups').insert(row).select(LOOKUP_COLS).single()); },
      subscribe({ onLookup, onLicense, onStatus }) {
        const channel = client.channel('license-lookup-feed')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'lookups' }, (p) => { if (p.new && p.new.id) onLookup(p.new); })
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'licenses' }, (p) => { if (p.new) onLicense(p.new); })
          .subscribe((status) => onStatus(status));
        return () => { client.removeChannel(channel); };
      }
    };
  }

  /* ---------- boot ---------- */

  async function boot() {
    try {
      if (MOCK) {
        await loadScript('mock.js');
        state.db = window.LicenseLookupMock.createBackend(params);
      } else {
        if (!window.supabase || !window.LICENSE_LOOKUP_CONFIG) throw new Error('library');
        state.db = supabaseBackend(window.LICENSE_LOOKUP_CONFIG);
      }
    } catch {
      els.bootText.textContent = "The dashboard couldn't load. Check your connection and refresh the page.";
      return;
    }
    // Deferred so no Supabase call runs inside the auth callback (Supabase's own advice, avoids a lock-up).
    state.db.onAuth((user) => setTimeout(() => {
      if (user && !state.user) enterApp(user);
      else if (!user && state.user) leaveApp();
    }, 0));
    let user = null;
    try { user = await state.db.getUser(); } catch { user = null; }
    if (state.user) return;
    if (user) enterApp(user); else showSignin();
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  /* ---------- sign in ---------- */

  function showSignin(message) {
    els.boot.hidden = true;
    els.appScreen.hidden = true;
    els.signinScreen.hidden = false;
    els.skip.setAttribute('href', '#main-signin');
    document.title = 'Sign in | License Lookup';
    els.signinError.textContent = message || '';
    els.signinPassword.value = '';
    els.signinSubmit.disabled = false;
    els.signinSubmit.textContent = 'Sign in';
  }

  els.signinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = els.signinEmail.value.trim();
    const password = els.signinPassword.value;
    els.signinEmail.removeAttribute('aria-invalid');
    els.signinPassword.removeAttribute('aria-invalid');
    if (!email || !password) {
      els.signinError.textContent = 'Enter your email and password.';
      const first = !email ? els.signinEmail : els.signinPassword;
      first.setAttribute('aria-invalid', 'true');
      first.focus();
      return;
    }
    els.signinSubmit.disabled = true;
    els.signinSubmit.textContent = 'Signing in...';
    els.signinError.textContent = '';
    try {
      const user = await state.db.signIn(email, password);
      if (!state.user) enterApp(user);
    } catch (err) {
      const msg = String(err?.message || '');
      els.signinError.textContent = /invalid login|invalid credentials|incorrect/i.test(msg)
        ? 'That email and password don\'t match an account.'
        : /network|fetch/i.test(msg) ? 'Couldn\'t reach the server. Check your connection and try again.'
        : 'Sign in didn\'t work. Try again in a moment.';
      els.signinSubmit.disabled = false;
      els.signinSubmit.textContent = 'Sign in';
      els.signinPassword.focus();
    }
  });

  els.signout.addEventListener('click', async () => {
    els.signout.disabled = true;
    try { await state.db.signOut(); } finally {
      els.signout.disabled = false;
      if (state.user) leaveApp();
    }
  });

  /* ---------- enter / leave the app ---------- */

  async function enterApp(user) {
    state.user = user;
    els.boot.hidden = true;
    els.signinScreen.hidden = true;
    els.appScreen.hidden = false;
    els.skip.setAttribute('href', '#main');
    els.signinPassword.value = '';
    route(false);
    renderResults();
    renderTiles();
    startRealtime();
    state.tickTimer = setInterval(tick, 5000);
    await loadStates();
    loadStats();
    if (state.view === 'history') loadHistory(true);
  }

  function leaveApp() {
    if (state.unsubscribe) { state.unsubscribe(); state.unsubscribe = null; }
    clearInterval(state.pollTimer); clearInterval(state.tickTimer);
    state.pollTimer = state.tickTimer = null;
    Object.assign(state, {
      user: null, states: [], statesByCode: new Map(), session: [], licenses: new Map(), licenseErrors: new Set(),
      history: [], historyLoaded: false, historyHasMore: false, historyError: false, expanded: new Set(),
      stats: null, statsError: false, slowShown: new Set()
    });
    els.results.innerHTML = ''; els.tiles.innerHTML = ''; els.history.innerHTML = ''; els.states.innerHTML = '';
    closeCrm();
    els.searchForm.reset();
    showSignin();
    els.signinEmail.focus();
  }

  /* ---------- routing ---------- */

  const VIEWS = ['search', 'history', 'states'];
  const TITLES = { search: 'Search', history: 'History', states: 'States' };

  function route(moveFocus = true) {
    if (!state.user) return;
    const v = location.hash.replace('#', '');
    state.view = VIEWS.includes(v) ? v : 'search';
    document.querySelectorAll('.view').forEach((sec) => { sec.hidden = sec.dataset.view !== state.view; });
    document.querySelectorAll('.tabs__link').forEach((a) => {
      if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${TITLES[state.view]} | License Lookup`;
    if (moveFocus) {
      if (els.main.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
      els.main.focus({ preventScroll: true });
    }
    if (state.view === 'history' && !state.historyLoaded && state.states.length) loadHistory(true);
    if (state.view === 'states') renderStates();
  }
  window.addEventListener('hashchange', () => route(true));

  /* ---------- states ---------- */

  async function loadStates() {
    try {
      state.states = await state.db.listStates();
      state.statesByCode = new Map(state.states.map((s) => [s.code, s]));
    } catch {
      state.states = [];
      els.fState.innerHTML = '<option value="">States did not load</option>';
      els.states.innerHTML = notice("The state list didn't load. Refresh the page to try again.");
      return;
    }
    const live = state.states.filter((s) => s.live);
    els.fState.innerHTML = live.length
      ? '<option value="">Choose a state</option>' + live.map((s) => `<option value="${esc(s.code)}">${esc(s.name)}</option>`).join('')
      : '<option value="">No states are live yet</option>';
    els.hState.innerHTML = '<option value="">All states</option>' + state.states.map((s) => `<option value="${esc(s.code)}">${esc(s.name)}</option>`).join('');
    updateCityField();
    renderStates();
    renderResults();
  }

  function renderStates() {
    if (!state.states.length) return;
    els.states.innerHTML = `<div class="states">${state.states.map((s) => {
      const home = safeUrl(s.source_home_url);
      const source = home ? `<a href="${esc(home)}" rel="noopener noreferrer" target="_blank">${esc(s.source_label || home)}<span class="visually-hidden"> (opens in a new tab)</span></a>` : esc(s.source_label || '');
      return `<article class="state">
        <div class="state__head">
          <h2 class="state__name">${esc(s.name)} <span class="state__code">${esc(s.code)}</span></h2>
          ${s.live ? '<span class="status status--good">Live</span>' : '<span class="status status--muted">Not live yet</span>'}
        </div>
        <dl>
          <dt>Source</dt><dd>${source || '<span class="muted">Not listed</span>'}</dd>
          <dt>Method</dt><dd>${esc(methodLabel[s.source_method] || s.source_method || '')}</dd>
          <dt>Fields</dt><dd>${esc(s.fields_available || '')}</dd>
          ${s.notes ? `<dt>Notes</dt><dd>${esc(s.notes)}</dd>` : ''}
          ${s.attribution ? `<dt>Attribution</dt><dd>${esc(s.attribution)}</dd>` : ''}
        </dl>
      </article>`;
    }).join('')}</div>`;
  }

  function updateCityField() {
    const code = els.fState.value;
    const show = !code || usesCity(code);
    els.cityField.hidden = !show;
    if (!show) els.fCity.value = '';
  }
  els.fState.addEventListener('change', updateCityField);

  /* ---------- search ---------- */

  els.searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearSearchErrors();
    const row = {
      state: els.fState.value,
      first_name: clean(els.fFirst.value) || null,
      last_name: clean(els.fLast.value) || null,
      license_number: clean(els.fLicense.value) || null,
      city: usesCity(els.fState.value) ? (clean(els.fCity.value) || null) : null
    };
    if (!row.state) {
      els.searchError.textContent = 'Choose a state.';
      els.fState.setAttribute('aria-invalid', 'true');
      els.fState.focus();
      return;
    }
    if (!row.last_name && !row.license_number) {
      els.searchError.textContent = 'Enter a last name or a license number.';
      els.fLast.setAttribute('aria-invalid', 'true');
      els.fLicense.setAttribute('aria-invalid', 'true');
      els.fLast.focus();
      return;
    }
    const badName = [['first_name', els.fFirst], ['last_name', els.fLast], ['city', els.fCity]].find(([k]) => row[k] && !NAME_OK.test(row[k]));
    if (badName) {
      els.searchError.textContent = 'Names and city can use only letters, spaces, apostrophes, periods and hyphens.';
      badName[1].setAttribute('aria-invalid', 'true');
      badName[1].focus();
      return;
    }
    if (row.license_number && !LICENSE_OK.test(row.license_number)) {
      els.searchError.textContent = 'License numbers can use only letters, numbers, periods and hyphens.';
      els.fLicense.setAttribute('aria-invalid', 'true');
      els.fLicense.focus();
      return;
    }
    // The state sources are paced per lookup, so only one search per state runs at a time.
    const running = state.session.find((l) => l.state === row.state && PENDING.has(l.status) && !isSlow(l));
    if (running) {
      els.searchError.textContent = `A ${stateName(row.state)} search is still running. Wait for it to finish, then search again.`;
      els.fState.focus();
      return;
    }
    await startLookup(row, els.searchSubmit);
  });

  function clearSearchErrors() {
    els.searchError.textContent = '';
    [els.fState, els.fFirst, els.fLast, els.fLicense, els.fCity].forEach((el) => el.removeAttribute('aria-invalid'));
  }
  [els.fFirst, els.fLast, els.fLicense, els.fCity, els.fState].forEach((el) => el.addEventListener('input', () => { if (els.searchError.textContent) clearSearchErrors(); }));

  async function startLookup(row, button) {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Starting...';
    try {
      const lookup = await state.db.insertLookup(row);
      upsertSession(lookup);
      upsertHistory(lookup);
      renderResults();
      renderHistory();
      announce(`Search started: ${querySummary(lookup)} in ${stateName(lookup.state)}.`);
      ensurePolling();
    } catch {
      els.searchError.textContent = "The search couldn't start. Check your connection and try again.";
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  function upsertSession(l) {
    const i = state.session.findIndex((x) => x.id === l.id);
    if (i >= 0) state.session[i] = { ...state.session[i], ...l };
    else state.session.unshift(l);
  }

  async function fetchLicenses(id) {
    try {
      const rows = await state.db.getLicenses(id);
      state.licenses.set(id, sortLicenses(rows));
      state.licenseErrors.delete(id);
    } catch {
      state.licenseErrors.add(id);
    }
  }

  // The adapter's own order comes first (result_rank 1 = first in its list; search-page adapters put their
  // detailed records there). Rows saved before result_rank existed fall back to active first, then last name.
  const rankOf = (r) => (Number.isFinite(r.result_rank) ? r.result_rank : Infinity);
  const sortLicenses = (rows) => [...rows].sort((a, b) =>
    (rankOf(a) - rankOf(b) || 0) ||
    (a.status === 'Active' ? 0 : 1) - (b.status === 'Active' ? 0 : 1) || String(a.last_name || '').localeCompare(String(b.last_name || '')));

  function renderResults() {
    if (!state.session.length) {
      els.results.innerHTML = '<p class="empty">Results show here. Start with a state and a last name or license number.</p>';
      return;
    }
    els.results.innerHTML = state.session.map((l) => lookupBlock(l)).join('');
  }

  function lookupBlock(l) {
    const st = lookupStatus[l.status] || { label: l.status, cls: 'muted' };
    const slow = isSlow(l);
    const where = esc(stateName(l.state));
    let body = '';
    if (PENDING.has(l.status)) {
      body = slow
        ? `<p class="lookup__msg"><strong>Taking longer than expected.</strong> The state source may be slow or busy. You can wait, or start the same search again.</p>
           <div class="lookup__actions"><button class="cta cta--quiet" type="button" data-retry="${esc(l.id)}">Retry this search</button></div>`
        : `<p class="lookup__msg"><span class="spinner" aria-hidden="true"></span> ${l.status === 'queued' ? 'Waiting to start...' : `Searching ${where}...`}</p>`;
    } else if (l.status === 'no_match') {
      body = `<p class="lookup__msg"><strong>No license found.</strong> ${where} has no physician license matching this search. Check the spelling, try fewer letters of the first name, or search by license number.</p>`;
    } else if (l.status === 'error') {
      body = `<p class="lookup__msg"><strong>This search didn't finish.</strong> ${l.error_message ? esc(l.error_message) : 'The state source could not be reached. Try again in a few minutes.'}</p>
        <div class="lookup__actions"><button class="cta cta--quiet" type="button" data-retry="${esc(l.id)}">Retry this search</button></div>`;
    } else if (l.status === 'complete') {
      body = licenseArea(l);
    }
    const meta = [fmtWhen(l.created_at), l.duration_ms != null && !PENDING.has(l.status) ? fmtDuration(l.duration_ms) : '']
      .filter(Boolean).join(' · ');
    return `<article class="lookup" aria-label="${esc(querySummary(l))} in ${where}">
      <div class="lookup__head">
        <h3 class="lookup__query">${esc(querySummary(l))} <span class="muted">in ${where}</span></h3>
        <span class="status status--${slow ? 'warn' : st.cls}">${slow ? 'Slow' : l.status === 'complete' && l.result_count != null ? `${esc(l.result_count)} found` : esc(st.label)}</span>
      </div>
      <p class="lookup__detail">${esc(meta)}</p>
      ${body}
    </article>`;
  }

  function licenseArea(l) {
    if (state.licenseErrors.has(l.id)) {
      return `<p class="lookup__msg"><strong>The records didn't load.</strong></p>
        <div class="lookup__actions"><button class="text-btn" type="button" data-reload="${esc(l.id)}">Load the records again</button></div>`;
    }
    const rows = state.licenses.get(l.id);
    if (!rows) return '<p class="lookup__msg"><span class="spinner" aria-hidden="true"></span> Loading records...</p>';
    if (!rows.length) return '<p class="lookup__msg muted">The search finished but no records were saved.</p>';
    const capped = rows.length >= 25
      ? '<p class="lookup__msg muted">Showing the first 25 matches, active licenses first. Add a first name or city to narrow the search.</p>' : '';
    const topOnly = rows.length > 5 && detailPagesLimited(l.state)
      ? '<p class="lookup__msg muted">Full details load for the top 5 results. Open the state record for the rest.</p>' : '';
    return capped + licenseTable(rows) + topOnly;
  }

  const LINK_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M8 4H4v12h12v-4M11 3h6v6M17 3L9 11" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

  function licenseTable(rows) {
    return `<div class="table-wrap"><table class="table table--stack">
      <thead><tr>
        <th scope="col">Name</th><th scope="col">State</th><th scope="col">License</th><th scope="col">Type</th>
        <th scope="col">Status</th><th scope="col">Issued</th><th scope="col">Expires</th><th scope="col">Discipline</th>
        <th scope="col"><span class="visually-hidden">Source</span></th>
      </tr></thead>
      <tbody>${rows.map(licenseRow).join('')}</tbody>
    </table></div>`;
  }

  // Search-page adapters open at most 5 detail pages, so a blank date or discipline on the other records
  // means "not fetched", not "not published". Kentucky's one results page already carries every detail.
  const FULL_DETAIL_ADAPTERS = new Set(['ky']);
  function detailPagesLimited(code) {
    const st = state.statesByCode.get(code);
    return !!st && st.source_method === 'search_page' && !FULL_DETAIL_ADAPTERS.has(st.adapter);
  }

  function licenseRow(r) {
    const missing = detailPagesLimited(r.state) ? '<span class="muted">See state record</span>' : '<span class="muted">Not published</span>';
    const name = r.full_name || [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ');
    const place = [r.city, r.addr_state].filter(Boolean).join(', ');
    const type = [r.license_type || r.profession, r.degree].filter(Boolean).join(' · ');
    const cls = licenseStatusCls[r.status] || 'muted';
    const statusTitle = r.status_raw && r.status_raw !== r.status ? ` title="${esc(r.status_raw)}"` : '';
    const disc = r.discipline === 'yes'
      ? `<span class="status status--critical">Yes</span>${r.discipline_note ? `<span class="sub">${esc(r.discipline_note)}</span>` : ''}`
      : r.discipline === 'no' ? 'No' : missing;
    const url = safeUrl(r.source_url);
    const link = url ? `<a class="icon-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Check ${esc(name)} on the state board site (opens in a new tab)">${LINK_ICON}</a>` : '';
    return `<tr>
      <td class="cell-name" data-label="Name"><span class="name">${esc(name)}</span>${place ? `<span class="sub">${esc(place)}</span>` : ''}<button class="mini-btn" type="button" data-crm="${esc(r.id)}" aria-label="Send ${esc(name)} to HubSpot (preview)">Send to HubSpot</button></td>
      <td class="nowrap" data-label="State">${esc(r.state)}</td>
      <td class="num nowrap" data-label="License">${esc(r.license_number)}</td>
      <td data-label="Type">${esc(type)}</td>
      <td data-label="Status"><span class="status status--${cls}"${statusTitle}>${esc(r.status || 'Other')}</span>${r.status_raw && r.status_raw.toLowerCase() !== String(r.status).toLowerCase() ? `<span class="sub">${esc(r.status_raw)}</span>` : ''}</td>
      <td class="nowrap" data-label="Issued">${fmtDate(r.issue_date) || missing}</td>
      <td class="nowrap" data-label="Expires">${fmtDate(r.expiration_date) || missing}</td>
      <td data-label="Discipline">${disc}</td>
      <td class="cell-link">${link}</td>
    </tr>`;
  }

  // Retry and reload buttons inside results and history
  document.addEventListener('click', async (e) => {
    const retry = e.target.closest('[data-retry]');
    if (retry) {
      const id = retry.dataset.retry;
      const src = state.session.find((x) => x.id === id) || state.history.find((x) => x.id === id);
      if (!src) return;
      const row = { state: src.state, first_name: src.first_name, last_name: src.last_name, license_number: src.license_number, city: src.city };
      await startLookup(row, retry);
      if (state.view !== 'search') location.hash = '#search';
      return;
    }
    const reload = e.target.closest('[data-reload]');
    if (reload) {
      const id = reload.dataset.reload;
      state.licenseErrors.delete(id);
      state.licenses.delete(id);
      renderResults(); renderHistory();
      await fetchLicenses(id);
      renderResults(); renderHistory();
    }
  });

  /* ---------- live updates ---------- */

  function startRealtime() {
    setLive('connecting');
    try {
      state.unsubscribe = state.db.subscribe({
        onLookup: handleLookupChange,
        onLicense: (lic) => {
          // Rows arrive one by one; the full set is fetched once the lookup is marked complete.
          if (state.licenses.has(lic.lookup_id)) {
            const rows = state.licenses.get(lic.lookup_id);
            if (!rows.some((r) => r.id === lic.id)) state.licenses.set(lic.lookup_id, sortLicenses([...rows, lic]));
          }
        },
        onStatus: (status) => {
          if (status === 'SUBSCRIBED') setLive('live');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setLive('offline');
        }
      });
    } catch {
      setLive('offline');
    }
  }

  function setLive(s) {
    state.liveStatus = s;
    els.live.dataset.state = s;
    els.liveText.textContent = s === 'live' ? 'Live updates on' : s === 'offline' ? 'Live updates off, checking every 10 s' : 'Connecting';
    ensurePolling();
  }

  async function handleLookupChange(l) {
    const prev = state.session.find((x) => x.id === l.id) || state.history.find((x) => x.id === l.id);
    const wasPending = !prev || PENDING.has(prev.status);
    const mine = state.session.some((x) => x.id === l.id);
    if (mine) upsertSession(l);
    upsertHistory(l);
    if (l.status === 'complete' && (mine || state.expanded.has(l.id))) await fetchLicenses(l.id);
    renderResults();
    renderHistory();
    if (mine && wasPending && !PENDING.has(l.status)) {
      const where = stateName(l.state);
      announce(l.status === 'complete' ? `${plural(l.result_count ?? 0, 'record')} found for ${querySummary(l)} in ${where}.`
        : l.status === 'no_match' ? `No license found for ${querySummary(l)} in ${where}.`
        : `The search for ${querySummary(l)} in ${where} didn't finish.`);
      loadStats();
    }
    if (!prev) loadStats();
  }

  // Backup: if Realtime isn't connected, check pending lookups every 10 seconds.
  function ensurePolling() {
    const pending = state.session.filter((l) => PENDING.has(l.status));
    const need = state.user && state.liveStatus !== 'live' && pending.length > 0;
    if (need && !state.pollTimer) state.pollTimer = setInterval(poll, 10000);
    if (!need && state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  }

  async function poll() {
    const ids = state.session.filter((l) => PENDING.has(l.status)).map((l) => l.id);
    if (!ids.length) { ensurePolling(); return; }
    try {
      const rows = await state.db.getLookups(ids);
      for (const r of rows) {
        const cur = state.session.find((x) => x.id === r.id);
        if (cur && (cur.status !== r.status || cur.result_count !== r.result_count)) await handleLookupChange(r);
      }
    } catch { /* try again on the next tick */ }
    ensurePolling();
  }

  // Re-render when a pending lookup crosses the "taking longer" line.
  function tick() {
    let changed = false;
    for (const l of [...state.session, ...state.history]) {
      const slow = isSlow(l);
      if (slow !== state.slowShown.has(l.id)) { changed = true; if (slow) state.slowShown.add(l.id); else state.slowShown.delete(l.id); }
    }
    if (changed) { renderResults(); renderHistory(); }
    ensurePolling();
  }

  /* ---------- summary tiles ---------- */

  async function loadStats() {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    try {
      const rows = await state.db.lookupsSince(since);
      const done = rows.filter((r) => r.duration_ms != null && !PENDING.has(r.status));
      state.stats = {
        lookups: rows.length,
        found: rows.reduce((n, r) => n + (r.status === 'complete' ? (r.result_count || 0) : 0), 0),
        avg: done.length ? done.reduce((n, r) => n + r.duration_ms, 0) / done.length : null
      };
      state.statsError = false;
    } catch {
      state.statsError = true;
    }
    renderTiles();
  }

  function renderTiles() {
    if (state.statsError) { els.tiles.innerHTML = '<p class="empty">The summary didn\'t load.</p>'; return; }
    const s = state.stats;
    const tile = (num, label) => `<div class="tile"><span class="tile__num">${esc(num)}</span><span class="tile__label">${esc(label)}</span></div>`;
    els.tiles.innerHTML = [
      tile(s ? s.lookups : '·', 'Lookups'),
      tile(s ? s.found : '·', 'Records found'),
      tile(s ? (s.avg == null ? 'None yet' : fmtDuration(s.avg)) : '·', 'Average time')
    ].join('');
  }

  /* ---------- history ---------- */

  async function loadHistory(reset) {
    if (reset) { state.history = []; state.historyHasMore = false; }
    state.historyError = false;
    if (reset) els.history.innerHTML = '<p class="empty"><span class="spinner" aria-hidden="true"></span> Loading history...</p>';
    try {
      const rows = await state.db.listLookups({ offset: state.history.length, stateCode: els.hState.value || null, status: els.hStatus.value || null });
      state.history = state.history.concat(rows.filter((r) => !state.history.some((h) => h.id === r.id)));
      state.historyHasMore = rows.length === HISTORY_PAGE;
      state.historyLoaded = true;
    } catch {
      state.historyError = true;
    }
    renderHistory();
  }

  function matchesFilters(l) {
    return (!els.hState.value || l.state === els.hState.value) && (!els.hStatus.value || l.status === els.hStatus.value);
  }

  function upsertHistory(l) {
    if (!state.historyLoaded) return;
    const i = state.history.findIndex((x) => x.id === l.id);
    if (i >= 0) {
      state.history[i] = { ...state.history[i], ...l };
      if (!matchesFilters(state.history[i])) state.history.splice(i, 1);
    } else if (matchesFilters(l)) {
      state.history.unshift(l);
      state.history.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
  }

  function renderHistory() {
    if (!state.historyLoaded && !state.historyError) return;
    if (state.historyError && !state.history.length) {
      els.history.innerHTML = notice("History didn't load. Check your connection.", '<button class="text-btn" type="button" id="history-retry">Try again</button>');
      return;
    }
    if (!state.history.length) {
      const filtered = els.hState.value || els.hStatus.value;
      els.history.innerHTML = `<p class="empty">${filtered ? 'No lookups match these filters.' : 'No lookups yet. Run a search and it will show here.'}</p>`;
      return;
    }
    const rows = state.history.map((l) => {
      const st = lookupStatus[l.status] || { label: l.status, cls: 'muted' };
      const slow = isSlow(l);
      const open = state.expanded.has(l.id);
      const detailId = `hd-${l.id}`;
      const count = l.status === 'complete' ? (l.result_count ?? 0) : (l.status === 'no_match' ? 0 : '');
      let row = `<tr class="hist__row">
        <td class="c-q"><button class="hist__toggle" type="button" aria-expanded="${open}" aria-controls="${esc(detailId)}" data-toggle="${esc(l.id)}">
          <span class="hist__caret" aria-hidden="true">&gt;</span><span class="hist__q">${esc(querySummary(l))}</span></button></td>
        <td class="c-state">${esc(stateName(l.state))}</td>
        <td class="c-status"><span class="status status--${slow ? 'warn' : st.cls}">${slow ? 'Slow' : esc(st.label)}</span></td>
        <td class="c-count num">${count === '' ? '' : `${esc(count)}<span class="hist__unit"> ${count === 1 ? 'record' : 'records'}</span>`}</td>
        <td class="c-time">${!PENDING.has(l.status) && l.duration_ms != null ? esc(fmtDuration(l.duration_ms)) : ''}</td>
        <td class="c-when">${esc(fmtWhen(l.created_at))}</td>
      </tr>`;
      if (open) row += `<tr class="hist__detail" id="${esc(detailId)}"><td colspan="6">${historyDetail(l)}</td></tr>`;
      return row;
    }).join('');
    els.history.innerHTML = `<div class="table-wrap"><table class="hist">
      <thead><tr><th scope="col">Search</th><th scope="col">State</th><th scope="col">Status</th><th scope="col">Records</th><th scope="col">Time</th><th scope="col">When</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
      ${state.historyHasMore ? '<div class="hist__more"><button class="cta cta--quiet" type="button" id="history-more">Show more</button></div>' : ''}
      ${state.historyError ? notice("More history didn't load. Try again.") : ''}`;
  }

  function historyDetail(l) {
    if (PENDING.has(l.status)) return isSlow(l)
      ? `<p class="lookup__msg"><strong>Taking longer than expected.</strong></p><div class="lookup__actions"><button class="cta cta--quiet" type="button" data-retry="${esc(l.id)}">Retry this search</button></div>`
      : '<p class="lookup__msg"><span class="spinner" aria-hidden="true"></span> Still searching...</p>';
    if (l.status === 'no_match') return '<p class="lookup__msg">No license matched this search.</p>';
    if (l.status === 'error') return `<p class="lookup__msg"><strong>This search didn't finish.</strong> ${esc(l.error_message || '')}</p><div class="lookup__actions"><button class="cta cta--quiet" type="button" data-retry="${esc(l.id)}">Retry this search</button></div>`;
    return licenseArea(l);
  }

  els.history.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) {
      const id = t.dataset.toggle;
      if (state.expanded.has(id)) state.expanded.delete(id); else state.expanded.add(id);
      renderHistory();
      document.querySelector(`[data-toggle="${CSS.escape(id)}"]`)?.focus();
      const l = state.history.find((x) => x.id === id);
      if (state.expanded.has(id) && l?.status === 'complete' && !state.licenses.has(id)) {
        await fetchLicenses(id);
        renderHistory();
        document.querySelector(`[data-toggle="${CSS.escape(id)}"]`)?.focus();
      }
      return;
    }
    if (e.target.id === 'history-more') loadHistory(false);
    if (e.target.id === 'history-retry') loadHistory(true);
  });

  els.historyFilters.addEventListener('change', () => { state.expanded.clear(); loadHistory(true); });
  els.historyFilters.addEventListener('submit', (e) => e.preventDefault());

  /* ---------- Send to HubSpot (visual preview only: no network calls, nothing saved) ---------- */

  const crm = { dialog: $('#crm-dialog'), panel: $('#crm-panel'), body: $('#crm-body'), close: $('#crm-close'), trigger: null };

  function findLicense(id) {
    for (const rows of state.licenses.values()) {
      const hit = rows.find((r) => r.id === id);
      if (hit) return hit;
    }
    return null;
  }

  function openCrm(r, trigger) {
    crm.trigger = trigger;
    const review = r.discipline === 'yes' || r.status !== 'Active';
    const reasons = [r.discipline === 'yes' ? 'discipline is on file' : '', r.status !== 'Active' ? `status is ${r.status || 'not Active'}` : ''].filter(Boolean);
    const std = 'standard property';
    const custom = 'custom property';
    const map = [
      ['First name', 'firstname', std, r.first_name],
      ['Last name', 'lastname', std, r.last_name],
      ['City', 'city', std, r.city],
      ['State', 'state', std, r.addr_state],
      ['License number', 'license_number', custom, r.license_number],
      ['License state', 'license_state', custom, r.state],
      ['License type', 'license_type', custom, r.license_type],
      ['Status', 'license_status', custom, r.status],
      ['Expires', 'license_expiration_date', custom, r.expiration_date],
      ['Discipline', 'license_discipline', custom, r.discipline],
      ['Source link', 'license_source_url', custom, r.source_url]
    ];
    crm.body.innerHTML = `
      <p class="dialog__intro">How this result could become a HubSpot contact. This is a preview: nothing is sent.</p>
      ${review ? `<p class="dialog__flag"><span class="status status--critical">Needs review</span> <span>${esc(reasons.join(' and ').replace(/^./, (c) => c.toUpperCase()))}.</span></p>` : ''}
      <div class="table-wrap"><table class="table crm-map">
        <thead><tr><th scope="col">Dashboard field</th><th scope="col">HubSpot contact property</th><th scope="col">Value</th></tr></thead>
        <tbody>${map.map(([label, prop, kind, val]) => `<tr>
          <td>${esc(label)}</td>
          <td><code>${esc(prop)}</code><span class="sub">${kind}</span></td>
          <td class="crm-map__val">${esc(val ?? '')}</td>
        </tr>`).join('')}</tbody>
      </table></div>
      <h3 class="dialog__sub">In a live build</h3>
      <ul class="dialog__list">
        <li>n8n looks for a HubSpot contact with the same license number and license state. If it finds one, it updates it. If not, it creates one.</li>
        <li>It adds a note to the contact with the state source link and the lookup date.</li>
        <li class="${review ? 'is-active' : ''}">If discipline is yes or the status isn't Active, it also creates a review task for the contact owner.${review ? ' <strong>This record would get one.</strong>' : ''}</li>
      </ul>
      <div class="dialog__actions" id="crm-actions">
        <button class="cta" type="button" id="crm-send">Send (preview)</button>
      </div>
      <p class="dialog__done" id="crm-done" role="status"></p>`;
    document.documentElement.classList.add('is-locked');
    crm.dialog.showModal();
    crm.dialog.scrollTop = 0;
    crm.panel.focus({ preventScroll: true });
  }

  function closeCrm() { if (crm.dialog.open) crm.dialog.close(); }

  crm.dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('is-locked');
    crm.body.innerHTML = '';
    if (crm.trigger && crm.trigger.isConnected) crm.trigger.focus();
    else if (crm.trigger) document.querySelector(`[data-crm="${CSS.escape(crm.trigger.dataset.crm)}"]`)?.focus();
    crm.trigger = null;
  });
  crm.close.addEventListener('click', closeCrm);
  // A tap on the dimmed area outside the panel closes it.
  crm.dialog.addEventListener('click', (e) => { if (e.target === crm.dialog) closeCrm(); });
  crm.body.addEventListener('click', (e) => {
    if (e.target.id !== 'crm-send') return;
    $('#crm-actions').hidden = true;
    $('#crm-done').textContent = 'Preview only. Nothing was sent. In a live build this contact would now be in HubSpot.';
    crm.panel.focus();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-crm]');
    if (!b) return;
    const r = findLicense(b.dataset.crm);
    if (r) openCrm(r, b);
  });

  function notice(msg, extra = '') {
    return `<div class="notice" role="alert"><p>${esc(msg)}</p>${extra}</div>`;
  }

  boot();
})();
