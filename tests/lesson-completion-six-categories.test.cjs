const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/\r\n/g, "\n");

const viewer = read("lesson-viewer.js");
const migration = read("supabase/migrations/20261225120000_require_speaking_for_lesson_completion.sql");

// Run the page's real scoring function against sample rows.
const start = viewer.indexOf("const sixCategoryResult=");
const end = viewer.indexOf("const showScoreSummary=", start);
assert.ok(start > 0 && end > start);
const result = Function("requiredCategories", "LESSON_ASSESSMENT_PASS_THRESHOLD",
  viewer.slice(start, end) + "return sixCategoryResult;")(
  ["vocabulary", "sentences", "listening", "conversation", "reading", "speaking"], 50);

const row = (category, percent, day = 1) => ({ category, percent, server_verified: true,
  status: percent >= 50 ? "passed" : "needs_practice", completed_at: `2026-12-${10 + day}` });
const five = (...p) => ["vocabulary", "sentences", "listening", "conversation", "reading"].map((c, i) => row(c, p[i]));
const speech = (percent, day = 1, done = 4) => ({ speaking_assessment: true, speaking_test_percent: percent,
  speaking_test_completed_questions: done, speaking_test_total_questions: 4, completed_at: `2026-12-${10 + day}` });

test("six categories pass on a combined score of 50 percent or above", () => {
  assert.equal(result(five(50, 50, 50, 50, 50), [speech(50)]).passed, true);
  const mixed = result(five(100, 80, 60, 40, 20), [speech(30)]);
  assert.deepEqual([mixed.total, mixed.passed], [55, true]);
  const low = result(five(50, 50, 50, 50, 50), [speech(49)]);
  assert.deepEqual([low.total, low.passed], [49.83, false]);
});

test("every category including speaking must be taken, whatever the total", () => {
  const noSpeech = result(five(100, 100, 100, 100, 100), []);
  assert.deepEqual([noSpeech.total, noSpeech.missing, noSpeech.passed], [83.33, ["speaking"], false]);
  assert.deepEqual(result(five(100, 100, 100, 100, 100), [speech(100, 1, 3)]).missing, ["speaking"]);
  assert.deepEqual(result(five(100, 100, 100, 100, 100), [{ speaking_practice_score: 100 }]).missing, ["speaking"]);
  assert.deepEqual(result(five(100, 100, 100, 100, 100).slice(1), [speech(100)]).missing, ["vocabulary"]);
});

test("the latest result of each category counts", () => {
  assert.equal(result([row("reading", 0, 5), ...five(60, 60, 60, 60, 60)], [speech(10, 1), speech(60, 2)]).total, 50);
});

test("the lesson's speaking test button opens the page where the test starts", () => {
  assert.match(viewer, /const destination='dashboard\.html\?view=tests&lesson='/);
});

test("database rule averages six categories and changes only the confirmation function", () => {
  assert.match(migration, /coalesce\(sum\(percent\),0\)\/6,2\)/);
  assert.match(migration, /IF v_total<50 THEN/);
  assert.equal(migration.match(/CREATE OR REPLACE FUNCTION/g).length, 1);
  assert.doesNotMatch(migration, /^\s*(UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/m);
});
