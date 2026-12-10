// mentoro-intake
// Public application form -> Notion database, then the notification email.
// Notion credentials come from project secrets: NOTION_TOKEN, NOTION_DATA_SOURCE_ID.
// The email is sent by the existing Apps Script (mailOnly=1), so the notification is
// the same one applicants already trigger, from the same account, to the same people.

const NOTION_VERSION = "2025-09-03";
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405);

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
  if (v("workplace")) props["مكان العمل"] = text(v("workplace"));
  if (v("availability")) props["المتاح"] = text(v("availability"));
  if (v("lang")) props["اللغة"] = { select: { name: v("lang") } };
  if (v("page")) props["الصفحة"] = { url: v("page") };

  const unmapped: string[] = [];
  if (v("specialty") && SPECIALTY[v("specialty")]) {
    props["التخصص"] = { select: { name: SPECIALTY[v("specialty")] } };
  } else if (v("specialty")) {
    unmapped.push("specialty=" + v("specialty"));
  }
  if (v("governorate") && !GOVERNORATE[v("governorate")]) unmapped.push("governorate=" + v("governorate"));
  if (v("stage") && !STAGE[v("stage")]) unmapped.push("stage=" + v("stage"));
  if (v("degree") && !DEGREE[v("degree")]) unmapped.push("degree=" + v("degree"));

  const notes = [v("notes"), unmapped.length ? "[" + unmapped.join(", ") + "]" : ""].filter(Boolean).join("\n");
  if (notes) props["ملاحظات"] = text(notes);

  const notionRes = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + Deno.env.get("NOTION_TOKEN"),
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      parent: { type: "data_source_id", data_source_id: Deno.env.get("NOTION_DATA_SOURCE_ID") },
      properties: props,
    }),
  });
  if (!notionRes.ok) {
    console.error("notion_failed", notionRes.status, await notionRes.text());
    return reply({ ok: false, error: "notion_failed" }, 502);
  }
  const page = await notionRes.json();
  console.log("notion_page", page.id, stamp.label);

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

  return reply({ ok: true });
});
