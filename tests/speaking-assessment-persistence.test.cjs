const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const speaking = read("speaking.js");
const activity = read("student-activity.js");
const dashboard = read("dashboard.html");
const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261219200000_persist_speaking_assessment_practice_scores.sql"),
  "utf8"
);

test("speech test summary is written through the speaking practice RPC, not trusted assessment submission", () => {
  assert.match(speaking, /BirdActivityStore\.save\("speaking",\s*practiceRow\)/);
  assert.doesNotMatch(speaking, /BirdActivityStore\.save\("assessment",\s*row\)/);
  assert.match(speaking, /speaking_assessment:\s*true/);
  assert.match(speaking, /speaking_test_score:\s*score/);
});

test("re-entering the speaking menu rebuilds its score card from persisted speaking history", () => {
  assert.match(speaking, /function speakingTestRows\(\)[\s\S]*?history\(\)\.filter\(x=>x\.lesson_id===lessonId&&isSpeakingAssessmentRow\(x\)\)/);
  assert.match(speaking, /speaking_test_percent/);
  assert.match(speaking, /remoteHistory=await window\.BirdActivityStore\.list\("speaking",lessonId\)/);
  assert.match(speaking, /function skillScoreCardsHtml\(\)[\s\S]*?speaking\.average/);
});

test("per-phrase recognition scores are stored in practice-only details and legacy rows can be reconstructed", () => {
  assert.match(activity, /details\.speaking_practice_score=practiceScore/);
  assert.match(migration, /p_details \? 'speaking_practice_score'/);
  assert.match(speaking, /const stored=row\.speaking_practice_score\?\?row\.details\?\.speaking_practice_score\?\?row\.score/);
  assert.match(speaking, /calculateScore\(target,recognized\)/);
});

test("the client validates and namespaces the practice-only aggregate before sending it", () => {
  assert.match(activity, /if\(row\.speaking_assessment===true\)/);
  assert.match(activity, /details\.speaking_test_score=speakingScore/);
  assert.match(activity, /details\.speaking_test_percent=Math\.round\(speakingScore\/speakingMax\*10000\)\/100/);
  assert.match(activity, /speakingScore>speakingMax/);
  assert.match(activity, /totalQuestions>100/);
});

test("database validation stores only practice metadata, never trusted assessment columns", () => {
  assert.match(migration, /IF p_details->'speaking_assessment' = 'true'::jsonb THEN/);
  assert.match(migration, /'speaking_test_score', v_speaking_score/);
  assert.match(migration, /'speaking_test_percent', v_speaking_percent/);
  assert.match(migration, /v_status:='practice_only'/);
  assert.match(migration, /score,max_score,percent,status,details,occurred_at/);
  assert.match(migration, /NULL,NULL,NULL,v_status,v_details,now\(\)/);
  assert.doesNotMatch(migration, /'server_verified'\s*,\s*true/);
});

test("only the speaking script cache reference changes to load the persistence repair", () => {
  assert.match(dashboard, /speaking\.js\?v=20261219-speaking-assessment-persistence-1/);
  assert.match(dashboard, /class="nav-item" data-view="speaking"/);
  assert.doesNotMatch(dashboard, /if\(view==="speaking"\)\{\s*view="home"/);
});
