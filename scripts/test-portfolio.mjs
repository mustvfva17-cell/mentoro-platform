import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slugFromHtmlPath, computeProgress, renderPortfolio } from '../src/portfolio.js';

const catalogue = JSON.parse(readFileSync(new URL('../src/logbook-catalogue.json', import.meta.url), 'utf8'));
assert.equal(slugFromHtmlPath('/logbooks/ent/index.html'), 'ent');
assert.equal(slugFromHtmlPath('/logbooks/ent/../x/index.html'), '');
assert.equal(slugFromHtmlPath(''), '');
assert.ok(!('ophthalmology' in catalogue), 'the college ophthalmology logbook must not be listed');
assert.equal(computeProgress('ophthalmology', {}), null);
assert.equal(computeProgress('nope', {}), null);

const state = {
  sessions: [{ date: '2026-11-01' }], cases: [{ date: '2026-11-20' }, { date: '2026-11-03' }],
  procedures: [{ kind: 'procedure', date: '2026-11-10' }, { kind: 'discussion', topic: 'x', date: '2026-11-25' }],
  emergency: [{ date: '2026-11-02' }],
  roadmap: { a: 'done', b: 'done', c: 'logged', '~a': { date: '2026-11-20', n: 2, auto: true } },
};
const p = computeProgress('ent', state);
assert.equal(p.done, 2); assert.equal(p.total, catalogue.ent.total);
assert.deepEqual(p.entries, { sessions: 1, cases: 2, procedures: 1, discussions: 1, emergency: 1 });
assert.equal(p.entryTotal, 6); assert.equal(p.lastActivity, '2026-11-25');
assert.equal(computeProgress('ent', null).done, 0);
assert.equal(computeProgress('ent', { roadmap: Object.fromEntries(Array.from({ length: 9999 }, (_, i) => ['k' + i, 'done'])) }).done, catalogue.ent.total);

const html = renderPortfolio([{ title: 'ENT <b>', status: 'active', progress: p }, { title: 'Cardiology', status: 'active', progress: null, note: 'Could not load' }]);
assert.match(html, /<strong>2<\/strong> roadmap items done across 1 logbook/); assert.match(html, /ENT &lt;b&gt;/); assert.match(html, /Could not load/);
assert.match(renderPortfolio([]), /No logbooks yet/);
console.log('MENTORO portfolio check passed.');
