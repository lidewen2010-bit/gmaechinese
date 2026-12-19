CREATE OR REPLACE FUNCTION private.validate_published_lesson_content()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
DECLARE
 v_items jsonb;
 v_item jsonb;
 v_hanzi text;
 v_pinyin text;
 v_thai text;
 v_count integer;
 v_category text;
 v_tests jsonb;
BEGIN
 IF NEW.status IS DISTINCT FROM 'published' THEN RETURN NEW; END IF;

 v_items:=NEW.content->'learning'->'words';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีคำศัพท์อย่างน้อย 1 รายการ';
 END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(v_items) LOOP
  v_hanzi:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>0 ELSE v_item->>'h' END;
  v_pinyin:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>1 ELSE v_item->>'p' END;
  v_thai:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>2 ELSE v_item->>'m' END;
  IF nullif(trim(v_hanzi),'') IS NULL OR nullif(trim(v_pinyin),'') IS NULL OR nullif(trim(v_thai),'') IS NULL THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: คำศัพท์ทุกคำต้องมีอักษรจีน พินอิน และคำแปลไทย';
  END IF;
 END LOOP;

 v_items:=NEW.content->'learning'->'sentences';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีประโยคตัวอย่างอย่างน้อย 1 ประโยค';
 END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(v_items) LOOP
  v_hanzi:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>0 ELSE v_item->>'h' END;
  v_pinyin:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>1 ELSE v_item->>'p' END;
  v_thai:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>2 ELSE v_item->>'m' END;
  IF nullif(trim(v_hanzi),'') IS NULL OR nullif(trim(v_pinyin),'') IS NULL OR nullif(trim(v_thai),'') IS NULL THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: ประโยคทุกประโยคต้องมีอักษรจีน พินอิน และคำแปลไทย';
  END IF;
 END LOOP;

 v_items:=NEW.content->'learning'->'dialogues';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีบทสนทนาอย่างน้อย 1 บรรทัด';
 END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(v_items) LOOP
  v_hanzi:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>0 ELSE v_item->>'h' END;
  v_pinyin:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>1 ELSE v_item->>'p' END;
  v_thai:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>2 ELSE v_item->>'m' END;
  IF nullif(trim(v_hanzi),'') IS NULL OR nullif(trim(v_pinyin),'') IS NULL OR nullif(trim(v_thai),'') IS NULL THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: บทสนทนาทุกบรรทัดต้องมีผู้พูด/อักษรจีน พินอิน และคำแปลไทย';
  END IF;
 END LOOP;

 v_items:=NEW.content->'speaking'->'phrases';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีประโยคฝึกพูดอย่างน้อย 1 ประโยค';
 END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(v_items) LOOP
  v_hanzi:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>0 ELSE v_item->>'h' END;
  v_pinyin:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>1 ELSE v_item->>'p' END;
  v_thai:=CASE WHEN jsonb_typeof(v_item)='array' THEN v_item->>2 ELSE v_item->>'m' END;
  IF nullif(trim(v_hanzi),'') IS NULL OR nullif(trim(v_pinyin),'') IS NULL OR nullif(trim(v_thai),'') IS NULL THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: ประโยคฝึกพูดทุกประโยคต้องมีอักษรจีน พินอิน และคำแปลไทย';
  END IF;
 END LOOP;

 v_items:=NEW.content->'game'->'vocab';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีเกมคำศัพท์';
 END IF;
 v_items:=NEW.content->'game'->'fill';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีเกมเติมคำ';
 END IF;
 v_items:=NEW.content->'review'->'words';
 IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
  RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีรายการทบทวนคำศัพท์';
 END IF;

 v_tests:=NEW.content->'assessment'->'tests';
 FOREACH v_category IN ARRAY ARRAY['vocabulary','sentences','listening','conversation','reading'] LOOP
  v_items:=v_tests->v_category;
  IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items)<1 THEN
   RAISE EXCEPTION 'เผยแพร่ไม่ได้: ต้องมีแบบทดสอบหมวด %',v_category;
  END IF;
 END LOOP;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.validate_published_lesson_content() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS validate_published_lesson_content ON public.course_lessons;
CREATE TRIGGER validate_published_lesson_content
BEFORE INSERT OR UPDATE OF content,status ON public.course_lessons
FOR EACH ROW EXECUTE FUNCTION private.validate_published_lesson_content();
