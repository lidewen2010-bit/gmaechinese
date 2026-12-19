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

  function refreshVoices(){
    if(!("speechSynthesis" in window)) return [];
    voices=window.speechSynthesis.getVoices().filter(v=>LANG_RE.test(v.lang||""));
    return voices;
  }
  function bestVoice(){
    refreshVoices();
    if(!voices.length) return null;
    return voices.map(v=>{
      let score=0;
      if(/^zh[-_]CN$/i.test(v.lang)) score+=100;
      else if(/^cmn[-_]CN$/i.test(v.lang)) score+=95;
      else if(/^zh[-_]Hans/i.test(v.lang)) score+=85;
      if(PREFERRED.test(v.name||"")) score+=40;
      if(/neural|natural/i.test(v.name||"")) score+=25;
      if(/huihui|kangkang/i.test(v.name||"")) score-=8;
      if(/microsoft/i.test(v.name||"")) score+=12;
      if(/google/i.test(v.name||"")) score+=14;
      if(v.localService===false) score+=4;
      if(v.default) score+=1;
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
      else button.removeAttribute("aria-busy");
    }
  }
  async function playRecorded(url,button){
    try{
      if(currentAudio){currentAudio.pause();currentAudio.currentTime=0;}
      currentAudio=new Audio(url);
      markButton(button,true);
      currentAudio.onended=()=>markButton(button,false);
      currentAudio.onerror=()=>{markButton(button,false);showToast("ไฟล์เสียงนี้เปิดไม่ได้ กรุณาตรวจสอบไฟล์ MP3");};
      await currentAudio.play();
      setStatus("กำลังเล่นเสียงบันทึก");
    }catch(e){markButton(button,false);showToast("ไม่สามารถเล่นไฟล์เสียงได้");}
  }
  function stop(){
    if(currentAudio){currentAudio.pause();currentAudio.currentTime=0;currentAudio=null;}
    if("speechSynthesis" in window) window.speechSynthesis.cancel();
    if(isMobileSpeechDevice()) window.BirdMobilePinyinAudio?.stop?.();
    if(activeButton) markButton(activeButton,false);
  }
  function startMobileRecordedFallback(button,opts,report){
    const pinyin=String(opts.pinyin||button?.getAttribute?.("data-pinyin")||button?.dataset?.pinyin||"").trim();
    const player=window.BirdMobilePinyinAudio;
    if(!pinyin||typeof player?.playPinyinFallback!=="function")return false;
    try{
      if("speechSynthesis" in window)window.speechSynthesis.cancel();
      setStatus("กำลังใช้เสียง Mandarin บันทึก");
      const playback=player.playPinyinFallback(pinyin,button);
      Promise.resolve(playback).then(ok=>{
        if(ok){
          setStatus("เสียง Mandarin บันทึก · ใช้เป็นเสียงสำรองของอุปกรณ์นี้");
          if(typeof opts.onStart==="function"){try{opts.onStart();}catch{}}
          report("ใช้เสียง Mandarin ที่บันทึกไว้เป็นเสียงสำรอง","info");
        }else{
          const msg="เปิดเสียง Mandarin สำรองไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตและระดับเสียง";
          setStatus(msg);
          showToast(msg);
          report(msg,"error");
        }
      }).catch(()=>{
        const msg="เปิดเสียง Mandarin สำรองไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตและระดับเสียง";
        setStatus(msg);
        showToast(msg);
        report(msg,"error");
      });
      return true;
    }catch(e){
      return false;
    }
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
      if(mobileDevice&&startMobileRecordedFallback(button,opts,report))return true;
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
      // Keep the original Desktop Audio-CMN fallback. A phone must not silently switch
      // to a different speaker made from stitched syllables.
      if(!mobileDevice){
        const pinyinFallback=opts.pinyin||button?.getAttribute?.("data-pinyin")||"";
        if(pinyinFallback&&window.BirdPinyinAudio?.playPinyinFallback){
          window.BirdPinyinAudio.playPinyinFallback(pinyinFallback,button).then(ok=>{
            if(ok){
              setStatus("เล่นเสียงพยางค์จาก Audio-CMN (อุปกรณ์นี้ไม่มีเสียง TTS ภาษาจีน)");
              if(typeof opts.onStart==="function"){try{opts.onStart();}catch{}}
              report("เล่นเสียงพยางค์ภาษาจีนจาก Audio-CMN","info");
            }else{
              const msg="ไม่พบเสียงจีนกลางในอุปกรณ์ กรุณาติดตั้งเสียง Chinese (Mandarin / Simplified) หรือตรวจสอบอินเทอร์เน็ต";
              setStatus("ไม่พบเสียง Mandarin (zh-CN) ในอุปกรณ์นี้");
              showToast(msg);
              report(msg,"error");
            }
          });
          return true;
        }
      }
      if(mobileDevice&&startMobileRecordedFallback(button,opts,report))return true;
      const msg=mobileDevice
        ?"ยังไม่พบเสียง Mandarin ในโทรศัพท์ และไม่มีพินอินสำหรับเสียงสำรอง กรุณาติดตั้ง Chinese (Mandarin / Simplified) ในการตั้งค่าเสียงพูด"
        :"ไม่พบเสียงจีนกลางในอุปกรณ์ กรุณาติดตั้งเสียง Chinese (Mandarin / Simplified) หรือใช้ไฟล์เสียงเจ้าของภาษา";
      setStatus(msg);
      showToast(msg);
      report(msg,"error");
      return false;
    }
    try{
      window.speechSynthesis.cancel();
      const utterance=new SpeechSynthesisUtterance(phrase);
      utterance.voice=voice;
      utterance.lang=voice.lang||"zh-CN";
      // Desktop keeps its existing per-page rate values. Mobile uses the same TTS engine
      // and selected voice, with its own on-device speed control (default 1.0×).
      const requestedRate=(typeof opts.rate==="number"&&opts.rate>=0.5&&opts.rate<=1.5)?opts.rate:0.92;
      const selectedMobileRate=mobileDevice?window.BirdMobilePinyinAudio?.getPlaybackRate?.():null;
      utterance.rate=mobileDevice&&Number.isFinite(selectedMobileRate)?selectedMobileRate:requestedRate;
      utterance.pitch=1.0;
      utterance.volume=1.0;
      utterance.onstart=()=>{markButton(button,true);setStatus("เสียงอ่าน: "+voice.name+" · "+voice.lang);if(typeof opts.onStart==="function"){try{opts.onStart();}catch{}}};
      utterance.onend=()=>markButton(button,false);
      utterance.onerror=()=>{
        markButton(button,false);
        if(mobileDevice&&startMobileRecordedFallback(button,opts,report))return;
        const msg=mobileDevice
          ?"เสียง Mandarin ของระบบโทรศัพท์เล่นไม่สำเร็จ และไม่สามารถใช้เสียงสำรองได้"
          :"เสียงอ่านขัดข้อง กรุณาลองกดอีกครั้ง";
        showToast(msg);
        report(msg,"error");
      };
      window.speechSynthesis.speak(utterance);
      return true;
    }catch(e){
      markButton(button,false);
      const msg="ไม่สามารถเริ่มเสียงอ่านภาษาจีนได้";
      showToast(msg);
      report(msg,"error");
      return false;
    }
  }
  const AUDIO_KEYS={"final-a":"啊","final-o":"哦","final-e":"婀","final-i":"衣","final-u":"乌","final-umlaut-u":"迂","final-ai":"哀","final-ei":"诶","final-ao":"凹","final-ou":"欧","final-en":"恩","final-ie":"耶","final-uo":"窝","final-an":"安","final-ang":"肮","final-ing":"英","final-iou":"优"};
  function handleClick(event){
    const button=event.target.closest("[data-audio-key],[data-say],[data-audio-src]");
    if(!button) return;
    event.preventDefault();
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
  window.BirdChineseAudio={speak,playRecorded,stop,refreshVoices,bestVoice,isMobileAudioDevice:isMobileSpeechDevice};
})();