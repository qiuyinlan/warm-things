create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('image', 'text', 'link')),
  title text not null default '',
  content text not null default '',
  summary text,
  link_url text,
  link_title text,
  link_description text,
  image_url text,
  project_id uuid,
  project_name text,
  cover_asset_id uuid,
  tags text[] not null default array['全部']::text[],
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  visibility text not null default 'public' check (visibility in ('public', 'private', 'unlisted')),
  is_pinned boolean not null default false,
  sort_order numeric(10, 2) not null default 0,
  display_date date not null default current_date,
  captured_at timestamptz,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

alter table public.entries add column if not exists summary text;
alter table public.entries alter column title set default '';
alter table public.entries add column if not exists link_title text;
alter table public.entries add column if not exists link_description text;
alter table public.entries add column if not exists project_id uuid;
alter table public.entries add column if not exists project_name text;
alter table public.entries add column if not exists cover_asset_id uuid;
alter table public.entries add column if not exists status text not null default 'published';
alter table public.entries add column if not exists visibility text not null default 'public';
alter table public.entries add column if not exists is_pinned boolean not null default false;
alter table public.entries add column if not exists sort_order numeric(10, 2) not null default 0;
alter table public.entries add column if not exists display_date date not null default current_date;
alter table public.entries add column if not exists captured_at timestamptz;
alter table public.entries add column if not exists published_at timestamptz not null default now();
alter table public.entries add column if not exists updated_at timestamptz not null default now();
alter table public.entries add column if not exists deleted_at timestamptz;
alter table public.entries add column if not exists extra jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'entries_status_check'
  ) then
    alter table public.entries
      add constraint entries_status_check
      check (status in ('draft', 'published', 'archived'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'entries_visibility_check'
  ) then
    alter table public.entries
      add constraint entries_visibility_check
      check (visibility in ('public', 'private', 'unlisted'));
  end if;
end
$$;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  summary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects add column if not exists summary text not null default '';
alter table public.projects add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'entries_project_id_fkey'
  ) then
    alter table public.entries
      add constraint entries_project_id_fkey
      foreign key (project_id)
      references public.projects (id)
      on delete set null;
  end if;
end
$$;

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid references public.entries (id) on delete cascade,
  kind text not null default 'image' check (kind in ('image', 'video', 'audio', 'file', 'cover')),
  storage_path text not null unique,
  public_url text not null,
  mime_type text,
  file_size bigint,
  width integer,
  height integer,
  duration_seconds numeric(10, 2),
  original_filename text,
  alt_text text,
  dominant_color text,
  blur_data text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb
);

alter table public.assets add column if not exists kind text not null default 'image';
alter table public.assets add column if not exists mime_type text;
alter table public.assets add column if not exists file_size bigint;
alter table public.assets add column if not exists width integer;
alter table public.assets add column if not exists height integer;
alter table public.assets add column if not exists duration_seconds numeric(10, 2);
alter table public.assets add column if not exists original_filename text;
alter table public.assets add column if not exists alt_text text;
alter table public.assets add column if not exists dominant_color text;
alter table public.assets add column if not exists blur_data text;
alter table public.assets add column if not exists sort_order integer not null default 0;
alter table public.assets add column if not exists updated_at timestamptz not null default now();
alter table public.assets add column if not exists meta jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'assets_kind_check'
  ) then
    alter table public.assets
      add constraint assets_kind_check
      check (kind in ('image', 'video', 'audio', 'file', 'cover'));
  end if;
end
$$;

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  slug text not null,
  color text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

create table if not exists public.entry_tags (
  entry_id uuid not null references public.entries (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, tag_id)
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'entries_cover_asset_id_fkey'
  ) then
    alter table public.entries
      add constraint entries_cover_asset_id_fkey
      foreign key (cover_asset_id)
      references public.assets (id)
      on delete set null;
  end if;
end
$$;

create index if not exists entries_created_at_idx on public.entries (created_at desc);
create index if not exists entries_display_date_idx on public.entries (display_date desc);
create index if not exists entries_project_id_idx on public.entries (project_id);
create index if not exists entries_project_name_idx on public.entries (project_name);
create index if not exists entries_status_idx on public.entries (status);
create index if not exists entries_visibility_idx on public.entries (visibility);
create index if not exists entries_cover_asset_id_idx on public.entries (cover_asset_id);
create index if not exists entries_tags_idx on public.entries using gin (tags);
create index if not exists projects_user_id_idx on public.projects (user_id);
create index if not exists projects_created_at_idx on public.projects (created_at desc);
create index if not exists assets_entry_id_idx on public.assets (entry_id);
create index if not exists assets_user_id_idx on public.assets (user_id);
create index if not exists tags_user_id_slug_idx on public.tags (user_id, slug);
create index if not exists entry_tags_tag_id_idx on public.entry_tags (tag_id);

drop trigger if exists set_entries_updated_at on public.entries;
create trigger set_entries_updated_at
before update on public.entries
for each row
execute function public.set_updated_at();

drop trigger if exists set_assets_updated_at on public.assets;
create trigger set_assets_updated_at
before update on public.assets
for each row
execute function public.set_updated_at();

drop trigger if exists set_projects_updated_at on public.projects;
create trigger set_projects_updated_at
before update on public.projects
for each row
execute function public.set_updated_at();

drop trigger if exists set_tags_updated_at on public.tags;
create trigger set_tags_updated_at
before update on public.tags
for each row
execute function public.set_updated_at();

alter table public.entries enable row level security;
alter table public.projects enable row level security;
alter table public.assets enable row level security;
alter table public.tags enable row level security;
alter table public.entry_tags enable row level security;

drop policy if exists "Public can read entries" on public.entries;
create policy "Public can read entries"
on public.entries
for select
using (deleted_at is null and visibility in ('public', 'unlisted'));

drop policy if exists "Authenticated users can insert own entries" on public.entries;
create policy "Authenticated users can insert own entries"
on public.entries
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can update own entries" on public.entries;
create policy "Authenticated users can update own entries"
on public.entries
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can delete own entries" on public.entries;
create policy "Authenticated users can delete own entries"
on public.entries
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Public can read projects" on public.projects;
create policy "Public can read projects"
on public.projects
for select
using (true);

drop policy if exists "Authenticated users can insert own projects" on public.projects;
create policy "Authenticated users can insert own projects"
on public.projects
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can update own projects" on public.projects;
create policy "Authenticated users can update own projects"
on public.projects
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can delete own projects" on public.projects;
create policy "Authenticated users can delete own projects"
on public.projects
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Public can read assets" on public.assets;
create policy "Public can read assets"
on public.assets
for select
using (true);

drop policy if exists "Authenticated users can insert own assets" on public.assets;
create policy "Authenticated users can insert own assets"
on public.assets
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can update own assets" on public.assets;
create policy "Authenticated users can update own assets"
on public.assets
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can delete own assets" on public.assets;
create policy "Authenticated users can delete own assets"
on public.assets
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Public can read tags" on public.tags;
create policy "Public can read tags"
on public.tags
for select
using (true);

drop policy if exists "Authenticated users can insert own tags" on public.tags;
create policy "Authenticated users can insert own tags"
on public.tags
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can update own tags" on public.tags;
create policy "Authenticated users can update own tags"
on public.tags
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can delete own tags" on public.tags;
create policy "Authenticated users can delete own tags"
on public.tags
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Public can read entry tags" on public.entry_tags;
create policy "Public can read entry tags"
on public.entry_tags
for select
using (true);

drop policy if exists "Authenticated users can insert own entry tags" on public.entry_tags;
create policy "Authenticated users can insert own entry tags"
on public.entry_tags
for insert
to authenticated
with check (
  exists (
    select 1
    from public.entries e
    where e.id = entry_id
      and e.user_id = auth.uid()
  )
  and exists (
    select 1
    from public.tags t
    where t.id = tag_id
      and t.user_id = auth.uid()
  )
);

drop policy if exists "Authenticated users can delete own entry tags" on public.entry_tags;
create policy "Authenticated users can delete own entry tags"
on public.entry_tags
for delete
to authenticated
using (
  exists (
    select 1
    from public.entries e
    where e.id = entry_id
      and e.user_id = auth.uid()
  )
);

insert into storage.buckets (id, name, public)
values ('warmth-media', 'warmth-media', true)
on conflict (id) do nothing;

drop policy if exists "Public can view warmth media" on storage.objects;
create policy "Public can view warmth media"
on storage.objects
for select
using (bucket_id = 'warmth-media');

drop policy if exists "Authenticated users can upload warmth media" on storage.objects;
create policy "Authenticated users can upload warmth media"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'warmth-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Authenticated users can update own warmth media" on storage.objects;
create policy "Authenticated users can update own warmth media"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'warmth-media'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'warmth-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Authenticated users can delete own warmth media" on storage.objects;
create policy "Authenticated users can delete own warmth media"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'warmth-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);
