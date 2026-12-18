ALTER TABLE private.assessment_answer_keys
 DROP CONSTRAINT IF EXISTS assessment_answer_keys_lesson_id_fkey;
ALTER TABLE private.assessment_answer_keys
 ADD CONSTRAINT assessment_answer_keys_lesson_id_fkey
 FOREIGN KEY(lesson_id) REFERENCES public.course_lessons(id)
 ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED;

DROP TRIGGER IF EXISTS sync_course_lesson_assessment_keys ON public.course_lessons;
DROP TRIGGER IF EXISTS z_validate_course_lesson_assessment_ready ON public.course_lessons;

CREATE OR REPLACE FUNCTION private.sync_course_lesson_assessment_keys()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
DECLARE
 v_tests jsonb;v_clean_tests jsonb;v_category record;v_total integer;v_answered integer;v_key_count integer;
 v_required text[]:=ARRAY['vocabulary','sentences','listening','conversation','reading'];
 v_required_category text;v_required_questions jsonb;
BEGIN
 v_tests:=NEW.content->'assessment'->'tests';
 IF jsonb_typeof(v_tests)<>'object' THEN
  DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id;
  IF NEW.status='published' THEN RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีแบบทดสอบครบทั้ง 5 หมวด'; END IF;
  RETURN NEW;
 END IF;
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
 IF NEW.status='published' THEN
  FOREACH v_required_category IN ARRAY v_required LOOP
   v_required_questions:=v_tests->v_required_category;
   IF jsonb_typeof(v_required_questions)<>'array' OR jsonb_array_length(v_required_questions)<1 THEN
    RAISE EXCEPTION 'เผยแพร่ไม่ได้: บทเรียนต้องมีแบบทดสอบหมวด % อย่างน้อย 1 ข้อ',v_required_category;
   END IF;
   v_total:=jsonb_array_length(v_required_questions);
   SELECT count(*) INTO v_key_count
   FROM jsonb_array_elements(v_required_questions) WITH ORDINALITY q(item,ord)
   JOIN private.assessment_answer_keys k ON k.lesson_id=NEW.id AND k.category=v_required_category
    AND k.question_index=q.ord::integer-1 AND k.question_hash=md5((q.item-'answer'-'feedback')::text)
    AND k.answer_index>=0 AND jsonb_typeof(q.item->'choices')='array'
    AND k.answer_index<jsonb_array_length(q.item->'choices');
   IF v_key_count<>v_total THEN RAISE EXCEPTION 'เผยแพร่ไม่ได้: เฉลยหมวด % ไม่ครบหรือไม่ตรงกับคำถาม',v_required_category; END IF;
  END LOOP;
 END IF;
 SELECT coalesce(jsonb_object_agg(c.key,(SELECT coalesce(jsonb_agg(q.item-'answer'-'feedback' ORDER BY q.ord),'[]'::jsonb)
  FROM jsonb_array_elements(c.value) WITH ORDINALITY q(item,ord))),'{}'::jsonb)
 INTO v_clean_tests FROM jsonb_each(v_tests) c;
 NEW.content:=jsonb_set(NEW.content,'{assessment,tests}',v_clean_tests,false);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sync_course_lesson_assessment_keys() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_course_lesson_assessment_keys
BEFORE INSERT OR UPDATE OF content,status ON public.course_lessons
FOR EACH ROW EXECUTE FUNCTION private.sync_course_lesson_assessment_keys();
