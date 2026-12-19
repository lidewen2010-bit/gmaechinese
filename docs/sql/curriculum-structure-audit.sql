-- Read-only curriculum structure audit. Run in Supabase SQL Editor.
-- Supports both legacy tuple records [Hanzi, Pinyin, Thai] and object records {h,p,m}.
WITH lesson_data AS (
 SELECT l.id,l.lesson_number,l.title_th,l.title_zh,l.status,l.content,
  CASE WHEN jsonb_typeof(l.content->'learning'->'words')='array' THEN l.content->'learning'->'words' ELSE '[]'::jsonb END words,
  CASE WHEN jsonb_typeof(l.content->'learning'->'sentences')='array' THEN l.content->'learning'->'sentences' ELSE '[]'::jsonb END sentences,
  CASE WHEN jsonb_typeof(l.content->'learning'->'dialogues')='array' THEN l.content->'learning'->'dialogues' ELSE '[]'::jsonb END dialogues,
  CASE WHEN jsonb_typeof(l.content->'assessment'->'tests')='object' THEN l.content->'assessment'->'tests' ELSE '{}'::jsonb END tests
 FROM public.course_lessons l
), counts AS (
 SELECT d.*,
  jsonb_array_length(words) vocab_count,
  (SELECT count(*) FROM jsonb_array_elements(words) w
   WHERE nullif(trim(CASE WHEN jsonb_typeof(w)='array' THEN w->>1 ELSE w->>'p' END),'') IS NOT NULL) vocab_pinyin_count,
  jsonb_array_length(sentences) sentence_count,
  (SELECT count(*) FROM jsonb_array_elements(sentences) s
   WHERE nullif(trim(CASE WHEN jsonb_typeof(s)='array' THEN s->>1 ELSE s->>'p' END),'') IS NOT NULL) sentence_pinyin_count,
  jsonb_array_length(dialogues) dialogue_count,
  (SELECT count(*) FROM jsonb_array_elements(dialogues) d2
   WHERE nullif(trim(CASE WHEN jsonb_typeof(d2)='array' THEN d2->>1 ELSE d2->>'p' END),'') IS NOT NULL) dialogue_pinyin_count,
  jsonb_array_length(CASE WHEN jsonb_typeof(content->'speaking'->'phrases')='array' THEN content->'speaking'->'phrases' ELSE '[]'::jsonb END) speaking_count,
  jsonb_array_length(CASE WHEN jsonb_typeof(content->'game'->'vocab')='array' THEN content->'game'->'vocab' ELSE '[]'::jsonb END) game_vocab_count,
  jsonb_array_length(CASE WHEN jsonb_typeof(content->'game'->'fill')='array' THEN content->'game'->'fill' ELSE '[]'::jsonb END) game_fill_count,
  jsonb_array_length(CASE WHEN jsonb_typeof(content->'review'->'words')='array' THEN content->'review'->'words' ELSE '[]'::jsonb END) review_count,
  (SELECT count(*) FROM jsonb_each(tests)) assessment_category_count,
  (SELECT count(*) FROM jsonb_each(tests) t WHERE jsonb_typeof(t.value)='array' AND jsonb_array_length(t.value)>0) nonempty_assessment_categories,
  (SELECT count(*) FROM jsonb_each(tests) t CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(t.value)='array' THEN t.value ELSE '[]'::jsonb END) q WHERE q ? 'answer') exposed_answer_fields
 FROM lesson_data d
)
SELECT lesson_number,id,title_th,title_zh,status,
 vocab_count,vocab_pinyin_count,sentence_count,sentence_pinyin_count,dialogue_count,dialogue_pinyin_count,
 speaking_count,game_vocab_count,game_fill_count,review_count,assessment_category_count,nonempty_assessment_categories,exposed_answer_fields,
 (vocab_count>0 AND vocab_count=vocab_pinyin_count
  AND sentence_count>0 AND sentence_count=sentence_pinyin_count
  AND dialogue_count>0 AND dialogue_count=dialogue_pinyin_count
  AND speaking_count>0 AND game_vocab_count>0 AND game_fill_count>0 AND review_count>0
  AND assessment_category_count=5 AND nonempty_assessment_categories=5 AND exposed_answer_fields=0) AS structural_gate_pass
FROM counts ORDER BY lesson_number;
