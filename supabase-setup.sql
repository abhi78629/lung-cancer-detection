-- Enable UUID extension (required for uuid generation in Postgres)
create extension if not exists "uuid-ossp";

-- Reports table for pneumonia model output per authenticated user
create table if not exists public.reports (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  image_url text not null,
  disease text not null default 'Pneumonia',
  level text not null check (level in ('Low', 'Medium', 'High')),
  confidence float not null,
  created_at timestamptz not null default now()
);

create index if not exists reports_user_created_at_idx
  on public.reports (user_id, created_at desc);

alter table public.reports enable row level security;

-- Only owners can access their rows
drop policy if exists "Users can access their own reports" on public.reports;
create policy "Users can access their own reports"
on public.reports
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Storage bucket: xray-images (private)
insert into storage.buckets (id, name, public)
values ('xray-images', 'xray-images', false)
on conflict (id) do update set public = excluded.public;

-- Bucket policies for private user-specific access
drop policy if exists "Authenticated users can upload own xray images" on storage.objects;
create policy "Authenticated users can upload own xray images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'xray-images'
  and auth.uid()::text = split_part(name, '/', 1)
);

drop policy if exists "Authenticated users can read own xray images" on storage.objects;
create policy "Authenticated users can read own xray images"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'xray-images'
  and auth.uid()::text = split_part(name, '/', 1)
);

drop policy if exists "Authenticated users can update own xray images" on storage.objects;
create policy "Authenticated users can update own xray images"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'xray-images'
  and auth.uid()::text = split_part(name, '/', 1)
)
with check (
  bucket_id = 'xray-images'
  and auth.uid()::text = split_part(name, '/', 1)
);

drop policy if exists "Authenticated users can delete own xray images" on storage.objects;
create policy "Authenticated users can delete own xray images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'xray-images'
  and auth.uid()::text = split_part(name, '/', 1)
);