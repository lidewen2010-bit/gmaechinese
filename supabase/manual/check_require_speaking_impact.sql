-- READ ONLY. Run before applying 20261225120000. Returns counts only, no names or emails.
WITH fn AS (
  SELECT pg_get_functiondef(p.oid) AS def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='private' AND p.proname='confirm_lesson_completion'
), results AS (
  SELECT user_id,lesson_id,category,percent,status,occurred_at,created_at
  FROM public.student_activity_records
  WHERE activity_type='assessment' AND status IN ('passed','needs_practice') AND percent IS NOT NULL
    AND category IN ('vocabulary','sentences','listening','conversation','reading')
    AND details @> '{"server_verified":true}'::jsonb
  UNION ALL
  SELECT user_id,lesson_id,'speaking',
    CASE WHEN jsonb_typeof(details->'speaking_test_percent')='number'
      THEN (details->>'speaking_test_percent')::numeric END,
    'practice_only',occurred_at,created_at
  FROM public.student_activity_records
  WHERE activity_type='speaking' AND details @> '{"speaking_assessment":true}'::jsonb
    AND jsonb_typeof(details->'speaking_test_percent')='number'
    AND details->'speaking_test_completed_questions'=details->'speaking_test_total_questions'
), latest AS (
  SELECT DISTINCT ON (user_id,lesson_id,category) user_id,lesson_id,category,percent
  FROM results ORDER BY user_id,lesson_id,category,occurred_at DESC,created_at DESC
), new_rule AS (
  SELECT user_id,lesson_id,count(*)=6 AS all_six,round(sum(percent)/6,2) AS total
  FROM latest GROUP BY user_id,lesson_id
), old_rule AS (
  SELECT user_id,lesson_id FROM results
  WHERE category<>'speaking' AND status='passed' AND percent>=50
  GROUP BY user_id,lesson_id HAVING count(DISTINCT category)=5
), confirmed AS (
  SELECT DISTINCT user_id,lesson_id FROM public.student_activity_records
  WHERE activity_type='lesson_completion' AND status='confirmed'
    AND details @> '{"server_verified":true}'::jsonb
), pending AS (
  SELECT n.lesson_id,n.all_six,n.total,
         EXISTS (SELECT 1 FROM old_rule o WHERE o.user_id=n.user_id AND o.lesson_id=n.lesson_id) AS old_ok
  FROM new_rule n
  WHERE NOT EXISTS (SELECT 1 FROM confirmed c WHERE c.user_id=n.user_id AND c.lesson_id=n.lesson_id)
)
SELECT 1 AS no,'live rule is the 5-category version (expect yes)' AS item,
       CASE WHEN (SELECT count(*)=1 AND bool_and(def LIKE '%ทั้ง 5 หมวด%') FROM fn) THEN 'yes' ELSE 'NO' END AS result
UNION ALL
SELECT 2,'live rule already checks speaking (expect no)',
       CASE WHEN (SELECT bool_or(def LIKE '%speaking_assessment%') FROM fn) THEN 'YES' ELSE 'no' END
UNION ALL
SELECT 3,'lessons already confirmed (not affected)',(SELECT count(*) FROM confirmed)::text
UNION ALL
SELECT 4,l.id||': can confirm today, but NOT under the new rule',
       (SELECT count(*) FROM pending p WHERE p.lesson_id=l.id AND p.old_ok AND NOT (p.all_six AND p.total>=50))::text
FROM public.course_lessons l WHERE l.status='published'
UNION ALL
SELECT 5,l.id||': cannot confirm today, but CAN under the new rule',
       (SELECT count(*) FROM pending p WHERE p.lesson_id=l.id AND NOT p.old_ok AND p.all_six AND p.total>=50)::text
FROM public.course_lessons l WHERE l.status='published'
ORDER BY 1,2;
