/* BIRD CHINESE CLASS AI THAILAND — Per-lesson vocabulary review */
(function(){
"use strict";
const DECKS={
 "lesson-01":{
  label:"บทที่ 1: 你好",
  words:[
   {h:"你好",p:"nǐ hǎo",m:"สวัสดี"},{h:"你",p:"nǐ",m:"คุณ (เอกพจน์)"},{h:"好",p:"hǎo",m:"ดี / สบายดี"},{h:"吗",p:"ma",m:"คำช่วยท้ายคำถาม"},
   {h:"我",p:"wǒ",m:"ฉัน"},{h:"很",p:"hěn",m:"มาก"},{h:"也",p:"yě",m:"ก็ / ด้วย"},{h:"你们",p:"nǐmen",m:"พวกคุณ"},
   {h:"她",p:"tā",m:"เธอ"},{h:"他",p:"tā",m:"เขา"},{h:"他们",p:"tāmen",m:"พวกเขา"},{h:"我们",p:"wǒmen",m:"พวกเรา"},
   {h:"都",p:"dōu",m:"ทั้งหมด / ล้วน"},{h:"来",p:"lái",m:"มา"},{h:"爸爸",p:"bàba",m:"พ่อ"},{h:"妈妈",p:"māma",m:"แม่"},
   {h:"大卫",p:"Dàwèi",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"},{h:"玛丽",p:"Mǎlì",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"},{h:"王兰",p:"Wáng Lán",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"},{h:"刘京",p:"Liú Jīng",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"}
  ]
 },
 "lesson-02":{
  label:"บทที่ 2: 你身体好吗？",
  words:[
   {h:"早",p:"zǎo",m:"เช้า / อรุณสวัสดิ์"},{h:"身体",p:"shēntǐ",m:"ร่างกาย / สุขภาพ"},{h:"谢谢",p:"xièxie",m:"ขอบคุณ"},{h:"再见",p:"zàijiàn",m:"ลาก่อน"},
   {h:"老师",p:"lǎoshī",m:"คุณครู"},{h:"您",p:"nín",m:"ท่าน / คุณ (รูปสุภาพ)"},{h:"一",p:"yī",m:"หนึ่ง"},{h:"二",p:"èr",m:"สอง"},
   {h:"三",p:"sān",m:"สาม"},{h:"四",p:"sì",m:"สี่"},{h:"五",p:"wǔ",m:"ห้า"},{h:"六",p:"liù",m:"หก"},
   {h:"七",p:"qī",m:"เจ็ด"},{h:"八",p:"bā",m:"แปด"},{h:"九",p:"jiǔ",m:"เก้า"},{h:"十",p:"shí",m:"สิบ"},
   {h:"号（日）",p:"hào (rì)",m:"วันที่ / หมายเลข"},{h:"今天",p:"jīntiān",m:"วันนี้"},
   {h:"李",p:"Lǐ",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"},{h:"王",p:"Wáng",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"},{h:"张",p:"Zhāng",m:"ชื่อบุคคลในบทสนทนา",kind:"ชื่อเฉพาะ"}
  ]
 }
};
let root=null,userId="",lessonId="lesson-01",filter="all",randomOrder=false,order=[],remoteStatuses=null,availableLessons=[],cardIndex=0,answerRevealed=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function deck(){const source=window.BirdCourseStore?.moduleData(lessonId,"review");if(source&&Array.isArray(source.words))return source;return DECKS[lessonId]||{label:"บทเรียน",words:[]};}
const storageKey=()=>"bird-vocabulary-review-v1-"+userId;
function readAll(){try{const x=JSON.parse(localStorage.getItem(storageKey())||"{}");return x&&typeof x==="object"?x:{}}catch{return {}}}
function statuses(){return {...(readAll()[lessonId]||{}),...(remoteStatuses?.[lessonId]||{})}}
async function saveStatus(word,state){
 const all=readAll();if(!all[lessonId])all[lessonId]={};
 all[lessonId][word]=state;
 try{localStorage.setItem(storageKey(),JSON.stringify(all));}catch(e){showMessage("บันทึกสำรองในอุปกรณ์ไม่สำเร็จ");return false;}
 if(remoteStatuses){
  if(!remoteStatuses[lessonId])remoteStatuses[lessonId]={};
  remoteStatuses[lessonId][word]=state;
 }
 const store=window.BirdActivityStore;
 if(store?.isConfigured()){
  const result=await store.save("vocabulary_review",{lesson_id:lessonId,activity_key:"word:"+word,activity_name:word,category:"vocabulary",word,status:state,occurred_at:new Date().toISOString(),details:{word,status:state}});
  if(!result.ok){
   return "pending";
  }
  window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record:result.data}}));
  return "synced";
 }
 return "local";
}
function showMessage(s){const n=root?.querySelector("[data-review-message]");if(n)n.textContent=s}
function countState(state){const current=statuses();return deck().words.filter(word=>current[word.h]===state).length}
function randomize(){
 order=shuffle(deck().words.map((_,i)=>i));randomOrder=true;filter="all";cardIndex=0;answerRevealed=false;render();
}
function shuffle(a){const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x}
function visibleWords(){
 const words=deck().words,st=statuses();
 const indices=order.length===words.length?order:words.map((_,i)=>i);
 return indices.map(i=>words[i]).filter(w=>filter==="all"||st[w.h]===filter);
}
// ---- Page artwork (decorative only) ----
const icon=body=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
const ICONS={
 all:icon('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
 review:icon('<path d="M20 11a8 8 0 0 0-14.5-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 4L20 15M20 20v-5h-5"/>'),
 known:icon('<path d="M6 12.5l4 4 8-9"/>'),
 random:icon('<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
 none:icon('<path d="M12 7v6M12 17h.01"/>'),
 book:icon('<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-13c-3.5 0-6.5.5-8.5 2zM12 6.5v13"/>')
};
const BOOKS_ART='<svg class="rv-books" viewBox="0 0 110 84" aria-hidden="true"><path d="M8 58l66-10 28 10v14l-66 10L8 72z" fill="#c9693a"/><path d="M36 70l66-11v10l-66 11z" fill="#fff3df"/><path d="M8 58l66-10 28 10-66 12z" fill="#e88a56"/><path d="M12 30l62-12 28 10v16L40 57 12 46z" fill="#1f6a4c"/><path d="M40 43l62-13v11L40 54z" fill="#fff8e8"/><path d="M12 30l62-12 28 11-62 13z" fill="#3f9d72"/><path d="M34 30l32-6 10 4-32 7z" fill="#8fd0ab"/></svg>';
const DESK_ART='<svg class="rv-desk" viewBox="0 0 330 110" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><ellipse cx="165" cy="103" rx="160" ry="11" fill="#d5e7d9"/><g fill="#7fb594"><path d="M52 66Q26 60 24 34q26 4 28 32zM54 66q-6-32 12-50 16 24-12 50zM56 66q6-26 32-28-4 26-32 28z"/></g><path d="M36 64h36l-5 34H41z" fill="#f4efe2"/><path d="M34 62h40v8H34z" fill="#e4dcc8"/><g transform="rotate(-4 170 60)"><rect x="112" y="24" width="116" height="70" rx="9" fill="#d99a55"/><rect x="118" y="29" width="104" height="58" rx="6" fill="#fff6e3"/><text x="170" y="71" text-anchor="middle" font-size="37" font-weight="800" fill="#6a3b1c" font-family="Noto Sans SC,Microsoft YaHei,sans-serif">你好</text></g><g stroke-width="6" stroke-linecap="round"><path d="M262 56l-6-34" stroke="#3f9d72"/><path d="M272 56V14" stroke="#e58a3a"/><path d="M282 56l5-36" stroke="#4a90d9"/></g><path d="M250 48h44l-4 50h-36z" fill="#e6b56c"/><path d="M250 48h44l-1 9h-42z" fill="#cf9749"/></svg>';
function ringHtml(percent){
 return '<div class="rv-ring" aria-hidden="true"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#dfe9e2" stroke-width="12"/>'+(percent>0?'<circle class="rv-arc" cx="60" cy="60" r="50" fill="none" stroke="#7a55c7" stroke-width="12" pathLength="100" stroke-linecap="'+(percent>=100?'butt':'round')+'" stroke-dasharray="'+percent+' 200" transform="rotate(-90 60 60)"/>':'')+'</svg><div>'+ICONS.book+'<strong>'+percent+'%</strong><small>จำได้</small></div></div>';
}
// The ring and bar draw when first seen, then move on from the last result when a word is marked.
// Turning a card redraws the page but leaves them still.
let shown=null;
function drawSummary(known,review){
 const from=shown&&shown.lessonId===lessonId?shown:{known:0,review:0};
 const next={lessonId,known,review};
 if((from.known===known&&from.review===review)||!window.IntersectionObserver||window.matchMedia("(prefers-reduced-motion:reduce)").matches){shown=next;return;}
 const panel=root.querySelector(".review-progress-panel");
 panel.style.setProperty("--known-from",from.known);
 panel.style.setProperty("--review-from",from.review);
 panel.classList.add("is-drawing","is-waiting");
 if(!from.known&&!from.review)panel.classList.add("is-first");
 const observer=new IntersectionObserver(entries=>{
  if(!entries.some(entry=>entry.isIntersecting))return;
  observer.disconnect();panel.classList.remove("is-waiting");
  if(panel.isConnected)shown=next;
 },{threshold:.4});
 observer.observe(panel.querySelector(".rv-ring"));
}
function statCard(kind,iconHtml,label,count,percent){
 return '<div class="status-'+kind+'"><i>'+iconHtml+'</i><div><small>'+label+'</small><b>'+count+' <span>คำ</span></b><em>'+percent+'%</em></div></div>';
}
function tabs(){
 const total=deck().words.length,review=countState("review"),known=countState("known");
 return '<div class="review-tabs">'+
 '<button type="button" class="review-filter '+(filter==="all"?"active":"")+'" data-review-filter="all" aria-pressed="'+(filter==="all")+'">'+ICONS.all+'ทั้งหมด ('+total+')</button>'+
 '<button type="button" class="review-filter '+(filter==="review"?"active":"")+'" data-review-filter="review" aria-pressed="'+(filter==="review")+'">'+ICONS.review+'ต้องทบทวน ('+review+')</button>'+
 '<button type="button" class="review-filter '+(filter==="known"?"active":"")+'" data-review-filter="known" aria-pressed="'+(filter==="known")+'">'+ICONS.known+'จำได้แล้ว ('+known+')</button>'+
 '<button type="button" class="review-random" data-review-random>'+ICONS.random+'สุ่มคำศัพท์</button></div>';
}
function cardHtml(word,index){
 const state=statuses()[word.h];
 return '<article class="review-word-card '+(state==="known"?"is-known":state==="review"?"needs-review":"")+'">'+
 '<div class="review-word-top"><span class="review-index">'+esc(word.kind||("คำศัพท์ "+String(index+1).padStart(2,"0")))+'</span>'+
 '<button class="review-sound" type="button" data-say="'+esc(word.h)+'" data-pinyin="'+esc(word.p)+'" aria-label="ฟังเสียง '+esc(word.h)+'" title="ฟังเสียง">🔊</button></div>'+
 '<div class="review-hanzi" lang="zh">'+esc(word.h)+'</div>'+
 '<div class="review-pinyin">'+esc(word.p)+'</div>'+
 '<div class="review-meaning">'+esc(word.m)+'</div>'+
 '<div class="review-card-state">'+(state==="known"?'✓ จำได้แล้ว':state==="review"?'↻ ต้องทบทวน':'ยังไม่ได้ประเมิน')+'</div>'+
 '<div class="review-card-actions"><button type="button" class="review-known '+(state==="known"?"selected":"")+'" data-review-action="known" data-word="'+esc(word.h)+'">✓ จำได้</button><button type="button" class="review-again '+(state==="review"?"selected":"")+'" data-review-action="review" data-word="'+esc(word.h)+'">↻ ยังจำไม่ได้</button></div>'+
 '</article>';
}
function render(){
 if(!root)return;
 const words=visibleWords(),total=deck().words.length,known=countState("known"),review=countState("review");
 cardIndex=Math.max(0,Math.min(cardIndex,Math.max(0,words.length-1)));
 const current=words[cardIndex]||null;
 const assessed=known+review,remaining=Math.max(0,total-assessed);
 const pct=n=>total>0?Math.round(n/total*100):0;
 const knownPercent=pct(known),reviewPercent=pct(review),remainingPercent=pct(remaining);
 const coveragePercent=pct(assessed);
 if(!availableLessons.length){root.innerHTML='<div class="review-empty">ยังไม่มีบทเรียนที่เผยแพร่สำหรับทบทวนคำศัพท์</div>';return;}
 root.innerHTML='<section class="review-head-panel">'+BOOKS_ART+'<div class="rv-title"><h1>ทบทวนคำศัพท์ — <span lang="zh">'+esc(deck().label)+'</span></h1><p>ฝึกนึกคำศัพท์ก่อนเปิดดูคำตอบ แล้วเลือกว่าจำได้หรือยังต้องทบทวน</p></div>'+DESK_ART+
 '<div class="review-head-controls"><label for="reviewLessonSelect">เลือกบทเรียน</label><select id="reviewLessonSelect">'+availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===lessonId?"selected":"")+'>'+esc('บทที่ '+(x.number||'')+' · '+(x.title||''))+'</option>').join("")+'</select></div></section>'+
 '<section class="review-filter-panel">'+tabs()+'</section>'+
 '<section class="review-progress-panel">'+ringHtml(knownPercent)+'<div class="review-progress-main"><h2>สรุปผลการทบทวนคำศัพท์</h2><p>ประเมินแล้ว <b>'+assessed+' / '+total+'</b> คำ ('+coveragePercent+'%)</p><div class="review-progress-track review-progress-stacked" role="img" aria-label="จำได้แล้ว '+known+' คำ '+knownPercent+' เปอร์เซ็นต์, ต้องทบทวน '+review+' คำ '+reviewPercent+' เปอร์เซ็นต์, ยังไม่ประเมิน '+remaining+' คำ '+remainingPercent+' เปอร์เซ็นต์"><span class="segment-known" style="width:'+knownPercent+'%"></span><span class="segment-review" style="width:'+reviewPercent+'%"></span><span class="segment-unassessed" style="width:'+remainingPercent+'%"></span></div></div>'+
 '<div class="review-progress-stats review-status-stats">'+statCard("known",ICONS.known,"จำได้แล้ว",known,knownPercent)+statCard("review",ICONS.review,"ต้องทบทวน",review,reviewPercent)+statCard("unassessed",ICONS.none,"ยังไม่ประเมิน",remaining,remainingPercent)+'</div></section>'+
 '<section class="review-flashcard-area">'+(current?'<div class="flashcard-counter">บัตรที่ '+(cardIndex+1)+' / '+words.length+'</div><button type="button" class="flashcard '+(answerRevealed?'is-revealed':'')+'" data-flashcard-flip aria-label="เปิดดูคำตอบ"><span class="flashcard-label">'+(answerRevealed?'คำตอบ':'ลองนึกคำอ่านและความหมาย')+'</span><strong class="flashcard-hanzi" lang="zh">'+esc(current.h)+'</strong>'+(answerRevealed?'<span class="flashcard-pinyin">'+esc(current.p)+'</span><span class="flashcard-meaning">'+esc(current.m)+'</span>':'<span class="flashcard-hint">แตะบัตรเพื่อเปิดดูคำตอบ</span>')+'</button><div class="flashcard-actions">'+(answerRevealed?'<button type="button" class="flashcard-again" data-flash-action="review">↻ ยังจำไม่ได้</button><button type="button" class="flashcard-known" data-flash-action="known">✓ จำได้แล้ว</button>':'<button type="button" class="flashcard-reveal" data-flashcard-flip>เปิดดูคำตอบ</button>')+'</div><div class="flashcard-navigation"><button type="button" data-flash-nav="prev" '+(cardIndex===0?'disabled':'')+'>← ก่อนหน้า</button><button type="button" data-flash-nav="next" '+(cardIndex>=words.length-1?'disabled':'')+'>ถัดไป →</button></div>':'<div class="review-empty">ไม่มีคำศัพท์ในหมวดนี้<br><small>ลองเลือก “ทั้งหมด” หรือ “ต้องทบทวน”</small></div>')+'</section>'+
 '<div class="review-message" data-review-message aria-live="polite">'+(randomOrder?"สุ่มลำดับคำศัพท์แล้ว":"สถานะจะถูกบันทึกอัตโนมัติเมื่อกด “จำได้” หรือ “ยังจำไม่ได้”")+'</div>'+
 '<div class="review-footnote">บันทึกสถานะทบทวนในฐานข้อมูลกลางตามบัญชีผู้เรียนและบทเรียน</div>';
 drawSummary(knownPercent,reviewPercent);
 root.querySelector("#reviewLessonSelect").addEventListener("change",e=>{
  lessonId=e.target.value;filter="all";order=[];randomOrder=false;render();
 });
 root.querySelectorAll("[data-review-filter]").forEach(b=>b.addEventListener("click",()=>{
  filter=b.dataset.reviewFilter;cardIndex=0;answerRevealed=false;render();
 }));
 root.querySelector("[data-review-random]").addEventListener("click",randomize);
 root.querySelectorAll("[data-flashcard-flip]").forEach(b=>b.addEventListener("click",()=>{answerRevealed=!answerRevealed;render();}));
 root.querySelectorAll("[data-flash-nav]").forEach(b=>b.addEventListener("click",()=>{cardIndex=Math.max(0,Math.min(words.length-1,cardIndex+(b.dataset.flashNav==="next"?1:-1)));answerRevealed=false;render();}));
 root.querySelectorAll("[data-flash-action]").forEach(b=>b.addEventListener("click",async()=>{
  const state=b.dataset.flashAction,word=current?.h;if(!word)return;
  const result=await saveStatus(word,state);
  if(result){const oldIndex=cardIndex;const nextWords=visibleWords();cardIndex=state==="review"?Math.min(oldIndex+1,Math.max(0,nextWords.length-1)):Math.min(oldIndex,Math.max(0,nextWords.length-1));answerRevealed=false;render();showMessage(result==="synced"?"บันทึกผลแล้ว · "+(state==="known"?"จำได้แล้ว":"ส่งกลับไปทบทวนซ้ำ"):result==="pending"?"บันทึกสำรองแล้ว · รอซิงค์ฐานข้อมูล":"บันทึกในอุปกรณ์แล้ว");}
 }));
 root.querySelectorAll("[data-review-action]").forEach(b=>b.addEventListener("click",async()=>{
  const result=await saveStatus(b.dataset.word,b.dataset.reviewAction);
  if(result){
   render();
   showMessage(result==="synced"?"บันทึกลงฐานข้อมูลกลางแล้ว: "+(b.dataset.reviewAction==="known"?"จำได้":"ต้องทบทวน"):result==="pending"?"เก็บสำรองในอุปกรณ์แล้ว · รอซิงค์ฐานข้อมูล":"บันทึกในอุปกรณ์แล้ว · ยังไม่ได้เชื่อมฐานข้อมูลกลาง");
  }
 }));
}
async function mount(target,_lessons,uid){
 root=target;userId=String(uid||"");availableLessons=(Array.isArray(_lessons)?_lessons:[]).filter(x=>x&&x.status==="published");remoteStatuses=null;
 if(window.BirdCourseDefaultLessonId&&availableLessons.some(x=>x.id===window.BirdCourseDefaultLessonId))lessonId=window.BirdCourseDefaultLessonId;
 window.BirdCourseDefaultLessonId="";
 if(!availableLessons.some(x=>x.id===lessonId))lessonId=availableLessons[0]?.id||"";
 filter="all";order=[];randomOrder=false;cardIndex=0;answerRevealed=false;shown=null;
 try{
  if(window.BirdActivityStore?.isConfigured()){
   const rows=await window.BirdActivityStore.list("vocabulary_review");
   remoteStatuses={};
   rows.forEach(row=>{
    if(!remoteStatuses[row.lesson_id])remoteStatuses[row.lesson_id]={};
    remoteStatuses[row.lesson_id][row.word]=row.status;
   });
  }
 }catch(error){showMessage("อ่านสถานะคำศัพท์จากฐานข้อมูลไม่ได้: "+(error.message||String(error)));}
 render();
}
window.BirdReview={mount};
})();