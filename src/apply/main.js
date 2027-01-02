import './apply.css';
import { createClient } from '@supabase/supabase-js';

/* The way into the training queue. It is a door, not a form: every row in the queue has an
   account behind it, so the specialty choice here only carries into the portal's signup,
   where the account is created and the request is written against it. Nothing on this page
   writes to the database. */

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
    'door.eyebrow': 'التقديم على التدريب',
    'door.title': 'قدّم على تخصص من حسابك',
    'door.lede': 'أنشئ حسابك في البوابة، واختر تخصصك، ويوصل طلبك لفريق mentoro بالترتيب حسب وقت التقديم. الحساب هو ما يخلي طلبك في مكانه: تقدر تتابع حالته بنفسك، وبياناتك ما تتكرر ولا تضيع.',
    'door.step1': 'أنشئ حسابك ببياناتك.',
    'door.step2': 'اختر التخصص اللي تقدم عليه.',
    'door.step3': 'تابع ترتيبك وحالة طلبك من البوابة.',
    'door.specialty': 'التخصص اللي تقدم عليه',
    'door.specialtyHint': 'اختياري: لو اخترته هنا يوصلك مختارًا جاهزًا في التسجيل.',
    'door.specialtyPlaceholder': 'اختر التخصص',
    'door.submit': 'أنشئ حسابك وكمّل التقديم',
    'door.haveAccount': 'عندك حساب بالفعل؟',
    'door.signIn': 'سجّل الدخول واطلب تخصصك',
    'door.privacy': 'بياناتك ما تظهرش لأي متقدم آخر، ولا بنعرض أسماء المدربين هنا.',
    'door.error': 'مش عارفين نحمّل التخصصات دلوقتي. جرّب تاني، أو كمّل التسجيل واختار تخصصك من البوابة.',
    'closed.eyebrow': 'التقديم متوقف مؤقتًا',
    'closed.title': 'التقديم على الدفعة الثانية لم يُفتح بعد',
    'closed.body': 'نعتذر عن استقبال طلبات جديدة في الوقت الحالي، نظرًا لاكتمال الدفعة الأولى من المتدربين. سيتم الإعلان عن فتح الدفعة الثانية قريبًا، فتابعونا.',
    'closed.haveAccount': 'عندك حساب بالفعل؟',
    'closed.signIn': 'سجّل الدخول من البوابة'
  },
  en: {
    'brand': 'mentoro',
    'lang': 'العربية',
    'door.eyebrow': 'Training application',
    'door.title': 'Apply for a specialty from your account',
    'door.lede': 'Create your account in the portal, pick your specialty, and your request reaches the mentoro team in the order it arrived. The account is what keeps your place: you can follow the status yourself, and your details are never duplicated or lost.',
    'door.step1': 'Create your account with your details.',
    'door.step2': 'Pick the specialty you are applying for.',
    'door.step3': 'Follow your place and status from the portal.',
    'door.specialty': 'The specialty you are applying for',
    'door.specialtyHint': 'Optional: choose it here and it arrives pre-selected in signup.',
    'door.specialtyPlaceholder': 'Choose a specialty',
    'door.submit': 'Create your account and continue',
    'door.haveAccount': 'Already have an account?',
    'door.signIn': 'Sign in and request your specialty',
    'door.privacy': 'Your details are never shown to another applicant, and no mentor names appear here.',
    'door.error': 'We could not load the specialties right now. Try again, or continue to signup and pick your specialty there.',
    'closed.eyebrow': 'Applications are paused',
    'closed.title': 'Applications for the second batch have not opened yet',
    'closed.body': 'We are not accepting new applications at the moment, because the first batch of trainees is complete. The second batch will be announced soon, so keep an eye out.',
    'closed.haveAccount': 'Already have an account?',
    'closed.signIn': 'Sign in from the portal'
  }
};

let lang = 'ar';
try { lang = localStorage.getItem(LANG_KEY) || 'ar'; } catch (error) { /* private mode */ }
if (lang !== 'ar' && lang !== 'en') lang = 'ar';

/* The public application form is closed while the first batch runs. Flipping this back to false
   restores the door and its specialty picker exactly as it was. Signup and the portal's own
   request-access flow are untouched: this closes applying, not having an account. */
const APPLICATIONS_CLOSED = true;

const state = { specialties: [], error: null };

const t = (key, vars = {}) => {
  const text = (STRINGS[lang] && STRINGS[lang][key]) || (STRINGS.ar[key] || key);
  return String(text).replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? vars[name] : whole));
};

const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const specialtyLabel = (row) => (lang === 'ar' ? (row.name_ar || row.name_en) : (row.name_en || row.name_ar)) || '';

const portalUrl = (specialtyId) => `./portal.html${specialtyId ? `?specialty=${encodeURIComponent(specialtyId)}` : ''}`;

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
    <p class="foot">${esc(t('door.privacy'))}</p>
  </div>`;
  const button = app.querySelector('[data-lang]');
  if (button) button.addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem(LANG_KEY, lang); } catch (error) { /* private mode */ }
    render();
  });
}

function renderDoor() {
  const options = state.specialties
    .map((row) => `<option value="${esc(row.id)}">${esc(specialtyLabel(row))}</option>`)
    .join('');
  shell(`
    <p class="eyebrow">${esc(t('door.eyebrow'))}</p>
    <h1>${esc(t('door.title'))}</h1>
    <p class="lede">${esc(t('door.lede'))}</p>
    <div class="card">
      <ol class="steps">
        <li>${esc(t('door.step1'))}</li>
        <li>${esc(t('door.step2'))}</li>
        <li>${esc(t('door.step3'))}</li>
      </ol>
      <div class="field">
        <label for="specialty">${esc(t('door.specialty'))}</label>
        <select id="specialty" name="specialty">
          <option value="">${esc(t('door.specialtyPlaceholder'))}</option>
          ${options}
        </select>
        <p class="hint">${esc(t('door.specialtyHint'))}</p>
      </div>
      ${state.error ? `<div class="note note--error">${esc(t('door.error'))}</div>` : ''}
      <a class="btn" id="door-go" href="${esc(portalUrl(''))}" style="display:flex;align-items:center;justify-content:center;text-decoration:none">${esc(t('door.submit'))}</a>
      <p class="hint" style="margin-top:14px">${esc(t('door.haveAccount'))} <a href="${esc(portalUrl(''))}">${esc(t('door.signIn'))}</a></p>
    </div>
  `);
  const select = app.querySelector('#specialty');
  const go = app.querySelector('#door-go');
  if (select && go) {
    select.addEventListener('change', () => { go.href = portalUrl(select.value); });
  }
}

function renderClosed() {
  shell(`
    <p class="eyebrow">${esc(t('closed.eyebrow'))}</p>
    <h1>${esc(t('closed.title'))}</h1>
    <div class="card">
      <p class="lede" style="margin:0">${esc(t('closed.body'))}</p>
      <p class="hint" style="margin-top:18px">${esc(t('closed.haveAccount'))} <a href="${esc(portalUrl(''))}">${esc(t('closed.signIn'))}</a></p>
    </div>
  `);
}

function render() {
  if (APPLICATIONS_CLOSED) { renderClosed(); return; }
  renderDoor();
}

/* ------------------------------------------------------------------ actions */

async function loadSpecialties() {
  if (demo) {
    state.specialties = [
      { id: 'demo-orthopedics', slug: 'orthopedics', name_ar: 'جراحة العظام', name_en: 'Orthopedics' },
      { id: 'demo-cardiology', slug: 'cardiology', name_ar: 'القلب والأوعية', name_en: 'Cardiology' },
      { id: 'demo-obgyn', slug: 'obgyn', name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' }
    ];
    return;
  }
  const { data, error } = await supabase
    .from('specialties')
    .select('id,slug,name_ar,name_en')
    .eq('is_active', true)
    .order('name_en');
  if (error) {
    state.error = true;
    state.specialties = [];
    return;
  }
  state.specialties = data || [];
}

async function boot() {
  if (!demo && !supabase) {
    app.innerHTML = `<div class="boot">${esc(t('door.error'))}</div>`;
    return;
  }
  await loadSpecialties();
  render();
}

boot();
