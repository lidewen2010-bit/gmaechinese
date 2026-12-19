-- Standardize content and management writes: only Admin can create, edit, publish or delete.
-- Teachers remain read-only for reports and attendance. Students keep the existing
-- owner-scoped practice, assessment, completion and homework read flows.
-- Applies identically to lesson numbers 1–20. No lesson content or student records are changed.

begin;

-- ---------------------------------------------------------------------------
-- 1. Curriculum: all 20 lessons use one Admin-only write policy.
--    The old 1–4 special lock is removed; Admin may now edit all chapters.
-- ---------------------------------------------------------------------------
drop policy if exists "Course lessons: staff insert" on public.course_lessons;
drop policy if exists "Course lessons: staff update" on public.course_lessons;
drop policy if exists "Course lessons: staff delete" on public.course_lessons;
drop policy if exists "Course lessons: admin publication update locked chapters" on public.course_lessons;
drop policy if exists "Course lessons: admin manages all chapters" on public.course_lessons;

drop trigger if exists a_guard_locked_lesson_one on public.course_lessons;
drop trigger if exists z_course_lessons_admin_only_write on public.course_lessons;

create policy "Course lessons: admin manages all chapters"
on public.course_lessons
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));

create or replace function public.require_admin_course_lesson_write()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- Trusted database maintenance and server-side service operations remain possible.
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if not coalesce(public.is_gmae_admin(), false) then
    raise exception 'เฉพาะ Admin เท่านั้นที่เพิ่ม แก้ไข เผยแพร่ หรือ ลบบทเรียนได้';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger z_course_lessons_admin_only_write
before insert or update or delete on public.course_lessons
for each row execute function public.require_admin_course_lesson_write();

comment on function public.require_admin_course_lesson_write() is
'Only Admin may write course_lessons for every chapter 1–20; read policies remain unchanged.';

-- ---------------------------------------------------------------------------
-- 2. Verified learning progress and activity history.
--    Teachers retain SELECT access; students retain their existing own-row
--    reads and continue writing through the validated SECURITY DEFINER RPCs.
-- ---------------------------------------------------------------------------
drop policy if exists "Progress: staff insert" on public.learning_progress;
drop policy if exists "Progress: staff update" on public.learning_progress;
drop policy if exists "Progress: staff delete" on public.learning_progress;
drop policy if exists "Progress: admin manages verified progress" on public.learning_progress;

create policy "Progress: admin manages verified progress"
on public.learning_progress
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));

drop policy if exists "Student activities: staff insert" on public.student_activity_records;
drop policy if exists "Student activities: staff update" on public.student_activity_records;
drop policy if exists "Student activities: staff delete" on public.student_activity_records;
drop policy if exists "Student activities: admin manages records" on public.student_activity_records;

create policy "Student activities: admin manages records"
on public.student_activity_records
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));

-- ---------------------------------------------------------------------------
-- 3. Replay videos: teachers and students may view published items as before;
--    only Admin may add, edit, publish or delete videos and cover references.
-- ---------------------------------------------------------------------------
drop policy if exists "Lesson replay videos: staff insert" on public.lesson_replay_videos;
drop policy if exists "Lesson replay videos: staff update" on public.lesson_replay_videos;
drop policy if exists "Lesson replay videos: staff delete" on public.lesson_replay_videos;
drop policy if exists "Lesson replay videos: admin manages" on public.lesson_replay_videos;

create policy "Lesson replay videos: admin manages"
on public.lesson_replay_videos
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));

-- ---------------------------------------------------------------------------
-- 4. Zoom attendance and homework management tables.
--    Teacher/Admin can read; teachers and Admin may create/edit homework and check submissions. Attendance imports, raw records, roster, and class mapping remain Admin-only.
-- ---------------------------------------------------------------------------
drop policy if exists "Zoom attendance homework: teacher admin only" on public.zoom_attendance_homework;
drop policy if exists "Zoom attendance imports: teacher admin only" on public.zoom_attendance_imports;
drop policy if exists "Zoom attendance records: teacher admin only" on public.zoom_attendance_records;
drop policy if exists "Zoom student roster: teacher admin only" on public.zoom_attendance_student_roster;
drop policy if exists "Zoom class sessions: teacher admin delete" on public.zoom_class_sessions;
drop policy if exists "Zoom class sessions: teacher admin insert" on public.zoom_class_sessions;
drop policy if exists "Zoom class sessions: teacher admin update" on public.zoom_class_sessions;
drop policy if exists "Homework assignments: staff manage" on public.zoom_homework_assignments;
drop policy if exists "Homework submissions: staff manage" on public.zoom_homework_submissions;

drop policy if exists "Zoom attendance homework: admin manages" on public.zoom_attendance_homework;
create policy "Zoom attendance homework: staff manages"
on public.zoom_attendance_homework
for all to authenticated
using ((select public.is_gmae_teacher()))
with check ((select public.is_gmae_teacher()));
drop policy if exists "Zoom attendance homework: staff read" on public.zoom_attendance_homework;
create policy "Zoom attendance homework: staff read"
on public.zoom_attendance_homework
for select to authenticated
using ((select public.is_gmae_teacher()));

drop policy if exists "Zoom attendance imports: admin manages" on public.zoom_attendance_imports;
create policy "Zoom attendance imports: admin manages"
on public.zoom_attendance_imports
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));
drop policy if exists "Zoom attendance imports: staff read" on public.zoom_attendance_imports;
create policy "Zoom attendance imports: staff read"
on public.zoom_attendance_imports
for select to authenticated
using ((select public.is_gmae_teacher()));

drop policy if exists "Zoom attendance records: admin manages" on public.zoom_attendance_records;
create policy "Zoom attendance records: admin manages"
on public.zoom_attendance_records
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));
drop policy if exists "Zoom attendance records: staff read" on public.zoom_attendance_records;
create policy "Zoom attendance records: staff read"
on public.zoom_attendance_records
for select to authenticated
using ((select public.is_gmae_teacher()));

drop policy if exists "Zoom student roster: admin manages" on public.zoom_attendance_student_roster;
create policy "Zoom student roster: admin manages"
on public.zoom_attendance_student_roster
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));
drop policy if exists "Zoom student roster: staff read" on public.zoom_attendance_student_roster;
create policy "Zoom student roster: staff read"
on public.zoom_attendance_student_roster
for select to authenticated
using ((select public.is_gmae_teacher()));

drop policy if exists "Zoom class sessions: admin manages" on public.zoom_class_sessions;
create policy "Zoom class sessions: admin manages"
on public.zoom_class_sessions
for all to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));
-- The existing authenticated SELECT policy is intentionally retained.

drop policy if exists "Homework assignments: admin manages" on public.zoom_homework_assignments;
create policy "Homework assignments: staff manages"
on public.zoom_homework_assignments
for all to authenticated
using ((select public.is_gmae_teacher()))
with check ((select public.is_gmae_teacher()));
drop policy if exists "Homework assignments: staff read" on public.zoom_homework_assignments;
create policy "Homework assignments: staff read"
on public.zoom_homework_assignments
for select to authenticated
using ((select public.is_gmae_teacher()));
-- Keep the existing assigned-student SELECT policy.

drop policy if exists "Homework submissions: admin manages" on public.zoom_homework_submissions;
create policy "Homework submissions: staff manages"
on public.zoom_homework_submissions
for all to authenticated
using ((select public.is_gmae_teacher()))
with check ((select public.is_gmae_teacher()));
drop policy if exists "Homework submissions: staff read" on public.zoom_homework_submissions;
create policy "Homework submissions: staff read"
on public.zoom_homework_submissions
for select to authenticated
using ((select public.is_gmae_teacher()));
-- Keep the existing own-submission SELECT policy.

-- ---------------------------------------------------------------------------
-- 5. Storage: teachers and Admin may upload, replace and remove homework samples;
--    replay-video cover images remain Admin-only.
-- ---------------------------------------------------------------------------
drop policy if exists "Homework sample files: staff manage" on storage.objects;
drop policy if exists "Homework sample files: admin manages" on storage.objects;
create policy "Homework sample files: staff manages"
on storage.objects
for all to authenticated
using (bucket_id = 'homework-samples' and (select public.is_gmae_teacher()))
with check (bucket_id = 'homework-samples' and (select public.is_gmae_teacher()));
drop policy if exists "Homework sample files: staff read" on storage.objects;
create policy "Homework sample files: staff read"
on storage.objects
for select to authenticated
using (bucket_id = 'homework-samples' and (select public.is_gmae_teacher()));
-- Keep the assigned-student SELECT policy.

drop policy if exists "Lesson replay covers: staff manage" on storage.objects;
drop policy if exists "Lesson replay covers: admin manages" on storage.objects;
create policy "Lesson replay covers: admin manages"
on storage.objects
for all to authenticated
using (bucket_id = 'lesson-replay-covers' and (select public.is_gmae_admin()))
with check (bucket_id = 'lesson-replay-covers' and (select public.is_gmae_admin()));
drop policy if exists "Lesson replay covers: staff read" on storage.objects;
create policy "Lesson replay covers: staff read"
on storage.objects
for select to authenticated
using (bucket_id = 'lesson-replay-covers' and (select public.is_gmae_teacher()));

-- ---------------------------------------------------------------------------
-- 6. Profiles: only Admin may modify account/role fields or another user's
--    profile. Each user can still update their own display name and avatar.
--    Auth email synchronization remains possible through its SECURITY DEFINER
--    trigger (trusted database owner context).
-- ---------------------------------------------------------------------------
drop policy if exists "Profiles: admin can update any profile" on public.profiles;
create policy "Profiles: admin can update any profile"
on public.profiles
for update to authenticated
using ((select public.is_gmae_admin()))
with check ((select public.is_gmae_admin()));

-- Table-level UPDATE privilege is needed for Admin to maintain role/email fields.
-- RLS limits row scope, and the trigger below limits non-Admin self-service columns.
grant update on public.profiles to authenticated;

create or replace function public.guard_profile_self_service_columns()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if coalesce(public.is_gmae_admin(), false) then
    return new;
  end if;

  if auth.uid() is distinct from old.id then
    raise exception 'Only Admin may edit another member profile';
  end if;

  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.email is distinct from old.email
     or new.created_at is distinct from old.created_at then
    raise exception 'Only Admin may change account email, role or identity fields';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_self_service_columns on public.profiles;
create trigger profiles_guard_self_service_columns
before update on public.profiles
for each row execute function public.guard_profile_self_service_columns();

comment on function public.guard_profile_self_service_columns() is
'Non-admin users may update only their own display_name and avatar_key. Only Admin may change role/email or another profile.';

-- ---------------------------------------------------------------------------
-- 7. Intentional boundaries: do not change student-facing validated RPCs:
--    record_practice_activity, submit_lesson_assessment and
--    confirm_lesson_completion. They continue to validate auth.uid(), profile
--    role, membership, lesson publication/sequence and verified answer keys.
-- ---------------------------------------------------------------------------

commit;
