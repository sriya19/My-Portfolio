// Screenshots of every section in the 3D view, for visual checks.
// Usage: node scripts/tour.cjs <outDir> [--widths=1440,390] [--theme=light] [--only=skills,projects]
const { chromium } = require('playwright');
const path = require('node:path');
const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const outDir = args.find((a) => !a.startsWith('--')) || '/tmp/tour';
const base = process.env.BASE || 'http://localhost:8080/';
const widths = flags.widths ? String(flags.widths).split(',').map(Number) : [1440, 390];
const only = flags.only ? String(flags.only).split(',') : null;

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const width of widths) {
    const mobile = width <= 430;
    const context = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
    await context.addInitScript(([theme]) => { try { localStorage.setItem('view', '3d'); if (theme) localStorage.setItem('theme', theme); } catch {} }, [flags.theme || null]);
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base + '?keep3d', { waitUntil: 'load' });
    await page.waitForTimeout(5000);
    const ids = await page.$$eval('[data-station]', (els) => els.map((e) => e.id));
    for (const id of ids) {
      if (only && !only.includes(id)) continue;
      await page.evaluate((sid) => {
        const el = document.getElementById(sid);
        const r = el.getBoundingClientRect();
        const anchor = Number(new URLSearchParams(location.search).get('at') || 0.5);
        window.scrollTo(0, r.top + scrollY + r.height * anchor - innerHeight / 2);
      }, id);
      await page.waitForTimeout(Number(flags.wait || 3500));
      await page.screenshot({ path: path.join(outDir, `${flags.name || 'tour'}-${width}-${id}.png`) });
    }
    console.log(`${width}: ${ids.join(', ')} errors=${errors.length ? JSON.stringify(errors.slice(0, 5)) : 'none'}`);
    await context.close();
  }
  await browser.close();
})();
