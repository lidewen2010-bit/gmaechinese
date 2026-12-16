/* BIRD CHINESE CLASS AI THAILAND — Central course lesson catalogue */
(function(){
 "use strict";
 let client=null,user=null,rows=[],configured=false,loading=null;
 function asDashboardLesson(row){
  const n=Number(row.lesson_number);
  return {
   id:row.id,
   number:String(n).padStart(2,"0"),
   title:row.title_zh||("บทที่ "+n),
   pinyin:row.subtitle_pinyin||"",
   en:row.title_en||"",
   description:row.description||row.title_th||"",
   date:row.lesson_date?new Date(row.lesson_date+"T00:00:00").toLocaleDateString("th-TH",{day:"numeric",month:"long",year:"numeric"}):"",
   url:"lesson.html?lesson="+encodeURIComponent(row.id),
   video:row.video_id||"",
   status:row.status,
   unit_number:row.unit_number,
   unit_title:row.unit_title,
   title_th:row.title_th||"",
   content:row.content||{}
  };
 }
 async function reload(){
  if(!client||!user?.id)throw new Error("กรุณาเข้าสู่ระบบก่อนโหลดบทเรียน");
  const {data,error}=await client.from("course_lessons").select("*").order("lesson_number",{ascending:true});
  if(error)throw error;
  rows=Array.isArray(data)?data:[];
  return rows;
 }
 async function configure(supabaseClient,signedInUser){
  client=supabaseClient||null;user=signedInUser||null;configured=!!(client&&user?.id);
  if(!configured)return {ok:false,error:new Error("Missing Supabase client or user")};
  if(loading)return loading;
  loading=(async()=>{try{await reload();return {ok:true,count:rows.length};}catch(error){return {ok:false,error};}})();
  try{return await loading;}finally{loading=null;}
 }
 function list(options={}){
  const includeDrafts=!!options.includeDrafts;
  return rows.filter(x=>includeDrafts||x.status==="published").slice();
 }
 function get(id){return rows.find(x=>x.id===String(id))||null;}
 function dashboardLessons(options={}){
  return list(options).map(asDashboardLesson);
 }
 function moduleData(id,key){
  const row=get(id);
  return row?.content&&typeof row.content==="object"?row.content[key]||null:null;
 }
 function save(row){
  if(!configured||!client)return Promise.reject(new Error("Course store is not configured"));
  return client.from("course_lessons").upsert(row,{onConflict:"id"}).select("*").single().then(({data,error})=>{
   if(error)throw error;
   const i=rows.findIndex(x=>x.id===data.id);
   if(i>=0)rows[i]=data;else rows.push(data);
   rows.sort((a,b)=>Number(a.lesson_number)-Number(b.lesson_number));
   window.dispatchEvent(new CustomEvent("bird-course-updated",{detail:{id:data.id,status:data.status}}));
   return data;
  });
 }
 async function updateStatus(id,status){
  if(!configured||!client)throw new Error("Course store is not configured");
  const {data,error}=await client.from("course_lessons").update({status,updated_by:user.id}).eq("id",id).select("*").single();
  if(error)throw error;
  const i=rows.findIndex(x=>x.id===id);
  if(i>=0)rows[i]=data;
  window.dispatchEvent(new CustomEvent("bird-course-updated",{detail:{id,status}}));
  return data;
 }
 window.BirdCourseStore={
  configure,reload,list,get,dashboardLessons,moduleData,save,updateStatus,
  isConfigured:()=>configured
 };
})();