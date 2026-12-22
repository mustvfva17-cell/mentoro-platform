import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const tmpRoot = mkdtempSync(join(tmpdir(), 'migration-schema-refs-test-'));
const migrationsDir = join(tmpRoot, 'supabase', 'migrations');
const scriptPath = join(tmpRoot, 'check-migration-schema-refs.mjs');

try {
  mkdirSync(migrationsDir, { recursive: true });
  copyFileSync('scripts/check-migration-schema-refs.mjs', scriptPath);

  const cases = [
    {
      name: 'case 1: valid schema',
      files: {
        '001_create_t.sql': 'create table public.t (\n  a uuid primary key,\n  b text,\n  c text\n);'
      },
      expectExit: 0,
      expectOutput: null
    },
    {
      name: 'case 2: dropped column referenced',
      files: {
        '001_create_t.sql': 'create table public.t (\n  a uuid primary key,\n  b text,\n  c text\n);',
        '002_drop_b.sql': 'alter table public.t drop column b;',
        '003_insert_b.sql': 'insert into public.t (a, b) values (gen_random_uuid(), 1);'
      },
      expectExit: 1,
      expectOutput: 'which was dropped or renamed away by an earlier migration'
    },
    {
      name: 'case 3: renamed column referenced',
      files: {
        '001_create_t.sql': 'create table public.t (\n  a uuid primary key,\n  b text,\n  c text\n);',
        '002_rename_c.sql': 'alter table public.t rename column c to d;',
        '003_update_c.sql': 'update public.t set c = 1 where a is not null;'
      },
      expectExit: 1,
      expectOutput: 'which was dropped or renamed away by an earlier migration'
    },
    {
      name: 'case 4: unknown column referenced',
      files: {
        '001_create_t.sql': 'create table public.t (\n  a uuid primary key,\n  b text,\n  c text\n);',
        '002_drop_zzz.sql': 'alter table public.t drop column zzz;'
      },
      expectExit: 1,
      expectOutput: 'which no migration creates'
    }
  ];

  const failures = [];

  for (const testCase of cases) {
    // Clean migrations dir
    for (const f of Object.keys(testCase.files)) {
      writeFileSync(join(migrationsDir, f), testCase.files[f]);
    }

    let exitCode = 0;
    let output = '';
    try {
      output = execFileSync(process.execPath, [scriptPath], {
        cwd: tmpRoot,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      });
    } catch (err) {
      exitCode = err.status;
      output = (err.stdout || '') + (err.stderr || '');
    }

    const exitOk = testCase.expectExit === 0 ? exitCode === 0 : exitCode !== 0;
    const outputOk = testCase.expectOutput === null || output.includes(testCase.expectOutput);

    if (!exitOk || !outputOk) {
      failures.push({
        name: testCase.name,
        exitCode,
        expectedExit: testCase.expectExit,
        output,
        expectedOutput: testCase.expectOutput
      });
    }

    // Clean up files for next case
    for (const f of Object.keys(testCase.files)) {
      try {
        rmSync(join(migrationsDir, f));
      } catch {}
    }
  }

  if (failures.length > 0) {
    for (const f of failures) {
      console.error(`FAIL: ${f.name}`);
      console.error(`  exit code: ${f.exitCode} (expected ${f.expectedExit === 0 ? '0' : 'non-zero'})`);
      if (f.expectedOutput) {
        console.error(`  expected output to contain: ${f.expectedOutput}`);
      }
      console.error(`  actual output: ${f.output.trim()}`);
    }
    process.exit(1);
  }

  console.log('Migration schema refs self-test passed: 4 cases');
} finally {
  rmSync(tmpRoot, { recursive: true, force: true });
}
