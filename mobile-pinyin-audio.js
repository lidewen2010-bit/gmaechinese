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

  function parsePinyinSteps(pinyinText,applySandhi=true,options={}){
    const engine=window.BirdMandarinPronunciation;
    if(!engine||typeof engine.toAudioSteps!=="function")return [];
    return engine.toAudioSteps(pinyinText,{
      ...options,
      applySandhi:applySandhi!==false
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
          pauseAfterSeconds:Math.max(0,Math.min(1,Number(step.pauseAfterSeconds)||0)),
          baseTone:Number(step.baseTone)||0,
          surfaceTone:Number(step.surfaceTone)||0,
          contour:String(step.contour||"full"),
          rule:String(step.rule||"lexical")
        };
      }
      return {candidates:[],pauseAfterSeconds:0};
    }).filter(step=>step.candidates.length);
  }

  async function playFile(file,playToken){
    if(!/^[a-z0-9-]+$/i.test(file))return false;
    return new Promise(resolve=>{
      const audio=new Audio(AUDIO_PROXY+encodeURIComponent(file));
      audio.playbackRate=mobileRate;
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

  async function playLegacySequence(steps,button,playToken){
    let failed=false;
    for(const step of steps){
      if(playToken!==tokenState.value)break;
      if(!await playFile(step.file,playToken)){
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
    return playLegacySequence(resolvedFiles,button,playToken);
  }

  // This file is invoked only on mobile by chinese-audio.js.
  // Desktop continues to use its original browser speech path and original audio player.
  window.BirdMobilePinyinAudio={
    playPinyinFallback(pinyinText,button,options={}){
      const hanzi=String(options.hanzi||button?.getAttribute?.("data-say")||"");
      const steps=parsePinyinSteps(pinyinText,true,{...options,hanzi});
      if(!steps.length)return Promise.resolve(false);
      return playSequence(steps,button);
    },
    stop:stopPlayback,
    isMobileAudioDevice,
    parsePinyinSteps,
    getPlaybackRate(){return mobileRate;},
    setPlaybackRate:setMobilePlaybackRate,
    getSupportedPlaybackRates(){return SUPPORTED_MOBILE_RATES.slice();}
  };
  initializeMobileSpeedControl();
})();
