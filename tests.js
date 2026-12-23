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
    const speakingValues=(speakingRows||[]).map(row=>Number(row?.percent))
      .filter(value=>Number.isFinite(value)&&value>=0&&value<=100);
    if(speakingValues.length){
      values.push(speakingValues.reduce((sum,value)=>sum+value,0)/speakingValues.length);
    }
    const average=values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
    return {
      average:average===null?null:Math.round(average*100)/100,
      completed:values.length,
      total:CATEGORIES.length+1
    };
  }
  function progressStats(){
    const all=chapterHistory().filter(row=>CATEGORIES.some(category=>category.id===row.category));
    const speakingRows=speakingAssessmentHistory();
    const latestSpeakingTest=speakingRows[0]||null;
    const speakingAverage=speakingRows.length?{
      score:speakingRows.reduce((sum,row)=>sum+Number(row.score),0)/speakingRows.length,
      max_score:speakingRows.reduce((sum,row)=>sum+Number(row.max_score),0)/speakingRows.length,
      percent:speakingRows.reduce((sum,row)=>sum+Number(row.percent),0)/speakingRows.length,
      attempts:speakingRows.length,
      completed_questions:latestSpeakingTest?.completed_questions??null,
      total_questions:latestSpeakingTest?.total_questions??null,
      completed_at:latestSpeakingTest?.completed_at||"",
      latest_percent:latestSpeakingTest?.percent??null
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
      latestByCategory,speakingAttempts:speakingRows.length,latestSpeakingTest,speakingAverage
    };
  }
  function chapterSelector(){
    return '<div class="test-chapter-select"><label for="testChapterSelect">เลือกบทเรียน</label><select id="testChapterSelect">'+
      availableLessons.map(x=>'<option value="'+esc(x.id)+'" '+(lessonId===x.id?"selected":"")+'>'+'บทที่ '+esc(x.number||String(Number(x.id.replace("lesson-",""))||0).padStart(2,"0"))+' · '+esc(x.title||window.BirdCourseStore?.get(x.id)?.title_zh||"")+'</option>').join("")+'</select></div>';
  }
  function progressPanel(){
    const s=progressStats(),categoryRows=s.latestByCategory.map(x=>{
      const cat=CATEGORIES.find(c=>c.id===x.category);
      return '<div class="test-history-row"><div><b>'+esc(cat?.name||x.category)+'</b><small>'+esc(x.score)+' / '+esc(x.max_score)+' คะแนน · '+escapeDate(x.completed_at)+'</small></div><strong>'+esc(x.percent)+'%</strong></div>';
    }).join("");
    const speaking=s.speakingAverage;
    const latestSpeaking=s.latestSpeakingTest;
    const speakingRow=speaking?
      '<div class="test-history-row"><div><b>แบบทดสอบการพูด 口语</b><small>'+
      esc(speaking.score.toFixed(2))+' / '+esc(speaking.max_score.toFixed(2))+' คะแนน'+
      ' · ค่าเฉลี่ย '+esc(speaking.attempts)+' ครั้ง'+
      (speaking.completed_questions!==null&&speaking.total_questions!==null?' · ประเมิน '+esc(speaking.completed_questions)+' / '+esc(speaking.total_questions)+' ประโยค':'')+
      (latestSpeaking?' · ผลล่าสุด '+Math.round(latestSpeaking.percent)+'%':"")+
      ' · '+escapeDate(speaking.completed_at)+' · Practice Only</small></div><strong>'+speaking.percent.toFixed(2)+'%</strong></div>':"";
    const rows=categoryRows+speakingRow;
    const speakingNote=s.speakingAttempts?' · ผลสอบพูด '+s.speakingAttempts+' ครั้ง':"";
    return '<section class="test-history-panel"><div class="test-history-heading"><h2>ประวัติการทำแบบทดสอบ ('+s.attempts+' ครั้ง)</h2><span>'+s.skillCompleted+'/'+s.skillTotal+' ทักษะที่มีผลล่าสุด'+speakingNote+'</span></div>'+
      '<div class="test-progress-overview"><div><small>คะแนนรวมเฉลี่ย 6 ทักษะ · น้ำหนักเท่ากันหมวดละ 1/6 (5 หมวดใช้ผลล่าสุด · การพูดใช้ค่าเฉลี่ยทุกครั้ง)</small><b>'+s.avgLabel+'</b></div><div class="test-progress-track"><span style="width:'+s.avg+'%"></span></div></div>'+
      (rows?'<div class="test-history-list">'+rows+'</div>':'<p class="test-empty-history">ยังไม่มีประวัติการสอบ</p>')+
      '<p class="test-save-note">คะแนน 5 หมวดสอบหลักและคะแนนสอบพูดรวมเป็นคะแนนเฉลี่ย 6 ทักษะ โดยให้น้ำหนักแต่ละหมวดเท่ากัน · หมวดที่ยังไม่มีผลจะไม่นับเป็น 0</p></section>';
  }
  function categoryCards(){
    return '<div class="test-category-grid">'+CATEGORIES.map(cat=>{
      const count=chapter().tests[cat.id].length, history=categoryHistory(cat.id);
      const latest=history.slice().sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))[0];
      return '<article class="test-category-card tone-'+cat.color+'"><div class="test-category-icon">'+catIcon(cat.icon)+'</div><div class="test-category-copy"><h3>'+cat.name+'</h3><p>'+ (CATEGORIES.indexOf(cat)+1)+'. '+cat.en+' · '+count+' ข้อ</p>'+(latest?'<small>ผลล่าสุด '+latest.score+'/'+latest.max_score+' ('+latest.percent+'%)</small>':'')+'</div><button type="button" class="test-start-button" data-start-test="'+cat.id+'">เริ่มสอบ</button></article>';
    }).join("")+
      '<article class="test-category-card tone-rose speaking-assessment-entry"><div class="test-category-icon">'+
      '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-4 0h8"/></svg>'+
      '</div><div class="test-category-copy"><h3>แบบทดสอบการพูด</h3><p>Speaking Assessment · พูดตามประโยคและรับคะแนน</p></div><button type="button" class="test-start-button" data-start-speaking-assessment>เริ่มสอบ</button></article>'+
      '</div>';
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
    root.innerHTML='<div class="page-head"><h1>แบบทดสอบท้ายบท — บทที่ '+(String(lessonNumber()))+': <span lang="zh">'+esc(chapter().title)+'</span></h1><p>เลือกบทเรียนและประเภทแบบทดสอบ สามารถสอบซ้ำได้ และระบบจะบันทึกผลทุกครั้ง</p></div>'+
      '<section class="test-catalog-panel"><div class="test-catalog-header">'+chapterSelector()+
      '<div class="test-chapter-summary"><span>📘 '+esc(chapter().title)+'</span><span>สอบแล้ว '+s.attempts+' ครั้ง</span></div></div>'+
      categoryCards()+'</section>'+progressPanel()+
      '<div class="test-toast" data-test-toast role="status" aria-live="polite"></div>';
    root.querySelector("#testChapterSelect").addEventListener("change",e=>{lessonId=e.target.value;renderCatalog();});
    root.querySelectorAll("[data-start-test]").forEach(button=>button.addEventListener("click",()=>startTest(button.dataset.startTest)));
    root.querySelector("[data-start-speaking-assessment]")?.addEventListener("click",()=>{
      if(window.BirdSpeaking?.mountAssessment)window.BirdSpeaking.mountAssessment(root,availableLessons,userId,async()=>{
        try{
          if(window.BirdActivityStore?.isConfigured())remoteSpeakingHistory=await window.BirdActivityStore.list("speaking");
        }catch(error){toast("โหลดประวัติผลสอบพูดล่าสุดไม่สำเร็จ: "+(error.message||String(error)));}
        renderCatalog();
      });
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
    root=target;userId=String(user?.id||user||"");remoteHistory=null;remoteSpeakingHistory=null;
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