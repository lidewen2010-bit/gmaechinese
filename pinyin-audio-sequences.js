/* BIRD CHINESE CLASS AI THAILAND
   Shared native Mandarin syllable audio player.
   Buttons use data-audio-seq="ba1,pa1,ma1" and play the pinned Audio-CMN
   64k human-recorded syllable collection (CC BY-SA 4.0).
*/
(function(){
  "use strict";
  const AUDIO_BASE="https://raw.githubusercontent.com/hugolpz/audio-cmn/3b48e380c5eb5d23c1d3d815d52c182a812c81c8/64k/syllabs/cmn-";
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

  async function playSequence(files,button){
    if(!Array.isArray(files)||!files.length)return false;
    stopPlayback();
    activeButton=button||null;
    const myToken=token;
    if(button){
      button.dataset.idleText=button.textContent.trim()||"🔊 ฟังเสียง";
      button.setAttribute("aria-busy","true");
      button.textContent="กำลังเล่น…";
    }

    let failed=0;
    for(const step of files){
      if(myToken!==token)break;
      const candidates=String(step||"").split("|").map(x=>x.trim()).filter(Boolean);
      let stepOk=false;
      for(const file of candidates){
        if(myToken!==token)break;
        if(await playFile(file,myToken)){stepOk=true;break;}
      }
      if(!stepOk)failed++;
    }

    if(myToken===token){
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

  const TONE_MAP={"ā":["a",1],"á":["a",2],"ǎ":["a",3],"à":["a",4],"ē":["e",1],"é":["e",2],"ě":["e",3],"è":["e",4],"ī":["i",1],"í":["i",2],"ǐ":["i",3],"ì":["i",4],"ō":["o",1],"ó":["o",2],"ǒ":["o",3],"ò":["o",4],"ū":["u",1],"ú":["u",2],"ǔ":["u",3],"ù":["u",4],"ǖ":["v",1],"ǘ":["v",2],"ǚ":["v",3],"ǜ":["v",4],"ü":["v",0]};
  function pinyinToSteps(pinyinText){
    const raw=String(pinyinText||"").replace(/^[A-Za-zÀ-žĀ-ǚ\s]+[:：]\s*/,"").toLowerCase();
    const parts=raw.replace(/[.,!?;:()"'“”‘’。！？，、：；（）\[\]]+/g," ").trim().split(/\s+/).filter(Boolean);
    const steps=[];
    for(const part of parts){
      let tone=5;
      let clean="";
      for(const ch of part){
        if(TONE_MAP[ch]){
          clean+=TONE_MAP[ch][0];
          if(TONE_MAP[ch][1])tone=TONE_MAP[ch][1];
        }else if(/[a-z]/.test(ch)){
          clean+=ch;
        }
      }
      if(!clean)continue;
      const std=clean.replace(/^([jqxy])v/,"$1u");
      if(tone===5)steps.push(std+"5|"+std+"1");
      else if(clean!==std)steps.push(std+tone+"|"+clean+tone);
      else steps.push(std+tone);
    }
    return steps;
  }

  document.addEventListener("click",async event=>{
    const button=event.target.closest("[data-audio-seq]");
    if(!button)return;

    if(activeButton===button&&button.hasAttribute("aria-busy")){
      stopPlayback();
      return;
    }

    const files=(button.dataset.audioSeq||"")
      .split(",").map(x=>x.trim()).filter(Boolean);
    if(!files.length)return;
    await playSequence(files,button);
  });

  window.BirdPinyinAudio={
    playSequence,
    stop:stopPlayback,
    playPinyinFallback(pinyinText,button){
      const steps=pinyinToSteps(pinyinText);
      if(!steps.length)return Promise.resolve(false);
      return playSequence(steps,button);
    }
  };
})();
