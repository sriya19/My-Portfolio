// Asks the assistant a set of recruiter questions and prints what it answers.
// Run with: node scripts/assistant-test.mjs  (add --md for a Markdown table)
import { readFile } from 'node:fs/promises';
import { createMatcher } from '../js/assistant.js';

const profile = JSON.parse(await readFile('data/profile.json', 'utf8'));
const { assistant, person, config } = profile;
const projects = profile.projects.filter((p) => !p.flag || config[p.flag] === true);
const projectIntents = projects.map((p) => ({ id: `project-${p.id}`, weight: 5, terms: p.terms, project: p }));
const match = createMatcher([...assistant.intents, ...projectIntents]);
const names = projects.map((p) => p.name);
const fill = (text) => text
  .replace('{email}', person.email).replace('{github}', person.github.replace('https://', ''))
  .replace('{linkedin}', 'LinkedIn').replace('{resume}', 'Resume (PDF)')
  .replace('{projectList}', `She has ${names.length} projects here: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`);

// question, expected intent id
const QUESTIONS = [
  ['Who is Sriya?', 'who'],
  ['What is her current role?', 'current-role'],
  ['How many years of experience does she have?', 'years'],
  ['What did she do at Top Marble & Granite?', 'job-tmg'],
  ['What does she do at Handshake AI?', 'job-handshake'],
  ['Tell me about her time at Infosys', 'job-infosys'],
  ['What did she do as an intern?', 'job-intern'],
  ['Which cloud platforms has she used?', 'cloud'],
  ['Does she have Snowflake experience?', 'snowflake'],
  ['Does she know BigQuery?', 'cloud'],
  ['Has she used Next.js?', 'pipelines'],
  ['Does she use Excel VBA?', 'powerbi'],
  ['Has she worked with MCP?', 'ai'],
  ['Does she know PySpark and Databricks?', 'databricks'],
  ['Does she know Python?', 'python'],
  ['How strong is her SQL?', 'sql'],
  ['What Power BI work has she done?', 'powerbi'],
  ['Has she built RAG systems or other AI work?', 'ai'],
  ['Show me the fraud project', 'project-fraud'],
  ['Tell me about Mindcube', 'project-mindcube'],
  ['Tell me about the clinical question answering project', 'project-clinical-qa'],
  ['What is the IPL project?', 'project-ipl'],
  ['Tell me about the abalone project', 'project-abalone'],
  ['What is her education?', 'education'],
  ['Where is she based?', 'location'],
  ['Is she open to relocation?', 'relocation'],
  ['Can she work remotely or hybrid?', 'remote'],
  ['When can she start?', 'start'],
  ['What is her GitHub?', 'github'],
  ['Can I see her resume?', 'resume'],
  ['How do I contact her?', 'contact'],
  ['Has she used Airflow?', 'airflow'],
  ['Has she used dbt?', 'dbt'],
  ['What salary is she expecting?', 'direct'],
  ['Does she need visa sponsorship?', 'direct'],
  ['Is she authorized to work in the US?', 'direct'],
  ['What is her favorite food?', null],
  ['Does she play chess?', null],
  ['Has she led a team?', 'leadership'],
  ['How does she handle data quality?', 'data-quality'],
  ['hi', 'hello'],
  ['Are you a real AI?', 'meta'],
  ['Which projects can I try?', 'projects'],
  ['What are her top skills?', 'skills'],
  ['Tell me about Stone Dash', null],
  ['Which historical period does she like?', null],
  ['Is this thing any good?', null],
];

const md = process.argv.includes('--md');
let wrong = 0;
for (const [question, expected] of QUESTIONS) {
  const intent = match(question);
  const id = intent ? intent.id : null;
  const ok = id === expected;
  if (!ok) wrong++;
  const p = intent?.project;
  const answer = !intent ? fill(assistant.fallback)
    : p ? [`${p.name}. ${p.context}. ${p.oneLine}`, p.results, p.notice].filter(Boolean).join(' ')
      : fill(intent.answer);
  if (md) console.log(`| ${question} | ${answer} |`);
  else console.log(`${ok ? 'ok  ' : 'MISS'} [${id}] ${question}\n       ${answer}\n`);
}
console.log(`${QUESTIONS.length - wrong} of ${QUESTIONS.length} matched the expected answer`);
process.exit(wrong ? 1 : 0);
