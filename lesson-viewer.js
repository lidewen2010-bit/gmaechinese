import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

(function () {
  "use strict";

  const root = document.getElementById("lessonRoot");
  const cfg = window.GMAE_SUPABASE_CONFIG || {};
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const asTriple = item => {
    if (Array.isArray(item)) return { h:item[0] || "", p:item[1] || "", m:item[2] || "", kind:item[3] || "" };
    return {
      h:item?.hanzi || item?.h || "",
      p:item?.pinyin || item?.p || "",
      m:item?.meaning || item?.m || "",
      kind:item?.kind || ""
    };
  };
  const lineText = item => asTriple(item).h;
  const chineseOnly = value => {
    const s = String(value || "");
    const p = s.match(/^[^：:]{1,24}[：:]\s*(.*)$/);
    return (p ? p[1] : s).trim();
  };
  const speak = value => {
    const text = String(value || "").trim();
    if (!text) return;
    if (window.BirdChineseAudio?.speak) {
      window.BirdChineseAudio.speak(text);
      return;
    }
    if ("speechSynthesis" in window) {
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "zh-CN";
      utterance.rate = 0.86;
      speechSynthesis.speak(utterance);
    }
  };
  const dash = value => String(value || "").replace(/\s+/g, " ").trim();

  // Shared Pinyin sound library: every sample is Mandarin tone 1.
  // Audio names resolve to the pinned mp3-chinese-pinyin-sound collection.
  const INITIAL_AUDIO = {
    b:{sample:"bā",audio:"ba1"}, p:{sample:"pō",audio:"po1"},
    m:{sample:"mā",audio:"ma1"}, f:{sample:"fēi",audio:"fei1"},
    d:{sample:"dā",audio:"da1"}, t:{sample:"tā",audio:"ta1"},
    n:{sample:"nī",audio:"ni1"}, l:{sample:"lā",audio:"la1"},
    g:{sample:"gē",audio:"ge1"}, k:{sample:"kē",audio:"ke1"},
    h:{sample:"hē",audio:"he1"}, j:{sample:"jī",audio:"ji1"},
    q:{sample:"qī",audio:"qi1"}, x:{sample:"xī",audio:"xi1"},
    z:{sample:"zī",audio:"zi1"}, c:{sample:"cā",audio:"ca1"},
    s:{sample:"sī",audio:"si1"}, zh:{sample:"zhōu",audio:"zhou1"},
    ch:{sample:"chī",audio:"chi1"}, sh:{sample:"shī",audio:"shi1"},
    r:null
  };
  const FINAL_AUDIO = {
    a:{sample:"ā",audio:"a1"}, o:{sample:"bō",audio:"bo1"},
    e:{sample:"ē",audio:"e1"}, i:{sample:"yī",audio:"yi1"},
    u:{sample:"wū",audio:"wu1"}, ü:{sample:"yū",audio:"yu1"},
    ai:{sample:"āi",audio:"ai1"}, ei:{sample:"ēi",audio:"ei1"},
    ao:{sample:"āo",audio:"ao1"}, ou:{sample:"ōu",audio:"ou1"},
    an:{sample:"ān",audio:"an1"}, en:{sample:"ēn",audio:"en1"},
    ang:{sample:"āng",audio:"ang1"}, eng:{sample:"dēng",audio:"deng1"},
    ing:{sample:"yīng",audio:"ying1"}, iou:{sample:"yōu",audio:"you1"},
    ong:{sample:"dōng",audio:"dong1"}, ia:{sample:"yā",audio:"ya1"},
    iao:{sample:"yāo",audio:"yao1"}, ie:{sample:"yē",audio:"ye1"},
    ian:{sample:"yān",audio:"yan1"}, in:{sample:"yīn",audio:"yin1"},
    iang:{sample:"yāng",audio:"yang1"}, iong:{sample:"yōng",audio:"yong1"},
    "-i":{sample:"zī",audio:"zi1"}, er:{sample:"ēr",audio:"er1"},
    ua:{sample:"guā",audio:"gua1"}, uo:{sample:"duō",audio:"duo1"},
    uai:{sample:"guāi",audio:"guai1"}, uei:{sample:"duī",audio:"dui1"},
    uan:{sample:"guān",audio:"guan1"}, uen:{sample:"dūn",audio:"dun1"},
    uang:{sample:"guāng",audio:"guang1"}, ueng:{sample:"wēng",audio:"weng1"},
    üe:{sample:"xuē",audio:"xue1"}, üan:{sample:"juān",audio:"juan1"},
    ün:{sample:"jūn",audio:"jun1"}
  };
  const DEFAULT_INITIALS = ["b","p","m","f","d","t","n","l","g","k","h","j","q","x","z","c","s","zh","ch","sh"];
  const DEFAULT_FINALS = ["a","o","e","i","u","ü","ai","ei","ao","ou","an","en","ang","eng","ing","iou"];

  function hasPinyinToken(source, token) {
    if(token === "-i") return /(^|[^a-zü])-i(?=$|[^a-zü])/i.test(source);
    const tokens=source.match(/[a-zü]+/gi)||[];
    return tokens.some(value=>value.toLowerCase()===token);
  }

  function phoneticInventory(phonText, lessonNumber) {
    const source=String(phonText||"").toLowerCase()
      .replace(/[，、；;]/g," ")
      .replace(/[（]/g,"(").replace(/[）]/g,")");
    if(!source.trim()) return {initials:DEFAULT_INITIALS.slice(),finals:DEFAULT_FINALS.slice(),isReview:true};

    let initials=Object.keys(INITIAL_AUDIO)
      .filter(token=>hasPinyinToken(source,token))
      .sort((a,b)=>b.length-a.length);
    const finalsMatch=source.match(/(?:สระ|韵母)[^:：]*[:：]\s*([\s\S]+)/i);
    const finalSource=finalsMatch?finalsMatch[1]:source;
    let finals=Object.keys(FINAL_AUDIO)
      .filter(token=>hasPinyinToken(finalSource,token))
      .sort((a,b)=>b.length-a.length);

    if(!initials.length) initials=DEFAULT_INITIALS.slice();
    if(!finals.length) finals=DEFAULT_FINALS.slice();

    return {initials,finals,isReview:false};
  }

  function phoneticCard(label, item) {
    if(!item) return '<article class="sound-chip phonetic-audio-card unavailable"><div class="sound-symbol">'+esc(label)+'</div><p class="phonetic-unavailable">ไม่มีตัวอย่างพยางค์เสียง 1 ที่เหมาะสำหรับรายการนี้</p></article>';
    return '<article class="sound-chip phonetic-audio-card">'+
      '<div class="sound-symbol">'+esc(label)+'</div>'+
      '<div class="sample-syllable">'+esc(item.sample)+'</div>'+
      '<div class="tone-label">เสียงที่ 1 · สูงระดับ</div>'+
      '<button class="sound-mini" type="button" data-audio-seq="'+esc(item.audio)+'">🔊 ฟังเสียง</button>'+
      '</article>';
  }

  function renderPhonetics(phonText, lessonNumber) {
    const inventory=phoneticInventory(phonText,lessonNumber);
    const playableInitials=inventory.initials.filter(key=>INITIAL_AUDIO[key]);
    const unsupportedInitials=inventory.initials.filter(key=>!INITIAL_AUDIO[key]);
    const initialsHtml=playableInitials.map(key=>phoneticCard(key,INITIAL_AUDIO[key])).join("");
    const finalsHtml=inventory.finals.map(key=>phoneticCard(key,FINAL_AUDIO[key])).join("");
    const note=inventory.isReview
      ? '<p class="sound-intro">บทนี้ยังไม่มีรายการพินอินเฉพาะบทในฐานข้อมูล จึงแสดงชุดเสียงพื้นฐานสำหรับทบทวน โดยใช้ตัวอย่างเสียงที่ 1 เท่านั้น</p>'
      : '<p class="sound-intro">ตัวอย่างเสียงภาษาจีนกลางมาตรฐาน · ทุกปุ่มใช้วรรณยุกต์ที่ 1 (ˉ) · แสดงพินอินเท่านั้น ไม่มีอักษรจีน</p>';
    return note+
      '<div class="phonetic-audio-group"><h3>พยัญชนะต้น · Initials</h3><div class="sound-grid phonetic-audio-grid">'+initialsHtml+'</div></div>'+
      '<div class="phonetic-audio-group"><h3>สระท้าย · Finals</h3><div class="sound-grid phonetic-audio-grid">'+finalsHtml+'</div></div>'+
      (unsupportedInitials.length?'<p class="sound-note">พยัญชนะต้น '+unsupportedInitials.map(esc).join(", ")+' ไม่มีตัวอย่างพยางค์เสียงที่ 1 ในชุดเสียงนี้ จึงไม่แสดงปุ่มเสียงที่ไม่ตรงมาตรฐาน</p>':'')+
      '<p class="sound-note" data-audio-status aria-live="polite">กดปุ่มฟังเสียงทีละพยางค์เพื่อฝึกเสียงสูงระดับของวรรณยุกต์ที่ 1</p>';
  }

  function wordCard(item, label, extraClass) {
    const x = asTriple(item);
    return '<article class="word '+(extraClass || "")+'">'+
      (label ? '<small>'+esc(label)+'</small>' : '')+
      '<div class="hanzi" lang="zh">'+esc(x.h)+'</div>'+
      '<div class="pinyin">'+esc(x.p)+'</div>'+
      '<div class="meaning">'+esc(x.m)+'</div>'+
      '<button class="sound" type="button" data-say="'+esc(x.h)+'">🔊 ฟังเสียง</button>'+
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
      '</div><button class="sound" type="button" data-say="'+esc(voiceText)+'" aria-label="ฟังเสียง">🔊</button></div>';
  }

  function sectionNav() {
    return '<nav class="lesson-topic-tabs" aria-label="เลือกหัวข้อในบทเรียน">'+
      '<a href="#topic-sentences">一 · 句子 ประโยคหลัก</a>'+
      '<a href="#topic-conversations">二 · 会话 บทสนทนา</a>'+
      '<a href="#topic-substitution">三 · 替换与扩展 แทนคำ/ขยาย</a>'+
      '<a href="#topic-vocabulary">四 · 生词 คำศัพท์</a>'+
      '<a href="#phonetics">5 · พินอิน</a>'+
      '<a href="#exercises">六 · 练习 แบบฝึกหัด</a>'+
      '<a href="#topic-writing">✍️ ฝึกเขียน</a>'+
      '</nav>';
  }

  function render(row, showDraftPreview, availableRows) {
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
    const notes = Array.isArray(L.notes) ? L.notes : [];
    const drills = Array.isArray(L.drills) ? L.drills : [];
    const lessonNumber = Number(row.lesson_number) || 1;
    const sentenceStart = (lessonNumber - 1) * 4 + 1;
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
    const nextLink = next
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

    const substitutionHtml = subs.length
      ? subs.map(item=>{
          const base = Array.isArray(item) ? item[0] : (item?.base || item?.h || "");
          const variants = Array.isArray(item) ? item[1] : (item?.variants || item?.m || "");
          const note = Array.isArray(item) ? (item[2] || "") : (item?.note || "");
          const phrase = String(base || "");
          const variantsText = String(variants || "");
          return '<div class="item"><b lang="zh">'+esc(phrase)+'</b>'+
            '<span>→ '+esc(variantsText)+'</span>'+
            (note ? '<small>'+esc(note)+'</small>' : '')+
            '<div class="audio-variants"><button type="button" class="sound-mini" data-say="'+esc(phrase)+'">🔊 ฟังประโยค</button></div></div>';
        }).join("")
      : '<div class="empty-note">ยังไม่มีตัวอย่างการแทนคำในบทนี้</div>';

    const extensionHtml = extensions.length
      ? extensions.map(item=>{
          const x=asTriple(item);
          return '<div class="item"><b lang="zh">'+esc(x.h)+'</b>'+
            (x.p ? '<span>'+esc(x.p)+'</span>' : '')+
            (x.m ? '<small>'+esc(x.m)+'</small>' : '')+
            '<button class="sound" type="button" data-say="'+esc(x.h)+'">🔊 ฟังเสียง</button></div>';
        }).join("")
      : '<div class="empty-note">ยังไม่มีประโยคขยายในบทนี้</div>';

    const vocabHtml = vocabWords.length
      ? vocabWords.map((item,index)=>wordCard(item,"คำศัพท์ "+(index+1))).join("")
      : '<div class="empty-note">บทนี้ยังไม่มีคำศัพท์ในฐานข้อมูล</div>';

    const nameHtml = properNouns.length
      ? '<h3>专名 Proper Nouns · ชื่อเฉพาะ</h3><div class="names">'+properNouns.map(item=>{
          const x=asTriple(item);return '<div class="name"><b lang="zh">'+esc(x.h)+'</b><span>'+esc(x.p)+'</span></div>';
        }).join("")+'</div>'
      : '';

    const phonText = String(L.phon || "");
    const phonHtml = '<div class="phon"><b>PINYIN · พินอินและการออกเสียง</b>'+
      renderPhonetics(phonText,lessonNumber)+'</div>';

    const notesHtml = notes.length
      ? '<div class="hint-box"><b>ข้อควรจำ</b><ul>'+notes.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul></div>'
      : '';

    const drillHtml = drills.length
      ? '<div class="book-exercise"><h3>语音练习 · Phonetic drills · ฝึกออกเสียง</h3><div class="drill-list">'+
          drills.map((phrase,index)=>'<div class="drill-row"><div class="drill-text"><b>'+String(index+1)+'. '+esc(phrase)+'</b><small>ฝึกฟังและอ่านออกเสียง</small></div><button class="sound-mini" type="button" data-say="'+esc(phrase)+'">🔊 ฟังเสียง</button></div>').join("")+
        '</div></div>'
      : '';

    const testLabels = {
      vocabulary:["คำศัพท์","Vocabulary"],
      sentences:["ประโยค","Sentences"],
      listening:["การฟัง","Listening"],
      conversation:["บทสนทนา","Conversation"],
      reading:["การอ่าน","Reading"]
    };
    const categories = Object.keys(testLabels).filter(key=>Array.isArray(tests[key]));
    const categoryHtml = categories.length
      ? '<div class="exercise-category-grid">'+categories.map(key=>{
          const info=testLabels[key];
          return '<article class="exercise-category"><b>'+esc(info[0])+'</b><small>'+esc(info[1])+' · '+tests[key].length+' ข้อ</small><a href="dashboard.html?view=tests&lesson='+actionId+'">เริ่มทำแบบฝึกหัด →</a></article>';
        }).join("")+'</div>'
      : '<div class="empty-note">ยังไม่มีแบบทดสอบของบทนี้</div>';

    const goalHtml = goals.length
      ? '<ul class="goals">'+goals.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>'
      : '<div class="empty-note">ยังไม่ได้ระบุเป้าหมายการเรียนรู้</div>';

    const learningButtons = '<div class="lesson-action-row">'+
      '<a href="dashboard.html?view=tests&lesson='+actionId+'">▣ แบบทดสอบ</a>'+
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
      '<section class="hero"><div class="eyebrow">CHINESE LESSON · '+String(lessonNumber).padStart(2,"0")+'</div>'+
        '<h1>บทที่ '+String(lessonNumber).padStart(2,"0")+' <span lang="zh">'+esc(row.title_zh)+'</span></h1>'+
        '<p>'+esc(dash(titleEn)+(titleEn&&titleTh?" · ":"")+titleTh)+'</p>'+
        '<div class="meta">'+dateMeta+'</div>'+
      '</section>'+
      (showDraftPreview?'<div class="draft-banner" role="status">โหมดตรวจสอบบทเรียนฉบับร่าง · แสดงเฉพาะครูและผู้ดูแลระบบ · นักเรียนยังไม่สามารถเข้าถึงบทนี้ได้</div>':'')+
      learningButtons+
      sectionNav()+
      '<section class="panel"><h2>🎯 เป้าหมายการเรียนรู้</h2>'+goalHtml+'</section>'+
      '<section class="panel lesson-topic" id="topic-sentences"><h2>一 · 句子 Sentences | ประโยคหลัก</h2>'+
        '<p class="sub">ประโยค '+esc(sentenceRange)+' · ฟังเสียง อ่านพินอิน และฝึกใช้</p><div class="grid">'+sentenceHtml+'</div></section>'+
      '<section class="panel lesson-topic" id="topic-conversations"><h2>二 · 会话 Conversations | บทสนทนา</h2>'+
        '<p class="sub">อ่านตามบทบาท ฟังเสียง และฝึกถาม–ตอบกับเพื่อนหรือครู</p>'+dialogueHtml+'</section>'+
      '<section class="panel lesson-topic" id="topic-substitution"><h2>三 · 替换与扩展 | การแทนคำและขยายประโยค</h2>'+
        '<h3>替换 Substitution · การแทนคำ</h3>'+substitutionHtml+
        '<h3>扩展 Extension · การขยายประโยค</h3>'+extensionHtml+'</section>'+
      '<section class="panel lesson-topic" id="topic-vocabulary"><h2>四 · 生词 New Words | คำศัพท์ใหม่</h2>'+
        '<p class="sub">แตะฟังเสียงเพื่อฝึกออกเสียงคำศัพท์ในบทนี้</p><div class="grid">'+vocabHtml+'</div>'+nameHtml+'</section>'+
      '<section class="panel lesson-topic" id="phonetics"><h2>5 · PINYIN | สัทศาสตร์</h2>'+phonHtml+'</section>'+
      (notes.length?'<section class="panel lesson-notes" id="lesson-notes"><h2>📝 ข้อควรจำ</h2>'+notesHtml+'</section>':'')+
      '<section class="panel lesson-topic" id="exercises"><h2>六 · 练习 Exercises | แบบฝึกหัด</h2>'+
        '<p class="sub">แบบฝึกหัดและกิจกรรมสำหรับทบทวนบทนี้</p>'+
        '<div class="book-exercise"><h3>แบบทดสอบท้ายบท · Chapter assessment</h3>'+categoryHtml+'</div>'+
        drillHtml+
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
      '<section class="panel"><div class="lesson-end-nav"><a class="btn" href="dashboard.html?view=lessons">กลับหน้ารวมบทเรียน</a>'+previousLink+nextLink+'</div></section>';

    bindAudio();
    bindWriting(row, vocabWords);
  }

  function bindAudio() {
    root.querySelectorAll("[data-say]").forEach(button=>{
      button.addEventListener("click",()=>speak(button.dataset.say));
    });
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
    if(!window.BirdCourseStore){root.innerHTML='<div class="error">ไม่พบระบบโหลดหลักสูตรกลาง</div>';return;}
    const course=await window.BirdCourseStore.configure(db,session.user);
    if(!course.ok){root.innerHTML='<div class="error">โหลดหลักสูตรไม่สำเร็จ: '+esc(course.error?.message||"")+'</div>';return;}
    const params=new URLSearchParams(location.search);
    const lessonId=params.get("lesson")||"lesson-01";
    const row=window.BirdCourseStore.get(lessonId);
    const {data:profileRow,error:profileError}=await db.from("profiles").select("role").eq("id",session.user.id).maybeSingle();
    const canReviewDraft=!profileError&&["teacher","admin"].includes(profileRow?.role);
    const showDraftPreview=!!row&&row.status!=="published"&&canReviewDraft;
    if(!row||(row.status!=="published"&&!canReviewDraft)){
      root.innerHTML='<div class="error">บทเรียนนี้ยังไม่เปิดให้เรียน กรุณาติดต่อครูผู้สอน</div>';
      return;
    }
    const visibleRows=window.BirdCourseStore.list({includeDrafts:canReviewDraft});
    const availableRows=visibleRows.slice().sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number));
    document.title="บทที่ "+row.lesson_number+" "+row.title_zh+" | BIRD CHINESE CLASS AI";
    render(row,showDraftPreview,availableRows);
  }

  start().catch(error=>{
    root.innerHTML='<div class="error">เปิดบทเรียนไม่สำเร็จ: '+esc(error.message||String(error))+'</div>';
  });
})();