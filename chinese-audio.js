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
  function isMobileAudioDevice(){
    if(window.BirdPinyinAudio?.isMobileAudioDevice)return window.BirdPinyinAudio.isMobileAudioDevice();
    const ua=String(window.navigator?.userAgent||"");
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  }

  function playRecordedPinyinFallback(pinyin,button){
    const syllables=String(pinyin||button?.getAttribute?.("data-pinyin")||"").trim();
    if(!syllables||!window.BirdPinyinAudio?.playPinyinFallback)return false;
    setStatus("ไม่มีเสียง Mandarin ในอุปกรณ์ · กำลังใช้เสียงบันทึก Audio-CMN ตามพินอิน");
    Promise.resolve(window.BirdPinyinAudio.playPinyinFallback(syllables,button)).then(ok=>{
      if(ok){
        setStatus("เสียงบันทึกเจ้าของภาษา Audio-CMN · เล่นแยกพยางค์ตามพินอิน");
      }else{
        setStatus("โหลดเสียงสำรอง Audio-CMN ไม่สำเร็จ");
        showToast("โหลดเสียงสำรองไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต");
      }
    }).catch(()=>{
      setStatus("เล่นเสียงสำรองไม่สำเร็จ");
      showToast("เล่นเสียงสำรองไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต");
    });
    return true;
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
  function speak(text,button,options){
    const phrase=(text||"").trim();
    if(!phrase) return;
    // Pinyin drill buttons pass a hidden Hanzi syllable to Mandarin TTS.
    // The page displays only Latin Pinyin; the Chinese character is audio-only.
    if(!/[\u3400-\u9fff]/.test(phrase)){
      showToast("ไม่พบคำตัวอย่างเสียงภาษาจีนสำหรับรายการนี้");
      return;
    }
    const pinyin=String(options?.pinyin||button?.getAttribute?.("data-pinyin")||"").trim();
    // Mobile uses native recorded syllables with connected playback and tone sandhi.
    // Desktop speech behavior remains unchanged and locked.
    if(isMobileAudioDevice()&&pinyin&&playRecordedPinyinFallback(pinyin,button))return true;
    if(!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)){
      if(playRecordedPinyinFallback(pinyin,button))return true;
      showToast("เบราว์เซอร์นี้ไม่มีเสียง Mandarin และรายการนี้ไม่มีพินอินสำหรับเสียงสำรอง");
      setStatus("ไม่พบเสียง Mandarin หรือข้อมูลพินอินสำหรับเสียงสำรอง");
      return;
    }
    const voice=bestVoice();
    if(!voice){
      if(playRecordedPinyinFallback(pinyin,button))return true;
      setStatus("ไม่พบเสียง Mandarin (zh-CN) และไม่มีพินอินสำหรับเสียงสำรองในรายการนี้");
      showToast("ไม่พบเสียงจีนกลาง กรุณาติดตั้ง Chinese (Mandarin / Simplified) หรือใช้รายการที่มีพินอิน");
      return;
    }
    try{
      window.speechSynthesis.cancel();
      const utterance=new SpeechSynthesisUtterance(phrase);
      utterance.voice=voice;
      utterance.lang=voice.lang||"zh-CN";
      utterance.rate=0.92;
      utterance.pitch=1.0;
      utterance.volume=1.0;
      utterance.onstart=()=>{markButton(button,true);setStatus("เสียงอ่าน: "+voice.name+" · "+voice.lang);};
      utterance.onend=()=>markButton(button,false);
      utterance.onerror=()=>{
        markButton(button,false);
        if(!playRecordedPinyinFallback(pinyin,button))showToast("เสียงอ่านขัดข้อง กรุณาติดตั้งเสียง Mandarin หรือลองใหม่");
      };
      window.speechSynthesis.speak(utterance);
    }catch(e){
      markButton(button,false);
      showToast("ไม่สามารถเริ่มเสียงอ่านภาษาจีนได้");
    }
  }
  const AUDIO_KEYS={"final-a":"啊","final-o":"哦","final-e":"婀","final-i":"衣","final-u":"乌","final-umlaut-u":"迂","final-ai":"哀","final-ei":"诶","final-ao":"凹","final-ou":"欧","final-en":"恩","final-ie":"耶","final-uo":"窝","final-an":"安","final-ang":"肮","final-ing":"英","final-iou":"优"};
  const AUDIO_KEY_PINYIN={
    "final-a":"ā","final-o":"ō","final-e":"ē","final-i":"yī","final-u":"wū",
    "final-umlaut-u":"yū","final-ai":"āi","final-ei":"ēi","final-ao":"āo",
    "final-ou":"ōu","final-en":"ēn","final-ie":"yē","final-uo":"wō",
    "final-an":"ān","final-ang":"āng","final-ing":"yīng","final-iou":"yōu"
  };
  function handleClick(event){
    const button=event.target.closest("[data-audio-key],[data-say],[data-audio-src]");
    if(!button) return;
    event.preventDefault();
    const src=button.getAttribute("data-audio-src");
    if(src){playRecorded(src,button);return;}
    const key=button.getAttribute("data-audio-key");
    if(key){speak(AUDIO_KEYS[key]||"",button,{pinyin:AUDIO_KEY_PINYIN[key]||""});return;}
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
  window.BirdChineseAudio={speak,refreshVoices,bestVoice,isMobileAudioDevice};
})();