// One particle field for the whole page. The GPU blends every point from its
// place in one formation to its place in the next.

const vertexShader = /* glsl */ `
  uniform float uMix;
  uniform float uTime;
  uniform float uScale;
  uniform float uMotion;
  uniform float uRotFrom;
  uniform float uRotTo;
  uniform vec3 uCenterFrom;
  uniform vec3 uCenterTo;
  uniform vec3 uPointer;
  uniform float uPointerPush;
  uniform float uNear;
  uniform float uFar;

  attribute vec4 aFrom;
  attribute vec4 aTo;
  attribute vec3 aFromB;
  attribute vec3 aToB;
  attribute vec4 aSeed;

  varying float vTone;
  varying float vAlpha;

  vec3 spinY(vec3 p, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  }

  void main() {
    // Each point leaves and arrives at a slightly different moment.
    float m = clamp(uMix * 1.5 - aSeed.x * 0.5, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);

    vec3 from = uCenterFrom + spinY(aFrom.xyz - uCenterFrom, uRotFrom * aFromB.z);
    vec3 to = uCenterTo + spinY(aTo.xyz - uCenterTo, uRotTo * aToB.z);
    vec3 p = mix(from, to, m);

    // Swing wide while travelling, so the move reads as a flight.
    float travel = sin(m * 3.14159265);
    p += (aSeed.yzw - 0.5) * travel * 9.0;

    // Gentle drift so the field never looks frozen.
    float t = uTime * (0.2 + aSeed.y * 0.3);
    p += vec3(sin(t + aSeed.z * 6.2832), cos(t * 1.3 + aSeed.w * 6.2832), sin(t * 0.7 + aSeed.x * 6.2832)) * 0.14 * uMotion;

    // Points move away from the cursor or a finger.
    vec3 away = p - uPointer;
    float d2 = dot(away, away);
    p += normalize(away + vec3(0.0001)) * uPointerPush * exp(-d2 / 14.0);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float size = mix(aFromB.x, aToB.x, m);
    float tone = mix(aFrom.w, aTo.w, m);
    float flow = m < 0.5 ? aFromB.y : aToB.y;
    float settled = abs(1.0 - 2.0 * m);
    float alpha = 1.0;

    // Points on a path take turns lighting up, which reads as flow.
    float pulse = step(0.0, flow) * settled * pow(0.5 + 0.5 * sin(6.2832 * (flow * 6.0 - uTime * 0.3 * uMotion)), 14.0);
    size *= 1.0 + pulse * 0.7;
    tone = mix(tone, 1.0, pulse * 0.6);
    alpha += pulse * 0.35;

    float depth = -mv.z;
    alpha *= smoothstep(uFar, uNear, depth) * smoothstep(1.0, 6.0, depth);

    gl_PointSize = max(size * uScale / depth, 1.2);
    vTone = tone;
    vAlpha = alpha;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uCool;
  uniform vec3 uWarm;
  uniform vec3 uCore;
  uniform float uOpacity;

  varying float vTone;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float glow = pow(1.0 - d, 1.7);
    vec3 color = mix(uCool, uWarm, smoothstep(0.25, 0.75, vTone));
    color = mix(color, uCore, pow(1.0 - d, 6.0) * 0.65);
    gl_FragColor = vec4(color, glow * vAlpha * uOpacity);
  }
`;

export function createParticles(THREE, count, formations) {
  const geometry = new THREE.BufferGeometry();
  const from = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  const to = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  const fromB = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const toB = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  [from, to, fromB, toB].forEach((attr) => attr.setUsage(THREE.DynamicDrawUsage));

  geometry.setAttribute('aFrom', from);
  geometry.setAttribute('aTo', to);
  geometry.setAttribute('aFromB', fromB);
  geometry.setAttribute('aToB', toB);
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  // Three.js needs a position attribute to draw; the shader ignores it.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));

  const uniforms = {
    uMix: { value: 0 },
    uTime: { value: 0 },
    uScale: { value: 600 },
    uMotion: { value: 1 },
    uRotFrom: { value: 0 },
    uRotTo: { value: 0 },
    uCenterFrom: { value: new THREE.Vector3() },
    uCenterTo: { value: new THREE.Vector3() },
    uPointer: { value: new THREE.Vector3(0, 0, 9999) },
    uPointerPush: { value: 0 },
    uNear: { value: 58 },
    uFar: { value: 118 },
    uCool: { value: new THREE.Color() },
    uWarm: { value: new THREE.Color() },
    uCore: { value: new THREE.Color() },
    uOpacity: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  let current = [null, null];
  function setPair(a, b) {
    if (current[0] !== a) { from.array.set(a.a); fromB.array.set(a.b); from.needsUpdate = true; fromB.needsUpdate = true; }
    if (current[1] !== b) { to.array.set(b.a); toB.array.set(b.b); to.needsUpdate = true; toB.needsUpdate = true; }
    current = [a, b];
  }
  setPair(formations.loose, formations.list[0]);

  function setTheme(palette) {
    uniforms.uCool.value.set(palette.cool);
    uniforms.uWarm.value.set(palette.warm);
    uniforms.uCore.value.set(palette.core);
    uniforms.uOpacity.value = palette.opacity;
    material.blending = palette.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    material.needsUpdate = true;
  }

  return { points, uniforms, setPair, setTheme, geometry, material };
}
