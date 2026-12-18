-- Accept valid email addresses regardless of uppercase/lowercase input.
CREATE OR REPLACE FUNCTION private.membership_admin_assign_code(
 p_actor_id uuid,p_code_id uuid,p_assigned_email text,p_redeem_by timestamptz DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth
AS $$
DECLARE
 v_email text:=lower(btrim(coalesce(p_assigned_email,'')));
 v_code public.membership_codes%rowtype;
BEGIN
 IF auth.uid() IS NULL OR p_actor_id IS DISTINCT FROM auth.uid() OR NOT public.is_gmae_admin() THEN
  RAISE EXCEPTION 'เฉพาะ Admin เท่านั้นที่ผูกอีเมลรหัสสมาชิกได้';
 END IF;
 IF v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN
  RAISE EXCEPTION 'รูปแบบอีเมลไม่ถูกต้อง';
 END IF;
 IF p_redeem_by IS NOT NULL AND p_redeem_by<=now() THEN
  RAISE EXCEPTION 'วันหมดอายุรหัสต้องอยู่ในอนาคต';
 END IF;
 UPDATE public.membership_codes SET assigned_email=v_email,redeem_by=p_redeem_by
 WHERE id=p_code_id AND status='unused' RETURNING * INTO v_code;
 IF NOT FOUND THEN
  RETURN jsonb_build_object('success',false,'message','ไม่พบรหัสที่พร้อมใช้งาน หรือรหัสถูกใช้/ยกเลิกแล้ว');
 END IF;
 RETURN jsonb_build_object('success',true,'message','ผูกอีเมลกับรหัสเรียบร้อย','code_id',v_code.id,
  'assigned_email',v_code.assigned_email,'redeem_by',v_code.redeem_by);
END $$;
