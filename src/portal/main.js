import './portal.css';
import { createClient } from '@supabase/supabase-js';

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);
const demo = import.meta.env.DEV && params.has('demo');

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
// Latin digits: Egyptian medical users read 68 and 5.5 clearly, while Arabic-Indic
// five and zero are visually indistinguishable at 11px.
const arabicNumber = (value) => new Intl.NumberFormat('en-US').format(Number(value) || 0);
const relativeTime = (iso) => {
  if (!iso) return '';
  const diff = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'الآن';
  if (diff < 3600) return `من ${arabicNumber(Math.round(diff / 60))} دقيقة`;
  if (diff < 86400) return `من ${arabicNumber(Math.round(diff / 3600))} ساعة`;
  return `من ${arabicNumber(Math.round(diff / 86400))} يوم`;
};
const initial = (name = '') => {
  const trimmed = String(name).trim();
  const withoutArticle = trimmed.replace(/^ال/, '');
  return (withoutArticle[0] || trimmed[0] || 'م');
};

const state = {
  user: null,
  profile: null,
  isAdmin: false,
  specialties: [],
  access: [],
  trainings: [],
  queue: [],
  adminTab: 'queue',
  notice: null
};

function notice(text, kind = 'info') {
  state.notice = text ? { text, kind } : null;
}
function noticeMarkup() {
  if (!state.notice) return '';
  return `<p class="notice notice--${state.notice.kind}">${esc(state.notice.text)}</p>`;
}

function shell(body, { tabbar = null } = {}) {
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="topbar-in">
          <a class="brand" href="./portal.html" aria-label="mentoro"><img src="/mentoro_lockup.png" alt="mentoro"></a>
          <div class="topbar-right">${state.user ? `<span class="avatar">${esc(initial(state.profile?.full_name || state.user.email))}</span>` : ''}</div>
        </div>
      </header>
      <main>${body}</main>
      ${tabbar || ''}
    </div>`;
}

/* ------------------------------------------------------------------ sign-up */

function renderSignup(mode = 'signup') {
  const isSignup = mode === 'signup';
  shell(`
    <div class="auth-head">
      <p class="eyebrow">إرشاد سريري في مصر</p>
      <h1>${isSignup ? 'ابدأ تدريبك' : 'أهلاً بيك تاني'}</h1>
      <p>${isSignup
        ? 'سجّل بياناتك، وطلبك بيروح لد. مصطفى للموافقة، وبعدها اللوجبوك بتاع تخصصك بيفتح ليك.'
        : 'سجّل دخولك تكمل من المكان اللي وقفت فيه.'}</p>
    </div>

    <div class="auth-body">
      <form class="form" id="auth-form">
        ${isSignup ? `
        <div class="field">
          <label for="full-name">الاسم بالكامل</label>
          <input id="full-name" name="fullName" type="text" autocomplete="name" required placeholder="الاسم زي ما هو في الكلية">
        </div>` : ''}
        <div class="field">
          <label for="email">البريد الإلكتروني</label>
          <input id="email" name="email" type="email" dir="ltr" autocomplete="email" required placeholder="name@gmail.com">
        </div>
        ${isSignup ? `
        <div class="field">
          <label for="phone">رقم الموبايل (واتساب)</label>
          <input id="phone" name="phone" type="tel" dir="ltr" autocomplete="tel" placeholder="01xxxxxxxxx">
          <span class="hint">هنستخدمه في التنبيهات بس.</span>
        </div>` : ''}
        <div class="field">
          <label for="password">كلمة السر</label>
          <input id="password" name="password" type="password" dir="ltr" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required minlength="8" placeholder="8 حروف على الأقل">
        </div>
        ${isSignup ? `
        <div class="field">
          <label for="university">الجامعة والكلية</label>
          <input id="university" name="university" type="text" required placeholder="طب المنصورة">
        </div>
        <div class="field">
          <label for="year">السنة الدراسية</label>
          <select id="year" name="year">
            <option value="4">سنة رابعة</option>
            <option value="5" selected>سنة خامسة</option>
            <option value="6">سنة سادسة</option>
            <option value="7">امتياز</option>
          </select>
        </div>
        <div class="field">
          <label for="specialty">التخصص اللي عايز تبدأ بيه</label>
          <select id="specialty" name="specialty" required>
            <option value="">اختار التخصص</option>
            ${state.specialties.map((item) => `<option value="${esc(item.id)}">${esc(item.name_ar || item.name_en)}</option>`).join('')}
          </select>
          <span class="hint">تقدر تطلب تخصص تاني بعدين من غير حساب جديد.</span>
        </div>
        <label class="check">
          <input type="checkbox" required checked>
          <span>أوافق على إن مفيش أي بيانات مرضى تتكتب في اللوجبوك — من غير أسماء أو أرقام ملفات أو صور توضّح هوية المريض.</span>
        </label>` : ''}
        <button class="btn btn-primary btn-block" type="submit">${isSignup ? 'ابعت الطلب' : 'دخول'}</button>
        <p class="form-note">${isSignup ? 'هيوصلك إيميل أول ما يتم قبولك.' : ''}</p>
      </form>
      ${noticeMarkup()}
    </div>

    <p class="auth-foot">${isSignup
      ? 'عندك حساب؟ <button type="button" id="to-login">سجّل دخول</button>'
      : 'محتاج حساب؟ <button type="button" id="to-signup">أنشئ حساب متدرب</button>'}</p>
  `);

  document.querySelector('#to-login')?.addEventListener('click', () => renderSignup('login'));
  document.querySelector('#to-signup')?.addEventListener('click', () => renderSignup('signup'));
  document.querySelector('#auth-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    isSignup ? handleSignup(event.target) : handleLogin(event.target);
  });
}

async function handleSignup(form) {
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const fullName = String(data.get('fullName') || '').trim();
  const email = String(data.get('email') || '').trim();
  const password = String(data.get('password') || '');
  const specialtyId = String(data.get('specialty') || '');
  button.disabled = true;
  notice(null);
  try {
    if (demo) { notice('الطلب اتسجل (وضع معاينة محلي).', 'ok'); renderSignup(); return; }
    if (!supabase) throw new Error('إعدادات الاتصال مش موجودة على السيرفر.');
    const { data: created, error } = await supabase.auth.signUp({
      email, password, options: { data: { full_name: fullName } }
    });
    if (error) throw error;
    if (!created.session) {
      notice('بعتنالك إيميل تأكيد. افتحه وبعدها سجّل دخولك.', 'ok');
      renderSignup('login');
      return;
    }
    await supabase.rpc('provision_current_trainee', { p_full_name: fullName });
    await supabase.from('trainee_profiles').upsert({
      profile_id: created.user.id,
      university_name: String(data.get('university') || '').trim(),
      year_of_study: Number(data.get('year') || 0) || null
    });
    if (specialtyId) await supabase.rpc('request_specialty_access', { p_specialty_id: specialtyId, p_note: null });
    notice('طلبك وصل. أول ما د. مصطفى يوافق، اللوجبوك بتاع تخصصك يفتح ليك هنا.', 'ok');
    await boot();
  } catch (error) {
    notice(error.message || 'حصلت مشكلة، جرّب تاني.', 'error');
  } finally {
    button.disabled = false;
  }
}

async function handleLogin(form) {
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  button.disabled = true;
  notice(null);
  try {
    if (demo) { await boot(); return; }
    if (!supabase) throw new Error('إعدادات الاتصال مش موجودة على السيرفر.');
    const { error } = await supabase.auth.signInWithPassword({
      email: String(data.get('email') || '').trim(),
      password: String(data.get('password') || '')
    });
    if (error) throw error;
    await boot();
  } catch (error) {
    notice(error.message || 'البريد أو كلمة السر مش مظبوطين.', 'error');
  } finally {
    button.disabled = false;
  }
}

/* --------------------------------------------------------------- trainee home */

function tabbar(active) {
  const first = state.isAdmin
    ? { key: 'admin', label: 'الإدارة', icon: '▦' }
    : { key: 'home', label: 'الرئيسية', icon: '◉' };
  const items = [first,
    { key: 'logbooks', label: 'اللوجبوك', icon: '▤' },
    { key: 'specialties', label: 'التخصصات', icon: '◈' }];
  return `<nav class="tabbar">
    ${items.map((item) => `<a class="${active === item.key ? 'is-active' : ''}" href="#${item.key}"><span class="ic">${item.icon}</span>${item.label}</a>`).join('')}
    <button type="button" id="sign-out"><span class="ic">☰</span>حسابي</button>
  </nav>`;
}

function accessFor(specialtyId) {
  return state.access.find((item) => item.specialty_id === specialtyId) || null;
}

function trainingFor(specialtyId) {
  return state.trainings.find((item) => item.specialty_id === specialtyId && ['CONFIRMED', 'ACTIVE'].includes(item.status)) || null;
}

function instanceOf(training) {
  const relation = training?.logbook_instances;
  return Array.isArray(relation) ? relation[0] : relation;
}

function htmlPathOf(training) {
  const versionRelation = instanceOf(training)?.logbook_template_versions;
  const version = Array.isArray(versionRelation) ? versionRelation[0] : versionRelation;
  return version?.template_definition?.html_path || '';
}

async function renderHome() {
  const openTrainings = state.trainings.filter((item) => ['CONFIRMED', 'ACTIVE'].includes(item.status));
  const pending = state.access.filter((item) => item.status === 'REQUESTED');
  const lead = openTrainings[0] || null;
  const summaries = {};
  if (!demo) {
    await Promise.all(openTrainings.map(async (training) => {
      const instance = instanceOf(training);
      if (!instance) return;
      const { data } = await supabase.rpc('get_my_logbook_summary', { p_instance_id: instance.id });
      if (data) summaries[instance.id] = data;
    }));
  }

  const leadSpecialty = lead ? (lead.specialties || {}) : null;
  const leadSummary = lead ? summaries[instanceOf(lead)?.id] || { roadmap_done: 0, sessions: 0, cases: 0, procedures: 0 } : null;
  const leadPercent = leadSummary ? Math.min(100, Math.round(((leadSummary.roadmap_done || 0) / 68) * 100)) : 0;

  shell(`
    <p class="eyebrow">لوحتك التدريبية</p>
    <h1 class="page">أهلاً يا ${esc((state.profile?.full_name || '').split(' ')[0] || 'دكتور')}</h1>
    <p class="lede">${openTrainings.length
      ? `عندك ${arabicNumber(openTrainings.length)} لوحة مفتوحة${pending.length ? `، و${arabicNumber(pending.length)} طلب لسه مستني الموافقة` : ''}.`
      : (pending.length ? 'طلبك وصل ومستني موافقة د. مصطفى.' : 'لسه مفيش لوحة مفتوحة — اختار تخصص من تحت واطلب وصول.')}</p>

    ${lead ? `
    <section class="card card--lead" style="margin-top:18px">
      <div class="row">
        <span class="chip chip--ok"><i class="dot"></i>معتمد</span>
        <span class="sub">${esc(relativeTime(leadSummary.updated_at || lead.starts_at))}</span>
      </div>
      <h2 style="margin-top:12px">لوحة ${esc(leadSpecialty?.name_ar || leadSpecialty?.name_en || 'التخصص')}</h2>
      <p class="sub">${lead.kind === 'DIRECT' ? 'تدريب فردي · متابعة د. مصطفى' : 'تدريب مع مرشد'}</p>
      <div class="progress">
        <div class="track"><i style="width:${leadPercent}%"></i></div>
        <div class="meter-meta">
          <span>${arabicNumber(leadSummary.roadmap_done || 0)} بند في خطة المنهج · ${arabicNumber(leadSummary.sessions || 0)} تسجيل</span>
          <b>${arabicNumber(leadPercent)}٪</b>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="button" data-open="${esc(instanceOf(lead)?.id || '')}">افتح اللوجبوك</button>
      </div>
    </section>` : ''}

    <div class="section-head"><h2>التخصصات</h2><span>${arabicNumber(state.specialties.length)} متاحة</span></div>
    <div class="list">
      ${state.specialties.map((specialty) => {
        const training = trainingFor(specialty.id);
        const access = accessFor(specialty.id);
        const name = specialty.name_ar || specialty.name_en;
        if (training) {
          return `<div class="list-row">
            <div class="mark">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>مفتوحة · ${esc(arabicNumber(state.trainings.filter((t) => t.specialty_id === specialty.id).length))} تدريب</span></div>
            <span class="chip chip--ok">مفتوح</span>
          </div>`;
        }
        if (access?.status === 'REQUESTED') {
          return `<div class="list-row">
            <div class="mark">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>طلبك عند د. مصطفى</span></div>
            <span class="chip chip--red">قيد المراجعة</span>
          </div>`;
        }
        return `<div class="list-row">
          <div class="mark mark--locked">${esc(initial(name))}</div>
          <div class="body"><b>${esc(name)}</b><span>محتاج موافقة عشان تفتح</span></div>
          <button class="btn btn-ghost btn-sm" type="button" data-request="${esc(specialty.id)}">اطلب وصول</button>
        </div>`;
      }).join('')}
    </div>
    ${noticeMarkup()}
    <p class="caption">${esc(state.profile?.university_name ? `${state.profile.university_name} · سنة ${arabicNumber(state.profile.year_of_study || '')}` : '')}</p>
  `, { tabbar: tabbar('home') });

  bindCommon();
  document.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', () => openLogbook(button.dataset.open));
  });
  document.querySelectorAll('[data-request]').forEach((button) => {
    button.addEventListener('click', () => requestAccess(button.dataset.request, button));
  });
}

async function requestAccess(specialtyId, button) {
  button.disabled = true;
  try {
    if (demo) { notice('الطلب اتبعت (وضع معاينة).', 'ok'); return renderHome(); }
    const { error } = await supabase.rpc('request_specialty_access', { p_specialty_id: specialtyId, p_note: null });
    if (error) throw error;
    notice('طلبك اتبعت لد. مصطفى. أول ما يوافق، اللوجبوك يفتح هنا.', 'ok');
    await loadTraineeData();
    await renderHome();
  } catch (error) {
    notice(error.message || 'مش قادر أبعت الطلب دلوقتي.', 'error');
    await renderHome();
  } finally {
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------- logbook */

const openWindows = new Map();
const syncState = new Map();

function openLogbook(instanceId) {
  if (!instanceId) return;
  const training = state.trainings.find((item) => instanceOf(item)?.id === instanceId);
  const path = htmlPathOf(training);
  if (!path) { notice('اللوجبوك ده لسه مش مربوط بتشغيل.', 'error'); renderHome(); return; }
  const existing = openWindows.get(instanceId);
  if (existing && !existing.closed) { existing.focus(); return; }
  const child = window.open(`${path}?instance=${instanceId}`, '_blank');
  if (!child) { notice('المتصفح منع فتح النافذة. اسمح بالنوافذ المنبثقة وجرّب تاني.', 'error'); renderHome(); return; }
  openWindows.set(instanceId, child);
  syncState.set(instanceId, { revision: null, loaded: false, saving: false, state: null, timer: null });
}

function postToChild(instanceId, payload) {
  const child = openWindows.get(instanceId);
  if (child && !child.closed) child.postMessage({ ...payload, instanceId }, window.location.origin);
}

async function loadStateIntoChild(instanceId) {
  const sync = syncState.get(instanceId);
  if (!sync) return;
  try {
    const { data, error } = await supabase.rpc('get_my_logbook_html_state', { p_instance_id: instanceId });
    if (error) throw error;
    sync.revision = Number(data?.revision ?? 0);
    sync.loaded = true;
    postToChild(instanceId, {
      type: 'MENTORO_LOGBOOK_LOAD_STATE',
      state: data?.state && typeof data.state === 'object' ? data.state : null,
      revision: sync.revision,
      hasCloudState: sync.revision > 0,
      readOnly: false
    });
    const { data: reviews } = await supabase.rpc('get_my_logbook_html_item_reviews', { p_instance_id: instanceId });
    postToChild(instanceId, { type: 'MENTORO_LOGBOOK_LOAD_REVIEWS', reviews: Array.isArray(reviews) ? reviews : [], error: null });
  } catch (error) {
    postToChild(instanceId, { type: 'MENTORO_LOGBOOK_LOAD_ERROR', error: error?.message || 'مش قادر أحمّل اللوجبوك.' });
  }
}

async function flushState(instanceId) {
  const sync = syncState.get(instanceId);
  if (!sync || sync.saving || !sync.loaded || !sync.state || !Number.isInteger(sync.revision)) return;
  sync.saving = true;
  const toSave = sync.state;
  try {
    const { data, error } = await supabase.rpc('save_my_logbook_html_state', {
      p_instance_id: instanceId, p_state: toSave, p_expected_revision: sync.revision
    });
    if (error) throw error;
    sync.revision = Number(data);
    postToChild(instanceId, { type: 'MENTORO_LOGBOOK_SAVE_RESULT', ok: true, revision: sync.revision });
    if (sync.state !== toSave) { clearTimeout(sync.timer); sync.timer = setTimeout(() => flushState(instanceId), 250); }
  } catch (error) {
    postToChild(instanceId, {
      type: 'MENTORO_LOGBOOK_SAVE_RESULT', ok: false,
      error: String(error?.message || '').includes('LOGBOOK_STATE_CONFLICT')
        ? 'اللوجبوك اتغيّر في تاب تاني. اقفل التاب وافتحه من جديد.'
        : (error?.message || 'الحفظ فشل.')
    });
  } finally {
    sync.saving = false;
  }
}

window.addEventListener('message', async (event) => {
  if (event.origin !== window.location.origin || !event.data || typeof event.data !== 'object') return;
  const { type, instanceId } = event.data;
  if (!/^[0-9a-f-]{36}$/i.test(instanceId || '')) return;
  const child = openWindows.get(instanceId);
  if (!child || child.closed || event.source !== child) return;
  if (type === 'MENTORO_LOGBOOK_READY') { await loadStateIntoChild(instanceId); return; }
  if (type === 'MENTORO_LOGBOOK_STATE_CHANGED' && event.data.state && typeof event.data.state === 'object') {
    const sync = syncState.get(instanceId);
    if (!sync || !sync.loaded) return;
    sync.state = event.data.state;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(() => flushState(instanceId), event.data.flushNow === true ? 0 : 700);
  }
});

/* --------------------------------------------------------------------- admin */

async function renderAdmin() {
  const queue = state.queue.filter((item) => item.status === 'REQUESTED');
  const approved = state.queue.filter((item) => item.status === 'APPROVED');
  const list = state.adminTab === 'queue' ? queue : approved;

  shell(`
    <p class="eyebrow">لوحة الإدارة</p>
    <h1 class="page">الطلبات</h1>
    <p class="lede">كل واحد هنا مستني قرارك. الموافقة بتفتح لوجبوك التخصص على طول.</p>

    <div class="tabs">
      <button class="tab ${state.adminTab === 'queue' ? 'is-active' : ''}" type="button" data-tab="queue">الطلبات · ${arabicNumber(queue.length)}</button>
      <button class="tab ${state.adminTab === 'approved' ? 'is-active' : ''}" type="button" data-tab="approved">المتدربون · ${arabicNumber(approved.length)}</button>
    </div>

    ${list.length ? list.map((item) => state.adminTab === 'queue' ? requestCard(item) : traineeCard(item)).join('')
      : `<div class="empty">${state.adminTab === 'queue' ? 'مفيش طلبات جديدة دلوقتي.' : 'لسه مفيش متدربين معتمدين.'}</div>`}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin') });

  bindCommon();
  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', async () => {
      state.adminTab = button.dataset.tab;
      await renderAdmin();
    });
  });
  document.querySelectorAll('[data-decide]').forEach((button) => {
    button.addEventListener('click', () => decide(button.dataset.decide, button.dataset.decision, button));
  });
  document.querySelectorAll('[data-revoke]').forEach((button) => {
    button.addEventListener('click', () => revoke(button.dataset.revoke, button));
  });
  document.querySelectorAll('[data-id-card]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = document.querySelector(`#id-card-${button.dataset.idCard}`);
      if (!panel) return;
      const open = panel.hasAttribute('hidden');
      panel.toggleAttribute('hidden', !open);
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'اقفل بطاقة الجامعة' : 'راجع بطاقة الجامعة';
    });
  });
  if (demo && params.get('open')) document.querySelector('[data-id-card]')?.click();
}

const DOCUMENT_LABELS = {
  UNIVERSITY_ID: 'بطاقة جامعية',
  STUDENT_CARD: 'كارنيه الكلية',
  TRANSCRIPT: 'بيان درجات',
  ENROLLMENT_PROOF: 'إثبات قيد',
  NATIONAL_ID: 'بطاقة رقم قومي',
  OTHER: 'مستند آخر'
};
const DOC_STATUS_LABELS = {
  PENDING: 'قيد المراجعة',
  APPROVED: 'مقبول',
  REJECTED: 'مرفوض'
};

function requestCard(item) {
  const specialty = item.specialties || {};
  const profile = item.profiles || {};
  const trainee = item.trainee_profiles || {};
  const name = profile.full_name || profile.email || 'متدرب';
  return `<article class="card">
    <div class="req-top">
      <span class="avatar avatar--soft">${esc(initial(name))}</span>
      <div class="who">
        <b>${esc(name)}</b>
        <span>${esc([trainee.university_name, trainee.year_of_study ? `سنة ${arabicNumber(trainee.year_of_study)}` : ''].filter(Boolean).join(' · ') || 'بيانات الجامعة مش مكتملة')}</span>
      </div>
      <span class="chip chip--soft">${esc(relativeTime(item.requested_at))}</span>
    </div>
    <div class="req-meta">
      <span class="chip chip--red">${esc(specialty.name_ar || specialty.name_en || 'تخصص')}</span>
      ${profile.email ? `<span class="chip chip--soft" dir="ltr">${esc(profile.email)}</span>` : ''}
    </div>
    ${item.request_note ? `<p class="sub">${esc(item.request_note)}</p>` : ''}
    <div class="req-actions">
      <button class="btn btn-primary btn-sm" type="button" data-decide="${esc(item.id)}" data-decision="APPROVE">موافقة وفتح اللوجبوك</button>
      <button class="btn btn-ghost btn-sm" type="button" data-decide="${esc(item.id)}" data-decision="REJECT">رفض</button>
    </div>
    <button class="link-quiet" type="button" data-id-card="${esc(item.id)}" aria-expanded="false">راجع بطاقة الجامعة</button>
    <div class="id-card" id="id-card-${esc(item.id)}" hidden>
      <dl>
        <div><dt>الجامعة</dt><dd>${esc(trainee.university_name || 'مش مذكورة')}</dd></div>
        <div><dt>الكلية</dt><dd>${esc(trainee.faculty_name || 'مش مذكورة')}</dd></div>
        <div><dt>السنة</dt><dd>${esc(trainee.year_of_study ? `سنة ${arabicNumber(trainee.year_of_study)}` : 'مش مذكورة')}</dd></div>
        <div><dt>البريد</dt><dd dir="ltr">${esc(profile.email || '—')}</dd></div>
      </dl>
      ${(item.documents || []).length
        ? `<ul class="doc-list">${item.documents.map((doc) => `<li><span>${esc(DOCUMENT_LABELS[doc.document_type] || 'مستند')}</span><span class="chip chip--${doc.status === 'APPROVED' ? 'ok' : doc.status === 'REJECTED' ? 'red' : 'soft'}">${esc(DOC_STATUS_LABELS[doc.status] || 'قيد المراجعة')}</span></li>`).join('')}</ul>`
        : '<p class="sub">مفيش مستندات جامعة مرفوعة على الحساب.</p>'}
    </div>
  </article>`;
}

function traineeCard(item) {
  const specialty = item.specialties || {};
  const profile = item.profiles || {};
  const name = profile.full_name || profile.email || 'متدرب';
  return `<div class="list-row">
    <div class="mark">${esc(initial(name))}</div>
    <div class="body"><b>${esc(name)}</b><span>${esc(specialty.name_ar || specialty.name_en || 'تخصص')} · ${esc(relativeTime(item.decided_at))}</span></div>
    <button class="link-quiet" type="button" data-revoke="${esc(item.id)}">إلغاء الوصول</button>
  </div>`;
}

async function decide(accessId, decision, button) {
  button.disabled = true;
  try {
    if (demo) { notice(decision === 'APPROVE' ? 'تمت الموافقة (وضع معاينة).' : 'تم الرفض (وضع معاينة).', 'ok'); return; }
    const { error } = await supabase.rpc('admin_decide_specialty_access', {
      p_access_id: accessId,
      p_decision: decision,
      p_note: null,
      p_request_id: crypto.randomUUID()
    });
    if (error) throw error;
    notice(decision === 'APPROVE' ? 'تمت الموافقة، واللوجبوك فتح للمتدرب.' : 'تم الرفض.', 'ok');
    await loadAdminData();
    await renderAdmin();
  } catch (error) {
    notice(error.message || 'القرار مش نزل، جرّب تاني.', 'error');
    await renderAdmin();
  } finally {
    button.disabled = false;
  }
}

async function revoke(accessId, button) {
  if (!window.confirm('إلغاء وصول المتدرب؟ بياناته هتفضل محفوظة واللوجبوك هيبقى للقراءة فقط.')) return;
  button.disabled = true;
  try {
    if (demo) { notice('تم إلغاء الوصول (وضع معاينة).', 'ok'); return; }
    const { error } = await supabase.rpc('admin_revoke_specialty_access', { p_access_id: accessId, p_reason: null });
    if (error) throw error;
    notice('تم إلغاء الوصول.', 'ok');
    await loadAdminData();
    await renderAdmin();
  } catch (error) {
    notice(error.message || 'مش قادر ألغي الوصول دلوقتي.', 'error');
    await renderAdmin();
  } finally {
    button.disabled = false;
  }
}

/* ---------------------------------------------------------------------- boot */

function bindCommon() {
  document.querySelector('#sign-out')?.addEventListener('click', async () => {
    if (demo) { renderSignup(); return; }
    await supabase.auth.signOut();
    state.user = null;
    renderSignup();
  });
}

async function loadSpecialties() {
  if (demo) {
    state.specialties = [
      { id: 'demo-gs', name_ar: 'الجراحة العامة', name_en: 'General Surgery' },
      { id: 'demo-cardio', name_ar: 'القلب والأوعية', name_en: 'Cardiology' },
      { id: 'demo-obgyn', name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' },
      { id: 'demo-radiology', name_ar: 'الأشعة التشخيصية', name_en: 'Radiology' }
    ];
    return;
  }
  const { data } = await supabase.from('specialties').select('id,slug,name_ar,name_en').eq('is_active', true).order('name_en');
  state.specialties = data || [];
}

async function loadTraineeData() {
  if (demo) {
    state.access = [{ id: 'a1', specialty_id: 'demo-obgyn', status: 'REQUESTED', requested_at: new Date().toISOString() }];
    state.trainings = [{
      id: 't1', status: 'ACTIVE', kind: 'DIRECT', specialty_id: 'demo-gs', starts_at: new Date().toISOString(),
      specialties: { name_ar: 'الجراحة العامة', name_en: 'General Surgery' },
      logbook_instances: { id: '11111111-1111-4111-8111-111111111111', logbook_template_versions: { template_definition: { renderer: 'HTML', html_path: '/logbooks/general-surgery/index.html' } } }
    }];
    return;
  }
  const [accessResult, trainingResult, traineeResult] = await Promise.all([
    supabase.from('trainee_specialty_access').select('id,status,specialty_id,requested_at,decision_note,enrollment_id,specialties(name_ar,name_en)').order('requested_at', { ascending: false }),
    supabase.from('training_enrollments').select('id,status,kind,specialty_id,starts_at,specialties(name_ar,name_en),logbook_instances(id,status,logbook_template_versions(template_definition))').eq('trainee_profile_id', state.user.id).order('created_at', { ascending: false }),
    supabase.from('trainee_profiles').select('university_name,faculty_name,year_of_study').eq('profile_id', state.user.id).maybeSingle()
  ]);
  state.access = accessResult.data || [];
  state.trainings = trainingResult.data || [];
  if (traineeResult.data) state.profile = { ...state.profile, ...traineeResult.data };
}

async function loadAdminData() {
  if (demo) {
    state.queue = [
      { id: 'q1', status: 'REQUESTED', requested_at: new Date(Date.now() - 4 * 3600e3).toISOString(), specialty_id: 'demo-obgyn', specialties: { name_ar: 'النساء والتوليد' }, profiles: { full_name: 'محمد عبد الرحمن', email: 'm@example.com' }, trainee_profiles: { university_name: 'طب المنصورة', faculty_name: 'كلية الطب', year_of_study: 5 }, documents: [{ document_type: 'UNIVERSITY_ID', status: 'APPROVED' }] },
      { id: 'q2', status: 'REQUESTED', requested_at: new Date(Date.now() - 9 * 3600e3).toISOString(), specialty_id: 'demo-cardio', specialties: { name_ar: 'جراحة الأطفال' }, profiles: { full_name: 'سارة إبراهيم', email: 's@example.com' }, trainee_profiles: { university_name: 'طب طنطا', faculty_name: 'كلية الطب', year_of_study: 7 }, documents: [] }
    ];
    return;
  }
  const { data } = await supabase
    .from('trainee_specialty_access')
    .select('id,status,requested_at,decided_at,request_note,specialty_id,trainee_profile_id,specialties(name_ar,name_en),profiles!trainee_specialty_access_trainee_profile_id_fkey(full_name,email)')
    .in('status', ['REQUESTED', 'APPROVED'])
    .order('requested_at', { ascending: true });
  const rows = data || [];
  const ids = [...new Set(rows.map((row) => row.trainee_profile_id).filter(Boolean))];
  let traineeMap = {};
  if (ids.length) {
    const { data: trainees } = await supabase.from('trainee_profiles').select('profile_id,university_name,faculty_name,year_of_study').in('profile_id', ids);
    traineeMap = Object.fromEntries((trainees || []).map((row) => [row.profile_id, row]));
  }
  const { data: documents } = ids.length
    ? await supabase.from('verification_documents').select('trainee_profile_id,document_type,status,review_note,created_at').in('trainee_profile_id', ids).order('created_at', { ascending: false })
    : { data: [] };
  state.queue = rows.map((row) => ({
    ...row,
    trainee_profiles: traineeMap[row.trainee_profile_id] || null,
    documents: (documents || []).filter((doc) => doc.trainee_profile_id === row.trainee_profile_id)
  }));
}

async function boot() {
  await loadSpecialties();
  if (demo) {
    if (params.get('as') === 'signup') return renderSignup();
    state.user = { id: 'demo', email: 'demo@mentoro' };
    state.profile = { full_name: 'مصطفى الوزان', university_name: 'طب المنصورة', year_of_study: 5 };
    state.isAdmin = params.get('as') === 'admin';
    if (state.isAdmin) { await loadAdminData(); return renderAdmin(); }
    await loadTraineeData();
    return renderHome();
  }
  if (!supabase) {
    shell('<div class="empty">إعدادات الاتصال بالسيرفر مش موجودة.</div>');
    return;
  }
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session) return renderSignup();

  state.user = session.session.user;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('id,email,full_name,account_status').eq('id', state.user.id).maybeSingle(),
    supabase.from('profile_roles').select('role').eq('user_id', state.user.id).is('revoked_at', null)
  ]);
  state.profile = profile || { full_name: state.user.email };
  state.isAdmin = (roles || []).some((row) => ['ADMIN', 'SUPER_ADMIN'].includes(row.role));

  if (state.isAdmin) { await loadAdminData(); return renderAdmin(); }
  await loadTraineeData();
  return renderHome();
}

boot();
