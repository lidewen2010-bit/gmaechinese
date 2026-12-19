/* BIRD CHINESE CLASS AI — locked shared Mandarin TTS endpoint.
   All synthesis options are server-owned so mobile and desktop receive the same MP3.
   Generated audio is cached by exact text + immutable voice profile.
*/
const VOICE_PROFILE = Object.freeze({
  model: "minimax/speech-2.8-hd",
  voice_id: "Chinese (Mandarin)_Reliable_Executive",
  speed: 1.0,
  volume: 1,
  pitch: 0,
  emotion: "fluent",
  format: "mp3",
  sample_rate: 32000
});

const MAX_TEXT_LENGTH = 360;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;
const userWindows = new Map();

function jsonError(message, status) {
  return Response.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export function isAudioContentType(value) {
  return /^audio\//i.test(String(value || "").trim());
}

export function isGatewayPaymentError(error) {
  const statusValues = [error?.status, error?.statusCode, error?.response?.status, error?.cause?.status, error?.cause?.statusCode];
  if (statusValues.some(value => Number(value) === 402)) return true;
  const message = [error?.message, error?.cause?.message, String(error || "")].filter(Boolean).join(" ");
  return (/\\b402\\b|payment_defaulted|insufficient.{0,24}balance|payment.{0,24}(failed|required|declined)/i).test(message);
}
function consumeRateLimit(userId) {
  const now = Date.now();
  const current = userWindows.get(userId);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    userWindows.set(userId, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= RATE_LIMIT) return false;
  current.count += 1;
  return true;
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}

export async function onRequestPost({ request, env, waitUntil }) {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin && origin !== requestUrl.origin) {
    return jsonError("คำขอเสียงไม่ถูกต้อง", 403);
  }

  if (!env.AI || typeof env.AI.run !== "function") {
    return jsonError("ระบบเสียง Mandarin กลางยังไม่ได้เปิดใช้งานบน Preview", 503);
  }
  if (!env.SUPABASE_URL) {
    return jsonError("ระบบตรวจสอบบัญชีเสียงยังไม่ได้ตั้งค่า", 503);
  }

  const authorization = request.headers.get("Authorization") || "";
  const publicApiKey = request.headers.get("apikey") || "";
  if (!publicApiKey) return jsonError("ไม่พบกุญแจเชื่อมต่อระบบสมาชิก", 503);
  const accessToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (!accessToken) return jsonError("กรุณาเข้าสู่ระบบก่อนใช้เสียงอ่าน", 401);

  // Validate the access token with Supabase Auth; never trust a user id sent by the browser.
  let authResponse;
  try {
    authResponse = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
      headers: {
        apikey: publicApiKey,
        Authorization: "Bearer " + accessToken
      }
    });
  } catch {
    return jsonError("ตรวจสอบบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง", 503);
  }
  if (!authResponse.ok) return jsonError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const authUser = await authResponse.json();
  if (!authUser?.id) return jsonError("ไม่สามารถยืนยันบัญชีผู้เรียนได้", 401);

  let body;
  try { body = await request.json(); }
  catch { return jsonError("รูปแบบคำขอเสียงไม่ถูกต้อง", 400); }

  const text = String(body?.text || "").normalize("NFC").trim();
  if (!text || text.length > MAX_TEXT_LENGTH || !/[\u3400-\u9fff]/.test(text)) {
    return jsonError("ข้อความสำหรับเสียงอ่านไม่ถูกต้องหรือยาวเกินกำหนด", 400);
  }
  if (/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) {
    return jsonError("ข้อความมีอักขระที่ไม่รองรับ", 400);
  }

  // Cache key excludes the user so identical curriculum phrases reuse one exact audio file.
  const cacheMaterial = JSON.stringify({ text, profile: VOICE_PROFILE });
  const hash = await sha256(cacheMaterial);
  const cacheKey = new Request(requestUrl.origin + "/__bird-tts-cache/" + hash, { method: "GET" });
  let cache = null;
  try {
    cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("X-Bird-Audio-Cache", "HIT");
      return new Response(cached.body, { status: 200, headers });
    }
  } catch (cacheReadError) {
    console.warn("BIRD Mandarin TTS cache read failed", cacheReadError?.message || cacheReadError);
  }

  if (!consumeRateLimit(authUser.id)) {
    return jsonError("ใช้งานเสียงถี่เกินไป กรุณารอสักครู่แล้วลองใหม่", 429);
  }

  let stage = "model";
  try {
    const generated = await env.AI.run(VOICE_PROFILE.model, {
      text,
      voice_id: VOICE_PROFILE.voice_id,
      speed: VOICE_PROFILE.speed,
      volume: VOICE_PROFILE.volume,
      pitch: VOICE_PROFILE.pitch,
      emotion: VOICE_PROFILE.emotion,
      format: VOICE_PROFILE.format,
      sample_rate: VOICE_PROFILE.sample_rate
    }, {
      gateway: { id: "default" }
    });

    stage = "read_model_result";
    const audioUrl = generated?.result?.audio || generated?.audio;
    if (typeof audioUrl !== "string" || !/^https:\/\//i.test(audioUrl)) {
      return jsonError("ผู้ให้บริการยังไม่ส่งไฟล์เสียงกลับมา", 502);
    }

    stage = "download_audio";
    const audioResponse = await fetch(audioUrl);
    if (!audioResponse.ok) return jsonError("ดาวน์โหลดไฟล์เสียงกลางไม่สำเร็จ", 502);

    const audioType = audioResponse.headers.get("content-type") || "";
    const audioBytes = await audioResponse.arrayBuffer();
    if (!audioBytes.byteLength || (audioType && !isAudioContentType(audioType))) {
      return jsonError("ผู้ให้บริการส่งข้อมูลที่ไม่ใช่ไฟล์เสียง MP3", 502);
    }

    const headers = new Headers({
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audioBytes.byteLength),
      "Cache-Control": "public, max-age=86400",
      "X-Bird-Audio-Engine": "locked-mandarin-v1",
      "X-Bird-Audio-Cache": "MISS"
    });
    const response = new Response(audioBytes, { status: 200, headers });
    // Cache failure must never suppress an otherwise valid audio response.
    stage = "cache_audio";
    try {
      if (!cache) throw new Error("Audio cache unavailable");
      await cache.put(cacheKey, new Response(audioBytes.slice(0), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=2592000",
          "X-Bird-Audio-Engine": "locked-mandarin-v1"
        }
      }));
    } catch (cacheError) {
      console.warn("BIRD Mandarin TTS cache write failed", cacheError?.message || cacheError);
    }
    return response;
  } catch (error) {
    // Keep full details in Cloudflare logs; show a safe, actionable billing message to learners.
    const paymentError = isGatewayPaymentError(error);
    console.error("BIRD Mandarin TTS failed", {
      stage,
      name: error?.name || "Error",
      status: error?.status || error?.statusCode || error?.response?.status || null,
      paymentError,
      message: String(error?.message || error).slice(0, 240)
    });
    if (paymentError) {
      return Response.json({
        code: "AI_GATEWAY_PAYMENT_REQUIRED",
        error: "ระบบเสียง Mandarin ถูกปฏิเสธการชำระเงินจาก Cloudflare AI Gateway (HTTP 402) กรุณาเติมเครดิต AI Gateway หรือเพิ่มคีย์ MiniMax แบบ BYOK ใน Gateway default แล้วลองใหม่"
      }, { status: 402, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(
      { error: "สร้างเสียงไม่สำเร็จ (ขั้นตอน " + stage + ") กรุณาตรวจสอบระบบแล้วลองใหม่" },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
