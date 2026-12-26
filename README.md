# Sriya Pothula: portfolio

The source for <https://sriya19.github.io/My-Portfolio/>. A static site with a 3D scene, a short intro, an assistant with prewritten answers, and a working demo for every project.

There is no build step on GitHub Pages. The pages in this repo are served as they are.

## How it is put together

| Path | What it is |
|---|---|
| `data/profile.json` | Every fact on the site: profile, jobs, skills, projects, education and the assistant's answers. Edit this file, then run the build. |
| `scripts/build.mjs` | Turns `data/profile.json` into `index.html`, `sitemap.xml`, `robots.txt` and `404.html`. |
| `index.html` | The built page. All content is plain HTML, so it reads with JavaScript off. |
| `css/` | `tokens.css` holds colours, type and shared controls. `site.css` holds the page layout. |
| `js/main.js` | Theme, Quick view switch, project panel, and loading of the heavier parts after first paint. |
| `js/scene/` | The three.js scene: particle formations, camera path, project objects. |
| `js/intro-player.js`, `js/intro-config.js` | The intro player. Swap the clip or captions in the config file. |
| `js/assistant.js` | "Ask Sriya's portfolio". Matches a question to a prewritten answer. No model, no network call. |
| `js/sql-box.js` | The live SQL box in Skills, running SQLite in the browser on a made-up table. |
| `demos/` | One folder per project demo. Each runs fully in the browser with no key. |
| `vendor/` | Pinned copies of three.js, sql.js, onnxruntime-web and the two fonts. Versions are in `vendor/VERSIONS.json`. |
| `docs/intro-recording.md` | How to record a better intro clip and drop it in. |

## Project code

The demos for three projects have their own repositories with the training code, results and limits:
[clinical-qa-demo](https://github.com/sriya19/clinical-qa-demo),
[fraud-detection-demo](https://github.com/sriya19/fraud-detection-demo) and
[abalone-age-prediction](https://github.com/sriya19/abalone-age-prediction).

## Change the content

```bash
npm install          # once, for the build and image tools
# edit data/profile.json
npm run build        # rebuilds index.html and the sharing files
npm run serve        # http://localhost:8080
```

To show or hide a project, set its flag in `config` inside `data/profile.json`.

## Checks

```bash
node scripts/assistant-test.mjs   # the assistant answers a list of recruiter questions as expected
npm run check                     # no em dashes, no restricted data, no keys, no placeholder text
```

## Views

- **3D view** is the default on devices that can run it.
- **Quick view** is the same content as a plain page. It is used automatically when the visitor asks for reduced motion, when WebGL is missing, or when the device is too slow. The switch in the header remembers the choice.

## Honest labels

Demos that were rebuilt for the public say so on the page, and synthetic data is labelled as synthetic. Every demo has a "How it works" and a "Limits" section with the numbers and how they were measured.
