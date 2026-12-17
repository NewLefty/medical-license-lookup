# WP1 Foundation: test log

Tested 2026-12-01 against the live Supabase project `license-lookup-demo` and the n8n instance. Every adapter call went to the stub adapter (`License Lookup: Adapter Stub`), so no state site was contacted. Records are fake ("Stub Doctor One/Two").

Result: **all cases pass.**

## What was built

| Piece | Where |
|---|---|
| Tables, security rules, Realtime, timing trigger | `supabase/001_schema.sql` |
| 10-state seed (California `live = false` until the DCA key is approved) | `supabase/002_seed_states.sql` |
| Massachusetts row and `ma_borim` adapter type (added by the main session, not WP1) | `supabase/004_add_massachusetts.sql` |
| Database webhook: new `lookups` row posts to the Router, secret read from Supabase Vault | `supabase/003_router_webhook.sql`, `supabase/004_trim_router_secret.sql` |
| `License Lookup: Router` (n8n `qm92LOZGIFG7HrFD`, active) | `workflows/router.json` |
| `License Lookup: Keep-alive` (n8n `YOUR-KEEP-ALIVE-WORKFLOW-ID`, active, daily 9am) | `workflows/keep-alive.json` |
| `License Lookup: Adapter Stub` (n8n `YOUR-STUB-ADAPTER-WORKFLOW-ID`, active) | n8n only. Test stand-in, replaced by real adapters in WP4 |

Free plan check: the database webhook runs on `pg_net`, which is available on the free plan. It worked in every test below, so the spec's fallback (dashboard calls n8n directly) is not needed.

## Router cases

Each case is a lookup row inserted by hand. Time is `duration_ms`, from "searching" to the final status.

| # | Case | Input | Expected | Got | Time | Alert sent | Pass |
|---|---|---|---|---|---|---|---|
| 1 | Match | TX, last name smith | complete, 2 license rows | complete, 2 rows | 616 ms | no | yes |
| 2 | No match | IL, NOMATCHTEST | no_match, 0 rows | no_match, 0 rows | 521 ms | no | yes |
| 3 | Adapter reports failure | TX, FAILTEST (source_down) | error, plain message | error: "The state source is not responding right now. Try again in a few minutes." | 466 ms | yes | yes |
| 4 | Adapter crashes | FL, CRASHTEST | error, plain message | error: "The search hit an unexpected problem..." | 431 ms | yes | yes |
| 5 | State not live | CA, smith | error, not run | error: "This state is not live yet, so the search was not run." | 199 ms | yes | yes |
| 6 | Adapter returns bad data | KY, BADDATATEST (bad status, date, discipline) | error, no rows saved | error: "Results came back but could not be saved..." | 351 ms | yes | yes |
| 7 | Search added by a signed-in user (dashboard path) | WA, smith, as the owner's user | complete, 2 rows | complete, 2 rows | 429 ms | no | yes |

| 8 | Massachusetts (added by the main session as `live = false`, adapter `ma_borim`) | MA, smith | error, not run | error: "This state is not live yet, so the search was not run." | 130 ms | yes | yes |
| 9 | Recheck after adding the Massachusetts branch | TX, jones | complete, 2 rows | complete, 2 rows | 394 ms | no | yes |

Also seen during testing: three lookups added by a signed-in user from outside this session (most likely the dashboard session): TX match complete (413 ms), IL no match (295 ms), CO forced failure marked error (258 ms). All correct.

### Alerts only on real breakages (changed after the tests above, the owner's call)

Every failed search still gets `error` and a plain message on the dashboard. Only real breakages send the Telegram alert:

| Failure | Alert |
|---|---|
| Adapter crash | yes |
| Adapter returned data the database rejects | yes |
| Adapter says `parse_failed` (state page changed) or an unknown error code | yes |
| State has no adapter set up | yes |
| State not live | no |
| Adapter says `source_down`, `blocked` or `bad_input` | no |

| # | Case | Expected | Got | Pass |
|---|---|---|---|---|
| 10 | TX, FAILTEST (source_down) | error, no alert | error, no alert | yes |
| 11 | CA, smith (not live) | error, no alert | error, no alert | yes |
| 12 | FL, CRASHTEST | error, one alert | error, one alert naming FL | yes |

The bad-data alert uses the same filter as the crash case but was not re-run after this change.

The alert for case 3 arrived in the shared error alert workflow with the workflow name, the failing node ("Fail Execution"), the lookup ID, state, the plain message, and a link to the run.

## Webhook secret

| Case | Expected | Got | Pass |
|---|---|---|---|
| POST to the Router with no secret header | 403 | 403 | yes |
| POST with a wrong secret | 403 | 403 | yes |
| POST from the Supabase trigger with the Vault secret | accepted | 200, lookup processed | yes |

## Security rules (row-level security)

Run inside the database as the `anon` role (signed out) and as the `authenticated` role with the owner's user ID.

| # | Who | Tried | Expected | Got | Pass |
|---|---|---|---|---|---|
| 1 | Signed out | Read lookups | blocked | permission denied | yes |
| 2 | Signed out | Add a search | blocked | permission denied | yes |
| 3 | Signed in | Read states | allowed | 10 rows | yes |
| 4 | Signed in | Add a search already marked complete | blocked | row-level security violation | yes |
| 5 | Signed in | Add a search under someone else's ID | blocked | row-level security violation | yes |
| 6 | Signed in | Change a search's status | blocked | permission denied | yes |
| 7 | Signed in | Write a license row | blocked | permission denied | yes |
| 8 | Signed in | Delete searches | blocked | permission denied | yes |
| 9 | Signed in | Add a normal queued search | allowed | allowed, then completed (Router case 7) | yes |

Supabase security advisor after setup: one warning, "Leaked password protection disabled" (an Auth setting, not part of this schema).

## Keep-alive

| Case | Expected | Got | Pass |
|---|---|---|---|
| Manual run | reads one `states` row | returned 1 row (TX) in 126 ms | yes |

Runs daily instead of weekly. Supabase's Project Pausing page (checked 2026-12-01) says "a few user requests to the database each day" is what typically prevents a pause, so a weekly read could fall short.

## Notes and known limits

- **Secret with a line break.** The secret copied from the terminal carried an invisible trailing line break into Vault, while the n8n field dropped it. Migration 004 trims whitespace before sending, so the two always match.
- **Supabase secret key, not the legacy service role key.** n8n talks to Supabase with the new `sb_secret_` key in the `apikey` header (Supabase docs, checked 2026-12-01: legacy keys keep working until the end of 2026). The n8n credential only works on the Supabase project's domain.
- **If Supabase itself is down** when the Router tries to save, it can't mark the lookup error. The run fails and the alert fires, and the lookup stays at "searching". The dashboard's "Taking longer than expected" message and Retry button cover that case.
- **Duplicate calls** do nothing: the Router claims a lookup only while it is still "queued".
- **Test rows** from this log are still in the database (15 lookups, 8 license rows, including the 3 lookups from the dashboard session). Deleting them needs the owner's OK.
- **Two files numbered 004.** `004_trim_router_secret` (WP1) and `004_add_massachusetts` (main session) were both applied, in that order. The numbers clash, but nothing breaks.
- **WP4** swaps the six "Run Adapter" nodes (Socrata, mylicense, CA DCA, FL MQA, KY, MA BORIM) from the stub to the real adapters. Details in the shared notes file `wp1-foundation.md`.
