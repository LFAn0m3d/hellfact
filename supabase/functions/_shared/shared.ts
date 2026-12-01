import { createClient } from "npm:@supabase/supabase-js@2.118.0";

export const SITE = "https://lfan0m3d.github.io/hellfact/";
export const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

let cache: Record<string, string> | null = null;
let cacheAt = 0;
export async function secrets(): Promise<Record<string, string>> {
  if (!cache || Date.now() - cacheAt > 60_000) {
    const { data, error } = await sb.rpc("hf_secrets");
    if (error) throw error;
    cache = (data || {}) as Record<string, string>;
    cacheAt = Date.now();
  }
  return cache;
}

const DAYF = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const MONS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** YYYY-MM-DD in Bangkok, offset in days */
export function bkk(offset = 0): string {
  return new Date(Date.now() + 7 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
}
export function thaiDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `วัน${DAYF[dt.getUTCDay()]} ${d} ${MONS[m - 1]}`;
}
export const shortName = (n?: string) => (n || "").replace(/^นนร\.\s*/, "");

type Task = { id: string; title: string; owner: string; team: string[]; due: string; pri: string; progress: number };
type Mission = { id: string; title: string; date: string; s: string; e: string; team: string[] };

export async function loadBoard() {
  const [t, m, mem] = await Promise.all([
    sb.from("tasks").select("id,title,owner,team,due,pri,progress").lt("progress", 100),
    sb.from("missions").select("id,title,date,s,e,team").gte("date", bkk(0)).lte("date", bkk(1)),
    sb.from("members").select("id,name"),
  ]);
  const names = new Map((mem.data || []).map((r: { id: string; name: string }) => [r.id, shortName(r.name)]));
  return { tasks: (t.data || []) as Task[], missions: (m.data || []) as Mission[], names };
}

/** Constant-time string comparison for shared secrets. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const isD = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s || "");

/** Group summary text. hasDeadline = something due today/tomorrow. */
export async function summary(): Promise<{ text: string; hasDeadline: boolean; hasAny: boolean }> {
  const { tasks, missions, names } = await loadBoard();
  const today = bkk(0), tmr = bkk(1);
  const who = (t: Task) => (t.owner && names.get(t.owner)) || "ยังไม่มีผู้คุม";
  const line = (t: Task) => `• ${t.title} — ${who(t)} ${t.progress || 0}%`;
  const over = tasks.filter((t) => isD(t.due) && t.due < today);
  const dToday = tasks.filter((t) => t.due === today);
  const dTmr = tasks.filter((t) => t.due === tmr);
  const urgent = tasks.filter((t) => t.pri === "urgent" && !isD(t.due));
  const msToday = missions.filter((x) => x.date === today).sort((a, b) => a.s.localeCompare(b.s));
  const parts = [`🔥 HELLFACT · ${thaiDate(today)}`];
  if (over.length) parts.push(`\n⛔ เลยกำหนด\n${over.map(line).join("\n")}`);
  if (dToday.length) parts.push(`\n📌 ส่งวันนี้\n${dToday.map(line).join("\n")}`);
  if (dTmr.length) parts.push(`\n⏰ ส่งพรุ่งนี้\n${dTmr.map(line).join("\n")}`);
  if (urgent.length) parts.push(`\n🚨 ด่วน (ยังไม่กำหนดวัน)\n${urgent.map(line).join("\n")}`);
  if (msToday.length) {
    parts.push(`\n🎬 ภารกิจวันนี้\n${msToday.map((x) => `• ${x.s}–${x.e} ${x.title}${x.team?.length ? " (" + x.team.map((i) => names.get(i) || "?").join(", ") + ")" : ""}`).join("\n")}`);
  }
  const hasAny = parts.length > 1;
  if (!hasAny) parts.push("\nวันนี้ไม่มีงานค้างใกล้เดดไลน์ 👍");
  parts.push(`\nดูทั้งหมด: ${SITE}`);
  return { text: parts.join("\n").slice(0, 4900), hasDeadline: dToday.length + dTmr.length > 0, hasAny };
}

export async function lineCall(path: string, body: unknown): Promise<boolean> {
  const s = await secrets();
  if (!s.line_token) return false;
  const r = await fetch(`https://api.line.me/v2/bot/message/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.line_token}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) console.error("line", path, r.status, await r.text());
  return r.ok;
}
