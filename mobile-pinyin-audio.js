/* BIRD CHINESE CLASS AI THAILAND
   Mobile-only connected Mandarin syllable player.
   - Audio-CMN human-recorded Mandarin syllables, pinned source commit.
   - Desktop retains the original HTMLAudio sequence path.
   - Mobile preflights every syllable before playback so no phrase is silently truncated.
   - Mobile uses same-origin cached audio + Web Audio scheduling to reduce gaps.
   - Spoken Pinyin applies common Mandarin tone-sandhi rules; displayed Pinyin is unchanged.
   Audio source: hugolpz/audio-cmn, CC BY-SA 4.0.
*/
(function(){
  "use strict";

  const AUDIO_PROXY="/api/audio-cmn/";
  const DEFAULT_MOBILE_RATE=1.0;
  const SUPPORTED_MOBILE_RATES=[0.75,0.9,1.0,1.15,1.3,1.5];
  const MOBILE_RATE_STORAGE_KEY="bird-mobile-audio-speed";
  let mobileRate=readStoredMobileRate();
  const MOBILE_GAP_SECONDS=0.025;
  const tokenState={value:0};
  let currentAudio=null;
  let activeButton=null;
  let mobileContext=null;
  let activeMobileSources=[];

  function normalizeMobileRate(value){
    const rate=Number(value);
    return SUPPORTED_MOBILE_RATES.includes(rate)?rate:DEFAULT_MOBILE_RATE;
  }
  function normalizePlaybackRate(value,fallback=1.0){
    const rate=Number(value);
    return Number.isFinite(rate)&&rate>=0.5&&rate<=1.5?rate:fallback;
  }

  function readStoredMobileRate(){
    try{return normalizeMobileRate(window.localStorage?.getItem(MOBILE_RATE_STORAGE_KEY));}
    catch{return DEFAULT_MOBILE_RATE;}
  }

  function setMobilePlaybackRate(value){
    mobileRate=normalizeMobileRate(value);
    try{window.localStorage?.setItem(MOBILE_RATE_STORAGE_KEY,String(mobileRate));}catch{}
    return mobileRate;
  }

  function parsePinyinSteps(pinyinText,applySandhi=true,options={}){
    const engine=window.BirdMandarinPronunciation;
    if(!engine||typeof engine.toAudioSteps!=="function")return [];
    return engine.toAudioSteps(pinyinText,{...options,applySandhi:applySandhi!==false});
  }

  function normalizeSteps(steps){
    if(!Array.isArray(steps))return [];
    return steps.map(step=>{
      if(typeof step==="string"){
        return {candidates:step.split("|").map(x=>x.trim()).filter(Boolean),pauseAfterSeconds:0};
      }
      if(step&&typeof step==="object"){
        const raw=Array.isArray(step.candidates)?step.candidates:
          String(step.candidates||"").split("|");
        return {
          candidates:raw.map(x=>String(x).trim()).filter(Boolean),
          pauseAfterSeconds:Math.max(0,Math.min(1,Number(step.pauseAfterSeconds)||0)),
          baseTone:Number(step.baseTone)||0,
          surfaceTone:Number(step.surfaceTone)||0,
          contour:String(step.contour||"full"),
          rule:String(step.rule||"lexical"),
          erhua:step.erhua===true,
          wordIndex:Number.isInteger(step.wordIndex)?step.wordIndex:null,
          phraseIndex:Number.isInteger(step.phraseIndex)?step.phraseIndex:null
        };
      }
      return {candidates:[],pauseAfterSeconds:0,erhua:false};
    });
  }

  async function playFile(file,playToken,playbackRate=mobileRate){
    if(!/^[a-z0-9-]+$/i.test(file))return false;
    return new Promise(resolve=>{
      const audio=new Audio(AUDIO_PROXY+encodeURIComponent(file));
      audio.playbackRate=normalizePlaybackRate(playbackRate);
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
      if(playToken!==tokenState.value){
        audio.pause();
        finish(false);
      }
    });
  }

  async function resolveAvailableSteps(steps,playToken){
    if(typeof fetch!=="function")return null;
    const resolved=await Promise.all(steps.map(async step=>{
      for(const file of step.candidates){
        if(playToken!==tokenState.value)return null;
        if(!/^[a-z0-9-]+$/i.test(file))continue;
        try{
          const response=await fetch(AUDIO_PROXY+encodeURIComponent(file),{
            method:"GET",mode:"same-origin",credentials:"same-origin",cache:"force-cache"
          });
          if(!response.ok)continue;
          const type=response.headers.get("content-type")||"";
          if(type&&!/^audio\//i.test(type))continue;
          return {file,pauseAfterSeconds:step.pauseAfterSeconds||0};
        }catch(error){
          // Continue to the next tone spelling only; never skip a whole syllable.
        }
      }
      return null;
    }));
    if(playToken!==tokenState.value||resolved.some(file=>!file))return null;
    return resolved;
  }

  async function playLegacySequence(steps,button,playToken,playbackRate=mobileRate){
    let failed=false;
    for(const step of steps){
      if(playToken!==tokenState.value)break;
      if(!await playFile(step.file,playToken,playbackRate)){
        failed=true;
        break; // Never continue speaking after one syllable fails.
      }
      if(step.pauseAfterSeconds>0){
        await new Promise(resolve=>setTimeout(resolve,step.pauseAfterSeconds*1000));
      }
    }
    if(playToken===tokenState.value){
      resetButton(button);
      activeButton=null;
      if(failed){
        if(button)button.title="เสียงบางพยางค์เล่นไม่ได้ ระบบหยุดเพื่อไม่ให้อ่านประโยคไม่ครบ";
        const status=document.querySelector("[data-audio-status]");
        if(status)status.textContent="เสียงบางพยางค์เล่นไม่ได้ ระบบหยุดเพื่อไม่ให้อ่านประโยคไม่ครบ กรุณาลองใหม่";
      }
    }
    return !failed;
  }

  function getMobileAudioContext(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return null;
    try{
      if(!mobileContext)mobileContext=new Context();
      return mobileContext;
    }catch{return null;}
  }

  function trimSilence(context,buffer){
    // Remove only quiet leading/trailing frames; keep a short consonant-safe pad.
    const frames=buffer.length;
    const channels=buffer.numberOfChannels;
    let peak=0;
    for(let c=0;c<channels;c++){
      const data=buffer.getChannelData(c);
      for(let i=0;i<frames;i+=4)peak=Math.max(peak,Math.abs(data[i]));
    }
    if(peak<0.005)return buffer;
    const threshold=Math.max(0.0012,peak*0.012);
    let first=frames,last=0;
    for(let i=0;i<frames;i+=2){
      let level=0;
      for(let c=0;c<channels;c++)level=Math.max(level,Math.abs(buffer.getChannelData(c)[i]));
      if(level>threshold){first=Math.min(first,i);last=Math.max(last,i);}
    }
    if(first===frames||last<=first)return buffer;
    const pad=Math.floor(buffer.sampleRate*0.025);
    first=Math.max(0,first-pad);
    last=Math.min(frames-1,last+pad);
    const length=last-first+1;
    if(length>=frames*0.97)return buffer;
    const trimmed=context.createBuffer(channels,length,buffer.sampleRate);
    for(let c=0;c<channels;c++){
      trimmed.getChannelData(c).set(buffer.getChannelData(c).subarray(first,last+1));
    }
    return trimmed;
  }

  async function fetchDecodedSyllable(context,candidates){
    for(const file of candidates){
      if(!/^[a-z0-9-]+$/i.test(file))continue;
      try{
        const response=await fetch(AUDIO_PROXY+encodeURIComponent(file),{
          method:"GET",mode:"same-origin",credentials:"same-origin",cache:"force-cache"
        });
        if(!response.ok)continue;
        const type=response.headers.get("content-type")||"";
        if(type&&!/^audio\//i.test(type))continue;
        const bytes=await response.arrayBuffer();
        if(!bytes.byteLength)continue;
        const buffer=await context.decodeAudioData(bytes.slice(0));
        return trimSilence(context,buffer);
      }catch(error){
        // Try the next approved spelling/tone candidate.
      }
    }
    return null;
  }

  async function playMobileSequence(steps,button,playToken,context,resumePromise){
    try{
      await resumePromise;
      if(playToken!==tokenState.value)return false;
      if(context.state!=="running")return false;

      // Fetch/decode syllables in parallel so each clip is ready before playback starts.
      const buffers=await Promise.all(steps.map(step=>fetchDecodedSyllable(context,step.candidates)));
      if(playToken!==tokenState.value)return false;
      if(buffers.some(buffer=>!buffer))return false;

      const sources=[];
      let startAt=context.currentTime+0.045;
      for(let i=0;i<buffers.length;i++){
        const source=context.createBufferSource();
        source.buffer=buffers[i];
        source.playbackRate.value=mobileRate;
        source.connect(context.destination);
        const step=steps[i];
        source.start(startAt);
        sources.push(source);
        startAt+=(buffers[i].duration/mobileRate)+MOBILE_GAP_SECONDS+(step.pauseAfterSeconds||0);
      }
      activeMobileSources=sources;
      const last=sources[sources.length-1];
      last.onended=()=>{
        if(playToken!==tokenState.value)return;
        sources.forEach(source=>{try{source.disconnect();}catch{}});
        activeMobileSources=[];
        resetButton(button);
        activeButton=null;
        const status=document.querySelector("[data-audio-status]");
        if(status)status.textContent="เสียงบันทึก Mandarin · เชื่อมพยางค์และปรับวรรณยุกต์ตามบริบท";
      };
      return true;
    }catch(error){
      return false;
    }
  }

  async function playSequence(rawSteps,button,options={}){
    const steps=normalizeSteps(rawSteps);
    const playbackRate=isMobileAudioDevice()?mobileRate:normalizePlaybackRate(options.rate??1.0);
    if(!steps.length)return false;
    stopPlayback();
    if(steps.some(step=>!step.candidates.length)){
      if(button)resetButton(button);
      const hasErhua=steps.some(step=>step.erhua||step.rule==="erhua-requires-native-tts");
      const message=hasErhua
        ?"คำนี้มีเสียง儿化 ซึ่งไฟล์เสียงบันทึกสำรองยังไม่มี กรุณาใช้เสียง Mandarin TTS ที่ติดตั้งในเครื่อง"
        :"พินอินรายการนี้ไม่มีไฟล์เสียงที่รองรับ ระบบหยุดเพื่อป้องกันการอ่านไม่ครบ";
      const status=document.querySelector("[data-audio-status]");
      if(status)status.textContent=message;
      return false;
    }
    activeButton=button||null;
    const playToken=tokenState.value;
    if(button){
      button.dataset.idleText=button.textContent.trim()||"🔊 ฟังเสียง";
      button.setAttribute("aria-busy","true");
      button.textContent="กำลังเล่น…";
    }

    // User-adjustable speed and tightly connected syllables are mobile-only. Desktop keeps its tested player.
    if(isMobileAudioDevice()){
      const context=getMobileAudioContext();
      if(context){
        // Call resume before the first await to preserve the user's tap gesture on iOS/Android.
        const resumePromise=context.state==="running"?Promise.resolve():context.resume().catch(()=>null);
        const played=await playMobileSequence(steps,button,playToken,context,resumePromise);
        if(played)return true;
        if(playToken!==tokenState.value)return false;
      }
    }

    // Preflight the complete phrase before playback. This prevents a missing syllable
    // from being silently skipped or leaving the learner with a partial sentence.
    const resolvedFiles=await resolveAvailableSteps(steps,playToken);
    if(playToken!==tokenState.value)return false;
    if(!resolvedFiles){
      resetButton(button);
      activeButton=null;
      if(button)button.title="หาไฟล์เสียงไม่ครบทุกพยางค์ จึงหยุดเพื่อไม่ให้อ่านประโยคขาด";
      const status=document.querySelector("[data-audio-status]");
      if(status)status.textContent="หาไฟล์เสียงไม่ครบทุกพยางค์ จึงหยุดเพื่อไม่ให้อ่านประโยคขาด กรุณาตรวจสอบอินเทอร์เน็ต";
      return false;
    }
    return playLegacySequence(resolvedFiles,button,playToken,playbackRate);
  }

  // This file is invoked only on mobile by chinese-audio.js.
  // Desktop continues to use its original browser speech path and original audio player.
  window.BirdMobilePinyinAudio={
    playPinyinFallback(pinyinText,button,options={}){
      const hanzi=String(options.hanzi||button?.getAttribute?.("data-say")||"");
      const steps=parsePinyinSteps(pinyinText,true,{...options,hanzi});
      if(!steps.length)return Promise.resolve(false);
      return playSequence(steps,button,options);
    },
    pause:pausePlayback,
    resume:resumePlayback,
    stop:stopPlayback,
    isMobileAudioDevice,
    parsePinyinSteps,
    getPlaybackRate(){return mobileRate;},
    setPlaybackRate:setMobilePlaybackRate,
    getSupportedPlaybackRates(){return SUPPORTED_MOBILE_RATES.slice();}
  };
  initializeMobileSpeedControl();
})();
