-- athelenena V2 storage entitlement migration; apply AFTER v2_agent_vault.sql in STAGING.
-- Free capacity = 30,000,000 bytes. Cloud storage actually stored, not original decompressed size.
-- Existing data is retained even when above quota. Only growth is blocked.
create table if not exists public.md_storage_subscriptions (
 subscription_id text primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 customer_id text not null,
 status text not null,
 quota_bytes bigint not null check(quota_bytes >= 30000000 and quota_bytes <= 1000000000000),
 updated_at timestamptz not null default now()
);
create index if not exists md_storage_subscription_owner on public.md_storage_subscriptions(user_id);
alter table public.md_storage_subscriptions enable row level security;
revoke all on public.md_storage_subscriptions from public,anon,authenticated;
grant select,insert,update,delete on public.md_storage_subscriptions to service_role;
-- Private helpers. No caller may query another user's account through these functions.
create or replace function public.md_file_bytes(m jsonb) returns bigint
language sql immutable set search_path='' as $$
 select case when coalesce(m->>'size','') ~ '^[0-9]{1,15}$' then (m->>'size')::bigint else 0 end
$$;
create or replace function public.md_quota_limit(owner uuid) returns bigint
language sql volatile security definer set search_path='' as $$
 select greatest(30000000::bigint,coalesce(max(quota_bytes) filter(where status in ('active','trialing')),0))
 from public.md_storage_subscriptions where user_id=owner
$$;
create or replace function public.md_quota_parts(owner uuid) returns jsonb
language sql volatile security definer set search_path='' as $$
 select jsonb_build_object(
 'workspace_bytes',coalesce((select sum(octet_length(data::text)) from public.workspaces where user_id=owner),0),
 'agent_bytes',coalesce((select sum(octet_length(manifest::text)) from public.md_agent_versions where user_id=owner),0),
 'archive_bytes',coalesce((select sum(public.md_file_bytes(metadata)) from storage.objects where bucket_id='mydesktop-vault' and split_part(name,'/',1)=owner::text),0))
$$;
create or replace function public.md_storage_status() returns jsonb
language plpgsql volatile security definer set search_path='' as $$
 declare owner uuid:=auth.uid(); parts jsonb; lim bigint;
 begin
 if owner is null then raise exception 'Unauthorized'; end if;
 parts:=public.md_quota_parts(owner);lim:=public.md_quota_limit(owner);
 return parts||jsonb_build_object('used_bytes',(parts->>'workspace_bytes')::bigint+(parts->>'agent_bytes')::bigint+(parts->>'archive_bytes')::bigint,'limit_bytes',lim,'free_bytes',30000000,'plan',case when lim>30000000 then 'paid' else 'free' end);
 end $$;
revoke all on function public.md_file_bytes(jsonb) from public,anon,authenticated;
revoke all on function public.md_quota_limit(uuid) from public,anon,authenticated;
revoke all on function public.md_quota_parts(uuid) from public,anon,authenticated;
revoke all on function public.md_storage_status() from public,anon;
grant execute on function public.md_storage_status() to authenticated;
create or replace function public.md_quota_check(owner uuid, delta bigint) returns void
language plpgsql security definer set search_path='' as $$
 declare parts jsonb; used bigint;
 begin
 if delta<=0 then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner::text,190763));
 parts:=public.md_quota_parts(owner);
 used:=(parts->>'workspace_bytes')::bigint+(parts->>'agent_bytes')::bigint+(parts->>'archive_bytes')::bigint;
 if used+delta>public.md_quota_limit(owner) then
   raise exception 'Storage quota exceeded; upgrade storage or free space' using errcode='P0001';
 end if;
 end $$;
revoke all on function public.md_quota_check(uuid,bigint) from public,anon,authenticated;
create or replace function public.md_workspace_quota() returns trigger
language plpgsql security definer set search_path='' as $$
 declare previous bigint;
 begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,190763));
 if tg_op='UPDATE' then
    if new.user_id<>old.user_id then raise exception 'Workspace owner cannot change'; end if;
    previous:=octet_length(old.data::text);
 else
    -- INSERT ... ON CONFLICT UPDATE must not count the existing workspace twice.
    select coalesce(max(octet_length(data::text)),0) into previous from public.workspaces where user_id=new.user_id;
 end if;
 perform public.md_quota_check(new.user_id,octet_length(new.data::text)-previous);
 return new;
 end $$;
drop trigger if exists md_workspace_quota on public.workspaces;
create trigger md_workspace_quota before insert or update of data on public.workspaces for each row execute function public.md_workspace_quota();
create or replace function public.md_agent_quota() returns trigger
language plpgsql security definer set search_path='' as $$
 begin perform public.md_quota_check(new.user_id,octet_length(new.manifest::text));return new;end $$;
drop trigger if exists md_agent_quota on public.md_agent_versions;
create trigger md_agent_quota before insert on public.md_agent_versions for each row execute function public.md_agent_quota();
-- Test Storage upload and metadata updates against the staging Supabase version.
create or replace function public.md_object_quota() returns trigger
language plpgsql security definer set search_path='' as $$
 declare owner uuid; previous bigint:=0; incoming bigint;
 begin
 if new.bucket_id<>'mydesktop-vault' then return new;end if;
 if split_part(new.name,'/',1) !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Invalid archive owner';end if;
 owner:=split_part(new.name,'/',1)::uuid;
 if tg_op='UPDATE' and old.bucket_id='mydesktop-vault' and split_part(old.name,'/',1)=owner::text then previous:=public.md_file_bytes(old.metadata);end if;
 incoming:=public.md_file_bytes(new.metadata);
 perform public.md_quota_check(owner,incoming-previous);
 return new;
 end $$;
drop trigger if exists md_object_quota on storage.objects;
create trigger md_object_quota before insert or update of metadata,name,bucket_id on storage.objects for each row execute function public.md_object_quota();
revoke all on function public.md_workspace_quota() from public,anon,authenticated;
revoke all on function public.md_agent_quota() from public,anon,authenticated;
revoke all on function public.md_object_quota() from public,anon,authenticated;
