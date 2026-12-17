-- BIRD CHINESE CLASS AI THAILAND
-- Replay video manager: links, lesson dates and uploaded cover images.
-- The replay table is separate from course_lessons so locked lesson content
-- can remain locked while replay metadata is managed independently.

begin;

create table if not exists public.lesson_replay_videos (
  id uuid primary key default gen_random_uuid(),
  lesson_id text not null references public.course_lessons(id) on delete cascade,
  video_url text not null,
  video_id text not null,
  lesson_date date not null,
  cover_path text,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lesson_replay_videos_youtube_id_check
    check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  constraint lesson_replay_videos_https_url_check
    check (video_url ~ '^https://')
);

create index if not exists lesson_replay_videos_lesson_date_idx
  on public.lesson_replay_videos (lesson_date desc, sort_order asc);
create index if not exists lesson_replay_videos_lesson_id_idx
  on public.lesson_replay_videos (lesson_id);
create unique index if not exists lesson_replay_videos_lesson_video_uidx
  on public.lesson_replay_videos (lesson_id, video_id);

create or replace function public.set_lesson_replay_videos_updated_at()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists lesson_replay_videos_updated_at on public.lesson_replay_videos;
create trigger lesson_replay_videos_updated_at
before update on public.lesson_replay_videos
for each row execute function public.set_lesson_replay_videos_updated_at();

alter table public.lesson_replay_videos enable row level security;

drop policy if exists "Lesson replay videos: published students and all staff read" on public.lesson_replay_videos;
create policy "Lesson replay videos: published students and all staff read"
on public.lesson_replay_videos
for select
to authenticated
using (
  (is_published and exists (
    select 1 from public.course_lessons as lesson
    where lesson.id = lesson_replay_videos.lesson_id
      and lesson.status = 'published'
  ))
  or (select public.is_gmae_teacher())
);

drop policy if exists "Lesson replay videos: staff insert" on public.lesson_replay_videos;
create policy "Lesson replay videos: staff insert"
on public.lesson_replay_videos for insert to authenticated
with check ((select public.is_gmae_teacher()));

drop policy if exists "Lesson replay videos: staff update" on public.lesson_replay_videos;
create policy "Lesson replay videos: staff update"
on public.lesson_replay_videos for update to authenticated
using ((select public.is_gmae_teacher()))
with check ((select public.is_gmae_teacher()));

drop policy if exists "Lesson replay videos: staff delete" on public.lesson_replay_videos;
create policy "Lesson replay videos: staff delete"
on public.lesson_replay_videos for delete to authenticated
using ((select public.is_gmae_teacher()));

grant select,insert,update,delete on public.lesson_replay_videos to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('lesson-replay-covers','lesson-replay-covers',true,5242880,
  array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public=excluded.public,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Lesson replay covers: staff manage" on storage.objects;
create policy "Lesson replay covers: staff manage"
on storage.objects for all to authenticated
using (
  bucket_id='lesson-replay-covers'
  and (select public.is_gmae_teacher())
)
with check (
  bucket_id='lesson-replay-covers'
  and (select public.is_gmae_teacher())
);

-- Migrate existing course video links without changing course_lesson rows.
insert into public.lesson_replay_videos
  (lesson_id,video_url,video_id,lesson_date,is_published,sort_order)
select
  lesson.id,
  'https://www.youtube.com/watch?v=' || lesson.video_id,
  lesson.video_id,
  lesson.lesson_date,
  true,
  lesson.lesson_number
from public.course_lessons as lesson
where lesson.video_id is not null
  and lesson.lesson_date is not null
on conflict (lesson_id,video_id) do nothing;

commit;
