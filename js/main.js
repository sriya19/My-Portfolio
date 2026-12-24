// Page behaviour that does not need the 3D scene: theme, Quick view switch,
// section highlighting and the project dialog. The scene, intro player,
// assistant and SQL box are loaded later, after the text is on screen.

const root = document.documentElement;
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
};

const live = document.getElementById('live');
export function announce(text) {
  if (!live) return;
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = text; });
}

export function toast(text, ms = 5000) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}

// Shared hub so modules can talk without importing each other.
export const hub = new EventTarget();
export const state = { scene: null };

// ---------- Theme ----------

const themeToggle = document.getElementById('themeToggle');
function applyTheme(theme, save) {
  root.dataset.theme = theme;
  if (save) store.set('theme', theme);
  themeToggle?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#070b1a' : '#f5f2ea');
  hub.dispatchEvent(new CustomEvent('theme', { detail: theme }));
}
if (themeToggle) {
  themeToggle.hidden = false;
  applyTheme(root.dataset.theme || 'dark', false);
  themeToggle.addEventListener('click', () => applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
}

// ---------- Quick view switch ----------

const quickSwitch = document.getElementById('quickSwitch');

function webglWorks() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch { return false; }
}

// Checked on first use, after the text has painted, because creating a
// WebGL context is slow on some phones.
let webglChecked = null;
const canRender3d = () => (webglChecked ??= webglWorks());
let sceneLoading = null;
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

function loadScene() {
  if (!sceneLoading) {
    sceneLoading = import('./scene/index.js')
      .then(async (mod) => {
        await nextTask(); // let the page breathe between loading three.js and building the scene
        return mod.startScene({ hub, state, onSlow: handleSlowDevice });
      })
      .catch((error) => {
        console.warn('3D scene could not start', error);
        setView('quick', false);
        if (quickSwitch) { quickSwitch.disabled = true; quickSwitch.title = 'The 3D view is not available in this browser.'; }
      });
  }
  return sceneLoading;
}

function handleSlowDevice() {
  setView('quick', false);
  toast('This device was struggling with the 3D view, so I switched to Quick view. You can turn it back on in the header.');
}

export function setView(view, save) {
  if (view === '3d' && !canRender3d()) view = 'quick';
  root.dataset.view = view;
  if (save) store.set('view', view);
  quickSwitch?.setAttribute('aria-checked', String(view === 'quick'));
  hub.dispatchEvent(new CustomEvent('view', { detail: view }));
  if (view === '3d') whenIdle(loadScene);
}

function whenIdle(fn) {
  if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 1200 });
  else setTimeout(fn, 200);
}

// Runs fn only after the text has been painted, so nothing heavy competes
// with the first view of the page. The timer covers tabs opened in the background.
function afterFirstPaint(fn) {
  let done = false;
  const run = () => { if (!done) { done = true; whenIdle(fn); } };
  requestAnimationFrame(() => requestAnimationFrame(run));
  setTimeout(run, 1500);
}

if (quickSwitch) {
  quickSwitch.hidden = false;
  quickSwitch.addEventListener('click', () => {
    const next = root.dataset.view === 'quick' ? '3d' : 'quick';
    setView(next, true);
    announce(next === 'quick' ? 'Quick view on. The 3D scene is off.' : 'Quick view off. The 3D scene is on.');
  });
}

// Start in the view chosen before first paint, once the text has rendered.
const startView = () => afterFirstPaint(() => {
  if (quickSwitch && !canRender3d()) {
    quickSwitch.disabled = true;
    quickSwitch.title = 'The 3D view needs WebGL, which this browser does not offer.';
  }
  setView(root.dataset.view === '3d' ? '3d' : 'quick', false);
});
if (document.readyState === 'complete') startView();
else window.addEventListener('load', startView, { once: true });

// ---------- Current section in the nav ----------

const navLinks = new Map([...document.querySelectorAll('.site-nav a')].map((a) => [a.getAttribute('href').slice(1), a]));
const sections = [...document.querySelectorAll('main > section')];
if ('IntersectionObserver' in window) {
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const [id, link] of navLinks) {
        if (id === entry.target.id) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((s) => seen.observe(s));
}

// ---------- Project dialog (3D view) ----------

let dialog = null;
function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.id = 'projectDialog';
  dialog.className = 'dialog';
  dialog.setAttribute('aria-labelledby', 'projectDialogTitle');
  dialog.innerHTML = `
    <button type="button" class="icon-btn dialog__close" aria-label="Close project details">
      <svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg>
    </button>
    <div class="dialog__inner"></div>`;
  document.body.append(dialog);
  dialog.querySelector('.dialog__close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => hub.dispatchEvent(new CustomEvent('project-close')));
  return dialog;
}

export function openProject(id) {
  const card = document.getElementById(`project-${id}`);
  if (!card) return false;
  if (root.dataset.view !== '3d' || typeof HTMLDialogElement === 'undefined') {
    card.scrollIntoView({ block: 'center' });
    card.classList.add('is-active');
    setTimeout(() => card.classList.remove('is-active'), 2400);
    card.querySelector('.project__link')?.focus({ preventScroll: true });
    return true;
  }
  const d = ensureDialog();
  const copy = card.cloneNode(true);
  copy.removeAttribute('id');
  const title = copy.querySelector('h3');
  title.id = 'projectDialogTitle';
  title.textContent = title.textContent;
  d.querySelector('.dialog__inner').replaceChildren(copy);
  if (!d.open) d.showModal();
  hub.dispatchEvent(new CustomEvent('project-open', { detail: id }));
  return true;
}

document.querySelectorAll('.project').forEach((card) => {
  const id = card.dataset.project;
  const name = card.querySelector('h3').textContent.trim();
  const actions = card.querySelector('.project__actions') || card.appendChild(Object.assign(document.createElement('p'), { className: 'project__actions' }));
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'btn btn--ghost btn--small project__more';
  more.innerHTML = `Details<span class="visually-hidden">: ${name}</span>`;
  more.addEventListener('click', () => openProject(id));
  actions.prepend(more);

  card.querySelector('.project__link').addEventListener('click', (event) => {
    if (root.dataset.view === '3d') { event.preventDefault(); openProject(id); }
  });
  const point = (on) => hub.dispatchEvent(new CustomEvent('project-point', { detail: on ? id : null }));
  card.addEventListener('pointerenter', () => point(true));
  card.addEventListener('pointerleave', () => point(false));
  card.addEventListener('focusin', () => point(true));
  card.addEventListener('focusout', () => point(false));
});

hub.addEventListener('project-pick', (event) => openProject(event.detail));

// ---------- Later modules ----------

function lazy(path, init) {
  return () => import(path).then((mod) => mod[init]({ hub, state, announce, toast, openProject, setView })).catch((e) => console.warn(path, e));
}

const startLater = () => afterFirstPaint(() => {
  lazy('./intro-player.js', 'startIntro')();
  whenIdle(lazy('./assistant.js', 'startAssistant'));
  whenIdle(lazy('./sql-box.js', 'startSqlBox'));
});
if (document.readyState === 'complete') startLater();
else window.addEventListener('load', startLater, { once: true });
