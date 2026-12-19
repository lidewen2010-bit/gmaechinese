const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261219210000_allow_membership_code_any_account.sql"),
  "utf8"
);
const membershipUi = fs.readFileSync(path.join(root, "membership.js"), "utf8");
const functionSql = migration.match(
  /CREATE OR REPLACE FUNCTION public\.membership_redeem_code[\s\S]*?\$function\$;/i
)?.[0] || "";

test("membership redemption accepts any signed-in account without email binding", () => {
  assert.ok(functionSql, "membership_redeem_code migration must exist");
  assert.doesNotMatch(functionSql, /assigned_email|auth\.users|v_email/i);
  assert.match(functionSql, /กรุณาเข้าสู่ระบบก่อนเปิดใช้งานสมาชิก/);
  assert.match(functionSql, /'email_restricted', false/);
});

test("codes remain four digits, unused-only, and subject to expiry", () => {
  assert.match(functionSql, /'\^\[0-9\]\{4\}\$'/);
  assert.match(functionSql, /v_code\.status\s*<>\s*'unused'/i);
  assert.match(functionSql, /v_code\.redeem_by\s+IS\s+NOT\s+NULL/i);
  assert.match(functionSql, /FOR UPDATE/i);
});

test("the failed-attempt rate limit remains in place", () => {
  assert.match(functionSql, /v_attempts\s*>=\s*5/i);
  assert.match(functionSql, /interval\s+'15 minutes'/i);
  assert.match(functionSql, /pg_advisory_xact_lock/i);
});

test("the membership admin screen no longer offers email binding", () => {
  assert.doesNotMatch(membershipUi, /membership_admin_assign_code|p_assigned_email|membershipAssignedEmail|data-bind-code|ผูกกับอีเมล/);
  assert.match(membershipUi, /ใช้ได้ทุกอีเมล/);
  assert.match(membershipUi, /ใช้ได้กับทุกอีเมลที่สมัครสมาชิก/);
  assert.match(membershipUi, /membership_generate_codes/);
});
