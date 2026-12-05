// Cross-specialty portfolio: progress of every logbook the trainee has, in one place.
// Pure functions (no network, no DOM) so they can be tested in Node.
import catalogue from './logbook-catalogue.json' with { type: 'json' };

export function slugFromHtmlPath(htmlPath) {
  const match = /^\/logbooks\/([a-z0-9-]+)\/index\.html$/.exec(String(htmlPath || ''));
  return match ? match[1] : '';
}

export function catalogueFor(slug, source = catalogue) {
  return Object.prototype.hasOwnProperty.call(source, slug) ? source[slug] : null;
}

function list(value) { return Array.isArray(value) ? value : []; }

export function computeProgress(slug, state, source = catalogue) {
  const cat = catalogueFor(slug, source);
  if (!cat) return null;
  const s = state && typeof state === 'object' ? state : {};
  const roadmap = s.roadmap && typeof s.roadmap === 'object' ? s.roadmap : {};
  const done = Object.keys(roadmap).filter((key) => !key.startsWith('~') && roadmap[key] === 'done').length;
  const procedures = list(s.procedures);
  const discussions = procedures.filter((p) => p && (p.kind === 'discussion' || Object.prototype.hasOwnProperty.call(p, 'topic'))).length;
  const entries = {
    sessions: list(s.sessions).length,
    cases: list(s.cases).length,
    procedures: procedures.length - discussions,
    discussions,
    emergency: list(s.emergency).length,
  };
  const dates = [...list(s.sessions), ...list(s.cases), ...procedures, ...list(s.emergency)]
    .map((e) => (e && typeof e.date === 'string' ? e.date : '')).filter(Boolean).sort();
  const doneCapped = Math.min(done, cat.total);
  return {
    slug, total: cat.total, core: cat.core, done: doneCapped,
    percent: cat.total ? Math.round((doneCapped / cat.total) * 100) : 0,
    entries, entryTotal: Object.values(entries).reduce((a, b) => a + b, 0),
    lastActivity: dates.length ? dates[dates.length - 1] : '',
  };
}

const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function portfolioCard(row) {
  const p = row.progress;
  const body = p
    ? '<div class="pf-bar" role="img" aria-label="' + escapeHtml(row.title + ': ' + p.done + ' of ' + p.total + ' roadmap items') + '"><i style="width:' + p.percent + '%"></i></div>' +
      '<p class="pf-main"><strong>' + p.done + ' of ' + p.total + '</strong> roadmap items done (' + p.percent + '%)</p>' +
      '<p class="pf-sub">' + p.entryTotal + ' entries: ' + p.entries.sessions + ' sessions, ' + p.entries.cases + ' cases, ' + p.entries.procedures + ' procedures, ' +
      p.entries.discussions + ' discussions, ' + p.entries.emergency + ' emergency' + (p.lastActivity ? '. Last activity ' + escapeHtml(p.lastActivity) : '') + '</p>'
    : '<p class="pf-sub">' + escapeHtml(row.note || 'Progress is not available for this logbook.') + '</p>';
  return '<article class="pf-card"><h3>' + escapeHtml(row.title) + '</h3><span class="pf-status">' + escapeHtml(row.status || '') + '</span>' + body + '</article>';
}

export function renderPortfolio(rows) {
  if (!rows.length) return '<div class="empty-state"><strong>No logbooks yet</strong><p>Your progress across specialties will appear here once you have a logbook.</p></div>';
  const known = rows.filter((r) => r.progress);
  const summary = known.length
    ? '<p class="pf-total"><strong>' + known.reduce((a, r) => a + r.progress.done, 0) + '</strong> roadmap items done across ' + known.length + ' logbook' + (known.length === 1 ? '' : 's') + ', <strong>' + known.reduce((a, r) => a + r.progress.entryTotal, 0) + '</strong> entries in total.</p>'
    : '';
  return summary + '<div class="pf-grid">' + rows.map(portfolioCard).join('') + '</div>';
}
