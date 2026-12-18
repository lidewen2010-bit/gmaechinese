-- BIRD CHINESE CLASS AI THAILAND — central course lesson catalog
-- Content is managed in Supabase, not hard-coded into the Dashboard.
-- Lessons 1-2 are seeded from the existing source files.
-- Lessons 3-20 are draft placeholders until their full teaching content is authored.

begin;
create table if not exists public.course_lessons (
  id text primary key,
  lesson_number smallint not null unique check (lesson_number between 1 and 20),
  title_zh text not null default '',
  title_th text not null default '',
  title_en text,
  subtitle_pinyin text,
  description text not null default '',
  unit_number smallint not null default 1 check (unit_number between 1 and 4),
  unit_title text,
  lesson_date date,
  video_id text,
  content jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  version integer not null default 1 check (version > 0),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists course_lessons_status_number_idx on public.course_lessons(status,lesson_number);
create or replace function public.set_course_lessons_updated_at()
returns trigger language plpgsql set search_path=public as $$
begin
 new.updated_at:=now();
 new.version:=coalesce(old.version,0)+1;
 if new.status='published' and old.status is distinct from 'published' then new.published_at:=now();
 elsif new.status<>'published' then new.published_at:=null;
 end if;
 return new;
end;
$$;
drop trigger if exists course_lessons_updated_at on public.course_lessons;
create trigger course_lessons_updated_at before update on public.course_lessons
for each row execute function public.set_course_lessons_updated_at();
alter table public.course_lessons enable row level security;
drop policy if exists "Course lessons: published students and all staff read" on public.course_lessons;
create policy "Course lessons: published students and all staff read" on public.course_lessons
for select to authenticated using (status='published' or (select public.is_gmae_teacher()));
drop policy if exists "Course lessons: staff insert" on public.course_lessons;
create policy "Course lessons: staff insert" on public.course_lessons
for insert to authenticated with check ((select public.is_gmae_teacher()));
drop policy if exists "Course lessons: staff update" on public.course_lessons;
create policy "Course lessons: staff update" on public.course_lessons
for update to authenticated using ((select public.is_gmae_teacher()))
with check ((select public.is_gmae_teacher()));
drop policy if exists "Course lessons: staff delete" on public.course_lessons;
create policy "Course lessons: staff delete" on public.course_lessons
for delete to authenticated using ((select public.is_gmae_teacher()));
grant select,insert,update,delete on public.course_lessons to authenticated;

-- Only administrators may change publication status. Teachers may still edit lesson content.
create or replace function public.is_gmae_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$;

revoke all on function public.is_gmae_admin() from public;
grant execute on function public.is_gmae_admin() to authenticated;

create or replace function public.enforce_course_lessons_admin_publication()
returns trigger
language plpgsql
security invoker
set search_path = public
as $
begin
  if tg_op = 'INSERT' then
    if new.status = 'published' and not public.is_gmae_admin() then
      raise exception 'Only administrators may publish course lessons';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status and not public.is_gmae_admin() then
      raise exception 'Only administrators may change course lesson publication status';
    end if;
  end if;
  return new;
end;
$;

drop trigger if exists course_lessons_admin_publication on public.course_lessons;
create trigger course_lessons_admin_publication
before insert or update on public.course_lessons
for each row execute function public.enforce_course_lessons_admin_publication();

commit;