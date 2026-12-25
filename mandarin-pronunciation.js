/* BIRD CHINESE CLASS AI THAILAND
 * Shared Standard Mandarin pronunciation engine.
 * Keeps original Pinyin separate from contextual surface tones.
 * Pinyin inventory adapted from pinyin-split (ISC License), Copyright (c) 2020 Pepe Becker.
 */
(function(){
  "use strict";
  const PINYIN_SYLLABLES=new Set(["a","ai","an","ang","ao","ba","bai","ban","bang","bao","bei","ben","beng","bi","bian","biao","bie","bin","bing","bo","bu","ca","cai","can","cang","cao","ce","cei","cen","ceng","cha","chai","chan","chang","chao","che","chen","cheng","chi","chong","chou","chu","chua","chuai","chuan","chuang","chui","chun","chuo","ci","cong","cou","cu","cuan","cui","cun","cuo","da","dai","dan","dang","dao","de","dei","den","deng","di","dian","diao","die","ding","diu","dong","dou","du","duan","dui","dun","duo","e","ei","en","er","fa","fan","fang","fei","fen","feng","fo","fou","fu","ga","gai","gan","gang","gao","ge","gei","gen","geng","gong","gou","gu","gua","guai","guan","guang","gui","gun","guo","ha","hai","han","hang","hao","he","hei","hen","heng","hm","hng","hong","hou","hu","hua","huai","huan","huang","hui","hun","huo","ji","jia","jian","jiang","jiao","jie","jin","jing","jiong","jiu","ju","juan","jue","jun","ka","kai","kan","kang","kao","ke","kei","ken","keng","kong","kou","ku","kua","kuai","kuan","kuang","kui","kun","kuo","lü","la","lai","lan","lang","lao","le","lüe","lei","leng","li","lia","lian","liang","liao","lie","lin","ling","liu","long","lou","lu","luan","lun","luo","m","ma","mai","man","mang","mao","me","mei","men","meng","mi","mian","miao","mie","min","ming","miu","mo","mou","mu","n","nü","na","nai","nan","nang","nao","ne","nüe","nei","nen","neng","ng","ni","nian","niang","niao","nie","nin","ning","niu","nong","nou","nu","nuan","nuo","o","ou","pa","pai","pan","pang","pao","pei","pen","peng","pi","pian","piao","pie","pin","ping","po","pou","pu","qi","qia","qian","qiang","qiao","qie","qin","qing","qiong","qiu","qu","quan","que","qun","ran","rang","rao","re","ren","reng","ri","rong","rou","ru","rua","ruan","rui","run","ruo","sa","sai","san","sang","sao","se","sei","sen","seng","sha","shai","shan","shang","shao","she","shei","shen","sheng","shi","shou","shu","shua","shuai","shuan","shuang","shui","shun","shuo","si","song","sou","su","suan","sui","sun","suo","ta","tai","tan","tang","tao","te","teng","ti","tian","tiao","tie","ting","tong","tou","tu","tuan","tui","tun","tuo","wa","wai","wan","wang","wei","wen","weng","wo","wu","xi","xia","xian","xiang","xiao","xie","xin","xing","xiong","xiu","xu","xuan","xue","xun","ya","yan","yang","yao","ye","yi","yin","ying","yong","you","yu","yuan","yue","yun","za","zai","zan","zang","zao","ze","zei","zen","zeng","zha","zhai","zhan","zhang","zhao","zhe","zhei","zhen","zheng","zhi","zhong","zhou","zhu","zhua","zhuai","zhuan","zhuang","zhui","zhun","zhuo","zi","zong","zou","zuan","zui","zun","zuo","zu"]);
  const TONE_MAP={
    "ā":["a",1],"á":["a",2],"ǎ":["a",3],"à":["a",4],
    "ē":["e",1],"é":["e",2],"ě":["e",3],"è":["e",4],
    "ī":["i",1],"í":["i",2],"ǐ":["i",3],"ì":["i",4],
    "ō":["o",1],"ó":["o",2],"ǒ":["o",3],"ò":["o",4],
    "ū":["u",1],"ú":["u",2],"ǔ":["u",3],"ù":["u",4],
    "ǖ":["v",1],"ǘ":["v",2],"ǚ":["v",3],"ǜ":["v",4],"ü":["v",0]
  };
  const TONE_MARKS={
    a:["a","ā","á","ǎ","à"],e:["e","ē","é","ě","è"],i:["i","ī","í","ǐ","ì"],
    o:["o","ō","ó","ǒ","ò"],u:["u","ū","ú","ǔ","ù"],v:["ü","ǖ","ǘ","ǚ","ǜ"]
  };
  const NEUTRAL_WORDS={
    "妈妈":[1],"爸爸":[1],"谢谢":[1],"什么":[1],"我们":[1],
    "学生":[1],"朋友":[1],"孩子":[1],"你们":[1],"他们":[1],"她们":[1],
    "头发":[1],"那么":[1],"哥哥":[1],"妹妹":[1],"认识":[1],"哪个":[1],"这个":[1],"那个":[1],"休息":[1],"姐姐":[1],"大夫":[1],
    "吗":[0],"呢":[0],"吧":[0],"了":[0],"的":[0],"得":[0],"地":[0],
    "们":[0],"啊":[0],"呀":[0],"啦":[0],"嘛":[0],
    "先生":[1],"告诉":[1],"东西":[1],"名字":[1],"喜欢":[1],"漂亮":[1],"时候":[1],"衣服":[1],"桌子":[1],"椅子":[1],"儿子":[1],"孙子":[1],"房子":[1],"本子":[1],"杯子":[1],"裤子":[1],"帽子":[1],"筷子":[1],"裙子":[1],"瓶子":[1],"盘子":[1],"句子":[1],"个子":[1],"样子":[1],"日子":[1],"嗓子":[1],"肚子":[1],"鼻子":[1],"包子":[1],"饺子":[1],"眼睛":[1],"觉得":[1],"舒服":[1],"便宜":[1],"明白":[1],"麻烦":[1],"客气":[1],"关系":[1],"消息":[1],"事情":[1],"意思":[1],"地方":[1],"暖和":[1],"凉快":[1],"热闹":[1],"清楚":[1],"聪明":[1],"干净":[1],"打算":[1],"商量":[1],"收拾":[1],"护士":[1],"丈夫":[1],"弟弟":[1],"奶奶":[1],"爷爷":[1],"叔叔":[1],"太太":[1],"咱们":[1],"它们":[1],"怎么":[1],"这么":[1],"多么":[1],"点心":[1],"豆腐":[1],"月亮":[1],"晚上":[1],"行李":[1],"钥匙":[1],"窗户":[1],"耳朵":[1],"馒头":[1],"故事":[1],"葡萄":[1],"姑娘":[1]
  };
  // 得/地 as particles sound exactly like 的. Their own clips may hold another reading.
  const NEUTRAL_AUDIO_ALIAS={"得":"的","地":"的"};
  // Longest words first, so 们 cannot split a clip already chosen for 我们.
  const NEUTRAL_ENTRIES=Object.entries(NEUTRAL_WORDS).sort((a,b)=>b[0].length-a[0].length);
  // These exact lexical items have verified word/character recordings in Audio-CMN's
  // HSK collection. Whole-word clips preserve the natural neutral-tone syllable
  // and avoid substituting the deleted tone-5 syllable copies.
  const NEUTRAL_WORD_AUDIO=new Set(Object.keys(NEUTRAL_WORDS));
  const HANZI_NUMBER_CHARS="零〇一二三四五六七八九十百千万两";
  const HANZI_RE=/[\u3400-\u4dbf\u4e00-\u9fff〇0-9]/g;
  // Common lexical groups needed to resolve multi-third-tone phrases when
  // detailed word tokens are unavailable in the source lesson.
  const TONAL_COMPOUND_WORDS=new Set([
    "你好","很好","可以","展览","领导","老虎","水果","保险","洗脸",
    "小狗","小姐","理想","手表","雨伞","老板","勇敢"
  ]);

  function normalizePinyinSyllable(value){
    return String(value||"").normalize("NFD")
      .replace(/[\u0304\u0301\u030c\u0300]/g,"")
      .normalize("NFC").toLowerCase().replace(/[1-5]/g,"")
      .replace(/^([jqxy])v/,"$1u").replace(/v/g,"ü");
  }
  function splitPlainPinyinToken(original){
    const normalized=normalizePinyinSyllable(original);
    if(PINYIN_SYLLABLES.has(normalized))return [original];
    const parts=[];
    let end=original.length;
    while(end>0){
      let start=-1;
      for(let candidateStart=0;candidateStart<end;candidateStart++){
        if(/[1-5]/.test(original[candidateStart]))continue;
        if(PINYIN_SYLLABLES.has(normalizePinyinSyllable(original.slice(candidateStart,end)))){
          start=candidateStart;break;
        }
      }
      if(start<0)return null;
      parts.unshift(original.slice(start,end));
      end=start;
    }
    return parts.length?parts:null;
  }

  function splitJoinedPinyinToken(token){
    const segments=String(token||"").split(/[’']/).filter(Boolean);
    if(!segments.length)return null;
    const output=[];
    for(const original of segments){
      let parts=splitPlainPinyinToken(original);
      if(parts){output.push(...parts);continue;}
      // Erhua is one syllable, not a separate "r" or "er" syllable.
      // The recorded-syllable corpus does not have dedicated erhua files, so
      // preserve it as a marked unsupported surface item rather than faking "na-er".
      if(/[rR]$/.test(original)&&original.length>1){
        const baseParts=splitPlainPinyinToken(original.slice(0,-1));
        if(baseParts?.length){
          output.push(...baseParts.slice(0,-1));
          output.push({erhua:true,original,base:baseParts[baseParts.length-1]});
          continue;
        }
      }
      return null;
    }
    return output.length?output:null;
  }
  function parseSyllable(token,wordIndex,phraseIndex){
    const raw=String(token||"").toLowerCase();
    const numericTone=raw.match(/([1-5])$/);
    let tone=numericTone?Number(numericTone[1]):5;
    let clean="";
    for(const ch of raw){
      if(TONE_MAP[ch]){
        clean+=TONE_MAP[ch][0];
        if(TONE_MAP[ch][1])tone=TONE_MAP[ch][1];
      }else if(/[a-z]/.test(ch)){clean+=ch;}
    }
    if(!clean)return null;
    const standard=clean.replace(/^([jqxy])v/,"$1u");
    return {
      original:String(token||""),clean:standard,baseTone:tone,surfaceTone:tone,
      wordIndex,phraseIndex,contour:"full",rule:"lexical",pauseAfterSeconds:0
    };
  }
  function countHanzi(value){
    return (String(value||"").match(HANZI_RE)||[]).length;
  }
  function normalizeHanziForPinyin(hanzi,hasErhua){
    let value=String(hanzi||"")
      // Dialogue lines include a speaker label in Hanzi while the Pinyin parser
      // intentionally removes that label before counting spoken syllables.
      .replace(/^[^:：]{1,48}[:：]\s*/,"");
    // 儿 is written as a separate character but is part of the preceding syllable
    // in erhua Pinyin (e.g. yíxiàr). Exclude only this orthographic marker from
    // Pinyin/Hanzi alignment and neutral-tone lexical matching.
    if(hasErhua)value=value.replace(/儿/g,"");
    return value;
  }
  function applyFixedNameTones(syllables,hanzi){
    const chars=Array.from(String(hanzi||"").match(HANZI_RE)||[]);
    if(chars.length!==syllables.length)return;
    const source=chars.join("");
    // 和子 is the learner's personal name in this dialogue. 子 is read zǐ
    // (third tone) here, not the neutral-tone suffix used in words like 孩子.
    let at=source.indexOf("和子");
    while(at>=0){
      const item=syllables[at+1];
      if(item&&item.clean==="zi"&&item.baseTone===5){
        item.baseTone=3;
        item.surfaceTone=3;
        item.contour="full";
        item.rule="lexical-personal-name-tone";
      }
      at=source.indexOf("和子",at+2);
    }
  }
  function applyNeutralLexicon(syllables,hanzi){
    const chars=Array.from(String(hanzi||"").match(HANZI_RE)||[]);
    if(chars.length!==syllables.length)return;
    const source=chars.join("");
    for(const [word,positions] of NEUTRAL_ENTRIES){
      let at=source.indexOf(word);
      while(at>=0){
        if(syllables.slice(at,at+word.length).some(item=>item.neutralAudioGroup)){
          at=source.indexOf(word,at+1);
          continue;
        }
        const matched=[];
        positions.forEach(position=>{
          const index=at+position;
          const item=syllables[index];
          if(!item)return;
          // Single-character particles can be polyphonic (for example 了 liǎo).
          // Only resolve them as neutral when the supplied Pinyin is unmarked/tone 5.
          if(word.length===1&&item.baseTone!==5)return;
          item.surfaceTone=5;
          item.contour="neutral";
          item.rule="lexical-neutral";
          matched.push(index);
        });
        if(matched.length&&NEUTRAL_WORD_AUDIO.has(word)){
          const group=word+"@"+at;
          for(let offset=0;offset<word.length;offset++){
            const item=syllables[at+offset];
            if(item){
              item.neutralAudioGroup=group;
              item.neutralAudioWord=NEUTRAL_AUDIO_ALIAS[word]||word;
              item.neutralAudioStart=at;
              item.neutralAudioLength=word.length;
            }
          }
        }
        at=source.indexOf(word,at+1);
      }
    }
  }
  function isPauseBoundaryBefore(syllables,index){
    return index<=0||Boolean(syllables[index-1]?.pauseAfterSeconds)||
      syllables[index-1]?.phraseIndex!==syllables[index]?.phraseIndex;
  }
  function applyThirdToneSandhi(syllables){
    let index=0;
    while(index<syllables.length){
      if(syllables[index].surfaceTone!==3){index++;continue;}
      const phrase=syllables[index].phraseIndex;
      let end=index+1;
      while(end<syllables.length&&syllables[end].surfaceTone===3&&
            !syllables[end-1].pauseAfterSeconds&&syllables[end].phraseIndex===phrase)end++;
      const runLength=end-index;

      // With a 3+ syllable run and no usable word boundary, do not guess.
      // Keep lexical third tones until tokens or a known Hanzi lexical group is available.
      const hasKnownGroups=syllables.slice(index,end).some(item=>item.wordGroup!=null);
      if(runLength>=3&&!hasKnownGroups){
        index=end;
        continue;
      }
      // Prefer a pair inside one known lexical token. For a long run, look one
      // syllable ahead before pairing across a token boundary (e.g. [A][BC]).
      let cursor=index;
      while(cursor<end-1){
        const current=syllables[cursor];
        const next=syllables[cursor+1];
        const nextAfter=syllables[cursor+2];
        const sameWord=current.wordGroup!=null&&current.wordGroup===next.wordGroup;
        const nextPairInsideWord=nextAfter&&next.wordGroup!=null&&next.wordGroup===nextAfter.wordGroup;
        if(!sameWord&&nextPairInsideWord){
          cursor++;
          continue;
        }
        current.surfaceTone=2;
        current.contour="rising";
        current.rule="third-third-sandhi";
        cursor+=2;
      }
      index=end;
    }
  }

  function assignWordGroups(syllables,tokens,hanzi){
    if(Array.isArray(tokens)&&tokens.length){
      const groups=[];
      for(let index=0;index<tokens.length;index++){
        const token=String(tokens[index]||"");
        const count=countHanzi(token);
        if(count>0)groups.push({group:index,count});
      }
      const total=groups.reduce((sum,item)=>sum+item.count,0);
      if(total===syllables.length){
        let syllableIndex=0;
        for(const item of groups){
          for(let i=0;i<item.count;i++)syllables[syllableIndex++].wordGroup=item.group;
        }
        return true;
      }
    }
    const chars=Array.from(String(hanzi||"").match(HANZI_RE)||[]);
    if(chars.length!==syllables.length)return false;
    let index=0,group=0;
    while(index<chars.length){
      let matchedLength=1;
      for(let length=Math.min(4,chars.length-index);length>1;length--){
        if(TONAL_COMPOUND_WORDS.has(chars.slice(index,index+length).join(""))){
          matchedLength=length;break;
        }
      }
      for(let offset=0;offset<matchedLength;offset++){
        syllables[index+offset].wordGroup=group;
      }
      index+=matchedLength;
      group++;
    }
    return true;
  }
  function underlyingTone(item,next,hanziChars,index){
    if(!next)return null;
    if(next.baseTone!==5)return next.baseTone;
    // A neutral 个 still carries lexical fourth tone for 一 + measure-word sandhi.
    if(hanziChars[index+1]==="个")return 4;
    return 5;
  }
  function applyYiBuSandhi(syllables,hanzi){
    const chars=Array.from(String(hanzi||"").match(HANZI_RE)||[]);
    const aligned=chars.length===syllables.length;
    const source=chars.join("");
    for(let i=0;i<syllables.length;i++){
      const item=syllables[i],next=syllables[i+1];
      const char=aligned?chars[i]:"";
      if(item.clean==="bu"&&item.baseTone===4&&next&&!item.pauseAfterSeconds){
        const nextTone=underlyingTone(item,next,chars,i);
        if(nextTone===4){
          item.surfaceTone=2;item.contour="rising";item.rule="bu-sandhi";
        }
      }else if(item.clean==="bu"&&char==="不"&&next&&!item.pauseAfterSeconds){
        const nextTone=underlyingTone(item,next,chars,i);
        if(nextTone===4){
          item.surfaceTone=2;item.contour="rising";item.rule="bu-sandhi";
        }
      }
      if(item.clean!=="yi"||item.baseTone!==1||!next||item.pauseAfterSeconds)continue;
      const previous=syllables[i-1];
      const isOrdinal=(char==="一"&&source.slice(0,i).endsWith("第"))||
        (previous?.clean==="di"&&previous?.baseTone===4);
      const isNumericSequence=char==="一"&&i>0&&
        (HANZI_NUMBER_CHARS.includes(chars[i-1]||""))&&
        (chars[i-1]==="十"||/[二三四五六七八九零〇]/.test(chars[i-1]||""));
      const isMonthOrDay=char==="一"&&(chars[i+1]==="月"||chars[i+1]==="号");
      if(isOrdinal||isNumericSequence||isMonthOrDay)continue;
      const nextTone=underlyingTone(item,next,chars,i);
      if(nextTone===4){
        item.surfaceTone=2;item.contour="rising";item.rule="yi-sandhi";
      }else if([1,2,3].includes(nextTone)){
        item.surfaceTone=4;item.contour="falling";item.rule="yi-sandhi";
      }else if(nextTone===5){
        // Unspecified neutral syllables do not provide a reliable lexical trigger.
        // Keep Yī unchanged rather than guessing the underlying tone.
      }
    }
  }
  function markHalfThirdTones(syllables){
    for(let i=0;i<syllables.length-1;i++){
      const item=syllables[i],next=syllables[i+1];
      if(item.surfaceTone===3&&!item.pauseAfterSeconds&&
         item.phraseIndex===next.phraseIndex&&next.surfaceTone!==3){
        item.contour="half-third";
        item.rule=item.rule==="lexical"?"half-third-context":item.rule;
      }
    }
  }
  function parsePinyin(pinyinText,options={}){
    const originalText=String(pinyinText||"");
    let raw=originalText
      .replace(/([A-Za-zÀ-žĀ-ǚ]+)\(\s*r\s*\)/gi,"$1r")
      .replace(/[()（）\[\]]/g," ").trim();
    if(!raw)return [];
    // A slash in a vocabulary entry denotes an alternative reading; use the first
    // displayed standard reading for playback while preserving the displayed source.
    raw=raw.split(/\s*\/\s*/)[0].trim();
    // Speaker names before a colon are labels, not part of the spoken phrase.
    raw=raw.replace(/^[^:：]{1,48}[:：]\s*/,"");
    raw=raw.replace(/(^|[\s,，;；.!?！？。])([A-F])\s*[:：]\s*/gi,"$1");
    const chunks=raw.split(/([,，、;；.!?！？。…]+)/).filter(Boolean);
    const syllables=[];
    let wordIndex=0,phraseIndex=0;
    for(const chunk of chunks){
      if(/^[,，、;；.!?！？。…]+$/.test(chunk)){
        const pause=/[.!?！？。…]/.test(chunk)?0.28:0.15;
        if(syllables.length)syllables[syllables.length-1].pauseAfterSeconds=pause;
        phraseIndex++;
        continue;
      }
      const words=chunk.trim().split(/\s+/).filter(Boolean);
      for(const word of words){
        const tokens=splitJoinedPinyinToken(word);
        if(!tokens)return [];
        for(const token of tokens){
          if(token&&typeof token==="object"&&token.erhua){
            const base=parseSyllable(token.base,wordIndex,phraseIndex);
            if(!base)return [];
            syllables.push({
              ...base,original:token.original,erhua:true,
              // Audio-CMN has no dedicated erhua recordings for every syllable.
              // Play the recorded base syllable rather than failing the whole phrase;
              // UI reports that r-colouring is approximated when native Mandarin TTS is absent.
              audioUnsupported:false,erhuaApproximation:true,
              rule:"erhua-base-syllable-fallback",
              contour:"erhua"
            });
            continue;
          }
          const item=parseSyllable(token,wordIndex,phraseIndex);
          if(!item)return [];
          syllables.push(item);
        }
        wordIndex++;
      }
    }
    const hasErhua=syllables.some(item=>item.erhua===true);
    const targetHanzi=normalizeHanziForPinyin(options.hanzi,hasErhua);
    const targetCount=countHanzi(targetHanzi);
    const alignmentMismatch=targetCount>0&&targetCount!==syllables.length;
    if(alignmentMismatch){
      syllables.forEach(item=>{
        item.audioUnsupported=true;
        item.rule="pinyin-hanzi-alignment-mismatch";
      });
    }
    if(options.applySandhi!==false){
      assignWordGroups(syllables,options.tokens,targetHanzi);
      applyFixedNameTones(syllables,targetHanzi);
      applyNeutralLexicon(syllables,targetHanzi);
      applyThirdToneSandhi(syllables);
      applyYiBuSandhi(syllables,targetHanzi);
      markHalfThirdTones(syllables);
    }
    return syllables;
  }
  function toneFilename(item){
    // Audio-CMN stores this one syllable as jv4; there is no ju4 file.
    if(item.clean==="ju"&&item.surfaceTone===4)return "jv4";
    return item.clean+String(item.surfaceTone);
  }
  function neutralWordFilename(word){
    const hex=Array.from(String(word||"")).map(char=>
      char.codePointAt(0).toString(16).padStart(4,"0")
    ).join("");
    return "word-"+hex;
  }
  function toAudioSteps(pinyinText,options={}){
    const syllables=parsePinyin(pinyinText,{...options,applySandhi:options.applySandhi!==false});
    const output=[];
    for(let index=0;index<syllables.length;){
      const item=syllables[index];
      if(item.neutralAudioGroup){
        const group=item.neutralAudioGroup;
        let end=index+1;
        while(end<syllables.length&&syllables[end].neutralAudioGroup===group)end++;
        const last=syllables[end-1];
        const candidates=item.audioUnsupported?[]:[neutralWordFilename(item.neutralAudioWord)];
        output.push({
          original:syllables.slice(index,end).map(x=>x.original).join(" "),
          clean:item.neutralAudioWord,baseTone:item.baseTone,
          surfaceTone:5,contour:"neutral-word",rule:"lexical-neutral-word-audio",
          candidates:[...new Set(candidates)],
          pauseAfterSeconds:last.pauseAfterSeconds||0,
          wordIndex:item.wordIndex,phraseIndex:item.phraseIndex,
          erhua:false,audioUnsupported:item.audioUnsupported===true,
          audioWord:item.neutralAudioWord
        });
        index=end;
        continue;
      }
      // Audio-CMN removed tone-5 syllable files because they copied tone 1.
      // Unsupported neutral syllables must never silently use a full tone-1 clip.
      const candidates=item.audioUnsupported?[]:[toneFilename(item)];
      output.push({
        original:item.original,clean:item.clean,baseTone:item.baseTone,
        surfaceTone:item.surfaceTone,contour:item.contour,rule:item.rule,
        candidates:[...new Set(candidates)],
        pauseAfterSeconds:item.pauseAfterSeconds||0,
        wordIndex:item.wordIndex,phraseIndex:item.phraseIndex,
        erhua:item.erhua===true,
        audioUnsupported:item.audioUnsupported===true
      });
      index++;
    }
    return output;
  }
  function toAudioSequenceAttribute(pinyinText,options={}){
    const steps=toAudioSteps(pinyinText,options);
    if(!steps.length||steps.some(step=>!Array.isArray(step.candidates)||!step.candidates.length))return "";
    return steps.map(step=>step.candidates.join("|")).join(",");
  }
  function toneMark(clean,tone){
    if(tone===5)return clean.replace(/v/g,"ü");
    const chars=Array.from(clean.replace(/v/g,"ü"));
    let target=-1;
    const lower=chars.join("");
    if(lower.includes("a"))target=lower.indexOf("a");
    else if(lower.includes("e"))target=lower.indexOf("e");
    else if(lower.includes("ou"))target=lower.indexOf("o");
    else{
      for(let i=chars.length-1;i>=0;i--){
        if("aeiouü".includes(chars[i])){target=i;break;}
      }
    }
    if(target<0)return clean;
    const vowel=chars[target]==="ü"?"v":chars[target];
    chars[target]=TONE_MARKS[vowel]?.[tone]||chars[target];
    return chars.join("");
  }
  function formatSurfacePinyin(pinyinText,options={}){
    return parsePinyin(pinyinText,options).map(item=>{
      const word=toneMark(item.clean,item.surfaceTone)+(item.erhua?"r":"");
      return word;
    }).join(" ");
  }
  window.BirdMandarinPronunciation={
    parsePinyin,toAudioSteps,toAudioSequenceAttribute,formatSurfacePinyin,
    splitJoinedPinyinToken,normalizePinyinSyllable,
    applyToneSandhi(syllables,options={}){
      const cloned=(syllables||[]).map(item=>({...item,surfaceTone:item.baseTone,contour:"full",rule:"lexical"}));
      assignWordGroups(cloned,options.tokens,options.hanzi);
      if(options.hanzi)applyNeutralLexicon(cloned,options.hanzi);
      applyThirdToneSandhi(cloned);
      applyYiBuSandhi(cloned,options.hanzi||"");
      markHalfThirdTones(cloned);
      return cloned;
    }
  };
})();
