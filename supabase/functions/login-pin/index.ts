import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method_not_allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return new Response(JSON.stringify({ error: "authentication_required" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

  const client = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return new Response(JSON.stringify({ error: "authentication_required" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

  let body: { pin?: string };
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "invalid_json" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } }); }
  if (typeof body.pin !== "string" || !/^\d{4}$/.test(body.pin)) return new Response(JSON.stringify({ error: "pin_must_be_four_digits" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });

  const { data, error } = await client.rpc("login_pin_verify", { p_pin: body.pin });
  if (error) {
    const limited = error.message?.includes("too_many_attempts");
    return new Response(JSON.stringify({ error: limited ? "too_many_attempts" : "verification_failed" }), { status: limited ? 429 : 400, headers: { ...cors, "Content-Type": "application/json" } });
  }
  return new Response(JSON.stringify({ verified: data === true }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
});
