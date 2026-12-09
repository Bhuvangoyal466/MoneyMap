begin;
create table public.mm_transactions (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id uuid not null, day date not null, paise bigint not null check(paise between 1 and 999999999999),
 flow text not null check(flow in ('Income','Expense')), category text not null,
 method text not null check(method in ('UPI','Bank','Cash','Card','Other')),
 note text not null default '' check(length(note)<=4000), source text not null default 'Manual',
 revision integer not null default 1, created_at timestamptz not null default now(), primary key(owner_id,id),
 check((flow='Income' and category in ('Salary','Refund','Interest','Other income')) or
       (flow='Expense' and category in ('Food','Groceries','Travel','Shopping','Bills','Health','Entertainment','Other')))
);
create index mm_transactions_period on public.mm_transactions(owner_id,day desc);
create function public.mm_valid_group(g jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare b jsonb; p jsonb; members text[]; total bigint; cnt integer; distinct_cnt integer;
begin
 if jsonb_typeof(g)<>'object' or coalesce(length(trim(g->>'title')),0) not between 1 and 160
 or jsonb_typeof(g->'members') is distinct from 'array' or jsonb_typeof(g->'bills') is distinct from 'array'
 or jsonb_typeof(g->'payments') is distinct from 'array' then return false; end if;
 select array_agg(v), count(*), count(distinct lower(v)) into members,cnt,distinct_cnt from jsonb_array_elements_text(g->'members') a(v);
 if cnt not between 2 and 100 or cnt<>distinct_cnt or exists(select 1 from unnest(members) n where n is null or length(trim(n)) not between 1 and 80) then return false;end if;
 if jsonb_array_length(g->'bills')>10000 or jsonb_array_length(g->'payments')>10000 then return false;end if;
 for b in select value from jsonb_array_elements(g->'bills') loop
  if coalesce(length(trim(b->>'title')),0) not between 1 and 500 or not coalesce((b->>'payer')=any(members),false)
   or jsonb_typeof(b->'shares') is distinct from 'object' or coalesce(b->>'paise','') !~ '^[1-9][0-9]{0,11}$'
   or coalesce(b->>'day','') !~ '^[0-9]{8}$' then return false;end if;
  if to_char(to_date(b->>'day','YYYYMMDD'),'YYYYMMDD')<>b->>'day' then return false;end if;
  if exists(select 1 from jsonb_each_text(b->'shares') s where not s.key=any(members) or coalesce(s.value,'') !~ '^[0-9]{1,12}$') then return false;end if;
  select sum(value::bigint) into total from jsonb_each_text(b->'shares');
  if total is distinct from (b->>'paise')::bigint then return false;end if;
 end loop;
 for p in select value from jsonb_array_elements(g->'payments') loop
  if not coalesce((p->>'from')=any(members) and (p->>'to')=any(members) and p->>'from'<>p->>'to',false)
   or coalesce(p->>'paise','') !~ '^[1-9][0-9]{0,11}$' or coalesce(p->>'day','') !~ '^[0-9]{8}$' then return false;end if;
  if to_char(to_date(p->>'day','YYYYMMDD'),'YYYYMMDD')<>p->>'day' then return false;end if;
 end loop;
 return true;
exception when others then return false;
end $$;
create table public.mm_groups (
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 payload jsonb not null check(public.mm_valid_group(payload) and (payload->>'id')=id::text),
 revision integer not null default 1, created_at timestamptz not null default now()
);
create index mm_groups_owner on public.mm_groups(owner_id);
create table public.mm_access (
 group_id uuid primary key references public.mm_groups(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade, editors text[] not null default '{}',
 view_token uuid unique
);
create function public.mm_verified_email() returns text language sql stable security definer set search_path='' as $$
 select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null
$$;
create function public.mm_can_edit(g uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.mm_access a where a.group_id=g and public.mm_verified_email()=any(a.editors))
$$;
create function public.mm_revision() returns trigger language plpgsql set search_path='' as $$
begin new.revision=old.revision+1; return new; end $$;
create trigger mm_tx_rev before update on public.mm_transactions for each row execute function public.mm_revision();
create trigger mm_group_rev before update on public.mm_groups for each row execute function public.mm_revision();
create function public.mm_initialize_access() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.mm_access(group_id,owner_id) values(new.id,new.owner_id);return new;end $$;
create trigger mm_access_init after insert on public.mm_groups for each row execute function public.mm_initialize_access();
alter table public.mm_transactions enable row level security;
alter table public.mm_groups enable row level security;
alter table public.mm_access enable row level security;
create policy mm_tx_owner on public.mm_transactions for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy mm_group_read on public.mm_groups for select to authenticated using(owner_id=(select auth.uid()) or public.mm_can_edit(id));
create policy mm_group_create on public.mm_groups for insert to authenticated with check(owner_id=(select auth.uid()));
create policy mm_group_edit on public.mm_groups for update to authenticated using(owner_id=(select auth.uid()) or public.mm_can_edit(id)) with check(owner_id=(select auth.uid()) or public.mm_can_edit(id));
create policy mm_group_delete on public.mm_groups for delete to authenticated using(owner_id=(select auth.uid()));
create policy mm_access_owner on public.mm_access for select to authenticated using(owner_id=(select auth.uid()));
revoke all on public.mm_transactions,public.mm_groups,public.mm_access from public,anon,authenticated;
grant select,delete on public.mm_transactions,public.mm_groups to authenticated;
grant insert(id,day,paise,flow,category,method,note,source),update(day,paise,flow,category,method,note,source) on public.mm_transactions to authenticated;
grant insert(id,payload),update(payload) on public.mm_groups to authenticated;
grant select on public.mm_access to authenticated;
create function public.mm_set_access(g uuid, emails text[], enable_link boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.mm_groups where id=g and owner_id=auth.uid()) then raise exception 'Group owner required';end if;
 if cardinality(emails)>100 or exists(select 1 from unnest(emails) e where e is null or trim(e) !~ '^[^ @]+@[^ @]+\.[^ @]+$') then raise exception 'Invalid email list';end if;
 update public.mm_access set editors=array(select distinct lower(trim(e)) from unnest(emails) e),
 view_token=case when enable_link then coalesce(view_token,gen_random_uuid()) else null end where group_id=g returning view_token into result;
 return result;
end $$;
create function public.mm_shared(t uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select g.payload from public.mm_groups g join public.mm_access a on a.group_id=g.id where a.view_token=t
$$;
-- Invoker rights keep restore inside the current user's row-level policies.
create function public.mm_restore(rows jsonb, groups_data jsonb) returns integer language plpgsql set search_path='' as $$
declare r jsonb; g jsonb; n int; added int=0;
begin
 for r in select value from jsonb_array_elements(rows) loop
  insert into public.mm_transactions(id,day,paise,flow,category,method,note,source)
   values((r->>'id')::uuid,(r->>'day')::date,(r->>'paise')::bigint,r->>'flow',r->>'category',r->>'method',r->>'note',r->>'source') on conflict do nothing;
  get diagnostics n=row_count;added=added+n;
 end loop;
 for g in select value from jsonb_array_elements(groups_data) loop
  insert into public.mm_groups(id,payload) values((g->>'id')::uuid,g) on conflict do nothing;
  get diagnostics n=row_count;added=added+n;
 end loop;
 return added;
end $$;
revoke execute on function public.mm_valid_group(jsonb), public.mm_verified_email(),public.mm_can_edit(uuid),public.mm_set_access(uuid,text[],boolean),public.mm_shared(uuid),public.mm_restore(jsonb,jsonb),public.mm_initialize_access(),public.mm_revision() from public,anon,authenticated;
grant execute on function public.mm_valid_group(jsonb),public.mm_verified_email(),public.mm_can_edit(uuid),public.mm_set_access(uuid,text[],boolean),public.mm_restore(jsonb,jsonb) to authenticated;
grant execute on function public.mm_shared(uuid) to anon,authenticated;
commit;
