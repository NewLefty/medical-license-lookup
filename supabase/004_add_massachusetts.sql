-- License Lookup Demo: Massachusetts replaces California as the 10th state (decided 2026-12-01).
-- California stays in the table with live = false. Massachusetts is live = false until its adapter passes tests.

alter table public.states drop constraint if exists states_adapter_check;
alter table public.states add constraint states_adapter_check
  check (adapter in ('socrata', 'mylicense', 'ca_dca', 'fl_mqa', 'ky', 'ma_borim'));

insert into public.states
  (code, name, adapter, source_method, source_label, source_home_url, fields_available, notes, live, attribution)
values
  ('MA', 'Massachusetts', 'ma_borim', 'search_page',
   'Massachusetts Board of Registration in Medicine, Find My Doctor (findmydoctor.mass.gov)',
   'https://findmydoctor.mass.gov/',
   'Name, license number, license type, original and expiration dates, degree, profile status, business city and zip, specialties',
   'Live search through the JSON service behind the Find My Doctor page. One request per search, no CAPTCHA. BORIM terms page could not be read (mass.gov blocks automated fetches).',
   false, null);

update public.states
set notes = 'Official API. Dropped from the demo on 2026-12-01 (key approval pending); Massachusetts is the 10th state instead.'
where code = 'CA';
