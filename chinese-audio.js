/* BIRD CHINESE CLASS AI THAILAND
   Mandarin audio helper:
   - Prefer a real zh-CN/cmn-CN voice over the browser's default voice.
   - Prefer installed natural/neural Chinese voices where available.
   - Allow teacher-recorded audio files through data-audio-src.
   - Never read Latin Pinyin as English letter names.
*/
(function(){
  "use strict";
  const LANG_RE=/^(zh[-_](CN|Hans)|cmn[-_]CN)(-|$)/i;
  const PREFERRED=/(xiaoxiao|yunxi|yunyang|yunfeng|xiaoyi|ting[- ]?ting|mandarin|普通话)/i;
  let voices=[];
  let currentAudio=null;
  let activeButton=null;
  let speechState=null;
  let speechPaused=false;
  let desktopControls=null;

  function refreshVoices(){
    if(!("speechSynthesis" in window)) return [];
    voices=window.speechSynthesis.getVoices().filter(v=>LANG_RE.test(v.lang||""));
    return voices;
  }
  function bestVoice(){
    refreshVoices();
    if(!voices.length)return null;
    // Never select an English or other non-Mandarin voice merely because no
    // zh-CN voice is installed. A missing Mandarin voice must enter the
    // explicit fallback/error path instead of speaking Chinese incorrectly.
    const mandarinVoices=voices.filter(v=>
      /^zh[-_]CN(?:$|[-_])/i.test(String(v.lang||""))||
      /^cmn[-_]CN(?:$|[-_])/i.test(String(v.lang||""))||
      /^zh[-_]Hans(?:$|[-_])/i.test(String(v.lang||""))
    );
    if(!mandarinVoices.length)return null;
    return mandarinVoices.map(v=>{
      let score=0;
      if(/^zh[-_]CN(?:$|[-_])/i.test(v.lang))score+=100;
      else if(/^cmn[-_]CN(?:$|[-_])/i.test(v.lang))score+=95;
      else if(/^zh[-_]Hans/i.test(v.lang))score+=85;
      if(PREFERRED.test(v.name||""))score+=40;
      if(/neural|natural/i.test(v.name||""))score+=25;
      if(/huihui|kangkang/i.test(v.name||""))score-=8;
      if(/microsoft/i.test(v.name||""))score+=12;
      if(/google/i.test(v.name||""))score+=14;
      if(v.localService===false)score+=4;
      if(v.default)score+=1;
      return {voice:v,score};
    }).sort((a,b)=>b.score-a.score)[0].voice;
  }
  // Mobile uses the same browser-native Mandarin voice selection as Desktop.
  function isMobileSpeechDevice(){
    const ua=String(window.navigator?.userAgent||"");
    if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua))return true;
    try{
      const coarse=window.matchMedia?.("(pointer: coarse)")?.matches;
      const width=Math.min(Number(window.innerWidth)||0,Number(window.innerHeight)||0);
      return Boolean(coarse&&width>0&&width<1000);
    }catch{return false;}
  }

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
  function setStatus(text){
    document.querySelectorAll("[data-audio-status]").forEach(n=>n.textContent=text);
  }
  function markButton(button,busy){
    if(activeButton&&activeButton!==button) activeButton.removeAttribute("aria-busy");
    activeButton=busy?button:null;
    if(button){
      if(busy) button.setAttribute("aria-busy","true");
      else{
        button.removeAttribute("aria-busy");
        button.dataset.audioPaused="false";
      }
    }
  }
  async function playRecorded(url,button){
    stop();
    try{
      currentAudio=new Audio(url);
      markButton(button,true);
      currentAudio.onended=()=>{currentAudio=null;markButton(button,false);showDesktopControls(false);};
      currentAudio.onerror=()=>{currentAudio=null;markButton(button,false);showDesktopControls(false);showToast("ไฟล์เสียงนี้เปิดไม่ได้ กรุณาตรวจสอบไฟล์ MP3");};
      await currentAudio.play();
      setStatus("กำลังเล่นเสียงบันทึก");
      showDesktopControls(true);
    }catch(e){currentAudio=null;markButton(button,false);showDesktopControls(false);showToast("ไม่สามารถเล่นไฟล์เสียงได้");}
  }
  function pause(){
    speechPaused=true;
    if("speechSynthesis" in window)window.speechSynthesis.pause();
    if(currentAudio)currentAudio.pause();
    window.BirdMobilePinyinAudio?.pause?.();
    window.BirdPinyinAudio?.pause?.();
    setStatus("พักเสียงแล้ว · กดเล่นต่อเพื่อฟังต่อ");
  }
  function resume(){
    speechPaused=false;
    const shouldRestartChunk=Boolean(speechState&&"speechSynthesis" in window&&!window.speechSynthesis.speaking);
    if("speechSynthesis" in window)window.speechSynthesis.resume();
    if(shouldRestartChunk&&speechState?.playNextChunk){
      setTimeout(()=>speechState?.playNextChunk?.(),0);
    }
    if(currentAudio)currentAudio.play().catch(()=>{});
    window.BirdMobilePinyinAudio?.resume?.();
    window.BirdPinyinAudio?.resume?.();
    setStatus("กำลังเล่นเสียงต่อ");
  }
  function stop(){
    speechState=null;
    speechPaused=false;
    if(currentAudio){currentAudio.pause();try{currentAudio.currentTime=0;}catch{}currentAudio=null;}
    if("speechSynthesis" in window)window.speechSynthesis.cancel();
    window.BirdMobilePinyinAudio?.stop?.();
    window.BirdPinyinAudio?.stop?.();
    if(activeButton)markButton(activeButton,false);
    activeButton=null;
    showDesktopControls(false);
    setStatus("หยุดเสียงแล้ว");
  }
  function resolveNearbyPinyin(button){
    if(!button||typeof button.closest!=="function")return "";
    const scopes=[
      ".word",".line",".guided-substitution-result",".guided-substitution-choice",
      ".guided-substitution-line",".grammar-example",".phonetic-practice-card"
    ];
    const selectors=[
      ".pinyin",".guided-substitution-pinyin",".guided-substitution-choice-pinyin",
      ".grammar-example-pinyin",".phonetic-practice-pinyin"
    ];
    for(const selector of scopes){
      const card=button.closest(selector);
      if(!card)continue;
      // Dialogue rows render Pinyin in a plain <small> element, not .pinyin.
      // Scope this exception to .line so speaker labels elsewhere are never read.
      const nodes=selector===".line"
        ?[...card.querySelectorAll("small"),...selectors.map(sel=>card.querySelector(sel)).filter(Boolean)]
        :selectors.map(sel=>card.querySelector(sel)).filter(Boolean);
      for(const node of nodes){
        const value=String(node?.textContent||"").trim().replace(/^Pinyin\s*[:：]\s*/i,"");
        // Only accept visible Latin Pinyin; never infer pronunciation from Hanzi.
        if(value&&/[A-Za-züÜǖǘǚǜāáǎàēéěèīíǐìōóǒòūúǔù]/i.test(value)&&
          !/[\u0E00-\u0E7F\u3400-\u9fff]/.test(value))return value;
      }
    }
    return "";
  }
  function startRecordedFallback(button,opts,report){
    let pinyin=String(opts.pinyin||button?.getAttribute?.("data-pinyin")||button?.dataset?.pinyin||resolveNearbyPinyin(button)||"").trim();
    const hanzi=String(opts.hanzi||button?.getAttribute?.("data-say")||button?.dataset?.say||"").trim();
    let tokens=opts.tokens||null;
    if(!tokens&&button?.dataset?.tokens){
      try{tokens=JSON.parse(button.dataset.tokens);}catch{tokens=null;}
    }
    const parse=value=>window.BirdMandarinPronunciation?.parsePinyin?.(value,{hanzi,tokens})||[];
    // Substitution choices such as 你来 have no lesson Pinyin, and some entries have
    // Pinyin that does not line up with the Hanzi. Look those up in the dictionary.
    if(!pinyin||parse(pinyin).some(item=>item.audioUnsupported)){
      pinyin=window.BirdHanziPinyin?.toPinyin?.(hanzi)||pinyin;
    }
    const primary=window.BirdMobilePinyinAudio;
    const secondary=window.BirdPinyinAudio;
    const player=typeof primary?.playPinyinFallback==="function"?primary:secondary;
    if(!pinyin||typeof player?.playPinyinFallback!=="function")return false;
    const parsed=parse(pinyin);
    const hasErhua=parsed.some(item=>item.erhua||item.rule==="erhua-requires-native-tts");
    const hasNeutral=parsed.some(item=>item.surfaceTone===5||item.contour==="neutral");
    try{
      if("speechSynthesis" in window)window.speechSynthesis.cancel();
      speechState=null;
      speechPaused=false;
      setStatus("กำลังใช้เสียง Mandarin บันทึกตามพินอินและวรรณยุกต์");
      showDesktopControls(true);
      const playback=player.playPinyinFallback(pinyin,button,{hanzi,tokens,rate:opts.rate});
      Promise.resolve(playback).then(ok=>{
        if(ok){
          const successMessage=hasErhua
            ?"เล่นเสียงจากไฟล์บันทึกสำเร็จ · เสียง儿化ใช้เสียงพยางค์ฐานแทนเมื่ออุปกรณ์ไม่มีเสียง Mandarin"
            :"เล่นเสียง Mandarin สำเร็จ · ใช้กฎออกเสียงมาตรฐาน";
          setStatus(successMessage);
          if(typeof opts.onStart==="function"){try{opts.onStart();}catch{}}
          report(successMessage,"info");
          showDesktopControls(false);
        }else{
          const msg=hasErhua
            ?"ประโยคนี้มีเสียง儿化 เช่น 哪儿/这儿 ซึ่งไฟล์เสียงสำรองไม่มีเสียงที่ตรง กรุณาติดตั้งเสียง Chinese (Mandarin) ในการตั้งค่าโทรศัพท์เพื่อให้อ่านได้ถูกต้อง"
            :hasNeutral
              ?"ประโยคนี้มีเสียงเบา 轻声 แต่คลังเสียงสำรองไม่มีไฟล์เสียงเบาที่ถูกต้อง กรุณาติดตั้งเสียง Chinese (Mandarin) ในการตั้งค่าอุปกรณ์"
              :"เสียง Mandarin มีพยางค์ที่ไม่มีไฟล์เสียง ระบบจึงไม่อ่านประโยคขาด กรุณาตรวจสอบอินเทอร์เน็ตหรือลองอีกครั้ง";
          setStatus(msg);showToast(msg);report(msg,"error");showDesktopControls(false);
        }
      }).catch(()=>{
        const msg="เสียง Mandarin มีข้อผิดพลาด กรุณาตรวจสอบอินเทอร์เน็ตและลองใหม่";
        setStatus(msg);showToast(msg);report(msg,"error");showDesktopControls(false);
      });
      return true;
    }catch(e){return false;}
  }
  function splitSpeechChunks(text,maxLength=90){
    const remaining=String(text||"").trim();
    if(!remaining)return [];
    const result=[];
    let rest=remaining;
    const boundaries=/[。！？!?；;，,、]/g;
    while(rest.length>maxLength){
      let splitAt=-1,lastMatch;
      boundaries.lastIndex=0;
      while((lastMatch=boundaries.exec(rest))&&lastMatch.index<maxLength){
        if(lastMatch.index>=Math.floor(maxLength*.45))splitAt=lastMatch.index+lastMatch[0].length;
      }
      if(splitAt<0){
        const space=rest.lastIndexOf(" ",maxLength);
        splitAt=space>Math.floor(maxLength*.5)?space+1:maxLength;
      }
      // Keep every character and whitespace exactly once across queued chunks.
      result.push(rest.slice(0,splitAt));
      rest=rest.slice(splitAt);
    }
    if(rest)result.push(rest);
    return result;
  }
  function showDesktopControls(visible){
    if(isMobileSpeechDevice())return;
    if(desktopControls)desktopControls.style.display=visible?"flex":"none";
  }
  function mountDesktopControls(){
    if(isMobileSpeechDevice()||!document.body||desktopControls)return;
    const panel=document.createElement("div");
    panel.id="bird-audio-control-panel";
    panel.setAttribute("role","group");
    panel.setAttribute("aria-label","ตัวควบคุมเสียงภาษาจีน");
    panel.style.cssText="position:fixed;right:18px;bottom:18px;z-index:99990;display:none;gap:8px;align-items:center;padding:9px 12px;border:1px solid #cbdccf;border-radius:14px;background:#fffdf7;box-shadow:0 5px 22px rgba(24,59,50,.16);font:600 13px system-ui,sans-serif;color:#183b32";
    panel.innerHTML='<button type="button" data-audio-control="pause">⏸ พัก</button><button type="button" data-audio-control="resume">▶ เล่นต่อ</button><button type="button" data-audio-control="stop">■ หยุด</button>';
    panel.addEventListener("click",event=>{
      const action=event.target?.closest?.("[data-audio-control]")?.getAttribute("data-audio-control");
      if(action==="pause")pause();else if(action==="resume")resume();else if(action==="stop")stop();
    });
    document.body.appendChild(panel);
    desktopControls=panel;
  }
  function speak(text,button,options){
    const opts=(options&&typeof options==="object")?options:{};
    const report=(msg,type)=>{if(typeof opts.onStatus==="function") opts.onStatus(msg,type||"info");};
    const phrase=(text||"").trim();
    if(!phrase) return;
    // Pinyin drill buttons pass a hidden Hanzi syllable to Mandarin TTS.
    // The page displays only Latin Pinyin; the Chinese character is audio-only.
    if(!/[\u3400-\u9fff]/.test(phrase)){
      const msg="ไม่พบคำตัวอย่างเสียงภาษาจีนสำหรับรายการนี้";
      showToast(msg);
      report(msg,"warning");
      return false;
    }
    const mobileDevice=isMobileSpeechDevice();
    // Both platforms use the same browser-native Mandarin TTS voice and phrase-level playback.
    // Mobile's local speed selector adjusts utterance.rate without replacing the voice.
    if(!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)){
      if(startRecordedFallback(button,{...opts,hanzi:phrase},report))return true;
      const msg=mobileDevice
        ?"โทรศัพท์นี้ไม่มีระบบเสียงอ่าน Mandarin และไม่มีข้อมูลพินอินสำหรับเสียงสำรอง"
        :"เบราว์เซอร์นี้ไม่รองรับเสียงอ่านภาษาจีน";
      showToast(msg);
      setStatus(msg);
      report(msg,"error");
      return false;
    }
    const voice=bestVoice();
    if(!voice){
      // Desktop and Mobile use the same Pinyin parsing, tone-sandhi rules and recorded fallback.
      if(startRecordedFallback(button,{...opts,hanzi:phrase},report))return true;
      const msg=mobileDevice
        ?"ยังไม่พบเสียง Mandarin ในโทรศัพท์ และไม่มีพินอินสำหรับเสียงสำรอง กรุณาติดตั้ง Chinese (Mandarin / Simplified) ในการตั้งค่าเสียงพูด"
        :"ไม่พบเสียงจีนกลางในอุปกรณ์ กรุณาติดตั้งเสียง Chinese (Mandarin / Simplified) หรือใช้ไฟล์เสียงเจ้าของภาษา";
      setStatus(msg);
      showToast(msg);
      report(msg,"error");
      return false;
    }
    try{
      stop();
      const chunks=splitSpeechChunks(phrase);
      speechState={text:phrase,chunks,index:0,voice,button,opts,report,rate:
        mobileDevice&&Number.isFinite(window.BirdMobilePinyinAudio?.getPlaybackRate?.())
          ?window.BirdMobilePinyinAudio.getPlaybackRate()
          :(typeof opts.rate==="number"&&opts.rate>=0.5&&opts.rate<=1.5?opts.rate:0.92)};
      const playNextChunk=()=>{
        const state=speechState;
        if(!state||speechPaused)return;
        if(state.index>=state.chunks.length){
          speechState=null;markButton(button,false);
          setStatus("อ่านครบทุกประโยคแล้ว");
          report("อ่านครบทุกประโยคแล้ว","success");
          showDesktopControls(false);
          return;
        }
        const chunk=state.chunks[state.index];
        const utterance=new SpeechSynthesisUtterance(chunk);
        utterance.voice=voice;
        utterance.lang=voice.lang||"zh-CN";
        utterance.rate=state.rate;
        utterance.pitch=1.0;
        utterance.volume=1.0;
        utterance.onstart=()=>{
          markButton(button,true);
          setStatus("เสียง Mandarin · ช่วง "+(state.index+1)+"/"+state.chunks.length+" · "+voice.name);
          if(state.index===0&&typeof opts.onStart==="function"){try{opts.onStart();}catch{}}
          showDesktopControls(true);
        };
        utterance.onend=()=>{
          if(speechState!==state)return;
          state.index++;
          setTimeout(playNextChunk,45);
        };
        utterance.onerror=()=>{
          if(speechState!==state)return;
          speechState=null;markButton(button,false);
          showDesktopControls(false);
          if(startRecordedFallback(button,{...opts,hanzi:phrase},report))return;
          const msg="เสียงอ่านหยุดก่อนจบประโยค กรุณาลองอีกครั้ง";
          setStatus(msg);showToast(msg);report(msg,"error");
        };
        window.speechSynthesis.speak(utterance);
      };
      speechState.playNextChunk=playNextChunk;
      playNextChunk();
      return true;
    }catch(e){
      speechState=null;markButton(button,false);
      const msg="ไม่สามารถเริ่มเสียงอ่านภาษาจีนได้";
      showToast(msg);report(msg,"error");
      return false;
    }
  }
  const AUDIO_KEYS={"final-a":"啊","final-o":"哦","final-e":"婀","final-i":"衣","final-u":"乌","final-umlaut-u":"迂","final-ai":"哀","final-ei":"诶","final-ao":"凹","final-ou":"欧","final-en":"恩","final-ie":"耶","final-uo":"窝","final-an":"安","final-ang":"肮","final-ing":"英","final-iou":"优"};
  function handleClick(event){
    const control=event.target.closest?.("[data-audio-control]");
    if(control)return;
    const button=event.target.closest("[data-audio-key],[data-say],[data-audio-src]");
    if(!button)return;
    event.preventDefault();
    if(button.hasAttribute("aria-busy")){
      if(speechPaused||button.dataset.audioPaused==="true"){
        resume();
        button.dataset.audioPaused="false";
        if(speechState)button.textContent="⏸ กำลังเล่น…";
        return;
      }
      pause();
      button.dataset.audioPaused="true";
      button.textContent="▶ เล่นต่อ";
      return;
    }
    const src=button.getAttribute("data-audio-src");
    if(src){playRecorded(src,button);return;}
    const key=button.getAttribute("data-audio-key");
    if(key){speak(AUDIO_KEYS[key]||"",button);return;}
    speak(button.getAttribute("data-say"),button);
  }
  document.addEventListener("click",handleClick);
  if("speechSynthesis" in window){
    refreshVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged",()=>{
      const v=bestVoice();
      setStatus(v?"เสียงอ่านที่เลือก: "+v.name+" · "+v.lang:"ไม่พบเสียง Mandarin zh-CN ในเครื่องนี้");
    });
    setTimeout(()=>{
      const v=bestVoice();
      setStatus(v?"เสียงอ่านที่เลือก: "+v.name+" · "+v.lang:"ไม่พบเสียง Mandarin zh-CN ในเครื่องนี้");
    },900);
  }
  window.BirdChineseAudio={
    speak,playRecorded,pause,resume,stop,
    refreshVoices,bestVoice,isMobileAudioDevice:isMobileSpeechDevice,
    splitSpeechChunks
  };
  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",mountDesktopControls,{once:true});
  }else{
    mountDesktopControls();
  }
})();