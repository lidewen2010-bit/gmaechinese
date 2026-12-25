/* BIRD CHINESE CLASS AI — same-origin proxy for pinned Audio-CMN syllable and HSK word audio.
   Assets are CC BY-SA 4.0; fixed upstream commit and strict allowlists.
   HSK word/character clips provide genuine contextual neutral-tone audio (轻声).
*/
const AUDIO_COMMIT="3b48e380c5eb5d23c1d3d815d52c182a812c81c8";
const AUDIO_BASE="https://cdn.jsdelivr.net/gh/hugolpz/audio-cmn@"+AUDIO_COMMIT+"/18k-abr/syllabs/cmn-";
const AUDIO_WORD_BASE="https://raw.githubusercontent.com/hugolpz/audio-cmn/"+AUDIO_COMMIT+"/18k-abr/hsk/cmn-";
const AUDIO_CMN_NEUTRAL_WORDS=new Set([
  "妈妈","爸爸","谢谢","什么","我们","学生","朋友","孩子","你们","他们","她们",
  "头发","那么","哥哥","妹妹","认识","哪个","这个","那个","休息","姐姐","大夫","吗","呢","吧","了","的",
  "替", // not neutral: replaces the mispronounced ti4 syllable clip
  "们","啊","呀","啦","嘛",
  "先生","告诉","东西","名字","喜欢","漂亮","时候","衣服","桌子","椅子","儿子","孙子","房子","本子","杯子","裤子","帽子","筷子","裙子","瓶子","盘子","句子","个子","样子","日子","嗓子","肚子","鼻子","包子","饺子","眼睛","觉得","舒服","便宜","明白","麻烦","客气","关系","消息","事情","意思","地方","暖和","凉快","热闹","清楚","聪明","干净","打算","商量","收拾","护士","丈夫","弟弟","奶奶","爷爷","叔叔","太太","咱们","它们","怎么","这么","多么","点心","豆腐","月亮","晚上","行李","钥匙","窗户","耳朵","馒头","故事","葡萄","姑娘"
]);

function decodeWordKey(value){
  const match=/^word-((?:[0-9a-f]{4}){1,4})$/.exec(value);
  if(!match)return null;
  const chunks=match[1].match(/[0-9a-f]{4}/g)||[];
  const word=String.fromCharCode(...chunks.map(chunk=>parseInt(chunk,16)));
  return AUDIO_CMN_NEUTRAL_WORDS.has(word)?word:null;
}

export async function onRequestGet({params,request,env}){
  const audioKey=String(params?.syllable||"").toLowerCase();
  // Neutral-tone 了, shortened and pitch-shifted from Audio-CMN le1/le4 (CC BY-SA 4.0).
  if(/^neutral-le-[1-4]$/.test(audioKey)){
    return env.ASSETS.fetch(new URL("/audio/"+audioKey+".mp3",request.url));
  }
  let audioUrl="";
  let source="Audio-CMN-Syllable";

  if(audioKey.startsWith("word-")){
    const word=decodeWordKey(audioKey);
    if(!word)return new Response("Neutral-tone word audio is not allowlisted",{status:400});
    audioUrl=AUDIO_WORD_BASE+encodeURIComponent(word)+".mp3";
    source="Audio-CMN-HSK-Word";
  }else{
    if(!/^[a-z0-9-]{1,16}$/.test(audioKey)){
      return new Response("Invalid syllable",{status:400});
    }
    audioUrl=AUDIO_BASE+encodeURIComponent(audioKey)+".mp3";
  }

  const upstreamUrls=[
    "https://cdn.jsdelivr.net/gh/hugolpz/audio-cmn@"+AUDIO_COMMIT+(source==="Audio-CMN-HSK-Word"?"/18k-abr/hsk/cmn-":"/18k-abr/syllabs/cmn-")+encodeURIComponent(source==="Audio-CMN-HSK-Word"?decodeWordKey(audioKey):audioKey)+".mp3",
    "https://raw.githubusercontent.com/hugolpz/audio-cmn/"+AUDIO_COMMIT+(source==="Audio-CMN-HSK-Word"?"/18k-abr/hsk/cmn-":"/18k-abr/syllabs/cmn-")+encodeURIComponent(source==="Audio-CMN-HSK-Word"?decodeWordKey(audioKey):audioKey)+".mp3"
  ];
  for(const audioUrl of upstreamUrls){
    try{
      const upstream=await fetch(audioUrl,{method:"GET",headers:{Accept:"audio/mpeg"}});
      if(!upstream.ok)continue;
      const contentType=upstream.headers.get("content-type")||"";
      if(contentType&&(contentType.startsWith("text/")||contentType.includes("application/json")))continue;
      const bytes=await upstream.arrayBuffer();
      if(!bytes.byteLength)continue;
      return new Response(bytes,{
        status:200,
        headers:{
          "Content-Type":"audio/mpeg",
          "Content-Length":String(bytes.byteLength),
          "Cache-Control":"public, max-age=86400",
          "X-Bird-Audio-Source":source,
          "X-Content-Type-Options":"nosniff"
        }
      });
    }catch{
      // Try the next approved mirror for the same pinned audio asset.
    }
  }
  return new Response("Audio source unavailable",{status:502,headers:{"Cache-Control":"no-store"}});
}
