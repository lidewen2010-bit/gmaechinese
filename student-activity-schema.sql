-- BIRD CHINESE CLASS AI THAILAND — Central student activity records
-- Applied to production Supabase project. Safe to re-run.
-- Stores assessment, game, listening, speaking, and vocabulary-review activity by account and lesson.

begin;

create table if not exists public.student_activity_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  activity_type text not null
    check (activity_type in ('assessment','game','speaking','listening','vocabulary_review','lesson_completion')),
  activity_key text not null,
  activity_name text not null,
  category text,
  score numeric,
  max_score numeric,
  percent numeric,
  status text,
  details jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_activity_records_activity_key_unique
    unique (user_id, lesson_id, activity_type, activity_key),
  constraint student_activity_records_score_nonnegative
    check (score is null or score >= 0),
  constraint student_activity_records_max_score_nonnegative
    check (max_score is null or max_score >= 0),
  constraint student_activity_records_percent_range
    check (percent is null or (percent >= 0 and percent <= 100))
);

create index if not exists student_activity_records_user_lesson_time_idx
  on public.student_activity_records (user_id, lesson_id, occurred_at desc);
create index if not exists student_activity_records_type_time_idx
  on public.student_activity_records (activity_type, occurred_at desc);

alter table public.student_activity_records enable row level security;

drop policy if exists "Student activities: owner and staff read" on public.student_activity_records;
create policy "Student activities: owner and staff read"
on public.student_activity_records for select to authenticated
using ((select auth.uid()) = user_id or (select public.is_gmae_teacher()));

drop policy if exists "Student activities: owner insert" on public.student_activity_records;
create policy "Student activities: owner insert"
on public.student_activity_records for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Student activities: owner update" on public.student_activity_records;
create policy "Student activities: owner update"
on public.student_activity_records for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- This table is intentionally not available to anonymous visitors.
grant select, insert, update on public.student_activity_records to authenticated;

commit;