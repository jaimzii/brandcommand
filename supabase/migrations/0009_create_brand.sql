-- 0009_create_brand.sql
-- Owner (or first signed-in user) creates a brand and becomes its owner.
-- user_brands stays unwritable from the Data API.

create or replace function public.create_brand(p_name text, p_slug text)
returns public.brands
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  has_owners boolean;
  cleaned_name text;
  cleaned_slug text;
  result public.brands;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  cleaned_name := nullif(btrim(coalesce(p_name, '')), '');
  cleaned_slug := lower(btrim(coalesce(p_slug, '')));

  if cleaned_name is null then
    raise exception 'Name is required';
  end if;

  if cleaned_slug is null or cleaned_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Slug must be lowercase letters, numbers, and hyphens';
  end if;

  if cleaned_slug in ('admin', 'login', 'auth', 'all') then
    raise exception 'That slug is reserved';
  end if;

  select exists (
    select 1 from public.user_brands where role = 'owner'
  ) into has_owners;

  if has_owners and not public.is_brand_owner() then
    raise exception 'Owner access required';
  end if;

  insert into public.brands (slug, name)
  values (cleaned_slug, cleaned_name)
  returning * into result;

  insert into public.user_brands (user_id, brand_id, role)
  values (auth.uid(), result.id, 'owner');

  insert into public.user_brands (user_id, brand_id, role)
  select distinct ub.user_id, result.id, 'owner'
  from public.user_brands ub
  where ub.role = 'owner'
    and ub.user_id is distinct from auth.uid()
  on conflict do nothing;

  return result;
exception
  when unique_violation then
    raise exception 'A brand with that slug already exists';
end;
$$;

revoke all on function public.create_brand(text, text) from public, anon;
grant execute on function public.create_brand(text, text) to authenticated;
