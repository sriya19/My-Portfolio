// The project constellation: one small lit object per project, each built
// from simple geometry that hints at what the project does.
import { mulberry32, PROJECT_SLOTS } from './formations.js';

export function createProjects(THREE, ids, center) {
  const root = new THREE.Group();
  root.position.set(center[0], center[1], center[2]);

  const mat = {
    cool: new THREE.MeshStandardMaterial({ color: 0x6fd0ff, roughness: 0.35, metalness: 0.25, emissive: 0x1b6f9c, emissiveIntensity: 0.55 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffb454, roughness: 0.4, metalness: 0.2, emissive: 0xb5651d, emissiveIntensity: 0.55 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xf3eee2, roughness: 0.65, metalness: 0.05 }),
    navy: new THREE.MeshStandardMaterial({ color: 0x33407f, roughness: 0.6, metalness: 0.1 }),
    red: new THREE.MeshStandardMaterial({ color: 0xff6b5e, roughness: 0.4, metalness: 0.1, emissive: 0xc23a2e, emissiveIntensity: 0.8 }),
    ball: new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.42, metalness: 0.08, emissive: 0x4a0f0b, emissiveIntensity: 0.5 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xecc98f, roughness: 0.6, metalness: 0.05 }),
    pearl: new THREE.MeshStandardMaterial({ color: 0xbfe9ff, roughness: 0.18, metalness: 0.75, emissive: 0x24506e, emissiveIntensity: 0.4 }),
    pearlWarm: new THREE.MeshStandardMaterial({ color: 0xffd9a8, roughness: 0.2, metalness: 0.7, emissive: 0x6e4420, emissiveIntensity: 0.4 }),
    stoneA: new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.85 }),
    stoneB: new THREE.MeshStandardMaterial({ color: 0x8e96ad, roughness: 0.85 }),
    stoneC: new THREE.MeshStandardMaterial({ color: 0x3b4470, roughness: 0.8 }),
  };

  // Soft glow behind each object.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const grad = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);

  const builders = {
    // A searchable node cloud with a lens passing over it.
    mindcube() {
      const g = new THREE.Group();
      const cloud = new THREE.Group();
      const rand = mulberry32(11);
      const nodes = [];
      for (let i = 0; i < 24; i++) {
        const r = 1.95 * Math.cbrt(rand());
        const th = rand() * Math.PI * 2;
        const ph = Math.acos(2 * rand() - 1);
        nodes.push(new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)));
      }
      const small = new THREE.SphereGeometry(0.15, 14, 10);
      const big = new THREE.SphereGeometry(0.24, 16, 12);
      nodes.forEach((p, i) => {
        const m = new THREE.Mesh(i % 5 === 0 ? big : small, i % 5 === 0 ? mat.warm : mat.cool);
        m.position.copy(p);
        cloud.add(m);
      });
      const linePts = [];
      nodes.forEach((p, i) => {
        const near = nodes.map((q, j) => ({ j, d: p.distanceToSquared(q) })).filter((o) => o.j !== i).sort((a, b) => a.d - b.d).slice(0, 2);
        near.forEach((o) => linePts.push(p.x, p.y, p.z, nodes[o.j].x, nodes[o.j].y, nodes[o.j].z));
      });
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(linePts), 3));
      cloud.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.5 })));
      g.add(cloud);

      const lens = new THREE.Group();
      lens.add(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 10, 40), mat.warm));
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.95, 10), mat.warm);
      handle.position.set(0.82, -0.82, 0);
      handle.rotation.z = Math.PI / 4;
      lens.add(handle);
      g.add(lens);
      return { group: g, update(t) { cloud.rotation.y = t * 0.28; cloud.rotation.x = Math.sin(t * 0.2) * 0.2; lens.position.set(Math.cos(t * 0.7) * 1.1, Math.sin(t * 0.9) * 0.8, 2.1); } };
    },

    // A stack of notes with one sentence highlighted.
    'clinical-qa'() {
      const g = new THREE.Group();
      const sheetGeo = new THREE.BoxGeometry(2.3, 3.0, 0.06);
      for (let i = 2; i >= 0; i--) {
        const sheet = new THREE.Mesh(sheetGeo, i === 0 ? mat.bone : mat.navy);
        sheet.position.set(i * 0.22, -i * 0.12, -i * 0.26);
        sheet.rotation.z = -i * 0.1;
        g.add(sheet);
      }
      const lineGeo = new THREE.BoxGeometry(1.7, 0.09, 0.02);
      for (let k = 0; k < 6; k++) {
        if (k === 3) continue;
        const line = new THREE.Mesh(lineGeo, mat.navy);
        line.position.set(k === 5 ? -0.3 : 0, 1.05 - k * 0.4, 0.045);
        if (k === 5) line.scale.x = 0.65;
        g.add(line);
      }
      const mark = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.28, 0.035), mat.warm.clone());
      mark.position.set(0, 1.05 - 3 * 0.4, 0.05);
      g.add(mark);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), mat.cool);
      dot.position.set(1.45, 1.75, 0.35);
      g.add(dot);
      return { group: g, update(t) { g.rotation.y = Math.sin(t * 0.55) * 0.42; g.rotation.x = Math.sin(t * 0.4) * 0.08; mark.material.emissiveIntensity = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.2)); dot.position.y = 1.75 + Math.sin(t * 1.4) * 0.08; } };
    },

    // Streams of payments passing a gate, with a few outliers in red.
    fraud() {
      const g = new THREE.Group();
      const tokenGeo = new THREE.BoxGeometry(0.44, 0.3, 0.3);
      const tokens = [];
      const lanes = [1.05, 0, -1.05];
      lanes.forEach((y, lane) => {
        for (let k = 0; k < 6; k++) {
          const index = lane * 6 + k;
          const odd = index === 4 || index === 9 || index === 15;
          const m = new THREE.Mesh(tokenGeo, odd ? mat.red : mat.cool);
          m.userData = { lane, offset: k / 6, y, odd, z: (lane - 1) * 0.5 };
          tokens.push(m);
          g.add(m);
        }
      });
      const gate = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.055, 10, 56), mat.warm);
      gate.rotation.y = Math.PI / 2;
      g.add(gate);
      g.rotation.y = -0.5;
      return {
        group: g,
        update(t) {
          for (const m of tokens) {
            const speed = 0.11 + m.userData.lane * 0.03;
            const u = (m.userData.offset + t * speed) % 1;
            m.position.set(-2.7 + u * 5.4, m.userData.y, m.userData.z);
            const edge = Math.min(u, 1 - u) * 6;
            let s = Math.min(1, edge);
            if (m.userData.odd) s *= 1.15 + 0.25 * Math.sin(t * 4 + m.userData.offset * 9);
            m.scale.setScalar(Math.max(0.001, s));
          }
          gate.scale.setScalar(1 + Math.sin(t * 1.6) * 0.03);
        },
      };
    },

    // A cricket ball and a set of stumps.
    ipl() {
      const g = new THREE.Group();
      const ball = new THREE.Group();
      ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), mat.ball));
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.955, 0.04, 8, 56), mat.bone);
      ball.add(seam);
      const seam2 = seam.clone();
      seam2.scale.setScalar(0.995);
      seam2.position.z = 0.07;
      ball.add(seam2);
      ball.position.set(-1.25, -0.7, 0.5);
      ball.rotation.set(0.5, 0.3, 0.4);
      g.add(ball);
      const stumpGeo = new THREE.CylinderGeometry(0.09, 0.09, 3.0, 14);
      [0.75, 1.2, 1.65].forEach((x) => {
        const s = new THREE.Mesh(stumpGeo, mat.wood);
        s.position.set(x, 0, -0.2);
        g.add(s);
      });
      const bailGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.46, 10);
      [0.975, 1.425].forEach((x) => {
        const b = new THREE.Mesh(bailGeo, mat.wood);
        b.rotation.z = Math.PI / 2;
        b.position.set(x, 1.55, -0.2);
        g.add(b);
      });
      return { group: g, update(t) { ball.rotation.x = 0.5 + t * 0.9; ball.position.y = -0.7 + Math.abs(Math.sin(t * 1.3)) * 0.5; g.rotation.y = Math.sin(t * 0.4) * 0.35 - 0.2; } };
    },

    // A layered shell: rings that grow like the growth lines of an abalone.
    abalone() {
      const g = new THREE.Group();
      const shell = new THREE.Group();
      const layers = 9;
      for (let k = 0; k < layers; k++) {
        const u = k / (layers - 1);
        const radius = 0.3 + u * 1.85;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.17, 12, 48), k % 2 === 0 ? mat.pearl : mat.pearlWarm);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(u * 0.55, Math.cos(u * Math.PI * 0.5) * 1.15 - 0.4, 0);
        ring.scale.set(1.18, 1, 1);
        shell.add(ring);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat.pearl);
      cap.position.set(0, 0.78, 0);
      shell.add(cap);
      for (let k = 0; k < 5; k++) {
        const pore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat.navy);
        const a = -0.9 + k * 0.42;
        pore.position.set(0.55 + Math.cos(a) * 2.35, -0.32, Math.sin(a) * 2.0);
        shell.add(pore);
      }
      shell.rotation.x = 0.42;
      g.add(shell);
      return { group: g, update(t) { shell.rotation.y = t * 0.35; shell.rotation.x = 0.42 + Math.sin(t * 0.5) * 0.14; } };
    },

    // Stacked stone slabs.
    'stone-dash'() {
      const g = new THREE.Group();
      const geo = new THREE.BoxGeometry(3.2, 0.34, 2.0);
      [[mat.stoneC, -0.55, 0.0, 0.1], [mat.stoneB, 0, 0.25, -0.12], [mat.stoneA, 0.55, -0.15, 0.18]].forEach(([m, y, x, r]) => {
        const slab = new THREE.Mesh(geo, m);
        slab.position.set(x, y, 0);
        slab.rotation.y = r;
        g.add(slab);
      });
      g.rotation.x = 0.35;
      return { group: g, update(t) { g.rotation.y = t * 0.3; } };
    },
  };

  const items = ids.map((id, index) => {
    const built = (builders[id] || builders.mindcube)();
    const holder = new THREE.Group();
    const slot = PROJECT_SLOTS[index % PROJECT_SLOTS.length];
    holder.position.set(slot[0], slot[1], slot[2]);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: index % 2 ? 0xffb454 : 0x6fd0ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(9);
    glow.position.z = -1.2;
    holder.add(glow);
    holder.add(built.group);
    root.add(holder);
    return { id, index, holder, glow, update: built.update, phase: index * 1.7, scale: 0, hot: 0, world: new THREE.Vector3() };
  });

  root.visible = false;

  function update(time, dt, presence, activeId) {
    root.visible = presence > 0.01;
    if (!root.visible) return;
    for (const item of items) {
      item.update(time + item.phase);
      const hot = item.id === activeId ? 1 : 0;
      item.hot += (hot - item.hot) * Math.min(1, dt * 8);
      const delay = item.index * 0.08;
      const grow = Math.min(1, Math.max(0, (presence - delay) / (1 - delay * 0.9)));
      const eased = grow * grow * (3 - 2 * grow);
      item.holder.scale.setScalar(Math.max(0.0001, eased * 1.3 * (1 + item.hot * 0.2)));
      item.holder.position.y = PROJECT_SLOTS[item.index][1] + Math.sin(time * 0.6 + item.phase) * 0.18;
      item.glow.material.opacity = item.glowBase * (0.22 + item.hot * 0.4);
      item.holder.getWorldPosition(item.world);
    }
  }

  function setTheme(palette) {
    for (const item of items) item.glowBase = palette.additive ? 1 : 0;
    mat.navy.color.set(palette.additive ? 0x33407f : 0x1d2757);
  }

  // Nearest project under a ray, using a generous sphere around each object.
  function pick(ray) {
    let best = null;
    let bestDist = Infinity;
    for (const item of items) {
      if (item.holder.scale.x < 0.5) continue;
      const d2 = ray.distanceSqToPoint(item.world);
      if (d2 < 3.1 * 3.1) {
        const along = item.world.distanceToSquared(ray.origin);
        if (along < bestDist) { bestDist = along; best = item; }
      }
    }
    return best;
  }

  return { root, items, update, setTheme, pick };
}
