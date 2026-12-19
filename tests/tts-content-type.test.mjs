import test from "node:test";
import assert from "node:assert/strict";
import { isAudioContentType } from "../functions/api/tts.js";

test("accepts MP3 content types returned by Mandarin TTS", () => {
  assert.equal(isAudioContentType("audio/mpeg"), true);
  assert.equal(isAudioContentType("Audio/MPEG"), true);
  assert.equal(isAudioContentType("audio/mpeg; charset=binary"), true);
});

test("rejects non-audio responses", () => {
  assert.equal(isAudioContentType("application/json"), false);
  assert.equal(isAudioContentType("text/html"), false);
  assert.equal(isAudioContentType(""), false);
  assert.equal(isAudioContentType(null), false);
});
