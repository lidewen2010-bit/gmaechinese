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
  function speak(text,button){
    const phrase=(text||"").trim();
    if(!phrase) return;
    // The fallback is intentionally restricted to Chinese characters so that
    // Pinyin is not misread as English alphabet names by a speech engine.
    if(!/[\u3400-\u9fff]/.test(phrase)){
      showToast("เสียงฝึกพินอินต้องใช้เสียงตัวอย่างภาษาจีน ไม่อ่านพินอินเป็นชื่ออักษรอังกฤษ");
      return;
    }
    if(!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)){
      showToast("เบราว์เซอร์นี้ไม่รองรับเสียงอ่านภาษาจีน");
      setStatus("อุปกรณ์นี้ไม่รองรับเสียงอ่านอัตโนมัติ");
      return;
    }
    const voice=bestVoice();
    if(!voice){
      setStatus("ไม่พบเสียง Mandarin (zh-CN) ในอุปกรณ์นี้");
      showToast("ไม่พบเสียงจีนกลางในอุปกรณ์ กรุณาติดตั้งเสียง Chinese (Mandarin / Simplified) ใน Windows หรือใช้ไฟล์เสียงเจ้าของภาษา");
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
      utterance.onerror=()=>{markButton(button,false);showToast("เสียงอ่านขัดข้อง กรุณาลองกดอีกครั้ง");};
      window.speechSynthesis.speak(utterance);
    }catch(e){
      markButton(button,false);
      showToast("ไม่สามารถเริ่มเสียงอ่านภาษาจีนได้");
    }
  }
  const AUDIO_KEYS={"initial-b":"bō","initial-p":"pō","initial-m":"mō","initial-f":"fō","initial-d":"dē","initial-t":"tē","initial-n":"nē","initial-l":"lē","initial-g":"gē","initial-k":"kē","initial-h":"hē","final-a":"ā","final-o":"ō","final-e":"ē","final-i":"ī","final-u":"ū","final-umlaut-u":"ǖ","final-ai":"āi","final-ei":"ēi","final-ao":"āo","final-ou":"ōu","final-en":"ēn","final-ie":"iē","final-uo":"uō","final-an":"ān","final-ang":"āng","final-ing":"īng","final-iou":"iōu","initial-j":"jī","initial-q":"qī","initial-x":"xī","initial-z":"zī","initial-c":"cī","initial-s":"sī","initial-zh":"zhī","initial-ch":"chī","initial-sh":"shī","initial-r":"rī","final-eng":"ēng","final-ong":"ōng","final-ia":"iā","final-iao":"iāo","final-ian":"iān","final-in":"īn","final-iang":"iāng","final-iong":"iōng","final-apical-i-1":"zī","final-apical-i-2":"zhī","final-er":"ēr"};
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
  window.BirdChineseAudio={speak,refreshVoices,bestVoice};
})();