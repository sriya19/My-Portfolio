// The 3D scene. Loaded only after the page text is visible, and only in the
// 3D view. One camera path, one particle field, and the project constellation.
import * as THREE from '../../vendor/three.min.js';
import { STATIONS, buildFormations } from './formations.js';
import { createParticles } from './particles.js';
import { createProjects } from './projects.js';
import { createPipelineExtras, createSkillExtras } from './extras.js';

const PALETTES = {
  dark: {
    bg: '#070b1a', cool: '#6fd0ff', warm: '#ffb454', core: '#ffffff', opacity: 0.92, additive: true,
    label: '#edf0fa', labelMuted: '#aab4d6', labelHalo: 'rgba(7, 11, 26, 0.85)',
    hemiSky: 0xbfd9ff, hemiGround: 0x0b1030, hemi: 1.5, key: 2.6, keyColor: 0xffe2bd, rim: 60, rimColor: 0x6fd0ff,
  },
  light: {
    bg: '#f5f2ea', cool: '#0f6aa3', warm: '#b9560a', core: '#0d1533', opacity: 0.78, additive: false,
    label: '#101836', labelMuted: '#47516f', labelHalo: 'rgba(245, 242, 234, 0.9)',
    hemiSky: 0xffffff, hemiGround: 0xcfc8b8, hemi: 2.6, key: 3.2, keyColor: 0xfff3e0, rim: 30, rimColor: 0x8fd0ff,
  },
};

const FOV = 50;
const TAN = Math.tan((FOV * Math.PI) / 360);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => v * v * (3 - 2 * v);

// Building the scene is split into short steps with a pause between them,
// so a slow phone can still scroll and respond while it warms up.
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

export async function startScene({ hub, state, onSlow }) {
  const canvas = document.getElementById('scene');
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const keep3d = params.has('keep3d');
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const stackedQuery = matchMedia('(max-width: 900px)');
  const smallScreen = Math.min(innerWidth, innerHeight) < 600;
  const count = smallScreen ? 6000 : innerWidth < 1100 ? 10000 : 16000;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  await pause();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);

  // ----- Content read from the page, so the scene never repeats the facts.
  const sections = [...document.querySelectorAll('[data-station]')];
  const jobEls = [...document.querySelectorAll('.job')];
  const skillEls = [...document.querySelectorAll('.skill-group')];
  const projectEls = [...document.querySelectorAll('.project[data-project]')];
  const jobs = jobEls.map((el) => ({
    company: el.querySelector('.job__where').textContent.split(',')[0].trim(),
    years: el.querySelector('.job__dates').textContent.trim(),
  }));
  const skillGroups = skillEls.map((el) => ({
    id: el.id,
    name: el.querySelector('h3').textContent.trim(),
    count: el.querySelectorAll('.chips li').length,
  }));
  const projectIds = projectEls.map((el) => el.dataset.project);
  const projectInfo = Object.fromEntries(projectEls.map((el) => [el.dataset.project, {
    name: el.querySelector('h3').textContent.trim(),
    line: el.querySelector('.project__line').textContent.trim(),
  }]));

  // ----- Scene objects
  const formations = buildFormations(THREE, count, { skillGroups, projectCount: projectIds.length });
  await pause();
  const particles = createParticles(THREE, count, formations);
  scene.add(particles.points);
  await pause();

  const centers = STATIONS.map((s) => new THREE.Vector3(...s.center));
  const index = Object.fromEntries(STATIONS.map((s, i) => [s.id, i]));
  let palette = PALETTES[root.dataset.theme === 'light' ? 'light' : 'dark'];

  const projects = createProjects(THREE, projectIds, STATIONS[index.projects].center);
  scene.add(projects.root);
  await pause();
  const pipeline = createPipelineExtras(THREE, STATIONS[index.experience].center, jobs, palette);
  scene.add(pipeline.group);
  const skills = createSkillExtras(THREE, STATIONS[index.skills].center, formations.skillLayout, palette);
  scene.add(skills.group);
  await pause();

  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  const key = new THREE.DirectionalLight(0xffffff, 1);
  const rim = new THREE.PointLight(0xffffff, 1, 80, 1.6);
  scene.add(hemi, key, rim);

  function applyTheme() {
    palette = PALETTES[root.dataset.theme === 'light' ? 'light' : 'dark'];
    renderer.setClearColor(palette.bg, 1);
    particles.setTheme(palette);
    projects.setTheme(palette);
    pipeline.setTheme(palette);
    skills.setTheme(palette);
    hemi.color.set(palette.hemiSky);
    hemi.groundColor.set(palette.hemiGround);
    hemi.intensity = palette.hemi;
    key.color.set(palette.keyColor);
    key.intensity = palette.key;
    rim.color.set(palette.rimColor);
    rim.intensity = palette.rim;
  }
  document.fonts?.ready.then(() => { pipeline.setTheme(palette); skills.setTheme(palette); });

  // ----- Layout: camera stops and the scroll map
  let camStops = [];
  let curve = null;
  let baseDistance = 32;
  let holds = [];
  let jobCenters = [];

  function layout() {
    const width = canvas.clientWidth || innerWidth;
    const height = canvas.clientHeight || innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    particles.uniforms.uScale.value = (height * dpr) / (2 * TAN);

    const stacked = stackedQuery.matches;
    camStops = STATIONS.map((s, i) => {
      // On wide screens the formation sits in the free space beside the text
      // panel. On narrow screens it sits above the text.
      let ndc = 0;
      let distance;
      if (stacked) {
        distance = Math.min(64, Math.max(s.distance * 1.4, 10.5 / (TAN * aspect)));
      } else {
        let free = 0.55;
        ndc = s.side * 0.34;
        const panel = sections[i]?.querySelector('.panel');
        if (panel) {
          const rect = panel.getBoundingClientRect();
          const rightGap = width - rect.right;
          if (rightGap >= rect.left) { ndc = (rect.right + width) / width - 1; free = rightGap / width; }
          else { ndc = rect.left / width - 1; free = rect.left / width; }
        }
        distance = Math.min(72, Math.max(s.distance, s.radius / (TAN * aspect * Math.max(0.28, free))));
      }
      const halfH = distance * TAN;
      const halfW = halfH * aspect;
      const shiftX = ndc * halfW;
      const shiftY = stacked ? 0.42 * halfH : 0;
      if (i === 0) baseDistance = distance;
      return new THREE.Vector3(s.center[0] - shiftX, s.center[1] - shiftY, s.center[2] + distance);
    });
    curve = new THREE.CatmullRomCurve3(camStops, false, 'catmullrom', 0.35);
    const reach = Math.max(baseDistance, 34);
    particles.uniforms.uNear.value = reach * 1.9;
    particles.uniforms.uFar.value = reach * 3.6;
    measure();
  }

  function measure() {
    const vh = innerHeight;
    holds = sections.map((el) => {
      const rect = el.getBoundingClientRect();
      const top = rect.top + scrollY;
      const bottom = top + rect.height;
      const pad = Math.min(vh * 0.34, rect.height / 2);
      return { start: top + pad, end: Math.max(top + pad, bottom - pad) };
    });
    jobCenters = jobEls.map((el) => { const r = el.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
  }

  // Scroll position to a station number, for example 2.4 is 40% of the way
  // from Experience to Skills. Each station holds while its section is read.
  function stationAt(y) {
    const last = holds.length - 1;
    if (y <= holds[0].end) return { u: 0, local: clamp01((y - holds[0].start) / Math.max(1, holds[0].end - holds[0].start)) };
    for (let i = 0; i < last; i++) {
      const a = holds[i];
      const b = holds[i + 1];
      if (y < b.start) return { u: i + smooth(clamp01((y - a.end) / Math.max(1, b.start - a.end))), local: 1 };
      if (y <= b.end) return { u: i + 1, local: clamp01((y - b.start) / Math.max(1, b.end - b.start)) };
    }
    return { u: last, local: 1 };
  }

  // ----- Pointer
  const pointer = { ndc: new THREE.Vector2(0, 0), soft: new THREE.Vector2(0, 0), heat: 0, lastMove: -10, onCanvas: false, down: null };
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const pointerWorld = new THREE.Vector3(0, 0, 9999);
  const label = document.getElementById('projectLabel');
  let hoverProject = null;
  let pointedProject = null;
  let focusProject = null;
  let focusUntil = 0;
  let focusWeight = 0;
  const focusAim = { x: 0, y: 0, distance: 15 };
  const focusCam = new THREE.Vector3();

  function onPointerMove(event) {
    pointer.ndc.set((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1);
    pointer.lastMove = time;
    pointer.onCanvas = event.target === canvas;
    if (skills.state.dragging && pointer.down) {
      const dx = event.clientX - pointer.down.lastX;
      pointer.down.lastX = event.clientX;
      pointer.down.moved += Math.abs(dx);
      skills.state.angle += dx * 0.008;
      skills.state.velocity = (dx * 0.008) / Math.max(0.008, lastDt);
    }
  }

  function onPointerDown(event) {
    pointer.down = { x: event.clientX, y: event.clientY, lastX: event.clientX, moved: 0 };
    onPointerMove(event);
    if (presence(index.skills) > 0.6) {
      skills.state.dragging = true;
      skills.state.target = null;
      skills.state.restUntil = time + 8;
    }
  }

  function onPointerUp(event) {
    const down = pointer.down;
    pointer.down = null;
    skills.state.dragging = false;
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (moved > 8) return;
    pointer.ndc.set((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer.ndc, camera);
    if (presence(index.projects) > 0.6) {
      const hit = projects.pick(raycaster.ray);
      if (hit) hub.dispatchEvent(new CustomEvent('project-pick', { detail: hit.id }));
    } else if (presence(index.skills) > 0.6) {
      const hit = skills.pick(raycaster.ray);
      selectSkill(hit, true);
    }
  }

  function selectSkill(i, scrollTo) {
    skills.face(i, time);
    skillEls.forEach((el, k) => el.classList.toggle('is-active', k === i));
    if (i >= 0 && scrollTo) skillEls[i].scrollIntoView({ block: 'nearest', behavior: calmQuery.matches ? 'auto' : 'smooth' });
  }

  skillEls.forEach((el, i) => {
    el.addEventListener('pointerenter', () => { if (root.dataset.view === '3d') selectSkill(i, false); });
    el.addEventListener('click', () => { if (root.dataset.view === '3d') selectSkill(i, false); });
  });

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', () => { pointer.down = null; skills.state.dragging = false; }, { passive: true });
  canvas.style.touchAction = 'pan-y';

  hub.addEventListener('project-point', (event) => { pointedProject = event.detail; });

  // ----- State that changes every frame
  const quality = { maxDpr: 2, level: 0, samples: 0, total: 0, settle: 40 };
  const rot = STATIONS.map(() => 0);
  let uSmooth = 0;
  let localSmooth = 0;
  let introT = calmQuery.matches ? 1 : 0;
  let time = 0;
  let lastDt = 0.016;
  let last = 0;
  let raf = 0;
  let running = false;
  let firstFrame = true;
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const center = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  const presence = (k) => smooth(clamp01(1 - Math.abs(uSmooth - k) * 1.7));

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    lastDt = dt;
    const calm = calmQuery.matches;
    time += dt;

    const target = stationAt(scrollY + innerHeight * 0.5);
    const follow = calm ? 1 : 1 - Math.exp(-dt * 5.5);
    uSmooth += (target.u - uSmooth) * follow;
    localSmooth += (target.local - localSmooth) * follow;
    const n = STATIONS.length;

    // Rotation of the formations that turn.
    if (!calm) {
      rot[index.hero] += dt * 0.07;
      rot[index.about] += dt * 0.03;
      rot[index.contact] += dt * 0.09;
    }
    rot[index.skills] = skills.state.angle;

    // Which two formations are we between?
    const u = particles.uniforms;
    if (introT < 1 && uSmooth < 0.04) {
      introT = Math.min(1, introT + dt / 3.2);
      particles.setPair(formations.loose, formations.list[0]);
      const e = introT < 0.5 ? 4 * introT ** 3 : 1 - ((-2 * introT + 2) ** 3) / 2;
      u.uMix.value = e;
      u.uCenterFrom.value.copy(centers[0]);
      u.uCenterTo.value.copy(centers[0]);
      u.uRotFrom.value = rot[0];
      u.uRotTo.value = rot[0];
      center.copy(centers[0]);
    } else {
      introT = 1;
      const i = Math.min(n - 2, Math.floor(uSmooth));
      const f = clamp01(uSmooth - i);
      particles.setPair(formations.list[i], formations.list[i + 1]);
      u.uMix.value = f;
      u.uCenterFrom.value.copy(centers[i]);
      u.uCenterTo.value.copy(centers[i + 1]);
      u.uRotFrom.value = rot[i];
      u.uRotTo.value = rot[i + 1];
      center.lerpVectors(centers[i], centers[i + 1], f);
    }
    u.uTime.value = time;
    u.uMotion.value = calm ? 0 : 1;

    // Camera along the path, with a little sway from the pointer.
    const t = clamp01(uSmooth / (n - 1));
    curve.getPoint(t, camPos);
    curve.getTangent(t, tangent);
    const travel = Math.sin(Math.PI * clamp01(uSmooth - Math.floor(uSmooth)));
    pointer.soft.lerp(pointer.ndc, Math.min(1, dt * 3));
    if (!calm) {
      camPos.x += pointer.soft.x * 0.9;
      camPos.y += pointer.soft.y * 0.6 + Math.sin(time * 0.35) * 0.25;
    }
    camPos.y += (0.5 - localSmooth) * 7 * presence(index.experience);

    // Fly to one project when the assistant asks for it.
    const focused = focusProject && time < focusUntil ? projects.items.find((item) => item.id === focusProject) : null;
    if (!focused && focusProject && time >= focusUntil) focusProject = null;
    focusWeight += ((focused ? 1 : 0) - focusWeight) * (calm ? 1 : Math.min(1, dt * 2.6));
    camera.position.copy(camPos);
    lookAt.set(camPos.x + tangent.x * 4 * travel, camPos.y + tangent.y * 4 * travel, camPos.z - 10);
    if (focused) {
      const halfH = focusAim.distance * TAN;
      focusCam.set(focused.world.x - focusAim.x * halfH * camera.aspect, focused.world.y - focusAim.y * halfH, focused.world.z + focusAim.distance);
    }
    if (focusWeight > 0.001) {
      const w = smooth(focusWeight);
      camera.position.lerp(focusCam, w);
      lookAt.set(camera.position.x, camera.position.y, camera.position.z - 10);
    }
    camera.lookAt(lookAt);

    // Pointer push on the particles.
    const moving = time - pointer.lastMove < 1.6;
    pointer.heat += ((moving ? 1 : 0) - pointer.heat) * Math.min(1, dt * 4);
    raycaster.setFromCamera(pointer.ndc, camera);
    plane.constant = -center.z;
    if (raycaster.ray.intersectPlane(plane, tmp)) pointerWorld.lerp(tmp, Math.min(1, dt * 10));
    u.uPointer.value.copy(pointerWorld);
    u.uPointerPush.value = calm ? 0 : pointer.heat * 2.4;

    // Station extras.
    const pExperience = presence(index.experience);
    if (pExperience > 0.02 && jobCenters.length) {
      const y = scrollY + innerHeight * 0.5;
      let stage = 0;
      let bestGap = Infinity;
      jobCenters.forEach((c, i) => { const gap = Math.abs(c - y); if (gap < bestGap) { bestGap = gap; stage = i; } });
      pipeline.setStage(stage);
      jobEls.forEach((el, i) => el.classList.toggle('is-current', i === stage && pExperience > 0.5));
    }
    pipeline.update(dt, pExperience, time);
    skills.update(dt, presence(index.skills), time, calm);

    const pProjects = presence(index.projects);
    hoverProject = null;
    if (pProjects > 0.6 && pointer.onCanvas && moving) {
      const hit = projects.pick(raycaster.ray);
      hoverProject = hit ? hit.id : null;
    }
    const activeProject = hoverProject || pointedProject || (focused ? focused.id : null);
    projects.update(calm ? 0 : time, dt, pProjects, activeProject);
    rim.position.set(centers[index.projects].x + 6, centers[index.projects].y + 2, centers[index.projects].z + 12);
    key.position.set(camera.position.x + 14, camera.position.y + 18, camera.position.z + 6);
    key.target.position.copy(center);
    key.target.updateMatrixWorld();

    updateLabel(pProjects);
    const overSkill = presence(index.skills) > 0.6 && pointer.onCanvas && skills.pick(raycaster.ray) >= 0;
    canvas.style.cursor = hoverProject || overSkill ? 'pointer' : skills.state.dragging ? 'grabbing' : '';

    renderer.render(scene, camera);
    if (firstFrame) { firstFrame = false; canvas.classList.add('is-ready'); }
    watchSpeed(dt);
  }

  function updateLabel(pProjects) {
    if (!label) return;
    const item = hoverProject && pProjects > 0.6 ? projects.items.find((p) => p.id === hoverProject) : null;
    projectEls.forEach((el) => el.classList.toggle('is-active', Boolean(item) && el.dataset.project === item.id));
    if (!item) { label.hidden = true; return; }
    const info = projectInfo[item.id];
    if (label.dataset.id !== item.id) {
      label.dataset.id = item.id;
      label.replaceChildren(Object.assign(document.createElement('strong'), { textContent: info.name }), document.createTextNode(info.line));
    }
    tmp.copy(item.world).project(camera);
    const depth = item.world.distanceTo(camera.position);
    const lift = (2.4 * innerHeight) / (2 * TAN * depth);
    label.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`;
    label.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight - lift + 10}px`;
    label.hidden = false;
  }

  // If the device cannot keep up, first render fewer pixels and points, then
  // hand over to Quick view.
  function watchSpeed(dt) {
    if (keep3d || quality.level > 2) return;
    if (quality.settle > 0) { quality.settle--; return; }
    quality.samples++;
    quality.total += dt;
    if (quality.samples < 70) return;
    const average = quality.total / quality.samples;
    quality.samples = 0;
    quality.total = 0;
    if (average < 0.04) { quality.level = 3; return; }
    quality.level++;
    quality.settle = 30;
    if (quality.level === 1) {
      quality.maxDpr = 1;
      particles.geometry.setDrawRange(0, Math.floor(count * 0.5));
      layout();
    } else {
      quality.level = 3;
      stop();
      onSlow?.();
    }
  }

  let compiled = false;
  function start() {
    if (running || document.hidden || root.dataset.view !== '3d') return;
    running = true;
    layout();
    last = performance.now();
    if (compiled) { raf = requestAnimationFrame(frame); return; }
    // First start: let the browser compile the shaders in the background
    // where it can, so the page stays responsive while the scene warms up.
    const go = () => {
      compiled = true;
      if (!running) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    if (renderer.compileAsync) renderer.compileAsync(scene, camera).then(go, go);
    else go();
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    if (label) label.hidden = true;
  }

  // ----- Wiring
  applyTheme();
  hub.addEventListener('theme', applyTheme);
  hub.addEventListener('view', (event) => { if (event.detail === '3d') start(); else stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (running) layout(); }, 120); });
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (running) measure(); }).observe(document.querySelector('main'));
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); stop(); onSlow?.(); });

  state.scene = {
    // aim: where on screen the project should land, in -1..1 from the centre.
    focusProject(id, seconds = 6, aim = { x: 0, y: 0 }) {
      focusProject = id;
      focusUntil = time + seconds;
      focusAim.x = aim.x;
      focusAim.y = aim.y;
      focusAim.distance = stackedQuery.matches ? 28 : 20;
      pointedProject = id;
      setTimeout(() => { if (pointedProject === id) pointedProject = null; }, seconds * 1000);
    },
    clearFocus() { focusUntil = 0; },
    selectSkill(i) { selectSkill(i, false); },
    isRunning: () => running,
    // For automated screenshots: jump straight to a settled state.
    settle() { introT = 1; uSmooth = stationAt(scrollY + innerHeight * 0.5).u; },
  };

  start();
  return state.scene;
}
