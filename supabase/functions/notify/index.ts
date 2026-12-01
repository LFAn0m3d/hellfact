import webpush from "npm:web-push@3.6.7";
import { bkk, lineCall, safeEqual, sb, secrets, shortName, SITE, summary, thaiDate } from "../_shared/shared.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Msg = { title: string; body: string; url?: string; tag?: string };

async function usersOf(memberIds: string[]): Promise<string[]> {
  if (!memberIds.length) return [];
  const { data } = await sb.from("profiles").select("user_id").eq("status", "approved").in("member_id", memberIds);
  return [...new Set((data || []).map((r: { user_id: string }) => r.user_id))];
}
async function admins(): Promise<string[]> {
  const { data } = await sb.from("profiles").select("user_id").eq("status", "approved").eq("is_admin", true);
  return (data || []).map((r: { user_id: string }) => r.user_id);
}

async function push(userIds: string[], msg: Msg): Promise<number> {
  if (!userIds.length) return 0;
  const s = await secrets();
  webpush.setVapidDetails(SITE, s.vapid_public, s.vapid_private);
  const { data: subs } = await sb.from("push_subs").select("id,endpoint,p256dh,auth").in("user_id", userIds);
  let sent = 0;
  await Promise.all((subs || []).map(async (sub: { id: string; endpoint: string; p256dh: string; auth: string }) => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ ...msg, url: SITE + (msg.url || "") }),
        { TTL: 86400, urgency: "high" },
      );
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("id", sub.id);
      else console.error("push failed", code, (e as { body?: string }).body || String(e));
    }
  }));
  return sent;
}

async function memberNames(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const { data } = await sb.from("members").select("id,name").in("id", ids);
  return new Map((data || []).map((r: { id: string; name: string }) => [r.id, shortName(r.name)]));
}

async function onAssign(p: Record<string, unknown>) {
  const members = (p.members as string[]) || [];
  const users = await usersOf(members);
  if (p.kind === "mission") {
    const when = typeof p.date === "string" && p.date ? `${thaiDate(p.date)} ${p.s}–${p.e}` : "";
    return push(users, { title: "🎬 ได้รับมอบหมายภารกิจ", body: `${p.title}${when ? "\n" + when : ""}`, url: "#time", tag: "assign" });
  }
  const names = await memberNames(p.owner ? [p.owner as string] : []);
  const due = typeof p.due === "string" && p.due ? `ส่ง ${thaiDate(p.due)}` : "ยังไม่กำหนดเดดไลน์";
  const owner = p.owner ? `ผู้คุม: ${names.get(p.owner as string) || "-"} · ` : "";
  return push(users, { title: "📌 ได้รับมอบหมายงานใหม่", body: `${p.title}\n${owner}${due}`, url: "#tasks", tag: "assign" });
}

async function onJoin(p: Record<string, unknown>) {
  const names = await memberNames(p.member_id ? [p.member_id as string] : []);
  const who = (p.member_id && names.get(p.member_id as string)) || (p.requested_name as string) || "สมาชิกใหม่";
  return push(await admins(), { title: "🙋 มีคนขอเข้าร่วมชมรม", body: `${who} (${p.email || ""}) รออนุมัติ`, url: "#team", tag: "join" });
}

async function onDaily() {
  const today = bkk(0), tmr = bkk(1);
  const { data: tasks } = await sb.from("tasks").select("title,owner,team,due,progress").lt("progress", 100);
  const perMember = new Map<string, string[]>();
  for (const t of tasks || []) {
    if (!/^\d{4}-\d\d-\d\d$/.test(t.due || "") || t.due > tmr) continue;
    const tag = t.due < today ? "เลยกำหนด" : t.due === today ? "ส่งวันนี้" : "ส่งพรุ่งนี้";
    for (const m of new Set([t.owner, ...(t.team || [])].filter(Boolean))) {
      if (!perMember.has(m)) perMember.set(m, []);
      perMember.get(m)!.push(`${tag}: ${t.title} (${t.progress || 0}%)`);
    }
  }
  let pushed = 0;
  if (perMember.size) {
    const { data: profs } = await sb.from("profiles").select("user_id,member_id").eq("status", "approved").in("member_id", [...perMember.keys()]);
    const counts = await Promise.all((profs || []).map((pr: { user_id: string; member_id: string }) => {
      const lines = perMember.get(pr.member_id) || [];
      return push([pr.user_id], { title: `⏰ งานใกล้เดดไลน์ ${lines.length} งาน`, body: lines.join("\n"), url: "#tasks", tag: "daily" });
    }));
    pushed = counts.reduce((a, b) => a + b, 0);
  }
  // LINE group: only on days with something due today/tomorrow, to stay inside the free monthly quota
  let line = false;
  const s = await secrets();
  if (s.line_group) {
    const sm = await summary();
    if (sm.hasDeadline) line = await lineCall("push", { to: s.line_group, messages: [{ type: "text", text: sm.text }] });
  }
  return { pushed, line };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let p: Record<string, unknown>;
  try { p = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  // Test push from the site: authenticated by the member's own session
  if (p.type === "test") {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data } = await sb.auth.getUser(token);
    if (!data?.user) return json({ error: "unauthorized" }, 401);
    const n = await push([data.user.id], { title: "🔥 HELLFACT", body: "การแจ้งเตือนทำงานแล้ว", url: "#today", tag: "test" });
    return json({ sent: n });
  }

  // Everything else comes from the database (triggers / cron) with the shared secret
  const s = await secrets();
  if (!s.hook || !safeEqual(req.headers.get("x-hf-secret") || "", s.hook)) return json({ error: "unauthorized" }, 401);
  try {
    if (p.type === "assign") return json({ sent: await onAssign(p) });
    if (p.type === "join") return json({ sent: await onJoin(p) });
    if (p.type === "daily") return json(await onDaily());
    return json({ error: "unknown type" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
