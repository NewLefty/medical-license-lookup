-- License Lookup Demo: the 10 states. Applied as migration "002_seed_states".
-- Sources and column names come from spec.md and research/ (checked 2026-12-01).
-- California is live = false until DCA approves the Search API app key.

insert into public.states
  (code, name, adapter, source_method, source_label, source_home_url, fields_available, notes, live, attribution)
values
  ('TX', 'Texas', 'socrata', 'open_data',
   'Texas Medical Board open data (data.texas.gov)',
   'https://data.texas.gov/d/tm3v-pfq9',
   'Name, license number, issue and expiry dates, status, degree, practice city/state/zip, discipline status and current board action',
   'Updated daily. MD and DO in one board. The board''s own lookup site limits automated access, so only the open data set is used. Record links point to the TMB profile site for a person to check.',
   true, null),

  ('IL', 'Illinois', 'socrata', 'open_data',
   'IDFPR Professional Licensing open data (data.illinois.gov)',
   'https://data.illinois.gov/d/pzzh-kp68',
   'Name, license number, status, original issue and expiry dates, city, state, zip, county, ever disciplined, action and reason',
   'Bulk data set updated weekly, so it can lag the live lookup. Physicians and surgeons plus legacy osteopath license types.',
   true,
   'Illinois data: IDFPR "Professional Licensing" data set on data.illinois.gov, made available under the Open Database License (ODbL).'),

  ('WA', 'Washington', 'socrata', 'open_data',
   'WA DOH Health Care Provider Credential Data (data.wa.gov)',
   'https://data.wa.gov/d/qxh8-f4bd',
   'Name, credential number, credential type, status, first issue and expiry dates, action taken (yes/no)',
   'Updated daily, public domain. No address fields. DOH asks people not to scrape its search, so only the open data set is used.',
   true, null),

  ('CO', 'Colorado', 'socrata', 'open_data',
   'Colorado DORA Professional and Occupational Licenses (data.colorado.gov)',
   'https://data.colorado.gov/d/7s5z-vewr',
   'Name, license number, first issue, last renewed and expiry dates, status, degree, city, state, zip, case number and program action, verify link',
   'Public domain. MD and DO share license type DR. Data freshness to be confirmed.',
   true, null),

  ('CT', 'Connecticut', 'socrata', 'open_data',
   'CT DPH State Licenses and Credentials (data.ct.gov)',
   'https://data.ct.gov/d/ngch-56tr',
   'Name, credential number, status, issue and expiry dates, city, state, zip',
   'Updated daily, public domain. No discipline field, so discipline shows as unknown.',
   true, null),

  ('IN', 'Indiana', 'mylicense', 'search_page',
   'Indiana Professional Licensing Agency license search (mylicense.in.gov)',
   'https://mylicense.in.gov/EVerification/',
   'Name, license number, license type, status, issue and expiry dates, city, state, discipline on the detail page',
   'Live search page. At most 5 detail pages opened per lookup.',
   true, null),

  ('NJ', 'New Jersey', 'mylicense', 'search_page',
   'NJ Board of Medical Examiners license verification (newjersey.mylicense.com)',
   'https://newjersey.mylicense.com/verification/',
   'Name, license number, license type, status, issue and expiry dates, city, state',
   'Live search page, same software as Indiana. The site says it is for verification only.',
   true, null),

  ('CA', 'California', 'ca_dca', 'api',
   'California DCA Search API (Medical Board and Osteopathic Board)',
   'https://search.dca.ca.gov/',
   'Name, license number, status, issue and expiry dates, city, discipline flag',
   'Official API. Not live until DCA approves the app key.',
   false, null),

  ('FL', 'Florida', 'fl_mqa', 'search_page',
   'Florida DOH MQA Health Care Provider search',
   'https://mqa-internet.doh.state.fl.us/MQASearchServices/HealthCareProviders',
   'Name, license number, profession, status, issue and expiry dates, address, discipline on file',
   'Live search page. Board of Medicine and Board of Osteopathic Medicine. At most 5 detail pages opened per lookup.',
   true, null),

  ('KY', 'Kentucky', 'ky', 'search_page',
   'Kentucky Board of Medical Licensure license search (web1.ky.gov)',
   'https://web1.ky.gov/GenSearch/LicenseSearch.aspx?AGY=5',
   'Name, license number, status, expiry date, city, county, year licensed, board actions',
   'One search page returns full details for every match, MDs and DOs together.',
   true, null);
