"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const root = process.cwd();
const mobileSource = fs.readFileSync(root + "/mobile-pinyin-audio.js", "utf8");
const pronunciationSource = fs.readFileSync(root + "/mandarin-pronunciation.js", "utf8");
const chineseAudioSource = fs.readFileSync(root + "/chinese-audio.js", "utf8");

function loadPinyinAudio(userAgent) {
  const window = {
    navigator: { userAgent: userAgent || "" },
    addEventListener() {},
    matchMedia() { return { matches: false }; }
  };
  const document = { readyState:"loading", addEventListener() {}, querySelectorAll() { return []; } };
  vm.runInNewContext(pronunciationSource, { window }, { filename: "mandarin-pronunciation.js" });
  vm.runInNewContext(mobileSource, { window, document, Audio: function Audio() {} }, { filename: "mobile-pinyin-audio.js" });
  return window.BirdMobilePinyinAudio;
}

function loadChineseAudio({ userAgent, voices, mobileRate = 1.0 }) {
  const fallbackCalls = [];
  const speechCalls = [];
  const speechUtterances = [];
  const speechSynthesis = {
    getVoices() { return voices || []; },
    addEventListener() {},
    cancel() {},
    speak(utterance) { speechCalls.push(utterance.text); speechUtterances.push(utterance); }
  };
  const window = {
    navigator: { userAgent: userAgent || "" },
    speechSynthesis,
    BirdMobilePinyinAudio: {
      isMobileAudioDevice() { return /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent || ""); },
      playPinyinFallback(pinyin, button, options = {}) {
        fallbackCalls.push({ pinyin, button, options });
        return Promise.resolve(true);
      },
      getPlaybackRate() { return mobileRate; }
    }
  };
  const document = {
    readyState:"loading",
    addEventListener() {},
    querySelectorAll() { return []; },
    getElementById() { return null; },
    createElement() { return { style: {}, setAttribute() {}, addEventListener() {} }; },
    body: { appendChild() {} }
  };
  function SpeechSynthesisUtterance(text) { this.text = text; }
  window.SpeechSynthesisUtterance = SpeechSynthesisUtterance;
  vm.runInNewContext(chineseAudioSource, {
    window, document, SpeechSynthesisUtterance,
    setTimeout() {}, clearTimeout() {}
  }, { filename: "chinese-audio.js" });
  return { api: window.BirdChineseAudio, fallbackCalls, speechCalls, speechUtterances };
}

test("connected third tones in 你好 use second tone then third tone", () => {
  const api = loadPinyinAudio("Android");
  const steps = api.parsePinyinSteps("nǐ hǎo");
  assert.deepEqual(Array.from(steps, x => x.candidates[0]), ["ni2", "hao3"]);
});

test("third-tone chains apply sandhi to all syllables except the last", () => {
  const api = loadPinyinAudio("Android");
  const steps = api.parsePinyinSteps("wǒ yě hěn hǎo", true, { hanzi: "我也很好" });
  assert.deepEqual(Array.from(steps, x => x.candidates[0]), ["wo2", "ye3", "hen2", "hao3"]);
  const unresolved = api.parsePinyinSteps("wǒ yě hěn hǎo");
  assert.deepEqual(Array.from(unresolved, x => x.candidates[0]), ["wo3", "ye3", "hen3", "hao3"]);
});

test("mobile neutral-tone phrases use exact Audio-CMN HSK word clips", () => {
  const api = loadPinyinAudio("Android");
  const steps = api.parsePinyinSteps("nǐ hǎo ma", true, { hanzi: "你好吗" });
  assert.deepEqual(Array.from(steps, step => step.candidates[0]), ["ni2", "hao3", "word-5417"]);
  assert.equal(steps[2].surfaceTone, 5);
  const word = api.parsePinyinSteps("māma", true, { hanzi: "妈妈" });
  assert.deepEqual(Array.from(word, step => step.candidates[0]), ["word-59885988"]);
  const neutralGe = api.parsePinyinSteps("nǎ ge", true, { hanzi: "哪个" });
  assert.deepEqual(Array.from(neutralGe, step => step.candidates[0]), ["word-54ea4e2a"]);
  assert.equal(neutralGe.length, 1);
  assert.equal(neutralGe[0].surfaceTone, 5);
  assert.equal(neutralGe[0].audioWord, "哪个");
  const examples = [
    ["tóufa", "头发", ["word-593453d1"]],
    ["nàme", "那么", ["word-90a34e48"]],
    ["hēi de", "黑的", ["hei1", "word-7684"]],
    ["gēge", "哥哥", ["word-54e554e5"]],
    ["lái ba", "来吧", ["lai2", "word-5427"]],
    ["mèimei", "妹妹", ["word-59b959b9"]]
  ];
  for (const [pinyin, hanzi, expected] of examples) {
    const steps = api.parsePinyinSteps(pinyin, true, { hanzi });
    assert.deepEqual(Array.from(steps, step => step.candidates[0]), expected, hanzi);
  }
});

test("不 changes to second tone before a fourth tone", () => {
  const api = loadPinyinAudio("Android");
  const steps = api.parsePinyinSteps("bù shì");
  assert.deepEqual(Array.from(steps, x => x.candidates[0]), ["bu2", "shi4"]);
});

test("一 changes by following tone, while ordinal 第一 keeps tone one", () => {
  const api = loadPinyinAudio("Android");
  assert.deepEqual(Array.from(api.parsePinyinSteps("yī bēi"), x => x.candidates[0]), ["yi4", "bei1"]);
  assert.deepEqual(Array.from(api.parsePinyinSteps("yí gè"), x => x.candidates[0]), ["yi2", "ge4"]);
  assert.deepEqual(Array.from(api.parsePinyinSteps("dì yī"), x => x.candidates[0]), ["di4", "yi1"]);
});

test("desktop Pinyin fallback preserves the original lexical tones", () => {
  const api = loadPinyinAudio("Windows");
  const steps = api.parsePinyinSteps("nǐ hǎo", false);
  assert.deepEqual(Array.from(steps, x => x.candidates[0]), ["ni3", "hao3"]);
});

test("comma creates a pause boundary so tone sandhi does not cross punctuation", () => {
  const api = loadPinyinAudio("Android");
  const steps = api.parsePinyinSteps("nǐ hǎo, wǒ hěn hǎo");
  assert.deepEqual(Array.from(steps, x => x.candidates[0]), ["ni2", "hao3", "wo3", "hen3", "hao3"]);
  assert.equal(steps[1].pauseAfterSeconds, 0.15);
});

test("mobile device detection selects the mobile playback path", () => {
  assert.equal(loadPinyinAudio("Mozilla/5.0 (Linux; Android 14) Mobile").isMobileAudioDevice(), true);
  assert.equal(loadPinyinAudio("Mozilla/5.0 (Windows NT 10.0; Win64; x64)").isMobileAudioDevice(), false);
});

test("mobile uses the same browser Mandarin TTS voice path as Desktop", () => {
  const { api, fallbackCalls, speechCalls, speechUtterances } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile",
    voices: [{ name: "Mandarin", lang: "zh-CN" }]
  });
  const button = { getAttribute(name) { return name === "data-pinyin" ? "nǐ hǎo" : null; } };
  assert.equal(api.speak("你好", button), true);
  assert.equal(fallbackCalls.length, 0);
  assert.deepEqual(speechCalls, ["你好"]);
  assert.equal(speechUtterances[0].voice.name, "Mandarin");
  assert.equal(speechUtterances[0].rate, 1.0);
  assert.equal(speechUtterances[0].pitch, 1.0);
  assert.equal(speechUtterances[0].volume, 1.0);
});

test("mobile uses recorded Mandarin fallback when no system Mandarin voice is installed", () => {
  const { api, fallbackCalls, speechCalls } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile",
    voices: []
  });
  const button = { getAttribute(name) { return name === "data-pinyin" ? "nǐ hǎo" : null; } };
  assert.equal(api.speak("你好", button), true);
  assert.equal(fallbackCalls.length, 1);
  assert.equal(fallbackCalls[0].pinyin, "nǐ hǎo");
  assert.equal(fallbackCalls[0].button, button);
  assert.equal(fallbackCalls[0].options.hanzi, "你好");
  assert.equal(fallbackCalls[0].options.tokens, null);
  assert.equal(fallbackCalls[0].options.rate, undefined);
  assert.deepEqual(speechCalls, []);
});

test("English-only system voices are rejected for Mandarin speech", () => {
  const { api, fallbackCalls, speechCalls } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile",
    voices: [{ name: "English", lang: "en-US" }]
  });
  const button = { getAttribute(name) { return name === "data-pinyin" ? "nǐ hǎo" : null; } };
  assert.equal(api.bestVoice(), null);
  assert.equal(api.speak("你好", button), true);
  assert.equal(fallbackCalls.length, 1);
  assert.deepEqual(speechCalls, []);
});

test("Desktop page playback rate is passed to shared Pinyin fallback", () => {
  const { api, fallbackCalls, speechCalls } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    voices: []
  });
  const button = {
    getAttribute(name) {
      if (name === "data-pinyin") return "nǐ hǎo";
      return null;
    }
  };
  assert.equal(api.speak("你好", button, { rate: 0.86 }), true);
  assert.equal(fallbackCalls.length, 1);
  assert.equal(fallbackCalls[0].options.rate, 0.86);
  assert.deepEqual(speechCalls, []);
});

test("mobile speed selector controls the rate of the same phrase-level TTS voice", () => {
  const { api, fallbackCalls, speechUtterances } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile",
    voices: [{ name: "Mandarin", lang: "zh-CN" }],
    mobileRate: 1.3
  });
  assert.equal(api.speak("你好"), true);
  assert.equal(fallbackCalls.length, 0);
  assert.equal(speechUtterances[0].rate, 1.3);
});

test("long native TTS phrases are split without dropping or duplicating characters", () => {
  const { api } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile",
    voices: [{ name: "Mandarin", lang: "zh-CN" }]
  });
  const text = "今天我们学习中文。请大家认真听老师朗读，然后再跟着老师一起练习。";
  const chunks = api.splitSpeechChunks(text, 12);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(""), text);
  assert.ok(chunks.every(chunk => chunk.length > 0 && chunk.length <= 12));
});

test("desktop keeps its original browser voice path and default rate unchanged", () => {
  const { api, fallbackCalls, speechCalls, speechUtterances } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    voices: [{ name: "Mandarin", lang: "zh-CN" }]
  });
  const button = { getAttribute(name) { return name === "data-pinyin" ? "nǐ hǎo" : null; } };
  api.speak("你好", button);
  assert.equal(api.isMobileAudioDevice(), false);
  assert.ok(api.bestVoice());
  assert.equal(fallbackCalls.length, 0);
  assert.deepEqual(speechCalls, ["你好"]);
  assert.equal(speechUtterances[0].rate, 0.92);
  assert.equal(speechUtterances[0].pitch, 1.0);
  assert.equal(speechUtterances[0].volume, 1.0);
});

test("desktop keeps caller-provided page rate unchanged", () => {
  const { api, speechUtterances } = loadChineseAudio({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    voices: [{ name: "Mandarin", lang: "zh-CN" }]
  });
  api.speak("你好", null, { rate: 0.86 });
  assert.equal(speechUtterances[0].rate, 0.86);
});

test("mobile audio decodes from the same-origin cache proxy and retains the fixed Audio-CMN source", () => {
  const proxy = fs.readFileSync(root + "/functions/api/audio-cmn/[syllable].js", "utf8");
  assert.match(mobileSource, /AUDIO_PROXY="\/api\/audio-cmn\//);
  assert.match(proxy, /raw\.githubusercontent\.com\/hugolpz\/audio-cmn/);
  assert.match(proxy, /3b48e380c5eb5d23c1d3d815d52c182a812c81c8/);
  assert.match(proxy, /max-age=86400/);
});

test("mobile splits joined Pinyin syllables inside common vocabulary words", () => {
  const api = loadPinyinAudio("Android");
  const cases = [
    ["bàba", ["ba4", "ba5"]],
    ["tóufa", ["tou2", "fa5"]],
    ["yǎnjing", ["yan3", "jing5"]],
    ["gāoxìng", ["gao1", "xing4"]],
    ["xióngmāo", ["xiong2", "mao1"]],
    ["ni3hao3", ["ni3", "hao3"]]
  ];
  for (const [word, expected] of cases) {
    const actual = Array.from(api.parsePinyinSteps(word, false), step => step.candidates[0]);
    assert.deepEqual(actual, expected, word);
  }
});

test("mobile does not play a partial phrase when one recorded syllable is missing", async () => {
  const requested = [];
  const played = [];
  const window = {
    navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" },
    matchMedia() { return { matches: true }; }
  };
  const document = {
    readyState: "loading",
    addEventListener() {},
    createElement() { return { style: {}, setAttribute() {}, addEventListener() {} }; },
    body: { appendChild() {} },
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  const fetch = async url => {
    requested.push(String(url));
    const exists = !String(url).endsWith("/hao3");
    return {
      ok: exists,
      headers: { get() { return exists ? "audio/mpeg" : "text/plain"; } }
    };
  };
  function MockAudio(url) {
    this.url = String(url);
    this.play = () => { played.push(this.url); return Promise.resolve(); };
    this.pause = () => {};
  }
  vm.runInNewContext(pronunciationSource, { window }, { filename: "mandarin-pronunciation.js" });
  vm.runInNewContext(mobileSource, {
    window, document, fetch, Audio: MockAudio, setTimeout
  }, { filename: "mobile-pinyin-audio.js" });
  const button = {
    dataset: {}, textContent: "🔊 ฟังเสียง",
    setAttribute() {}, removeAttribute() {}
  };
  const result = await window.BirdMobilePinyinAudio.playPinyinFallback("nǐ hǎo", button);
  assert.equal(result, false);
  assert.deepEqual(requested, ["/api/audio-cmn/ni2", "/api/audio-cmn/hao3"]);
  assert.deepEqual(played, []);
});

test("lesson grammar example audio buttons include the visible Pinyin for mobile fallback", () => {
  const lessonViewerSource = fs.readFileSync(root + "/lesson-viewer.js", "utf8");
  assert.ok(lessonViewerSource.includes("audioPinyin ? ' data-pinyin="));
});

test("mobile playback uses normal speed and a short inter-syllable gap", () => {
  assert.match(mobileSource, /const DEFAULT_MOBILE_RATE=1\.0/);
  assert.match(mobileSource, /source\.playbackRate\.value=stepRate/);
  assert.match(mobileSource, /const MOBILE_GAP_SECONDS=0\.025/);
  assert.match(mobileSource, /source\.start\(startAt\)/);
  assert.match(mobileSource, /Promise\.all\(steps\.map/);
});

test("mobile speed control offers slow, normal and faster presets and accepts valid selections", () => {
  const api = loadPinyinAudio("Android");
  assert.deepEqual(Array.from(api.getSupportedPlaybackRates()), [0.75, 0.9, 1.0, 1.15, 1.3, 1.5]);
  assert.equal(api.getPlaybackRate(), 1.0);
  assert.equal(api.setPlaybackRate(0.75), 0.75);
  assert.equal(api.getPlaybackRate(), 0.75);
  assert.equal(api.setPlaybackRate(1.3), 1.3);
  assert.equal(api.getPlaybackRate(), 1.3);
  assert.equal(api.setPlaybackRate(2.0), 1.0);
});

test("mobile Web Audio fetches sandhi-correct syllables and schedules them with a short gap", async () => {
  const starts = [];
  const requested = [];
  class MockAudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 0.2;
      this.destination = {};
    }
    resume() { this.state = "running"; return Promise.resolve(); }
    async decodeAudioData() {
      const samples = new Float32Array(100);
      samples.fill(0.05);
      return {
        duration: 0.2,
        numberOfChannels: 1,
        length: samples.length,
        sampleRate: 48000,
        getChannelData() { return samples; }
      };
    }
    createBufferSource() {
      return {
        playbackRate: { value: 1 },
        connect() {},
        disconnect() {},
        start(time) { starts.push({ time, rate: this.playbackRate.value }); },
        stop() {}
      };
    }
  }
  const window = {
    navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" },
    AudioContext: MockAudioContext,
    matchMedia() { return { matches: true }; }
  };
  const document = {
    addEventListener() {},
    querySelectorAll() { return []; }
  };
  const fetch = async url => {
    requested.push(String(url));
    return {
      ok: true,
      headers: { get() { return "audio/mpeg"; } },
      async arrayBuffer() { return new ArrayBuffer(12); }
    };
  };
  vm.runInNewContext(pronunciationSource, { window }, { filename: "mandarin-pronunciation.js" });
  vm.runInNewContext(mobileSource, { window, document, fetch, Audio: function Audio() {}, setTimeout }, {
    filename: "mobile-pinyin-audio.js"
  });
  const button = {
    dataset: {},
    textContent: "🔊 ฟังเสียง",
    setAttribute() {},
    removeAttribute() {}
  };
  const ok = await window.BirdMobilePinyinAudio.playPinyinFallback("nǐ hǎo", button);
  assert.equal(ok, true);
  assert.deepEqual(requested, ["/api/audio-cmn/ni2", "/api/audio-cmn/hao3"]);
  assert.equal(starts.length, 2);
  assert.equal(starts[0].rate, 1.0);
  const expectedGap = (0.2 / 1.0) + 0.025;
  assert.ok(Math.abs((starts[1].time - starts[0].time) - expectedGap) < 0.00001);
});

test("same-origin Audio-CMN route serves only allowlisted MP3 syllables", async () => {
  const proxySource = fs.readFileSync(root + "/functions/api/audio-cmn/[syllable].js", "utf8");
  const executable = proxySource
    .replace("export async function onRequestGet", "async function onRequestGet")
    + "\nglobalThis.__testOnRequestGet = onRequestGet;";
  const requests = [];
  const context = {
    fetch: async url => {
      requests.push(String(url));
      return new Response("mock-mp3", {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" }
      });
    },
    Response
  };
  vm.runInNewContext(executable, context);
  const response = await context.__testOnRequestGet({ params: { syllable: "ni2" } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "audio/mpeg");
  assert.match(response.headers.get("cache-control"), /max-age=86400/);
  assert.equal(requests.length, 1);
  assert.match(requests[0], /cmn-ni2\.mp3$/);

  const neutral = await context.__testOnRequestGet({ params: { syllable: "word-5417" } });
  assert.equal(neutral.status, 200);
  assert.equal(neutral.headers.get("x-bird-audio-source"), "Audio-CMN-HSK-Word");
  assert.match(requests[1], /18k-abr\/hsk\/cmn-%E5%90%97\.mp3$/);

  const hair = await context.__testOnRequestGet({ params: { syllable: "word-593453d1" } });
  assert.equal(hair.status, 200);
  assert.match(requests[2], /18k-abr\/hsk\/cmn-%E5%A4%B4%E5%8F%91\.mp3$/);

  const sibling = await context.__testOnRequestGet({ params: { syllable: "word-54e554e5" } });
  assert.equal(sibling.status, 200);
  assert.match(requests[3], /18k-abr\/hsk\/cmn-%E5%93%A5%E5%93%A5\.mp3$/);

  const which = await context.__testOnRequestGet({ params: { syllable: "word-54ea4e2a" } });
  assert.equal(which.status, 200);
  assert.match(requests[4], /18k-abr\/hsk\/cmn-%E5%93%AA%E4%B8%AA\.mp3$/);

  const recognition = await context.__testOnRequestGet({ params: { syllable: "word-8ba48bc6" } });
  assert.equal(recognition.status, 200);
  assert.match(requests[5], /18k-abr\/hsk\/cmn-%E8%AE%A4%E8%AF%86\.mp3$/);

  const invalid = await context.__testOnRequestGet({ params: { syllable: "../secret" } });
  assert.equal(invalid.status, 400);
  const unapprovedWord = await context.__testOnRequestGet({ params: { syllable: "word-4e2d" } });
  assert.equal(unapprovedWord.status, 400);
  assert.equal(requests.length, 6);
});

test("student pages reference the current audio assets", () => {
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  const lessonHtml = fs.readFileSync(root + "/lesson.html", "utf8");
  const vocabularyHtml = fs.readFileSync(root + "/vocabulary.html", "utf8");
  assert.match(dashboardHtml, /mobile-pinyin-audio\.js\?v=20261225-ti4-aspirated-1/);
  assert.match(lessonHtml, /mobile-pinyin-audio\.js\?v=20261225-ti4-aspirated-1/);
  assert.match(vocabularyHtml, /mobile-pinyin-audio\.js\?v=20261225-ti4-aspirated-1/);
  assert.match(lessonHtml, /mandarin-pronunciation\.js\?v=20261225-hanzi-pinyin-fallback-1/);
  assert.match(lessonHtml, /chinese-audio\.js\?v=20261225-hanzi-pinyin-fallback-1/);
  assert.match(lessonHtml, /lesson-viewer\.js\?v=20261225-ch5-grammar-audio-pinyin-2/);
  assert.match(lessonHtml, /pinyin-audio-sequences\.js\?v=20261224-neutral-le-rate-2/);
});

test("review vocabulary speaker buttons include Pinyin for recorded fallback", async () => {
  const reviewSource = fs.readFileSync(root + "/review.js", "utf8");
  const reviewRoot = {
    innerHTML: "",
    querySelector() { return { addEventListener() {} }; },
    querySelectorAll() { return []; }
  };
  const window = {
    BirdCourseDefaultLessonId: "",
    BirdCourseStore: { moduleData() { return null; } },
    BirdActivityStore: { isConfigured() { return false; } }
  };
  const localStorage = {
    getItem() { return null; },
    setItem() {}
  };
  vm.runInNewContext(reviewSource, { window, localStorage }, {
    filename: "review.js"
  });
  await window.BirdReview.mount(
    reviewRoot,
    [{ id: "lesson-01", status: "published", number: 1, title: "你好" }],
    "test-student"
  );
  assert.match(reviewRoot.innerHTML, /你好/);
  assert.ok(reviewSource.includes("data-say=\"'+esc(word.h)+'\" data-pinyin=\"'+esc(word.p)+'\""));
});

test("mobile speed panel starts collapsed and can be expanded or collapsed accessibly", () => {
  assert.match(mobileSource, /panel\.classList\.add\("is-collapsed"\)/);
  assert.match(mobileSource, /data-speed-toggle/);
  assert.match(mobileSource, /aria-expanded="false"/);
  assert.match(mobileSource, /panel\.classList\.toggle\("is-collapsed"\)/);
  assert.match(mobileSource, /formatMobileRate\(mobileRate\)/);
  assert.match(mobileSource, /\.is-collapsed[\s\S]*\.speed-actions\{display:none\}/);
});

test("collapsed mobile speed control keeps the current rate visible and refreshes page cache", () => {
  assert.ok(mobileSource.includes("🔊 ${formatMobileRate(mobileRate)}×"));
  for (const file of ["dashboard.html", "lesson.html", "vocabulary.html"]) {
    const html = fs.readFileSync(root + "/" + file, "utf8");
    assert.match(html, /mobile-pinyin-audio\.js\?v=/);
  }
});

test("mobile phonetic audio sequences use the shared Web Audio player", async () => {
  const starts = [];
  const requested = [];
  class MockAudioContext {
    constructor() { this.state = "running"; this.currentTime = 1; this.destination = {}; }
    resume() { this.state = "running"; return Promise.resolve(); }
    async decodeAudioData() {
      const samples = new Float32Array(100); samples.fill(0.05);
      return {
        duration: 0.2, numberOfChannels: 1, length: samples.length, sampleRate: 48000,
        getChannelData() { return samples; }
      };
    }
    createBufferSource() {
      return {
        playbackRate: { value: 1 }, connect() {}, disconnect() {},
        start(time) { starts.push({ time, rate: this.playbackRate.value }); }, stop() {}
      };
    }
  }
  const window = {
    navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" },
    AudioContext: MockAudioContext,
    matchMedia() { return { matches: true }; }
  };
  const document = {
    readyState: "loading", addEventListener() {},
    createElement() { return { style: {}, setAttribute() {}, addEventListener() {} }; },
    body: { appendChild() {} }, getElementById() { return null; },
    querySelector() { return null; }, querySelectorAll() { return []; }
  };
  const fetch = async url => {
    requested.push(String(url));
    return {
      ok: true,
      headers: { get() { return "audio/mpeg"; } },
      async arrayBuffer() { return new ArrayBuffer(12); }
    };
  };
  vm.runInNewContext(pronunciationSource, { window }, { filename: "mandarin-pronunciation.js" });
  vm.runInNewContext(mobileSource, { window, document, fetch, Audio: function Audio() {}, setTimeout }, {
    filename: "mobile-pinyin-audio.js"
  });
  assert.equal(typeof window.BirdMobilePinyinAudio.playAudioSequence, "function");
  const button = { dataset: {}, textContent: "🔊 ฟังเสียง bō", setAttribute() {}, removeAttribute() {} };
  const ok = await window.BirdMobilePinyinAudio.playAudioSequence(["bo1", "po1"], button);
  assert.equal(ok, true);
  assert.deepEqual(requested, ["/api/audio-cmn/bo1", "/api/audio-cmn/po1"]);
  assert.equal(starts.length, 2);
  assert.equal(starts[0].rate, 1.0);
});

test("phonetic card clicks route through mobile Web Audio and preserve pause/resume", async () => {
  const sequenceSource = fs.readFileSync(root + "/pinyin-audio-sequences.js", "utf8");
  let clickHandler = null;
  const mobileCalls = [];
  const mobilePlayer = {
    isMobileAudioDevice() { return true; },
    async playAudioSequence(files, button) {
      mobileCalls.push({ files, button });
      button.setAttribute("aria-busy", "true");
      button.dataset.audioPaused = "false";
      return true;
    },
    pause() { mobileCalls.push({ action: "pause" }); },
    resume() { mobileCalls.push({ action: "resume" }); }
  };
  const button = {
    dataset: { audioSeq: "bo1,po1" },
    hasAttribute() { return false; },
    setAttribute() {},
    textContent: "🔊 ฟังเสียง bō"
  };
  const document = {
    addEventListener(type, callback) { if (type === "click") clickHandler = callback; },
    querySelector() { return null; }
  };
  vm.runInNewContext(sequenceSource, {
    window: { BirdMobilePinyinAudio: mobilePlayer },
    document, Audio: function Audio() {},
    fetch: async () => ({ ok: true, headers: { get() { return "audio/mpeg"; } } })
  }, { filename: "pinyin-audio-sequences.js" });
  assert.equal(typeof clickHandler, "function");
  await clickHandler({ target: { closest() { return button; } } });
  assert.equal(mobileCalls.length, 1);
  assert.deepEqual(Array.from(mobileCalls[0].files), ["bo1", "po1"]);
  assert.equal(mobileCalls[0].button, button);

  button.hasAttribute = name => name === "aria-busy";
  button.dataset.audioPaused = "false";
  await clickHandler({ target: { closest() { return button; } } });
  assert.equal(mobileCalls[mobileCalls.length - 1].action, "pause");
  button.dataset.audioPaused = "true";
  await clickHandler({ target: { closest() { return button; } } });
  assert.equal(mobileCalls[mobileCalls.length - 1].action, "resume");
});

test("lesson phonetic practice cards use Pinyin-derived recorded audio rather than TTS-only Hanzi", () => {
  const lessonViewerSource = fs.readFileSync(root + "/lesson-viewer.js", "utf8");
  assert.match(lessonViewerSource, /toAudioSequenceAttribute\(item\.pinyin,\{hanzi:practiceHanzi/);
  assert.match(lessonViewerSource, /data-audio-seq=/);
  assert.match(lessonViewerSource, /data-say=.*data-pinyin=/);
  assert.match(lessonViewerSource, /audioSeq\s*\?/);
});

test("lesson page refreshes pronunciation and viewer assets for Pinyin-driven practice audio", () => {
  const html = fs.readFileSync(root + "/lesson.html", "utf8");
  assert.match(html, /mandarin-pronunciation\.js\?v=20261225-hanzi-pinyin-fallback-1/);
  assert.match(html, /lesson-viewer\.js\?v=20261225-ch5-grammar-audio-pinyin-2/);
});

test("lesson assessment pass threshold is 50 percent in the UI and database migration", () => {
  const lessonViewerSource = fs.readFileSync(root + "/lesson-viewer.js", "utf8");
  const migrationSource = fs.readFileSync(
    root + "/supabase/migrations/20261219101848_set_assessment_pass_threshold_50_percent.sql",
    "utf8"
  );
  assert.match(lessonViewerSource, /LESSON_ASSESSMENT_PASS_THRESHOLD\s*=\s*50/);
  assert.match(lessonViewerSource, /Number\(item\.percent\)>=LESSON_ASSESSMENT_PASS_THRESHOLD/);
  assert.match(lessonViewerSource, /อย่างน้อย '\+LESSON_ASSESSMENT_PASS_THRESHOLD\+'%/);
  assert.doesNotMatch(lessonViewerSource, /80%|percent\)>=80/);
  assert.match(migrationSource, /v_percent>=50/);
  assert.match(migrationSource, /coalesce\(result\.percent,0\)>=50/);
  assert.match(migrationSource, /'threshold_percent',50/);
  assert.match(migrationSource, /reclassified_under_threshold_percent/);
});

test("listening quiz and speaking example use the shared Pinyin-aware player", () => {
  const speakingSource = fs.readFileSync(root + "/speaking.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  assert.match(speakingSource, /function pinyinForAudioItem\(item\)/);
  assert.match(speakingSource, /function playMandarinItem\(item,button,callbacks=\{\}\)/);
  assert.match(speakingSource, /const pinyin=pinyinForAudioItem\(item\)/);
  assert.match(speakingSource, /playMandarinItem\(q,button/);
  assert.match(speakingSource, /playMandarinItem\(current,root/);
  assert.match(dashboardHtml, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("mobile listening assessment uses recorded Pinyin audio directly without requiring Mandarin TTS", () => {
  const speakingSource = fs.readFileSync(root + "/speaking.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  assert.match(speakingSource, /function playMandarinItem\(item,button,callbacks=\{\}\)/);
  assert.match(speakingSource, /const pinyin=pinyinForAudioItem\(item\)/);
  assert.match(speakingSource, /if\(isMobile\)\{/);
  assert.ok(speakingSource.includes("const playback=player.playPinyinFallback(pinyin,button,{hanzi,rate});"));
  assert.match(speakingSource, /playMandarinItem\(q,button/);
  assert.match(speakingSource, /playMandarinItem\(current,root/);
  assert.ok(speakingSource.includes("return window.BirdChineseAudio.speak(hanzi,button,{rate,hanzi,pinyin,onStart,onStatus});"));
  assert.match(dashboardHtml, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("Android listening playback is detected independently of the mobile player and never falls back to TTS", () => {
  const speakingSource = fs.readFileSync(root + "/speaking.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  const headersSource = fs.readFileSync(root + "/_headers", "utf8");
  assert.match(speakingSource, /const userAgent=String\(window\.navigator\?\.userAgent\|\|""\)/);
  assert.match(speakingSource, /\/Android\|iPhone\|iPad\|iPod\|Mobile\/i\.test\(userAgent\)/);
  assert.match(speakingSource, /if\(isMobile\)\{/);
  assert.match(speakingSource, /ข้อมูลพินอินของเสียงข้อนี้ไม่ครบ/);
  assert.match(speakingSource, /เครื่องเล่นเสียงบันทึกของมือถือยังโหลดไม่สำเร็จ/);
  assert.match(speakingSource, /const player=mobilePlayer\|\|window\.BirdPinyinAudio/);
  assert.match(dashboardHtml, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
  assert.match(headersSource, /\/speaking\.js\*[\s\S]*?Cache-Control: no-store/);
  assert.match(headersSource, /\/mobile-pinyin-audio\.js\*[\s\S]*?Cache-Control: no-store/);
});

test("listening assessment uses published listening tests and submits selected indexes to the verified RPC", () => {
  const speakingSource = fs.readFileSync(root + "/speaking.js", "utf8");
  const studentActivitySource = fs.readFileSync(root + "/student-activity.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  assert.match(speakingSource, /moduleData\(lessonId,"assessment"\)/);
  assert.match(speakingSource, /assessmentModule\?\.tests\?\.listening/);
  assert.match(speakingSource, /choices\.map\(\(choice,index\)/);
  assert.match(speakingSource, /state\.answers\[state\.index\]=selected/);
  assert.match(speakingSource, /submit\(lessonId,"listening",state\.answers\)/);
  assert.match(speakingSource, /ตรวจคะแนนจากฐานข้อมูล/);
  assert.doesNotMatch(speakingSource, /state\.correct=state\.selected===state\.index/);
  assert.ok(studentActivitySource.includes('client.rpc("submit_lesson_assessment",{p_lesson_id:String(lessonId),p_category:String(category),p_answers:selectedIndexes})'));
  assert.match(dashboardHtml, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("test-center listening audio supplies Pinyin to the direct mobile recording player", () => {
  const testCenterSource = fs.readFileSync(root + "/tests.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  assert.match(testCenterSource, /function pinyinForAssessmentQuestion\(question\)/);
  assert.match(testCenterSource, /moduleData\(lessonId,"game"\)/);
  assert.match(testCenterSource, /mobilePlayer\.playPinyinFallback\(pinyin,button,\{hanzi,rate:1\.0\}\)/);
  assert.match(testCenterSource, /playAssessmentAudio\(question,event\.currentTarget\)/);
  assert.doesNotMatch(testCenterSource, /BirdChineseAudio\.speak\(text\)/);
  assert.match(dashboardHtml, /tests\.js\?v=20261221-test-center-polish-2/);
});

test("test-center history ignores unverified legacy rows and uses the 50 percent pass threshold", () => {
  const testCenterSource = fs.readFileSync(root + "/tests.js", "utf8");
  assert.match(testCenterSource, /function isVerifiedAssessment\(row\)/);
  assert.match(testCenterSource, /row\?\.server_verified===true/);
  assert.match(testCenterSource, /Number\.isFinite\(percent\)/);
  assert.match(testCenterSource, /Number\(row\.percent\)>=50/);
  assert.match(testCenterSource, /ผ่านเกณฑ์ 50%/);
  assert.match(testCenterSource, /ยังไม่ถึงเกณฑ์ 50%/);
});

test("game progress preserves per-game scores through Supabase practice-only records", () => {
  const gameSource = fs.readFileSync(root + "/games.js", "utf8");
  const activitySource = fs.readFileSync(root + "/student-activity.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  assert.match(activitySource, /details\.game_score=score/);
  assert.match(activitySource, /details\.game_max_score=maxScore/);
  assert.match(activitySource, /details\.game_percent=percent/);
  assert.match(activitySource, /common\.score=numericScore/);
  assert.match(activitySource, /common\.max_score=numericMax/);
  assert.match(activitySource, /common\.practice_only=true/);
  assert.match(gameSource, /row\?\.details\?\.game_percent/);
  assert.match(gameSource, /row\?\.details\?\.game_score/);
  assert.match(gameSource, /function localAttempts\(\)/);
  assert.match(gameSource, /const localScore=gameScoreValue\(local\)/);
  assert.match(dashboardHtml, /games\.js\?v=20261219-game-progress-score-persistence-1/);
});

test("game scores remain practice progress and are not promoted to verified lesson assessments", () => {
  const activitySource = fs.readFileSync(root + "/student-activity.js", "utf8");
  assert.match(activitySource, /common\.practice_only=true/);
  assert.doesNotMatch(activitySource, /row\.activity_type==="game"[\s\S]{0,800}server_verified=true/);
  assert.ok(activitySource.includes('if(type==="assessment"||type==="lesson_completion")return {ok:false,error:new Error("คะแนนแบบทดสอบและการยืนยันบทเรียนต้องผ่านการตรวจสอบจากฐานข้อมูล")}'));
});

test("Android speaking assessment uses SpeechRecognition as the only microphone capture API", () => {
  const speakingSource = fs.readFileSync(root + "/speaking.js", "utf8");
  const dashboardHtml = fs.readFileSync(root + "/dashboard.html", "utf8");
  const helperStart = speakingSource.indexOf("function startAndroidSpeechRecognition(Recognition){");
  const helperEnd = speakingSource.indexOf("async function startRecording(){", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, "Android recognition helper must exist");
  const androidHelper = speakingSource.slice(helperStart, helperEnd);
  assert.match(speakingSource, /function isAndroidSpeechRecognition\(\)/);
  assert.match(speakingSource, /if\(isAndroidSpeechRecognition\(\)\)\{/);
  assert.ok(androidHelper.includes('recognition.lang="zh-CN"'));
  assert.ok(androidHelper.includes("recognition.start();"));
  assert.doesNotMatch(androidHelper, /getUserMedia|new MediaRecorder|recorder\.start/);
  assert.match(androidHelper, /recognition\.onresult=/);
  assert.match(androidHelper, /recognition\.onerror=/);
  assert.match(androidHelper, /recognition\.onend=/);
  assert.ok(speakingSource.includes("ไม่บันทึกไฟล์เสียงดิบ"));
  assert.match(dashboardHtml, /speaking\.js\?v=20261223-speaking-mic-delegation-2/);
});

test("Desktop speaking assessment keeps its existing MediaRecorder and SpeechRecognition flow", () => {
  const speakingSource = fs.readFileSync(root + "/speaking.js", "utf8");
  const start = speakingSource.indexOf("async function startRecording(){");
  const end = speakingSource.indexOf("function stopRecording(){", start);
  assert.ok(start >= 0 && end > start);
  const desktopPath = speakingSource.slice(start, end);
  assert.match(desktopPath, /navigator\.mediaDevices\.getUserMedia/);
  assert.match(desktopPath, /new MediaRecorder\(stream/);
  assert.match(desktopPath, /recognition\.start\(\)/);
  assert.match(desktopPath, /audioBlob=new Blob\(chunks/);
});

test("buttons without lesson Pinyin still play from recordings when no Mandarin voice exists", () => {
  const window = {};
  const context = vm.createContext({ window });
  for (const file of ["hanzi-pinyin.js", "mandarin-pronunciation.js"]) {
    vm.runInContext(fs.readFileSync(root + "/" + file, "utf8"), context);
  }
  const toPinyin = window.BirdHanziPinyin.toPinyin;
  const files = hanzi => Array.from(
    window.BirdMandarinPronunciation.toAudioSteps(toPinyin(hanzi), { hanzi }), step => step.candidates[0]);
  assert.deepEqual(files("你来"), ["ni3", "lai2"]);
  assert.deepEqual(files("我休息"), ["wo3", "word-4f11606f"]);
  assert.deepEqual(files("我介绍一下儿。"), ["wo3", "jie4", "shao4", "yi2", "xia4"]);
  assert.deepEqual(files("我们"), ["word-62114eec"]);
  assert.deepEqual(files("句"), ["jv4"]);
  assert.equal(toPinyin("女儿"), "nǚ ér");
  assert.equal(toPinyin("浇地"), "jiāo dì");
  assert.equal(toPinyin("银行"), "yín háng");
  assert.equal(toPinyin("25号"), "");
  assert.equal(toPinyin("你龘"), "");
});

test("every neutral-tone word clip the engine requests is allowed by the audio proxy", () => {
  const engine = fs.readFileSync(root + "/mandarin-pronunciation.js", "utf8");
  const proxy = fs.readFileSync(root + "/functions/api/audio-cmn/[syllable].js", "utf8");
  const words = [...engine.match(/const NEUTRAL_WORDS=\{([\s\S]*?)\};/)[1].matchAll(/"([^"]+)":/g)].map(m => m[1]);
  assert.ok(words.length > 100);
  for (const word of words.filter(word => !["得", "地"].includes(word))) {
    assert.ok(proxy.includes('"' + word + '"'), word);
  }
});

test("了 plays as a neutral le matched to the previous tone, including pinned sequences", () => {
  const start = mobileSource.indexOf("  function useNeutralLe(");
  const end = mobileSource.indexOf("  async function playFile(", start);
  const normalize = vm.runInNewContext("(()=>{" + mobileSource.slice(start, end) + "return normalizeSteps;})()");
  const files = steps => Array.from(normalize(steps), step => step.candidates[0]);
  assert.deepEqual(files(["wan2", "word-4e86"]), ["wan2", "neutral-le-2"]);
  assert.deepEqual(files(["wan3", "word-4e86"]), ["wan3", "neutral-le-3"]);
  assert.deepEqual(files(["wan2", "le1@1.4"]), ["wan2", "neutral-le-2"]);
  assert.deepEqual(files(["wan3", "le4"]), ["wan3", "neutral-le-3"]);
  assert.deepEqual(files(["kuai4", "le4"]), ["kuai4", "le4"]);
  assert.deepEqual(files(["jiao1", "ti4"]), ["jiao1", "word-66ff"]);
  assert.deepEqual(files(["jiao1", "di4"]), ["jiao1", "di4"]);
  for (const tone of [1, 2, 3, 4]) assert.ok(fs.existsSync(root + "/audio/neutral-le-" + tone + ".mp3"));
});
