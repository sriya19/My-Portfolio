// Takes screenshots of the local site at the four test widths.
// Usage: node scripts/shots.cjs <outDir> [path] [--view=quick|3d] [--nojs] [--theme=light] [--full]
const { chromium } = require('playwright');
const path = require('node:path');

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const [outDir = '/tmp/shots', page = ''] = args.filter((a) => !a.startsWith('--'));
const base = process.env.BASE || 'http://localhost:8080/';
const widths = (flags.widths ? String(flags.widths).split(',').map(Number) : [1440, 1024, 768, 390]);

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: width <= 430 ? 844 : 900 },
      deviceScaleFactor: 1,
      javaScriptEnabled: !flags.nojs,
      hasTouch: width <= 430,
      isMobile: width <= 430,
    });
    await context.addInitScript(([view, theme]) => {
      try {
        if (view) localStorage.setItem('view', view);
        if (theme) localStorage.setItem('theme', theme);
      } catch {}
    }, [flags.view || null, flags.theme || null]);
    const p = await context.newPage();
    const errors = [];
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
    p.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`); });
    await p.goto(base + page, { waitUntil: 'load' });
    await p.waitForTimeout(Number(flags.wait || 1200));
    if (flags.scroll) { await p.evaluate((y) => window.scrollTo(0, document.documentElement.scrollHeight * y), Number(flags.scroll)); await p.waitForTimeout(1500); }
    const name = `${flags.name || 'page'}-${width}.png`;
    await p.screenshot({ path: path.join(outDir, name), fullPage: Boolean(flags.full) });
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 'n/a');
    console.log(`${name} overflow=${overflow} errors=${errors.length ? JSON.stringify(errors) : 'none'}`);
    await context.close();
  }
  await browser.close();
})();
