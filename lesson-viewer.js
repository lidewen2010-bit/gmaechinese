import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

(function () {
  "use strict";

  const root = document.getElementById("lessonRoot");
  const cfg = window.GMAE_SUPABASE_CONFIG || {};
  const LESSON_ASSESSMENT_PASS_THRESHOLD = 50;
  // Same colour per lesson as LESSON_COLORS in dashboard.html.
  const LESSON_COLORS=["#2f8365","#d9692a","#2f6fc4","#c9425a","#7a55c7","#0d8f9c","#b57a0c","#bd4a97"];
  // Cover art per lesson: same drawings and order as LESSON_SCENES in dashboard.html. Change both together.
  const LESSON_PAGODA='<g fill="#a8452f"><path d="M30 22h40l-7-10H37zM20 46h60l-9-13H29zM10 74h80L78 58H22z"/><path d="M48 2h4v11h-4z"/></g><g fill="#f0d3a0"><path d="M38 22h24v11H38zM31 46h38v12H31zM24 74h52v22H24z"/></g><path d="M43 79h14v17H43z" fill="#7d3324"/><path d="M14 96h72v6H14z" fill="#cdbb95"/>';
  const LESSON_BLOSSOM=(x,y,s=1)=>'<g transform="translate('+x+' '+y+') scale('+s+')"><g fill="#f4a9bd"><circle cx="0" cy="-6" r="5"/><circle cx="6" cy="-2" r="5"/><circle cx="4" cy="5" r="5"/><circle cx="-4" cy="5" r="5"/><circle cx="-6" cy="-2" r="5"/></g><circle r="3" fill="#fff1c4"/></g>';
  const LESSON_LANTERN=(x,y,s=1)=>'<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0-40v18" stroke="#8a5a2b" stroke-width="2"/><ellipse cx="0" cy="0" rx="23" ry="20" fill="#d6402f"/><ellipse cx="0" cy="0" rx="11" ry="20" fill="#e8604a"/><path d="M-11-23h22v6h-22zM-11 17h22v6h-22z" fill="#f0b63e"/><path d="M-5 23v15M0 23v19M5 23v15" stroke="#f0b63e" stroke-width="2.4"/></g>';
  const LESSON_SCENES=[
   '<path d="M0 0h240v110H0z" fill="#fbeecb"/><circle cx="196" cy="26" r="13" fill="#f9d265"/><path d="M0 110Q60 50 120 78T240 40V110Z" fill="#c5dcb0"/><path d="M40 110Q120 70 170 88T240 70V110Z" fill="#94bf8c"/><path d="M58 104Q104 74 142 82T236 50" fill="none" stroke="#c9ab78" stroke-width="13"/><path d="M58 97Q104 67 142 75T236 43" fill="none" stroke="#a78857" stroke-width="4" stroke-dasharray="6 4"/><path d="M128 52h27v36h-27zM124 45h7v8h-7zM138 45h7v8h-7zM152 45h7v8h-7z" fill="#d8bc8a"/><path d="M137 65h9v13h-9z" fill="#7d6238"/><path d="M206 33h19v26h-19zM203 28h6v6h-6zM213 28h6v6h-6zM222 28h6v6h-6z" fill="#d8bc8a"/>',
   '<path d="M0 0h240v110H0z" fill="#dceff1"/><path d="M0 92Q50 44 104 74T240 46V110H0Z" fill="#b4d8d2"/><path d="M0 98h240v12H0z" fill="#9ccfc9"/><path d="M40 103h52M176 105h40" stroke="#dff2ef" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(118 5)">'+LESSON_PAGODA+'</g>',
   '<path d="M0 0h240v110H0z" fill="#edf4de"/><g stroke="#6fa66f" stroke-width="3" fill="none" stroke-linecap="round"><path d="M240 6Q196 10 160 30"/></g><g fill="#8dbf80"><path d="M218 9q-4 20-20 25 0-20 20-25zM196 13q-14-13-30-8 8 15 30 8zM182 20q0 18-15 25-3-19 15-25z"/></g><ellipse cx="152" cy="98" rx="62" ry="9" fill="#cfae7a"/><path d="M106 60h88q-2 34-32 36h-24q-30-2-32-36z" fill="#fffefa"/><path d="M193 66q22-2 20 13t-27 12" fill="none" stroke="#fffefa" stroke-width="6"/><ellipse cx="150" cy="60" rx="44" ry="9" fill="#e9dfc9"/><ellipse cx="150" cy="61" rx="37" ry="6" fill="#c98a3a"/><path d="M138 46q-7-8 0-15M156 46q-7-8 0-15" fill="none" stroke="#c9d8bf" stroke-width="3" stroke-linecap="round"/>',
   '<path d="M0 0h240v110H0z" fill="#fbe9dd"/><path d="M0 110Q90 78 150 94T240 82V110Z" fill="#f3d3bd"/><path d="M78 0h162v8H78z" fill="#a8452f"/>'+LESSON_LANTERN(196,52,1.08)+LESSON_LANTERN(134,42,.8),
   '<path d="M0 0h240v110H0z" fill="#fdeef0"/><path d="M0 110Q80 74 150 92T240 80V110Z" fill="#f5d8dd"/><path d="M244 20Q190 26 158 52T104 72M200 27q-6-14-24-18M176 40q8 16 0 34" fill="none" stroke="#8a5a45" stroke-width="4.4" stroke-linecap="round"/>'+[[104,72],[128,62,1.1],[152,54,.9],[176,9],[190,18,.8],[178,74,1.1],[206,28,1.2],[226,18,.9],[168,40,.8],[222,50,.7]].map(x=>LESSON_BLOSSOM(...x)).join("")
  ];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const asTriple = item => {
    if (Array.isArray(item)) return { h:item[0] || "", p:item[1] || "", m:item[2] || "", kind:item[3] || "", tokens:null };
    return {
      h:item?.hanzi || item?.h || "",
      p:item?.pinyin || item?.p || "",
      m:item?.meaning || item?.m || "",
      kind:item?.kind || "",
      tokens:Array.isArray(item?.tokens) ? item.tokens : null
    };
  };
  const lineText = item => asTriple(item).h;
  const chineseOnly = value => {
    const s = String(value || "");
    const p = s.match(/^[^：:]{1,24}[：:]\s*(.*)$/);
    return (p ? p[1] : s).trim();
  };
  // Use only the lexical headword for audio alignment. Bracketed text such as
  // （名词） is a grammar label; （儿） is an optional erhua annotation.
  const normalizeAudioHanzi = value => chineseOnly(String(value || "").trim())
    .replace(/〇[（(]零[）)]/g,"〇")
    .replace(/[（(]儿[）)]/g,"")
    .replace(/[（(](?:名词|动词|形容词|副词|量词|代词|数词|助词|介词|连词)[）)]/g,"")
    .replace(/[【】\[\]]/g,"")
    .replace(/[\s，,。！？!?；;、]/g,"");
  const speak = value => {
    const text = String(value || "").trim();
    if (!text) return;
    if (window.BirdChineseAudio?.speak) {
      window.BirdChineseAudio.speak(text, null, { rate: 0.86 });
    }
  };
  const dash = value => String(value || "").replace(/\s+/g, " ").trim();

  function renderPinyinBasics(lessonNumber, phonText) {
    const initialCatalog = {
      b:["b","[p]","เสียงกัก ไม่พ่นลม","bo1","bō"],
      p:["p","[pʰ]","เสียงกัก พ่นลม","po1","pō"],
      m:["m","[m]","เสียงนาสิก ริมฝีปาก","mo1","mō"],
      f:["f","[f]","เสียงเสียดแทรก ริมฝีปากกับฟัน","fo1","fō"],
      d:["d","[t]","เสียงกัก ไม่พ่นลม","de1","dē"],
      t:["t","[tʰ]","เสียงกัก พ่นลม","te1","tē"],
      n:["n","[n]","เสียงนาสิก ปุ่มเหงือก","ne1","nē"],
      l:["l","[l]","เสียงข้างลิ้น","le1","lē"],
      g:["g","[k]","เสียงกัก ไม่พ่นลม","ge1","gē"],
      k:["k","[kʰ]","เสียงกัก พ่นลม","ke1","kē"],
      h:["h","[x]","เสียงเสียดแทรก เพดานอ่อน","he1","hē"],
      j:["j","[tɕ]","เสียงกักเสียดแทรก เพดานแข็ง ไม่พ่นลม","ji1","jī"],
      q:["q","[tɕʰ]","เสียงกักเสียดแทรก เพดานแข็ง พ่นลม","qi1","qī"],
      x:["x","[ɕ]","เสียงเสียดแทรก เพดานแข็ง","xi1","xī"],
      z:["z","[ts]","เสียงกักเสียดแทรก ปุ่มเหงือก ไม่พ่นลม","zi1","zī"],
      c:["c","[tsʰ]","เสียงกักเสียดแทรก ปุ่มเหงือก พ่นลม","ci1","cī"],
      s:["s","[s]","เสียงเสียดแทรก ปุ่มเหงือก","si1","sī"],
      zh:["zh","[tʂ]","เสียงกักเสียดแทรก ม้วนลิ้น ไม่พ่นลม","zhi1","zhī"],
      ch:["ch","[tʂʰ]","เสียงกักเสียดแทรก ม้วนลิ้น พ่นลม","chi1","chī"],
      sh:["sh","[ʂ]","เสียงเสียดแทรก ม้วนลิ้น","shi1","shī"],
      r:["r","[ʐ]","เสียงเสียดแทรก ม้วนลิ้น ก้อง","ri1","rī"]
    };
    const finalCatalog = {
      a:["a","a1","ā"],
      o:["o","o1","ō"],
      e:["e","e1","ē"],
      i:["i","yi1","ī"],
      u:["u","wu1","ū"],
      "ü":["ü","yu1|yv1|v1","ǖ"],
      ai:["ai","ai1","āi"],
      ei:["ei","ei1","ēi"],
      ao:["ao","ao1","āo"],
      ou:["ou","ou1","ōu"],
      en:["en","en1","ēn"],
      ie:["ie","ye1","iē"],
      uo:["uo","wo1","uō"],
      an:["an","an1","ān"],
      ang:["ang","ang1","āng"],
      ing:["ing","ying1","īng"],
      "iou (iu)":["iou (iu)","you1","iōu"],
      eng:["eng","eng1|geng1|beng1","ēng"],
      ong:["ong","dong1","dōng"],
      ia:["ia","ya1","iā"],
      iao:["iao","yao1","iāo"],
      ian:["ian","yan1","iān"],
      in:["in","yin1","īn"],
      iang:["iang","yang1","iāng"],
      iong:["iong","yong1","iōng"],
      "-i (z/c/s)":["-i (z/c/s)","zi1","-i [ɿ]"],
      "-i (zh/ch/sh/r)":["-i (zh/ch/sh/r)","zhi1","-i [ʅ]"],
      er:["er","er1","ēr"],
      ua:["ua","wa1","uā"],
      uai:["uai","wai1","uāi"],
      "uei (ui)":["uei (ui)","wei1","uēi"],
      uan:["uan","wan1","uān"],
      "uen (un)":["uen (un)","wen1","uēn"],
      uang:["uang","wang1","uāng"],
      ueng:["ueng","weng1","uēng"],
      "üe":["üe","yue1|yve1","üē"],
      "üan":["üan","yuan1|yvan1","üān"],
      "ün":["ün","yun1|yvn1","ǖn"]
    };
    const defaultLessonSets = {
      1: {
        initials: ["b","p","m","f","d","t","n","l","g","k","h"],
        finals: ["a","o","e","i","u","ü","ai","ei","ao","ou","en","ie","uo","an","ang","ing","iou (iu)"]
      },
      2: {
        initials: ["j","q","x","z","c","s","zh","ch","sh","r"],
        finals: ["an","en","ang","eng","ong","ia","iao","ie","iou (iu)","ian","in","iang","ing","iong","-i (z/c/s)","-i (zh/ch/sh/r)","er"]
      },
      3: {
        initials: [],
        finals: ["ua","uo","uai","uei (ui)","uan","uen (un)","uang","ueng","üe","üan","ün"]
      }
    };
    const parseInventory = raw => {
      const text = String(raw || "").trim();
      if (!text) return null;
      const initMatch = text.match(/(?:声母|initials?)[^:：]*[:：]\s*([^·\n]+)/i);
      const finMatch = text.match(/(?:韵母|finals?)[^:：]*[:：]\s*([^\n]+)/i);
      const splitTokens = seg => String(seg || "").split(/[,，、]/).map(s => s.trim()).filter(Boolean);
      const initials = initMatch ? splitTokens(initMatch[1]).filter(k => initialCatalog[k]) : [];
      const finals = [];
      if (finMatch) {
        splitTokens(finMatch[1]).forEach(tok => {
          if (tok === "-i") {
            finals.push("-i (z/c/s)", "-i (zh/ch/sh/r)");
          } else if (finalCatalog[tok]) {
            finals.push(tok);
          }
        });
      }
      return (initials.length || finals.length) ? { initials, finals } : null;
    };
    const chapterSet = parseInventory(phonText) || defaultLessonSets[lessonNumber] || defaultLessonSets[1];
    const renderInitialCards = keys => keys.map(k=>{
      const entry = initialCatalog[k];
      if (!entry) return "";
      const [label,ipa,description,seq,readLabel] = entry;
      return '<article class="sound-chip phonetic-audio-card">'+
        '<div class="sound-symbol">'+esc(label)+'</div>'+
        '<div class="meaning" style="font-size:.88rem;text-align:center">'+esc(description)+'</div>'+
        '<button class="sound-mini" type="button" data-audio-seq="'+esc(seq)+'" data-idle-text="🔊 ฟังเสียง '+esc(readLabel)+'" aria-label="ฟังเสียงอ่านพยัญชนะ '+esc(label)+' ('+esc(readLabel)+')">🔊 ฟังเสียง '+esc(readLabel)+'</button>'+
      '</article>';
    }).join("");
    const renderFinalCards = keys => keys.map(k=>{
      const entry = finalCatalog[k];
      if (!entry) return "";
      const [label,seq,readLabel] = entry;
      return '<article class="sound-chip phonetic-audio-card">'+
        '<div class="sound-symbol">'+esc(label)+'</div>'+
        '<button class="sound-mini" type="button" data-audio-seq="'+esc(seq)+'" data-idle-text="🔊 ฟังเสียง '+esc(readLabel)+'" aria-label="ฟังเสียงสระ '+esc(label)+' ('+esc(readLabel)+')">🔊 ฟังเสียง '+esc(readLabel)+'</button>'+
      '</article>';
    }).join("");

    const allInitialKeys = Object.keys(initialCatalog);
    const allFinalKeys = Object.keys(finalCatalog);
    const chapterInitialNote = 'แสดงตัวอักษรพินอินและคำอธิบายลักษณะเสียง โดยไม่แสดง IPA · ปุ่มเสียงใช้ตัวอย่างวรรณยุกต์ที่ 1 (เสียงสูงระดับ) จากไฟล์บันทึกเสียงมนุษย์จริง Audio-CMN (CC BY-SA 4.0)'+(chapterSet.initials.includes("r") ? ' · r ใช้ตัวอย่าง ri1 สำหรับฝึกเสียงวรรณยุกต์ที่ 1' : '');
    const chapterInitialsHtml = chapterSet.initials.length
      ? '<div class="phonetic-audio-group"><h3>声母 · Initials · พยัญชนะต้น</h3><div class="sound-grid phonetic-audio-grid">'+renderInitialCards(chapterSet.initials)+'</div><p class="sound-note">'+chapterInitialNote+'</p></div>'
      : '';
    const chapterFinalsHtml = chapterSet.finals.length
      ? '<div class="phonetic-audio-group"><h3>韵母 · Finals · สระและสระผสม</h3><div class="sound-grid phonetic-audio-grid">'+renderFinalCards(chapterSet.finals)+'</div><p class="sound-note">เล่นเสียงจากไฟล์บันทึกเสียงเจ้าของภาษา Audio-CMN (CC BY-SA 4.0) ตามมาตรฐานพินอินจีน (สระเดี่ยวเมื่ออยู่ลำพังใช้รูป y-/w- เช่น yī, wū, yū, yē, wō, yīng, yōu)</p></div>'
      : '';
    const fullChartHtml =
      '<details class="phonetic-audio-group" style="margin-top:14px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:#fbfdfb">'+
        '<summary style="cursor:pointer;font-weight:800;color:var(--teal)">📚 ตารางเสียงพินอินมาตรฐานครบชุด (พยัญชนะ 21 ตัว · สระทั้งหมด)</summary>'+
        '<div style="margin-top:12px">'+
          '<h4>声母 · พยัญชนะต้นทั้งหมด (21 ตัว)</h4>'+
          '<div class="sound-grid phonetic-audio-grid">'+renderInitialCards(allInitialKeys)+'</div>'+
          '<p class="sound-note">r ใช้ตัวอย่างเสียง ri1 เพื่อฝึกวรรณยุกต์ที่ 1</p>'+
          '<h4 style="margin-top:16px">韵母 · สระและสระผสมทั้งหมด</h4>'+
          '<div class="sound-grid phonetic-audio-grid">'+renderFinalCards(allFinalKeys)+'</div>'+
        '</div>'+
      '</details>';

    const introText = 'ฝึกพินอินตามหลักสัทศาสตร์ แสดงตัวอักษรพินอินของพยัญชนะต้น โดยไม่แสดง IPA พร้อมคำอธิบายลักษณะเสียง ใช้เสียงตัวอย่างวรรณยุกต์ที่ 1 (เสียงสูงระดับ) ทั้งพยัญชนะต้นและสระ/สระผสม จากไฟล์บันทึกเสียงมนุษย์จริง';
    return '<p class="sound-intro">'+introText+'</p>'+
      chapterInitialsHtml+
      chapterFinalsHtml+
      fullChartHtml+
      '<p class="sound-note" data-audio-status aria-live="polite">แหล่งเสียงพยางค์: <a href="https://github.com/hugolpz/audio-cmn" target="_blank" rel="noopener">Audio-CMN (CC BY-SA 4.0, 2015), Chen Wang, Hugo Pierre Lopez</a> · เสียงคำ/ตัวอักษร 轻声: <a href="https://github.com/hugolpz/audio-cmn" target="_blank" rel="noopener">Audio-CMN HSK (CC BY-SA 4.0, 2015), Yue Tan, Nicolas Vion, Hugo Pierre Lopez</a></p>';
  }

  function wordCard(item, label, extraClass) {
    const x = asTriple(item);
    return '<article class="word '+(extraClass || "")+'">'+
      (label ? '<small>'+esc(label)+'</small>' : '')+
      '<div class="hanzi" lang="zh">'+esc(x.h)+'</div>'+
      '<div class="pinyin">'+esc(x.p)+'</div>'+
      '<div class="meaning">'+esc(x.m)+'</div>'+
      '<button class="sound" type="button" data-say="'+esc(x.h)+'" data-pinyin="'+esc(x.p)+'">🔊 ฟังเสียง</button>'+
      '</article>';
  }

  function groupDialogueRows(rows, explicitSizes, lessonNumber) {
    if (!rows.length) return [];
    let sizes = Array.isArray(explicitSizes) ? explicitSizes.map(Number).filter(n => n > 0) : [];
    if (!sizes.length) {
      const known = {1:[2,3], 2:[3,4], 3:[5,7,4]};
      sizes = known[lessonNumber] || [];
    }
    if (!sizes.length || sizes.reduce((a,b)=>a+b,0) !== rows.length) return [rows];
    const groups = [];
    let offset = 0;
    sizes.forEach(size => {
      groups.push(rows.slice(offset, offset + size));
      offset += size;
    });
    return groups;
  }

  function dialogueLine(item) {
    const x = asTriple(item);
    const voiceText = chineseOnly(x.h);
    return '<div class="line"><div>'+
      '<b lang="zh">'+esc(x.h)+'</b>'+
      (x.p ? '<small>'+esc(x.p)+'</small>' : '')+
      (x.m ? '<p>'+esc(x.m)+'</p>' : '')+
      '</div><button class="sound" type="button" data-say="'+esc(voiceText)+'" data-pinyin="'+esc(x.p)+'" aria-label="ฟังเสียง">🔊</button></div>';
  }

  function sectionNav(lessonNumber) {
    const sectionFiveLabel = lessonNumber >= 4
      ? '5. 语法 | ไวยากรณ์'
      : '5 · พินอิน';
    return '<nav class="lesson-topic-tabs" aria-label="เลือกหัวข้อในบทเรียน">'+
      '<a href="#topic-sentences">一 · 句子 ประโยคหลัก</a>'+
      '<a href="#topic-conversations">二 · 会话 บทสนทนา</a>'+
      '<a href="#topic-substitution">三 · 替换与扩展 แทนคำ/ขยาย</a>'+
      '<a href="#topic-vocabulary">四 · 生词 คำศัพท์</a>'+
      '<a href="#phonetics">'+sectionFiveLabel+'</a>'+
      '<a href="#exercises">六 · 练习 แบบฝึกหัด</a>'+
      '<a href="#topic-writing">✍️ ฝึกเขียน</a>'+
      '</nav>';
  }

  function render(row, showDraftPreview, availableRows, lessonConfirmed = false, staffCanNavigate = false) {
    const L = row.content?.learning || {};
    const assessment = row.content?.assessment || {};
    const tests = assessment.tests || {};
    const game = row.content?.game || {};
    const words = Array.isArray(L.words) ? L.words : [];
    const sentences = Array.isArray(L.sentences) ? L.sentences : [];
    const dialogues = Array.isArray(L.dialogues) ? L.dialogues : [];
    const goals = Array.isArray(L.goals) ? L.goals : [];
    const subs = Array.isArray(L.sub) ? L.sub : [];
    const extensions = Array.isArray(L.ext) ? L.ext : [];
    const extensionGroups = Array.isArray(L.extension_dialogues) ? L.extension_dialogues : [];
    const notes = Array.isArray(L.notes) ? L.notes : [];
    const lessonNumber = Number(row.lesson_number) || 1;
    const sentenceStart = Number(L.sentence_start) || (lessonNumber - 1) * 4 + 1;
    const sentenceEnd = sentenceStart + Math.max(0, sentences.length - 1);
    const sentenceRange = sentences.length
      ? String(sentenceStart).padStart(3,"0") + (sentences.length > 1 ? "–" + String(sentenceEnd).padStart(3,"0") : "")
      : "";
    const titleTh = row.title_th || L.thai || "";
    const titleEn = row.title_en || L.en || "";
    const dateText = row.lesson_date
      ? new Date(row.lesson_date + "T00:00:00").toLocaleDateString("th-TH",{day:"numeric",month:"long",year:"numeric"})
      : (L.date || "");
    const unitText = row.unit_title || "ระดับเริ่มต้น";
    const actionId = encodeURIComponent(row.id);
    const groups = groupDialogueRows(dialogues, L.dialogue_groups, lessonNumber);
    const properNouns = words.map(asTriple).filter(x => /proper|ชื่อเฉพาะ/i.test(x.kind));
    const vocabWords = words.filter(x => !/proper|ชื่อเฉพาะ/i.test(asTriple(x).kind));

    const previous = availableRows.find(x => Number(x.lesson_number) === lessonNumber - 1);
    const next = availableRows.find(x => Number(x.lesson_number) === lessonNumber + 1);
    const previousLink = previous
      ? '<a class="btn" href="lesson.html?lesson='+encodeURIComponent(previous.id)+'">← บทที่ '+Number(previous.lesson_number)+'</a>'
      : '';
    const nextLink = next && (lessonConfirmed || staffCanNavigate)
      ? '<a class="btn" href="lesson.html?lesson='+encodeURIComponent(next.id)+'">บทที่ '+Number(next.lesson_number)+' →</a>'
      : '';

    const sentenceHtml = sentences.length
      ? sentences.map((item,index)=>wordCard(item,"ประโยค "+String(sentenceStart+index).padStart(3,"0"))).join("")
      : '<div class="empty-note">บทนี้ยังไม่มีประโยคตัวอย่างในฐานข้อมูล</div>';

    const dialogueHtml = groups.length
      ? groups.map((group,index)=>'<article class="dialogue">'+
          '<h3>บทสนทนา '+(index+1)+'</h3>'+
          group.map(dialogueLine).join("")+
        '</article>').join("")
      : '<div class="empty-note">บทนี้ยังไม่มีบทสนทนาในฐานข้อมูล</div>';

    const chapterTwoSubstitutionPinyin = {
      "您早！":"Nín zǎo!",
      "你们早！":"Nǐ men zǎo!",
      "张老师早！":"Zhāng lǎo shī zǎo!",
      "李老师早！":"Lǐ lǎo shī zǎo!",
      "他身体好吗？":"Tā shēn tǐ hǎo ma?",
      "你们身体好吗？":"Nǐ men shēn tǐ hǎo ma?",
      "他们身体好吗？":"Tā men shēn tǐ hǎo ma?",
      "王老师身体好吗？":"Wáng lǎo shī shēn tǐ hǎo ma?"
    };

    // Build a pronunciation lookup only from Pinyin already stored in this lesson.
    // Unknown Pinyin is deliberately left blank instead of being guessed.
    const sectionAudioPinyin = new Map();
    const sectionAudioTokens = new Map();
    const rememberAudioPinyin = item => {
      const x = asTriple(item);
      const sourceHanzi = normalizeAudioHanzi(x.h);
      const hanzi = (sourceHanzi.match(/[\u3400-\u4dbf\u4e00-\u9fff〇0-9]/g) || []).join("");
      if (hanzi && x.p) sectionAudioPinyin.set(hanzi, x.p);
      if (hanzi && x.tokens?.length) sectionAudioTokens.set(hanzi, x.tokens.slice());
    };
    [sentences, dialogues, words, extensions].forEach(list=>{
      if (Array.isArray(list)) list.forEach(rememberAudioPinyin);
    });
    extensionGroups.forEach(group=>{
      if (Array.isArray(group)) group.forEach(rememberAudioPinyin);
    });
    const getAudioTarget = value => {
      const normalized = normalizeAudioHanzi(value);
      const hanzi = (normalized.match(/[\u3400-\u4dbf\u4e00-\u9fff〇0-9]/g) || []).join("");
      if (hanzi) return hanzi;
      return "";
    };
    const getAudioPinyin = value => {
      const target = getAudioTarget(value);
      return sectionAudioPinyin.get(target) || "";
    };
    const audioButton = (value, label) => {
      const target = getAudioTarget(value);
      if (!target) return "";
      const pinyin = getAudioPinyin(target);
      const tokens = sectionAudioTokens.get(target);
      return '<button type="button" class="sound-mini section3-audio" data-say="'+esc(target)+'"'+
        (pinyin ? ' data-pinyin="'+esc(pinyin)+'"' : '')+
        (tokens?.length ? ' data-tokens="'+esc(JSON.stringify(tokens))+'"' : '')+
        ' aria-label="ฟังเสียง '+esc(label || target)+'">🔊 ฟังเสียง</button>';
    };

    const renderGenericSubstitutionOptions = variantsText => {
      const groupsText = String(variantsText || "").split(/[；;\n]+/).map(x=>x.trim()).filter(Boolean);
      if (!groupsText.length) return '<div class="guided-substitution-empty">ไม่มีตัวเลือกเพิ่มเติมในข้อมูลบทนี้</div>';
      return '<div class="guided-substitution-choice-groups">'+groupsText.map((groupText, groupIndex)=>{
        const options = groupText.split(/\s*\/\s*/).map(x=>x.trim()).filter(Boolean);
        return '<div class="guided-substitution-choice-group" data-group="'+(groupIndex+1)+'">'+
          options.map(option=>{
            const target = getAudioTarget(option);
            const pinyin = target ? getAudioPinyin(target) : "";
            return '<div class="guided-substitution-choice">'+
              '<span class="guided-substitution-choice-text" lang="zh">'+esc(option)+'</span>'+
              (target ? audioButton(option,option) : '')+
              (pinyin ? '<small class="guided-substitution-choice-pinyin">'+esc(pinyin)+'</small>' : '')+
            '</div>';
          }).join("")+
        '</div>';
      }).join("")+'</div>';
    };

    const highlightSubstitutionTerm = (text, term) => {
      const value = String(text || "");
      const target = String(term || "");
      const index = target ? value.indexOf(target) : -1;
      if (index < 0) return esc(value);
      return esc(value.slice(0,index))+
        '<u class="substitution-highlight">'+esc(target)+'</u>'+
        esc(value.slice(index+target.length));
    };
    const renderGuidedSubstitutionAudio = (hanzi,pinyin,label,tokens) => {
      const target = getAudioTarget(hanzi);
      const pinyinText = String(pinyin || getAudioPinyin(target) || '').trim();
      const wordTokens = Array.isArray(tokens) && tokens.length ? tokens : sectionAudioTokens.get(target);
      return '<button type="button" class="sound-mini guided-substitution-audio" data-say="'+esc(target || hanzi)+'"'+
        (pinyinText ? ' data-pinyin="'+esc(pinyinText)+'"' : '')+
        (wordTokens?.length ? ' data-tokens="'+esc(JSON.stringify(wordTokens))+'"' : '')+
        ' aria-label="ฟังเสียง '+esc(label || hanzi)+'">🔊 ฟังเสียง</button>';
    };
    const renderGuidedSubstitution = item => {
      const base = String(item.base || "");
      const baseLine = '<div class="guided-substitution-line">'+
        '<span class="guided-substitution-label">'+esc(item.questionLabel || "")+'</span>'+
        '<span class="guided-substitution-hanzi" lang="zh">'+highlightSubstitutionTerm(base,item.underline)+'</span>'+
        renderGuidedSubstitutionAudio(base,item.basePinyin,base,item.baseTokens || item.tokens)+
      '</div>'+
      (item.basePinyin ? '<div class="guided-substitution-pinyin">'+esc(item.basePinyin)+'</div>' : '');
      const answerLine = item.answer
        ? '<div class="guided-substitution-line">'+
            '<span class="guided-substitution-label">'+esc(item.answerLabel || "B.")+'</span>'+
            '<span class="guided-substitution-hanzi" lang="zh">'+esc(item.answer)+'</span>'+
            renderGuidedSubstitutionAudio(item.answer,item.answerPinyin,item.answer,item.answerTokens)+
          '</div>'+
          (item.answerPinyin ? '<div class="guided-substitution-pinyin">'+esc(item.answerPinyin)+'</div>' : '')
        : '';
      const choices = Array.isArray(item.choices) ? item.choices : [];
      const sentences = Array.isArray(item.sentences) ? item.sentences : [];
      return '<article class="guided-substitution-card">'+
        '<div class="guided-substitution-heading">'+esc(item.number || "")+'</div>'+
        baseLine+answerLine+
        '<div class="guided-substitution-instruction">'+esc(item.instruction || "ใช้คำแทนในตัวอย่าง:")+
          ' '+choices.map(choice=>'<strong lang="zh">'+esc(choice)+'</strong>').join(' <span>/</span> ')+
        '</div>'+
        '<div class="guided-substitution-results">'+sentences.map(sentence=>
          '<div class="guided-substitution-result">'+
            '<span class="guided-substitution-hanzi" lang="zh">'+esc(sentence.hanzi || "")+'</span>'+
            (sentence.pinyin ? '<span class="guided-substitution-pinyin">'+esc(sentence.pinyin)+'</span>' : '')+
            renderGuidedSubstitutionAudio(sentence.hanzi,sentence.pinyin,sentence.hanzi,sentence.tokens)+
          '</div>'
        ).join("")+'</div>'+
      '</article>';
    };

    const renderGuidedSubstitutionAudioSet = item => {
      const base = String(item.base || "");
      const basePinyin = String(item.basePinyin || "");
      const choices = Array.isArray(item.choices) ? item.choices : [];
      const sentences = Array.isArray(item.sentences) ? item.sentences : [];
      const choiceCards = choices.map(choice=>{
        const hanzi = typeof choice === "string" ? choice : String(choice.hanzi || "");
        const pinyin = typeof choice === "string" ? getAudioPinyin(hanzi) : String(choice.pinyin || "");
        return '<div class="chapter4-choice-card">'+
          '<span class="chapter4-choice-hanzi" lang="zh">'+esc(hanzi)+'</span>'+
          (pinyin ? '<span class="chapter4-choice-pinyin">'+esc(pinyin)+'</span>' : '')+
          renderGuidedSubstitutionAudio(hanzi,pinyin,hanzi,typeof choice === "object" ? choice.tokens : null)+
        '</div>';
      }).join("");
      const sentenceCards = sentences.map(sentence=>
        '<div class="chapter4-sentence-card">'+
          '<span class="chapter4-sentence-hanzi" lang="zh">'+esc(sentence.hanzi || "")+'</span>'+
          (sentence.pinyin ? '<span class="chapter4-sentence-pinyin">'+esc(sentence.pinyin)+'</span>' : '')+
          renderGuidedSubstitutionAudio(sentence.hanzi,sentence.pinyin,sentence.hanzi)+
        '</div>'
      ).join("");
      const pinyinLine = basePinyin
        ? '<div class="guided-substitution-pinyin">'+
            (item.speakerPinyin ? '<span class="chapter4-speaker-pinyin">'+esc(item.speakerPinyin)+'</span> ' : '')+
            esc(basePinyin)+
          '</div>'
        : '';
      return '<article class="guided-substitution-card chapter4-audio-substitution">'+
        '<div class="guided-substitution-heading">'+esc(item.number || "")+'</div>'+
        '<div class="guided-substitution-line">'+
          '<span class="guided-substitution-label">'+esc(item.questionLabel || "")+'</span>'+
          '<span class="guided-substitution-hanzi" lang="zh">'+highlightSubstitutionTerm(base,item.underline)+'</span>'+
          renderGuidedSubstitutionAudio(base,basePinyin,base)+
        '</div>'+
        pinyinLine+
        '<div class="guided-substitution-instruction">'+esc(item.instruction || "คำหรือวลีที่ใช้แทน")+'</div>'+
        '<div class="chapter4-choice-grid">'+choiceCards+'</div>'+
        '<div class="chapter4-sentence-list">'+sentenceCards+'</div>'+
      '</article>';
    };

    const renderStandardSubstitution = (item,index) => {
      const base = Array.isArray(item) ? item[0] : (item?.base || item?.h || "");
      const variants = Array.isArray(item) ? item[1] : (item?.variants || item?.m || "");
      const note = Array.isArray(item) ? (item[2] || "") : (item?.note || "");
      const number = item?.number || (String(index+1)+".");
      const underline = item?.underline || "";
      const basePinyin = item?.basePinyin || getAudioPinyin(base);
      const baseLine = '<div class="guided-substitution-line">'+
        '<span class="guided-substitution-hanzi" lang="zh">'+highlightSubstitutionTerm(base,underline)+'</span>'+
        audioButton(base,"ประโยคต้นแบบ")+
      '</div>'+
      (basePinyin ? '<div class="guided-substitution-pinyin">'+esc(basePinyin)+'</div>' : '');
      const instruction = note || item?.instruction || "คำหรือวลีที่ใช้แทน";
      return '<article class="guided-substitution-card">'+
        '<div class="guided-substitution-heading">'+esc(number)+'</div>'+
        baseLine+
        '<div class="guided-substitution-instruction">'+esc(instruction)+'</div>'+
        renderGenericSubstitutionOptions(variants)+
      '</article>';
    };

    const renderChapterTwoSubstitution = (item,index) => {
      const phrase = Array.isArray(item) ? item[0] : (item?.base || item?.h || "");
      const variantsText = String(Array.isArray(item) ? item[1] : (item?.variants || item?.m || ""));
      const note = Array.isArray(item) ? (item[2] || "") : (item?.note || "");
      const variantParts = variantsText.split(/\s*\/\s*/).map(value=>value.trim()).filter(Boolean);
      const variantSentences = variantParts.map(part=>String(phrase || "").replace(/^你/,part));
      const basePinyin = getAudioPinyin(phrase);
      return '<article class="guided-substitution-card">'+
        '<div class="guided-substitution-heading">'+(index+1)+'.</div>'+
        '<div class="guided-substitution-line">'+
          '<span class="guided-substitution-hanzi" lang="zh">'+esc(phrase)+'</span>'+
          audioButton(phrase,"ประโยคต้นแบบ")+
        '</div>'+
        (basePinyin ? '<div class="guided-substitution-pinyin">'+esc(basePinyin)+'</div>' : '')+
        '<div class="guided-substitution-instruction">'+(note ? esc(note) : 'ใช้คำแทนในตัวอย่าง:')+
          ' '+variantParts.map(value=>'<strong lang="zh">'+esc(value)+'</strong>').join(' <span>/</span> ')+
        '</div>'+
        '<div class="guided-substitution-results">'+variantSentences.map(variantPhrase=>{
          const variantPinyin = chapterTwoSubstitutionPinyin[variantPhrase] || "";
          return '<div class="guided-substitution-result">'+
            '<span class="guided-substitution-hanzi" lang="zh">'+esc(variantPhrase)+'</span>'+
            (variantPinyin ? '<span class="guided-substitution-pinyin">'+esc(variantPinyin)+'</span>' : '')+
            '<button type="button" class="sound-mini guided-substitution-audio" data-say="'+esc(variantPhrase)+'"'+
              (variantPinyin ? ' data-pinyin="'+esc(variantPinyin)+'"' : '')+
              ' aria-label="ฟังเสียง '+esc(variantPhrase)+'">🔊 ฟังเสียง</button>'+
          '</div>';
        }).join("")+'</div>'+
      '</article>';
    };

    const substitutionHtml = subs.length
      ? subs.map((item,index)=>{
          if (lessonNumber === 2) return renderChapterTwoSubstitution(item,index);
          if (!Array.isArray(item) && item?.kind === "guided-substitution-audio") {
            return renderGuidedSubstitutionAudioSet(item);
          }
          if (!Array.isArray(item) && item?.kind === "guided-substitution") {
            return renderGuidedSubstitution(item);
          }
          return renderStandardSubstitution(item,index);
        }).join("")
      : '<div class="empty-note">ยังไม่มีตัวอย่างการแทนคำในบทนี้</div>';

    const extensionHtml = extensions.length
      ? (lessonNumber === 2 ? '<h4>日期 · Dates | การบอกวันที่</h4>' : '')+
        '<div class="guided-substitution-extension-grid">'+extensions.map((item,index)=>{
          const x=asTriple(item);
          return '<article class="guided-substitution-card guided-extension-card">'+
            '<div class="guided-substitution-heading">'+(index+1)+'.</div>'+
            '<div class="guided-substitution-line">'+
              '<span class="guided-substitution-hanzi" lang="zh">'+esc(x.h)+'</span>'+
              audioButton(x.h,x.h)+
            '</div>'+
            (x.p ? '<div class="guided-substitution-pinyin">'+esc(x.p)+'</div>' : '')+
            (x.m ? '<div class="guided-extension-translation">'+esc(x.m)+'</div>' : '')+
          '</article>';
        }).join("")+'</div>'
      : '';

    const extensionDialogueHtml = extensionGroups.length
      ? extensionGroups.filter(group=>Array.isArray(group) && group.length).map((group,index)=>
          '<article class="guided-substitution-card guided-extension-dialogue">'+
            '<div class="guided-substitution-heading">บทสนทนาขยายชุดที่ '+(index+1)+'</div>'+
            '<div class="guided-extension-dialogue-lines">'+group.map(dialogueLine).join("")+'</div>'+
          '</article>'
        ).join("")
      : '';

    const vocabHtml = vocabWords.length
      ? vocabWords.map((item,index)=>wordCard(item,"คำศัพท์ "+(index+1))).join("")
      : '<div class="empty-note">บทนี้ยังไม่มีคำศัพท์ในฐานข้อมูล</div>';

    const nameHtml = properNouns.length
      ? '<h3>专名 Proper Nouns · ชื่อเฉพาะ</h3><div class="names">'+properNouns.map(item=>{
          const x=asTriple(item);return '<div class="name"><b lang="zh">'+esc(x.h)+'</b><span>'+esc(x.p)+'</span></div>';
        }).join("")+'</div>'
      : '';

    // Section 5: Chapters 1-3 retain Pinyin; Chapters 4-20 show grammar data only.
    const phonHtml = '<div class="phon"><b>PINYIN · สัทศาสตร์</b>'+
      renderPinyinBasics(lessonNumber, L.phon)+'</div>';

    const GRAMMAR_EXAMPLE_PINYIN = {
      "他来。":"Tā lái.",
      "张老师在家。":"Zhāng lǎoshī zài jiā.",
      "我去北京大学。":"Wǒ qù Běijīng Dàxué.",
      "他的书":"Tā de shū",
      "张老师的学生":"Zhāng lǎoshī de xuésheng",
      "王兰的哥哥":"Wáng Lán de gēge",
      "我哥哥":"Wǒ gēge",
      "他姐姐":"Tā jiějie",
      "我们学校":"Wǒmen xuéxiào",
      "他是大夫。":"Tā shì dàifu.",
      "大卫是她哥哥。":"Dàwèi shì tā gēge.",
      "我不是学生，是老师。":"Wǒ bú shì xuésheng, shì lǎoshī."
    };
    const grammarSections = Array.isArray(L.grammar_sections) ? L.grammar_sections : [];
    const grammarHtml = grammarSections.length
      ? '<div class="grammar-section-list">'+grammarSections.map((section,index)=>{
          const examples = Array.isArray(section.examples) ? section.examples : [];
          return '<article class="grammar-section-card">'+
            '<div class="grammar-section-heading">'+
              '<span class="grammar-section-number">'+esc(section.number || (index+1)+'.')+'</span>'+
              '<span class="grammar-section-title" lang="zh">'+esc(section.titleZh || '')+'</span>'+
              (section.titleEn ? '<span class="grammar-section-title-en">'+esc(section.titleEn)+'</span>' : '')+
            '</div>'+
            (section.explanationZh ? '<p class="grammar-explanation-zh" lang="zh">'+esc(section.explanationZh)+'</p>' : '')+
            (section.explanationEn ? '<p class="grammar-explanation-en">'+esc(section.explanationEn)+'</p>' : '')+
            (section.explanationTh ? '<p class="grammar-explanation-th">'+esc(section.explanationTh)+'</p>' : '')+
            '<div class="grammar-example-grid">'+examples.map((example,exampleIndex)=>{
              const hanzi = String(example.hanzi || '');
              const cleanAudio = hanzi.replace(/（[^）]*）/g,'').replace(/\([^)]*\)/g,'').trim();
              const audioPinyin = String(example.pinyin || getAudioPinyin(cleanAudio) || GRAMMAR_EXAMPLE_PINYIN[cleanAudio] || '').trim();
              const audioTokens = sectionAudioTokens.get(getAudioTarget(cleanAudio));
              const reference = [example.reference,example.referenceTh].filter(Boolean).join(' · ');
              return '<article class="grammar-example-card">'+
                '<div class="grammar-example-number">'+(Array.from('①②③④⑤⑥⑦⑧⑨⑩')[exampleIndex] || (exampleIndex+1)+'.')+'</div>'+
                '<div class="grammar-example-content">'+
                  '<div class="grammar-example-hanzi" lang="zh">'+esc(hanzi)+'</div>'+
                  (example.pinyin ? '<div class="grammar-example-pinyin">'+esc(example.pinyin)+'</div>' : '')+
                  (reference ? '<div class="grammar-example-reference">'+esc(reference)+'</div>' : '')+
                '</div>'+
                '<button type="button" class="sound-mini grammar-example-audio" data-say="'+esc(cleanAudio)+'"'+(audioPinyin ? ' data-pinyin="'+esc(audioPinyin)+'"' : '')+(audioTokens?.length ? ' data-tokens="'+esc(JSON.stringify(audioTokens))+'"' : '')+' aria-label="ฟังเสียง '+esc(cleanAudio)+'">🔊 ฟังเสียง</button>'+
              '</article>';
            }).join('')+'</div>'+
          '</article>';
        }).join('')+'</div>'
      : '<div class="empty-note">ยังไม่มีเนื้อหาไวยากรณ์ของบทนี้</div>';

    const sectionFiveHtml = lessonNumber >= 4
      ? '<section class="panel lesson-topic" id="phonetics"><h2>5. 语法 | ไวยากรณ์</h2>'+grammarHtml+'</section>'
      : '<section class="panel lesson-topic" id="phonetics"><h2>5 · PINYIN | สัทศาสตร์</h2>'+phonHtml+'</section>';

    const notesHtml = notes.length
      ? '<div class="hint-box"><b>ข้อควรจำ</b><ul>'+notes.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul></div>'
      : '';

    const testLabels = {
      vocabulary:["คำศัพท์","Vocabulary"],
      sentences:["ประโยค","Sentences"],
      listening:["การฟัง","Listening"],
      conversation:["บทสนทนา","Conversation"],
      reading:["การอ่าน","Reading"],
      speaking:["การพูด","Speaking Assessment"]
    };
    const categories = Object.keys(testLabels);
    const categoryHtml = '<div class="exercise-category-grid">'+categories.map(key=>{
          const info=testLabels[key];
          const isSpeaking=key==="speaking";
          const count=isSpeaking?null:(Array.isArray(tests[key])?tests[key].length:0);
          // The scored speaking test starts from the tests page; view=speaking is practice only.
          const destination='dashboard.html?view=tests&lesson='+actionId;
          const label=isSpeaking?"เริ่มทดสอบการพูด →":"เริ่มทำแบบฝึกหัด →";
          return '<article class="exercise-category"><b>'+esc(info[0])+'</b><small>'+esc(info[1])+(count===null?'':' · '+count+' ข้อ')+'</small><a href="'+destination+'"'+(isSpeaking?'':' data-assessment-entry="1"')+'>'+label+'</a></article>';
        }).join("")+'</div>';

    // Book-based phonetic drills are stored in learning.exercises for each lesson.
    // Render only source-backed content; no synthetic questions or unverified audio.
    const exerciseSections = Array.isArray(L.exercises?.sections) ? L.exercises.sections : [];
    const renderPracticeItem = item => {
      const practiceHanzi=normalizeAudioHanzi(item.hanzi||"");
      const pronunciation=window.BirdMandarinPronunciation;
      // Lesson authors may pin a verified recording sequence for minimal tone pairs.
      // This prevents a later pronunciation-engine change from merging the contrast.
      const pinnedAudioSeq=String(item.audioSequence||"").trim();
      const audioSeq=pinnedAudioSeq || (item.hanzi&&item.pinyin&&typeof pronunciation?.toAudioSequenceAttribute==="function"
        ?pronunciation.toAudioSequenceAttribute(item.pinyin,{hanzi:practiceHanzi,tokens:item.tokens||undefined})
        :"");
      const audioButton=item.hanzi&&item.pinyin
        ?item.audioMode==="native-phrase"
          ?'<button class="sound phonetic-practice-sound" type="button" data-say="'+esc(item.hanzi)+'" aria-label="ฟังเสียงภาษาจีน '+esc(item.hanzi)+'">🔊 ฟังเสียง</button>'
          :audioSeq
            ?'<button class="sound phonetic-practice-sound" type="button" data-audio-seq="'+esc(audioSeq)+'" data-idle-text="🔊 ฟังเสียง '+esc(item.pinyin)+'" aria-label="ฟังเสียงตามพินอิน '+esc(item.pinyin)+'">🔊 ฟังเสียง</button>'
            :'<button class="sound phonetic-practice-sound" type="button" data-say="'+esc(item.hanzi)+'" data-pinyin="'+esc(item.pinyin)+'" aria-label="ฟังเสียง '+esc(item.pinyin)+'">🔊 ฟังเสียง</button>'
        :"";
      const meaningHtml=item.meaningTh
        ?'<div class="phonetic-practice-meaning">'+esc(item.meaningTh)+'</div>'
        :"";
      const notesHtml=Array.isArray(item.pronunciationNotes)&&item.pronunciationNotes.length
        ?'<div class="phonetic-practice-notes">'+item.pronunciationNotes.map(note=>
          '<div class="phonetic-practice-note"><strong>'+esc(note.hanzi||"")+' ('+esc(note.pinyin||"")+')</strong>'+
          '<span>'+esc(note.toneName||"")+' · '+esc(note.description||"")+'</span></div>'
        ).join("")+'</div>'
        :"";
      return '<article class="phonetic-practice-card">'+
        '<div class="phonetic-practice-pinyin">'+esc(item.pinyin || "")+'</div>'+
        '<div class="phonetic-practice-hanzi" lang="zh">'+esc(item.hanzi || "")+'</div>'+
        meaningHtml+notesHtml+audioButton+
      '</article>';
    };
    const bookExerciseHtml = exerciseSections.length
      ? exerciseSections.map(section=>{
          const heading = '<h4>'+esc(section.titleZh || "")+
            (section.titleEn ? ' · '+esc(section.titleEn) : "")+
            (section.titleTh ? ' | '+esc(section.titleTh) : "")+'</h4>';
          if (Array.isArray(section.pairs)) {
            return '<div class="phonetic-exercise-section">'+heading+
              '<div class="phonetic-pair-grid">'+section.pairs.map(pair=>
                (pair.dividerBefore ? '<div class="phonetic-pair-divider" aria-hidden="true"></div>' : '')+
                '<article class="phonetic-pair">'+
                  (pair.contrast ? '<div class="phonetic-pair-label">'+esc(pair.contrast)+'</div>' : '')+
                  '<div class="phonetic-pair-items">'+(Array.isArray(pair.items)?pair.items:[]).map(renderPracticeItem).join("")+'</div>'+
                '</article>'
              ).join("")+'</div></div>';
          }
          const items = Array.isArray(section.items) ? section.items : [];
          return '<div class="phonetic-exercise-section">'+heading+
            (section.note ? '<p class="sub">'+esc(section.note)+'</p>' : '')+
            '<div class="phonetic-practice-grid">'+items.map(renderPracticeItem).join("")+'</div></div>';
        }).join("")
      : '<div class="empty-note">ยังไม่มีแบบฝึกหัดจากหนังสือของบทนี้</div>';

    const goalHtml = goals.length
      ? '<ul class="goals">'+goals.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>'
      : '<div class="empty-note">ยังไม่ได้ระบุเป้าหมายการเรียนรู้</div>';

    const learningButtons = '<div class="lesson-action-row">'+
      '<a href="dashboard.html?view=tests&lesson='+actionId+'" data-assessment-entry="1">▣ แบบทดสอบ</a>'+
      '<a class="secondary" href="dashboard.html?view=games&lesson='+actionId+'">♧ เกมการเรียนรู้ ('+(Array.isArray(game.fill)?game.fill.length:0)+' ข้อ)</a>'+
      '<a class="secondary" href="dashboard.html?view=speaking&lesson='+actionId+'">♬ ฝึกพูด</a>'+
      '<a class="secondary" href="dashboard.html?view=review&lesson='+actionId+'">◌ ทบทวนคำศัพท์</a>'+
      '</div>';

    const dateMeta = [
      dateText,
      unitText,
      sentenceRange ? "ประโยค "+sentenceRange : ""
    ].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join("");

    root.className = "";
    root.innerHTML =
      '<section class="hero lesson-cover" style="--c:'+LESSON_COLORS[(lessonNumber-1)%LESSON_COLORS.length]+'">'+
        '<svg class="lesson-cover-art" viewBox="0 0 240 110" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">'+LESSON_SCENES[(lessonNumber-1)%LESSON_SCENES.length]+'</svg>'+
        '<div class="eyebrow">CHINESE LESSON · '+String(lessonNumber).padStart(2,"0")+'</div>'+
        '<h1>บทที่ '+String(lessonNumber).padStart(2,"0")+' <span lang="zh">'+esc(row.title_zh)+'</span></h1>'+
        '<p>'+esc(dash(titleEn)+(titleEn&&titleTh?" · ":"")+titleTh)+'</p>'+
        '<div class="meta">'+dateMeta+'</div>'+
      '</section>'+
      (showDraftPreview?'<div class="draft-banner" role="status">โหมดตรวจสอบบทเรียนฉบับร่าง · แสดงเฉพาะครูและผู้ดูแลระบบ · นักเรียนยังไม่สามารถเข้าถึงบทนี้ได้</div>':'')+
      learningButtons+
      sectionNav(lessonNumber)+
      '<section class="panel"><h2>🎯 เป้าหมายการเรียนรู้</h2>'+goalHtml+'</section>'+
      '<section class="panel lesson-topic" id="topic-sentences"><h2>一 · 句子 Sentences | ประโยคหลัก</h2>'+
        '<p class="sub">ประโยค '+esc(sentenceRange)+' · ฟังเสียง อ่านพินอิน และฝึกใช้</p><div class="grid">'+sentenceHtml+'</div></section>'+
      '<section class="panel lesson-topic" id="topic-conversations"><h2>二 · 会话 Conversations | บทสนทนา</h2>'+
        '<p class="sub">อ่านตามบทบาท ฟังเสียง และฝึกถาม–ตอบกับเพื่อนหรือครู</p>'+dialogueHtml+'</section>'+
      '<section class="panel lesson-topic" id="topic-substitution"><h2>三 · 替换与扩展 | การแทนคำและขยายประโยค</h2>'+
        '<h3>替换 Substitution · การแทนคำ</h3>'+substitutionHtml+
        '<h3>扩展 Extension · การขยายประโยค</h3>'+
        (extensionHtml + extensionDialogueHtml || '<div class="empty-note">ยังไม่มีเนื้อหา Extension ในบทนี้</div>')+
      '</section>'+
      '<section class="panel lesson-topic" id="topic-vocabulary"><h2>四 · 生词 New Words | คำศัพท์ใหม่</h2>'+
        '<p class="sub">แตะฟังเสียงเพื่อฝึกออกเสียงคำศัพท์ในบทนี้</p><div class="grid">'+vocabHtml+'</div>'+nameHtml+'</section>'+
      sectionFiveHtml+
      (notes.length?'<section class="panel lesson-notes" id="lesson-notes"><h2>📝 ข้อควรจำ</h2>'+notesHtml+'</section>':'')+
      '<section class="panel lesson-topic" id="exercises"><h2>六 · 练习 Exercises | แบบฝึกหัด</h2>'+
        '<p class="sub">แบบฝึกหัดจากหนังสือเรียน ตามลำดับต้นฉบับ</p>'+
        '<div class="book-exercise"><h3>'+(lessonNumber === 3 ? '课本练习 · Textbook exercises | แบบฝึกหัดจากหนังสือ' : '语音练习 · Phonetic drills | แบบฝึกเสียง')+'</h3>'+bookExerciseHtml+'</div>'+
        '<div class="book-exercise"><h3>แบบทดสอบท้ายบท · Chapter assessment</h3>'+categoryHtml+'</div>'+
        '<div class="lesson-completion-box" style="margin-top:18px;padding:18px;border:1px solid #cfe5dc;border-radius:16px;background:#f3faf6">'+
          '<h3>ยืนยันการเรียนบทนี้</h3><p>ทำแบบทดสอบให้ครบทั้ง 6 หมวด รวมการพูด และได้คะแนนรวม '+LESSON_ASSESSMENT_PASS_THRESHOLD+'% ขึ้นไป จึงจะผ่านบทนี้</p>'+
          '<div id="lessonScoreSummary"></div>'+
          '<button type="button" class="lesson-check" id="confirmLessonCompletion" role="checkbox" aria-checked="false" style="--c:'+LESSON_COLORS[(lessonNumber-1)%LESSON_COLORS.length]+'">'+
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.8 4.8L19 7.5"/></svg><span>ยืนยันว่าเรียนบทนี้แล้ว</span></button>'+
          '<span id="lessonCompletionStatus" role="status" style="display:block;margin-top:10px"></span>'+
        '</div>'+
      '</section>'+
      '<section class="panel lesson-topic" id="topic-writing"><h2>✍️ ฝึกเขียนอักษรจีนด้วยมือ</h2>'+
        '<p class="sub">ใช้นิ้วมือ เมาส์ หรือปากกาสัมผัสเขียนอักษรบนกระดาน แล้วล้างเพื่อฝึกใหม่ได้</p>'+
        '<div class="writing"><div><canvas id="drawBoard" class="draw" width="340" height="340"></canvas>'+
          '<div class="actions"><button class="btn" id="clearBoard" type="button">ล้างกระดาน</button><button class="btn" id="saveBoard" type="button">บันทึกภาพการเขียน</button></div>'+
          '<div id="drawStatus" class="status" aria-live="polite"></div></div>'+
          '<div><h3>เลือกตัวอักษรเพื่อฝึกดูลำดับขีด</h3><div id="charPicker" class="char-picker">'+
            [...new Set(vocabWords.flatMap(item=>Array.from(asTriple(item).h)))].filter(ch=>/[\u3400-\u9fff]/.test(ch)).map((ch,index)=>'<button type="button" class="char" data-char="'+esc(ch)+'" aria-pressed="'+(index===0)+'">'+esc(ch)+'</button>').join("")+
          '</div><div class="actions"><button class="btn" id="showStroke" type="button">▶ ดูลำดับขีด</button><button class="btn" id="quizStroke" type="button">✍️ ฝึกเขียนตามลำดับ</button></div>'+
          '<div class="writerbox"><div id="writer"></div></div><div id="strokeStatus" class="status">เลือกตัวอักษร แล้วกดดูตัวอย่างลำดับขีด</div></div></div>'+
        '<div class="hint">หมายเหตุ: ระบบลำดับขีดใช้ Hanzi Writer ผ่านอินเทอร์เน็ต หากโหลดข้อมูลตัวอักษรไม่สำเร็จ ยังสามารถฝึกเขียนด้วยมือบนกระดานด้านซ้ายได้ตามปกติ</div>'+
      '</section>'+
      '<section class="panel"><div class="lesson-end-nav"><a class="btn" href="dashboard.html?view=lessons">กลับหน้ารวมบทเรียน</a>'+previousLink+'<span id="nextLessonLinkContainer">'+nextLink+'</span></div></section>';

    if (lessonNumber === 5) {
      const substitutionSection = root.querySelector("#topic-substitution");
      const terms = ["我介绍", "北京大学", "张老师"];
      const matcher = new RegExp("(" + terms.join("|") + ")", "g");
      if (substitutionSection) {
        const walker = document.createTreeWalker(substitutionSection, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        while (walker.nextNode()) {
          if (matcher.test(walker.currentNode.nodeValue)) textNodes.push(walker.currentNode);
          matcher.lastIndex = 0;
        }
        textNodes.forEach(node => {
          const value = node.nodeValue;
          const fragment = document.createDocumentFragment();
          let lastIndex = 0;
          value.replace(matcher, (match, term, offset) => {
            fragment.appendChild(document.createTextNode(value.slice(lastIndex, offset)));
            const span = document.createElement("span");
            span.className = "chapter5-blue-term";
            span.textContent = term;
            fragment.appendChild(span);
            lastIndex = offset + match.length;
            return match;
          });
          fragment.appendChild(document.createTextNode(value.slice(lastIndex)));
          node.parentNode?.replaceChild(fragment, node);
          matcher.lastIndex = 0;
        });
      }
    }

    bindAudio();
    bindWriting(row, vocabWords);
  }

  function bindAudio() {
    // [data-say] and [data-audio-seq] are delegated globally by chinese-audio.js and pinyin-audio-sequences.js
  }

  function bindWriting(row, words) {
    const canvas = root.querySelector("#drawBoard");
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.lineWidth = 8;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#0f766e";
    let drawing = false;
    const point = event => {
      const rect = canvas.getBoundingClientRect();
      return {
        x:(event.clientX-rect.left)*canvas.width/rect.width,
        y:(event.clientY-rect.top)*canvas.height/rect.height
      };
    };
    canvas.addEventListener("pointerdown",event=>{
      drawing=true;
      canvas.setPointerCapture(event.pointerId);
      const p=point(event);context.beginPath();context.moveTo(p.x,p.y);
    });
    canvas.addEventListener("pointermove",event=>{
      if(!drawing)return;
      const p=point(event);context.lineTo(p.x,p.y);context.stroke();
    });
    ["pointerup","pointercancel","lostpointercapture"].forEach(name=>{
      canvas.addEventListener(name,()=>{drawing=false;});
    });
    root.querySelector("#clearBoard")?.addEventListener("click",()=>{
      context.clearRect(0,0,canvas.width,canvas.height);
      root.querySelector("#drawStatus").textContent="ล้างกระดานแล้ว เริ่มเขียนใหม่ได้เลย";
    });
    root.querySelector("#saveBoard")?.addEventListener("click",()=>{
      const link=document.createElement("a");
      link.download="BIRD-Chinese-Lesson-"+String(row.lesson_number).padStart(2,"0")+"-writing.png";
      link.href=canvas.toDataURL("image/png");link.click();
      root.querySelector("#drawStatus").textContent="บันทึกภาพแล้ว";
    });

    let currentChar=root.querySelector("[data-char]")?.dataset.char||"你";
    async function showStroke(mode) {
      const status=root.querySelector("#strokeStatus");
      const stage=root.querySelector("#writer");
      if(!status||!stage)return;
      status.textContent="กำลังโหลดระบบลำดับขีด…";
      if(!window.HanziWriter) {
        await new Promise(resolve=>{
          const script=document.createElement("script");
          script.src="https://cdn.jsdelivr.net/npm/hanzi-writer@3.7.2/dist/hanzi-writer.min.js";
          script.onload=resolve;script.onerror=resolve;document.head.appendChild(script);
        });
      }
      if(!window.HanziWriter){status.textContent="โหลดระบบลำดับขีดไม่สำเร็จ สามารถฝึกบนกระดานด้านซ้ายได้";return;}
      stage.innerHTML="";
      try {
        const writer=window.HanziWriter.create(stage,currentChar,{
          width:240,height:240,padding:12,showOutline:true,showCharacter:false,
          strokeAnimationSpeed:1,delayBetweenStrokes:450
        });
        if(mode==="quiz") writer.quiz({onComplete:()=>{status.textContent="ยอดเยี่ยม! เขียนตามลำดับขีดได้ถูกต้อง";}});
        else writer.animateCharacter({onComplete:()=>{status.textContent="แสดงลำดับขีดครบแล้ว";}});
      } catch(error) {
        status.textContent="ไม่พบข้อมูลลำดับขีดของอักษรนี้";
      }
    }
    root.querySelectorAll("[data-char]").forEach(button=>{
      button.addEventListener("click",()=>{
        currentChar=button.dataset.char;
        root.querySelectorAll("[data-char]").forEach(item=>{
          item.setAttribute("aria-pressed",String(item===button));
        });
        showStroke("animate");
      });
    });
    root.querySelector("#showStroke")?.addEventListener("click",()=>showStroke("animate"));
    root.querySelector("#quizStroke")?.addEventListener("click",()=>showStroke("quiz"));
    if(currentChar) showStroke("animate");
  }

  async function start() {
    if(!cfg.url||!cfg.anonKey) {
      root.innerHTML='<div class="error">ระบบเชื่อมต่อฐานข้อมูลยังไม่พร้อม</div>';
      return;
    }
    const db=createClient(cfg.url,cfg.anonKey);
    const {data:{session},error}=await db.auth.getSession();
    if(error||!session?.user){window.location.replace("member.html");return;}
    const {data:profileRow,error:profileError}=await db.from("profiles").select("role").eq("id",session.user.id).maybeSingle();
    const isStaff=!profileError&&["teacher","admin"].includes(profileRow?.role);
    const {data:membershipStatus,error:membershipError}=await db.rpc("membership_access_status");
    if(!isStaff&&(membershipError||!membershipStatus?.has_access)){
      if(window.BirdMembership){
        window.BirdMembership.renderGate(root,db,session.user,membershipError?{has_access:false,status:"verify_error"}:membershipStatus,()=>window.location.reload());
      }else{
        root.innerHTML='<section class="error" style="max-width:650px;margin:35px auto;padding:28px;border:1px solid #e6dfca;border-radius:18px;background:#fff9e9"><h2>ต้องเปิดใช้งานสมาชิกก่อนเข้าเรียน</h2><p>กรุณากลับไปหน้า Dashboard เพื่อกรอกรหัสสมาชิก 4 หลัก</p><a href="dashboard.html">กลับไปเปิดใช้งานสมาชิก</a></section>';
      }
      return;
    }
    if(!isStaff){
      window.setInterval(async()=>{
        try{
          const {data,error}=await db.rpc("membership_access_status");
          if(!error&&data&&!data.has_access&&window.BirdMembership){
            window.BirdMembership.renderGate(root,db,session.user,data,()=>window.location.reload());
          }
        }catch{}
      },60000);
    }
    if(!window.BirdCourseStore){root.innerHTML='<div class="error">ไม่พบระบบโหลดหลักสูตรกลาง</div>';return;}
    const course=await window.BirdCourseStore.configure(db,session.user);
    if(!course.ok){root.innerHTML='<div class="error">โหลดหลักสูตรไม่สำเร็จ: '+esc(course.error?.message||"")+'</div>';return;}
    if(window.BirdActivityStore){const activitySetup=await window.BirdActivityStore.configure(db,session.user);if(!activitySetup?.ok)console.warn("Activity store not ready",activitySetup?.error);}
    const params=new URLSearchParams(location.search);
    const lessonId=params.get("lesson")||"lesson-01";
    const row=window.BirdCourseStore.get(lessonId);
    const canReviewDraft=isStaff;
    const showDraftPreview=!!row&&row.status!=="published"&&canReviewDraft;
    if(!row||(row.status!=="published"&&!canReviewDraft)){
      root.innerHTML='<div class="error">บทเรียนนี้ยังไม่เปิดให้เรียน กรุณาติดต่อครูผู้สอน</div>';
      return;
    }
    if(!row.content&&!canReviewDraft){
      root.innerHTML='<section class="panel lesson-locked-panel" style="max-width:680px;margin:36px auto;padding:34px;text-align:center;border:1px solid #d8e9df;border-radius:20px;background:#f4faf6"><div class="lesson-locked-icon" style="font-size:38px">🔒</div><h2>บทเรียนนี้ยังไม่ปลดล็อก</h2><p>ต้องเรียนบทก่อนหน้าและทำแบบทดสอบครบทั้ง 6 หมวดโดยได้คะแนนรวม '+LESSON_ASSESSMENT_PASS_THRESHOLD+'% ขึ้นไปก่อน จึงจะเข้าเรียนบทนี้ได้</p><a class="btn" href="dashboard.html?view=lessons">กลับไปหน้ารวมบทเรียน</a></section>';
      return;
    }
    if(!row.content&&canReviewDraft){
      root.innerHTML='<div class="error">ยังไม่มีเนื้อหาบทเรียนนี้ในฐานข้อมูล</div>';
      return;
    }
    const visibleRows=window.BirdCourseStore.list({includeDrafts:canReviewDraft});
    const availableRows=visibleRows.slice().sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number));
    const lessonNumber=Number(row.lesson_number)||1;
    const previous=availableRows.find(x=>Number(x.lesson_number)===lessonNumber-1&&x.status==="published");
    let previousConfirmed=lessonNumber<=1||canReviewDraft;
    if(!canReviewDraft&&lessonNumber>1){
      if(previous&&window.BirdActivityStore?.isConfigured()){
        const previousRows=await window.BirdActivityStore.list("lesson_completion",previous.id).catch(()=>[]);
        previousConfirmed=previousRows.some(item=>item.status==="confirmed"&&item.server_verified===true);
      }else previousConfirmed=false;
      if(!previousConfirmed){
        root.innerHTML='<section class="panel lesson-locked-panel" style="max-width:680px;margin:36px auto;padding:34px;text-align:center;border:1px solid #d8e9df;border-radius:20px;background:#f4faf6"><div class="lesson-locked-icon" style="font-size:38px">🔒</div><h2>บทเรียนนี้ยังไม่ปลดล็อก</h2><p>กรุณาทำแบบทดสอบบทก่อนหน้าให้ครบทั้ง 6 หมวด ได้คะแนนรวม '+LESSON_ASSESSMENT_PASS_THRESHOLD+'% ขึ้นไป และกดยืนยันการเรียน</p><a class="btn" href="dashboard.html?view=lessons">กลับไปหน้ารวมบทเรียน</a></section>';
        return;
      }
    }
    document.title="บทที่ "+row.lesson_number+" "+row.title_zh+" | BIRD CHINESE CLASS AI";
    let alreadyConfirmed=false;
    if(window.BirdActivityStore?.isConfigured()){
      const currentRows=await window.BirdActivityStore.list("lesson_completion",row.id).catch(()=>[]);
      alreadyConfirmed=currentRows.some(item=>item.status==="confirmed"&&item.server_verified===true);
    }
    render(row,showDraftPreview,availableRows,alreadyConfirmed,canReviewDraft);
    const confirmButton=root.querySelector("#confirmLessonCompletion");
    const completionStatus=root.querySelector("#lessonCompletionStatus");
    const tickConfirmation=()=>{
      if(!confirmButton)return;
      confirmButton.disabled=true;
      confirmButton.setAttribute("aria-checked","true");
      confirmButton.querySelector("span").textContent="ยืนยันแล้ว";
    };
    const requiredCategories=["vocabulary","sentences","listening","conversation","reading","speaking"];
    const categoryNames={vocabulary:"คำศัพท์",sentences:"ประโยค",listening:"การฟัง",conversation:"บทสนทนา",reading:"การอ่าน",speaking:"การพูด"};
    // Same colour per skill as SKILL_COLORS in dashboard.html.
    const categoryColors={vocabulary:"#7a55c7",sentences:"#b57a0c",listening:"#1f86b5",conversation:"#d0652f",reading:"#2f8365",speaking:"#c9425a"};
    // Same rule as private.confirm_lesson_completion and the total on the tests page:
    // the latest result of each category, averaged with equal weight.
    const sixCategoryResult=(activity,speakingRows)=>{
      const latest={};
      const keep=(category,percent,item)=>{
        const at=new Date(item.completed_at||0).getTime();
        if(Number.isFinite(percent)&&(!latest[category]||at>latest[category].at))latest[category]={percent,at};
      };
      activity.forEach(item=>{
        if(item.server_verified===true&&["passed","needs_practice"].includes(item.status)&&requiredCategories.includes(item.category))
          keep(item.category,item.percent,item);
      });
      speakingRows.forEach(item=>{
        if(item.speaking_assessment===true&&item.speaking_test_completed_questions===item.speaking_test_total_questions)
          keep("speaking",item.speaking_test_percent,item);
      });
      const missing=requiredCategories.filter(category=>!latest[category]);
      const total=Math.round(requiredCategories.reduce((sum,category)=>sum+(latest[category]?.percent||0),0)/requiredCategories.length*100)/100;
      return {latest,missing,total,passed:!missing.length&&total>=LESSON_ASSESSMENT_PASS_THRESHOLD};
    };
    let scoreBarsWatched=false;
    const showScoreSummary=result=>{
      const box=root.querySelector("#lessonScoreSummary");
      if(!box)return;
      const verdict=alreadyConfirmed?"ยืนยันแล้ว ✓":result.passed?"ผ่าน ✓":result.missing.length?"ทำแล้ว "+(requiredCategories.length-result.missing.length)+" / "+requiredCategories.length+" หมวด":"ยังไม่ผ่าน";
      box.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px;margin:12px 0">'+
        requiredCategories.map((category,i)=>'<div style="padding:8px 10px;border:1px solid #d8e9df;border-radius:10px;background:#fff"><small style="display:block">'+categoryNames[category]+'</small><b>'+
          (result.latest[category]?Math.round(result.latest[category].percent*100)/100+'%':'ยังไม่สอบ')+'</b>'+
          '<div class="lesson-score-bar" aria-hidden="true"><i style="--c:'+categoryColors[category]+';--i:'+i+';width:'+Math.max(0,Math.min(100,result.latest[category]?.percent||0))+'%"></i></div></div>').join("")+'</div>'+
        '<p style="font-size:1.1em"><b>คะแนนรวม 6 หมวด: '+result.total.toFixed(2)+'% · '+verdict+'</b><br><small>เฉลี่ยผลสอบล่าสุดของแต่ละหมวดเท่ากัน หมวดที่ยังไม่สอบนับเป็น 0</small></p>';
      // The bars fill the first time they are seen. Watch only once the scores are in the box.
      if(scoreBarsWatched||!window.IntersectionObserver)return;
      scoreBarsWatched=true;
      box.classList.add("is-waiting");
      const observer=new IntersectionObserver(entries=>{
        if(!entries.some(entry=>entry.isIntersecting))return;
        observer.disconnect();box.classList.remove("is-waiting");
      },{threshold:.4});
      observer.observe(box);
    };
    const loadSixCategoryResult=async()=>{
      const [activity,speakingRows]=await Promise.all(["assessment","speaking"].map(async type=>{
        try{return await window.BirdActivityStore?.list(type,row.id)||[];}catch{return [];}
      }));
      return sixCategoryResult(activity,speakingRows);
    };
    const refreshCompletionControl=async()=>{
      if(alreadyConfirmed){
        tickConfirmation();
        if(completionStatus)completionStatus.textContent="บันทึกการยืนยันเรียนบทนี้แล้ว";
        if(!canReviewDraft)showScoreSummary(await loadSixCategoryResult());
        return;
      }
      if(canReviewDraft){
        if(confirmButton)confirmButton.disabled=true;
        if(completionStatus)completionStatus.textContent="โหมดตรวจบทเรียนของครู/ผู้ดูแลระบบ ไม่บันทึกผลนักเรียน";
        return;
      }
      if(confirmButton)confirmButton.disabled=true;
      const result=await loadSixCategoryResult();
      showScoreSummary(result);
      if(result.passed){
        if(confirmButton)confirmButton.disabled=false;
        if(completionStatus)completionStatus.textContent="ผ่านเกณฑ์แล้ว สามารถยืนยันเรียนจบบทนี้ได้";
      }else if(result.missing.length){
        if(completionStatus)completionStatus.textContent="ยังไม่ได้สอบ: "+result.missing.map(category=>categoryNames[category]).join(" · ")+
          (result.missing.includes("speaking")&&!(window.SpeechRecognition||window.webkitSpeechRecognition)?" · เบราว์เซอร์นี้ทดสอบการพูดไม่ได้ กรุณาใช้ Chrome หรือ Edge":"");
      }else if(completionStatus)completionStatus.textContent="คะแนนรวมยังไม่ถึง "+LESSON_ASSESSMENT_PASS_THRESHOLD+"% สอบซ้ำหมวดที่ได้คะแนนน้อยเพื่อเพิ่มคะแนนรวมได้";
    };
    await refreshCompletionControl();
    confirmButton?.addEventListener("click",async()=>{
      confirmButton.disabled=true;
      if(completionStatus)completionStatus.textContent="กำลังตรวจเกณฑ์และบันทึกการเรียนจบที่ฐานข้อมูล…";
      const saved=await window.BirdActivityStore?.confirmLessonCompletion(row.id);
      if(saved?.ok){
        alreadyConfirmed=true;
        showScoreSummary(await loadSixCategoryResult());
        tickConfirmation();
        const next=availableRows.find(x=>Number(x.lesson_number)===lessonNumber+1&&x.status==="published");
        const nextContainer=root.querySelector("#nextLessonLinkContainer");
        if(next&&nextContainer)nextContainer.innerHTML='<a class="btn" href="lesson.html?lesson='+encodeURIComponent(next.id)+'">บทที่ '+Number(next.lesson_number)+' →</a>';
        if(completionStatus)completionStatus.textContent=next?"ผ่านเกณฑ์และยืนยันเรียนจบบทนี้แล้ว · บทที่ "+Number(next.lesson_number)+" จะเปิดให้เรียน":"ผ่านเกณฑ์และยืนยันเรียนจบบทสุดท้ายเรียบร้อย";
        await window.BirdCourseStore.reload().catch(()=>{});
      }else{
        if(completionStatus)completionStatus.textContent="ยังไม่สามารถยืนยันได้: "+(saved?.error?.message||"กรุณาทำแบบทดสอบให้ครบทั้ง 6 หมวด");
        await refreshCompletionControl();
      }
    });
  }

  start().catch(error=>{
    root.innerHTML='<div class="error">เปิดบทเรียนไม่สำเร็จ: '+esc(error.message||String(error))+'</div>';
  });
})();