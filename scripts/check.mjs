// Repo checks that must pass before the site is shown or published:
// no em dashes, no restricted data, no keys, no placeholder text, no phone
// number, none of the skills or repositories that must not appear.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', '__pycache__', '.venv']);
const TEXT = /\.(html|css|js|mjs|cjs|json|md|txt|xml|vtt|svg|py|sh|csv|yml|yaml|names)$/i;
// Third-party data kept as published, and generated numbers. Checked for keys and names only.
const UPSTREAM = [/^repos\/abalone-age-prediction\/data\//, /^demos\/mindcube\/build\/catalog_raw\.json$/, /^package-lock\.json$/, /^demos\/shared\/models\/.*\/vocab\.txt$/];
const SELF = 'scripts/check.mjs';

async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else out.push(full.split(path.sep).join('/'));
  }
  return out;
}

const files = await walk('.');
const profile = JSON.parse(await readFile('data/profile.json', 'utf8'));
const problems = [];
const notes = [];
const add = (list, rule, file, detail) => list.push({ rule, file, detail });
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

const secretPatterns = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['Google key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{30,}\b/],
  ['API key', /\bsk-[A-Za-z0-9_-]{20,}\b/],
  ['hard-coded secret', /\b(api[_-]?key|secret|passwd|password|access[_-]?token)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i],
];
const placeholderPatterns = [/lorem ipsum/i, /\bTODO\b/, /\bFIXME\b/, /\bTBD\b/, /coming soon/i, /your name here/i, /\bexample\.com\b/i, /\bxxx+\b/i];
const bannedRepos = ['TMG_Dashboard', 'tixlytics-bid-engine', 'RideAI', 'Project-Paraview', 'MentalHealth_Metadata_and_Insight_Generation', 'Clinical-Question-Answering-Model-using-MIMIC-III-LLMs'];
const pages = (f) => /\.html$/.test(f) || f === 'data/profile.json' || /^js\//.test(f) || /^demos\/[^/]+\/[^/]+\.js$/.test(f);

for (const file of files) {
  if (/mimic/i.test(file)) add(problems, 'file name mentions MIMIC', file, '');
  if (!TEXT.test(file) || file === SELF) continue;
  const text = await readFile(file, 'utf8');
  const upstream = UPSTREAM.some((re) => re.test(file));

  for (const [name, re] of secretPatterns) {
    const m = re.exec(text);
    if (m) add(problems, `possible ${name}`, file, `line ${lineOf(text, m.index)}`);
  }
  for (const repo of bannedRepos) {
    const at = text.indexOf(repo);
    if (at >= 0) add(problems, 'names a repository that must not appear', file, `${repo}, line ${lineOf(text, at)}`);
  }
  if (/github\.com\/sriya19\/Sriya(?![\w-])/.test(text)) add(problems, 'links the repository "Sriya"', file, '');
  if (upstream) continue;

  for (const m of text.matchAll(/\u2014/g)) add(problems, 'em dash', file, `line ${lineOf(text, m.index)}`);
  if (/\u2013/.test(text)) add(notes, 'en dash (allowed, listed for review)', file, `${[...text.matchAll(/\u2013/g)].length} found`);
  if (/&mdash;|&#8212;|&#x2014;/i.test(text)) add(problems, 'em dash entity', file, '');
  for (const m of text.matchAll(/mimic/gi)) add(notes, 'mentions MIMIC (must be a plain mention, never data or a link)', file, `line ${lineOf(text, m.index)}: ${text.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' ')}`);

  if (pages(file)) {
    for (const re of placeholderPatterns) {
      const m = re.exec(text);
      if (m) add(problems, 'placeholder text', file, `"${m[0]}", line ${lineOf(text, m.index)}`);
    }
    const phone = /(?<![\d.])(?:\+?1[\s.-])?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\d.])/.exec(text);
    if (phone) add(problems, 'possible phone number', file, `"${phone[0]}", line ${lineOf(text, phone.index)}`);
    if (/https?:\/\/(localhost|127\.0\.0\.1)/.test(text)) add(problems, 'link to localhost', file, '');
  }
  if (file === 'index.html' || file === 'data/profile.json') {
    // In the data file, only what a visitor can read counts: the assistant's
    // matching terms may name these languages so it can say she does not claim them.
    const shown = { ...profile, assistant: { ...profile.assistant, intents: profile.assistant.intents.map(({ terms, ...rest }) => rest) } };
    const visible = file === 'index.html' ? text.replace(/<script[\s\S]*?<\/script>/g, '') : JSON.stringify(shown);
    for (const [name, re] of [['Java', /\bJava\b(?!Script)/], ['C++', /C\+\+/], ['TypeScript', /TypeScript/i]]) {
      if (re.test(visible)) add(problems, `lists ${name}`, file, '');
    }
  }
  if (file === 'index.html' && profile.config.showStoneDash !== true && /stone\s*dash/i.test(text)) add(problems, 'Stone Dash is visible while its flag is off', file, '');
}

// Stone Dash must never be tied to an employer, wherever it is mentioned.
const stone = profile.projects.find((p) => p.id === 'stone-dash');
if (stone && /top marble|tmg|infosys|handshake/i.test(JSON.stringify(stone))) add(problems, 'Stone Dash entry names an employer', 'data/profile.json', '');

const show = (title, list) => {
  console.log(`\n${title}: ${list.length}`);
  for (const p of list) console.log(`  ${p.rule}  ${p.file}${p.detail ? '  (' + p.detail + ')' : ''}`);
};
console.log(`Checked ${files.length} files.`);
show('Problems', problems);
show('Notes for review', notes);
process.exit(problems.length ? 1 : 0);
