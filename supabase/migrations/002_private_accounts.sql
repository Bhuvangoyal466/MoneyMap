create table public.mm_names (
 user_id uuid primary key references auth.users on delete cascade,
 name text not null check(name=trim(name) and name ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{2,31}$')
);
create unique index mm_names_unique on public.mm_names(lower(name));
alter table public.mm_names enable row level security;
revoke all on public.mm_names from public,anon,authenticated;
grant select on public.mm_names to authenticated;
create policy own_name on public.mm_names for select to authenticated using(user_id=(select auth.uid()));
create function public.mm_register_name() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'mm_name' is not null then
 insert into public.mm_names values(new.id,new.raw_app_meta_data->>'mm_name');
 end if;
 return new;
end $$;
create trigger mm_register after insert on auth.users for each row execute function public.mm_register_name();
create function public.mm_login_address(login_name text) returns text language sql stable security definer set search_path='' as $$
 select u.email from auth.users u join public.mm_names n on n.user_id=u.id where lower(n.name)=lower(trim(login_name))
$$;
create function public.mm_claim_name(login_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null and is_anonymous is not true) then raise exception 'Confirmed account required'; end if;
 insert into public.mm_names values(auth.uid(),trim(login_name));
end $$;
revoke all on function public.mm_register_name(), public.mm_login_address(text),public.mm_claim_name(text) from public,anon,authenticated;
grant execute on function public.mm_login_address(text) to service_role;
grant execute on function public.mm_claim_name(text) to authenticated;
create table public.mm_login_limits(bucket text primary key, window_start timestamptz not null, attempts int not null);
alter table public.mm_login_limits enable row level security;
revoke all on public.mm_login_limits from public,anon,authenticated;
create function public.mm_login_allowed(k text) returns boolean language plpgsql security definer set search_path='' as $$
declare n int;
begin
 delete from public.mm_login_limits where window_start<now()-interval '1 hour';
 insert into public.mm_login_limits values(k,now(),1) on conflict(bucket) do update set
 attempts=case when mm_login_limits.window_start < now()-interval '10 minutes' then 1 else mm_login_limits.attempts+1 end,
 window_start=case when mm_login_limits.window_start < now()-interval '10 minutes' then now() else mm_login_limits.window_start end returning attempts into n;
 return n<=30;
end $$;
revoke all on function public.mm_login_allowed(text) from public,anon,authenticated;
grant execute on function public.mm_login_allowed(text) to service_role;
alter table public.mm_groups add column member_ids uuid[] not null default '{}', add column editor_ids uuid[] not null default '{}';
create function public.mm_bind_members() returns trigger language plpgsql security definer set search_path='' as $$
declare names text[]; readers text[]; cnt int;
begin
 if tg_op='UPDATE' and auth.uid() is distinct from old.owner_id then
 if new.payload->'members' is distinct from old.payload->'members' or new.payload->'readers' is distinct from old.payload->'readers' then raise exception 'Owner manages participants'; end if;
 return new;
 end if;
 select array_agg(lower(trim(name))) into names from jsonb_array_elements_text(new.payload->'members') a(name);
 select array_agg(lower(trim(name))) into readers from jsonb_array_elements_text(coalesce(new.payload->'readers','[]')) a(name);
 select array_agg(user_id),array_agg(user_id) filter(where not(lower(name)=any(coalesce(readers,'{}')))),count(*) into new.member_ids,new.editor_ids,cnt from public.mm_names where lower(name)=any(names);
 if cnt<>cardinality(names) or not(new.owner_id=any(new.member_ids)) then raise exception 'Include your account and use a registered name for every participant';end if;
 new.editor_ids=coalesce(new.editor_ids,'{}');
 return new;
end $$;
create trigger mm_bind before insert or update on public.mm_groups for each row execute function public.mm_bind_members();
revoke all on function public.mm_bind_members() from public,authenticated,anon;
drop policy mm_group_read on public.mm_groups;
drop policy mm_group_edit on public.mm_groups;
create policy mm_group_read on public.mm_groups for select to authenticated using(owner_id=(select auth.uid()) or (select auth.uid())=any(member_ids));
create policy mm_group_edit on public.mm_groups for update to authenticated using(owner_id=(select auth.uid()) or (select auth.uid())=any(editor_ids)) with check(owner_id=(select auth.uid()) or (select auth.uid())=any(editor_ids));
create policy named_group on public.mm_groups as restrictive for all to authenticated using(exists(select 1 from public.mm_names where user_id=(select auth.uid()))) with check(exists(select 1 from public.mm_names where user_id=(select auth.uid())));
create policy named_ledger on public.mm_transactions as restrictive for all to authenticated using(exists(select 1 from public.mm_names where user_id=(select auth.uid()))) with check(exists(select 1 from public.mm_names where user_id=(select auth.uid())));
revoke execute on function public.mm_shared(uuid),public.mm_set_access(uuid,text[],boolean),public.mm_verified_email(),public.mm_can_edit(uuid) from public,anon,authenticated;
revoke select on public.mm_access from authenticated;
