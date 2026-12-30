/* BIRD CHINESE CLASS AI THAILAND — chapter assessments */
(function () {
  "use strict";

  // Assessment questions are loaded only from the authorized lesson record.
  // Answer keys and answer feedback are kept server-side and returned only after submission.


  const CATEGORIES = [
    {id:"vocabulary",name:"ทดสอบคำศัพท์",en:"Vocabulary Test",icon:"book",description:"ทบทวนคำศัพท์จากบทเรียน",color:"teal"},
    {id:"sentences",name:"ทดสอบประโยค",en:"Sentence Test",icon:"message",description:"ทำความเข้าใจประโยคหลัก",color:"amber"},
    {id:"listening",name:"ทดสอบการฟัง",en:"Listening Test",icon:"headphones",description:"ฟังเสียงแล้วเลือกความหมาย",color:"sky"},
    {id:"conversation",name:"ทดสอบบทสนทนา",en:"Conversation Test",icon:"users",description:"ฝึกถาม–ตอบตามบทสนทนา",color:"rose"},
    {id:"reading",name:"ทดสอบการอ่าน 阅读",en:"Reading Comprehension",icon:"reading",description:"อ่านบทสนทนาและจับใจความ",color:"green"}
  ];

  let root=null, userId="", availableLessons=[], lessonId="lesson-01", remoteHistory=null, remoteSpeakingHistory=null;
  let activeCategory=null, questionIndex=0, answers=[], locked=false, view="catalog";
  const speakingBackBoundRoots=new WeakSet();
  let speakingActivityListenerBound=false;

  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const chapter=()=>window.BirdCourseStore?.moduleData(lessonId,"assessment")||{title:"",tests:{}};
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
  function isVerifiedAssessment(row){
    const score=Number(row?.score),maxScore=Number(row?.max_score);
    const percent=row?.percent===null||row?.percent===undefined||row?.percent===""?NaN:Number(row.percent);
    return row?.server_verified===true&&Number.isFinite(score)&&Number.isFinite(maxScore)&&maxScore>0&&
      Number.isFinite(percent)&&["passed","needs_practice"].includes(row?.status);
  }
  function chapterHistory(){
    // Ignore pre-server legacy attempts: their empty scores must never appear as undefined/undefined.
    return readHistory().filter(x=>x.lesson_id===lessonId&&isVerifiedAssessment(x));
  }
  function speakingAssessmentHistory(){
    return (Array.isArray(remoteSpeakingHistory)?remoteSpeakingHistory:[])
      .filter(row=>row&&row.lesson_id===lessonId&&
        (row.speaking_assessment===true||row.details?.speaking_assessment===true))
      .map(row=>{
        const details=row.details&&typeof row.details==="object"?row.details:{};
        const scoreValue=row.speaking_test_score??details.speaking_test_score;
        const maxValue=row.speaking_test_max_score??details.speaking_test_max_score;
        const score=scoreValue===null||scoreValue===undefined||scoreValue===""?NaN:Number(scoreValue);
        const maxScore=maxValue===null||maxValue===undefined||maxValue===""?NaN:Number(maxValue);
        const storedPercent=row.speaking_test_percent??details.speaking_test_percent;
        const percent=storedPercent===null||storedPercent===undefined||storedPercent===""?
          (Number.isFinite(score)&&Number.isFinite(maxScore)&&maxScore>0?score/maxScore*100:NaN):Number(storedPercent);
        const completedQuestions=Number(row.speaking_test_completed_questions??details.speaking_test_completed_questions);
        const totalQuestions=Number(row.speaking_test_total_questions??details.speaking_test_total_questions);
        return {
          ...row,
          score,max_score:maxScore,
          percent:Number.isFinite(percent)?Math.max(0,Math.min(100,percent)):NaN,
          completed_questions:Number.isFinite(completedQuestions)?completedQuestions:null,
          total_questions:Number.isFinite(totalQuestions)?totalQuestions:null,
          completed_at:row.completed_at||row.occurred_at||row.created_at||""
        };
      })
      .filter(row=>Number.isFinite(row.score)&&row.score>=0&&Number.isFinite(row.max_score)&&row.max_score>0&&
        Number.isFinite(row.percent)&&row.percent>=0&&row.percent<=100)
      .sort((a,b)=>new Date(b.completed_at||0)-new Date(a.completed_at||0));
  }
  function categoryHistory(id){
    return chapterHistory().filter(x=>x.category===id);
  }
  function mergeSpeakingAssessmentActivity(row){
    if(!row||row.activity_type!=="speaking"||String(row.user_id||"")!==userId)return;
    const details=row.details&&typeof row.details==="object"?row.details:{};
    if(row.speaking_assessment!==true&&details.speaking_assessment!==true)return;
    const key=String(row.activity_key||row.id||"");
    if(!key)return;
    const list=Array.isArray(remoteSpeakingHistory)?remoteSpeakingHistory.slice():[];
    const index=list.findIndex(item=>String(item.activity_key||item.id||"")===key);
    const normalized={
      ...row,
      speaking_assessment:true,
      speaking_test_score:row.speaking_test_score??details.speaking_test_score,
      speaking_test_max_score:row.speaking_test_max_score??details.speaking_test_max_score,
      speaking_test_percent:row.speaking_test_percent??details.speaking_test_percent,
      speaking_test_completed_questions:row.speaking_test_completed_questions??details.speaking_test_completed_questions,
      speaking_test_total_questions:row.speaking_test_total_questions??details.speaking_test_total_questions
    };
    if(index>=0)list[index]=normalized;
    else list.unshift(normalized);
    remoteSpeakingHistory=list.sort((a,b)=>new Date(b.occurred_at||b.completed_at||0)-new Date(a.occurred_at||a.completed_at||0));
  }
  function bindSpeakingAssessmentRefresh(){
    if(!speakingActivityListenerBound&&typeof window!=="undefined"){
      window.addEventListener("bird-activity-updated",event=>mergeSpeakingAssessmentActivity(event.detail?.record));
      speakingActivityListenerBound=true;
    }
    if(!root||speakingBackBoundRoots.has(root))return;
    const host=root;
    speakingBackBoundRoots.add(host);
    // Reconnect the existing "Back to test list" action to the Test Center controller.
    // This keeps the speaking screen and its controls untouched while ensuring saved results refresh.
    host.addEventListener("click",event=>{
      const target=event.target?.nodeType===1?event.target:event.target?.parentElement;
      const button=target?.closest?.("[data-speaking-back]");
      if(!button||!host.contains(button))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      (async()=>{
        try{
          if(window.BirdActivityStore?.isConfigured()){
            remoteSpeakingHistory=await window.BirdActivityStore.list("speaking",lessonId);
          }
        }catch(error){
          toast("โหลดประวัติผลสอบพูดล่าสุดไม่สำเร็จ: "+(error.message||String(error)));
        }
        renderCatalog();
      })();
    },true);
  }
  function escapeDate(value){
    const date=new Date(value);
    return Number.isNaN(date.getTime())?"-":date.toLocaleString("th-TH",{dateStyle:"medium",timeStyle:"short"});
  }
  function toast(message){
    const node=root?.querySelector("[data-test-toast]");
    if(node){node.textContent=message;node.classList.add("show");}
  }
  function equalWeightSixSkillAverage(categoryRows=[],speakingRows=[]){
    const values=(categoryRows||[]).map(row=>Number(row?.percent))
      .filter(value=>Number.isFinite(value)&&value>=0&&value<=100);
    const latestSpeaking=speakingRows?.[0]||null;
    const speakingValue=Number(latestSpeaking?.percent);
    if(Number.isFinite(speakingValue)&&speakingValue>=0&&speakingValue<=100){
      values.push(speakingValue);
    }
    const total=CATEGORIES.length+1;
    const scoreSum=values.reduce((sum,value)=>sum+value,0);
    // Unassessed skills count as zero in the overall score; denominator is always six.
    const average=Math.round((scoreSum/total)*100)/100;
    return {average,completed:values.length,total};
  }
  function progressStats(){
    const all=chapterHistory().filter(row=>CATEGORIES.some(category=>category.id===row.category));
    const speakingRows=speakingAssessmentHistory();
    const latestSpeakingTest=speakingRows[0]||null;
    const speakingLatest=speakingRows.length?{
      score:latestSpeakingTest.score,
      max_score:latestSpeakingTest.max_score,
      percent:latestSpeakingTest.percent,
      attempts:speakingRows.length,
      completed_questions:latestSpeakingTest.completed_questions??null,
      total_questions:latestSpeakingTest.total_questions??null,
      completed_at:latestSpeakingTest.completed_at||""
    }:null;
    const latestByCategory=CATEGORIES.map(c=>categoryHistory(c.id).sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))[0]).filter(Boolean);
    const sixSkill=equalWeightSixSkillAverage(latestByCategory,speakingRows);
    const avg=sixSkill.average??0;
    const avgLabel=sixSkill.average===null?"—":sixSkill.average.toFixed(2)+"%";
    return {
      attempts:all.length+speakingRows.length,
      completed:latestByCategory.length,
      avg,avgLabel,
      skillCompleted:sixSkill.completed,skillTotal:sixSkill.total,
      latestByCategory,speakingAttempts:speakingRows.length,latestSpeakingTest,speakingLatest
    };
  }
  // Latest percent of each of the six skills, in card order; 0 when there is no result yet.
  const SKILL_IDS=[...CATEGORIES.map(category=>category.id),"speaking"];
  function skillPercents(s){
    return SKILL_IDS.map(id=>{
      const value=Number((id==="speaking"?s.speakingLatest:s.latestByCategory.find(row=>row.category===id))?.percent);
      return value>=0&&value<=100?value:0;
    });
  }
  // Bars and stars draw when first seen; after a test only the changed skill moves on from its last result.
  let shownScores={};
  function drawScores(s){
    if(!window.IntersectionObserver||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    const now=skillPercents(s);
    [".ex-grid",".ex-overall",".test-progress-overview"].forEach(name=>{
      const box=root.querySelector(name),last=shownScores[name];
      const from=last?.lessonId===lessonId?last.scores:null;
      if(!box||(from||now.map(()=>0)).every((value,i)=>value===now[i]))return;
      box.querySelectorAll("[data-ex-bar]").forEach(bar=>{
        const i=Number(bar.dataset.exBar);
        bar.style.setProperty("--from",(from?from[i]:0)/Number(bar.dataset.exShare)+"%");
        bar.style.setProperty("--i",from?0:i);
      });
      box.querySelectorAll("[data-ex-stars]").forEach(stars=>{
        const i=Number(stars.dataset.exStars);
        const before=!from?0:i<0?from.reduce((sum,value)=>sum+value,0)/from.length:from[i];
        stars.style.setProperty("--i",from||i<0?0:i);
        [...stars.children].forEach((star,n)=>star.style.setProperty("--fill-from",starFill(before,n)));
      });
      box.classList.add("is-drawing","is-waiting");
      const observer=new IntersectionObserver(entries=>{
        if(!entries.some(entry=>entry.isIntersecting))return;
        observer.disconnect();box.classList.remove("is-waiting");
        if(box.isConnected)shownScores[name]={lessonId,scores:now};
      },{threshold:.3});
      observer.observe(box);
    });
  }
  function skillBar(id,percent,share){
    return percent>0?'<span class="ex-bar ex-color-'+id+'" data-ex-bar="'+SKILL_IDS.indexOf(id)+'" data-ex-share="'+share+'" style="width:'+(percent/share).toFixed(2)+'%"></span>':"";
  }
  function chapterSelector(){
    return '<div class="test-chapter-select"><label for="testChapterSelect">เลือกบทเรียน</label><select id="testChapterSelect">'+
      availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(lessonId===x.id?"selected":"")+'>'+'บทที่ '+esc(x.number||String(Number(x.id.replace("lesson-",""))||0).padStart(2,"0"))+' · '+esc(x.title||window.BirdCourseStore?.get(x.id)?.title_zh||"")+'</option>').join("")+'</select></div>';
  }
  function progressPanel(){
    const s=progressStats(),categoryRows=s.latestByCategory.map(x=>{
      const cat=CATEGORIES.find(c=>c.id===x.category);
      return '<div class="test-history-row ex-color-'+esc(x.category)+'"><div><b>'+esc(cat?.name||x.category)+'</b><small>'+esc(x.score)+' / '+esc(x.max_score)+' คะแนน · '+escapeDate(x.completed_at)+'</small></div><strong>'+esc(x.percent)+'%</strong></div>';
    }).join("");
    const speaking=s.speakingLatest;
    const speakingRow=speaking?
      '<div class="test-history-row ex-color-speaking"><div><b>แบบทดสอบการพูด 口语</b><small>'+
      esc(speaking.score)+' / '+esc(speaking.max_score)+' คะแนน'+
      ' · คะแนนสอบครั้งล่าสุด · มีประวัติ '+esc(speaking.attempts)+' ครั้ง'+
      (speaking.completed_questions!==null&&speaking.total_questions!==null?' · ประเมิน '+esc(speaking.completed_questions)+' / '+esc(speaking.total_questions)+' ประโยค':'')+
      ' · '+escapeDate(speaking.completed_at)+' · Practice Only</small></div><strong>'+Math.round(speaking.percent)+'%</strong></div>':"";
    const rows=categoryRows+speakingRow;
    const speakingNote=s.speakingAttempts?' · ผลสอบพูด '+s.speakingAttempts+' ครั้ง':"";
    return '<section class="test-history-panel"><div class="test-history-heading"><h2>ประวัติการทำแบบทดสอบ ('+s.attempts+' ครั้ง)</h2><span>'+s.skillCompleted+'/'+s.skillTotal+' ทักษะที่มีผลล่าสุด'+speakingNote+'</span></div>'+
      '<div class="test-progress-overview"><div><small>คะแนนรวม 6 ทักษะ · น้ำหนักเท่ากันหมวดละ 1/6 · หมวดที่ยังไม่มีผลสอบนับเป็น 0</small><b>'+s.avgLabel+' · '+(s.skillCompleted<s.skillTotal?'สอบแล้ว '+s.skillCompleted+'/'+s.skillTotal+' หมวด':s.avg>=50?'ผ่าน ✓':'ยังไม่ผ่าน')+'</b></div><div class="test-progress-track ex-stack">'+skillPercents(s).map((percent,i)=>skillBar(SKILL_IDS[i],percent,SKILL_IDS.length)).join("")+'</div></div>'+
      (rows?'<div class="test-history-list">'+rows+'</div>':'<p class="test-empty-history">ยังไม่มีประวัติการสอบ</p>')+
      '<p class="test-save-note">คะแนนรวมใช้ผลสอบล่าสุดของ 5 หมวดหลักและผลสอบพูดครั้งล่าสุด โดยให้น้ำหนักแต่ละทักษะเท่ากัน · หมวดที่ยังไม่มีผลสอบนับเป็น 0 · สอบครบ 6 หมวดและคะแนนรวม 50% ขึ้นไป ถือว่าผ่าน</p></section>';
  }
  // ---- Page artwork (decorative only) ----
  const ART={
    bird:'<svg class="ex-bird" viewBox="0 0 170 132" aria-hidden="true"><path d="M28 132q0-44 46-44t46 44z" fill="#c8392e"/><path d="M66 90h16l-8 12z" fill="#f6c445"/><path d="M74 104v28" stroke="#f6c445" stroke-width="3" stroke-dasharray="4 6"/><path d="M34 112q-20-2-24-20l7-15q5-1 5 5l-1 9q12 0 20 9z" fill="#23303a"/><path d="M40 56q0-40 36-40t36 40-36 40-36-40z" fill="#23303a"/><path d="M58 58q0-27 24-27t24 27-24 29-24-29z" fill="#fffefa"/><circle cx="76" cy="50" r="7" fill="#23303a"/><circle cx="78.5" cy="47.5" r="2.5" fill="#fff"/><path d="M88 42q42-6 52 26-14-4-26 2-16 6-27-4z" fill="#f6b73c"/><path d="M87 66q14 9 28 3 12-4 25-1-14 14-32 12-16-2-21-14z" fill="#e5862f"/><path d="M126 48q12 7 14 20-9-3-17-1 6-10 3-19z" fill="#23303a"/><path d="M42 48Q44 10 76 10t34 32" fill="none" stroke="#e2574a" stroke-width="7" stroke-linecap="round"/><rect x="33" y="42" width="18" height="29" rx="8" fill="#e2574a"/><g transform="rotate(8 130 100)"><rect x="106" y="74" width="48" height="58" rx="6" fill="#2f8365"/><rect x="111" y="81" width="38" height="51" rx="3" fill="#fffefa"/><rect x="120" y="69" width="20" height="10" rx="4" fill="#c9a24a"/><g fill="none" stroke="#2f8365" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M116 93l3 3 6-6M116 107l3 3 6-6M116 121l3 3 6-6"/><path d="M131 94h13M131 108h13M131 122h13" stroke="#c3d8ca"/></g></g><path d="M112 114q-10-2-13 8 6 8 16 4z" fill="#23303a"/></svg>',
    scene:'<svg class="ex-scene" viewBox="0 0 520 130" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="M0 130Q90 62 170 100T320 64T450 78T520 62V130Z" fill="#cfe5d5"/><path d="M90 130Q180 86 260 112T400 96T520 92V130Z" fill="#a9d0b6"/><g class="ex-pagoda" transform="translate(-34 43) scale(.65)"><g fill="#b4513a"><path d="M398 46h48l-8-11h-32zM390 72h64l-10-13h-44zM382 100h80l-12-15h-56zM420 22h4v14h-4z"/></g><g fill="#f3d9a8"><path d="M408 46h28v13h-28zM402 72h40v13h-40zM396 100h52v24h-52z"/></g><path d="M415 107h14v17h-14z" fill="#8c3d2c"/></g><path d="M230 130Q330 112 410 122T520 116V130Z" fill="#86bb98"/></svg>',
    trophy:'<svg class="ex-trophy" viewBox="0 0 64 64" aria-hidden="true"><path d="M14 12H5c0 14 6 20 15 21M50 12h9c0 14-6 20-15 21" fill="none" stroke="#e2a51f" stroke-width="4"/><path d="M14 6h36v14c0 14-8 22-18 22S14 34 14 20z" fill="#f6c445"/><path d="M40 6h10v14c0 12-6 19-13 21 3-9 4-22 3-35z" fill="#e2a51f"/><path d="M28 41h8v9h-8z" fill="#c98a12"/><path d="M19 50h26v8H19z" fill="#8a5a2b"/><path d="M32 13l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#fff6d8"/></svg>',
    vocabulary:'<svg viewBox="0 0 72 60" aria-hidden="true"><path d="M36 12Q22 4 6 8v42q16-4 30 4 14-8 30-4V8q-16-4-30 4z" fill="#d97a35"/><path d="M36 13Q23 6 10 10v35q14-3 26 4 12-7 26-4V10q-13-4-26 3z" fill="#fff6e3"/><path d="M36 13v36" stroke="#e8c79a" stroke-width="2"/><text x="36" y="39" text-anchor="middle" font-size="25" font-weight="800" fill="#8a3f16" font-family="Noto Sans SC,Microsoft YaHei,sans-serif">词</text></svg>',
    sentences:'<svg viewBox="0 0 72 60" aria-hidden="true"><path d="M6 14h13a6 6 0 1 1 11 0h12v12a6 6 0 1 1 0 11v13H6z" fill="#3f9d72"/><path d="M45 22h8a5 5 0 1 1 9 0h6v30H45V39a8 8 0 0 0 0-10z" fill="#f0a23c"/></svg>',
    listening:'<svg viewBox="0 0 72 60" aria-hidden="true"><path d="M14 38V30a22 22 0 0 1 44 0v8" fill="none" stroke="#7a5bb5" stroke-width="6"/><rect x="7" y="32" width="15" height="23" rx="7" fill="#9b7bd4"/><rect x="50" y="32" width="15" height="23" rx="7" fill="#9b7bd4"/></svg>',
    conversation:'<svg viewBox="0 0 72 60" aria-hidden="true"><path d="M12 6h32a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8H24l-10 9v-9h-2a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8z" fill="#4a90d9"/><path d="M34 24h26a8 8 0 0 1 8 8v10a8 8 0 0 1-8 8h-1v8l-9-8H34a8 8 0 0 1-8-8V32a8 8 0 0 1 8-8z" fill="#a9b9f2" stroke="#fffefa" stroke-width="2"/><g fill="#33477a"><circle cx="38" cy="37" r="2.5"/><circle cx="47" cy="37" r="2.5"/><circle cx="56" cy="37" r="2.5"/></g></svg>',
    reading:'<svg viewBox="0 0 72 60" aria-hidden="true"><path d="M36 12Q22 4 6 8v42q16-4 30 4 14-8 30-4V8q-16-4-30 4z" fill="#2f8365"/><path d="M36 13Q23 6 10 10v35q14-3 26 4 12-7 26-4V10q-13-4-26 3z" fill="#fffefa"/><g fill="none" stroke="#8fc3a5" stroke-width="3" stroke-linecap="round"><path d="M16 19q8-1 14 2M16 28q8-1 14 2M16 37q8-1 14 2M56 19q-8-1-14 2M56 28q-8-1-14 2M56 37q-8-1-14 2"/></g></svg>',
    speaking:'<svg viewBox="0 0 72 60" aria-hidden="true"><rect x="26" y="3" width="20" height="33" rx="10" fill="#d9647a"/><path d="M30 13h12M30 20h12M30 27h12" stroke="#f6c3cd" stroke-width="2.5" stroke-linecap="round"/><path d="M18 26v2a18 18 0 0 0 36 0v-2M36 46v9M26 56h20" fill="none" stroke="#8c3a4c" stroke-width="4" stroke-linecap="round"/></svg>'
  };
  const CROWN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l-1-9 5 4 4-7 4 7 5-4-1 9zM4 19h16v2H4z" fill="currentColor"/></svg>';
  const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.7.9-4.9 4.6 1.2 6.7L12 17.5l-5.9 3.3 1.2-6.7L2.4 9.5l6.7-.9z" fill="currentColor"/></svg>';
  // Star rating: five stars of 20% each, filled to the exact percent. It only illustrates the saved score.
  // skill is the place in SKILL_IDS, or -1 for the overall score.
  const starFill=(percent,n)=>Math.max(0,Math.min(100,(percent-n*20)*5)).toFixed(1)+"%";
  function starRow(percent,skill){
    const value=percent>0?Math.min(100,percent):0;
    return '<div class="ex-stars" data-ex-stars="'+skill+'" role="img" aria-label="ได้ '+Number((value/20).toFixed(1))+' จาก 5 ดาว">'+
      [0,1,2,3,4].map(n=>'<i style="--fill:'+starFill(value,n)+';--n:'+n+'">'+STAR+'<b>'+STAR+'</b></i>').join("")+'</div>';
  }
  function categoryCard({id,name,note,result,percent,action}){
    return '<article class="ex-card ex-'+id+'">'+(percent>=100?'<span class="ex-crown" title="ได้เต็ม 100%">'+CROWN+'</span>':'')+
      '<div class="ex-icon">'+ART[id]+'</div><h3>'+name.replace(/([\u3400-\u9fff]+)/g,'<span lang="zh">$1</span>')+'</h3><p>'+note+'</p>'+
      '<div class="ex-result '+(result?'':'is-empty')+'">'+(result||'ยังไม่ได้สอบ')+'</div><div class="ex-track">'+skillBar(id,percent,1)+'</div>'+starRow(percent,SKILL_IDS.indexOf(id))+
      '<button type="button" class="test-start-button" '+action+' aria-label="'+(result?'สอบอีกครั้ง ':'เริ่มสอบ ')+name+'">'+(result?'สอบอีกครั้ง':'เริ่มสอบ')+'</button></article>';
  }
  function categoryCards(s){
    const speaking=s.speakingLatest;
    return '<div class="ex-grid">'+CATEGORIES.map(cat=>{
      const count=chapter().tests[cat.id].length;
      const latest=s.latestByCategory.find(row=>row.category===cat.id);
      return categoryCard({id:cat.id,name:cat.name,note:count+' ข้อ',action:'data-start-test="'+cat.id+'"',
        percent:latest?Number(latest.percent):NaN,
        result:latest?esc(latest.score)+'/'+esc(latest.max_score)+' ('+esc(latest.percent)+'%)':''});
    }).join("")+
      categoryCard({id:"speaking",name:"แบบทดสอบการพูด",note:"ประเมินการพูด",action:"data-start-speaking-assessment",
        percent:speaking?Number(speaking.percent):NaN,result:speaking?Math.round(speaking.percent)+'%':''})+'</div>';
  }
  function overallCard(s){
    const done=s.skillCompleted>=s.skillTotal,passed=done&&s.avg>=50;
    const line=(ok,text)=>'<li class="'+(ok?'ok':'')+'"><i aria-hidden="true">'+(ok?'✓':'')+'</i>'+text+'</li>';
    return '<aside class="ex-overall"><div class="ex-total">'+ART.trophy+'<div><small>ผลการทดสอบรวม</small><strong>'+s.avg+'%</strong>'+starRow(s.avg,-1)+'</div></div>'+
      '<ul>'+line(done,done?'ทำครบ '+s.skillTotal+' หมวด':'ทำแล้ว '+s.skillCompleted+' / '+s.skillTotal+' หมวด')+
      line(s.attempts>0,'สอบแล้ว '+s.attempts+' ครั้ง')+
      line(passed,passed?'ผ่านเกณฑ์รวม 50%':done?'ยังไม่ถึงเกณฑ์รวม 50%':'ผ่านเมื่อครบ 6 หมวด และรวม 50% ขึ้นไป')+'</ul></aside>';
  }

  function normalizeAudioHanzi(value){
    return String(value||"").normalize("NFC").replace(/[\s\u3000，。！？、；：,.!?;:'"“”‘’（）()【】\[\]…·—-]/g,"");
  }
  function pinyinForAssessmentQuestion(question){
    const direct=String(question?.pinyin||question?.p||"").trim();
    if(direct)return direct;
    const target=normalizeAudioHanzi(question?.audio||question?.hanzi||question?.h||"");
    if(!target)return "";
    const game=window.BirdCourseStore?.moduleData(lessonId,"game");
    const speaking=window.BirdCourseStore?.moduleData(lessonId,"speaking");
    const candidates=[
      ...(Array.isArray(speaking?.phrases)?speaking.phrases:[]),
      ...(Array.isArray(game?.sentences)?game.sentences:[]),
      ...(Array.isArray(game?.vocab)?game.vocab:[])
    ];
    const match=candidates.find(item=>normalizeAudioHanzi(item?.h||item?.hanzi||item?.audio||"")===target);
    return String(match?.p||match?.pinyin||"").trim();
  }
  function playAssessmentAudio(question,button){
    const hanzi=String(question?.audio||question?.hanzi||question?.h||"").trim();
    const pinyin=pinyinForAssessmentQuestion(question);
    if(!hanzi){toast("ไม่พบข้อความภาษาจีนของเสียงตัวอย่าง");return false;}
    const mobilePlayer=window.BirdMobilePinyinAudio;
    const userAgent=String(window.navigator?.userAgent||"");
    const isMobile=/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)||
      Boolean(mobilePlayer?.isMobileAudioDevice?.());
    if(isMobile){
      if(!pinyin){toast("ไม่พบพินอินของประโยคนี้ จึงไม่สามารถเปิดเสียงสำรองได้");return false;}
      if(typeof mobilePlayer?.playPinyinFallback!=="function"){
        toast("เครื่องเล่นเสียง Mandarin สำหรับมือถือยังโหลดไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ");
        return false;
      }
      try{
        const playback=mobilePlayer.playPinyinFallback(pinyin,button,{hanzi,rate:1.0});
        Promise.resolve(playback).then(ok=>{
          if(!ok)toast("ไฟล์เสียง Mandarin โหลดไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
        }).catch(()=>toast("เปิดไฟล์เสียง Mandarin ไม่สำเร็จ กรุณาลองอีกครั้ง"));
        return true;
      }catch(error){
        toast("เริ่มเล่นเสียง Mandarin ไม่สำเร็จ กรุณาลองอีกครั้ง");
        return false;
      }
    }
    if(window.BirdChineseAudio?.speak){
      return window.BirdChineseAudio.speak(hanzi,button,{hanzi,pinyin,rate:1.0,onStatus:message=>toast(message)});
    }
    toast("ยังไม่พบระบบเสียงภาษาจีน");
    return false;
  }

  function renderCatalog(){
    view="catalog";activeCategory=null;locked=false;
    const s=progressStats();
    root.innerHTML='<section class="ex-hero"><header class="ex-banner">'+ART.scene+ART.bird+'<div class="ex-title"><h1>แบบทดสอบท้ายบท — <span>บทที่ '+(String(lessonNumber()))+': <span lang="zh">'+esc(chapter().title)+'</span></span></h1><p>ทดสอบให้ครบทุกหมวด รับคะแนนและสะสมดาว · สอบซ้ำได้ ระบบบันทึกผลทุกครั้ง</p></div>'+chapterSelector()+'</header>'+
      '<div class="ex-board">'+categoryCards(s)+overallCard(s)+'</div></section>'+progressPanel()+
      '<div class="test-toast" data-test-toast role="status" aria-live="polite"></div>';
    drawScores(s);
    root.querySelector("#testChapterSelect").addEventListener("change",e=>{lessonId=e.target.value;renderCatalog();});
    root.querySelectorAll("[data-start-test]").forEach(button=>button.addEventListener("click",()=>startTest(button.dataset.startTest)));
    root.querySelector("[data-start-speaking-assessment]")?.addEventListener("click",()=>{
      if(window.BirdSpeaking?.mountAssessment)window.BirdSpeaking.mountAssessment(root,availableLessons,userId,async()=>{
        try{
          if(window.BirdActivityStore?.isConfigured())remoteSpeakingHistory=await window.BirdActivityStore.list("speaking");
        }catch(error){toast("โหลดประวัติผลสอบพูดล่าสุดไม่สำเร็จ: "+(error.message||String(error)));}
        renderCatalog();
      },lessonId);
      else toast("ระบบแบบทดสอบการพูดยังไม่พร้อม กรุณาโหลดหน้าใหม่");
    });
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
    root.querySelector("[data-test-audio]")?.addEventListener("click",event=>{
      const question=bank()[questionIndex];
      if(question)playAssessmentAudio(question,event.currentTarget);
    });
  }

  function startTest(category){
    if(!chapter().tests[category]?.length)return;
    activeCategory=category;questionIndex=0;answers=[];renderQuestion();
  }
  function chooseAnswer(index){
    if(locked)return;
    const q=bank()[questionIndex];
    if(!q||!Array.isArray(q.choices)||index<0||index>=q.choices.length)return;
    answers[questionIndex]={selected:index};
    locked=true;
    root.querySelectorAll("[data-answer]").forEach((button,i)=>{
      button.disabled=true;
      if(i===index)button.classList.add("is-selected");
    });
    const feedback=root.querySelector("[data-test-feedback]");
    feedback.className="test-answer-feedback";
    feedback.textContent="บันทึกคำตอบแล้ว · กดข้อต่อไปเพื่อส่งคำตอบ";
    root.querySelector("[data-test-next]").disabled=false;
  }
  function nextQuestion(){
    if(!locked)return;
    if(questionIndex<bank().length-1){questionIndex++;renderQuestion();return;}
    finishTest();
  }
  async function finishTest(){
    const questions=bank();
    if(!questions.length||answers.length!==questions.length||answers.some(item=>!Number.isInteger(item?.selected))){
      toast("กรุณาตอบคำถามให้ครบก่อนส่งแบบทดสอบ");
      return;
    }
    const store=window.BirdActivityStore;
    if(!store?.isConfigured()||typeof store.submitAssessment!=="function"){
      toast("ระบบตรวจคะแนนยังไม่พร้อม กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง");
      return;
    }
    const submitButton=root.querySelector("[data-test-next]");
    if(submitButton){submitButton.disabled=true;submitButton.textContent="กำลังตรวจคำตอบอย่างปลอดภัย…";}
    const result=await store.submitAssessment(lessonId,activeCategory,answers.map(item=>item.selected));
    if(!result?.ok){
      toast(result?.error?.message||"ส่งแบบทดสอบไม่สำเร็จ กรุณาลองอีกครั้ง");
      if(submitButton){submitButton.disabled=false;submitButton.textContent="ส่งคำตอบอีกครั้ง";}
      return;
    }
    const row={
      ...result.data,
      lesson_id:lessonId,
      lesson_title:chapter().title,
      category:activeCategory,
      category_name:CATEGORIES.find(c=>c.id===activeCategory)?.name,
      completed_at:result.data.completed_at||result.data.occurred_at||new Date().toISOString()
    };
    try{remoteHistory=await store.list("assessment");}catch{}
    renderResult(row);
  }
  function renderResult(row){
    view="result";
    const passed=row.passed===true||row.status==="passed"||Number(row.percent)>=50;
    const answerResults=Array.isArray(row.answer_results)?row.answer_results:(Array.isArray(row.details?.answer_results)?row.details.answer_results:[]);
    const detail=bank().map((q,i)=>{
      const result=answerResults[i]||{};
      const correct=result.correct===true;
      const feedback=result.feedback||"";
      return '<div class="test-result-row"><div><b>ข้อ '+(i+1)+'</b><span>'+esc(q.prompt)+'</span>'+(feedback?'<small>'+esc(feedback)+'</small>':"")+'</div><strong class="'+(correct?'correct':'incorrect')+'">'+(correct?'ถูก':'ผิด')+'</strong></div>';
    }).join("");
    root.innerHTML='<section class="test-result-panel"><div class="test-result-icon">'+(passed?"🏆":"📘")+'</div><h1>'+(passed?"ยินดีด้วย!":"ทำแบบทดสอบเสร็จแล้ว")+'</h1><p>'+esc(row.category_name)+' · บทที่ '+(String(lessonNumber()))+' '+esc(row.lesson_title)+'</p>'+
      '<div class="test-score-circle"><strong>'+row.percent+'%</strong><span>'+row.score+' / '+row.max_score+' คะแนน</span></div>'+
      '<div class="test-result-status '+(passed?"passed":"needs-practice")+'">'+(passed?"ผ่านเกณฑ์ 50%":"ยังไม่ถึงเกณฑ์ 50% สามารถสอบซ้ำได้")+'</div>'+
      '<div class="test-result-review"><h2>สรุปคำตอบ</h2>'+detail+'</div>'+
      '<div class="test-result-actions"><button type="button" class="test-secondary-button" data-retry>สอบหมวดนี้อีกครั้ง</button><button type="button" class="test-primary-button" data-to-catalog>กลับหน้ารวมแบบทดสอบ</button></div>'+
      '<p class="test-save-note">ระบบตรวจคำตอบและบันทึกคะแนนจากฐานข้อมูลกลาง คะแนนนี้ใช้ปลดล็อกบทถัดไปตามเกณฑ์ที่กำหนด</p></section>';
    root.querySelector("[data-retry]").addEventListener("click",()=>startTest(row.category));
    root.querySelector("[data-to-catalog]").addEventListener("click",renderCatalog);
  }

  async function mount(target,lessons,user){
    root=target;userId=String(user?.id||user||"");remoteHistory=null;remoteSpeakingHistory=null;shownScores={};
    bindSpeakingAssessmentRefresh();
    availableLessons=Array.isArray(lessons)?lessons:[];
    if(window.BirdCourseDefaultLessonId&&availableLessons.some(x=>x.id===window.BirdCourseDefaultLessonId))lessonId=window.BirdCourseDefaultLessonId;
    window.BirdCourseDefaultLessonId="";
    if(!availableLessons.some(x=>x.id===lessonId))lessonId=availableLessons[0]?.id||"lesson-01";
    if(window.BirdActivityStore?.isConfigured()){
      const [assessmentResult,speakingResult]=await Promise.allSettled([
        window.BirdActivityStore.list("assessment"),
        window.BirdActivityStore.list("speaking")
      ]);
      if(assessmentResult.status==="fulfilled")remoteHistory=assessmentResult.value;
      else toast("อ่านผลสอบ 5 หมวดจากฐานข้อมูลไม่ได้: "+(assessmentResult.reason?.message||String(assessmentResult.reason)));
      if(speakingResult.status==="fulfilled")remoteSpeakingHistory=speakingResult.value;
      else toast("อ่านประวัติผลสอบพูดไม่ได้: "+(speakingResult.reason?.message||String(speakingResult.reason)));
    }
    renderCatalog();
  }
  window.BirdTests={mount};
})();