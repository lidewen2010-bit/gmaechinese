/* BIRD CHINESE CLASS AI THAILAND
   Shared Mandarin audio controller.
   - Selects an installed Mandarin voice (zh-CN, zh-SG, zh-TW, zh-Hans, etc.).
   - Saves voice and speed preferences on this device.
   - Supports sequential playback for lesson groups.
   - Uses the human-recorded Audio-CMN syllable files as a limited offline/network fallback
     when the browser has no Mandarin TTS voice and Pinyin is available.
*/
(function(){
  "use strict";

  const PREF_KEY = "bird-chinese-audio-settings-v2";
  const DEFAULT_RATE = 1.0;
  const MIN_RATE = 0.8;
  const MAX_RATE = 1.2;
  const LANG_PRIORITY = {
    "zh-cn": 130, "cmn-cn": 128, "zh-hans-cn": 126, "zh-sg": 118,
    "zh-hans": 115, "cmn": 110, "zh-tw": 95, "zh-hant": 92, "zh": 80
  };
  const PREFERRED_NAME = /(xiaoxiao|yunxi|yunyang|yunfeng|xiaoyi|ting[- ]?ting|natural|neural)/i;
  let settings = loadSettings();
  let cachedVoices = [];
  let activeButton = null;
  let currentAudio = null;
  let playbackToken = 0;
  let dock = null;
  let voiceSelect = null;
  let rateInput = null;
  let rateValue = null;
  let panelStatus = null;

  function loadSettings(){
    try{
      const saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
      const rate = Number(saved.rate);
      return {
        voiceURI: typeof saved.voiceURI === "string" ? saved.voiceURI : "",
        rate: Number.isFinite(rate) ? Math.max(MIN_RATE, Math.min(MAX_RATE, rate)) : DEFAULT_RATE
      };
    }catch{
      return {voiceURI:"", rate:DEFAULT_RATE};
    }
  }

  function saveSettings(){
    try{localStorage.setItem(PREF_KEY, JSON.stringify(settings));}catch{}
  }

  function languageKey(lang){
    return String(lang || "").toLowerCase().replace(/_/g,"-");
  }

  function isMandarinVoice(voice){
    const lang = languageKey(voice && voice.lang);
    if(!lang || /^(yue|zh-hk)(-|$)/.test(lang)) return false;
    return lang === "zh" || lang.startsWith("zh-") || lang === "cmn" || lang.startsWith("cmn-");
  }

  function voiceScore(voice){
    const lang = languageKey(voice.lang);
    let score = LANG_PRIORITY[lang] || 0;
    if(!score && lang.startsWith("zh-cn-")) score = 124;
    if(!score && lang.startsWith("zh-sg-")) score = 116;
    if(!score && lang.startsWith("zh-tw-")) score = 93;
    if(PREFERRED_NAME.test(voice.name || "")) score += 22;
    if(/google|microsoft/i.test(voice.name || "")) score += 8;
    if(/huihui|kangkang/i.test(voice.name || "")) score -= 5;
    if(voice.localService === false) score += 2;
    if(voice.default) score += 1;
    return score;
  }

  function getMandarinVoices(){
    if(!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance !== "function") return [];
    const all = window.speechSynthesis.getVoices() || [];
    cachedVoices = all.filter(isMandarinVoice).slice().sort((a,b)=>voiceScore(b)-voiceScore(a));
    return cachedVoices;
  }

  function voiceId(voice){
    return String(voice.voiceURI || (voice.name + "|" + voice.lang));
  }

  function selectedVoice(){
    const list = getMandarinVoices();
    return list.find(v=>voiceId(v)===settings.voiceURI) || list[0] || null;
  }

  function setStatus(message, kind){
    const value = String(message || "");
    document.querySelectorAll("[data-audio-status]").forEach(node=>{
      node.textContent = value;
      node.style.display = value ? "" : "none";
      if(kind === "error") node.setAttribute("data-audio-state","error");
      else if(kind === "warning") node.setAttribute("data-audio-state","warning");
      else node.setAttribute("data-audio-state","info");
    });
    const fallback = document.getElementById("audioStatus");
    if(fallback){
      fallback.textContent = value;
      fallback.style.display = value ? "block" : "none";
    }
    if(panelStatus) panelStatus.textContent = value;
  }

  function markButton(button, busy){
    if(activeButton && activeButton !== button) activeButton.removeAttribute("aria-busy");
    if(button){
      if(busy){
        activeButton = button;
        button.setAttribute("aria-busy","true");
      }else{
        button.removeAttribute("aria-busy");
        if(activeButton === button) activeButton = null;
      }
    }
  }

  function resetGroupButton(button){
    if(!button) return;
    button.removeAttribute("aria-busy");
    button.textContent = button.dataset.idleText || "▶ ฟังต่อเนื่อง";
  }

  function cancelPlayback(){
    playbackToken++;
    if("speechSynthesis" in window) window.speechSynthesis.cancel();
    if(currentAudio){
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if(window.BirdPinyinAudio && typeof window.BirdPinyinAudio.stop === "function"){
      try{window.BirdPinyinAudio.stop();}catch{}
    }
    if(activeButton) markButton(activeButton,false);
    document.querySelectorAll("[data-bird-group-play][aria-busy]").forEach(resetGroupButton);
    return playbackToken;
  }

  function refreshVoiceControls(){
    const list = getMandarinVoices();
    if(voiceSelect){
      const current = settings.voiceURI;
      voiceSelect.innerHTML = "";
      const automatic = document.createElement("option");
      automatic.value = "";
      automatic.textContent = "อัตโนมัติ · เสียง Mandarin ที่ดีที่สุด";
      voiceSelect.appendChild(automatic);
      list.forEach(voice=>{
        const option = document.createElement("option");
        option.value = voiceId(voice);
        option.textContent = (voice.name || "Mandarin") + " (" + (voice.lang || "zh") + ")";
        voiceSelect.appendChild(option);
      });
      voiceSelect.value = list.some(v=>voiceId(v)===current) ? current : "";
      voiceSelect.disabled = !list.length;
    }
    if(panelStatus){
      panelStatus.textContent = list.length
        ? "พบเสียงจีนกลาง " + list.length + " เสียง · เลือกเสียงและปรับความเร็วได้"
        : "ยังไม่พบเสียงจีนกลางในอุปกรณ์นี้ กรุณาติดตั้งเสียง Chinese / Mandarin ในการตั้งค่า Text-to-speech ของมือถือ แล้วเปิดหน้านี้ใหม่";
    }
    const preview = dock && dock.querySelector("[data-bird-audio-preview]");
    if(preview) preview.disabled = !list.length;
    if(list.length){
      const voice = selectedVoice();
      setStatus("เสียงที่เลือก: " + voice.name + " · " + voice.lang);
    }else{
      setStatus("ไม่พบเสียงอ่านจีนกลางในเบราว์เซอร์นี้ · ติดตั้งเสียง Mandarin ในอุปกรณ์ หรือใช้เสียงตัวอย่างพินอินที่ระบบเตรียมไว้", "warning");
    }
  }

  function createDock(){
    if(dock || !document.body) return;
    const style = document.createElement("style");
    style.id = "birdAudioUiStyles";
    style.textContent = [
      ".bird-audio-dock{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:9998;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#173b35}",
      ".bird-audio-toggle{border:0;border-radius:999px;padding:11px 15px;background:#173b35;color:#fff;font:700 14px system-ui;box-shadow:0 5px 20px #0002;cursor:pointer}",
      ".bird-audio-panel{display:none;width:min(340px,calc(100vw - 24px));margin-bottom:9px;padding:15px;background:#fffefa;border:1px solid #dce9e2;border-radius:17px;box-shadow:0 12px 36px #0002}",
      ".bird-audio-panel[data-open='true']{display:block}",
      ".bird-audio-panel label{display:block;margin:9px 0 5px;font-size:13px;font-weight:750}",
      ".bird-audio-panel select{width:100%;min-height:42px;padding:8px 10px;border:1px solid #cbded5;border-radius:10px;background:#fff;color:#173b35;font:14px system-ui}",
      ".bird-audio-panel input[type=range]{width:100%;accent-color:#28745d}",
      ".bird-audio-actions{display:flex;gap:8px;margin-top:11px}",
      ".bird-audio-actions button{flex:1;border:0;border-radius:10px;padding:9px 10px;background:#dceee4;color:#17624f;font:700 13px system-ui;cursor:pointer}",
      ".bird-audio-actions button:disabled{opacity:.45;cursor:not-allowed}",
      ".bird-audio-help{font-size:12px;line-height:1.5;color:#64756d;margin:9px 0 0}",
      ".bird-audio-panel [data-bird-audio-panel-status]{font-size:12px;line-height:1.5;color:#53675f;margin-top:8px}",
      ".bird-audio-group-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:10px 0 14px}",
      ".bird-audio-group-controls button{border:1px solid #cfe5dc;border-radius:999px;padding:8px 13px;background:#e4f4ed;color:#17624f;font:700 13px system-ui;cursor:pointer}",
      ".bird-audio-group-controls button[aria-busy='true']{background:#17624f;color:#fff}",
      ".bird-audio-group-controls button:disabled{opacity:.5}",
      ".bird-audio-group-controls{grid-column:1/-1}"
    ].join("");
    document.head.appendChild(style);

    dock = document.createElement("div");
    dock.className = "bird-audio-dock";
    dock.innerHTML =
      '<div class="bird-audio-panel" data-open="false" aria-label="ตั้งค่าเสียงภาษาจีน">'+
        '<label for="birdAudioVoice">เสียงอ่านภาษาจีนกลาง</label>'+
        '<select id="birdAudioVoice"><option value="">กำลังค้นหาเสียง…</option></select>'+
        '<label for="birdAudioRate">ความเร็ว <output id="birdAudioRateValue">1.00×</output></label>'+
        '<input id="birdAudioRate" type="range" min="0.8" max="1.2" step="0.05" value="1">'+
        '<div class="bird-audio-actions">'+
          '<button type="button" data-bird-audio-preview>▶ ทดลองเสียง</button>'+
          '<button type="button" data-bird-audio-stop>■ หยุดเสียง</button>'+
        '</div>'+
        '<p class="bird-audio-help">มือถือ Samsung: การตั้งค่า → การจัดการทั่วไป → แปลงข้อความเป็นเสียง → แตะรูปเฟืองข้างเครื่องมือเสียง → ติดตั้งข้อมูลเสียง → ดาวน์โหลด Chinese / Mandarin จากนั้นกลับมาเลือกเสียงในหน้านี้ · รายการเสียงขึ้นอยู่กับเครื่องที่ใช้งาน</p>'+
        '<div data-bird-audio-panel-status aria-live="polite"></div>'+
      '</div>'+
      '<button type="button" class="bird-audio-toggle" aria-expanded="false" aria-label="ตั้งค่าเสียงภาษาจีน">🎧 ตั้งค่าเสียง</button>';
    document.body.appendChild(dock);

    voiceSelect = dock.querySelector("#birdAudioVoice");
    rateInput = dock.querySelector("#birdAudioRate");
    rateValue = dock.querySelector("#birdAudioRateValue");
    panelStatus = dock.querySelector("[data-bird-audio-panel-status]");
    rateInput.value = String(settings.rate);
    rateValue.textContent = settings.rate.toFixed(2) + "×";

    const panel = dock.querySelector(".bird-audio-panel");
    const toggle = dock.querySelector(".bird-audio-toggle");
    toggle.addEventListener("click",()=>{
      const open = panel.dataset.open !== "true";
      panel.dataset.open = open ? "true" : "false";
      toggle.setAttribute("aria-expanded",String(open));
    });
    voiceSelect.addEventListener("change",()=>{
      settings.voiceURI = voiceSelect.value;
      saveSettings();
      const voice = selectedVoice();
      if(voice) setStatus("เสียงที่เลือก: " + voice.name + " · " + voice.lang);
    });
    rateInput.addEventListener("input",()=>{
      settings.rate = Number(rateInput.value);
      rateValue.textContent = settings.rate.toFixed(2) + "×";
      saveSettings();
    });
    dock.querySelector("[data-bird-audio-preview]").addEventListener("click",()=>{
      speak("你好，很高兴认识你。我们一起学习中文。",null);
    });
    dock.querySelector("[data-bird-audio-stop]").addEventListener("click",stop);
    refreshVoiceControls();
  }

  function waitForVoices(timeout){
    if(getMandarinVoices().length) return Promise.resolve(getMandarinVoices());
    if(!("speechSynthesis" in window)) return Promise.resolve([]);
    return new Promise(resolve=>{
      let done = false;
      const finish = ()=>{
        if(done) return;
        done = true;
        clearTimeout(timer);
        window.speechSynthesis.removeEventListener?.("voiceschanged",finish);
        resolve(getMandarinVoices());
      };
      const timer = setTimeout(finish, Number(timeout) || 1800);
      window.speechSynthesis.addEventListener?.("voiceschanged",finish);
    });
  }

  function pinyinFallback(pinyin, button){
    if(!pinyin || !window.BirdPinyinAudio || typeof window.BirdPinyinAudio.playPinyinFallback !== "function"){
      return Promise.resolve(false);
    }
    return window.BirdPinyinAudio.playPinyinFallback(pinyin,button);
  }

  function playOne(text, voice, ticket, button, options){
    return new Promise(resolve=>{
      if(ticket !== playbackToken){resolve(false);return;}
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang || "zh-CN";
      const askedRate = Number(options && options.rate);
      utterance.rate = Number.isFinite(askedRate) ? Math.max(0.75,Math.min(1.25,askedRate)) : settings.rate;
      utterance.pitch = 1;
      utterance.volume = 1;
      utterance.onstart = ()=>{
        if(ticket !== playbackToken) return;
        markButton(button,true);
        setStatus("กำลังอ่านด้วย " + voice.name + " · " + voice.lang);
        if(typeof options?.onStart === "function"){try{options.onStart();}catch{}}
      };
      utterance.onend = ()=>{
        if(ticket === playbackToken) markButton(button,false);
        resolve(ticket === playbackToken);
      };
      utterance.onerror = event=>{
        if(ticket === playbackToken){
          markButton(button,false);
          setStatus("เสียงอ่านขัดข้อง (" + (event.error || "speech error") + ") · ลองเลือกเสียงอื่น", "warning");
        }
        resolve(false);
      };
      try{
        window.speechSynthesis.speak(utterance);
        window.speechSynthesis.resume?.();
      }catch{
        markButton(button,false);
        resolve(false);
      }
    });
  }

  async function speak(text, button, options){
    const opts = options && typeof options === "object" ? options : {};
    const phrase = String(text || "").trim();
    if(!phrase) return false;
    if(!/[\u3400-\u9fff]/.test(phrase)){
      setStatus("ไม่มีตัวอักษรจีนในข้อความสำหรับอ่านเสียง", "warning");
      return false;
    }
    if(button && activeButton === button && button.hasAttribute("aria-busy")){
      stop();
      return false;
    }
    const ticket = cancelPlayback();
    let voice = selectedVoice();
    if(!voice) voice = (await waitForVoices(1800))[0] || null;
    if(ticket !== playbackToken) return false;
    if(!voice){
      if(opts.pinyin){
        const ok = await pinyinFallback(opts.pinyin,button);
        if(ok) setStatus("ใช้งานเสียงบันทึกพินอินทีละพยางค์ · ติดตั้งเสียง Mandarin เพื่อฟังประโยคอย่างเป็นธรรมชาติ");
        else setStatus("ไม่พบเสียงจีนกลางในอุปกรณ์ และเสียงตัวอย่างนี้ยังเปิดไม่ได้ กรุณาตรวจการเชื่อมต่อหรือติดตั้งเสียง Mandarin", "warning");
        return ok;
      }
      setStatus("ไม่พบเสียงจีนกลางในอุปกรณ์ · ติดตั้ง Chinese (Mandarin / Simplified) ในการตั้งค่า Text-to-speech แล้วเปิดหน้านี้ใหม่", "warning");
      return false;
    }
    return playOne(phrase,voice,ticket,button,opts);
  }

  async function speakSequence(items, button, options){
    const rows = (Array.isArray(items) ? items : []).map(item=>{
      if(typeof item === "string") return {text:item,pinyin:""};
      return {text:String(item && (item.text || item.hanzi || item.h) || ""),pinyin:String(item && item.pinyin || "")};
    }).filter(item=>item.text.trim());
    if(!rows.length) return false;
    if(button && activeButton === button && button.hasAttribute("aria-busy")){
      stop();
      return false;
    }
    const ticket = cancelPlayback();
    let voice = selectedVoice();
    if(!voice) voice = (await waitForVoices(1800))[0] || null;
    if(ticket !== playbackToken) return false;
    if(button){
      button.dataset.idleText = button.dataset.idleText || button.textContent;
      button.textContent = "กำลังอ่าน…";
      button.setAttribute("aria-busy","true");
      activeButton = button;
    }
    let success = 0;
    for(let i=0;i<rows.length;i++){
      if(ticket !== playbackToken) break;
      const row = rows[i];
      setStatus("กำลังอ่านต่อเนื่อง " + (i+1) + " / " + rows.length);
      let ok = false;
      if(voice){
        ok = await playOne(row.text,voice,ticket,button,options || {});
      }else{
        ok = await pinyinFallback(row.pinyin,button);
      }
      if(ok) success++;
      else if(!voice) setStatus("บางรายการไม่มีเสียงตัวอย่างพินอิน · ติดตั้งเสียง Mandarin เพื่ออ่านต่อเนื่องได้ครบ", "warning");
      if(ticket !== playbackToken) break;
      if(i < rows.length-1) await new Promise(resolve=>setTimeout(resolve,110));
    }
    if(ticket === playbackToken){
      if(button) resetGroupButton(button);
      if(activeButton === button) activeButton = null;
      setStatus(voice
        ? "อ่านต่อเนื่องเสร็จแล้ว " + success + " / " + rows.length + " รายการ"
        : "เล่นเสียงตัวอย่างพินอิน " + success + " / " + rows.length + " รายการ");
    }
    return success === rows.length;
  }

  function getSpeakableItems(root){
    return Array.from(root.querySelectorAll("button[data-say]")).filter(button=>{
      return !button.disabled && button.offsetParent !== null;
    }).map(button=>({
      text:button.getAttribute("data-say") || "",
      pinyin:button.getAttribute("data-pinyin") || ""
    })).filter(item=>item.text.trim());
  }

  function ensureGroupControls(){
    const roots = document.querySelectorAll(".lesson-topic, #words");
    roots.forEach(root=>{
      const items = getSpeakableItems(root);
      let bar = root.querySelector(":scope > .bird-audio-group-controls");
      if(items.length < 2){
        if(bar) bar.remove();
        return;
      }
      if(!bar){
        bar = document.createElement("div");
        bar.className = "bird-audio-group-controls";
        bar.innerHTML =
          '<button type="button" data-bird-group-play>▶ ฟังต่อเนื่อง</button>'+
          '<button type="button" data-bird-group-stop>■ หยุด</button>';
        const anchor = root.querySelector(".sub") || root.querySelector("h2") || root.firstElementChild;
        if(anchor && anchor.parentNode === root) anchor.after(bar);
        else root.insertBefore(bar,root.firstChild);
        bar.querySelector("[data-bird-group-play]").addEventListener("click",()=>{
          const current = getSpeakableItems(root);
          speakSequence(current,bar.querySelector("[data-bird-group-play]"));
        });
        bar.querySelector("[data-bird-group-stop]").addEventListener("click",stop);
      }
      const play = bar.querySelector("[data-bird-group-play]");
      if(play && !play.hasAttribute("aria-busy")) play.textContent = "▶ ฟังต่อเนื่อง (" + items.length + ")";
    });
  }

  function playRecorded(url,button){
    cancelPlayback();
    return new Promise(async resolve=>{
      try{
        if(currentAudio){currentAudio.pause();currentAudio.currentTime=0;}
        const audio = new Audio(url);
        currentAudio = audio;
        markButton(button,true);
        audio.onended = ()=>{markButton(button,false);currentAudio=null;setStatus("เล่นเสียงบันทึกเสร็จแล้ว");resolve(true);};
        audio.onerror = ()=>{markButton(button,false);currentAudio=null;setStatus("ไฟล์เสียงนี้เปิดไม่ได้ กรุณาตรวจสอบไฟล์หรืออินเทอร์เน็ต", "warning");resolve(false);};
        await audio.play();
      }catch{
        markButton(button,false);
        currentAudio=null;
        setStatus("ไม่สามารถเล่นไฟล์เสียงได้", "warning");
        resolve(false);
      }
    });
  }

  function stop(){
    cancelPlayback();
    setStatus("หยุดเสียงแล้ว");
  }

  function handleClick(event){
    const button = event.target.closest("[data-audio-src],[data-audio-key],[data-say]");
    if(!button) return;
    event.preventDefault();
    const src = button.getAttribute("data-audio-src");
    if(src){playRecorded(src,button);return;}
    const key = button.getAttribute("data-audio-key");
    if(key){speak(AUDIO_KEYS[key] || "",button,{pinyin:button.getAttribute("data-pinyin") || ""});return;}
    speak(button.getAttribute("data-say"),button,{pinyin:button.getAttribute("data-pinyin") || ""});
  }

  const AUDIO_KEYS = {
    "final-a":"啊","final-o":"哦","final-e":"婀","final-i":"衣","final-u":"乌",
    "final-umlaut-u":"迂","final-ai":"哀","final-ei":"诶","final-ao":"凹",
    "final-ou":"欧","final-en":"恩","final-ie":"耶","final-uo":"窝","final-an":"安",
    "final-ang":"肮","final-ing":"英","final-iou":"优"
  };

  function init(){
    createDock();
    if("speechSynthesis" in window){
      getMandarinVoices();
      window.speechSynthesis.addEventListener?.("voiceschanged",refreshVoiceControls);
      setTimeout(refreshVoiceControls,350);
      setTimeout(refreshVoiceControls,1200);
    }else{
      setStatus("เบราว์เซอร์นี้ไม่รองรับเสียงอ่านอัตโนมัติ", "warning");
    }
    ensureGroupControls();
    if("MutationObserver" in window && document.body){
      let scheduled = false;
      const observer = new MutationObserver(()=>{
        if(scheduled) return;
        scheduled = true;
        requestAnimationFrame(()=>{
          scheduled = false;
          ensureGroupControls();
        });
      });
      observer.observe(document.body,{childList:true,subtree:true});
    }
  }

  document.addEventListener("click",handleClick);
  document.addEventListener("click",event=>{
    if(event.target.closest("[data-audio-seq]")) cancelPlayback();
  });
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();

  window.BirdChineseAudio = {
    speak,
    speakSequence,
    playRecorded,
    stop,
    refreshVoices:getMandarinVoices,
    bestVoice:selectedVoice,
    getVoices:getMandarinVoices,
    getSettings:()=>({...settings})
  };
})();