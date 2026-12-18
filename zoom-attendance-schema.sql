-- BIRD CHINESE AI — Zoom Attendance & Homework Migration
-- Run once in Supabase SQL Editor after deploying the matching dashboard code.
-- Uses the existing profiles table and teacher/admin role; no service_role key is needed in the browser.

begin;

-- Keep a searchable email on the existing profile row so Zoom CSV rows can be matched
-- to the authenticated student account without exposing auth.users to the browser.
alter table public.profiles add column if not exists email text;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id
  and (p.email is distinct from u.email);

create index if not exists profiles_email_lower_idx
  on public.profiles (lower(email))
  where email is not null;

-- Existing installs only allow student/teacher. Add admin as an explicit staff role.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('student', 'teacher', 'admin'));

create or replace function public.is_gmae_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('teacher', 'admin')
  );
$$;

-- Keep the profile email current when a member changes their Auth email.
create or replace function public.sync_gmae_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set email = new.email
  where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_gmae_auth_user_email_updated on auth.users;
create trigger on_gmae_auth_user_email_updated
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute procedure public.sync_gmae_profile_email();

-- Preserve the existing profile creation behavior and include the email.
create or replace function public.handle_new_gmae_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    new.email
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

-- One batch per Zoom CSV file and class date.
create table if not exists public.zoom_attendance_imports (
  id uuid primary key default gen_random_uuid(),
  meeting_date date not null,
  file_name text not null,
  imported_by uuid not null references auth.users(id) on delete restrict,
  row_count integer not null default 0 check (row_count >= 0),
  cutoff_time time not null default time '19:00',
  pass_threshold_minutes integer not null default 30 check (pass_threshold_minutes > 0),
  source_timezone text not null default 'Asia/Bangkok',
  created_at timestamptz not null default now()
);

-- Every source row is retained for audit/raw reporting. Attendance summaries
-- are calculated by merging a student's non-overlapping Zoom join/leave intervals.
create table if not exists public.zoom_attendance_records (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.zoom_attendance_imports(id) on delete cascade,
  row_index integer not null check (row_index > 0),
  meeting_date date not null,
  user_id uuid references public.profiles(id) on delete set null,
  student_name text not null default '',
  student_email text,
  join_at timestamptz,
  leave_at timestamptz,
  raw_duration_minutes numeric(10,2),
  eligible_seconds integer not null default 0 check (eligible_seconds >= 0),
  match_method text not null default 'unmatched'
    check (match_method in ('email', 'name', 'manual', 'unmatched')),
  identity_verified boolean not null default false,
  identity_verified_by uuid references auth.users(id) on delete set null,
  identity_verified_at timestamptz,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (import_id, row_index)
);

-- Add identity-review fields to existing installations without disturbing imported rows.
alter table public.zoom_attendance_records
  add column if not exists identity_verified boolean not null default false,
  add column if not exists identity_verified_by uuid references auth.users(id) on delete set null,
  add column if not exists identity_verified_at timestamptz;

create index if not exists zoom_attendance_imports_date_idx
  on public.zoom_attendance_imports (meeting_date desc, created_at desc);

create index if not exists zoom_attendance_records_date_user_idx
  on public.zoom_attendance_records (meeting_date desc, user_id);

create index if not exists zoom_attendance_records_import_idx
  on public.zoom_attendance_records (import_id, row_index);

-- Imported class roster (separate from Auth login accounts).
create table if not exists public.zoom_attendance_student_roster (
  id uuid primary key default gen_random_uuid(),
  student_code text,
  full_name text not null check (length(btrim(full_name)) > 0),
  nickname text,
  age integer,
  occupation text,
  phone text,
  line_id text,
  email text,
  address text,
  province text,
  chinese_level text,
  learning_reason text,
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add the 11 fields from the student application form to existing installations.
alter table public.zoom_attendance_student_roster
  add column if not exists nickname text,
  add column if not exists age integer,
  add column if not exists occupation text,
  add column if not exists line_id text,
  add column if not exists address text,
  add column if not exists province text,
  add column if not exists chinese_level text,
  add column if not exists learning_reason text;

comment on column public.zoom_attendance_student_roster.nickname is 'ชื่อเล่นจากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.age is 'อายุจากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.occupation is 'อาชีพจากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.line_id is 'LINE ID จากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.address is 'ที่อยู่จากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.province is 'จังหวัดที่พักอาศัยจากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.chinese_level is 'ระดับความรู้ภาษาจีนจากแบบสมัครเรียน';
comment on column public.zoom_attendance_student_roster.learning_reason is 'เหตุผลที่ต้องการเรียนภาษาจีนจากแบบสมัครเรียน';


create index if not exists zoom_attendance_student_roster_name_idx
  on public.zoom_attendance_student_roster (lower(full_name));
create index if not exists zoom_attendance_student_roster_email_idx
  on public.zoom_attendance_student_roster (lower(email))
  where email is not null and btrim(email) <> '';
create index if not exists zoom_attendance_student_roster_code_idx
  on public.zoom_attendance_student_roster (lower(student_code))
  where student_code is not null and btrim(student_code) <> '';

alter table public.zoom_attendance_student_roster enable row level security;
drop policy if exists "Zoom student roster: teacher admin only" on public.zoom_attendance_student_roster;
create policy "Zoom student roster: teacher admin only"
on public.zoom_attendance_student_roster
for all to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

grant select, insert, update, delete on public.zoom_attendance_student_roster to authenticated;

-- Lesson-based homework assignments and per-student submission status.
create table if not exists public.zoom_homework_assignments (
  id uuid primary key default gen_random_uuid(),
  meeting_date date not null,
  lesson_number integer not null check (lesson_number between 1 and 20),
  lesson_title text not null,
  homework_title text not null,
  instructions text not null default '',
  sample_file_path text,
  sample_file_name text,
  sample_content_type text,
  sample_file_size bigint,
  is_published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists zoom_homework_assignments_date_idx
  on public.zoom_homework_assignments (meeting_date desc, lesson_number);

create unique index if not exists zoom_homework_assignments_date_lesson_uidx
  on public.zoom_homework_assignments (meeting_date, lesson_number);

create table if not exists public.zoom_homework_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.zoom_homework_assignments(id) on delete cascade,
  roster_id uuid not null references public.zoom_attendance_student_roster(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  student_name text not null,
  student_email text,
  status text not null default 'pending' check (status in ('pending','submitted')),
  note text not null default '',
  submitted_at timestamptz,
  checked_by uuid references auth.users(id) on delete set null,
  checked_at timestamptz not null default now(),
  unique (assignment_id, roster_id)
);

create index if not exists zoom_homework_submissions_assignment_idx
  on public.zoom_homework_submissions (assignment_id, status);
create index if not exists zoom_homework_submissions_user_idx
  on public.zoom_homework_submissions (user_id, assignment_id);
create index if not exists zoom_homework_submissions_email_idx
  on public.zoom_homework_submissions (lower(student_email))
  where student_email is not null and btrim(student_email) <> '';

alter table public.zoom_homework_assignments enable row level security;
alter table public.zoom_homework_submissions enable row level security;

drop policy if exists "Homework assignments: staff manage" on public.zoom_homework_assignments;
create policy "Homework assignments: staff manage"
on public.zoom_homework_assignments
for all to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

drop policy if exists "Homework assignments: assigned student read" on public.zoom_homework_assignments;
create policy "Homework assignments: assigned student read"
on public.zoom_homework_assignments
for select to authenticated
using (
  is_published
  and exists (
    select 1
    from public.zoom_homework_submissions s
    where s.assignment_id = zoom_homework_assignments.id
      and (
        s.user_id = (select auth.uid())
        or (
          nullif(btrim(coalesce(s.student_email,'')), '') is not null
          and lower(s.student_email) = lower(coalesce((select auth.jwt())->>'email',''))
        )
      )
  )
);

drop policy if exists "Homework submissions: staff manage" on public.zoom_homework_submissions;
create policy "Homework submissions: staff manage"
on public.zoom_homework_submissions
for all to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

drop policy if exists "Homework submissions: student read own" on public.zoom_homework_submissions;
create policy "Homework submissions: student read own"
on public.zoom_homework_submissions
for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    nullif(btrim(coalesce(student_email,'')), '') is not null
    and lower(student_email) = lower(coalesce((select auth.jwt())->>'email',''))
  )
);

grant select, insert, update, delete on public.zoom_homework_assignments to authenticated;
grant select, insert, update, delete on public.zoom_homework_submissions to authenticated;

-- Private file bucket: teachers upload/manage; only assigned students can read samples.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
  'homework-samples',
  'homework-samples',
  false,
  10485760,
  array[
    'image/jpeg','image/png','image/webp','image/gif',
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set public=false,
    file_size_limit=excluded.file_size_limit,
    allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Homework sample files: staff manage" on storage.objects;
create policy "Homework sample files: staff manage"
on storage.objects
for all to authenticated
using (bucket_id = 'homework-samples' and public.is_gmae_teacher())
with check (bucket_id = 'homework-samples' and public.is_gmae_teacher());

drop policy if exists "Homework sample files: assigned students read" on storage.objects;
create policy "Homework sample files: assigned students read"
on storage.objects
for select to authenticated
using (
  bucket_id = 'homework-samples'
  and exists (
    select 1
    from public.zoom_homework_assignments a
    join public.zoom_homework_submissions s on s.assignment_id = a.id
    where a.sample_file_path = storage.objects.name
      and a.is_published
      and (
        s.user_id = (select auth.uid())
        or (
          nullif(btrim(coalesce(s.student_email,'')), '') is not null
          and lower(s.student_email) = lower(coalesce((select auth.jwt())->>'email',''))
        )
      )
  )
);

-- Teacher/admin checklist for homework by class date and student.
create table if not exists public.zoom_attendance_homework (
  id uuid primary key default gen_random_uuid(),
  meeting_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  homework_title text not null default 'การบ้านประจำบท',
  status text not null default 'pending'
    check (status in ('pending', 'submitted')),
  note text not null default '',
  checked_by uuid references auth.users(id) on delete set null,
  checked_at timestamptz not null default now(),
  unique (meeting_date, user_id, homework_title)
);

create index if not exists zoom_attendance_homework_date_idx
  on public.zoom_attendance_homework (meeting_date desc, user_id);

alter table public.zoom_attendance_imports enable row level security;
alter table public.zoom_attendance_records enable row level security;
alter table public.zoom_attendance_homework enable row level security;

drop policy if exists "Zoom attendance imports: teacher admin only" on public.zoom_attendance_imports;
create policy "Zoom attendance imports: teacher admin only"
on public.zoom_attendance_imports
for all to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

drop policy if exists "Zoom attendance records: teacher admin only" on public.zoom_attendance_records;
create policy "Zoom attendance records: teacher admin only"
on public.zoom_attendance_records
for all to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

-- Students may read only their own attendance rows for the Learning Report.
-- Insert/update/delete remain staff-only through the policy above.
drop policy if exists "Zoom attendance records: student reads own" on public.zoom_attendance_records;
create policy "Zoom attendance records: student reads own"
on public.zoom_attendance_records
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Zoom attendance homework: teacher admin only" on public.zoom_attendance_homework;
create policy "Zoom attendance homework: teacher admin only"
on public.zoom_attendance_homework
for all to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.zoom_attendance_imports to authenticated;
grant select, insert, update, delete on public.zoom_attendance_records to authenticated;
grant select, insert, update, delete on public.zoom_attendance_homework to authenticated;
grant select on public.profiles to authenticated;

-- Keep student profile edits limited to display_name; email is used for Zoom identity matching.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Promote only trusted staff manually in SQL Editor. Never expose role selection to students.
-- update public.profiles set role = 'teacher' where email = 'teacher@example.com';
-- update public.profiles set role = 'admin' where email = 'admin@example.com';

commit;

-- Safe learner-facing session summary.
-- Exposes only class dates and pass thresholds; import file names and staff identities
-- remain protected by the teacher/admin-only policy on zoom_attendance_imports.
begin;

create table if not exists public.zoom_class_sessions (
  meeting_date date primary key,
  lesson_number integer check (lesson_number between 1 and 20),
  pass_threshold_minutes integer not null default 30 check (pass_threshold_minutes > 0),
  updated_at timestamptz not null default now()
);

-- Add the lesson mapping to existing installations without changing imported attendance.
alter table public.zoom_class_sessions
  add column if not exists lesson_number integer;

do $
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.zoom_class_sessions'::regclass
      and conname = 'zoom_class_sessions_lesson_number_check'
  ) then
    alter table public.zoom_class_sessions
      add constraint zoom_class_sessions_lesson_number_check
      check (lesson_number between 1 and 20);
  end if;
end
$;

alter table public.zoom_class_sessions enable row level security;

drop policy if exists "Zoom class sessions: authenticated can read" on public.zoom_class_sessions;
drop policy if exists "Zoom class sessions: teacher admin manage" on public.zoom_class_sessions;
drop policy if exists "Zoom class sessions: teacher admin insert" on public.zoom_class_sessions;
drop policy if exists "Zoom class sessions: teacher admin update" on public.zoom_class_sessions;
drop policy if exists "Zoom class sessions: teacher admin delete" on public.zoom_class_sessions;

create policy "Zoom class sessions: authenticated can read"
on public.zoom_class_sessions for select to authenticated
using (true);

create policy "Zoom class sessions: teacher admin insert"
on public.zoom_class_sessions for insert to authenticated
with check (public.is_gmae_teacher());

create policy "Zoom class sessions: teacher admin update"
on public.zoom_class_sessions for update to authenticated
using (public.is_gmae_teacher())
with check (public.is_gmae_teacher());

create policy "Zoom class sessions: teacher admin delete"
on public.zoom_class_sessions for delete to authenticated
using (public.is_gmae_teacher());

grant select, insert, update, delete on public.zoom_class_sessions to authenticated;

create or replace function public.sync_zoom_class_sessions()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  old_threshold integer;
  new_threshold integer;
begin
  if tg_op in ('UPDATE','DELETE') then
    select max(pass_threshold_minutes)
      into old_threshold
      from public.zoom_attendance_imports
      where meeting_date = old.meeting_date;

    if old_threshold is null then
      delete from public.zoom_class_sessions where meeting_date = old.meeting_date;
    else
      insert into public.zoom_class_sessions(meeting_date, pass_threshold_minutes, updated_at)
      values(old.meeting_date, old_threshold, now())
      on conflict (meeting_date) do update
        set pass_threshold_minutes = excluded.pass_threshold_minutes,
            updated_at = now();
    end if;
  end if;

  if tg_op in ('INSERT','UPDATE') then
    select max(pass_threshold_minutes)
      into new_threshold
      from public.zoom_attendance_imports
      where meeting_date = new.meeting_date;

    if new_threshold is not null then
      insert into public.zoom_class_sessions(meeting_date, pass_threshold_minutes, updated_at)
      values(new.meeting_date, new_threshold, now())
      on conflict (meeting_date) do update
        set pass_threshold_minutes = excluded.pass_threshold_minutes,
            updated_at = now();
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.sync_zoom_class_sessions() from public, anon, authenticated;

drop trigger if exists sync_zoom_class_sessions_after_import on public.zoom_attendance_imports;
create trigger sync_zoom_class_sessions_after_import
after insert or update or delete on public.zoom_attendance_imports
for each row execute function public.sync_zoom_class_sessions();

insert into public.zoom_class_sessions(meeting_date, pass_threshold_minutes, updated_at)
select meeting_date, max(pass_threshold_minutes), now()
from public.zoom_attendance_imports
group by meeting_date
on conflict (meeting_date) do update
  set pass_threshold_minutes = excluded.pass_threshold_minutes,
      updated_at = now();

commit;
