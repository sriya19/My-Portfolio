// Renders index.html from data/profile.json so the page and the assistant
// always share one set of facts. The output is committed, because GitHub Pages
// serves this branch as plain static files. Run with: npm run build
import { readFile, writeFile } from 'node:fs/promises';

const profile = JSON.parse(await readFile('data/profile.json', 'utf8'));
const { meta, config, person } = profile;

const esc = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const icon = (name, cls = 'icon') =>
  `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

const projects = profile.projects.filter((p) => !p.flag || config[p.flag] === true);

// ---------- Small pieces ----------

const resumeGroup = (extraClass = '') => `
        <span class="btn-group ${extraClass}">
          <a class="btn btn--ghost" href="${esc(person.resume)}" target="_blank" rel="noopener">Resume<span class="visually-hidden"> (opens the PDF in a new tab)</span></a>
          <a class="btn btn--ghost btn--icon" href="${esc(person.resume)}" download aria-label="Download resume as PDF" title="Download resume as PDF">${icon('download')}</a>
        </span>`;

const glyphs = {
  mindcube: '<circle cx="12" cy="14" r="3"/><circle cx="34" cy="10" r="2.5"/><circle cx="26" cy="26" r="4"/><circle cx="10" cy="36" r="2.5"/><circle cx="38" cy="36" r="3"/><path d="M14.5 15.5 22.5 23M32 11.5 27.5 22.5M12 34 22.5 28M29.5 28 35.5 34"/>',
  'clinical-qa': '<rect x="10" y="6" width="28" height="36" rx="3"/><path d="M16 15h16M16 21h16M16 33h10"/><rect x="15" y="25" width="18" height="4.5" rx="1.5" class="glyph-fill"/>',
  fraud: '<path d="M6 14h8M20 14h8M34 14h8M6 24h8M34 24h8M6 34h8M20 34h8M34 34h8"/><circle cx="24" cy="24" r="4.5" class="glyph-fill"/><path d="M24 15.5v2M24 30.5v2"/>',
  ipl: '<circle cx="15" cy="29" r="8"/><path d="M9.5 23.5c4 2.5 7 7 7.5 12.5M30 10v32M36 10v32M42 10v32M29 10h14"/>',
  abalone: '<path d="M24 24c0-3 4-3 4 0 0 5-8 5-8 0 0-8 13-8 13 0 0 11-18 11-18 0 0-14 23-14 23 0 0 9-6 15-14 15"/>',
  'stone-dash': '<path d="M8 34l16 6 16-6-16-6-16 6zM8 26l16 6 16-6-16-6-16 6zM8 18l16 6 16-6-16-6-16 6z"/>',
};

const glyph = (id) => `<svg class="glyph" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${glyphs[id] || ''}</svg>`;

// ---------- Sections ----------

const hero = () => `
    <section id="top" class="section hero" data-station="hero" aria-labelledby="hero-title">
      <div class="hero__text panel panel--bare">
        <p class="eyebrow"><span>${esc(person.location)}</span><span class="eyebrow__sep" aria-hidden="true">/</span><span>${esc(person.openTo)}</span></p>
        <h1 id="hero-title">${esc(person.name)}</h1>
        <p class="headline">${esc(person.headline)}</p>
        <p class="tagline">${esc(person.tagline)}</p>
        <div class="actions">
          <a class="btn btn--primary" href="#projects">See my work</a>${resumeGroup()}
        </div>
      </div>
      <figure class="intro" id="intro" aria-label="Intro from Sriya">
        <div class="intro__frame">
          <picture>
            <source type="image/avif" srcset="assets/img/intro-poster-320.avif 320w, assets/img/intro-poster-640.avif 640w" sizes="(max-width: 700px) 120px, 260px">
            <source type="image/webp" srcset="assets/img/intro-poster-320.webp 320w, assets/img/intro-poster-640.webp 640w" sizes="(max-width: 700px) 120px, 260px">
            <img class="intro__poster" src="assets/img/intro-poster-640.webp" width="640" height="800" alt="Illustrated avatar of Sriya sitting at her desk in front of a bookshelf" decoding="async" fetchpriority="low">
          </picture>
        </div>
        <figcaption class="intro__side">
          <p class="intro__label">A short hello from me</p>
          <div class="intro__controls" id="introControls"></div>
          <p class="intro__captions" id="introCaptions"></p>
          <details class="intro__transcript">
            <summary>Read my intro</summary>
            <p>${esc(profile.intro?.script || '')}</p>
          </details>
        </figcaption>
      </figure>
      <a class="scroll-hint" href="#about">Scroll to explore ${icon('down')}</a>
    </section>`;

const about = () => `
    <section id="about" class="section" data-station="about" aria-labelledby="about-title">
      <div class="panel">
        <p class="kicker">About</p>
        <h2 id="about-title">Messy data in, decisions out.</h2>
        <div class="about__body">
          <picture>
            <source type="image/avif" srcset="assets/img/portrait-240.avif 240w, assets/img/portrait-480.avif 480w" sizes="120px">
            <source type="image/webp" srcset="assets/img/portrait-240.webp 240w, assets/img/portrait-480.webp 480w" sizes="120px">
            <img class="portrait" src="assets/img/portrait-240.webp" width="240" height="300" alt="Sriya Pothula" loading="lazy" decoding="async">
          </picture>
          <p>${esc(profile.about)}</p>
        </div>
      </div>
    </section>`;

const experience = () => `
    <section id="experience" class="section" data-station="experience" aria-labelledby="experience-title">
      <div class="panel panel--wide">
        <p class="kicker">Experience</p>
        <h2 id="experience-title">Where the data has taken me.</h2>
        <ol class="jobs">
${profile.experience.map((job, i) => `          <li class="job" id="job-${esc(job.id)}" data-stage="${i}">
            <p class="job__dates">${esc(job.dates)}</p>
            <h3>${esc(job.role)}</h3>
            <p class="job__where">${esc(job.company)}, ${esc(job.location)}</p>
            <ul>
${job.bullets.map((b) => `              <li>${esc(b)}</li>`).join('\n')}
            </ul>
          </li>`).join('\n')}
        </ol>
      </div>
    </section>`;

const skills = () => `
    <section id="skills" class="section" data-station="skills" aria-labelledby="skills-title">
      <div class="panel panel--wide">
        <p class="kicker">Skills</p>
        <h2 id="skills-title">The tools I reach for.</h2>
        <ul class="skill-groups">
${profile.skills.map((group, i) => `          <li class="skill-group" id="skills-${esc(group.id)}" data-cluster="${i}">
            <h3>${esc(group.group)}</h3>
            <ul class="chips">
${group.items.map((item) => `              <li>${esc(item)}</li>`).join('\n')}
            </ul>
          </li>`).join('\n')}
        </ul>
        <div class="sql js-only" id="sqlBox" hidden></div>
      </div>
    </section>`;

const projectCard = (p) => {
  const actions = [];
  if (p.demo) {
    const external = /^https?:/.test(p.demo.url);
    actions.push(`<a class="btn btn--primary btn--small" href="${esc(p.demo.url)}"${external ? ' target="_blank" rel="noopener"' : ''}>${esc(p.demo.label)}<span class="visually-hidden">: ${esc(p.name)}</span></a>`);
  }
  if (p.code) {
    actions.push(`<a class="btn btn--ghost btn--small" href="${esc(p.code.url)}" target="_blank" rel="noopener">${icon('github')}${esc(p.code.label)}<span class="visually-hidden">: ${esc(p.name)}</span></a>`);
  }
  if (p.codeNote) actions.push(`<span class="note-pill">${esc(p.codeNote)}</span>`);
  return `          <li>
            <article class="project" id="project-${esc(p.id)}" data-project="${esc(p.id)}">
              <header class="project__head">
                ${glyph(p.id)}
                <div>
                  <p class="project__context">${esc(p.context)}</p>
                  <h3><a class="project__link" href="#project-${esc(p.id)}">${esc(p.name)}</a></h3>
                  <p class="project__line">${esc(p.oneLine)}</p>
                </div>
              </header>
${p.image ? `              <picture class="project__media">
                <source type="image/avif" srcset="${esc(p.image.src)}.avif">
                <source type="image/webp" srcset="${esc(p.image.src)}.webp">
                <img class="project__shot" src="${esc(p.image.src)}.webp" width="960" height="675" alt="${esc(p.image.alt)}" loading="lazy" decoding="async">
              </picture>\n` : ''}              <div class="project__body">
${p.notice ? `                <p class="notice">${esc(p.notice)}</p>\n` : ''}                <h4>The problem</h4>
                <p>${esc(p.problem)}</p>
                <h4>What I did</h4>
                <ul>
${p.did.map((d) => `                  <li>${esc(d)}</li>`).join('\n')}
                </ul>
${p.results ? `                <h4>Results</h4>\n                <p>${esc(p.results)}</p>\n` : ''}                <h4>Stack</h4>
                <ul class="chips">
${p.stack.map((s) => `                  <li>${esc(s)}</li>`).join('\n')}
                </ul>
              </div>
${actions.length ? `              <p class="project__actions">\n                ${actions.join('\n                ')}\n              </p>\n` : ''}            </article>
          </li>`;
};

const projectsSection = () => `
    <section id="projects" class="section" data-station="projects" aria-labelledby="projects-title">
      <div class="panel panel--wide">
        <p class="kicker">Projects</p>
        <h2 id="projects-title">Work you can try.</h2>
        <p class="lede">Every project opens to something that runs in your browser.</p>
        <ul class="projects">
${projects.map(projectCard).join('\n')}
        </ul>
      </div>
    </section>`;

const education = () => `
    <section id="education" class="section" data-station="education" aria-labelledby="education-title">
      <div class="panel">
        <p class="kicker">Education</p>
        <h2 id="education-title">Where I studied.</h2>
        <ul class="schools">
${profile.education.map((e) => `          <li class="school">
            <h3>${esc(e.degree)}</h3>
            <p>${esc(e.school)}</p>
            <p class="school__meta">${esc(e.dates)}${e.detail ? ` <span aria-hidden="true">/</span> ${esc(e.detail)}` : ''}</p>
          </li>`).join('\n')}
        </ul>
        <h3 class="subhead">Certification</h3>
        <ul class="schools">
${profile.certifications.map((c) => `          <li class="school">
            <h4>${esc(c.name)}</h4>
            <p class="school__meta">${esc(c.issuer)}</p>
            <a class="text-link" href="${esc(c.url)}" target="_blank" rel="noopener">View certificate${icon('external')}</a>
          </li>`).join('\n')}
        </ul>
      </div>
    </section>`;

const contact = () => `
    <section id="contact" class="section" data-station="contact" aria-labelledby="contact-title">
      <div class="panel">
        <p class="kicker">Contact</p>
        <h2 id="contact-title">Let's talk.</h2>
        <p class="lede">If you like what you see, send me a note. I reply quickly.</p>
        <p class="actions">
          <a class="btn btn--primary" href="mailto:${esc(person.email)}">${icon('mail')}${esc(person.email)}</a>
        </p>
        <ul class="contact-links">
          <li><a class="text-link" href="${esc(person.linkedin)}" target="_blank" rel="noopener">${icon('linkedin')}LinkedIn</a></li>
          <li><a class="text-link" href="${esc(person.github)}" target="_blank" rel="noopener">${icon('github')}GitHub</a></li>
          <li>${resumeGroup('btn-group--inline')}
          </li>
        </ul>
        <dl class="facts">
          <div><dt>Based in</dt><dd>${esc(person.location)}</dd></div>
          <div><dt>Open to</dt><dd>Relocation, remote and hybrid</dd></div>
          <div><dt>Start date</dt><dd>${esc(person.availability)}</dd></div>
        </dl>
      </div>
    </section>`;

// ---------- Head ----------

const personSchema = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: person.name,
  jobTitle: 'Data and Analytics Engineer',
  description: person.tagline,
  url: meta.url,
  email: `mailto:${person.email}`,
  address: { '@type': 'PostalAddress', addressLocality: 'Aldie', addressRegion: 'VA', addressCountry: 'US' },
  sameAs: [person.linkedin, person.github],
  alumniOf: profile.education.map((e) => ({ '@type': 'CollegeOrUniversity', name: e.school })),
  knowsAbout: ['Data engineering', 'Analytics engineering', 'SQL', 'Python', 'PySpark', 'Snowflake', 'Power BI', 'Retrieval augmented generation'],
};

const html = `<!doctype html>
<html lang="en" class="no-js" data-theme="dark" data-view="quick">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}">
  <meta name="author" content="${esc(person.name)}">
  <meta name="theme-color" content="#070b1a">
  <link rel="canonical" href="${esc(meta.url)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(person.name)}">
  <meta property="og:title" content="${esc(meta.title)}">
  <meta property="og:description" content="${esc(meta.description)}">
  <meta property="og:url" content="${esc(meta.url)}">
  <meta property="og:image" content="${esc(meta.url + meta.shareImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(meta.shareImageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(meta.title)}">
  <meta name="twitter:description" content="${esc(meta.description)}">
  <meta name="twitter:image" content="${esc(meta.url + meta.shareImage)}">
  <meta name="twitter:image:alt" content="${esc(meta.shareImageAlt)}">
  <link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
  <link rel="preload" href="vendor/fonts/fraunces-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="vendor/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
  <script>
    // Runs before first paint: marks JavaScript as on and restores saved choices.
    (function () {
      var root = document.documentElement;
      root.classList.remove('no-js');
      root.classList.add('js');
      var theme = null, view = null;
      try { theme = localStorage.getItem('theme'); view = localStorage.getItem('view'); } catch (e) {}
      if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
      var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      root.dataset.view = (view === 'quick' || view === '3d') ? view : (calm ? 'quick' : '3d');
    })();
  </script>
  <link rel="stylesheet" href="css/tokens.css">
  <link rel="stylesheet" href="css/site.css">
  <script type="application/ld+json">${JSON.stringify(personSchema)}</script>
  <script type="module" src="js/main.js"></script>
</head>
<body>
  <svg class="sprite" aria-hidden="true" focusable="false" width="0" height="0">
    <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14"/></symbol>
    <symbol id="i-down" viewBox="0 0 24 24"><path d="M12 5v14m0 0-6-6m6 6 6-6"/></symbol>
    <symbol id="i-external" viewBox="0 0 24 24"><path d="M9 6h9v9M18 6 7 17"/></symbol>
    <symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m4 7.5 8 6 8-6"/></symbol>
    <symbol id="i-github" viewBox="0 0 24 24"><path class="solid" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></symbol>
    <symbol id="i-linkedin" viewBox="0 0 24 24"><path class="solid" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></symbol>
    <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700"/></symbol>
    <symbol id="i-moon" viewBox="0 0 24 24"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></symbol>
    <symbol id="i-play" viewBox="0 0 24 24"><path class="solid" d="M8 5.500v13l11-6.500z"/></symbol>
    <symbol id="i-pause" viewBox="0 0 24 24"><path class="solid" d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/></symbol>
    <symbol id="i-replay" viewBox="0 0 24 24"><path d="M4.500 12a7.500 7.500 0 1 0 2.300-5.400M4.500 4v3.500H8"/></symbol>
    <symbol id="i-volume" viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/></symbol>
    <symbol id="i-mute" viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></symbol>
    <symbol id="i-captions" viewBox="0 0 24 24"><rect x="3" y="5.500" width="18" height="13" rx="2.500"/><path d="M10.500 10.500a2 2 0 1 0 0 3M17 10.500a2 2 0 1 0 0 3"/></symbol>
    <symbol id="i-close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>
    <symbol id="i-send" viewBox="0 0 24 24"><path d="M4 12 20 4.500 14.500 20 12 13.500z"/></symbol>
    <symbol id="i-chat" viewBox="0 0 24 24"><path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-7L7.500 20v-3.500H5A1.500 1.500 0 0 1 3.500 15V7A1.500 1.500 0 0 1 5 5.500z"/></symbol>
  </svg>

  <a class="skip-link" href="#main">Skip to content</a>

  <div class="backdrop" aria-hidden="true">
    <canvas id="scene"></canvas>
  </div>

  <header class="site-header">
    <a class="brand" href="#top">${esc(person.name)}</a>
    <nav class="site-nav" aria-label="Sections">
      <ul>
        <li><a href="#about">About</a></li>
        <li><a href="#experience">Experience</a></li>
        <li><a href="#skills">Skills</a></li>
        <li><a href="#projects">Projects</a></li>
        <li><a href="#education">Education</a></li>
        <li><a href="#contact">Contact</a></li>
      </ul>
    </nav>
    <div class="header-tools">
      <button type="button" class="switch js-only" id="quickSwitch" role="switch" aria-checked="true" hidden>
        <span class="switch__track" aria-hidden="true"><span class="switch__thumb"></span></span>
        <span class="switch__label">Quick view</span>
      </button>
      <button type="button" class="icon-btn js-only" id="themeToggle" aria-label="Switch to light theme" hidden>${icon('sun', 'icon icon--sun')}${icon('moon', 'icon icon--moon')}</button>
      <a class="btn btn--ghost btn--small header-resume" href="${esc(person.resume)}" target="_blank" rel="noopener">Resume</a>
    </div>
  </header>

  <main id="main">
${hero()}
${about()}
${experience()}
${skills()}
${projectsSection()}
${education()}
${contact()}
  </main>

  <footer class="site-footer">
    <p>&copy; 2026 ${esc(person.name)}. Built by hand with HTML, CSS and three.js.</p>
    <p><a class="text-link" href="#top">Back to top</a></p>
  </footer>

  <div id="projectLabel" class="scene-label" hidden></div>
  <div id="live" class="visually-hidden" aria-live="polite"></div>
</body>
</html>
`;

await writeFile('index.html', html);

// Sharing and search files, built from the same data.
const today = new Date().toISOString().slice(0, 10);
const pages = ['', ...projects.filter((p) => p.demo && !/^https?:/.test(p.demo.url)).map((p) => p.demo.url)];
await writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((path) => `  <url><loc>${esc(meta.url + path)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
await writeFile('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${meta.url}sitemap.xml\n`);

const sitePath = new URL(meta.url).pathname;
await writeFile('404.html', `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page not found | ${esc(person.name)}</title>
  <meta name="robots" content="noindex">
  <link rel="icon" href="${sitePath}assets/img/favicon.svg" type="image/svg+xml">
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #070b1a; color: #edf0fa; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; line-height: 1.6; }
    main { max-width: 34rem; }
    p.kicker { margin: 0; font-size: 0.78rem; font-weight: 650; letter-spacing: 0.16em; text-transform: uppercase; color: #ffb454; }
    h1 { margin: 0.2em 0 0.4em; font-family: "Iowan Old Style", "Palatino Linotype", Georgia, serif; font-weight: 600; font-size: clamp(2rem, 6vw, 3rem); line-height: 1.1; }
    p { margin: 0 0 1.4em; color: #aab4d6; }
    a.btn { display: inline-flex; align-items: center; min-height: 46px; padding: 0.6em 1.25em; border-radius: 999px; background: #ffb454; color: #1c1203; font-weight: 620; text-decoration: none; }
    a.btn:focus-visible { outline: 2px solid #74d4ff; outline-offset: 3px; }
  </style>
</head>
<body>
  <main>
    <p class="kicker">Page not found</p>
    <h1>That page is not here.</h1>
    <p>The link may be old, or the address may have a typo. The portfolio and every project demo start from the home page.</p>
    <a class="btn" href="${sitePath}">Go to the portfolio</a>
  </main>
</body>
</html>
`);
console.log(`index.html built: ${projects.length} projects shown, ${(html.length / 1024).toFixed(1)} KB`);
