"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../qa-core.js");

test("19:00 Bangkok cutoff is exactly 12:00 UTC for the selected meeting date", () => {
  assert.equal(core.cutoffUtc("2026-12-16"), Date.UTC(2026, 11, 16, 12, 0, 0));
});

test("attendance before 19:00 is excluded and time from 19:00 onward is counted", () => {
  const seconds = core.mergeAttendanceSeconds([
    { meeting_date: "2026-12-16", join_at: "2026-12-16T11:00:00.000Z", leave_at: "2026-12-16T13:00:00.000Z" }
  ]);
  assert.equal(seconds, 60 * 60);
});

test("a participant joining exactly at 19:00 receives the full eligible duration", () => {
  const seconds = core.mergeAttendanceSeconds([
    { meeting_date: "2026-12-16", join_at: "2026-12-16T12:00:00.000Z", leave_at: "2026-12-16T12:45:00.000Z" }
  ]);
  assert.equal(seconds, 45 * 60);
});

test("overlapping and duplicate Zoom intervals are merged instead of double counted", () => {
  const rows = [
    { meeting_date: "2026-12-16", join_at: "2026-12-16T12:00:00.000Z", leave_at: "2026-12-16T13:00:00.000Z" },
    { meeting_date: "2026-12-16", join_at: "2026-12-16T12:30:00.000Z", leave_at: "2026-12-16T13:30:00.000Z" },
    { meeting_date: "2026-12-16", join_at: "2026-12-16T12:00:00.000Z", leave_at: "2026-12-16T13:00:00.000Z" },
    { meeting_date: "2026-12-16", join_at: "2026-12-16T13:30:00.000Z", leave_at: "2026-12-16T14:00:00.000Z" }
  ];
  assert.equal(core.mergeAttendanceSeconds(rows), 2 * 60 * 60);
});

test("invalid, reversed, and entirely pre-cutoff intervals contribute zero seconds", () => {
  const rows = [
    { meeting_date: "2026-12-16", join_at: "2026-12-16T10:00:00.000Z", leave_at: "2026-12-16T11:59:59.000Z" },
    { meeting_date: "2026-12-16", join_at: "2026-12-16T13:00:00.000Z", leave_at: "2026-12-16T12:00:00.000Z" },
    { meeting_date: "not-a-date", join_at: "2026-12-16T12:00:00.000Z", leave_at: "2026-12-16T13:00:00.000Z" },
    { meeting_date: "2026-12-16", join_at: null, leave_at: "2026-12-16T13:00:00.000Z" }
  ];
  assert.equal(core.mergeAttendanceSeconds(rows), 0);
});

test("date-only parsing rejects invalid calendar dates and does not shift the day", () => {
  assert.equal(core.parseISODate("2026-12-16"), Date.UTC(2026, 11, 16));
  assert.equal(core.parseISODate("2026-02-30"), null);
  assert.equal(core.parseISODate("16/12/2026"), null);
  const formatted = core.formatThaiDate("2026-12-16");
  assert.match(formatted, /16/);
  assert.match(formatted, /2569/);
});

test("production files load and use the shared tested attendance core", () => {
  const root = path.resolve(__dirname, "..");
  const dashboard = fs.readFileSync(path.join(root, "dashboard.html"), "utf8");
  const zoom = fs.readFileSync(path.join(root, "zoom-attendance.js"), "utf8");
  const dateHelper = fs.readFileSync(path.join(root, "qa-core.js"), "utf8");
  assert.match(dashboard, /<script src=["']qa-core\.js/);
  assert.ok(dashboard.indexOf('qa-core.js') < dashboard.indexOf('zoom-attendance.js'));
  assert.match(dashboard, /window\.BirdLearningCore\.cutoffUtc\(date\)/);
  assert.match(dashboard, /window\.BirdLearningCore\.mergeAttendanceSeconds\(rows\)/);
  assert.match(zoom, /window\.BirdLearningCore\.cutoffUtc\(date\)/);
  assert.match(zoom, /window\.BirdLearningCore\.clipAttendanceInterval/);
  assert.match(zoom, /window\.BirdLearningCore\.mergeIntervalsSeconds/);
  assert.match(dateHelper, /timeZone: "Asia\/Bangkok"/);
});

test("homework save flow writes, reads back, and verifies every roster row", () => {
  const zoom = fs.readFileSync(path.resolve(__dirname, "../zoom-attendance.js"), "utf8");
  const schema = fs.readFileSync(path.resolve(__dirname, "../zoom-attendance-schema.sql"), "utf8");
  assert.match(zoom, /data-za-save-homework/);
  assert.match(zoom, /\.upsert\(batch,\{onConflict:"assignment_id,roster_id"\}\)/);
  assert.match(zoom, /const \{data:verifiedRows,error:verifyError\}/);
  assert.match(zoom, /verifiedIds\.size!==state\.roster\.length/);
  assert.match(schema, /create policy ["']Homework submissions: staff manage["']/);
  assert.match(schema, /create policy ["']Homework submissions: student read own["']/);
  assert.match(schema, /user_id = \(select auth\.uid\(\)\)/);
});

test("student homework read policy is enabled for assigned students and staff only can mutate", () => {
  const schema = fs.readFileSync(path.resolve(__dirname, "../zoom-attendance-schema.sql"), "utf8");
  assert.match(schema, /alter table public\.zoom_homework_submissions enable row level security/);
  assert.match(schema, /for all to authenticated\s+using \(public\.is_gmae_teacher\(\)\)\s+with check \(public\.is_gmae_teacher\(\)\)/);
  assert.match(schema, /for select to authenticated\s+using \(\s*user_id = \(select auth\.uid\(\)\)/);
});

test("responsive layout styles exist for mobile and tablet breakpoints", () => {
  const dashboard = fs.readFileSync(path.resolve(__dirname, "../dashboard.html"), "utf8");
  const zoomCss = fs.readFileSync(path.resolve(__dirname, "../zoom-attendance.css"), "utf8");
  const member = fs.readFileSync(path.resolve(__dirname, "../member.html"), "utf8");
  assert.match(dashboard, /@media\s*\(max-width:\s*720px\)/);
  assert.match(zoomCss, /@media\s*\(max-width:/);
  assert.match(member, /@media\s*\(max-width:/);
  assert.match(zoomCss, /\.za-table-wrap/);
});
