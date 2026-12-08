import './apply.css';
import { createClient } from '@supabase/supabase-js';

/* The public application form, and the applicant's own status page.
   No account is needed for either view. The form writes one row through submit_intake_application,
   which records the server's own timestamp and the place in the queue; the status view reads that
   same row back through the token in the link. Neither view shows a mentor name, a capacity number
   or another applicant: the database returns nothing else. */

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);
const demo = import.meta.env.DEV && params.has('demo');

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const LANG_KEY = 'mentoro.apply.lang';

const STRINGS = {
  ar: {
    'brand': 'mentoro',
    'lang': 'English',
    'form.eyebrow': 'التقديم على التدريب',
    'form.title': 'قدّم على تخصص، وتابع طلبك من هنا',
    'form.lede': 'املأ البيانات وسجّل تخصصك. الطلب يُحفظ بوقت وصوله، والأسبق تقديمًا يأتي أولًا في الترتيب.',
    'form.name': 'الاسم الكامل',
    'form.email': 'البريد الإلكتروني',
    'form.phone': 'رقم الهاتف',
    'form.phoneHint': 'اختياري، لو أردنا التواصل معك بسرعة.',
    'form.specialty': 'التخصص',
    'form.specialtyPlaceholder': 'اختر التخصص',
    'form.note': 'ملاحظة',
    'form.noteHint': 'اختياري: سنة الدراسة، الجامعة، أو أي شيء تود أن نعرفه.',
    'form.submit': 'إرسال الطلب',
    'form.busy': 'جارٍ الإرسال…',
    'form.privacy': 'لن تظهر بياناتك لأي متقدم آخر، ولا تُعرض أسماء المدربين في هذه الصفحة.',
    'done.title': 'وصل طلبك',
    'done.underReview': 'طلبك قيد المراجعة الآن. سيبقى في مكانه بالترتيب حسب وقت التقديم.',
    'done.waiting': 'التخصص مكتمل حاليًا، وأنت في قائمة الانتظار رقم {position}. سنراسلك على بريدك عند تحرّر مقعد.',
    'done.linkTitle': 'احفظ هذا الرابط',
    'done.linkHint': 'هذا الرابط هو الطريقة الوحيدة لمتابعة حالة طلبك، ولا نعرضه على أحد غيرك.',
    'done.open': 'افتح صفحة الحالة',
    'status.eyebrow': 'حالة الطلب',
    'status.underReview': 'قيد المراجعة',
    'status.waiting': 'قائمة الانتظار',
    'status.offered': 'تم إرسال عرض',
    'status.accepted': 'مقبول',
    'status.declined': 'غير مقبول',
    'status.expired': 'انتهى العرض',
    'status.underReviewSub': 'طلبك مع فريق mentoro الآن.',
    'status.waitingSub': 'أنت في قائمة الانتظار رقم {position} لهذا التخصص.',
    'status.offeredSub': 'وصلك عرض بمقعد. يبقى العرض لك حتى {when}، وبعدها ينتقل لمن بعدك.',
    'status.acceptedSub': 'تم قبولك. سيتواصل معك فريق mentoro بخطوات التسجيل.',
    'status.declinedSub': 'لم يُقبل الطلب هذه المرة.',
    'status.expiredSub': 'انتهت مدة العرض، وانتقل المقعد لمن بعدك في القائمة.',
    'status.specialty': 'التخصص',
    'status.submitted': 'وقت التقديم',
    'status.decided': 'تاريخ القرار',
    'status.position': 'الترتيب في قائمة الانتظار',
    'status.offer': 'ينتهي العرض',
    'status.invalid': 'هذا الرابط غير صالح. تأكد أنك فتحته كاملًا كما وصلك.',
    'status.retry': 'حاول مرة أخرى',
    'error.name': 'اكتب اسمك الكامل.',
    'error.email': 'راجع البريد الإلكتروني.',
    'error.specialty': 'هذا التخصص غير متاح للتقديم الآن.',
    'error.duplicate': 'لديك طلب قائم بالفعل على هذا التخصص بنفس البريد.',
    'error.generic': 'تعذّر إرسال الطلب. لم يُحفظ شيء، ويمكنك المحاولة مرة أخرى.',
    'error.network': 'تعذّر الاتصال. راجع الشبكة وحاول مرة أخرى.',
    'form.required': 'مطلوب'
  },
  en: {
    'brand': 'mentoro',
    'lang': 'العربية',
    'form.eyebrow': 'Training application',
    'form.title': 'Apply to a specialty, then follow your application here',
    'form.lede': 'Fill in your details and pick your specialty. The application keeps the time it arrived, and the earliest application comes first.',
    'form.name': 'Full name',
    'form.email': 'Email',
    'form.phone': 'Phone',
    'form.phoneHint': 'Optional, in case we need to reach you quickly.',
    'form.specialty': 'Specialty',
    'form.specialtyPlaceholder': 'Choose a specialty',
    'form.note': 'Note',
    'form.noteHint': 'Optional: your year of study, your university, or anything we should know.',
    'form.submit': 'Send application',
    'form.busy': 'Sending…',
    'form.privacy': 'No other applicant sees your details, and this page never shows mentor names.',
    'done.title': 'Your application arrived',
    'done.underReview': 'It is under review now, and it keeps its place in the order it arrived.',
    'done.waiting': 'This specialty is full right now, so you are waiting list number {position}. We will email you when a seat frees.',
    'done.linkTitle': 'Keep this link',
    'done.linkHint': 'This link is the only way to follow your application. We do not show it to anyone else.',
    'done.open': 'Open the status page',
    'status.eyebrow': 'Application status',
    'status.underReview': 'Under review',
    'status.waiting': 'Waiting list',
    'status.offered': 'Offer sent',
    'status.accepted': 'Accepted',
    'status.declined': 'Not accepted',
    'status.expired': 'Offer expired',
    'status.underReviewSub': 'The mentoro team has your application.',
    'status.waitingSub': 'You are waiting list number {position} for this specialty.',
    'status.offeredSub': 'You have an offer for a seat. It stays yours until {when}, then passes to the next in line.',
    'status.acceptedSub': 'You are accepted. The mentoro team will be in touch about enrolment.',
    'status.declinedSub': 'This application was not accepted.',
    'status.expiredSub': 'The offer window closed, and the seat passed to the next in line.',
    'status.specialty': 'Specialty',
    'status.submitted': 'Applied at',
    'status.decided': 'Decided',
    'status.position': 'Waiting list position',
    'status.offer': 'Offer expires',
    'status.invalid': 'That link is not valid. Check that you opened all of it.',
    'status.retry': 'Try again',
    'error.name': 'Write your full name.',
    'error.email': 'Check the email address.',
    'error.specialty': 'That specialty is not open for applications right now.',
    'error.duplicate': 'You already have a live application for this specialty with that email.',
    'error.generic': 'The application did not go through. Nothing was saved, so it is safe to try again.',
    'error.network': 'Could not connect. Check the network and try again.',
    'form.required': 'required'
  }
};

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
// Arabic copy carries Arabic-Indic digits and English copy Western ones, in numbers and dates
// alike, so a sentence never mixes 3 with ١٠.
const num = (value) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(Number(value) || 0);

let lang = 'ar';
try { lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar'; } catch (error) { /* private mode */ }

function t(key, vars = {}) {
  const table = STRINGS[lang] || STRINGS.ar;
  const raw = table[key] ?? STRINGS.ar[key] ?? key;
  return String(raw).replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])));
}

const state = { specialties: [], view: 'form', result: null, status: null, error: null, busy: false };

const specialtyLabel = (row) => (lang === 'ar' ? (row.name_ar || row.name_en) : (row.name_en || row.name_ar));

function when(value) {
  if (!value) return '';
  const stamp = new Date(value);
  if (Number.isNaN(stamp.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(stamp);
}

function token() {
  return String(params.get('token') || '').trim();
}

const statusUrl = (value) => `${window.location.origin}/apply?token=${encodeURIComponent(value)}`;

/* ------------------------------------------------------------------- views */

function shell(inner) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  app.innerHTML = `<div class="wrap">
    <div class="top">
      <div class="brand"><i></i>${esc(t('brand'))}</div>
      <button class="lang" type="button" data-lang>${esc(t('lang'))}</button>
    </div>
    ${inner}
    <p class="foot">${esc(t('form.privacy'))}</p>
  </div>`;
  bindShell();
}

function bindShell() {
  const button = app.querySelector('[data-lang]');
  if (button) button.addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem(LANG_KEY, lang); } catch (error) { /* private mode */ }
    render();
  });
}

function errorNote(key) {
  return state.error ? `<div class="note note--error">${esc(t(key || state.error))}</div>` : '';
}

function renderForm() {
  const options = state.specialties.map((row) => `<option value="${esc(row.slug)}">${esc(specialtyLabel(row))}</option>`).join('');
  shell(`
    <p class="eyebrow">${esc(t('form.eyebrow'))}</p>
    <h1>${esc(t('form.title'))}</h1>
    <p class="lede">${esc(t('form.lede'))}</p>
    <form class="card" id="apply-form" novalidate>
      <div class="field">
        <label for="full-name">${esc(t('form.name'))}</label>
        <input id="full-name" name="full_name" type="text" autocomplete="name" required>
      </div>
      <div class="field">
        <label for="email">${esc(t('form.email'))}</label>
        <input id="email" name="email" type="email" dir="ltr" autocomplete="email" inputmode="email" required>
      </div>
      <div class="field">
        <label for="phone">${esc(t('form.phone'))}</label>
        <input id="phone" name="phone" type="tel" dir="ltr" autocomplete="tel" inputmode="tel">
        <p class="hint">${esc(t('form.phoneHint'))}</p>
      </div>
      <div class="field">
        <label for="specialty">${esc(t('form.specialty'))}</label>
        <select id="specialty" name="specialty_slug" required>
          <option value="">${esc(t('form.specialtyPlaceholder'))}</option>
          ${options}
        </select>
      </div>
      <div class="field">
        <label for="note">${esc(t('form.note'))}</label>
        <textarea id="note" name="note" maxlength="600"></textarea>
        <p class="hint">${esc(t('form.noteHint'))}</p>
      </div>
      ${errorNote()}
      <button class="btn" type="submit" ${state.busy ? 'disabled' : ''}>${esc(state.busy ? t('form.busy') : t('form.submit'))}</button>
    </form>
  `);
  const form = app.querySelector('#apply-form');
  if (form) form.addEventListener('submit', (event) => { event.preventDefault(); submit(form); });
}

function renderDone(result) {
  const waiting = result.status === 'WAITING';
  const link = statusUrl(result.token);
  shell(`
    <p class="eyebrow">${esc(t('form.eyebrow'))}</p>
    <h1>${esc(t('done.title'))}</h1>
    <p class="lede">${esc(waiting ? t('done.waiting', { position: num(result.position) }) : t('done.underReview'))}</p>
    <div class="card">
      <span class="chip ${waiting ? '' : 'chip--ok'}">${esc(t(waiting ? 'status.waiting' : 'status.underReview'))}</span>
      <dl class="rows">
        <div class="row"><dt>${esc(t('status.specialty'))}</dt><dd>${esc(lang === 'ar' ? (result.specialty_ar || result.specialty_en) : (result.specialty_en || result.specialty_ar))}</dd></div>
        <div class="row"><dt>${esc(t('status.submitted'))}</dt><dd>${esc(when(result.submitted_at))}</dd></div>
        ${waiting ? `<div class="row"><dt>${esc(t('status.position'))}</dt><dd>${esc(num(result.position))}</dd></div>` : ''}
      </dl>
      <p class="hint" style="margin-top:16px;font-weight:600">${esc(t('done.linkTitle'))}</p>
      <div class="link" dir="ltr">${esc(link)}</div>
      <p class="hint">${esc(t('done.linkHint'))}</p>
      <a class="btn" href="${esc(link)}" style="display:flex;align-items:center;justify-content:center;text-decoration:none">${esc(t('done.open'))}</a>
    </div>
  `);
}

const STATUS_CHIP = {
  UNDER_REVIEW: ['', 'status.underReview', 'status.underReviewSub'],
  WAITING: ['', 'status.waiting', 'status.waitingSub'],
  OFFERED: ['chip--ok', 'status.offered', 'status.offeredSub'],
  ACCEPTED: ['chip--ok', 'status.accepted', 'status.acceptedSub'],
  DECLINED: ['chip--wait', 'status.declined', 'status.declinedSub'],
  EXPIRED: ['chip--wait', 'status.expired', 'status.expiredSub']
};

function renderStatus() {
  const row = state.status;
  if (!row) {
    shell(`
      <p class="eyebrow">${esc(t('status.eyebrow'))}</p>
      <h1>${esc(t('status.invalid'))}</h1>
      <p class="lede">${esc(t('done.linkHint'))}</p>
      <a class="btn" href="${esc(window.location.pathname)}" style="display:flex;align-items:center;justify-content:center;text-decoration:none">${esc(t('status.retry'))}</a>
    `);
    return;
  }
  const chip = STATUS_CHIP[row.status] || STATUS_CHIP.UNDER_REVIEW;
  const sub = t(chip[2], { position: num(row.position), when: when(row.offer_expires_at) });
  shell(`
    <p class="eyebrow">${esc(t('status.eyebrow'))}</p>
    <span class="chip ${chip[0]}">${esc(t(chip[1]))}</span>
    <h1 class="status-title">${esc(lang === 'ar' ? (row.specialty_ar || row.specialty_en) : (row.specialty_en || row.specialty_ar))}</h1>
    <p class="status-sub">${esc(sub)}</p>
    <dl class="rows" style="margin-top:18px">
      <div class="row"><dt>${esc(t('status.submitted'))}</dt><dd>${esc(when(row.submitted_at))}</dd></div>
      ${row.position ? `<div class="row"><dt>${esc(t('status.position'))}</dt><dd>${esc(num(row.position))}</dd></div>` : ''}
      ${row.offer_expires_at ? `<div class="row"><dt>${esc(t('status.offer'))}</dt><dd>${esc(when(row.offer_expires_at))}</dd></div>` : ''}
      ${row.decided_at ? `<div class="row"><dt>${esc(t('status.decided'))}</dt><dd>${esc(when(row.decided_at))}</dd></div>` : ''}
    </dl>
  `);
}

function render() {
  if (state.view === 'done') return renderDone(state.result);
  if (state.view === 'status') return renderStatus();
  return renderForm();
}

/* ------------------------------------------------------------------ actions */

function messageKey(error) {
  const text = String(error?.message || '');
  if (/MR006/.test(text) || /full name|email address does not look/i.test(text)) {
    return /email/i.test(text) ? 'error.email' : 'error.name';
  }
  if (/MR007/.test(text) || /not open for applications|not valid/i.test(text)) return 'error.specialty';
  if (/MR008/.test(text) || /already a live application/i.test(text)) return 'error.duplicate';
  return 'error.generic';
}

async function submit(form) {
  const data = new FormData(form);
  state.busy = true;
  state.error = null;
  render();
  const form2 = app.querySelector('#apply-form');
  if (form2) form2.querySelector('.btn').textContent = t('form.busy');
  try {
    if (demo) {
      state.result = {
        token: 'demo-token-0000', status: 'WAITING', position: 3,
        specialty_ar: 'جراحة العظام', specialty_en: 'Orthopedics', submitted_at: new Date().toISOString()
      };
    } else {
      const { data: result, error } = await supabase.rpc('submit_intake_application', {
        p_full_name: String(data.get('full_name') || ''),
        p_email: String(data.get('email') || ''),
        p_phone: String(data.get('phone') || ''),
        p_specialty_slug: String(data.get('specialty_slug') || ''),
        p_note: String(data.get('note') || '')
      });
      if (error) throw error;
      state.result = result;
    }
    state.busy = false;
    state.view = 'done';
    render();
  } catch (error) {
    state.busy = false;
    state.error = messageKey(error);
    state.view = 'form';
    render();
  }
}

async function loadStatus() {
  state.view = 'status';
  try {
    if (demo) {
      state.status = {
        status: 'OFFERED', position: 1,
        specialty_ar: 'جراحة العظام', specialty_en: 'Orthopedics',
        submitted_at: new Date(Date.now() - 52 * 3600e3).toISOString(),
        offer_expires_at: new Date(Date.now() + 41 * 3600e3).toISOString(),
        decided_at: null
      };
    } else {
      const { data, error } = await supabase.rpc('intake_status', { p_token: token() });
      if (error) throw error;
      state.status = data;
    }
  } catch (error) {
    state.status = null;
  }
  render();
}

async function loadSpecialties() {
  if (demo) {
    state.specialties = [
      { slug: 'orthopedics', name_ar: 'جراحة العظام', name_en: 'Orthopedics' },
      { slug: 'cardiology', name_ar: 'القلب والأوعية', name_en: 'Cardiology' },
      { slug: 'obgyn', name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' }
    ];
    return;
  }
  const { data, error } = await supabase.from('specialties').select('slug,name_ar,name_en').eq('is_active', true).order('name_en');
  if (error) {
    state.error = 'error.network';
    state.specialties = [];
    return;
  }
  state.specialties = data || [];
}

async function boot() {
  if (!demo && !supabase) {
    app.innerHTML = `<div class="boot">${esc(t('error.network'))}</div>`;
    return;
  }
  // Demo flags so the confirmation and status views can be reviewed on a phone without a database.
  if (demo && params.get('view') === 'done') {
    state.result = {
      token: 'demo-token-0000', status: params.get('status') === 'review' ? 'UNDER_REVIEW' : 'WAITING',
      position: 3, specialty_ar: 'جراحة العظام', specialty_en: 'Orthopedics',
      submitted_at: new Date().toISOString()
    };
    state.view = 'done';
    return render();
  }
  if (token()) { await loadStatus(); return; }
  await loadSpecialties();
  state.view = 'form';
  render();
}

boot();
