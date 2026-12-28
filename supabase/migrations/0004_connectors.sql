-- 0004_connectors.sql
-- Per-brand connection metadata in public; API keys in Vault.
-- Writes go through RPCs (owner only). SPA never selects decrypted secrets.

create extension if not exists supabase_vault with schema vault;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.connector_provider as enum (
  'posthog',
  'gsc',
  'omnisocials',
  'meta'
);

create type public.connector_status as enum ('active', 'error', 'disconnected');

create table public.brand_connectors (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  provider public.connector_provider not null,
  external_account_id text,
  display_label text,
  vault_secret_id uuid,
  secret_hint text,
  status public.connector_status not null default 'disconnected',
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, provider)
);

create index brand_connectors_brand_id_idx
  on public.brand_connectors (brand_id);

comment on table public.brand_connectors is
  'Per-brand analytics/social connections. Keys live in vault.secrets, referenced by vault_secret_id.';

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger brand_connectors_set_updated_at
  before update on public.brand_connectors
  for each row
  execute function public.set_updated_at();

alter table public.brand_connectors enable row level security;

create policy brand_connectors_select on public.brand_connectors
  for select to authenticated
  using (public.can_access_brand(brand_id));

-- No insert/update/delete for authenticated — owner writes via RPC.
-- service_role (ingest) bypasses RLS to patch status / last_error / last_synced_at.

grant select on table public.brand_connectors to authenticated;
grant all on table public.brand_connectors to service_role;

revoke select on table vault.decrypted_secrets from anon, authenticated;
revoke select on table vault.secrets from anon, authenticated;

create or replace function private.secret_hint(secret text)
returns text
language sql
immutable
set search_path = pg_temp
as $$
  select case
    when secret is null or length(secret) = 0 then null
    when length(secret) <= 4 then repeat('•', length(secret))
    else '••••' || right(secret, 4)
  end;
$$;

create or replace function private.save_brand_connector(
  p_brand_id uuid,
  p_provider public.connector_provider,
  p_external_account_id text default null,
  p_secret text default null,
  p_display_label text default null
)
returns public.brand_connectors
language plpgsql
security definer
set search_path = public, private, vault, pg_temp
as $$
declare
  existing public.brand_connectors;
  secret_id uuid;
  cleaned text;
  result public.brand_connectors;
begin
  if not public.is_brand_owner() then
    raise exception 'Owner access required';
  end if;

  if p_brand_id is null then
    raise exception 'brand_id is required';
  end if;

  cleaned := nullif(btrim(coalesce(p_secret, '')), '');

  select * into existing
  from public.brand_connectors
  where brand_id = p_brand_id and provider = p_provider;

  if cleaned is null and existing.vault_secret_id is null then
    raise exception 'API key is required to connect';
  end if;

  if cleaned is not null then
    if existing.vault_secret_id is not null then
      perform vault.update_secret(
        existing.vault_secret_id,
        cleaned,
        'brand/' || p_brand_id::text || '/' || p_provider::text,
        p_provider::text || ' key for brand ' || p_brand_id::text
      );
      secret_id := existing.vault_secret_id;
    else
      secret_id := vault.create_secret(
        cleaned,
        'brand/' || p_brand_id::text || '/' || p_provider::text,
        p_provider::text || ' key for brand ' || p_brand_id::text
      );
    end if;
  else
    secret_id := existing.vault_secret_id;
  end if;

  insert into public.brand_connectors (
    brand_id,
    provider,
    external_account_id,
    display_label,
    vault_secret_id,
    secret_hint,
    status,
    last_error
  )
  values (
    p_brand_id,
    p_provider,
    nullif(btrim(coalesce(p_external_account_id, '')), ''),
    nullif(btrim(coalesce(p_display_label, '')), ''),
    secret_id,
    case
      when cleaned is not null then private.secret_hint(cleaned)
      else existing.secret_hint
    end,
    'active',
    null
  )
  on conflict (brand_id, provider) do update
    set
      external_account_id = excluded.external_account_id,
      display_label = coalesce(excluded.display_label, public.brand_connectors.display_label),
      vault_secret_id = excluded.vault_secret_id,
      secret_hint = excluded.secret_hint,
      status = 'active',
      last_error = null
  returning * into result;

  return result;
end;
$$;

create or replace function private.disconnect_brand_connector(
  p_brand_id uuid,
  p_provider public.connector_provider
)
returns public.brand_connectors
language plpgsql
security definer
set search_path = public, vault, pg_temp
as $$
declare
  existing public.brand_connectors;
  result public.brand_connectors;
begin
  if not public.is_brand_owner() then
    raise exception 'Owner access required';
  end if;

  select * into existing
  from public.brand_connectors
  where brand_id = p_brand_id and provider = p_provider;

  if not found then
    raise exception 'Connector not found';
  end if;

  if existing.vault_secret_id is not null then
    delete from vault.secrets where id = existing.vault_secret_id;
  end if;

  update public.brand_connectors
  set
    vault_secret_id = null,
    secret_hint = null,
    status = 'disconnected',
    last_error = null
  where id = existing.id
  returning * into result;

  return result;
end;
$$;

create or replace function public.save_brand_connector(
  p_brand_id uuid,
  p_provider public.connector_provider,
  p_external_account_id text default null,
  p_secret text default null,
  p_display_label text default null
)
returns public.brand_connectors
language sql
security definer
set search_path = public, private, vault, pg_temp
as $$
  select * from private.save_brand_connector(
    p_brand_id,
    p_provider,
    p_external_account_id,
    p_secret,
    p_display_label
  );
$$;

create or replace function public.disconnect_brand_connector(
  p_brand_id uuid,
  p_provider public.connector_provider
)
returns public.brand_connectors
language sql
security definer
set search_path = public, private, vault, pg_temp
as $$
  select * from private.disconnect_brand_connector(p_brand_id, p_provider);
$$;

-- Ingest (service_role) reads decrypted keys. Never grant to authenticated.
create or replace function public.read_connector_secret(p_connector_id uuid)
returns text
language plpgsql
security definer
set search_path = public, vault, pg_temp
as $$
declare
  result text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service_role required';
  end if;

  select ds.decrypted_secret
    into result
  from public.brand_connectors c
  join vault.decrypted_secrets ds on ds.id = c.vault_secret_id
  where c.id = p_connector_id;

  if result is null then
    raise exception 'No secret stored for this connector';
  end if;

  return result;
end;
$$;

revoke all on function private.save_brand_connector(uuid, public.connector_provider, text, text, text) from public, anon, authenticated;
revoke all on function private.disconnect_brand_connector(uuid, public.connector_provider) from public, anon, authenticated;
revoke all on function public.save_brand_connector(uuid, public.connector_provider, text, text, text) from public, anon;
revoke all on function public.disconnect_brand_connector(uuid, public.connector_provider) from public, anon;
revoke all on function public.read_connector_secret(uuid) from public, anon, authenticated;

grant execute on function public.save_brand_connector(uuid, public.connector_provider, text, text, text) to authenticated;
grant execute on function public.disconnect_brand_connector(uuid, public.connector_provider) to authenticated;
grant execute on function public.read_connector_secret(uuid) to service_role;
