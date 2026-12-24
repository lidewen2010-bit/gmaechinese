/* BIRD CHINESE CLASS AI THAILAND
   Shared native Mandarin syllable audio player.
   Buttons use data-audio-seq="ba1,pa1,ma1" and play the pinned Audio-CMN
   64k human-recorded syllable collection (CC BY-SA 4.0).
*/
(function(){
  "use strict";
  const AUDIO_PROXY="/api/audio-cmn/";
  let token=0;
  let currentAudio=null;
  let activeButton=null;

  function resetButton(button){
    if(!button)return;
    button.removeAttribute("aria-busy");
    button.textContent=button.dataset.idleText||"🔊 ฟังเสียง";
  }

  function stopPlayback(){
    token++;
    if(currentAudio){
      const audio=currentAudio;
      try{audio.pause();audio.currentTime=0;}catch{}
      audio._birdFinish?.(false);
      currentAudio=null;
    }
    resetButton(activeButton);
    activeButton=null;
  }

  function playFile(file,playToken,rate=1.0){
    return new Promise(resolve=>{
      if(!/^[a-z0-9-]+$/i.test(file)){resolve(false);return;}
      const audio=new Audio(AUDIO_PROXY+encodeURIComponent(file));
      const requestedRate=Number(rate);
      audio.playbackRate=Number.isFinite(requestedRate)&&requestedRate>=0.5&&requestedRate<=1.5?requestedRate:1.0;
      currentAudio=audio;
      let finished=false;
      const finish=ok=>{
        if(finished)return;
        finished=true;
        audio.onended=null;
        audio.onerror=null;
        audio._birdFinish=null;
        if(currentAudio===audio)currentAudio=null;
        resolve(ok);
      };
      audio._birdFinish=finish;
      audio.onended=()=>finish(true);
      audio.onerror=()=>finish(false);
      const result=audio.play();
      if(result&&typeof result.catch==="function")result.catch(()=>finish(false));
      if(playToken!==token){
        audio.pause();
        finish(false);
      }
    });
  }

  async function resolveCompleteSequence(steps,playToken){
    const resolved=await Promise.all(steps.map(async candidates=>{
      for(const candidate of candidates){
        if(playToken!==token)return null;
        const match=/^([a-z0-9-]+)(?:@([0-9]+(?:\\.[0-9]+)?))?$/i.exec(candidate);
        if(!match)continue;
        const file=match[1];
        const rate=match[2]?Number(match[2]):null;
        try{
          const response=await fetch(AUDIO_PROXY+encodeURIComponent(file),{
            method:"GET",mode:"same-origin",credentials:"same-origin",cache:"force-cache"
          });
          const type=response.headers.get("content-type")||"";
          if(response.ok&&(!type||/^audio\\//i.test(type)))return {file,rate};
        }catch(error){
          // Try an alternate spelling for this same syllable only.
        }
      }
      return null;
    }));
    return playToken===token&&!resolved.some(file=>!file)?resolved:null;
  }

  async function playSequence(files,button,options={}){
    if(!Array.isArray(files)||!files.length)return false;
    stopPlayback();
    activeButton=button||null;
    const myToken=token;
    const steps=files.map(step=>String(step||"").split("|").map(x=>x.trim()).filter(Boolean));
    if(button){
      button.dataset.idleText=button.textContent.trim()||"🔊 ฟังเสียง";
      button.setAttribute("aria-busy","true");
      button.textContent="กำลังเล่น…";
    }
    const resolved=await resolveCompleteSequence(steps,myToken);
    if(myToken!==token){
      resetButton(button);
      return false;
    }
    if(!resolved){
      resetButton(button);
      activeButton=null;
      if(button)button.title="หาไฟล์เสียงไม่ครบทุกพยางค์ จึงหยุดเพื่อไม่ให้อ่านประโยคขาด";
      const status=document.querySelector("[data-audio-status]");
      if(status)status.textContent="หาไฟล์เสียงไม่ครบทุกพยางค์ ระบบหยุดก่อนเริ่มเล่น";
      return false;
    }
    for(const item of resolved){
      if(myToken!==token)break;
      if(!await playFile(item.file,myToken,item.rate||options.rate)){
        if(button)button.title="เสียงบางพยางค์เล่นไม่ได้ ระบบหยุดเพื่อไม่ให้อ่านประโยคไม่ครบ";
        const status=document.querySelector("[data-audio-status]");
        if(status)status.textContent="เสียงบางพยางค์เล่นไม่ได้ ระบบหยุดเพื่อไม่ให้อ่านประโยคไม่ครบ";
        resetButton(button);
        activeButton=null;
        return false;
      }
    }
    if(myToken===token){
      resetButton(button);
      activeButton=null;
    }
    return myToken===token;
  }

  function pinyinToSteps(pinyinText,options={}){
    const engine=window.BirdMandarinPronunciation;
    if(!engine||typeof engine.toAudioSteps!=="function")return [];
    return engine.toAudioSteps(pinyinText,{...options,applySandhi:true})
      .map(step=>step.candidates.join("|"));
  }

  document.addEventListener("click",async event=>{
    const button=event.target.closest("[data-audio-seq]");
    if(!button)return;

    const sharedPlayer=window.BirdMobilePinyinAudio;
    const useSharedWebAudio=typeof sharedPlayer?.playAudioSequence==="function";

    if(useSharedWebAudio&&button.hasAttribute("aria-busy")){
      if(button.dataset.audioPaused==="true")sharedPlayer.resume();
      else sharedPlayer.pause();
      return;
    }

    if(!useSharedWebAudio&&activeButton===button&&button.hasAttribute("aria-busy")){
      if(button.dataset.audioPaused==="true"){
        button.dataset.audioPaused="false";
        currentAudio?.play?.().catch(()=>{});
        button.textContent="กำลังเล่น…";
      }else{
        currentAudio?.pause?.();
        button.dataset.audioPaused="true";
        button.textContent="▶ เล่นต่อ";
      }
      return;
    }

    const files=(button.dataset.audioSeq||"")
      .split(",").map(x=>x.trim()).filter(Boolean);
    if(!files.length)return;

    // Desktop and mobile use shared Web Audio, resumed synchronously in this click turn.
    if(useSharedWebAudio){
      await sharedPlayer.playAudioSequence(files,button);
      return;
    }

    // Preserve the legacy HTMLAudioElement path on Desktop.
    await playSequence(files,button);
  });

  window.BirdPinyinAudio={
    playSequence,
    stop:stopPlayback,
    playPinyinFallback(pinyinText,button,options={}){
      const hanzi=String(options.hanzi||button?.getAttribute?.("data-say")||"");
      const steps=pinyinToSteps(pinyinText,{...options,hanzi});
      if(!steps.length)return Promise.resolve(false);
      return playSequence(steps,button,options);
    },
    pause(){
      if(currentAudio)currentAudio.pause();
    },
    resume(){
      return currentAudio?currentAudio.play():Promise.resolve(false);
    }
  };
})();
