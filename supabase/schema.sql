-- THE QUIET PLACE — Supabase schema
-- WARNING: These policies make the journal publicly readable and writable without login.
-- Anyone who discovers the site/API can read, create, edit, and delete all entries and attachments.
-- Do not store confidential prayer requests, private information, or sensitive personal data.
-- For private use, replace these policies with Supabase Auth + owner-based RLS before publishing.

create extension if not exists pgcrypto;

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Sermons','SOP Studies','Bible Study','Prayer Journal','Reflections','Library')),
  entry_date date not null default current_date,
  tags text[] not null default '{}',
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists journal_entries_category_idx on public.journal_entries(category);
create index if not exists journal_entries_updated_idx on public.journal_entries(updated_at desc);
create index if not exists journal_entries_tags_idx on public.journal_entries using gin(tags);

create table if not exists public.journal_attachments (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries(id) on delete cascade,
  file_name text not null,
  file_path text not null unique,
  public_url text not null,
  created_at timestamptz not null default now()
);

alter table public.journal_entries enable row level security;
alter table public.journal_attachments enable row level security;

drop policy if exists "Public can read journal entries" on public.journal_entries;
drop policy if exists "Public can create journal entries" on public.journal_entries;
drop policy if exists "Public can update journal entries" on public.journal_entries;
drop policy if exists "Public can delete journal entries" on public.journal_entries;
create policy "Public can read journal entries" on public.journal_entries for select to anon, authenticated using (true);
create policy "Public can create journal entries" on public.journal_entries for insert to anon, authenticated with check (true);
create policy "Public can update journal entries" on public.journal_entries for update to anon, authenticated using (true) with check (true);
create policy "Public can delete journal entries" on public.journal_entries for delete to anon, authenticated using (true);

drop policy if exists "Public can read attachment records" on public.journal_attachments;
drop policy if exists "Public can create attachment records" on public.journal_attachments;
drop policy if exists "Public can delete attachment records" on public.journal_attachments;
create policy "Public can read attachment records" on public.journal_attachments for select to anon, authenticated using (true);
create policy "Public can create attachment records" on public.journal_attachments for insert to anon, authenticated with check (true);
create policy "Public can delete attachment records" on public.journal_attachments for delete to anon, authenticated using (true);

-- Public bucket: uploaded files can be accessed by anyone with their URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal-files', 'journal-files', true, 20971520, null)
on conflict (id) do update set public = true;

drop policy if exists "Public can upload journal files" on storage.objects;
drop policy if exists "Public can read journal files" on storage.objects;
drop policy if exists "Public can delete journal files" on storage.objects;
create policy "Public can upload journal files" on storage.objects for insert to anon, authenticated with check (bucket_id = 'journal-files');
create policy "Public can read journal files" on storage.objects for select to anon, authenticated using (bucket_id = 'journal-files');
create policy "Public can delete journal files" on storage.objects for delete to anon, authenticated using (bucket_id = 'journal-files');
