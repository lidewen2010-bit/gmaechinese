-- Soft-cancel a pending Login PIN assignment request without deleting the member account.
-- Apply only after the login_pin_gate migration has been validated in a disposable database.
create table if not exists public.login_pin_pending_cancellations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cancelled_by uuid not null references auth.users(id),
  cancelled_at timestamptz not null default now()
);

alter table public.login_pin_pending_cancellations enable row level security;
revoke all on public.login_pin_pending_cancellations from anon, authenticated;

create or replace function public.login_pin_admin_list_unverified()
returns table(user_id uuid,email text,display_name text,role text,created_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
begin
  if not public.is_gmae_admin() then
    raise exception 'admin_required' using errcode='42501';
  end if;

  return query
  select p.id, coalesce(u.email,''), p.display_name, p.role, p.created_at
  from public.profiles p
  join auth.users u on u.id=p.id
  left join public.login_pin_pending_cancellations c on c.user_id=p.id
  where p.role='student'
    and c.user_id is null
    and not exists (
      select 1
      from public.login_pin_inventory l
      where l.assigned_user_id=p.id
        and l.status in ('assigned','redeemed')
    )
  order by p.created_at;
end;
$$;

create or replace function public.login_pin_admin_cancel_pending(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path=pg_catalog,public,auth
as $$
begin
  if not public.is_gmae_admin() then
    raise exception 'admin_required' using errcode='42501';
  end if;

  if not exists (
    select 1 from public.profiles
    where id=p_user_id and role='student'
  ) then
    raise exception 'student_account_not_found';
  end if;

  if exists (
    select 1 from public.login_pin_inventory
    where assigned_user_id=p_user_id
  ) then
    raise exception 'account_already_has_pin';
  end if;

  insert into public.login_pin_pending_cancellations(user_id,cancelled_by)
  values(p_user_id,auth.uid())
  on conflict(user_id) do nothing;
end;
$$;

revoke all on function public.login_pin_admin_cancel_pending(uuid) from public, anon;
grant execute on function public.login_pin_admin_cancel_pending(uuid) to authenticated;
