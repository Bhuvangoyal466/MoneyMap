create or replace function public.mm_register_name() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'mm_name' is not null then
 insert into public.mm_names(user_id,name) values(new.id,new.raw_app_meta_data->>'mm_name') on conflict(user_id) do nothing;
 end if; return new;
end $$;
create trigger mm_register_metadata after update of raw_app_meta_data on auth.users for each row when(old.raw_app_meta_data is distinct from new.raw_app_meta_data) execute function public.mm_register_name();
insert into public.mm_names(user_id,name) select id,raw_app_meta_data->>'mm_name' from auth.users where raw_app_meta_data->>'mm_name' is not null on conflict(user_id) do nothing;
