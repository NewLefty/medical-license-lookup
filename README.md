# Medical license lookup (portfolio demo)

**Portfolio demo, not production.** A demo that looks up a doctor's medical license in 9 states from one private dashboard (10 were built; Massachusetts was switched off on 2026-12-04, see below). Built 2026-12-01 on public state data. It is a demo, not a credentialing product and not primary-source verification.

![License lookup dashboard with a state picker, name and license number fields, and a result for a made-up doctor](docs/images/dashboard.png)

*The dashboard in its local sample-data mode. The name and the figures are made up.*

- **Dashboard:** private, sign-in required, sign-ups off. No login details are published.
- **Spec:** `spec.md`. **State research:** `state-access-research.md` and `research/`.
- **Status:** built and tested end to end on 2026-12-01 (31 of 31 lookups across all 10 built states passed). Massachusetts switched off on 2026-12-04, leaving 9 states switched on. **The hosted demo is paused between showings** to stay within Supabase's free plan, and I switch it back on for a live demo. See "Test summary" for what is and isn't covered.

## Real vs. simulated

- **Real:** the state data (official open data sets and the boards' public search pages), the n8n Router and adapters, the Supabase database and login, and the live searches run from the dashboard.
- **Simulated:** the "Send to HubSpot" button is a visual mock that sends nothing. There is no HubSpot integration.
- **Not:** a credentialing product, primary-source verification, or client work. It never solves a CAPTCHA and never crawls in bulk.
- **Not in this repo:** keys, the Router's shared secret and login details. The n8n host, Supabase project ref, Supabase publishable key and n8n workflow IDs are replaced with placeholders (`YOUR-N8N-HOST`, `YOUR-PROJECT-REF`, `YOUR-SUPABASE-PUBLISHABLE-KEY`, `YOUR-...-WORKFLOW-ID`).

## What it does

Sign in, pick a state, type a last name (optionally a first name or city) or a license number, and click Search. Within seconds the matching licenses appear: name, license number, type, status, issue and expiry dates, location and a discipline flag, each linking back to the state's own record. Every search is saved to History.

Each result also has a **"Send to HubSpot" button that is a visual mock only.** It opens a dialog marked Demo showing how the record would map to HubSpot contact properties (standard and custom), what a live build would do (match or create the contact by license number and state, add a note with the source link, create a review task when there's discipline or the license isn't active), and a "Needs review" flag. Clicking "Send (demo)" sends nothing, saves nothing and makes no network request (checked live 2026-12-01). There is no HubSpot integration.

## How it works

1. The dashboard (static site on Netlify) saves a new lookup row in Supabase. It only ever talks to Supabase and holds no secret keys.
2. A Supabase database webhook sends the new row to the n8n Router.
3. The Router checks the state is live, marks the lookup "searching", and calls that state's adapter.
4. The adapter queries the state's source and returns standard license records.
5. The Router saves the records and marks the lookup complete, no match, or error. The dashboard updates live through Supabase Realtime.

## The states

| State | Source | Adapter | Typical time (common surname) |
|---|---|---|---|
| Texas | Texas Medical Board open data | Socrata | about 1.5 s |
| Illinois | IDFPR open data | Socrata | about 1.5 s |
| Washington | WA DOH open data | Socrata | about 1.5 s |
| Colorado | DORA open data | Socrata | about 1.5 s |
| Connecticut | DPH open data | Socrata | about 1.5 s |
| Indiana | PLA license search page | mylicense | about 14 s |
| New Jersey | Division of Consumer Affairs search page | mylicense | about 14 s |
| Florida | DOH MQA search page | FL MQA | about 14 s |
| Kentucky | Board of Medical Licensure search page | KY | about 5.5 s |
| Massachusetts (off since 2026-12-04) | BORIM Find My Doctor | MA BORIM | about 10 s when it worked |

Times are from the end-to-end test. License-number and no-match searches are faster (median under 2 s). California was dropped (its API key needs state approval) and stays in the database switched off.

## Parts

| Part | Where |
|---|---|
| Supabase project | `license-lookup-demo`, free plan |
| Schema and seed | `supabase/001` to `004` |
| n8n Router | `License Lookup: Router` (export `workflows/router.json`) |
| n8n adapters | Socrata, mylicense, FL MQA, KY, MA BORIM (exports in `workflows/`) |
| Keep-alive | `License Lookup: Keep-alive` (`workflows/keep-alive.json`), reads Supabase daily to stop the free project pausing for inactivity |
| Dashboard | `dashboard/`, deployed with the Netlify CLI, not linked to Git |
| Error alerts | Telegram, only for real breakages (adapter crash, bad data). A state site being down shows a plain message on the dashboard without an alert |

All n8n workflows are in the n8n folder "License Lookup Demo". Keys live only in n8n credentials and Supabase; none are in this folder.

## Rules the system follows with state sites

- Lookups run only when someone searches. No crawling or scheduled pulls.
- At most 1 request per second per site and at most 5 detail pages per lookup.
- It never solves or works around a CAPTCHA or bot check. A block page is reported as "blocked".
- Texas and Washington are read only from their open data sets, because their own search sites restrict automated access.

## Test summary

- **Adapters:** each tested on its own with matches, license numbers, no-match names, bad input and simulated block pages. Logs in `tests/adapter-*.md`.
- **Foundation:** Router, statuses, error messages and alerts. `tests/foundation.md`.
- **Dashboard:** sign-in, signed-out blocking, all screens, empty, error and slow states, phone width. `tests/dashboard.md`.
- **End to end:** 31 of 31 lookups passed across all 10 states. `tests/end-to-end.md`.
- **Live dashboard:** two searches typed into the live site on 2026-12-01 with the real adapters: Indiana "Smith" (19 found, 14 s) and Texas "Garcia" (25 found, 1 s). Both worked.
- **Not yet covered:** confirming that sign-ups are switched off in Supabase (switched off by hand, not rechecked).

## Known limits

- **25 records per search.** Common surnames hit the cap; add a first name to narrow it.
- **Detail pages capped at 5.** In Florida, Indiana and New Jersey only the top 5 records per search get issue dates (and in Indiana and New Jersey, expiry and discipline); Massachusetts gets discipline for the top 5. The rest show "See state record" with a link. Fixed 2026-12-01: rows now keep the adapter's order (`licenses.result_rank`), so the detailed records are always the first 5 shown. Verified live on New Jersey "Patel" and Florida "Nguyen".
- **Florida city only.** Florida records past the top 5 show a city without a state, because the results list doesn't include it.
- **Connecticut has no discipline field**, so it always shows "unknown".
- **Open data lags.** The five open data states update daily or weekly, so records can trail the board's live site. Illinois updates weekly.
- **Massachusetts is switched off** (since 2026-12-04). The board's search service started refusing automated requests with a 403 at its firewall, from two different networks, while the public page still works in a browser. The system does not work around blocks, so the state is set to not live (`supabase/006_massachusetts_off.sql`) and no longer appears in the state picker. The adapter is kept: if access returns, setting it back to live is all it takes. It used the undocumented service behind the board's search page, and the board's terms page couldn't be read.
- **Washington** answered slowly once (26 s) during testing; a rerun took 1 s.
- **Test rows** from building and testing (53 lookups, 397 license records) were deleted on 2026-12-01, so History starts empty. Searches made after that stay in History.

## Run your own copy

1. Create a Supabase project. Run `supabase/001` to `006` in order in the SQL editor (`003` sets up the database webhook; add the secrets `license_router_url` and `license_router_secret` in Supabase Vault first). Create one user under Authentication and switch sign-ups off.
2. In n8n, import the adapters first, then `workflows/router.json`. In the Router, point each Execute Workflow step at your imported adapter (replacing the `YOUR-...-WORKFLOW-ID` placeholders), add a Header Auth credential with the same secret as Vault on the Webhook node, and a Header Auth credential with your Supabase secret key (`apikey` header) on the HTTP nodes. Replace `YOUR-PROJECT-REF` in the HTTP node URLs, and set the Router's error workflow (Settings) to one of your own in place of `YOUR-ERROR-WORKFLOW-ID`. Activate the Router.
3. Put your Supabase URL and publishable key in `dashboard/config.js` and your project ref in `dashboard/_headers`, then deploy `dashboard/` to any static host (this demo uses `netlify deploy --prod --dir dashboard`).
4. Optional: import `workflows/keep-alive.json` so a free Supabase project doesn't pause.

There is no automated test suite in this repo. Each test run is written up in `tests/`.

## Running a demo

1. Open the dashboard and sign in.
2. A fast one first: Texas or Illinois, a common surname. Results in about 1.5 s.
3. A search-page state next, such as Indiana or Florida, to show live site lookups (10 to 15 s).
4. Open History, then States, to show where each state's data comes from.

## Adding California later

If California's DCA API app gets approved: add a Custom Auth credential `CA DCA Search API` in n8n (headers `app_id` and `app_key`, limited to iservices.dca.ca.gov), build the CA adapter from `spec.md`, point the Router's CA step at it, and set California `live = true`.
