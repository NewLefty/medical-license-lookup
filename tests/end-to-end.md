# WP4 Integration: end-to-end test log

Tested 2026-12-01, 23:41 to 23:43 UTC. Each case is a lookup row inserted straight into the live Supabase `lookups` table, which fires the database webhook, the n8n Router and the real state adapter. Same path a dashboard search takes. No doctors' names in this log.

Result: **31 of 31 lookups passed** (30 planned cases plus one Washington rerun). Massachusetts passed all three cases and is now `live = true`.

## What changed

- The Router's adapter steps now call the real adapters:

| Router step | Adapter workflow | n8n ID | States |
|---|---|---|---|
| Run Adapter Socrata | License Lookup: Adapter Socrata | YOUR-SOCRATA-ADAPTER-WORKFLOW-ID | TX, IL, WA, CO, CT |
| Run Adapter mylicense | License Lookup: Adapter mylicense | YOUR-MYLICENSE-ADAPTER-WORKFLOW-ID | IN, NJ |
| Run Adapter FL MQA | License Lookup: Adapter FL MQA | YOUR-FL-MQA-ADAPTER-WORKFLOW-ID | FL |
| Run Adapter KY | License Lookup: Adapter KY | YOUR-KY-ADAPTER-WORKFLOW-ID | KY |
| Run Adapter MA BORIM | License Lookup: Adapter MA BORIM | YOUR-MA-BORIM-ADAPTER-WORKFLOW-ID | MA |
| Run Adapter CA DCA | License Lookup: Adapter Stub | YOUR-STUB-ADAPTER-WORKFLOW-ID | CA (off, never reached) |

- All five real adapters were unpublished in n8n, and n8n won't let an active workflow call an unpublished one, so each was published as is. Their content was not changed.
- Massachusetts `states.live` set to `true` before testing (the Router refuses states that are off) and left on after it passed.
- California stays `live = false`. Its Router step still points at the stub, which is now used only by that unreachable step and for test cases.
- Export: `workflows/router.json` (credentials stripped).

## Pacing

Each round ran one lookup per state at the same time, so no state ever had two lookups running at once. The next round started only after every state's lookup in the previous round had finished.

## Round 1: common surname ("smith", no first name)

The Router saves at most 25 records per lookup (adapter `limit` 25), so 25 means "25 or more matches".

| State | Source | Status | Records | Active | Discipline yes | Discipline unknown | With issue date | With link | Time |
|---|---|---|---|---|---|---|---|---|---|
| CO | open data | complete | 25 | 25 | 5 | 0 | 25 | 25 | 1.4 s |
| CT | open data | complete | 25 | 25 | 0 | 25 | 25 | 25 | 1.3 s |
| FL | search page | complete | 25 | 25 | 0 | 20 | 5 | 25 | 13.7 s |
| IL | open data | complete | 25 | 25 | 0 | 0 | 25 | 25 | 1.7 s |
| IN | search page | complete | 19 | 7 | 0 | 14 | 5 | 19 | 14.3 s |
| KY | search page | complete | 25 | 25 | 1 | 0 | 25 | 25 | 5.5 s |
| MA | search page | complete | 25 | 25 | 0 | 20 | 25 | 25 | 10.0 s |
| NJ | search page | complete | 25 | 13 | 0 | 20 | 5 | 25 | 13.6 s |
| TX | open data | complete | 25 | 25 | 1 | 0 | 25 | 25 | 1.3 s |
| WA | open data | complete | 25 | 25 | 0 | 0 | 25 | 25 | 1.5 s |

All 244 records passed the database's checks for status, degree, discipline, source method and date format.

## Round 2: license number (one number taken from that state's round 1 results)

"Right license" means every saved record's license number equals the number searched.

| State | Status | Records | Right license | Time |
|---|---|---|---|---|
| CO | complete | 1 | yes | 1.6 s |
| CT | complete | 1 | yes | 1.4 s |
| FL | complete | 1 | yes | 6.9 s |
| IL | complete | 1 | yes | 1.9 s |
| IN | complete | 1 | yes | 5.3 s |
| KY | complete | 1 | yes | 1.3 s |
| MA | complete | 1 | yes | 2.5 s |
| NJ | complete | 1 | yes | 5.8 s |
| TX | complete | 1 | yes | 1.5 s |
| WA | complete | 1 | yes | 26.0 s |
| WA rerun | complete | 1 | yes | 1.1 s |

The first Washington run took 26 seconds. The Supabase call log shows the webhook was delivered at once, so the wait was inside the adapter's call to data.wa.gov. The rerun a minute later took 1.1 seconds, so it looks like a one-off slow reply from the state's open data service, not a pattern. Worth watching during walkthroughs.

## Round 3: no-match surname (a made-up name)

| State | Status | Records | Time |
|---|---|---|---|
| CO | no_match | 0 | 1.0 s |
| CT | no_match | 0 | 1.3 s |
| FL | no_match | 0 | 4.1 s |
| IL | no_match | 0 | 7.1 s |
| IN | no_match | 0 | 4.5 s |
| KY | no_match | 0 | 1.1 s |
| MA | no_match | 0 | 0.9 s |
| NJ | no_match | 0 | 6.2 s |
| TX | no_match | 0 | 1.3 s |
| WA | no_match | 0 | 1.2 s |

## Timing summary

Time is from "searching" to the final status, stamped by the database.

| Case | Fastest | Median | Slowest |
|---|---|---|---|
| Common surname, open data states (5) | 1.3 s | 1.4 s | 1.7 s |
| Common surname, search page states (5) | 5.5 s | 13.6 s | 14.3 s |
| License number (10, using the WA rerun) | 1.1 s | 1.8 s | 6.9 s |
| No match (10) | 0.9 s | 1.3 s | 7.1 s |

Every lookup finished well inside the dashboard's 2-minute "taking longer than expected" window.

## Alerts

No Telegram alerts fired during these tests. The last alert from the Router was the planned crash test at 23:39 UTC, before wiring.

## Known limits seen here

- **25-record cap.** Common surnames return 25 records, the Router's limit. A first name narrows the search.
- **Detail pages are capped at 5 per lookup** (spec rule). In Florida, Indiana and New Jersey that means issue dates (and Indiana and New Jersey discipline) for the first 5 records only; the rest show blank dates and "unknown" discipline. Massachusetts gets issue dates for all records from its search, with discipline for the first 5.
- **Connecticut has no discipline field**, so every Connecticut record shows "unknown".
- **Illinois discipline** came back "no" for all 25 records in this sample, from the data set's `ever_disciplined` column.
- **Washington open data** answered slowly once (26 s). See round 2.

## Not covered here

- Searches from the live dashboard (https://license-lookup.netlify.app) against the real adapters. The dashboard session tested the full path with the stub; one search per state from the live site would close the loop.
- First-name and city filters through the Router (each adapter's own test log covers them).

## 2026-12-01 update: result order saved (result_rank)

Problem: the search-page adapters (IN, NJ, FL, MA) return their up-to-5 records with full details first, but `licenses` had no position column. The dashboard sorted by status, then last name, so for a common surname the detailed rows landed in random spots.

Fix:
- Migration `supabase/005_licenses_result_rank.sql` adds `result_rank` (nullable integer) to `licenses`, with an index on (lookup_id, result_rank). Applied to the live project.
- The Router's Save Licenses step sets `result_rank` to each record's position in the adapter's list (1 for the first). The published Router version was checked and includes the change.
- Rows saved before this change have no rank.

Retest (23:54 UTC), one Indiana "smith" lookup:

| Check | Result | Pass |
|---|---|---|
| Status | complete, 19 records, 11.0 s | yes |
| Every row has a rank | 19 of 19, ranks 1 to 19, no gaps or repeats | yes |
| Rows with an issue date | ranks 1, 2, 3, 4, 5 | yes |
| Rows with discipline filled in | ranks 1, 2, 3, 4, 5 | yes |

The dashboard still needs to sort by `result_rank` (dashboard session).

## Test rows

These lookups (31 above plus the Indiana retest) and their license records are still in the database, along with the earlier WP1 test rows. Deleting them needs the owner's OK.
