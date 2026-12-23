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

test("test history shows the speaking average and the latest attempt separately", () => {
  assert.match(source, /const latestSpeakingTest=speakingRows\[0\]\|\|null/);
  assert.match(source, /attempts:all\.length\+speakingRows\.length/);
  assert.match(source, /แบบทดสอบการพูด 口语/);
  assert.ok(source.includes("speaking.percent.toFixed(2)+'%</strong></div>"));
  assert.ok(source.includes("ค่าเฉลี่ย '+esc(speaking.attempts)+' ครั้ง"));
  assert.ok(source.includes("ผลล่าสุด '+Math.round(latestSpeaking.percent)+'%"));
  assert.match(source, /ผลสอบพูด '\+s\.speakingAttempts\+' ครั้ง/);
  assert.match(source, /Practice Only/);
});

test("test history uses an equal-weight average across five test categories plus speaking", () => {
  assert.ok(source.includes("function equalWeightSixSkillAverage(categoryRows=[],speakingRows=[])"));
  assert.ok(source.includes("const sixSkill=equalWeightSixSkillAverage(latestByCategory,speakingRows)"));
  assert.ok(source.includes("skillCompleted:sixSkill.completed,skillTotal:sixSkill.total"));
  assert.ok(source.includes("คะแนนรวมเฉลี่ย 6 ทักษะ · น้ำหนักเท่ากันหมวดละ 1/6"));
  assert.ok(source.includes("หมวดที่ยังไม่มีผลจะไม่นับเป็น 0"));
});

test("six-skill history average matches a 91.60 speaking average from five attempts", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart,"equal-weight score helper must exist");
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const speakingRows=[79,100,100,79,100].map(percent=>({percent}));
  const result=sandbox.equalWeightSixSkillAverage(
    [100,100,100,100,100].map(percent=>({percent})),
    speakingRows
  );
  assert.equal(result.completed,6);
  assert.equal(result.total,6);
  assert.equal(result.average,98.6);
});

test("missing skill results are not treated as zero in the six-skill average", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const result=sandbox.equalWeightSixSkillAverage(
    [100,100,100,100,100].map(percent=>({percent})),
    []
  );
  assert.equal(result.completed,5);
  assert.equal(result.total,6);
  assert.equal(result.average,100);
});
test("returning from the speaking assessment refreshes the current user's speaking history", () => {
  assert.match(source, /mountAssessment\(root,availableLessons,userId,async\(\)=>\{[\s\S]*?BirdActivityStore\.list\("speaking"\)/);
});

test("speaking history uses average across attempts and keeps the latest attempt available as a separate detail", () => {
  assert.ok(source.includes("percent:speakingRows.reduce((sum,row)=>sum+Number(row.percent),0)/speakingRows.length"));
  assert.ok(source.includes("attempts:speakingRows.length"));
  assert.ok(source.includes("latest_percent:latestSpeakingTest?.percent??null"));
  assert.ok(source.includes("const sixSkill=equalWeightSixSkillAverage(latestByCategory,speakingRows)"));
});
