const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "member.html"), "utf8");
const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1] || "";

test("member page provides an accessible forgot-password entry point", () => {
  assert.match(html, /id="forgotPasswordButton"[^>]*>ลืมรหัสผ่าน\?/);
  assert.match(html, /id="passwordRecoveryDialog"/);
  assert.match(html, /id="recovery-email" type="email"/);
  assert.match(html, /ส่งลิงก์กู้คืนรหัสผ่าน/);
});

test("recovery requests use the existing member-page redirect URL", () => {
  assert.match(moduleScript, /supabase\.auth\.resetPasswordForEmail\(email,\s*\{redirectTo:location\.origin\+location\.pathname\}\)/);
  assert.match(moduleScript, /หากอีเมลนี้มีบัญชีสมาชิก ระบบจะส่งลิงก์/);
});

test("password recovery event shows the new-password form instead of opening Dashboard", () => {
  assert.match(moduleScript, /event==='PASSWORD_RECOVERY'\)\{showPasswordRecovery\(\);return;\}/);
  assert.match(html, /id="passwordRecoveryPanel"/);
  assert.match(html, /id="passwordUpdateForm"/);
});

test("new password is validated and updated through Supabase Auth", () => {
  assert.match(moduleScript, /password\.length<8/);
  assert.match(moduleScript, /password!==confirmPassword/);
  assert.match(moduleScript, /supabase\.auth\.updateUser\(\{password\}\)/);
  assert.match(html, /id="new-password" type="password" minlength="8"/);
  assert.match(html, /id="new-password-confirm" type="password" minlength="8"/);
});

test("existing signup and password login flows remain in place", () => {
  assert.match(moduleScript, /supabase\.auth\.signUp\(/);
  assert.match(moduleScript, /supabase\.auth\.signInWithPassword\(/);
  assert.match(moduleScript, /emailRedirectTo:location\.origin\+location\.pathname/);
});

test("the page module parses as JavaScript", () => {
  assert.ok(moduleScript, "module script must exist");
  const tempFile = path.join(os.tmpdir(), "bird-member-password-recovery-check.mjs");
  try {
    fs.writeFileSync(tempFile, moduleScript, "utf8");
    const result = spawnSync(process.execPath, ["--check", tempFile], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  } finally {
    try { fs.unlinkSync(tempFile); } catch {}
  }
});

test("login card is displayed before the signup card", () => {
  const loginCardIndex = html.indexOf('<section class="card"><h2>เข้าสู่ระบบ</h2>');
  const signupCardIndex = html.indexOf('<section class="card"><h2>สมัครสมาชิก</h2>');
  assert.ok(loginCardIndex >= 0, "login card must exist");
  assert.ok(signupCardIndex > loginCardIndex, "login card must appear before signup card");
});
