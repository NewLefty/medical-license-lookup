# Test log: License Lookup: Adapter Socrata (WP2a)

Tested 2026-12-01 on the self-hosted n8n instance. Workflow ID `YOUR-SOCRATA-ADAPTER-WORKFLOW-ID`, in the n8n folder "License Lookup Demo". Export: `workflows/adapter-socrata.json`.

**Result: 25 of 25 cases pass.** All 20 required cases (4 per state) pass, plus 5 extra checks. n8n validation: 0 errors, 0 warnings.

## How it was tested

- Each run used n8n's test runner with the inputs pinned on the trigger node, the same way the Router will call it.
- The state data portals were called live, one request per run, never more than one request per second to any host. Malformed inputs stop before any request is made.
- The last three extra cases pinned a fake portal answer instead of calling the portal, to test the blocked, down and unreadable paths.
- A script checked every returned record: exactly the 24 standard record fields in the spec order, status one of the 7 allowed values, degree `MD`, `DO` or null, discipline `yes`, `no` or `unknown`, dates as `YYYY-MM-DD`, last name matching the search, first name matching as a prefix, license number matching, and active licenses sorted first. No record failed any check.
- Counts only. No doctors' names are recorded here.

## Results

| State | Case | Portal called | ok | error | Records | Active | Result | Execution | Time (ms) |
|---|---|---|---|---|---|---|---|---|---|
| TX | Common surname (Smith) | yes | true | none | 25 | 25 | Pass | 106346 | 2861 |
| TX | License number | yes | true | none | 1 | 1 | Pass | 106350 | 461 |
| TX | No-match name | yes | true | none | 0 | 0 | Pass | 106351 | 408 |
| TX | Malformed: digits and punctuation in last name | no | false | bad_input | 0 | 0 | Pass | 106352 | 62 |
| IL | Common surname (Smith) plus first-name prefix "Jo" | yes | true | none | 16 | 4 | Pass | 106357 | 548 |
| IL | License number | yes | true | none | 1 | 1 | Pass | 106364 | 459 |
| IL | No-match name | yes | true | none | 0 | 0 | Pass | 106368 | 437 |
| IL | Malformed: first name only, no last name or number | no | false | bad_input | 0 | 0 | Pass | 106372 | 52 |
| WA | Common surname (Smith) | yes | true | none | 25 | 25 | Pass | 106358 | 585 |
| WA | License number, digits only (matches the MD.MD.##### form) | yes | true | none | 1 | 1 | Pass | 106365 | 6560 |
| WA | No-match name | yes | true | none | 0 | 0 | Pass | 106369 | 457 |
| WA | Malformed: quote and slash in license number | no | false | bad_input | 0 | 0 | Pass | 106373 | 53 |
| CO | Common surname (Smith) plus city filter (Denver) | yes | true | none | 25 | 15 | Pass | 106359 | 1146 |
| CO | License number | yes | true | none | 1 | 1 | Pass | 106366 | 607 |
| CO | No-match name | yes | true | none | 0 | 0 | Pass | 106370 | 5135 |
| CO | Malformed: digit in first name | no | false | bad_input | 0 | 0 | Pass | 106374 | 51 |
| CT | Common surname (Smith) | yes | true | none | 25 | 25 | Pass | 106360 | 954 |
| CT | License number | yes | true | none | 1 | 1 | Pass | 106367 | 412 |
| CT | No-match name | yes | true | none | 0 | 0 | Pass | 106371 | 515 |
| CT | Malformed: HTML in city | no | false | bad_input | 0 | 0 | Pass | 106375 | 59 |
| TX | Extra: apostrophe surname (O'Brien), limit left out | yes | true | none | 25 | 16 | Pass | 106376 | 489 |
| ZZ | Extra: unsupported state | no | false | bad_input | 0 | 0 | Pass | 106377 | 60 |
| CO | Extra: portal answer status 503 | pinned | false | source_down | 0 | 0 | Pass | 106378 | 67 |
| CO | Extra: portal answer is a CAPTCHA page | pinned | false | blocked | 0 | 0 | Pass | 106379 | 80 |
| CO | Extra: portal answer is HTML, not JSON | pinned | false | parse_failed | 0 | 0 | Pass | 106380 | 70 |

Notes on the numbers:
- "Records" is capped by `limit` (25). Common surnames have far more matches than that; the adapter returns the first 25 after sorting active licenses first.
- Two live runs took 5 to 6.5 seconds (WA license number, CO no-match). That was the portal's response time on a single request; the others finished in under 3 seconds.
- The apostrophe test confirms quotes in names are escaped and the name comes back in proper case.

## What the adapter returns

One item: `ok`, `results`, `error`, `error_detail`. On success `error` and `error_detail` are both null. `error_detail` is always present (null on success) so the Router can read the same four fields every time.

## Known limits

- **Washington has no address fields** in its data set, so city, state, zip and county are null, and a `city` input is ignored for WA.
- **Connecticut has no discipline field.** Discipline is `unknown`, except when the state's status reason itself says prior discipline, revoked, suspended or probation; then it is `yes` with that reason as the note. Connecticut gives one combined name field, which the adapter splits (suffixes such as Jr and III are kept at the end of the full name).
- **Degree** is null when the state does not say: always for CT, and for CO or IL records where the degree or title column is blank.
- **obtained_by** is null for all five states. None of the data sets publish it.
- **last_renewed_date** is filled only for CO (last renewed date) and WA (last issue date).
- **source_url** links to the exact record only for Colorado. For TX, IL, WA and CT it is the board's own lookup page, for a person to check by hand (Texas and Washington ask that their search sites not be automated, so the adapter never calls them).
- **License numbers** must be typed the way the state stores them. Illinois numbers are 9 digits with leading zeros. Washington accepts either the full credential number or just its digits.
- **Status** is normalized by keyword from the state's own text, which is kept in `status_raw`. Texas uses the registration status plus any license restriction. Statuses such as "Transferred to Compact Physician" (CO), "Military" (WA) and pending or denied applications map to `Other`.
- **Data freshness:** these are open data copies, not the boards' live systems. Texas and Washington update daily, Illinois weekly. Colorado's newest renewal date in the data was 2026-11-25, so it is current. Connecticut's own metadata says daily (not rechecked here).
- **Network failures** (timeouts, DNS errors) go to the "Return Source Down" branch after one retry. That branch was checked by n8n validation but not triggered in a live run, since forcing a real outage was not practical.
- **No Socrata app token.** Socrata throttles calls without a token per IP address and answers 429 when it does (dev.socrata.com/docs/app-tokens, read 2026-12-01). A 429 comes back as `source_down`. For a demo with on-demand lookups this should not be reached. Adding a free token later would need the owner's OK and would be stored only as an n8n credential.
