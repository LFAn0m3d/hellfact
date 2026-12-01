import { lineCall, sb, secrets, SITE, summary } from "../_shared/shared.ts";

async function validSignature(raw: string, sig: string | null, secret: string): Promise<boolean> {
  if (!sig || !secret) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const expected = btoa(String.fromCharCode(...mac));
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

const reply = (token: string, text: string) => lineCall("reply", { replyToken: token, messages: [{ type: "text", text }] });
const CMD = /^\s*(งาน|สรุป|สรุปงาน|เช็คงาน|hellfact)\s*$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const raw = await req.text();
  const s = await secrets();
  if (!(await validSignature(raw, req.headers.get("x-line-signature"), s.line_secret || ""))) {
    return new Response("bad signature", { status: 401 });
  }
  let body: { events?: Array<Record<string, any>> };
  try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }

  for (const ev of body.events || []) {
    try {
      const src = ev.source || {};
      const groupId: string | undefined = src.groupId || src.roomId;
      if (ev.type === "join" && groupId) {
        await sb.rpc("hf_set_secret", { k: "line_group", v: groupId });
        await reply(ev.replyToken, `เชื่อมกลุ่มนี้กับ HELLFACT แล้ว 🔥\nจะสรุปงานใกล้เดดไลน์ให้ตอนเช้า\nพิมพ์ "งาน" เมื่อไหร่ก็ได้เพื่อดูสรุปล่าสุด\n${SITE}`);
        continue;
      }
      if (ev.type === "message" && ev.message?.type === "text" && CMD.test(ev.message.text || "")) {
        if (groupId && !s.line_group) await sb.rpc("hf_set_secret", { k: "line_group", v: groupId });
        const sm = await summary();
        await reply(ev.replyToken, sm.text);
      }
    } catch (e) {
      console.error("event failed", e);
    }
  }
  return new Response("ok");
});
