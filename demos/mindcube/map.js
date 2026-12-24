// 3D map of the catalog: one point per dataset, placed so that similar
// datasets sit together. A search lights up the matches.
import * as THREE from '../../vendor/three.min.js';

const vertexShader = /* glsl */ `
  attribute float aState;
  uniform float uScale;
  uniform float uDim;
  varying float vState;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = aState > 1.5 ? 0.17 : aState > 0.5 ? 0.13 : 0.075;
    gl_PointSize = max(size * uScale / -mv.z, 2.0);
    vState = aState;
    vAlpha = aState > 0.5 ? 1.0 : mix(0.85, 0.28, uDim);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uMatch;
  uniform vec3 uPicked;
  varying float vState;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    vec3 color = vState > 1.5 ? uPicked : vState > 0.5 ? uMatch : uBase;
    float edge = smoothstep(1.0, 0.82, d);
    gl_FragColor = vec4(color, edge * vAlpha);
  }
`;

export function createMap({ holder, records, topics, onPick, cssVar, calm }) {
  const canvas = document.createElement('canvas');
  holder.prepend(canvas);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.remove();
    return null;
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
  const group = new THREE.Group();
  scene.add(group);

  const SPREAD = 2.2;
  const positions = new Float32Array(records.length * 3);
  records.forEach((r, i) => { positions[i * 3] = r.xyz[0] * SPREAD; positions[i * 3 + 1] = r.xyz[1] * SPREAD; positions[i * 3 + 2] = r.xyz[2] * SPREAD; });
  const states = new Float32Array(records.length);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aState', new THREE.BufferAttribute(states, 1));
  const uniforms = { uScale: { value: 600 }, uDim: { value: 0 }, uBase: { value: new THREE.Color() }, uMatch: { value: new THREE.Color() }, uPicked: { value: new THREE.Color() } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }));
  group.add(points);

  // Topic names float at the centre of each group of points.
  const labels = topics.map((topic) => {
    const node = document.createElement('span');
    node.className = 'map-label';
    node.textContent = topic.label;
    holder.append(node);
    return { node, at: new THREE.Vector3(topic.center[0] * SPREAD, topic.center[1] * SPREAD, topic.center[2] * SPREAD) };
  });
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  holder.append(tip);

  const view = { rotY: 0.6, rotX: 0.18, distance: 6.4, auto: !calm(), dragging: null, hover: -1, picked: -1, width: 1, height: 1 };
  const screen = records.map(() => ({ x: 0, y: 0, z: 0 }));
  const tmp = new THREE.Vector3();

  function setTheme() {
    uniforms.uBase.value.set(cssVar('--chart-cool'));
    uniforms.uMatch.value.set(cssVar('--chart-warm'));
    uniforms.uPicked.value.set(cssVar('--text'));
  }

  function resize() {
    const box = holder.getBoundingClientRect();
    view.width = Math.max(1, box.width);
    view.height = Math.max(1, box.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(view.width, view.height, false);
    camera.aspect = view.width / view.height;
    camera.updateProjectionMatrix();
    uniforms.uScale.value = (view.height * dpr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  function project() {
    group.updateMatrixWorld();
    records.forEach((r, i) => {
      tmp.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
      screen[i].x = (tmp.x * 0.5 + 0.5) * view.width;
      screen[i].y = (-tmp.y * 0.5 + 0.5) * view.height;
      screen[i].z = tmp.z;
    });
    labels.forEach((label) => {
      tmp.copy(label.at).applyMatrix4(group.matrixWorld).project(camera);
      label.node.style.transform = `translate(-50%, -50%) translate(${((tmp.x * 0.5 + 0.5) * view.width).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * view.height).toFixed(1)}px)`;
      label.node.style.opacity = tmp.z < 1 ? String(0.45 + 0.55 * Math.max(0, 1 - (tmp.z - 0.93) * 12)) : '0';
    });
  }

  let running = false;
  let raf = 0;
  let last = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (view.auto && !view.dragging) view.rotY += dt * 0.12;
    group.rotation.set(view.rotX, view.rotY, 0);
    camera.position.set(0, 0, view.distance);
    camera.lookAt(0, 0, 0);
    project();
    renderer.render(scene, camera);
  }
  function start() { if (!running && !document.hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function nearest(event) {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let best = -1;
    let bestDist = 18 * 18;
    screen.forEach((p, i) => {
      const reach = states[i] > 0.5 ? 1 : 0.6;        // lit points are easier to hit
      const d = ((p.x - x) ** 2 + (p.y - y) ** 2) * reach;
      if (d < bestDist && p.z < 1) { bestDist = d; best = i; }
    });
    return { best, x, y };
  }

  canvas.addEventListener('pointerdown', (event) => {
    view.dragging = { x: event.clientX, y: event.clientY, moved: 0 };
    view.auto = false;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (view.dragging) {
      const dx = event.clientX - view.dragging.x;
      const dy = event.clientY - view.dragging.y;
      view.dragging.moved += Math.abs(dx) + Math.abs(dy);
      view.dragging.x = event.clientX;
      view.dragging.y = event.clientY;
      view.rotY += dx * 0.008;
      view.rotX = Math.max(-1.2, Math.min(1.2, view.rotX + dy * 0.006));
      tip.hidden = true;
      return;
    }
    const { best, x, y } = nearest(event);
    view.hover = best;
    canvas.style.cursor = best >= 0 ? 'pointer' : 'grab';
    if (best < 0) { tip.hidden = true; return; }
    tip.textContent = records[best].name;
    tip.hidden = false;
    tip.style.left = `${Math.min(view.width - tip.offsetWidth - 6, Math.max(6, x + 14))}px`;
    tip.style.top = `${Math.max(6, y - 34)}px`;
  });
  canvas.addEventListener('pointerup', (event) => {
    const drag = view.dragging;
    view.dragging = null;
    if (drag && drag.moved < 6) {
      const { best } = nearest(event);
      if (best >= 0) onPick(best);
    }
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && Math.abs(event.deltaY) < 40) return;   // let gentle page scrolling pass
    event.preventDefault();
    view.distance = Math.max(3.5, Math.min(11, view.distance + event.deltaY * 0.004));
  }, { passive: false });
  canvas.style.touchAction = 'pan-y';

  function setStates(matches, picked) {
    states.fill(0);
    for (const i of matches) states[i] = 1;
    if (picked >= 0) states[picked] = 2;
    view.picked = picked;
    geometry.attributes.aState.needsUpdate = true;
    uniforms.uDim.value = matches.length || picked >= 0 ? 1 : 0;
  }

  setTheme();
  resize();
  new ResizeObserver(resize).observe(holder);
  new IntersectionObserver((entries) => { if (entries[0].isIntersecting) start(); else stop(); }).observe(holder);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });

  return {
    setStates,
    setTheme,
    zoom(step) { view.distance = Math.max(3.5, Math.min(11, view.distance + step)); },
    spin(on) { view.auto = on; },
    isSpinning: () => view.auto,
    screen,
  };
}
