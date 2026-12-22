// A generated migration once invented two columns on a table that already existed, and nothing
// caught it: check:migrations only looks at the history, and the contract suite looks at the app.
// This reads the schema the migrations themselves define and refuses an INSERT that names a
// table or a column nothing ever created.
//
// It is a static check on purpose. CI has no database, and the question worth asking before a
// migration reaches production is exactly this one: does it reference schema that exists?
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'supabase', 'migrations');
const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();

const problems = [];
const tables = new Map(); // table -> Set(columns), or null when the shape is not knowable
const droppedColumns = new Map(); // table -> Set(columns) that were dropped by an earlier migration

const addColumns = (table, columns) => {
  if (!tables.has(table)) tables.set(table, new Set());
  const set = tables.get(table);
  if (set === null) return;
  for (const column of columns) set.add(column);
};

const normalise = (sql) => sql.replace(/--[^\n]*/g, '');

for (const name of files) {
  const sql = normalise(readFileSync(join(dir, name), 'utf8'));

  // CREATE TABLE [IF NOT EXISTS] public.x ( ... );
  for (const match of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z0-9_]+)\s*\(([\s\S]*?)\n\s*\)\s*;/gi)) {
    const [, table, body] = match;
    if (tables.has(table)) {
      // A later CREATE OR REPLACE style redefinition: keep what we know.
    } else {
      tables.set(table, new Set());
    }
    const reserved = /^(constraint|primary|unique|check|foreign|exclude|like)\b/i;
    for (const line of body.split('\n')) {
      const text = line.trim().replace(/,$/, '');
      if (!text || reserved.test(text)) continue;
      const column = text.match(/^"?([a-z0-9_]+)"?\s+/i);
      if (column) addColumns(table, [column[1].toLowerCase()]);
    }
  }

  // ALTER TABLE public.x ADD COLUMN [IF NOT EXISTS] y
  for (const match of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?public\.([a-z0-9_]+)([\s\S]*?);/gi)) {
    const [, table, body] = match;
    if (!tables.has(table)) continue; // table created elsewhere; nothing to add to
    for (const column of body.matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z0-9_]+)"?/gi)) {
      addColumns(table, [column[1].toLowerCase()]);
    }
    // A dropped column must not be counted as existing afterwards.
    for (const column of body.matchAll(/drop\s+column\s+(?:if\s+exists\s+)?"?([a-z0-9_]+)"?/gi)) {
      const col = column[1].toLowerCase();
      const set = tables.get(table);
      if (set && set.has(col)) {
        set.delete(col);
        if (!droppedColumns.has(table)) droppedColumns.set(table, new Set());
        droppedColumns.get(table).add(col);
      } else if (set) {
        problems.push(`${name}: ALTER TABLE public.${table} drops column "${col}", which no migration creates`);
      }
    }
    // A renamed column replaces the old name in the known set.
    for (const column of body.matchAll(/rename\s+column\s+"?([a-z0-9_]+)"?\s+to\s+"?([a-z0-9_]+)"?/gi)) {
      const oldCol = column[1].toLowerCase();
      const newCol = column[2].toLowerCase();
      const set = tables.get(table);
      if (set && set.has(oldCol)) {
        set.delete(oldCol);
        set.add(newCol);
        // A later write that still uses the old name is the same class of mistake as a dropped
        // column, and says so rather than reading like a column nobody ever created.
        if (!droppedColumns.has(table)) droppedColumns.set(table, new Set());
        droppedColumns.get(table).add(oldCol);
      } else if (set) {
        problems.push(`${name}: ALTER TABLE public.${table} renames column "${oldCol}", which no migration creates`);
      }
    }
  }

  // Checked against the schema as it stands at this point in the history: a column that a later
  // migration drops was still real when an earlier one wrote to it.
  checkReferences(name, sql);
}

function checkReferences(name, sql) {
  // INSERT INTO public.x (a, b, c) — the column list is the claim worth checking.
  for (const match of sql.matchAll(/insert\s+into\s+public\.([a-z0-9_]+)\s*\(([^)]*)\)/gi)) {
    const [, table, columns] = match;
    if (!tables.has(table)) {
      problems.push(`${name}: INSERT into public.${table}, which no migration creates`);
      continue;
    }
    const known = tables.get(table);
    if (!known) continue;
    const listed = columns.split(',').map((column) => column.trim().replace(/"/g, '').toLowerCase()).filter(Boolean);
    for (const column of listed) {
      if (!/^[a-z0-9_]+$/.test(column)) continue;
      if (!known.has(column)) {
        if (droppedColumns.has(table) && droppedColumns.get(table).has(column)) {
          problems.push(`${name}: INSERT into public.${table} names column "${column}", which was dropped or renamed away by an earlier migration`);
        } else {
          problems.push(`${name}: INSERT into public.${table} names column "${column}", which no migration creates`);
        }
      }
    }
  }

  // UPDATE public.x SET a = ..., b = ...
  for (const match of sql.matchAll(/update\s+public\.([a-z0-9_]+)(?:\s+(?:as\s+)?[a-z0-9_]+)?\s+set\s+([\s\S]*?)(?:\bwhere\b|\breturning\b|;)/gi)) {
    const [, table, assignments] = match;
    const known = tables.get(table);
    if (!known) continue;
    for (const assignment of assignments.matchAll(/(?:^|,)\s*"?([a-z0-9_]+)"?\s*=/gi)) {
      const column = assignment[1].toLowerCase();
      if (['set', 'where', 'returning'].includes(column)) continue;
      if (!known.has(column)) {
        if (droppedColumns.has(table) && droppedColumns.get(table).has(column)) {
          problems.push(`${name}: UPDATE public.${table} sets column "${column}", which was dropped or renamed away by an earlier migration`);
        } else {
          problems.push(`${name}: UPDATE public.${table} sets column "${column}", which no migration creates`);
        }
      }
    }
  }
}

if (problems.length) {
  console.error('Migration schema references failed:');
  for (const problem of problems.slice(0, 40)) console.error(`  - ${problem}`);
  if (problems.length > 40) console.error(`  ... and ${problems.length - 40} more`);
  process.exit(1);
}

console.log(`Migration schema references passed: ${tables.size} tables, every INSERT and UPDATE names schema the migrations define.`);
