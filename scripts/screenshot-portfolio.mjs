// Renders the trainee Portfolio view in headless Chrome against the portal's demo fixtures
// (vite dev + ?demo=1), so the page can be reviewed without a trainee login.
// Usage: node scripts/screenshot-portfolio.mjs <output-dir>
// Screenshots: Arabic and English at 1440 and 390. Fails on horizontal overflow, a clipped tab
// label, a wrong direction, or a missing view. No dependencies beyond node and a Chrome binary.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const outDir = process.argv[2] || '/downloads/portfolio-shots';
mkdirSync(outDir, { recursive: true });
const PORT = Number(process.env.MENTORO_PORTFOLIO_PORT || 5198);
const CDP = Number(process.env.MENTORO_CDP_PORT || 9333);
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
try {
  start('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1']);
  await waitFor(BASE + '/');
  const chrome = process.env.MENTORO_CHROME || 'google-chrome';
  start(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--remote-debugging-port=${CDP}`, '--user-data-dir=/tmp/mentoro-chrome-profile', 'about:blank']);
  await waitFor(`http://127.0.0.1:${CDP}/json/version`);

  for (const lang of ['ar', 'en']) {
    for (const [label, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      const name = `portfolio-${lang}-${label}`;
      const target = await openTarget();
      const client = connect(target.webSocketDebuggerUrl);
      try {
        await client.send('Page.enable');
        await client.send('Runtime.enable');
        await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: label === 'mobile' });
        await client.send('Page.navigate', { url: `${BASE}/?demo=1&lang=${lang}` });
        for (let i = 0; i < 40; i += 1) {
          const probe = await client.send('Runtime.evaluate', { expression: "!!document.querySelector('a[data-go=\"portfolio\"]')", returnByValue: true });
          if (probe.result.value) break;
          await sleep(250);
        }
        const clicked = await client.send('Runtime.evaluate', {
          expression: "(() => { const a = document.querySelector('a[data-go=\"portfolio\"]'); if (!a) return 'no-tab'; a.click(); return 'ok'; })()",
          returnByValue: true
        });
        if (clicked.result.value !== 'ok') { failures.push(`${name}: ${clicked.result.value}`); continue; }
        let ready = false;
        for (let i = 0; i < 40; i += 1) {
          const probe = await client.send('Runtime.evaluate', { expression: "!!document.querySelector('.pf-head')", returnByValue: true });
          if (probe.result.value) { ready = true; break; }
          await sleep(250);
        }
        if (!ready) { failures.push(`${name}: portfolio view never rendered`); continue; }
        await sleep(400);
        const metrics = await client.send('Runtime.evaluate', {
          expression: `JSON.stringify({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            dir: document.documentElement.dir,
            cards: document.querySelectorAll('.pf-card').length,
            figures: document.querySelectorAll('.pf-totals .pf-figure').length,
            tabs: document.querySelectorAll('.tabbar a[data-go]').length,
            scrollY: Math.round(window.scrollY),
            tabClipped: [...document.querySelectorAll('.tabbar a[data-go]')].some((a) => a.scrollWidth > a.clientWidth + 1),
            totalsWrap: document.querySelector('.pf-totals') ? document.querySelector('.pf-totals').scrollWidth <= document.querySelector('.pf-totals').clientWidth + 1 : null
          })`,
          returnByValue: true
        });
        const m = JSON.parse(metrics.result.value);
        if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow ${m.scrollWidth}>${m.clientWidth}`);
        if (m.tabClipped) failures.push(`${name}: a tab label is clipped`);
        if (m.totalsWrap === false) failures.push(`${name}: the totals strip overflows`);
        if (m.dir !== (lang === 'ar' ? 'rtl' : 'ltr')) failures.push(`${name}: dir is ${m.dir}`);
        if (m.cards !== 3) failures.push(`${name}: expected 3 cards, saw ${m.cards}`);
        if (m.figures !== 5) failures.push(`${name}: expected 5 totals, saw ${m.figures}`);
        // A screenshot is the whole screen, so start it at the top of the record.
        await client.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
        await sleep(200);
        // Viewport first: a full-page capture resizes the viewport in Chrome and would leave the
        // following screen shot looking scrolled.
        const view = await client.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(`${outDir}/${name}-first-screen.png`, Buffer.from(view.data, 'base64'));
        const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        writeFileSync(`${outDir}/${name}-full.png`, Buffer.from(shot.data, 'base64'));
        console.log(JSON.stringify({ name, ...m }));
      } finally {
        client.close();
        await fetch(`http://127.0.0.1:${CDP}/json/close/${target.id}`).catch(() => {});
      }
    }
  }
} finally {
  shutdown();
}
if (failures.length) { console.error('FAILED\n' + failures.join('\n')); process.exit(1); }
console.log('portfolio screenshots ok -> ' + outDir);
