#!/usr/bin/env node
// Dry run: takes a JSON array of applications and writes exactly what would be
// sent, to whom, and which rows would be skipped. Sends nothing, writes nothing.
//   node src/dry-run.mjs applicants.json out/
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { normalizePhone, firstName, templateFor, renderBody, waMeLink } from './render.mjs';

const [, , inPath, outDir = 'out'] = process.argv;
if (!inPath) { console.error('usage: node src/dry-run.mjs <applicants.json> [outdir]'); process.exit(2); }
const rows = JSON.parse(readFileSync(inPath, 'utf8'));
mkdirSync(outDir, { recursive: true });

const seen = new Map();
const log = [];

for (const r of rows) {
  const phone = normalizePhone(r.phone);
  const key = phone || '';
  const dupOf = phone && seen.has(key) ? seen.get(key) : null;
  if (phone && !seen.has(key)) seen.set(key, r.page_id || r.id || key);

  let action = 'send';
  let reason = '';
  if (!phone) { action = 'skip'; reason = 'رقم غير صالح'; }
  else if (dupOf) { action = 'skip'; reason = 'نفس الرقم اتقدم أكتر من مرة (رقم مكرر)'; }
  else if (r.optout) { action = 'skip'; reason = 'طلب إلغاء'; }

  const lang = r.lang || 'ar';
  log.push({
    page_id: r.page_id || r.id || '',
    name: r.name || '',
    first_name: firstName(r.name) || '',
    phone_raw: r.phone || '',
    phone_e164: phone || '',
    action,
    skip_reason: reason,
    duplicate_of: dupOf || '',
    kind: r.kind || '',
    status: r.status || '',
    applied_at: (r.applied || r.created || '').slice(0, 10),
    template: action === 'send' ? templateFor(lang) : '',
    language: action === 'send' ? (String(lang).startsWith('en') ? 'en' : 'ar') : '',
    message_preview: action === 'send' ? renderBody(lang, r.name) : '',
    wa_me_link: action === 'send' ? waMeLink(phone, lang, r.name) : ''
  });
}

const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
const cols = Object.keys(log[0] || {});
const csv = [cols.join(',')].concat(log.map(row => cols.map(c => esc(row[c])).join(','))).join('\n') + '\n';
writeFileSync(join(outDir, 'outbox-dry-run.csv'), '\uFEFF' + csv, 'utf8');
writeFileSync(join(outDir, 'outbox-dry-run.json'), JSON.stringify(log, null, 1), 'utf8');

const send = log.filter(x => x.action === 'send');
console.log(JSON.stringify({
  rows: log.length,
  would_send: send.length,
  skipped: log.length - send.length,
  unique_numbers: new Set(log.map(x => x.phone_e164).filter(Boolean)).size,
  by_language: send.reduce((a, x) => (a[x.language] = (a[x.language] || 0) + 1, a), {}),
  files: [join(outDir, 'outbox-dry-run.csv'), join(outDir, 'outbox-dry-run.json')]
}, null, 2));
