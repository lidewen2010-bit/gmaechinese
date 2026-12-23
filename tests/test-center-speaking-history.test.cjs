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

test("test history shows the latest speaking attempt and keeps the attempt count", () => {
  assert.match(source, /const latestSpeakingTest=speakingRows\[0\]\|\|null/);
  assert.match(source, /attempts:all\.length\+speakingRows\.length/);
  assert.match(source, /แบบทดสอบการพูด 口语/);
  assert.ok(source.includes("Math.round(speaking.percent)+'%</strong></div>"));
  assert.ok(source.includes("คะแนนสอบครั้งล่าสุด · มีประวัติ '+esc(speaking.attempts)+' ครั้ง"));
  assert.match(source, /ผลสอบพูด '\+s\.speakingAttempts\+' ครั้ง/);
  assert.match(source, /Practice Only/);
});

test("test history total uses equal weight across five test categories and the latest speaking result", () => {
  assert.ok(source.includes("function equalWeightSixSkillAverage(categoryRows=[],speakingRows=[])"));
  assert.ok(source.includes("const sixSkill=equalWeightSixSkillAverage(latestByCategory,speakingRows)"));
  assert.ok(source.includes("skillCompleted:sixSkill.completed,skillTotal:sixSkill.total"));
  assert.ok(source.includes("คะแนนรวม 6 ทักษะ · น้ำหนักเท่ากันหมวดละ 1/6"));
  assert.ok(source.includes("หมวดที่ยังไม่มีผลสอบนับเป็น 0"));
});

test("six-skill history uses only the latest speaking test attempt", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart,"equal-weight score helper must exist");
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const speakingRows=[100,79,100,100,79,100,100].map((percent,index)=>({percent,occurred_at:String(7-index)}));
  const result=sandbox.equalWeightSixSkillAverage(
    [100,100,100,100,100].map(percent=>({percent})),
    speakingRows
  );
  assert.equal(result.completed,6);
  assert.equal(result.total,6);
  assert.equal(result.average,100);
});

test("missing skill results count as zero in the fixed six-skill average", () => {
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
  assert.equal(result.average,83.33);
});
test("returning from the speaking assessment refreshes the current user's speaking history", () => {
  assert.match(source, /mountAssessment\(root,availableLessons,userId,async\(\)=>\{[\s\S]*?BirdActivityStore\.list\("speaking"\)/);
});

test("speaking history displays only the latest attempt while retaining the attempt count", () => {
  assert.ok(source.includes("const speakingLatest=speakingRows.length?"));
  assert.ok(source.includes("score:latestSpeakingTest.score"));
  assert.ok(source.includes("percent:latestSpeakingTest.percent"));
  assert.ok(source.includes("attempts:speakingRows.length"));
  assert.ok(source.includes("const sixSkill=equalWeightSixSkillAverage(latestByCategory,speakingRows)"));
  assert.ok(source.includes("const latestSpeaking=speakingRows?.[0]||null"));
});

test("a newly saved speaking assessment is merged into the current Test Center history immediately", () => {
  assert.ok(source.includes('window.addEventListener("bird-activity-updated",event=>mergeSpeakingAssessmentActivity(event.detail?.record))'));
  assert.ok(source.includes('function mergeSpeakingAssessmentActivity(row)'));
  assert.ok(source.includes('remoteSpeakingHistory=list.sort('));
  assert.ok(source.includes('speaking_test_percent:row.speaking_test_percent??details.speaking_test_percent'));
});

test("the existing speaking back button reloads saved speaking history before showing the Test Center list", () => {
  assert.ok(source.includes('closest?.("[data-speaking-back]")'));
  assert.ok(source.includes('event.stopImmediatePropagation()'));
  assert.ok(source.includes('BirdActivityStore.list("speaking",lessonId)'));
  assert.ok(source.includes("renderCatalog();"));
  assert.ok(source.includes("bindSpeakingAssessmentRefresh();"));
});

test("the Test Center integration does not modify the locked speaking screen implementation", () => {
  assert.ok(!source.includes("function renderAssessmentOnly"));
  assert.ok(!source.includes("async function mountAssessment"));
});

test("one latest speaking result at 100 percent yields a six-skill total of 16.67 percent", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const result=sandbox.equalWeightSixSkillAverage([], [{percent:100}]);
  assert.equal(result.completed,1);
  assert.equal(result.total,6);
  assert.equal(result.average,16.67);
});

test("no assessed skills yield a zero overall score with zero of six completed", () => {
  const helperStart=source.indexOf("function equalWeightSixSkillAverage(");
  const helperEnd=source.indexOf(String.fromCharCode(10)+"  function progressStats()",helperStart);
  const helper=source.slice(helperStart,helperEnd);
  const sandbox={CATEGORIES:[1,2,3,4,5]};
  vm.runInNewContext(helper+";this.equalWeightSixSkillAverage=equalWeightSixSkillAverage;",sandbox);
  const result=sandbox.equalWeightSixSkillAverage([], []);
  assert.equal(result.completed,0);
  assert.equal(result.total,6);
  assert.equal(result.average,0);
});
