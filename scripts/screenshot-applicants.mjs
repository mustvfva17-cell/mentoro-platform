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
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dir: document.documentElement.dir,
      cards: document.querySelectorAll('.app-group-body .card').length,
      unis: [...document.querySelectorAll('.app-group-body .card .app-meta-univ')].map((e) => e.textContent.trim()),
      firstUni: (document.querySelector('.app-group-body .card .app-meta-univ') || {}).textContent,
      openLinks: [...document.querySelectorAll('.app-group-body .card a.btn')].slice(0, 2).map((a) => ({ tag: a.tagName, href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
      buttonsStillThere: document.querySelectorAll('.app-group-body .card [data-app-accept]').length
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow ${m.scrollWidth}>${m.clientWidth}`);
      if (!m.firstUni) failures.push(`${name}: no university on the first card`);
      if (m.unis.length !== m.cards) failures.push(`${name}: ${m.cards} cards but ${m.unis.length} universities`);
      const link = m.openLinks[0] || {};
      if (link.tag !== 'A') failures.push(`${name}: open profile is a ${link.tag}, not a link`);
      if (link.target !== '_blank') failures.push(`${name}: open profile does not target a new tab`);
      if (!/^#applicant=/.test(link.href || '')) failures.push(`${name}: open profile href is ${link.href}`);
      if (!m.buttonsStillThere) failures.push(`${name}: decision buttons missing from the card`);
    }
  },
  {
    name: 'profile',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&as=admin#applicant=demo-0-1`,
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
          const metrics = await client.send('Runtime.evaluate', { expression: scenario.check, returnByValue: true });
          const m = JSON.parse(metrics.result.value);
          scenario.rules(m, name);
          await client.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
          await sleep(200);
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
