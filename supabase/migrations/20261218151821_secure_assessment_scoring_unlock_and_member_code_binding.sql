-- 20261218151821: secure assessment scoring, server-verified unlocks, and member-code assignment.
BEGIN;
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE TABLE IF NOT EXISTS private.assessment_answer_keys(
 lesson_id text NOT NULL REFERENCES public.course_lessons(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN('vocabulary','sentences','listening','conversation','reading')),
 question_index integer NOT NULL CHECK(question_index>=0),
 answer_index integer NOT NULL CHECK(answer_index>=0),
 feedback text NOT NULL DEFAULT '',
 PRIMARY KEY(lesson_id,category,question_index)
);
REVOKE ALL ON private.assessment_answer_keys FROM PUBLIC,anon,authenticated;
INSERT INTO private.assessment_answer_keys(lesson_id,category,question_index,answer_index,feedback)
SELECT l.id,c.key,q.ord::integer-1,(q.item->>'answer')::integer,coalesce(q.item->>'feedback','')
FROM public.course_lessons l
CROSS JOIN LATERAL jsonb_each(coalesce(l.content->'assessment'->'tests','{}'::jsonb)) c
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.value)='array' THEN c.value ELSE '[]'::jsonb END)
 WITH ORDINALITY q(item,ord)
WHERE jsonb_typeof(q.item)='object' AND q.item ? 'answer'
ON CONFLICT(lesson_id,category,question_index)
DO UPDATE SET answer_index=EXCLUDED.answer_index,feedback=EXCLUDED.feedback;
DO $$ DECLARE n integer; BEGIN
 SELECT count(*) INTO n FROM private.assessment_answer_keys;
 IF n<>415 THEN RAISE EXCEPTION 'Expected 415 assessment answer keys, found %',n; END IF;
END $$;

UPDATE public.course_lessons l
SET content=jsonb_set(l.content,'{assessment,tests}',(
 SELECT coalesce(jsonb_object_agg(c.key,(
  SELECT coalesce(jsonb_agg(q.item-'answer'-'feedback' ORDER BY q.ord),'[]'::jsonb)
  FROM jsonb_array_elements(c.value) WITH ORDINALITY q(item,ord)
 )),'{}'::jsonb)
 FROM jsonb_each(l.content->'assessment'->'tests') c WHERE jsonb_typeof(c.value)='array'
),false),version=l.version+1,updated_at=now()
WHERE jsonb_typeof(l.content->'assessment'->'tests')='object';

CREATE OR REPLACE FUNCTION private.submit_lesson_assessment(p_user_id uuid,p_lesson_id text,p_category text,p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE
 v_role text;v_lesson public.course_lessons%rowtype;v_prev text;v_questions jsonb;v_question jsonb;
 v_count integer;v_choices integer;v_selected integer;v_correct integer;v_score integer:=0;v_percent integer;
 v_i integer;v_keys integer;v_results jsonb:='[]'::jsonb;v_key text;v_name text;v_record public.student_activity_records%rowtype;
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
  IF v_prev IS NULL OR NOT EXISTS(SELECT 1 FROM public.student_activity_records a
   WHERE a.user_id=p_user_id AND a.lesson_id=v_prev AND a.activity_type='lesson_completion'
   AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb)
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
  SELECT answer_index INTO v_correct FROM private.assessment_answer_keys
   WHERE lesson_id=p_lesson_id AND category=p_category AND question_index=v_i;
  IF NOT FOUND OR v_correct<0 OR v_correct>=v_choices THEN RAISE EXCEPTION 'เฉลยข้อที่ % ไม่ถูกต้อง',v_i+1; END IF;
  IF v_selected=v_correct THEN v_score:=v_score+1; END IF;
  v_results:=v_results||jsonb_build_array(jsonb_build_object(
   'question_index',v_i,'prompt',coalesce(v_question->>'prompt',''),'selected_index',v_selected,
   'correct_index',v_correct,'correct',v_selected=v_correct,
   'feedback',(SELECT coalesce(k.feedback,'') FROM private.assessment_answer_keys k
    WHERE k.lesson_id=p_lesson_id AND k.category=p_category AND k.question_index=v_i)
  ));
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
 RETURN jsonb_build_object('success',true,'activity_id',v_record.id,'activity_key',v_record.activity_key,
  'category',p_category,'category_name',v_name,'score',v_score,'max_score',v_count,'percent',v_percent,
  'status',v_record.status,'passed',v_percent>=80,'answer_results',v_results,'occurred_at',v_record.occurred_at);
END $$;

CREATE OR REPLACE FUNCTION private.confirm_lesson_completion(p_user_id uuid,p_lesson_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_role text;v_lesson public.course_lessons%rowtype;v_prev text;
 v_required text[]:=ARRAY['vocabulary','sentences','listening','conversation','reading'];
 v_missing text[];v_record public.student_activity_records%rowtype;
BEGIN
 IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีของตนเอง'; END IF;
 SELECT role INTO v_role FROM public.profiles WHERE id=p_user_id;
 IF v_role IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'การยืนยันบทเรียนสำหรับบัญชีนักเรียนเท่านั้น'; END IF;
 IF NOT public.has_active_membership() THEN RAISE EXCEPTION 'สมาชิกหมดอายุหรือยังไม่ได้เปิดใช้งาน'; END IF;
 SELECT * INTO v_lesson FROM public.course_lessons WHERE id=p_lesson_id AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบบทเรียนที่เผยแพร่'; END IF;
 IF v_lesson.lesson_number>1 THEN
  SELECT id INTO v_prev FROM public.course_lessons WHERE lesson_number=v_lesson.lesson_number-1 AND status='published' LIMIT 1;
  IF v_prev IS NULL OR NOT EXISTS(SELECT 1 FROM public.student_activity_records a
   WHERE a.user_id=p_user_id AND a.lesson_id=v_prev AND a.activity_type='lesson_completion'
   AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb)
  THEN RETURN jsonb_build_object('success',false,'message','ยังไม่ได้ยืนยันบทเรียนก่อนหน้า'); END IF;
 END IF;
 SELECT array_agg(c.category ORDER BY c.category) INTO v_missing FROM unnest(v_required) c(category)
 WHERE NOT EXISTS(SELECT 1 FROM public.student_activity_records a
  WHERE a.user_id=p_user_id AND a.lesson_id=p_lesson_id AND a.activity_type='assessment'
   AND a.category=c.category AND a.status='passed' AND coalesce(a.percent,0)>=80
   AND a.details @> '{"server_verified":true}'::jsonb);
 IF coalesce(array_length(v_missing,1),0)>0 THEN
  RETURN jsonb_build_object('success',false,'message','ต้องผ่านแบบทดสอบทั้ง 5 หมวดด้วยคะแนนอย่างน้อย 80% ต่อหมวด','missing_categories',to_jsonb(v_missing));
 END IF;
 INSERT INTO public.student_activity_records(user_id,lesson_id,activity_type,activity_key,activity_name,category,status,details,occurred_at)
 VALUES(p_user_id,p_lesson_id,'lesson_completion','lesson-completion','ยืนยันเรียนบทนี้แล้ว','lesson_completion','confirmed',
  jsonb_build_object('server_verified',true,'verified_by_database',true,'threshold_percent',80,'required_categories',to_jsonb(v_required),'completed_at',now()),now())
 ON CONFLICT(user_id,lesson_id,activity_type,activity_key)
 DO UPDATE SET status='confirmed',details=EXCLUDED.details,occurred_at=EXCLUDED.occurred_at,updated_at=now()
 RETURNING * INTO v_record;
 RETURN jsonb_build_object('success',true,'activity_id',v_record.id,'lesson_id',p_lesson_id,
  'occurred_at',v_record.occurred_at,'required_categories',to_jsonb(v_required),'next_lesson_number',v_lesson.lesson_number+1);
END $$;

CREATE OR REPLACE FUNCTION private.record_practice_activity(
 p_user_id uuid,p_activity_type text,p_lesson_id text,p_activity_key text,p_activity_name text,p_category text,p_status text,p_details jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_role text;v_lesson public.course_lessons%rowtype;v_prev text;
 v_status text;v_category text;v_name text;v_details jsonb;v_row public.student_activity_records%rowtype;
BEGIN
 IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีของตนเอง'; END IF;
 SELECT role INTO v_role FROM public.profiles WHERE id=p_user_id;
 IF v_role IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'กิจกรรมนี้สำหรับบัญชีนักเรียนเท่านั้น'; END IF;
 IF NOT public.has_active_membership() THEN RAISE EXCEPTION 'สมาชิกหมดอายุหรือยังไม่ได้เปิดใช้งาน'; END IF;
 IF p_activity_type IS NULL OR p_activity_type NOT IN('game','speaking','listening','vocabulary_review') THEN RAISE EXCEPTION 'ไม่อนุญาตให้บันทึกกิจกรรมประเภทนี้'; END IF;
 IF nullif(btrim(p_lesson_id),'') IS NULL OR nullif(btrim(p_activity_key),'') IS NULL THEN RAISE EXCEPTION 'ข้อมูลกิจกรรมไม่ครบ'; END IF;
 IF length(p_activity_key)>160 OR length(coalesce(p_activity_name,''))>180 THEN RAISE EXCEPTION 'ข้อมูลกิจกรรมยาวเกินกำหนด'; END IF;
 SELECT * INTO v_lesson FROM public.course_lessons WHERE id=p_lesson_id AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'บทเรียนนี้ยังไม่เปิดให้ทำกิจกรรม'; END IF;
 IF v_lesson.lesson_number>1 THEN
  SELECT id INTO v_prev FROM public.course_lessons WHERE lesson_number=v_lesson.lesson_number-1 AND status='published' LIMIT 1;
  IF v_prev IS NULL OR NOT EXISTS(SELECT 1 FROM public.student_activity_records a
   WHERE a.user_id=p_user_id AND a.lesson_id=v_prev AND a.activity_type='lesson_completion'
   AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb)
  THEN RAISE EXCEPTION 'กรุณาปลดล็อกบทเรียนก่อนทำกิจกรรม'; END IF;
 END IF;
 v_category:=left(coalesce(nullif(btrim(p_category),''),p_activity_type),80);
 v_name:=coalesce(nullif(btrim(p_activity_name),''),'กิจกรรมฝึก');
 IF p_activity_type='game' THEN
  IF p_status IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION 'สถานะเกมไม่ถูกต้อง'; END IF;
  v_status:='completed';v_details:=jsonb_build_object('practice_only',true,'game_type',v_category);
 ELSIF p_activity_type='speaking' THEN
  IF p_status IS DISTINCT FROM 'practice_only' THEN RAISE EXCEPTION 'สถานะฝึกพูดไม่ถูกต้อง'; END IF;
  v_status:='practice_only';v_category:='speaking';v_name:='ฝึกพูดภาษาจีน';
  v_details:=jsonb_build_object('practice_only',true,'phrase',left(coalesce(p_details->>'phrase',''),240),
   'pinyin',left(coalesce(p_details->>'pinyin',''),240),'translation',left(coalesce(p_details->>'translation',''),240),
   'recognized_text',left(coalesce(p_details->>'recognized_text',''),500),'method',left(coalesce(p_details->>'method','browser-speech-recognition'),80));
 ELSIF p_activity_type='listening' THEN
  IF p_status IS DISTINCT FROM 'listened' THEN RAISE EXCEPTION 'สถานะการฟังไม่ถูกต้อง'; END IF;
  v_status:='listened';v_category:='example_audio';
  v_details:=jsonb_build_object('phrase',left(coalesce(p_details->>'phrase',''),240),
   'phrase_key',left(coalesce(p_details->>'phrase_key',''),160),'pinyin',left(coalesce(p_details->>'pinyin',''),240),
   'translation',left(coalesce(p_details->>'translation',''),240),'source','lesson-audio');
 ELSE
  IF p_status NOT IN('known','review') THEN RAISE EXCEPTION 'สถานะคำศัพท์ไม่ถูกต้อง'; END IF;
  v_status:=p_status;v_category:='vocabulary';v_name:=left(coalesce(nullif(p_details->>'word',''),v_name),160);
  v_details:=jsonb_build_object('word',v_name,'source','vocabulary-practice');
 END IF;
 INSERT INTO public.student_activity_records(user_id,lesson_id,activity_type,activity_key,activity_name,category,score,max_score,percent,status,details,occurred_at)
 VALUES(p_user_id,p_lesson_id,p_activity_type,btrim(p_activity_key),v_name,v_category,NULL,NULL,NULL,v_status,v_details,now())
 ON CONFLICT(user_id,lesson_id,activity_type,activity_key)
 DO UPDATE SET activity_name=EXCLUDED.activity_name,category=EXCLUDED.category,score=NULL,max_score=NULL,percent=NULL,
  status=EXCLUDED.status,details=EXCLUDED.details,occurred_at=now(),updated_at=now()
 RETURNING * INTO v_row;
 RETURN jsonb_build_object('success',true,'activity',to_jsonb(v_row));
END $$;

CREATE OR REPLACE FUNCTION private.get_course_lesson_catalog(p_actor_id uuid,p_target_user_id uuid DEFAULT NULL)
RETURNS TABLE(id text,lesson_number smallint,title_zh text,title_th text,title_en text,subtitle_pinyin text,description text,
 unit_number smallint,unit_title text,lesson_date date,video_id text,status text,version integer,is_locked boolean,lock_note text,
 published_at timestamptz,updated_at timestamptz,can_access boolean,access_reason text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_actor_role text;v_target_id uuid;v_target_role text;v_staff boolean;v_target_active boolean;
BEGIN
 IF p_actor_id IS NULL OR p_actor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ'; END IF;
 SELECT role INTO v_actor_role FROM public.profiles WHERE id=p_actor_id;
 IF v_actor_role IS NULL THEN RAISE EXCEPTION 'ไม่พบบัญชีผู้ใช้'; END IF;
 v_staff:=v_actor_role IN('admin','teacher');v_target_id:=coalesce(p_target_user_id,p_actor_id);
 IF NOT v_staff AND v_target_id<>p_actor_id THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ดูข้อมูลผู้เรียนอื่น'; END IF;
 SELECT role INTO v_target_role FROM public.profiles WHERE id=v_target_id;
 IF v_target_role IS NULL THEN RAISE EXCEPTION 'ไม่พบบัญชีผู้เรียนที่เลือก'; END IF;
 v_target_active:=v_target_role IN('admin','teacher') OR EXISTS(
  SELECT 1 FROM public.membership_subscriptions m WHERE m.user_id=v_target_id AND m.status='active' AND (m.expires_at IS NULL OR m.expires_at>now()));
 RETURN QUERY SELECT l.id,l.lesson_number,l.title_zh,l.title_th,l.title_en,l.subtitle_pinyin,l.description,l.unit_number,l.unit_title,
  l.lesson_date,l.video_id,l.status,l.version,l.is_locked,l.lock_note,l.published_at,l.updated_at,
  CASE WHEN v_staff THEN true ELSE (v_target_active AND l.status='published' AND
   (l.lesson_number=1 OR EXISTS(SELECT 1 FROM public.course_lessons prev JOIN public.student_activity_records a ON a.lesson_id=prev.id
    WHERE prev.lesson_number=l.lesson_number-1 AND prev.status='published' AND a.user_id=v_target_id
    AND a.activity_type='lesson_completion' AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb))) END,
  CASE WHEN v_staff THEN 'staff_preview' WHEN NOT v_target_active THEN 'membership_required'
   WHEN l.status<>'published' THEN 'not_published' WHEN l.lesson_number=1 THEN 'ready'
   WHEN EXISTS(SELECT 1 FROM public.course_lessons prev JOIN public.student_activity_records a ON a.lesson_id=prev.id
    WHERE prev.lesson_number=l.lesson_number-1 AND prev.status='published' AND a.user_id=v_target_id
    AND a.activity_type='lesson_completion' AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb)
   THEN 'ready' ELSE 'previous_lesson_not_confirmed' END
 FROM public.course_lessons l WHERE l.status='published' OR v_staff ORDER BY l.lesson_number;
END $$;

CREATE OR REPLACE FUNCTION public.submit_lesson_assessment(p_lesson_id text,p_category text,p_answers jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public,private,pg_temp
AS $$ SELECT private.submit_lesson_assessment((SELECT auth.uid()),p_lesson_id,p_category,p_answers); $$;
CREATE OR REPLACE FUNCTION public.confirm_lesson_completion(p_lesson_id text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public,private,pg_temp
AS $$ SELECT private.confirm_lesson_completion((SELECT auth.uid()),p_lesson_id); $$;
CREATE OR REPLACE FUNCTION public.record_practice_activity(p_activity_type text,p_lesson_id text,p_activity_key text,p_activity_name text,
 p_category text,p_status text,p_details jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public,private,pg_temp
AS $$ SELECT private.record_practice_activity((SELECT auth.uid()),p_activity_type,p_lesson_id,p_activity_key,p_activity_name,p_category,p_status,coalesce(p_details,'{}'::jsonb)); $$;
CREATE OR REPLACE FUNCTION public.get_course_lesson_catalog(p_target_user_id uuid DEFAULT NULL)
RETURNS TABLE(id text,lesson_number smallint,title_zh text,title_th text,title_en text,subtitle_pinyin text,description text,
 unit_number smallint,unit_title text,lesson_date date,video_id text,status text,version integer,is_locked boolean,lock_note text,
 published_at timestamptz,updated_at timestamptz,can_access boolean,access_reason text)
LANGUAGE sql SECURITY INVOKER SET search_path=public,private,pg_temp
AS $$ SELECT * FROM private.get_course_lesson_catalog((SELECT auth.uid()),p_target_user_id); $$;

REVOKE ALL ON FUNCTION private.submit_lesson_assessment(uuid,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION private.confirm_lesson_completion(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION private.record_practice_activity(uuid,text,text,text,text,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION private.get_course_lesson_catalog(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.submit_lesson_assessment(uuid,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION private.confirm_lesson_completion(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.record_practice_activity(uuid,text,text,text,text,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION private.get_course_lesson_catalog(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_lesson_assessment(text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.confirm_lesson_completion(text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.record_practice_activity(text,text,text,text,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.get_course_lesson_catalog(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_lesson_assessment(text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_lesson_completion(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_practice_activity(text,text,text,text,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_lesson_catalog(uuid) TO authenticated;

DROP POLICY IF EXISTS "Student activities: owner insert" ON public.student_activity_records;
DROP POLICY IF EXISTS "Student activities: owner update" ON public.student_activity_records;
DROP POLICY IF EXISTS "Student activities: owner and staff read" ON public.student_activity_records;
CREATE POLICY "Student activities: owner and staff read" ON public.student_activity_records FOR SELECT TO authenticated
 USING((SELECT auth.uid())=user_id OR (SELECT public.is_gmae_teacher()));
CREATE POLICY "Student activities: staff insert" ON public.student_activity_records FOR INSERT TO authenticated
 WITH CHECK((SELECT public.is_gmae_teacher()));
CREATE POLICY "Student activities: staff update" ON public.student_activity_records FOR UPDATE TO authenticated
 USING((SELECT public.is_gmae_teacher())) WITH CHECK((SELECT public.is_gmae_teacher()));
CREATE POLICY "Student activities: staff delete" ON public.student_activity_records FOR DELETE TO authenticated
 USING((SELECT public.is_gmae_teacher()));
DROP POLICY IF EXISTS "Progress: student inserts own" ON public.learning_progress;
DROP POLICY IF EXISTS "Progress: student updates own" ON public.learning_progress;
DROP POLICY IF EXISTS "Progress: student reads own or teacher reads all" ON public.learning_progress;
CREATE POLICY "Progress: owner and staff read" ON public.learning_progress FOR SELECT TO authenticated
 USING((SELECT auth.uid())=user_id OR (SELECT public.is_gmae_teacher()));
CREATE POLICY "Progress: staff insert" ON public.learning_progress FOR INSERT TO authenticated
 WITH CHECK((SELECT public.is_gmae_teacher()));
CREATE POLICY "Progress: staff update" ON public.learning_progress FOR UPDATE TO authenticated
 USING((SELECT public.is_gmae_teacher())) WITH CHECK((SELECT public.is_gmae_teacher()));
CREATE POLICY "Progress: staff delete" ON public.learning_progress FOR DELETE TO authenticated
 USING((SELECT public.is_gmae_teacher()));
DROP POLICY IF EXISTS "Course lessons: published students and all staff read" ON public.course_lessons;
CREATE POLICY "Course lessons: authorized content read" ON public.course_lessons FOR SELECT TO authenticated
 USING((SELECT public.is_gmae_teacher()) OR (status='published' AND (SELECT public.has_active_membership())
  AND (lesson_number=1 OR EXISTS(SELECT 1 FROM public.course_lessons prev JOIN public.student_activity_records a ON a.lesson_id=prev.id
   WHERE prev.lesson_number=course_lessons.lesson_number-1 AND prev.status='published' AND a.user_id=(SELECT auth.uid())
   AND a.activity_type='lesson_completion' AND a.status='confirmed' AND a.details @> '{"server_verified":true}'::jsonb))));

CREATE OR REPLACE FUNCTION public.membership_redeem_code(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions,pg_temp AS $$
DECLARE v_user uuid:=auth.uid();v_email text;v_role text;v_attempts integer;v_code public.membership_codes%rowtype;
 v_membership public.membership_subscriptions%rowtype;v_old_expiry timestamptz;v_start timestamptz;v_new_expiry timestamptz;v_had boolean:=false;
BEGIN
 IF v_user IS NULL THEN RETURN jsonb_build_object('success',false,'message','กรุณาเข้าสู่ระบบก่อนเปิดใช้งานสมาชิก'); END IF;
 SELECT role INTO v_role FROM public.profiles WHERE id=v_user;
 IF v_role IN('admin','teacher') THEN RETURN jsonb_build_object('success',true,'message','บัญชีผู้สอนมีสิทธิ์ใช้งานโดยไม่ต้องใช้รหัส'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text,0));
 SELECT count(*) INTO v_attempts FROM public.membership_redemption_attempts WHERE user_id=v_user AND success=false AND attempted_at>now()-interval '15 minutes';
 IF v_attempts>=5 THEN RETURN jsonb_build_object('success',false,'message','กรอกรหัสผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่'); END IF;
 SELECT lower(email) INTO v_email FROM auth.users WHERE id=v_user;
 IF p_code IS NULL OR btrim(p_code)!~'^[0-9]{4}$' THEN
  INSERT INTO public.membership_redemption_attempts(user_id,success) VALUES(v_user,false);
  RETURN jsonb_build_object('success',false,'message','รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้');
 END IF;
 SELECT * INTO v_code FROM public.membership_codes WHERE code=btrim(p_code) FOR UPDATE;
 IF NOT FOUND OR v_code.status<>'unused' OR (v_code.redeem_by IS NOT NULL AND v_code.redeem_by<=now())
  OR v_code.assigned_email IS NULL OR v_code.assigned_email<>v_email THEN
  INSERT INTO public.membership_redemption_attempts(user_id,success) VALUES(v_user,false);
  RETURN jsonb_build_object('success',false,'message','รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้ หรือรหัสนี้ยังไม่ได้ผูกอีเมล');
 END IF;
 SELECT * INTO v_membership FROM public.membership_subscriptions WHERE user_id=v_user FOR UPDATE;v_had:=FOUND;
 IF v_had AND v_membership.is_legacy AND v_membership.expires_at IS NULL AND v_membership.status='active' THEN
  INSERT INTO public.membership_redemption_attempts(user_id,success) VALUES(v_user,false);
  RETURN jsonb_build_object('success',false,'message','บัญชีนี้มีสิทธิ์สมาชิกเดิมอยู่แล้ว');
 END IF;
 IF v_had AND v_membership.status='active' AND v_membership.expires_at IS NOT NULL AND v_membership.expires_at>now()
 THEN v_start:=v_membership.starts_at;v_old_expiry:=v_membership.expires_at;
 ELSE v_start:=now();v_old_expiry:=now(); END IF;
 v_new_expiry:=v_old_expiry+make_interval(months=>v_code.duration_months);
 IF v_had THEN
  UPDATE public.membership_subscriptions SET status='active',starts_at=v_start,expires_at=v_new_expiry,
   plan_months=coalesce(plan_months,0)+v_code.duration_months,source_code_id=v_code.id,is_legacy=false,updated_at=now() WHERE user_id=v_user;
 ELSE
  INSERT INTO public.membership_subscriptions(user_id,status,starts_at,expires_at,plan_months,source_code_id,is_legacy,created_by)
  VALUES(v_user,'active',now(),v_new_expiry,v_code.duration_months,v_code.id,false,v_user);
 END IF;
 UPDATE public.membership_codes SET status='redeemed',redeemed_by=v_user,redeemed_at=now() WHERE id=v_code.id;
 INSERT INTO public.membership_events(user_id,actor_id,code_id,event_type,duration_months,previous_expires_at,new_expires_at,details)
 VALUES(v_user,v_user,v_code.id,CASE WHEN v_old_expiry>now() THEN 'renewed' ELSE 'activated' END,v_code.duration_months,
  CASE WHEN v_old_expiry>now() THEN v_old_expiry ELSE NULL END,v_new_expiry,jsonb_build_object('source','one_time_code','assigned_email',v_code.assigned_email));
 INSERT INTO public.membership_redemption_attempts(user_id,success) VALUES(v_user,true);
 RETURN jsonb_build_object('success',true,'message','เปิดใช้งานสมาชิกสำเร็จ','starts_at',v_start,'expires_at',v_new_expiry,'duration_months',v_code.duration_months);
END $$;

CREATE OR REPLACE FUNCTION private.membership_admin_assign_code(p_actor_id uuid,p_code_id uuid,p_assigned_email text,p_redeem_by timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_email text:=lower(btrim(coalesce(p_assigned_email,'')));v_code public.membership_codes%rowtype;
BEGIN
 IF auth.uid() IS NULL OR p_actor_id IS DISTINCT FROM auth.uid() OR NOT public.is_gmae_admin() THEN RAISE EXCEPTION 'เฉพาะ Admin เท่านั้นที่ผูกอีเมลรหัสสมาชิกได้'; END IF;
 IF v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN RAISE EXCEPTION 'รูปแบบอีเมลไม่ถูกต้อง'; END IF;
 IF p_redeem_by IS NOT NULL AND p_redeem_by<=now() THEN RAISE EXCEPTION 'วันหมดอายุรหัสต้องอยู่ในอนาคต'; END IF;
 UPDATE public.membership_codes SET assigned_email=v_email,redeem_by=p_redeem_by WHERE id=p_code_id AND status='unused' RETURNING * INTO v_code;
 IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'message','ไม่พบรหัสที่พร้อมใช้งาน หรือรหัสถูกใช้/ยกเลิกแล้ว'); END IF;
 RETURN jsonb_build_object('success',true,'message','ผูกอีเมลกับรหัสเรียบร้อย','code_id',v_code.id,'assigned_email',v_code.assigned_email,'redeem_by',v_code.redeem_by);
END $$;
CREATE OR REPLACE FUNCTION public.membership_admin_assign_code(p_code_id uuid,p_assigned_email text,p_redeem_by timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public,private,pg_temp
AS $$ SELECT private.membership_admin_assign_code((SELECT auth.uid()),p_code_id,p_assigned_email,p_redeem_by); $$;
REVOKE ALL ON FUNCTION private.membership_admin_assign_code(uuid,uuid,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.membership_admin_assign_code(uuid,uuid,text,timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.membership_admin_assign_code(uuid,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.membership_admin_assign_code(uuid,text,timestamptz) TO authenticated;
COMMIT;
