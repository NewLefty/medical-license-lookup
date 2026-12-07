// Local test data only. app.js loads this file only on localhost with ?mock in the address.
// All names below are made up. Options (combine with commas, e.g. ?mock=signedin,empty):
//   signedin  start signed in        empty   no past lookups
//   fail      history and summary fail to load
//   nolive    live updates fail, so the 10-second check takes over
// Search outcomes by last name: "Nomatch" gives no match, "Error" gives an error, "Slow" never finishes,
// "Many" gives 8 records where the last 3 have no dates or discipline (like a search-page state past its 5 detail pages),
// saved in reverse so only result_rank puts the 5 detailed records on top.
// Add &slow=10 to show "Taking longer than expected" after 10 seconds instead of 2 minutes.
window.LicenseLookupMock = {
  createBackend(params) {
    const opts = new Set(String(params.get('mock') || '').split(',').map((s) => s.trim()));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();

    const states = [
      ['CA', 'California', 'ca_dca', 'api', 'California DCA license search API', 'https://search.dca.ca.gov/', 'Name, license number, status, expiry, city, discipline flag', 'Waiting on the state to approve the API key.', false, null],
      ['CO', 'Colorado', 'socrata', 'open_data', 'Colorado professional licenses open data', 'https://data.colorado.gov/', 'Name, license number, status, issue, renewal and expiry dates, degree, city, discipline', null, true, null],
      ['CT', 'Connecticut', 'socrata', 'open_data', 'Connecticut state licenses open data', 'https://data.ct.gov/', 'Name, license number, status, issue and expiry dates, city', 'No discipline field.', true, null],
      ['FL', 'Florida', 'fl_mqa', 'search_page', 'Florida Department of Health license verification', 'https://mqa-internet.doh.state.fl.us/MQASearchServices/HealthCareProviders', 'Name, license number, status, issue and expiry dates, address, discipline on file', null, true, null],
      ['IL', 'Illinois', 'socrata', 'open_data', 'Illinois professional licensing open data', 'https://data.illinois.gov/', 'Name, license number, status, issue and expiry dates, city, county, discipline', 'Weekly bulk update.', true, 'Contains information from the Illinois Professional Licensing data set, made available under the ODbL.'],
      ['IN', 'Indiana', 'mylicense', 'search_page', 'Indiana Professional Licensing Agency lookup', 'https://mylicense.in.gov/EVerification/', 'Name, license number, status, issue and expiry dates, city', null, true, null],
      ['KY', 'Kentucky', 'ky', 'search_page', 'Kentucky Board of Medical Licensure lookup', 'https://web1.ky.gov/GenSearch/', 'Name, license number, status, issue and expiry dates, address', null, true, null],
      ['NJ', 'New Jersey', 'mylicense', 'search_page', 'New Jersey license verification', 'https://newjersey.mylicense.com/verification/', 'Name, license number, status, issue and expiry dates, city', null, true, null],
      ['TX', 'Texas', 'socrata', 'open_data', 'Texas Medical Board open data', 'https://data.texas.gov/', 'Name, license number, status, issue and expiry dates, degree, practice city, discipline', 'Daily update.', true, null],
      ['WA', 'Washington', 'socrata', 'open_data', 'Washington health care provider credentials open data', 'https://data.wa.gov/', 'Name, license number, status, issue and expiry dates, action taken', 'No address fields.', true, null]
    ].map(([code, name, adapter, source_method, source_label, source_home_url, fields_available, notes, live, attribution]) =>
      ({ code, name, adapter, source_method, source_label, source_home_url, fields_available, notes, live, attribution }));

    const lic = (lookup_id, st, first, last, num, status, disc, extra = {}) => ({
      id: uuid(), lookup_id, state: st, full_name: `${first} ${last}`, first_name: first, middle_name: null, last_name: last,
      license_number: num, profession: 'Physician', license_type: 'Physician License', degree: 'MD', status, status_raw: status.toUpperCase(),
      issue_date: '2009-07-14', expiration_date: status === 'Active' ? '2027-08-31' : '2021-08-31', last_renewed_date: null, obtained_by: null,
      city: 'Springfield', addr_state: st, zip: null, county: null, discipline: disc, discipline_note: disc === 'yes' ? 'Board order on file (example)' : null,
      source_url: 'https://example.com/board-record', source_method: 'open_data', raw: {}, fetched_at: new Date().toISOString(), ...extra
    });

    let lookups = [];
    let licenses = [];
    if (!opts.has('empty')) {
      const a = uuid(), b = uuid(), c = uuid(), d = uuid();
      lookups = [
        { id: a, created_at: ago(30), state: 'TX', first_name: 'Avery', last_name: 'Example', license_number: null, city: null, status: 'complete', result_count: 3, error_message: null, started_at: ago(30), finished_at: ago(29.5), duration_ms: 31000 },
        { id: b, created_at: ago(90), state: 'IL', first_name: null, last_name: 'Nomatch', license_number: null, city: null, status: 'no_match', result_count: 0, error_message: null, started_at: ago(90), finished_at: ago(89.8), duration_ms: 12000 },
        { id: c, created_at: ago(60 * 26), state: 'FL', first_name: 'Jordan', last_name: 'Sample', license_number: null, city: null, status: 'error', result_count: null, error_message: 'The Florida search page did not respond.', started_at: ago(60 * 26), finished_at: ago(60 * 26 - 1), duration_ms: 60000 },
        { id: d, created_at: ago(60 * 24 * 10), state: 'CO', first_name: null, last_name: null, license_number: 'DR.0000001', city: null, status: 'complete', result_count: 1, error_message: null, started_at: ago(60 * 24 * 10), finished_at: ago(60 * 24 * 10), duration_ms: 8000 }
      ];
      licenses = [
        lic(a, 'TX', 'Avery', 'Example', 'Q0001', 'Active', 'no'),
        lic(a, 'TX', 'Avery', 'Example-Long Hyphenated Surname', 'Q0002', 'Expired', 'unknown', { city: null, issue_date: null }),
        lic(a, 'TX', 'Avery', 'Example', 'Q0003', 'Suspended', 'yes', { degree: 'DO', status_raw: 'SUSPENDED BY BOARD ORDER' }),
        lic(d, 'CO', 'Riley', 'Placeholder', 'DR.0000001', 'Active', 'no')
      ];
    }

    let user = opts.has('signedin') ? { id: 'mock-user', email: 'demo@example.com' } : null;
    const authCbs = [];
    const subs = [];
    const emit = (row) => { if (!opts.has('nolive')) subs.forEach((s) => s.onLookup({ ...row })); };

    async function run(row) {
      const name = String(row.last_name || '').toLowerCase();
      await wait(800);
      Object.assign(row, { status: 'searching', started_at: new Date().toISOString() });
      emit(row);
      if (name === 'slow') return;
      await wait(2200);
      const finished = new Date();
      const base = { finished_at: finished.toISOString(), duration_ms: finished - new Date(row.created_at) };
      if (name === 'nomatch') Object.assign(row, base, { status: 'no_match', result_count: 0 });
      else if (name === 'error') Object.assign(row, base, { status: 'error', error_message: 'The state source did not respond.' });
      else {
        const last = row.last_name ? row.last_name.charAt(0).toUpperCase() + row.last_name.slice(1).toLowerCase() : 'Example';
        const found = name === 'many'
          ? Array.from({ length: 8 }, (_, i) => lic(row.id, row.state, `Person${i + 1}`, last, `M2000${i}`, 'Active', i < 5 ? 'no' : 'unknown', { result_rank: i + 1, ...(i < 5 ? {} : { issue_date: null, expiration_date: null }) })).reverse()
          : row.license_number
          ? [lic(row.id, row.state, 'Casey', last, row.license_number, 'Active', 'no')]
          : [lic(row.id, row.state, row.first_name || 'Morgan', last, 'M10001', 'Active', 'no'), lic(row.id, row.state, 'Taylor', last, 'M10002', 'Probation', 'yes')];
        licenses.push(...found);
        Object.assign(row, base, { status: 'complete', result_count: found.length });
      }
      emit(row);
    }

    return {
      async getUser() { await wait(150); return user; },
      onAuth(cb) { authCbs.push(cb); },
      async signIn(email, password) {
        await wait(400);
        if (password === 'wrong') throw new Error('Invalid login credentials');
        user = { id: 'mock-user', email };
        authCbs.forEach((cb) => cb(user));
        return user;
      },
      async signOut() { user = null; authCbs.forEach((cb) => cb(null)); },
      async listStates() { await wait(200); return states.map((s) => ({ ...s })); },
      async listLookups({ offset = 0, limit = 50, stateCode, status } = {}) {
        await wait(300);
        if (opts.has('fail')) throw new Error('mock failure');
        return lookups.filter((l) => (!stateCode || l.state === stateCode) && (!status || l.status === status))
          .sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(offset, offset + limit).map((l) => ({ ...l }));
      },
      async lookupsSince(iso) {
        await wait(200);
        if (opts.has('fail')) throw new Error('mock failure');
        return lookups.filter((l) => l.created_at >= iso).map((l) => ({ ...l }));
      },
      async getLookups(ids) { await wait(100); return lookups.filter((l) => ids.includes(l.id)).map((l) => ({ ...l })); },
      async getLicenses(id) { await wait(250); return licenses.filter((l) => l.lookup_id === id).map((l) => ({ ...l })); },
      async insertLookup(input) {
        await wait(250);
        const row = { id: uuid(), created_at: new Date().toISOString(), ...input, status: 'queued', result_count: null, error_message: null, started_at: null, finished_at: null, duration_ms: null };
        lookups.push(row);
        run(row);
        return { ...row };
      },
      subscribe(handlers) {
        subs.push(handlers);
        setTimeout(() => handlers.onStatus(opts.has('nolive') ? 'CHANNEL_ERROR' : 'SUBSCRIBED'), 300);
        return () => { subs.splice(subs.indexOf(handlers), 1); };
      }
    };
  }
};
