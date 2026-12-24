// Renders still images of the 3D scene: the Quick view backdrop (dark and
// light) and the 1200x630 share image. Needs the local server on port 8080.
const { chromium } = require('playwright');
const sharp = require('sharp');
const base = process.env.BASE || 'http://localhost:8080/';

async function capture(browser, { width, height, theme, css, file, settle = 6500 }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await context.addInitScript((t) => { try { localStorage.setItem('view', '3d'); localStorage.setItem('theme', t); } catch {} }, theme);
  const page = await context.newPage();
  await page.goto(base + '?keep3d', { waitUntil: 'load' });
  await page.addStyleTag({ content: css });
  await page.mouse.move(width * 0.5, height * 0.5);
  await page.waitForTimeout(settle);
  const png = await page.screenshot({ type: 'png' });
  await context.close();
  return png;
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const hideAll = 'main, .site-header, .site-footer, .assistant-launch, .skip-link { visibility: hidden !important; }';

  for (const theme of process.env.ONLY === 'share' ? [] : ['dark', 'light']) {
    const png = await capture(browser, { width: 1600, height: 900, theme, css: hideAll });
    await sharp(png).avif({ quality: 45, effort: 6 }).toFile(`assets/img/scene-still-${theme}.avif`);
    await sharp(png).webp({ quality: 62 }).toFile(`assets/img/scene-still-${theme}.webp`);
    console.log('still', theme);
  }

  const shareCss = `
    .site-header, .site-footer, .intro, .scroll-hint, .actions, .assistant-launch, .skip-link { display: none !important; }
    .hero { padding: 0 64px !important; min-height: 630px !important; align-content: center !important; }
    .hero .panel { max-width: 540px !important; }
    .hero h1 { font-size: 82px !important; white-space: nowrap !important; }
    .headline { font-size: 26px !important; white-space: nowrap !important; }
    .tagline { font-size: 21px !important; max-width: 500px !important; }
    .eyebrow { font-size: 17px !important; }`;
  const share = await capture(browser, { width: 1200, height: 630, theme: 'dark', css: shareCss });
  await sharp(share).jpeg({ quality: 86, mozjpeg: true }).toFile('assets/img/share.jpg');
  console.log('share image');
  await browser.close();
})();
