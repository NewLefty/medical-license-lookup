# Multi-state physician license lookup: cross-state sources and storage options

Research date: 2026-12-01. Every fact below comes from a page fetched on 2026-12-01 unless it is marked UNVERIFIED. Free tools only (WebSearch, WebFetch, curl, built-in browser). No Firecrawl, no Apify.

Labels used:
- **VERIFIED**: read on the official page today.
- **TESTED**: confirmed by a live call today.
- **UNVERIFIED**: could not confirm from an official page today. Do not rely on it.

---

## PART 1: Sources that cover physicians across many states

### 1. NPPES NPI Registry API (CMS)

Source: https://npiregistry.cms.hhs.gov/api-page (JavaScript page, read with the built-in browser, 2026-12-01)

**Version (VERIFIED, TESTED)**
- Only Version 2.1 is live. The page says versions 1.0 and 2.0 "are NOW retired". The endpoint is `https://npiregistry.cms.hhs.gov/api/?version=2.1`. Calls without the version flag no longer work.
- Planned phase-out date for 2.1: "TBD".
- Test: a `version=2.0` call today returned `{"Errors":[{"description":"Unsupported Version","field":"version","number":"17"}]}`.

**Key and rate limits (VERIFIED, TESTED)**
- The help page says nothing about an API key, and test calls today worked with no key, no sign-up and no auth header.
- No rate limit is published on the help page. Response headers on a test call had no rate-limit headers (CloudFront headers only). Treat it as an unpublished limit: throttle politely (for example 1 to 2 requests per second) and cache results. UNVERIFIED: any specific numeric rate limit.
- The help page describes it as "Read-Only" and says the API "retrieves data from NPPES daily".
- No separate usage terms were found on the help page. UNVERIFIED: any terms-of-use document for the API.

**Paging limits (VERIFIED, TESTED)**
- "An API query will return a maximum of 200 results per request. The Skip field in the API will let you skip up to 1000 records." So one search criteria set can return at most 1,200 records over six requests.
- `limit` default is 10, range 1 to 200. Test: `limit=201` silently returned 200 results (no error).

**Search inputs (VERIFIED)**
`version`, `number` (NPI), `enumeration_type` (NPI-1 individual, NPI-2 organization; cannot be the only criterion), `taxonomy_description`, `name_purpose` (AO or Provider), `first_name`, `use_first_name_alias` (default True, so "Robert" also matches Rob, Bob), `last_name`, `organization_name`, `address_purpose` (LOCATION, MAILING, PRIMARY, SECONDARY), `city`, `state` (cannot be the only criterion besides enumeration type and country), `postal_code`, `country_code`, `limit`, `skip`, `pretty`. Trailing wildcards allowed on names and postal code with at least two characters (for example `jo*`).
- Note: there is no search by license number. You can only filter by name, NPI, taxonomy and address.

**Fields returned (VERIFIED, TESTED)**
Top-level keys seen in today's test response: `number`, `enumeration_type`, `basic` (name, credential, sex, sole_proprietor, status, enumeration_date, last_updated, certification_date), `addresses` (primary practice location and mailing), `practiceLocations` (other locations), `taxonomies`, `identifiers`, `other_names` (former names), `endpoints` (for example Direct messaging addresses), `created_epoch`, `last_updated_epoch`.
- Help page: taxonomies array up to 15 occurrences; other identifiers up to 50.

**License number and license state (TESTED)**
- Yes, they come back. Each entry in `taxonomies` carries `code`, `desc`, `license`, `state`, `primary`.
- Test call 1: `?version=2.1&last_name=smith&state=IN&limit=2&enumeration_type=NPI-1` returned 2 records. Both were nurse practitioners, not physicians. One matched on a former last name (Smith) stored in `other_names`, which shows name searches also hit former names. That record listed licenses in ND, VA and IN under its taxonomies.
- Test call 2: `?version=2.1&last_name=smith&state=IN&limit=2&taxonomy_description=Internal%20Medicine` returned one DO (IN license) and one MD with licenses listed in IN and IL (two IL entries with different number formats). This shows multi-state licenses do appear, but only those the provider chose to list, and one taxonomy entry can be a training status with `license: null`.
- Takeaway for the build: filter physicians with `taxonomy_description` and check `basic.credential` (MD, DO); a plain last name plus state search returns any provider type.

**Self-reported, not verified (VERIFIED)**
- NPI Registry API page and NPI Files page both say: "Issuance of an NPI does not ensure or validate that the Health Care Provider is Licensed or Credentialed."
- CMS MLN booklet "NPI: What You Need to Know" (ICN 902603, August 2014 edition, fetched today from https://cms.gov/files/document/icn902603npibookletpdf): obtaining an NPI will not "Ensure you are licensed or credentialed." Providers apply themselves through the NPPES web application, paper form CMS-10114 or a bulk EFIO submission, so the data is what the provider entered.
- HHS OIG report OEI-07-09-00440 (May 28, 2013), https://oig.hhs.gov/reports/all/2013/improvements-are-needed-to-ensure-provider-enumeration-and-medicare-enrollment-data-are-accurate-complete-and-consistent/ : "CMS did not verify most provider information in NPPES or PECOS," and NPPES data were inaccurate in 48 percent of records. This is an old report; current accuracy may differ.
- UNVERIFIED (search snippet only, not fetched): a 2020 CMS NPPES FAQ PDF saying there is no CMS requirement for providers to attest to data accuracy. The PDF returned HTTP 403 to WebFetch.

**Full NPPES downloadable file (VERIFIED)**
Source: https://download.cms.gov/nppes/NPI_Files.html
- Monthly full file: "NPPES Data Dissemination V.2 (November 09, 2026) - ZIP format (1,079.11 MB)". About 1.08 GB zipped.
- Monthly deactivation file: November 09, 2026, 2,630 KB.
- Weekly incremental files: about 6 to 9 MB each (latest listed: week 112326_112926, 8.99 MB).
- So: full file monthly, increments weekly, deactivations monthly.
- Version 1 of the files stopped being supported on 03/03/2026; use V.2.
- Each ZIP includes Other Name, Practice Location and Endpoint reference files.

**What it can and cannot be relied on for**
- Good for: finding a provider's NPI, matching identity across states, getting a list of states and license numbers the provider says they hold, address and taxonomy. Free, no key, daily refresh.
- Not good for: primary-source verification of a license, license status (active, expired), expiration date, or any board action. None of those fields exist. Licenses listed are self-reported and may be stale or missing.

---

### 2. FSMB DocInfo and FSMB Physician Data Center (PDC)

**DocInfo (free consumer lookup)**
- Source: https://www.fsmb.org/guide-to-medical-regulation-in-the-united-states/information-for-consumers (read 2026-12-01). "DocInfo is free to the public." It covers disciplinary actions, license history, medical school, degree type, ABMS specialty and AOA specialty. FSMB says it is the same database state boards use. Note: that guide page says its content was provided by boards during 2020.
- docinfo.org itself is behind an Imperva bot check (CAPTCHA page) when loaded today, both by curl and the built-in browser. I did not bypass it.
- UNVERIFIED: DocInfo terms of use and search limits. I could not reach the terms page because of the bot check. The bot check itself is a strong signal that automated querying of DocInfo is not supported. Do not build an n8n flow that scrapes DocInfo.

**PDC Query Services (paid, per lookup)**
Sources: https://www.fsmb.org/pdc , https://www.fsmb.org/pdc/pdc-query , https://www.fsmb.org/pdc/pdc-faq (read 2026-12-01 in the built-in browser; WebFetch got HTTP 403)
- Organizations register for an account. One account per organization, unlimited users.
- Price (PDC FAQ): Standard Profile "$9.00 per physician" including the full profile and 12 months of monitoring. Premium Profile "$12.00 per physician", which adds ABMS board specialty data.
- Billing: charged when you run a query; one invoice on the first of each month; pay by card or check within 30 days.
- Coverage: MDs, DOs and PAs only. "All state medical boards contribute licensure and disciplinary data to PDC," reporting daily, weekly, monthly or quarterly depending on the board. Disciplinary alerts arrive daily.
- Profile contents: name, school, grad year, degree, state board sanctions, federal sanctions, licensure verification, NPI; Premium adds specialty board certifications. No malpractice data.
- Primary-source status (FAQ): "PDC meets primary-source equivalent requirements for state medical board and federal sanctions through the Joint Commission and URAC. PDC is also a National Committee for Quality Assurance (NCQA) approved source for state medical board and federal sanctions history." PDC is also an ABMS designated equivalent source for board certification.

**PDC Data Files and API (paid, quote only)**
Sources: https://www.fsmb.org/pdc/pdc-data-files , https://www.fsmb.org/api-file-transfers/ (read 2026-12-01)
- Bulk national file on 1M+ physicians and PAs, delivered by documents portal, managed file transfer or API integration. "Request a quote"; no public price.
- Tiers: Basic and Basic Plus include license entity, license state, license number, issue date, expiration date, active flag, NPI, delivered monthly. Platinum adds board order category, action code, action description, delivered weekly.
- FSMB's API page says its API and managed file transfer give "state medical boards and healthcare organizations" access to "primary-source verified licensure and discipline data". Access is by agreement ("Request info").
- UNVERIFIED: API pricing, contract terms, and data license wording. Not published on the pages fetched.

**What it can and cannot be relied on for**
- PDC (paid) is the only multi-state source found today that is accepted as primary-source equivalent for state board and federal sanctions (Joint Commission, URAC, NCQA per FSMB's FAQ). License verification is listed in profiles; the FAQ statement on primary-source equivalence names sanctions specifically, so check with FSMB or the accreditor whether PDC license data satisfies your license PSV requirement or whether you still need each state board.
- DocInfo (free) is for consumers and cannot be automated.

---

### 3. ABMS Certification Matters (board certification)

Sources: https://www.certificationmatters.org/policies/ and https://www.certificationmatters.org/faqs/ (read 2026-12-01 in the built-in browser; curl got HTTP 403)
- Free service "for patients and their families".
- Search limit: "Patients may conduct up to 15 searches within any rolling 24-hour period for personal use."
- Terms of Use Agreement (effective September 11, 2018) grants a license "solely to verify the Board Certification of a physician" and says ABMS Data "shall be used solely for personal and consumer purposes". It "may not be used for the benefit of your employer, your customers or your clients." One email address per individual or entity.
- Automated use is prohibited: the policies ban "screen scraping," "database scraping," and "the use of internet robot or spider software to extract data". The abms.org Terms of Use (https://www.abms.org/terms-of-use/, fetched today) has the same scraping ban and limits use to "individual and non-commercial purposes".
- FAQ: information from Certification Matters "is intended for patient use only and is not valid or authorized for use by professional organizations." Professional users should contact ABMS Solutions.
- **Conclusion: Certification Matters cannot be used in an automated credentialing workflow.**

**ABMS Solutions (paid PSV)**
Source: https://www.abmssolutions.com/ (fetched 2026-12-01)
- Products: CertiFACTS Online (Limited: buy a number of searches, minimum 5; Unlimited: 1 or 2 year subscription), ABMS Direct Connect Select (integration with credentialing software such as Axuall, HealthStream, MD Staff, symplr, Verifiable; "Agreement with customized access"), ABMS Custom Data Services (bulk extract files).
- Can search by NPI and active state license number. CertiFACTS has daily database updates.
- Certification Matters FAQ: "ABMS makes primary source data available that is accepted by TJC, NCQA, URAC and other accrediting organizations."
- UNVERIFIED: ABMS Solutions prices and whether a public REST API exists. Not shown on the homepage.
- Alternative: FSMB PDC Premium Profile ($12) includes ABMS board certification, and PDC is an ABMS designated equivalent source.

---

### 4. Other multi-state sources (brief)

**HHS OIG LEIE (federal exclusions)**
Source: https://oig.hhs.gov/exclusions/exclusions_list.asp (fetched 2026-12-01)
- Free CSV of all exclusions in effect, replaced monthly, plus monthly supplement files. Page shows "Last Update" 11-10-2026, database file labeled 10-2026.
- The download has no SSNs (Privacy Act), so the page says you need the Online Search to verify a specific individual.
- No API mentioned. NPI field: not mentioned on that page. UNVERIFIED: whether the CSV has an NPI column (check the record layout PDF before relying on it).
- Use: sanctions screening, not license status.

**CMS Doctors and Clinicians National Downloadable File**
Source: https://data.cms.gov/provider-data/api/1/metastore/schemas/dataset/items/mj5m-pzi6 (metadata fetched 2026-12-01) and the CSV header row
- Last modified 2026-10-30. One row per clinician, enrollment record, group and address.
- Columns: NPI, PAC IDs, name, gender, credential, medical school, graduation year, primary and secondary specialties, telehealth flag, facility and group, address, phone, assignment flags.
- No license number, no license state, no board actions. Covers Medicare-enrolled clinicians only.
- The data.cms.gov datastore query API returned "Access Denied" to curl today. UNVERIFIED: whether that API works from n8n.
- Use: cross-check specialty, school and graduation year against NPPES.

**National Practitioner Data Bank (NPDB)**
Sources: https://www.npdb.hrsa.gov/topNavigation/aboutUs.jsp , https://www.npdb.hrsa.gov/hcorg/pds.jsp , https://www.npdb.hrsa.gov/faqs/q5.jsp (fetched 2026-12-01)
- Holds malpractice payments and adverse actions (including licensure actions). "The reports are confidential, and not available to the public." Only "eligible entities" under federal regulations can query.
- Continuous Query: "$2.50 for each enrolled practitioner" per year. One-Time Query and Continuous Query merge into "NPDB Query" on December 4, 2026; enrollments transfer automatically. Bulk enrollment by Excel import; a credentialing software interface (QRXS) is listed but not described on those pages.
- Use: required for many credentialing programs, but only if the client is an eligible entity. Not something a general n8n lookup tool can call.

---

### 5. Bottom line for credentialing

| Source | Cost | Automatable | License number/state | License status and expiry | Board actions | Accepted as primary source |
|---|---|---|---|---|---|---|
| NPPES API | Free, no key | Yes (2.1, 200 per call, 1,200 per query max) | Yes, self-reported | No | No | No |
| NPPES monthly file | Free, ~1.08 GB zip | Yes (bulk) | Yes, self-reported | No | No | No |
| FSMB DocInfo | Free | No (bot check; terms unread) | Shown on site | Shown on site | Yes | Not for organizations (UNVERIFIED) |
| FSMB PDC Query | $9 or $12 per physician, 12 months monitoring | Account-based web tool; API by agreement | Yes | Yes | Yes | Yes for state board and federal sanctions (Joint Commission, URAC, NCQA per FSMB) |
| FSMB PDC Data Files / API | Quote | Yes, by agreement | Yes | Yes (expiry, active flag) | Platinum tier | Marketed as primary-source verified |
| ABMS Certification Matters | Free | No (terms ban scraping and professional use) | No | No | No | No |
| ABMS Solutions | Not published | Integrations by agreement | No | No | No | Yes for board certification |
| OIG LEIE | Free | Yes (monthly CSV) | No | No | Federal exclusions only | Exclusion screening source |
| CMS Doctors and Clinicians | Free | CSV yes; query API blocked to curl today | No | No | No | No |
| NPDB | $2.50 per practitioner per year | Eligible entities only | No | No | Yes (confidential) | Yes, for eligible entities |

Plain-language rule: NPPES tells you which states a doctor says they are licensed in. It does not prove the license is real, active or clean. For primary-source verification you need either each state board's own lookup or a paid primary-source-equivalent service like FSMB PDC (for sanctions, and check with the accreditor for license verification). Demos built on NPPES alone must be labeled as discovery tools, not verification.

---

## PART 2: Storage options

### Airtable

**API rate limit (VERIFIED)**
Source: https://airtable.com/developers/web/api/rate-limits (fetched 2026-12-01)
- "5 requests per second per base."
- 50 requests per second across all traffic from one user's personal access tokens (also applies to service accounts).
- Over the limit: HTTP 429 and "wait 30 seconds before subsequent requests will succeed."

**Monthly API call limits (VERIFIED)**
Sources: https://airtable.com/pricing (feature table, read in the built-in browser 2026-12-01) and https://support.airtable.com/docs/managing-api-call-limits-in-airtable (fetched 2026-12-01; page shows "Last updated 1 month ago")
- Free: 1,000 API calls per month per workspace. Over the limit: 30-day grace period, then calls blocked until the month resets.
- Team: 100,000 API calls per month per workspace. Over the limit: throttled to 2 requests per second until the month resets.
- Business: Unlimited (pricing table). Support page: "No monthly call cap; rate limiting applies per base."
- Enterprise Scale: Unlimited.

**Records per base and prices (VERIFIED)**
Source: https://airtable.com/pricing (read 2026-12-01)

| Plan | Price per seat per month | Records per base | Attachments per base | Automation runs | API calls per month |
|---|---|---|---|---|---|
| Free | $0 (up to 5 editors) | 1,000 | 1 GB | 100 | 1,000 |
| Team | $20 billed annually, $24 billed monthly | 50,000 | 20 GB | 25,000 | 100,000 |
| Business | $45 billed annually, $54 billed monthly | 125,000 | 100 GB | 100,000 | Unlimited |
| Enterprise Scale | Contact sales | 500,000 | 1,000 GB | 500,000 | Unlimited |

- At record or attachment limits you can keep using bases but cannot add more until you upgrade (pricing FAQ via WebFetch).
- Fit for this project: the Free plan's 1,000 records and 1,000 API calls per month rule it out for anything beyond a tiny demo. Team works for up to 50,000 physicians per base and 100,000 calls per month, with the 5 requests per second per base cap.

### Supabase

Source: https://supabase.com/pricing (fetched with curl and WebFetch 2026-12-01), plus https://supabase.com/docs/guides/platform/billing-on-supabase , https://supabase.com/docs/guides/platform/database-size , https://supabase.com/docs/guides/platform/cost-control (fetched 2026-12-01)

**Free plan (VERIFIED)**
- $0 per month. "Free projects are paused after 1 week of inactivity. Limit of 2 active projects."
- "Unlimited API requests". 500 MB database size per project. Shared CPU, 500 MB RAM. 5 GB egress, 1 GB file storage, 50,000 monthly active users. No automatic backups.
- Exceeding the 500 MB database size quota can put the organization under a Fair Use restriction where requests return HTTP 402 (based on average daily size over the billing period). Separately, at 95% disk usage the database goes read-only.

**Pro plan (VERIFIED)**
- "From $25 / month". First project included; additional projects from $10 per month. Includes $10 per month in compute credits (covers one Micro instance).
- Never paused for inactivity.
- 8 GB disk per project, then $0.125 per GB. Disk auto-expands at 90% full by 50%, up to four times in a rolling 24 hours.
- 250 GB egress then $0.09 per GB; 100 GB file storage then $0.0213 per GB; 100,000 MAU then $0.00325 per MAU. Daily backups kept 7 days.
- Spend cap: pricing FAQ says "Spend caps are on by default on the Pro Plan." With the cap on, usage past quota for covered items is blocked until the next billing cycle instead of being billed.
- API requests: unlimited on both plans; no per-request rate limit is listed on the pricing page.

**Fit for this project:** the free tier holds a large physician table (text rows are small) but pauses after a week without activity, which breaks a scheduled lookup system unless something hits it at least weekly. Pro at $25 per month removes pausing.

### n8n Data Tables

Sources: https://docs.n8n.io/data/data-tables/ (fetched 2026-12-01; page shows "Last updated 6 days ago"), https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.datatable/ (fetched 2026-12-01), https://docs.n8n.io/release-notes/ (fetched 2026-12-01)

**What they are (VERIFIED)**
- Built-in tables that store data inside the n8n instance, so workflows can persist data without an external database. Suggested uses include lookup tables, dedup markers and storing execution results.
- Three ways to use them: the Data Table node, the `/datatables` endpoint in the n8n public API, and the Data tables tab in a project (supports CSV import and CSV download).
- Data Table node operations: Row (Insert, Get, Update, Upsert, Delete, If Row Exists, If Row Does Not Exist) and Data Table (Create, List, Update, Delete).

**Limits (VERIFIED)**
- "By default, the total storage used by all data tables in an instance is limited to 200 MiB." This is shared across all tables in the instance.
- No row limit is stated.
- Warning at 80% of the limit; at the limit, manual additions are disabled and inserts or updates in workflows error.
- Each table belongs to one project and cannot be shared on its own. The Data Table node only reads tables in the same project as the workflow.
- Code nodes cannot read data tables directly.
- Docs call them "suitable for light to moderate data storage."
- Note: third-party tutorials found by search say the default is 50 MB. That conflicts with the official docs fetched today (200 MiB). Use the official figure.

**Self-hosted (VERIFIED)**
- Yes. The docs say: "In self-hosted environments, you can change this size limit using the environment variable N8N_DATA_TABLES_MAX_SIZE_BYTES." Release notes from 2026 (n8n 2.14 and 2.18) mention data table features, so they are part of current n8n.
- UNVERIFIED: the n8n version that first shipped Data Tables (third-party sources say 1.113), whether self-hosted needs `N8N_ENABLED_MODULES=data-table` on current versions (one tutorial claims so), and whether n8n Cloud plans have a different cap. None of these were on the official pages fetched.

**Fit for this project:** fine for a cache of recent lookups, a state board URL table, or a job queue. 200 MiB by default is roughly enough for tens of thousands of small rows, but this is an estimate, not a documented figure. For a full physician roster or audit history, Supabase (Postgres) is the safer choice.

---

## Gaps and items not verified today
1. NPI Registry API rate limit and terms of use: none published on the help page.
2. DocInfo terms and whether DocInfo results are acceptable for organizations: site blocked by a bot check.
3. FSMB PDC API pricing and data license terms: quote only.
4. ABMS Solutions pricing and API details: not on the homepage.
5. Whether the OIG LEIE CSV includes NPI.
6. Whether the data.cms.gov datastore query API works from n8n (blocked to curl today).
7. n8n Data Tables launch version, module flag, and Cloud caps.
8. Whether PDC license verification (not only sanctions) is accepted as primary-source equivalent by NCQA or The Joint Commission. FSMB's FAQ wording names sanctions.
