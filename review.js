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
function tabs(){
 const total=deck().words.length,review=countState("review"),known=countState("known");
 return '<div class="review-tabs">'+
 '<button type="button" class="review-filter '+(filter==="all"?"active":"")+'" data-review-filter="all">ทั้งหมด ('+total+')</button>'+
 '<button type="button" class="review-filter '+(filter==="review"?"active":"")+'" data-review-filter="review">ต้องทบทวน ('+review+')</button>'+
 '<button type="button" class="review-filter '+(filter==="known"?"active":"")+'" data-review-filter="known">จำได้แล้ว ('+known+')</button>'+
 '<button type="button" class="review-random" data-review-random>⚒ สุ่มคำศัพท์</button></div>';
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
 root.innerHTML='<section class="review-head-panel"><div><h1>แฟลชการ์ดคำศัพท์ — '+esc(deck().label)+'</h1><p>ฝึกนึกคำศัพท์ก่อนเปิดดูคำตอบ แล้วเลือกว่าจำได้หรือยังต้องทบทวน</p></div>'+
 '<div class="review-head-controls"><label for="reviewLessonSelect">เลือกบทเรียน</label><select id="reviewLessonSelect">'+availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===lessonId?"selected":"")+'>'+esc('บทที่ '+(x.number||'')+' · '+(x.title||''))+'</option>').join("")+'</select></div></section>'+
 '<section class="review-filter-panel">'+tabs()+'</section>'+
 '<div class="review-summary"><span>คำศัพท์ที่แสดง <b>'+words.length+'</b> / '+total+' คำ</span><span>จำได้แล้ว <b class="known-count">'+known+'</b> · ต้องทบทวน <b class="review-count">'+review+'</b></span></div>'+
 '<section class="review-progress-panel"><div class="review-progress-main"><div class="review-progress-head"><span>สรุปผลการจดจำคำศัพท์</span><strong>'+knownPercent+'% จำได้</strong></div><div class="review-progress-track review-progress-stacked" role="img" aria-label="จำได้แล้ว '+known+' คำ '+knownPercent+' เปอร์เซ็นต์, ต้องทบทวน '+review+' คำ '+reviewPercent+' เปอร์เซ็นต์, ยังไม่ประเมิน '+remaining+' คำ '+remainingPercent+' เปอร์เซ็นต์"><span class="segment-known" style="width:'+knownPercent+'%"></span><span class="segment-review" style="width:'+reviewPercent+'%"></span><span class="segment-unassessed" style="width:'+remainingPercent+'%"></span></div><div class="review-progress-meta"><span>ประเมินแล้ว <b>'+assessed+' / '+total+'</b> คำ ('+coveragePercent+'%)</span><span>ทั้งหมด <b>'+total+'</b> คำ = 100%</span></div></div><div class="review-progress-stats review-status-stats"><div class="status-known"><small>✓ จำได้แล้ว</small><b>'+known+' คำ · '+knownPercent+'%</b></div><div class="status-review"><small>↻ ต้องทบทวน</small><b>'+review+' คำ · '+reviewPercent+'%</b></div><div class="status-unassessed"><small>○ ยังไม่ประเมิน</small><b>'+remaining+' คำ · '+remainingPercent+'%</b></div></div></section>'+
 '<section class="review-flashcard-area">'+(current?'<div class="flashcard-counter">บัตรที่ '+(cardIndex+1)+' / '+words.length+'</div><button type="button" class="flashcard '+(answerRevealed?'is-revealed':'')+'" data-flashcard-flip aria-label="เปิดดูคำตอบ"><span class="flashcard-label">'+(answerRevealed?'คำตอบ':'ลองนึกคำอ่านและความหมาย')+'</span><strong class="flashcard-hanzi" lang="zh">'+esc(current.h)+'</strong>'+(answerRevealed?'<span class="flashcard-pinyin">'+esc(current.p)+'</span><span class="flashcard-meaning">'+esc(current.m)+'</span>':'<span class="flashcard-hint">แตะบัตรเพื่อเปิดดูคำตอบ</span>')+'</button><div class="flashcard-actions">'+(answerRevealed?'<button type="button" class="flashcard-again" data-flash-action="review">↻ ยังจำไม่ได้</button><button type="button" class="flashcard-known" data-flash-action="known">✓ จำได้แล้ว</button>':'<button type="button" class="flashcard-reveal" data-flashcard-flip>เปิดดูคำตอบ</button>')+'</div><div class="flashcard-navigation"><button type="button" data-flash-nav="prev" '+(cardIndex===0?'disabled':'')+'>← ก่อนหน้า</button><button type="button" data-flash-nav="next" '+(cardIndex>=words.length-1?'disabled':'')+'>ถัดไป →</button></div>':'<div class="review-empty">ไม่มีคำศัพท์ในหมวดนี้<br><small>ลองเลือก “ทั้งหมด” หรือ “ต้องทบทวน”</small></div>')+'</section>'+
 '<div class="review-message" data-review-message aria-live="polite">'+(randomOrder?"สุ่มลำดับคำศัพท์แล้ว":"สถานะจะถูกบันทึกอัตโนมัติเมื่อกด “จำได้” หรือ “ยังจำไม่ได้”")+'</div>'+
 '<div class="review-footnote">บันทึกสถานะทบทวนในฐานข้อมูลกลางตามบัญชีผู้เรียนและบทเรียน</div>';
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
 filter="all";order=[];randomOrder=false;cardIndex=0;answerRevealed=false;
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