// "Ask Sriya's portfolio": a small guide with prewritten answers.
// Every answer lives in data/profile.json, the same file the page is built
// from. Questions are matched on whole words and phrases, never on letters
// inside other words, and the best match wins.

const STOP = new Set(('a an the is are was were be been am do does did has have had she her hers he his him they them their you your yours i me my we us our it its ' +
  'to of in on for with at by from and or but if so as than then that this these those there here what which tell about please can could would should will ' +
  'any some more much many very really just also too get got give show see know known sriya pothula').split(' '));

const stem = (word) => {
  let w = word.replace(/'s$/, '');
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
};

const tokens = (text, keepStops = false) => text
  .toLowerCase()
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[^a-z0-9+#/'\-\s]/g, ' ')
  .split(/\s+/)
  .map((w) => w.replace(/^['\-/]+|['\-/]+$/g, ''))
  .filter((w) => w && (keepStops || !STOP.has(w)))
  .map(stem);

function compile(intent) {
  return {
    ...intent,
    weight: intent.weight || 2,
    compiled: intent.terms.map((term) => tokens(term, true)).filter((t) => t.length),
  };
}

function hasPhrase(words, phrase) {
  outer: for (let i = 0; i <= words.length - phrase.length; i++) {
    for (let j = 0; j < phrase.length; j++) if (words[i + j] !== phrase[j]) continue outer;
    return true;
  }
  return false;
}

export function createMatcher(intents) {
  const compiled = intents.map(compile);
  return function match(question) {
    const all = tokens(question, true);
    const content = new Set(tokens(question));
    let best = null;
    for (const intent of compiled) {
      let top = 0;
      let hits = 0;
      for (const term of intent.compiled) {
        const found = term.length === 1 ? content.has(term[0]) || (STOP.has(term[0]) && all.includes(term[0]) && all.length <= 2) : hasPhrase(all, term);
        if (!found) continue;
        hits++;
        top = Math.max(top, intent.weight + (term.length - 1));
      }
      if (!hits) continue;
      const score = top + (hits - 1) * 0.5;
      if (!best || score > best.score) best = { intent, score };
    }
    return best && best.score >= 2 ? best.intent : null;
  };
}

export async function startAssistant({ state, openProject, announce }) {
  let profile;
  try {
    const response = await fetch('data/profile.json');
    profile = await response.json();
  } catch { return; }
  const { assistant, person, config } = profile;
  const projects = profile.projects.filter((p) => !p.flag || config[p.flag] === true);

  const listNames = projects.map((p) => p.name);
  const projectList = `She has ${listNames.length} projects here: ${listNames.slice(0, -1).join(', ')} and ${listNames[listNames.length - 1]}.`;
  const projectIntents = projects.map((p) => ({
    id: `project-${p.id}`,
    weight: 5,
    terms: p.terms || [p.name],
    project: p,
    next: ['Which projects can I try?', 'What AI work has she done?', 'How do I contact her?'],
  }));
  const match = createMatcher([...assistant.intents, ...projectIntents]);
  const root = document.documentElement;

  // ----- Panel
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.className = 'btn btn--primary assistant-launch';
  launch.setAttribute('aria-haspopup', 'dialog');
  launch.setAttribute('aria-expanded', 'false');
  launch.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-chat"></use></svg><span class="assistant-launch__text">${assistant.title}</span>`;
  launch.setAttribute('aria-label', assistant.title);

  const panel = document.createElement('section');
  panel.className = 'assistant';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'assistantTitle');
  panel.innerHTML = `
    <header class="assistant__head">
      <div><h2 id="assistantTitle"></h2><p></p></div>
      <button type="button" class="icon-btn" aria-label="Close the assistant"><svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg></button>
    </header>
    <div class="assistant__log" role="log" aria-live="polite" tabindex="0" aria-label="Conversation"></div>
    <div class="assistant__suggest" role="group" aria-label="Suggested questions"></div>
    <form class="assistant__form">
      <label class="visually-hidden" for="assistantInput">Your question</label>
      <input id="assistantInput" type="text" autocomplete="off" maxlength="200" placeholder="Ask about her work, skills or projects">
      <button type="submit" class="icon-btn" aria-label="Send question"><svg class="icon" aria-hidden="true"><use href="#i-send"></use></svg></button>
    </form>`;
  panel.querySelector('h2').textContent = assistant.title;
  panel.querySelector('header p').textContent = assistant.note;
  document.body.append(launch, panel);

  const log = panel.querySelector('.assistant__log');
  const suggest = panel.querySelector('.assistant__suggest');
  const form = panel.querySelector('form');
  const input = panel.querySelector('input');
  const asked = new Set();

  const link = (href, text, external) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (external) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  };
  const fills = {
    email: () => link(`mailto:${person.email}`, person.email),
    github: () => link(person.github, person.github.replace('https://', ''), true),
    linkedin: () => link(person.linkedin, 'LinkedIn', true),
    resume: () => link(person.resume, 'Resume (PDF)', true),
    projectList: () => document.createTextNode(projectList),
  };

  function say(text, who, extras = []) {
    const bubble = document.createElement('div');
    bubble.className = `msg msg--${who}`;
    const p = document.createElement('p');
    text.split(/(\{\w+\})/).forEach((part) => {
      const key = part.match(/^\{(\w+)\}$/)?.[1];
      p.append(key && fills[key] ? fills[key]() : document.createTextNode(part));
    });
    bubble.append(p);
    if (extras.length) {
      const row = document.createElement('p');
      row.className = 'msg__links';
      extras.forEach((node, i) => { if (i) row.append(document.createTextNode('  ')); row.append(node); });
      bubble.append(row);
    }
    log.append(bubble);
    log.scrollTop = log.scrollHeight;
    return bubble;
  }

  function showSuggestions(list) {
    const fresh = [...list, ...assistant.suggestions].filter((q, i, arr) => !asked.has(q) && arr.indexOf(q) === i).slice(0, 3);
    suggest.replaceChildren(...fresh.map((question) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = question;
      chip.addEventListener('click', () => ask(question));
      return chip;
    }));
  }

  function act(action) {
    if (!action) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (action.project) {
      if (root.dataset.view === '3d') {
        document.getElementById(`project-${action.project}`)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
        // Land the project in the space the chat panel leaves free.
        const narrow = matchMedia('(max-width: 900px)').matches;
        state.scene?.focusProject(action.project, 10, narrow ? { x: 0, y: 0.5 } : { x: -0.04, y: 0.12 });
      } else {
        openProject(action.project);
      }
    } else if (action.section) {
      document.getElementById(action.section)?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    }
  }

  function answer(question) {
    const intent = match(question);
    if (!intent) {
      say(assistant.fallback, 'bot');
      showSuggestions([]);
      return null;
    }
    if (intent.project) {
      const p = intent.project;
      const parts = [`${p.name}. ${p.context}. ${p.oneLine}`, p.results, p.notice].filter(Boolean);
      const extras = [];
      if (p.demo) extras.push(link(p.demo.url, p.demo.label, /^https?:/.test(p.demo.url)));
      if (p.code) extras.push(link(p.code.url, p.code.label, true));
      say(parts.join(' '), 'bot', extras);
      act({ project: p.id });
    } else {
      say(intent.answer, 'bot');
      act(intent.action);
    }
    showSuggestions(intent.next || []);
    return intent;
  }

  function ask(question) {
    const text = question.trim();
    if (!text) return;
    asked.add(text);
    say(text, 'user');
    answer(text);
  }

  function open() {
    panel.hidden = false;
    launch.hidden = true;
    launch.setAttribute('aria-expanded', 'true');
    if (!log.childElementCount) {
      say(assistant.greeting, 'bot');
      showSuggestions([]);
    }
    input.focus();
  }

  function close() {
    state.scene?.clearFocus?.();
    panel.hidden = true;
    launch.hidden = false;
    launch.setAttribute('aria-expanded', 'false');
    launch.focus();
  }

  launch.addEventListener('click', open);
  panel.querySelector('.assistant__head button').addEventListener('click', close);
  panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    ask(input.value);
    input.value = '';
  });

  // For tests and for other modules.
  state.assistant = { ask, open, close, match: (q) => match(q)?.id || null };
}
