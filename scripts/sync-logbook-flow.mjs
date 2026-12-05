#!/usr/bin/env node
// Applies the shared MENTORO Flow mobile layer (shared/logbook-flow) to every logbook in both trees.
// Multi-file logbooks get flow.css and flow.js copies next to style.css and are linked from index.html.
// Single-file logbooks get the same code inlined between marker comments before </body>.
// Usage: node scripts/sync-logbook-flow.mjs          writes
//        node scripts/sync-logbook-flow.mjs --check  fails when anything is out of date
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const css = fs.readFileSync(path.join(root, "shared/logbook-flow/flow.css"), "utf8");
const js = fs.readFileSync(path.join(root, "shared/logbook-flow/flow.js"), "utf8");
const trees = ["public/logbooks", "vercel-logbooks"];
// The college ophthalmology logbook is a private copy and is deliberately NOT synced: it keeps its own Flow files unchanged.
const multi = ["anesthesia-icu", "cardiology", "neurology", "orthopedics", "gastroenterology", "obgyn", "ent", "ophthalmology-student", "ophthalmology-clinical", "pediatric-surgery",
  "dermatology",
  "emergency-medicine",
  "urology",
  "psychiatry",
  "radiology",
  "nephrology",
  "pulmonology",
  "endocrinology-and-diabetes",
  "rheumatology",
  "hematology",
  "infectious-diseases"];
const single = ["general-surgery", "medical-oncology", "pediatrics"];
const problems = [];
const START = "<!--mentoro-flow:start-->";
const END = "<!--mentoro-flow:end-->";

function write(file, text) {
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (current === text) return;
  if (check) { problems.push(`${path.relative(root, file)} is out of date`); return; }
  fs.writeFileSync(file, text);
}

for (const tree of trees) {
  for (const slug of multi) {
    const dir = path.join(root, tree, slug);
    write(path.join(dir, "flow.css"), css);
    write(path.join(dir, "flow.js"), js);
    const file = path.join(dir, "index.html");
    let html = fs.readFileSync(file, "utf8");
    const link = '<link rel="stylesheet" href="./flow.css">';
    const script = '<script src="./flow.js" defer></script>';
    if (!html.includes(link)) html = html.replace(/(<link rel="stylesheet" href="\.\/style\.css">)/, `$1\n  ${link}`);
    if (!html.includes(script)) html = html.replace(/(<script src="\.\/app\.js" defer><\/script>)/, `$1\n${script}`);
    if (!html.includes(link) || !html.includes(script)) problems.push(`${tree}/${slug}/index.html could not be linked`);
    write(file, html);
  }
  for (const slug of single) {
    const file = path.join(root, tree, slug, "index.html");
    let html = fs.readFileSync(file, "utf8");
    const block = `${START}\n<style id="mentoro-flow-css">\n${css}</style>\n<script id="mentoro-flow-js">\n${js}</script>\n${END}\n`;
    const re = new RegExp(`${START}[\\s\\S]*?${END}\\n?`);
    if (re.test(html)) html = html.replace(re, () => block);
    else html = html.replace("</body>", () => `${block}</body>`);
    if (!html.includes(START)) problems.push(`${tree}/${slug}/index.html has no </body>`);
    write(file, html);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error("Run: node scripts/sync-logbook-flow.mjs");
  process.exit(1);
}
console.log(check ? "MENTORO Flow copies are in sync." : "MENTORO Flow applied to all logbooks.");
