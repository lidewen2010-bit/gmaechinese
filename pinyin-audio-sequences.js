/* BIRD CHINESE CLASS AI THAILAND
   Shared Mandarin syllable audio player.
   - Audio-CMN human-recorded Mandarin syllables, pinned source commit.
   - Desktop retains the original HTMLAudio sequence path.
   - Mobile uses same-origin cached audio + Web Audio scheduling to reduce gaps.
   - Spoken Pinyin applies common Mandarin tone-sandhi rules; displayed Pinyin is unchanged.
   Audio source: hugolpz/audio-cmn, CC BY-SA 4.0.
*/
(function(){
  "use strict";

  const AUDIO_COMMIT="3b48e380c5eb5d23c1d3d815d52c182a812c81c8";
  const AUDIO_BASE="https://raw.githubusercontent.com/hugolpz/audio-cmn/"+AUDIO_COMMIT+"/64k/syllabs/cmn-";
  const AUDIO_PROXY="/api/audio-cmn/";
  const MOBILE_RATE=1.07;
  const MOBILE_GAP_SECONDS=0.025;
  const tokenState={value:0};
  let currentAudio=null;
  let activeButton=null;
  let mobileContext=null;
  let activeMobileSources=[];

  const TONE_MAP={
    "ā":["a",1],"á":["a",2],"ǎ":["a",3],"à":["a",4],
    "ē":["e",1],"é":["e",2],"ě":["e",3],"è":["e",4],
    "ī":["i",1],"í":["i",2],"ǐ":["i",3],"ì":["i",4],
    "ō":["o",1],"ó":["o",2],"ǒ":["o",3],"ò":["o",4],
    "ū":["u",1],"ú":["u",2],"ǔ":["u",3],"ù":["u",4],
    "ǖ":["v",1],"ǘ":["v",2],"ǚ":["v",3],"ǜ":["v",4],"ü":["v",0]
  };

  function isMobileAudioDevice(){
    const ua=String(window.navigator?.userAgent||"");
    if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua))return true;
    try{
      const coarse=window.matchMedia?.("(pointer: coarse)")?.matches;
      const width=Math.min(Number(window.innerWidth)||0,Number(window.innerHeight)||0);
      return Boolean(coarse&&width>0&&width<1000);
    }catch{return false;}
  }

  function resetButton(button){
    if(!button)return;
    button.removeAttribute("aria-busy");
    button.textContent=button.dataset.idleText||"🔊 ฟังเสียง";
  }

  function stopPlayback(){
    tokenState.value++;
    if(currentAudio){
      currentAudio.onended=null;
      currentAudio.onerror=null;
      currentAudio.pause();
      try{currentAudio.currentTime=0;}catch{}
      currentAudio=null;
    }
    activeMobileSources.forEach(source=>{
      try{source.onended=null;source.stop(0);source.disconnect();}catch{}
    });
    activeMobileSources=[];
    resetButton(activeButton);
    activeButton=null;
  }

  function pinyinTokenToSyllable(token){
    let tone=5;
    let clean="";
    for(const ch of String(token||"").toLowerCase()){
      if(TONE_MAP[ch]){
        clean+=TONE_MAP[ch][0];
        if(TONE_MAP[ch][1])tone=TONE_MAP[ch][1];
      }else if(/[a-z]/.test(ch)){
        clean+=ch;
      }
    }
    if(!clean)return null;
    const standard=clean.replace(/^([jqxy])v/,"$1u");
    return {clean:standard,tone};
  }

  function applyToneSandhi(syllables){
    const result=syllables.map(item=>({...item}));
    // Third-tone sequences: every third tone except the final one becomes second tone.
    let index=0;
    while(index<result.length){
      if(result[index].tone!==3){index++;continue;}
      let end=index;
      while(end+1<result.length&&!result[end].pauseAfter&&result[end+1].tone===3)end++;
      if(end>index){
        for(let i=index;i<end;i++)result[i].tone=2;
        index=end+1;
      }else index++;
    }
    // 不 bù becomes bú before a fourth-tone syllable.
    for(let i=0;i<result.length-1;i++){
      if(result[i].clean==="bu"&&result[i].tone===4&&result[i+1].tone===4&&!result[i].pauseAfter){
        result[i].tone=2;
      }
    }
    // 一 yī: yí before fourth tone; yì before other tones.
    // Preserve yī in the ordinal pattern 第一 (dì yī).
    for(let i=0;i<result.length-1;i++){
      if(result[i].clean!=="yi"||result[i].tone!==1||result[i].pauseAfter)continue;
      const isOrdinal=result[i-1]?.clean==="di"&&result[i-1]?.tone===4;
      if(isOrdinal)continue;
      result[i].tone=(result[i+1].tone===4||result[i+1].tone===5)?2:4;
    }
    return result;
  }

  function parsePinyinSteps(pinyinText,applySandhi=true){
    let raw=String(pinyinText||"")
      .replace(/^[A-Za-zÀ-žĀ-ǚ\s]+[:：]\s*/,"")
      .toLowerCase()
      .trim();
    if(!raw)return [];

    // Keep punctuation as short/long pause boundaries instead of joining across sentences.
    const chunks=raw.split(/([,，、;；.!?！？。]+)/).filter(Boolean);
    const syllables=[];
    for(let chunkIndex=0;chunkIndex<chunks.length;chunkIndex++){
      const chunk=chunks[chunkIndex];
      if(/^[,，、;；.!?！？。]+$/.test(chunk)){
        const pause=/[.!?！？。]/.test(chunk)?0.28:0.15;
        if(syllables.length)syllables[syllables.length-1].pauseAfter=pause;
        continue;
      }
      const words=chunk.trim().split(/\s+/).filter(Boolean);
      for(const word of words){
        const parsed=pinyinTokenToSyllable(word);
        if(parsed)syllables.push({...parsed,pauseAfter:0});
      }
    }

    const spoken=applySandhi?applyToneSandhi(syllables):syllables;
    return spoken.map(item=>{
      const standard=item.clean;
      const candidates=[];
      if(item.tone===5){
        candidates.push(standard+"5",standard+"1");
      }else{
        candidates.push(standard+item.tone);
        if(/[jqxy]u/.test(standard)&&/[jqxy]v/.test(item.clean||"")){
          candidates.push(item.clean+item.tone);
        }
      }
      return {candidates:[...new Set(candidates)],pauseAfterSeconds:item.pauseAfter||0};
    });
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
          pauseAfterSeconds:Math.max(0,Math.min(1,Number(step.pauseAfterSeconds)||0))
        };
      }
      return {candidates:[],pauseAfterSeconds:0};
    }).filter(step=>step.candidates.length);
  }

  async function playFile(file,playToken){
    if(!/^[a-z0-9-]+$/i.test(file))return false;
    return new Promise(resolve=>{
      const audio=new Audio(AUDIO_BASE+file+".mp3");
      currentAudio=audio;
      let finished=false;
      const finish=ok=>{
        if(finished)return;
        finished=true;
        audio.onended=null;
        audio.onerror=null;
        if(currentAudio===audio)currentAudio=null;
        resolve(ok);
      };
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

  async function playLegacySequence(steps,button,playToken){
    let failed=0;
    for(const step of steps){
      if(playToken!==tokenState.value)break;
      let stepOk=false;
      for(const file of step.candidates){
        if(playToken!==tokenState.value)break;
        if(await playFile(file,playToken)){stepOk=true;break;}
      }
      if(!stepOk)failed++;
      if(step.pauseAfterSeconds>0){
        await new Promise(resolve=>setTimeout(resolve,step.pauseAfterSeconds*1000));
      }
    }
    if(playToken===tokenState.value){
      resetButton(button);
      activeButton=null;
      if(failed){
        if(button)button.title="มีไฟล์เสียงบางรายการเล่นไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
        const status=document.querySelector("[data-audio-status]");
        if(status)status.textContent="มีไฟล์เสียงบางรายการเปิดไม่ได้ กรุณาตรวจสอบการเชื่อมต่อ";
      }
    }
    return failed===0;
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
        source.playbackRate.value=MOBILE_RATE;
        source.connect(context.destination);
        const step=steps[i];
        source.start(startAt);
        sources.push(source);
        startAt+=(buffers[i].duration/MOBILE_RATE)+MOBILE_GAP_SECONDS+(step.pauseAfterSeconds||0);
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

  async function playSequence(rawSteps,button){
    const steps=normalizeSteps(rawSteps);
    if(!steps.length)return false;
    stopPlayback();
    activeButton=button||null;
    const playToken=tokenState.value;
    if(button){
      button.dataset.idleText=button.textContent.trim()||"🔊 ฟังเสียง";
      button.setAttribute("aria-busy","true");
      button.textContent="กำลังเล่น…";
    }

    // Faster, tightly connected syllables are mobile-only. Desktop keeps its tested player.
    if(isMobileAudioDevice()){
      const context=getMobileAudioContext();
      if(context){
        // Call resume before the first await to preserve the user's tap gesture on iOS/Android.
        const resumePromise=context.state==="running"?Promise.resolve():context.resume().catch(()=>null);
        const played=await playMobileSequence(steps,button,playToken,context,resumePromise);
        if(played)return true;
        if(playToken!==tokenState.value)return false;
        // CORS/decode/browser restrictions: fall back to the original media-element player.
      }
    }
    return playLegacySequence(steps,button,playToken);
  }

  document.addEventListener("click",async event=>{
    const button=event.target.closest("[data-audio-seq]");
    if(!button)return;
    event.preventDefault();
    if(activeButton===button&&button.hasAttribute("aria-busy")){
      stopPlayback();
      return;
    }
    const files=(button.dataset.audioSeq||"").split(",").map(x=>x.trim()).filter(Boolean);
    if(!files.length)return;
    await playSequence(files,button);
  });

  window.BirdPinyinAudio={
    playSequence,
    stop:stopPlayback,
    isMobileAudioDevice,
    parsePinyinSteps,
    playPinyinFallback(pinyinText,button){
      // Tone sandhi applies only to mobile audio; desktop pronunciation stays locked.
      const steps=parsePinyinSteps(pinyinText,isMobileAudioDevice());
      if(!steps.length)return Promise.resolve(false);
      return playSequence(steps,button);
    }
  };
})();
