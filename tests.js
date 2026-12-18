/* BIRD CHINESE CLASS AI THAILAND — chapter assessments */
(function () {
  "use strict";

  const TEST_BANK = {
    "lesson-01": {
      title: "你好",
      pinyin: "Nǐ hǎo",
      tests: {
        vocabulary: [
          {prompt:"คำว่า 你好 มีความหมายตรงกับข้อใด",choices:["สวัสดี","ขอบคุณ","ลาก่อน","อรุณสวัสดิ์"],answer:0,feedback:"你好 ใช้ทักทาย หมายถึง สวัสดี"},
          {prompt:"คำว่า 你 หมายถึงอะไร",choices:["ฉัน","คุณ (หนึ่งคน)","พวกคุณ","เขา"],answer:1,feedback:"你 หมายถึง คุณ หรือเธอ เมื่อกล่าวถึงคนหนึ่งคน"},
          {prompt:"คำว่า 好 มีความหมายใดในบทนี้",choices:["มา","ทั้งหมด","ดี / สบายดี","วันนี้"],answer:2,feedback:"好 มีความหมายว่า ดี หรือ สบายดี"},
          {prompt:"คำว่า 吗 ใช้ทำหน้าที่ใด",choices:["ใช้แทนคำว่า ฉัน","ใช้บอกการมา","ใช้กล่าวลา","ใช้ท้ายประโยคคำถาม"],answer:3,feedback:"吗 เป็นคำช่วยที่ใช้วางท้ายประโยคคำถามแบบใช่หรือไม่"},
          {prompt:"คำว่า 我 หมายถึงอะไร",choices:["ฉัน","คุณ","พวกเขา","แม่"],answer:0,feedback:"我 หมายถึง ฉัน หรือ ผม"}
        ],
        sentences: [
          {hanzi:"你好！",pinyin:"Nǐ hǎo!",prompt:"ประโยค 001 แปลว่าอะไร",choices:["คุณสบายดีไหม","สวัสดี","ฉันสบายดี","ฉันก็สบายดี"],answer:1,feedback:"你好！ เป็นประโยคทักทาย หมายถึง สวัสดี"},
          {hanzi:"你好吗？",pinyin:"Nǐ hǎo ma?",prompt:"ประโยค 002 แปลว่าอะไร",choices:["คุณสบายดีไหม","คุณชื่ออะไร","คุณมาจากไหน","คุณครูสบายดีไหม"],answer:0,feedback:"你好吗？ ใช้ถามว่า คุณสบายดีไหม"},
          {hanzi:"（我）很好。",pinyin:"(Wǒ) hěn hǎo.",prompt:"ประโยค 003 มีความหมายว่าอะไร",choices:["ฉันก็สบายดี","คุณสบายดีไหม","(ฉัน) สบายดีมาก","ลาก่อน"],answer:2,feedback:"（我）很好。 หมายถึง (ฉัน) สบายดีมาก"},
          {hanzi:"我也很好。",pinyin:"Wǒ yě hěn hǎo.",prompt:"ประโยค 004 แปลว่าอะไร",choices:["ฉันมาแล้ว","ฉันสบายดีมาก","พวกเราทุกคนมา","ฉันก็สบายดีเหมือนกัน"],answer:3,feedback:"我也很好。 หมายถึง ฉันก็สบายดีเหมือนกัน"}
        ],
        listening: [
          {audio:"你好！",prompt:"ฟังเสียงภาษาจีน แล้วเลือกความหมายที่ได้ยิน",choices:["ลาก่อน","สวัสดี","ขอบคุณ","อรุณสวัสดิ์"],answer:1,feedback:"เสียงที่ได้ยินคือ 你好！ หมายถึง สวัสดี"},
          {audio:"你好吗？",prompt:"ฟังเสียงภาษาจีน แล้วเลือกความหมายที่ได้ยิน",choices:["คุณสบายดีไหม","ฉันสบายดี","คุณมาไหม","คุณครูหรือไม่"],answer:0,feedback:"เสียงที่ได้ยินคือ 你好吗？ หมายถึง คุณสบายดีไหม"},
          {audio:"我也很好。",prompt:"ฟังเสียงภาษาจีน แล้วเลือกความหมายที่ได้ยิน",choices:["ฉันไม่สบาย","คุณสบายดีมาก","ฉันก็สบายดีเหมือนกัน","พวกเขามาแล้ว"],answer:2,feedback:"เสียงที่ได้ยินคือ 我也很好。 หมายถึง ฉันก็สบายดีเหมือนกัน"}
        ],
        conversation: [
          {prompt:"จากบทสนทนา 大卫：玛丽，你好！ 玛丽ควรตอบอย่างไร",choices:["再见！","你好，大卫！","谢谢！","你早！"],answer:1,feedback:"ในบทสนทนา 玛丽 ตอบว่า 你好，大卫！"},
          {prompt:"เติมบทสนทนา: A：你好吗？ B：______。",choices:["我很好。","再见！","你早！","谢谢你。"],answer:0,feedback:"คำตอบตามรูปแบบบทสนทนาในบทที่ 1 คือ 我很好。"},
          {prompt:"เติมบทสนทนา: 玛丽：你好吗？ 王兰：我很好。你好吗？ 玛丽：______。",choices:["他很好。","你们好吗？","我也很好。","大卫来了。"],answer:2,feedback:"ประโยคตอบรับที่อยู่ในบทสนทนาคือ 我也很好。"}
        ],
        reading: [
          {passage:"大卫：玛丽，你好！\n玛丽：你好，大卫！\n王兰：你好吗？\n刘京：我很好。你好吗？\n王兰：我也很好。",prompt:"อ่านข้อความ ใครเป็นคนกล่าว 你好！ เพื่อทักทายเป็นคนแรก",choices:["大卫","玛丽","王兰","刘京"],answer:0,feedback:"บรรทัดแรกระบุว่า 大卫 เป็นผู้ทักทาย 玛丽 ก่อน"},
          {passage:"大卫：玛丽，你好！\n玛丽：你好，大卫！\n王兰：你好吗？\n刘京：我很好。你好吗？\n王兰：我也很好。",prompt:"玛丽 ตอบ 大卫 ว่าอย่างไร",choices:["再见！","你好，大卫！","我很好。","谢谢！"],answer:1,feedback:"玛丽 ตอบว่า 你好，大卫！ คือ สวัสดี ต้าเว่ย"},
          {passage:"大卫：玛丽，你好！\n玛丽：你好，大卫！\n王兰：你好吗？\n刘京：我很好。你好吗？\n王兰：我也很好。",prompt:"王兰 ใช้ประโยคใดถามสารทุกข์สุขดิบ",choices:["你好吗？","再见！","谢谢！","你早！"],answer:0,feedback:"王兰 ถามว่า 你好吗？ หมายถึง คุณสบายดีไหม"},
          {passage:"大卫：玛丽，你好！\n玛丽：你好，大卫！\n王兰：你好吗？\n刘京：我很好。你好吗？\n王兰：我也很好。",prompt:"刘京 บอกความรู้สึกของตนเองว่าอย่างไร",choices:["我也很好。","你好吗？","我很好。","再见！"],answer:2,feedback:"刘京 พูดว่า 我很好。 หมายถึง ฉันสบายดี"},
          {passage:"大卫：玛丽，你好！\n玛丽：你好，大卫！\n王兰：你好吗？\n刘京：我很好。你好吗？\n王兰：我也很好。",prompt:"ประโยค 我也很好。 เป็นคำตอบของใคร",choices:["大卫","玛丽","刘京","王兰"],answer:3,feedback:"王兰 ตอบว่า 我也很好。 หมายถึง ฉันก็สบายดีเหมือนกัน"}
        ]
      }
    },
    "lesson-02": {
      title: "你身体好吗？",
      pinyin: "Nǐ shēntǐ hǎo ma?",
      tests: {
        vocabulary: [
          {prompt:"คำว่า 早 หมายถึงอะไร",choices:["ลาก่อน","เช้า / อรุณสวัสดิ์","ขอบคุณ","วันนี้"],answer:1,feedback:"早 ใช้ทักทายในตอนเช้า หมายถึง เช้า หรือ อรุณสวัสดิ์"},
          {prompt:"คำว่า 身体 หมายถึงอะไร",choices:["คำทักทาย","คุณครู","ร่างกาย / สุขภาพ","วันที่"],answer:2,feedback:"身体 หมายถึง ร่างกาย หรือสุขภาพ"},
          {prompt:"คำว่า 谢谢 มีความหมายว่าอะไร",choices:["ขอบคุณ","สวัสดี","ลาก่อน","สบายดี"],answer:0,feedback:"谢谢 หมายถึง ขอบคุณ"},
          {prompt:"คำว่า 再见 ใช้เมื่อใด",choices:["เมื่อต้องการถามสุขภาพ","เมื่อต้องการขอบคุณ","เมื่อต้องการทักตอนเช้า","เมื่อต้องการกล่าวลา"],answer:3,feedback:"再见 หมายถึง ลาก่อน ใช้เมื่อจากกัน"},
          {prompt:"คำว่า 老师 หมายถึงใคร",choices:["นักเรียน","คุณครู","พ่อ","เพื่อน"],answer:1,feedback:"老师 หมายถึง คุณครู"}
        ],
        sentences: [
          {hanzi:"你早！",pinyin:"Nǐ zǎo!",prompt:"ประโยค 005 แปลว่าอะไร",choices:["ลาก่อน","ขอบคุณ","อรุณสวัสดิ์","คุณสบายดีไหม"],answer:2,feedback:"你早！ หมายถึง อรุณสวัสดิ์ หรือสวัสดีตอนเช้า"},
          {hanzi:"你身体好吗？",pinyin:"Nǐ shēntǐ hǎo ma?",prompt:"ประโยค 006 ใช้ถามเรื่องใด",choices:["ถามว่าคุณสบายดีไหม","ถามชื่อของคุณ","ถามวันที่เท่าไร","ถามว่าคุณจะไปไหน"],answer:0,feedback:"你身体好吗？ ใช้ถามว่า คุณสบายดีไหม"},
          {hanzi:"谢谢！",pinyin:"Xièxie!",prompt:"ประโยค 007 แปลว่าอะไร",choices:["สวัสดี","ขอบคุณ","ลาก่อน","อรุณสวัสดิ์"],answer:1,feedback:"谢谢！ หมายถึง ขอบคุณ"},
          {hanzi:"再见！",pinyin:"Zàijiàn!",prompt:"ประโยค 008 แปลว่าอะไร",choices:["สบายดี","ขอบคุณ","คุณสบายดีไหม","ลาก่อน"],answer:3,feedback:"再见！ หมายถึง ลาก่อน"}
        ],
        listening: [
          {audio:"你早！",prompt:"ฟังเสียงภาษาจีน แล้วเลือกความหมายที่ได้ยิน",choices:["ขอบคุณ","ลาก่อน","อรุณสวัสดิ์","คุณสบายดีไหม"],answer:2,feedback:"เสียงที่ได้ยินคือ 你早！ หมายถึง อรุณสวัสดิ์"},
          {audio:"你身体好吗？",prompt:"ฟังเสียงภาษาจีน แล้วเลือกความหมายที่ได้ยิน",choices:["คุณสบายดีไหม","คุณชื่ออะไร","คุณเป็นครูหรือไม่","วันนี้วันที่เท่าไร"],answer:0,feedback:"เสียงที่ได้ยินคือ 你身体好吗？ หมายถึง คุณสบายดีไหม"},
          {audio:"谢谢！",prompt:"ฟังเสียงภาษาจีน แล้วเลือกความหมายที่ได้ยิน",choices:["ลาก่อน","ขอบคุณ","อรุณสวัสดิ์","สวัสดี"],answer:1,feedback:"เสียงที่ได้ยินคือ 谢谢！ หมายถึง ขอบคุณ"}
        ],
        conversation: [
          {prompt:"จากบทสนทนา เมื่อ 王老师 พูดว่า 你早！ 李老师 ถามต่อว่าอย่างไร",choices:["再见！","谢谢！","你身体好吗？","你好吗？"],answer:2,feedback:"บทสนทนาในบทที่ 2 ใช้ประโยค 你身体好吗？ เพื่อถามสารทุกข์สุขดิบ"},
          {prompt:"เติมบทสนทนา: 李老师：你身体好吗？ 王老师：______。谢谢！",choices:["很好","再见","你早","今天"],answer:0,feedback:"คำตอบจากบทสนทนาคือ 很好。谢谢！"},
          {prompt:"เติมบทสนทนา: 张老师：你们好吗？ 王兰：我们都很好。______？",choices:["再见！","您身体好吗？","你早！","谢谢！"],answer:1,feedback:"ในบทสนทนา 王兰 ถามต่อว่า 您身体好吗？"}
        ],
        reading: [
          {passage:"王老师：你早！\n李老师：你身体好吗？\n王老师：很好。谢谢！\n张老师：你们好吗？\n王兰：我们都很好。您身体好吗？\n张老师：也很好。再见！\n刘京：再见！",prompt:"อ่านข้อความ ใครเป็นคนเริ่มทักทายด้วย 你早！",choices:["李老师","王老师","张老师","王兰"],answer:1,feedback:"บทสนทนาเริ่มด้วย 王老师 พูดว่า 你早！"},
          {passage:"王老师：你早！\n李老师：你身体好吗？\n王老师：很好。谢谢！\n张老师：你们好吗？\n王兰：我们都很好。您身体好吗？\n张老师：也很好。再见！\n刘京：再见！",prompt:"李老师 ถาม 王老师 เกี่ยวกับเรื่องใด",choices:["ถามวันที่","ถามชื่อ","ถามสุขภาพ","ถามเวลา"],answer:2,feedback:"你身体好吗？ เป็นคำถามว่า คุณสบายดีไหม หรือสุขภาพเป็นอย่างไร"},
          {passage:"王老师：你早！\n李老师：你身体好吗？\n王老师：很好。谢谢！\n张老师：你们好吗？\n王兰：我们都很好。您身体好吗？\n张老师：也很好。再见！\n刘京：再见！",prompt:"王兰 ตอบคำถาม 你们好吗？ ว่าอย่างไร",choices:["我们都很好。","再见！","谢谢！","你早！"],answer:0,feedback:"王兰 ตอบว่า 我们都很好。 หมายถึง พวกเราทุกคนสบายดี"},
          {passage:"王老师：你早！\n李老师：你身体好吗？\n王老师：很好。谢谢！\n张老师：你们好吗？\n王兰：我们都很好。您身体好吗？\n张老师：也很好。再见！\n刘京：再见！",prompt:"王兰 ใช้คำใดถาม 张老师 อย่างสุภาพ",choices:["你身体好吗？","你们好吗？","您身体好吗？","你早！"],answer:2,feedback:"您 เป็นคำว่า คุณ/ท่าน ในรูปสุภาพ จึงใช้ 您身体好吗？"},
          {passage:"王老师：你早！\n李老师：你身体好吗？\n王老师：很好。谢谢！\n张老师：你们好吗？\n王兰：我们都很好。您身体好吗？\n张老师：也很好。再见！\n刘京：再见！",prompt:"ช่วงท้าย 张老师 กล่าวคำใดเพื่อบอกลา",choices:["谢谢！","再见！","很好。","你早！"],answer:1,feedback:"再见！ หมายถึง ลาก่อน ใช้กล่าวลา"}
        ]
      }
    }
  };

  const CATEGORIES = [
    {id:"vocabulary",name:"ทดสอบคำศัพท์",en:"Vocabulary Test",icon:"book",description:"ทบทวนคำศัพท์จากบทเรียน",color:"teal"},
    {id:"sentences",name:"ทดสอบประโยค",en:"Sentence Test",icon:"message",description:"ทำความเข้าใจประโยคหลัก",color:"amber"},
    {id:"listening",name:"ทดสอบการฟัง",en:"Listening Test",icon:"headphones",description:"ฟังเสียงแล้วเลือกความหมาย",color:"sky"},
    {id:"conversation",name:"ทดสอบบทสนทนา",en:"Conversation Test",icon:"users",description:"ฝึกถาม–ตอบตามบทสนทนา",color:"rose"},
    {id:"reading",name:"ทดสอบการอ่าน 阅读",en:"Reading Comprehension",icon:"reading",description:"อ่านบทสนทนาและจับใจความ",color:"green"}
  ];

  let root=null, userId="", availableLessons=[], lessonId="lesson-01", remoteHistory=null;
  let activeCategory=null, questionIndex=0, answers=[], locked=false, view="catalog";

  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const chapter=()=>window.BirdCourseStore?.moduleData(lessonId,"assessment")||TEST_BANK[lessonId]||TEST_BANK["lesson-01"];
  const bank=()=>chapter().tests[activeCategory]||[];
  const lessonNumber=()=>Number(String(lessonId).replace("lesson-",""))||1;
  const storageKey=()=>"bird-assessment-history-v1-"+userId;

  function readHistory(){
    if(Array.isArray(remoteHistory))return remoteHistory;
    try{
      const rows=JSON.parse(localStorage.getItem(storageKey())||"[]");
      return Array.isArray(rows)?rows.filter(x=>x&&typeof x==="object"):[];
    }catch{return [];}
  }
  function chapterHistory(){
    return readHistory().filter(x=>x.lesson_id===lessonId);
  }
  function categoryHistory(id){
    return chapterHistory().filter(x=>x.category===id);
  }
  function escapeDate(value){
    const date=new Date(value);
    return Number.isNaN(date.getTime())?"-":date.toLocaleString("th-TH",{dateStyle:"medium",timeStyle:"short"});
  }
  function toast(message){
    const node=root?.querySelector("[data-test-toast]");
    if(node){node.textContent=message;node.classList.add("show");}
  }
  function progressStats(){
    // Count only the five test-center categories. Separate Speaking Test attempts belong to the speaking report.
    const all=chapterHistory().filter(row=>CATEGORIES.some(category=>category.id===row.category));
    const latestByCategory=CATEGORIES.map(c=>categoryHistory(c.id).sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))[0]).filter(Boolean);
    const completed=latestByCategory.length;
    const avg=latestByCategory.length?Math.round(latestByCategory.reduce((n,x)=>n+(Number(x.percent)||0),0)/latestByCategory.length):0;
    return {attempts:all.length,completed,avg,latestByCategory};
  }
  function chapterSelector(){
    return '<div class="test-chapter-select"><label for="testChapterSelect">เลือกบทเรียน</label><select id="testChapterSelect">'+
      availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(lessonId===x.id?"selected":"")+'>'+'บทที่ '+esc(x.number||String(Number(x.id.replace("lesson-",""))||0).padStart(2,"0"))+' · '+esc(x.title||window.BirdCourseStore?.get(x.id)?.title_zh||"")+'</option>').join("")+'</select></div>';
  }
  function progressPanel(){
    const s=progressStats(),rows=s.latestByCategory.map(x=>{
      const cat=CATEGORIES.find(c=>c.id===x.category);
      return '<div class="test-history-row"><div><b>'+esc(cat?.name||x.category)+'</b><small>'+esc(x.score)+' / '+esc(x.max_score)+' คะแนน · '+escapeDate(x.completed_at)+'</small></div><strong>'+esc(x.percent)+'%</strong></div>';
    }).join("");
    return '<section class="test-history-panel"><div class="test-history-heading"><h2>ประวัติการทำแบบทดสอบ ('+s.attempts+' ครั้ง)</h2><span>'+s.completed+'/'+CATEGORIES.length+' หมวดที่มีผลล่าสุด</span></div>'+
      '<div class="test-progress-overview"><div><small>คะแนนเฉลี่ยจากผลล่าสุด '+CATEGORIES.length+' หมวด</small><b>'+s.avg+'%</b></div><div class="test-progress-track"><span style="width:'+s.avg+'%"></span></div></div>'+
      (rows?'<div class="test-history-list">'+rows+'</div>':'<p class="test-empty-history">ยังไม่มีประวัติการสอบ</p>')+
      '<p class="test-save-note">เก็บประวัติแยกตามบัญชีผู้เรียนในเบราว์เซอร์นี้</p></section>';
  }
  function categoryCards(){
    return '<div class="test-category-grid">'+CATEGORIES.map(cat=>{
      const count=chapter().tests[cat.id].length, history=categoryHistory(cat.id);
      const latest=history.slice().sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))[0];
      return '<article class="test-category-card tone-'+cat.color+'"><div class="test-category-icon">'+catIcon(cat.icon)+'</div><div class="test-category-copy"><h3>'+cat.name+'</h3><p>'+ (CATEGORIES.indexOf(cat)+1)+'. '+cat.en+' · '+count+' ข้อ</p>'+(latest?'<small>ผลล่าสุด '+latest.score+'/'+latest.max_score+' ('+latest.percent+'%)</small>':'')+'</div><button type="button" class="test-start-button" data-start-test="'+cat.id+'">เริ่มสอบ</button></article>';
    }).join("")+'</div>';
  }
  function catIcon(name){
    const paths={
      book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22.5z"/><path d="M4 5.5v17M8 7h8M8 11h8"/>',
      message:'<path d="M21 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-5 3v-6.5A7.5 7.5 0 0 1 10.5 8H13"/>',
      headphones:'<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/>',
      users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
      reading:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22.5z"/><path d="M4 5.5v17M8 7h8M8 11h8M8 15h5"/>'
    };
    return '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.book)+'</svg>';
  }

  function renderCatalog(){
    view="catalog";activeCategory=null;locked=false;
    const s=progressStats();
    root.innerHTML='<div class="page-head"><h1>แบบทดสอบท้ายบท — บทที่ '+(String(lessonNumber()))+': <span lang="zh">'+esc(chapter().title)+'</span></h1><p>เลือกบทเรียนและประเภทแบบทดสอบ สามารถสอบซ้ำได้ และระบบจะบันทึกผลทุกครั้ง</p></div>'+
      '<section class="test-catalog-panel"><div class="test-catalog-header">'+chapterSelector()+
      '<div class="test-chapter-summary"><span>📘 '+esc(chapter().title)+'</span><span>สอบแล้ว '+s.attempts+' ครั้ง</span></div></div>'+
      categoryCards()+'</section>'+progressPanel()+
      '<div class="test-toast" data-test-toast role="status" aria-live="polite"></div>';
    root.querySelector("#testChapterSelect").addEventListener("change",e=>{lessonId=e.target.value;renderCatalog();});
    root.querySelectorAll("[data-start-test]").forEach(button=>button.addEventListener("click",()=>startTest(button.dataset.startTest)));
  }

  function renderQuestion(){
    view="quiz";locked=false;
    const questions=bank(),q=questions[questionIndex];
    const pct=Math.round(questionIndex/questions.length*100);
    const options=q.choices.map((choice,index)=>'<button type="button" class="test-answer-option" data-answer="'+index+'"><span class="test-answer-letter">'+String.fromCharCode(65+index)+'</span><span>'+esc(choice)+'</span></button>').join("");
    const audio=q.audio?'<div class="test-audio-box"><p>กดฟังเสียงภาษาจีน แล้วเลือกคำตอบ</p><button type="button" class="test-audio-button" data-test-audio="'+esc(q.audio)+'">🔊 ฟังเสียงตัวอย่าง</button></div>':'';
    const sentence=q.hanzi?'<div class="test-sentence-prompt"><strong lang="zh">'+esc(q.hanzi)+'</strong><small>'+esc(q.pinyin||"")+'</small></div>':'';
    const readingPassage=q.passage?'<section class="test-reading-passage" aria-label="บทอ่านภาษาจีน"><div class="test-reading-label">阅读材料 · บทอ่าน</div><p lang="zh">'+esc(q.passage).replace(/\r?\n/g,"<br>")+"</p></section>":"";
    root.innerHTML='<section class="test-taking-panel"><div class="test-taking-top"><button class="test-back-button" type="button" data-test-back>← กลับหน้าแบบทดสอบ</button><span>'+esc(CATEGORIES.find(c=>c.id===activeCategory)?.name)+'</span></div>'+
      '<div class="test-taking-meta"><span>ข้อ '+(questionIndex+1)+' / '+questions.length+'</span><span>บทที่ '+(String(lessonNumber()))+'</span></div>'+
      '<div class="test-progress-track"><span style="width:'+Math.max(4,pct)+'%"></span></div>'+
      sentence+audio+readingPassage+'<h2 class="test-question-text">'+esc(q.prompt)+'</h2>'+
      '<div class="test-answer-grid">'+options+'</div>'+
      '<div class="test-answer-feedback" data-test-feedback aria-live="polite"></div>'+
      '<button type="button" class="test-next-button" data-test-next disabled>'+(questionIndex===questions.length-1?"ส่งคำตอบและดูผล":"ข้อต่อไป →")+'</button></section>';
    root.querySelector("[data-test-back]").addEventListener("click",()=>renderCatalog());
    root.querySelectorAll("[data-answer]").forEach(button=>button.addEventListener("click",()=>chooseAnswer(Number(button.dataset.answer))));
    root.querySelector("[data-test-next]").addEventListener("click",nextQuestion);
    root.querySelector("[data-test-audio]")?.addEventListener("click",()=>{
      const text=root.querySelector("[data-test-audio]").dataset.testAudio;
      if(window.BirdChineseAudio?.speak)window.BirdChineseAudio.speak(text);
      else toast("ยังไม่พบระบบเสียงภาษาจีน");
    });
  }

  function startTest(category){
    if(!chapter().tests[category]?.length)return;
    activeCategory=category;questionIndex=0;answers=[];renderQuestion();
  }
  function chooseAnswer(index){
    if(locked)return;
    const q=bank()[questionIndex],correct=index===q.answer;
    answers[questionIndex]={selected:index,correct};
    locked=true;
    root.querySelectorAll("[data-answer]").forEach((button,i)=>{
      button.disabled=true;
      if(i===q.answer)button.classList.add("is-correct");
      else if(i===index)button.classList.add("is-wrong");
    });
    const feedback=root.querySelector("[data-test-feedback]");
    feedback.className="test-answer-feedback "+(correct?"correct":"incorrect");
    feedback.textContent=(correct?"✓ ถูกต้อง · ":"✕ ยังไม่ถูก · ")+q.feedback;
    root.querySelector("[data-test-next]").disabled=false;
  }
  function nextQuestion(){
    if(!locked)return;
    if(questionIndex<bank().length-1){questionIndex++;renderQuestion();return;}
    finishTest();
  }
  async function finishTest(){
    const questions=bank(),score=answers.filter(x=>x?.correct).length,max=questions.length;
    const row={
      id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8),
      user_id:userId,lesson_id:lessonId,lesson_title:chapter().title,
      category:activeCategory,category_name:CATEGORIES.find(c=>c.id===activeCategory)?.name,
      score,max_score:max,percent:Math.round(score/max*100),
      answers:answers.map((a,i)=>({question:questions[i].prompt,selected:questions[i].choices[a.selected],correct:a.correct})),
      completed_at:new Date().toISOString()
    };
    const localRows=Array.isArray(remoteHistory)?remoteHistory.slice():readHistory();
    localRows.unshift(row);
    try{localStorage.setItem(storageKey(),JSON.stringify(localRows.slice(0,200)));}
    catch(e){toast("บันทึกสำรองในอุปกรณ์ไม่สำเร็จ");}
    remoteHistory=localRows;
    const store=window.BirdActivityStore;
    if(store?.isConfigured()){
      const result=await store.save("assessment",row);
      if(result.ok){
        try{remoteHistory=await store.list("assessment");}
        catch(error){remoteHistory=localRows;toast("บันทึกคะแนนแล้ว แต่โหลดประวัติกลับมาไม่สำเร็จ");}
      }else toast("บันทึกคะแนนในเครื่องแล้ว แต่ซิงค์ฐานข้อมูลไม่สำเร็จ ระบบจะลองอีกครั้งเมื่อกลับเข้าเว็บไซต์");
    }
    renderResult(row);
  }
  function renderResult(row){
    view="result";
    const passed=row.percent>=80;
    const detail=bank().map((q,i)=>'<div class="test-result-row"><div><b>ข้อ '+(i+1)+'</b><span>'+esc(q.prompt)+'</span></div><strong class="'+(answers[i]?.correct?'correct':'incorrect')+'">'+(answers[i]?.correct?'ถูก':'ผิด')+'</strong></div>').join("");
    root.innerHTML='<section class="test-result-panel"><div class="test-result-icon">'+(passed?"🏆":"📘")+'</div><h1>'+(passed?"ยินดีด้วย!":"ทำแบบทดสอบเสร็จแล้ว")+'</h1><p>'+esc(row.category_name)+' · บทที่ '+(String(lessonNumber()))+' '+esc(row.lesson_title)+'</p>'+
      '<div class="test-score-circle"><strong>'+row.percent+'%</strong><span>'+row.score+' / '+row.max_score+' คะแนน</span></div>'+
      '<div class="test-result-status '+(passed?"passed":"needs-practice")+'">'+(passed?"ผ่านเกณฑ์ 80%":"ยังไม่ถึงเกณฑ์ 80% สามารถสอบซ้ำได้")+'</div>'+
      '<div class="test-result-review"><h2>สรุปคำตอบ</h2>'+detail+'</div>'+
      '<div class="test-result-actions"><button type="button" class="test-secondary-button" data-retry>สอบหมวดนี้อีกครั้ง</button><button type="button" class="test-primary-button" data-to-catalog>กลับหน้ารวมแบบทดสอบ</button></div>'+
      '<p class="test-save-note">บันทึกประวัติการสอบในฐานข้อมูลกลาง ผูกกับบัญชีผู้เรียนและบทเรียน</p></section>';
    root.querySelector("[data-retry]").addEventListener("click",()=>startTest(row.category));
    root.querySelector("[data-to-catalog]").addEventListener("click",renderCatalog);
  }

  async function mount(target,lessons,user){
    root=target;userId=String(user?.id||user||"");remoteHistory=null;
    availableLessons=Array.isArray(lessons)?lessons:[];
    if(window.BirdCourseDefaultLessonId&&availableLessons.some(x=>x.id===window.BirdCourseDefaultLessonId))lessonId=window.BirdCourseDefaultLessonId;
    window.BirdCourseDefaultLessonId="";
    if(!availableLessons.some(x=>x.id===lessonId))lessonId=availableLessons[0]?.id||"lesson-01";
    try{
      if(window.BirdActivityStore?.isConfigured())remoteHistory=await window.BirdActivityStore.list("assessment");
    }catch(error){toast("อ่านผลสอบจากฐานข้อมูลไม่ได้: "+(error.message||String(error)));}
    renderCatalog();
  }
  window.BirdTests={mount};
})();