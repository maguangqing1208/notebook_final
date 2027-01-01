-- Apply after v2_agent_vault.sql. Only a selected snapshot is public to signed-in members.
create table if not exists public.ath_shared_projects(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 folder text not null check(length(folder) between 1 and 128),
 name text not null check(length(name) between 1 and 120),
 files jsonb not null check(jsonb_typeof(files)='array' and jsonb_array_length(files) between 1 and 100 and octet_length(files::text)<=480000),
 updated bigint not null,
 unique(owner_id,folder)
);
alter table public.ath_shared_projects enable row level security;
revoke all on public.ath_shared_projects from anon,public;
grant select,insert,update,delete on public.ath_shared_projects to authenticated;
drop policy if exists ath_projects_read on public.ath_shared_projects;
create policy ath_projects_read on public.ath_shared_projects for select to authenticated using(true);
drop policy if exists ath_projects_owner on public.ath_shared_projects;
create policy ath_projects_owner on public.ath_shared_projects for all to authenticated
 using(owner_id=auth.uid()) with check(owner_id=auth.uid());
