-- Undo 20261225120000: return to the five-category rule.
-- Restores the function from 20261219101848. Student data is not changed.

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
  v_required text[]:=ARRAY['vocabulary','sentences','listening','conversation','reading'];
  v_missing text[];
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

  SELECT array_agg(category ORDER BY category) INTO v_missing
  FROM unnest(v_required) AS categories(category)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.student_activity_records AS result
    WHERE result.user_id=p_user_id
      AND result.lesson_id=p_lesson_id
      AND result.activity_type='assessment'
      AND result.category=categories.category
      AND result.status='passed'
      AND coalesce(result.percent,0)>=50
      AND result.details @> '{"server_verified":true}'::jsonb
  );
  IF coalesce(array_length(v_missing,1),0)>0 THEN
    RETURN jsonb_build_object(
      'success',false,
      'message','ต้องผ่านแบบทดสอบทั้ง 5 หมวดด้วยคะแนนอย่างน้อย 50% ต่อหมวด',
      'missing_categories',to_jsonb(v_missing)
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
    'next_lesson_number',v_lesson.lesson_number+1
  );
END;
$function$;
