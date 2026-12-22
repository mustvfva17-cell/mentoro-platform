import './mentors.css';
import { createClient } from '@supabase/supabase-js';

/* The public doctors page.
   It reads one thing: mentor_profiles rows that are approved and public. RLS decides what a
   signed-out visitor may see, so this page needs no session and no key of its own. A doctor
   with no photo, no title or no availability line simply renders without that line; nothing
   is filled in on their behalf. */

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const LANG_KEY = 'mentoro.portal.lang';

const STRINGS = {
  ar: {
    'nav.lang': 'English',
    'page.eyebrow': 'أطباء mentoro',
    'page.title': 'الأطباء الذين نعمل معهم',
    'page.lede': 'نعمل مع أطباء في تخصصات مختلفة على تدريب الطلاب والأطباء الجدد داخل العيادات والعمليات.',
    'page.avail': 'التوفر:',
    'page.countZero': 'لا أطباء منشورون بعد',
    'page.countOne': 'طبيب واحد منشور',
    'page.countTwo': 'طبيبان منشوران',
    'page.countFew': '{n} أطباء منشورون',
    'page.countMany': '{n} طبيبًا منشورًا',
    'empty.title': 'لم يُنشر أي طبيب بعد',
    'empty.hint': 'نضيف كل طبيب هنا بعد اعتماد ملفه.',
    'empty.action': 'صفحة mentoro',
    'error.title': 'تعذّر تحميل قائمة الأطباء',
    'error.hint': 'قد تكون المشكلة في الاتصال. أعد المحاولة بعد لحظات.',
    'error.retry': 'حاول مرة أخرى',
    'foot.home': 'صفحة mentoro',
    'foot.note': 'mentoro · إرشاد سريري في مصر'
  },
  en: {
    'nav.lang': 'العربية',
    'page.eyebrow': 'mentoro doctors',
    'page.title': 'The doctors we work with',
    'page.lede': 'We work with doctors across specialties to train students and new graduates inside clinics and operating rooms.',
    'page.avail': 'Availability:',
    'page.countZero': 'No doctors listed yet',
    'page.countOne': '1 doctor listed',
    'page.countTwo': '2 doctors listed',
    'page.countFew': '{n} doctors listed',
    'page.countMany': '{n} doctors listed',
    'empty.title': 'No doctors listed yet',
    'empty.hint': 'Each doctor appears here once their profile is approved.',
    'empty.action': 'The mentoro page',
    'error.title': 'The doctors list could not load',
    'error.hint': 'This is usually the connection. Try again in a moment.',
    'error.retry': 'Try again',
    'foot.home': 'The mentoro page',
    'foot.note': 'mentoro · clinical mentorship in Egypt'
  }
};

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const num = (value) => new Intl.NumberFormat('en-US').format(Number(value) || 0);

let lang = 'ar';
try {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved === 'ar' || saved === 'en') lang = saved;
} catch (error) { /* a blocked storage keeps the Arabic default */ }

function t(key, vars) {
  const table = STRINGS[lang] || STRINGS.ar;
  const raw = table[key] != null ? table[key] : (STRINGS.ar[key] != null ? STRINGS.ar[key] : key);
  return String(raw).replace(/\{(\w+)\}/g, (match, name) => (vars && vars[name] != null ? vars[name] : match));
}

function setLang(next) {
  lang = next === 'en' ? 'en' : 'ar';
  try { localStorage.setItem(LANG_KEY, lang); } catch (error) { /* nothing to save */ }
  render();
}

/* --------------------------------------------------------------- data */

let doctors = null;
let loadError = null;

// The doctor's specialty is embedded through the foreign key on the profile. It has to be named:
// since mentor_capacity (2026-12-08) there are two relationships between mentor_profiles and
// specialties, and a bare `specialties(...)` embed fails with PGRST201 instead of returning rows.
const SPECIALTY = 'specialties!mentor_profiles_specialty_id_fkey(slug,name_ar,name_en)';

async function loadDoctors() {
  loadError = null;
  if (!supabase) {
    doctors = [];
    loadError = t('error.title');
    return;
  }
  const { data, error } = await supabase
    .from('mentor_profiles')
    .select(`profile_id,display_name,display_name_ar,professional_title,institution,institution_ar,bio,photo_path,availability_note,${SPECIALTY}`)
    .eq('is_public', true)
    .eq('profile_status', 'APPROVED')
    .order('display_name');
  if (error) {
    doctors = null;
    loadError = t('error.title');
    return;
  }
  doctors = Array.isArray(data) ? data : [];
}

/* ------------------------------------------------------------- markup */

function photoUrl(path) {
  if (!path || !supabaseUrl) return '';
  return `${supabaseUrl}/storage/v1/object/public/mentor-photos/${String(path).replace(/^\/+/, '')}`;
}

function initials(name) {
  const words = String(name || '')
    .replace(/^(د\.|dr\.?)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '؟';
  // One letter for an Arabic name: two Arabic initials read as a word, not a monogram.
  if (/[\u0600-\u06FF]/.test(words[0])) return words[0][0];
  return (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase();
}

// The page is Arabic first; the English spelling of the same name stays visible underneath
// so a visitor who knows the doctor in either language recognises them.
function primaryName(doc) {
  return lang === 'ar'
    ? (doc.display_name_ar || doc.display_name || '')
    : (doc.display_name || doc.display_name_ar || '');
}
function secondaryName(doc) {
  const primary = primaryName(doc);
  const other = lang === 'ar' ? doc.display_name : doc.display_name_ar;
  return other && other !== primary ? other : '';
}
function institutionOf(doc) {
  return lang === 'ar'
    ? (doc.institution_ar || doc.institution || '')
    : (doc.institution || doc.institution_ar || '');
}
function specialtyOf(doc) {
  const row = doc.specialties || {};
  return lang === 'ar' ? (row.name_ar || row.name_en || '') : (row.name_en || row.name_ar || '');
}

// The approved bios name the specialty inside the title line ("مدرس الجراحة العامة"), so the
// chip would print the same words a second time. It stays for a doctor whose title does not
// name the specialty, and it is dropped when it would only repeat the line above it.
function specialtyAlreadyInTitle(title, specialty) {
  const core = String(specialty || '').replace(/^(طب|أمراض|جراحة)\s+/, '').trim();
  return Boolean(core) && String(title || '').includes(core);
}

function card(doc) {
  const name = primaryName(doc);
  const alt = secondaryName(doc);
  const title = doc.professional_title || '';
  const institution = institutionOf(doc);
  const specialty = specialtyOf(doc);
  const availability = doc.availability_note || '';
  const bio = doc.bio || '';
  const photo = photoUrl(doc.photo_path);
  return `<article class="doc">
      <div class="doc-photo" ${photo ? '' : 'aria-hidden="true"'}>${
        photo
          ? `<img src="${esc(photo)}" alt="${esc(name)}" loading="lazy" decoding="async" data-photo>`
          : `<span>${esc(initials(name))}</span>`
      }</div>
      <div class="doc-body">
        <h2 class="doc-name">${esc(name)}</h2>
        ${alt ? `<p class="doc-name-alt">${esc(alt)}</p>` : ''}
        ${title ? `<p class="doc-title">${esc(title)}</p>` : ''}
        ${institution ? `<p class="doc-inst">${esc(institution)}</p>` : ''}
        ${specialty && !specialtyAlreadyInTitle(title, specialty) ? `<div class="doc-meta"><span class="chip">${esc(specialty)}</span></div>` : ''}
        ${availability ? `<p class="doc-avail"><b>${esc(t('page.avail'))}</b> ${esc(availability)}</p>` : ''}
        ${bio ? `<p class="doc-bio">${esc(bio)}</p>` : ''}
      </div>
    </article>`;
}

function emptyState() {
  return `<div class="empty">
      <b>${esc(t('empty.title'))}</b>
      <p>${esc(t('empty.hint'))}</p>
      <div class="empty-action"><a class="btn" href="/">${esc(t('empty.action'))}</a></div>
    </div>`;
}

function errorState() {
  return `<div class="empty">
      <b>${esc(t('error.title'))}</b>
      <p>${esc(t('error.hint'))}</p>
      <div class="empty-action"><button class="btn" type="button" data-retry>${esc(t('error.retry'))}</button></div>
    </div>`;
}

// Arabic counts are not "number + noun": 1, 2, 3-10 and 11+ each take a different form.
function countLine(n) {
  if (n === 0) return t('page.countZero');
  if (n === 1) return t('page.countOne');
  if (n === 2) return t('page.countTwo');
  if (n <= 10) return t('page.countFew', { n: num(n) });
  return t('page.countMany', { n: num(n) });
}

function body() {
  if (loadError) return errorState();
  if (!doctors) return '';
  if (!doctors.length) return emptyState();
  return `<p class="count">${esc(countLine(doctors.length))}</p>
    <div class="doctors">${doctors.map(card).join('')}</div>`;
}

function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = `${t('page.title')} — mentoro`;
  app.innerHTML = `
    <header class="topbar">
      <div class="topbar-in">
        <a class="brand" href="/" aria-label="mentoro"><img src="/mentoro_lockup.png" alt="mentoro"></a>
        <button class="lang-btn" type="button" data-lang>${esc(t('nav.lang'))}</button>
      </div>
    </header>
    <main>
      <p class="eyebrow">${esc(t('page.eyebrow'))}</p>
      <h1 class="page">${esc(t('page.title'))}</h1>
      <p class="lede">${esc(t('page.lede'))}</p>
      ${body()}
    </main>
    <footer class="foot">
      <span>${esc(t('foot.note'))}</span>
      <a href="/">${esc(t('foot.home'))}</a>
    </footer>`;

  document.querySelector('[data-lang]')?.addEventListener('click', () => setLang(lang === 'ar' ? 'en' : 'ar'));
  document.querySelector('[data-retry]')?.addEventListener('click', async () => {
    doctors = null;
    render();
    await loadDoctors();
    render();
  });
  // A missing photo object (deleted, or never uploaded) falls back to the initials rather
  // than a broken image.
  document.querySelectorAll('[data-photo]').forEach((img) => {
    img.addEventListener('error', () => {
      const holder = img.closest('.doc-photo');
      if (!holder) return;
      const name = img.getAttribute('alt') || '';
      holder.setAttribute('aria-hidden', 'true');
      holder.innerHTML = `<span>${esc(initials(name))}</span>`;
    });
  });
}

render();
loadDoctors().then(render);
