begin;

create table if not exists public.membership_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[0-9]{4}$'),
  duration_months smallint not null check (duration_months in (3,6,12)),
  status text not null default 'unused' check (status in ('unused','redeemed','revoked')),
  assigned_email text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  redeem_by timestamptz,
  redeemed_by uuid references public.profiles(id) on delete set null,
  redeemed_at timestamptz
);
create table if not exists public.membership_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('active','revoked')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  plan_months integer not null default 0,
  source_code_id uuid unique references public.membership_codes(id) on delete set null,
  is_legacy boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.membership_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  code_id uuid references public.membership_codes(id) on delete set null,
  event_type text not null check (event_type in ('legacy_grant','activated','renewed','admin_extended','revoked')),
  duration_months integer not null default 0,
  previous_expires_at timestamptz,
  new_expires_at timestamptz,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.membership_redemption_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now(),
  success boolean not null default false
);

create index if not exists membership_codes_status_created_idx on public.membership_codes(status,created_at desc);
create index if not exists membership_codes_assigned_email_idx on public.membership_codes(lower(assigned_email));
create index if not exists membership_events_user_created_idx on public.membership_events(user_id,created_at desc);
create index if not exists membership_attempts_user_time_idx on public.membership_redemption_attempts(user_id,attempted_at desc);

alter table public.membership_codes enable row level security;
alter table public.membership_subscriptions enable row level security;
alter table public.membership_events enable row level security;
alter table public.membership_redemption_attempts enable row level security;

drop policy if exists "Membership codes admin read" on public.membership_codes;
create policy "Membership codes admin read" on public.membership_codes for select to authenticated
using ((select public.is_gmae_admin()));
drop policy if exists "Membership subscriptions own or admin read" on public.membership_subscriptions;
create policy "Membership subscriptions own or admin read" on public.membership_subscriptions for select to authenticated
using (user_id=(select auth.uid()) or (select public.is_gmae_admin()));
drop policy if exists "Membership events own or admin read" on public.membership_events;
create policy "Membership events own or admin read" on public.membership_events for select to authenticated
using (user_id=(select auth.uid()) or (select public.is_gmae_admin()));

grant select on public.membership_codes,public.membership_subscriptions,public.membership_events to authenticated;

-- Grandfather current students so the rollout does not interrupt existing classes.
insert into public.membership_subscriptions(user_id,status,starts_at,expires_at,plan_months,is_legacy,created_at,updated_at)
select p.id,'active',p.created_at,null,0,true,now(),now()
from public.profiles p where p.role='student'
on conflict(user_id) do nothing;
insert into public.membership_events(user_id,event_type,details)
select m.user_id,'legacy_grant',jsonb_build_object('note','Existing learner grandfathered during membership rollout')
from public.membership_subscriptions m
where m.is_legacy=true and not exists(
 select 1 from public.membership_events e where e.user_id=m.user_id and e.event_type='legacy_grant'
);

create or replace function public.has_active_membership()
returns boolean language sql stable security definer
set search_path=public,pg_temp
as $$
 select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('admin','teacher'))
 or exists(select 1 from public.membership_subscriptions m where m.user_id=(select auth.uid())
   and m.status='active' and (m.expires_at is null or m.expires_at>now()));
$$;

create or replace function public.membership_access_status()
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp
as $$
declare v_user uuid:=auth.uid(); v_role text; v_membership public.membership_subscriptions%rowtype;
begin
 if v_user is null then return jsonb_build_object('has_access',false,'status','signed_out'); end if;
 select role into v_role from public.profiles where id=v_user;
 if v_role in ('admin','teacher') then
  return jsonb_build_object('has_access',true,'status','staff','role',v_role,'expires_at',null);
 end if;
 select * into v_membership from public.membership_subscriptions where user_id=v_user;
 if not found then return jsonb_build_object('has_access',false,'status','code_required','expires_at',null); end if;
 if v_membership.status='revoked' then
  return jsonb_build_object('has_access',false,'status','revoked','expires_at',v_membership.expires_at);
 end if;
 if v_membership.expires_at is not null and v_membership.expires_at<=now() then
  return jsonb_build_object('has_access',false,'status','expired','starts_at',v_membership.starts_at,
    'expires_at',v_membership.expires_at,'is_legacy',v_membership.is_legacy);
 end if;
 return jsonb_build_object('has_access',true,'status','active','starts_at',v_membership.starts_at,
  'expires_at',v_membership.expires_at,'is_legacy',v_membership.is_legacy,'plan_months',v_membership.plan_months);
end;
$$;

create or replace function public.membership_generate_codes(p_count integer,p_duration_months integer,p_assigned_email text default null)
returns setof public.membership_codes language plpgsql security definer
set search_path=public,extensions,pg_temp
as $$
declare v_i integer; v_try integer; v_bytes bytea; v_number bigint; v_code text;
 v_row public.membership_codes%rowtype; v_created boolean; v_email text:=nullif(lower(trim(p_assigned_email)),'');
begin
 if auth.uid() is null or not public.is_gmae_admin() then raise exception 'เฉพาะ Admin เท่านั้นที่สร้างรหัสสมาชิกได้'; end if;
 if p_count is null or p_count<1 or p_count>100 then raise exception 'สร้างรหัสได้ครั้งละ 1–100 รหัส'; end if;
 if p_duration_months not in (3,6,12) then raise exception 'อายุสมาชิกต้องเป็น 3, 6 หรือ 12 เดือน'; end if;
 if v_email is not null and v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'รูปแบบอีเมลไม่ถูกต้อง'; end if;
 for v_i in 1..p_count loop
  v_created:=false;
  for v_try in 1..100 loop
   v_bytes:=extensions.gen_random_bytes(4);
   v_number:=(get_byte(v_bytes,0)::bigint << 24)|(get_byte(v_bytes,1)::bigint << 16)|(get_byte(v_bytes,2)::bigint << 8)|get_byte(v_bytes,3)::bigint;
   v_code:=lpad((v_number%10000)::text,4,'0');
   insert into public.membership_codes(code,duration_months,assigned_email,created_by)
   values(v_code,p_duration_months,v_email,auth.uid())
   on conflict(code) do nothing returning * into v_row;
   if found then return next v_row; v_created:=true; exit; end if;
  end loop;
  if not v_created then raise exception 'สร้างรหัสไม่สำเร็จ อาจมีรหัส 4 หลักถูกใช้ไปเกือบครบแล้ว'; end if;
 end loop;
end;
$$;

create or replace function public.membership_redeem_code(p_code text)
returns jsonb language plpgsql security definer
set search_path=public,extensions,pg_temp
as $$
declare v_user uuid:=auth.uid(); v_email text; v_profile_role text; v_attempts integer;
 v_code public.membership_codes%rowtype; v_membership public.membership_subscriptions%rowtype;
 v_old_expiry timestamptz; v_start timestamptz; v_new_expiry timestamptz; v_had_membership boolean:=false;
begin
 if v_user is null then return jsonb_build_object('success',false,'message','กรุณาเข้าสู่ระบบก่อนเปิดใช้งานสมาชิก'); end if;
 select role into v_profile_role from public.profiles where id=v_user;
 if v_profile_role in ('admin','teacher') then return jsonb_build_object('success',true,'message','บัญชีผู้สอนมีสิทธิ์ใช้งานโดยไม่ต้องใช้รหัส'); end if;
 perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
 select count(*) into v_attempts from public.membership_redemption_attempts
 where user_id=v_user and success=false and attempted_at>now()-interval '15 minutes';
 if v_attempts>=5 then return jsonb_build_object('success',false,'message','กรอกรหัสผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่'); end if;
 select lower(email) into v_email from auth.users where id=v_user;
 if p_code is null or trim(p_code)!~'^[0-9]{4}$' then
  insert into public.membership_redemption_attempts(user_id,success) values(v_user,false);
  return jsonb_build_object('success',false,'message','รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้');
 end if;
 select * into v_code from public.membership_codes where code=trim(p_code) for update;
 if not found or v_code.status<>'unused' or (v_code.redeem_by is not null and v_code.redeem_by<=now())
   or (v_code.assigned_email is not null and v_code.assigned_email<>v_email) then
  insert into public.membership_redemption_attempts(user_id,success) values(v_user,false);
  return jsonb_build_object('success',false,'message','รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้');
 end if;
 select * into v_membership from public.membership_subscriptions where user_id=v_user for update;
 v_had_membership:=found;
 if v_had_membership and v_membership.is_legacy and v_membership.expires_at is null and v_membership.status='active' then
  insert into public.membership_redemption_attempts(user_id,success) values(v_user,false);
  return jsonb_build_object('success',false,'message','บัญชีนี้มีสิทธิ์สมาชิกเดิมอยู่แล้ว');
 end if;
 if v_had_membership and v_membership.status='active' and v_membership.expires_at is not null and v_membership.expires_at>now() then
  v_start:=v_membership.starts_at; v_old_expiry:=v_membership.expires_at;
 else
  v_start:=now(); v_old_expiry:=now();
 end if;
 v_new_expiry:=v_old_expiry+make_interval(months=>v_code.duration_months);
 if v_had_membership then
  update public.membership_subscriptions set status='active',starts_at=v_start,expires_at=v_new_expiry,
   plan_months=coalesce(plan_months,0)+v_code.duration_months,source_code_id=v_code.id,is_legacy=false,updated_at=now()
  where user_id=v_user;
 else
  insert into public.membership_subscriptions(user_id,status,starts_at,expires_at,plan_months,source_code_id,is_legacy,created_by)
  values(v_user,'active',v_start,v_new_expiry,v_code.duration_months,v_code.id,false,v_user);
 end if;
 update public.membership_codes set status='redeemed',redeemed_by=v_user,redeemed_at=now() where id=v_code.id;
 insert into public.membership_events(user_id,actor_id,code_id,event_type,duration_months,previous_expires_at,new_expires_at,details)
 values(v_user,v_user,v_code.id,case when v_old_expiry>now() then 'renewed' else 'activated' end,
  v_code.duration_months,case when v_old_expiry>now() then v_old_expiry else null end,v_new_expiry,
  jsonb_build_object('source','one_time_code'));
 insert into public.membership_redemption_attempts(user_id,success) values(v_user,true);
 return jsonb_build_object('success',true,'message','เปิดใช้งานสมาชิกสำเร็จ','starts_at',v_start,'expires_at',v_new_expiry,'duration_months',v_code.duration_months);
end;
$$;

create or replace function public.membership_admin_extend(p_user_id uuid,p_duration_months integer)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp
as $$
declare v_membership public.membership_subscriptions%rowtype; v_exists boolean:=false;
 v_is_renewal boolean:=false; v_base timestamptz; v_new_expiry timestamptz;
begin
 if auth.uid() is null or not public.is_gmae_admin() then raise exception 'เฉพาะ Admin เท่านั้นที่ต่ออายุสมาชิกได้'; end if;
 if p_duration_months not in (3,6,12) then raise exception 'ระยะเวลาต่ออายุต้องเป็น 3, 6 หรือ 12 เดือน'; end if;
 if not exists(select 1 from public.profiles where id=p_user_id and role='student') then raise exception 'ไม่พบบัญชีนักเรียน'; end if;
 select * into v_membership from public.membership_subscriptions where user_id=p_user_id for update;
 v_exists:=found;
 if v_exists and v_membership.is_legacy and v_membership.expires_at is null and v_membership.status='active' then
  raise exception 'บัญชีสมาชิกเดิมไม่มีวันหมดอายุ ไม่จำเป็นต้องต่ออายุ';
 end if;
 v_is_renewal:=v_exists and v_membership.status='active' and v_membership.expires_at is not null and v_membership.expires_at>now();
 v_base:=case when v_is_renewal then v_membership.expires_at else now() end;
 v_new_expiry:=v_base+make_interval(months=>p_duration_months);
 if v_exists then
  update public.membership_subscriptions set status='active',
   starts_at=case when v_is_renewal then starts_at else now() end,expires_at=v_new_expiry,
   plan_months=coalesce(plan_months,0)+p_duration_months,is_legacy=false,updated_at=now()
  where user_id=p_user_id;
 else
  insert into public.membership_subscriptions(user_id,status,starts_at,expires_at,plan_months,is_legacy,created_by)
  values(p_user_id,'active',now(),v_new_expiry,p_duration_months,false,auth.uid());
 end if;
 insert into public.membership_events(user_id,actor_id,event_type,duration_months,previous_expires_at,new_expires_at)
 values(p_user_id,auth.uid(),'admin_extended',p_duration_months,case when v_is_renewal then v_membership.expires_at else null end,v_new_expiry);
 return jsonb_build_object('success',true,'expires_at',v_new_expiry);
end;
$$;

create or replace function public.membership_admin_revoke_code(p_code_id uuid)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp
as $$
declare v_count integer;
begin
 if auth.uid() is null or not public.is_gmae_admin() then raise exception 'เฉพาะ Admin เท่านั้นที่ยกเลิกรหัสได้'; end if;
 update public.membership_codes set status='revoked' where id=p_code_id and status='unused';
 get diagnostics v_count=row_count;
 if v_count=0 then return jsonb_build_object('success',false,'message','รหัสนี้ถูกใช้หรือยกเลิกไปแล้ว'); end if;
 return jsonb_build_object('success',true,'message','ยกเลิกรหัสแล้ว');
end;
$$;

create or replace function public.membership_admin_revoke_user(p_user_id uuid)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp
as $$
declare v_old_expiry timestamptz;
begin
 if auth.uid() is null or not public.is_gmae_admin() then raise exception 'เฉพาะ Admin เท่านั้นที่ระงับสมาชิกได้'; end if;
 update public.membership_subscriptions set status='revoked',updated_at=now()
 where user_id=p_user_id and status='active' returning expires_at into v_old_expiry;
 if not found then return jsonb_build_object('success',false,'message','ไม่พบสมาชิกที่กำลังใช้งาน'); end if;
 insert into public.membership_events(user_id,actor_id,event_type,previous_expires_at,details)
 values(p_user_id,auth.uid(),'revoked',v_old_expiry,jsonb_build_object('source','admin'));
 return jsonb_build_object('success',true,'message','ระงับสมาชิกแล้ว');
end;
$$;

revoke all on function public.has_active_membership() from public,anon;
revoke all on function public.membership_access_status() from public,anon;
revoke all on function public.membership_generate_codes(integer,integer,text) from public,anon;
revoke all on function public.membership_redeem_code(text) from public,anon;
revoke all on function public.membership_admin_extend(uuid,integer) from public,anon;
revoke all on function public.membership_admin_revoke_code(uuid) from public,anon;
revoke all on function public.membership_admin_revoke_user(uuid) from public,anon;
grant execute on function public.has_active_membership() to authenticated;
grant execute on function public.membership_access_status() to authenticated;
grant execute on function public.membership_generate_codes(integer,integer,text) to authenticated;
grant execute on function public.membership_redeem_code(text) to authenticated;
grant execute on function public.membership_admin_extend(uuid,integer) to authenticated;
grant execute on function public.membership_admin_revoke_code(uuid) to authenticated;
grant execute on function public.membership_admin_revoke_user(uuid) to authenticated;

drop policy if exists "Course lessons: published students and all staff read" on public.course_lessons;
create policy "Course lessons: published students and all staff read" on public.course_lessons for select to authenticated
using ((status='published' and (select public.has_active_membership())) or (select public.is_gmae_teacher()));

commit;
