/* BIRD CHINESE CLASS AI THAILAND — Central student activity store */
(function(){
  "use strict";
  const TABLE="student_activity_records";
  const CONFLICT="user_id,lesson_id,activity_type,activity_key";
  let client=null, account=null, configured=false, configuring=null;
  const LEGACY={
    assessment:"bird-assessment-history-v1-",
    game:"bird-game-attempts-",
    speaking:"bird-speaking-history-v1-",
    listening:"bird-listening-history-v1-",
    vocabulary_review:"bird-vocabulary-review-v1-"
  };
  const PENDING_PREFIX="bird-activity-pending-v1-";
  const MIGRATED_PREFIX="bird-activity-migrated-v1-";

  function readJson(key,fallback){
    try{
      const value=JSON.parse(localStorage.getItem(key)||"null");
      return value===null?fallback:value;
    }catch{return fallback;}
  }
  function writeJson(key,value){
    try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
  }
  function hash(value){
    let h=2166136261;
    for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619);}
    return (h>>>0).toString(36);
  }
  function numberOrNull(value){
    if(value===null||value===undefined||value==="")return null;
    const n=Number(value);
    return Number.isFinite(n)?n:null;
  }
  function stableKey(type,row,index){
    if(type==="vocabulary_review")return "word:"+String(row.word||row.hanzi||"");
    if(type==="lesson_completion")return "lesson-completion";
    if(row.id)return String(row.id);
    const raw=JSON.stringify(row);
    return "legacy:"+hash(raw)+":"+index;
  }
  function mapRecord(type,row,index){
    const lessonId=String(row.lesson_id||"");
    if(!lessonId)return null;
    let activityName="",category=null,score=null,maxScore=null,percent=null,status=null,occurredAt=null,details=row;
    if(type==="assessment"){
      category=String(row.category||"");
      activityName=String(row.category_name||category||"แบบทดสอบ");
      score=numberOrNull(row.score);maxScore=numberOrNull(row.max_score);percent=numberOrNull(row.percent);
      status=percent===null?null:(percent>=80?"passed":"needs_practice");
      occurredAt=row.completed_at||row.occurred_at||new Date().toISOString();
    }else if(type==="game"){
      category=String(row.game_type||row.category||"game");
      activityName="เกม · "+category;
      score=numberOrNull(row.score);maxScore=numberOrNull(row.max_score);
      percent=score!==null&&maxScore>0?Math.round(score/maxScore*100):null;
      status="completed";occurredAt=row.completed_at||row.occurred_at||new Date().toISOString();
    }else if(type==="speaking"){
      category="speaking";activityName="ฝึกพูดภาษาจีน";
      score=numberOrNull(row.score);maxScore=100;percent=score;
      status=score===null?null:"scored";
      occurredAt=row.created_at||row.occurred_at||new Date().toISOString();
    }else if(type==="listening"){
      category="example_audio";activityName="ฟังเสียงตัวอย่างภาษาจีน";
      status="listened";
      occurredAt=row.played_at||row.created_at||row.occurred_at||new Date().toISOString();
      details={phrase:row.phrase||"",pinyin:row.pinyin||"",translation:row.translation||"",phrase_key:row.phrase_key||"",source:row.source||"speaking-example"};
    }else if(type==="lesson_completion"){
      category="lesson_completion";activityName="ยืนยันเรียนบทนี้แล้ว";status="confirmed";
      occurredAt=row.completed_at||row.occurred_at||new Date().toISOString();
      details={assessment_accessed:true,confirmed_at:occurredAt,source:"lesson-page"};
    }else if(type==="vocabulary_review"){
      const word=String(row.word||row.hanzi||"");
      if(!word||!["known","review"].includes(row.status))return null;
      category="vocabulary";activityName=word;status=row.status;
      occurredAt=row.updated_at||row.occurred_at||new Date().toISOString();
      details={word,status:row.status,source:row.source||"legacy-local-storage"};
    }else return null;
    const key=stableKey(type,row,index);
    return {
      user_id:account.id,
      lesson_id:lessonId,
      activity_type:type,
      activity_key:key,
      activity_name:activityName,
      category,
      score,
      max_score:maxScore,
      percent,
      status,
      details:details||{},
      occurred_at:new Date(occurredAt).toISOString(),
      updated_at:new Date().toISOString()
    };
  }
  function legacyRows(type){
    if(!account)return [];
    const value=readJson(LEGACY[type]+account.id,type==="vocabulary_review"?{}:[]);
    if(type==="vocabulary_review"){
      if(!value||typeof value!=="object"||Array.isArray(value))return [];
      const rows=[];
      Object.entries(value).forEach(([lessonId,words])=>{
        if(!words||typeof words!=="object"||Array.isArray(words))return;
        Object.entries(words).forEach(([word,status])=>{
          rows.push({lesson_id:lessonId,word,status});
        });
      });
      return rows;
    }
    return Array.isArray(value)?value.filter(x=>x&&typeof x==="object"):[];
  }
  function pendingKey(){return PENDING_PREFIX+(account?.id||"");}
  function getPending(){const value=readJson(pendingKey(),[]);return Array.isArray(value)?value:[];}
  function queuePending(row){
    const rows=getPending();
    const key=[row.lesson_id,row.activity_type,row.activity_key].join("|");
    const index=rows.findIndex(x=>[x.lesson_id,x.activity_type,x.activity_key].join("|")===key);
    if(index>=0)rows[index]=row;else rows.push(row);
    writeJson(pendingKey(),rows.slice(-500));
  }
  async function upsertBatch(rows,ignoreDuplicates){
    if(!rows.length)return {ok:true,count:0};
    for(let i=0;i<rows.length;i+=100){
      const batch=rows.slice(i,i+100);
      const {error}=await client.from(TABLE).upsert(batch,{
        onConflict:CONFLICT,
        ignoreDuplicates:!!ignoreDuplicates
      });
      if(error)return {ok:false,error,count:0};
    }
    return {ok:true,count:rows.length};
  }
  async function flushPending(){
    const rows=getPending();
    if(!rows.length)return {ok:true,count:0};
    const result=await upsertBatch(rows,false);
    if(result.ok)writeJson(pendingKey(),[]);
    return result;
  }
  async function migrateLegacy(){
    if(!client||!account)return {ok:false,count:0,error:new Error("Activity store is not configured")};
    let total=0;
    for(const type of Object.keys(LEGACY)){
      const marker=MIGRATED_PREFIX+account.id+"-"+type;
      if(localStorage.getItem(marker)==="1")continue;
      const rawRows=legacyRows(type);
      const mapped=rawRows.map((row,index)=>mapRecord(type,row,index)).filter(Boolean);
      const result=await upsertBatch(mapped,true);
      if(!result.ok)return {ok:false,count:total,error:result.error};
      try{localStorage.setItem(marker,"1");}catch{}
      total+=mapped.length;
    }
    return {ok:true,count:total};
  }
  async function configure(supabaseClient,signedInUser){
    client=supabaseClient||null;account=signedInUser||null;configured=!!(client&&account?.id);
    if(!configured)return {ok:false,error:new Error("Missing Supabase client or user")};
    if(configuring)return configuring;
    configuring=(async()=>{
      const pending=await flushPending();
      if(!pending.ok)return pending;
      return await migrateLegacy();
    })();
    try{return await configuring;}finally{configuring=null;}
  }
  function recordFromInput(type,input){
    if(!account?.id)throw new Error("ยังไม่พบผู้ใช้ที่เข้าสู่ระบบ");
    const source=input||{},lessonId=String(source.lesson_id||"");
    if(!lessonId)throw new Error("ไม่พบรหัสบทเรียน จึงยังบันทึกกิจกรรมไม่ได้");
    const details=source.details&&typeof source.details==="object"?source.details:source;
    const mapped=mapRecord(type,{
      ...source,
      ...details,
      lesson_id:lessonId,
      id:source.activity_key||source.id,
      word:source.word||details.word,
      status:source.status||details.status
    },0);
    if(!mapped)throw new Error("ข้อมูลกิจกรรมไม่ครบหรือไม่รองรับ");
    if(source.activity_key)mapped.activity_key=String(source.activity_key);
    if(source.activity_name)mapped.activity_name=String(source.activity_name);
    if(source.category)mapped.category=String(source.category);
    if(source.details)mapped.details=source.details;
    return mapped;
  }
  async function save(type,input){
    if(!client||!account?.id)return {ok:false,error:new Error("ยังไม่ได้เชื่อมฐานข้อมูลกลาง")};
    try{
      const row=recordFromInput(type,input);
      const {data,error}=await client.from(TABLE).upsert(row,{onConflict:CONFLICT}).select("*").single();
      if(error){queuePending(row);return {ok:false,error};}
      return {ok:true,data};
    }catch(error){return {ok:false,error};}
  }
  function decode(row){
    const details=row.details&&typeof row.details==="object"?row.details:{};
    const common={
      ...details,
      id:row.activity_key,
      user_id:row.user_id,
      lesson_id:row.lesson_id,
      score:row.score===null?details.score:Number(row.score),
      max_score:row.max_score===null?details.max_score:Number(row.max_score),
      percent:row.percent===null?details.percent:Number(row.percent),
      completed_at:row.occurred_at,
      created_at:row.occurred_at,
      status:row.status
    };
    if(row.activity_type==="assessment"){
      common.category=row.category||details.category;
      common.category_name=row.activity_name||details.category_name;
    }else if(row.activity_type==="game"){
      common.game_type=row.category||details.game_type;
    }else if(row.activity_type==="speaking"){
      common.score=numberOrNull(row.score);
    }else if(row.activity_type==="listening"){
      common.phrase=details.phrase||row.activity_name;
      common.phrase_key=details.phrase_key||"";
      common.pinyin=details.pinyin||"";
      common.translation=details.translation||"";
      common.played_at=row.occurred_at;
    }else if(row.activity_type==="vocabulary_review"){
      common.word=details.word||row.activity_name;
      common.status=row.status;
    }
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
  window.BirdActivityStore={
    configure,
    migrateLegacy,
    flushPending,
    save,
    list,
    isConfigured:()=>configured
  };
})();