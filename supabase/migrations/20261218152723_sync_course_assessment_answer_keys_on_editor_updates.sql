ALTER TABLE private.assessment_answer_keys ADD COLUMN IF NOT EXISTS question_hash text;
UPDATE private.assessment_answer_keys k
SET question_hash=md5((q.item)::text)
FROM public.course_lessons l
CROSS JOIN LATERAL jsonb_each(coalesce(l.content->'assessment'->'tests','{}'::jsonb)) c
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.value)='array' THEN c.value ELSE '[]'::jsonb END)
 WITH ORDINALITY q(item,ord)
WHERE k.lesson_id=l.id AND k.category=c.key AND k.question_index=q.ord::integer-1;

CREATE OR REPLACE FUNCTION private.sync_course_lesson_assessment_keys()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
DECLARE v_tests jsonb;v_clean_tests jsonb;v_total integer;v_answered integer;v_key_count integer;
BEGIN
 IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
 v_tests:=NEW.content->'assessment'->'tests';
 IF jsonb_typeof(v_tests)<>'object' THEN
  DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id;RETURN NEW;
 END IF;
 SELECT count(*),count(*) FILTER(WHERE q.item ? 'answer') INTO v_total,v_answered
 FROM jsonb_each(v_tests) c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.value)='array' THEN c.value ELSE '[]'::jsonb END) q(item);
 IF v_total=0 THEN DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id;RETURN NEW; END IF;
 IF v_answered>0 AND v_answered<>v_total THEN RAISE EXCEPTION 'ทุกข้อสอบต้องมีเฉลย answer ก่อนบันทึกบทเรียน'; END IF;
 IF v_answered=v_total THEN
  IF EXISTS(SELECT 1 FROM jsonb_each(v_tests) c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.value)='array' THEN c.value ELSE '[]'::jsonb END) q(item)
   WHERE jsonb_typeof(q.item->'choices')<>'array' OR coalesce(q.item->>'answer','') !~ '^(0|[1-9][0-9]*)$'
    OR (q.item->>'answer')::integer<0 OR (q.item->>'answer')::integer>=jsonb_array_length(q.item->'choices')) THEN
   RAISE EXCEPTION 'เฉลย answer ต้องเป็นหมายเลขตัวเลือกที่มีอยู่จริง';
  END IF;
  DELETE FROM private.assessment_answer_keys WHERE lesson_id=NEW.id;
  INSERT INTO private.assessment_answer_keys(lesson_id,category,question_index,answer_index,feedback,question_hash)
  SELECT NEW.id,c.key,q.ord::integer-1,(q.item->>'answer')::integer,coalesce(q.item->>'feedback',''),md5((q.item-'answer'-'feedback')::text)
  FROM jsonb_each(v_tests) c CROSS JOIN LATERAL jsonb_array_elements(c.value) WITH ORDINALITY q(item,ord);
 ELSE
  SELECT count(*) INTO v_key_count
  FROM jsonb_each(v_tests) c CROSS JOIN LATERAL jsonb_array_elements(c.value) WITH ORDINALITY q(item,ord)
  JOIN private.assessment_answer_keys k ON k.lesson_id=NEW.id AND k.category=c.key
    AND k.question_index=q.ord::integer-1 AND k.question_hash=md5((q.item-'answer'-'feedback')::text);
  IF v_key_count<>v_total THEN RAISE EXCEPTION 'เมื่อแก้ไขข้อสอบ ต้องส่ง answer ของทุกข้อเพื่อปรับปรุงเฉลยส่วนตัว'; END IF;
 END IF;
 SELECT coalesce(jsonb_object_agg(c.key,(SELECT coalesce(jsonb_agg(q.item-'answer'-'feedback' ORDER BY q.ord),'[]'::jsonb)
  FROM jsonb_array_elements(c.value) WITH ORDINALITY q(item,ord))),'{}'::jsonb)
 INTO v_clean_tests FROM jsonb_each(v_tests) c;
 IF v_clean_tests IS DISTINCT FROM v_tests THEN
  UPDATE public.course_lessons SET content=jsonb_set(NEW.content,'{assessment,tests}',v_clean_tests,false),updated_at=now() WHERE id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sync_course_lesson_assessment_keys() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sync_course_lesson_assessment_keys ON public.course_lessons;
CREATE TRIGGER sync_course_lesson_assessment_keys AFTER INSERT OR UPDATE OF content
ON public.course_lessons FOR EACH ROW EXECUTE FUNCTION private.sync_course_lesson_assessment_keys();
