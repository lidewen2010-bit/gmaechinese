/* BIRD CHINESE CLASS AI THAILAND — Teacher course lesson manager */
(function(){
"use strict";
let root=null,supabase=null,user=null,profile=null,rows=[],selectedId="lesson-01",search="",busy=false,onSaved=null;
const UNIT_TITLES={1:"ชุดที่ 1 · เริ่มต้นสื่อสาร",2:"ชุดที่ 2 · ครอบครัวและชีวิตประจำวัน",3:"ชุดที่ 3 · ซื้อของและใช้บริการ",4:"ชุดที่ 4 · ประสบการณ์และสังคม"};
const CATEGORIES=[
 ["vocabulary","คำศัพท์"],["sentences","ประโยค"],["listening","การฟัง"],["conversation","บทสนทนา"],["reading","การอ่าน"]
];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const current=()=>rows.find(x=>x.id===selectedId)||rows[0]||null;
const val=(selector)=>root.querySelector(selector)?.value??"";
const lines=text=>String(text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
const parseTriples=text=>lines(text).map((line,i)=>{
 const p=line.split("|").map(x=>x.trim());
 if(p.length<3)throw new Error("แถวที่ "+(i+1)+" ต้องมี 3 ช่อง: 中文 | Pinyin | คำแปล");
 return [p[0],p[1],p.slice(2).join(" | ")];
});
const displayTriples=rows=>(rows||[]).map(x=>Array.isArray(x)?x.join(" | "):[x.hanzi||x.h||"",x.pinyin||x.p||"",x.meaning||x.m||""].join(" | ")).join("\n");
const displayLines=rows=>(rows||[]).join("\n");
const displayPhoneticSections=sections=>(sections||[]).map(section=>["# "+(section.title||""),...(section.items||[]).map(item=>[item.pinyin||item[0]||"",item.hanzi||item[1]||""].join(" | "))].join("\n")).join("\n");
const parsePhoneticSections=text=>{
 const sections=[];let current=null;
 lines(text).forEach((line,i)=>{
  if(line.startsWith("#")){current={title:line.replace(/^#\s*/,"").trim(),items:[]};sections.push(current);return;}
  const p=line.split("|").map(x=>x.trim());
  if(!current)throw new Error("Phonetic drills บรรทัดที่ "+(i+1)+" ต้องเริ่มด้วยหัวข้อ # ก่อน");
  if(p.length<2||!p[0]||!p[1])throw new Error("Phonetic drills บรรทัดที่ "+(i+1)+" ต้องมี พินอิน | อักษรจีน");
  current.items.push({pinyin:p[0],hanzi:p.slice(1).join(" | ")});
 });
 return sections;
};
function testRowsToText(assessment){
 const tests=assessment?.tests||{};
 return CATEGORIES.flatMap(([category])=>(tests[category]||[]).map(q=>[
  category,q.prompt||"",...(q.choices||[]),...Array(Math.max(0,4-(q.choices||[]).length)).fill(""),
  q.answer??0,q.feedback||"",q.audio||"",q.passage||""
 ].join(" | "))).join("\n");
}
function parseTestRows(text){
 const result={};
 CATEGORIES.forEach(([id])=>result[id]=[]);
 lines(text).forEach((line,i)=>{
  const p=line.split("|").map(x=>x.trim());
  if(p.length<7)throw new Error("แบบทดสอบแถวที่ "+(i+1)+" ต้องมีอย่างน้อย 7 ช่อง");
  const category=p[0].toLowerCase();
  if(!CATEGORIES.some(x=>x[0]===category))throw new Error("หมวดแบบทดสอบไม่ถูกต้องในแถวที่ "+(i+1)+" (ใช้ vocabulary, sentences, listening, conversation, reading)");
  const choices=p.slice(2,6).filter(Boolean);
  const answer=Number(p[6]);
  if(!p[1]||choices.length<2||!Number.isInteger(answer)||answer<0||answer>=choices.length)throw new Error("ตรวจคำถาม ตัวเลือก หรือเฉลยในแถวที่ "+(i+1));
  const q={prompt:p[1],choices,answer,feedback:p[7]||"ลองทบทวนเนื้อหาบทเรียนอีกครั้ง"};
  if(category==="listening"&&p[8])q.audio=p[8];
  if(category==="reading"&&p[9])q.passage=p[9];
  result[category].push(q);
 });
 return result;
}
function displayFill(rows){
 return (rows||[]).map(x=>[x.q||"",x.a||"",...(x.opts||[]),x.hint||""].join(" | ")).join("\n");
}
function parseFill(text){
 return lines(text).map((line,i)=>{
  const p=line.split("|").map(x=>x.trim());
  if(p.length<5)throw new Error("เกมเติมคำแถวที่ "+(i+1)+" ต้องมี: ประโยค | คำตอบ | ตัวเลือก 1 | ตัวเลือก 2 | คำใบ้");
  return {q:p[0],a:p[1],opts:p.slice(2,5),hint:p[5]||""};
 });
}
function getLearning(row){return row?.content?.learning||{};}
function stats(){
 const published=rows.filter(x=>x.status==="published").length;
 const drafts=rows.filter(x=>x.status==="draft").length;
 return {published,drafts,archived:rows.filter(x=>x.status==="archived").length};
}
function listHtml(){
 const filtered=rows.filter(x=>{
  const text=[x.title_zh,x.title_th,x.description,x.lesson_number].join(" ").toLowerCase();
  return !search||text.includes(search.toLowerCase());
 });
 return '<div class="ca-list-head"><label>ค้นหาบทเรียน<input id="caSearch" type="search" placeholder="ค้นหาชื่อบท / หัวข้อ" value="'+esc(search)+'"></label><span>'+filtered.length+' / 20 บท</span></div>'+
  '<div class="ca-lesson-list">'+filtered.map(x=>'<button type="button" class="ca-lesson-choice '+(x.id===selectedId?"active":"")+'" data-ca-lesson="'+esc(x.id)+'"><span class="ca-no">'+String(x.lesson_number).padStart(2,"0")+'</span><span class="ca-choice-text"><b>'+esc(x.title_zh||"ยังไม่มีชื่อบท")+'</b><small>'+esc(x.title_th||x.description||"ยังไม่ได้ใส่หัวข้อภาษาไทย")+'</small></span><span class="ca-status '+esc(x.status)+'">'+(x.status==="published"?"เผยแพร่แล้ว":x.status==="archived"?"เก็บถาวร":"ฉบับร่าง")+'</span></button>').join("")+'</div>';
}
function textarea(label,id,value,placeholder,help){
 return '<label class="ca-field ca-field-full"><span>'+label+'</span><textarea id="'+id+'" rows="4" placeholder="'+esc(placeholder||"")+'">'+esc(value||"")+'</textarea>'+(help?'<small>'+help+'</small>':"")+'</label>';
}
function editorHtml(){
 const row=current();if(!row)return '<div class="ca-empty">ไม่พบรายการบทเรียน</div>';
 const L=getLearning(row),assessment=row.content?.assessment||{};
 const isAdmin=profile?.role==="admin";
 const publicationActions=isAdmin
  ?(row.status==="published"
    ?'<button type="button" class="ca-button ca-unpublish" data-ca-unpublish>ปิดการเผยแพร่</button>'
    :'<button type="button" class="ca-button ca-publish" data-ca-publish>เผยแพร่บทเรียน</button>')
  :'<small style="color:#8b6f3f;font-size:11px;font-weight:800">การเผยแพร่และปิดบทเรียนทำได้เฉพาะ Admin</small>';
 return '<div class="ca-editor-head"><div><span class="ca-eyebrow">LESSON '+String(row.lesson_number).padStart(2,"0")+'</span><h2>แก้ไขเนื้อหาบทเรียน</h2><p>แก้ไขและบันทึกลงฐานข้อมูลกลาง บทเรียนที่ยังเป็นฉบับร่างจะไม่แสดงให้นักเรียนเห็น</p></div><span class="ca-status ca-large '+esc(row.status)+'">'+(row.status==="published"?"เผยแพร่แล้ว":row.status==="archived"?"เก็บถาวร":"ฉบับร่าง")+'</span></div>'+
 '<div class="ca-form-grid">'+
  '<label class="ca-field"><span>ชื่อบทเรียนภาษาจีน *</span><input id="caTitleZh" value="'+esc(row.title_zh)+'" placeholder="例如：你好"></label>'+
  '<label class="ca-field"><span>ชื่อบทเรียนภาษาไทย *</span><input id="caTitleTh" value="'+esc(row.title_th)+'" placeholder="เช่น สวัสดี"></label>'+
  '<label class="ca-field"><span>ชื่อภาษาอังกฤษ</span><input id="caTitleEn" value="'+esc(row.title_en||"")+'" placeholder="How do you do?"></label>'+
  '<label class="ca-field"><span>พินอิน / คำอ่าน</span><input id="caPinyin" value="'+esc(row.subtitle_pinyin||"")+'" placeholder="Nǐ hǎo"></label>'+
  '<label class="ca-field ca-field-full"><span>คำอธิบาย / หัวข้อบทเรียน</span><input id="caDescription" value="'+esc(row.description||"")+'" placeholder="อธิบายหัวข้อของบท"></label>'+
  '<label class="ca-field"><span>ชุดหลักสูตร</span><select id="caUnit">'+[1,2,3,4].map(n=>'<option value="'+n+'" '+(Number(row.unit_number)===n?"selected":"")+'>ชุดที่ '+n+'</option>').join("")+'</select></label>'+
  '<label class="ca-field"><span>วันที่เรียน (ถ้ามี)</span><input id="caDate" type="date" value="'+esc(row.lesson_date||"")+'"></label>'+
  '<label class="ca-field ca-field-full"><span>รหัสวิดีโอ YouTube (ไม่ใส่ลิงก์เต็ม)</span><input id="caVideo" value="'+esc(row.video_id||"")+'" placeholder="เช่น e9GYjUJxmZQ"></label>'+
 '</div>'+
 '<details class="ca-section" open><summary>1. จุดประสงค์และเนื้อหาบทเรียน</summary><div class="ca-section-body">'+
 textarea("จุดประสงค์การเรียนรู้ (หนึ่งข้อ ต่อหนึ่งบรรทัด)","caGoals",displayLines(L.goals),"ผู้เรียนสามารถ...","รายการนี้จะแสดงในหน้าเรียนของนักเรียน")+
 textarea("คำศัพท์ (中文 | Pinyin | คำแปล)","caWords",displayTriples(L.words),"你好 | nǐ hǎo | สวัสดี","หนึ่งคำต่อหนึ่งบรรทัด ใช้เครื่องหมาย | คั่น 3 ช่อง")+
 textarea("ตัวอย่างประโยค (中文 | Pinyin | คำแปล)","caSentences",displayTriples(L.sentences),"你好！ | Nǐ hǎo! | สวัสดี","ประโยคจะนำไปใช้ทั้งหน้าเรียนและฝึกพูด")+
 textarea("บทสนทนา (ข้อความจีน | Pinyin | คำแปล)","caDialogues",displayTriples(L.dialogues),"大卫：你好！ | Dàwèi: Nǐ hǎo! | ต้าเว่ย: สวัสดี","หนึ่งบรรทัดต่อหนึ่งช่วงบทสนทนา")+
 textarea("หลักไวยากรณ์ / คำอธิบายเพิ่มเติม (หนึ่งข้อ ต่อหนึ่งบรรทัด)","caSub",displayLines((L.sub||[]).map(x=>x.join(" → "))),"你好吗？ → 你们 / 她 / 他","สรุปคำหรือรูปแบบที่ควรสังเกต")+
 '<div class="ca-help-line"><b>扩展 Extension · การขยายประโยค</b><br>กรอกบทสนทนาให้ครบ 2 ชุดต่อบท โดยหนึ่งบรรทัดต่อหนึ่งช่วงบทพูด ใช้รูปแบบ 中文 | Pinyin | คำแปลไทย</div>'+
 textarea("Extension · บทสนทนาชุดที่ 1","caExtension1",displayTriples(L.extension_dialogues?.[0]||[]),"A：你们好吗？ | Nǐmen hǎo ma? | พวกคุณสบายดีไหม","ใส่บทพูด A/B เรียงตามลำดับ")+
 textarea("Extension · บทสนทนาชุดที่ 2","caExtension2",displayTriples(L.extension_dialogues?.[1]||[]),"A：你来吗？ | Nǐ lái ma? | คุณมาไหม","ใส่บทพูด A/B เรียงตามลำดับ")+
 '<div class="ca-help-line"><b>语音练习 · Phonetic drills</b><br>ถอดหัวข้อและรายการฝึกจากหนังสือจริง แยกหมวดด้วยบรรทัดขึ้นต้น # และกรอกรายการเป็น พินอิน | อักษรจีน เช่น # (1) 辨音 Discrimination of sounds แล้วตามด้วย bā | 八</div>'+
 textarea("Phonetic drills · รายการฝึกตามต้นฉบับ","caPhoneticSections",displayPhoneticSections(L.phonetic_sections||[]),"# (1) 辨音 Discrimination of sounds\nbā | 八\npā | 啪\n# (2) 轻声 Neutral tone\ntóufa | 头发","หนึ่งหัวข้อขึ้นต้นด้วย # และหนึ่งรายการต่อหนึ่งบรรทัด ใช้ พินอิน | อักษรจีน")+

 textarea("ข้อควรจำ (หนึ่งข้อ ต่อหนึ่งบรรทัด)","caNotes",displayLines(L.notes),"ข้อควรจำของบทเรียน","แสดงเป็นหมายเหตุทบทวน")+
 '</div></details>'+
 '<details class="ca-section"><summary>2. แบบทดสอบท้ายบท</summary><div class="ca-section-body">'+
 textarea("คำถามแบบทดสอบ (หนึ่งข้อ ต่อหนึ่งบรรทัด)","caQuestions",testRowsToText(assessment),"vocabulary | 你好 หมายถึงอะไร | ขอบคุณ | สวัสดี | ลาก่อน | | 1 | 你好 หมายถึง สวัสดี","รูปแบบ: หมวด | คำถาม | ตัวเลือก1 | ตัวเลือก2 | ตัวเลือก3 | ตัวเลือก4 (เว้นได้) | เฉลย 0–3 | คำอธิบาย | ข้อความเสียง (ใส่เฉพาะการฟัง)"),
 '<p class="ca-help-line">หมวดที่ใช้ได้: vocabulary, sentences, listening, conversation, reading · เลขเฉลยเริ่มจาก 0</p>'+
 '</div></details>'+
  '<div class="ca-editor-actions"><a class="ca-button ca-secondary" href="lesson.html?lesson='+encodeURIComponent(row.id)+'&preview=1" target="_blank" rel="noopener">ดูตัวอย่างบทเรียน ↗</a>'+publicationActions+'<button type="button" class="ca-button ca-primary" data-ca-save>บันทึกการแก้ไข</button></div>'+
 '<div class="ca-feedback" data-ca-feedback role="status" aria-live="polite"></div>';
}
function render(){
 if(!root)return;
 const s=stats();
 root.innerHTML='<div class="course-admin-page"><header class="ca-header"><div><span class="ca-eyebrow">CURRICULUM MANAGEMENT</span><h1>จัดการบทเรียน 20 บท</h1><p>จัดเก็บเนื้อหาหลักสูตรไว้ใน Supabase กลาง แก้ครั้งเดียว ทุกเมนูใช้ข้อมูลชุดเดียวกัน</p></div><div class="ca-stats"><span><b>'+rows.length+'</b> บททั้งหมด</span><span><b>'+s.published+'</b> เผยแพร่</span><span><b>'+s.drafts+'</b> ฉบับร่าง</span></div></header>'+
 '<div class="ca-workspace"><aside class="ca-sidebar">'+listHtml()+'</aside><section class="ca-main">'+editorHtml()+'</section></div></div>';
 bind();
}
function bindLessonList(){
 root.querySelectorAll("[data-ca-lesson]").forEach(b=>b.addEventListener("click",()=>{selectedId=b.dataset.caLesson;render();}));
 root.querySelector("#caSearch")?.addEventListener("input",e=>{search=e.target.value;const pos=e.target.selectionStart;renderListOnly(pos);});
}
function bind(){
 bindLessonList();
 root.querySelector("[data-ca-save]")?.addEventListener("click",()=>save("keep"));
  root.querySelector("[data-ca-unpublish]")?.addEventListener("click",()=>save("unpublish"));
  root.querySelector("[data-ca-publish]")?.addEventListener("click",()=>save("published"));
}
function renderListOnly(position){
 const input=root.querySelector("#caSearch");const start=input?.selectionStart??position;
 const holder=root.querySelector(".ca-sidebar");
 if(holder){
  holder.innerHTML=listHtml();
  bindLessonList();
  const next=root.querySelector("#caSearch");next?.focus();next?.setSelectionRange(start,start);
 }
}
function feedback(message,type){
 const n=root.querySelector("[data-ca-feedback]");if(!n)return;
 n.textContent=message;n.className="ca-feedback "+(type||"");
}
function collectContent(row){
 const old=row.content||{},oldLearning=old.learning||{};
 const words=parseTriples(val("#caWords")),sentences=parseTriples(val("#caSentences")),dialogues=parseTriples(val("#caDialogues"));
 const goals=lines(val("#caGoals")),notes=lines(val("#caNotes"));
 const learning={
  ...oldLearning,
  title:val("#caTitleZh"),en:val("#caTitleEn"),thai:val("#caTitleTh"),
  date:val("#caDate")?new Date(val("#caDate")+"T00:00:00").toLocaleDateString("th-TH",{day:"numeric",month:"long",year:"numeric"}):(oldLearning.date||""),
  video:val("#caVideo"),
  goals,
  words,
  sentences,
  dialogues,
  sub:(oldLearning.sub||[]),
  ext:(oldLearning.ext||[]),
  extension_dialogues:[parseTriples(val("#caExtension1")),parseTriples(val("#caExtension2"))],
  phonetic_sections:parsePhoneticSections(val("#caPhoneticSections")),
  notes
 };
 const subText=lines(val("#caSub"));
 if(subText.length)learning.sub=subText.map(x=>{const p=x.split("→");return[p[0].trim(),p.slice(1).join("→").trim()]});
 const assessment={...(old.assessment||{}),title:val("#caTitleZh"),pinyin:val("#caPinyin"),tests:parseTestRows(val("#caQuestions"))};
 CATEGORIES.forEach(([key])=>{if(!assessment.tests[key])assessment.tests[key]=[];});
 // The fill-in game is no longer edited in Course Management. Preserve
 // any existing game data so saving lesson content cannot erase it.
 const fill=Array.isArray(old.game?.fill)?old.game.fill:[];
 const gameWords=words.map(([h,p,m])=>({h,p,m}));
 const gameSentences=sentences.map(([h,p,m])=>{
  const existing=(old.game?.sentences||[]).find(x=>x&&x.h===h);
  const tokens=Array.isArray(existing?.tokens)&&existing.tokens.length?existing.tokens:[...h];
  return {h,p,m,tokens};
 });
 const game={...(old.game||{}),label:"บทที่ "+String(row.lesson_number)+" · "+val("#caTitleZh"),vocab:gameWords,sentences:gameSentences,fill};
 const speak={...(old.speaking||{}),label:"บทที่ "+String(row.lesson_number)+" · "+val("#caTitleZh"),phrases:sentences.map((x,i)=>({h:x[0],p:x[1],m:x[2],n:"ประโยค "+String(i+1).padStart(3,"0")}))};
 const rev={...(old.review||{}),label:"บทที่ "+String(row.lesson_number)+" · "+val("#caTitleZh"),words:words.map(x=>({h:x[0],p:x[1],m:x[2]}))};
 return {learning,assessment,game,speaking:speak,review:rev};
}
function validateToPublish(payload){
 const c=payload.content||{},l=c.learning||{},tests=c.assessment?.tests||{};
 const wordCount=(l.words||[]).length,sentenceCount=(l.sentences||[]).length;
 const testCount=Object.values(tests).reduce((n,x)=>n+(Array.isArray(x)?x.length:0),0);
 const missing=[];
 if(!payload.title_zh)missing.push("ชื่อบทเรียนภาษาจีน");
 if(!payload.title_th)missing.push("ชื่อบทเรียนภาษาไทย");
 if((l.goals||[]).length<1)missing.push("จุดประสงค์การเรียนรู้");
 if(wordCount<4)missing.push("คำศัพท์อย่างน้อย 4 คำ");
 if(sentenceCount<2)missing.push("ประโยคตัวอย่างอย่างน้อย 2 ประโยค");
 const extensionGroups=Array.isArray(l.extension_dialogues)?l.extension_dialogues:[];
 const hasStructuredExtension=extensionGroups.length===2&&extensionGroups.every(group=>
  Array.isArray(group)&&group.length>=2&&group.every(item=>{
   if(Array.isArray(item))return item.length>=3&&item.slice(0,3).every(value=>String(value??"").trim());
   return !!item&&[item.hanzi||item.h,item.pinyin||item.p,item.meaning||item.m].every(value=>String(value??"").trim());
  })
 );
 // Backward compatibility: earlier lessons store Extension examples in learning.ext
 // as Chinese/Pinyin/Thai triples rather than grouped extension_dialogues.
 const legacyExtension=Array.isArray(l.ext)?l.ext:[];
 const hasLegacyExtension=legacyExtension.length>=4&&legacyExtension.every(item=>{
  if(Array.isArray(item))return item.length>=3&&item.slice(0,3).every(value=>String(value??"").trim());
  return !!item&&[item.hanzi||item.h,item.pinyin||item.p,item.meaning||item.m].every(value=>String(value??"").trim());
 });
 if(!hasStructuredExtension&&!hasLegacyExtension)missing.push("Extension ต้องมีบทสนทนาแบบใหม่ 2 ชุด หรือมีตัวอย่างรูปแบบเดิมอย่างน้อย 4 รายการ");
 if(testCount<1)missing.push("แบบทดสอบอย่างน้อย 1 ข้อ");
 return missing;
}
async function save(action){
 if(busy)return;
 const publicationAction=["published","unpublish"].includes(action);
 if(publicationAction&&profile?.role!=="admin"){
  feedback("เฉพาะ Admin เท่านั้นที่เปลี่ยนสถานะเผยแพร่บทเรียนได้","error");
  return;
 }
 const row=current();if(!row)return;
 const lessonNumber=Number(row.lesson_number);
 const isLockedCoreLesson=row.is_locked===true||["lesson-01","lesson-02","lesson-03","lesson-04"].includes(row.id)||(lessonNumber>=1&&lessonNumber<=4);
 busy=true;
 const buttons=root.querySelectorAll(".ca-button");buttons.forEach(x=>x.disabled=true);
 try{
  let data,error;
  if(publicationAction&&isLockedCoreLesson){
   // For protected chapters, Admin changes only the publication status.
   // Do not round-trip or rewrite the locked lesson content.
   if(action==="published"){
    const missing=validateToPublish(row);
    if(missing.length)throw new Error("ยังเผยแพร่ไม่ได้ กรุณาบันทึก/เติมข้อมูลที่ขาดในเนื้อหาต้นฉบับก่อน: "+missing.join(" · "));
   }
   const result=await supabase.from("course_lessons")
    .update({status:action==="published"?"published":"draft",updated_by:user.id})
    .eq("id",row.id).select("*").single();
   data=result.data;error=result.error;
  }else{
   const titleZh=val("#caTitleZh").trim(),titleTh=val("#caTitleTh").trim();
   const content=collectContent(row);
   const payload={
    id:row.id,
    lesson_number:Number(row.lesson_number),
    title_zh:titleZh,
    title_th:titleTh,
    title_en:val("#caTitleEn").trim()||null,
    subtitle_pinyin:val("#caPinyin").trim()||null,
    description:val("#caDescription").trim(),
    unit_number:Number(val("#caUnit")),
    unit_title:UNIT_TITLES[Number(val("#caUnit"))]||row.unit_title,
    lesson_date:val("#caDate")||null,
    video_id:val("#caVideo").trim()||null,
    content,
    status:action==="draft"||action==="unpublish"?"draft":action==="published"?"published":row.status,
    updated_by:user.id
   };
   if(action==="published"){
    const missing=validateToPublish(payload);
    if(missing.length)throw new Error("ยังเผยแพร่ไม่ได้ กรุณาเติม: "+missing.join(" · "));
   }
   const result=await supabase.from("course_lessons").upsert(payload,{onConflict:"id"}).select("*").single();
   data=result.data;error=result.error;
  }
  if(error)throw error;
  const index=rows.findIndex(x=>x.id===data.id);if(index>=0)rows[index]=data;else rows.push(data);
  rows.sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number));
  feedback(action==="published"?"เผยแพร่บทเรียนสำเร็จ นักเรียนสามารถเข้าเรียนได้แล้ว":action==="unpublish"?"ปิดการเผยแพร่แล้ว นักเรียนจะไม่เห็นบทเรียนนี้":"บันทึกการแก้ไขแล้ว","success");
  if(window.BirdCourseStore)await window.BirdCourseStore.reload();
  if(typeof onSaved==="function")await onSaved();
  render();
 }catch(error){
  feedback(error.message||"บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูล","error");
  buttons.forEach(x=>x.disabled=false);
 }finally{busy=false;}
}
async function mount(target,client,signedUser,signedProfile,callback){
 root=target;supabase=client;user=signedUser;profile=signedProfile;onSaved=callback;
 if(!["teacher","admin"].includes(profile?.role)){root.innerHTML='<div class="ca-denied">หน้านี้สำหรับครูและผู้ดูแลระบบเท่านั้น</div>';return;}
 root.innerHTML='<div class="loading">กำลังโหลดหลักสูตรจากฐานข้อมูลกลาง…</div>';
 try{
  if(window.BirdCourseStore)await window.BirdCourseStore.reload();
  const {data,error}=await supabase.from("course_lessons").select("*").order("lesson_number",{ascending:true});
  if(error)throw error;
  rows=data||[];
  if(!rows.some(x=>x.id===selectedId))selectedId=rows[0]?.id||"lesson-01";
  render();
 }catch(error){root.innerHTML='<div class="ca-denied">โหลดบทเรียนไม่สำเร็จ: '+esc(error.message||String(error))+'</div>';}
}
window.BirdCourseAdmin={mount};
})();