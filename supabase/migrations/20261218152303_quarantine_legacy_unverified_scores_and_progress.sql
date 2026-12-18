-- Preserve legacy practice history, but remove unverified score values from learner-visible results.
ALTER TABLE public.learning_progress
 ADD COLUMN IF NOT EXISTS server_verified boolean NOT NULL DEFAULT false;

UPDATE public.student_activity_records
SET score=NULL,
    max_score=NULL,
    percent=NULL,
    status=CASE
      WHEN activity_type IN ('assessment','lesson_completion') THEN 'legacy_unverified'
      WHEN activity_type='speaking' THEN 'practice_only'
      ELSE status
    END,
    details=coalesce(details,'{}'::jsonb)||jsonb_build_object(
      'legacy_unverified',true,
      'legacy_status',status,
      'server_verified',false
    ),
    updated_at=now()
WHERE activity_type IN ('assessment','game','speaking','lesson_completion')
 AND coalesce(details->>'server_verified','false')<>'true';

DROP POLICY IF EXISTS "Progress: owner and staff read" ON public.learning_progress;
CREATE POLICY "Progress: owner and staff read verified only"
ON public.learning_progress FOR SELECT TO authenticated
USING(
 (SELECT public.is_gmae_teacher())
 OR ((SELECT auth.uid())=user_id AND server_verified=true)
);
