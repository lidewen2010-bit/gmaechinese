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

  function readStoredMobileRate(){
    try{return normalizeMobileRate(window.localStorage?.getItem(MOBILE_RATE_STORAGE_KEY));}
    catch{return DEFAULT_MOBILE_RATE;}
  }

  function setMobilePlaybackRate(value){
    mobileRate=normalizeMobileRate(value);
    try{window.localStorage?.setItem(MOBILE_RATE_STORAGE_KEY,String(mobileRate));}catch{}
    return mobileRate;
  }

  /*
   * Standard Pinyin syllable inventory adapted from pinyin-split (ISC License).
   * Copyright (c) 2020, Pepe Becker.
   * Permission to use, copy, modify, and/or distribute this software for any
   * purpose with or without fee is hereby granted, provided that the above
   * copyright notice and this permission notice appear in all copies.
   * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
   * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
   * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
   * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
   * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
   * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
   * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
   */
  const PINYIN_SYLLABLES=new Set(["a","ai","an","ang","ao","ba","bai","ban","bang","bao","bei","ben","beng","bi","bian","biao","bie","bin","bing","bo","bu","ca","cai","can","cang","cao","ce","cei","cen","ceng","cha","chai","chan","chang","chao","che","chen","cheng","chi","chong","chou","chu","chua","chuai","chuan","chuang","chui","chun","chuo","ci","cong","cou","cu","cuan","cui","cun","cuo","da","dai","dan","dang","dao","de","dei","den","deng","di","dian","diao","die","ding","diu","dong","dou","du","duan","dui","dun","duo","e","ei","en","er","fa","fan","fang","fei","fen","feng","fo","fou","fu","ga","gai","gan","gang","gao","ge","gei","gen","geng","gong","gou","gu","gua","guai","guan","guang","gui","gun","guo","ha","hai","han","hang","hao","he","hei","hen","heng","hm","hng","hong","hou","hu","hua","huai","huan","huang","hui","hun","huo","ji","jia","jian","jiang","jiao","jie","jin","jing","jiong","jiu","ju","juan","jue","jun","ka","kai","kan","kang","kao","ke","kei","ken","keng","kong","kou","ku","kua","kuai","kuan","kuang","kui","kun","kuo","lü","la","lai","lan","lang","lao","le","lüe","lei","leng","li","lia","lian","liang","liao","lie","lin","ling","liu","long","lou","lu","luan","lun","luo","m","ma","mai","man","mang","mao","me","mei","men","meng","mi","mian","miao","mie","min","ming","miu","mo","mou","mu","n","nü","na","nai","nan","nang","nao","ne","nüe","nei","nen","neng","ng","ni","nian","niang","niao","nie","nin","ning","niu","nong","nou","nu","nuan","nuo","o","ou","pa","pai","pan","pang","pao","pei","pen","peng","pi","pian","piao","pie","pin","ping","po","pou","pu","qi","qia","qian","qiang","qiao","qie","qin","qing","qiong","qiu","qu","quan","que","qun","ran","rang","rao","re","ren","reng","ri","rong","rou","ru","rua","ruan","rui","run","ruo","sa","sai","san","sang","sao","se","sei","sen","seng","sha","shai","shan","shang","shao","she","shei","shen","sheng","shi","shou","shu","shua","shuai","shuan","shuang","shui","shun","shuo","si","song","sou","su","suan","sui","sun","suo","ta","tai","tan","tang","tao","te","teng","ti","tian","tiao","tie","ting","tong","tou","tu","tuan","tui","tun","tuo","wa","wai","wan","wang","wei","wen","weng","wo","wu","xi","xia","xian","xiang","xiao","xie","xin","xing","xiong","xiu","xu","xuan","xue","xun","ya","yan","yang","yao","ye","yi","yin","ying","yong","you","yu","yuan","yue","yun","za","zai","zan","zang","zao","ze","zei","zen","zeng","zha","zhai","zhan","zhang","zhao","zhe","zhei","zhen","zheng","zhi","zhong","zhou","zhu","zhua","zhuai","zhuan","zhuang","zhui","zhun","zhuo","zi","zong","zou","zuan","zui","zun","zuo","zu"]);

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

  function mountMobileSpeedControl(){
    if(!isMobileAudioDevice()||!document.body||typeof document.createElement!=="function")return;
    if(document.getElementById?.("bird-mobile-audio-speed-control"))return;

    const style=document.createElement("style");
    style.textContent=`
      #bird-mobile-audio-speed-control{
        position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));
        transform:translateX(-50%);z-index:10000;display:flex;align-items:center;
        gap:9px;max-width:calc(100vw - 20px);padding:9px 12px;
        border:1px solid #cbdccf;border-radius:16px;background:#fffdf7;
        color:#183b32;box-shadow:0 5px 22px rgba(24,59,50,.18);
        font:600 13px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;
      }
      #bird-mobile-audio-speed-control label{white-space:nowrap}
      #bird-mobile-audio-speed-control select{
        max-width:145px;padding:7px 9px;border:1px solid #b9cfc0;
        border-radius:10px;background:#f2f7f1;color:#183b32;font:inherit;
      }
      #bird-mobile-audio-speed-control [data-speed-hint]{
        max-width:116px;color:#60756b;font-size:11px;font-weight:500;
      }
    `;
    (document.head||document.body).appendChild(style);

    const panel=document.createElement("div");
    panel.id="bird-mobile-audio-speed-control";
    panel.setAttribute("role","group");
    panel.setAttribute("aria-label","ตัวปรับความเร็วเสียงบนมือถือ");
    panel.innerHTML=`
      <label for="bird-mobile-audio-speed">ความเร็วเสียง</label>
      <select id="bird-mobile-audio-speed" aria-label="เลือกความเร็วเสียง">
        <option value="0.75">ช้า 0.75×</option>
        <option value="0.9">ช้าเล็กน้อย 0.9×</option>
        <option value="1">ปกติ 1.0×</option>
        <option value="1.15">เร็ว 1.15×</option>
        <option value="1.3">เร็วขึ้น 1.3×</option>
        <option value="1.5">เร็วมาก 1.5×</option>
      </select>
      <span data-speed-hint aria-live="polite">ใช้กับเสียงครั้งต่อไป</span>
      <button type="button" data-mobile-audio-control="pause" aria-label="พักเสียง" style="border:0;background:#e8f2ec;border-radius:9px;padding:7px 9px;color:#183b32;font:inherit">⏸</button>
      <button type="button" data-mobile-audio-control="resume" aria-label="เล่นเสียงต่อ" style="border:0;background:#e8f2ec;border-radius:9px;padding:7px 9px;color:#183b32;font:inherit">▶</button>
      <button type="button" data-mobile-audio-control="stop" aria-label="หยุดเสียง" style="border:0;background:#f7ece7;border-radius:9px;padding:7px 9px;color:#6a3528;font:inherit">■</button>
    `;
    document.body.appendChild(panel);

    const select=panel.querySelector("select");
    const hint=panel.querySelector("[data-speed-hint]");
    if(!select)return;
    select.value=String(mobileRate);
    panel.querySelectorAll("[data-mobile-audio-control]").forEach(control=>{
      control.addEventListener("click",()=>{
        const action=control.getAttribute("data-mobile-audio-control");
        if(action==="pause")pausePlayback();
        else if(action==="resume")resumePlayback();
        else if(action==="stop"){if(window.BirdChineseAudio?.stop)window.BirdChineseAudio.stop();else stopPlayback();}
      });
    });
    select.addEventListener("change",()=>{
      const wasPlaying=Boolean(currentAudio||activeMobileSources.length);
      if(wasPlaying)stopPlayback();
      const rate=setMobilePlaybackRate(select.value);
      if(hint)hint.textContent=wasPlaying
        ?"ตั้งค่าแล้ว · กดฟังอีกครั้ง"
        :"บันทึกความเร็วแล้ว";
      select.value=String(rate);
    });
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

  function pinyinTokenToSyllable(token){
    const raw=String(token||"").toLowerCase();
    const numericTone=raw.match(/([1-5])$/);
    let tone=numericTone?Number(numericTone[1]):5;
    let clean="";
    for(const ch of raw){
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

  function normalizePinyinSyllable(value){
    return String(value||"")
      .normalize("NFD")
      .replace(/[\u0304\u0301\u030c\u0300]/g,"")
      .normalize("NFC")
      .toLowerCase()
      .replace(/[1-5]/g,"")
      .replace(/^([jqxy])v/,"$1u")
      .replace(/v/g,"ü");
  }

  // Preserve the original tone-marked characters while splitting joined word Pinyin.
  // Examples: bàba -> bà + ba; tóufa -> tóu + fa; xióngmāo -> xióng + māo.
  function splitJoinedPinyinToken(token){
    const original=String(token||"");
    const normalized=normalizePinyinSyllable(original);
    if(PINYIN_SYLLABLES.has(normalized))return [original];

    const parts=[];
    let end=original.length;
    while(end>0){
      let start=-1;
      // Longest valid suffix first; this follows the segmentation strategy of pinyin-split.
      for(let candidateStart=0;candidateStart<end;candidateStart++){
        if(/[1-5]/.test(original[candidateStart]))continue;
        if(PINYIN_SYLLABLES.has(normalizePinyinSyllable(original.slice(candidateStart,end)))){
          start=candidateStart;
          break;
        }
      }
      if(start<0)return null;
      parts.unshift(original.slice(start,end));
      end=start;
    }
    return parts.length?parts:null;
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
          wordIndex:Number.isInteger(step.wordIndex)?step.wordIndex:null,
          phraseIndex:Number.isInteger(step.phraseIndex)?step.phraseIndex:null
        };
      }
      return {candidates:[],pauseAfterSeconds:0};
    }).filter(step=>step.candidates.length);
  }

  async function playFile(file,playToken,playbackRate=mobileRate){
    if(!/^[a-z0-9-]+$/i.test(file))return false;
    return new Promise(resolve=>{
      const audio=new Audio(AUDIO_PROXY+encodeURIComponent(file));
      audio.playbackRate=normalizeMobileRate(playbackRate);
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
    const playbackRate=isMobileAudioDevice()?mobileRate:normalizeMobileRate(options.rate??1.0);
    if(!steps.length)return false;
    stopPlayback();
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
