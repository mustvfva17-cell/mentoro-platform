// Language for the logbook chrome.
//
// His rule (Dec 3, restated Dec 17): the logbook follows the portal's language for navigation,
// controls and messages, in both directions including RTL; clinical terms, drug names and the
// curriculum stay English in both modes. So this translates only the strings listed below - the
// clinical vocabulary is untouched by construction, because nothing outside this dictionary is
// ever replaced.
//
// The portal stores the choice in localStorage under mentoro.portal.lang, so the logbook reads the
// same key and the two surfaces cannot disagree.
(() => {
  "use strict";

  const LANG_KEY = "mentoro.portal.lang";

  const AR = {
    "Workspace": "مساحة العمل",
    "Overview": "نظرة عامة",
    "Clinical roadmap": "خريطة المنهج",
    "Sessions": "الجلسات",
    "Clinical cases": "الحالات السريرية",
    "Procedures & discussions": "الإجراءات والمناقشات",
    "Emergency": "الطوارئ",
    "Reflection": "التأمل",
    "Rotation summary": "ملخص التدريب",
    "Export backup": "تصدير نسخة",
    "Print / Save PDF": "طباعة أو حفظ PDF",
    "Dark mode": "الوضع الليلي",
    "Light mode": "الوضع النهاري",
    "+ Log activity": "+ تسجيل نشاط",
    "+ Log today's exposure": "+ سجّل تدريب اليوم",
    "Local preview": "معاينة محلية",
    "Clinical logbook": "سجل التدريب",
    "Cardiology logbook": "سجل التدريب",
    "Observe · Discuss · Participate · Reflect · Improve": "لاحظ · ناقش · شارك · تأمل · طوّر",
    "No sessions yet": "لا جلسات بعد",
    "Cases recorded": "حالات مسجّلة",
    "Procedures and discussions": "الإجراءات والمناقشات",
    "Roadmap coverage": "تغطية المنهج",
    "Recent activity": "آخر النشاط",
    "Latest saved records": "أحدث ما حُفظ",
    "Nothing logged yet.": "لا شيء مسجّل بعد.",
    "Start with what you saw today: a session, a case or a procedure. It takes a minute, and the roadmap counts it.": "ابدأ باللي شفته النهاردة: جلسة، أو حالة، أو إجراء. مش هياخد دقيقة، وخريطة المنهج هتحسبه.",
    "Next focus": "التركيز القادم",
    "View roadmap": "افتح خريطة المنهج",
    "Clinical curriculum": "المنهج",
    "All tiers": "كل المستويات",
    "Core": "أساسي",
    "Expanded": "موسّع",
    "Advanced": "متقدم",
    "All statuses": "كل الحالات",
    "Not logged": "غير مسجّل",
    "Logged": "مسجّل",
    "Before you start": "قبل ما تبدأ",
    "I understand": "فهمت",
    "Open": "افتح",
    "Today": "النهاردة",
    "Records": "السجلات",
    "Review": "المراجعة",
    "Home": "الرئيسية",
    "Entries": "المدخلات",
    "Roadmap": "المنهج",
    "Log": "سجّل",
    "More": "المزيد",
    "Photos": "صور",
    "Procedures": "الإجراءات",
    "Cases recorded": "حالات مسجّلة",
    "Opened without the portal · changes are saved on this device only": "مفتوح من غير البوابة · التغييرات محفوظة على الجهاز ده بس",
    "Your entries stay on this device. You can wipe them any time from the menu: Clear data on this device.":
      "مدخلاتك بتتحفظ على الجهاز ده. تقدر تمسحها في أي وقت من القائمة: امسح البيانات من هذا الجهاز.",
    "Never type a patient's name, ID number, phone number or hospital number into this logbook. Describe the case without anything that could identify the person.":
      "ما تكتبش اسم مريض أو رقم ملف أو رقم تليفون أو رقم مستشفى في السجل. اوصف الحالة من غير أي حاجة تعرّف الشخص.",
    "Roadmap item": "بند المنهج",
    "Tier": "المستوى",
    "Depth": "العمق",
    "Frequency": "التكرار",
    "Status": "الحالة",
    "New session": "جلسة جديدة",
    "New case": "حالة جديدة",
    "New procedure": "إجراء جديد",
    "New discussion": "مناقشة جديدة",
    "New emergency": "طوارئ جديدة",
    "Save entry": "حفظ",
    "Cancel": "إلغاء",
    "Close": "إغلاق",
    "Search": "بحث",
    "Clear data on this device": "امسح البيانات من هذا الجهاز",
    "This logbook is in read-only mode.": "هذا السجل للقراءة فقط.",
    "Do not enter patient-identifying information, including names, hospital IDs, phone numbers, or addresses.":
      "لا تكتب بيانات تُعرّف المريض، بما فيها الأسماء أو أرقام الملفات أو أرقام الهواتف أو العناوين.",
    "Do not enter patient-identifying information.": "لا تكتب بيانات تُعرّف المريض.",
    "A record of clinical exposure, meaningful cases, procedures, emergencies, and learning progress.":
      "سجل للتعرّض السريري والحالات المهمة والإجراءات والطوارئ وتقدم التعلم.",
    "Log what actually happened.": "سجّل ما حدث فعلاً.",
    "Capture meaningful exposure as it happens. Link learning to the roadmap and review your progress over time.":
      "سجّل التعرّض المهم وقت حدوثه، واربط التعلم بخريطة المنهج، وراجع تقدمك مع الوقت.",
    "Mark an item as logged only after you have encountered or discussed it.":
      "لا تسجّل البند إلا بعد أن تكون قد قابلته أو ناقشته فعلاً.",
    "Open Core items in your clinical roadmap": "بنود أساسية مفتوحة في خريطة المنهج"
  };

  // Sentences the app builds with a number in the middle ("0 of 117 roadmap items logged"). The
  // number stays Western, the words around it follow the language, as the UI rules require.
  const AR_PATTERNS = [
    [/^(\d+) of (\d+) roadmap items logged$/, "$1 من $2 بند في المنهج مسجّل"],
    [/^(\d+) of (\d+) items logged$/, "$1 من $2 بند مسجّل"],
    [/^of (\d+) roadmap items logged$/, "من $1 بند في المنهج مسجّل"],
    [/^of (\d+) items logged$/, "من $1 بند مسجّل"],
    [/^of (\d+) logged$/, "من $1 مسجّل"]
  ];

  const readLang = () => {
    try { return localStorage.getItem(LANG_KEY) === "en" ? "en" : "ar"; } catch (_) { return "ar"; }
  };

  let current = readLang();

  const translateText = (node) => {
    const raw = node.nodeValue;
    const key = raw.trim();
    if (!key) return;
    let target = current === "ar" ? AR[key] : null;
    if (target === undefined || target === null) {
      if (current !== "ar") return;
      for (const [pattern, replacement] of AR_PATTERNS) {
        if (pattern.test(key)) { target = key.replace(pattern, replacement); break; }
      }
      if (target === undefined || target === null) return;
    }
    const leading = raw.match(/^\s*/)[0];
    const trailing = raw.match(/\s*$/)[0];
    node.nodeValue = leading + target + trailing;
  };

  const ATTRS = ["placeholder", "title", "aria-label"];
  const apply = () => {
    const html = document.documentElement;
    document.querySelectorAll("[data-lang-toggle]").forEach((button) => {
      button.textContent = current === "ar" ? "English" : "العربية";
    });
    html.lang = current === "ar" ? "ar" : "en";
    html.dir = current === "ar" ? "rtl" : "ltr";
    // English source strings are kept on the nodes so switching back is exact.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) translateText(walker.currentNode);
    document.querySelectorAll("[data-i18n-en]").forEach((el) => {
      for (const attr of ATTRS) {
        if (el.dataset["i18nEn" + attr.replace(/-/g, "")]) el.setAttribute(attr, el.dataset["i18nEn" + attr.replace(/-/g, "")]);
      }
    });
    for (const el of document.querySelectorAll("[placeholder],[title],[aria-label]")) {
      for (const attr of ATTRS) {
        const value = el.getAttribute(attr);
        if (!value) continue;
        const key = attr + ":" + value;
        if (!el.dataset.i18nStore) el.dataset.i18nStore = "1";
        el.dataset["en" + attr.replace(/-/g, "")] = value;
        if (current === "ar" && AR[value]) el.setAttribute(attr, AR[value]);
        else if (current === "en" && el.dataset["en" + attr.replace(/-/g, "")]) el.setAttribute(attr, el.dataset["en" + attr.replace(/-/g, "")]);
      }
    }
  };

  const setLang = (lang) => {
    current = lang === "en" ? "en" : "ar";
    try { localStorage.setItem(LANG_KEY, current); } catch (_) {}
    // A re-render draws the English source strings again, so the walker starts clean.
    location.reload();
  };

  const start = () => {
    apply();
    // The logbook re-renders whole views on navigation; translate what appears.
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; apply(); });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.querySelectorAll("[data-lang-toggle]").forEach((button) => {
      button.textContent = current === "ar" ? "English" : "العربية";
      button.setAttribute("aria-label", current === "ar" ? "Switch to English" : "التبديل إلى العربية");
      button.addEventListener("click", () => setLang(current === "ar" ? "en" : "ar"));
    });
  };

  window.mentoroI18n = { apply, setLang, get lang() { return current; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
