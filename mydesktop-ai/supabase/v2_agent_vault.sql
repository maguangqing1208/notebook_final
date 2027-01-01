-- Additive migration: does NOT alter existing profiles/workspaces/notes.
-- Run on a staging Supabase project first. Existing users keep their account.
create table if not exists public.md_agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  folder_id text,
  created_at timestamptz not null default now(),
  unique(id,user_id)
);
create table if not exists public.md_agent_versions (
  agent_id uuid not null,
  user_id uuid not null,
  version text not null,
  manifest jsonb not null,
  created_at timestamptz not null default now(),
  primary key(agent_id,version),
  unique(agent_id,user_id,version),
  foreign key(agent_id,user_id) references public.md_agents(id,user_id) on delete cascade
);
create table if not exists public.md_agent_shares (
  token uuid primary key default gen_random_uuid(),
  agent_id uuid not null,
  user_id uuid not null,
  version text not null,
  unique(agent_id,version),
  foreign key(agent_id,user_id,version) references public.md_agent_versions(agent_id,user_id,version) on delete cascade
);
create table if not exists public.md_note_agents (
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id text not null,
  agent_id uuid not null,
  primary key(user_id,note_id,agent_id),
  foreign key(agent_id,user_id) references public.md_agents(id,user_id) on delete cascade
);
create table if not exists public.md_archives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id text,
  folder_id text,
  filename text not null,
  media_type text not null,
  original_bytes integer not null check(original_bytes between 1 and 10000000),
  compressed_bytes integer not null check(compressed_bytes between 1 and 12000000),
  object_path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists md_agents_owner on public.md_agents(user_id);
create index if not exists md_archives_owner on public.md_archives(user_id);
alter table public.md_agents enable row level security;
alter table public.md_agent_versions enable row level security;
alter table public.md_agent_shares enable row level security;
alter table public.md_note_agents enable row level security;
alter table public.md_archives enable row level security;
do $$
declare t text;
begin
  foreach t in array array['md_agents','md_agent_versions','md_agent_shares','md_note_agents','md_archives'] loop
    execute format('drop policy if exists md_owner on public.%I',t);
    execute format('create policy md_owner on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',t);
  end loop;
end $$;
-- Versions are append-only for authenticated callers. Parent deletion cascades.
revoke update on public.md_agent_versions from authenticated;
grant select, insert on public.md_agent_versions to authenticated;
-- Public readers receive only explicitly shared immutable manifests through RPC.
create or replace function public.md_public_manifest(share_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
 select v.manifest from public.md_agent_shares s
 join public.md_agent_versions v on (s.agent_id,s.user_id,s.version)=(v.agent_id,v.user_id,v.version)
 where s.token=share_token
$$;
revoke all on function public.md_public_manifest(uuid) from public;
grant execute on function public.md_public_manifest(uuid) to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit)
 values('mydesktop-vault','mydesktop-vault',false,12000000)
 on conflict(id) do nothing;
drop policy if exists md_vault_owner on storage.objects;
create policy md_vault_owner on storage.objects for all to authenticated
 using(bucket_id='mydesktop-vault' and (storage.foldername(name))[1]=auth.uid()::text)
 with check(bucket_id='mydesktop-vault' and (storage.foldername(name))[1]=auth.uid()::text);
