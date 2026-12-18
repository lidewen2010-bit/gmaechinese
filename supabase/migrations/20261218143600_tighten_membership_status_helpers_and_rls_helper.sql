-- Tighten membership status helpers and close an unrelated SECURITY DEFINER RPC.
create or replace function public.has_active_membership()
returns boolean
language sql
stable
set search_path=public,pg_temp
as $$
  select
    exists (
      select 1 from public.profiles p
      where p.id=(select auth.uid())
        and p.role in ('admin','teacher')
    )
    or exists (
      select 1 from public.membership_subscriptions m
      where m.user_id=(select auth.uid())
        and m.status='active'
        and (m.expires_at is null or m.expires_at>now())
    );
$$;

create or replace function public.membership_access_status()
returns jsonb
language plpgsql
stable
set search_path=public,pg_temp
as $$
declare
  v_user uuid:=auth.uid();
  v_role text;
  v_membership public.membership_subscriptions%rowtype;
begin
  if v_user is null then
    return jsonb_build_object('has_access',false,'status','signed_out');
  end if;
  select role into v_role from public.profiles where id=v_user;
  if v_role in ('admin','teacher') then
    return jsonb_build_object('has_access',true,'status','staff','role',v_role,'expires_at',null);
  end if;
  select * into v_membership from public.membership_subscriptions where user_id=v_user;
  if not found then
    return jsonb_build_object('has_access',false,'status','code_required','expires_at',null);
  end if;
  if v_membership.status='revoked' then
    return jsonb_build_object('has_access',false,'status','revoked','expires_at',v_membership.expires_at);
  end if;
  if v_membership.expires_at is not null and v_membership.expires_at<=now() then
    return jsonb_build_object(
      'has_access',false,'status','expired',
      'starts_at',v_membership.starts_at,'expires_at',v_membership.expires_at,
      'is_legacy',v_membership.is_legacy
    );
  end if;
  return jsonb_build_object(
    'has_access',true,'status','active',
    'starts_at',v_membership.starts_at,'expires_at',v_membership.expires_at,
    'is_legacy',v_membership.is_legacy,'plan_months',v_membership.plan_months
  );
end;
$$;

-- This helper exists for database event-trigger use, not as a client RPC.
revoke all on function public.rls_auto_enable() from public,anon,authenticated;
