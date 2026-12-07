-- License Lookup Demo: tables, indexes, row-level security, timing trigger, Realtime.
-- Project: license-lookup-demo (ref YOUR-PROJECT-REF). Applied as migration "001_schema".

-- ---------------------------------------------------------------------------
-- states: one row per supported state
-- ---------------------------------------------------------------------------
create table public.states (
  code             text primary key check (code ~ '^[A-Z]{2}$'),
  name             text not null,
  adapter          text not null check (adapter in ('socrata', 'mylicense', 'ca_dca', 'fl_mqa', 'ky')),
  source_method    text not null check (source_method in ('open_data', 'api', 'search_page')),
  source_label     text not null,
  source_home_url  text,
  fields_available text,
  notes            text,
  live             boolean not null default true,
  attribution      text
);

-- ---------------------------------------------------------------------------
-- lookups: one row per search
-- ---------------------------------------------------------------------------
create table public.lookups (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  state          text not null references public.states (code),
  first_name     text,
  last_name      text,
  license_number text,
  city           text,
  status         text not null default 'queued'
                 check (status in ('queued', 'searching', 'complete', 'no_match', 'error')),
  result_count   integer,
  error_message  text,
  started_at     timestamptz,
  finished_at    timestamptz,
  duration_ms    integer,
  constraint lookups_name_or_number check (
    nullif(btrim(last_name), '') is not null or nullif(btrim(license_number), '') is not null
  )
);

create index lookups_created_at_idx on public.lookups (created_at desc);
create index lookups_created_by_idx on public.lookups (created_by);
create index lookups_state_idx on public.lookups (state);

-- ---------------------------------------------------------------------------
-- licenses: one row per license found (the standard record)
-- ---------------------------------------------------------------------------
create table public.licenses (
  id                uuid primary key default gen_random_uuid(),
  lookup_id         uuid not null references public.lookups (id) on delete cascade,
  state             text not null,
  full_name         text,
  first_name        text,
  middle_name       text,
  last_name         text,
  license_number    text,
  profession        text,
  license_type      text,
  degree            text check (degree in ('MD', 'DO')),
  status            text check (status in ('Active', 'Expired', 'Inactive', 'Suspended', 'Revoked', 'Probation', 'Other')),
  status_raw        text,
  issue_date        date,
  expiration_date   date,
  last_renewed_date date,
  obtained_by       text,
  city              text,
  addr_state        text,
  zip               text,
  county            text,
  discipline        text not null default 'unknown' check (discipline in ('yes', 'no', 'unknown')),
  discipline_note   text,
  source_url        text,
  source_method     text check (source_method in ('open_data', 'api', 'search_page')),
  raw               jsonb,
  fetched_at        timestamptz not null default now()
);

create index licenses_lookup_id_idx on public.licenses (lookup_id);

-- ---------------------------------------------------------------------------
-- Timing: the database stamps started_at, finished_at and duration_ms
-- when n8n changes a lookup's status, so the clocks stay in one place.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.lookups_set_timing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'searching' and new.started_at is null then
      new.started_at := now();
    end if;
    if new.status in ('complete', 'no_match', 'error') then
      new.finished_at := coalesce(new.finished_at, now());
      if new.started_at is not null then
        new.duration_ms := (extract(epoch from (new.finished_at - new.started_at)) * 1000)::integer;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger lookups_set_timing
before update on public.lookups
for each row execute function private.lookups_set_timing();

-- ---------------------------------------------------------------------------
-- Row-level security
--   states, licenses: signed-in users read; only the service role writes.
--   lookups: signed-in users read all and insert their own queued searches;
--            only the service role updates.
-- The service role (used by n8n) bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.states   enable row level security;
alter table public.lookups  enable row level security;
alter table public.licenses enable row level security;

create policy "Signed-in users can read states"
  on public.states for select to authenticated using (true);

create policy "Signed-in users can read lookups"
  on public.lookups for select to authenticated using (true);

create policy "Signed-in users can add their own queued lookups"
  on public.lookups for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and status = 'queued'
    and result_count is null
    and error_message is null
    and started_at is null
    and finished_at is null
    and duration_ms is null
  );

create policy "Signed-in users can read licenses"
  on public.licenses for select to authenticated using (true);

-- Belt and braces on top of RLS: anon gets nothing, signed-in users get only
-- what the policies above allow.
revoke all on public.states, public.lookups, public.licenses from anon;
revoke insert, update, delete, truncate on public.states, public.licenses from authenticated;
revoke update, delete, truncate on public.lookups from authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: the dashboard listens for changes on lookups and licenses
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.lookups, public.licenses;
