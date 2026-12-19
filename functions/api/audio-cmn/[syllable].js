/* BIRD CHINESE CLASS AI — same-origin proxy for pinned Audio-CMN syllables.
   Public CC BY-SA 4.0 audio assets; fixed upstream and strict syllable allowlist.
   Used only by the mobile connected-audio path so Web Audio can decode MP3 files.
*/
const AUDIO_COMMIT="3b48e380c5eb5d23c1d3d815d52c182a812c81c8";
const AUDIO_BASE="https://raw.githubusercontent.com/hugolpz/audio-cmn/"+AUDIO_COMMIT+"/64k/syllabs/cmn-";

export async function onRequestGet({params}) {
  const syllable=String(params?.syllable||"").toLowerCase();
  if(!/^[a-z0-9-]{1,16}$/.test(syllable)) {
    return new Response("Invalid syllable",{status:400});
  }

  try {
    const upstream=await fetch(AUDIO_BASE+encodeURIComponent(syllable)+".mp3",{
      method:"GET",
      headers:{Accept:"audio/mpeg"}
    });
    if(!upstream.ok) {
      return new Response("Audio syllable not found",{status:404,headers:{"Cache-Control":"public, max-age=300"}});
    }
    const contentType=upstream.headers.get("content-type")||"";
    if(contentType&&!/^audio\//i.test(contentType)) {
      return new Response("Upstream did not return audio",{status:502});
    }
    return new Response(upstream.body,{
      status:200,
      headers:{
        "Content-Type":"audio/mpeg",
        "Cache-Control":"public, max-age=31536000, immutable",
        "X-Bird-Audio-Source":"Audio-CMN",
        "X-Content-Type-Options":"nosniff"
      }
    });
  } catch {
    return new Response("Audio source unavailable",{status:502,headers:{"Cache-Control":"no-store"}});
  }
}
