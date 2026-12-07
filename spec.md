# Medical License Lookup Demo: Build Spec

Status: spec written 2026-12-01. Nothing built yet.
Research behind it: `state-access-research.md` and `research/`.

## What we're building

A demo system that looks up a doctor's license in any of 10 states and shows the result on a private dashboard.

You sign in, pick a state, type a name (or a license number) and click Search. A minute or less later the matching license records appear: name, license number, type, status, issue and expiry dates, location and a discipline flag, each with a link back to the state board.

This is a demo on public data. It is not a credentialing product and not primary-source verification. The dashboard says so.

## Scope

**In:**
- 10 states: Texas, Illinois, Washington, Colorado, Connecticut, Indiana, New Jersey, Florida, Kentucky, Massachusetts. (California was dropped on 2026-12-01: its API key needs state approval, and a demo doesn't need it. It stays in `states` with `live = false` and can be added later.)
- One lookup per search, returning the standard record below.
- A private dashboard with login, search, live results, history and a states page.
- Supabase as the database, n8n for the lookups, Netlify for hosting.

**Out:**
- Enrichment (school, practice, certifications, AI bios). Out of scope for the demo.
- Bulk crawling or nightly copies of state rosters. Every lookup is on demand.
- States rated Hard or Blocked in the research.
- Anything client-facing beyond a demo.

## How it fits together

```
Dashboard (Netlify)
  | 1. signed-in user saves a "lookup" row
  v
Supabase (database + login)
  | 2. database webhook on new lookup row
  v
n8n Router workflow
  | 3. marks lookup "searching", picks the state's adapter
  v
n8n Adapter sub-workflow (one per source type)
  | 4. queries the state, returns standard records
  v
n8n Router
  | 5. saves license rows, marks lookup "complete" / "no_match" / "error"
  v
Supabase  -->  Dashboard updates live (Supabase Realtime)
```

Why this shape:
- The dashboard only talks to Supabase. It never holds n8n URLs or secret keys.
- Every search is saved before n8n touches it, so history is automatic, and a search that fails visibly stays "queued" or "error" instead of vanishing.
- Adding a state later means adding one adapter (or one config entry) and one row in `states`.

Fallback if Supabase database webhooks turn out not to fit (check in WP1): the dashboard calls the n8n Router webhook directly, sending the signed-in user's access token, and n8n checks the token against Supabase (`GET {SUPABASE_URL}/auth/v1/user`) before running.

## The standard record

Every adapter returns this shape, whatever the state gives back. Dates are `YYYY-MM-DD`. Fields a state doesn't provide are `null` (discipline uses `"unknown"`).

| Field | Notes |
|---|---|
| `state` | Two-letter code |
| `full_name`, `first_name`, `middle_name`, `last_name` | As the state gives them, in proper case |
| `license_number` | |
| `profession` | e.g. "Physician" |
| `license_type` | The state's own label |
| `degree` | `MD`, `DO` or `null` |
| `status` | Normalized: `Active`, `Expired`, `Inactive`, `Suspended`, `Revoked`, `Probation`, `Other` |
| `status_raw` | The state's exact status text |
| `issue_date`, `expiration_date`, `last_renewed_date` | |
| `obtained_by` | Exam, endorsement, etc. Where offered |
| `city`, `addr_state`, `zip`, `county` | |
| `discipline` | `yes`, `no` or `unknown` |
| `discipline_note` | Short text from the state, if any |
| `source_url` | Link to this record (or the board's lookup page) for a human to check |
| `source_method` | `open_data`, `api` or `search_page` |
| `raw` | The state's original record, kept as JSON for debugging |

## Supabase

Project: `license-lookup-demo`, ref `YOUR-PROJECT-REF`, region us-west-1, free plan. Created 2026-12-01.

### Tables

**`states`**: one row per state (seed all 10).
`code` (PK), `name`, `adapter` (`socrata`, `mylicense`, `ca_dca`, `fl_mqa`, `ky`, `ma_borim`), `source_method`, `source_label` (e.g. "Texas Medical Board open data"), `source_home_url`, `fields_available` (text), `notes`, `live` (bool), `attribution` (text, shown on the dashboard where a data license asks for it).

**`lookups`**: one row per search.
`id` (uuid PK), `created_at`, `created_by` (uuid, default `auth.uid()`), `state` (FK to states), `first_name`, `last_name`, `license_number`, `city`, `status` (`queued`, `searching`, `complete`, `no_match`, `error`), `result_count`, `error_message`, `started_at`, `finished_at`, `duration_ms`.

**`licenses`**: one row per license found.
`id` (uuid PK), `lookup_id` (FK to lookups, cascade delete), then every standard record field, plus `fetched_at`.

### Security (row-level security on all three tables)

- `states`: signed-in users can read. Only the service role writes.
- `lookups`: signed-in users can read all and insert their own (`created_by = auth.uid()`). Only the service role updates.
- `licenses`: signed-in users can read. Only the service role writes.
- Public sign-ups turned off. One user (Donald) created by hand.
- Realtime turned on for `lookups` and `licenses`.

### Keep-alive

A weekly n8n schedule reads one row from `states` so the free project never hits the one-week inactivity pause.

## n8n

All workflows go in an n8n folder named "License Lookup Demo". Load the n8n-mcp skills before building. Follow the native-node-first rule: the HTML node (CSS selectors) for parsing pages, Code nodes only where no node fits, each with a "Why Code:" note.

### Credentials (stored in n8n only, never in workflow JSON or files)

- Supabase service role key (Supabase credential).
- Webhook secret (Header Auth credential) shared with the Supabase database webhook.
- California DCA `app_id` and `app_key` (Header Auth or custom credential), once DCA approves the app.

### Workflows

| Workflow | Job |
|---|---|
| `License Lookup: Router` | Webhook (checks the secret header). Sets the lookup to `searching`. Routes by `states.adapter` to the right adapter with Execute Workflow. Saves license rows. Sets `complete` with a count, or `no_match`. Error path sets `error` with a plain message and triggers the error alert. |
| `License Lookup: Adapter Socrata` | TX, IL, WA, CO, CT, from one config table inside the workflow |
| `License Lookup: Adapter mylicense` | IN, NJ |
| `License Lookup: Adapter MA BORIM` | Massachusetts |
| `License Lookup: Adapter CA DCA` | California (dropped, not built) |
| `License Lookup: Adapter FL MQA` | Florida |
| `License Lookup: Adapter KY` | Kentucky |
| `License Lookup: Keep-alive` | Weekly Supabase read |

Error alerts: reuse an existing n8n error alert workflow as the error workflow, unless Donald prefers a separate one.

### Adapter contract

Every adapter is a sub-workflow with typed inputs ("Define below"):

- `state` (string, required)
- `last_name` (string, required unless `license_number` is given)
- `first_name` (string, optional)
- `license_number` (string, optional; when given, search by number only)
- `city` (string, optional)
- `limit` (number, default 25)

It returns one item:

```json
{ "ok": true, "results": [ /* standard records, at most `limit` */ ], "error": null }
```

On failure: `ok: false`, `results: []`, and `error` set to one of `blocked` (the site served a challenge or block page), `source_down`, `parse_failed`, or `bad_input`, plus a short `error_detail`.

Matching rules for all adapters: last name exact, case-insensitive; first name, if given, matches as a prefix ("Jo" matches "John"); results sorted active first, then by last name.

### Rules for touching state sites

- On-demand only. No crawling, no scheduled pulls.
- At most 1 request per second to any one host. At most 5 detail-page fetches per lookup.
- User-Agent: `LicenseLookupDemo/1.0`. No personal details in headers or requests.
- Never solve, skip or work around a CAPTCHA or bot check. If a challenge page comes back, return `error: "blocked"` and stop.
- Use only the routes listed below. Where a board's own search site restricts automated access (Texas, Washington), use only its open data set.

## Adapter details

Socrata column names below were read from each dataset's metadata on 2026-12-01.

### Socrata adapter (TX, IL, WA, CO, CT)

One workflow, one config entry per state. Queries use SoQL over `https://{host}/resource/{id}.json`, filtered to physician license types, with `upper(last name column) = upper(input)`. Check Socrata's current docs on whether a free app token is worth adding for throttling.

| State | Dataset | Physician filter | Key column mapping | Discipline | Notes |
|---|---|---|---|---|---|
| TX | `data.texas.gov` `tm3v-pfq9` | `license_type = 'Physician License'` | `license_number`, `license_issue_date`, `license_expiration_date`, `license_status`, `degree`, `practice_city/state/zip` | `disciplinary_status`, `current_board_action_description` | Daily. Reuse license on the dataset is blank (unverified). Link `source_url` to profile.tmb.state.tx.us for humans only. |
| IL | `data.illinois.gov` `pzzh-kp68` | `license_type = 'MEDICAL BOARD'` and `description` in ('LICENSED PHYSICIAN AND SURGEON', 'LICENSED OSTEOPATH', 'LICENSED OSTEOPATH/OBSTETRICIAN') | `first_name`, `middle`, `last_name`, `license_number`, `license_status`, `original_issue_date`, `expiration_date`, `city`, `state`, `zip`, `county` | `ever_disciplined`, `action`, `discipline_reason` | Weekly bulk update. ODbL license: show attribution on the dashboard. |
| WA | `data.wa.gov` `qxh8-f4bd` | `credentialtype` in ('Physician And Surgeon License', 'Osteopathic Physician & Surgeon License') | `credentialnumber`, `firstname`, `middlename`, `lastname`, `status`, `firstissuedate`, `expirationdate` | `actiontaken` (yes/no) | Daily, public domain. No address fields. |
| CO | `data.colorado.gov` `7s5z-vewr` | `licensetype = 'DR'` | `firstname`, `middlename`, `lastname`, `licensenumber`, `licensefirstissuedate`, `licenselastreneweddate`, `licenseexpirationdate`, `licensestatusdescription`, `degrees`, `city`, `state`, `mailzipcode` | `casenumber` / `programaction` present means `yes` | Public domain. `linktoverifylicense` becomes `source_url`. Check data freshness; sibling datasets had a paused update cycle. |
| CT | `data.ct.gov` `ngch-56tr` | `credential = 'Physician/Surgeon'` | `name` (split it), `credentialnumber`, `status`, `issuedate`, `expirationdate`, `city`, `state`, `zip` | none, so `unknown` | Daily, public domain. |

### mylicense adapter (IN, NJ)

Start from the existing Indiana workflows (`vBZr3KoMUipfSFlj`, `pimE8rLZvn04zgvA`); don't modify them, build the new adapter alongside.

Steps: GET `Search.aspx`, read `__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION` and the full cookie string, POST the search, parse the results grid, open up to 5 `Details.aspx?result=...` pages, parse them.

| State | Base URL | Profession value | Notes |
|---|---|---|---|
| IN | `https://mylicense.in.gov/EVerification/` | "Medical Licensing Board" (confirm the exact option value) | The empty `Recaptcha1` field is not enforced (tested 2026-12-01). Fix two bugs from the old flow: it sent only the first cookie, and it opened only the first result. Search inputs come from the adapter, not hard-coded. |
| NJ | `https://newjersey.mylicense.com/verification/` (`Search.aspx?facility=N`) | "Medical Examiners" (confirm) | Same software and field names (`t_web_lookup__*`). Detail page element IDs may differ from Indiana; confirm before reusing the parser. City needs 2+ characters if used. |

### Massachusetts BORIM adapter

- One POST to `https://api.medboard.mass.gov/api-public/search` (the JSON service behind findmydoctor.mass.gov). Body: `{licenseMetaId, firstName, lastName, specialties, cities, showOnlyAuthorizedForHerbalTherapy, searchType}`. `licenseMetaId` 1 is "Physician Full License" (confirm with `GET /search/get-metadata`). A wrong body shape returns 400 "Arc Nest Validation Error".
- Search also supports license number, city and zip; confirm the field names from the metadata or the page's JavaScript.
- Returns license number, type, original and expiration dates, degree, profile status, name, business city and zip. Discipline lives on `GET /search/physician-profiles/{id}`; open at most 5 profiles if the discipline flag is needed, otherwise return `unknown`.
- Undocumented service and the BORIM terms page couldn't be read (mass.gov blocks automated fetches), so keep traffic minimal: one search request, at most 5 profile requests.

### California DCA API adapter (dropped from the demo, kept for reference)

- Base: `https://iservices.dca.ca.gov/api/search/v1/`, headers `app_id` and `app_key`. The old `search-api.dca.ca.gov` host with basic auth is being retired.
- Search: `POST /licenseSearchService/getPublicLicenseSearch` with name as "LAST, FIRST", the Medical Board and Osteopathic Board client codes (`8002` and `9001` in earlier testing; confirm against the current spec at `iservices.dca.ca.gov/swagger/spec/search.json`).
- The search returns name, city, status, expiry and a discipline flag. For issue date, call `GET /licenseSearchService/getLicenseNumberSearch` for each match (at most 5).
- Map DCA status codes to plain statuses with a lookup table.
- Watch the `ratelimit-remaining` and `retry-after` headers; on 429 return `source_down`.
- **Blocked until DCA approves the app key.** Build and pin test data from the API spec now; run live tests once the key works. If approval hasn't come by integration time, set California `live = false` and add Massachusetts as a stand-in 10th state.

### Florida MQA adapter

- GET `https://mqa-internet.doh.state.fl.us/MQASearchServices/HealthCareProviders` for the anti-forgery token and cookie, then POST the search (Board of Medicine is board 15; find the Osteopathic board's code on the form).
- Parse the results list, then open up to 5 `LicenseVerification?LicInd=...&ProCde=...` detail pages for issue date, expiry, address and discipline on file.
- The results page also has a CSV export link; use it if it gives the same fields with fewer requests.

### Kentucky adapter

- One GET: `http://web1.ky.gov/GenSearch/LicenseList.aspx?AGY=5&FLD1={last}&FLD2={license}&FLD3=0&FLD4=0` (try `https` first).
- The response includes full details for every match, MDs and DOs together. Filter by first name in the workflow.
- Common surnames return large pages (the "smith" test was about 870 KB). Cap results at `limit`.

## Dashboard

### Tech

- Plain static site: `index.html`, `styles.css`, `app.js`, `config.js`. No build step.
- `supabase-js` v2 loaded from a CDN.
- `config.js` holds only the Supabase project URL and its public (publishable/anon) key. That key is meant to be public; row-level security protects the data. No other keys in the site.
- Lives in `_shared/builds/medical-license-lookup/dashboard/`.
- Deployed with the Netlify CLI (`netlify deploy --prod --dir dashboard`) to a new site, not linked to Git, so other commits in this repo never trigger Netlify builds.
- `<meta name="robots" content="noindex">` and a `robots.txt` that disallows all. It's a private demo.
- Look: the ClickConvrt design system if one exists in the ClickConvrt workspace; otherwise clean and neutral. Follow the `website-standards` skill's accessibility baseline.

### Screens

1. **Sign in.** Email and password. No sign-up link.
2. **Search** (home).
   - Form: state (the 10 live states), first name, last name, license number (optional), city (optional, only for states that use it). Last name or license number required; inline error if both are empty.
   - On submit: insert a `lookups` row, show it at the top of the results area as "Searching...".
   - Live updates through Supabase Realtime. When done, show the license rows: name, state, license number, type, status badge, issue date, expiry, discipline, and a link icon to `source_url`.
   - "No match" and "error" states get plain-language messages. If a lookup sits at "searching" for over 2 minutes, show "Taking longer than expected" and a Retry button (Retry inserts a fresh lookup with the same inputs).
   - Summary tiles: lookups this week, matches found, average time. Computed from `lookups`.
3. **History.** Every past lookup, newest first, filterable by state and status. Click a row to expand its license records.
4. **States.** The 10 states from `states`: source label, method (open data, official API, search page), fields available, and notes. Good for explaining the system in a demo.

Footer on every screen: "Demo. Data comes from public state sources and may lag the board's live records. Not primary-source verification." Plus the Illinois ODbL attribution.

## Work packages

| WP | What | Depends on | Who | Can run in parallel with |
|---|---|---|---|---|
| WP0 | Accounts and one-time setup | none | Donald, with exact clicks from Claude | everything |
| WP1 | Supabase schema, security, webhook, Router, Keep-alive | WP0 (Supabase project) | Session | WP2a to WP2d, WP3 |
| WP2a | Socrata adapter (TX, IL, WA, CO, CT) | none | Session | all |
| WP2b | mylicense adapter (IN, NJ) | none | Session | all |
| WP2c | Massachusetts adapter (replaces California) | none | Session | all |
| WP2d | Florida and Kentucky adapters | none | Session | all |
| WP3 | Dashboard | WP0 (Supabase project), WP1 schema for real data (can start on mock data) | Session | WP2a to WP2d |
| WP4 | Integration, end-to-end tests, deploy, docs | WP1, WP2, WP3 | Main session | none |

Adapters (WP2) need nothing from Supabase: each is a standalone sub-workflow tested with pinned inputs. That's why they can start right away.

### WP0: Donald's one-time setup

1. **California key (start first, approval takes time).** Sign up at `iservices.dca.ca.gov`, confirm the email, create an application for the Search API. Justification text will be drafted for you. Keys work only after DCA approves.
2. **Supabase project.** Create a free project named `license-lookup-demo`. Exact clicks will be provided. Then: Authentication, Providers, turn off "Allow new users to sign up"; Authentication, Users, add your own user.
3. **Netlify.** Confirm the Netlify CLI is logged in to your account, and approve creating one new site named `license-lookup-demo`.

No paid plans needed. Supabase free, Netlify's existing account, n8n self-hosted.

### WP1: Foundation

- SQL migration for the three tables, row-level security policies, Realtime, and the 10-row `states` seed.
- Database webhook on `lookups` INSERT, posting to the Router with the secret header. Confirm it works on the free plan; otherwise use the fallback above.
- Router and Keep-alive workflows, with a stub adapter so the Router can be tested before real adapters exist.
- Done when: inserting a lookup row by hand moves it from `queued` to `complete` with stub license rows, and a forced failure marks it `error` and fires the alert.

### WP2a to WP2d: Adapters

Each adapter session:
- Builds its sub-workflow to the contract above.
- Tests three cases per state with pinned inputs: a common surname with several matches, a license-number search, and a name with no match. Also one malformed input.
- Exports the workflow JSON to `workflows/` (credentials stripped) and writes a short test log to `tests/{adapter}.md` with counts and pass/fail, not doctors' names.
- Done when: all cases pass for every state in the package, outputs match the standard record exactly, and n8n validation is clean.

### WP3: Dashboard

- Builds the four screens against the schema, using mock data until WP1 is live.
- Done when: sign-in works and blocks the app when signed out, all screens render with real Supabase data, the empty and error states are handled, it works on a phone-width screen, and it's deployed to the Netlify site.

### WP4: Integration and launch

- Wire all adapters into the Router.
- End-to-end test from the dashboard: for each state, one match, one license-number search, one no-match. Record times.
- Write `README.md` for this folder: what it is, how it works, test log, known limits.
- Only after tests pass: update `_shared/claims.md` with an accurate line, labeled as a demo build on public data.
- Done when: all 10 states pass end to end from the deployed dashboard.

## File layout

```
_shared/builds/medical-license-lookup/
  spec.md                      this file
  state-access-research.md     state research summary
  research/                    raw research with sources
  supabase/                    migration SQL and seed
  workflows/                   n8n exports, credentials stripped
  tests/                       per-adapter and end-to-end test logs
  dashboard/                   static site
  README.md                    written in WP4
```

Nothing in this folder may contain keys, tokens or passwords. Scan before any commit, and commit only with Donald's go-ahead.

## Decisions made (change any of these if you disagree)

- Dashboard code lives in this repo; deployed by CLI, not Git, to avoid surprise Netlify builds.
- Database-webhook trigger, with the direct-webhook fallback.
- Email and password login, sign-ups off, one user.
- Reuse the existing error alert workflow.
- ClickConvrt look for the dashboard.
- California dropped; Massachusetts is the 10th state (2026-12-01).
