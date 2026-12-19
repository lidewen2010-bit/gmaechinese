-- Persist practice-game scores so the learning-game overview can calculate progress.
-- Game scores remain practice-only; official lesson assessments and unlock checks are unchanged.

CREATE OR REPLACE FUNCTION private.record_practice_activity(p_user_id uuid, p_activity_type text, p_lesson_id text, p_activity_key text, p_activity_name text, p_category text, p_status text, p_details jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
  v_role text;
  v_lesson public.course_lessons%rowtype;
  v_previous_id text;
  v_status text;
  v_category text;
  v_name text;
  v_key text;
  v_details jsonb;
  v_game_score numeric;
  v_game_max_score numeric;
  v_game_percent numeric;
  v_row public.student_activity_records%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีของตนเอง';
  END IF;
  SELECT role INTO v_role FROM public.profiles WHERE id=p_user_id;
  IF v_role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'กิจกรรมนี้สำหรับบัญชีนักเรียนเท่านั้น';
  END IF;
  IF NOT public.has_active_membership() THEN
    RAISE EXCEPTION 'สมาชิกหมดอายุหรือยังไม่ได้เปิดใช้งาน';
  END IF;
  IF p_activity_type NOT IN ('game','speaking','listening','vocabulary_review') THEN
    RAISE EXCEPTION 'ไม่อนุญาตให้บันทึกกิจกรรมประเภทนี้';
  END IF;
  IF nullif(btrim(p_lesson_id),'') IS NULL OR nullif(btrim(p_activity_key),'') IS NULL THEN
    RAISE EXCEPTION 'ข้อมูลกิจกรรมไม่ครบ';
  END IF;
  IF length(p_activity_key)>160 OR length(coalesce(p_activity_name,''))>180 THEN
    RAISE EXCEPTION 'ข้อมูลกิจกรรมยาวเกินกำหนด';
  END IF;

  SELECT * INTO v_lesson FROM public.course_lessons
  WHERE id=p_lesson_id AND status='published';
  IF NOT FOUND THEN RAISE EXCEPTION 'บทเรียนนี้ยังไม่เปิดให้ทำกิจกรรม'; END IF;
  IF v_lesson.lesson_number>1 THEN
    SELECT id INTO v_previous_id FROM public.course_lessons
    WHERE lesson_number=v_lesson.lesson_number-1 AND status='published' LIMIT 1;
    IF v_previous_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.student_activity_records AS completion
      WHERE completion.user_id=p_user_id AND completion.lesson_id=v_previous_id
        AND completion.activity_type='lesson_completion' AND completion.status='confirmed'
        AND completion.details @> '{"server_verified":true}'::jsonb
    ) THEN
      RAISE EXCEPTION 'กรุณาปลดล็อกบทเรียนก่อนทำกิจกรรม';
    END IF;
  END IF;

  v_key:=btrim(p_activity_key);
  v_name:=coalesce(nullif(btrim(p_activity_name),''),'กิจกรรมฝึก');
  v_category:=left(coalesce(nullif(btrim(p_category),''),p_activity_type),80);

  IF p_activity_type='game' THEN
    IF p_status IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION 'สถานะเกมไม่ถูกต้อง'; END IF;
    IF v_category NOT IN ('flashcards','matching','fill','builder','writing') THEN
      RAISE EXCEPTION 'ประเภทเกมไม่ถูกต้อง';
    END IF;
    v_status:='completed';
    v_game_score:=NULL;v_game_max_score:=NULL;v_game_percent:=NULL;
    IF coalesce(p_details->>'game_score','')<>'' OR coalesce(p_details->>'game_max_score','')<>'' THEN
      IF coalesce(p_details->>'game_score','') !~ '^(0|[1-9][0-9]*)(\.[0-9]+)?
  ELSIF p_activity_type='speaking' THEN
    IF p_status IS DISTINCT FROM 'practice_only' THEN RAISE EXCEPTION 'สถานะฝึกพูดไม่ถูกต้อง'; END IF;
    v_status:='practice_only';v_category:='speaking';v_name:='ฝึกพูดภาษาจีน';
    v_details:=jsonb_build_object(
      'practice_only',true,
      'phrase',left(coalesce(p_details->>'phrase',''),240),
      'pinyin',left(coalesce(p_details->>'pinyin',''),240),
      'translation',left(coalesce(p_details->>'translation',''),240),
      'recognized_text',left(coalesce(p_details->>'recognized_text',''),500),
      'method',left(coalesce(p_details->>'method','browser-speech-recognition'),80)
    );
  ELSIF p_activity_type='listening' THEN
    IF p_status IS DISTINCT FROM 'listened' THEN RAISE EXCEPTION 'สถานะการฟังไม่ถูกต้อง'; END IF;
    v_status:='listened';v_category:='example_audio';
    v_details:=jsonb_build_object(
      'phrase',left(coalesce(p_details->>'phrase',''),240),
      'phrase_key',left(coalesce(p_details->>'phrase_key',''),160),
      'pinyin',left(coalesce(p_details->>'pinyin',''),240),
      'translation',left(coalesce(p_details->>'translation',''),240),
      'source','lesson-audio'
    );
  ELSE
    IF p_status NOT IN ('known','review') THEN RAISE EXCEPTION 'สถานะคำศัพท์ไม่ถูกต้อง'; END IF;
    v_status:=p_status;v_category:='vocabulary';
    v_name:=left(coalesce(nullif(p_details->>'word',''),v_name),160);
    v_details:=jsonb_build_object('word',v_name,'source','vocabulary-practice');
  END IF;

  INSERT INTO public.student_activity_records(
    user_id,lesson_id,activity_type,activity_key,activity_name,category,
    score,max_score,percent,status,details,occurred_at
  ) VALUES (
    p_user_id,p_lesson_id,p_activity_type,v_key,v_name,v_category,
    NULL,NULL,NULL,v_status,v_details,now()
  )
  ON CONFLICT(user_id,lesson_id,activity_type,activity_key)
  DO UPDATE SET activity_name=EXCLUDED.activity_name,
    category=EXCLUDED.category,score=NULL,max_score=NULL,percent=NULL,
    status=EXCLUDED.status,details=EXCLUDED.details,occurred_at=now(),updated_at=now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success',true,'activity',to_jsonb(v_row));
END;
$function$

         OR coalesce(p_details->>'game_max_score','') !~ '^(0|[1-9][0-9]*)(\.[0-9]+)?
  ELSIF p_activity_type='speaking' THEN
    IF p_status IS DISTINCT FROM 'practice_only' THEN RAISE EXCEPTION 'สถานะฝึกพูดไม่ถูกต้อง'; END IF;
    v_status:='practice_only';v_category:='speaking';v_name:='ฝึกพูดภาษาจีน';
    v_details:=jsonb_build_object(
      'practice_only',true,
      'phrase',left(coalesce(p_details->>'phrase',''),240),
      'pinyin',left(coalesce(p_details->>'pinyin',''),240),
      'translation',left(coalesce(p_details->>'translation',''),240),
      'recognized_text',left(coalesce(p_details->>'recognized_text',''),500),
      'method',left(coalesce(p_details->>'method','browser-speech-recognition'),80)
    );
  ELSIF p_activity_type='listening' THEN
    IF p_status IS DISTINCT FROM 'listened' THEN RAISE EXCEPTION 'สถานะการฟังไม่ถูกต้อง'; END IF;
    v_status:='listened';v_category:='example_audio';
    v_details:=jsonb_build_object(
      'phrase',left(coalesce(p_details->>'phrase',''),240),
      'phrase_key',left(coalesce(p_details->>'phrase_key',''),160),
      'pinyin',left(coalesce(p_details->>'pinyin',''),240),
      'translation',left(coalesce(p_details->>'translation',''),240),
      'source','lesson-audio'
    );
  ELSE
    IF p_status NOT IN ('known','review') THEN RAISE EXCEPTION 'สถานะคำศัพท์ไม่ถูกต้อง'; END IF;
    v_status:=p_status;v_category:='vocabulary';
    v_name:=left(coalesce(nullif(p_details->>'word',''),v_name),160);
    v_details:=jsonb_build_object('word',v_name,'source','vocabulary-practice');
  END IF;

  INSERT INTO public.student_activity_records(
    user_id,lesson_id,activity_type,activity_key,activity_name,category,
    score,max_score,percent,status,details,occurred_at
  ) VALUES (
    p_user_id,p_lesson_id,p_activity_type,v_key,v_name,v_category,
    NULL,NULL,NULL,v_status,v_details,now()
  )
  ON CONFLICT(user_id,lesson_id,activity_type,activity_key)
  DO UPDATE SET activity_name=EXCLUDED.activity_name,
    category=EXCLUDED.category,score=NULL,max_score=NULL,percent=NULL,
    status=EXCLUDED.status,details=EXCLUDED.details,occurred_at=now(),updated_at=now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success',true,'activity',to_jsonb(v_row));
END;
$function$
 THEN
        RAISE EXCEPTION 'คะแนนเกมไม่ถูกต้อง';
      END IF;
      v_game_score:=(p_details->>'game_score')::numeric;
      v_game_max_score:=(p_details->>'game_max_score')::numeric;
      IF v_game_max_score<=0 OR v_game_max_score>10000 OR v_game_score<0 OR v_game_score>v_game_max_score THEN
        RAISE EXCEPTION 'คะแนนเกมอยู่นอกช่วงที่อนุญาต';
      END IF;
      v_game_percent:=round((v_game_score/v_game_max_score)*100,2);
    END IF;
    v_details:=jsonb_build_object('practice_only',true,'game_type',v_category);
    IF v_game_score IS NOT NULL THEN
      v_details:=v_details||jsonb_build_object(
        'game_score',v_game_score,
        'game_max_score',v_game_max_score,
        'game_percent',v_game_percent
      );
    END IF;
  ELSIF p_activity_type='speaking' THEN
    IF p_status IS DISTINCT FROM 'practice_only' THEN RAISE EXCEPTION 'สถานะฝึกพูดไม่ถูกต้อง'; END IF;
    v_status:='practice_only';v_category:='speaking';v_name:='ฝึกพูดภาษาจีน';
    v_details:=jsonb_build_object(
      'practice_only',true,
      'phrase',left(coalesce(p_details->>'phrase',''),240),
      'pinyin',left(coalesce(p_details->>'pinyin',''),240),
      'translation',left(coalesce(p_details->>'translation',''),240),
      'recognized_text',left(coalesce(p_details->>'recognized_text',''),500),
      'method',left(coalesce(p_details->>'method','browser-speech-recognition'),80)
    );
  ELSIF p_activity_type='listening' THEN
    IF p_status IS DISTINCT FROM 'listened' THEN RAISE EXCEPTION 'สถานะการฟังไม่ถูกต้อง'; END IF;
    v_status:='listened';v_category:='example_audio';
    v_details:=jsonb_build_object(
      'phrase',left(coalesce(p_details->>'phrase',''),240),
      'phrase_key',left(coalesce(p_details->>'phrase_key',''),160),
      'pinyin',left(coalesce(p_details->>'pinyin',''),240),
      'translation',left(coalesce(p_details->>'translation',''),240),
      'source','lesson-audio'
    );
  ELSE
    IF p_status NOT IN ('known','review') THEN RAISE EXCEPTION 'สถานะคำศัพท์ไม่ถูกต้อง'; END IF;
    v_status:=p_status;v_category:='vocabulary';
    v_name:=left(coalesce(nullif(p_details->>'word',''),v_name),160);
    v_details:=jsonb_build_object('word',v_name,'source','vocabulary-practice');
  END IF;

  INSERT INTO public.student_activity_records(
    user_id,lesson_id,activity_type,activity_key,activity_name,category,
    score,max_score,percent,status,details,occurred_at
  ) VALUES (
    p_user_id,p_lesson_id,p_activity_type,v_key,v_name,v_category,
    NULL,NULL,NULL,v_status,v_details,now()
  )
  ON CONFLICT(user_id,lesson_id,activity_type,activity_key)
  DO UPDATE SET activity_name=EXCLUDED.activity_name,
    category=EXCLUDED.category,score=NULL,max_score=NULL,percent=NULL,
    status=EXCLUDED.status,details=EXCLUDED.details,occurred_at=now(),updated_at=now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success',true,'activity',to_jsonb(v_row));
END;
$function$

