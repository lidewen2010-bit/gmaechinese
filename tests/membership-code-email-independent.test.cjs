const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const migrationPath = path.join(root, "supabase/migrations/20261221190000_restore_optional_membership_email_binding.sql");
const migration = fs.readFileSync(migrationPath, "utf8");
const membershipUi = fs.readFileSync(path.join(root, "membership.js"), "utf8");
const functionSql = migration.match(/CREATE OR REPLACE FUNCTION public\.membership_redeem_code[\s\S]*?\$function\$;/i)?.[0] || "";

test("redemption permits unbound codes but restricts bound codes to the assigned email", () => {
  assert.ok(functionSql, "membership_redeem_code migration must exist");
  assert.match(functionSql, /v_code\.assigned_email IS NOT NULL/i);
  assert.match(functionSql, /lower\(trim\(v_code\.assigned_email\)\) <> coalesce\(v_email, ''\)/i);
  assert.match(functionSql, /SELECT lower\(trim\(email\)\) INTO v_email FROM auth\.users/i);
});

test("codes remain four digits, unused-only, expiring, and locked", () => {
  assert.match(functionSql, /'\^\[0-9\]\{4\}\$'/);
  assert.match(functionSql, /v_code\.status <> 'unused'/i);
  assert.match(functionSql, /v_code\.redeem_by IS NOT NULL/i);
  assert.match(functionSql, /FOR UPDATE/i);
});

test("failed-attempt rate limit remains in place", () => {
  assert.match(functionSql, /v_attempts >= 5/i);
  assert.match(functionSql, /interval '15 minutes'/i);
  assert.match(functionSql, /pg_advisory_xact_lock/i);
});

test("admin UI supports assigning an email to unused codes", () => {
  assert.match(membershipUi, /assigned_email/);
  assert.match(membershipUi, /data-bind-email/);
  assert.match(membershipUi, /data-bind-code/);
  assert.match(membershipUi, /membership_admin_assign_code/);
  assert.match(membershipUi, /ผูก\/บันทึกอีเมล/);
});

test("membership history stores restriction status, not the assigned email address", () => {
  assert.match(functionSql, /'email_restricted',\s*v_code\.assigned_email IS NOT NULL/i);
  assert.doesNotMatch(functionSql, /'assigned_email',\s*v_code\.assigned_email/i);
});

test("Admin can clear email binding only for unused codes", () => {
  const adminFunction = migration.match(/CREATE OR REPLACE FUNCTION private\.membership_admin_assign_code[\s\S]*?\$function\$;/i)?.[0] || "";
  assert.ok(adminFunction, "admin assignment function migration must exist");
  assert.match(adminFunction, /nullif\(lower\(btrim\(coalesce\(p_assigned_email, ''\)\)\), ''\)/i);
  assert.match(adminFunction, /WHERE id = p_code_id AND status = 'unused'/i);
  assert.match(adminFunction, /redeem_by = coalesce\(p_redeem_by, redeem_by\)/i);
  assert.match(adminFunction, /v_email !~\* '[^']*' THEN/i);
  assert.doesNotMatch(adminFunction, /\{2,\}\s*\n\s*THEN/i);
  assert.match(membershipUi, /data-clear-binding/);
  assert.match(membershipUi, /p_assigned_email:null/);
});

test("Admin UI RPC is exposed through a safe public invoker wrapper", () => {
  const publicWrapper = migration.match(/CREATE OR REPLACE FUNCTION public\\.membership_admin_assign_code[\\s\\S]*?\\$function\\$;/i)?.[0] || "";
  assert.ok(publicWrapper, "public Admin RPC wrapper must exist for the default Supabase client schema");
  assert.match(publicWrapper, /SECURITY INVOKER/i);
  assert.match(publicWrapper, /private\\.membership_admin_assign_code/i);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\\.membership_admin_assign_code[\\s\\S]*?FROM PUBLIC, anon/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\\.membership_admin_assign_code[\\s\\S]*?TO authenticated/i);
});
