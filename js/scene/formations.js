// Target shapes for the particle field. Every station along the scroll path
// has one formation; the same particles move from one to the next.
//
// Each formation is two flat arrays:
//   a: x, y, z, tone   (tone 0 = cool accent, 1 = warm accent, 0.5 = neutral)
//   b: size, flow, spin (flow >= 0 makes a point pulse along a path,
//                        spin 1 lets the point rotate with its station)

export const STATIONS = [
  { id: 'hero', center: [0, 0, 0], side: 1, distance: 30, radius: 10.5 },
  { id: 'about', center: [10, -6, -70], side: 1, distance: 34, radius: 10 },
  { id: 'experience', center: [-12, 4, -140], side: -1, distance: 32, radius: 7 },
  { id: 'skills', center: [12, -4, -210], side: 1, distance: 32, radius: 10.5 },
  { id: 'projects', center: [-10, 6, -280], side: 1, distance: 32, radius: 9.5 },
  { id: 'education', center: [8, -2, -350], side: -1, distance: 34, radius: 10 },
  { id: 'contact', center: [0, 2, -420], side: 1, distance: 32, radius: 10.5 },
];

// Where the stage for each job sits on the pipeline, newest job first.
export const PIPELINE_POINTS = [
  [-6, -14, 0], [-3.2, -9, 1], [3.2, -3, -1], [-3.2, 3, 1], [3.2, 9, -1], [6, 14, 0],
];
export const stageT = (jobIndex) => (4 - jobIndex) / 5;

// Project positions inside the constellation, relative to its station.
export const PROJECT_SLOTS = [
  [-5.5, 7.5, 0], [5.5, 4.6, -1], [-5, 0.4, 1], [5.5, -3, 0], [-3.5, -7.6, -1], [6, -9.5, 1],
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gauss = (rand) => {
  // Sum of uniforms: cheap, bounded bell curve in about [-1, 1].
  return (rand() + rand() + rand() + rand() - 2) / 2;
};

export function skillLayout(groups) {
  // Cluster centres on a tilted ring, relative to the skills station.
  return groups.map((group, i) => {
    const angle = (i / groups.length) * Math.PI * 2 + 0.4;
    const radius = 7.4;
    return {
      id: group.id,
      name: group.name,
      angle,
      position: [Math.cos(angle) * radius, (i % 2 === 0 ? 1 : -1) * 3.3, Math.sin(angle) * radius],
      radius: 1.35 + group.count * 0.13,
      weight: 2 + group.count,
    };
  });
}

export function buildFormations(THREE, count, { skillGroups, projectCount }) {
  const rand = mulberry32(20260412);
  const make = () => ({ a: new Float32Array(count * 4), b: new Float32Array(count * 3) });
  const put = (f, i, x, y, z, tone, size, flow = -1, spin = 0) => {
    f.a[i * 4] = x; f.a[i * 4 + 1] = y; f.a[i * 4 + 2] = z; f.a[i * 4 + 3] = tone;
    f.b[i * 3] = size; f.b[i * 3 + 1] = flow; f.b[i * 3 + 2] = spin;
  };
  const C = (id) => STATIONS.find((s) => s.id === id).center;

  // ---- Loose: where the points drift before the hero structure assembles.
  const loose = make();
  {
    const c = C('hero');
    for (let i = 0; i < count; i++) {
      put(loose, i, c[0] + (rand() - 0.5) * 90, c[1] + (rand() - 0.5) * 54, c[2] + (rand() - 0.5) * 60 - 6, rand(), 0.1 + rand() * 0.16, -1, 1);
    }
  }

  // ---- Hero: a connected structure. Nodes on a shell, points along the links.
  const hero = make();
  {
    const c = C('hero');
    const nodes = [];
    const nodeCount = 64;
    for (let k = 0; k < nodeCount; k++) {
      const y = 1 - (k / (nodeCount - 1)) * 2;
      const ring = Math.sqrt(1 - y * y);
      const theta = k * 2.399963;
      const r = 8.6 + gauss(rand) * 2.2;
      nodes.push([Math.cos(theta) * ring * r * 1.12, y * r * 0.92, Math.sin(theta) * ring * r]);
    }
    const edges = [];
    nodes.forEach((n, k) => {
      const near = nodes
        .map((m, j) => ({ j, d: (m[0] - n[0]) ** 2 + (m[1] - n[1]) ** 2 + (m[2] - n[2]) ** 2 }))
        .filter((o) => o.j !== k)
        .sort((p, q) => p.d - q.d)
        .slice(0, 3);
      near.forEach((o) => { if (o.j > k || !edges.some((e) => e[0] === o.j && e[1] === k)) edges.push([k, o.j]); });
    });
    for (let i = 0; i < count; i++) {
      const pick = rand();
      if (pick < 0.16) {
        const n = nodes[Math.floor(rand() * nodes.length)];
        put(hero, i, c[0] + n[0] + gauss(rand) * 0.42, c[1] + n[1] + gauss(rand) * 0.42, c[2] + n[2] + gauss(rand) * 0.42, 0.86 + rand() * 0.14, 0.16 + rand() * 0.16, -1, 1);
      } else if (pick < 0.86) {
        const [p, q] = edges[Math.floor(rand() * edges.length)];
        const t = rand();
        const j = 0.07;
        put(hero, i,
          c[0] + nodes[p][0] + (nodes[q][0] - nodes[p][0]) * t + gauss(rand) * j,
          c[1] + nodes[p][1] + (nodes[q][1] - nodes[p][1]) * t + gauss(rand) * j,
          c[2] + nodes[p][2] + (nodes[q][2] - nodes[p][2]) * t + gauss(rand) * j,
          0.02 + rand() * 0.22, 0.1 + rand() * 0.1, -1, 1);
      } else {
        const r = 12 + rand() * 12;
        const th = rand() * Math.PI * 2;
        const ph = Math.acos(2 * rand() - 1);
        put(hero, i, c[0] + r * Math.sin(ph) * Math.cos(th), c[1] + r * Math.cos(ph) * 0.7, c[2] + r * Math.sin(ph) * Math.sin(th), 0.4 + rand() * 0.2, 0.07 + rand() * 0.08, -1, 1);
      }
    }
  }

  // ---- About: raw, scattered points. A loose cloud with a few clumps.
  const about = make();
  {
    const c = C('about');
    const clumps = Array.from({ length: 7 }, () => [(rand() - 0.5) * 22, (rand() - 0.5) * 14, (rand() - 0.5) * 12, 1.6 + rand() * 2.4]);
    for (let i = 0; i < count; i++) {
      if (rand() < 0.55) {
        const k = clumps[Math.floor(rand() * clumps.length)];
        put(about, i, c[0] + k[0] + gauss(rand) * k[3] * 1.6, c[1] + k[1] + gauss(rand) * k[3] * 1.6, c[2] + k[2] + gauss(rand) * k[3] * 1.6, rand() < 0.3 ? 0.9 : 0.1 + rand() * 0.3, 0.1 + rand() * 0.16, -1, 1);
      } else {
        put(about, i, c[0] + (rand() - 0.5) * 36, c[1] + (rand() - 0.5) * 22, c[2] + (rand() - 0.5) * 20, rand(), 0.08 + rand() * 0.12, -1, 1);
      }
    }
  }

  // ---- Experience: a pipeline. Points flow through a tube and four stage rings.
  const experience = make();
  {
    const c = C('experience');
    const curve = new THREE.CatmullRomCurve3(PIPELINE_POINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const stages = [0, 1, 2, 3].map(stageT);
    const up = new THREE.Vector3(0, 0, 1);
    const pos = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const n1 = new THREE.Vector3();
    const n2 = new THREE.Vector3();
    const frame = (t) => {
      curve.getPoint(t, pos);
      curve.getTangent(t, tan);
      n1.crossVectors(tan, up).normalize();
      n2.crossVectors(tan, n1).normalize();
    };
    for (let i = 0; i < count; i++) {
      const pick = rand();
      if (pick < 0.62) {
        const t = rand();
        frame(t);
        const pinch = stages.reduce((m, s) => Math.max(m, Math.exp(-(((t - s) / 0.035) ** 2))), 0);
        const r = (1.5 - pinch * 0.75) * Math.sqrt(rand());
        const ang = rand() * Math.PI * 2;
        put(experience, i,
          c[0] + pos.x + (n1.x * Math.cos(ang) + n2.x * Math.sin(ang)) * r,
          c[1] + pos.y + (n1.y * Math.cos(ang) + n2.y * Math.sin(ang)) * r,
          c[2] + pos.z + (n1.z * Math.cos(ang) + n2.z * Math.sin(ang)) * r,
          0.06 + rand() * 0.2, 0.1 + rand() * 0.1, t, 0);
      } else if (pick < 0.84) {
        const s = stages[Math.floor(rand() * stages.length)];
        frame(s);
        const ang = rand() * Math.PI * 2;
        const r = 2.5 + gauss(rand) * 0.09;
        put(experience, i,
          c[0] + pos.x + (n1.x * Math.cos(ang) + n2.x * Math.sin(ang)) * r,
          c[1] + pos.y + (n1.y * Math.cos(ang) + n2.y * Math.sin(ang)) * r,
          c[2] + pos.z + (n1.z * Math.cos(ang) + n2.z * Math.sin(ang)) * r,
          0.9, 0.12 + rand() * 0.1, -1, 0);
      } else {
        put(experience, i, c[0] + (rand() - 0.5) * 40, c[1] + (rand() - 0.5) * 40, c[2] + (rand() - 0.5) * 22 - 8, 0.5, 0.06 + rand() * 0.08, -1, 0);
      }
    }
  }

  // ---- Skills: one cluster per skill group around a small core.
  const skills = make();
  const layout = skillLayout(skillGroups);
  {
    const c = C('skills');
    const total = layout.reduce((sum, g) => sum + g.weight, 0);
    for (let i = 0; i < count; i++) {
      const pick = rand();
      if (pick < 0.78) {
        let r = rand() * total;
        let g = layout[0];
        for (const item of layout) { r -= item.weight; if (r <= 0) { g = item; break; } }
        const idx = layout.indexOf(g);
        const rr = g.radius * Math.cbrt(rand());
        const th = rand() * Math.PI * 2;
        const ph = Math.acos(2 * rand() - 1);
        put(skills, i,
          c[0] + g.position[0] + rr * Math.sin(ph) * Math.cos(th),
          c[1] + g.position[1] + rr * Math.cos(ph),
          c[2] + g.position[2] + rr * Math.sin(ph) * Math.sin(th),
          idx % 2 === 0 ? 0.05 + rand() * 0.2 : 0.8 + rand() * 0.2, 0.1 + rand() * 0.13, -1, 1);
      } else if (pick < 0.95) {
        const g = layout[Math.floor(rand() * layout.length)];
        const t = 0.12 + rand() * 0.76;
        put(skills, i, c[0] + g.position[0] * t + gauss(rand) * 0.06, c[1] + g.position[1] * t + gauss(rand) * 0.06, c[2] + g.position[2] * t + gauss(rand) * 0.06, 0.5, 0.07 + rand() * 0.05, t, 1);
      } else {
        const rr = 0.75 * Math.cbrt(rand());
        const th = rand() * Math.PI * 2;
        const ph = Math.acos(2 * rand() - 1);
        put(skills, i, c[0] + rr * Math.sin(ph) * Math.cos(th), c[1] + rr * Math.cos(ph), c[2] + rr * Math.sin(ph) * Math.sin(th), 0.55, 0.12 + rand() * 0.1, -1, 1);
      }
    }
  }

  // ---- Projects: a constellation. Star dust, links between projects, orbit rings.
  const projects = make();
  {
    const c = C('projects');
    const slots = PROJECT_SLOTS.slice(0, projectCount);
    for (let i = 0; i < count; i++) {
      const pick = rand();
      if (pick < 0.46) {
        put(projects, i, c[0] + (rand() - 0.5) * 56, c[1] + (rand() - 0.5) * 38, c[2] - 3 - rand() * 22, rand() < 0.2 ? 0.9 : 0.3 + rand() * 0.3, 0.06 + rand() * 0.12, -1, 0);
      } else if (pick < 0.74) {
        const k = Math.floor(rand() * (slots.length - 1));
        const p = slots[k];
        const q = slots[k + 1];
        const t = rand();
        put(projects, i, c[0] + p[0] + (q[0] - p[0]) * t + gauss(rand) * 0.05, c[1] + p[1] + (q[1] - p[1]) * t + gauss(rand) * 0.05, c[2] + p[2] + (q[2] - p[2]) * t - 0.6 + gauss(rand) * 0.05, 0.12, 0.07 + rand() * 0.05, (k + t) / slots.length, 0);
      } else {
        const p = slots[Math.floor(rand() * slots.length)];
        const ang = rand() * Math.PI * 2;
        const r = 2.9 + gauss(rand) * 0.12;
        put(projects, i, c[0] + p[0] + Math.cos(ang) * r, c[1] + p[1] + Math.sin(ang) * r * 0.36, c[2] + p[2] + Math.sin(ang) * r * 0.9, 0.85, 0.07 + rand() * 0.07, -1, 0);
      }
    }
  }

  // ---- Education: a calm horizon made of rows of points.
  const horizon = (f, i, c, lift) => {
    const rows = 44;
    const row = Math.floor(rand() * rows);
    const z = -40 + (row / (rows - 1)) * 62;
    const x = (rand() - 0.5) * 110;
    const y = -8 + lift + Math.sin(x * 0.16 + row * 0.5) * 0.7 + Math.cos(z * 0.21) * 0.9;
    put(f, i, c[0] + x, c[1] + y, c[2] + z, 0.08 + rand() * 0.18, 0.1 + rand() * 0.08, (row / rows + x / 220 + 1) % 1, 0);
  };
  const education = make();
  {
    const c = C('education');
    for (let i = 0; i < count; i++) {
      if (rand() < 0.8) horizon(education, i, c, 0);
      else {
        // A low arc on the horizon, like a rising light.
        const ang = Math.PI * rand();
        const r = 9 + gauss(rand) * 0.5 * (rand() < 0.5 ? 1 : 3);
        put(education, i, c[0] + Math.cos(ang) * r, c[1] - 7 + Math.sin(ang) * r, c[2] - 26, 0.92, 0.1 + rand() * 0.12, -1, 0);
      }
    }
  }

  // ---- Contact: a globe above the same horizon.
  const contact = make();
  {
    const c = C('contact');
    const globeCount = Math.floor(count * 0.56);
    for (let i = 0; i < count; i++) {
      if (i < globeCount) {
        const y = 1 - (i / (globeCount - 1)) * 2;
        const ring = Math.sqrt(Math.max(0, 1 - y * y));
        const th = i * 2.399963;
        const r = 7.2;
        const band = Math.abs(Math.sin(y * 9)) > 0.93;
        put(contact, i, c[0] + Math.cos(th) * ring * r, c[1] + 2.5 + y * r, c[2] + Math.sin(th) * ring * r, band ? 0.95 : 0.1 + rand() * 0.2, band ? 0.14 : 0.09 + rand() * 0.07, -1, 1);
      } else if (rand() < 0.2) {
        const ang = rand() * Math.PI * 2;
        const r = 10.2 + gauss(rand) * 0.07;
        put(contact, i, c[0] + Math.cos(ang) * r, c[1] + 2.5 + Math.sin(ang) * r * 0.24, c[2] + Math.sin(ang) * r, 0.9, 0.08 + rand() * 0.05, ang / (Math.PI * 2), 1);
      } else {
        horizon(contact, i, c, -3);
      }
    }
  }

  return {
    loose,
    list: [hero, about, experience, skills, projects, education, contact],
    skillLayout: layout,
  };
}
