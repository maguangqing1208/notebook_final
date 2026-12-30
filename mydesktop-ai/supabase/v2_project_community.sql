-- Apply after v2_projects.sql. The ordinary authenticated workspace stores private copies.
create table if not exists public.ath_project_marks(
 project_id uuid not null references public.ath_shared_projects(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('star','bookmark')),
 primary key(project_id,kind,user_id)
);
alter table public.ath_project_marks enable row level security;
revoke all on public.ath_project_marks from anon,public;
grant select,insert,delete on public.ath_project_marks to authenticated;
drop policy if exists ath_personal_marks on public.ath_project_marks;
create policy ath_personal_marks on public.ath_project_marks for all to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());

create table if not exists public.ath_creator_profiles(
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 public_id uuid not null default gen_random_uuid() unique,
 display_name text not null default '' check(length(display_name)<=32 and position('@' in display_name)=0)
);
alter table public.ath_creator_profiles enable row level security;
revoke all on public.ath_creator_profiles from public,anon,authenticated;
grant select,insert(owner_id,display_name),update(display_name,owner_id) on public.ath_creator_profiles to authenticated;
drop policy if exists ath_own_profile on public.ath_creator_profiles;
create policy ath_own_profile on public.ath_creator_profiles for all to authenticated
 using(owner_id=auth.uid()) with check(owner_id=auth.uid());

-- The directory discloses only aggregate counts. Both personal flags refer only to the caller.
create or replace function public.ath_project_directory()
returns table(id uuid,name text,updated bigint,folder text,handle uuid,author text,bookmarks bigint,stars bigint,starred boolean,bookmarked boolean,entries jsonb)
language sql stable security definer set search_path='' as $$
 select p.id,p.name,p.updated,case when p.owner_id=auth.uid() then p.folder end,
 coalesce(c.public_id,p.id),coalesce(nullif(c.display_name,''),'创作者 '||left(coalesce(c.public_id,p.id)::text,8)),
 (select count(*) from public.ath_project_marks m where m.project_id=p.id and m.kind='bookmark'),
 (select count(*) from public.ath_project_marks m where m.project_id=p.id and m.kind='star'),
 exists(select from public.ath_project_marks m where m.project_id=p.id and m.user_id=auth.uid() and m.kind='star'),
 exists(select from public.ath_project_marks m where m.project_id=p.id and m.user_id=auth.uid() and m.kind='bookmark'),
 (select jsonb_agg(jsonb_build_object('path',left(e->>'path',500),'kind',left(e->>'kind',12))) from jsonb_array_elements(p.files) as e)
 from public.ath_shared_projects p left join public.ath_creator_profiles c on c.owner_id=p.owner_id where auth.uid() is not null
 order by p.updated desc,p.id
$$;
revoke all on function public.ath_project_directory() from public,anon;
grant execute on function public.ath_project_directory() to authenticated;
