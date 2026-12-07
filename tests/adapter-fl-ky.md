# Test log: Florida MQA and Kentucky adapters (WP2d)

Tested 2026-12-01 on the live n8n instance. Each run used `n8n_test_workflow` with method "pinned": the test input is pinned on the trigger and the web requests run live against the state sites. The two "simulated block page" runs pin a fake challenge response in place of the site instead, so no site was touched for those.

Counts only. No doctors' names are recorded here.

## Workflows

| Workflow | n8n ID | Folder | Export | Nodes |
|---|---|---|---|---|
| License Lookup: Adapter FL MQA | `YOUR-FL-MQA-ADAPTER-WORKFLOW-ID` | License Lookup Demo | `workflows/adapter-fl-mqa.json` | 25 |
| License Lookup: Adapter KY | `YOUR-KY-ADAPTER-WORKFLOW-ID` | License Lookup Demo | `workflows/adapter-ky.json` | 12 |

n8n validation on the final versions: 0 errors, 0 warnings for both. Exports contain no credentials (neither workflow uses any).

Both return one item: `{ ok, results, error, error_detail }`. On success `error` and `error_detail` are `null`, matching the Socrata adapter so the Router sees one shape.

## Florida MQA

| Case | Input | Result | Pass |
|---|---|---|---|
| Common surname | last "Wilson", limit 25 | ok, 25 results (capped at limit). 22 Active, then 3 Expired. 13 MD, 12 DO. All last names exact. Top 5 enriched from their license pages (issue date, expiry, address, discipline). 40 rows read (first page of each board). | Pass |
| First name prefix | last "wilson", first "jo" | ok, 18 results from 18 rows. Every first name starts with "Jo". 10 Active first, then 1 Other (deceased) and 7 Expired. Suffix "III" kept in full name and left out of last name. | Pass |
| License number | "ME70188" | ok, 1 result, license matches exactly, enriched. The site jumps straight to the license page for an exact hit; the workflow handles that. | Pass |
| License number, lower case | "me146299" | ok, 1 result, exact match, suffix handled. | Pass |
| License number, digits only | "70188" | ok, 1 result (searched as ME70188 and OS70188; only the MD exists). | Pass |
| No match | last "Zzqxv" | ok, 0 results, no error. | Pass |
| Malformed | last "Sm1th&lt;script&gt;" | `bad_input`, no request sent to the site. | Pass |
| Malformed | license "ME 70188!", limit 0 | `bad_input`, no request sent. | Pass |
| Simulated block page | 403 "Just a moment..." in place of the search page | `blocked`, stopped before any search. | Pass |

Final-version execution IDs: 106414, 106415, 106416, 106417 (regression after the last code change), plus 106393, 106398, 106402, 106405, 106411, 106412 earlier in the session.

Requests per lookup: 1 page load for the form token, 2 searches (one per board), up to 5 license pages. At most 8, each at least 1.1 seconds apart (measured: 2 searches in 1.6 s, 5 license pages in 5.2 s). A full lookup takes about 10 seconds; a no-match lookup about 3.5 seconds.

Board codes read from the search form on 2026-12-01: Board of Medicine 15 (Medical Doctor 1501), Board of Osteopathic Medicine 19 (Osteopathic Physician 1901).

CSV export: tested. It needs no token and returns every row in one request, but it has no license-page IDs, and those IDs cannot be worked out from the license number. Without them the 5 detail pages can't be opened, so the CSV can't give the same fields. Not used.

## Kentucky

| Case | Input | Result | Pass |
|---|---|---|---|
| Common surname | last "Wilson", limit 25 | ok, 25 results (capped) from 103 doctors on the page. All Active (enough Active matches to fill the cap). 21 MD, 4 DO. 2 with board action on file. All last names exact. | Pass |
| First name prefix | last "wilson", first "j", limit 10 | ok, 10 results, every first name starts with "J". One board order PDF link carried into `discipline_note`. | Pass |
| License number | "62560" | ok, 1 result, exact match. | Pass |
| No match | last "Zzqxv" | ok, 0 results, no error. | Pass |
| Malformed | no last name and no license number | `bad_input`, no request sent. | Pass |
| Malformed | last "Sm1th&lt;script&gt;" | `bad_input`, no request sent. | Pass |
| Simulated block page | 403 "Just a moment..." in place of the list page | `blocked`, stopped. | Pass |

Final-version execution IDs: 106418, 106419, 106420, 106421, plus 106342, 106343, 106344, 106345, 106347, 106413 earlier in the session.

Requests per lookup: exactly 1 (https works, so no http fallback is needed). About 0.4 to 2 seconds.

## Standard record check

Checked with a script on the Kentucky surname run and by reading every record in the Florida runs:
- All 24 fields present, in the spec's order, on every record.
- `status` only uses Active, Expired, Inactive, Suspended, Revoked, Probation, Other. `status_raw` keeps the state's text.
- Dates are `YYYY-MM-DD` or `null`.
- `discipline` is yes, no or unknown. `degree` is MD, DO or null.
- `source_method` is `search_page`. `source_url` opens that doctor's record on the board site.
- Results sorted Active first, then last name, then first name.

## Fixed during testing

1. Kentucky: the page text sits in the response field `data`, not `body`. The first run fell through to `parse_failed` (which showed that safety net works). Fixed.
2. Florida: license numbers came back with the link address attached. Fixed.
3. Florida: on license pages with a "Qualifications" row (one label with two values) the labels and values shifted, giving one doctor wrong dates. The page's label/value list is now read in order as one block. Fixed and re-tested on that doctor.
4. Florida: names stored all in lower case, and "III" followed by a comma, were not proper-cased. Fixed.

## 2026-12-01 follow-up: which records get license-page details

Checked after the Indiana adapter was found opening detail pages for the wrong records. Florida does not have that problem, so no change was made.
- Florida sorts first (Active first, then last name, then first name), caps at the limit, then opens license pages for the top 5 of that final list, and returns the list in that same order.
- Live retest on the published version (published version ID matches the draft) with last "Smith", limit 25: 25 results. Records 1 to 5 all carry license-page data (issue date, expiry, discipline), and each page's license number matches its record. Records 6 to 25 are list-only. Returned order equals the sorted order. Execution 106538.
- `workflows/adapter-fl-mqa.json` already matches the published workflow exactly, so it was left as is.
- Kentucky opens no detail pages: every record's full details come from the one list page, so it is unaffected.

## Known limits

- **Florida shows 20 results per page per board, and the adapter reads only the first page of each.** That is up to 20 MD and 20 DO rows, alphabetical by first name. For a common surname with no first name, results come from that slice (Wilson: 40 of 293 rows on the site). Adding a first name narrows the search on the site itself, so all matches fit. Reading more pages would need extra page requests tied to the site session; not built.
- Florida: only the top 5 results get license-page details. The rest have list fields only: issue date and expiry `null`, discipline `unknown`, city from the list, no state or zip.
- Florida: county is not on the license page, so `county` is always `null`. `last_renewed_date` and `obtained_by` are `null` in both states.
- Florida: searches cover the full Medical Doctor and Osteopathic Physician licenses only, not limited licenses, residents or other certificates.
- Florida: a digits-only license number is searched as both ME and OS, so it can return two different doctors.
- Florida: a block page on a license page is detected after the (at most 5) license-page requests finish, because they run as one paced step. The search pages are checked before any license page is opened.
- Kentucky: `county` is the board's "Practice County", which can be a Kentucky county even when the address is out of state. "Out of State" and "None/Retired" become `null`.
- Kentucky: `issue_date` comes from "Year Licensed in KY", which the site gives as a full date. `license_type` comes from the status text ("Physician" or "Residency"); "Residency" maps to status Other.
- Kentucky: short or common surnames return big pages (the site matches the start of the name, so "wil" returned 416 doctors and about 1 MB). Still one request; the exact match happens in the workflow.
- Pacing is enforced within one lookup. Two lookups started at the same moment are not coordinated with each other; that would sit in the Router. During testing, back-to-back runs started a few seconds apart, with one gap of about half a second between the end of one Florida run and the start of the next.
