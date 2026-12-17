/* BIRD CHINESE CLASS AI — shared, testable learning/report calculations */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BirdLearningCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const BANGKOK_UTC_OFFSET_MINUTES = 7 * 60;
  const DEFAULT_CUTOFF_MINUTES = 19 * 60;

  function parseISODate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const timestamp = Date.UTC(year, month - 1, day);
    const parsed = new Date(timestamp);
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) return null;
    return timestamp;
  }

  // 19:00 Asia/Bangkok is 12:00 UTC. Keep this conversion centralized so
  // Zoom import, individual reports, and automated tests use the same rule.
  function cutoffUtc(meetingDate, cutoffMinutes = DEFAULT_CUTOFF_MINUTES) {
    const dateTimestamp = parseISODate(meetingDate);
    if (dateTimestamp === null) return null;
    if (!Number.isInteger(cutoffMinutes) || cutoffMinutes < 0 || cutoffMinutes >= 24 * 60) {
      throw new RangeError("cutoffMinutes must be an integer from 0 to 1439");
    }
    const date = new Date(dateTimestamp);
    // Convert local Bangkok clock time to UTC by subtracting the UTC+7 offset.
    // Date.UTC normalizes negative or over-24-hour values across calendar days.
    const utcMinutes = cutoffMinutes - BANGKOK_UTC_OFFSET_MINUTES;
    return Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      Math.floor(utcMinutes / 60),
      utcMinutes % 60,
      0,
      0
    );
  }

  function clipAttendanceInterval(joinAt, leaveAt, meetingDate) {
    const cutoff = cutoffUtc(meetingDate);
    if (cutoff === null || !joinAt || !leaveAt) return null;
    const start = new Date(joinAt).getTime();
    const end = new Date(leaveAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    const clippedStart = Math.max(start, cutoff);
    return end > clippedStart ? [clippedStart, end] : null;
  }

  function mergeIntervalsSeconds(intervals) {
    const sorted = (Array.isArray(intervals) ? intervals : [])
      .filter(pair => Array.isArray(pair) && pair.length >= 2 &&
        Number.isFinite(Number(pair[0])) && Number.isFinite(Number(pair[1])) &&
        Number(pair[1]) > Number(pair[0]))
      .map(pair => [Number(pair[0]), Number(pair[1])])
      .sort((a, b) => a[0] - b[0]);
    if (!sorted.length) return 0;

    let start = sorted[0][0];
    let end = sorted[0][1];
    let total = 0;
    for (let index = 1; index < sorted.length; index += 1) {
      const current = sorted[index];
      if (current[0] <= end) {
        end = Math.max(end, current[1]);
      } else {
        total += end - start;
        start = current[0];
        end = current[1];
      }
    }
    total += end - start;
    return Math.max(0, Math.floor(total / 1000));
  }

  function mergeAttendanceSeconds(rows) {
    const intervals = (Array.isArray(rows) ? rows : [])
      .map(row => clipAttendanceInterval(row?.join_at, row?.leave_at, row?.meeting_date))
      .filter(Boolean);
    return mergeIntervalsSeconds(intervals);
  }

  function formatThaiDate(value) {
    const timestamp = parseISODate(String(value ?? "").slice(0, 10));
    if (timestamp === null) return "—";
    const date = new Date(timestamp + 12 * 60 * 60 * 1000);
    return new Intl.DateTimeFormat("th-TH", {
      timeZone: "Asia/Bangkok",
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  return Object.freeze({
    BANGKOK_UTC_OFFSET_MINUTES,
    DEFAULT_CUTOFF_MINUTES,
    parseISODate,
    cutoffUtc,
    clipAttendanceInterval,
    mergeIntervalsSeconds,
    mergeAttendanceSeconds,
    formatThaiDate
  });
});
