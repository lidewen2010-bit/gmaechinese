"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const root = process.cwd();
const engineSource = fs.readFileSync(root + "/mandarin-pronunciation.js", "utf8");

function loadEngine() {
  const window = {};
  vm.runInNewContext(engineSource, { window }, { filename: "mandarin-pronunciation.js" });
  return window.BirdMandarinPronunciation;
}

const filenames = (engine, pinyin, options = {}) =>
  Array.from(engine.toAudioSteps(pinyin, options), step => step.candidates[0]);
const tones = (engine, pinyin, options = {}) =>
  Array.from(engine.parsePinyin(pinyin, options), step => step.surfaceTone);

test("third-tone sandhi covers 你好, 很好 and 可以", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "nǐ hǎo"), ["ni2", "hao3"]);
  assert.deepEqual(filenames(engine, "hěn hǎo"), ["hen2", "hao3"]);
  assert.deepEqual(filenames(engine, "kě yǐ"), ["ke2", "yi3"]);
});

test("long third-tone runs are paired instead of changing every syllable before the last", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "wǒ yě hěn hǎo", { hanzi: "我也很好" }), ["wo2", "ye3", "hen2", "hao3"]);
  assert.deepEqual(filenames(engine, "wǒ yě hěn hǎo"), ["wo3", "ye3", "hen3", "hao3"]);
  assert.deepEqual(filenames(engine, "zhǎn lǎn guǎn", {
    tokens: ["展览", "馆"]
  }), ["zhan2", "lan3", "guan3"]);
  assert.deepEqual(filenames(engine, "wǒ yě hěn hǎo", {
    tokens: ["我", "也", "很好"]
  }), ["wo2", "ye3", "hen2", "hao3"]);
});

test("third tone before first, second, fourth and neutral tones keeps its lexical tone and is marked half-third", () => {
  const engine = loadEngine();
  for (const [pinyin,hanzi] of [["nǐ de","你的"],["nǐ mā","你妈"],["nǐ máng","你忙"],["nǐ shì","你是"]]) {
    const half = engine.parsePinyin(pinyin, { hanzi });
    assert.equal(half[0].surfaceTone, 3, pinyin);
    assert.equal(half[0].contour, "half-third", pinyin);
  }
  const finalThird = engine.parsePinyin("hǎo", { hanzi: "好" });
  assert.equal(finalThird[0].contour, "full");
});

test("一 sandhi covers first, second, third and fourth following tones", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "yī tiān", { hanzi: "一天" }), ["yi4", "tian1"]);
  assert.deepEqual(filenames(engine, "yī nián", { hanzi: "一年" }), ["yi4", "nian2"]);
  assert.deepEqual(filenames(engine, "yī yǒu", { hanzi: "一有" }), ["yi4", "you3"]);
  assert.deepEqual(filenames(engine, "yī cì", { hanzi: "一次" }), ["yi2", "ci4"]);
});

test("一 preserves standalone, ordinal, number-sequence and month readings", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "yī"), ["yi1"]);
  assert.deepEqual(filenames(engine, "dì yī", { hanzi: "第一" }), ["di4", "yi1"]);
  assert.deepEqual(filenames(engine, "shí yī", { hanzi: "十一" }), ["shi2", "yi1"]);
  assert.deepEqual(filenames(engine, "yī yuè", { hanzi: "一月" }), ["yi1", "yue4"]);
  assert.deepEqual(filenames(engine, "yī ge", { hanzi: "一个" }), ["yi2", "ge5"]);
});

test("ordinal 第一 is preserved without suppressing a later 一 in the same sentence", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "dì yī tiān, yī tiān", { hanzi: "第一天，一天" }),
    ["di4", "yi1", "tian1", "yi4", "tian1"]);
});

test("不 sandhi changes before fourth tone and stays before first, second and third tones", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "bù shì", { hanzi: "不是" }), ["bu2", "shi4"]);
  assert.deepEqual(filenames(engine, "bù duì", { hanzi: "不对" }), ["bu2", "dui4"]);
  assert.deepEqual(filenames(engine, "bù hǎo", { hanzi: "不好" }), ["bu4", "hao3"]);
  assert.deepEqual(filenames(engine, "bù gāo", { hanzi: "不高" }), ["bu4", "gao1"]);
  assert.deepEqual(filenames(engine, "bù máng", { hanzi: "不忙" }), ["bu4", "mang2"]);
  assert.deepEqual(filenames(engine, "shì bu shì", { hanzi: "是不是" }), ["shi4", "bu2", "shi4"]);
});

test("neutral-tone fallback uses one genuine HSK word recording, not a tone-1 syllable substitute", () => {
  const engine = loadEngine();
  const steps = engine.toAudioSteps("māma", { hanzi: "妈妈" });
  assert.equal(steps.length, 1);
  assert.deepEqual(Array.from(steps[0].candidates), ["word-59885988"]);
  assert.equal(steps[0].audioWord, "妈妈");
  assert.equal(steps[0].surfaceTone, 5);
  assert.equal(steps[0].contour, "neutral-word");
});

test("neutral-tone lexicon handles common words by lexical context", () => {
  const engine = loadEngine();
  const cases = [
    ["māma", "妈妈", ["word-59885988"]],
    ["bàba", "爸爸", ["word-72387238"]],
    ["xièxie", "谢谢", ["word-8c228c22"]],
    ["shénme", "什么", ["word-4ec04e48"]],
    ["wǒmen", "我们", ["word-62114eec"]],
    ["nǐ de", "你的", ["ni3", "word-7684"]],
    ["xuéshēng", "学生", ["word-5b66751f"]],
    ["péngyou", "朋友", ["word-670b53cb"]],
    ["tóufa", "头发", ["word-593453d1"]],
    ["rènshi", "认识", ["word-8ba48bc6"]],
    ["nàme", "那么", ["word-90a34e48"]],
    ["hēi de", "黑的", ["hei1", "word-7684"]],
    ["gēge", "哥哥", ["word-54e554e5"]],
    ["lái ba", "来吧", ["lai2", "word-5427"]],
    ["mèimei", "妹妹", ["word-59b959b9"]],
    ["nǐ hǎo ma", "你好吗", ["ni2", "hao3", "word-5417"]],
    ["nǎ ge", "哪个", ["word-54ea4e2a"]],
    ["zhè ge", "这个", ["word-8fd94e2a"]],
    ["nà ge", "那个", ["word-90a34e2a"]]
  ];
  for (const [pinyin, hanzi, expected] of cases) {
    assert.deepEqual(filenames(engine, pinyin, { hanzi }), expected, hanzi);
  }
  assert.deepEqual(filenames(engine, "ma", { hanzi: "吗" }), ["word-5417"]);
  assert.deepEqual(filenames(engine, "ne", { hanzi: "呢" }), ["word-5462"]);
  assert.deepEqual(filenames(engine, "ba", { hanzi: "吧" }), ["word-5427"]);
  assert.deepEqual(filenames(engine, "le", { hanzi: "了" }), ["word-4e86"]);
  assert.deepEqual(filenames(engine, "de", { hanzi: "的" }), ["word-7684"]);
  assert.deepEqual(filenames(engine, "liǎo", { hanzi: "了" }), ["liao3"]);
  // Repeated characters are not automatically neutral when no lexical entry is known.
  assert.deepEqual(filenames(engine, "shānshān"), ["shan1", "shan1"]);
});

test("joined Pinyin, tone-number Pinyin, apostrophes and dialogue labels are parsed completely", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "bàba", { hanzi: "爸爸" }), ["word-72387238"]);
  assert.deepEqual(filenames(engine, "tóufa", { hanzi: "头发" }), ["word-593453d1"]);
  assert.deepEqual(filenames(engine, "yǎnjing", { hanzi: "眼睛" }), ["word-773c775b"]);
  assert.deepEqual(filenames(engine, "Tiān'ānmén", { hanzi: "天安门" }), ["tian1", "an1", "men2"]);
  assert.deepEqual(filenames(engine, "Dàwèi: Nǐ hǎo!", { hanzi: "你好" }), ["ni2", "hao3"]);
  assert.deepEqual(filenames(engine, "A: Nǐ hǎo. B: Wǒ hěn hǎo.", { hanzi: "你好我很好" }),
    ["ni2", "hao3", "wo3", "hen2", "hao3"]);
  assert.deepEqual(filenames(engine, "ni3hao3", { applySandhi:false }), ["ni3", "hao3"]);
});

test("phonetic exercise pinyin maps to its exact recorded syllable sequence", () => {
  const engine = loadEngine();
  assert.equal(engine.toAudioSequenceAttribute("bā", { hanzi: "八" }), "ba1");
  assert.equal(engine.toAudioSequenceAttribute("pā", { hanzi: "啪" }), "pa1");
  assert.equal(engine.toAudioSequenceAttribute("pǎ", { hanzi: "啪" }), "pa3");
  assert.equal(engine.toAudioSequenceAttribute("nǐ hǎo", { hanzi: "你好" }), "ni2,hao3");
  assert.equal(engine.toAudioSequenceAttribute("nǎ ge", { hanzi: "哪个" }), "word-54ea4e2a");
});

test("surface pronunciation is separate; input Pinyin is never mutated", () => {
  const engine = loadEngine();
  const original = "nǐ hǎo";
  const parsed = engine.parsePinyin(original, { hanzi: "你好" });
  assert.equal(original, "nǐ hǎo");
  assert.deepEqual(Array.from(parsed, step => step.original), ["nǐ", "hǎo"]);
  assert.deepEqual(Array.from(parsed, step => step.surfaceTone), [2, 3]);
  assert.equal(engine.formatSurfacePinyin(original, { hanzi: "你好" }), "ní hǎo");
});

test("ellipsis placeholders pause instead of making the whole phrase unplayable", () => {
  const engine = loadEngine();
  assert.deepEqual(filenames(engine, "…jí le", { hanzi: "极了" }), ["ji2", "word-4e86"]);
  assert.deepEqual(filenames(engine, "yào……le", { hanzi: "要了" }), ["yao4", "word-4e86"]);
});

test("erhua fallback plays the recorded base syllable without inventing an extra er syllable", () => {
  const engine = loadEngine();
  for (const [pinyin,hanzi,expected] of [
    ["nǎr","哪儿","na3"],
    ["zhèr","这儿","zhe4"],
    ["wánr","玩儿","wan2"],
    ["yíxiàr","一下儿","xia4"],
    ["huā(r)","花儿","hua1"]
  ]) {
    const parsed=engine.parsePinyin(pinyin,{hanzi});
    assert.equal(parsed.length,pinyin==="yíxiàr"?2:1,pinyin);
    const erhua=parsed.find(item=>item.erhua);
    assert.ok(erhua,pinyin);
    assert.equal(erhua.rule,"erhua-base-syllable-fallback",pinyin);
    assert.equal(erhua.audioApproximation,undefined,pinyin);
    assert.equal(erhua.erhuaApproximation,true,pinyin);
    const erhuaStep=engine.toAudioSteps(pinyin,{hanzi}).find(item=>item.erhua);
    assert.deepEqual(Array.from(erhuaStep.candidates),[expected],pinyin);
  }
});

test("dialogue speaker labels and erhua markers are excluded from Hanzi/Pinyin alignment", () => {
  const engine = loadEngine();
  const firstPinyin = "Wáng Lán: Mǎlì, wǒ jièshào yíxiàr, zhè shì wǒ gēge.";
  const firstHanzi = "王兰：玛丽，我介绍一下儿，这是我哥哥。";
  const firstParsed = engine.parsePinyin(firstPinyin, { hanzi: firstHanzi });
  assert.equal(firstParsed.length, 12);
  assert.ok(firstParsed.every(item => !item.audioUnsupported));
  const brother = engine.toAudioSteps(firstPinyin, { hanzi: firstHanzi })
    .find(item => item.audioWord === "哥哥");
  assert.ok(brother);
  assert.deepEqual(Array.from(brother.candidates), ["word-54e554e5"]);

  const secondPinyin = "Wáng Lín: Wǒ jiào Wáng Lín. Rènshi nǐ hěn gāoxìng.";
  const secondHanzi = "王林：我叫王林。认识你很高兴。";
  const secondParsed = engine.parsePinyin(secondPinyin, { hanzi: secondHanzi });
  assert.ok(secondParsed.every(item => !item.audioUnsupported));
  const recognition = engine.toAudioSteps(secondPinyin, { hanzi: secondHanzi })
    .find(item => item.audioWord === "认识");
  assert.ok(recognition);
  assert.deepEqual(Array.from(recognition.candidates), ["word-8ba48bc6"]);
});

test("和子 is pronounced Hézǐ with third-tone 子, not neutral-tone zi", () => {
  const engine = loadEngine();
  const pinyin = "Hézi: Wǒ shì Zhāng lǎoshī de xuésheng, wǒ xìng Shānxià, jiào Hézi. Nǐ shì ...?";
  const hanzi = "和子：我是张老师的学生，我姓山下，叫和子。你是——？";
  const parsed = engine.parsePinyin(pinyin, { hanzi });
  assert.ok(parsed.length > 0);
  assert.ok(parsed.every(item => !item.audioUnsupported));
  const nameIndex = parsed.findIndex((item,index) =>
    item.clean === "zi" && parsed[index-1]?.clean === "he"
  );
  assert.notEqual(nameIndex, -1);
  assert.equal(parsed[nameIndex].baseTone, 3);
  assert.equal(parsed[nameIndex].surfaceTone, 3);
  assert.equal(parsed[nameIndex].rule, "lexical-personal-name-tone");
  const steps = engine.toAudioSteps(pinyin, { hanzi });
  assert.ok(steps.some(item => item.candidates.includes("zi3")));
  assert.ok(!steps.some(item => item.candidates.includes("zi5")));
});

test("Pinyin-Hanzi misalignment refuses incomplete recorded fallback", () => {
  const engine = loadEngine();
  const mismatch=engine.toAudioSteps("shù",{hanzi:"数名词"});
  assert.ok(mismatch.every(item=>item.candidates.length===0));
  assert.ok(mismatch.every(item=>item.rule==="pinyin-hanzi-alignment-mismatch"));
  assert.deepEqual(filenames(engine,"sān líng èr",{hanzi:"302"}),["san1","ling2","er4"]);
  assert.deepEqual(filenames(engine,"líng",{hanzi:"〇"}),["ling2"]);
});

test("surface metadata records lexical, sandhi, neutral and half-third contours", () => {
  const engine = loadEngine();
  const parsed = engine.parsePinyin("nǐ hǎo, māma", { hanzi: "你好妈妈" });
  assert.equal(parsed[0].rule, "third-third-sandhi");
  assert.equal(parsed[3].rule, "lexical-neutral");
  assert.equal(parsed[3].contour, "neutral");
  assert.equal(parsed[1].pauseAfterSeconds, 0.15);
});
