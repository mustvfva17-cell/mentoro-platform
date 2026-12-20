// Admin workspace layout: groups the admin sections into six task-based views behind a sidebar (a tab bar on small
// screens), adds an overview of what needs attention, and a searchable people directory.
// It only moves and wraps the DOM that admin-workspace.js already rendered, so every form, button and id that the
// existing handlers use stays exactly as it was.

const VIEWS = [
  { id: 'overview', label: 'Overview', icon: '◧', title: 'Overview', note: 'What needs your attention right now.' },
  { id: 'approvals', label: 'Approvals', icon: '✓', title: 'Approvals', note: 'Verify trainees and confirm mentor-approved bookings.' },
  { id: 'trainings', label: 'Trainings', icon: '▤', title: 'Trainings', note: 'Enrollments, offerings and slots.' },
  { id: 'people', label: 'People', icon: '☺', title: 'People', note: 'Trainees and mentors.' },
  { id: 'licenses', label: 'Licenses', icon: '⚿', title: 'Licenses', note: 'Standalone logbook license keys and devices.' },
  { id: 'logbooks', label: 'Logbooks', icon: '☰', title: 'Logbooks', note: 'Specialty logbooks, template review and advanced tools.' }
];

// Which rendered section lives in which view, in display order.
const SECTION_VIEW = {
  verification: 'approvals', applications: 'approvals',
  enrollments: 'trainings', assign: 'trainings', offerings: 'trainings', 'create-offering': 'trainings',
  'register-mentor': 'people',
  licenses: 'licenses',
  'html-logbooks': 'logbooks', 'template-versions': 'logbooks', 'template-review': 'logbooks', 'manual-template': 'logbooks', 'manual-versioning': 'logbooks'
};

export function applyAdminLayout({ root, esc, formatDate, enrollments = [], trainees = [], mentors = [], offerings = [], specialties = [], verificationCount = 0, applicationCount = 0, draftTemplateCount = 0 }) {
  if (!root) return;
  const escape = esc;
  const now = Date.now();
  const sections = new Map([...root.querySelectorAll('[data-admin-section]')].map((node) => [node.dataset.adminSection, node]));
  root.querySelector('.dashboard-welcome')?.remove();
  root.querySelector('.stats-grid')?.remove();

  const readyToStart = enrollments.filter((e) => e.status === 'CONFIRMED' && new Date(e.starts_at).getTime() <= now && new Date(e.ends_at).getTime() > now);
  const readyToComplete = enrollments.filter((e) => e.status === 'ACTIVE' && new Date(e.ends_at).getTime() <= now);
  const active = enrollments.filter((e) => e.status === 'ACTIVE');
  const publishedOfferings = offerings.filter((o) => o.status === 'PUBLISHED');
  const openSlots = offerings.reduce((sum, o) => sum + (o.status === 'PUBLISHED' ? (o.training_slots || []).filter((s) => s.status === 'OPEN' && new Date(s.starts_at).getTime() > now).length : 0), 0);

  const counts = {
    approvals: verificationCount + applicationCount,
    trainings: readyToStart.length + readyToComplete.length,
    logbooks: draftTemplateCount
  };

  const attention = [
    { n: verificationCount, text: 'trainee documents waiting for verification', view: 'approvals', section: 'verification', cta: 'Review' },
    { n: applicationCount, text: 'mentor-approved bookings to confirm', view: 'approvals', section: 'applications', cta: 'Confirm' },
    { n: readyToStart.length, text: 'trainings are inside their window and can be started', view: 'trainings', section: 'enrollments', cta: 'Open' },
    { n: readyToComplete.length, text: 'trainings have ended and can be completed', view: 'trainings', section: 'enrollments', cta: 'Open' },
    { n: draftTemplateCount, text: 'logbook template drafts awaiting clinical review', view: 'logbooks', section: 'template-review', cta: 'Review' }
  ].filter((item) => item.n > 0);

  const chip = (status) => '<span class="status-chip status-chip--' + (['CONFIRMED', 'ACTIVE'].includes(status) ? 'good' : status === 'CANCELLED' ? 'pending' : 'neutral') + '">' + escape(status) + '</span>';
  const recent = [...enrollments].sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at)).slice(0, 6);
  const overview =
    '<div class="admin-kpis">' +
      kpi('Active trainings', active.length, 'running now') +
      kpi('Trainees', trainees.length, 'registered profiles') +
      kpi('Mentors', mentors.length, 'approved') +
      kpi('Open slots', openSlots, publishedOfferings.length + ' published offerings') +
    '</div>' +
    '<section class="admin-card"><div class="admin-card-head"><h2>Needs your attention</h2></div>' +
      (attention.length
        ? '<ul class="admin-attention">' + attention.map((item) =>
            '<li><span class="admin-attention-n">' + item.n + '</span><span class="admin-attention-text">' + escape(item.text) + '</span>' +
            '<button class="button button--secondary button--small" type="button" data-admin-goto="' + item.view + '" data-admin-goto-section="' + item.section + '">' + escape(item.cta) + '</button></li>'
          ).join('') + '</ul>'
        : '<div class="empty-state"><strong>Nothing is waiting for you</strong><p>New verifications, bookings and review drafts will show up here.</p></div>') +
    '</section>' +
    '<section class="admin-card"><div class="admin-card-head"><h2>Latest enrollments</h2><button class="button button--quiet button--small" type="button" data-admin-goto="trainings" data-admin-goto-section="enrollments">All trainings</button></div>' +
      (recent.length
        ? '<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Trainee</th><th>Training</th><th>Mentor</th><th>Starts</th><th>Status</th></tr></thead><tbody>' +
            recent.map((e) => {
              const p = (e.trainee_profiles || {}).profiles || {};
              const m = e.mentor_profiles || {};
              return '<tr><td data-label="Trainee"><strong>' + escape(p.full_name || p.email || 'Trainee') + '</strong></td><td data-label="Training">' + escape((e.training_offerings || {}).title || 'Training') + '</td><td data-label="Mentor">' + escape(m.display_name || '') + '</td><td data-label="Starts">' + escape(formatDate(e.starts_at)) + '</td><td data-label="Status">' + chip(e.status) + '</td></tr>';
            }).join('') + '</tbody></table></div>'
        : '<div class="empty-state"><strong>No enrollments yet</strong><p>Confirmed bookings appear here.</p></div>') +
    '</section>';

  // People view: searchable trainee directory and mentor list, above the existing mentor registration form.
  const people =
    '<section class="admin-card" data-admin-section="trainee-directory"><div class="admin-card-head"><h2>Trainees</h2><span class="count-badge">' + trainees.length + '</span></div>' +
      '<div class="admin-toolbar"><input type="search" id="admin-trainee-search" placeholder="Search by name, email or university" aria-label="Search trainees"></div>' +
      (trainees.length
        ? '<div class="admin-table-wrap"><table class="admin-table" id="admin-trainee-table"><thead><tr><th>Name</th><th>Email</th><th>University</th><th>Year</th><th>Account</th></tr></thead><tbody>' +
            trainees.map((t) => {
              const p = t.profiles || {};
              const hay = [p.full_name, p.email, t.university_name, t.faculty_name].filter(Boolean).join(' ').toLowerCase();
              return '<tr data-search="' + escape(hay) + '"><td data-label="Name"><strong>' + escape(p.full_name || '—') + '</strong></td><td data-label="Email">' + escape(p.email || '') + '</td><td data-label="University">' + escape([t.university_name, t.faculty_name].filter(Boolean).join(' · ') || '—') + '</td><td data-label="Year">' + escape(t.year_of_study ? 'Year ' + t.year_of_study : '—') + '</td><td data-label="Account"><span class="status-chip status-chip--' + (p.account_status === 'ACTIVE' ? 'good' : 'neutral') + '">' + escape(p.account_status || '—') + '</span></td></tr>';
            }).join('') + '</tbody></table></div><p class="empty-inline" id="admin-trainee-empty" hidden>No trainee matches that search.</p>'
        : '<div class="empty-state"><strong>No trainees yet</strong><p>Trainee accounts appear here after sign-up.</p></div>') +
    '</section>' +
    '<section class="admin-card" data-admin-section="mentor-directory"><div class="admin-card-head"><h2>Mentors</h2><span class="count-badge">' + mentors.length + '</span></div>' +
      (mentors.length
        ? '<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Name</th><th>Title</th><th>Institution</th><th>Directory</th></tr></thead><tbody>' +
            mentors.map((m) => '<tr><td data-label="Name"><strong>' + escape(m.display_name || '—') + '</strong></td><td data-label="Title">' + escape(m.professional_title || '—') + '</td><td data-label="Institution">' + escape(m.institution || '—') + '</td><td data-label="Directory"><span class="status-chip status-chip--' + (m.is_public ? 'good' : 'neutral') + '">' + (m.is_public ? 'Public' : 'Hidden') + '</span></td></tr>').join('') + '</tbody></table></div>'
        : '<div class="empty-state"><strong>No approved mentors yet</strong><p>Register a mentor account below.</p></div>') +
    '</section>';

  function kpi(label, value, note) {
    return '<article class="admin-kpi"><span>' + escape(label) + '</span><strong>' + value + '</strong><small>' + escape(note) + '</small></article>';
  }

  // Build the frame.
  const layout = document.createElement('div');
  layout.className = 'admin-layout';
  const nav = document.createElement('nav');
  nav.className = 'admin-nav';
  nav.setAttribute('aria-label', 'Administration');
  nav.innerHTML = VIEWS.map((view) =>
    '<button type="button" class="admin-nav-item" data-admin-view="' + view.id + '"><span class="admin-nav-icon" aria-hidden="true">' + view.icon + '</span><span class="admin-nav-label">' + escape(view.label) + '</span>' +
    (counts[view.id] ? '<span class="admin-nav-count">' + counts[view.id] + '</span>' : '') + '</button>'
  ).join('');
  const main = document.createElement('div');
  main.className = 'admin-main';
  const header = document.createElement('header');
  header.className = 'admin-header';
  main.appendChild(header);

  const panels = new Map();
  for (const view of VIEWS) {
    const panel = document.createElement('div');
    panel.className = 'admin-panel';
    panel.dataset.adminPanel = view.id;
    panel.hidden = true;
    panels.set(view.id, panel);
    main.appendChild(panel);
  }
  panels.get('overview').innerHTML = overview;
  panels.get('people').insertAdjacentHTML('beforeend', people);
  for (const [key, node] of sections) {
    const target = panels.get(SECTION_VIEW[key]);
    if (target) target.appendChild(node);
  }
  // Advanced JSON tools move into one collapsed group so the logbook view stays readable.
  const advanced = [sections.get('manual-template'), sections.get('manual-versioning')].filter(Boolean);
  if (advanced.length) {
    const group = document.createElement('details');
    group.className = 'admin-advanced-group';
    group.innerHTML = '<summary>Advanced tools: build templates from JSON</summary>';
    advanced.forEach((node) => group.appendChild(node));
    panels.get('logbooks').appendChild(group);
  }

  // Enrollment filter.
  const enrollmentSection = sections.get('enrollments');
  if (enrollmentSection) {
    const bar = document.createElement('div');
    bar.className = 'admin-filter';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Filter enrollments');
    const filters = [['all', 'All'], ['action', 'Needs action'], ['CONFIRMED', 'Confirmed'], ['ACTIVE', 'Active'], ['COMPLETED', 'Completed'], ['CANCELLED', 'Cancelled']];
    bar.innerHTML = filters.map(([key, label], i) => '<button type="button" class="admin-filter-item' + (i === 0 ? ' is-active' : '') + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '" data-admin-enrollment-filter="' + key + '">' + label + '</button>').join('');
    const grid = enrollmentSection.querySelector('.mentor-queue-grid');
    (grid || enrollmentSection.lastElementChild).before(bar);
    bar.addEventListener('click', (event) => {
      const button = event.target.closest('[data-admin-enrollment-filter]');
      if (!button) return;
      bar.querySelectorAll('.admin-filter-item').forEach((item) => {
        item.classList.toggle('is-active', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
      const key = button.dataset.adminEnrollmentFilter;
      enrollmentSection.querySelectorAll('[data-admin-enrollment-card]').forEach((card) => {
        card.hidden = !(key === 'all' || (key === 'action' ? card.dataset.needsAction === 'true' : card.dataset.status === key));
      });
    });
  }

  layout.append(nav, main);
  // Replace the old single-column content.
  [...root.children].forEach((child) => child.remove());
  root.appendChild(layout);
  root.classList.add('admin-dashboard');

  const search = root.querySelector('#admin-trainee-search');
  search?.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    root.querySelectorAll('#admin-trainee-table tbody tr').forEach((row) => {
      const match = !q || row.dataset.search.includes(q);
      row.hidden = !match;
      if (match) shown += 1;
    });
    const empty = root.querySelector('#admin-trainee-empty');
    if (empty) empty.hidden = shown > 0;
  });

  function show(viewId, sectionKey) {
    const view = VIEWS.find((item) => item.id === viewId) || VIEWS[0];
    panels.forEach((panel, id) => { panel.hidden = id !== view.id; });
    nav.querySelectorAll('.admin-nav-item').forEach((item) => {
      const on = item.dataset.adminView === view.id;
      item.classList.toggle('is-active', on);
      if (on) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
      if (on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: Math.max(0, item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2), behavior: 'auto' });
    });
    header.innerHTML = '<p class="eyebrow">ADMIN WORKSPACE</p><h1>' + escape(view.title) + '</h1><p>' + escape(view.note) + '</p>';
    if (location.hash !== '#' + view.id) history.replaceState(null, '', '#' + view.id);
    if (sectionKey && sections.get(sectionKey)) sections.get(sectionKey).scrollIntoView({ block: 'start' });
    else window.scrollTo({ top: 0 });
  }
  nav.addEventListener('click', (event) => {
    const item = event.target.closest('[data-admin-view]');
    if (item) show(item.dataset.adminView);
  });
  root.addEventListener('click', (event) => {
    const link = event.target.closest('[data-admin-goto]');
    if (link) show(link.dataset.adminGoto, link.dataset.adminGotoSection);
  });
  const initial = location.hash.replace('#', '');
  show(VIEWS.some((view) => view.id === initial) ? initial : 'overview');
}
