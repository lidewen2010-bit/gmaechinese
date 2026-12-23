const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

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
  assert.ok(speaking.includes('store.save("speaking",row'));
  assert.doesNotMatch(speaking, /BirdActivityStore\.save\("assessment",\s*row\)/);
  assert.match(speaking, /speaking_assessment:\s*true/);
  assert.match(speaking, /speaking_test_score:\s*score/);
});

test("re-entering the speaking menu rebuilds its score card from persisted speaking history", () => {
  assert.match(speaking, /function speakingTestRows\(\)[\s\S]*?history\(\)\.filter\(x=>x\.lesson_id===lessonId&&isSpeakingAssessmentRow\(x\)\)/);
  assert.match(speaking, /speaking_test_percent/);
  assert.ok(speaking.includes('store.list("speaking",lessonId'));
  assert.match(speaking, /function skillScoreCardsHtml\(\)[\s\S]*?speaking\.score/);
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
  assert.match(dashboard, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
  assert.match(dashboard, /key:"speaking",label:"แบบทดสอบการพูด"/);
  assert.doesNotMatch(dashboard, /if\(view==="speaking"\)\{\s*view="home"/);
});


test("learning report reads practice-only speaking assessment summaries and legacy recognition scores", () => {
  assert.match(dashboard, /function speakingReportPercent\(row\)[\s\S]*?speaking_test_percent/);
  assert.match(dashboard, /function speakingReportScore\(row\)[\s\S]*?speaking_practice_score/);
  assert.match(dashboard, /recognized_text/);
  assert.match(dashboard, /const speakingTestRows=\[\.\.\.testRows\.filter\(x=>x\.category==="speaking"\),\.\.\.allSpeakingRows\.filter\(isSpeakingSummaryRow\)/);
  assert.match(dashboard, /const speechRows=allSpeakingRows\.filter\(x=>!isSpeakingSummaryRow\(x\)/);
  assert.match(dashboard, /const speakingTestCount=\(data\.speakingTestRows\|\|\[\]\)\.length/);
});

test("learning report shows practice-only speaking scores as a separate percentage from speaking tests", () => {
  assert.match(dashboard, /const speakingPracticeAccuracy=averageNumber\(latestSpeakingRows\.map\(activityPercent\)/);
  assert.match(dashboard, /const speakingPracticePercent=speakingPracticeAccuracy===null\?null:/);
  assert.match(dashboard, /key:"speaking_practice",label:"ฝึกพูดประโยค"/);
  assert.match(dashboard, /คะแนนฝึกพูดเฉลี่ย /);
  assert.match(dashboard, /ใช้คะแนนล่าสุดของแต่ละประโยค/);
  assert.match(dashboard, /const latestSpeakingTestRows=latestActivityRows\(speakingTestRows,row=>row\.lesson_id\)/);
  assert.match(dashboard, /const speakingTestAccuracy=averageNumber\(latestSpeakingTestRows\.map\(activityPercent\)/);
  assert.match(dashboard, /overallNote:"เฉลี่ยจาก "\+measurable\.length\+" \/ 10 หัวข้อที่มีข้อมูล"/);
  assert.match(dashboard, /"speaking_practice","speaking","games"/);
});

test("all report surfaces use the same speaking and listening score sources", () => {
  assert.match(dashboard, /const speakingSummaryRows=allSpeakingActivityRows\.filter\(isSpeakingSummaryRow\)/);
  assert.match(dashboard, /speakingActivities\.filter\(isSpeakingSummaryRow\)/);
  assert.match(dashboard, /chapterData\.flatMap\(x=>x\.speakingTestRows\|\|\[\]\)/);
  assert.match(dashboard, /const allListeningTests=chapterData\.flatMap\(x=>x\.testRows\)\.filter\(x=>x\.category==="listening"\)/);
  assert.match(dashboard, /report_percent:activityPercent\(x\)/);
});

test("legacy local speaking test summaries are safely synced to the student's practice history", () => {
  assert.match(speaking, /async function syncLegacySpeakingTestsToDatabase\(selectedLesson\)/);
  assert.match(speaking, /await store\.save\("speaking",practiceRow\)/);
  assert.match(speaking, /activity_type:"speaking"[\s\S]*?status:"practice_only"[\s\S]*?speaking_assessment:true/);
  assert.match(speaking, /bird-activity-updated/);
  assert.match(dashboard, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("speaking menu and learning report preserve practice-only separation from verified assessment scores", () => {
  assert.match(dashboard, /function speakingReportPercent\(row\)/);
  assert.match(dashboard, /details\?\.speaking_assessment===true/);
  assert.match(migration, /NULL,NULL,NULL,v_status,v_details,now\(\)/);
  assert.doesNotMatch(migration, /'server_verified'\s*,\s*true/);
});

test("speaking test next-step action is visible directly below the score on mobile practice cards", () => {
  assert.match(speaking, /function renderSpeakingNextButton\(\)[\s\S]*?data-speaking-test-action="next"/);
  assert.match(speaking, /scoreHtml\+renderSpeakingNextButton\(\)/);
  assert.match(speaking, /scoreHtml\+renderSpeakingNextButton\(\)/);
  assert.match(speaking, /function handleSpeakingTestAction\(event\)[\s\S]*?if\(action==="next"\)[\s\S]*?phraseIndex\+\+;/);
  assert.match(speaking, /สรุปและบันทึกคะแนนพูด/);
  assert.match(speaking, /ประโยคถัดไป →/);
});

test("speaking test immediately displays each score and keeps navigation available while saving", () => {
  assert.match(speaking, /render\(\);\s*sayStatus\("ประเมินข้อ "/);
  assert.match(speaking, /scoreHtml\+renderSpeakingNextButton\(\)/);
  assert.match(speaking, /async function saveScore\(\)[\s\S]*?store\.save\("speaking",row\)/);
  assert.match(speaking, /ประเมินข้อ .*กำลังบันทึกคะแนน/);
});

test("speaking test completion renders a final score panel in the regular practice view and test-only view", () => {
  assert.match(speaking, /\(speakingTest\.done\?renderSpeakingTestPanel\(\):''\)/);
  assert.match(speaking, /function renderAssessmentOnly\(\)[\s\S]*?renderSpeakingTestPanel\(\)/);
  assert.match(speaking, /ผลแบบทดสอบการพูด/);
  assert.match(speaking, /คะแนนเฉลี่ยจาก /);
});

test("speaking test summary requires all questions and supports safe retry with a stable id", () => {
  assert.match(speaking, /speakingTest\.scores\.length!==totalQuestions/);
  assert.match(speaking, /summaryId:newSpeakingRecordId\(\)/);
  assert.match(speaking, /data-speaking-test-action="retry-save"/);
  assert.match(speaking, /saveAssessmentResult\("speaking",speakingTest\.resultScore,100,[\s\S]*?speakingTest\.summaryId/);
  assert.match(speaking, /withoutThisSummary/);
});

test("speaking progress card shows only the latest completed test result", () => {
  assert.ok(speaking.includes("const latestTest=tests[0]||null"));
  assert.ok(speaking.includes("const latestScoreRow=latestTest||latestPractice"));
  assert.ok(speaking.includes("const score=Number.isFinite(scoreValue)"));
  assert.ok(speaking.includes("speaking.score===null?\"—\":speaking.score+\"%\""));
  assert.ok(speaking.includes("คะแนนสอบปัจจุบันล่าสุด · มีประวัติ "));
  assert.ok(!speaking.includes("ค่าเฉลี่ยแบบทดสอบการพูด"));
  assert.ok(!speaking.includes("speaking.average.toFixed(2)"));

  const start=speaking.indexOf("function speakingStats(){");
  const end=speaking.indexOf("function listeningQuizRows()",start);
  assert.ok(start>=0&&end>start,"speakingStats helper must exist");
  const sandbox={
    speakingPracticeRows(){return [];},
    uniquePhraseKey(){return "";},
    speakingTestRows(){return [100,100,79,100,100,79,100].map((percent,index)=>({percent,score:percent,completed_at:String(7-index)}));},
    lesson(){return {phrases:[1,2,3,4]};}
  };
  vm.runInNewContext(speaking.slice(start,end)+";this.result=speakingStats();",sandbox);
  assert.equal(sandbox.result.tests.length,7);
  assert.equal(sandbox.result.latestTest.percent,100);
  assert.equal(sandbox.result.score,100);
  assert.equal(sandbox.result.average,undefined);
});
test("speaking test summary actions use delegated click handling in both speaking views", () => {
  assert.match(speaking, /function bindSpeakingTestActions\(\)[\s\S]*?closest\?\.\("\[data-speaking-test-action\]"\)/);
  assert.equal((speaking.match(/bindSpeakingTestActions\(\);/g)||[]).length, 2);
  assert.match(speaking, /Promise\.resolve\(handleSpeakingTestAction\(\{currentTarget:testButton\}\)\)\.catch/);
  assert.match(dashboard, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("microphone controls use delegated click handling in both speaking views", () => {
  assert.match(speaking, /closest\?\.\("\[data-speaking-action\]"\)/);
  assert.match(speaking, /if\(action==="record"\)[\s\S]*?startRecording\(\)/);
  assert.match(speaking, /else if\(action==="stop"\)stopRecording\(\)/);
  assert.match(speaking, /else if\(action==="example"\)speakTarget\(\)/);
  assert.doesNotMatch(speaking, /querySelector\('\[data-speaking-action="record"\]'\)\?\.addEventListener/);
  assert.match(dashboard, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("mounting the speaking assessment keeps assessment-only mode active during microphone rerenders", () => {
  const start=speaking.indexOf("async function mountAssessment(");
  const end=speaking.indexOf("async function mount(target",start);
  assert.ok(start>=0&&end>start,"assessment mount function must exist");
  const mount=speaking.slice(start,end);
  assert.match(mount,/assessmentOnly=true;onAssessmentBack=typeof onBack==="function"\?onBack:null;/);
  assert.doesNotMatch(mount,/assessmentOnly=false;onAssessmentBack=null/);
  assert.match(speaking,/function render\(\)\{\s*if\(!root\)return;\s*if\(assessmentOnly\)\{renderAssessmentOnly\(\);return;\}/);
  assert.match(speaking,/if\(action==="record"\)Promise\.resolve\(startRecording\(\)\)/);
});

test("the assessment back callback is preserved when microphone start triggers render", () => {
  const start=speaking.indexOf("async function mountAssessment(");
  const end=speaking.indexOf("async function mount(target",start);
  const mount=speaking.slice(start,end);
  assert.ok(mount.includes('onAssessmentBack=typeof onBack==="function"?onBack:null;'));
  assert.doesNotMatch(mount,/onAssessmentBack=null/);
  assert.match(speaking,/root\.querySelector\("\[data-speaking-back\]"\)\?\.addEventListener\("click",\(\)=>\{assessmentOnly=false;if\(typeof onAssessmentBack==="function"\)onAssessmentBack\(\);\}\)/);
});

test("Learning Report progress lesson data returns the latest speaking score without referencing a removed average variable", () => {
  const dashboardSource=dashboard;
  assert.ok(!dashboardSource.includes("speechAverageRaw"), "removed speechAverageRaw must not be referenced");
  assert.match(dashboardSource, /speechAverage:latestSpeakingResult\?Math\.round\(Number\(activityPercent\(latestSpeakingResult\)\)\):null/);

  const start=dashboardSource.indexOf("function progressLessonData(");
  const end=dashboardSource.indexOf("function progressSkillRows(",start);
  assert.ok(start>=0&&end>start,"progressLessonData must exist");
  const reportHelpers=dashboardSource.slice(start,end);
  const sandbox={
    activityRecords:[{
      user_id:"student-1",lesson_id:"lesson-01",activity_type:"speaking",
      activity_key:"speaking-summary-1",activity_name:"แบบทดสอบการพูด",
      details:{speaking_assessment:true,speaking_test_score:4,speaking_test_max_score:4,speaking_test_percent:100},
      occurred_at:"2026-12-23T07:00:00.000Z",status:"practice_only"
    }],
    progress:[],
    lessons:[{id:"lesson-01",number:1,title:"你好",status:"published"}],
    user:{id:"student-1"},
    PROGRESS_REVIEW_TOTALS:{},
    DASHBOARD_TEST_CATEGORIES:["vocabulary","sentences","listening","conversation","reading"],
    window:{BirdCourseStore:{moduleData(lessonId,type){return type==="speaking"?{phrases:[1,2,3,4]}:{};}}},
    isSpeakingSummaryRow(row){return row?.speaking_assessment===true||row?.details?.speaking_assessment===true;},
    speakingReportScore(row){return Number(row?.details?.speaking_test_score??row?.score);},
    speakingReportPercent(row){return Number(row?.details?.speaking_test_percent??row?.percent);},
    activityPercent(row){return Number(row?.percent);},
    latestActivityRows(rows,keyOf){
      const ordered=[...(rows||[])].sort((a,b)=>new Date(b.occurred_at||b.completed_at||b.created_at||0)-new Date(a.occurred_at||a.completed_at||a.created_at||0));
      const seen=new Set();return ordered.filter(row=>{const key=String(keyOf(row)||"");if(!key||seen.has(key))return false;seen.add(key);return true;});
    },
    gamePerformanceSummary(){return {percent:null,played:0,expected:0,modeScores:[]};},
    getRow(){return null;},
    progressAverage(rows,selector){const values=rows.map(selector).filter(x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))).map(Number);return values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null;}
  };
  vm.runInNewContext(reportHelpers+";this.buildProgressLessonData=progressLessonData;",sandbox);
  const result=sandbox.buildProgressLessonData("lesson-01","student-1");
  assert.equal(result.speechAverage,100);
  assert.equal(result.speakingProgressPercent,100);
  assert.equal(result.speakingTestRows.length,1);
});
