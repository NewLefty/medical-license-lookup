# Physician license lookup access matrix, batch 2

States: Georgia, Hawaii, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine. All checks run 2026-12-01 with curl, WebFetch and WebSearch only. One test search per board at most (surname "smith"). No CAPTCHA was solved or bypassed, no login, no browser.

Board coverage: every state here licenses MDs and DOs through one board except Maine, which has a separate osteopathic board. Illinois (IDFPR) and Indiana (PLA) run umbrella lookups for many boards. Maine's ALMS lookup is an umbrella system for many Maine boards.

## Matrix

| State | Board | Lookup URL | Access method | Bot protection | Vendor | Fields | Terms | Verdict |
|---|---|---|---|---|---|---|---|---|
| GA | Georgia Composite Medical Board (MD and DO, one "Physician" license) | https://gateway.medicalboard.georgia.gov/verification/search.aspx | ASP.NET WebForms (__VIEWSTATE, __EVENTVALIDATION, anti-forgery token). Plus a free CSV of active physicians (license no., status, expiry, malpractice flag), snapshot dated 9-11-2026, update schedule not stated | Google reCAPTCHA v2 (explicit render). Appears enforced: POST without token returned 302 to /error.aspx | Unidentified (custom "Licensure Gateway", ASP.NET) | Per board: license no., status, first issue date, expiry, public board orders. Results page not seen (test blocked) | No robots.txt (404). No automation clause found on lookup page | Medium: live lookup blocked by reCAPTCHA, but the free CSV covers status and expiry for active physicians |
| HI | Hawaii Medical Board, DCCA PVL (MD and DO) | https://mypvl.dcca.hawaii.gov/public-license-search/ | Unknown: page never loaded | Cloudflare "Sorry, you have been blocked" (HTTP 403) to curl and WebFetch | Unidentified | Unverified | robots.txt: "Content-Signal: search=yes,ai-train=no" and `Allow: /` for `*` | Blocked: Cloudflare refuses non-browser clients; no bulk file found |
| ID | Idaho Board of Medicine, DOPL (MD and DO) | https://edopl.idaho.gov/OnlineServices/?link=PubSearch | JavaScript app that needs a real browser (FAST WDC framework, "Javascript must be enabled") | No CAPTCHA seen in shell or config JS. robots.txt disallows all | FAST Enterprises (config JS copyright "Fast Enterprises") | Unverified (app not rendered) | edopl.idaho.gov/robots.txt: `User-agent: *` `Disallow: /` | Hard: browser-only app and robots.txt bars all crawling; ask DOPL for a list via records request |
| IL | Illinois Medical Licensing Board, under IDFPR (umbrella) | https://online-dfpr.micropact.com/lookup/licenselookup.aspx | Bulk: free Socrata dataset "Professional Licensing" (pzzh-kp68), CSV and JSON API, last row update 2026-11-30. Live lookup is ASP.NET WebForms with async postback | Live lookup: FormShield image CAPTCHA, case sensitive; appears enforced (no results without it). Dataset: none | Iron Data Solutions (page footer "Copyright 1997-2026 Iron Data Solutions"); dataset on Socrata | Dataset: license type, status, number, name, original issue, effective and expiry dates, city, state, zip, county, specialty qualifier, controlled substance schedule, ever_disciplined, case number, action, discipline dates and reason | Lookup robots.txt: "Crawl-delay: 60", "Request-rate: 1/10". Dataset licence: ODbL | Easy: free official API with discipline fields; skip the CAPTCHA lookup entirely |
| IN | Medical Licensing Board of Indiana, under PLA (umbrella; MD and DO) | https://mylicense.in.gov/EVerification/Search.aspx | ASP.NET WebForms, then Details.aspx?result=GUID. Also a documented REST API (PLA eVerification API, credentials by email) and paid bulk CSV ($150 first record plus $10 per 1,000) | Hidden field "Recaptcha1" is empty and no Google script loads. Not enforced: test search returned results. Site sits behind Cloudflare, no challenge served | "mylicense" EVerification (from host and page names); API on MuleSoft Anypoint | Name, city/state/zip, county, license no., profession, type, status, issued, expiry, renewed, method, litigation info, related licenses, specialty, documents | robots.txt has only Cloudflare content-signal comments, no rules. Bulk terms: use "only for purposes and uses permitted by law" | Easy: form works without CAPTCHA; official API and paid CSV exist as backups |
| IA | Iowa Board of Medicine, DIAL (MD and DO) | https://amanda-portal.idph.state.ia.us/ibm/portal/#/license/license_query | Angular app with undocumented JSON endpoint POST /ibmrest/api/public/executeCustomTransaction (PUBLIC_SEARCH_QUERY_IBM). Board also sells data lists | reCAPTCHA v2 widget required in the form, but the request body carries no token; test call without token returned successful=true. Response body is encrypted (client decrypts); not decrypted. Cloudflare in front with JS detection script | AMANDA portal (from host name; vendor attribution inferred) | Search columns per app JS: name, work address, profession, specialty, status, license no. Detail fields unverified | robots.txt not served (444) | Hard: encrypted JSON and Cloudflare; buy the board's data list instead |
| KS | Kansas State Board of Healing Arts (MD and DO) | https://www.kansas.gov/ssrv-ksbhada/search.html | Plain HTML form POST to search.html, results.html, then GET details.html?id=N | None seen. Board site ksbha.ks.gov returns Akamai "Access Denied" to curl, but the kansas.gov search does not | Kansas.gov portal (scripts from media.ink.org) | Profession, address, phone, birth year, school, degree date, license no., type, status, original and renewal dates, cancellation date, self-reported specialty, KSBHA actions, privilege actions, other actions, profile last updated | Disclaimer: "Commercial use of this information is not appropriate." portal robots.txt blocks only /cgi-bin/ and /kanpay/ | Easy: no CAPTCHA, stable GET detail URLs; respect the commercial-use disclaimer |
| KY | Kentucky Board of Medical Licensure (MD and DO) | https://web1.ky.gov/GenSearch/LicenseSearch.aspx?AGY=5 | ASP.NET WebForms that redirects to a plain GET URL: LicenseList.aspx?AGY=5&FLD1=smith&FLD2=&FLD3=0&FLD4=0. Paid address list via Kentucky.gov | None | Kentucky.gov GenSearch (shared state app) | Name, address, phone, license no., status, expiry, county, area of practice, type of practice, year licensed in KY, medical school, year graduated, board action with final-order PDF links. Data load date shown | No robots.txt (404). Board disclaimer: "makes no warranty or guarantee concerning the accuracy" | Easy: one GET returns full details for every match |
| LA | Louisiana State Board of Medical Examiners (MD and DO) | https://online.lasbme.org/#/verifylicense | Angular app over JSON API POST https://ws.lasbme.org/api/Individual/IndividualVerifyLicenseLAMED/. Free monthly PDF "Official List" of current licensees (about 30 MB) | Invisible reCAPTCHA v2, enforced server-side: no-token test returned HTTP 401 "Recaptcha validation failed" | Unidentified (AngularJS app "natApp") | Live search: name, credential no., status, practitioner type, city, state, zip. PDF list: name, credential, number, expiry, business address | No robots.txt on either host (404) | Medium: live lookup is blocked by CAPTCHA, but the free monthly PDF roster is official and parseable |
| ME | Maine Board of Licensure in Medicine (MD) | https://www.pfr.maine.gov/ALMSOnline/ALMSQuery/SearchIndividual.aspx?Board=376 | ASP.NET WebForms (needs session cookie), SearchResults.aspx, ShowDetail.aspx?SearchResultToken=..., plus ExportToCSV.aspx of results | No CAPTCHA | Sauper Associates ALMS (detail page footer) | Results: name, license no., city, type, status. Detail: license history, specialty with ABMS status, discipline, addresses, phones, education, gender | robots.txt disallows SearchResults.aspx, ShowDetail.aspx and ExportToCSV.aspx; "Crawl-delay: 10" | Hard: works technically, but robots.txt bars exactly the result, detail and export pages |
| ME | Maine Board of Osteopathic Licensure (DO) | https://www.pfr.maine.gov/ALMSOnline/ALMSQuery/SearchIndividual.aspx?Board=383 | Same ALMS WebForms system, board preselected (OSTEOPATHIC LICENSURE) | No CAPTCHA on search page | Sauper Associates ALMS | Same as MD board (not separately tested) | Same robots.txt as above | Hard: same robots.txt limits |

## Verdict count

- Easy: 4 (Illinois, Indiana, Kansas, Kentucky)
- Medium: 2 (Georgia, Louisiana)
- Hard: 4 (Idaho, Iowa, Maine MD, Maine DO)
- Blocked: 1 (Hawaii)

## Per-board notes

**Georgia.** The lookup form posts last, first and middle name, license number, city, business name, license type (Physician, Physician - Compact, and others) and status. The page loads Google reCAPTCHA v2 with explicit render and a client-side `grecaptcha.getResponse()` check. My single test POST without a token got a 302 to /error.aspx, so the CAPTCHA appears enforced server-side (an anti-forgery token mismatch can't be fully ruled out). The board's own page says the board treats its website data as primary source verification for license number, status, first issue date, expiry and public orders. The useful workaround is a free CSV on the verify page, "Medical_Malpractice_Coverage_for_Physicians_9-11-2026.csv" (about 2.5 MB). Its columns are Physician, LicenseNumber, LicenseStatus, ExpirationDate, CoveredByMalpracticeInsurance and UpdatedOn. It covers active physicians only and has no discipline data. The update schedule is not stated. A board FAQ confirms that Georgia physicians are either MDs or DOs under the same board.

**Hawaii.** pvl.ehawaii.gov/pvlsearch/ now redirects to mypvl.dcca.hawaii.gov/public-license-search/, which served a Cloudflare block page (403) to curl. WebFetch also got 403. The board page lists "Osteopathic Physician" among Hawaii Medical Board licenses, so one board covers MD and DO. I found no bulk roster on the PVL reports page. Search inputs, returned fields and vendor are unverified. It may work in a real browser (not tested, since browser driving was out of scope).

**Idaho.** bom.idaho.gov redirects to apps-dopl.idaho.gov, which did not resolve in DNS today. The board page now links to eDOPL Online Services. That app is a FAST Enterprises WDC single-page app that renders nothing without JavaScript. edopl.idaho.gov/robots.txt disallows everything for all user agents. DOPL's public records page says "Most lists can be obtained through the blue licensee search button" and that other requests must be in writing via its form. List format and price are unverified. The BOM page confirms it licenses both medicine and osteopathic medicine.

**Illinois.** The IDFPR License Lookup page links "Bulk License Look Up" to the data.illinois.gov dataset pzzh-kp68, "Professional Licensing", attributed to IDFPR. The Socrata metadata shows rowsUpdatedAt = 2026-11-30 and licence ODbL. IDFPR states daily updates for single lookup and weekly updates for bulk. The live Socrata query worked without a key: `https://data.illinois.gov/resource/pzzh-kp68.json?$where=...`. Physician rows sit under license_type "MEDICAL BOARD" with description "LICENSED PHYSICIAN AND SURGEON" (120,641 rows, all statuses), plus legacy "LICENSED OSTEOPATH" types. Whether current DOs are all filed under "Physician and Surgeon" is unverified. The live lookup uses a case-sensitive FormShield image CAPTCHA, and my one POST without it returned no results. The automated route is the dataset, not the lookup.

**Indiana.** Confirmed the known setup. The Search.aspx form has an empty hidden `Recaptcha1` field and loads no Google reCAPTCHA script. My single test search (profession "Medical Licensing Board", last name "smith", empty Recaptcha1) returned a 302 to SearchResults.aspx with results, and Details.aspx?result=GUID pages opened. The CAPTCHA is not enforced. License types include "Osteopathic Physician", so one board covers MD and DO. Bulk: PLA sells a customizable CSV download (name, license number, address, issue date, expiry, status) for "$150 for the first record" plus "$10 for each additional 1,000 records", and says the database is updated in real time. PLA also runs a documented "License Data REST API" (PLA eVerification API on MuleSoft Anypoint), with credentials issued by email on request. mylicense.in.gov sits behind Cloudflare, but no challenge was served.

**Iowa.** The DIAL Board of Medicine page links "Find a Physician" in the AMANDA portal and offers "Purchase Items... Data lists". The portal is an Angular app behind Cloudflare, which injects a JS detection script. The app bundle shows a reCAPTCHA v2 widget (`re-captcha`, required) on the query form. The search request it sends, `{"transactionCode":"PUBLIC_SEARCH_QUERY_IBM","transactionRequest":[argProfession, argNameFirst, argNameMiddle, argNameLast, argCity, argLicenseNo, argStatusCode, argSpecialty, argPublicDiscipline]}`, carries no token. My one test call without a token returned `successful: true`, but `responseObject` was an encrypted string that the app decrypts client-side. I did not attempt to decrypt it. Search inputs: profession, first, middle and last name, city, license number (MD-n or DO-n), status, specialty, public discipline. The app also has an "Export Data" button producing .xlsx in the browser. Data list price and format are unverified.

**Kansas.** www.ksbha.org is no longer the board site: it now serves an ad and consent-manager page, so don't use it. The official board site www.ksbha.ks.gov returned Akamai "Access Denied" to curl and WebFetch. The licensee search on kansas.gov works as a plain form: profession (MD = 04, DO = 05), last, first and middle initial, license number, city, specialty. My test returned "Number of Licensees found: 1-25 of 201", with detail pages at details.html?id=N. A third-party search summary says the board sells a licensee list as an Excel file for $45, but I couldn't open the board page to confirm, so that is unverified.

**Kentucky.** The POST form redirects to a GET URL, so automation needs only one request per surname: `http://web1.ky.gov/GenSearch/LicenseList.aspx?AGY=5&FLD1=<last>&FLD2=<license>&FLD3=<county or 0>&FLD4=<specialty or 0>`. The "smith" result (about 870 KB) included full details for every match, MDs and DOs together. Page shows "Load Date: Dec 01, 2026". The board's Data Request PDF says physician address lists (MD and DO) are ordered through Kentucky.gov (support@kentucky.gov), with pricing on request. Price is unverified.

**Louisiana.** The verify-license controller uses Google invisible reCAPTCHA v2 and sends the token in a `recaptchatoken` header. Code comments describe a 15-minute server-side token reuse window. My one test POST without a token got HTTP 401 with "Recaptcha validation failed", so the CAPTCHA is enforced. The board's verifications page offers an "OFFICIAL LIST" PDF of current licensees: "The list is updated every month. There is no charge for this list." The November 2026 file is a 30.9 MB PDF (HEAD checked, last modified 2026-11-02). Its columns are name, credential definition, credential number, expiry date and business address. It has no discipline data and covers current licensees only. LSBME rules confirm it licenses both medical and osteopathic degree holders.

**Maine (MD and DO).** Both boards use the PFR ALMS system by Sauper Associates. The MD board is Board=376 and the DO board is Board=383. The search page needs a cookie session (AspxAutoDetectCookieSupport). My first test returned nothing because my script wrongly filled the specialty listbox. The corrected single retry returned "206 records found" with ShowDetail tokens and an ExportToCSV link. Inputs: last name, first name, license no., NPI, profession, city, state, county, zip, specialty, active-only. The Maine robots.txt (rewritten, with comments explaining the change) disallows SearchResults.aspx, ShowDetail.aspx, ExportToCSV.aspx and ExportToPDF.aspx and sets Crawl-delay 10. Technically this would be Medium, but an automated workflow would read exactly the pages robots.txt excludes. The MD board says it sends VeriDoc its licensee database daily. I found no public bulk roster.

## Sources (all fetched 2026-12-01)

Georgia
- https://medicalboard.georgia.gov/verify-licensee
- https://gateway.medicalboard.georgia.gov/verification/search.aspx
- https://medicalboard.georgia.gov/document/document/medicalmalpracticecoverageforphysicians9-11-2026csv/download (first 1.5 KB only)
- https://medicalboard.georgia.gov/node/99 (MD and DO FAQ)
- https://gateway.medicalboard.georgia.gov/robots.txt (404)

Hawaii
- https://pvl.ehawaii.gov/pvlsearch/ (redirects to mypvl, 403)
- https://mypvl.dcca.hawaii.gov/public-license-search/ (403 Cloudflare)
- https://mypvl.dcca.hawaii.gov/robots.txt
- https://cca.hawaii.gov/pvl/boards/medical/
- https://cca.hawaii.gov/pvl/reports/

Idaho
- https://bom.idaho.gov (redirect target apps-dopl.idaho.gov did not resolve)
- https://dopl.idaho.gov/bom/
- https://dopl.idaho.gov/bom/bom-licensing/
- https://edopl.idaho.gov/OnlineServices/?link=PubSearch
- https://edopl.idaho.gov/OnlineServices/Config/WDC.Init.js?Application=TAP&Language=ENG&h=92349563
- https://edopl.idaho.gov/robots.txt
- https://dopl.idaho.gov/public-records-request/

Illinois
- https://idfpr.illinois.gov/checklicense.html
- https://online-dfpr.micropact.com/lookup/licenselookup.aspx
- https://online-dfpr.micropact.com/Controls/LicenseLookup.js
- https://online-dfpr.micropact.com/robots.txt
- https://data.illinois.gov/api/views/pzzh-kp68.json
- https://data.illinois.gov/resource/pzzh-kp68.json (two queries)

Indiana
- https://mylicense.in.gov/EVerification/Search.aspx, SearchResults.aspx, Details.aspx
- https://mylicense.in.gov/robots.txt
- https://secure.in.gov/pla/license/download-license-files
- https://secure.in.gov/apps/pla/license/bulk/pla_bulk_ia
- https://secure.in.gov/pla/license/verification-api
- https://gov.anypoint.mulesoft.com/exchange/portals/state-of-in-iot-ela/2685cd49-8ffb-48ff-ac98-a7940e4dafe1/pla-everification-api

Iowa
- https://dial.iowa.gov/about-dial/boards-and-commissions/medicine
- https://dial.iowa.gov/about-dial/boards-and-commissions/board-medicine/online-services
- https://amanda-portal.idph.state.ia.us/ibm/portal/ plus main, runtime and lazy-chunk JS bundles
- https://amanda-portal.idph.state.ia.us/ibmrest/api/public/executeCustomTransaction (one POST)

Kansas
- https://www.ksbha.org (no longer the board site)
- https://www.ksbha.ks.gov/ (Akamai 403)
- https://www.kansas.gov/ssrv-ksbhada/search.html, results.html, details.html?id=804973408
- https://www.kansas.gov/ssrv-ksbhada/disclaimer.html
- https://portal.kansas.gov/robots.txt
- https://ksbha.ks.gov/forms/requests/licensure-lists-queries (403, list price unverified)

Kentucky
- https://kbml.ky.gov/Pages/index.aspx
- https://kbml.ky.gov/physician/Pages/Physician-Profile-Verification-of-Physician-License.aspx
- http://web1.ky.gov/GenSearch/LicenseSearch.aspx?AGY=5 and LicenseList.aspx result
- https://kbml.ky.gov/Documents/Data%20Request.pdf
- http://www.state.ky.us/agencies/kbml/finalorders/disclaimer.html

Louisiana
- https://www.lsbme.la.gov/content/verifications
- https://online.lasbme.org/ plus app.web-api-url.constant.js, app.route.js, verify-license.service.js, verify-license.controller.js
- https://ws.lasbme.org/api/Individual/IndividualVerifyLicenseLAMED/ (one POST, 401)
- https://a.storyblok.com/f/150540/x/115f0b9071/official-list-november-2026.pdf (HEAD only)
- https://www.lsbme.la.gov/content/application-instructions-initial-licensure-visiting-physician-evaluation-permit

Maine
- https://www.maine.gov/md/licensure/license-verification
- https://www.maine.gov/osteo/
- https://www.pfr.maine.gov/ALMSOnline/ALMSQuery/SearchIndividual.aspx?Board=376, SearchResults.aspx, one ShowDetail.aspx
- https://www.pfr.maine.gov/ALMSOnline/ALMSQuery/SearchIndividual.aspx?Board=383
- https://www.pfr.maine.gov/robots.txt
