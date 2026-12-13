// Message rendering shared by the dry run and the sender.

export const TEMPLATE_AR = 'mentoro_application_received';
export const TEMPLATE_EN = 'mentoro_application_received_en';

export const BODY_AR =
  'أهلًا {{1}} 👋\n' +
  'وصلنا طلبك في Mentoro، وهنراجعه ونتواصل معاك على نفس الرقم.\n' +
  'لو في فرصة تدريب مناسبة لتخصصك، هنرتبهالك في أقرب وقت.\n' +
  'لو مش عايز رسائل واتساب مننا، اكتب: إلغاء';

export const BODY_EN =
  'Hi {{1}} 👋\n' +
  'We received your application to Mentoro and we are reviewing it now. We will reply on this number.\n' +
  'If a training opportunity fits your specialty, we will arrange it as soon as possible.\n' +
  'To stop receiving WhatsApp messages from us, reply: STOP';

export function normalizePhone(raw) {
  if (raw === null || raw === undefined) return null;
  let d = String(raw).trim().replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) return '+' + d;
  if (d.startsWith('0') && d.length === 11 && d[1] === '1') return '+20' + d.slice(1);
  if (d.length === 10 && d[0] === '1') return '+20' + d;
  return null;
}

const NAME_PREFIXES = ['عبد', 'ابو', 'أبو', 'ام', 'أم', 'Abd', 'Abdel', 'Abdul', 'Abu', 'El', 'Al'];

export function firstName(full) {
  const n = String(full || '').trim().replace(/\s+/g, ' ');
  if (!n) return null;
  const parts = n.split(' ');
  if (parts.length > 1 && NAME_PREFIXES.includes(parts[0])) return parts[0] + ' ' + parts[1];
  return parts[0];
}

export function bodyFor(lang) {
  return String(lang || '').toLowerCase().startsWith('en') ? BODY_EN : BODY_AR;
}

export function templateFor(lang) {
  return String(lang || '').toLowerCase().startsWith('en') ? TEMPLATE_EN : TEMPLATE_AR;
}

export function renderBody(lang, name) {
  return bodyFor(lang).replace('{{1}}', firstName(name) || '');
}

// The free, manual route: opens the chat with the applicant, message pre-typed.
export function waMeLink(phoneE164, lang, name) {
  if (!phoneE164) return null;
  return 'https://wa.me/' + phoneE164.replace('+', '') +
    '?text=' + encodeURIComponent(renderBody(lang, name));
}
