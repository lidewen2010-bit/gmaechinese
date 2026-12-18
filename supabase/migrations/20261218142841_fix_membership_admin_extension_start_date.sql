create or replace function public.membership_admin_extend(p_user_id uuid,p_duration_months integer)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
 v_membership public.membership_subscriptions%rowtype;
 v_exists boolean:=false;
 v_is_renewal boolean:=false;
 v_base timestamptz;
 v_new_expiry timestamptz;
begin
 if auth.uid() is null or not public.is_gmae_admin() then
  raise exception 'เฉพาะ Admin เท่านั้นที่ต่ออายุสมาชิกได้';
 end if;
 if p_duration_months not in (3,6,12) then
  raise exception 'ระยะเวลาต่ออายุต้องเป็น 3, 6 หรือ 12 เดือน';
 end if;
 if not exists(select 1 from public.profiles where id=p_user_id and role='student') then
  raise exception 'ไม่พบบัญชีนักเรียน';
 end if;

 select * into v_membership
 from public.membership_subscriptions
 where user_id=p_user_id
 for update;
 v_exists:=found;

 if v_exists and v_membership.is_legacy and v_membership.expires_at is null and v_membership.status='active' then
  raise exception 'บัญชีสมาชิกเดิมไม่มีวันหมดอายุ ไม่จำเป็นต้องต่ออายุ';
 end if;

 v_is_renewal:=v_exists
  and v_membership.status='active'
  and v_membership.expires_at is not null
  and v_membership.expires_at>now();
 v_base:=case when v_is_renewal then v_membership.expires_at else now() end;
 v_new_expiry:=v_base+make_interval(months=>p_duration_months);

 if v_exists then
  update public.membership_subscriptions
  set status='active',
      starts_at=case when v_is_renewal then starts_at else now() end,
      expires_at=v_new_expiry,
      plan_months=coalesce(plan_months,0)+p_duration_months,
      is_legacy=false,
      updated_at=now()
  where user_id=p_user_id;
 else
  insert into public.membership_subscriptions(user_id,status,starts_at,expires_at,plan_months,is_legacy,created_by)
  values(p_user_id,'active',now(),v_new_expiry,p_duration_months,false,auth.uid());
 end if;

 insert into public.membership_events(user_id,actor_id,event_type,duration_months,previous_expires_at,new_expires_at)
 values(p_user_id,auth.uid(),'admin_extended',p_duration_months,
  case when v_is_renewal then v_membership.expires_at else null end,v_new_expiry);

 return jsonb_build_object('success',true,'expires_at',v_new_expiry);
end;
$$;
