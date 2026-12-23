const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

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
  assert.match(source, //Math\\\.round\\\(speaking\\\.percent\\\)\\\+'%'//);
  assert.match(source, /ผลสอบพูด '\+s\.speakingAttempts\+' ครั้ง/);
  assert.match(source, /Practice Only/);
});

test("the five-category average remains separate from speaking scores", () => {
  assert.match(source, /latestByCategory=CATEGORIES\.map/);
  assert.match(source, /const avg=latestByCategory\.length\?Math\.round\(latestByCategory\.reduce/);
  assert.match(source, /คะแนนเฉลี่ยจากผลล่าสุด '\+CATEGORIES\.length\+' หมวด \(แยกจากคะแนนพูด\)/);
});

test("returning from the speaking assessment refreshes the current user's speaking history", () => {
  assert.match(source, /mountAssessment\(root,availableLessons,userId,async\(\)=>\{[\s\S]*?BirdActivityStore\.list\("speaking"\)/);
});
