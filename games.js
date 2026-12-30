/* BIRD CHINESE CLASS AI THAILAND — Lesson-based game center */
(function () {
  "use strict";

  const COURSE = {
    "lesson-01": {
      label: "บทที่ 1 · 你好",
      vocab: [
        {h:"你好",p:"nǐ hǎo",m:"สวัสดี"},{h:"你",p:"nǐ",m:"คุณ (เอกพจน์)"},{h:"好",p:"hǎo",m:"ดี / สบายดี"},{h:"吗",p:"ma",m:"คำช่วยท้ายคำถาม"},
        {h:"我",p:"wǒ",m:"ฉัน"},{h:"很",p:"hěn",m:"มาก"},{h:"也",p:"yě",m:"ก็ / ด้วย"},{h:"你们",p:"nǐmen",m:"พวกคุณ"},
        {h:"她",p:"tā",m:"เธอ"},{h:"他",p:"tā",m:"เขา"},{h:"他们",p:"tāmen",m:"พวกเขา"},{h:"我们",p:"wǒmen",m:"พวกเรา"},
        {h:"都",p:"dōu",m:"ทั้งหมด / ล้วน"},{h:"来",p:"lái",m:"มา"},{h:"爸爸",p:"bàba",m:"พ่อ"},{h:"妈妈",p:"māma",m:"แม่"}
      ],
      sentences: [
        {h:"你好！",p:"Nǐ hǎo!",m:"สวัสดี",tokens:["你","好！"]},
        {h:"你好吗？",p:"Nǐ hǎo ma?",m:"คุณสบายดีไหม",tokens:["你","好","吗？"]},
        {h:"（我）很好。",p:"(Wǒ) hěn hǎo.",m:"(ฉัน) สบายดีมาก",tokens:["（我）","很","好。"]},
        {h:"我也很好。",p:"Wǒ yě hěn hǎo.",m:"ฉันก็สบายดีเหมือนกัน",tokens:["我","也","很","好。"]}
      ],
      fill: [
        {q:"你 ____ 吗？",a:"好",opts:["好","很","也","来"],hint:"ประโยคถามว่า คุณสบายดีไหม"},
        {q:"我 ____ 很好。",a:"也",opts:["也","吗","来","你"],hint:"ประโยคนี้มีความหมายว่า ฉันก็สบายดีเหมือนกัน"},
        {q:"（我）____ 好。",a:"很",opts:["很","吗","也","来"],hint:"เติมคำที่ขยายความว่า มาก"},
        {q:"你 ____！",a:"好",opts:["好","吗","我","也"],hint:"ประโยคทักทาย"}
      ]
    },
    "lesson-02": {
      label: "บทที่ 2 · 你身体好吗？",
      vocab: [
        {h:"早",p:"zǎo",m:"เช้า / อรุณสวัสดิ์"},{h:"身体",p:"shēntǐ",m:"ร่างกาย / สุขภาพ"},{h:"谢谢",p:"xièxie",m:"ขอบคุณ"},{h:"再见",p:"zàijiàn",m:"ลาก่อน"},
        {h:"老师",p:"lǎoshī",m:"คุณครู"},{h:"您",p:"nín",m:"ท่าน / คุณ (รูปสุภาพ)"},{h:"一",p:"yī",m:"หนึ่ง"},{h:"二",p:"èr",m:"สอง"},
        {h:"三",p:"sān",m:"สาม"},{h:"四",p:"sì",m:"สี่"},{h:"五",p:"wǔ",m:"ห้า"},{h:"六",p:"liù",m:"หก"},
        {h:"七",p:"qī",m:"เจ็ด"},{h:"八",p:"bā",m:"แปด"},{h:"九",p:"jiǔ",m:"เก้า"},{h:"十",p:"shí",m:"สิบ"},
        {h:"号（日）",p:"hào (rì)",m:"วันที่ / หมายเลข"},{h:"今天",p:"jīntiān",m:"วันนี้"}
      ],
      sentences: [
        {h:"你早！",p:"Nǐ zǎo!",m:"อรุณสวัสดิ์ / สวัสดีตอนเช้า",tokens:["你","早！"]},
        {h:"你身体好吗？",p:"Nǐ shēntǐ hǎo ma?",m:"คุณสบายดีไหม",tokens:["你","身体","好","吗？"]},
        {h:"谢谢！",p:"Xièxie!",m:"ขอบคุณ",tokens:["谢谢！"]},
        {h:"再见！",p:"Zàijiàn!",m:"ลาก่อน",tokens:["再见！"]}
      ],
      fill: [
        {q:"你 ____！",a:"早",opts:["早","好","见","谢"],hint:"เป็นคำทักทายในตอนเช้า"},
        {q:"你身体 ____ 吗？",a:"好",opts:["好","早","见","谢"],hint:"ประโยคถามเกี่ยวกับสุขภาพ"},
        {q:"____ 谢！",a:"谢",opts:["谢","早","再","身"],hint:"คำกล่าวขอบคุณในบทนี้"},
        {q:"再 ____！",a:"见",opts:["见","早","好","体"],hint:"คำกล่าวลา"}
      ]
    }
  };

  const TYPES = [
    ["flashcards","1. Flashcards","บัตรคำศัพท์"],
    ["matching","2. Matching Game","จับคู่ความหมาย"],
    ["fill","3. Fill in the Blank","เติมคำในประโยค"],
    ["builder","4. Sentence Builder","เรียงประโยค"],
    ["writing","5. Chinese Writing","ฝึกเขียนและลำดับขีด"]
  ];
  const WRITING_CHARACTER_COUNT = 5;

  let root = null, userId = "", lessonId = "lesson-01", mode = "flashcards", availableLessons=[];
  let flash = null, matching = null, fill = null, builder = null;
  let remoteAttempts=null,activitySyncWarning="";
  let writingChar = "", writerScriptPromise = null;
  let writingChars = [], writingCharsLessonId = "", writingPreparing = false, writingPreparationError = "", writingPreparationToken = 0;
  let writingStrokeCounts = {};
  try { const stored=JSON.parse(localStorage.getItem("bird-writing-stroke-counts-v1")||"{}"); if(stored&&typeof stored==="object"&&!Array.isArray(stored))writingStrokeCounts=stored; } catch {}

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i=a.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    return a;
  };
  const lesson = () => window.BirdCourseStore?.moduleData(lessonId,"game") || COURSE[lessonId] || COURSE["lesson-01"];
  const attemptsKey = () => "bird-game-attempts-" + userId;
  function localAttempts() {
    try {
      const rows=JSON.parse(localStorage.getItem(attemptsKey())||"[]");
      return Array.isArray(rows)?rows:[];
    } catch { return []; }
  }
  function attempts() {
    const localRows=localAttempts();
    if(!Array.isArray(remoteAttempts))return localRows;
    const localById=new Map(localRows.map(row=>[String(row.id||row.activity_key||""),row]));
    const remoteIds=new Set();
    const merged=remoteAttempts.map(row=>{
      const key=String(row.id||row.activity_key||"");
      if(key)remoteIds.add(key);
      const local=localById.get(key);
      if(!local||gameScoreValue(row)!==null)return row;
      const localScore=gameScoreValue(local);
      if(localScore===null)return row;
      return {...local,...row,score:local.score,max_score:local.max_score,percent:local.percent??localScore};
    });
    const pendingLocal=localRows.filter(row=>{
      const key=String(row.id||row.activity_key||"");
      return !key||!remoteIds.has(key);
    });
    return [...merged,...pendingLocal].sort((a,b)=>
      new Date(b.completed_at||b.occurred_at||0)-new Date(a.completed_at||a.occurred_at||0)
    );
  }
  async function saveAttempt(type, score, max, activityKey="") {
    const stableKey=String(activityKey||"").trim();
    const recordId=stableKey||(window.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9));
    const row={id:recordId,...(stableKey?{activity_key:stableKey}:{}),lesson_id:lessonId,game_type:type,score,max_score:max,completed_at:new Date().toISOString()};
    const localRows=attempts();
    const existingIndex=localRows.findIndex(item=>String(item.id||item.activity_key||"")===recordId);
    if(existingIndex>=0)localRows[existingIndex]={...localRows[existingIndex],...row};
    else localRows.unshift(row);
    try { localStorage.setItem(attemptsKey(),JSON.stringify(localRows.slice(0,100))); } catch {}
    remoteAttempts=localRows;
    const store=window.BirdActivityStore;
    if(store?.isConfigured()){
      try{
        const result=await store.save("game",row);
        if(result.ok){try{remoteAttempts=await store.list("game");}catch{activitySyncWarning="บันทึกแล้ว แต่โหลดประวัติกลับมาไม่สำเร็จ";} }
        else activitySyncWarning="บันทึกสำรองในเครื่องแล้ว · กำลังรอซิงค์ฐานข้อมูล";
      }catch(error){activitySyncWarning="บันทึกสำรองในเครื่องแล้ว · "+(error.message||"รอซิงค์ฐานข้อมูล");}
    }else activitySyncWarning="ยังไม่ได้เชื่อมฐานข้อมูลกลาง";
    render();
  }

  // ---- Page artwork (decorative only) ----
  const svgIcon = (body,cls="") => '<svg class="'+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
  const ICON_CHECK='<path d="M6 12.5l4 4 8-9"/>', ICON_ARROW='<path d="M5 12h14M13 6l6 6-6 6"/>', ICON_CROWN='<path d="M4 17l-1-9 5 4 4-7 4 7 5-4-1 9z" fill="currentColor"/>';
  const ART = {
    pad:'<svg class="gx-pad" viewBox="0 0 96 72" aria-hidden="true"><path d="M26 10h44c14 0 22 20 24 38 1 12-4 18-11 18-9 0-12-14-21-14H34c-9 0-12 14-21 14C6 66 1 60 2 48 4 30 12 10 26 10z" fill="#1d6a4f"/><path d="M26 6h44c14 0 22 20 24 37 1 12-4 18-11 18-9 0-12-14-21-14H34c-9 0-12 14-21 14C6 61 1 55 2 43 4 26 12 6 26 6z" fill="#2f8f68"/><path d="M28 18v16M20 26h16" stroke="#fff" stroke-width="6" stroke-linecap="round"/><g fill="#fff"><circle cx="69" cy="18" r="4"/><circle cx="69" cy="34" r="4"/><circle cx="61" cy="26" r="4"/><circle cx="77" cy="26" r="4"/></g></svg>',
    scene:'<svg class="gx-scene" viewBox="0 0 430 110" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="M0 110Q70 45 130 78T250 52T370 60T430 40V110Z" fill="#dcebdd"/><path d="M60 110Q140 66 210 90T330 78T430 70V110Z" fill="#c3deca"/><g fill="none" stroke="#8fbf9d" stroke-width="4" stroke-linecap="round"><path d="M392 110V14M412 110V30"/></g><g fill="#7fb594"><path d="M392 34q-26-4-36 12 24 6 36-12zM392 58q-24 0-32 16 22 4 32-16zM392 22q20-12 34 0-16 12-34 0zM412 56q-18 4-22 20 18-2 22-20z"/></g></svg>',
    trophy:'<svg class="gx-stat-art" viewBox="0 0 64 64" aria-hidden="true"><path d="M14 12H5c0 14 6 20 15 21M50 12h9c0 14-6 20-15 21" fill="none" stroke="#e2a51f" stroke-width="4"/><path d="M14 6h36v14c0 14-8 22-18 22S14 34 14 20z" fill="#f6c445"/><path d="M40 6h10v14c0 12-6 19-13 21 3-9 4-22 3-35z" fill="#e2a51f"/><path d="M28 41h8v9h-8z" fill="#c98a12"/><path d="M19 50h26v8H19z" rx="2" fill="#8a5a2b"/><path d="M32 13l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#fff6d8"/></svg>',
    medal:'<svg class="gx-stat-art" viewBox="0 0 64 64" aria-hidden="true"><path d="M20 38l-6 22 10-4 6 6 4-20zM44 38l6 22-10-4-6 6-4-20z" fill="#e58a3a"/><circle cx="32" cy="26" r="22" fill="#e2a51f"/><circle cx="32" cy="26" r="17" fill="#f9d265"/><path d="M32 15l3.4 7 7.6 1-5.5 5.3 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.5-5.3 7.6-1z" fill="#fff6d8"/></svg>',
    books:'<div class="gx-books" aria-hidden="true"><svg viewBox="0 0 170 112"><path d="M22 74Q2 62 4 40q22 2 28 24zM20 92Q2 92-2 76q18-6 28 8zM136 40q2-20 22-26 4 22-14 32z" fill="#6fae7f"/><path d="M18 78l78-12 40 14v18l-78 12-40-14z" fill="#c9572f"/><path d="M58 96l78-12v12l-78 12z" fill="#fff3df"/><path d="M18 78l78-12 40 14-78 14z" fill="#e97b4b"/><rect x="38" y="10" width="92" height="56" rx="10" fill="#e39a35" transform="rotate(-6 84 38)"/><rect x="43" y="14" width="82" height="46" rx="7" fill="#fff4dc" transform="rotate(-6 84 38)"/><text x="84" y="49" text-anchor="middle" font-size="31" font-weight="800" fill="#6a3b1c" transform="rotate(-6 84 38)" font-family="Noto Sans SC,Microsoft YaHei,sans-serif">汉语</text><g transform="translate(98 66) scale(.7)"><path d="M26 6h44c14 0 22 20 24 37 1 12-4 18-11 18-9 0-12-14-21-14H34c-9 0-12 14-21 14C6 61 1 55 2 43 4 26 12 6 26 6z" fill="#4a90d9"/><path d="M28 18v16M20 26h16" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="69" cy="18" r="4" fill="#ffd45e"/><circle cx="69" cy="34" r="4" fill="#ff9d8a"/><circle cx="61" cy="26" r="4" fill="#fff"/><circle cx="77" cy="26" r="4" fill="#9fe3b4"/></g></svg></div>',
    flashcards:'<span class="gx-art gx-art-flash" lang="zh" aria-hidden="true"><i></i><i></i><i>你</i></span>',
    matching:'<span class="gx-art gx-art-match" aria-hidden="true"><i lang="zh">你</i><i>คุณ</i></span>',
    fill:'<span class="gx-art gx-art-fill" aria-hidden="true"><i lang="zh">我 <u></u> 学生。</i><b>✏️</b></span>',
    builder:'<span class="gx-art" aria-hidden="true"><svg viewBox="0 0 150 72"><path d="M10 8h22a8 8 0 1 1 14 0h26v20a8 8 0 1 1 0 14v22H10z" fill="#f7cf57"/><path d="M76 8h20a8 8 0 1 0 14 0h30v18a8 8 0 1 1 0 14v24H76V45a10 10 0 0 0 0-20z" fill="#a9b9f2"/><g font-size="29" font-weight="800" fill="#1f3a30" text-anchor="middle" font-family="Noto Sans SC,Microsoft YaHei,sans-serif"><text x="38" y="49">你</text><text x="112" y="49">好</text></g></svg></span>',
    writing:'<span class="gx-art gx-art-write" aria-hidden="true"><i lang="zh">你</i><b>🖌️</b></span>'
  };

  function selectorHtml() {
    return '<div class="game-select-row"><label for="birdGameLesson">เลือกบทเรียนที่จะเล่น</label><select id="birdGameLesson">'+
      availableLessons.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===lessonId?'selected':'')+'>'+esc('บทที่ '+(c.number||"")+' · '+(c.title||""))+'</option>').join("")+
      '</select><a class="game-content-link" href="lesson.html?lesson='+encodeURIComponent(lessonId)+'">เปิดเนื้อหาบทเรียน ↗</a></div>';
  }
  function historyHtml() {
    const allRows=attempts().filter(x=>x.lesson_id===lessonId);
    const rows=allRows.slice(0,5);
    const writing=writingProgressSummary(allRows);
    return '<div class="game-history"><b>ผลการเล่นล่าสุดของบทนี้</b>'+
      (rows.length?'<div class="game-history-list">'+rows.map(x=>{
        const type=x.game_type||x.category||x.details?.game_type;
        const label=TYPES.find(t=>t[0]===type)?.[2]||type;
        if(type==="writing"){
          const character=writingCharacterFromRow(x);
          return '<span>'+esc(label)+' · '+(character?esc(character)+' · 1/1':writing.completed+'/'+writing.expected+' ตัวอักษร (ประวัติเดิม)')+'</span>';
        }
        return '<span>'+esc(label)+' · '+esc(x.score??x.details?.game_score??"—")+'/'+esc(x.max_score??x.details?.game_max_score??"—")+'</span>';
      }).join("")+'</div>':'<p>ยังไม่มีประวัติการเล่นเกมในบทนี้</p>')+
      '<small>Chinese Writing ผ่านแล้ว '+writing.completed+'/'+writing.expected+' ตัวอักษร · ผลเกมบันทึกในฐานข้อมูลกลางตามบัญชีผู้เรียนและบทเรียน'+(activitySyncWarning?' · '+esc(activitySyncWarning):'')+'</small></div>';
  }

  function gameScoreValue(row) {
    const storedPercent=row?.percent??row?.details?.game_percent;
    if(storedPercent!==null&&storedPercent!==undefined&&storedPercent!==""&&Number.isFinite(Number(storedPercent)))return Math.max(0,Math.min(100,Number(storedPercent)));
    const score=Number(row?.score??row?.details?.game_score??row?.details?.score);
    const max=Number(row?.max_score??row?.details?.game_max_score??row?.details?.max_score);
    return Number.isFinite(score)&&Number.isFinite(max)&&max>0?Math.max(0,Math.min(100,score/max*100)):null;
  }
  function writingCharacterFromRow(row) {
    const key=String(row?.activity_key||row?.id||"");
    const prefix="writing-character:";
    if(!key.startsWith(prefix))return "";
    try{return decodeURIComponent(key.slice(prefix.length));}
    catch{return key.slice(prefix.length);}
  }
  function writingProgressSummary(rows) {
    const matches=(rows||[]).filter(row=>(row.game_type||row.category||row.details?.game_type)==="writing"&&gameScoreValue(row)!==null);
    const latestByCharacter=new Map(),legacy=[];
    matches.forEach(row=>{
      const character=writingCharacterFromRow(row);
      if(!character){legacy.push(row);return;}
      const previous=latestByCharacter.get(character);
      const rowTime=new Date(row.completed_at||row.occurred_at||row.created_at||0).getTime()||0;
      const previousTime=previous?new Date(previous.completed_at||previous.occurred_at||previous.created_at||0).getTime()||0:0;
      if(!previous||rowTime>=previousTime)latestByCharacter.set(character,row);
    });
    const completedCharacters=[...latestByCharacter.entries()]
      .filter(([,row])=>gameScoreValue(row)>=100)
      .map(([character])=>character);
    // Old writing records did not store the character identity. Preserve up to five
    // successful legacy attempts as progress units rather than discarding that history.
    const legacyProgress=Math.min(WRITING_CHARACTER_COUNT,legacy.filter(row=>gameScoreValue(row)>=100).length);
    const completed=Math.min(WRITING_CHARACTER_COUNT,Math.max(completedCharacters.length,legacyProgress));
    return {
      completed,
      expected:WRITING_CHARACTER_COUNT,
      percent:Math.round(completed/WRITING_CHARACTER_COUNT*100),
      completedCharacters,
      legacyProgress
    };
  }
  function gameScoreSummary(rows) {
    const scores=TYPES.map(([type,label])=>{
      const matches=(rows||[]).filter(row=>(row.game_type||row.category||row.details?.game_type)===type&&gameScoreValue(row)!==null);
      if(type==="writing"){
        const writing=writingProgressSummary(matches);
        return {type,label,percent:writing.percent,played:writing.completed>0,attempts:matches.length,characterCount:writing.completed,expectedCharacters:writing.expected,completedCharacters:writing.completedCharacters};
      }
      if(!matches.length)return {type,label,percent:0,played:false,attempts:0};
      matches.sort((a,b)=>new Date(b.completed_at||b.occurred_at||b.created_at||0)-new Date(a.completed_at||a.occurred_at||a.created_at||0));
      const percent=gameScoreValue(matches[0]);
      return {type,label,percent:Math.max(0,Math.min(100,percent||0)),played:true,attempts:matches.length};
    });
    const percent=Math.round(scores.reduce((sum,item)=>sum+item.percent,0)/TYPES.length);
    return {percent,played:scores.filter(x=>x.played).length,total:TYPES.length,scores};
  }
  function gameScoreSummaryHtml() {
    const summary=gameScoreSummary(attempts().filter(row=>row.lesson_id===lessonId));
    return '<section class="game-overall-score"><div class="game-overall-score-head"><span class="gx-target">'+svgIcon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l8-8M17 4v3h3"/>')+'</span><div><b>ความก้าวหน้ารวมเกมการเรียนรู้</b><small>รวมคะแนน 5 เกม · แต่ละเกมมีน้ำหนักเท่ากัน 20%</small></div>'+
      '<div class="game-overall-score-track">'+summary.scores.map((x,i)=>x.percent>0?'<span class="gx-part gx-color-'+x.type+'" data-gx-part="'+i+'" style="width:'+(x.percent/TYPES.length).toFixed(2)+'%"></span>':"").join("")+'</div><strong>'+summary.percent+'%'+(summary.percent>=100?'<i class="gx-check">'+svgIcon(ICON_CHECK)+'</i>':'')+'</strong></div>'+
      '<div class="game-overall-score-detail"><div class="gx-done"><b>ทำแล้ว '+summary.played+' / '+summary.total+' เกม</b></div>'+summary.scores.map((x,i)=>
        '<div data-gx-part="'+i+'" class="gx-score gx-color-'+x.type+' '+(x.percent>=100?'is-full':x.played?'is-played':'')+'"><i class="gx-check">'+(x.played?svgIcon(ICON_CHECK):'')+'</i><div><small>'+x.label.replace(/^\d+\. /,"")+'</small><b>'+(x.type==="writing"?x.characterCount+'/'+x.expectedCharacters+' ตัวอักษร':Math.round(x.percent)+'%')+'</b></div></div>').join("")+'</div>'+
      '<small class="game-overall-score-note">Chinese Writing นับจากอักษรที่เขียนผ่านไม่ซ้ำกัน 5 ตัว · เกมอื่นใช้คะแนนล่าสุดของแต่ละเกม</small></section>';
  }
  function tabStatus(score) {
    if(score.type==="writing")return score.characterCount+' / '+score.expectedCharacters+' ('+score.percent+'%)';
    if(!score.played)return 'ยังไม่ได้เล่น';
    return (score.percent>=100?'เสร็จแล้ว ':'คะแนนล่าสุด ')+Math.round(score.percent)+'%';
  }
  function tabsHtml() {
    const scores=gameScoreSummary(attempts().filter(row=>row.lesson_id===lessonId)).scores;
    return '<div class="game-type-tabs">'+TYPES.map((t,index)=>{
      const score=scores[index],full=score.percent>=100;
      return '<button type="button" data-gx-part="'+index+'" class="game-type-tab gx-'+t[0]+' gx-color-'+t[0]+' '+(mode===t[0]?'active':'')+'" data-game-mode="'+t[0]+'" aria-pressed="'+(mode===t[0])+'">'+
        (full?'<span class="gx-crown" title="ได้เต็ม 100%">'+svgIcon(ICON_CROWN)+'</span>':'')+ART[t[0]]+
        '<span class="gx-tab-text"><span><b>'+t[1]+'</b><small>'+t[2]+'</small></span><span class="gx-go">'+svgIcon(ICON_ARROW)+'</span></span>'+
        '<span class="gx-status '+(score.played?'is-played':'')+'"><i class="gx-check">'+(score.played?svgIcon(ICON_CHECK):'')+'</i>'+tabStatus(score)+'</span></button>';
    }).join("")+'</div>';
  }
  function bannerHtml() {
    const summary=gameScoreSummary(attempts().filter(row=>row.lesson_id===lessonId));
    const full=summary.scores.filter(x=>x.percent>=100).length;
    return '<header class="gx-banner"><div class="gx-title">'+ART.scene+ART.pad+'<div><h1>เกมการเรียนรู้</h1><p>เลือกบทเรียนก่อน แล้วเลือกเกมที่ต้องการฝึก</p></div></div>'+
      '<div class="gx-stat">'+ART.trophy+'<div><small>คะแนนรวมบทนี้</small><strong>'+summary.percent+'%</strong></div></div>'+
      '<div class="gx-stat">'+ART.medal+'<div><small>เกมที่ทำแล้ว</small><strong>'+summary.played+' / '+summary.total+' เกม</strong><span class="gx-mini"><i style="width:'+summary.played/summary.total*100+'%"></i></span></div></div>'+
      '<div class="gx-stat gx-badges"><div><small>เกมที่ได้เต็ม 100%</small><div role="img" aria-label="ได้เต็ม '+full+' จาก '+summary.total+' เกม">'+summary.scores.map(x=>'<i class="'+(x.percent>=100?'on':'')+'" title="'+x.label.replace(/^\d+\. /,"")+'">'+svgIcon(ICON_CROWN)+'</i>').join("")+'</div></div></div></header>';
  }
  function headerHtml(title,sub,progress) {
    return '<div class="game-mode-head"><div><b>'+title+'</b><small>'+sub+'</small></div><span>'+progress+'</span></div>';
  }

  function renderFlash() {
    const words=lesson().vocab;
    if(!flash || flash.lessonId!==lessonId) flash={lessonId,index:0,show:false,known:[],review:[],done:false};
    if(flash.done) return '<div class="game-result"><div class="result-icon">🎉</div><h3>จบเกม Flashcards แล้ว</h3><p>จำได้ '+flash.known.length+' จาก '+words.length+' คำ · ต้องทบทวน '+flash.review.length+' คำ</p><button class="game-primary" data-action="restart-flash">เล่นอีกครั้ง</button></div>';
    const w=words[flash.index];
    return headerHtml("Flashcards · บัตรคำศัพท์","แตะบัตรเพื่อดูพินอินและความหมาย แล้วเลือกว่าจำได้หรือควรทบทวน","การ์ด "+(flash.index+1)+" / "+words.length)+
      '<div class="flash-wrap"><button type="button" class="flash-card '+(flash.show?'revealed':'')+'" data-action="flip"><span class="flash-hint">'+(flash.show?'พินอินและความหมาย':'แตะการ์ดเพื่อเปิดคำตอบ')+'</span><strong lang="zh">'+esc(w.h)+'</strong>'+
      (flash.show?'<span class="flash-pinyin">'+esc(w.p)+'</span><span class="flash-meaning">'+esc(w.m)+'</span>':'')+'</button></div>'+
      '<div class="game-actions"><button class="game-secondary" data-action="flash-review">↻ ต้องทบทวน</button><button class="game-primary" data-action="flash-known">✓ จำได้</button></div>'+
      '<div class="game-progress-line"><span style="width:'+Math.round(flash.index/words.length*100)+'%"></span></div>'+
      '<div class="game-small-note">จำได้ '+flash.known.length+' คำ · ต้องทบทวน '+flash.review.length+' คำ</div>';
  }

  function startMatching() {
    const pairs=shuffle(lesson().vocab).slice(0,4);
    matching={lessonId,pairs,selected:null,matched:[],wrong:0,done:false};
    matching.rightOrder=shuffle(pairs.map((w,i)=>({i,m:w.m})));
  }
  function renderMatching() {
    if(!matching||matching.lessonId!==lessonId) startMatching();
    if(matching.done) return '<div class="game-result"><div class="result-icon">🎯</div><h3>จับคู่ครบแล้ว!</h3><p>จับคู่ถูก '+matching.matched.length+'/4 คู่ · ผิด '+matching.wrong+' ครั้ง</p><button class="game-primary" data-action="restart-matching">เริ่มเกมใหม่</button></div>';
    const left=matching.pairs.map((w,i)=>'<button class="match-tile '+(matching.matched.includes(i)?'matched':'')+' '+(matching.selected?.side==="left"&&matching.selected.i===i?'selected':'')+'" data-action="match" data-side="left" data-index="'+i+'" '+(matching.matched.includes(i)?'disabled':'')+'><b lang="zh">'+esc(w.h)+'</b><small>'+esc(w.p)+'</small></button>').join("");
    const right=matching.rightOrder.map(x=>'<button class="match-tile '+(matching.matched.includes(x.i)?'matched':'')+' '+(matching.selected?.side==="right"&&matching.selected.i===x.i?'selected':'')+'" data-action="match" data-side="right" data-index="'+x.i+'" '+(matching.matched.includes(x.i)?'disabled':'')+'>'+esc(x.m)+'</button>').join("");
    return headerHtml("Matching Game · จับคู่คำศัพท์","เลือกคำจีนทางซ้าย แล้วเลือกความหมายที่ตรงกันทางขวา","ถูก "+matching.matched.length+"/4")+
      '<div class="matching-columns"><div>'+left+'</div><div>'+right+'</div></div><p class="game-small-note">จับคู่ผิด '+matching.wrong+' ครั้ง</p>';
  }

  function renderFill() {
    const qs=lesson().fill;
    if(!fill||fill.lessonId!==lessonId) fill={lessonId,index:0,score:0,answered:false,correct:false,done:false};
    if(fill.done) return '<div class="game-result"><div class="result-icon">🧩</div><h3>ทำแบบเติมคำครบแล้ว</h3><p>ได้ '+fill.score+' / '+qs.length+' คะแนน</p><button class="game-primary" data-action="restart-fill">ทำอีกครั้ง</button></div>';
    const q=qs[fill.index];
    return headerHtml("Fill in the Blank · เติมคำในประโยค","เลือกคำที่เติมในช่องว่างให้ตรงกับประโยคของบทเรียน","ข้อ "+(fill.index+1)+" / "+qs.length)+
      '<div class="fill-question"><div class="fill-context">เติมคำในประโยคต่อไปนี้</div><strong lang="zh">'+esc(q.q)+'</strong><small>'+esc(q.hint)+'</small></div>'+
      '<div class="game-option-grid">'+q.opts.map(x=>'<button class="game-option" data-action="fill-answer" data-answer="'+esc(x)+'" '+(fill.answered?'disabled':'')+'>'+esc(x)+'</button>').join("")+'</div>'+
      (fill.answered?'<div class="game-feedback '+(fill.correct?'correct':'incorrect')+'">'+(fill.correct?'✓ ถูกต้อง':'ยังไม่ถูก · คำตอบคือ '+esc(q.a))+'</div><button class="game-primary next-game-question" data-action="next-fill">'+(fill.index===qs.length-1?'ดูผลคะแนน':'ข้อต่อไป →')+'</button>':'');
  }


  function renderBuilder() {
    const qs=lesson().sentences;
    if(!builder||builder.lessonId!==lessonId) builder={lessonId,index:0,chosen:[],used:[],score:0,checked:false,correct:false,done:false,available:null};
    if(builder.done) return '<div class="game-result"><div class="result-icon">🏗️</div><h3>สร้างประโยคครบแล้ว</h3><p>เรียงประโยคถูก '+builder.score+' / '+qs.length+' ประโยค</p><button class="game-primary" data-action="restart-builder">เริ่มเรียงประโยคใหม่</button></div>';
    const q=qs[builder.index];
    if(!builder.available) builder.available=shuffle(q.tokens.map((v,i)=>({v,i})));
    const answer=builder.chosen.length?builder.chosen.map(x=>'<span>'+esc(x)+'</span>').join(""):'แตะคำด้านล่างเพื่อเริ่มเรียง';
    return headerHtml("Sentence Builder · เรียงประโยค","แตะคำตามลำดับให้เป็นประโยคที่ถูกต้องในบทเรียน","ข้อ "+(builder.index+1)+" / "+qs.length)+
      '<div class="builder-target"><small>พื้นที่เรียงประโยค</small><div class="builder-answer">'+answer+'</div></div>'+
      '<div class="builder-tiles">'+builder.available.map((x,i)=>'<button class="builder-tile" data-action="builder-token" data-index="'+i+'" '+(builder.used.includes(i)||builder.checked?'disabled':'')+'>'+esc(x.v)+'</button>').join("")+'</div>'+
      '<div class="game-actions"><button class="game-secondary" data-action="builder-undo" '+(!builder.chosen.length||builder.checked?'disabled':'')+'>ลบคำล่าสุด</button><button class="game-primary" data-action="builder-check" '+(builder.chosen.length!==q.tokens.length||builder.checked?'disabled':'')+'>ตรวจคำตอบ</button></div>'+
      (builder.checked?'<div class="game-feedback '+(builder.correct?'correct':'incorrect')+'">'+(builder.correct?'✓ เรียงประโยคถูกต้อง':'ลองเรียงใหม่อีกครั้ง')+'</div><button class="game-primary next-game-question" data-action="next-builder">'+(builder.index===qs.length-1?'ดูผลคะแนน':'ประโยคถัดไป →')+'</button>':'');
  }

  function writingLessonData(id) {
    return window.BirdCourseStore?.moduleData(id,"game") || COURSE[id] || null;
  }
  function writingLessonNumber(row) {
    const fromRow=Number(row?.number??row?.lesson_number);
    if(Number.isFinite(fromRow)&&fromRow>0)return fromRow;
    const match=String(row?.id||"").match(/(\d+)/);
    return match?Number(match[1]):0;
  }
  function writingVocabularyCharacters(data) {
    const seen=new Set(),chars=[];
    (Array.isArray(data?.vocab)?data.vocab:[]).forEach(word=>{
      for(const ch of [...String(word?.h||"")]){
        if(/[\u3400-\u9fff]/.test(ch)&&!seen.has(ch)){
          seen.add(ch);chars.push(ch);
        }
      }
    });
    return chars;
  }
  async function writingCharacterStrokeCount(ch) {
    const cached=Number(writingStrokeCounts[ch]);
    if(Number.isInteger(cached)&&cached>0)return cached;
    if(!window.HanziWriter?.loadCharacterData)throw new Error("ระบบข้อมูลลำดับขีดยังไม่พร้อม");
    const data=await window.HanziWriter.loadCharacterData(ch);
    const count=Array.isArray(data?.strokes)?data.strokes.length:0;
    if(!Number.isInteger(count)||count<1)throw new Error("ไม่พบจำนวนขีดของอักษร "+ch);
    writingStrokeCounts[ch]=count;
    return count;
  }
  async function rankWritingCharacters(chars) {
    const ranked=[];
    for(let start=0;start<chars.length;start+=8){
      const batch=chars.slice(start,start+8);
      const results=await Promise.all(batch.map(async(ch,offset)=>{
        try{return {char:ch,strokes:await writingCharacterStrokeCount(ch),order:start+offset};}
        catch{return null;}
      }));
      ranked.push(...results.filter(Boolean));
    }
    try{localStorage.setItem("bird-writing-stroke-counts-v1",JSON.stringify(writingStrokeCounts));}catch{}
    return ranked.sort((a,b)=>a.strokes-b.strokes||a.order-b.order);
  }
  async function prepareWritingCharacters() {
    const targetId=lessonId;
    if(writingCharsLessonId===targetId&&writingChars.length===5)return true;
    if(writingPreparing)return false;
    const token=++writingPreparationToken;
    writingPreparing=true;writingPreparationError="";writingChars=[];writingCharsLessonId="";writingChar="";
    try{
      const ok=await loadWriterScript();
      if(!ok||!window.HanziWriter?.loadCharacterData)throw new Error("โหลดข้อมูลลำดับขีดไม่ได้ กรุณาตรวจอินเทอร์เน็ต");
      const ordered=[...availableLessons].sort((a,b)=>writingLessonNumber(a)-writingLessonNumber(b));
      const target=ordered.find(x=>x.id===targetId)||{id:targetId,number:writingLessonNumber({id:targetId})};
      const targetNumber=writingLessonNumber(target);
      const chapters=ordered.filter(x=>writingLessonNumber(x)<=targetNumber);
      if(!chapters.some(x=>x.id===targetId))chapters.push(target);
      chapters.sort((a,b)=>writingLessonNumber(a)-writingLessonNumber(b));
      const used=new Set();
      let selected=[];
      for(const chapter of chapters){
        const lessonCharacters=writingVocabularyCharacters(writingLessonData(chapter.id));
        const candidates=lessonCharacters.filter(ch=>!used.has(ch));
        const ranked=await rankWritingCharacters(candidates);
        const chosen=ranked.slice(0,5);
        if(chosen.length<5)throw new Error("บทที่ "+writingLessonNumber(chapter)+" มีอักษรใหม่พร้อมข้อมูลลำดับขีดเพียง "+chosen.length+" ตัว ไม่ครบ 5 ตัว");
        // Reserve every vocabulary character from earlier chapters, not only the five selected for writing.
        lessonCharacters.forEach(ch=>used.add(ch));
        if(chapter.id===targetId)selected=chosen;
        if(token!==writingPreparationToken||targetId!==lessonId)return false;
      }
      if(selected.length!==5)throw new Error("ไม่พบชุดอักษรสำหรับบทเรียนนี้");
      writingChars=selected;
      writingChar=selected[0].char;
      writingCharsLessonId=targetId;
      writingPreparing=false;
      render();
      return true;
    }catch(error){
      if(token===writingPreparationToken){
        writingPreparing=false;
        writingPreparationError=error?.message||"จัดชุดอักษรสำหรับฝึกเขียนไม่สำเร็จ";
        render();
      }
      return false;
    }
  }
  function renderWriting() {
    if(writingPreparing||writingCharsLessonId!==lessonId){
      return headerHtml("Chinese Writing · ฝึกเขียนอักษรจีน","คัดอักษรจากคำศัพท์บทนี้ 5 ตัว เรียงจากจำนวนขีดน้อยไปมาก","กำลังเตรียมชุดอักษร")+
        '<div class="writing-loading">'+(writingPreparationError?'<b>เตรียมชุดอักษรไม่สำเร็จ</b><p>'+esc(writingPreparationError)+'</p><button class="game-secondary" data-action="writing-retry">ลองอีกครั้ง</button>':'กำลังตรวจจำนวนขีดและจัดลำดับอักษรจากง่ายไปยาก…')+'</div>';
    }
    const selected=writingChars.find(item=>item.char===writingChar)||writingChars[0];
    if(!selected)return headerHtml("Chinese Writing · ฝึกเขียนอักษรจีน","คำศัพท์ในบทนี้ยังไม่มีชุดอักษรสำหรับฝึกเขียน","0 / 5 ตัว");
    if(writingChar!==selected.char)writingChar=selected.char;
    const writingProgress=writingProgressSummary(attempts().filter(row=>row.lesson_id===lessonId));
    const completedCharacters=new Set(writingProgress.completedCharacters);
    return headerHtml("Chinese Writing · ฝึกเขียนอักษรจีน","อักษร 5 ตัวจากคำศัพท์บทนี้ · ผ่านแล้ว "+writingProgress.completed+"/"+writingProgress.expected+" ตัว · ไม่ซ้ำกับบทก่อนหน้า","ผ่าน "+writingProgress.completed+" / "+writingProgress.expected+" ตัว")+
      '<div class="writing-game-layout"><div class="writing-char-list">'+writingChars.map((item,index)=>'<button class="writing-char '+(item.char===writingChar?'active ':'')+(completedCharacters.has(item.char)?'completed':'')+'" data-action="writing-char" data-char="'+item.char+'" title="'+item.strokes+' ขีด"><span>'+item.char+'</span><small>'+(index+1)+'. '+item.strokes+' ขีด'+(completedCharacters.has(item.char)?' · ✓ ผ่าน':'')+'</small></button>').join("")+'</div>'+
      '<div class="writing-stage"><div class="writing-stage-char" id="birdGameWriterChar">'+writingChar+'</div><div class="writing-stage-strokes">'+selected.strokes+' ขีด · '+(writingChars.findIndex(item=>item.char===writingChar)+1)+' / 5</div><div class="writing-stage-controls"><button class="game-secondary" data-action="writing-show">▶ ดูลำดับขีด</button><button class="game-primary" data-action="writing-quiz">✍️ ลองเขียน</button></div><div class="writing-writer" id="birdGameWriter"></div><p class="game-small-note" id="birdGameWriterStatus">เลือกอักษรแล้วกดดูตัวอย่างลำดับขีด</p><a class="game-content-link" href="game.html">เปิดเกมฝึกเขียนแบบเต็ม ↗</a></div></div>';
  }

  function gameHtml() {
    const current=lesson();
    let body=mode==="flashcards"?renderFlash():mode==="matching"?renderMatching():mode==="fill"?renderFill():mode==="builder"?renderBuilder():renderWriting();
    return bannerHtml()+
      '<section class="game-center-panel"><div class="game-center-head">'+ART.books+'<div><span>🎮 GAME CENTER</span><h2>เกมทบทวนภาษาจีน — <span lang="zh">'+esc(current.label)+'</span></h2><p>เกมทุกแบบใช้คำศัพท์และประโยคจากบทเรียนที่เลือก</p></div></div>'+
      selectorHtml()+tabsHtml()+'</section>'+gameScoreSummaryHtml()+'<div class="game-play-area">'+body+'</div>'+historyHtml();
  }

  function loadWriterScript() {
    if(window.HanziWriter) return Promise.resolve(true);
    if(!writerScriptPromise) writerScriptPromise=new Promise(resolve=>{
      const script=document.createElement("script");
      script.src="https://cdn.jsdelivr.net/npm/hanzi-writer@3.7.2/dist/hanzi-writer.min.js";
      script.onload=()=>resolve(!!window.HanziWriter);script.onerror=()=>resolve(false);document.head.appendChild(script);
    });
    return writerScriptPromise;
  }
  async function initWriter(modeName) {
    const target=document.getElementById("birdGameWriter"),status=document.getElementById("birdGameWriterStatus");
    if(!target||!status)return;
    status.textContent="กำลังโหลดระบบลำดับขีด…";
    const ok=await loadWriterScript();
    if(!ok||!window.HanziWriter){status.textContent="โหลดระบบลำดับขีดไม่ได้ กรุณาตรวจอินเทอร์เน็ต";return;}
    target.innerHTML="";
    try {
      const writer=HanziWriter.create("birdGameWriter",writingChar,{width:240,height:240,padding:12,showOutline:true,showCharacter:false,strokeAnimationSpeed:1,delayBetweenStrokes:450});
      if(modeName==="quiz") writer.quiz({onComplete:()=>{
        status.textContent="ยอดเยี่ยม! เขียนตามลำดับขีดถูกต้อง";
        const activityKey="writing-character:"+encodeURIComponent(writingChar);
        saveAttempt("writing",1,1,activityKey);
      }});
      else writer.animateCharacter({onComplete:()=>{status.textContent="แสดงลำดับขีดครบแล้ว";}});
    } catch(e) { status.textContent="ไม่พบข้อมูลลำดับขีดของอักษรนี้"; }
  }

  // Scores draw when first seen, then move on from the last result when a game is finished.
  // Every move in a game redraws the page, so unchanged scores stay still.
  let shownScores={};
  function drawScores() {
    if(!window.IntersectionObserver||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    const now=gameScoreSummary(attempts().filter(row=>row.lesson_id===lessonId)).scores.map(x=>x.percent);
    [".game-type-tabs",".game-overall-score"].forEach(name=>{
      const box=root.querySelector(name),last=shownScores[name];
      const from=last?.lessonId===lessonId?last.scores:null;
      if(!box||(from&&now.every((value,i)=>value===from[i])))return;
      box.querySelectorAll("[data-gx-part]").forEach(part=>{
        const i=Number(part.dataset.gxPart),before=from?from[i]:0;
        part.style.setProperty("--from",(before/TYPES.length).toFixed(2)+"%");
        part.style.setProperty("--i",from?0:i);
        if(!before&&now[i])part.classList.add("is-new");
      });
      box.classList.add("is-drawing","is-waiting");
      const observer=new IntersectionObserver(entries=>{
        if(!entries.some(entry=>entry.isIntersecting))return;
        observer.disconnect();box.classList.remove("is-waiting");
        if(box.isConnected)shownScores[name]={lessonId,scores:now};
      },{threshold:.4});
      observer.observe(box);
    });
  }
  function render() {
    if(!root)return;
    root.innerHTML=gameHtml();
    drawScores();
    const select=root.querySelector("#birdGameLesson");
    select.addEventListener("change",()=>{
      lessonId=select.value;flash=null;matching=null;fill=null;builder=null;writingChar="";writingChars=[];writingCharsLessonId="";writingPreparing=false;writingPreparationError="";writingPreparationToken++;
      render();
    });
    root.querySelectorAll("[data-game-mode]").forEach(btn=>btn.addEventListener("click",()=>{
      mode=btn.dataset.gameMode;render();
      root.querySelector(".game-play-area")?.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
    }));
    if(mode==="writing"){
      if(writingCharsLessonId===lessonId&&writingChar)initWriter("animate");
      else if(!writingPreparing&&!writingPreparationError)prepareWritingCharacters();
    }
  }

  function handleAction(event) {
    const btn=event.target.closest("[data-action]");
    if(!btn||!root?.contains(btn))return;
    const action=btn.dataset.action;
    if(action==="flip"){flash.show=!flash.show;render();return;}
    if(action==="flash-known"||action==="flash-review"){
      const word=lesson().vocab[flash.index];
      (action==="flash-known"?flash.known:flash.review).push(word.h);
      flash.index++;flash.show=false;
      if(flash.index>=lesson().vocab.length){flash.done=true;saveAttempt("flashcards",flash.known.length,lesson().vocab.length);}
      else render();
      return;
    }
    if(action==="restart-flash"){flash=null;render();return;}
    if(action==="match"){
      const i=Number(btn.dataset.index),side=btn.dataset.side;
      if(matching.matched.includes(i))return;
      if(!matching.selected){matching.selected={i,side};render();return;}
      if(matching.selected.side===side){matching.selected={i,side};render();return;}
      if(matching.selected.i===i){
        matching.matched.push(i);matching.selected=null;
        if(matching.matched.length===4){matching.done=true;saveAttempt("matching",4,4);}else render();
      }else{matching.wrong++;matching.selected=null;render();}
      return;
    }
    if(action==="restart-matching"){matching=null;render();return;}
    if(action==="fill-answer"){
      if(fill.answered)return;
      fill.answered=true;fill.correct=btn.dataset.answer===lesson().fill[fill.index].a;
      if(fill.correct)fill.score++;render();return;
    }
    if(action==="next-fill"){
      if(fill.index===lesson().fill.length-1){fill.done=true;saveAttempt("fill",fill.score,lesson().fill.length);}
      else{fill.index++;fill.answered=false;fill.correct=false;render();}
      return;
    }
    if(action==="restart-fill"){fill=null;render();return;}
    if(action==="builder-token"){
      const i=Number(btn.dataset.index);if(builder.checked||builder.used.includes(i))return;
      builder.used.push(i);builder.chosen.push(builder.available[i].v);render();return;
    }
    if(action==="builder-undo"){
      if(!builder.chosen.length||builder.checked)return;
      builder.used.pop();builder.chosen.pop();render();return;
    }
    if(action==="builder-check"){
      builder.checked=true;builder.correct=builder.chosen.join("")===lesson().sentences[builder.index].tokens.join("");
      if(builder.correct)builder.score++;render();return;
    }
    if(action==="next-builder"){
      if(builder.index===lesson().sentences.length-1){builder.done=true;saveAttempt("builder",builder.score,lesson().sentences.length);}
      else{builder.index++;builder.chosen=[];builder.used=[];builder.checked=false;builder.correct=false;builder.available=null;render();}
      return;
    }
    if(action==="restart-builder"){builder=null;render();return;}
    if(action==="writing-char"){writingChar=btn.dataset.char;render();return;}
    if(action==="writing-retry"){writingPreparationError="";writingPreparing=false;writingCharsLessonId="";render();return;}
    if(action==="writing-show"){initWriter("animate");return;}
    if(action==="writing-quiz"){initWriter("quiz");return;}
  }

  async function mount(target, _lessons, uid) {
    root=target;userId=String(uid||"");availableLessons=Array.isArray(_lessons)?_lessons:[];remoteAttempts=null;shownScores={};activitySyncWarning="";writingChars=[];writingCharsLessonId="";writingPreparing=false;writingPreparationError="";writingPreparationToken++;
    if(window.BirdCourseDefaultLessonId&&availableLessons.some(x=>x.id===window.BirdCourseDefaultLessonId))lessonId=window.BirdCourseDefaultLessonId;
    window.BirdCourseDefaultLessonId="";
    if(!availableLessons.some(x=>x.id===lessonId))lessonId=availableLessons[0]?.id||"lesson-01";
    if(!root.dataset.birdGamesBound){root.addEventListener("click",handleAction);root.dataset.birdGamesBound="1";}
    try{
      if(window.BirdActivityStore?.isConfigured())remoteAttempts=await window.BirdActivityStore.list("game");
    }catch(error){activitySyncWarning="อ่านผลเกมจากฐานข้อมูลไม่ได้: "+(error.message||String(error));}
    render();
  }
  window.BirdGames={mount};
})();