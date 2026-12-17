# Test log: License Lookup: Adapter MA BORIM (WP2c)

Tested 2026-12-01 on the self-hosted n8n instance. Workflow ID `YOUR-MA-BORIM-ADAPTER-WORKFLOW-ID`, in the n8n folder "License Lookup Demo". Export: `workflows/adapter-ma-borim.json`.

**Result: 11 of 11 cases pass.** All 5 required cases (common surname, license number, no match, malformed input, simulated block page) pass, plus 6 extra checks. n8n validation: 0 errors, 0 warnings.

## How it was tested

- Each run used n8n's test runner with the inputs pinned on the trigger node, the same way the Router will call it.
- Live runs called the Massachusetts board's search service for real: one search request per run, plus at most 5 profile requests, paced 1.1 seconds apart (checked from node timings). Malformed inputs stop before any request is made.
- The simulated cases pinned a fake answer on the search or profile step instead of calling the service.
- A script read each execution through the n8n API and checked every returned record: exactly the 24 standard record fields in the spec order, status one of the 7 allowed values, degree `MD`, `DO` or null, discipline `yes`, `no` or `unknown`, dates as `YYYY-MM-DD`, last name matching exactly, first name matching as a prefix, city and license number matching, source URL on findmydoctor.mass.gov, and active licenses sorted first. No record failed any check.
- Counts only. No doctors' names are recorded here.

## Results

| Case | Service called | ok | error | Records | Active | Discipline (yes / no / unknown) | Requests (search + profiles) | Result | Execution | Time (ms) |
|---|---|---|---|---|---|---|---|---|---|---|
| Common surname (Smith) | live | true | none | 25 | 25 | 0 / 5 / 20 | 1 + 5 | Pass | 106452 | 6252 |
| License number (a record with a board action) | live | true | none | 1 | 0 | 1 / 0 / 0 | 1 + 1 | Pass | 106453 | 1545 |
| No-match name | live | true | none | 0 | 0 | none | 1 + 0 | Pass | 106454 | 333 |
| Malformed: digit and "!" in last name | no | false | bad_input | 0 | 0 | none | 0 | Pass | 106455 | 10 |
| Simulated block: search answers with a CAPTCHA challenge page (status 200) | pinned | false | blocked | 0 | 0 | none | 0 live | Pass | 106457 | 19 |
| Extra: surname, first-name prefix "j" and city "boston", all lower case | live | true | none | 5 | 2 | 0 / 5 / 0 | 1 + 5 | Pass | 106456 | 5989 |
| Extra: search answers 403 | pinned | false | blocked | 0 | 0 | none | 0 live | Pass | 106458 | 17 |
| Extra: search fine, profile answers with a CAPTCHA page | pinned | false | blocked | 0 | 0 | none | 0 live | Pass | 106459 | 1025 |
| Extra: search answers 503 | pinned | false | source_down | 0 | 0 | none | 0 live | Pass | 106460 | 25 |
| Extra: search answers an HTML page, not JSON | pinned | false | parse_failed | 0 | 0 | none | 0 live | Pass | 106461 | 17 |
| Extra: unsupported state (ZZ) | no | false | bad_input | 0 | 0 | none | 0 | Pass | 106462 | 9 |

Notes on the numbers:
- "Smith" matched 269 full licenses exactly (323 before the exact-name filter, since the service matches "contains"). The adapter returns the first 25 after sorting active licenses first.
- The first-name and city case returned the same 5 records an offline run of the parser predicted from a saved response.
- The license-number case confirms the discipline note: the profile's Massachusetts board action (date and action) comes through as the note, and the status "Suspension" maps to `Suspended`.
- Live runs with 5 profiles take about 6 seconds: 1 second pause after the search, then 5 profile requests 1.1 seconds apart. Runs without profiles finish in under 2 seconds.

## Request format (confirmed 2026-12-01)

- Search: `POST https://api.medboard.mass.gov/api-public/search`, JSON body. By name: `{licenseMetaId, firstName, lastName, specialties, cities, showOnlyAuthorizedForHerbalTherapy, searchType: "BY_PHYSICIAN_NAME"}`. By number: `{licenseMetaId, licenseNumber, showOnlyAuthorizedForHerbalTherapy, searchType: "BY_LICENSE_NUMBER"}`. Field names read from the findmydoctor.mass.gov page script (`main-YRVMGZWH.js`).
- `licenseMetaId` 1 is "Physician Full License" (`GET /search/get-metadata`). The other types are 2 "Physician Limited License" and 7 "Full Acupuncture License".
- Profile: `GET /search/physician-profiles/{license number}`. Discipline sits in `disciplinaryAndCriminalActions` (four lists: Massachusetts board, other state boards, health care facilities, criminal).
- The service matches first and last names as "contains" (a first name of "jo" returned a superset of the prefix matches), so sending the first name is safe and the adapter applies the exact rules afterwards.

## What the adapter returns

One item: `ok`, `results`, `error`, `error_detail`. On success `error` and `error_detail` are both null, the same four fields as the other adapters.

## Known limits

- **Full licenses only.** The search uses "Physician Full License". Limited licenses (residents and fellows in training) are a separate type and would need a second search request; left out to keep traffic to one search per lookup.
- **Discipline** is `yes` or `no` only for the first 5 records (from their profiles) and `unknown` for the rest. Malpractice payments are on the profile but are not counted as discipline.
- **Blocked profile pages** are detected after the profile step finishes, so up to 5 profile requests may already have gone out before the adapter returns `blocked`. The search step stops at once.
- **Names** come from one full-name field. The adapter splits it into first, middle and last using the searched last name (so multi-word surnames work), and drops suffixes such as Jr or III from the split. `full_name` keeps the board's text as is.
- **Address** is the business address only. About 3 in 10 records have none (77 of the 269 exact "Smith" matches), so city, state and zip are null there, and a `city` filter drops those records. County is not given.
- **obtained_by** is null; the board does not publish it. `last_renewed_date` is the board's "Latest Issue Date".
- **Dates** arrive as UTC timestamps and are converted to Massachusetts calendar dates.
- **source_method** is `search_page` to match the Massachusetts row in the `states` table, even though the adapter calls the JSON service behind the page.
- **No retries.** A timeout or network error returns `source_down` on the first failure, to keep traffic low on an undocumented service.
- **Terms:** the BORIM terms page could not be read (mass.gov blocks automated fetches), as noted in the research. The adapter sends only what the public page sends, with User-Agent `LicenseLookupDemo/1.0`.

## 2026-12-01: Profile order check (after the Indiana finding)

Checked whether the up to 5 profiles opened for discipline are the top 5 records as finally returned. They are, and no change was needed.

- The adapter sorts first (active first, then last name, then first name), cuts the list to `limit`, flags the first 5 for profiles, then puts those 5 back in front of the rest. The returned order matches the sorted order exactly.
- The published (active) version in n8n is identical to `workflows/adapter-ma-borim.json` (same version for draft and published), so the export was left as is.
- Live retest, common surname (Johnson), execution 106537: 25 records, discipline set on positions 1 to 5 (all "no"), "unknown" on 6 to 25, all 5 profile requests answered 200, order identical to the sorted list. 1 search plus 5 profiles, 6132 ms. Pass.
- Same check on earlier runs: Smith (106452) and the mixed-status case (106456: 2 active, then 3 expired) both had discipline on the top 5 and active records first. A Router call on the published version (106483, 25 records) did too.

## 2026-12-04: Massachusetts now refuses automated requests

A dashboard search on 2026-12-04 (n8n execution 106574) came back `blocked`. The board's search service answered 403 Forbidden from its Amazon load balancer, with a plain "403 Forbidden" page, in 229 ms.

- The same request sent from a different computer and network, with the same User-Agent, also got 403. One metadata request and one no-match search were sent. So the block is not tied to the n8n server's address.
- The public Find My Doctor page still works in a normal browser: the same metadata request answers 200 there.
- Reading: the board has started refusing automated clients at its firewall. The adapter behaved as designed (it returned `blocked` after one request and did not retry).
- Not done, on purpose: posing as a browser (browser User-Agent, copied browser headers) to get past the block. The spec's site rules forbid working around a block.
- Massachusetts lookups will return "blocked" until the board allows automated access again or gives permission. No change was made to the workflow or to the `states` table.
- Follow-up, same day: on the owner's call, Massachusetts was set to `live = false` in the `states` table, with a note saying why (`supabase/006_massachusetts_off.sql`). It no longer appears in the dashboard's state picker. The demo runs with 9 live states.
