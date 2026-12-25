/* BIRD CHINESE CLASS AI THAILAND — secure lesson catalogue and gated content */
(function(){
 "use strict";
 let client=null,user=null,rows=[],configured=false,loading=null;
 function asDashboardLesson(row){
  const n=Number(row.lesson_number);
  return {
   id:row.id,
   number:String(n).padStart(2,"0"),
   lesson_number:n,
   title:row.title_zh||("บทที่ "+n),
   title_zh:row.title_zh||("บทที่ "+n),
   title_th:row.title_th||"",
   pinyin:row.subtitle_pinyin||"",
   subtitle_pinyin:row.subtitle_pinyin||"",
   en:row.title_en||"",
   title_en:row.title_en||"",
   description:row.description||row.title_th||"",
   date:row.lesson_date?new Date(row.lesson_date+"T00:00:00").toLocaleDateString("th-TH",{day:"numeric",month:"long",year:"numeric"}):"",
   lesson_date:row.lesson_date||null,
   url:"lesson.html?lesson="+encodeURIComponent(row.id),
   video:row.video_id||"",
   video_id:row.video_id||"",
   status:row.status,
   unit_number:row.unit_number,
   unit_title:row.unit_title,
   can_access:row.can_access===true,
   access_reason:row.access_reason||"",
   content:row.content&&typeof row.content==="object"?row.content:null
  };
 }
 async function reload(onCatalog){
  if(!client||!user?.id)throw new Error("กรุณาเข้าสู่ระบบก่อนโหลดบทเรียน");
  let early=false;
  const catalogRequest=client.rpc("get_course_lesson_catalog",{p_target_user_id:null}).then(result=>{
   // First load only: the lesson list is small, so offer it before the full content arrives.
   if(onCatalog&&!rows.length&&!result.error&&result.data?.length){
    rows=result.data.map(item=>({...item,content:null})).sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number));
    early=true;
    try{onCatalog();}catch(error){console.warn("Early lesson list failed",error);}
   }
   return result;
  });
  const [{data:catalog,error:catalogError},{data:contentRows,error:contentError}]=await Promise.all([
   catalogRequest,
   client.from("course_lessons").select("*").order("lesson_number",{ascending:true})
  ]);
  if(catalogError)throw catalogError;
  if(contentError){if(early)rows=[];throw contentError;}
  const contentById=new Map((contentRows||[]).map(row=>[row.id,row]));
  rows=(catalog||[]).map(item=>{
   const full=contentById.get(item.id);
   return {...item,content:full?.content&&typeof full.content==="object"?full.content:null,
    version:full?.version??item.version,updated_at:full?.updated_at??item.updated_at};
  }).sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number));
  return rows;
 }
 async function configure(supabaseClient,signedInUser,onCatalog){
  client=supabaseClient||null;user=signedInUser||null;configured=!!(client&&user?.id);
  if(!configured)return {ok:false,error:new Error("Missing Supabase client or user")};
  if(loading)return loading;
  loading=(async()=>{try{await reload(onCatalog);return {ok:true,count:rows.length};}catch(error){return {ok:false,error};}})();
  try{return await loading;}finally{loading=null;}
 }
 function list(options={}){
  const includeDrafts=!!options.includeDrafts;
  return rows.filter(x=>includeDrafts||x.status==="published").slice();
 }
 function get(id){return rows.find(x=>x.id===String(id))||null;}
 function dashboardLessons(options={}){return list(options).map(asDashboardLesson);}
 function moduleData(id,key){
  const row=get(id);
  return row?.content&&typeof row.content==="object"?row.content[key]||null:null;
 }
 function save(row){
  if(!configured||!client)return Promise.reject(new Error("Course store is not configured"));
  return client.from("course_lessons").upsert(row,{onConflict:"id"}).select("*").single().then(async({data,error})=>{
   if(error)throw error;
   await reload();
   window.dispatchEvent(new CustomEvent("bird-course-updated",{detail:{id:data.id,status:data.status}}));
   return data;
  });
 }
 async function updateStatus(id,status){
  if(!configured||!client)throw new Error("Course store is not configured");
  const {data,error}=await client.from("course_lessons").update({status,updated_by:user.id}).eq("id",id).select("*").single();
  if(error)throw error;
  await reload();
  window.dispatchEvent(new CustomEvent("bird-course-updated",{detail:{id,status}}));
  return data;
 }
 window.BirdCourseStore={configure,reload:()=>reload(),list,get,dashboardLessons,moduleData,save,updateStatus,isConfigured:()=>configured};
})();