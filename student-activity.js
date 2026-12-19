/* BIRD CHINESE CLASS AI THAILAND — trusted activity gateway */
(function(){
 "use strict";
 const TABLE="student_activity_records";
 const CONFLICT="user_id,lesson_id,activity_type,activity_key";
 let client=null,account=null,accountRole="student",configured=false,configuring=null;
 const LEGACY={
  assessment:"bird-assessment-history-v1-",
  game:"bird-game-attempts-",
  speaking:"bird-speaking-history-v1-",
  listening:"bird-listening-history-v1-",
  vocabulary_review:"bird-vocabulary-review-v1-"
 };
 const PENDING_PREFIX="bird-activity-pending-v1-";
 const MIGRATED_PREFIX="bird-activity-migrated-v1-";
 const STAFF_ROLES=new Set(["teacher","admin"]);
 function readJson(key,fallback){try{const value=JSON.parse(localStorage.getItem(key)||"null");return value===null?fallback:value;}catch{return fallback;}}
 function writeJson(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
 function hash(value){let h=2166136261;for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619);}return(h>>>0).toString(36);}
 function numberOrNull(value){if(value===null||value===undefined||value==="")return null;const n=Number(value);return Number.isFinite(n)?n:null;}
 function stableKey(type,row,index){
  if(type==="vocabulary_review")return "word:"+String(row.word||row.hanzi||"");
  if(type==="lesson_completion")return "lesson-completion";
  if(row.activity_key)return String(row.activity_key);
  if(row.id)return String(row.id);
  return "legacy:"+hash(JSON.stringify(row))+":"+index;
 }
 function mapRecord(type,row,index){
  const lessonId=String(row.lesson_id||"");if(!lessonId)return null;
  let activityName="",category=null,score=null,maxScore=null,percent=null,status=null,occurredAt=null,details={};
  if(type==="assessment"||type==="lesson_completion")return null;
  if(type==="game"){
   category=String(row.game_type||row.category||row.details?.game_type||"game");activityName="เกม · "+category;
   status="completed";occurredAt=row.completed_at||row.occurred_at||new Date().toISOString();
   const rawScore=row.score??row.details?.game_score??row.details?.score;
   const rawMax=row.max_score??row.details?.game_max_score??row.details?.max_score;
   const numericScore=Number(rawScore),numericMax=Number(rawMax);
   details={source:"practice-only",game_type:category};
   if(Number.isFinite(numericScore)&&Number.isFinite(numericMax)&&numericMax>0&&numericScore>=0&&numericScore<=numericMax){
    score=numericScore;maxScore=numericMax;
    percent=Math.round((numericScore/numericMax)*10000)/100;
    details.game_score=score;details.game_max_score=maxScore;details.game_percent=percent;
   }
  }else if(type==="speaking"){
   category="speaking";activityName=row.speaking_assessment===true?"ผลแบบทดสอบการพูด (Practice Only)":"ฝึกพูดภาษาจีน";status="practice_only";
   occurredAt=row.created_at||row.occurred_at||new Date().toISOString();
   details={phrase:row.phrase||"",pinyin:row.pinyin||"",translation:row.translation||"",recognized_text:row.recognized_text||"",method:row.method||"browser-speech-recognition",score_note:"คะแนนความตรงกันของข้อความเป็นการฝึกส่วนตัว ไม่ใช่คะแนนประเมินผลการเรียน"};
   const rawPracticeScore=row.score??row.speaking_practice_score??row.details?.speaking_practice_score;
   if(rawPracticeScore!==null&&rawPracticeScore!==undefined&&rawPracticeScore!==""&&Number.isFinite(Number(rawPracticeScore))){
    const practiceScore=Number(rawPracticeScore);
    if(practiceScore<0||practiceScore>100)throw new Error("คะแนนฝึกพูดอยู่นอกช่วงที่อนุญาต");
    details.speaking_practice_score=practiceScore;
   }
   if(row.speaking_assessment===true){
    const speakingScore=Number(row.speaking_test_score??row.details?.speaking_test_score);
    const speakingMax=Number(row.speaking_test_max_score??row.details?.speaking_test_max_score);
    const totalQuestions=Number(row.speaking_test_total_questions??row.details?.speaking_test_total_questions);
    const completedQuestions=Number(row.speaking_test_completed_questions??row.details?.speaking_test_completed_questions);
    if(!Number.isFinite(speakingScore)||!Number.isFinite(speakingMax)||speakingMax<=0||speakingMax>100||speakingScore<0||speakingScore>speakingMax)
     throw new Error("คะแนนแบบทดสอบการพูดไม่ถูกต้อง");
    if(!Number.isInteger(totalQuestions)||totalQuestions<1||totalQuestions>100||!Number.isInteger(completedQuestions)||completedQuestions<1||completedQuestions>totalQuestions)
     throw new Error("จำนวนข้อแบบทดสอบการพูดไม่ถูกต้อง");
    details.speaking_assessment=true;
    details.speaking_test_score=speakingScore;
    details.speaking_test_max_score=speakingMax;
    details.speaking_test_percent=Math.round(speakingScore/speakingMax*10000)/100;
    details.speaking_test_total_questions=totalQuestions;
    details.speaking_test_completed_questions=completedQuestions;
   }
  }else if(type==="listening"){
   category="example_audio";activityName="ฟังเสียงตัวอย่างภาษาจีน";status="listened";
   occurredAt=row.played_at||row.created_at||row.occurred_at||new Date().toISOString();
   details={phrase:row.phrase||"",pinyin:row.pinyin||"",translation:row.translation||"",phrase_key:row.phrase_key||"",source:row.source||"speaking-example"};
  }else if(type==="vocabulary_review"){
   const word=String(row.word||row.hanzi||"");if(!word||!["known","review"].includes(row.status))return null;
   category="vocabulary";activityName=word;status=row.status;
   occurredAt=row.updated_at||row.occurred_at||new Date().toISOString();details={word,status:row.status,source:row.source||"practice"};
  }else return null;
  return {user_id:account.id,lesson_id:lessonId,activity_type:type,activity_key:stableKey(type,row,index),activity_name:activityName,category,score,max_score:maxScore,percent, status,details,occurred_at:new Date(occurredAt).toISOString(),updated_at:new Date().toISOString()};
 }
 function legacyRows(type){
  if(!account)return [];
  const value=readJson(LEGACY[type]+account.id,type==="vocabulary_review"?{}:[]);
  if(type==="vocabulary_review"){
   if(!value||typeof value!=="object"||Array.isArray(value))return [];
   const rows=[];Object.entries(value).forEach(([lessonId,words])=>{if(!words||typeof words!=="object"||Array.isArray(words))return;Object.entries(words).forEach(([word,status])=>rows.push({lesson_id:lessonId,word,status}));});
   return rows;
  }
  return Array.isArray(value)?value.filter(x=>x&&typeof x==="object"):[];
 }
 function pendingKey(){return PENDING_PREFIX+(account?.id||"");}
 function getPending(){const value=readJson(pendingKey(),[]);return Array.isArray(value)?value:[];}
 function queuePending(row){const rows=getPending(),key=[row.lesson_id,row.activity_type,row.activity_key].join("|"),i=rows.findIndex(x=>[x.lesson_id,x.activity_type,x.activity_key].join("|")===key);if(i>=0)rows[i]=row;else rows.push(row);writeJson(pendingKey(),rows.slice(-500));}
 async function upsertBatch(rows,ignoreDuplicates){
  if(!rows.length)return {ok:true,count:0};
  for(let i=0;i<rows.length;i+=100){const batch=rows.slice(i,i+100);const {error}=await client.from(TABLE).upsert(batch,{onConflict:CONFLICT,ignoreDuplicates:!!ignoreDuplicates});if(error)return {ok:false,error,count:0};}
  return {ok:true,count:rows.length};
 }
 async function savePractice(type,input){
  const source=input||{},row=mapRecord(type,source,0);
  if(!row)throw new Error("ข้อมูลกิจกรรมฝึกไม่ครบหรือไม่รองรับ");
  const {data,error}=await client.rpc("record_practice_activity",{
   p_activity_type:row.activity_type,p_lesson_id:row.lesson_id,p_activity_key:row.activity_key,
   p_activity_name:row.activity_name,p_category:row.category,p_status:row.status,p_details:row.details
  });
  if(error)throw error;
  if(!data?.success)throw new Error(data?.message||"ไม่สามารถบันทึกกิจกรรมฝึกได้");
  const raw=data.activity||{};
  return decode(raw);
 }
 async function flushPending(){
  const rows=getPending();if(!rows.length)return {ok:true,count:0};
  if(accountRole==="student"){
   let count=0;
   for(const row of rows){
    if(!["game","speaking","listening","vocabulary_review"].includes(row.activity_type))continue;
    try{await savePractice(row.activity_type,{...row,lesson_id:row.lesson_id,game_type:row.category,word:row.details?.word||row.activity_name,status:row.status,phrase:row.details?.phrase,phrase_key:row.details?.phrase_key,pinyin:row.details?.pinyin,translation:row.details?.translation});count++;}catch(error){return {ok:false,error};}
   }
   writeJson(pendingKey(),[]);return {ok:true,count};
  }
  const result=await upsertBatch(rows,false);if(result.ok)writeJson(pendingKey(),[]);return result;
 }
 async function migrateLegacy(){
  if(!client||!account)return {ok:false,count:0,error:new Error("Activity store is not configured")};
  let total=0;
  for(const type of Object.keys(LEGACY)){
   const marker=MIGRATED_PREFIX+account.id+"-"+type;
   if(localStorage.getItem(marker)==="1")continue;
   const rawRows=legacyRows(type);
   if(type==="assessment"){
    // Existing browser-submitted scores predate server verification. Keep the local history,
    // but do not import them as trusted results or use them to unlock chapters.
    try{localStorage.setItem(marker,"1");}catch{}
    continue;
   }
   if(type==="lesson_completion"){
    try{localStorage.setItem(marker,"1");}catch{}
    continue;
   }
   if(accountRole==="student"){
    for(let i=0;i<rawRows.length;i++){
     try{await savePractice(type,rawRows[i]);total++;}catch(error){return {ok:false,count:total,error};}
    }
   }else{
    const mapped=rawRows.map((row,index)=>mapRecord(type,row,index)).filter(Boolean);
    const result=await upsertBatch(mapped,true);if(!result.ok)return {ok:false,count:total,error:result.error};total+=mapped.length;
   }
   try{localStorage.setItem(marker,"1");}catch{}
  }
  return {ok:true,count:total};
 }
 async function configure(supabaseClient,signedInUser){
  client=supabaseClient||null;account=signedInUser||null;configured=!!(client&&account?.id);
  if(!configured)return {ok:false,error:new Error("Missing Supabase client or user")};
  if(configuring)return configuring;
  configuring=(async()=>{
   const {data:profile,error:profileError}=await client.from("profiles").select("role").eq("id",account.id).maybeSingle();
   if(profileError)return {ok:false,error:profileError};
   accountRole=profile?.role||"student";
   const pending=await flushPending();if(!pending.ok)return pending;
   return await migrateLegacy();
  })();
  try{return await configuring;}finally{configuring=null;}
 }
 function recordFromInput(type,input){
  if(!account?.id)throw new Error("ยังไม่พบผู้ใช้ที่เข้าสู่ระบบ");
  const source=input||{},lessonId=String(source.lesson_id||"");if(!lessonId)throw new Error("ไม่พบรหัสบทเรียน");
  const row=mapRecord(type,{...source,lesson_id:lessonId,id:source.activity_key||source.id,word:source.word||source.details?.word},0);
  if(!row)throw new Error("ข้อมูลกิจกรรมไม่ครบหรือไม่รองรับ");
  if(source.activity_key)row.activity_key=String(source.activity_key);
  if(source.activity_name)row.activity_name=String(source.activity_name);
  if(source.category)row.category=String(source.category);
  return row;
 }
 async function save(type,input){
  if(!client||!account?.id)return {ok:false,error:new Error("ยังไม่ได้เชื่อมฐานข้อมูลกลาง")};
  if(type==="assessment"||type==="lesson_completion")return {ok:false,error:new Error("คะแนนแบบทดสอบและการยืนยันบทเรียนต้องผ่านการตรวจสอบจากฐานข้อมูล")};
  try{
   if(!STAFF_ROLES.has(accountRole)){
    const data=await savePractice(type,input);
    window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record:data}}));
    return {ok:true,data};
   }
   const row=recordFromInput(type,input);
   const {data,error}=await client.from(TABLE).upsert(row,{onConflict:CONFLICT}).select("*").single();
   if(error){queuePending(row);return {ok:false,error};}
   return {ok:true,data:decode(data)};
  }catch(error){return {ok:false,error};}
 }
 async function submitAssessment(lessonId,category,selectedIndexes){
  if(!client||!account?.id)return {ok:false,error:new Error("กรุณาเข้าสู่ระบบก่อนส่งแบบทดสอบ")};
  if(STAFF_ROLES.has(accountRole))return {ok:false,error:new Error("บัญชีครู/ผู้ดูแลระบบใช้โหมดตรวจบทเรียน ไม่บันทึกคะแนนนักเรียน")};
  try{
   const {data,error}=await client.rpc("submit_lesson_assessment",{p_lesson_id:String(lessonId),p_category:String(category),p_answers:selectedIndexes});
   if(error)throw error;
   if(!data?.success)throw new Error(data?.message||"ระบบตรวจคะแนนไม่สำเร็จ");
   const row={
    id:data.activity_id,user_id:account.id,lesson_id:String(lessonId),activity_type:"assessment",
    activity_key:data.activity_key,activity_name:data.category_name||category,category:String(category),
    score:Number(data.score),max_score:Number(data.max_score),percent:Number(data.percent),status:data.status,
    server_verified:true,answer_results:Array.isArray(data.answer_results)?data.answer_results:[],
    completed_at:data.occurred_at||new Date().toISOString(),occurred_at:data.occurred_at||new Date().toISOString()
   };
   window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record:row}}));
   return {ok:true,data:row};
  }catch(error){return {ok:false,error};}
 }
 async function confirmLessonCompletion(lessonId){
  if(!client||!account?.id)return {ok:false,error:new Error("กรุณาเข้าสู่ระบบก่อนยืนยันบทเรียน")};
  if(STAFF_ROLES.has(accountRole))return {ok:true,data:{success:true,already_confirmed:true,staff_preview:true}};
  try{
   const {data,error}=await client.rpc("confirm_lesson_completion",{p_lesson_id:String(lessonId)});
   if(error)throw error;
   if(!data?.success)throw new Error(data?.message||"ยังไม่ผ่านเกณฑ์การเรียนบทนี้");
   const row={id:data.activity_id,user_id:account.id,lesson_id:String(lessonId),activity_type:"lesson_completion",activity_key:"lesson-completion",activity_name:"ยืนยันเรียนบทนี้แล้ว",category:"lesson_completion",status:"confirmed",server_verified:true,details:{server_verified:true,required_categories:data.required_categories||[]},occurred_at:data.occurred_at||new Date().toISOString()};
   window.dispatchEvent(new CustomEvent("bird-activity-updated",{detail:{record:row}}));
   return {ok:true,data};
  }catch(error){return {ok:false,error};}
 }
 function decode(row){
  const details=row.details&&typeof row.details==="object"?row.details:{};
  const verified=details.server_verified===true;
  const common={
   ...details,id:row.activity_key,user_id:row.user_id,lesson_id:row.lesson_id,
   score:row.score===null?undefined:Number(row.score),max_score:row.max_score===null?undefined:Number(row.max_score),
   percent:row.percent===null?undefined:Number(row.percent),completed_at:row.occurred_at,created_at:row.occurred_at,status:row.status,
   server_verified:verified
  };
  if(row.activity_type==="assessment"){
   common.category=row.category||details.category;common.category_name=row.activity_name||details.category_name;
   if(!verified){common.score=undefined;common.max_score=undefined;common.percent=undefined;}
   common.answer_results=details.answer_results||[];
  }else if(row.activity_type==="game"){
   common.game_type=row.category||details.game_type;
   common.practice_only=true;
   const gameScore=details.game_score??details.score;
   const gameMax=details.game_max_score??details.max_score;
   const numericScore=Number(gameScore),numericMax=Number(gameMax);
   if(Number.isFinite(numericScore)&&Number.isFinite(numericMax)&&numericMax>0&&numericScore>=0&&numericScore<=numericMax){
    common.score=numericScore;common.max_score=numericMax;
    common.percent=Number.isFinite(Number(details.game_percent))?Number(details.game_percent):Math.round((numericScore/numericMax)*10000)/100;
   }
  }
  else if(row.activity_type==="speaking"){common.score=undefined;common.max_score=undefined;common.percent=undefined;common.practice_only=true;}
  else if(row.activity_type==="listening"){common.phrase=details.phrase||row.activity_name;common.phrase_key=details.phrase_key||"";common.pinyin=details.pinyin||"";common.translation=details.translation||"";common.played_at=row.occurred_at;}
  else if(row.activity_type==="vocabulary_review"){common.word=details.word||row.activity_name;common.status=row.status;}
  return common;
 }
 async function list(type,lessonId){
  if(!client||!account?.id)return [];
  let query=client.from(TABLE).select("*").eq("user_id",account.id);
  if(type)query=query.eq("activity_type",type);
  if(lessonId)query=query.eq("lesson_id",lessonId);
  const {data,error}=await query.order("occurred_at",{ascending:false}).limit(2000);
  if(error)throw error;
  return (data||[]).map(decode);
 }
 window.BirdActivityStore={configure,migrateLegacy,flushPending,save,list,submitAssessment,confirmLessonCompletion,isConfigured:()=>configured};
})();