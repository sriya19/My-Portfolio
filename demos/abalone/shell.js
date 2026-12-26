// A 3D abalone shell that grows with the measurements. Each growth ring is
// one band, so the number of bands follows the predicted ring count.
import * as THREE from '../../vendor/three.min.js';

export function createShell({ holder, cssVar, calm }) {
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
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.set(0, 2.9, 7.4);
  camera.lookAt(0, 0.2, 0);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x1a2350, 1.6);
  const key = new THREE.DirectionalLight(0xfff0dd, 2.6);
  key.position.set(4, 7, 5);
  const rim = new THREE.PointLight(0x6fd0ff, 40, 30, 1.6);
  rim.position.set(-5, 2, -3);
  scene.add(hemi, key, rim);

  const pearl = new THREE.MeshStandardMaterial({ color: 0xbfe9ff, roughness: 0.2, metalness: 0.7, emissive: 0x1d4763, emissiveIntensity: 0.35 });
  const pearlWarm = new THREE.MeshStandardMaterial({ color: 0xffd9a8, roughness: 0.22, metalness: 0.65, emissive: 0x5e3a1a, emissiveIntensity: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x27325f, roughness: 0.6 });
  const band = new THREE.TorusGeometry(1, 0.5, 12, 72);
  const cap = new THREE.SphereGeometry(1, 20, 14);
  const poreGeo = new THREE.SphereGeometry(1, 10, 8);

  const turn = new THREE.Group();
  const shell = new THREE.Group();
  turn.add(shell);
  scene.add(turn);

  const view = { rotY: -0.5, tilt: 0.18, auto: !calm(), dragging: null, target: null, current: { length: 2.6, diameter: 2.0, height: 0.7, rings: 10 } };

  // Rebuild the bands whenever the ring count changes; resize them every frame.
  let built = 0;
  function build(count) {
    shell.clear();
    for (let k = 1; k <= count; k++) shell.add(new THREE.Mesh(band, k % 2 ? pearl : pearlWarm));
    shell.add(new THREE.Mesh(cap, pearl));
    for (let p = 0; p < 5; p++) shell.add(new THREE.Mesh(poreGeo, dark));
    built = count;
  }

  function shape({ length, diameter, height, rings }) {
    const count = Math.max(3, Math.min(26, Math.round(rings)));
    if (count !== built) build(count);
    const half = length / 2;
    const halfWide = diameter / 2;
    const tube = (0.62 * half) / count;
    for (let k = 1; k <= count; k++) {
      const angle = (k / count) * 1.42;                 // from the apex down to the rim
      const s = Math.sin(angle);
      const mesh = shell.children[k - 1];
      mesh.rotation.x = Math.PI / 2;
      mesh.scale.set(half * s, halfWide * s, tube * 2.2);
      mesh.position.set((1 - s) * length * 0.2 - length * 0.05, Math.cos(angle) * height, 0);
    }
    const top = shell.children[count];
    top.scale.set(tube * 1.6, tube * 1.2, tube * 1.6);
    top.position.set(length * 0.15, height + tube * 0.3, 0);
    for (let p = 0; p < 5; p++) {
      const pore = shell.children[count + 1 + p];
      const a = 2.2 + p * 0.32;
      pore.scale.setScalar(Math.max(0.035, tube * 0.42));
      pore.position.set(Math.cos(a) * half * 0.86 - length * 0.05, Math.cos(1.25) * height + tube, Math.sin(a) * halfWide * 0.86);
    }
  }

  function resize() {
    const box = holder.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, box.width), Math.max(1, box.height), false);
    camera.aspect = Math.max(1, box.width) / Math.max(1, box.height);
    camera.updateProjectionMatrix();
  }

  let raf = 0;
  let running = false;
  let last = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (view.target) {
      const k = calm() ? 1 : Math.min(1, dt * 7);         // ease towards the new size
      for (const name of Object.keys(view.current)) view.current[name] += (view.target[name] - view.current[name]) * k;
      shape(view.current);
    }
    if (view.auto && !view.dragging) view.rotY += dt * 0.35;
    turn.rotation.set(view.tilt, view.rotY, 0);
    renderer.render(scene, camera);
  }
  function start() { if (!running && !document.hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { running = false; cancelAnimationFrame(raf); }

  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (event) => { view.dragging = { x: event.clientX, y: event.clientY }; view.auto = false; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', (event) => {
    if (!view.dragging) return;
    view.rotY += (event.clientX - view.dragging.x) * 0.01;
    view.tilt = Math.max(-0.5, Math.min(1.1, view.tilt + (event.clientY - view.dragging.y) * 0.006));
    view.dragging = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointerup', () => { view.dragging = null; });

  function setTheme() {
    const light = document.documentElement.dataset.theme === 'light';
    hemi.intensity = light ? 2.4 : 1.6;
    hemi.groundColor.set(light ? 0xcfc8b8 : 0x1a2350);
    dark.color.set(light ? 0x1d2757 : 0x27325f);
  }

  shape(view.current);
  setTheme();
  resize();
  new ResizeObserver(resize).observe(holder);
  new IntersectionObserver((entries) => { if (entries[0].isIntersecting) start(); else stop(); }).observe(holder);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });

  return {
    // Sizes arrive in millimetres; 40 mm is one unit in the scene.
    update({ length, diameter, height, rings }) { view.target = { length: length / 40, diameter: diameter / 40, height: (height / 40) * 1.5, rings }; },
    setTheme,
    spin(on) { view.auto = on; },
    isSpinning: () => view.auto,
    bands: () => built,
  };
}
