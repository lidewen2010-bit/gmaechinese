-- Run by the owner in the Supabase SQL Editor, after check_require_speaking_impact.sql.
-- A student can confirm a lesson and unlock the next one after taking all six
-- categories (five tests + speaking) with a combined score of 50% or above.
-- Combined score = average of the latest result of each category, equal weight.
-- This is the same total shown on the tests page. A single category may be below 50%.
--
-- * Replaces one function only. No table, policy, grant or student row is changed.
-- * Lessons already confirmed stay confirmed, and lessons already unlocked stay open.
-- * The speaking score is computed in the student's browser. The database checks its
--   range and completeness but cannot verify the speech itself.
-- Undo: supabase/manual/rollback_require_speaking_for_lesson_completion.sql

CREATE OR REPLACE FUNCTION private.confirm_lesson_completion(
  p_user_id uuid,
  p_lesson_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
  v_role text;
  v_lesson public.course_lessons%rowtype;
  v_previous_id text;
  v_required text[]:=ARRAY['vocabulary','sentences','listening','conversation','reading','speaking'];
  v_missing text[];
  v_scores jsonb;
  v_total numeric;
  v_activity public.student_activity_records%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีของตนเอง';
  END IF;
  SELECT role INTO v_role FROM public.profiles WHERE id=p_user_id;
  IF v_role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'การยืนยันบทเรียนสำหรับบัญชีนักเรียนเท่านั้น';
  END IF;
  IF NOT public.has_active_membership() THEN
    RAISE EXCEPTION 'สมาชิกหมดอายุหรือยังไม่ได้เปิดใช้งาน';
  END IF;

  SELECT * INTO v_lesson FROM public.course_lessons
  WHERE id=p_lesson_id AND status='published';
  IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบบทเรียนที่เผยแพร่'; END IF;

  IF v_lesson.lesson_number>1 THEN
    SELECT id INTO v_previous_id FROM public.course_lessons
    WHERE lesson_number=v_lesson.lesson_number-1 AND status='published' LIMIT 1;
    IF v_previous_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.student_activity_records AS completion
      WHERE completion.user_id=p_user_id AND completion.lesson_id=v_previous_id
        AND completion.activity_type='lesson_completion' AND completion.status='confirmed'
        AND completion.details @> '{"server_verified":true}'::jsonb
    ) THEN
      RETURN jsonb_build_object('success',false,'message','ยังไม่ได้ยืนยันบทเรียนก่อนหน้า');
    END IF;
  END IF;

  -- Latest result of each category. Speaking is stored by record_practice_activity
  -- as a practice-only row, so its score lives in details, not in the percent column.
  WITH results AS (
    SELECT r.category,r.percent,r.occurred_at,r.created_at
    FROM public.student_activity_records AS r
    WHERE r.user_id=p_user_id AND r.lesson_id=p_lesson_id
      AND r.activity_type='assessment'
      AND r.category IN ('vocabulary','sentences','listening','conversation','reading')
      AND r.status IN ('passed','needs_practice')
      AND r.percent IS NOT NULL
      AND r.details @> '{"server_verified":true}'::jsonb
    UNION ALL
    SELECT 'speaking',
      CASE WHEN jsonb_typeof(s.details->'speaking_test_percent')='number'
        THEN (s.details->>'speaking_test_percent')::numeric END,
      s.occurred_at,s.created_at
    FROM public.student_activity_records AS s
    WHERE s.user_id=p_user_id AND s.lesson_id=p_lesson_id
      AND s.activity_type='speaking'
      AND s.details @> '{"speaking_assessment":true}'::jsonb
      AND jsonb_typeof(s.details->'speaking_test_percent')='number'
      AND s.details->'speaking_test_completed_questions'
          = s.details->'speaking_test_total_questions'
  ), latest AS (
    SELECT DISTINCT ON (category) category,percent
    FROM results ORDER BY category,occurred_at DESC,created_at DESC
  )
  SELECT coalesce(jsonb_object_agg(category,percent),'{}'::jsonb),
         round(coalesce(sum(percent),0)/6,2)
  INTO v_scores,v_total FROM latest;

  SELECT array_agg(category) INTO v_missing
  FROM unnest(v_required) AS categories(category) WHERE NOT v_scores ? category;

  IF coalesce(array_length(v_missing,1),0)>0 THEN
    RETURN jsonb_build_object(
      'success',false,
      'message','ต้องทำแบบทดสอบให้ครบทั้ง 6 หมวด รวมการพูด',
      'missing_categories',to_jsonb(v_missing),
      'category_percents',v_scores,'total_percent',v_total
    );
  END IF;
  IF v_total<50 THEN
    RETURN jsonb_build_object(
      'success',false,
      'message','คะแนนรวม 6 หมวดได้ '||v_total||'% ต้องได้ 50% ขึ้นไป',
      'missing_categories','[]'::jsonb,
      'category_percents',v_scores,'total_percent',v_total
    );
  END IF;

  INSERT INTO public.student_activity_records(
    user_id,lesson_id,activity_type,activity_key,activity_name,category,
    status,details,occurred_at
  ) VALUES (
    p_user_id,p_lesson_id,'lesson_completion','lesson-completion','ยืนยันเรียนบทนี้แล้ว','lesson_completion',
    'confirmed',
    jsonb_build_object(
      'server_verified',true,
      'verified_by_database',true,
      'threshold_percent',50,
      'required_categories',to_jsonb(v_required),
      'pass_rule','six_category_average',
      'category_percents',v_scores,
      'total_percent',v_total,
      'completed_at',now()
    ),now()
  )
  ON CONFLICT(user_id,lesson_id,activity_type,activity_key)
  DO UPDATE SET status='confirmed',
    details=EXCLUDED.details,
    occurred_at=EXCLUDED.occurred_at,
    updated_at=now()
  RETURNING * INTO v_activity;

  RETURN jsonb_build_object(
    'success',true,
    'activity_id',v_activity.id,
    'lesson_id',p_lesson_id,
    'occurred_at',v_activity.occurred_at,
    'required_categories',to_jsonb(v_required),
    'category_percents',v_scores,
    'total_percent',v_total,
    'next_lesson_number',v_lesson.lesson_number+1
  );
END;
$function$;
