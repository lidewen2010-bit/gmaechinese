const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const policy = read("LEARNING-REPORT-FREEZE.md");
const guard = read(".github/workflows/learning-report-freeze-guard.yml");
const owners = read(".github/CODEOWNERS");

test("Learning Report freeze explicitly protects the current interface and report behavior", () => {
  assert.match(policy, /Status: FROZEN/);
  assert.match(policy, /layout, cards, charts, tables, typography, colors, spacing/);
  assert.match(policy, /Individual learner reports, class overview, skill summaries/);
  assert.match(policy, /responsive behavior on desktop, tablet, and mobile/);
});

test("the report guard protects report rendering, sources, schemas, migrations and policy files", () => {
  for (const file of [
    "dashboard.html",
    "student-activity.js",
    "games.js",
    "review.js",
    "tests.js",
    "course-lessons.js",
    "course-lessons-schema.sql",
    "student-activity-schema.sql",
    "supabase-schema.sql",
    "zoom-attendance.js",
    "zoom-attendance.css",
    "zoom-attendance-schema.sql",
    "LEARNING-REPORT-FREEZE.md",
    ".github/CODEOWNERS",
    ".github/workflows/learning-report-freeze-guard.yml",
    "tests/learning-report-freeze.test.cjs"
  ]) assert.ok(guard.includes(JSON.stringify(file)), "Missing protected path: " + file);
  assert.match(guard, /path\.startsWith\("supabase\/migrations\/"\)/);
  assert.match(guard, /LEARNING-REPORT-FREEZE-OVERRIDE: approved by owner/);
});

test("the report scope is assigned for owner review", () => {
  for (const file of [
    "/dashboard.html @lidewen2010-bit",
    "/student-activity.js @lidewen2010-bit",
    "/games.js @lidewen2010-bit",
    "/review.js @lidewen2010-bit",
    "/tests.js @lidewen2010-bit",
    "/zoom-attendance.js @lidewen2010-bit",
    "/zoom-attendance.css @lidewen2010-bit",
    "/LEARNING-REPORT-FREEZE.md @lidewen2010-bit"
  ]) assert.ok(owners.includes(file), "Missing owner review: " + file);
});

test("a report edit needs owner authorship and the explicit report override marker", () => {
  assert.match(guard, /PR_AUTHOR === "lidewen2010-bit"/);
  assert.match(guard, /LEARNING-REPORT-FREEZE-OVERRIDE: approved by owner/);
  assert.match(guard, /process\.exit\(1\)/);
});
