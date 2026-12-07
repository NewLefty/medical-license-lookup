# Test log: Dashboard (WP3)

Tested 2026-12-01. Live site: https://license-lookup-demo.netlify.app (private, sign-in required; not linked to Git). Source: `dashboard/`.

**Result: all checks pass.** Every screen works with real Supabase data on the deployed site, and signed-out visitors can't see the app or the data.

## What was built

- Plain static site: `index.html`, `styles.css`, `app.js`, `config.js`, plus `tokens.css`, fonts and the mark copied from the ClickConvrt design system (v1.4).
- supabase-js 2.120.0 from jsDelivr, pinned with an integrity hash so a changed file is refused.
- `config.js` holds only the project URL and the publishable key. No other keys anywhere in the folder (scanned before each deploy).
- Screens: Sign in (no sign-up link), Search with live results, History, States. Footer on every screen with the demo disclaimer and the Illinois ODbL attribution.
- noindex meta tag, `robots.txt` that disallows everything, and an `X-Robots-Tag: noindex, nofollow` header from `_headers`. `_headers` also sets a content security policy that only allows the site itself, jsDelivr for the library, and this Supabase project.
- `mock.js` is local test data. It loads only on localhost with `?mock` in the address and never on the live site (checked).

## How it was tested

1. **Mock data, local preview** (built-in browser, `python3 -m http.server` on port 8787 from `.claude/launch.json` entry `license-lookup-dashboard`). Mock options: `?mock`, `?mock=signedin`, `empty`, `fail`, `nolive`, and `&slow=8` to show the slow state after 8 seconds instead of 2 minutes.
2. **Real data, deployed site.** Donald signed in himself on the live site in the built-in browser. Searches ran through the real `lookups` table, the database webhook, the n8n Router and back through Realtime. At test time the Router still pointed at the stub adapter (WP4 wires the real ones), so the records are stub records, but every step of the dashboard's own path was real.
3. **Signed-out checks** with the publishable key and no login: direct requests to `states`, `lookups` and `licenses` all return "permission denied". Supabase auth settings report sign-ups disabled.

## Results

| Area | Check | Data | Result |
|---|---|---|---|
| Sign in | Empty form shows "Enter your email and password." and focuses the empty field | Mock | Pass |
| Sign in | Wrong password shows "That email and password don't match an account." | Mock | Pass |
| Sign in | Correct sign-in opens Search | Real (Donald) | Pass |
| Signed out | Live site shows only the sign-in screen; app and data hidden | Real | Pass |
| Signed out | `?mock=signedin` on the live site still shows sign-in (test mode is local only) | Real | Pass |
| Signed out | REST requests without a login return "permission denied" on all three tables | Real | Pass |
| Sign out | Returns to sign-in, clears results and history from the page, removes the stored session, focuses the email field | Mock and real | Pass |
| Sign out | Reloading `#history` after sign-out shows sign-in with nothing rendered | Real | Pass |
| Search | State list comes from `states` where `live = true` (9 states; California hidden until its key is approved) | Real | Pass |
| Search | No state: "Choose a state." | Mock | Pass |
| Search | No last name or license number: "Enter a last name or a license number.", both fields marked | Mock | Pass |
| Search | Digits in a name, or a slash in a license number, are caught before a lookup is saved | Mock | Pass |
| Search | A second search in a state that already has one running is held back with a plain message (the state sources are paced per lookup) | Mock | Pass |
| Search | City field hidden for Washington (no address data), shown for the others | Mock | Pass |
| Search | Saves a lookup, shows it at the top as "Waiting to start" / "Searching", then the records arrive by Realtime | Real | Pass (Texas, 2 stub records) |
| Search | No-match message | Real (stub `NOMATCHTEST`) | Pass |
| Search | Error message shows the Router's plain message and a Retry button | Real (stub `FAILTEST`) | Pass |
| Search | "Taking longer than expected" with Retry after the slow limit | Mock (`Slow`, 8 s limit) | Pass |
| Search | Retry starts a fresh lookup with the same inputs | Mock | Pass |
| Search | Live updates off: header says so and the page checks pending lookups every 10 seconds instead | Mock (`nolive`) | Pass |
| Search | Header shows "Live updates on" once Realtime connects | Real | Pass |
| Tiles | Lookups, records found and average time for the last 7 days match a direct database count (10, 6, 398 ms shown as "Under 1 s") | Real | Pass |
| Tiles | Empty: 0, 0, "None yet". Load failure: "The summary didn't load." | Mock | Pass |
| History | Newest first, all past lookups | Real (10 rows) | Pass |
| History | Open a row to load its license records; focus stays on the row button | Real | Pass |
| History | Filter by state and by status; "No lookups match these filters." when empty | Mock | Pass |
| History | Empty: "No lookups yet." Load failure: message with Try again | Mock | Pass |
| States | All 10 states with source link, method, fields, notes, live flag; Illinois shows its attribution | Real | Pass |
| Footer | Disclaimer and Illinois ODbL attribution on sign-in and every app screen | Real | Pass |
| Phone | At 390 x 664 the Search button is fully on the first screen (bottom edge at 574 px) | Mock | Pass |
| Phone | No sideways scroll at 390 px on Search, History and States | Mock | Pass |
| Phone | License tables turn into stacked records below 900 px wide, including inside History | Mock | Pass |
| Robots | `robots.txt` disallows all, noindex meta and header present on the live site | Real | Pass |
| Console | No errors on the live site, signed in or out | Real | Pass |

## Accessibility baseline (website-standards skill)

- Skip link to the main content (points at the sign-in form when signed out).
- Visible labels on every field, inline errors announced as alerts, invalid fields marked.
- Focus rings on keyboard focus, never removed. Buttons and links at least 44 px tall.
- `aria-current="page"` on the active tab, `aria-expanded` on History rows.
- Search progress and results announced in a polite live region.
- Links to state board records open in a new tab and say so to screen readers.
- One heading 1 per screen. The only motion is the small spinner while a search runs, and it stops under reduced motion.

## Known limits

- **Slow state not seen on real data.** No real lookup stayed pending long enough. The same code path was tested on mock data with a shorter limit.
- **Records are stub data until WP4** points the Router at the real adapters. The dashboard reads the standard record, so nothing on the page should need to change.
- **City rule is hard-coded:** every state but Washington shows the city field. The `states` table has no column for it. If an adapter changes, update `NO_CITY_STATES` in `app.js`.
- **History loads 50 at a time** with a Show more button.
- **Average time** counts finished lookups that have a duration. The database fills the duration, so lookups saved before that trigger existed would be left out.
- **Each Netlify production deploy uses credits.** Six deploys were made for this build. Donald approved each one after the first two, for the changes in the change log.

## Change log

### 2026-12-01: "See state record" for search-page states

Search-page states that open at most 5 detail pages per lookup (Indiana, New Jersey, Florida, Massachusetts) return the other records with no issue date, expiry or discipline. The state does publish those; the lookup just didn't open the page. The dashboard used to show "Not published" there, which read as if the state hides it.

- Records from those states now show **See state record** for a missing date or unknown discipline, and a note under the results: "Full details load for the top 5 results. Open the state record for the rest." The note shows when a lookup has more than 5 records.
- Open-data states keep **Not published**, since a blank there really means the data set doesn't include it (for example Connecticut discipline).
- Kentucky counts as full detail: its one results page carries every field, so it keeps "Not published".
- The rule reads `source_method` and `adapter` from the `states` table, so a new search-page state picks it up without a code change. Kentucky's adapter (`ky`) is the one exception, listed in `FULL_DETAIL_ADAPTERS` in `app.js`.

| Check | Data | Result |
|---|---|---|
| Indiana, 8 records: last 3 show "See state record" for dates and discipline, note shown | Mock (last name "Many") | Pass |
| Kentucky and Connecticut, same 8 records: "Not published", no note | Mock | Pass |
| Indiana "Smith" on the live site: 19 records, top 5 with dates and discipline, the other 14 show "See state record" for issued, expires and discipline, note shown | Real | Pass |
| Texas "Garcia" on the live site: 25 records, all dates present, no top-5 note | Real | Pass |

### 2026-12-01: License rows in the adapter's order

Search-page adapters return their 5 detailed records first, but the dashboard sorted every lookup's rows by status, then last name. With a common surname every row ties, so the detailed rows landed in random spots.

- Rows now sort by `licenses.result_rank` (1 = first in the adapter's list), lowest first. The Router fills it.
- Rows without a rank (saved before the column existed) fall back to the old order: active first, then last name.
- The same sort is used everywhere rows appear: Search results, a History row when opened, and rows arriving by Realtime. The database query asks for the same order.

| Check | Data | Result |
|---|---|---|
| Indiana, 8 records saved in reverse order with ranks 1 to 8: Search and History both show ranks 1 to 5 (with dates) first, then the 3 "See state record" rows | Mock (last name "Many") | Pass |
| Indiana "Smith" searched on the live site: 19 records, rows 1 to 5 have issue dates and discipline, rows 6 to 19 all show "See state record", note shown | Real | Pass |
| Same lookup opened from History: same order, top 5 dated, other 14 "See state record" | Real | Pass |

### 2026-12-01: "Send to HubSpot" visual demo

Donald asked for a button that shows how a good result could go to a CRM like HubSpot. **It is visual only. It sends nothing anywhere and saves nothing.**

- Every license row (Search results and History's opened rows) has a "Send to HubSpot" text button.
- It opens a dialog titled "Send to HubSpot" with a "Demo" badge and:
  - A table, "Dashboard field / HubSpot contact property / Value", filled from that row. First name, last name, city and state go to HubSpot's standard properties (`firstname`, `lastname`, `city`, `state`). License number, license state, license type, status, expiry, discipline and source link go to custom properties (`license_number`, `license_state`, `license_type`, `license_status`, `license_expiration_date`, `license_discipline`, `license_source_url`). Blank values stay blank.
  - A "Needs review" flag when discipline is yes or the status isn't Active.
  - An "In a live build" list: n8n finds the contact by license number and license state and updates it, or creates one. It adds a note with the source link and lookup date, and creates a review task when the record needs review.
  - A "Send (demo)" button. Clicking it shows: "Demo only. Nothing was sent. In a live build this contact would now be in HubSpot." No fake record IDs or links.
- Closes with Esc, the Close button, or a tap outside. Focus goes back to the row's button, and the page behind can't scroll while it's open. On phones it fills the screen and the mapping table stacks.
- After the first deploy, a reopened dialog kept its old scroll position. That was fixed and redeployed: every dialog now opens at the top.

| Check | Data | Result |
|---|---|---|
| Button on every row in Search results (25 of 25) and in an opened History row (25 of 25) | Real (Texas "Garcia") | Pass |
| Clean record (Active, discipline no): all 11 values filled, no "Needs review", no review-task line | Real | Pass |
| Record with discipline yes: "Needs review: Discipline is on file.", "This record would get one." on the review-task line | Real | Pass |
| Suspended record with discipline: flag lists both reasons | Mock | Pass |
| "Send (demo)": confirmation text shown, button hidden, network request count 57 before and 57 after the click (no request sent) | Real | Pass |
| Esc closes, focus returns to the row's button | Real | Pass |
| Close button and a tap outside close it, focus returns | Mock and real | Pass |
| Reopening after scrolling starts at the top (scrolled to 400, reopened at 0) | Real, after fix | Pass |
| Phone width 390 px: dialog fills the screen, no sideways scroll, table stacks into readable rows | Mock | Pass |
