// mentoro-intake
// Public application form -> Notion database, then the notification email.
// Notion credentials come from project secrets: NOTION_TOKEN, NOTION_DATA_SOURCE_ID.
// The email is sent by the existing Apps Script (mailOnly=1), so the notification is
// the same one applicants already trigger, from the same account, to the same people.

const NOTION_VERSION = "2025-09-03";

// The public application form is closed until the second batch opens.
const INTAKE_CLOSED = true;
const MAILER_URL = "https://script.google.com/macros/s/AKfycbyB3dwkAfgqCC6w6FVym9vrtDfdZuvX7sjn9ZgnkJvyoSPatbojrGP4LUQAs5iYoRZb/exec";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const STAGE: Record<string, string> = {
  "student": "طالب طب",
  "intern": "طبيب امتياز",
  "gp": "طبيب عام",
  "resident": "نائب (مقيم)",
};

const DEGREE: Record<string, string> = {
  "specialist": "أخصائي",
  "consultant": "استشاري",
  "assistant-professor": "أستاذ مساعد",
  "professor": "أستاذ",
};

const SPECIALTY: Record<string, string> = {
  "general-surgery": "الجراحة العامة",
  "laparoscopic": "جراحة المناظير",
  "orthopedics": "جراحة العظام",
  "neurosurgery": "جراحة المخ والأعصاب",
  "cardiothoracic": "جراحة القلب والصدر",
  "plastic": "جراحة التجميل",
  "urology": "جراحة المسالك",
  "ent": "الأنف والأذن والحنجرة",
  "ophthalmology": "طب العيون",
  "obgyn": "النساء والتوليد",
  "internal": "الباطنة العامة",
  "cardiology": "القلب",
  "gastro": "الجهاز الهضمي والكبد",
  "chest": "الصدر",
  "nephrology": "الكلى",
  "endocrine": "الغدد الصماء والسكر",
  "rheumatology": "الروماتيزم والمناعة",
  "hematology": "الدم",
  "oncology": "الأورام",
  "neurology": "المخ والأعصاب",
  "psychiatry": "الطب النفسي",
  "pediatrics": "الأطفال",
  "neonatology": "حديثي الولادة",
  "anesthesia": "التخدير والرعاية المركزة",
  "emergency": "الطوارئ",
  "family": "طب الأسرة",
  "dermatology": "الجلدية",
  "pediatric-surgery": "جراحة الأطفال",
  "radiology": "الأشعة",
  "infectious-diseases": "الأمراض المعدية",
  "vascular-surgery": "جراحة الأوعية الدموية",
  "other": "أخرى",
};

const GOVERNORATE: Record<string, string> = {
  "cairo": "القاهرة",
  "giza": "الجيزة",
  "alexandria": "الإسكندرية",
  "dakahlia": "الدقهلية",
  "sharqia": "الشرقية",
  "qalyubia": "القليوبية",
  "kafrelsheikh": "كفر الشيخ",
  "gharbia": "الغربية",
  "monufia": "المنوفية",
  "beheira": "البحيرة",
  "ismailia": "الإسماعيلية",
  "portsaid": "بورسعيد",
  "suez": "السويس",
  "damietta": "دمياط",
  "north-sinai": "شمال سيناء",
  "south-sinai": "جنوب سيناء",
  "benisuef": "بني سويف",
  "fayoum": "الفيوم",
  "minya": "المنيا",
  "assiut": "أسيوط",
  "sohag": "سوهاج",
  "qena": "قنا",
  "luxor": "الأقصر",
  "aswan": "أسوان",
  "redsea": "البحر الأحمر",
  "newvalley": "الوادي الجديد",
  "matrouh": "مطروح",
};

// Which academic year, asked only of a medical student on the form.
const YEAR: Record<string, string> = {
  "first": "السنة الأولى",
  "second": "السنة الثانية",
  "third": "السنة الثالثة",
  "fourth": "السنة الرابعة",
  "fifth": "السنة الخامسة",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json; charset=utf-8" },
  });
}

function cairoStamp(d: Date) {
  const wall = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Cairo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  }).format(d);
  const asUtc = Date.parse(wall.replace(" ", "T") + "Z");
  const offMin = Math.round((asUtc - d.getTime()) / 60000);
  const sign = offMin >= 0 ? "+" : "-";
  const abs = Math.abs(offMin);
  const offset = sign + String(Math.floor(abs / 60)).padStart(2, "0") + ":" + String(abs % 60).padStart(2, "0");
  return { label: wall.slice(0, 16), iso: wall.slice(0, 10) + "T" + wall.slice(11, 16) + ":00" + offset };
}

function text(v: string) {
  return { rich_text: [{ type: "text", text: { content: v } }] };
}

type IntakeRow = { id: string; notion_properties: Record<string, unknown>; attempts: number };
// One client must not be able to spend the shared quota. The identifier is hashed before it
// reaches the database, and the limits are deliberately generous: a real applicant fills this
// form once, maybe twice in an afternoon, and never sees the limiter.
const RATE_LIMITS = { ip: { max: 30, window: 3600 }, email: { max: 10, window: 3600 } };

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function clientIp(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  return ip && ip.length <= 128 ? ip : "";
}

// Fails open on purpose: if the limiter itself is unreachable the form still takes the
// application. The database is the same one the form writes to, so a real outage stops both.
async function withinRateLimit(req: Request, email: string) {
  const checks: { hash: string; max: number; window: number }[] = [];
  const ip = clientIp(req);
  if (ip) checks.push({ hash: await sha256Hex("intake-ip:" + ip), ...RATE_LIMITS.ip });
  if (email) checks.push({ hash: await sha256Hex("intake-email:" + email.toLowerCase()), ...RATE_LIMITS.email });
  for (const check of checks) {
    const r = await db("rpc/consume_public_endpoint_attempt", "POST", {
      p_identifier_hash: check.hash,
      p_max_attempts: check.max,
      p_window_seconds: check.window,
    }).catch(() => null);
    if (!r || !r.ok) continue;
    const data = await r.json().catch(() => null);
    if (!data || data.allowed !== true) {
      return { allowed: false, retryAfter: Math.max(1, Number(data?.retry_after_seconds) || 60) };
    }
  }
  return { allowed: true, retryAfter: 0 };
}

const backfill = async (id: string | null) => {
  const rows = await claim(id, id ? 1 : 5);
  const results = await Promise.allSettled(rows.map(row => deliver(row)));
  return results.map((r, i) => r.status === "fulfilled" ? r.value : { id: rows[i].id, state: "check_sending" });
};
const serviceKey = () => Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
async function db(path: string, method: string, body: unknown, prefer?: string) {
  const key = serviceKey();
  return fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/${path}`, {
    method, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
}
async function claim(id: string | null, limit: number): Promise<IntakeRow[]> {
  const r = await db("rpc/claim_mentoro_intake", "POST", { p_id: id, p_limit: limit });
  if (!r.ok) throw new Error(`claim_${r.status}`);
  return await r.json();
}
async function record(row: IntakeRow, props: Record<string, unknown>) {
  const r = await db(`mentoro_intake_outbox?id=eq.${row.id}&state=eq.sending`, "PATCH", props, "return=minimal");
  if (!r.ok) throw new Error(`status_${r.status}`);
}
async function deliver(row: IntakeRow, idForTest?: string) {
  const retryAfter = new Date(Date.now() + Math.min(3600, 60 * 2 ** Math.min(row.attempts - 1, 6)) * 1000).toISOString();
  let result: Record<string, unknown>;
  try {
    const res = await fetch("https://api.notion.com/v1/pages", {
      method: "POST",
      headers: { "Authorization": "Bearer " + Deno.env.get("NOTION_TOKEN"), "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" },
      body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: idForTest ?? Deno.env.get("NOTION_DATA_SOURCE_ID") }, properties: row.notion_properties }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const page = await res.json();
      if (typeof page.id !== "string" || !page.id) throw new Error("missing_notion_id");
      result = { state: "synced", notion_page_id: page.id, last_error: null };
    } else {
      // A definitive 4xx rejected the write. 5xx and timeouts are ambiguous:
      // don't create a second Notion page until an operator checks for the first.
      const safeRetry = res.status >= 400 && res.status < 500 && res.status !== 408;
      result = { state: safeRetry ? "pending" : "needs_review", last_error: `notion_http_${res.status}`, retry_after: retryAfter };
    }
  } catch {
    result = { state: "needs_review", last_error: "notion_delivery_uncertain", retry_after: retryAfter };
  }
  await record(row, result);
  if (result.state !== "synced") console.error("notion_intake_unsynced", row.id, result.last_error);
  return { id: row.id, state: result.state };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405);

  // Applications are closed while the first batch runs. A POST straight to this endpoint is refused
  // here, not only hidden on the page: the form is a door, and a door with the page changed is not a
  // closed door. The backfill action below still runs, because it only drains rows that were
  // accepted before the close. Flip this to false to reopen; nothing else has to change.
  if (INTAKE_CLOSED) {
    return reply({
      ok: false,
      error: "applications_closed",
      message_ar: "نعتذر عن استقبال طلبات جديدة في الوقت الحالي، نظرًا لاكتمال الدفعة الأولى من المتدربين. سيتم الإعلان عن فتح الدفعة الثانية قريبًا، فتابعونا.",
      message_en: "We are not accepting new applications at the moment, because the first batch of trainees is complete. The second batch will be announced soon.",
    }, 503);
  }

  const admin = Boolean(serviceKey()) && req.headers.get("authorization") === `Bearer ${serviceKey()}`;
  if (new URL(req.url).searchParams.get("action") === "backfill") {
    if (!admin) return reply({ ok: false }, 403);
    try {
      const body = await req.json().catch(() => ({}));
      const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
      if (body.id !== undefined && !id) return reply({ ok: false }, 400);
      return reply({ ok: true, results: await backfill(id) });
    } catch { return reply({ ok: false, error: "backfill_failed" }, 503); }
  }
  const raw = await req.text();
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  let p: Record<string, string> = {};
  if (ct.includes("application/json")) {
    try {
      p = JSON.parse(raw);
    } catch {
      return reply({ ok: false, error: "bad_json" }, 400);
    }
  } else {
    p = Object.fromEntries(new URLSearchParams(raw));
  }
  const v = (k: string) => String(p[k] ?? "").trim();

  const gate = await withinRateLimit(req, v("email"));
  if (!gate.allowed) {
    return reply({ ok: false, error: "rate_limited", retry_after_seconds: gate.retryAfter }, 429);
  }

  const name = v("name"), phone = v("phone"), email = v("email");
  const type = (v("type") || "trainee").toLowerCase();
  if (!name || !phone || !email) return reply({ ok: false, error: "missing_required" }, 400);

  const stamp = cairoStamp(new Date());
  const props: Record<string, unknown> = {
    "الاسم": { title: [{ type: "text", text: { content: name } }] },
    "النوع": { select: { name: type === "mentor" ? "طبيب" : "متدرب" } },
    "الموبايل": { phone_number: phone },
    "الإيميل": { email },
    "تاريخ التقديم": { date: { start: stamp.iso } },
    "الحالة": { select: { name: "جديد" } },
  };
  if (v("university")) props["الجامعة"] = text(v("university"));
  if (STAGE[v("stage")]) props["المرحلة"] = { select: { name: STAGE[v("stage")] } };
  if (DEGREE[v("degree")]) props["الدرجة"] = { select: { name: DEGREE[v("degree")] } };
  if (GOVERNORATE[v("governorate")]) props["المحافظة"] = { select: { name: GOVERNORATE[v("governorate")] } };
  // المدينة: the city or area inside the governorate, as the visitor picked it on the form. The
  // list the form shows is the portal's training_places list, so the names already match the ones
  // a mentor's places use. Optional: an applicant who picks only a governorate sends nothing here.
  const city = v("city").slice(0, 60);
  if (city) props["المدينة"] = { select: { name: city } };
  // السنة الدراسية: only a medical student is asked, so a year sent with any other stage is
  // ignored here as well, not just hidden on the form.
  if (v("stage") === "student" && YEAR[v("year")]) props["السنة الدراسية"] = { select: { name: YEAR[v("year")] } };
  if (v("workplace")) props["مكان العمل"] = text(v("workplace"));
  if (v("availability")) props["المتاح"] = text(v("availability"));
  if (v("lang")) props["اللغة"] = { select: { name: v("lang") } };
  if (v("page")) props["الصفحة"] = { url: v("page") };

  // التخصصات المطلوبة is a multi-select: an applicant may ask for more than one
  // specialty, so take every slug in `specialty` (comma-separated) and `specialties`.
  const unmapped: string[] = [];
  const requested = [v("specialty"), v("specialties")]
    .flatMap(raw => raw.split(","))
    .map(slug => slug.trim())
    .filter(Boolean);
  const chosen = [...new Set(requested.map(slug => SPECIALTY[slug]).filter(Boolean))];
  if (chosen.length) {
    props["التخصصات المطلوبة"] = { multi_select: chosen.map(name => ({ name })) };
  }
  for (const slug of requested) if (!SPECIALTY[slug]) unmapped.push("specialty=" + slug);
  if (v("governorate") && !GOVERNORATE[v("governorate")]) unmapped.push("governorate=" + v("governorate"));
  if (v("stage") && !STAGE[v("stage")]) unmapped.push("stage=" + v("stage"));
  if (v("degree") && !DEGREE[v("degree")]) unmapped.push("degree=" + v("degree"));
  if (v("year") && !YEAR[v("year")]) unmapped.push("year=" + v("year"));

  const notes = [v("notes"), unmapped.length ? "[" + unmapped.join(", ") + "]" : ""].filter(Boolean).join("\n");
  if (notes) props["ملاحظات"] = text(notes);

  let saved: string;
  try {
    const response = await db("mentoro_intake_outbox?select=id", "POST", { notion_properties: props }, "return=representation");
    if (!response.ok) throw new Error(`save_${response.status}`);
    const [row] = await response.json();
    if (typeof row?.id !== "string") throw new Error("missing_saved_id");
    saved = row.id;
  } catch {
    console.error("mentoro_intake_save_failed");
    return reply({ ok: false, error: "submission_not_confirmed" }, 503);
  }
  try {
    const [row] = await claim(saved, 1);
    if (row) await deliver(row, admin && v("forceNotionFailure") === "1" ? "00000000-0000-0000-0000-000000000000" : undefined);
  } catch { console.error("mentoro_intake_sync_not_confirmed", saved); }

  if (v("noMail") !== "1") {
    try {
      const mail = await fetch(MAILER_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ ...p, mailOnly: "1" }).toString(),
      });
      console.log("mailer", mail.status, (await mail.text()).slice(0, 200));
    } catch (e) {
      console.error("mailer_failed", String(e));
    }
  } else {
    console.log("mail_skipped");
  }

  // Later real submissions also drain due retries without delaying their response.
  // Quiet periods can use the authorized backfill route instead.
  const runtime = (globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }).EdgeRuntime;
  if (!admin && runtime) runtime.waitUntil(backfill(null).catch(() => console.error("mentoro_intake_backfill_failed")));
  return reply({ ok: true, ...(admin ? { id: saved } : {}) });
});
