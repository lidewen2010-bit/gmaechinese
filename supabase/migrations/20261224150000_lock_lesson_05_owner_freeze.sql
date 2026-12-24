-- Freeze Lesson 5 under the same owner-controlled rules as protected Lessons 1-4.
-- Content and assessment edits are blocked for authenticated users; admins may
-- only change publication status. Privileged database migrations preserve lock metadata.

update public.course_lessons
set is_locked = true,
    locked_at = coalesce(locked_at, now()),
    lock_note = 'LOCKED BY OWNER - Lesson 5 frozen; edits require explicit owner authorization.'
where id = 'lesson-05' and lesson_number = 5;

create or replace function public.guard_locked_lesson_one()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if old.id in ('lesson-01','lesson-02','lesson-03','lesson-04','lesson-05')
       or old.lesson_number in (1,2,3,4,5) then
      raise exception 'บทที่ 1-5 ถูกล็อกไว้ ไม่อนุญาตให้ลบ';
    end if;
    return old;
  end if;

  if old.id in ('lesson-01','lesson-02','lesson-03','lesson-04','lesson-05')
     or old.lesson_number in (1,2,3,4,5) then
    if current_user in ('postgres', 'supabase_admin') then
      new.id := old.id;
      new.lesson_number := old.lesson_number;
      new.is_locked := true;
      new.locked_at := coalesce(old.locked_at, now());
      new.lock_note := coalesce(old.lock_note, new.lock_note);
      return new;
    end if;

    if not coalesce(public.is_gmae_admin(), false) then
      raise exception 'บทที่ 1-5 ถูกล็อกไว้ การเปลี่ยนสถานะทำได้เฉพาะ Admin';
    end if;

    if row(
      new.title_zh, new.title_th, new.title_en, new.subtitle_pinyin,
      new.description, new.unit_number, new.unit_title, new.lesson_date,
      new.video_id, new.content
    ) is distinct from row(
      old.title_zh, old.title_th, old.title_en, old.subtitle_pinyin,
      old.description, old.unit_number, old.unit_title, old.lesson_date,
      old.video_id, old.content
    ) then
      raise exception 'เนื้อหาบทที่ 1-5 ถูกล็อกไว้ Admin เปลี่ยนได้เฉพาะสถานะเผยแพร่';
    end if;

    new.id := old.id;
    new.lesson_number := old.lesson_number;
    new.is_locked := old.is_locked;
    new.locked_at := old.locked_at;
    new.lock_note := old.lock_note;
  end if;

  return new;
end;
$$;

drop policy if exists "Course lessons: admin publication update locked chapters" on public.course_lessons;
create policy "Course lessons: admin publication update locked chapters"
on public.course_lessons
for update
to authenticated
using (
  (select public.is_gmae_admin())
  and (id in ('lesson-01','lesson-02','lesson-03','lesson-04','lesson-05')
       or lesson_number in (1,2,3,4,5))
)
with check (
  (select public.is_gmae_admin())
  and (id in ('lesson-01','lesson-02','lesson-03','lesson-04','lesson-05')
       or lesson_number in (1,2,3,4,5))
);
