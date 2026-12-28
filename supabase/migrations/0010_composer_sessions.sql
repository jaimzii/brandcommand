-- 0010_composer_sessions.sql
-- Drive-pick interview state for the Create Post modal (Domain F).

create table public.composer_sessions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid references public.content_items (id) on delete set null,
  drive_file_id text not null,
  drive_file_name text,
  interviewer_notes text,
  guesses jsonb not null default '{}'::jsonb,
  backstory jsonb not null default '{}'::jsonb,
  caption_draft text,
  status text not null default 'open'
    check (status in ('open', 'complete')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index composer_sessions_brand_id_idx
  on public.composer_sessions (brand_id);

alter table public.composer_sessions enable row level security;

create policy composer_sessions_all on public.composer_sessions
  for all to authenticated
  using (public.can_access_brand(brand_id))
  with check (public.can_access_brand(brand_id));

create trigger composer_sessions_updated_at
  before update on public.composer_sessions
  for each row execute function public.set_updated_at();
