"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const root = process.cwd();
const audioSource = fs.readFileSync(root + "/chinese-audio.js", "utf8");
const pinyinSource = fs.readFileSync(root + "/pinyin-audio-sequences.js", "utf8");

function loadChineseAudio(speechSynthesis) {
  const calls = [];
  const document = {
    addEventListener() {},
    querySelectorAll() { return []; },
    getElementById() { return null; },
    createElement() { return { style: {}, setAttribute() {} }; },
    body: { appendChild() {} }
  };
  const window = {
    BirdPinyinAudio: {
      playPinyinFallback(pinyin, button) {
        calls.push({ pinyin, button });
        return Promise.resolve(true);
      }
    }
  };
  if (speechSynthesis !== undefined) window.speechSynthesis = speechSynthesis;
  const context = {
    window,
    document,
    setTimeout() {},
    clearTimeout() {},
    SpeechSynthesisUtterance: function SpeechSynthesisUtterance(text) { this.text = text; }
  };
  vm.runInNewContext(audioSource, context, { filename: "chinese-audio.js" });
  return { api: window.BirdChineseAudio, calls };
}

test("uses recorded Audio-CMN syllables when the browser has no SpeechSynthesis", () => {
  const { api, calls } = loadChineseAudio(undefined);
  const button = { getAttribute(name) { return name === "data-pinyin" ? "nǐ hǎo" : null; } };

  const started = api.speak("你好", button);

  assert.equal(started, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pinyin, "nǐ hǎo");
});

test("uses recorded Audio-CMN syllables when no Mandarin voice is installed", () => {
  const speechSynthesis = {
    getVoices() { return [{ name: "English Voice", lang: "en-US" }]; },
    addEventListener() {},
    cancel() {},
    speak() {}
  };
  const { api, calls } = loadChineseAudio(speechSynthesis);
  const button = { getAttribute(name) { return name === "data-pinyin" ? "zài jiàn" : null; } };

  const started = api.speak("再见", button);

  assert.equal(started, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pinyin, "zài jiàn");
});

test("falls back to Pinyin attached to vocabulary audio buttons", () => {
  const vocabulary = fs.readFileSync(root + "/vocabulary.html", "utf8");
  assert.match(vocabulary, /data-say=.*?data-pinyin=/);
  assert.match(vocabulary, /pinyin-audio-sequences\.js/);
  assert.doesNotMatch(vocabulary, /list\.querySelectorAll\("\[data-say\]"\)/);
});

test("lesson grammar and phonetic cards pass their source Pinyin to audio", () => {
  const viewer = fs.readFileSync(root + "/lesson-viewer.js", "utf8");
  assert.match(viewer, /example\.pinyin \? ' data-pinyin=/);
  assert.match(viewer, /data-pinyin=\"'\+esc\(x\.p\)/);
});

test("Audio-CMN assets are pinned to the approved repository commit and served through the same-origin proxy", () => {
  const proxy = fs.readFileSync(root + "/functions/api/audio-cmn/[syllable].js", "utf8");
  assert.ok(pinyinSource.includes('AUDIO_COMMIT="3b48e380c5eb5d23c1d3d815d52c182a812c81c8"'));
  assert.ok(pinyinSource.includes('AUDIO_PROXY="/api/audio-cmn/"'));
  assert.ok(proxy.includes("hugolpz/audio-cmn"));
  assert.ok(proxy.includes("3b48e380c5eb5d23c1d3d815d52c182a812c81c8"));
  assert.ok(pinyinSource.includes("playPinyinFallback(pinyinText,button)"));
});
test("all pages that use central speech load the recorded Pinyin fallback", () => {
  const dashboard = fs.readFileSync(root + "/dashboard.html", "utf8");
  const lesson = fs.readFileSync(root + "/lesson.html", "utf8");
  const vocabulary = fs.readFileSync(root + "/vocabulary.html", "utf8");
  assert.match(dashboard, /pinyin-audio-sequences\.js/);
  assert.match(lesson, /pinyin-audio-sequences\.js/);
  assert.match(vocabulary, /pinyin-audio-sequences\.js/);
});
