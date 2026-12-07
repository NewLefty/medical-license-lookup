# Test log: License Lookup: Adapter mylicense (IN, NJ)

Work package WP2b. Tested 2026-12-01 on the live state sites.

- Adapter workflow: `License Lookup: Adapter mylicense`, n8n ID `YOUR-MYLICENSE-ADAPTER-WORKFLOW-ID`, folder "License Lookup Demo".
- Test harness: `License Lookup: Test harness mylicense`, n8n ID `PcM67MEMzxTEwQiw`, same folder. It holds the exact inputs for every case below and runs them one at a time with a 2-second pause between lookups. Run it from n8n to repeat these tests.
- Export: `workflows/adapter-mylicense.json` (no credentials; this adapter uses none).
- n8n validation: 0 errors. 5 notices, all for the intended "Execute Once" setting on the return nodes, which makes sure the adapter always returns exactly one item.

## Results (final run, harness execution 106394)

All 11 cases pass. Counts only; no doctors' names recorded here.

| # | Case | Input | Expected | Result | Records | With detail page | Time |
|---|---|---|---|---|---|---|---|
| 1 | IN common surname | last name "smith" | ok, several matches | PASS | 19 (7 active) | 5 | 10.2 s |
| 2 | IN license number | one license number taken from case 1 results | ok, 1 match | PASS | 1 | 1 | 4.2 s |
| 3 | IN no match | last name "zzqxvw" | ok, 0 results | PASS | 0 | 0 | 3.9 s |
| 4 | IN malformed | last name "Sm1th!" | bad_input | PASS | 0 | 0 | 0.1 s |
| 5 | IN first-name prefix (extra) | "smith", first name "Rebec" | ok, every first name starts with "Rebec" | PASS | 2 | 2 | 7.7 s |
| 6 | NJ common surname | last name "smith" | ok, several matches | PASS | 25 (13 active), capped at limit 25 from 36 matches | 5 | 12.2 s |
| 7 | NJ license number | one license number taken from the NJ results | ok, 1 match | PASS | 1 | 1 | 4.7 s |
| 8 | NJ board action (extra) | license number of a suspended NJ license with a public board action | ok, discipline "yes" | PASS | 1, discipline "yes", note "Status change reason: Board Order" | 1 | 4.7 s |
| 9 | NJ no match | last name "zzqxvw" | ok, 0 results | PASS | 0 | 0 | 3.0 s |
| 10 | NJ malformed | no last name and no license number | bad_input | PASS | 0 | 0 | 0.1 s |
| 11 | NJ one-letter city (extra) | "smith", city "a" | bad_input (NJ needs 2+ characters) | PASS | 0 | 0 | 0.1 s |

Malformed inputs are rejected before any request is sent to a state site.

## 2026-12-01 follow-up: detail records in the dashboard

Report from the dashboard test: for Indiana "Smith", the first two active records shown had no detail data while records 3 to 7 did.

Checked the adapter's own output in the production runs the dashboard triggered (executions 106484 NJ "smith", 106487 IN "smith", 106534 IN "Smith", plus a license search and a no-match). In every run the adapter sorts first (active first, then last name, then first name), opens detail pages for the first 5 of that final order, and returns the list in that same order: records 1 to 5 carry issue date, expiry and discipline, records 6 onward don't. The published (active) version is identical to `workflows/adapter-mylicense.json`.

So the reordering happens after the adapter returns, when the license rows are saved or read back for the dashboard. No adapter change was made.

## What the checks covered

A script checked every record of every case against the contract:

- The return item has exactly `ok`, `results`, `error`, `error_detail`. On success `error` and `error_detail` are null (this matches the Socrata adapter's output).
- Every record has exactly the 24 standard record fields, in the spec's order.
- `status` is one of Active, Expired, Inactive, Suspended, Revoked, Probation, Other. `degree` is MD, DO or null. `discipline` is yes, no or unknown. `source_method` is `search_page`.
- All dates are `YYYY-MM-DD` or null.
- Name searches: every record's last name equals the searched name exactly (no "Smithson" or "Smith-Hams"). First-name searches: every first name starts with the given text.
- Results are sorted active first, then by last name, then first name.
- Discipline on detail-page records: Indiana 8 of 8 "no"; New Jersey 6 "no" and 1 "yes" (case 8).

## Bugs fixed from the old Indiana flow

- Sent only the first cookie. Now sends the full cookie string from the search page on every later request.
- Opened only the first result. Now opens up to 5 detail pages per lookup.
- Hard-coded name and city. Now every search value comes from the adapter's inputs.

One bug was found and fixed during testing: n8n's HTML reader upper-cases Indiana's section headings, so the first run returned discipline "unknown" for Indiana. The check is now case-insensitive and Indiana returns "no" where the Litigation Information section is empty.

## Site behavior confirmed on 2026-12-01

- Indiana profession value is "Medical Licensing Board"; New Jersey's is "Medical Examiners". Both are exact option values on each form.
- Neither site served a CAPTCHA or challenge. Indiana's empty `Recaptcha1` hidden field is sent as the form has it; no CAPTCHA script loads.
- The search POST returns a redirect to `SearchResults.aspx`; no new cookies are set after the first page.
- New Jersey's detail page uses different field IDs from Indiana's (`full_name`, `license_no`, `sec_lic_status`, `issue`, `expiration_date`, `changeReason`), so each state has its own detail parser. Indiana's IDs were the same on 3 different records.
- Detail pages only open inside the search session. Opened later without the session they show an error, so `source_url` points to the board's search page, not the detail page.

## Request pacing

Each lookup makes at most 8 requests to one host: search page, search POST, results page, then up to 5 detail pages. There is a 1-second wait before the POST, before the results page and before the first detail page, and detail pages go out one every 1.1 seconds.

## Known limits

- **First results page only.** The sites show 40 rows per page in alphabetical order. The adapter reads page 1, so a very common surname returns the first alphabetical slice (for "smith" in New Jersey, first names starting A to C). Adding a first name narrows the search on the site itself.
- **Details for the top 5 only.** The first 5 records (after sorting) get issue date, expiry, last renewed, method, county and discipline. The rest come from the results grid: name, license number, type, status, city and state, with dates null and discipline "unknown".
- **New Jersey gives less.** No zip, county, last renewed date or method. Names come as one string ("FIRST MIDDLE LAST"), so the split into first, middle and last is a best guess; the last name is taken as the searched name.
- **License types kept.** Indiana: Physician, Osteopathic Physician, the two Provisional types, International Trained Physician. New Jersey: Medical Doctor, Doctor of Osteopathic Medicine, and the IMLCC and INTL temporary variants. Controlled-substance registrations (CSR, CDS), physician assistants and training permits are left out.
- **Status mapping.** States' labels like "Deceased", "Pending", "Reinstatement Pending" and "Superseded" map to Other; `status_raw` keeps the exact text.
- **Not tested live:** the `blocked`, `source_down` and `parse_failed` paths. They are built (a challenge page, HTTP 403, or known challenge markers return `blocked` and stop; no response, HTTP 429 or 5xx return `source_down`; any other unexpected page returns `parse_failed`), but none of these conditions could be produced safely on the real sites.
- **Not seen live:** an Indiana record with litigation on file, so Indiana's discipline "yes" path is untested. New Jersey's "yes" path is tested (case 8).
- **Pacing is per lookup.** If the Router ran two lookups for the same state at the same moment, the two together could exceed 1 request per second to that host. Running lookups one at a time per state avoids this.
