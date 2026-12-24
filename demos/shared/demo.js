// Small helpers shared by the demo pages: theme toggle, formatting, DOM builders.
const root = document.documentElement;
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
};

export function startTheme(onChange) {
  const toggle = document.getElementById('themeToggle');
  const apply = (theme, save) => {
    root.dataset.theme = theme;
    if (save) store.set('theme', theme);
    toggle?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    onChange?.(theme);
  };
  apply(root.dataset.theme || 'dark', false);
  toggle?.addEventListener('click', () => apply(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
}

// Resolves once the page has painted, so loading data and 3D code never
// delays the first view. The timer covers tabs opened in the background.
export const firstPaint = new Promise((resolve) => {
  let done = false;
  const finish = () => { if (!done) { done = true; resolve(); } };
  requestAnimationFrame(() => requestAnimationFrame(finish));
  setTimeout(finish, 1200);
});

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const money = (value) => `$${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (value, digits = 0) => `${(value * 100).toFixed(digits)}%`;
export const cssVar = (name) => getComputedStyle(root).getPropertyValue(name).trim();

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children)) if (child != null) node.append(child);
  return node;
}

export function svg(tag, attrs = {}, children = []) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  for (const child of [].concat(children)) if (child != null) node.append(child);
  return node;
}
