-- Avoid recursive RLS evaluation when course_lessons policy checks prior completion.
CREATE OR REPLACE FUNCTION private.student_has_completed_previous_lesson(p_user_id uuid,p_lesson_number integer)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
 SELECT EXISTS(
  SELECT 1
  FROM public.course_lessons previous
  JOIN public.student_activity_records completion ON completion.lesson_id=previous.id
  WHERE previous.lesson_number=p_lesson_number-1
    AND previous.status='published'
    AND completion.user_id=p_user_id
    AND completion.activity_type='lesson_completion'
    AND completion.status='confirmed'
    AND completion.details @> '{"server_verified":true}'::jsonb
 );
$$;
REVOKE ALL ON FUNCTION private.student_has_completed_previous_lesson(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.student_has_completed_previous_lesson(uuid,integer) TO authenticated;

DROP POLICY IF EXISTS "Course lessons: authorized content read" ON public.course_lessons;
CREATE POLICY "Course lessons: authorized content read"
ON public.course_lessons FOR SELECT TO authenticated
USING(
 (SELECT public.is_gmae_teacher())
 OR (
   status='published'
   AND (SELECT public.has_active_membership())
   AND (
     lesson_number=1
     OR (SELECT private.student_has_completed_previous_lesson((SELECT auth.uid()),course_lessons.lesson_number))
   )
 )
);
