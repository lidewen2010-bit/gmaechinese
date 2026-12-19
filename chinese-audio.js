/* BIRD CHINESE CLASS AI THAILAND
   Central Mandarin audio player.
   Authenticated lesson/dashboard pages use one server-generated MP3 voice profile.
   Voice/model/speed/pitch/volume are locked in functions/api/tts.js.
   Browser SpeechSynthesis is retained only for the public vocabulary page,
   which does not require member sign-in. Recorded Audio-CMN syllable clips remain unchanged.
*/
(function(){
  "use strict";
  let sessionProvider=null;
  let currentAudio=null;
  let activeButton=null;
  let activeObjectUrl=null;
  let requestController=null;
  let playbackToken=0;
  let playbackContext=null;
  let activeBufferSource=null;

  // Resume Web Audio synchronously inside the real tap/click event.
  // Mobile browsers often reject HTMLAudioElement.play() after an async fetch.
  function unlockPlaybackFromGesture(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return Promise.resolve(null);
    try{
      if(!playbackContext)playbackContext=new Context();
      if(playbackContext.state!=="running"){
        return playbackContext.resume().then(()=>playbackContext).catch(()=>null);
      }
      return Promise.resolve(playbackContext);
    }catch{
      return Promise.resolve(null);
    }
  }

  const AUDIO_KEYS={
    "final-a":"ā","final-o":"ō","final-e":"ē","final-i":"yī","final-u":"wū",
    "final-umlaut-u":"yū","final-ai":"āi","final-ei":"ēi","final-ao":"āo",
    "final-ou":"ōu","final-en":"ēn","final-ie":"yē","final-uo":"wō",
    "final-an":"ān","final-ang":"āng","final-ing":"yīng","final-iou":"yōu"
  };

  function showToast(message){
    let toast=document.getElementById("birdAudioToast");
    if(!toast){
      toast=document.createElement("div");
      toast.id="birdAudioToast";
      toast.setAttribute("role","status");
      toast.style.cssText="position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;max-width:min(92vw,560px);padding:12px 16px;background:#173b35;color:#fff;border-radius:14px;box-shadow:0 8px 28px #0002;font:14px/1.5 system-ui,sans-serif;display:none";
      document.body.appendChild(toast);
    }
    toast.textContent=message;
    toast.style.display="block";
    clearTimeout(toast._timer);
    toast._timer=setTimeout(()=>toast.style.display="none",5200);
  }

  function setStatus(message){
    document.querySelectorAll("[data-audio-status]").forEach(node=>node.textContent=message);
  }

  function report(options,message,type){
    if(typeof options?.onStatus==="function"){
      try{options.onStatus(message,type||"info");}catch{}
    }
  }

  function markButton(button,busy){
    if(activeButton&&activeButton!==button)activeButton.removeAttribute("aria-busy");
    if(button){
      if(busy){button.setAttribute("aria-busy","true");}
      else{button.removeAttribute("aria-busy");}
    }
    activeButton=busy?button:null;
  }

  function clearPlayer(){
    if(activeBufferSource){
      try{activeBufferSource.onended=null;activeBufferSource.stop(0);activeBufferSource.disconnect();}catch{}
      activeBufferSource=null;
    }
    if(currentAudio){
      currentAudio.onended=null;
      currentAudio.onerror=null;
      currentAudio.pause();
      currentAudio.currentTime=0;
      currentAudio=null;
    }
    if(activeObjectUrl){
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl=null;
    }
    if(activeButton)markButton(activeButton,false);
  }

  function stop(){
    playbackToken++;
    if(requestController){requestController.abort();requestController=null;}
    clearPlayer();
    if(window.BirdPinyinAudio?.stop)window.BirdPinyinAudio.stop();
    if("speechSynthesis" in window)window.speechSynthesis.cancel();
  }

  async function sessionToken(){
    if(typeof sessionProvider!=="function")return "";
    const value=await sessionProvider();
    if(typeof value==="string")return value;
    return value?.access_token||value?.data?.session?.access_token||"";
  }

  function playLocalOnlyForPublicPage(text,button,options){
    if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){
      const message="เสียงอ่านกลางต้องเข้าสู่ระบบผ่านหน้าบทเรียน";
      showToast(message);report(options,message,"error");return false;
    }
    const voices=window.speechSynthesis.getVoices();
    const voice=voices.find(v=>/^zh[-_]CN$/i.test(v.lang||""))||
      voices.find(v=>/^cmn[-_]CN$/i.test(v.lang||""))||null;
    if(!voice){
      const message="ไม่พบเสียง Mandarin ในอุปกรณ์นี้ กรุณาเข้าสู่ระบบเพื่อใช้เสียงมาตรฐานกลาง";
      showToast(message);report(options,message,"error");return false;
    }
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.voice=voice;
    utterance.lang=voice.lang||"zh-CN";
    utterance.rate=0.92;
    utterance.pitch=1;
    utterance.volume=1;
    utterance.onstart=()=>{markButton(button,true);if(typeof options?.onStart==="function")options.onStart();};
    utterance.onend=()=>markButton(button,false);
    utterance.onerror=()=>{markButton(button,false);showToast("เสียงอ่านขัดข้อง กรุณาลองอีกครั้ง");};
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setStatus("คลังคำศัพท์สาธารณะ · เสียงในอุปกรณ์");
    return true;
  }

  async function speak(text,button,options){
    const opts=options&&typeof options==="object"?options:{};
    // Must happen before the first await while the user's tap activation is live.
    const playbackReady=unlockPlaybackFromGesture();
    const phrase=String(text||"").trim();
    if(!phrase)return false;
    if(!/[\u3400-\u9fff]/.test(phrase)){
      const message="ไม่พบข้อความภาษาจีนสำหรับเสียงอ่าน";
      showToast(message);report(opts,message,"warning");return false;
    }

    stop();
    const myToken=playbackToken;
    if(!sessionProvider)return playLocalOnlyForPublicPage(phrase,button,opts);

    const controller=new AbortController();
    requestController=controller;
    if(button)markButton(button,true);
    try{
      const accessToken=await sessionToken();
      if(!accessToken)throw new Error("กรุณาเข้าสู่ระบบใหม่เพื่อใช้เสียงอ่านมาตรฐานกลาง");
      const response=await fetch("/api/tts",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "Authorization":"Bearer "+accessToken,
          "apikey":window.GMAE_SUPABASE_CONFIG?.anonKey||""
        },
        body:JSON.stringify({text:phrase}),
        cache:"no-store",
        signal:controller.signal
      });
      if(!response.ok){
        let message="ระบบเสียง Mandarin กลางไม่พร้อม กรุณาลองใหม่";
        try{const data=await response.json();if(data?.error)message=data.error;}catch{}
        throw new Error(message);
      }
      const audioBytes=await response.arrayBuffer();
      if(myToken!==playbackToken)return false;
      if(!audioBytes.byteLength)throw new Error("ไม่ได้รับข้อมูลเสียงจากระบบกลาง");

      // Prefer an already-unlocked AudioContext for reliable playback on mobile.
      const context=await playbackReady;
      if(myToken!==playbackToken)return false;
      if(context&&context.state==="running"){
        const decoded=await context.decodeAudioData(audioBytes.slice(0));
        if(myToken!==playbackToken)return false;
        const source=context.createBufferSource();
        source.buffer=decoded;
        source.connect(context.destination);
        activeBufferSource=source;
        source.onended=()=>{
          if(activeBufferSource===source){
            try{source.disconnect();}catch{}
            activeBufferSource=null;
            markButton(button,false);
            setStatus("เสียง Mandarin มาตรฐานกลาง");
          }
        };
        source.start(0);
      }else{
        // Compatibility path for browsers without Web Audio support.
        const blob=new Blob([audioBytes],{type:"audio/mpeg"});
        activeObjectUrl=URL.createObjectURL(blob);
        currentAudio=new Audio(activeObjectUrl);
        currentAudio.preload="auto";
        currentAudio.onended=()=>{
          clearPlayer();
          setStatus("เสียง Mandarin มาตรฐานกลาง");
        };
        currentAudio.onerror=()=>{
          clearPlayer();
          const message="เปิดไฟล์เสียงกลางไม่สำเร็จ กรุณาตรวจสอบการตั้งค่าเสียงของเบราว์เซอร์";
          showToast(message);report(opts,message,"error");
        };
        await currentAudio.play();
      }
      if(myToken!==playbackToken)return false;
      setStatus("เสียง Mandarin มาตรฐานกลาง · ใช้เสียงเดียวกันทุกอุปกรณ์");
      if(typeof opts.onStart==="function"){try{opts.onStart();}catch{}}
      report(opts,"กำลังเล่นเสียง Mandarin มาตรฐานกลาง","info");
      return true;
    }catch(error){
      if(error?.name==="AbortError")return false;
      if(myToken===playbackToken){
        clearPlayer();
        const message=error?.name==="NotAllowedError"
          ?"เบราว์เซอร์ยังไม่อนุญาตเสียง กรุณาแตะปุ่มฟังเสียงอีกครั้ง และตรวจว่าไม่ได้ปิดเสียงสื่อ"
          :(error?.message||"เล่นเสียงไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต");
        showToast(message);setStatus(message);report(opts,message,"error");
      }
      return false;
    }finally{
      if(requestController===controller)requestController=null;
    }
  }

  async function playRecorded(url,button){
    stop();
    try{
      currentAudio=new Audio(url);
      currentAudio.preload="auto";
      if(button)markButton(button,true);
      currentAudio.onended=()=>{clearPlayer();setStatus("เล่นเสียงบันทึกเรียบร้อย");};
      currentAudio.onerror=()=>{clearPlayer();showToast("ไฟล์เสียงนี้เปิดไม่ได้ กรุณาตรวจสอบไฟล์ MP3");};
      await currentAudio.play();
      setStatus("กำลังเล่นเสียงบันทึก");
      return true;
    }catch{
      clearPlayer();showToast("ไม่สามารถเล่นไฟล์เสียงได้");return false;
    }
  }

  function playPinyinKey(key,button){
    const pinyin=AUDIO_KEYS[key];
    if(!pinyin||!window.BirdPinyinAudio?.playPinyinFallback){
      showToast("ระบบเสียงพยางค์ยังไม่พร้อม กรุณาโหลดหน้าใหม่");return false;
    }
    stop();
    window.BirdPinyinAudio.playPinyinFallback(pinyin,button).then(ok=>{
      if(ok)setStatus("เสียงพยางค์เจ้าของภาษา · Audio-CMN");
      else{setStatus("โหลดเสียงพยางค์ไม่สำเร็จ");showToast("ไม่พบไฟล์เสียงพยางค์ กรุณาตรวจสอบอินเทอร์เน็ต");}
    });
    return true;
  }

  function handleClick(event){
    const button=event.target.closest("[data-audio-key],[data-say],[data-audio-src]");
    if(!button)return;
    event.preventDefault();
    const src=button.getAttribute("data-audio-src");
    if(src){playRecorded(src,button);return;}
    const key=button.getAttribute("data-audio-key");
    if(key){playPinyinKey(key,button);return;}
    speak(button.getAttribute("data-say"),button);
  }

  document.addEventListener("click",handleClick);
  window.BirdChineseAudio={
    speak,
    playRecorded,
    stop,
    setSessionProvider(provider){sessionProvider=typeof provider==="function"?provider:null;},
    isCentralVoiceEnabled(){return typeof sessionProvider==="function";}
  };
})();
