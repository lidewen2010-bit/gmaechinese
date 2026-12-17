"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { createClient } = require("@supabase/supabase-js");
const { chromium } = require("playwright");

const ENV_NAMES = [
  "QA_SUPABASE_URL",
  "QA_SUPABASE_ANON_KEY",
  "QA_SUPABASE_SERVICE_ROLE_KEY",
  "QA_STAFF_EMAIL",
  "QA_STAFF_PASSWORD",
  "QA_STUDENT_A_EMAIL",
  "QA_STUDENT_A_PASSWORD",
  "QA_STUDENT_B_EMAIL",
  "QA_STUDENT_B_PASSWORD"
];

function requiredEnv() {
  const missing = ENV_NAMES.filter(name => !process.env[name]);
  if (missing.length) {
    throw new Error(
      "ยังตั้งค่า GitHub Actions Secrets ไม่ครบ: " + missing.join(", ") +
      ". ใช้บัญชี QA แยกจากนักเรียนจริง และห้ามใส่ service_role key ในไฟล์เว็บไซต์"
    );
  }
}
function makeClient(url, key) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}
function uniqueTestDate(runId) {
  const digits = String(runId || Date.now()).replace(/\D/g, "") || String(Date.now());
  const offset = Number(BigInt(digits) % 5000n);
  return new Date(Date.UTC(2090, 0, 1) + offset * 86400000).toISOString().slice(0, 10);
}
function makeStaticServer(rootDir) {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml"
  };
  return http.createServer((req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const requested = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const file = path.resolve(rootDir, "." + requested);
      if (!file.startsWith(path.resolve(rootDir) + path.sep) && file !== path.resolve(rootDir, "index.html")) {
        res.writeHead(403).end("Forbidden"); return;
      }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404).end("Not found"); return;
      }
      res.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(file).pipe(res);
    } catch {
      res.writeHead(400).end("Bad request");
    }
  });
}
async function fetchProfile(admin, email, expectedRole) {
  const { data, error } = await admin.from("profiles").select("id,email,display_name,role").ilike("email", email).maybeSingle();
  if (error) throw error;
  assert.ok(data, "ไม่พบโปรไฟล์บัญชี QA: " + email);
  assert.equal(data.role, expectedRole, "role ของบัญชี QA ไม่ตรงกับที่กำหนด: " + email);
  return data;
}
async function signIn(client, email, password, label) {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error("เข้าสู่ระบบบัญชี QA " + label + " ไม่สำเร็จ: " + error.message);
  assert.ok(data.user?.id, "บัญชี QA " + label + " ไม่มี user id");
  return data.user;
}
async function noHorizontalOverflow(page, label) {
  const result = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  assert.ok(
    result.document <= result.viewport + 1,
    label + " มี horizontal overflow: viewport=" + result.viewport +
    ", document=" + result.document + ", body=" + result.body
  );
}

async function main() {
  requiredEnv();
  const url = process.env.QA_SUPABASE_URL.replace(/\/$/, "");
  const anonKey = process.env.QA_SUPABASE_ANON_KEY;
  const serviceKey = process.env.QA_SUPABASE_SERVICE_ROLE_KEY;
  const publicConfig = fs.readFileSync(path.resolve(__dirname, "../supabase-config.js"), "utf8");
  assert.ok(publicConfig.includes(url), "QA_SUPABASE_URL ต้องตรงกับ URL ใน supabase-config.js");
  assert.ok(publicConfig.includes(anonKey), "QA_SUPABASE_ANON_KEY ต้องตรงกับ publishable/anon key ใน supabase-config.js");

  const admin = makeClient(url, serviceKey);
  const staffProfile = await fetchProfile(admin, process.env.QA_STAFF_EMAIL, null).catch(async error => {
    if (String(error.message).includes("role ของบัญชี")) throw error;
    throw error;
  });
  assert.ok(["teacher", "admin"].includes(staffProfile.role), "QA_STAFF_EMAIL ต้องเป็น teacher หรือ admin");
  const studentAProfile = await fetchProfile(admin, process.env.QA_STUDENT_A_EMAIL, "student");
  const studentBProfile = await fetchProfile(admin, process.env.QA_STUDENT_B_EMAIL, "student");
  assert.notEqual(studentAProfile.id, studentBProfile.id, "บัญชีนักเรียน QA A และ B ต้องเป็นคนละ UUID");
  assert.notEqual(studentAProfile.email?.toLowerCase(), studentBProfile.email?.toLowerCase(), "อีเมลนักเรียน QA A และ B ต้องต่างกัน");

  const runId = process.env.GITHUB_RUN_ID || Date.now().toString();
  const token = String(runId).replace(/\W/g, "").slice(-12) || String(Date.now());
  const meetingDate = uniqueTestDate(runId);
  const lessonNumber = Number(BigInt(String(runId).replace(/\D/g, "") || "1") % 20n) + 1;
  const assignmentTitle = "[QA] Regression " + token;
  const now = new Date().toISOString();
  let assignmentId = null;
  const rosterIds = [];
  let browser = null;
  let server = null;
  let studentA = null;
  let studentB = null;

  try {
    // Create isolated disposable fixtures via the server-only service key.
    const { data: assignment, error: assignmentError } = await admin
      .from("zoom_homework_assignments")
      .insert({
        meeting_date: meetingDate,
        lesson_number: lessonNumber,
        lesson_title: "QA regression",
        homework_title: assignmentTitle,
        instructions: "Temporary automated test fixture. This assignment is removed after the run.",
        is_published: true,
        created_by: staffProfile.id
      })
      .select("id")
      .single();
    if (assignmentError) throw assignmentError;
    assignmentId = assignment.id;

    const { data: roster, error: rosterError } = await admin
      .from("zoom_attendance_student_roster")
      .insert([
        { full_name: "[QA] Student A " + token, email: studentAProfile.email, note: "Temporary automated test fixture", created_by: staffProfile.id },
        { full_name: "[QA] Student B " + token, email: studentBProfile.email, note: "Temporary automated test fixture", created_by: staffProfile.id }
      ])
      .select("id,full_name,email");
    if (rosterError) throw rosterError;
    assert.equal(roster.length, 2, "สร้าง roster fixture ไม่ครบ 2 คน");
    rosterIds.push(...roster.map(row => row.id));

    const { data: initialRows, error: submissionError } = await admin
      .from("zoom_homework_submissions")
      .insert([
        { assignment_id: assignmentId, roster_id: roster[0].id, user_id: studentAProfile.id, student_name: roster[0].full_name, student_email: studentAProfile.email, status: "pending", note: "", submitted_at: null, checked_by: staffProfile.id, checked_at: now },
        { assignment_id: assignmentId, roster_id: roster[1].id, user_id: studentBProfile.id, student_name: roster[1].full_name, student_email: studentBProfile.email, status: "pending", note: "", submitted_at: null, checked_by: staffProfile.id, checked_at: now }
      ])
      .select("id,roster_id,user_id,status");
    if (submissionError) throw submissionError;
    const rowA = initialRows.find(row => row.user_id === studentAProfile.id);
    const rowB = initialRows.find(row => row.user_id === studentBProfile.id);
    assert.ok(rowA && rowB, "สร้างรายการการบ้านสำหรับนักเรียน QA ไม่ครบ");

    // Exercise the real button in the deployed page code, not only a direct SQL/API write.
    server = makeStaticServer(path.resolve(__dirname, ".."));
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(4173, "127.0.0.1", resolve);
    });
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto("http://127.0.0.1:4173/member.html", { waitUntil: "domcontentloaded" });
    await page.locator("#li-email").waitFor({ state: "visible" });
    await page.locator("#li-email").fill(process.env.QA_STAFF_EMAIL);
    await page.locator("#li-pass").fill(process.env.QA_STAFF_PASSWORD);
    await page.locator("#login button[type='submit']").click();
    await page.waitForURL(/dashboard\.html/, { timeout: 60000 });

    await page.goto("http://127.0.0.1:4173/dashboard.html?view=zoom", { waitUntil: "domcontentloaded" });
    await page.locator('[data-za-tab="homework"]').waitFor({ state: "visible", timeout: 60000 });
    await page.locator('[data-za-tab="homework"]').click();
    await page.locator("#za-date").fill(meetingDate);
    await page.locator("#za-hw-lesson-number").selectOption(String(lessonNumber));
    await page.locator("#za-homework-title").fill(assignmentTitle + " · saved from UI");
    await page.locator('[data-za-homework-student="' + rowA.roster_id + '"]').check();
    await page.locator("[data-za-save-homework]").click();
    await page.getByText(/บันทึกและตรวจอ่านข้อมูลกลับจากฐานข้อมูลสำเร็จ/, { exact: false }).waitFor({ state: "visible", timeout: 60000 });

    const { data: persistedA, error: persistedError } = await admin
      .from("zoom_homework_submissions")
      .select("id,assignment_id,roster_id,user_id,status,submitted_at")
      .eq("assignment_id", assignmentId)
      .eq("roster_id", rowA.roster_id)
      .maybeSingle();
    if (persistedError) throw persistedError;
    assert.ok(persistedA, "กดบันทึกแล้ว แต่ไม่พบข้อมูลใน Supabase");
    assert.equal(persistedA.status, "submitted", "สถานะที่กดบันทึกไม่ถูกเก็บใน Supabase");
    assert.ok(persistedA.submitted_at, "สถานะส่งแล้วต้องมี submitted_at");
    const { data: persistedB, error: persistedBError } = await admin
      .from("zoom_homework_submissions")
      .select("id,status")
      .eq("assignment_id", assignmentId)
      .eq("roster_id", rowB.roster_id)
      .maybeSingle();
    if (persistedBError) throw persistedBError;
    assert.equal(persistedB?.status, "pending", "การบันทึกนักเรียน A ต้องไม่เปลี่ยนสถานะนักเรียน B");

    // RLS: each student sees their own submission, never another student's row.
    studentA = makeClient(url, anonKey);
    studentB = makeClient(url, anonKey);
    await signIn(studentA, process.env.QA_STUDENT_A_EMAIL, process.env.QA_STUDENT_A_PASSWORD, "A");
    await signIn(studentB, process.env.QA_STUDENT_B_EMAIL, process.env.QA_STUDENT_B_PASSWORD, "B");

    const { data: aOwn, error: aOwnError } = await studentA
      .from("zoom_homework_submissions").select("id,user_id,status").eq("id", persistedA.id);
    if (aOwnError) throw aOwnError;
    assert.equal(aOwn.length, 1, "นักเรียน A ต้องอ่านการบ้านของตนเองได้");
    assert.equal(aOwn[0].user_id, studentAProfile.id);

    const { data: aCannotSeeB, error: aBError } = await studentA
      .from("zoom_homework_submissions").select("id").eq("id", persistedB.id || rowB.id);
    if (aBError) throw aBError;
    assert.equal(aCannotSeeB.length, 0, "นักเรียน A มองเห็นข้อมูลการบ้านของ B ซึ่งผิด RLS");

    const { data: bOwn, error: bOwnError } = await studentB
      .from("zoom_homework_submissions").select("id,user_id,status").eq("id", persistedB.id || rowB.id);
    if (bOwnError) throw bOwnError;
    assert.equal(bOwn.length, 1, "นักเรียน B ต้องอ่านการบ้านของตนเองได้");
    assert.equal(bOwn[0].user_id, studentBProfile.id);

    const { data: aAssignment, error: aAssignmentError } = await studentA
      .from("zoom_homework_assignments").select("id").eq("id", assignmentId);
    if (aAssignmentError) throw aAssignmentError;
    assert.equal(aAssignment.length, 1, "นักเรียน A ต้องเห็น assignment ที่ถูกมอบหมายให้ตนเอง");
    const { data: bAssignment, error: bAssignmentError } = await studentB
      .from("zoom_homework_assignments").select("id").eq("id", assignmentId);
    if (bAssignmentError) throw bAssignmentError;
    assert.equal(bAssignment.length, 1, "นักเรียน B ต้องเห็น assignment ที่ถูกมอบหมายให้ตนเองเช่นกัน");
    assert.notEqual(persistedA.user_id, persistedB.user_id, "ข้อมูลของ A และ B ต้องผูกกับ UUID คนละบัญชี");

    // Persistence check: sign out and back in with the same student; the saved row must remain.
    await studentA.auth.signOut();
    await signIn(studentA, process.env.QA_STUDENT_A_EMAIL, process.env.QA_STUDENT_A_PASSWORD, "A หลังออกและเข้าใหม่");
    const { data: afterRelogin, error: reloginError } = await studentA
      .from("zoom_homework_submissions").select("id,status").eq("id", persistedA.id);
    if (reloginError) throw reloginError;
    assert.equal(afterRelogin.length, 1, "ข้อมูลหายหลังออกจากระบบและเข้าสู่ระบบใหม่");
    assert.equal(afterRelogin[0].status, "submitted", "สถานะการบ้านเปลี่ยนหลังเข้าสู่ระบบใหม่");

    // Responsive smoke tests at mobile, tablet, and desktop widths on the real dashboard routes.
    const viewportCases = [
      { width: 375, height: 812, name: "mobile" },
      { width: 768, height: 1024, name: "tablet" },
      { width: 1440, height: 1000, name: "desktop" }
    ];
    for (const viewport of viewportCases) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("http://127.0.0.1:4173/dashboard.html?view=zoom", { waitUntil: "domcontentloaded" });
      await page.locator('[data-za-tab="homework"]').waitFor({ state: "visible", timeout: 60000 });
      await noHorizontalOverflow(page, "Zoom page " + viewport.name);
      await page.goto("http://127.0.0.1:4173/dashboard.html?view=progress", { waitUntil: "domcontentloaded" });
      await page.locator(".learning-report-page").waitFor({ state: "visible", timeout: 60000 });
      await noHorizontalOverflow(page, "Learning report " + viewport.name);
    }
    assert.deepEqual(pageErrors, [], "พบ JavaScript page error ระหว่างทดสอบ browser");

    await studentA.auth.signOut();
    await studentB.auth.signOut();
    await context.close();
    console.log("ผ่าน: บันทึกการบ้านผ่าน UI, อ่านกลับ Supabase, ออกจากระบบ/เข้าใหม่, RLS แยก A/B และ responsive 3 ขนาดหน้าจอ");
  } finally {
    if (studentA) await studentA.auth.signOut().catch(() => {});
    if (studentB) await studentB.auth.signOut().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve)).catch(() => {});
    if (assignmentId) await admin.from("zoom_homework_assignments").delete().eq("id", assignmentId);
    if (rosterIds.length) await admin.from("zoom_attendance_student_roster").delete().in("id", rosterIds);
  }
}

main().catch(error => {
  console.error("QA integration failed:", error && error.stack ? error.stack : String(error));
  process.exitCode = 1;
});
