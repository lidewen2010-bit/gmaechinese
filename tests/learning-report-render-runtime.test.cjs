const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const dashboard = fs.readFileSync(path.join(root, "dashboard.html"), "utf8");

test("Learning Report progress lesson data returns the latest speaking score without referencing a removed average variable", () => {
  assert.ok(!dashboard.includes("speechAverageRaw"), "removed speechAverageRaw must not be referenced");
  assert.match(dashboard, /speechAverage:latestSpeakingResult\?Math\.round\(Number\(activityPercent\(latestSpeakingResult\)\)\):null/);

  const start=dashboard.indexOf("function progressLessonData(");
  const end=dashboard.indexOf("function progressSkillRows(",start);
  assert.ok(start>=0&&end>start,"progressLessonData must exist");
  const reportHelpers=dashboard.slice(start,end);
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
