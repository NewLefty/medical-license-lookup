-- License Lookup Demo: trim whitespace from the Vault values before sending.
-- Applied as migration "004_trim_router_secret".
-- Why: a secret copied from the terminal (openssl ... | pbcopy) carries a
-- trailing line break. The Vault keeps it, the n8n credential field drops it,
-- so the header would never match. Trimming here makes both sides agree.

create or replace function private.notify_license_router()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  select btrim(decrypted_secret, E' \t\r\n') into v_url
    from vault.decrypted_secrets where name = 'license_router_url';
  select btrim(decrypted_secret, E' \t\r\n') into v_secret
    from vault.decrypted_secrets where name = 'license_router_secret';

  if nullif(v_url, '') is null or nullif(v_secret, '') is null then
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
