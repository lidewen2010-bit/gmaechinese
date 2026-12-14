/* BIRD CHINESE CLASS AI THAILAND
   Shared recorded Pinyin sequence player.
   Buttons use data-audio-seq="bo1,po1,mo1" with MP3 files from the pinned
   public-domain mp3-chinese-pinyin-sound collection.
*/
(function(){
  "use strict";
  const AUDIO_BASE="https://cdn.jsdelivr.net/gh/davinfifield/mp3-chinese-pinyin-sound@aa25ecce7b7fb02757b2c2b8e3c01aa975812edc/mp3/";
  let token=0;
  let currentAudio=null;
  let activeButton=null;

  function resetButton(button){
    if(!button)return;
    button.removeAttribute("aria-busy");
    button.textContent=button.dataset.idleText||"🔊 ฟังเสียง";
  }

  function stopPlayback(){
    token++;
    if(currentAudio){
      currentAudio.pause();
      currentAudio.currentTime=0;
      currentAudio=null;
    }
    resetButton(activeButton);
    activeButton=null;
  }

  function playFile(file,playToken){
    return new Promise(resolve=>{
      if(!/^[a-z0-9-]+$/i.test(file)){resolve(false);return;}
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
      if(playToken!==token){
        audio.pause();
        finish(false);
      }
    });
  }

  document.addEventListener("click",async event=>{
    const button=event.target.closest("[data-audio-seq]");
    if(!button)return;

    if(activeButton===button&&button.hasAttribute("aria-busy")){
      stopPlayback();
      return;
    }

    stopPlayback();
    activeButton=button;
    const myToken=token;
    button.dataset.idleText=button.textContent.trim()||"🔊 ฟังเสียง";
    button.setAttribute("aria-busy","true");
    button.textContent="กำลังเล่น…";

    const files=(button.dataset.audioSeq||"")
      .split(",").map(x=>x.trim()).filter(Boolean);

    if(!files.length){
      resetButton(button);
      activeButton=null;
      return;
    }

    let failed=0;
    for(const file of files){
      if(myToken!==token)break;
      const ok=await playFile(file,myToken);
      if(!ok)failed++;
    }

    if(myToken===token){
      resetButton(button);
      activeButton=null;
      if(failed){
        button.title="มีไฟล์เสียงบางรายการเล่นไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
        const status=document.querySelector("[data-audio-status]");
        if(status)status.textContent="มีไฟล์เสียงบางรายการเปิดไม่ได้ กรุณาตรวจสอบการเชื่อมต่อ";
      }
    }
  });
})();
