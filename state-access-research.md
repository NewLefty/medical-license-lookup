# Medical License Lookup: State Access Research

Checked 2026-12-01 with free tools only (web search, page fetches, curl). At most one test search per board, no CAPTCHA was touched, no accounts were created. Full per-board detail and every source URL are in `research/`.

## Summary

- 51 jurisdictions (50 states plus DC), 63 board entries (some states have separate MD and DO boards).
- Best route per state: **17 Easy, 12 Medium, 15 Hard, 7 Blocked.**
- Per board: 21 Easy, 14 Medium, 19 Hard, 9 Blocked.
- The biggest finding: many states publish their license data as official open data. These datasets are cleaner, more reliable and safer to build on than scraping search pages.

Ratings:
- **Easy:** official API or open data, or a plain search with no bot check.
- **Medium:** works without a browser but needs extra steps, or the terms add friction.
- **Hard:** needs a real browser, has a CAPTCHA, or robots.txt forbids automated access. Usually a paid or slow official file exists instead.
- **Blocked:** the site refuses anything that is not a real person in a browser.

## Shared adapters (one build covers several states)

| Adapter | States | Notes |
|---|---|---|
| Socrata open data API | TX, IL, WA, CO, CT | Free, official, public domain or open. Updated daily. Same query style for all five. |
| "mylicense" search software | IN, NJ | Same field names (`t_web_lookup__*`). The existing Indiana workflow is the starting point. NJ also offers a free bulk roster. |
| DCA Search API | CA (MD and DO boards) | Official API. Needs an app key from DCA (sign up, then approval). |
| Thentia JSON search | NV (MD, DO), OK (DO) | Works, but robots.txt on all three says stay out. Not recommended. |
| Salesforce portals | DE, DC, MO, NM, OK (MD), WI | Most need a real browser. Hard. |

## Recommended first wave (9 states, 4 builds)

1. **Socrata adapter:** Texas, Illinois, Washington, Colorado, Connecticut.
2. **mylicense adapter:** Indiana (finish the existing build), New Jersey.
3. **California:** move the existing flow to the new DCA API.
4. **Florida:** open search with a CSV export, plus daily bulk files.

Why these: official or open access, no CAPTCHA in the way, no terms problems found, and the group includes several of the most populous states.

Good second wave: Kentucky (one plain web address returns full details), Massachusetts (open JSON), Kansas, Arkansas, Vermont MD, West Virginia MD (weekly roster file), Minnesota via DocFinder, New York (request the free weekly bulk files), Georgia (free active-physician CSV).

Leave as "manual check" for now: the 7 blocked states (Alaska, Arizona, Hawaii, Montana, New Hampshire, North Carolina, Ohio), plus states whose robots.txt or terms forbid automation (Idaho, Maine, Nevada, Oregon's non-commercial terms, Maryland's "commercial use is not appropriate").

## Access notes

- **Indiana works.** The "Recaptcha1" field is not enforced; a test search returned results. Indiana also has an official REST API (credentials by email) and a paid bulk file, which are cleaner long-term routes.
- **Oregon stub will fail.** The new endpoint needs a signed token. The terms say personal, non-commercial use only. Treat Oregon as manual, or email the board about bulk access.

## Important limits

- Open data sets are official board publications but update daily or weekly, not live. Before telling a credentialing client a state is "primary source verified," confirm that the board accepts its dataset for that purpose. Connecticut's lookup says its data is a primary source; Alabama says credentialers can rely on its online lookup. Others are unverified.
- Some states only publish active licenses (Alabama, Georgia rosters). Lapsed or revoked licenses would need the live lookup.

## Cross-state sources

| Source | Use | Limits |
|---|---|---|
| NPI Registry API (v2.1) | Free, no key, all states. Fast first pass for name, NPI, specialty, practice address and license number. | License data is self-reported. CMS says an NPI does not prove a license. 200 results per call. |
| FSMB DocInfo | Free manual lookup. | Bot check, so not automatable. Paid service (PDC) is $9 to $12 per physician and counts as a primary source for sanctions. |
| ABMS Certification Matters | Board certification lookup. | Terms ban scraping and professional use. |

## Storage options (prices and limits checked 2026-12-01)

| Option | Limits that matter | Cost |
|---|---|---|
| Airtable Free | 1,000 records per base, 1,000 API calls a month | $0 |
| Airtable Team | 50,000 records per base, 100,000 calls a month, 5 requests a second per base | $20 per seat a month, billed annually |
| Airtable Business | 125,000 records per base, no monthly call cap | $45 per seat a month, billed annually |
| Supabase Free | Pauses after a week with no activity | $0 |
| Supabase Pro | 8 GB database included | $25 a month |
| n8n Data Tables | 200 MiB total by default, works on self-hosted n8n | $0 |

The Socrata states make storage lighter: the workflow can query the state's dataset live, so the database only has to hold your results, not a copy of every license.

## State table

| State | Best route | Blocker or caution | Rating |
|---|---|---|---|
| Alabama | Free daily CSV roster (active licenses) | Search has enforced Cloudflare CAPTCHA | Medium |
| Alaska | None found | DataDome bot wall on the whole site | Blocked |
| Arizona (MD, DO) | DO board may email a monthly Excel file (unverified) | Cloudflare challenge on every page | Blocked |
| Arkansas | Plain GET search URLs | DO coverage unverified | Easy |
| California (MD, DO) | DCA Search API | Needs app key; old API host did not respond | Easy |
| Colorado | Socrata open data | Lookup page has a CAPTCHA (skip it) | Easy |
| Connecticut | Socrata open data, daily | Lookup has CAPTCHA and bot script (skip it) | Easy |
| Delaware | Salesforce JSON call | Needs page tokens | Medium |
| District of Columbia | Salesforce portal | Needs a real browser | Hard |
| Florida (MD, DO) | MQA search with CSV export, daily bulk files | None seen | Easy |
| Georgia | Free CSV of active physicians | Search has enforced reCAPTCHA | Medium |
| Hawaii | None found | Cloudflare blocks non-browser clients | Blocked |
| Idaho | Browser app | robots.txt disallows all | Hard |
| Illinois | Socrata open data, includes discipline | Live lookup has enforced CAPTCHA (skip it) | Easy |
| Indiana | mylicense search (works), official REST API on request | None | Easy |
| Iowa | JSON behind an Angular app | reCAPTCHA required | Hard |
| Kansas | Plain HTML form | Board's main site blocks curl; lookup host works | Easy |
| Kentucky | One plain GET address | None | Easy |
| Louisiana | Free monthly PDF roster | Search has enforced invisible reCAPTCHA | Medium |
| Maine (MD, DO) | Session-based search | robots.txt disallows result and detail pages | Hard |
| Maryland | Two-step ASPX form | "Commercial use ... is not appropriate" | Medium |
| Massachusetts | Open JSON behind the search page | Undocumented | Easy |
| Michigan | Accela ASPX form | Test search hit an error; results unverified | Medium |
| Minnesota | DocFinder plain form (board-supplied, daily) | Official portal is bot-walled | Easy |
| Mississippi | Paid CSV roster ($300) | Search has reCAPTCHA | Hard |
| Missouri | Salesforce portal | Needs a real browser | Hard |
| Montana | None found | Server-checked image CAPTCHA plus bot defense | Blocked |
| Nebraska | Paid CSV lists (price not shown) | Invisible reCAPTCHA | Hard |
| Nevada (MD, DO) | Open JSON search | robots.txt disallows all | Easy (not recommended) |
| New Hampshire | None found | Akamai blocks non-browser clients | Blocked |
| New Jersey | Free bulk roster, open mylicense search | "Verification only" notice | Easy |
| New Mexico | Salesforce portal | Needs a real browser | Hard |
| New York | Free weekly bulk files on request | Live JSON needs a key from the page code | Medium |
| North Carolina | Paid monthly Excel roster ($150) | Enforced Cloudflare CAPTCHA | Blocked |
| North Dakota | Search form | reCAPTCHA gate | Hard |
| Ohio | None found | F5 bot defense on first request | Blocked |
| Oklahoma (DO) | Thentia JSON | robots.txt disallows all | Medium |
| Oklahoma (MD) | Salesforce portal | Needs a real browser | Hard |
| Oregon | Legacy ASPX page works | Terms say non-commercial only; new API is token-signed | Medium |
| Pennsylvania (MD, DO) | Browser app | reCAPTCHA | Hard |
| Rhode Island | ASPX form | None seen | Medium |
| South Carolina | ASPX form | Invisible reCAPTCHA | Hard |
| South Dakota | Blazor browser app | reCAPTCHA, Cloudflare | Hard |
| Tennessee (MD, DO) | Free on-demand report builder | Lookup has image CAPTCHA | Medium |
| Texas | Socrata open data, daily, includes board actions | Lookup site limits automated access (skip it) | Easy |
| Utah (MD, DO) | Server form | reCAPTCHA v3 | Hard |
| Vermont (MD) | Open JSON and CSV export | None | Easy |
| Vermont (DO) | Roster download option | Browser app | Medium |
| Virginia | ASP.NET MVC form; paid bulk data | Per-user search limits | Medium |
| Washington (MD, DO) | Socrata open data, daily | DOH asks people not to scrape its CAPTCHA search (skip it) | Easy |
| West Virginia (MD) | Free weekly XLSX roster with school and discipline | Lookup has reCAPTCHA | Easy |
| West Virginia (DO) | JSON behind page | reCAPTCHA | Hard |
| Wisconsin | DSPS API for authorized third parties | Cloudflare challenge | Hard |
| Wyoming | Excel licensee list by request | Azure firewall needs JavaScript | Hard |

## Not verified

- Alabama roster download, Connecticut eLicense search, Michigan result format, New York API response, North Dakota server-side CAPTCHA check: not test-run.
- Whether each state accepts its open data set as primary-source verification.
- Prices for Texas monthly reports, Nebraska lists and Virginia bulk data.
