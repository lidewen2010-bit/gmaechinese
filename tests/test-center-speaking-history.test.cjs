const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "tests.js"), "utf8");

test("test center loads speaking assessment summaries separately from five verified test categories", () => {
  assert.match(source, /remoteSpeakingHistory=null/);
  assert.match(source, /BirdActivityStore\.list\("speaking"\)/);
  assert.match(source, /row\.speaking_assessment===true\|\|row\.details\?\.speaking_assessment===true/);
  assert.match(source, /speaking_test_score/);
  assert.match(source, /speaking_test_max_score/);
  assert.match(source, /speaking_test_percent/);
});

test("test history shows the latest speaking percentage, score, completion and attempt count", () => {
  assert.match(source, /const latestSpeakingTest=speakingRows\[0\]\|\|null/);
  assert.match(source, /attempts:all\.length\+speakingRows\.length/);
  assert.match(source, /แบบทดสอบการพูด 口语/);
  assert.ok(source.includes("Math.round(speaking.percent)+'%"));
  assert.match(source, /ผลสอบพูด '\+s\.speakingAttempts\+' ครั้ง/);
  assert.match(source, /Practice Only/);
});

test("test history uses an equal-weight average across five test categories plus speaking", () => {
  assert.ok(source.includes("function equalWeightSixSkillAverage(categoryRows=[],speakingRow=null)"));
  assert.ok(source.includes("const sixSkill=equalWeightSixSkillAverage(latestByCategory,latestSpeakingTest)"));
  assert.ok(source.includes("skillCompleted:sixSkill.completed,skillTotal:sixSkill.total"));
  assert.ok(source.includes("คะแนนรวมเฉลี่ย 6 ทักษะ · น้ำหนักเท่ากันหมวดละ 1/6"));
  assert.ok(source.includes("หมวดที่ยังไม่มีผลจะไม่นับเป็น 0"));
});

test("six-skill history average calculates 96.50 when five categories score 100 and speaking scores 79", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart,"equal-weight score helper must exist");
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const result=sandbox.equalWeightSixSkillAverage(
    [100,100,100,100,100].map(percent=>({percent})),
    {percent:79}
  );
  assert.equal(result.completed,6);
  assert.equal(result.total,6);
  assert.equal(result.average,96.5);
});

test("missing skill results are not treated as zero in the six-skill average", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const result=sandbox.equalWeightSixSkillAverage(
    [100,100,100,100,100].map(percent=>({percent})),
    null
  );
  assert.equal(result.completed,5);
  assert.equal(result.total,6);
  assert.equal(result.average,100);
});
test("returning from the speaking assessment refreshes the current user's speaking history", () => {
  assert.match(source, /mountAssessment\(root,availableLessons,userId,async\(\)=>\{[\s\S]*?BirdActivityStore\.list\("speaking"\)/);
});
