const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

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
    /allSpeakingTests\.length\?progressAverage\(allSpeakingTests,x=>activityPercent\(x\)\)/
  );
});

test("home dashboard keeps its speaking test percentage topic", () => {
  assert.match(dashboard, /key:"speaking",label:"แบบทดสอบการพูด"/);
  assert.match(dashboard, /key:"speaking_practice",label:"ฝึกพูดประโยค"/);
});
