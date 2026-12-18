CREATE OR REPLACE FUNCTION private.sync_course_lesson_assessment_keys()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
DECLARE v_tests jsonb;v_clean_tests jsonb;v_category record;v_total integer;v_answered integer;v_key_count integer;
BEGIN
 IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
 v_tests:=NEW.content->'assessment'->'tests';
 IF jsonb_typeof(v_tests)<>'object' THEN DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id;RETURN NEW; END IF;
 FOR v_category IN SELECT key,value FROM jsonb_each(v_tests) LOOP
  IF jsonb_typeof(v_category.value)<>'array' THEN RAISE EXCEPTION 'โครงสร้างแบบทดสอบหมวด % ต้องเป็นรายการคำถาม',v_category.key; END IF;
  SELECT count(*),count(*) FILTER(WHERE q.item ? 'answer') INTO v_total,v_answered
  FROM jsonb_array_elements(v_category.value) q(item);
  IF v_total=0 THEN
   DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id AND category=v_category.key;
  ELSIF v_answered>0 THEN
   IF v_answered<>v_total THEN RAISE EXCEPTION 'ทุกข้อในหมวด % ต้องมีเฉลย answer ก่อนบันทึกบทเรียน',v_category.key; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_category.value) q(item)
     WHERE jsonb_typeof(q.item->'choices')<>'array' OR coalesce(q.item->>'answer','') !~ '^(0|[1-9][0-9]*)$'
      OR (q.item->>'answer')::integer<0 OR (q.item->>'answer')::integer>=jsonb_array_length(q.item->'choices')) THEN
    RAISE EXCEPTION 'เฉลยในหมวด % ต้องเป็นหมายเลขตัวเลือกที่มีอยู่จริง',v_category.key;
   END IF;
   DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id AND category=v_category.key;
   INSERT INTO private.assessment_answer_keys(lesson_id,category,question_index,answer_index,feedback,question_hash)
   SELECT NEW.id,v_category.key,q.ord::integer-1,(q.item->>'answer')::integer,coalesce(q.item->>'feedback',''),md5((q.item-'answer'-'feedback')::text)
   FROM jsonb_array_elements(v_category.value) WITH ORDINALITY q(item,ord);
  ELSE
   SELECT count(*) INTO v_key_count
   FROM jsonb_array_elements(v_category.value) WITH ORDINALITY q(item,ord)
   JOIN private.assessment_answer_keys k ON k.lesson_id=NEW.id AND k.category=v_category.key
    AND k.question_index=q.ord::integer-1 AND k.question_hash=md5((q.item-'answer'-'feedback')::text);
   IF v_key_count<>v_total THEN RAISE EXCEPTION 'หมวด % มีการเปลี่ยนคำถาม ต้องส่ง answer ของทุกข้อในหมวดนี้เพื่ออัปเดตเฉลยส่วนตัว',v_category.key; END IF;
  END IF;
 END LOOP;
 DELETE FROM private.assessment_answer_keys k WHERE k.lesson_id=NEW.id
  AND NOT EXISTS(SELECT 1 FROM jsonb_each(v_tests) c WHERE c.key=k.category);
 SELECT coalesce(jsonb_object_agg(c.key,(SELECT coalesce(jsonb_agg(q.item-'answer'-'feedback' ORDER BY q.ord),'[]'::jsonb)
  FROM jsonb_array_elements(c.value) WITH ORDINALITY q(item,ord))),'{}'::jsonb)
 INTO v_clean_tests FROM jsonb_each(v_tests) c;
 IF v_clean_tests IS DISTINCT FROM v_tests THEN
  UPDATE public.course_lessons SET content=jsonb_set(NEW.content,'{assessment,tests}',v_clean_tests,false),updated_at=now() WHERE id=NEW.id;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION private.submit_lesson_assessment(p_user_id uuid,p_lesson_id text,p_category text,p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth
AS $$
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
 IF jsonb_typeof(p_answers)<>'array' THEN RAISE EXCEPTION 'รูปแบบคำตอบไม่ถูกต้อง'; END IF;
 SELECT * INTO v_lesson FROM public.course_lessons WHERE id=p_lesson_id AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบบทเรียนที่เผยแพร่'; END IF;
 IF v_lesson.lesson_number>1 THEN
  SELECT id INTO v_prev FROM public.course_lessons WHERE lesson_number=v_lesson.lesson_number-1 AND status='published' LIMIT 1;
  IF v_prev IS NULL OR NOT EXISTS(SELECT 1 FROM public.student_activity_records a WHERE a.user_id=p_user_id AND a.lesson_id=v_prev
   AND a.activity_type='lesson_completion' AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb)
  THEN RAISE EXCEPTION 'กรุณาผ่านและยืนยันบทก่อนหน้าก่อนทำแบบทดสอบบทนี้'; END IF;
 END IF;
 v_questions:=v_lesson.content->'assessment'->'tests'->p_category;
 IF jsonb_typeof(v_questions)<>'array' THEN RAISE EXCEPTION 'บทเรียนนี้ยังไม่มีแบบทดสอบหมวดดังกล่าว'; END IF;
 v_count:=jsonb_array_length(v_questions);
 IF v_count<1 OR jsonb_array_length(p_answers)<>v_count THEN RAISE EXCEPTION 'จำนวนคำตอบไม่ครบตามจำนวนข้อสอบ'; END IF;
 SELECT count(*) INTO v_keys FROM private.assessment_answer_keys WHERE lesson_id=p_lesson_id AND category=p_category;
 IF v_keys<>v_count THEN RAISE EXCEPTION 'เฉลยของแบบทดสอบยังไม่ครบ กรุณาติดต่อผู้ดูแลระบบ'; END IF;
 FOR v_i IN 0..v_count-1 LOOP
  v_question:=v_questions->v_i;
  IF jsonb_typeof(v_question->'choices')<>'array' THEN RAISE EXCEPTION 'ตัวเลือกข้อสอบไม่ถูกต้อง'; END IF;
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
  CASE WHEN v_percent>=80 THEN 'passed' ELSE 'needs_practice' END,
  jsonb_build_object('server_verified',true,'verified_by_database',true,'threshold_percent',80,'answer_results',v_results,'submitted_at',now()),now())
 RETURNING * INTO v_record;
 RETURN jsonb_build_object('success',true,'activity_id',v_record.id,'activity_key',v_record.activity_key,'category',p_category,
  'category_name',v_name,'score',v_score,'max_score',v_count,'percent',v_percent,'status',v_record.status,
  'passed',v_percent>=80,'answer_results',v_results,'occurred_at',v_record.occurred_at);
END $$;
