const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const courseUi = read("course-admin.js");
const dashboard = read("dashboard.html");
const zoomUi = read("zoom-attendance.js");
const migration = read("supabase/migrations/20261219210000_standardize_admin_only_management_permissions.sql");

test("only Admin can enter the curriculum editor or save/publish any chapter", () => {
  assert.match(courseUi, /profile\?\.role!==["']admin["']/);
  assert.match(courseUi, /async function save\(action\)\{\s*if\(profile\?\.role!==["']admin["']/);
  assert.match(dashboard, /if\(view==="courseAdmin"&&profile\?\.role!==["']admin["']\)/);
  assert.match(dashboard, /courseAdminNav["']\)\.hidden=profile\.role!==["']admin["']/);
});

test("one Admin-only database policy protects every lesson without chapter exceptions", () => {
  assert.match(migration, /create policy "Course lessons: admin manages all chapters"[\s\S]*?using \(\(select public\.is_gmae_admin\(\)\)\)[\s\S]*?with check \(\(select public\.is_gmae_admin\(\)\)\)/);
  assert.match(migration, /create trigger z_course_lessons_admin_only_write[\s\S]*?before insert or update or delete on public\.course_lessons/);
  assert.doesNotMatch(migration, /guard_locked_lesson_one/);
  assert.match(migration, /บทเรียนได้/);
});

test("teachers and Admin can create/edit homework assignments and check student submissions", () => {
  for (const table of ["zoom_homework_assignments", "zoom_homework_submissions", "zoom_attendance_homework"]) {
    assert.match(migration, new RegExp('create policy "'+table.replace("zoom_homework_assignments","Homework assignments").replace("zoom_homework_submissions","Homework submissions").replace("zoom_attendance_homework","Zoom attendance homework")+': staff manages"'));
  }
  assert.match(migration, /create policy "Homework assignments: staff manages"[\s\S]*?is_gmae_teacher\(\)/);
  assert.match(migration, /create policy "Homework submissions: staff manages"[\s\S]*?is_gmae_teacher\(\)/);
  assert.match(migration, /create policy "Homework sample files: staff manages"[\s\S]*?is_gmae_teacher\(\)/);
  assert.match(zoomUi, /async function saveLessonHomework\(\)\{\s*if\(!isStaff\(\)\)/);
  assert.match(zoomUi, /async function updateHomeworkHistorySubmission\(id\)\{\s*if\(!isStaff\(\)\)/);
  assert.match(zoomUi, /function drawHomework\(\)\{\s*if\(!isStaff\(\)\)/);
  assert.match(zoomUi, /isStaff\(\)\?'<select id="za-history-status-/);
  assert.match(zoomUi, /isStaff\(\)\?'<button type="button" class="za-link" data-za-history-save=/);
});

test("deleting homework and all non-homework management writes remain Admin-only", () => {
  assert.match(zoomUi, /async function deleteHomeworkAssignment\(\)\{\s*if\(!isAdmin\(\)\)/);
  assert.match(zoomUi, /async function saveImport\(\)\{\s*if\(!isAdmin\(\)\)/);
  assert.match(zoomUi, /async function saveRosterImport\(\)\{\s*if\(!isAdmin\(\)\)/);
  assert.match(zoomUi, /async function rematch\(id\)\{\s*if\(!isAdmin\(\)\)/);
  assert.match(migration, /create policy "Zoom attendance imports: admin manages"[\s\S]*?is_gmae_admin\(\)/);
  assert.match(migration, /create policy "Zoom attendance records: admin manages"[\s\S]*?is_gmae_admin\(\)/);
  assert.match(migration, /create policy "Zoom student roster: admin manages"[\s\S]*?is_gmae_admin\(\)/);
  assert.match(migration, /create policy "Zoom class sessions: admin manages"[\s\S]*?is_gmae_admin\(\)/);
  assert.match(migration, /create policy "Lesson replay videos: admin manages"[\s\S]*?is_gmae_admin\(\)/);
});

test("student-owned reading and validated learning RPCs remain intact", () => {
  assert.match(migration, /Keep the existing assigned-student SELECT policy/);
  assert.match(migration, /Keep the existing own-submission SELECT policy/);
  assert.match(migration, /record_practice_activity, submit_lesson_assessment and[\s\S]*?confirm_lesson_completion/);
});
