-- Login PIN gate foundation. Apply ONLY after creating the Vault secret:
-- Name: bird_login_pin_pepper | Value: a random secret of at least 32 bytes.
-- This migration is intentionally separate from membership_codes/subscriptions.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.login_pin_inventory (
  id uuid primary key default gen_random_uuid(),
  pin_hash text not null unique,
  status text not null default 'available'
    check (status in ('available','assigned','redeemed','disabled')),
  assigned_user_id uuid unique references auth.users(id) on delete restrict,
  assigned_display_name text,
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint login_pin_assignment_consistency check (
    (status = 'available' and assigned_user_id is null) or
    (status in ('assigned','redeemed') and assigned_user_id is not null) or
    status = 'disabled'
  )
);

create table if not exists public.login_pin_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now(),
  succeeded boolean not null default false
);
create index if not exists login_pin_attempts_user_time_idx
  on public.login_pin_attempts(user_id, attempted_at desc);

alter table public.login_pin_inventory enable row level security;
alter table public.login_pin_attempts enable row level security;
revoke all on public.login_pin_inventory from anon, authenticated;
revoke all on public.login_pin_attempts from anon, authenticated;

-- HMAC pepper is held in Supabase Vault, never in source code or browser code.
create or replace function public.login_pin_digest(p_pin text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, vault, extensions
as $$
declare v_pepper text;
begin
  select decrypted_secret into v_pepper
  from vault.decrypted_secrets
  where name = 'bird_login_pin_pepper'
  limit 1;
  if v_pepper is null or length(v_pepper) < 32 then
    raise exception 'login_pin_pepper_not_configured';
  end if;
  return encode(extensions.hmac(convert_to(p_pin, 'UTF8'), convert_to(v_pepper, 'UTF8'), 'sha256'), 'hex');
end;
$$;

create or replace function public.login_pin_admin_list_unverified()
returns table(user_id uuid, email text, display_name text, role text, created_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.is_gmae_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  return query
    select p.id, coalesce(u.email,''), p.display_name, p.role, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.login_pin_inventory l on l.assigned_user_id = p.id
    where p.role = 'student' and l.id is null
    order by p.created_at;
end;
$$;

create or replace function public.login_pin_admin_add_inventory(p_pin text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare v_digest text; v_existing record;
begin
  if not public.is_gmae_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'pin_must_be_four_digits';
  end if;
  v_digest := public.login_pin_digest(p_pin);
  for v_existing in select pin_hash from public.login_pin_inventory loop
    if extensions.crypt(v_digest, v_existing.pin_hash) = v_existing.pin_hash then
      raise exception 'duplicate_pin';
    end if;
  end loop;
  insert into public.login_pin_inventory(pin_hash,status)
  values (extensions.crypt(v_digest, extensions.gen_salt('bf',12)), 'available');
end;
$$;

create or replace function public.login_pin_admin_assign(
  p_user_id uuid, p_verified_display_name text, p_pin text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare v_pin_id uuid; v_digest text; v_candidate record;
begin
  if not public.is_gmae_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_verified_display_name is null or length(btrim(p_verified_display_name)) < 2
     or length(btrim(p_verified_display_name)) > 80 then
    raise exception 'verified_name_required';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'pin_must_be_four_digits';
  end if;
  if not exists (select 1 from public.profiles where id=p_user_id and role='student') then
    raise exception 'student_account_not_found';
  end if;
  if exists (select 1 from public.login_pin_inventory where assigned_user_id=p_user_id) then
    raise exception 'account_already_has_pin';
  end if;

  v_digest := public.login_pin_digest(p_pin);
  for v_candidate in
    select id, pin_hash from public.login_pin_inventory
    where status='available' for update
  loop
    if extensions.crypt(v_digest, v_candidate.pin_hash) = v_candidate.pin_hash then
      v_pin_id := v_candidate.id;
      exit;
    end if;
  end loop;
  if v_pin_id is null then
    raise exception 'pin_not_available_or_invalid';
  end if;

  update public.profiles set display_name=btrim(p_verified_display_name)
  where id=p_user_id;
  update public.login_pin_inventory
    set status='assigned', assigned_user_id=p_user_id,
        assigned_display_name=btrim(p_verified_display_name),
        verified_by=auth.uid(), verified_at=now()
  where id=v_pin_id and status='available';
  if not found then raise exception 'pin_assignment_conflict'; end if;
end;
$$;

create or replace function public.login_pin_is_enrolled()
returns boolean
language sql
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.login_pin_inventory
    where assigned_user_id=auth.uid() and status='redeemed'
  );
$$;

create or replace function public.login_pin_verify(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare
  v_user uuid := auth.uid();
  v_row public.login_pin_inventory%rowtype;
  v_recent integer;
  v_digest text;
begin
  if v_user is null then
    raise exception 'authentication_required' using errcode='28000';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}
  from public.login_pin_attempts
  where user_id=v_user and attempted_at > now()-interval '15 minutes';
  if v_recent >= 5 then
    raise exception 'too_many_attempts' using errcode='42501';
  end if;

  select * into v_row
  from public.login_pin_inventory
  where assigned_user_id=v_user and status='assigned'
  for update;

  if not found then
    insert into public.login_pin_attempts(user_id,succeeded) values(v_user,false);
    return false;
  end if;

  v_digest := public.login_pin_digest(p_pin);
  if extensions.crypt(v_digest, v_row.pin_hash) <> v_row.pin_hash then
    insert into public.login_pin_attempts(user_id,succeeded) values(v_user,false);
    return false;
  end if;

  update public.login_pin_inventory
  set status='redeemed', redeemed_at=now()
  where id=v_row.id and status='assigned';
  if not found then return false; end if;
  insert into public.login_pin_attempts(user_id,succeeded) values(v_user,true);
  return true;
end;
$$;

revoke all on function public.login_pin_digest(text) from public, anon, authenticated;
revoke all on function public.login_pin_admin_list_unverified() from public, anon;
revoke all on function public.login_pin_admin_assign(uuid,text,text) from public, anon;
revoke all on function public.login_pin_admin_add_inventory(text) from public, anon;
revoke all on function public.login_pin_is_enrolled() from public, anon;
revoke all on function public.login_pin_verify(text) from public, anon;
grant execute on function public.login_pin_admin_list_unverified() to authenticated;
grant execute on function public.login_pin_admin_assign(uuid,text,text) to authenticated;
grant execute on function public.login_pin_admin_add_inventory(text) to authenticated;
grant execute on function public.login_pin_is_enrolled() to authenticated;
grant execute on function public.login_pin_verify(text) to authenticated;
 then
    raise exception 'invalid_pin';
  end if;

  -- Serialize attempts for this account so concurrent requests cannot bypass
  -- the five-attempt window by reading the same count before either inserts.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select count(*) into v_recent
  from public.login_pin_attempts
  where user_id=v_user and attempted_at > now()-interval '15 minutes';
  if v_recent >= 5 then
    raise exception 'too_many_attempts' using errcode='42501';
  end if;

  select * into v_row
  from public.login_pin_inventory
  where assigned_user_id=v_user and status='assigned'
  for update;

  if not found then
    insert into public.login_pin_attempts(user_id,succeeded) values(v_user,false);
    return false;
  end if;

  v_digest := public.login_pin_digest(p_pin);
  if extensions.crypt(v_digest, v_row.pin_hash) <> v_row.pin_hash then
    insert into public.login_pin_attempts(user_id,succeeded) values(v_user,false);
    return false;
  end if;

  update public.login_pin_inventory
  set status='redeemed', redeemed_at=now()
  where id=v_row.id and status='assigned';
  if not found then return false; end if;
  insert into public.login_pin_attempts(user_id,succeeded) values(v_user,true);
  return true;
end;
$$;

revoke all on function public.login_pin_digest(text) from public, anon, authenticated;
revoke all on function public.login_pin_admin_list_unverified() from public, anon;
revoke all on function public.login_pin_admin_assign(uuid,text,text) from public, anon;
revoke all on function public.login_pin_admin_add_inventory(text) from public, anon;
revoke all on function public.login_pin_is_enrolled() from public, anon;
revoke all on function public.login_pin_verify(text) from public, anon;
grant execute on function public.login_pin_admin_list_unverified() to authenticated;
grant execute on function public.login_pin_admin_assign(uuid,text,text) to authenticated;
grant execute on function public.login_pin_admin_add_inventory(text) to authenticated;
grant execute on function public.login_pin_is_enrolled() to authenticated;
grant execute on function public.login_pin_verify(text) to authenticated;
