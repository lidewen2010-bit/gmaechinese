const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

const source = fs.readFileSync(path.join(__dirname, "..", "chinese-audio.js"), "utf8");

function loadAudio(userAgent, voices) {
  const utterances = [];
  let fallbackCalls = 0;
  const toast = { style: {}, setAttribute() {} };
  const speechSynthesis = {
    getVoices: () => voices,
    cancel() {},
    speak: utterance => utterances.push(utterance),
    addEventListener() {}
  };
  const document = {
    addEventListener() {},
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => toast,
    body: { appendChild() {} }
  };
  const SpeechSynthesisUtteranceMock = function (text) {
    this.text = text;
  };
  const window = {
    navigator: { userAgent },
    innerWidth: 390,
    innerHeight: 844,
    matchMedia: () => ({ matches: /Android|iPhone|Mobile/i.test(userAgent) }),
    speechSynthesis,
    SpeechSynthesisUtterance: SpeechSynthesisUtteranceMock,
    BirdPinyinAudio: {
      playPinyinFallback: async () => {
        fallbackCalls += 1;
        return true;
      }
    }
  };
  const context = {
    window,
    document,
    SpeechSynthesisUtterance: SpeechSynthesisUtteranceMock,
    setTimeout: () => 1,
    clearTimeout() {}
  };

  vm.runInNewContext(source, context, { filename: "chinese-audio.js" });
  return {
    audio: window.BirdChineseAudio,
    utterances,
    get fallbackCalls() { return fallbackCalls; }
  };
}

test("mobile retains its installed Mandarin voice and uses normal pacing", () => {
  const voice = { name: "Phone Mandarin", lang: "zh-CN", default: true };
  const player = loadAudio("Mozilla/5.0 Android Mobile", [voice]);

  player.audio.speak("你好", null, { rate: 0.82, pinyin: "nǐ hǎo" });

  assert.equal(player.utterances.length, 1);
  assert.equal(player.utterances[0].voice, voice);
  assert.equal(player.utterances[0].lang, "zh-CN");
  assert.equal(player.utterances[0].rate, 1.0);
  assert.equal(player.utterances[0].pitch, 1.0);
  assert.equal(player.utterances[0].volume, 1.0);
  assert.equal(player.fallbackCalls, 0);
});

test("desktop retains the existing voice and page-specific speech rate", () => {
  const voice = { name: "Desktop Mandarin", lang: "zh-CN", default: true };
  const player = loadAudio("Mozilla/5.0 Windows NT 10.0 Win64; x64", [voice]);

  player.audio.speak("你好", null, { rate: 0.86, pinyin: "nǐ hǎo" });

  assert.equal(player.utterances.length, 1);
  assert.equal(player.utterances[0].voice, voice);
  assert.equal(player.utterances[0].rate, 0.86);
  assert.equal(player.utterances[0].pitch, 1.0);
  assert.equal(player.utterances[0].volume, 1.0);
});

test("mobile without a Mandarin voice does not switch to stitched recorded syllables", () => {
  const player = loadAudio("Mozilla/5.0 Android Mobile", []);

  const result = player.audio.speak("你好", null, { rate: 0.86, pinyin: "nǐ hǎo" });

  assert.equal(result, false);
  assert.equal(player.utterances.length, 0);
  assert.equal(player.fallbackCalls, 0);
});

test("desktop keeps its existing recorded-audio fallback when no Mandarin voice exists", async () => {
  const player = loadAudio("Mozilla/5.0 Windows NT 10.0 Win64; x64", []);

  const result = player.audio.speak("你好", null, { pinyin: "nǐ hǎo" });
  await Promise.resolve();

  assert.equal(result, true);
  assert.equal(player.fallbackCalls, 1);
});
