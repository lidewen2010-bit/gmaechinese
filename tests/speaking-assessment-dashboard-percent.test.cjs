const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dashboard = fs.readFileSync(path.join(__dirname, "..", "dashboard.html"), "utf8");

test("per-lesson report preserves completed speaking assessment rows after activity decoding", () => {
  assert.match(
    dashboard,
    /details:x\.details&&typeof x\.details==="object"\?x\.details:\{\},\s*\/\/ Preserve the summary marker[\s\S]*?speaking_assessment:type==="speaking"&&isSpeakingSummaryRow\(x\),/
  );
});

test("speaking test percentages remain separate from ordinary speaking practice", () => {
  assert.match(
    dashboard,
    /const speakingTestRows=\[\.\.\.testRows\.filter\(x=>x\.category==="speaking"\),\.\.\.allSpeakingRows\.filter\(isSpeakingSummaryRow\)/
  );
  assert.match(
    dashboard,
    /const speechRows=allSpeakingRows\.filter\(x=>!isSpeakingSummaryRow\(x\)/
  );
  assert.match(
    dashboard,
    /progressAverage\(latestActivityRows\(allSpeakingTests,row=>row\.lesson_id\),x=>activityPercent\(x\)\)/
  );
});

test("home dashboard keeps its speaking test percentage topic", () => {
  assert.match(dashboard, /key:"speaking",label:"แบบทดสอบการพูด"/);
  assert.match(dashboard, /key:"speaking_practice",label:"ฝึกพูดประโยค"/);
});

test("six-skill score uses only the latest speaking test result while retaining equal skill weights", () => {
  const start = dashboard.indexOf("function equalWeightSixSkillSummary(");
  const end = dashboard.indexOf(String.fromCharCode(10)+"function formatSkillPercent", start);
  assert.ok(start >= 0 && end > start, "six-skill scoring helper must exist");
  const helper = dashboard.slice(start, end);
  const sandbox = {
    DASHBOARD_TEST_CATEGORIES: ["vocabulary", "sentences", "listening", "conversation", "reading"],
    SIX_SKILL_LABELS: {
      vocabulary: "คำศัพท์", sentences: "ประโยค", listening: "การฟัง",
      conversation: "บทสนทนา", reading: "การอ่าน", speaking: "การพูด"
    },
    averageNumber(values) {
      const nums = values.map(Number).filter(Number.isFinite);
      return nums.length ? nums.reduce((sum, value) => sum + value, 0) / nums.length : null;
    },
    latestActivityRows(rows, keyOf) {
      const sorted = [...rows].sort((a, b) => new Date(b.occurred_at || 0) - new Date(a.occurred_at || 0));
      const seen = new Set();
      return sorted.filter(row => {
        const key = String(keyOf(row) || "");
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    activityPercent(row) { return Number.isFinite(Number(row.percent)) ? Number(row.percent) : null; }
  };
  vm.runInNewContext(helper, sandbox);
  const categories = ["vocabulary", "sentences", "listening", "conversation", "reading"];
  const testRows = categories.map(category => ({
    category, lesson_id: "lesson-01", percent: 100, occurred_at: "2026-12-23T09:00:00Z"
  }));
  testRows.push({category:"vocabulary",lesson_id:"lesson-01",percent:40,occurred_at:"2026-12-22T09:00:00Z"});
  const speakingRows = [100,79,100,79,100,100,79].map((percent,index)=>({
    lesson_id:"lesson-01",percent,speaking_assessment:true,
    occurred_at:`2026-12-23T10:0${7-index}:00Z`
  }));
  const result = vm.runInNewContext("equalWeightSixSkillSummary(testRows, speakingRows)", {
    ...sandbox, testRows, speakingRows
  });
  const speaking = result.scores.find(item=>item.key==="speaking");
  assert.equal(result.completed,6);
  assert.equal(result.scores.length,6);
  assert.equal(speaking.count,1);
  assert.equal(speaking.percent,100);
  assert.equal(result.overall,100);
});
test("six-skill total averages category averages rather than weighting categories by attempt count", () => {
  const start = dashboard.indexOf("function equalWeightSixSkillSummary(");
  const end = dashboard.indexOf("\nfunction formatSkillPercent", start);
  const helper = dashboard.slice(start, end);
  const sandbox = {
    DASHBOARD_TEST_CATEGORIES: ["vocabulary", "sentences", "listening", "conversation", "reading"],
    SIX_SKILL_LABELS: {
      vocabulary: "คำศัพท์", sentences: "ประโยค", listening: "การฟัง",
      conversation: "บทสนทนา", reading: "การอ่าน", speaking: "การพูด"
    },
    averageNumber(values) {
      const nums = values.map(Number).filter(Number.isFinite);
      return nums.length ? nums.reduce((sum, value) => sum + value, 0) / nums.length : null;
    },
    latestActivityRows(rows, keyOf) {
      const sorted = [...rows].sort((a, b) => new Date(b.occurred_at || 0) - new Date(a.occurred_at || 0));
      const seen = new Set();
      return sorted.filter(row => {
        const key = String(keyOf(row) || "");
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    activityPercent(row) { return Number(row.percent); }
  };
  vm.runInNewContext(helper, sandbox);
  const testRows = [
    {category:"vocabulary",lesson_id:"lesson-01",percent:100},
    {category:"sentences",lesson_id:"lesson-01",percent:100},
    {category:"listening",lesson_id:"lesson-01",percent:100},
    {category:"conversation",lesson_id:"lesson-01",percent:100},
    {category:"reading",lesson_id:"lesson-01",percent:100},
    {category:"reading",lesson_id:"lesson-02",percent:0}
  ];
  const speakingRows = [
    {lesson_id:"lesson-01",percent:79,occurred_at:"2026-12-23T10:00:00Z"},
    {lesson_id:"lesson-01",percent:20,occurred_at:"2026-12-22T10:00:00Z"}
  ];
  const result = vm.runInNewContext("equalWeightSixSkillSummary(testRows, speakingRows)", {
    ...sandbox, testRows, speakingRows
  });
  assert.ok(Math.abs(result.scores.find(x => x.key === "reading").percent - 50) < 1e-9);
  assert.ok(Math.abs(result.overall - ((100+100+100+100+50+79)/6)) < 1e-9);
});

test("Dashboard shows a separate six-skill overall and all six equal-weight category percentages", () => {
  assert.match(dashboard, /sixSkillOverallScore:sixSkillSummary\.overall/);
  assert.match(dashboard, /คะแนนรวม 6 ทักษะ/);
  assert.match(dashboard, /home-six-skill-grid/);
  assert.match(dashboard, /เฉลี่ยน้ำหนักเท่ากันจาก /);
  assert.match(dashboard, /คะแนนรวมคำนวณโดยเฉลี่ยคะแนนของแต่ละหมวดเท่ากัน หมวดละ 1\/6/);
  assert.match(dashboard, /formatSkillPercent\(sixSkillClassOverall\)/);
});

test("speaking percentage in the six-skill summary uses only the latest result per lesson", () => {
  assert.match(dashboard, /const latestSpeaking=latestActivityRows\(speakingRows\|\|\[\],row=>row\.lesson_id\)/);
  assert.match(dashboard, /const validSpeaking=latestSpeaking\.map\(activityPercent\)/);
  assert.match(dashboard, /count:validSpeaking\.length/);
  assert.doesNotMatch(dashboard, /average every completed speaking-test attempt/);
});

test("one assessed skill at 100 percent contributes only one sixth to the six-skill overall", () => {
  const start=dashboard.indexOf("function equalWeightSixSkillSummary(");
  const end=dashboard.indexOf("\\nfunction formatSkillPercent",start);
  assert.ok(start>=0&&end>start,"six-skill helper must exist");
  const sandbox={
    DASHBOARD_TEST_CATEGORIES:["vocabulary","sentences","listening","conversation","reading"],
    SIX_SKILL_LABELS:{vocabulary:"คำศัพท์",sentences:"ประโยค",listening:"การฟัง",conversation:"บทสนทนา",reading:"การอ่าน",speaking:"การพูด"},
    averageNumber(values){const nums=values.map(Number).filter(Number.isFinite);return nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:null;},
    latestActivityRows(rows,keyOf){const sorted=[...(rows||[])].sort((a,b)=>new Date(b.occurred_at||0)-new Date(a.occurred_at||0));const seen=new Set();return sorted.filter(row=>{const key=String(keyOf(row)||"");if(!key||seen.has(key))return false;seen.add(key);return true;});},
    activityPercent(row){return Number.isFinite(Number(row.percent))?Number(row.percent):null;}
  };
  vm.runInNewContext(dashboard.slice(start,end),sandbox);
  const result=vm.runInNewContext("equalWeightSixSkillSummary([], [{lesson_id:'lesson-01',percent:100,occurred_at:'2026-12-23T10:00:00Z'}])",{...sandbox});
  assert.equal(result.completed,1);
  assert.equal(result.total,6);
  assert.ok(Math.abs(result.overall-16.67)<1e-9);
  assert.equal(result.scores.find(item=>item.key==="speaking").percent,100);
  assert.equal(result.scores.filter(item=>item.key!=="speaking").every(item=>item.percent===null),true);
});

test("dashboard summary states that unassessed skills count as zero in the fixed six-skill total", () => {
  assert.match(dashboard,/const overall=Math\.round\(\(scoreSum\/6\)\*100\)\/100/);
  assert.match(dashboard,/หมวดที่ยังไม่มีผลสอบนับเป็น 0/);
  assert.match(dashboard,/sixSkillOverallScore=individual\.length\?Math\.round\(/);
  assert.match(dashboard,/sixSkillClassOverall=summaries\.length\?Math\.round\(/);
});
