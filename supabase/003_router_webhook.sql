-- License Lookup Demo: database webhook from lookups INSERT to the n8n Router.
-- Applied as migration "003_router_webhook".
--
-- This is a Supabase Database Webhook built directly in SQL (same pg_net
-- mechanism the dashboard's Webhooks screen uses). The difference: the shared
-- secret is read from Supabase Vault at send time, so it never sits in plain
-- text in the trigger definition, in this file, or in the migration history.
--
-- Two Vault entries are used:
--   license_router_url     the Router's production webhook URL (not secret; set below)
--   license_router_secret  the shared secret, added by the owner in the dashboard
--                          (Integrations > Vault > Add new secret)
-- If either is missing, the lookup stays "queued" and nothing is sent.

create extension if not exists pg_net with schema extensions;

create function private.notify_license_router()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'license_router_url';
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'license_router_secret';

  if v_url is null or v_secret is null then
    raise warning 'License router is not configured in Vault; lookup % stays queued', new.id;
    return new;
  end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', tg_table_name,
      'schema', tg_table_schema,
      'record', to_jsonb(new),
      'old_record', null
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', v_secret
    ),
    timeout_milliseconds := 5000
  );

  return new;
end;
$$;

revoke all on function private.notify_license_router() from public, anon, authenticated;

create trigger lookups_notify_router
after insert on public.lookups
for each row execute function private.notify_license_router();

-- Router URL (not a secret; the header secret protects the webhook).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'license_router_url') then
    perform vault.create_secret(
      'https://YOUR-N8N-HOST/webhook/license-lookup-router',
      'license_router_url',
      'n8n License Lookup Router production webhook URL (not secret)'
    );
  end if;
end;
$$;
