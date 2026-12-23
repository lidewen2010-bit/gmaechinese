const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "member.html"), "utf8");
const dashboardHtml = fs.readFileSync(path.join(root, "dashboard.html"), "utf8");
const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1] || "";

test("sign-in is shown before signup", () => {
  const loginIndex = html.indexOf('<section class="card"><h2>เข้าสู่ระบบ</h2>');
  const signupIndex = html.indexOf('<section class="card"><h2>สมัครสมาชิก</h2>');
  assert.ok(loginIndex >= 0, "sign-in card must exist");
  assert.ok(signupIndex > loginIndex, "sign-in card must stay above signup");
});

test("the existing email/password login form and Supabase sign-in stay in place", () => {
  assert.match(html, /id="login"/);
  assert.match(html, /id="li-email" type="email" required/);
  assert.match(html, /id="li-pass" type="password" required/);
  assert.match(moduleScript, /supabase\.auth\.signInWithPassword\(/);
  assert.match(moduleScript, /window\.location\.replace\('dashboard\.html'\)/);
});

test("forgot-password stays inside the sign-in card and uses the registered email", () => {
  const loginIndex = html.indexOf('<section class="card"><h2>เข้าสู่ระบบ</h2>');
  const signupIndex = html.indexOf('<section class="card"><h2>สมัครสมาชิก</h2>');
  const forgotIndex = html.indexOf('id="forgotPasswordButton"');
  assert.ok(forgotIndex > loginIndex && forgotIndex < signupIndex);
  assert.match(html, /id="passwordRecoveryDialog"/);
  assert.match(html, /id="recovery-email" type="email" required/);
  assert.match(moduleScript, /supabase\.auth\.resetPasswordForEmail\(email,\s*\{redirectTo:location\.origin\+location\.pathname\}\)/);
});

test("recovery confirmation response does not reveal whether an email exists", () => {
  assert.match(moduleScript, /หากอีเมลนี้มีบัญชีสมาชิก ระบบจะส่งลิงก์/);
});

test("the recovery link and PASSWORD_RECOVERY event show the set-new-password form", () => {
  assert.match(moduleScript, /recoveryUrlParams\.get\('type'\)==='recovery'/);
  assert.match(moduleScript, /recoveryHashParams\.get\('type'\)==='recovery'/);
  assert.match(moduleScript, /event==='PASSWORD_RECOVERY'\)\{showPasswordRecovery\(\);return;\}/);
  assert.match(html, /id="passwordRecoveryPanel"/);
  assert.match(html, /id="passwordUpdateForm"/);
});

test("new password remains at least 8 characters and confirmation must match", () => {
  assert.match(html, /id="new-password" type="password" minlength="8" required/);
  assert.match(html, /id="new-password-confirm" type="password" minlength="8" required/);
  assert.match(moduleScript, /password\.length<8/);
  assert.match(moduleScript, /password!==confirmPassword/);
  assert.match(moduleScript, /supabase\.auth\.updateUser\(\{password\}\)/);
});

test("after a successful reset, the recovery session is signed out and the learner returns to login", () => {
  assert.match(moduleScript, /supabase\.auth\.signOut\(\)/);
  assert.match(moduleScript, /passwordRecoveryPanel\.classList\.add\('hidden'\)/);
  assert.match(moduleScript, /app\.classList\.remove\('hidden'\)/);
  assert.match(moduleScript, /เปลี่ยนรหัสผ่านสำเร็จแล้ว กรุณาเข้าสู่ระบบ/);
});

test("the existing signup and email-confirmation behavior remains in place", () => {
  assert.match(html, /id="signup"/);
  assert.match(html, /id="su-email" type="email" required/);
  assert.match(html, /id="su-pass" type="password" minlength="8" required/);
  assert.match(html, /id="su-pass-confirm" type="password" minlength="8" required/);
  assert.match(moduleScript, /supabase\.auth\.signUp\(/);
  assert.match(moduleScript, /emailRedirectTo:location\.origin\+location\.pathname/);
  assert.match(html, /สมัครสมาชิกสำเร็จ/);
  assert.match(html, /รหัสสมาชิก 4 หลัก/);
});

test("students no longer see or submit a six-digit Login PIN after email/password sign-in", () => {
  assert.doesNotMatch(html, /id="pinGate"|id="pinVerifyForm"|Login PIN 6 หลัก|login_pin_is_enrolled|login-pin/);
  assert.doesNotMatch(moduleScript, /showPinGate|pinVerifyForm|login_pin_is_enrolled|login-pin/);
  assert.match(moduleScript, /async function routeAuthenticatedUser\(\)[\s\S]*?openDashboard\(\);/);
});

test("the Dashboard retains the four-digit membership activation gate", () => {
  assert.match(dashboardHtml, /membership_access_status/);
  assert.match(dashboardHtml, /showMembershipGate\(\)/);
  assert.doesNotMatch(dashboardHtml, /login_pin_is_enrolled|Login PIN 6 หลัก/);
});

test("no native alert, confirm, or prompt dialogs are used", () => {
  assert.doesNotMatch(html, /\b(alert|confirm|prompt)\s*\(/);
});

test("the member page JavaScript parses", () => {
  assert.ok(moduleScript, "module script must exist");
  const parseable = moduleScript.replace(
    /^\s*import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];\s*/,
    ""
  );
  const tempFile = path.join(os.tmpdir(), "bird-member-auth-freeze-check.mjs");
  try {
    fs.writeFileSync(tempFile, parseable, "utf8");
    const result = spawnSync(process.execPath, ["--check", tempFile], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  } finally {
    try { fs.unlinkSync(tempFile); } catch {}
  }
});
