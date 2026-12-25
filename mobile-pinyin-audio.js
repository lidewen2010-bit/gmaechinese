/* BIRD CHINESE CLASS AI THAILAND
   Shared connected Mandarin syllable player for desktop and mobile.
   - Audio-CMN human-recorded Mandarin syllables, pinned source commit.
   - Both desktop and mobile resume Web Audio directly inside the user's click gesture.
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

  function isMobileAudioDevice(){
    const ua=String(window.navigator?.userAgent||"");
    if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua))return true;
    try{
      const coarse=window.matchMedia?.("(pointer: coarse)")?.matches;
      const width=Math.min(Number(window.innerWidth)||0,Number(window.innerHeight)||0);
      return Boolean(coarse&&width>0&&width<1000);
    }catch{return false;}
  }

  function readStoredMobileRate(){
    try{return normalizeMobileRate(window.localStorage?.getItem(MOBILE_RATE_STORAGE_KEY));}
    catch{return DEFAULT_MOBILE_RATE;}
  }

  function mountMobileSpeedControl(){
    if(!isMobileAudioDevice()||!document.body||typeof document.createElement!=="function")return;
    if(document.getElementById?.("bird-mobile-audio-speed-control"))return;

    const style=document.createElement("style");
    style.textContent=`
      #bird-mobile-audio-speed-control{
        position:fixed;right:max(10px,env(safe-area-inset-right));
        bottom:max(10px,env(safe-area-inset-bottom));left:auto;
        z-index:10000;width:min(370px,calc(100vw - 20px));
        box-sizing:border-box;display:grid;
        grid-template-columns:minmax(0,1fr) auto;
        grid-template-areas:"heading heading" "select select" "hint actions";
        align-items:center;gap:8px 10px;padding:11px 12px;
        border:1px solid #cbdccf;border-radius:17px;background:#fffdf7;
        color:#183b32;box-shadow:0 5px 22px rgba(24,59,50,.18);
        font:600 13px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;
      }
      #bird-mobile-audio-speed-control *{box-sizing:border-box}
      #bird-mobile-audio-speed-control .speed-heading{
        grid-area:heading;display:flex;align-items:center;
        justify-content:space-between;gap:12px;min-width:0;
      }
      #bird-mobile-audio-speed-control label{white-space:nowrap;font-weight:800}
      #bird-mobile-audio-speed-control select{
        grid-area:select;width:100%;min-width:0;max-width:none;
        padding:9px 11px;border:1px solid #b9cfc0;
        border-radius:11px;background:#f2f7f1;color:#183b32;font:inherit;
      }
      #bird-mobile-audio-speed-control [data-speed-hint]{
        grid-area:hint;min-width:0;max-width:none;color:#60756b;
        font-size:10px;font-weight:500;overflow-wrap:anywhere;
      }
      #bird-mobile-audio-speed-control .speed-actions{
        grid-area:actions;display:flex;align-items:center;gap:6px;
      }
      #bird-mobile-audio-speed-control [data-mobile-audio-control]{
        min-width:38px;min-height:38px;border:0;background:#e8f2ec;
        border-radius:10px;padding:7px 9px;color:#183b32;
        font:700 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;
        cursor:pointer;touch-action:manipulation;
      }
      #bird-mobile-audio-speed-control [data-mobile-audio-control="stop"]{
        background:#f7ece7;color:#6a3528;
      }
      #bird-mobile-audio-speed-control [data-speed-toggle]{
        flex:0 0 auto;border:1px solid #d5e4da;background:#e8f2ec;
        color:#1b6655;border-radius:10px;padding:7px 10px;
        min-height:34px;font:800 12px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;
        cursor:pointer;touch-action:manipulation;
      }
      #bird-mobile-audio-speed-control.is-collapsed{
        display:flex;width:auto;max-width:calc(100vw - 20px);
        min-height:42px;gap:0;padding:6px 8px;border-radius:999px;
      }
      #bird-mobile-audio-speed-control.is-collapsed .speed-heading label,
      #bird-mobile-audio-speed-control.is-collapsed select,
      #bird-mobile-audio-speed-control.is-collapsed [data-speed-hint],
      #bird-mobile-audio-speed-control.is-collapsed .speed-actions{display:none}
      #bird-mobile-audio-speed-control.is-collapsed .speed-heading{
        display:flex;justify-content:flex-end;
      }
      #bird-mobile-audio-speed-control.is-collapsed [data-speed-toggle]{
        min-height:30px;border:0;border-radius:999px;
        background:#e8f2ec;padding:6px 12px;font-size:12px;
      }
      #bird-mobile-audio-speed-control button:focus-visible,
      #bird-mobile-audio-speed-control select:focus-visible{
        outline:3px solid #70b9a2;outline-offset:2px;
      }
      @media(min-width:560px){
        #bird-mobile-audio-speed-control{
          grid-template-columns:auto minmax(120px,145px) minmax(0,1fr) auto;
          grid-template-areas:"heading select hint actions";
          width:min(650px,calc(100vw - 28px));
        }
        #bird-mobile-audio-speed-control .speed-heading{grid-area:heading}
        #bird-mobile-audio-speed-control select{grid-area:select}
        #bird-mobile-audio-speed-control [data-speed-hint]{grid-area:hint}
        #bird-mobile-audio-speed-control .speed-actions{grid-area:actions}
      }
    `;
    (document.head||document.body).appendChild(style);

    const panel=document.createElement("div");
    panel.id="bird-mobile-audio-speed-control";
    panel.setAttribute("role","group");
    panel.setAttribute("aria-label","ตัวปรับความเร็วเสียงบนมือถือ");
    panel.classList.add("is-collapsed");
    panel.innerHTML=`
      <div class="speed-heading">
        <label for="bird-mobile-audio-speed">ความเร็วเสียง</label>
        <button type="button" data-speed-toggle aria-controls="bird-mobile-audio-speed-control" aria-expanded="false" aria-label="ขยายตัวปรับความเร็วเสียง">🔊 ${formatMobileRate(mobileRate)}×</button>
      </div>
      <select id="bird-mobile-audio-speed" aria-label="เลือกความเร็วเสียง">
        <option value="0.75">ช้า 0.75×</option>
        <option value="0.9">ช้าเล็กน้อย 0.9×</option>
        <option value="1">ปกติ 1.0×</option>
        <option value="1.15">เร็ว 1.15×</option>
        <option value="1.3">เร็วขึ้น 1.3×</option>
        <option value="1.5">เร็วมาก 1.5×</option>
      </select>
      <span data-speed-hint aria-live="polite">ใช้กับเสียงครั้งต่อไป</span>
      <div class="speed-actions" aria-label="ควบคุมการเล่นเสียง">
        <button type="button" data-mobile-audio-control="pause" aria-label="พักเสียง">⏸</button>
        <button type="button" data-mobile-audio-control="resume" aria-label="เล่นเสียงต่อ">▶</button>
        <button type="button" data-mobile-audio-control="stop" aria-label="หยุดเสียง">■</button>
      </div>
    `;
    document.body.appendChild(panel);

    const select=panel.querySelector("select");
    const hint=panel.querySelector("[data-speed-hint]");
    const toggle=panel.querySelector("[data-speed-toggle]");
    if(!select||!toggle)return;
    select.value=String(mobileRate);

    toggle.addEventListener("click",()=>{
      const collapsed=panel.classList.toggle("is-collapsed");
      toggle.setAttribute("aria-expanded",String(!collapsed));
      toggle.setAttribute("aria-label",collapsed?"ขยายตัวปรับความเร็วเสียง":"ย่อแถบความเร็วเสียง");
      toggle.textContent=collapsed
        ?`🔊 ${formatMobileRate(mobileRate)}×`
        :"ย่อแถบ −";
    });

    panel.querySelectorAll("[data-mobile-audio-control]").forEach(control=>{
      control.addEventListener("click",()=>{
        const action=control.getAttribute("data-mobile-audio-control");
        if(action==="pause"){
          if(window.BirdChineseAudio?.pause)window.BirdChineseAudio.pause();else pausePlayback();
        }else if(action==="resume"){
          if(window.BirdChineseAudio?.resume)window.BirdChineseAudio.resume();else resumePlayback();
        }else if(action==="stop"){
          if(window.BirdChineseAudio?.stop)window.BirdChineseAudio.stop();else stopPlayback();
        }
      });
    });
    select.addEventListener("change",()=>{
      const wasPlaying=Boolean(currentAudio||activeMobileSources.length);
      if(wasPlaying){
        if(window.BirdChineseAudio?.stop)window.BirdChineseAudio.stop();else stopPlayback();
      }
      const rate=setMobilePlaybackRate(select.value);
      if(hint)hint.textContent=wasPlaying
        ?"ตั้งค่าแล้ว · กดฟังอีกครั้ง"
        :"บันทึกความเร็วแล้ว";
      select.value=String(rate);
      if(panel.classList.contains("is-collapsed")){
        toggle.textContent=`🔊 ${formatMobileRate(rate)}×`;
      }
    });
  }

  function formatMobileRate(rate){
    return Number(rate).toFixed(2).replace(/0$/,"");
  }
  function initializeMobileSpeedControl(){
    if(document.readyState==="loading"){
      document.addEventListener("DOMContentLoaded",mountMobileSpeedControl,{once:true});
    }else{
      mountMobileSpeedControl();
    }
  }

  function resetButton(button){
    if(!button)return;
    button.removeAttribute("aria-busy");
    button.dataset.audioPaused="false";
    button.textContent=button.dataset.idleText||"🔊 ฟังเสียง";
  }

  function pausePlayback(){
    if(currentAudio)currentAudio.pause();
    if(mobileContext&&mobileContext.state==="running"&&activeMobileSources.length){
      mobileContext.suspend().catch(()=>{});
    }
    if(activeButton){
      activeButton.dataset.audioPaused="true";
      activeButton.textContent="▶ เล่นต่อ";
    }
    const status=document.querySelector("[data-audio-status]");
    if(status)status.textContent="พักเสียงแล้ว · กด ▶ เพื่อเล่นต่อ";
  }

  function resumePlayback(){
    if(currentAudio)currentAudio.play().catch(()=>{});
    if(mobileContext&&mobileContext.state==="suspended"&&activeMobileSources.length){
      mobileContext.resume().catch(()=>{});
    }
    if(activeButton){
      activeButton.dataset.audioPaused="false";
      activeButton.textContent="กำลังเล่น…";
    }
    const status=document.querySelector("[data-audio-status]");
    if(status)status.textContent="กำลังเล่นเสียง Mandarin ต่อ";
  }

  function stopPlayback(){
    tokenState.value++;
    if(currentAudio){
      const audio=currentAudio;
      try{audio.pause();audio.currentTime=0;}catch{}
      audio._birdFinish?.(false);
      currentAudio=null;
    }
    activeMobileSources.forEach(source=>{
      try{source.onended=null;source.stop(0);source.disconnect();}catch{}
    });
    activeMobileSources=[];
    resetButton(activeButton);
    activeButton=null;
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

  // Audio-CMN's 了 clip is the full third-tone reading liǎo, and le1-le4 are full tones.
  // Play a short, quiet neutral le whose pitch follows the tone before it.
  // Handled here so sequences pinned in lesson content are corrected as well.
  function useNeutralLe(steps){
    return steps.map((step,index)=>{
      const file=step.candidates[0]||"";
      const previous=steps[index-1]?.candidates[0]||"";
      const isLe=file==="word-4e86"||/^le[1235]$/.test(file)||
        // le4 is also a real word (乐), so require a sign that it stands in for 了.
        (file==="le4"&&(step.playbackRate||/^wan[23]$/.test(previous)));
      if(!isLe)return step;
      const tone=/^[a-z]+([1-4])$/.exec(previous)?.[1]||"2";
      return {...step,candidates:["neutral-le-"+tone],playbackRate:null};
    });
  }

  // Audio-CMN's ti4 clip has no aspiration and sounds like di4, which erases the
  // 交替/浇地 contrast. Use the 替 recording of the same syllable. Remapped here, not
  // in the proxy, because browsers have the bad ti4 clip cached.
  const CLIP_REPLACEMENTS={ti4:"word-66ff"};
  function replaceBadClips(steps){
    return steps.map(step=>({
      ...step,candidates:step.candidates.map(file=>CLIP_REPLACEMENTS[file]||file)
    }));
  }

  function normalizeSteps(steps){
    if(!Array.isArray(steps))return [];
    return replaceBadClips(useNeutralLe(steps.map(step=>{
      if(typeof step==="string"){
        const raw=step.split("|").map(x=>x.trim()).filter(Boolean);
        const parsed=raw.map(value=>{
          const match=/^([a-z0-9-]+)(?:@([0-9]+(?:\.[0-9]+)?))?$/i.exec(value);
          return match?{file:match[1],rate:match[2]?Number(match[2]):null}:null;
        }).filter(Boolean);
        return {candidates:parsed.map(x=>x.file),playbackRate:parsed[0]?.rate||null,pauseAfterSeconds:0};
      }
      if(step&&typeof step==="object"){
        const raw=Array.isArray(step.candidates)?step.candidates:
          String(step.candidates||"").split("|");
        return {
          candidates:raw.map(x=>String(x).trim()).filter(Boolean),
          playbackRate:Number(step.playbackRate)||null,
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
    })));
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
          return {file,playbackRate:step.playbackRate||null,pauseAfterSeconds:step.pauseAfterSeconds||0};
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
      if(!await playFile(step.file,playToken,step.playbackRate||playbackRate)){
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
    // Some clips carry background hiss, so silence is judged against the clip's own
    // edges. The 5% cap protects clips that start or end directly on speech.
    const edge=Math.min(frames,Math.floor(buffer.sampleRate*0.06));
    let hiss=0;
    for(let c=0;c<channels;c++){
      const data=buffer.getChannelData(c);
      for(let i=0;i<edge;i++)hiss=Math.max(hiss,Math.abs(data[i]),Math.abs(data[frames-1-i]));
    }
    const threshold=Math.max(0.0012,peak*0.012,Math.min(hiss*1.6,peak*0.05));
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
        const stepRate=normalizePlaybackRate(steps[i].playbackRate||mobileRate);
        source.playbackRate.value=stepRate;
        source.connect(context.destination);
        const step=steps[i];
        source.start(startAt);
        sources.push(source);
        startAt+=(buffers[i].duration/stepRate)+MOBILE_GAP_SECONDS+(step.pauseAfterSeconds||0);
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

    // Use Web Audio on desktop and mobile. Resume synchronously in the click turn,
    // before any fetch/decode await, so desktop autoplay policies do not reject playback.
    const context=getMobileAudioContext();
    if(context){
      const resumePromise=context.state==="running"?Promise.resolve():context.resume().catch(()=>null);
      const played=await playMobileSequence(steps,button,playToken,context,resumePromise);
      if(played)return true;
      if(playToken!==tokenState.value)return false;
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

  // Shared recorded-audio playback for desktop and mobile; native speech remains available for other controls.
  window.BirdMobilePinyinAudio={
    playPinyinFallback(pinyinText,button,options={}){
      const hanzi=String(options.hanzi||button?.getAttribute?.("data-say")||"");
      const steps=parsePinyinSteps(pinyinText,true,{...options,hanzi});
      if(!steps.length)return Promise.resolve(false);
      return playSequence(steps,button,options);
    },
    // Pinyin phonetic cards already carry verified Audio-CMN filename sequences.
    // Route these through Web Audio so AudioContext resumes during the user's tap.
    playAudioSequence(rawSteps,button,options={}){
      return playSequence(rawSteps,button,options);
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
