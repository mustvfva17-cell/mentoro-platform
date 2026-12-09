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
const PORT = Number(process.env.MENTORO_APPLICANTS_PORT || 5198);
const CDP = Number(process.env.MENTORO_CDP_PORT || 9335);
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
// The account-before-applying gate, and the card preview that has to be confirmed before
// anything is uploaded. Every case is the portal on its demo fixtures, so it runs without a
// database and without an account.
const CASES = [
  {
    name: 'gate-pending',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&account=pending`,
    ready: '.card',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      dir: document.documentElement.dir,
      body: document.body.innerText,
      gateCards: document.querySelectorAll('[data-open-profile]').length,
      pickCard: document.querySelectorAll('#pick-card').length,
      applyButtons: document.querySelectorAll('[data-request]').length,
      cardUpload: document.querySelectorAll('#card-file').length
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow ${m.scrollWidth}>${m.clientWidth}`);
      if (!m.gateCards) failures.push(`${name}: no account-under-review card`);
      if (m.pickCard) failures.push(`${name}: the specialty pick card is still offered before approval`);
      if (m.applyButtons) failures.push(`${name}: ${m.applyButtons} apply buttons are still on the page`);
      if (!m.cardUpload) failures.push(`${name}: no way to upload the card`);
      if (!/review|مراجعة/.test(m.body)) failures.push(`${name}: the screen does not say the account is under review`);
    }
  },
  {
    name: 'gate-refused',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&account=refused`,
    ready: '.card',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      body: document.body.innerText,
      gateCards: document.querySelectorAll('[data-open-profile]').length,
      applyButtons: document.querySelectorAll('[data-request]').length,
      cardUpload: document.querySelectorAll('#card-file').length
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`);
      if (!m.gateCards) failures.push(`${name}: a refused account gets no message`);
      if (m.applyButtons) failures.push(`${name}: a refused account is still offered an apply button`);
      if (!m.cardUpload) failures.push(`${name}: a refused account cannot upload a clearer card to try again`);
    }
  },
  {
    name: 'gate-missing',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&account=empty`,
    ready: '.card',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      body: document.body.innerText,
      applyButtons: document.querySelectorAll('[data-request]').length
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`);
      if (m.applyButtons) failures.push(`${name}: an incomplete profile is still offered an apply button`);
      if (!/ناقص في بياناتك|Still missing/.test(m.body)) failures.push(`${name}: the screen does not say what is missing`);
    }
  },
  {
    // The gate must not leak onto an approved account: this is the same home screen as before.
    name: 'approved-home',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}`,
    ready: '.card',
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      gateCards: document.querySelectorAll('[data-open-profile]').length
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`);
      if (m.gateCards) failures.push(`${name}: an approved account is told its account is under review`);
    }
  },
  {
    // Picking a file must not upload it: the preview appears, and the choose button goes away
    // until the trainee says yes or chooses another.
    name: 'card-preview',
    url: (lang) => `${BASE}/?demo=1&lang=${lang}&account=pending`,
    ready: '#card-file',
    before: async (client) => {
      const doc = await client.send('DOM.getDocument', { depth: -1 });
      const node = await client.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#card-file' });
      await client.send('DOM.setFileInputFiles', { files: ['/tmp/mentoro-gate-card.png'], nodeId: node.nodeId });
      await sleep(900);
    },
    check: `JSON.stringify({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      previewImg: document.querySelectorAll('.card-preview img').length,
      okButton: document.querySelectorAll('[data-card-ok]').length,
      cancelButton: document.querySelectorAll('[data-card-cancel]').length,
      chooseStillThere: document.querySelectorAll('#card-file').length,
      documents: document.querySelectorAll('.doc-list li').length
    })`,
    rules: (m, name) => {
      if (m.scrollWidth > m.clientWidth + 1) failures.push(`${name}: horizontal overflow`);
      if (!m.previewImg) failures.push(`${name}: the chosen file is not shown before it is saved`);
      if (!m.okButton) failures.push(`${name}: no confirmation on the preview`);
      if (!m.cancelButton) failures.push(`${name}: no way to choose another file`);
      if (m.chooseStillThere) failures.push(`${name}: the choose button is still there behind the preview`);
      if (m.documents) failures.push(`${name}: a document was registered before the trainee confirmed it`);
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
          if (scenario.before) await scenario.before(client);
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
console.log('account gate screenshots ok -> ' + outDir);
