/* BIRD CHINESE CLASS AI THAILAND — Speaking, microphone recording and recognition-based feedback */
(function(){
"use strict";
const LESSONS={
 "lesson-01":{
  label:"บทที่ 1 · 你好",
  phrases:[
   {h:"你好！",p:"Nǐ hǎo!",m:"สวัสดี",n:"ประโยค 001"},
   {h:"你好吗？",p:"Nǐ hǎo ma?",m:"คุณสบายดีไหม",n:"ประโยค 002"},
   {h:"（我）很好。",p:"(Wǒ) hěn hǎo.",m:"(ฉัน) สบายดีมาก",n:"ประโยค 003"},
   {h:"我也很好。",p:"Wǒ yě hěn hǎo.",m:"ฉันก็สบายดีเหมือนกัน",n:"ประโยค 004"}
  ]
 },
 "lesson-02":{
  label:"บทที่ 2 · 你身体好吗？",
  phrases:[
   {h:"你早！",p:"Nǐ zǎo!",m:"อรุณสวัสดิ์ / สวัสดีตอนเช้า",n:"ประโยค 005"},
   {h:"你身体好吗？",p:"Nǐ shēntǐ hǎo ma?",m:"คุณสบายดีไหม",n:"ประโยค 006"},
   {h:"谢谢！",p:"Xièxie!",m:"ขอบคุณ",n:"ประโยค 007"},
   {h:"再见！",p:"Zàijiàn!",m:"ลาก่อน",n:"ประโยค 008"}
  ]
 }
};
let root=null,userId="",lessonId="lesson-01",phraseIndex=0,remoteHistory=null,availableLessons=[];
let assessmentOnly=false,onAssessmentBack=null;
let stream=null,recorder=null,chunks=[],recognition=null;
let remoteListeningHistory=null,remoteListeningGames=[],remoteListeningTests=[],historyLoadToken=0;
let listeningQuiz=null;
let speakingTest={active:false,done:false,awaitingNext:false,lessonId:"",scores:[],resultScore:null,saved:false,saving:false,saveError:"",summaryId:""};
let isRecording=false,starting=false,processing=false,finalizing=false,recognitionDone=true,recorderDone=true,recognitionError="";
let recognizedText="",audioUrl="",audioBlob=null,lastScore=null;
let currentAttemptId=0;
const speakingActionRoots=new WeakSet();

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lesson=()=>window.BirdCourseStore?.moduleData(lessonId,"speaking")||LESSONS[lessonId]||LESSONS["lesson-01"];
const phrase=()=>lesson().phrases[phraseIndex]||lesson().phrases[0];
const historyKey=()=>"bird-speaking-history-v1-"+userId;
function history(){if(Array.isArray(remoteHistory))return remoteHistory;try{const x=JSON.parse(localStorage.getItem(historyKey())||"[]");return Array.isArray(x)?x:[]}catch{return []}}
function sayStatus(message,type="info"){
 const n=root?.querySelector("[data-speaking-status]");
 if(n){n.textContent=message;n.className="speaking-status "+type;}
}
function isAndroidSpeechRecognition(){
 return /Android/i.test(String(navigator.userAgent||""));
}
function speakTarget(){
 const current=phrase();
 playMandarinItem(current,root?.querySelector('[data-speaking-action="example"]'),{
  rate:0.9,
  onStart:()=>{recordListeningPlay();},
  onStatus:(msg,type)=>sayStatus(msg,type)
 });
}
function normalizeChinese(s){return String(s||"").normalize("NFC").replace(/[\s\u3000，。！？、；：,.!?;:'"“”‘’（）()【】\[\]…·—-]/g,"");}
function pinyinForAudioItem(item){
 const direct=String(item?.p||item?.pinyin||"").trim();
 if(direct)return direct;
 const target=normalizeChinese(item?.h||item?.audio||"");
 if(!target)return "";
 const gameModule=window.BirdCourseStore?.moduleData(lessonId,"game");
 const sources=[
  ...(Array.isArray(lesson()?.phrases)?lesson().phrases:[]),
  ...(Array.isArray(lesson()?.sentences)?lesson().sentences:[]),
  ...(Array.isArray(gameModule?.sentences)?gameModule.sentences:[]),
  ...(Array.isArray(gameModule?.vocab)?gameModule.vocab:[])
 ];
 const match=sources.find(candidate=>normalizeChinese(candidate?.h||"")===target);
 return String(match?.p||match?.pinyin||"").trim();
}
function playMandarinItem(item,button,callbacks={}){
 const hanzi=String(item?.h||item?.audio||"").trim();
 const pinyin=pinyinForAudioItem(item);
 const mobilePlayer=window.BirdMobilePinyinAudio;
 const userAgent=String(window.navigator?.userAgent||"");
 const isMobile=/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)||
  Boolean(mobilePlayer?.isMobileAudioDevice?.())||
  Boolean(window.BirdChineseAudio?.isMobileAudioDevice?.());
 const onStart=typeof callbacks.onStart==="function"?callbacks.onStart:()=>{};
 const onStatus=typeof callbacks.onStatus==="function"?callbacks.onStatus:sayStatus;
 const rate=Number.isFinite(Number(callbacks.rate))?Number(callbacks.rate):0.9;

 // Never fall back to SpeechSynthesis on a phone. The listening quiz must use
 // the exact Pinyin recording even when Android has no Mandarin system voice.
 if(isMobile){
  if(!pinyin){
   onStatus("ข้อมูลพินอินของเสียงข้อนี้ไม่ครบ จึงยังเล่นเสียงสำรองไม่ได้","error");
   return false;
  }
  const player=mobilePlayer||window.BirdPinyinAudio;
  if(typeof player?.playPinyinFallback!=="function"){
   onStatus("เครื่องเล่นเสียงบันทึกของมือถือยังโหลดไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ","error");
   return false;
  }
  onStatus("กำลังโหลดไฟล์เสียง Mandarin ตามพินอิน","info");
  try{
   const playback=player.playPinyinFallback(pinyin,button,{hanzi,rate});
   Promise.resolve(playback).then(ok=>{
    if(ok){
     onStart();
     onStatus("เริ่มเล่นเสียง Mandarin จากไฟล์บันทึกแล้ว","success");
    }else{
     onStatus("ไฟล์เสียง Mandarin เล่นไม่ได้ โปรดตรวจสอบอินเทอร์เน็ตและการโหลดไฟล์เสียง","error");
    }
   }).catch(()=>{
    onStatus("โหลดไฟล์เสียง Mandarin ไม่สำเร็จ โปรดตรวจสอบอินเทอร์เน็ตแล้วลองใหม่","error");
   });
   return true;
  }catch(error){
   onStatus("เริ่มเครื่องเล่นเสียง Mandarin ไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ","error");
   return false;
  }
 }

 // Desktop keeps its existing native Mandarin TTS preference and fallback.
 if(window.BirdChineseAudio?.speak){
  return window.BirdChineseAudio.speak(hanzi,button,{rate,hanzi,pinyin,onStart,onStatus});
 }
 onStatus("ระบบเสียง Mandarin ยังไม่พร้อม กรุณาโหลดหน้าใหม่","error");
 return false;
}
function editDistance(a,b){
 const x=[...a],y=[...b];let prev=Array.from({length:y.length+1},(_,i)=>i);
 for(let i=1;i<=x.length;i++){
  const curr=[i];
  for(let j=1;j<=y.length;j++)curr[j]=Math.min(curr[j-1]+1,prev[j]+1,prev[j-1]+(x[i-1]===y[j-1]?0:1));
  prev=curr;
 }
 return prev[y.length];
}
function calculateScore(target,spoken){
 const a=normalizeChinese(target),b=normalizeChinese(spoken);
 if(!a.length||!b.length)return null;
 const distance=editDistance(a,b);
 return Math.max(0,Math.round((1-distance/Math.max(a.length,b.length))*100));
}
async function saveScore(){
 if(!recognizedText.trim()){
  lastScore=null;render();
  sayStatus(recognitionError||"ยังไม่พบข้อความเสียงที่รู้จำได้ จึงยังคำนวณคะแนนไม่ได้","warning");
  return;
 }
 const scoredIndex=phraseIndex;
 const scoredPhrase=phrase();
 const recognized=recognizedText;
 const score=calculateScore(scoredPhrase.h,recognized);
 if(score===null){
  lastScore=null;render();sayStatus("ระบบยังคำนวณคะแนนไม่ได้ กรุณาพูดใหม่อีกครั้ง","warning");return;
 }
 lastScore=score;
 let testEntry=null;
 if(speakingTest.active&&speakingTest.lessonId===lessonId&&!speakingTest.awaitingNext){
  testEntry={phrase:scoredPhrase.h,score,saved:false,activityId:"",saveError:""};
  speakingTest.scores.push(testEntry);
  speakingTest.awaitingNext=true;
 }
 const row={
  id:newSpeakingRecordId(),lesson_id:lessonId,phrase:scoredPhrase.h,
  pinyin:scoredPhrase.p,translation:scoredPhrase.m,recognized_text:recognized,
  score,created_at:new Date().toISOString(),method:"browser-speech-recognition",
  note:"ค่าประมาณจากความตรงกันของข้อความที่ระบบรู้จำได้ ไม่ใช่การวิเคราะห์โทนเสียงหรือหน่วยเสียง"
 };
 if(testEntry)testEntry.activityId=row.id;
 const localRows=Array.isArray(remoteHistory)?remoteHistory.slice():history();
 localRows.unshift(row);
 try{localStorage.setItem(historyKey(),JSON.stringify(localRows.slice(0,100)));}
 catch{sayStatus("คำนวณคะแนนแล้ว แต่บันทึกสำรองในอุปกรณ์ไม่สำเร็จ","warning");}
 remoteHistory=localRows;
 render();
 sayStatus("ประเมินข้อ "+(scoredIndex+1)+" สำเร็จ · "+score+"/100 · กำลังบันทึกคะแนน…","info");

 let persisted=false,saveError="";
 const store=window.BirdActivityStore;
 if(store?.isConfigured()){
  let timer;
  try{
   const result=await Promise.race([
    store.save("speaking",row),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("บันทึกคะแนนใช้เวลานานเกินไป")),15000);})
   ]);
   if(result?.ok){
    persisted=true;
    try{
     let listTimer;
     remoteHistory=await Promise.race([
      store.list("speaking",lessonId),
      new Promise((_,reject)=>{listTimer=setTimeout(()=>reject(new Error("โหลดประวัติคะแนนกลับมาช้า")),8000);})
     ]);
     clearTimeout(listTimer);
    }catch{}
   }else saveError=result?.error?.message||"ฐานข้อมูลปฏิเสธการบันทึกคะแนน";
  }catch(error){saveError=error?.message||"บันทึกคะแนนไม่สำเร็จ";}
  finally{clearTimeout(timer);}
 }else saveError="ยังไม่ได้เชื่อมต่อฐานข้อมูลกลาง";
 if(testEntry){testEntry.saved=persisted;testEntry.saveError=saveError;}
 dispatchActivityUpdate(null,"speaking",row);
 if(phraseIndex===scoredIndex&&recognizedText===recognized){
  render();
  sayStatus(persisted
   ?"ประเมินข้อ "+(scoredIndex+1)+" แล้ว · บันทึกคะแนนลงฐานข้อมูลสำเร็จ · "+score+"/100"
   :"ประเมินข้อ "+(scoredIndex+1)+" แล้ว · "+score+"/100 · บันทึกออนไลน์ไม่สำเร็จ: "+saveError+" (คะแนนสำรองอยู่ในอุปกรณ์และจะรวมในผลสอบ)",
   persisted?"success":"warning");
 }
}
function stopStream(){
 if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
}
function stopRecognition(){
 if(recognition){
  try{recognition.stop();}catch{}
 }
}
function finalizeWhenReady(){
 if(!recorderDone||!recognitionDone||finalizing)return;
 finalizing=true;processing=false;
 if(recognizedText.trim()){
  saveScore().catch(error=>{
   render();
   sayStatus("คำนวณคะแนนหรือบันทึกคะแนนไม่สำเร็จ: "+(error?.message||"กรุณาลองอีกครั้ง"),"error");
  });
 }else{
  render();
  sayStatus(recognitionError||"บันทึกเสียงแล้ว แต่ระบบยังถอดข้อความไม่ได้ จึงไม่มีคะแนนอัตโนมัติ","warning");
 }
}
function startAndroidSpeechRecognition(Recognition){
 if(isRecording||starting||processing)return;
 if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";audioBlob=null;}
 chunks=[];recognizedText="";recognitionError="";lastScore=null;
 stream=null;recorder=null;
 recognitionDone=false;recorderDone=true;
 isRecording=true;starting=true;processing=false;finalizing=false;
 const attempt=++currentAttemptId;
 render();sayStatus("กำลังเปิดระบบรู้จำเสียงภาษาจีน…","info");
 try{
  recognition=new Recognition();
  recognition.lang="zh-CN";
  recognition.continuous=false;
  recognition.interimResults=true;
  recognition.maxAlternatives=3;
  recognition.onresult=e=>{
   if(attempt!==currentAttemptId)return;
   let finalText="",interim="";
   for(let i=e.resultIndex;i<e.results.length;i++){
    const item=e.results[i],transcript=String(item?.[0]?.transcript||"");
    if(item.isFinal)finalText+=transcript;
    else interim+=transcript;
   }
   if(finalText)recognizedText+=finalText;
   const live=root?.querySelector("[data-live-transcript]");
   if(live)live.textContent=(recognizedText+(interim?" "+interim:"")).trim()||"กำลังรอฟังเสียง…";
  };
  recognition.onerror=e=>{
   if(attempt!==currentAttemptId)return;
   const error=String(e?.error||"unknown");
   const messages={
    "not-allowed":"ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณาอนุญาตไมโครโฟนให้ Chrome",
    "service-not-allowed":"บริการรู้จำเสียงภาษาจีนถูกปิดใช้งานในเบราว์เซอร์",
    "network":"เชื่อมต่อบริการรู้จำเสียงไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต",
    "audio-capture":"ไม่สามารถเข้าถึงไมโครโฟน กรุณาตรวจสอบไมโครโฟนของโทรศัพท์",
    "language-not-supported":"บริการรู้จำเสียงไม่รองรับภาษาจีนกลางบนอุปกรณ์นี้",
    "no-speech":"ยังไม่ได้ยินเสียงพูด กรุณาพูดภาษาจีนใกล้ไมโครโฟนแล้วลองอีกครั้ง",
    "aborted":"การรู้จำเสียงถูกยุติก่อนเสร็จสิ้น"
   };
   if(error==="aborted"&&!isRecording)return;
   recognitionError=messages[error]||("ระบบรู้จำเสียงขัดข้อง ("+error+")");
   recognitionDone=true;
   isRecording=false;
   processing=true;
  };
  recognition.onend=()=>{
   if(attempt!==currentAttemptId)return;
   recognitionDone=true;
   if(isRecording){
    isRecording=false;
    processing=true;
    render();
    sayStatus("หยุดรับเสียงแล้ว · กำลังประเมินข้อความที่ระบบรู้จำได้…","info");
   }
   if(!isRecording)finalizeWhenReady();
  };
  recognition.start();
  starting=false;
  render();
  sayStatus("กำลังฟังประโยคภาษาจีน · พูดให้จบหนึ่งประโยค แล้วรอระบบประเมินอัตโนมัติ","recording");
 }catch(error){
  recognition=null;
  isRecording=false;starting=false;processing=false;
  recognitionDone=true;recorderDone=true;
  const message=error?.name==="NotAllowedError"
   ?"ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณาอนุญาตไมโครโฟนให้ Chrome"
   :error?.name==="InvalidStateError"
    ?"ระบบรู้จำเสียงกำลังทำงานอยู่ กรุณารอสักครู่แล้วลองใหม่"
    :"ไม่สามารถเริ่มระบบรู้จำเสียงภาษาจีนได้: "+(error?.message||"กรุณาลองใหม่");
  render();sayStatus(message,"error");
 }
}
async function startRecording(){
 if(isRecording||starting||processing)return;
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 // Android Chrome cannot reliably share the microphone between MediaRecorder
 // and SpeechRecognition. Let SpeechRecognition own the microphone on Android.
 if(isAndroidSpeechRecognition()){
  if(!Recognition){
   sayStatus("Chrome บนอุปกรณ์นี้ยังไม่รองรับระบบรู้จำเสียงภาษาจีน กรุณาอัปเดต Chrome หรือใช้อุปกรณ์ที่รองรับ","error");
   return;
  }
  startAndroidSpeechRecognition(Recognition);
  return;
 }
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
  sayStatus("เบราว์เซอร์นี้ไม่รองรับการอัดเสียง กรุณาใช้ Chrome หรือ Edge ผ่าน HTTPS","error");return;
 }
 if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";audioBlob=null;}
 chunks=[];recognizedText="";recognitionError="";lastScore=null;
 recognitionDone=true;recorderDone=false;isRecording=true;starting=true;processing=false;finalizing=false;
 const attempt=++currentAttemptId;
 render();sayStatus("กำลังขออนุญาตใช้ไมโครโฟน…","info");
 try{
  const newStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  if(attempt!==currentAttemptId){newStream.getTracks().forEach(t=>t.stop());return;}
  stream=newStream;
  const mimeTypes=["audio/webm;codecs=opus","audio/webm","audio/mp4"];
  const mime=mimeTypes.find(x=>MediaRecorder.isTypeSupported?.(x));
  recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
  recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{
   audioBlob=new Blob(chunks,{type:recorder?.mimeType||"audio/webm"});
   if(audioBlob.size){audioUrl=URL.createObjectURL(audioBlob);}
   recorderDone=true;stopStream();render();finalizeWhenReady();
  };
  recorder.onerror=()=>{
   recorderDone=true;recognitionDone=true;stopStream();isRecording=false;starting=false;processing=false;
   render();sayStatus("เกิดข้อผิดพลาดระหว่างบันทึกเสียง","error");
  };
  recorder.start(250);
  if(Recognition){
   recognition=new Recognition();
   recognition.lang="zh-CN";recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=3;
   recognitionDone=false;
   recognition.onresult=e=>{
    let finalText="",interim="";
    for(let i=e.resultIndex;i<e.results.length;i++){
     const item=e.results[i];
     if(item.isFinal)finalText+=item[0].transcript;
     else interim+=item[0].transcript;
    }
    if(finalText)recognizedText+=finalText;
    const live=root?.querySelector("[data-live-transcript]");
    if(live)live.textContent=recognizedText+(interim?" "+interim:"")||"กำลังรอฟังเสียง…";
   };
   recognition.onerror=e=>{
    if(e.error==="no-speech"&&isRecording){recognitionError="";recognitionDone=false;return;}
    recognitionError=e.error==="not-allowed"?"ไม่ได้รับอนุญาตให้ใช้ไมโครโฟนสำหรับรู้จำเสียง":("ระบบรู้จำเสียงขัดข้อง ("+e.error+")");
    recognitionDone=true;
   };
   recognition.onend=()=>{
    if(isRecording&&!recognitionError){
     try{recognition.start();return;}catch{}
    }
    recognitionDone=true;
    if(!isRecording)finalizeWhenReady();
   };
   try{recognition.start();}catch(e){recognitionDone=true;recognitionError="ไม่สามารถเริ่มระบบรู้จำเสียงได้ แต่ยังบันทึกและฟังเสียงตัวเองได้";}
  }else{
   recognitionDone=true;
   recognitionError="เบราว์เซอร์นี้ไม่รองรับ Speech Recognition จึงบันทึกและเล่นเสียงได้ แต่ให้คะแนนอัตโนมัติไม่ได้";
  }
  starting=false;render();
  sayStatus("กำลังบันทึกเสียง · พูดประโยคภาษาจีนให้จบ แล้วกดหยุด","recording");
 }catch(error){
  isRecording=false;starting=false;processing=false;recorderDone=true;recognitionDone=true;stopStream();
  const message=error?.name==="NotAllowedError"?"ยังไม่ได้อนุญาตใช้ไมโครโฟน กรุณากดอนุญาตในหน้าต่างของเบราว์เซอร์":
   error?.name==="NotFoundError"?"ไม่พบไมโครโฟน กรุณาเชื่อมต่อไมโครโฟนก่อน":
   error?.name==="NotReadableError"?"ไมโครโฟนกำลังถูกใช้งานโดยแอปอื่น":
   "ไม่สามารถเปิดไมโครโฟนได้: "+(error?.message||"กรุณาตรวจสิทธิ์ไมโครโฟน");
  render();sayStatus(message,"error");
 }
}
function stopRecording(){
 if(!isRecording||starting)return;
 isRecording=false;processing=true;
 if(recorder&&recorder.state!=="inactive"){try{recorder.stop();}catch{recorderDone=true;stopStream();}}
 else{recorderDone=true;stopStream();}
 stopRecognition();render();
 sayStatus("หยุดบันทึกแล้ว · กำลังประมวลผลข้อความเสียง…","info");
 if(recognitionDone&&recorderDone)finalizeWhenReady();
}
function selectLesson(id){
 if(isRecording||starting||processing||speakingTest.active||(speakingTest.done&&!speakingTest.saved))return;
 lessonId=availableLessons.some(x=>x.id===id)?id:"lesson-01";phraseIndex=0;recognizedText="";lastScore=null;listeningQuiz=null;speakingTest={active:false,done:false,awaitingNext:false,lessonId:"",scores:[],resultScore:null,saved:false};
 if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";audioBlob=null;}
 loadHistories();
}
function selectPhrase(i){
 if(isRecording||starting||processing||speakingTest.active)return;
 phraseIndex=Math.max(0,Math.min(lesson().phrases.length-1,Number(i)||0));
 recognizedText="";lastScore=null;
 if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";audioBlob=null;}
 render();
}
function localListeningHistory(){
 try{const rows=JSON.parse(localStorage.getItem("bird-listening-history-v1-"+userId)||"[]");return Array.isArray(rows)?rows.filter(x=>x&&typeof x==="object"):[];}catch{return [];}
}
function listeningHistory(){return Array.isArray(remoteListeningHistory)?remoteListeningHistory:localListeningHistory();}
function isSpeakingAssessmentRow(row){
 return row?.speaking_assessment===true||row?.details?.speaking_assessment===true;
}
function recentHistory(){return history().filter(x=>x.lesson_id===lessonId&&!isSpeakingAssessmentRow(x)).slice(0,8);}
function localLegacySpeakingTests(){
 try{
  const rows=JSON.parse(localStorage.getItem("bird-assessment-history-v1-"+userId)||"[]");
  return Array.isArray(rows)?rows.filter(x=>x&&x.lesson_id===lessonId&&x.category==="speaking"): [];
 }catch{return [];}
}
async function syncLegacySpeakingTestsToDatabase(selectedLesson){
 const store=window.BirdActivityStore;
 if(!store?.isConfigured())return 0;
 const persisted=Array.isArray(remoteHistory)?remoteHistory:[];
 const syncedIds=new Set(persisted.filter(isSpeakingAssessmentRow).map(x=>String(x.id||x.activity_key||"")));
 let synced=0;
 for(const row of localLegacySpeakingTests()){
  const id=String(row.id||"");
  if(!id||syncedIds.has(id))continue;
  const score=Number(row.score??row.percent);
  const maxScore=Number(row.max_score??100);
  const totalQuestions=Math.max(0,Number(row.details?.total_questions)||lesson().phrases.length);
  const questionScores=Array.isArray(row.details?.question_scores)?row.details.question_scores:[];
  const completedQuestions=Math.max(0,Math.min(totalQuestions,
   Number(row.details?.completed_questions)||questionScores.length||totalQuestions));
  if(!Number.isFinite(score)||!Number.isFinite(maxScore)||maxScore<=0||maxScore>100||
     score<0||score>maxScore||!Number.isInteger(totalQuestions)||totalQuestions<1||
     !Number.isInteger(completedQuestions)||completedQuestions<1||completedQuestions>totalQuestions)continue;
  const practiceRow={
   id,lesson_id:selectedLesson,speaking_assessment:true,
   speaking_test_score:score,speaking_test_max_score:maxScore,
   speaking_test_total_questions:totalQuestions,
   speaking_test_completed_questions:completedQuestions,
   method:"browser-speech-recognition",
   created_at:row.completed_at||row.created_at||new Date().toISOString()
  };
  const result=await store.save("speaking",practiceRow);
  if(!result?.ok)throw (result?.error||new Error("ซิงค์ผลแบบทดสอบพูดเดิมไม่สำเร็จ"));
  const saved=result.data||{};
  window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record:{
   ...saved,id,activity_key:id,user_id:userId,lesson_id:selectedLesson,
   activity_type:"speaking",activity_name:"แบบทดสอบการพูด",category:"speaking",
   status:"practice_only",speaking_assessment:true,
   speaking_test_score:score,speaking_test_max_score:maxScore,
   speaking_test_percent:Math.round(score/maxScore*10000)/100,
   speaking_test_total_questions:totalQuestions,speaking_test_completed_questions:completedQuestions,
   occurred_at:saved.occurred_at||practiceRow.created_at,completed_at:saved.occurred_at||practiceRow.created_at
  }}}));
  syncedIds.add(id);synced++;
 }
 if(synced)remoteHistory=await store.list("speaking",selectedLesson);
 return synced;
}
function recentListeningHistory(){
 return listeningHistory().filter(x=>x.lesson_id===lessonId).slice().sort((a,b)=>new Date(b.played_at||b.created_at||b.completed_at||0)-new Date(a.played_at||a.created_at||a.completed_at||0)).slice(0,8);
}
function uniquePhraseKey(row){return String(row.phrase_key||row.phrase||row.activity_name||row.id||"").trim();}
function speakingPracticeRows(){
 return history().filter(x=>x.lesson_id===lessonId&&!isSpeakingAssessmentRow(x)).map(row=>{
  const phraseText=String(row.phrase||row.details?.phrase||"");
  const recognized=String(row.recognized_text||row.details?.recognized_text||"");
  const stored=row.speaking_practice_score??row.details?.speaking_practice_score??row.score;
  let score=stored===null||stored===undefined||stored===""?NaN:Number(stored);
  // Older RPC records retained recognized text but discarded the score.
  // Recalculate those legacy practice scores using the same recognition metric.
  if(!Number.isFinite(score)&&phraseText&&recognized){
   const target=lesson().phrases.find(item=>normalizeChinese(item.h)===normalizeChinese(phraseText))?.h||phraseText;
   score=Number(calculateScore(target,recognized));
  }
  return {...row,phrase:phraseText,recognized_text:recognized,score,percent:score};
 }).filter(row=>Number.isFinite(row.score)&&row.score>=0&&row.score<=100);
}
function speakingStats(){
 const rows=speakingPracticeRows();
 const unique=new Set(rows.map(uniquePhraseKey).filter(Boolean));
 const tests=speakingTestRows();
 const latestTest=tests[0]||null;
 const latestPractice=rows.slice().sort((a,b)=>new Date(b.occurred_at||b.completed_at||b.created_at||0)-new Date(a.occurred_at||a.completed_at||a.created_at||0))[0]||null;
 const latestScoreRow=latestTest||latestPractice;
 const scoreValue=latestScoreRow?Number(latestScoreRow.percent??latestScoreRow.score):NaN;
 const score=Number.isFinite(scoreValue)?Math.max(0,Math.min(100,Math.round(scoreValue*100)/100)):null;
 const scoreAttempts=tests.length?tests.length:rows.length;
 const total=lesson().phrases.length;
 const coverage=total?Math.min(100,Math.round(unique.size/total*100)):0;
 return {rows,tests,latestTest,latestScoreRow,attempts:scoreAttempts,practiceAttempts:rows.length,unique:unique.size,total,score,coverage};
}
function listeningQuizRows(){
 const games=remoteListeningGames.filter(x=>x.lesson_id===lessonId&&x.game_type==="listening");
 const tests=remoteListeningTests.filter(x=>x.lesson_id===lessonId&&x.category==="listening");
 const rows=[
  ...games.map(x=>({...x,kind:"เกมฟัง",quizPercent:Number.isFinite(Number(x.percent))?Number(x.percent):(Number(x.max_score)>0?Number(x.score)/Number(x.max_score)*100:null),date:x.completed_at||x.created_at})),
  ...tests.map(x=>({...x,kind:"แบบทดสอบฟัง",quizPercent:Number.isFinite(Number(x.percent))?Number(x.percent):(Number(x.max_score)>0?Number(x.score)/Number(x.max_score)*100:null),date:x.completed_at||x.created_at}))
 ].filter(x=>x.quizPercent!==null&&Number.isFinite(Number(x.quizPercent)));
 return rows.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
}
function listeningStats(){
 const rows=listeningHistory().filter(x=>x.lesson_id===lessonId&&x.source!=="listening-quiz");
 const unique=new Set(rows.map(uniquePhraseKey).filter(Boolean));
 const total=lesson().phrases.length,quizzes=listeningQuizRows();
 const quizAverage=quizzes.length?Math.round(quizzes.reduce((sum,x)=>sum+Number(x.quizPercent),0)/quizzes.length):null;
 return {rows,plays:rows.length,unique:unique.size,total,coverage:total?Math.min(100,Math.round(unique.size/total*100)):0,quizzes,quizAverage};
}
function dispatchActivityUpdate(record,type,row){
 const fallback={user_id:userId,lesson_id:lessonId,activity_type:type,activity_key:row.id,
  activity_name:type==="listening"?"ฟังเสียงตัวอย่างภาษาจีน":"ฝึกพูดภาษาจีน",
  category:type==="listening"?"example_audio":"speaking",
  score:type==="speaking"?row.score:null,max_score:type==="speaking"?100:null,
  percent:type==="speaking"?row.score:null,status:type==="listening"?"listened":"scored",
  details:row,occurred_at:row.played_at||row.created_at||new Date().toISOString()};
 window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record:record||fallback}}));
}
async function recordListeningPlay(item=phrase(),itemIndex=phraseIndex,source="speaking-practice"){
 const current=item||phrase(),playedAt=new Date().toISOString();
 const hanzi=current.h||current.audio||"";
 const pinyin=current.p||current.pinyin||pinyinForAudioItem(current);
 const translation=current.m||current.translation||"";
 const row={id:(window.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9)),
  lesson_id:lessonId,phrase:hanzi,pinyin,translation,
  phrase_key:current.n||current.phrase_key||String(Number(itemIndex)+1),played_at:playedAt,source};
 const local=localListeningHistory();local.unshift(row);
 try{localStorage.setItem("bird-listening-history-v1-"+userId,JSON.stringify(local.slice(0,200)));}catch{}
 remoteListeningHistory=local;
 let savedRecord=null;
 if(window.BirdActivityStore?.isConfigured()){
  try{
   const result=await window.BirdActivityStore.save("listening",row);
   if(result.ok){savedRecord=result.data||null;remoteListeningHistory=await window.BirdActivityStore.list("listening",lessonId);}
   else sayStatus("บันทึกประวัติการฟังในอุปกรณ์แล้ว แต่ยังซิงค์ฐานข้อมูลไม่สำเร็จ","warning");
  }catch(error){sayStatus("เก็บประวัติการฟังในอุปกรณ์แล้ว · "+(error.message||"รอซิงค์ฐานข้อมูล"),"warning");}
 }
 dispatchActivityUpdate(savedRecord,"listening",row);refreshListeningUi();
}
function listeningQuestions(){
 const assessmentModule=window.BirdCourseStore?.moduleData(lessonId,"assessment");
 const listeningTests=assessmentModule?.tests?.listening;
 return Array.isArray(listeningTests)?listeningTests:[];
}
function quizForLesson(){
 const qs=listeningQuestions();
 if(!listeningQuiz||listeningQuiz.lessonId!==lessonId||!Array.isArray(listeningQuiz.answers)){
  listeningQuiz={lessonId,index:0,score:0,answers:Array(qs.length).fill(null),answered:false,
   selected:null,audioPlayed:false,done:false,saved:false,submitting:false,result:null,submitError:""};
 }
 return {state:listeningQuiz,questions:qs};
}
function speakingTestRows(){
 const persisted=history().filter(x=>x.lesson_id===lessonId&&isSpeakingAssessmentRow(x)).map(x=>({
  ...x,
  category:"speaking",
  category_name:"แบบทดสอบการพูด",
  score:Number(x.speaking_test_score??x.details?.speaking_test_score),
  max_score:Number(x.speaking_test_max_score??x.details?.speaking_test_max_score),
  percent:Number(x.speaking_test_percent??x.details?.speaking_test_percent),
  completed_at:x.completed_at||x.occurred_at||x.created_at
 })).filter(x=>Number.isFinite(x.percent));
 const seen=new Set(persisted.map(x=>String(x.id||x.activity_key||"")));
 const legacy=localLegacySpeakingTests().filter(x=>!seen.has(String(x.id||""))).map(x=>({
  ...x,
  category_name:x.category_name||"แบบทดสอบการพูด",
  completed_at:x.completed_at||x.created_at
 })).filter(x=>Number.isFinite(Number(x.percent??x.score)));
 return [...persisted,...legacy].sort((a,b)=>new Date(b.completed_at||b.created_at||0)-new Date(a.completed_at||a.created_at||0));
}
function shuffleItems(items){
 const a=items.slice();
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
function newSpeakingRecordId(){
 return window.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9);
}
async function saveAssessmentResult(category,score,maxScore,details,stableId){
 const percent=maxScore>0?Math.max(0,Math.min(100,Math.round(score/maxScore*100))):0;
 const completedAt=new Date().toISOString();
 const id=String(stableId||newSpeakingRecordId());
 const label="แบบทดสอบการพูด";
 const totalQuestions=Math.max(0,Number(details?.total_questions)||lesson().phrases.length);
 const completedQuestions=Math.max(0,Math.min(totalQuestions,Number(details?.completed_questions)||speakingTest.scores.length));
 const localRow={
  id,lesson_id:lessonId,category:"speaking",category_name:label,
  score,max_score:maxScore,percent,completed_at:completedAt,created_at:completedAt,
  details:{...(details||{}),category:"speaking",category_name:label,test_kind:"speaking",practice_only:true}
 };
 try{
  const all=JSON.parse(localStorage.getItem("bird-assessment-history-v1-"+userId)||"[]");
  const rows=Array.isArray(all)?all:[];
  const withoutThisSummary=rows.filter(x=>!(x?.category==="speaking"&&String(x?.id||"")===id));
  localStorage.setItem("bird-assessment-history-v1-"+userId,JSON.stringify([localRow,...withoutThisSummary].slice(0,200)));
 }catch{}
 const practiceRow={
  id,lesson_id:lessonId,speaking_assessment:true,
  speaking_test_score:score,speaking_test_max_score:maxScore,
  speaking_test_total_questions:totalQuestions,
  speaking_test_completed_questions:completedQuestions,
  method:"browser-speech-recognition",created_at:completedAt
 };
 let saved=false,errorMessage="";
 const store=window.BirdActivityStore;
 if(store?.isConfigured()){
  let timer;
  try{
   const result=await Promise.race([
    store.save("speaking",practiceRow),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("บันทึกใช้เวลานานเกินไป กรุณากดลองบันทึกอีกครั้ง")),15000);})
   ]);
   if(result?.ok){
    saved=true;
    try{
     let listTimer;
     remoteHistory=await Promise.race([
      store.list("speaking",lessonId),
      new Promise((_,reject)=>{listTimer=setTimeout(()=>reject(new Error("โหลดประวัติกลับมาช้า")),8000);})
     ]);
     clearTimeout(listTimer);
    }catch{}
   }else errorMessage=result?.error?.message||"บันทึกผลพูดลงฐานข้อมูลไม่สำเร็จ";
  }catch(error){errorMessage=error?.message||"บันทึกผลพูดลงฐานข้อมูลไม่สำเร็จ";}
  finally{clearTimeout(timer);}
 }else errorMessage="ยังไม่ได้เชื่อมต่อฐานข้อมูลกลาง";
 const record={
  id,activity_key:id,user_id:userId,lesson_id:lessonId,
  activity_type:"speaking",activity_name:label,category:"speaking",status:"practice_only",
  speaking_assessment:true,speaking_test_score:score,speaking_test_max_score:maxScore,
  speaking_test_percent:percent,speaking_test_total_questions:totalQuestions,
  speaking_test_completed_questions:completedQuestions,
  details:{practice_only:true,speaking_assessment:true,speaking_test_score:score,
   speaking_test_max_score:maxScore,speaking_test_percent:percent,
   speaking_test_total_questions:totalQuestions,speaking_test_completed_questions:completedQuestions},
  occurred_at:completedAt,completed_at:completedAt,created_at:completedAt
 };
 if(!Array.isArray(remoteHistory))remoteHistory=[];
 if(!remoteHistory.some(x=>String(x.id||x.activity_key||"")===id))remoteHistory=[record,...remoteHistory];
 window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record}}));
 return {record,percent,saved,error:errorMessage};
}
function renderListeningQuiz(){
 const {state,questions}=quizForLesson();
 if(!questions.length)return '<section class="speaking-test-panel"><h2>🎧 แบบทดสอบการฟัง</h2><p>บทเรียนนี้ยังไม่มีข้อสอบการฟังที่เชื่อมกับระบบตรวจคะแนนกลาง กรุณาติดต่อผู้สอน</p></section>';
 if(state.done){
  const result=state.result||{};
  const percent=Number(result.percent)||0;
  const score=Number(result.score)||0;
  const maxScore=Number(result.max_score)||questions.length;
  const passed=result.status==="passed"||percent>=50;
  return '<section class="speaking-test-panel"><div class="speaking-test-panel-head"><div><span>LISTENING ASSESSMENT</span><h2>ผลแบบทดสอบการฟัง</h2></div><strong class="speaking-test-result">'+percent+'%</strong></div>'+
   '<p>ตรวจจากฐานข้อมูลแล้ว · ตอบถูก '+score+' / '+maxScore+' ข้อ</p>'+
   '<p class="speaking-test-feedback '+(passed?'correct':'incorrect')+'">'+(passed?'✓ ผ่านเกณฑ์อย่างน้อย 50%':'ยังไม่ผ่านเกณฑ์ 50% · สามารถทำแบบทดสอบอีกครั้งได้')+'</p>'+
   '<button class="speaking-test-button" type="button" data-listening-quiz-action="restart">ทำแบบทดสอบฟังอีกครั้ง</button></section>';
 }
 const q=questions[state.index];
 const choices=Array.isArray(q?.choices)?q.choices:[];
 return '<section class="speaking-test-panel"><div class="speaking-test-panel-head"><div><span>LISTENING ASSESSMENT</span><h2>🎧 แบบทดสอบการฟัง</h2><p>'+esc(q?.prompt||"ฟังเสียงภาษาจีน แล้วเลือกคำตอบที่ถูกต้อง")+'</p></div><strong class="speaking-test-progress">ข้อ '+(state.index+1)+' / '+questions.length+'</strong></div>'+
  '<div class="listening-quiz-play-area"><div class="listen-icon">🎧</div><button type="button" class="speaking-test-button" data-listening-quiz-action="play" data-listening-index="'+state.index+'">🔊 กดฟังเสียงภาษาจีน</button><small>กดฟังได้อีกครั้งก่อนเลือกคำตอบ</small></div>'+
  '<div class="listening-quiz-options">'+choices.map((choice,index)=>'<button type="button" class="listening-quiz-option" data-listening-quiz-action="answer" data-answer-index="'+index+'" '+(!state.audioPlayed||state.answered||state.submitting?'disabled':'')+'>'+String.fromCharCode(65+index)+' · '+esc(choice)+'</button>').join("")+'</div>'+
  (state.answered?'<div class="listening-quiz-feedback correct">บันทึกคำตอบแล้ว · ระบบจะตรวจคะแนนจากฐานข้อมูลเมื่อส่งครบทุกข้อ</div>'+
   '<button type="button" class="speaking-test-button" data-listening-quiz-action="next" '+(state.submitting?'disabled':'')+'>'+(state.submitting?'กำลังส่งคำตอบ…':state.index===questions.length-1?'ส่งคำตอบเพื่อตรวจคะแนน':'ข้อถัดไป →')+'</button>':'')+
  (state.submitError?'<p class="speaking-status error">'+esc(state.submitError)+'</p>':'')+
  '</section>';
}
function renderSpeakingNextButton(){
 if(!speakingTest.active||!speakingTest.awaitingNext)return "";
 const isLast=phraseIndex>=lesson().phrases.length-1;
 const completed=speakingTest.scores.length;
 return '<div class="speaking-next-wrap" role="group" aria-label="ไปประโยคถัดไป">'+
  '<button class="speaking-test-button speaking-next-button" type="button" data-speaking-test-action="next">'+
  (isLast?'สรุปและบันทึกคะแนนพูด':'ประโยคถัดไป →')+
  '</button><p class="speaking-test-feedback">บันทึกคะแนนข้อ '+completed+' แล้ว · '+(isLast?'ครบทุกประโยคแล้ว':'กดเพื่อทำข้อต่อไป')+'</p></div>';
}
function renderSpeakingTestPanel(){
 if(speakingTest.done){
  const rows=speakingTest.scores||[];
  const status=speakingTest.saving
   ?'<p class="speaking-test-feedback">กำลังบันทึกผลคะแนนลงฐานข้อมูล…</p>'
   :speakingTest.saved
    ?'<p class="speaking-test-feedback" role="status">บันทึกผลแบบทดสอบครบแล้วในฐานข้อมูลเรียบร้อย</p>'
    :'<p class="speaking-test-feedback" role="alert">คำนวณคะแนนได้แล้ว แต่ยังบันทึกลงฐานข้อมูลไม่สำเร็จ: '+esc(speakingTest.saveError||"ไม่ทราบสาเหตุ")+'</p>';
  const action=speakingTest.saving
   ?'<button class="speaking-test-button" type="button" disabled>กำลังบันทึกผล…</button>'
   :speakingTest.saved
    ?'<button class="speaking-test-button" type="button" data-speaking-test-action="restart">ทำแบบทดสอบพูดอีกครั้ง</button>'
    :'<button class="speaking-test-button" type="button" data-speaking-test-action="retry-save">ลองบันทึกคะแนนอีกครั้ง</button>';
  return '<section class="speaking-test-panel"><div class="speaking-test-panel-head"><div><span>SPEAKING ASSESSMENT · RESULT</span><h2>ผลแบบทดสอบการพูด</h2></div><strong class="speaking-test-result">'+speakingTest.resultScore+'%</strong></div><p>คะแนนเฉลี่ยจาก '+rows.length+' / '+lesson().phrases.length+' ประโยค</p>'+
   '<div class="speaking-test-score-list">'+rows.map((x,i)=>'<div><span>'+(i+1)+'. '+esc(x.phrase)+'</span><strong>'+x.score+'%</strong></div>').join("")+'</div>'+status+action+'</section>';
 }
 if(speakingTest.active){
  const total=lesson().phrases.length;
  return '<section class="speaking-test-panel"><div class="speaking-test-panel-head"><div><span>SPEAKING ASSESSMENT</span><h2>🎙️ แบบทดสอบการพูด</h2><p>พูดตามประโยคที่แสดง แล้วกดหยุดเพื่อรับคะแนนแต่ละข้อ</p></div><strong class="speaking-test-progress">ข้อ '+(phraseIndex+1)+' / '+total+'</strong></div>'+
   '<div class="speaking-test-progress-track"><span style="width:'+Math.round(speakingTest.scores.length/Math.max(1,total)*100)+'%"></span></div>'+
   (speakingTest.awaitingNext?'<p class="speaking-test-feedback">ประเมินข้อ '+(phraseIndex+1)+' สำเร็จแล้ว · '+lastScore+'% · ปุ่มไปประโยคถัดไปอยู่ใต้คะแนนด้านล่าง</p>':'<p>กดบันทึกเสียงด้านล่างแล้วพูดตามประโยค</p>')+
   '</section>';
 }
 return '<section class="speaking-test-panel"><div class="speaking-test-panel-head"><div><span>SPEAKING ASSESSMENT</span><h2>🎙️ แบบทดสอบการพูด</h2><p>พูดตามทุกประโยค ระบบจะให้คะแนน Recognition และคำนวณคะแนนรวมแยกจากการฟัง</p></div></div><button class="speaking-test-button" type="button" data-speaking-test-action="start">เริ่มแบบทดสอบการพูด</button></section>';
}
async function handleListeningQuizAction(event){
 const button=event.currentTarget,action=button.dataset.listeningQuizAction;
 const {state,questions}=quizForLesson();
 if(action==="play"){
  const index=Number(button.dataset.listeningIndex),q=questions[index];
  if(!q)return;
  playMandarinItem(q,button,{
   rate:0.9,
   onStart:()=>{
    state.audioPlayed=true;
    recordListeningPlay(q,index,"listening-quiz");
    root?.querySelectorAll("[data-listening-quiz-action=answer]").forEach(option=>option.disabled=false);
    sayStatus("ฟังเสียงแล้ว · เลือกคำตอบที่ถูกต้อง","info");
   },
   onStatus:(msg,type)=>sayStatus(msg,type)
  });
  return;
 }
 if(action==="answer"){
  if(state.answered||state.done||state.submitting)return;
  if(!state.audioPlayed){sayStatus("กรุณากดฟังเสียงภาษาจีนก่อนเลือกคำตอบ","warning");return;}
  const q=questions[state.index];
  const selected=Number(button.dataset.answerIndex);
  if(!Number.isInteger(selected)||selected<0||selected>=(q?.choices?.length||0))return;
  state.selected=selected;
  state.answers[state.index]=selected;
  state.answered=true;
  render();return;
 }
 if(action==="next"){
  if(!state.answered||state.submitting)return;
  if(state.index<questions.length-1){
   state.index++;
   state.answered=false;state.selected=null;state.audioPlayed=false;state.submitError="";
   render();return;
  }
  state.submitting=true;state.submitError="";render();
  const submit=window.BirdActivityStore?.submitAssessment;
  if(typeof submit!=="function"){
   state.submitting=false;state.submitError="ระบบตรวจคะแนนกลางยังไม่พร้อม กรุณาโหลดหน้าใหม่";
   render();sayStatus(state.submitError,"error");return;
  }
  const result=await submit(lessonId,"listening",state.answers);
  state.submitting=false;
  if(!result?.ok){
   state.submitError=result?.error?.message||"ส่งคำตอบให้ระบบตรวจคะแนนไม่สำเร็จ กรุณาลองอีกครั้ง";
   render();sayStatus(state.submitError,"error");return;
  }
  state.result=result.data||{};
  state.score=Number(result.data?.score)||0;
  state.done=true;state.saved=true;state.submitError="";
  render();
  sayStatus("ตรวจคะแนนการฟังจากฐานข้อมูลแล้ว "+(Number(result.data?.percent)||0)+"%","success");
  return;
 }
 if(action==="restart"){
  listeningQuiz={lessonId,index:0,score:0,answers:Array(questions.length).fill(null),answered:false,
   selected:null,audioPlayed:false,done:false,saved:false,submitting:false,result:null,submitError:""};
  render();return;
 }
}
async function handleSpeakingTestAction(event){
 const action=event.currentTarget.dataset.speakingTestAction;
 if(action==="start"||action==="restart"){startSpeakingTest();return;}
 if(action==="retry-save"){await persistSpeakingTestSummary();return;}
 if(action==="next"){
  if(!speakingTest.active||!speakingTest.awaitingNext)return;
  if(phraseIndex>=lesson().phrases.length-1){await finishSpeakingTest();return;}
  phraseIndex++;recognizedText="";lastScore=null;
  if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";audioBlob=null;}
  speakingTest.awaitingNext=false;render();return;
 }
}
function startSpeakingTest(){
 if(isRecording||starting||processing||(speakingTest.done&&!speakingTest.saved))return;
 speakingTest={active:true,done:false,awaitingNext:false,lessonId,scores:[],resultScore:null,saved:false,saving:false,saveError:"",summaryId:newSpeakingRecordId()};
 phraseIndex=0;recognizedText="";lastScore=null;
 if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";audioBlob=null;}
 render();sayStatus("เริ่มแบบทดสอบการพูด · บันทึกเสียงและพูดตามประโยคที่แสดง","info");
}
async function persistSpeakingTestSummary(){
 if(!speakingTest.done||speakingTest.saving||speakingTest.saved)return;
 const totalQuestions=lesson().phrases.length;
 if(speakingTest.scores.length!==totalQuestions){
  speakingTest.saveError="ทำแบบทดสอบครบ "+speakingTest.scores.length+" / "+totalQuestions+" ข้อ กรุณาทำข้อที่เหลือก่อนสรุป";
  render();sayStatus(speakingTest.saveError,"warning");return;
 }
 speakingTest.saving=true;
 speakingTest.saveError="";
 render();
 sayStatus("ทำแบบทดสอบครบ "+totalQuestions+" ข้อแล้ว · คะแนนรวม "+speakingTest.resultScore+"/100 · กำลังบันทึกผล…","info");
 const result=await saveAssessmentResult("speaking",speakingTest.resultScore,100,{
  total_questions:totalQuestions,
  completed_questions:speakingTest.scores.length,
  question_scores:speakingTest.scores.map(x=>({phrase:x.phrase,score:x.score})),
  method:"browser-speech-recognition"
 },speakingTest.summaryId);
 speakingTest.saving=false;
 speakingTest.saved=!!result.saved;
 speakingTest.saveError=result.error||"";
 render();
 if(speakingTest.saved){
  sayStatus("สอบพูดครบ "+totalQuestions+" ข้อแล้ว · คะแนนรวม "+speakingTest.resultScore+"/100 · บันทึกผลสำเร็จ","success");
 }else{
  sayStatus("สอบครบแล้ว คะแนน "+speakingTest.resultScore+"/100 แต่บันทึกฐานข้อมูลไม่สำเร็จ: "+speakingTest.saveError+" · กด “ลองบันทึกคะแนนอีกครั้ง”","warning");
 }
}
async function finishSpeakingTest(){
 if(!speakingTest.active||speakingTest.saving||speakingTest.saved)return;
 const totalQuestions=lesson().phrases.length;
 if(speakingTest.scores.length!==totalQuestions){
  sayStatus("ยังทำแบบทดสอบไม่ครบ "+speakingTest.scores.length+" / "+totalQuestions+" ข้อ","warning");return;
 }
 const total=speakingTest.scores.reduce((sum,x)=>sum+Number(x.score),0);
 const average=Math.round(total/speakingTest.scores.length);
 speakingTest.active=false;
 speakingTest.done=true;
 speakingTest.saving=false;
 speakingTest.saved=false;
 speakingTest.resultScore=average;
 speakingTest.saveError="";
 if(!speakingTest.summaryId)speakingTest.summaryId=newSpeakingRecordId();
 render();
 await persistSpeakingTestSummary();
}
function speakingHistoryHtml(){
 const rows=recentHistory();
 if(!rows.length)return '<div class="speaking-history-empty">ยังไม่มีประวัติการฝึกพูดในบทนี้</div>';
 return '<div class="speaking-history-list">'+rows.map(x=>'<div class="speaking-history-row"><div><b lang="zh">'+esc(x.phrase)+'</b><small>'+esc(x.pinyin)+' · '+new Date(x.created_at||x.completed_at).toLocaleString("th-TH")+'</small></div><strong>'+Math.round(Number(x.score)||0)+'%</strong></div>').join("")+'</div>';
}
function listeningHistoryHtml(){
 const stats=listeningStats(),rows=recentListeningHistory();
 const playbackRows=rows.length?'<div class="speaking-history-list">'+rows.map(x=>'<div class="speaking-history-row"><div><b lang="zh">'+esc(x.phrase)+'</b><small>'+esc(x.pinyin||"")+' · '+new Date(x.played_at||x.created_at||x.completed_at).toLocaleString("th-TH")+'</small></div><strong class="speaking-listened-label">ฟังแล้ว</strong></div>').join("")+'</div>':'<div class="speaking-history-empty">ยังไม่มีประวัติการฟัง · กด “ฟังเสียงตัวอย่าง” เพื่อเริ่มบันทึก</div>';
 const quizRows=stats.quizzes.slice(0,5).map(x=>'<div class="speaking-history-row"><div><b>'+esc(x.kind)+'</b><small>'+esc(x.category_name||x.lesson_title||"Listening")+' · '+new Date(x.date||0).toLocaleString("th-TH")+'</small></div><strong>'+Math.round(Number(x.quizPercent))+'%</strong></div>').join("");
 return '<section class="speaking-listening-panel"><div class="speaking-listening-head"><div><span>🎧 LISTENING HISTORY</span><h2>ประวัติการฟัง — '+esc(lesson().label)+'</h2></div><span>'+stats.plays+' ครั้ง</span></div>'+
  '<div class="speaking-listening-metric"><div class="speaking-listening-metric-top"><span>ความครอบคลุมการฟัง</span><strong>'+stats.coverage+'%</strong></div><div class="speaking-listening-track" role="progressbar" aria-label="ความครอบคลุมการฟัง" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+stats.coverage+'"><span style="width:'+stats.coverage+'%"></span></div><small>ฟังแล้ว '+stats.unique+' / '+stats.total+' ประโยคที่ไม่ซ้ำกัน · บันทึกการฟัง '+stats.plays+' ครั้ง</small></div>'+
  '<div class="speaking-listening-submetrics"><div><small>คะแนนเฉลี่ยแบบทดสอบฟัง</small><strong>'+(stats.quizAverage===null?"—":stats.quizAverage+"%")+'</strong></div><div><small>แบบทดสอบที่มีผล</small><strong>'+stats.quizzes.length+' ครั้ง</strong></div></div>'+
  '<h3>ประวัติการเปิดเสียงตัวอย่าง</h3>'+playbackRows+
  (quizRows?'<h3>ประวัติผลแบบทดสอบการฟัง</h3><div class="speaking-history-list">'+quizRows+'</div>':'')+'</section>';
}function refreshListeningUi(){
 const stats=listeningStats();
 const cards=root?.querySelectorAll(".speaking-progress-card");
 const listeningCard=cards?.[1];
 if(listeningCard){
  const headline=listeningCard.querySelector("strong");
  const bar=listeningCard.querySelector(".speaking-history-progress span");
  const detail=listeningCard.lastElementChild;
  if(headline)headline.textContent=stats.coverage+"%";
  if(bar)bar.style.width=stats.coverage+"%";
  if(detail)detail.textContent="ฟังแล้ว "+stats.unique+"/"+stats.total+" ประโยค · แบบทดสอบฟังเฉลี่ย "+(stats.quizAverage===null?"—":stats.quizAverage+"%");
 }
 const panel=root?.querySelector(".speaking-listening-panel");
 if(panel)panel.outerHTML=listeningHistoryHtml();
}

async function loadHistories(){
 const token=++historyLoadToken,selectedLesson=lessonId;
 if(window.BirdActivityStore?.isConfigured()){
  const requests=await Promise.allSettled([
   window.BirdActivityStore.list("speaking",selectedLesson),
   window.BirdActivityStore.list("listening",selectedLesson),
   window.BirdActivityStore.list("game",selectedLesson),
   window.BirdActivityStore.list("assessment",selectedLesson)
  ]);
  if(token!==historyLoadToken||selectedLesson!==lessonId)return;
  if(requests[0].status==="fulfilled")remoteHistory=requests[0].value;
  else sayStatus("อ่านประวัติการพูดไม่สำเร็จ: "+(requests[0].reason?.message||"กรุณาลองใหม่"),"warning");
  if(requests[0].status==="fulfilled"){
   try{await syncLegacySpeakingTestsToDatabase(selectedLesson);}
   catch(error){sayStatus("ผลแบบทดสอบพูดที่อยู่ในอุปกรณ์บางรายการยังส่งไปรายงานผลการเรียนไม่สำเร็จ: "+(error.message||"กรุณาลองใหม่"),"warning");}
  }
  remoteListeningHistory=requests[1].status==="fulfilled"?requests[1].value:null;
  remoteListeningGames=requests[2].status==="fulfilled"?requests[2].value:[];
  remoteListeningTests=requests[3].status==="fulfilled"?requests[3].value:[];
 }else{
  remoteHistory=null;remoteListeningHistory=null;
  try{remoteListeningGames=JSON.parse(localStorage.getItem("bird-game-attempts-"+userId)||"[]");}catch{remoteListeningGames=[];}
  try{remoteListeningTests=JSON.parse(localStorage.getItem("bird-assessment-history-v1-"+userId)||"[]");}catch{remoteListeningTests=[];}
 }
 if(token===historyLoadToken)render();
}

function speakingTestHistoryHtml(){
 const rows=speakingTestRows().slice(0,5);
 return '<section class="speaking-listening-panel"><div class="speaking-listening-head"><div><span>SPEAKING TEST HISTORY</span><h2>ประวัติผลแบบทดสอบการพูด</h2></div><span>'+rows.length+' รายการล่าสุด</span></div>'+
  (rows.length?'<div class="speaking-history-list">'+rows.map(x=>'<div class="speaking-history-row"><div><b>'+esc(x.category_name||"แบบทดสอบการพูด")+'</b><small>'+new Date(x.completed_at||x.created_at||0).toLocaleString("th-TH")+'</small></div><strong>'+Math.round(Number(x.percent??x.score)||0)+'%</strong></div>').join("")+'</div>':'<div class="speaking-history-empty">ยังไม่มีผลแบบทดสอบการพูด</div>')+
 '</section>';
}
function skillScoreCardsHtml(){
 const listening=listeningStats(),speaking=speakingStats();
 const listeningValue=listening.quizAverage===null?"—":listening.quizAverage+"%";
 const speakingValue=speaking.score===null?"—":speaking.score+"%";
 const listeningNote=listening.quizzes.length
  ?"คะแนนเฉลี่ยแบบทดสอบการฟัง "+listening.quizzes.length+" ครั้ง"
  :"ยังไม่มีผลแบบทดสอบการฟัง";
 const speakingNote=speaking.tests.length
  ?"คะแนนสอบปัจจุบันล่าสุด · มีประวัติ "+speaking.tests.length+" ครั้ง"
  :speaking.latestScoreRow
   ?"คะแนน Recognition ล่าสุด · มีประวัติ "+speaking.practiceAttempts+" ครั้ง"
   :"ยังไม่มีผลแบบทดสอบการพูด";
 return '<section class="speaking-progress-grid speaking-assessment-scores">'+
  '<article class="speaking-progress-card speaking-listening-score"><small>🎧 คะแนนการฟัง</small><strong>'+listeningValue+'</strong><div class="speaking-history-progress"><span style="width:'+(listening.quizAverage===null?0:listening.quizAverage)+'%"></span></div><span>'+listeningNote+'</span></article>'+
  '<article class="speaking-progress-card speaking-speaking-score"><small>🎙️ คะแนนการพูด</small><strong>'+speakingValue+'</strong><div class="speaking-history-progress"><span style="width:'+(speaking.score===null?0:speaking.score)+'%"></span></div><span>'+speakingNote+'</span></article>'+
 '</section>';
}
function bindSpeakingNextButtonDirect(){
 if(!root)return;
 root.querySelectorAll('[data-speaking-test-action="next"]').forEach(button=>{
  if(button.dataset.directNextBound==="1")return;
  button.dataset.directNextBound="1";
  button.addEventListener("click",event=>{
   event.preventDefault();
   event.stopPropagation();
   Promise.resolve(handleSpeakingTestAction({currentTarget:button})).catch(error=>{
    render();
    sayStatus("สรุปและบันทึกคะแนนพูดไม่สำเร็จ: "+(error?.message||"กรุณาลองอีกครั้ง"),"error");
   });
  });
 });
}
function bindSpeakingTestActions(){
 if(!root||speakingActionRoots.has(root))return;
 speakingActionRoots.add(root);
 root.addEventListener("click",event=>{
  const target=event.target?.nodeType===1?event.target:event.target?.parentElement;
  const testButton=target?.closest?.("[data-speaking-test-action]");
  const speakingButton=target?.closest?.("[data-speaking-action]");
  const button=testButton||speakingButton;
  if(!button||!root.contains(button))return;
  event.preventDefault();
  if(testButton){
   Promise.resolve(handleSpeakingTestAction({currentTarget:testButton})).catch(error=>{
    render();
    sayStatus("ดำเนินการแบบทดสอบพูดไม่สำเร็จ: "+(error?.message||"กรุณาลองอีกครั้ง"),"error");
   });
   return;
  }
  const action=speakingButton.dataset.speakingAction;
  try{
   if(action==="record")Promise.resolve(startRecording()).catch(error=>{
    render();sayStatus("เริ่มใช้ไมโครโฟนไม่สำเร็จ: "+(error?.message||"กรุณาตรวจสอบสิทธิ์ไมโครโฟน"),"error");
   });
   else if(action==="stop")stopRecording();
   else if(action==="example")speakTarget();
  }catch(error){
   render();sayStatus("ไม่สามารถดำเนินการได้: "+(error?.message||"กรุณาลองอีกครั้ง"),"error");
  }
 });
}
function render(){
 if(!root)return;
 if(assessmentOnly){renderAssessmentOnly();return;}
 const current=phrase();
 const selectedText=recognizedText?'<div class="speech-transcript"><small>ระบบรู้จำเสียงที่คุณพูด</small><strong>'+esc(recognizedText)+'</strong></div>':'';
 const scoreHtml=lastScore!==null?'<div class="speech-score"><span>คะแนนความตรงกันของข้อความ</span><strong>'+lastScore+' / 100</strong><small>คำนวณจากจำนวนตัวอักษรที่รู้จำได้เทียบกับประโยคเป้าหมาย</small></div>':'';
 root.innerHTML=
 '<section class="speaking-head"><div><span class="speaking-kicker">🎧 LISTENING · 🎙️ SPEAKING</span><h1>ฝึกฟังและพูดภาษาจีน</h1><p>ฟังเสียงตัวอย่าง ฝึกออกเสียง และติดตามประวัติการฝึกของคุณ</p></div>'+
 '<div class="speaking-lesson-select"><label for="speakingLesson">เลือกบทเรียน</label><select id="speakingLesson" '+(starting||isRecording||processing||speakingTest.active||(speakingTest.done&&!speakingTest.saved)?'disabled':'')+'>'+availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===lessonId?'selected':'')+'>'+esc('บทที่ '+(x.number||'')+' · '+(x.title||''))+'</option>').join("")+'</select></div></section>'+
 '<div class="speaking-assessment-intro"><h2>ฝึกทักษะการฟัง</h2><p>ฟังเสียงภาษาจีนและเลือกคำตอบที่ถูกต้อง</p></div>'+skillScoreCardsHtml()+renderListeningQuiz()+'<section class="speaking-phrase-panel"><div class="speaking-phrase-label">เลือกประโยคที่ต้องการฝึก</div><div class="speaking-phrase-tabs">'+lesson().phrases.map((x,i)=>'<button type="button" class="speaking-phrase-tab '+(i===phraseIndex?'active':'')+'" data-phrase-index="'+i+'" '+(starting||isRecording||processing||speakingTest.active||(speakingTest.done&&!speakingTest.saved)?'disabled':'')+'">'+esc(x.h)+'</button>').join("")+'</div></section>'+
 '<section class="speaking-practice-card"><div class="speaking-target-label">'+(speakingTest.active?'แบบทดสอบการพูด · ข้อ '+(phraseIndex+1)+' / '+lesson().phrases.length:esc(current.n)+' · ฝึกพูดรายประโยค')+'</div><div class="speaking-target-hanzi" lang="zh">'+esc(current.h)+'</div><div class="speaking-target-pinyin">'+esc(current.p)+'</div><div class="speaking-target-meaning">'+esc(current.m)+'</div>'+
 '<div class="speaking-action-row"><button class="speaking-example-button" type="button" data-speaking-action="example">🔊 ฟังเสียงตัวอย่าง</button>'+
 (starting?'<button class="speaking-record-button" type="button" disabled>กำลังเปิดไมโครโฟน…</button>':isRecording?'<button class="speaking-stop-button" type="button" data-speaking-action="stop">'+(isAndroidSpeechRecognition()?'■ หยุดฟังและประเมิน':'■ หยุดบันทึก')+'</button>':'<button class="speaking-record-button" type="button" data-speaking-action="record" '+(processing||(speakingTest.active&&speakingTest.awaitingNext)?'disabled':'')+'>'+(processing?'กำลังประเมินเสียง…':(isAndroidSpeechRecognition()?'🎙️ เริ่มฟังและประเมินเสียง':'🎙️ อนุญาตไมค์ / บันทึกเสียง'))+'</button>')+'</div>'+
 '<div class="speaking-status" data-speaking-status role="status" aria-live="polite">'+(isAndroidSpeechRecognition()?'กด “เริ่มฟังและประเมินเสียง” แล้วพูดภาษาจีนหนึ่งประโยค':'กด “อนุญาตไมค์ / บันทึกเสียง” แล้วพูดตามประโยคตัวอย่าง')+'</div>'+
 '<div class="speaking-live-transcript"><small>ข้อความที่ระบบกำลังฟัง</small><div data-live-transcript>'+(recognizedText?esc(recognizedText):'รอเริ่มบันทึกเสียง')+'</div></div>'+
 selectedText+
 (audioUrl?'<div class="own-audio-panel"><b>🎧 เสียงที่คุณบันทึก</b><audio controls preload="metadata" src="'+audioUrl+'"></audio><a class="speaking-download" href="'+audioUrl+'" download="bird-speaking-'+lessonId+'-'+(phraseIndex+1)+(audioBlob?.type.includes("mp4")?".mp4":".webm")+'">ดาวน์โหลดไฟล์เสียงของฉัน</a></div>':'')+
 scoreHtml+renderSpeakingNextButton()+
 '<div class="speaking-privacy-note">'+(isAndroidSpeechRecognition()?"บน Android ใช้ระบบรู้จำเสียงของเบราว์เซอร์รับเสียงโดยตรงเพื่อประเมินคะแนน เว็บไซต์บันทึกเฉพาะข้อความที่รู้จำได้และคะแนน ไม่บันทึกไฟล์เสียงดิบ การประมวลผลอาจใช้บริการออนไลน์ของเบราว์เซอร์":"ไฟล์เสียงอยู่ในอุปกรณ์ของคุณและไม่ได้อัปโหลดขึ้นเซิร์ฟเวอร์ ส่วนข้อความที่ระบบรู้จำได้และคะแนนจะบันทึกในฐานข้อมูลกลาง")+'</div></section>'+
 (speakingTest.done?renderSpeakingTestPanel():'')+
 '<section class="speaking-score-explainer"><b>ระบบประเมินการพูดอัตโนมัติ</b><p>คะแนนเป็นค่าประมาณจาก AI Speech Recognition ของเบราว์เซอร์ โดยเปรียบเทียบข้อความที่ระบบฟังได้กับประโยคเป้าหมาย ไม่ได้วิเคราะห์ความถูกต้องของวรรณยุกต์ น้ำเสียง หรือหน่วยเสียงอย่างละเอียด หากต้องการประเมินสำเนียงจีนเชิงลึก ต้องเชื่อมต่อบริการ Pronunciation Assessment โดยเฉพาะ</p></section>'+
 '<section class="speaking-history-panel"><div class="speaking-history-head"><h2>ประวัติการฝึกพูด — '+esc(lesson().label)+'</h2><span>'+recentHistory().length+' รายการล่าสุด</span></div>'+speakingHistoryHtml()+'</section>'+listeningHistoryHtml();
 root.querySelector("#speakingLesson").addEventListener("change",e=>selectLesson(e.target.value));
 root.querySelectorAll("[data-listening-quiz-action]").forEach(button=>button.addEventListener("click",handleListeningQuizAction));
 bindSpeakingTestActions();
 bindSpeakingNextButtonDirect();
 root.querySelectorAll("[data-phrase-index]").forEach(b=>b.addEventListener("click",()=>selectPhrase(b.dataset.phraseIndex)));



}
function renderAssessmentOnly(){
 const current=phrase();
 const selectedText=recognizedText?'<div class="speech-transcript"><small>ระบบรู้จำเสียงที่คุณพูด</small><strong>'+esc(recognizedText)+'</strong></div>':'';
 const scoreHtml=lastScore!==null?'<div class="speech-score"><span>คะแนนความตรงกันของข้อความ</span><strong>'+lastScore+' / 100</strong><small>คำนวณจากข้อความที่ระบบรู้จำได้เทียบกับประโยคเป้าหมาย</small></div>':'';
 root.innerHTML='<section class="speaking-head"><div><span class="speaking-kicker">🎙️ SPEAKING ASSESSMENT</span><h1>แบบทดสอบการพูด</h1><p>เลือกบทเรียนและพูดตามประโยคที่แสดง ระบบจะประเมินข้อความที่รู้จำได้และบันทึกคะแนน</p></div><div class="speaking-lesson-select"><label for="speakingLesson">เลือกบทเรียน</label><select id="speakingLesson" '+(starting||isRecording||processing||speakingTest.active||(speakingTest.done&&!speakingTest.saved)?'disabled':'')+'>'+availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===lessonId?'selected':'')+'>'+esc('บทที่ '+(x.number||'')+' · '+(x.title||''))+'</option>').join("")+'</select></div></section>'+
 '<button type="button" class="test-secondary-button" data-speaking-back>← กลับหน้ารวมแบบทดสอบ</button>'+
 '<div class="speaking-assessment-intro"><h2>แบบทดสอบการพูด 口语</h2><p>ทำตามประโยคในบทเรียนให้ครบ ระบบจะคำนวณคะแนนรวมและบันทึกประวัติ</p></div>'+
 renderSpeakingTestPanel()+
 (speakingTest.active?'<section class="speaking-phrase-panel"><div class="speaking-phrase-label">ประโยคที่กำลังทดสอบ</div><div class="speaking-phrase-tabs">'+lesson().phrases.map((x,i)=>'<span class="speaking-phrase-tab '+(i===phraseIndex?'active':'')+'">'+esc(x.h)+'</span>').join("")+'</div></section>'+
 '<section class="speaking-practice-card"><div class="speaking-target-label">แบบทดสอบการพูด · ข้อ '+(phraseIndex+1)+' / '+lesson().phrases.length+'</div><div class="speaking-target-hanzi" lang="zh">'+esc(current.h)+'</div><div class="speaking-target-pinyin">'+esc(current.p)+'</div><div class="speaking-target-meaning">'+esc(current.m)+'</div>'+
 '<div class="speaking-action-row"><button class="speaking-example-button" type="button" data-speaking-action="example">🔊 ฟังเสียงตัวอย่าง</button>'+
 (starting?'<button class="speaking-record-button" type="button" disabled>กำลังเปิดไมโครโฟน…</button>':isRecording?'<button class="speaking-stop-button" type="button" data-speaking-action="stop">■ หยุดบันทึกและประเมิน</button>':'<button class="speaking-record-button" type="button" data-speaking-action="record" '+(processing||speakingTest.awaitingNext?'disabled':'')+'>'+(processing?'กำลังประเมินเสียง…':'🎙️ อนุญาตไมค์ / บันทึกเสียง')+'</button>')+'</div>'+
 '<div class="speaking-status" data-speaking-status role="status" aria-live="polite">กดอนุญาตไมโครโฟน แล้วพูดตามประโยคภาษาจีน</div>'+
 '<div class="speaking-live-transcript"><small>ข้อความที่ระบบกำลังฟัง</small><div data-live-transcript>'+(recognizedText?esc(recognizedText):'รอเริ่มบันทึกเสียง')+'</div></div>'+selectedText+scoreHtml+renderSpeakingNextButton()+
 '<div class="speaking-privacy-note">ไฟล์เสียงอยู่ในอุปกรณ์ของคุณ ส่วนข้อความที่ระบบรู้จำได้และคะแนนจะบันทึกในฐานข้อมูลกลาง</div></section>':'')+
 '<section class="speaking-score-explainer"><b>หมายเหตุการประเมิน</b><p>คะแนนเป็นค่าประมาณจากระบบรู้จำเสียงของเบราว์เซอร์ โดยเปรียบเทียบข้อความที่รู้จำได้กับประโยคเป้าหมาย ไม่ใช่การวิเคราะห์วรรณยุกต์และสำเนียงเชิงลึก</p></section>'+
 speakingTestHistoryHtml();
 root.querySelector("#speakingLesson")?.addEventListener("change",e=>selectLesson(e.target.value));
 root.querySelector("[data-speaking-back]")?.addEventListener("click",()=>{assessmentOnly=false;if(typeof onAssessmentBack==="function")onAssessmentBack();});
 bindSpeakingTestActions();
 bindSpeakingNextButtonDirect();



}
async function mountAssessment(target,_lessons,uid,onBack,selectedLessonId){
 // Keep the assessment view active during every render, including the render triggered
 // immediately after the learner presses the microphone button.
 assessmentOnly=true;onAssessmentBack=typeof onBack==="function"?onBack:null;
 root=target;userId=String(uid||"");availableLessons=Array.isArray(_lessons)?_lessons:[];remoteHistory=null;remoteListeningHistory=null;
 const requestedLesson=String(selectedLessonId||window.BirdCourseDefaultLessonId||lessonId||"");
 lessonId=availableLessons.some(x=>x.id===requestedLesson)?requestedLesson:(availableLessons[0]?.id||"lesson-01");
 phraseIndex=0;recognizedText="";lastScore=null;
 await loadHistories();
 renderAssessmentOnly();
}
async function mount(target,_lessons,uid){
 root=target;userId=String(uid||"");availableLessons=Array.isArray(_lessons)?_lessons:[];remoteHistory=null;remoteListeningHistory=null;
 if(window.BirdCourseDefaultLessonId&&availableLessons.some(x=>x.id===window.BirdCourseDefaultLessonId))lessonId=window.BirdCourseDefaultLessonId;
 window.BirdCourseDefaultLessonId="";
 if(!availableLessons.some(x=>x.id===lessonId))lessonId=availableLessons[0]?.id||"lesson-01";
 await loadHistories();
 render();
}
window.BirdSpeaking={mount,mountAssessment};
})();