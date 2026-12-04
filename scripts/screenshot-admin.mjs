// Renders the real admin workspace (src/admin-workspace.js) in headless Chromium against a stubbed Supabase,
// so the page can be reviewed and checked without an administrator login. Usage:
//   node scripts/screenshot-admin.mjs <output-dir> [--check]
// Screenshots: desktop and mobile of every admin view that exists. With --check the script also asserts that
// the admin controls other scripts and the data flow depend on are present and that nothing overflows on mobile.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { listSpecialtyModules } from '../src/logbooks/module-registry.js';

const outDir = process.argv[2] || '/tmp/admin-shots';
const check = process.argv.includes('--check');
mkdirSync(outDir, { recursive: true });
const PORT = Number(process.env.MENTORO_ADMIN_PORT || 5199);
const SB = 'https://harness-project.supabase.co';
const day = 86400000;
const iso = (offset) => new Date(Date.now() + offset * day).toISOString();

const modules = listSpecialtyModules().filter((m) => m.renderer === 'HTML' && m.htmlPath);
const specialties = modules.slice(0, 5).map((m, i) => ({ id: `sp-${i}`, slug: m.id, name_en: m.name, name_ar: m.name }));
const templateVersions = modules.slice(0, 5).map((m, i) => ({
  id: `tv-${i}`, template_id: `tpl-${i}`, version_number: 1, status: i === 4 ? 'DRAFT' : 'PUBLISHED', is_assignable: i !== 4,
  schema_definition: { fields: [] }, template_definition: { renderer: 'HTML', html_path: m.htmlPath, sections: ['Overview', 'Cases', 'Procedures', 'Progress'] },
  source_notes: 'Reviewed against the faculty curriculum by the clinical lead.', created_at: iso(-30),
  logbook_templates: { id: `tpl-${i}`, slug: `${m.id}-v1`, title: `${m.name} Logbook`, description: `${m.name} clinical logbook.`, specialty_id: `sp-${i}`, is_active: true }
}));
const names = ['Nour El-Din Hassan', 'Mariam Adel', 'Omar Khaled', 'Salma Youssef', 'Karim Mostafa', 'Hana Samir', 'Youssef Tarek', 'Laila Ashraf'];
const unis = ['Mansoura University', 'Cairo University', 'Ain Shams University', 'Tanta University'];
const traineeOf = (i) => ({ university_name: unis[i % 4], faculty_name: 'Faculty of Medicine', year_of_study: 4 + (i % 3), profiles: { full_name: names[i % names.length], email: `trainee${i}@example.com`, account_status: 'ACTIVE' } });
const mentorsData = [
  { profile_id: 'm1', display_name: 'Dr. Ahmed Fathy', professional_title: 'Consultant Cardiologist', institution: 'Mansoura University Hospital', is_public: true, profile_status: 'APPROVED' },
  { profile_id: 'm2', display_name: 'Dr. Rania Salah', professional_title: 'Associate Professor of Pediatrics', institution: 'Mansoura Children Hospital', is_public: true, profile_status: 'APPROVED' },
  { profile_id: 'm3', display_name: 'Dr. Sherif Nabil', professional_title: 'Specialist General Surgery', institution: 'Dakahlia Hospital', is_public: false, profile_status: 'APPROVED' }
];
const offerings = mentorsData.map((m, i) => ({
  id: `off-${i}`, title: `${specialties[i].name_en} Clinical Training`, status: i === 2 ? 'DRAFT' : 'PUBLISHED', delivery_mode: 'IN_PERSON',
  mentor_profile_id: m.profile_id, template_version_id: `tv-${i}`, mentor_profiles: m, specialties: specialties[i],
  training_slots: [{ id: `slot-${i}a`, starts_at: iso(10 + i), ends_at: iso(24 + i), status: 'OPEN', capacity: 2 }, { id: `slot-${i}b`, starts_at: iso(-20), ends_at: iso(-6), status: 'CLOSED', capacity: 2 }]
}));
const enrollmentStatuses = ['CONFIRMED', 'ACTIVE', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'CONFIRMED'];
const enrollments = enrollmentStatuses.map((status, i) => ({
  id: `enr-${i}`, status, starts_at: iso(status === 'CONFIRMED' && i === 0 ? 5 : -12 - i), ends_at: iso(status === 'ACTIVE' ? (i === 1 ? -1 : 14) : -2 - i),
  completed_at: status === 'COMPLETED' ? iso(-2) : null, cancelled_at: status === 'CANCELLED' ? iso(-4) : null,
  training_offerings: { title: offerings[i % 3].title }, trainee_profiles: traineeOf(i), mentor_profiles: mentorsData[i % 3], specialties: specialties[i % 3]
}));
const applications = [0, 1, 2].map((i) => ({
  id: `app-${i}`, status: 'MENTOR_APPROVED', created_at: iso(-i - 1), applicant_note: i === 0 ? 'I would like to join the cardiology rounds in the next block.' : null,
  trainee_profiles: traineeOf(i + 3), training_offerings: { title: offerings[i].title, delivery_mode: 'IN_PERSON', mentor_profiles: mentorsData[i], specialties: specialties[i] },
  training_slots: { starts_at: iso(10 + i), ends_at: iso(24 + i), capacity: 2 }
}));
const verification = [0, 1].map((i) => ({
  id: `doc-${i}`, trainee_profile_id: `t-${i}`, object_path: `ids/${i}.jpg`, document_type: 'UNIVERSITY_ID', status: 'PENDING', created_at: iso(-i - 1), review_note: null, trainee_profiles: traineeOf(i + 5)
}));
const trainees = Array.from({ length: 12 }, (_, i) => ({ profile_id: `t-${i}`, ...traineeOf(i) }));
const licenses = [0, 1, 2].map((i) => ({
  id: `lic-${i}`, specialty_slug: specialties[i].slug, trainee_label: names[i], trainee_email: `trainee${i}@example.com`, license_hint: `K7${i}Q`, status: i === 2 ? 'REVOKED' : 'ACTIVE',
  created_at: iso(-9 - i), expires_at: i === 1 ? iso(120) : null, logbook_license_devices: i === 0 ? [{ id: 'dev-1', last_validated_at: iso(-1), revoked_at: null }] : []
}));
const tables = {
  verification_documents: verification, training_applications: applications, training_offerings: offerings, training_enrollments: enrollments,
  profiles: { id: 'admin-1' }, profile_roles: [{ user_id: 'm1' }, { user_id: 'm2' }, { user_id: 'm3' }], mentor_profiles: mentorsData,
  specialties, logbook_template_versions: templateVersions, trainee_profiles: trainees
};

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
  env: { ...process.env, VITE_SUPABASE_URL: SB, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_harness' }, stdio: ['ignore', 'pipe', 'pipe']
});
const ready = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('vite did not start')), 30000);
  vite.stdout.on('data', (chunk) => { if (String(chunk).includes('Local')) { clearTimeout(timer); resolve(); } });
});
await ready;

const browser = await chromium.launch({ headless: true, args: process.env.MENTORO_CHROMIUM_NO_SANDBOX ? ['--no-sandbox'] : [] });
const results = [];
const assert = (label, ok, detail = '') => results.push({ label, ok: Boolean(ok), detail });

async function open(viewport, name) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(({ sb }) => {
    const session = {
      access_token: 'header.' + btoa(JSON.stringify({ sub: 'admin-1', exp: Math.floor(Date.now() / 1000) + 86400 })) + '.sig', refresh_token: 'r', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 86400, expires_in: 86400,
      user: { id: 'admin-1', aud: 'authenticated', email: 'admin@example.com', user_metadata: { full_name: 'Platform Admin' }, app_metadata: {}, created_at: new Date().toISOString() }
    };
    localStorage.setItem('sb-harness-project-auth-token', JSON.stringify(session));
  }, { sb: SB });
  await context.route(`${SB}/**`, async (route) => {
    const url = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname.startsWith('/rest/v1/rpc/')) return json(null);
    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.split('/').pop();
      if (table === 'profile_roles' && url.searchParams.get('user_id')) return json([{ role: 'ADMIN' }]);
      const data = tables[table];
      const wantsObject = (route.request().headers().accept || '').includes('vnd.pgrst.object');
      return json(wantsObject ? (Array.isArray(data) ? data[0] : data) : (Array.isArray(data) ? data : [data]));
    }
    if (url.pathname.startsWith('/storage/')) return json({ signedURL: '/object/sign/trainee-verification/x?token=t' });
    return json({});
  });
  const adminCalls = [];
  context.adminCalls = adminCalls;
  const accountUsers = [0, 1, 2, 3].map((i) => ({ id: `u-${i}`, email: i < 3 ? `trainee${i}@example.com` : 'no.license@example.com', full_name: i < 3 ? names[i] : 'Hana Samir', account_status: 'VERIFIED', created_at: iso(-20 - i) }));
  await context.route('**/api/license/admin', (route) => {
    let body = {};
    try { body = JSON.parse(route.request().postData() || '{}'); } catch { /* ignore */ }
    adminCalls.push(body);
    const payload = body.action === 'reveal-key' ? { ok: true, licenseCode: 'MTR-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH' }
      : body.action === 'reissue' ? { ok: true, licenseCode: 'MTR-NEW1-NEW2-NEW3-NEW4-NEW5-NEW6-NEW7-NEW8', displayOnce: true }
      : body.action === 'list' ? { licenses: licenses.map((l) => ({ ...l, device_limit: 1, key_recoverable: true })), users: accountUsers }
      : { ok: true };
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/workspace.html`);
  await page.waitForSelector('main.dashboard, .admin-layout', { timeout: 20000 });
  await page.waitForSelector('#admin-license-list .admin-license-card, #admin-license-list .empty-state', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
  return { context, page };
}

try {
  for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    const { context, page } = await open(viewport, name);
    const views = await page.$$eval('[data-admin-view]', (nodes) => nodes.map((n) => n.getAttribute('data-admin-view')));
    if (!views.length) {
      await page.screenshot({ path: `${outDir}/${name}-full.png`, fullPage: true });
      await page.screenshot({ path: `${outDir}/${name}-first-screen.png` });
    } else {
      for (const view of views) {
        await page.click(`[data-admin-view="${view}"]`);
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${outDir}/${name}-${view}.png`, fullPage: true });
        if (view === views[0]) await page.screenshot({ path: `${outDir}/${name}-first-screen.png` });
      }
    }
    if (check) {
      const rpcCalls = [];
      page.on('request', (request) => { const u = request.url(); if (u.includes('/rest/v1/rpc/')) rpcCalls.push(u.split('/rpc/')[1].split('?')[0]); });
      page.on('dialog', (dialog) => dialog.accept('Checked in the harness.'));
      const controls = {
        approvals: ['[data-verification-decision="APPROVE"]', '[data-confirm-application]'],
        trainings: ['[data-admin-enrollment-card]', '#admin-assign-logbook-form', '#admin-offering-form', '.admin-slot-form'],
        people: ['#admin-trainee-table', '#admin-mentor-register-form'],
        licenses: ['#admin-license-issue-form', '[data-license-card]'],
        logbooks: ['.admin-existing-logbook-card', '[data-publish-template]', '#admin-template-form', '#admin-template-version-form']
      };
      for (const [view, selectors] of Object.entries(controls)) {
        for (const selector of selectors) assert(`${name}: ${view} has ${selector}`, (await page.$$(selector)).length > 0);
      }
      await page.click('[data-admin-view="approvals"]');
      await page.click('[data-confirm-application]');
      await page.waitForTimeout(600);
      assert(`${name}: confirming a booking still calls admin_confirm_my_application`, rpcCalls.includes('admin_confirm_my_application'), rpcCalls.join(','));
      await page.click('[data-admin-view="people"]');
      await page.fill('#admin-trainee-search', 'cairo');
      const visible = await page.$$eval('#admin-trainee-table tbody tr', (rows) => rows.filter((row) => !row.hidden).length);
      assert(`${name}: trainee search narrows the list`, visible > 0 && visible < 12, String(visible));
      await page.click('[data-admin-view="trainings"]');
      await page.click('[data-admin-enrollment-filter="ACTIVE"]');
      const activeShown = await page.$$eval('[data-admin-enrollment-card]', (cards) => cards.filter((card) => !card.hidden).map((card) => card.dataset.status));
      assert(`${name}: enrollment filter shows only active trainings`, activeShown.length > 0 && activeShown.every((s) => s === 'ACTIVE'), activeShown.join(','));
      await page.click('[data-admin-view="overview"]');
      await page.click('[data-admin-goto="approvals"]');
      assert(`${name}: an attention shortcut opens its view`, await page.isVisible('[data-admin-panel="approvals"]'));
      if (name.startsWith('mobile')) {
        const clipped = await page.$$eval('.admin-nav-item', (items) => items.filter((i) => { const r = i.getBoundingClientRect(); return r.left < 0 || r.right > window.innerWidth + 1; }).length);
        assert(`${name}: all six view tabs are fully visible without scrolling`, clipped === 0, `${clipped} clipped`);
      }
      await page.click('[data-admin-view="licenses"]');
      await page.waitForSelector('#admin-license-accounts table', { timeout: 5000 });
      assert(`${name}: accounts panel lists registered accounts with their license`, (await page.$$('#admin-license-accounts tbody tr')).length === 4);
      assert(`${name}: an account without a license says so`, (await page.textContent('#admin-license-accounts')).includes('No license'));
      await page.screenshot({ path: `${outDir}/${name}-licenses-accounts.png`, fullPage: true });
      await page.click('#admin-license-accounts [data-license-view-key]');
      await page.fill('.admin-dialog input[name="reason"]', 'Trainee asked again');
      await page.click('[data-dialog-confirm]');
      await page.waitForSelector('#admin-license-code', { state: 'visible' });
      assert(`${name}: view key shows the full key and logs a reason`, (await page.textContent('#admin-license-code')).startsWith('MTR-AAAA') && page.context().adminCalls.some((c) => c.action === 'reveal-key' && c.reason === 'Trainee asked again'));
      await page.click('[data-license-limit]');
      await page.fill('.admin-dialog input[name="deviceLimit"]', '3');
      await page.fill('.admin-dialog input[name="reason"]', 'Two phones');
      await page.click('[data-dialog-confirm]');
      await page.waitForTimeout(400);
      assert(`${name}: device limit is sent as 3 with a reason`, page.context().adminCalls.some((c) => c.action === 'set-device-limit' && c.deviceLimit === 3));
      await page.click('[data-license-reissue]');
      assert(`${name}: reissue warns that the old key stops working`, (await page.textContent('.admin-dialog')).includes('stops working immediately'));
      await page.click('[data-dialog-cancel]');
      await page.click('[data-account-delete]');
      const confirmDisabled = await page.$eval('[data-dialog-confirm]', (b) => b.disabled);
      assert(`${name}: delete user is blocked until the email is typed`, confirmDisabled === true);
      await page.fill('.admin-dialog input[name="reason"]', 'Duplicate account');
      await page.fill('#admin-dialog-typed', 'wrong@example.com');
      assert(`${name}: a wrong email keeps delete blocked`, await page.$eval('[data-dialog-confirm]', (b) => b.disabled));
      await page.screenshot({ path: `${outDir}/${name}-delete-dialog.png` });
      await page.fill('#admin-dialog-typed', 'trainee0@example.com');
      assert(`${name}: the matching email enables delete`, !(await page.$eval('[data-dialog-confirm]', (b) => b.disabled)));
      await page.click('[data-dialog-confirm]');
      await page.waitForTimeout(400);
      assert(`${name}: delete sends the user id, confirmation email and reason`, page.context().adminCalls.some((c) => c.action === 'delete-user' && c.userId === 'u-0' && c.confirmEmail === 'trainee0@example.com' && c.reason === 'Duplicate account'));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(`${name}: no horizontal page overflow`, overflow <= 1, `${overflow}px`);
    }
    await context.close();
  }
  if (check) {
    for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} | ${r.label} | ${r.detail}`);
    if (results.some((r) => !r.ok)) process.exitCode = 1;
  }
} finally {
  await browser.close();
  vite.kill('SIGKILL');
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}
