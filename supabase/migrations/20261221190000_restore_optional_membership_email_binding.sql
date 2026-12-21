-- Restore optional per-code email binding while preserving bearer-code behavior for unbound codes.
-- Existing member records and redeemed codes are not modified.
BEGIN;

CREATE OR REPLACE FUNCTION public.membership_redeem_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_email text;
  v_role text;
  v_attempts integer;
  v_code public.membership_codes%rowtype;
  v_membership public.membership_subscriptions%rowtype;
  v_old_expiry timestamptz;
  v_start timestamptz;
  v_new_expiry timestamptz;
  v_had_membership boolean := false;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'กรุณาเข้าสู่ระบบก่อนเปิดใช้งานสมาชิก');
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_user;
  IF v_role IN ('admin', 'teacher') THEN
    RETURN jsonb_build_object('success', true, 'message', 'บัญชีผู้สอนมีสิทธิ์ใช้งานโดยไม่ต้องใช้รหัส');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  SELECT count(*) INTO v_attempts
  FROM public.membership_redemption_attempts
  WHERE user_id = v_user AND success = false
    AND attempted_at > now() - interval '15 minutes';

  IF v_attempts >= 5 THEN
    RETURN jsonb_build_object('success', false, 'message', 'กรอกรหัสผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่');
  END IF;

  SELECT lower(trim(email)) INTO v_email FROM auth.users WHERE id = v_user;

  IF p_code IS NULL OR btrim(p_code) !~ '^[0-9]{4}$' THEN
    INSERT INTO public.membership_redemption_attempts(user_id, success) VALUES (v_user, false);
    RETURN jsonb_build_object('success', false, 'message', 'รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้');
  END IF;

  SELECT * INTO v_code FROM public.membership_codes
  WHERE code = btrim(p_code) FOR UPDATE;

  IF NOT FOUND
     OR v_code.status <> 'unused'
     OR (v_code.redeem_by IS NOT NULL AND v_code.redeem_by <= now())
     OR (v_code.assigned_email IS NOT NULL AND lower(trim(v_code.assigned_email)) <> coalesce(v_email, '')) THEN
    INSERT INTO public.membership_redemption_attempts(user_id, success) VALUES (v_user, false);
    RETURN jsonb_build_object('success', false, 'message', 'รหัสไม่ถูกต้องหรือไม่สามารถใช้งานได้');
  END IF;

  SELECT * INTO v_membership
  FROM public.membership_subscriptions WHERE user_id = v_user FOR UPDATE;
  v_had_membership := FOUND;

  IF v_had_membership AND v_membership.is_legacy
     AND v_membership.expires_at IS NULL AND v_membership.status = 'active' THEN
    INSERT INTO public.membership_redemption_attempts(user_id, success) VALUES (v_user, false);
    RETURN jsonb_build_object('success', false, 'message', 'บัญชีนี้มีสิทธิ์สมาชิกเดิมอยู่แล้ว');
  END IF;

  IF v_had_membership AND v_membership.status = 'active'
     AND v_membership.expires_at IS NOT NULL AND v_membership.expires_at > now() THEN
    v_start := v_membership.starts_at;
    v_old_expiry := v_membership.expires_at;
  ELSE
    v_start := now();
    v_old_expiry := now();
  END IF;

  v_new_expiry := v_old_expiry + make_interval(months => v_code.duration_months);

  IF v_had_membership THEN
    UPDATE public.membership_subscriptions
    SET status = 'active', starts_at = v_start, expires_at = v_new_expiry,
        plan_months = coalesce(plan_months, 0) + v_code.duration_months,
        source_code_id = v_code.id, is_legacy = false, updated_at = now()
    WHERE user_id = v_user;
  ELSE
    INSERT INTO public.membership_subscriptions(
      user_id, status, starts_at, expires_at, plan_months, source_code_id, is_legacy, created_by
    ) VALUES (v_user, 'active', now(), v_new_expiry, v_code.duration_months, v_code.id, false, v_user);
  END IF;

  UPDATE public.membership_codes
  SET status = 'redeemed', redeemed_by = v_user, redeemed_at = now()
  WHERE id = v_code.id;

  INSERT INTO public.membership_events(
    user_id, actor_id, code_id, event_type, duration_months,
    previous_expires_at, new_expires_at, details
  ) VALUES (
    v_user, v_user, v_code.id,
    CASE WHEN v_old_expiry > now() THEN 'renewed' ELSE 'activated' END,
    v_code.duration_months,
    CASE WHEN v_old_expiry > now() THEN v_old_expiry ELSE NULL END,
    v_new_expiry,
    jsonb_build_object('source', 'one_time_code', 'email_restricted', v_code.assigned_email IS NOT NULL)
  );

  INSERT INTO public.membership_redemption_attempts(user_id, success) VALUES (v_user, true);

  RETURN jsonb_build_object(
    'success', true, 'message', 'เปิดใช้งานสมาชิกสำเร็จ',
    'starts_at', v_start, 'expires_at', v_new_expiry,
    'duration_months', v_code.duration_months
  );
END;
$function$;


-- Allow Admin to clear an email binding on unused codes by passing NULL or blank.
-- Preserve the existing authorization checks and never modify redeemed/revoked codes.
CREATE OR REPLACE FUNCTION private.membership_admin_assign_code(
  p_actor_id uuid,
  p_code_id uuid,
  p_assigned_email text,
  p_redeem_by timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
  v_email text := nullif(lower(btrim(coalesce(p_assigned_email, ''))), '');
  v_code public.membership_codes%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_actor_id IS DISTINCT FROM auth.uid() OR NOT public.is_gmae_admin() THEN
    RAISE EXCEPTION 'เฉพาะ Admin เท่านั้นที่ผูกอีเมลรหัสสมาชิกได้';
  END IF;

  IF v_email IS NOT NULL
     AND v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN
    RAISE EXCEPTION 'รูปแบบอีเมลไม่ถูกต้อง';
  END IF;

  IF p_redeem_by IS NOT NULL AND p_redeem_by <= now() THEN
    RAISE EXCEPTION 'วันหมดอายุรหัสต้องอยู่ในอนาคต';
  END IF;

  UPDATE public.membership_codes
  SET assigned_email = v_email, redeem_by = coalesce(p_redeem_by, redeem_by)
  WHERE id = p_code_id AND status = 'unused'
  RETURNING * INTO v_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'ไม่พบรหัสที่พร้อมใช้งาน หรือรหัสถูกใช้/ยกเลิกแล้ว');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', CASE WHEN v_email IS NULL THEN 'ยกเลิกการผูกอีเมลเรียบร้อย' ELSE 'ผูกอีเมลกับรหัสเรียบร้อย' END,
    'code_id', v_code.id,
    'assigned_email', v_code.assigned_email,
    'redeem_by', v_code.redeem_by
  );
END;
$function$;



-- PostgREST exposes the public schema by default. Keep the privileged implementation
-- in private, and provide a narrow SECURITY INVOKER RPC entry point for the Admin UI.
CREATE OR REPLACE FUNCTION public.membership_admin_assign_code(
  p_actor_id uuid,
  p_code_id uuid,
  p_assigned_email text,
  p_redeem_by timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
  SELECT private.membership_admin_assign_code(
    p_actor_id, p_code_id, p_assigned_email, p_redeem_by
  );
$function$;

REVOKE ALL ON FUNCTION public.membership_admin_assign_code(uuid, uuid, text, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.membership_admin_assign_code(uuid, uuid, text, timestamp with time zone) TO authenticated;

COMMIT;
