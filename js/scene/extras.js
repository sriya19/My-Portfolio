// Labels and markers that sit on top of the particle field: the stage marker
// on the experience pipeline and the labels on the skill clusters.
import { PIPELINE_POINTS, stageT } from './formations.js';

function textSprite(THREE, lines, colors) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 176;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(6.4, 1.76, 1);
  sprite.renderOrder = 5;

  function draw(palette) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 50px Inter, system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = palette.labelHalo;
    ctx.fillStyle = palette.label;
    const y = lines[1] ? 62 : 88;
    ctx.strokeText(lines[0], 320, y);
    ctx.fillText(lines[0], 320, y);
    if (lines[1]) {
      ctx.font = '500 36px Inter, system-ui, sans-serif';
      ctx.fillStyle = palette.labelMuted;
      ctx.strokeText(lines[1], 320, 122);
      ctx.fillText(lines[1], 320, 122);
    }
    texture.needsUpdate = true;
  }
  draw(colors);
  return { sprite, draw };
}

export function createPipelineExtras(THREE, center, jobs, palette) {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const curve = new THREE.CatmullRomCurve3(PIPELINE_POINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

  const stages = jobs.map((job, i) => {
    const t = stageT(i);
    const position = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const label = textSprite(THREE, [job.company, job.years], palette);
    label.sprite.position.set(position.x > 0 ? position.x - 7.6 : position.x + 7.6, position.y, position.z);
    group.add(label.sprite);
    return { position, tangent, label };
  });

  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(2.5, 0.07, 10, 72),
    new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.95 }),
  );
  group.add(marker);
  const aim = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  let stage = 0;
  const pos = stages[0].position.clone();
  const dir = stages[0].tangent.clone();

  function update(dt, presence, time) {
    group.visible = presence > 0.02;
    if (!group.visible) return;
    const target = stages[stage];
    const k = Math.min(1, dt * 5);
    pos.lerp(target.position, k);
    dir.lerp(target.tangent, k).normalize();
    marker.position.copy(pos);
    marker.quaternion.setFromUnitVectors(zAxis, dir);
    const pulse = 1 + Math.sin(time * 2.4) * 0.04;
    marker.scale.setScalar(pulse * presence);
    marker.material.opacity = 0.95 * presence;
    stages.forEach((s, i) => { s.label.sprite.material.opacity = presence * (i === stage ? 1 : 0.5); });
    aim.copy(pos);
  }

  return {
    group,
    update,
    setStage(i) { stage = Math.max(0, Math.min(stages.length - 1, i)); },
    setTheme(p) { stages.forEach((s) => s.label.draw(p)); marker.material.color.set(p.warm); },
  };
}

export function createSkillExtras(THREE, center, layout, palette) {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const clusters = layout.map((g) => {
    const label = textSprite(THREE, [g.name], palette);
    label.sprite.scale.set(5.6, 1.54, 1);
    group.add(label.sprite);
    return { ...g, label, base: new THREE.Vector3(g.position[0], g.position[1], g.position[2]), world: new THREE.Vector3(), hot: 0 };
  });

  const state = { angle: 0, velocity: 0, target: null, dragging: false, restUntil: 0, active: -1 };
  const tmp = new THREE.Vector3();

  function update(dt, presence, time, calm) {
    group.visible = presence > 0.02;
    if (state.dragging) {
      // the pointer handler moves the angle directly
    } else if (state.target !== null) {
      let diff = state.target - state.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      state.angle += diff * Math.min(1, dt * 4);
      if (Math.abs(diff) < 0.002) state.target = null;
    } else {
      state.angle += state.velocity * dt;
      state.velocity *= Math.exp(-dt * 2.2);
      if (!calm && time > state.restUntil) state.angle += dt * 0.07;
    }
    if (!group.visible) return;
    const c = Math.cos(state.angle);
    const s = Math.sin(state.angle);
    clusters.forEach((cl, i) => {
      // Same rotation as the particle shader uses.
      tmp.set(cl.base.x * c + cl.base.z * s, cl.base.y, -cl.base.x * s + cl.base.z * c);
      cl.label.sprite.position.set(tmp.x, tmp.y + cl.radius + 0.95, tmp.z);
      cl.world.set(center[0] + tmp.x, center[1] + tmp.y, center[2] + tmp.z);
      cl.hot += ((i === state.active ? 1 : 0) - cl.hot) * Math.min(1, dt * 8);
      const depth = Math.max(0, Math.min(1, (tmp.z + 7.4) / 14.8));
      const front = 0.12 + 0.88 * depth * depth;
      cl.label.sprite.material.opacity = presence * Math.min(1, front + cl.hot);
      const scale = 0.78 + depth * 0.22 + cl.hot * 0.18;
      cl.label.sprite.scale.set(5.6 * scale, 1.54 * scale, 1);
    });
  }

  function pick(ray) {
    let best = -1;
    let bestDist = Infinity;
    clusters.forEach((cl, i) => {
      const d2 = ray.distanceSqToPoint(cl.world);
      const reach = cl.radius + 0.9;
      if (d2 < reach * reach) {
        const along = cl.world.distanceToSquared(ray.origin);
        if (along < bestDist) { bestDist = along; best = i; }
      }
    });
    return best;
  }

  function face(i, time) {
    state.active = i;
    if (i < 0) return;
    state.target = clusters[i].angle - Math.PI / 2;
    state.velocity = 0;
    state.restUntil = time + 8;
  }

  return {
    group, state, update, pick, face,
    setTheme(p) { clusters.forEach((cl) => cl.label.draw(p)); },
  };
}
