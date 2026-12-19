-- Change the chapter assessment pass threshold from 80% to 50%.
-- Preserve database-verified scoring and completion authorization checks.
-- Reclassify existing verified 50-79% results under the new rule without changing raw scores.

CREATE OR REPLACE FUNCTION private.submit_lesson_assessment(
  p_user_id uuid,
  p_lesson_id text,
  p_category text,
  p_answers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
 v_role text;v_lesson public.course_lessons%rowtype;v_prev text;v_questions jsonb;v_question jsonb;
 v_count integer;v_choices integer;v_selected integer;v_correct integer;v_score integer:=0;v_percent integer;
 v_i integer;v_keys integer;v_results jsonb:='[]'::jsonb;v_key text;v_name text;v_record public.student_activity_records%rowtype;
 v_feedback text;v_hash_count integer;
BEGIN
 IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีของตนเอง'; END IF;
 SELECT role INTO v_role FROM public.profiles WHERE id=p_user_id;
 IF v_role IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'แบบทดสอบสำหรับบัญชีนักเรียนเท่านั้น'; END IF;
 IF NOT public.has_active_membership() THEN RAISE EXCEPTION 'สมาชิกหมดอายุหรือยังไม่ได้เปิดใช้งาน'; END IF;
 IF p_category NOT IN('vocabulary','sentences','listening','conversation','reading') THEN RAISE EXCEPTION 'ประเภทแบบทดสอบไม่ถูกต้อง'; END IF;
 IF jsonb_typeof(p_answers) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'รูปแบบคำตอบไม่ถูกต้อง'; END IF;
 SELECT * INTO v_lesson FROM public.course_lessons WHERE id=p_lesson_id AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบบทเรียนที่เผยแพร่'; END IF;
 IF v_lesson.lesson_number>1 THEN
  SELECT id INTO v_prev FROM public.course_lessons WHERE lesson_number=v_lesson.lesson_number-1 AND status='published' LIMIT 1;
  IF v_prev IS NULL OR NOT EXISTS(SELECT 1 FROM public.student_activity_records a
   WHERE a.user_id=p_user_id AND a.lesson_id=v_prev AND a.activity_type='lesson_completion'
    AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb)
  THEN RAISE EXCEPTION 'กรุณาผ่านและยืนยันบทก่อนหน้าก่อนทำแบบทดสอบบทนี้'; END IF;
 END IF;
 v_questions:=v_lesson.content->'assessment'->'tests'->p_category;
 IF jsonb_typeof(v_questions) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'บทเรียนนี้ยังไม่มีแบบทดสอบหมวดดังกล่าว'; END IF;
 v_count:=jsonb_array_length(v_questions);
 IF v_count IS NULL OR v_count<1 OR jsonb_array_length(p_answers)<>v_count THEN RAISE EXCEPTION 'จำนวนคำตอบไม่ครบตามจำนวนข้อสอบ'; END IF;
 SELECT count(*) INTO v_keys FROM private.assessment_answer_keys WHERE lesson_id=p_lesson_id AND category=p_category;
 IF v_keys<>v_count THEN RAISE EXCEPTION 'เฉลยของแบบทดสอบยังไม่ครบ กรุณาติดต่อผู้ดูแลระบบ'; END IF;
 FOR v_i IN 0..v_count-1 LOOP
  v_question:=v_questions->v_i;
  IF jsonb_typeof(v_question->'choices') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ตัวเลือกข้อสอบไม่ถูกต้อง'; END IF;
  v_choices:=jsonb_array_length(v_question->'choices');
  IF coalesce(p_answers->>v_i,'') !~ '^(0|[1-9][0-9]*)$' THEN RAISE EXCEPTION 'คำตอบข้อที่ % ไม่ถูกต้อง',v_i+1; END IF;
  v_selected:=(p_answers->>v_i)::integer;
  IF v_selected<0 OR v_selected>=v_choices THEN RAISE EXCEPTION 'คำตอบข้อที่ % อยู่นอกช่วงตัวเลือก',v_i+1; END IF;
  SELECT answer_index,feedback,CASE WHEN question_hash=md5(v_question::text) THEN 1 ELSE 0 END
   INTO v_correct,v_feedback,v_hash_count
  FROM private.assessment_answer_keys WHERE lesson_id=p_lesson_id AND category=p_category AND question_index=v_i;
  IF NOT FOUND OR v_correct<0 OR v_correct>=v_choices OR v_hash_count<>1 THEN RAISE EXCEPTION 'เฉลยข้อที่ % ไม่ตรงกับเนื้อหาปัจจุบัน กรุณาให้ Admin ตรวจบทเรียน',v_i+1; END IF;
  IF v_selected=v_correct THEN v_score:=v_score+1; END IF;
  v_results:=v_results||jsonb_build_array(jsonb_build_object('question_index',v_i,'prompt',coalesce(v_question->>'prompt',''),
   'selected_index',v_selected,'correct_index',v_correct,'correct',v_selected=v_correct,'feedback',coalesce(v_feedback,'')));
 END LOOP;
 v_percent:=round((v_score::numeric/v_count::numeric)*100)::integer;
 v_name:=CASE p_category WHEN 'vocabulary' THEN 'ทดสอบคำศัพท์' WHEN 'sentences' THEN 'ทดสอบประโยค'
  WHEN 'listening' THEN 'ทดสอบการฟัง' WHEN 'conversation' THEN 'ทดสอบบทสนทนา' ELSE 'ทดสอบการอ่าน' END;
 v_key:='assessment-v1-'||gen_random_uuid()::text;
 INSERT INTO public.student_activity_records(user_id,lesson_id,activity_type,activity_key,activity_name,category,score,max_score,percent,status,details,occurred_at)
 VALUES(p_user_id,p_lesson_id,'assessment',v_key,v_name,p_category,v_score,v_count,v_percent,
  CASE WHEN v_percent>=50 THEN 'passed' ELSE 'needs_practice' END,
  jsonb_build_object('server_verified',true,'verified_by_database',true,'threshold_percent',50,'answer_results',v_results,'submitted_at',now()),now())
 RETURNING * INTO v_record;
 RETURN jsonb_build_object('success',true,'activity_id',v_record.id,'activity_key',v_record.activity_key,'category',p_category,
  'category_name',v_name,'score',v_score,'max_score',v_count,'percent',v_percent,'status',v_record.status,
  'passed',v_percent>=50,'answer_results',v_results,'occurred_at',v_record.occurred_at);
END;
$function$;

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

-- Previously verified attempts in the 50-79% range now satisfy the new passing rule.
-- Preserve raw score and answer details while recording the classification change.
UPDATE public.student_activity_records
SET status='passed',
    details=coalesce(details,'{}'::jsonb) || jsonb_build_object(
      'reclassified_from_threshold_percent',coalesce(nullif(details->>'threshold_percent','')::integer,80),
      'threshold_percent',50,
      'reclassified_under_threshold_percent',50,
      'reclassified_at',now()
    ),
    updated_at=now()
WHERE activity_type='assessment'
  AND status='needs_practice'
  AND percent>=50
  AND percent<80
  AND details @> '{"server_verified":true}'::jsonb;
