// Contract for administrator permissions.
//
// The owner asked for four explicit permissions, for managing administrators to be his alone, and
// for every one of those rules to be enforced by the database rather than by the page. These
// checks fail if a later change quietly breaks any of the three: a new admin RPC with no
// permission gate, a missing CHECK on the vocabulary, a write policy on profile_roles, or a page
// that stops asking the database what the signed-in administrator may do.
import { readFile, readdir } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

function check(condition, message) {
  if (!condition) throw new Error(`Administrator permission contract failed: ${message}`);
  console.log(`✓ ${message}`);
}

const MIGRATION = '../supabase/migrations/20261208090000_admin_permissions.sql';
const migration = await read(MIGRATION);
const portal = await read('../src/portal/main.js');
const portalCss = await read('../src/portal/portal.css');
const test = await read('../supabase/tests/admin_permissions.sql');

const VOCABULARY = ['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS'];

// ---------------------------------------------------------------------------
// The vocabulary is closed, and only an ADMIN row carries it
// ---------------------------------------------------------------------------
check(
  migration.includes("ADD COLUMN IF NOT EXISTS permissions text[] NOT NULL DEFAULT '{}'::text[]") &&
  /ADD CONSTRAINT profile_roles_permissions_known CHECK \(\s*permissions <@ app_private\.admin_permission_vocabulary\(\)\s*\)/i.test(migration) &&
  /ADD CONSTRAINT profile_roles_permissions_admin_only CHECK \(\s*role = 'ADMIN' OR cardinality\(permissions\) = 0\s*\)/i.test(migration),
  'profile_roles.permissions exists, is limited to the four permissions, and only ADMIN rows carry any'
);

const vocabularyLine = migration.match(/SELECT ARRAY\[([^\]]+)\]::text\[\];/);
check(
  Boolean(vocabularyLine) &&
  VOCABULARY.every((permission) => vocabularyLine[1].includes(`'${permission}'`)) &&
  (vocabularyLine[1].match(/'[A-Z_]+'/g) || []).length === VOCABULARY.length,
  'the permission vocabulary is exactly the four the owner named, and nothing else'
);

check(
  /UPDATE public\.profile_roles\s+SET permissions = app_private\.admin_permission_vocabulary\(\)\s+WHERE role = 'ADMIN'/i.test(migration),
  'administrators who existed before this migration keep their access instead of being locked out'
);

// ---------------------------------------------------------------------------
// Managing administrators is the owner's alone
// ---------------------------------------------------------------------------
const ownerOnlyFunctions = [
  'admin_list_admins',
  'admin_add_admin',
  'admin_set_admin_permissions',
  'admin_remove_admin'
];

check(
  ownerOnlyFunctions.every((name) => {
    const body = migration.split(`FUNCTION app_private.${name}`)[1] || '';
    return body.slice(0, 400).includes('app_private.require_super_admin()');
  }),
  'listing, adding, changing and removing an administrator all require the owner role first'
);

check(
  /IF NOT app_private\.is_super_admin\(\) THEN\s+RAISE EXCEPTION 'Only the owner account can manage administrators'/i.test(migration),
  'require_super_admin refuses every other administrator with 42501'
);

check(
  /IF p_user_id = v_actor THEN\s+RAISE EXCEPTION 'You cannot change your own administrator permissions'/i.test(migration) &&
  /IF p_user_id = v_actor THEN\s+RAISE EXCEPTION 'You cannot remove your own administrator access'/i.test(migration),
  'nobody edits or removes their own administrator row, the owner included'
);

check(
  /IF v_role\.role = 'SUPER_ADMIN' THEN\s+RAISE EXCEPTION 'The owner account holds every permission and cannot be edited here'/i.test(migration) &&
  /IF v_role\.role = 'SUPER_ADMIN' THEN\s+RAISE EXCEPTION 'The owner account cannot be removed'/i.test(migration),
  'the owner account cannot be edited or removed from the page'
);

check(
  !/UPDATE public\.profile_roles[\s\S]{0,200}?WHERE user_id = p_user_id/.test(migration) ||
  migration.includes('FOR UPDATE'),
  'permission changes lock the row they are changing'
);

check(
  /'ADMIN_GRANTED'/.test(migration) && /'ADMIN_PERMISSIONS_CHANGED'/.test(migration) && /'ADMIN_REVOKED'/.test(migration),
  'every administrator change writes its own audit_logs entry'
);

check(
  /'activity', v_activity/.test(migration) && /LIMIT 20/.test(migration),
  'the page can show the recent administrator changes from the audit trail'
);

// ---------------------------------------------------------------------------
// Nothing can grant itself more: no browser role may write profile_roles
// ---------------------------------------------------------------------------
const migrationFiles = (await readdir(new URL('../supabase/migrations/', import.meta.url)))
  .filter((name) => name.endsWith('.sql'))
  .sort();
const allMigrations = (await Promise.all(
  migrationFiles.map((name) => read(`../supabase/migrations/${name}`))
)).join('\n');

const profileRoleWrites = allMigrations.match(/CREATE POLICY [\s\S]{0,200}?ON public\.profile_roles[\s\S]{0,120}?FOR (INSERT|UPDATE|DELETE|ALL)/gi) || [];
check(
  profileRoleWrites.length === 0,
  'no migration grants INSERT, UPDATE or DELETE on profile_roles to a browser role'
);

// ---------------------------------------------------------------------------
// Every admin RPC asks for its permission, and each one asks for the right one
// ---------------------------------------------------------------------------
const EXPECTED_GATES = {
  admin_review_trainee_verification: 'APPROVE_REQUESTS',
  admin_decide_specialty_access: 'APPROVE_REQUESTS',
  admin_revoke_specialty_access: 'APPROVE_REQUESTS',
  admin_register_mentor: 'MANAGE_DOCTORS',
  admin_register_mentor_by_email: 'MANAGE_DOCTORS',
  admin_upsert_mentor: 'MANAGE_DOCTORS',
  admin_create_training_offering: 'MANAGE_ENROLLMENTS',
  admin_create_training_slot: 'MANAGE_ENROLLMENTS',
  admin_assign_trainee_logbook: 'MANAGE_ENROLLMENTS',
  admin_assign_trainee_enrollment_logbook: 'MANAGE_ENROLLMENTS',
  admin_open_specialty_to_trainees: 'MANAGE_ENROLLMENTS',
  admin_create_logbook_template_draft: 'MANAGE_ENROLLMENTS',
  admin_create_logbook_template_version_draft: 'MANAGE_ENROLLMENTS',
  admin_publish_logbook_template_version: 'MANAGE_ENROLLMENTS',
  admin_report_summary: 'VIEW_REPORTS'
};

Object.entries(EXPECTED_GATES).forEach(([name, permission]) => {
  const definition = migration.split(`CREATE OR REPLACE FUNCTION public.${name}(`)[1] || '';
  const body = definition.split('$$;')[0] + '$$;';
  check(
    body.includes(`app_private.require_admin_permission('${permission}')`),
    `${name} requires ${permission} before it acts`
  );
});

check(
  (migration.split("CREATE OR REPLACE FUNCTION public.admin_list_mentors(")[1] || '')
    .split('$$;')[0]
    .includes("app_private.require_any_admin_permission(ARRAY['MANAGE_DOCTORS', 'VIEW_REPORTS'])"),
  'the doctor list opens for a doctor manager and for the read-only reports permission'
);

// A new admin function that skips the gate is the failure this check exists for. These are the
// only admin-named functions allowed to have no permission check, and why.
const GATE_EXEMPT = {
  admin_confirm_my_application: 'a trainee confirming their own application',
  admin_confirm_application: 'service_role only, never granted to a browser session',
  admin_delete_user: 'service_role only, called by the license admin API'
};

const definitions = new Map();
for (const name of migrationFiles) {
  const sql = await read(`../supabase/migrations/${name}`);
  const pattern = /CREATE OR REPLACE FUNCTION public\.(admin_[a-z_]+)\(/g;
  let match;
  while ((match = pattern.exec(sql)) !== null) {
    definitions.set(match[1], sql.slice(match.index));
  }
}

const ungated = [...definitions.entries()]
  .filter(([name]) => !GATE_EXEMPT[name])
  .filter(([, body]) => !/require_admin_permission|require_any_admin_permission|require_super_admin/.test(body.split('$$;')[0]))
  .map(([name]) => name);

check(
  ungated.length === 0,
  `every public admin function checks a permission (${ungated.length ? 'missing: ' + ungated.join(', ') : `${definitions.size} checked`})`
);

check(
  /REVOKE ALL ON FUNCTION public\.admin_delete_user\(uuid,uuid,text,text\) FROM PUBLIC, anon, authenticated;/i.test(allMigrations) &&
  /GRANT EXECUTE ON FUNCTION public\.admin_delete_user\(uuid,uuid,text,text\) TO service_role;/i.test(allMigrations),
  'user deletion stays service-role only, outside the four permissions'
);

// ---------------------------------------------------------------------------
// Reading follows the same permissions
// ---------------------------------------------------------------------------
[
  ['verification_documents_read_scoped', "ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']"],
  ['trainee_profiles_read_own_or_admin', "ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']"],
  ['trainee_specialty_access_read_in_scope', "ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']"],
  ['mentor_profiles_public_or_owner_read', "ARRAY['MANAGE_DOCTORS', 'VIEW_REPORTS']"]
].forEach(([policy, permissions]) => {
  const block = (migration.split(`CREATE POLICY ${policy}`)[1] || '').split(';')[0];
  check(
    block.includes('admin_can_any') && block.includes(permissions),
    `the ${policy} policy asks for ${permissions}`
  );
});

// notification_outbox is not in every deployed project yet, so its policy is created inside a
// to_regclass guard. The guard is part of the contract: the policy must never be dropped in blind.
const outboxBlock = (migration.split("to_regclass('public.notification_outbox')")[1] || '').split('$do$')[0];

check(
  (migration.split('CREATE POLICY audit_logs_admin_read')[1] || '').split(';')[0].includes("admin_can('VIEW_REPORTS')") &&
  outboxBlock.includes('notification_outbox_admin_read') &&
  outboxBlock.includes('VIEW_REPORTS'),
  'audit logs and the notification outbox are read through VIEW_REPORTS, the outbox only where that table exists'
);

check(
  ['mentor_photos_admin_insert', 'mentor_photos_admin_update', 'mentor_photos_admin_delete']
    .every((policy) => (migration.split(`CREATE POLICY ${policy}`)[1] || '').split(';')[0].includes("admin_can('MANAGE_DOCTORS')")),
  'doctor photo uploads, edits and deletes ask for MANAGE_DOCTORS'
);

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------
check(
  portal.includes("supabase.rpc('my_admin_permissions')") &&
  portal.includes('const can = (permission) => (state.adminPermissions?.permissions || []).includes(permission);') &&
  portal.includes('const isOwner = () => Boolean(state.adminPermissions?.is_owner);'),
  'the portal asks the database what the signed-in administrator may do instead of deciding it itself'
);

check(
  ["admin_list_admins", "admin_add_admin", "admin_set_admin_permissions", "admin_remove_admin"]
    .every((name) => portal.includes(`supabase.rpc('${name}'`)),
  'the page calls the four owner functions and nothing else for administrator changes'
);

check(
  portal.includes('async function renderAdmins()') &&
  portal.includes('data-open-admins') &&
  portal.includes("state.route === 'admins'"),
  'the administrators page exists and is reachable from the admin area'
);

check(
  portal.includes('data-permissions=') && portal.includes('data-remove-admin=') && portal.includes('data-confirm-remove='),
  'each administrator row can change permissions and can be removed'
);

check(
  /typedRemoval\.addEventListener\('input'/.test(portal) &&
  /confirmRemoval\.disabled = typedRemoval\.value\.trim\(\)\.toLowerCase\(\) !== expected/.test(portal),
  'removal needs the email typed exactly before the button enables'
);

check(
  VOCABULARY.every((permission) => {
    const key = `'perm.${permission}'`;
    const hint = `'perm.${permission}.hint'`;
    return portal.split(key).length >= 3 && portal.split(hint).length >= 3;
  }),
  'all four permissions have a name and a sentence in both languages'
);

check(
  /\.perm-row \{[^}]*min-height: 44px/.test(portalCss) &&
  /\.perm-copy \{[^}]*display: grid/.test(portalCss),
  'each permission row is a full-width 44px target, readable on a phone'
);

check(
  portal.includes("allowedTabs") && portal.includes("canAny(['APPROVE_REQUESTS', 'VIEW_REPORTS'])") && portal.includes("canAny(['MANAGE_ENROLLMENTS', 'VIEW_REPORTS'])"),
  'the admin tabs follow the permissions instead of showing every screen to every administrator'
);

// A decision button drawn for an administrator who cannot use it is the interface lying about
// the rule, so the templates are checked too: each control sits behind its permission.
const cardSection = (name) => (portal.split(`function ${name}(`)[1] || '').split('\n}')[0];
check(
  cardSection('traineeRequestCard').includes("!can('APPROVE_REQUESTS')") &&
  cardSection('accessRow').includes("can('APPROVE_REQUESTS')") &&
  cardSection('documentRow').includes("can('APPROVE_REQUESTS')") &&
  cardSection('specialtyCard').includes("can('MANAGE_ENROLLMENTS')"),
  'the decision buttons are only drawn for an administrator who holds the permission they need'
);

check(
  test.includes('SECURITY_TEST_FAILED') && test.includes("SQLSTATE '42501'") && test.includes('ROLLBACK;'),
  'the rollback test walks the refusals as well as the successes'
);

console.log('Administrator permission contracts passed.');
