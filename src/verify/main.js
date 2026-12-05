import './verify.css';
import { createClient } from '@supabase/supabase-js';
import qrcode from 'qrcode-generator';

/* The verified training record.
   The page reads one stored row and prints it. It never reads the live logbook, so the
   numbers a verifier sees are the numbers that were issued. Counts only: no case title,
   diagnosis, patient detail or note text is in the row, so none can leak here. */

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);
const demo = import.meta.env.DEV && params.has('demo');

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const PUBLIC_ORIGIN = 'https://mentoro-platform.vercel.app';
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const STUDY_YEARS = {
  1: 'السنة الأولى',
  2: 'السنة الثانية',
  3: 'السنة الثالثة',
  4: 'السنة الرابعة',
  5: 'السنة الخامسة',
  6: 'امتياز سنة أولى',
  7: 'امتياز سنة ثانية',
  8: 'خريج'
};

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const num = (value) => new Intl.NumberFormat('en-US').format(Number(value) || 0);
const yearText = (value) => String(Number(value) || '');

function dateParts(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return { year: Number(match[1]), month: MONTHS[Number(match[2]) - 1] || '', day: Number(match[3]) };
}

function codeFromLocation() {
  const fromQuery = String(params.get('code') || '').trim();
  if (fromQuery) return normalizeCode(fromQuery);
  const match = window.location.pathname.match(/\/verify\/([^/]+)\/?$/);
  return match ? normalizeCode(decodeURIComponent(match[1])) : '';
}

function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 13);
}

const origin = demo ? PUBLIC_ORIGIN : window.location.origin;
const verifyUrl = (code) => `${origin}/verify/${code}`;

/* The address breaks only where a reader expects it: after the host and after /verify/. */
function urlLines(url) {
  const bare = String(url || '').replace(/^https?:\/\//, '');
  const slash = bare.indexOf('/');
  if (slash < 0) return esc(bare);
  return `${esc(bare.slice(0, slash))}<wbr>${esc(bare.slice(slash))}`;
}

function qrSvg(url) {
  try {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  } catch (error) {
    return '';
  }
}

/* --------------------------------------------------------------- the sheet */

function metaLine(snapshot) {
  const year = STUDY_YEARS[Number(snapshot.year_of_study)] || '';
  return [snapshot.university, snapshot.faculty, year].filter(Boolean).map(esc).join(' · ');
}

function coverageBlock(snapshot) {
  const done = Number(snapshot.coverage_done) || 0;
  const total = Number(snapshot.coverage_total) || 0;
  const completed = Boolean(snapshot.completed);

  if (!total) {
    return `<section class="coverage">
      <div class="cov-top">
        <div>
          <p class="cov-label">تغطية المقرر</p>
          <p class="cov-fig"><b>${num(done)}</b><span>بندًا مكتملًا</span></p>
        </div>
      </div>
      <p class="cov-note">المقرر المرجعي غير متاح لهذا التخصص</p>
    </section>`;
  }

  const percent = Math.min(100, Math.round((done / total) * 100));
  const caption = completed
    ? 'أتمّ المقرر بالكامل'
    : `بقي ${num(Math.max(0, total - done))} بندًا في المقرر`;

  return `<section class="coverage">
      <div class="cov-top">
        <div>
          <p class="cov-label">تغطية المقرر</p>
          <p class="cov-fig"><b>${num(done)}</b><span>من ${num(total)} بندًا</span></p>
        </div>
        <p class="pct">${num(percent)}%</p>
      </div>
      <div class="track"><i style="width:${percent}%"></i></div>
      <p class="cov-note">${esc(caption)}</p>
    </section>`;
}

function rangeBlock(snapshot) {
  const first = dateParts(snapshot.first_entry);
  const last = dateParts(snapshot.last_entry);
  const weeks = Number(snapshot.weeks) || 0;

  const cell = (label, parts) => {
    if (!parts) return `<div><dt>${esc(label)}</dt><dd>—</dd></div>`;
    return `<div><dt>${esc(label)}</dt><dd>${num(parts.day)} ${esc(parts.month)}<span>${esc(yearText(parts.year))}</span></dd></div>`;
  };

  return `<dl class="range">
      ${cell('بداية السجل', first)}
      ${cell('آخر قيد', last)}
      <div><dt>المدة</dt><dd>${weeks ? num(weeks) : '—'}<span>أسبوعًا</span></dd></div>
    </dl>`;
}

function sheetHtml({ snapshot, code, hashPrefix, issuedAt }) {
  const issued = dateParts(issuedAt || snapshot.issued_at);
  const completed = Boolean(snapshot.completed);
  const specialtyAr = snapshot.specialty_ar || 'سجل تدريب';
  const specialtyEn = snapshot.specialty_en || '';
  const englishLine = [specialtyEn, completed ? 'completed training record' : 'verified training record']
    .filter(Boolean)
    .join(' · ');
  const codeLabel = String(code || '').toUpperCase();

  return `<div class="page">
    <article class="sheet">

      <header class="head">
        <img class="lockup" src="/mentoro_lockup.png" alt="mentoro">
        <div class="head-left">
          <span class="chip"><svg viewBox="0 0 24 24"><path d="M4 12.5 9.5 18 20 6.5"/></svg>${completed ? 'أتمّ البرنامج' : 'موثّق'}</span>
        </div>
      </header>

      <section>
        <p class="eyebrow">سجل تدريب سريري</p>
        <h1>${esc(specialtyAr)}</h1>
        ${englishLine ? `<p class="en" dir="ltr">${esc(englishLine)}</p>` : ''}
      </section>

      <section class="who">
        <p class="name">${esc(snapshot.name)}</p>
        ${metaLine(snapshot) ? `<p class="meta">${metaLine(snapshot)}</p>` : ''}
      </section>

      ${coverageBlock(snapshot)}

      <section class="stats">
        <div class="stat"><b>${num(snapshot.sessions)}</b><span>جلسة</span></div>
        <div class="stat"><b>${num(snapshot.cases)}</b><span>حالة</span></div>
        <div class="stat"><b>${num(snapshot.procedures)}</b><span>إجراء</span></div>
        <div class="stat"><b>${num(snapshot.emergency)}</b><span>طوارئ</span></div>
      </section>

      ${rangeBlock(snapshot)}

      <footer class="verify">
        <div class="qr">${qrSvg(verifyUrl(codeLabel))}</div>
        <div class="vtext">
          <p class="vlabel">للتحقق من هذا السجل</p>
          <p class="code" dir="ltr">${esc(codeLabel)}</p>
          <p class="vurl" dir="ltr">${urlLines(verifyUrl(codeLabel))}</p>
          <p class="vwhen">صدر في ${issued ? `${num(issued.day)} ${esc(issued.month)} ${esc(yearText(issued.year))}` : '—'}${hashPrefix ? ` · بصمة <b>${esc(hashPrefix)}</b>` : ''}</p>
        </div>
      </footer>

      <p class="note"><b>أعداد فقط.</b> لا أسماء مرضى ولا تفاصيل حالات. صادر آليًا من قيود المتدرب في منصة mentoro، وهذه الصفحة هي التحقق، لا الصورة.</p>

    </article>
  </div>
  <div class="tools"><button type="button" data-print>طباعة / PDF</button></div>`;
}

/* ------------------------------------------------------- nothing to verify */

const STATE_COPY = {
  FORM: {
    title: 'أدخل كود السجل',
    hint: 'اكتب الكود المطبوع على الشهادة للتحقق منه.',
    en: 'Enter the code printed on the record.'
  },
  NOT_FOUND: {
    title: 'لا يوجد سجل بهذا الكود',
    hint: 'راجع الكود المطبوع على الشهادة. الأصفار والحروف المتشابهة لا تُستخدم في هذه الأكواد.',
    en: 'This code does not match a record.'
  },
  VOID: {
    title: 'أُلغي هذا السجل',
    hint: 'ألغت منصة mentoro هذا السجل، فلا يصلح للعرض. اطلب من المتدرب سجلًا جديدًا.',
    en: 'This record was voided.'
  },
  SUPERSEDED: {
    title: 'استُبدل هذا السجل بسجل أحدث',
    hint: 'أصدر المتدرب سجلًا أحدث يحل محل هذا. افتح الكود الجديد من الشهادة الجديدة.',
    en: 'A newer record replaced this one.'
  },
  INVALID: {
    title: 'تعذّر التحقق من هذا السجل',
    hint: 'بيانات هذا السجل لا تطابق ما أصدرته المنصة، ولا يمكن الاعتماد على أرقامه.',
    en: 'This record does not match what Mentoro issued.'
  },
  OFFLINE: {
    title: 'تعذّر الوصول إلى التحقق الآن',
    hint: 'المشكلة في الاتصال أو في الخدمة، وليست في السجل. أعد المحاولة بعد قليل.',
    en: 'Verification is unreachable right now.'
  }
};

const MARK_ALERT = '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5"/><path d="M12 16.2h.01"/>';
const MARK_SEARCH = '<circle cx="11" cy="11" r="7"/><path d="m16.2 16.2 4 4"/>';

function stateHtml(kind, extra = '') {
  const copy = STATE_COPY[kind] || STATE_COPY.NOT_FOUND;
  const mark = kind === 'FORM' ? MARK_SEARCH : MARK_ALERT;
  return `<div class="state">
    <img class="brand" src="/mentoro_lockup.png" alt="mentoro">
    <div class="card">
      <span class="mark"><svg viewBox="0 0 24 24">${mark}</svg></span>
      <h1>${esc(copy.title)}</h1>
      <p>${esc(copy.hint)}</p>
      ${extra ? `<p>${extra}</p>` : ''}
      <p class="hint-en" dir="ltr">${esc(copy.en)}</p>
      <form data-code-form>
        <input name="code" type="text" inputmode="text" autocomplete="off" spellcheck="false" placeholder="MNT-XXXX-XXXX" aria-label="كود السجل" />
        <button type="submit">تحقق</button>
      </form>
      <p class="fine">التحقق يقرأ سجلًا أصدرته منصة mentoro. الصورة وحدها ليست دليلًا.</p>
    </div>
  </div>`;
}

function renderState(kind, extra = '') {
  app.innerHTML = stateHtml(kind, extra);
  bindCodeForm();
}

function renderForm() {
  renderState('FORM');
}

function bindCodeForm() {
  const form = app.querySelector('[data-code-form]');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = normalizeCode(new FormData(form).get('code'));
    if (!value) return;
    window.location.assign(`/verify/${encodeURIComponent(value)}`);
  });
}

/* -------------------------------------------------------------- the result */

function renderResult(data, code) {
  if (!data || typeof data !== 'object') return renderState('OFFLINE');

  if (data.status !== 'VALID' || !data.snapshot) {
    if (data.status === 'VOID') {
      const when = dateParts(String(data.voided_at || ''));
      const lines = [];
      if (when) lines.push(`أُلغي في ${num(when.day)} ${esc(when.month)} ${esc(yearText(when.year))}.`);
      if (data.void_reason) lines.push(esc(data.void_reason));
      return renderState('VOID', lines.map((line) => `<p>${line}</p>`).join(''));
    }
    return renderState(data.status || 'NOT_FOUND');
  }

  app.innerHTML = sheetHtml({
    snapshot: data.snapshot,
    code,
    hashPrefix: data.hash_prefix || '',
    issuedAt: data.issued_at
  });

  const print = app.querySelector('[data-print]');
  if (print) print.addEventListener('click', () => window.print());
}

/* Demo data so the sheet can be reviewed without a live record behind it. */
function demoResult(state) {
  if (state === 'notfound') return { status: 'NOT_FOUND' };
  if (state === 'void') return { status: 'VOID', issued_at: '2026-11-20T09:00:00Z', voided_at: '2026-12-01T10:00:00Z', void_reason: 'صُحّح سجل سابق بعد مراجعة المشرف.' };
  if (state === 'superseded') return { status: 'SUPERSEDED', issued_at: '2026-11-20T09:00:00Z' };
  if (state === 'invalid') return { status: 'INVALID' };
  const completed = state === 'complete';
  return {
    status: 'VALID',
    issued_at: '2026-12-04T02:14:00Z',
    hash_prefix: '78f5341c',
    snapshot: {
      version: 1,
      name: 'مريم أحمد السيد',
      university: 'جامعة المنصورة',
      faculty: 'كلية الطب',
      year_of_study: 5,
      specialty_ar: 'جراحة عامة',
      specialty_en: 'General Surgery',
      coverage_done: completed ? 117 : 84,
      coverage_total: 117,
      sessions: 46,
      cases: 128,
      procedures: 37,
      emergency: 9,
      first_entry: '2026-08-17',
      last_entry: '2026-12-04',
      weeks: 16,
      completed
    }
  };
}

async function boot() {
  const code = codeFromLocation();
  if (!code) return renderForm();

  if (demo) return renderResult(demoResult(params.get('state') || ''), code);
  if (!supabase) return renderState('OFFLINE');

  try {
    const { data, error } = await supabase.rpc('get_training_record', { p_code: code });
    if (error) return renderState('OFFLINE');
    renderResult(data, code);
  } catch (error) {
    renderState('OFFLINE');
  }
}

boot();
