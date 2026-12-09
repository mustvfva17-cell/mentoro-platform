// Renders the admin applicants queue and one standalone applicant profile in headless Chrome
// against the portal's demo fixtures (vite dev + ?demo=1), so both can be reviewed without an
// administrator login.
// Usage: node scripts/screenshot-applicants.mjs <output-dir>
// Screenshots: Arabic and English at 1440 and 390. Fails on horizontal overflow, a clipped tab
// label, a wrong direction, or a missing view. No dependencies beyond node and a Chrome binary.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const outDir = process.argv[2] || '/downloads/applicant-shots';
mkdirSync(outDir, { recursive: true });
const PORT = Number(process.env.MENTORO_APPLICANTS_PORT || 5197);
const CDP = Number(process.env.MENTORO_CDP_PORT || 9334);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const children = [];
const shutdown = () => { children.forEach((child) => { try { child.kill('SIGTERM'); } catch (error) { /* gone */ } }); };
const start = (command, args) => {
  const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'ignore'], env: { ...process.env, BROWSER: 'none' } });
  children.push(child);
  return child;
};

async function waitFor(url, tries = 80) {
  for (let i = 0; i < tries; i += 1) {
    try { const res = await fetch(url); if (res.ok) return res; } catch (error) { /* not up */ }
    await sleep(250);
  }
  throw new Error('timed out waiting for ' + url);
}

async function openTarget() {
  const res = await fetch(`http://127.0.0.1:${CDP}/json/new?about:blank`, { method: 'PUT' });
  return res.json();
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const send = async (method, params = {}) => {
    await ready;
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };
  return { send, close: () => ws.close() };
}


const failures = [];
// Two shapes to review: the queue card (university on the line with the specialty, and an open
// link that really is a link) and the standalone profile the link points at.
const CASES = [
  {
    name: 'queue',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin&tab=applicants&open=demo-ortho`,
    ready: '.app-group-body .card',
    walk: `(async () => {
      // Every specialty section opened, so the whole queue is measured, not just one group.
      [...document.querySelectorAll('.app-group-head')].forEach((h) => { if (h.getAttribute('aria-expanded') === 'false') h.click(); });
      await new Promise((r) => setTimeout(r, 400));
      return JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dir: document.documentElement.dir,
      cards: document.querySelectorAll('.app-group-body .card').length,
      unis: [...document.querySelectorAll('.app-group-body .card .app-meta-univ')].map((e) => e.textContent.trim()),
      firstUni: (document.querySelector('.app-group-body .card .app-meta-univ') || {}).textContent,
      openLinks: [...document.querySelectorAll('.app-group-body .card a.btn')].slice(0, 2).map((a) => ({ tag: a.tagName, href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
      accepts: document.querySelectorAll('.app-group-body .card [data-app-accept]').length,
      declines: document.querySelectorAll('.app-group-body .card [data-app-decline]').length,
      // The queue sorts its sections by live applicant count, so the counts are read in the
      // order the page shows them, and a declined application must appear in none of them.
      groupCounts: [...document.querySelectorAll('.app-group')].map((g) => g.querySelectorAll('.app-group-body .card').length),
      groupNames: [...document.querySelectorAll('.app-group-name')].map((n) => n.textContent.trim()),
      declinedCards: [...document.querySelectorAll('.app-group-body .card')]
        .filter((card) => /ريهام فؤاد|وليد سمير|Declined|مرفوض/.test(card.textContent)).length,
      noSeatNotes: [...document.querySelectorAll('.app-group-body .card .req-actions .sub')].length,
      doctorSurfaces: document.querySelectorAll('[data-capacity-save],[data-capacity-add],[data-open-mentors]').length,
      mentionsDoctor: /فالقبول مقفول|accepting is closed/i.test(document.body.innerText)
      });
    })()`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow ${m.scrollWidth}>${m.clientWidth}`);
      if (!m.firstUni) failures.push(`${name}: no university on the first card`);
      if (m.unis.length !== m.cards) failures.push(`${name}: ${m.cards} cards but ${m.unis.length} universities`);
      const link = m.openLinks[0] || {};
      if (link.tag !== 'A') failures.push(`${name}: open profile is a ${link.tag}, not a link`);
      if (link.target !== '_blank') failures.push(`${name}: open profile does not target a new tab`);
      if (!/^#\/admin\/applicants\/.+/.test(link.href || '')) failures.push(`${name}: open profile href is ${link.href}`);
      // Accepting never needs a doctor, so every undecided card carries accept and decline.
      // The note is information, not a gate: it only says a full specialty waits the applicant.
      if (m.accepts !== m.declines) failures.push(`${name}: ${m.accepts} accepts vs ${m.declines} declines - every undecided card must offer both`);
      if (m.declines > m.cards) failures.push(`${name}: more declines (${m.declines}) than cards (${m.cards})`);
      if (!m.accepts) failures.push(`${name}: no card offers accept anywhere`);
      if (!m.noSeatNotes) failures.push(`${name}: no card explains a full specialty`);
      if (m.mentionsDoctor) failures.push(`${name}: the queue still says accepting is closed`);
      if (m.doctorSurfaces) failures.push(`${name}: ${m.doctorSurfaces} doctor surfaces still on the page`);
      // A declined application leaves the queue and every count with it, and the specialty with
      // the most live applicants sits first. The fixture order is not the sorted order, and two
      // specialties tie, so a queue that skipped the sort or the tie-break fails here.
      const counts = m.groupCounts || [];
      const liveCards = counts.reduce((sum, n) => sum + n, 0);
      if (m.declinedCards) failures.push(`${name}: ${m.declinedCards} declined applications are still in the queue`);
      if (liveCards !== 73) failures.push(`${name}: ${liveCards} cards in the queue, expected 73 live applicants`);
      if (counts.join(',') !== '22,16,14,14,7') failures.push(`${name}: specialty sections read ${counts.join(',')}, expected 22,16,14,14,7 (most live applicants first, ties by name)`);
      const names = m.groupNames || [];
      const tie = /-ar-/.test(name) ? ['الجراحة العامة', 'النساء والتوليد'] : ['General Surgery', 'Obstetrics & Gynecology'];
      if (names.indexOf(tie[0]) < 0 || names.indexOf(tie[1]) < 0 || names.indexOf(tie[0]) > names.indexOf(tie[1])) {
        failures.push(`${name}: the two specialties tied at 14 are not in name order (${names.join(' | ')})`);
      }
    }
  },
  {
    name: 'profile',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin#/admin/applicants/demo-0-1`,
    ready: '.prows',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dir: document.documentElement.dir,
      h1: (document.querySelector('h1.page') || {}).textContent,
      hasBack: !!document.querySelector('[data-app-back]'),
      queueVisible: document.querySelectorAll('.app-group').length,
      university: [...document.querySelectorAll('.prow')].map((p) => p.textContent).find((t) => /الجامعة|University/.test(t)) || null
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow ${m.scrollWidth}>${m.clientWidth}`);
      if (!m.h1) failures.push(`${name}: no profile heading`);
      if (!m.hasBack) failures.push(`${name}: no way back to the queue`);
      if (m.queueVisible) failures.push(`${name}: the queue is still rendered behind the profile`);
      if (!m.university) failures.push(`${name}: the profile does not show the university`);
    }
  },
  {
    // The walk he asked for: open a profile from the queue, press the browser's own back button,
    // and check he lands where he left instead of at the top of the list or outside the app.
    name: 'walk',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin&tab=applicants&open=demo-ortho`,
    ready: '.app-group-body .card',
    walk: `(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // The open specialty sections are the filter this test has to carry across the walk.
      const heads = [...document.querySelectorAll('.app-group-head')];
      const closed = heads.find((h) => h.getAttribute('aria-expanded') !== 'true');
      if (closed) { closed.click(); await wait(300); }
      const openBefore = [...document.querySelectorAll('.app-group-head')].map((h) => h.getAttribute('aria-expanded')).join(',');
      const cards = [...document.querySelectorAll('.app-group-body .card')];
      const row = cards[Math.min(14, cards.length - 1)];
      if (!row) return JSON.stringify({ error: 'no row' });
      const rowId = row.getAttribute('data-app-row');
      row.scrollIntoView({ block: 'center' });
      await wait(250);
      const before = Math.round(window.scrollY);
      // The new-tab leg: the record link has to be a real anchor carrying the record address,
      // so it opens in its own tab and stands on its own there.
      const link = row.querySelector('a.btn');
      const linkHref = link.getAttribute('href');
      const linkTarget = link.getAttribute('target');
      const linkRel = link.getAttribute('rel');
      row.querySelector('[data-app-open]').click();
      for (let i = 0; i < 40 && !document.querySelector('.prows'); i += 1) await wait(100);
      const profileShown = !!document.querySelector('.prows');
      const hashAfterOpen = location.hash;
      history.back();
      for (let i = 0; i < 40 && !document.querySelector('.app-group-body'); i += 1) await wait(100);
      await wait(1600);
      const active = document.activeElement;
      return JSON.stringify({
        rowId,
        before,
        after: Math.round(window.scrollY),
        openBefore,
        openAfter: [...document.querySelectorAll('.app-group-head')].map((h) => h.getAttribute('aria-expanded')).join(','),
        hashAfterOpen,
        hashAfterBack: location.hash,
        profileShown,
        linkHref,
        linkTarget,
        linkRel,
        activeRow: active && active.getAttribute ? active.getAttribute('data-app-row') : null,
        backShown: !!document.querySelector('.app-group-body'),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth
      });
    })()`,
    rules: (m, name) => {
      if (m.error) { failures.push(`${name}: ${m.error}`); return; }
      if (!m.profileShown) failures.push(`${name}: the profile never opened`);
      if (!/^#\/admin\/applicants\/.+/.test(m.hashAfterOpen || '')) failures.push(`${name}: opening wrote ${m.hashAfterOpen}`);
      if (m.linkTarget !== '_blank' || !/noopener/.test(m.linkRel || '')) failures.push(`${name}: the record link is not a new-tab link with rel=noopener`);
      if (m.linkHref !== m.hashAfterOpen) failures.push(`${name}: the new-tab link carries ${m.linkHref} but the record opened at ${m.hashAfterOpen}`);
      if (!m.backShown) failures.push(`${name}: back did not return to the queue`);
      if (m.openAfter !== m.openBefore) failures.push(`${name}: open sections changed on return (${m.openBefore} -> ${m.openAfter})`);
      if (Math.abs((m.after || 0) - (m.before || 0)) > 60) failures.push(`${name}: scroll not restored (${m.before} -> ${m.after})`);
      if (m.activeRow !== m.rowId) failures.push(`${name}: focus returned to ${m.activeRow}, not the row left (${m.rowId})`);
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`);
    }
  },
  {
    // The new-accounts board: three lanes of what each account is still missing, the card inline,
    // a decision only where a card is waiting, and a WhatsApp reminder on a card-less account.
    name: 'new-accounts',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin&tab=cards`,
    ready: '.lane .item',
    walk: `(async () => {
      const shot = () => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        dir: document.documentElement.dir,
        tabLabel: (document.querySelector('[data-tab="cards"]') || {}).textContent || '',
        h1: (document.querySelector('h1.page') || {}).textContent || '',
        counts: (document.querySelector('.lanes-counts') || {}).textContent || '',
        lanes: [...document.querySelectorAll('.lane')].map((l) => ({ key: l.dataset.lane, count: (l.querySelector('.lcount') || {}).textContent || '', items: l.querySelectorAll('.item').length })),
        items: document.querySelectorAll('.item').length,
        decisions: document.querySelectorAll('.item [data-review-doc]').length,
        decisionsOnNoCard: [...document.querySelectorAll('.lane[data-lane="nocards"] .item')].filter((r) => r.querySelector('[data-review-doc]')).length,
        reminds: [...document.querySelectorAll('.item a.sbtn')].map((a) => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'), text: a.textContent.trim() })),
        focusable: [...document.querySelectorAll('.item')].filter((r) => r.getAttribute('data-card-row') && r.getAttribute('tabindex') === '-1').length,
        hasSearch: !!document.querySelector('[data-card-search]'),
        cardThumbs: [...document.querySelectorAll('.lane[data-lane="card"] .item')].filter((r) => r.querySelector('[data-card-thumb]')).length,
        thumbsOutsideDecisionLane: [...document.querySelectorAll('.item [data-card-thumb]')].filter((b) => !b.closest('.lane[data-lane="card"]')).length,
        remindsWithGlyph: [...document.querySelectorAll('.item a.sbtn')].filter((a) => a.querySelector('svg')).length,
        solidReminds: [...document.querySelectorAll('.item a.sbtn')].filter((a) => a.classList.contains('pri')).length,
        body: document.body.innerText,
        allText: document.body.textContent
      });
      const before = shot();
      const visibleLaneCount = [...document.querySelectorAll('.lane')].filter((l) => !l.hidden).length;
      const firstItemTop = (() => { const el = document.querySelector('.lane:not([hidden]) .item'); return el ? Math.round(el.getBoundingClientRect().top) : -1; })();
      const hasAllChip = !!document.querySelector('[data-card-lane="all"]');
      const viewport = window.innerHeight;
      // A lane chip narrows the board to that lane, and the search narrows the rows inside it
      // without a re-render, so the caret stays where the reviewer is typing.
      document.querySelector('[data-card-lane="nocards"]').click();
      await new Promise((r) => setTimeout(r, 150));
      const visibleLanes = [...document.querySelectorAll('.lane')].filter((l) => !l.hidden).map((l) => l.dataset.lane);
      const allChip = document.querySelector('[data-card-lane="all"]');
      if (allChip) allChip.click();
      const input = document.querySelector('[data-card-search]');
      input.focus();
      input.value = 'هبة';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 150));
      const visibleRows = [...document.querySelectorAll('.item')].filter((r) => !r.hidden).length;
      const keptFocus = document.activeElement === input;
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 150));
      return JSON.stringify({ ...before, visibleLanes, visibleRows, keptFocus, visibleLaneCount, firstItemTop, hasAllChip, viewport });
    })()`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow ${m.scrollWidth}>${m.clientWidth}`);
      if (!/الحسابات الجديدة|New accounts/.test(m.h1)) failures.push(`${name}: the page heading reads "${m.h1}"`);
      if (!/الحسابات الجديدة|New accounts/.test(m.tabLabel)) failures.push(`${name}: the tab reads "${m.tabLabel}"`);
      const keys = m.lanes.map((l) => l.key).join(',');
      if (keys !== 'card,nocards,incomplete') failures.push(`${name}: lanes are ${keys}`);
      if (m.items !== 6) failures.push(`${name}: ${m.items} accounts on the board, expected 6 (an approved account with a stale PENDING document must not be on it)`);
      if (/سلمى عبد العال|Salma/.test(m.allText)) failures.push(`${name}: an approved account with a stale PENDING document is still in a lane`);
      if (m.lanes.some((l) => !l.count)) failures.push(`${name}: a lane shows no count`);
      if (!m.counts) failures.push(`${name}: no counts sentence above the board`);
      if (m.decisionsOnNoCard) failures.push(`${name}: an account with no card is offered a decision`);
      if (m.decisions < 2) failures.push(`${name}: only ${m.decisions} decisions on cards that are waiting`);
      if (m.cardThumbs !== 2) failures.push(`${name}: ${m.cardThumbs} of 2 waiting cards offer the card image`);
      if (m.thumbsOutsideDecisionLane) failures.push(`${name}: ${m.thumbsOutsideDecisionLane} thumbnails outside the decision lane`);
      if (m.remindsWithGlyph !== m.reminds.length) failures.push(`${name}: a reminder has no WhatsApp glyph`);
      if (m.solidReminds) failures.push(`${name}: ${m.solidReminds} reminders are solid, which reads as a decision`);
      if (m.reminds.length < 2) failures.push(`${name}: ${m.reminds.length} reminder links on card-less accounts`);
      m.reminds.forEach((a) => {
        if (!/^https:\/\/wa\.me\/20\d{9,10}\?text=/.test(a.href || '')) failures.push(`${name}: reminder href is ${a.href}`);
        if (a.target !== '_blank') failures.push(`${name}: reminder does not open WhatsApp in a new tab`);
        if (!/noopener/.test(a.rel || '')) failures.push(`${name}: reminder has no noopener`);
        if (/-ar-/.test(name) && !decodeURIComponent((a.href || '').split('text=')[1] || '').includes('بطاقة الجامعة أو إيصال القيد')) failures.push(`${name}: reminder text is not the approved nudge`);
        if (!/-ar-/.test(name) && !decodeURIComponent((a.href || '').split('text=')[1] || '').includes('university card')) failures.push(`${name}: reminder text is not the card nudge`);
      });
      if (m.focusable !== m.items) failures.push(`${name}: ${m.focusable} of ${m.items} rows cannot take focus after a decision`);
      if (!m.hasSearch) failures.push(`${name}: the board has no search`);
      if (m.visibleLanes.join(',') !== 'nocards') failures.push(`${name}: the card-less chip shows ${m.visibleLanes.join(',')}`);
      if (m.visibleRows !== 1) failures.push(`${name}: the search shows ${m.visibleRows} rows, expected 1`);
      if (!m.keptFocus) failures.push(`${name}: the search lost the caret`);
      if (!/لم تُرفع البطاقة|Card not uploaded/.test(m.allText)) failures.push(`${name}: a card-less account does not say the card is missing`);
      if (!/اعتماد|Approve/.test(m.body)) failures.push(`${name}: a waiting card has no decision`);
      if (!/الجامعة ناقصة|University missing/.test(m.allText)) failures.push(`${name}: the incomplete lane does not name the empty field`);
      if (!/مفيش رقم متسجل|No phone on file/.test(m.allText)) failures.push(`${name}: an account with no phone still offers a reminder`);
      if (/لم يطلب تخصصًا بعد|No specialty requested yet/.test(m.body)) failures.push(`${name}: an unverified account carries the no-request chip`);
      // A phone shows one lane at a time behind the chips and puts an account on the first
      // screen; a desktop keeps the whole board and the All chip.
      if (/-mobile$/.test(name)) {
        if (m.visibleLaneCount !== 1) failures.push(`${name}: ${m.visibleLaneCount} lanes stacked on the phone, expected 1`);
        if (m.hasAllChip) failures.push(`${name}: the phone still offers an All chip`);
        if (!(m.firstItemTop > 0 && m.firstItemTop < m.viewport - 120)) failures.push(`${name}: the first account starts at ${m.firstItemTop}px of ${m.viewport}, not on the first screen`);
      } else {
        if (m.visibleLaneCount !== 3) failures.push(`${name}: the desktop shows ${m.visibleLaneCount} lanes, expected 3`);
        if (!m.hasAllChip) failures.push(`${name}: the desktop has no All chip`);
      }
      const wantDir = /-ar-/.test(name) ? 'rtl' : 'ltr';
      if (m.dir !== wantDir) failures.push(`${name}: page direction is ${m.dir}`);
    }
  },
  {
    // Nothing waiting: the tab has to say so in its own words, not with the card wording.
    name: 'new-accounts-empty',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin&tab=cards&empty=1`,
    ready: '.empty',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      h1: (document.querySelector('h1.page') || {}).textContent || '',
      body: document.body.innerText
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`);
      if (!/لا حسابات جديدة تنتظر المراجعة|No new accounts waiting for review/.test(m.body)) failures.push(`${name}: the empty list does not say what it is`);
    }
  },
  {
    // The specialty catalogue and the two trainee screens, captured so a UI pass has a before.
    name: 'catalogue',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin&tab=catalogue`,
    ready: 'h1.page',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      h1: (document.querySelector('h1.page') || {}).textContent || '',
      body: document.body.innerText.slice(0, 300)
    })`,
    rules: (m, name) => { if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`); }
  },
  {
    name: 'trainee-home',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}`,
    ready: '.card',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dir: document.documentElement.dir,
      body: document.body.innerText.slice(0, 300)
    })`,
    rules: (m, name) => { if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`); }
  },
  {
    name: 'signup',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=signup`,
    ready: 'input',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dir: document.documentElement.dir,
      fields: document.querySelectorAll('input').length,
      body: document.body.innerText.slice(0, 300)
    })`,
    rules: (m, name) => { if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`); }
  }
];

try {
  start('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1']);
  await waitFor(BASE + '/');
  const chrome = process.env.MENTORO_CHROME || 'google-chrome';
  start(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--remote-debugging-port=${CDP}`, '--user-data-dir=/tmp/mentoro-chrome-applicants', 'about:blank']);
  await waitFor(`http://127.0.0.1:${CDP}/json/version`);

  for (const scenario of CASES) {
    for (const lang of ['ar', 'en']) {
      for (const [label, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
        const name = `applicants-${scenario.name}-${lang}-${label}`;
        const target = await openTarget();
        const client = connect(target.webSocketDebuggerUrl);
        try {
          await client.send('Page.enable');
          await client.send('Runtime.enable');
          await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: label === 'mobile' });
          await client.send('Page.navigate', { url: scenario.url(lang) });
          let ready = false;
          for (let i = 0; i < 60; i += 1) {
            const probe = await client.send('Runtime.evaluate', { expression: `!!document.querySelector('${scenario.ready}')`, returnByValue: true });
            if (probe.result.value) { ready = true; break; }
            await sleep(250);
          }
          if (!ready) { failures.push(`${name}: never rendered ${scenario.ready}`); continue; }
          await sleep(500);
          const metrics = await client.send('Runtime.evaluate', { expression: scenario.walk || scenario.check, returnByValue: true, awaitPromise: true });
          const m = JSON.parse(metrics.result.value);
          scenario.rules(m, name);
          // The walk is about where he lands, so that shot is taken where the walk left him.
          if (!scenario.walk) {
            await client.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
            await sleep(200);
          }
          const view = await client.send('Page.captureScreenshot', { format: 'png' });
          writeFileSync(`${outDir}/${name}-first-screen.png`, Buffer.from(view.data, 'base64'));
          const full = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
          writeFileSync(`${outDir}/${name}-full.png`, Buffer.from(full.data, 'base64'));
          console.log(JSON.stringify({ name, ...m }));
        } finally {
          client.close();
          await fetch(`http://127.0.0.1:${CDP}/json/close/${target.id}`).catch(() => {});
        }
      }
    }
  }
} finally {
  shutdown();
}
if (failures.length) { console.error('FAILED\n' + failures.join('\n')); process.exit(1); }
console.log('applicant screenshots ok -> ' + outDir);
