-- Sinkronisasi employees -> profiles; akun INACTIVE kehilangan akses RLS
create function public.sync_employee_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if tg_op = 'DELETE' then
  update public.profiles set employee_id = null, role = 'employee', updated_at = now() where id::text = old.auth_uid;
  return old;
 end if;
 update public.profiles set employee_id = null, role = 'employee', updated_at = now()
  where employee_id = new.id and id::text is distinct from new.auth_uid;
 update public.profiles set employee_id = new.id, role = lower(new.role), email = new.email, full_name = new.full_name, updated_at = now()
  where id::text = new.auth_uid;
 return new;
end $$;
revoke execute on function public.sync_employee_profile() from public, anon, authenticated;
create trigger trg_sync_employee_profile after insert or update or delete on public.employees
 for each row execute function public.sync_employee_profile();

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select exists (select 1 from public.profiles p join public.employees e on e.id = p.employee_id
  where p.id = auth.uid() and p.role = 'admin' and e.employment_status <> 'INACTIVE') $$;
create or replace function public.current_profile_employee_id() returns int language sql stable security definer set search_path = '' as $$
 select p.employee_id from public.profiles p join public.employees e on e.id = p.employee_id
  where p.id = auth.uid() and e.employment_status <> 'INACTIVE' $$;

update public.employees set auth_uid = auth_uid where auth_uid is not null;
