-- Require every published lesson to contain all five categories with matching private answer keys.
CREATE OR REPLACE FUNCTION private.validate_course_lesson_assessment_ready()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
DECLARE
 v_content jsonb;
 v_category text;
 v_questions jsonb;
 v_question_count integer;
 v_key_count integer;
BEGIN
 IF NEW.status<>'published' THEN RETURN NEW; END IF;
 SELECT content INTO v_content FROM public.course_lessons WHERE id=NEW.id;
 IF v_content IS NULL THEN v_content:=NEW.content; END IF;
 FOREACH v_category IN ARRAY ARRAY['vocabulary','sentences','listening','conversation','reading'] LOOP
  v_questions:=v_content->'assessment'->'tests'->v_category;
  IF jsonb_typeof(v_questions)<>'array' OR jsonb_array_length(v_questions)<1 THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: บทเรียนต้องมีแบบทดสอบหมวด % อย่างน้อย 1 ข้อ',v_category;
  END IF;
  v_question_count:=jsonb_array_length(v_questions);
  SELECT count(*) INTO v_key_count
  FROM jsonb_array_elements(v_questions) WITH ORDINALITY q(item,ord)
  JOIN private.assessment_answer_keys k
    ON k.lesson_id=NEW.id AND k.category=v_category
   AND k.question_index=q.ord::integer-1
   AND k.question_hash=md5((q.item)::text)
   AND k.answer_index>=0
   AND jsonb_typeof(q.item->'choices')='array'
   AND k.answer_index<jsonb_array_length(q.item->'choices');
  IF v_key_count<>v_question_count THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: เฉลยหมวด % ไม่ครบหรือไม่ตรงกับคำถาม',v_category;
  END IF;
 END LOOP;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.validate_course_lesson_assessment_ready() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS z_validate_course_lesson_assessment_ready ON public.course_lessons;
CREATE TRIGGER z_validate_course_lesson_assessment_ready
AFTER INSERT OR UPDATE OF content,status ON public.course_lessons
FOR EACH ROW EXECUTE FUNCTION private.validate_course_lesson_assessment_ready();
