import * as THREE from 'three';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { DaffodilBayMood } from '../systems/dreamTypes';

export interface DaffodilObstacle {
  x: number;
  z: number;
  r: number;
}

export interface DaffodilReturnRiftEntity {
  group: THREE.Group;
  position: THREE.Vector3;
  dewRingMesh: THREE.Mesh;
  fireflies: Array<{
    sprite: THREE.Sprite;
    base: THREE.Vector3;
    phase: number;
    speed: number;
    baseScale: number;
  }>;
  archGroup: THREE.Group;
  archOuterMat: THREE.MeshBasicMaterial;
  archInnerMat: THREE.MeshBasicMaterial;
  veilMat: THREE.ShaderMaterial;
  dustPoints: THREE.Points;
  dustBase: Float32Array;
  dustMat: THREE.PointsMaterial;
  hitMesh: THREE.Mesh;
  revealAmount: number;
}

export interface DaffodilBayRealm {
  group: THREE.Group;
  envTexture: THREE.Texture;
  obstacles: DaffodilObstacle[];
  boulders: DaffodilObstacle[];
  spawnPos: THREE.Vector3;
  underwaterDefaultCamPos: THREE.Vector3;
  underwaterDefaultTarget: THREE.Vector3;
  returnRift: DaffodilReturnRiftEntity;
  windTimeUniform: { value: number };
  sunDirUniform: { value: THREE.Vector3 };
  moodMixUniform: { value: number };
  waterY: number;
  shoreX: (z: number) => number;
  landDist: (x: number, z: number) => number;
  terrainH: (x: number, z: number) => number;
  terrainNormal: (x: number, z: number) => THREE.Vector3;
  clampLandPosition: (x: number, z: number, playerRadius?: number) => { x: number; z: number; y: number };
  clampUnderwaterTarget: (x: number, y: number, z: number) => THREE.Vector3;
  setMood: (mood: DaffodilBayMood, instant?: boolean) => void;
  getMoodTarget: () => DaffodilBayMood;
  getMoodMix: () => number;
  syncSceneAtmosphere: (
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    bloomPass: UnrealBloomPass | null
  ) => void;
  update: (params: {
    timeSec: number;
    dt: number;
    playerPos: THREE.Vector3;
    cameraPos: THREE.Vector3;
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    bloomPass: UnrealBloomPass | null;
  }) => {
    returnRiftDist: number;
    returnRiftReveal: number;
    underwaterMix: number;
  };
}

/* =========================================================================
   1. Deterministic PRNG & Smooth Quintic FBM Terrain Math
   ========================================================================= */
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const quintic = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = quintic(x - ix);
  const fz = quintic(z - iz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

function smoothFbm(x: number, z: number, oct = 4): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    norm += amp;
    freq *= 2.02;
    amp *= 0.49;
  }
  return v / norm;
}

export const DAFFODIL_WATER_Y = 0.0;

/** Smooth crescent Lake District bay shoreline x = shoreX(z) */
export function daffodilShoreX(z: number): number {
  const bayIndent = -11.5 * Math.exp(-((z - 1.5) * (z - 1.5)) / (23.0 * 23.0));
  const farHeadland = 15.2 * Math.exp(-((z + 32.0) * (z + 32.0)) / (20.5 * 20.5));
  const nearHeadland = 9.2 * Math.exp(-((z - 28.0) * (z - 28.0)) / (22.0 * 22.0));
  const meander = 2.0 * Math.sin(z * 0.082 + 0.35) + 0.95 * Math.cos(z * 0.165 - 0.55);
  return 4.5 + bayIndent + farHeadland + nearHeadland + meander;
}

/** >0 on grassy meadow slope, <0 underwater lakebed */
export function daffodilLandDist(x: number, z: number): number {
  return daffodilShoreX(z) - x;
}

/** Unified smooth FBM heightfield shared by terrain, flowers, trees, boulders & lakebed */
export function daffodilTerrainH(x: number, z: number): number {
  const d = daffodilLandDist(x, z);
  const nBroad = smoothFbm(x * 0.028 + 4.2, z * 0.028 - 2.7, 4) - 0.5;
  const nSoft = smoothFbm(x * 0.075 - 1.9, z * 0.075 + 5.1, 3) - 0.5;

  let h: number;
  if (d < 0) {
    const w = -d;
    const shallowSlope = -3.85 * (1.0 - Math.exp(-w * 0.135));
    const deepBasin = -1.95 * sstep(3.2, 22.0, w);
    const bedUndul = (nBroad * 0.58 + nSoft * 0.24) * sstep(1.2, 8.5, w);
    h = shallowSlope + deepBasin + bedUndul;
  } else {
    const beachRise = 0.34 * sstep(0.0, 2.3, d);
    const meadowRise =
      0.145 * Math.max(0, d - 1.2) + 0.0048 * Math.pow(Math.max(0, d - 3.0), 1.65);
    const hillBoost = 5.5 * sstep(22.0, 62.0, d);
    const undul = (nBroad * 1.45 + nSoft * 0.36) * sstep(0.8, 7.0, d);
    h = beachRise + meadowRise + hillBoost + undul;
  }

  const farEastBank = sstep(68.0, 128.0, x);
  const farNorthBank = sstep(-70.0, -126.0, z);
  const farCoast = 1.0 - (1.0 - farEastBank) * (1.0 - farNorthBank * 0.92);
  if (farCoast > 0.001) {
    const smoothCoast = farCoast * farCoast * (3.0 - 2.0 * farCoast);
    const farHills = 2.4 + smoothCoast * (11.2 + (nBroad + 0.5) * 8.5 + nSoft * 2.0);
    h = lerp(h, farHills, smoothCoast);
  }

  return h;
}

export function daffodilTerrainNormal(x: number, z: number): THREE.Vector3 {
  const e = 0.35;
  const hx = daffodilTerrainH(x + e, z) - daffodilTerrainH(x - e, z);
  const hz = daffodilTerrainH(x, z + e) - daffodilTerrainH(x, z - e);
  return V3(-hx, 2 * e, -hz).normalize();
}

const terrainNormal = daffodilTerrainNormal;

const CAUSTIC_GLSL = /* glsl */ `
float lakeCaustics(vec2 p, float t) {
  vec2 uv1 = p * 0.42 + vec2(t * 0.16, -t * 0.12);
  vec2 uv2 = p * 0.58 + vec2(-t * 0.14, t * 0.18);
  float w1 = sin(uv1.x * 2.15 + sin(uv1.y * 1.85 + t * 0.88))
           + cos(uv1.y * 2.05 + cos(uv1.x * 1.75 - t * 0.74));
  float w2 = sin(uv2.x * 2.35 - cos(uv2.y * 2.15 + t * 1.08))
           + cos(uv2.y * 2.25 + sin(uv2.x * 1.85 + t * 0.70));
  float r1 = pow(clamp(1.0 - abs(w1 * 0.46), 0.0001, 1.0), 3.1);
  float r2 = pow(clamp(1.0 - abs(w2 * 0.46), 0.0001, 1.0), 3.1);
  float fine = pow(clamp(1.0 - abs(sin(p.x * 1.35 + p.y * 0.98 - t * 0.95)
               * cos(p.x * 0.88 - p.y * 1.45 + t * 0.82)), 0.0001, 1.0), 4.0);
  return clamp(r1 * 0.62 + r2 * 0.62 + r1 * r2 * 1.35 + fine * 0.28, 0.0, 1.85);
}
`;

function buildReturnRiftBehindOak(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture,
  position: THREE.Vector3
): DaffodilReturnRiftEntity {
  const group = new THREE.Group();
  group.position.copy(position);
  // Orient toward the ancient oak meadow side so approaching players see the gossamer shimmer
  group.lookAt(-9.2, daffodilTerrainH(-9.2, 6.2), 6.2);

  // Subtle dew-glimmer ring hugging the mossy slope at rest (no loud gate or arrow!)
  const dewGeo = new THREE.PlaneGeometry(2.3, 2.3);
  dewGeo.rotateX(-Math.PI / 2);
  const dewMat = new THREE.MeshBasicMaterial({
    map: rippleRingTex,
    color: 0xffe49c,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dewRingMesh = new THREE.Mesh(dewGeo, dewMat);
  dewRingMesh.position.y = 0.04;
  group.add(dewRingMesh);

  // 4 quiet Firefly-Station warm amber firefly motes resting peacefully behind the ancient oak
  const fireflies: DaffodilReturnRiftEntity['fireflies'] = [];
  const ffCols = [0xffe796, 0xffca64, 0xc4dcff, 0xfff0be];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: ffCols[i % ffCols.length],
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const base = new THREE.Vector3(Math.cos(ang) * 0.65, 0.55 + (i % 3) * 0.38, Math.sin(ang) * 0.55);
    const baseScale = 0.15 + (i % 2) * 0.05;
    sp.position.copy(base);
    sp.scale.set(baseScale, baseScale, 1);
    group.add(sp);
    fireflies.push({
      sprite: sp,
      base,
      phase: i * 1.55,
      speed: 0.7 + i * 0.18,
      baseScale,
    });
  }

  // Proximity-revealed gossamer starry-station fissure
  const archGroup = new THREE.Group();
  archGroup.visible = false;
  group.add(archGroup);

  const archCurve = new THREE.EllipseCurve(0, 0, 0.96, 2.08, 0, Math.PI, false, 0);
  const pts = archCurve.getPoints(30).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const path3 = new THREE.CatmullRomCurve3(pts);

  const archOuterMat = new THREE.MeshBasicMaterial({
    color: 0x8fb8ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  archGroup.add(new THREE.Mesh(new THREE.TubeGeometry(path3, 30, 0.032, 8, false), archOuterMat));

  const archInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffe49c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const inner = new THREE.Mesh(new THREE.TubeGeometry(path3, 26, 0.016, 8, false), archInnerMat);
  inner.scale.set(0.92, 0.94, 1);
  archGroup.add(inner);

  const veilShape = new THREE.Shape();
  veilShape.absellipse(0, 0, 0.9, 2.0, 0, Math.PI, false, 0);
  veilShape.lineTo(-0.9, 0);
  const veilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uReveal;
      varying vec2 vPos;
      void main() {
        vec2 n = vec2(vPos.x / 0.90, vPos.y / 2.00);
        float edge = smoothstep(1.0, 0.30, length(n));
        float wave = 0.55 + 0.45 * sin(vPos.y * 4.6 - uTime * 2.1);
        vec3 nightIndigo = vec3(0.18, 0.28, 0.62);
        vec3 fireflyGold = vec3(1.0, 0.86, 0.52);
        vec3 col = mix(nightIndigo, fireflyGold, wave * 0.48);
        gl_FragColor = vec4(col, edge * (0.22 + 0.20 * wave) * uReveal);
      }
    `,
  });
  archGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(veilShape, 26), veilMat));

  const dustCount = 22;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = (Math.random() - 0.5) * 1.5;
    const y = Math.random() * 1.95;
    const z = (Math.random() - 0.5) * 0.45;
    dustBase[i * 3] = x;
    dustBase[i * 3 + 1] = y;
    dustBase[i * 3 + 2] = z;
    dustPos[i * 3] = x;
    dustPos[i * 3 + 1] = y;
    dustPos[i * 3 + 2] = z;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.19,
    map: radialGlowTex,
    color: 0xffe6a2,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  archGroup.add(dustPoints);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.4, 1.3),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.y = 1.1;
  hitMesh.userData = { interactType: 'daffodil_return_rift' };
  group.add(hitMesh);

  return {
    group,
    position: position.clone(),
    dewRingMesh,
    fireflies,
    archGroup,
    archOuterMat,
    archInnerMat,
    veilMat,
    dustPoints,
    dustBase,
    dustMat,
    hitMesh,
    revealAmount: 0,
  };
}

/**
 * Builds the Third Hidden Dream Realm: English Lake District Daffodil Bay & Underwater World
 * (Pure 3D natural dreamscape stripped of all poetry text, titles, quotes, and study UI).
 */
export function buildDaffodilBayRealm(
  renderer: THREE.WebGLRenderer,
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture
): DaffodilBayRealm {
  const isMobile =
    typeof window !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768);

  let _seed = 18020415;
  const seed = (s: number) => {
    _seed = s | 0;
  };
  const rnd = (): number => {
    _seed = (_seed + 0x6d2b79f5) | 0;
    let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const group = new THREE.Group();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const FOG_COLOR = new THREE.Color(0xcde0ec);
  const SUN_DIR = V3(0.5, 0.48, -0.72).normalize();

  /* -----------------------------------------------------------------------
     2. PMREM Procedural Spring Sky & Meadow Reflection Environment + Lights
     ----------------------------------------------------------------------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vP = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        float y = vP.y;
        vec3 sky = mix(vec3(0.80, 0.89, 0.94), vec3(0.42, 0.68, 0.90), smoothstep(0.0, 0.78, max(y, 0.0)));
        vec3 gnd = mix(vec3(0.56, 0.66, 0.44), vec3(0.42, 0.50, 0.34), smoothstep(0.0, -0.75, min(y, 0.0)));
        vec3 col = y >= 0.0 ? sky : gnd;
        col += vec3(1.0, 0.94, 0.80) * pow(max(dot(vP, normalize(vec3(0.50, 0.48, -0.72))), 0.0), 5.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const envDome = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 16), envDomeMat);
  envScene.add(envDome);
  const envRT = pmrem.fromScene(envScene, 0.04);
  const envTexture = envRT.texture;
  envDome.geometry.dispose();
  envDomeMat.dispose();
  pmrem.dispose();

  // Lake District Spring Sky Dome Shader
  const skyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: SUN_DIR.clone() },
    uTop: { value: new THREE.Color(0x4682be) },
    uMid: { value: new THREE.Color(0x88b9dc) },
    uHorizon: { value: new THREE.Color(0xd2e4ee) },
    uWarmHorizon: { value: new THREE.Color(0xf4ead4) },
    uGround: { value: new THREE.Color(0xb8cbd4) },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir, uTop, uMid, uHorizon, uWarmHorizon, uGround;
      varying vec3 vDir;
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbmC(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.04 + vec2(3.7, 1.9);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float sunAz = smoothstep(-0.3, 0.92, dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))));
        vec3 hor = mix(uHorizon, uWarmHorizon, sunAz * 0.42 * exp(-abs(h) * 4.2));
        vec3 col = mix(hor, uMid, smoothstep(0.0, 0.26, max(h, 0.0)));
        col = mix(col, uTop, smoothstep(0.22, 0.84, max(h, 0.0)));
        if (h < 0.0) {
          col = mix(hor, uGround, smoothstep(0.0, -0.25, h));
        }
        if (h > 0.02) {
          vec2 cuv = d.xz / (h + 0.26) * 0.95 + vec2(uTime * 0.007, uTime * 0.003);
          float cl = fbmC(cuv * 1.45);
          float mask = smoothstep(0.50, 0.80, cl) * smoothstep(0.03, 0.22, h) * smoothstep(0.92, 0.34, h);
          vec3 cloudCol = mix(vec3(0.93, 0.96, 0.99), vec3(1.0, 0.97, 0.90), sunAz * 0.55);
          col = mix(col, cloudCol, mask * 0.52);
        }
        float sd = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.95, 0.80) * pow(sd, 9.0) * 0.18;
        col += vec3(1.0, 0.98, 0.90) * pow(sd, 150.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), skyMat);
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // Realm-scoped crisp Lake District lighting rig
  const sunLight = new THREE.DirectionalLight(0xfff2d6, 2.02);
  sunLight.position.copy(SUN_DIR).multiplyScalar(68);
  sunLight.target.position.set(-2, 1.2, -2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  Object.assign(sunLight.shadow.camera, {
    left: -34,
    right: 34,
    top: 32,
    bottom: -32,
    near: 12,
    far: 155,
  });
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.036;
  group.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xbbe0fa, 0x8ea862, 1.38);
  group.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0xd6ebff, 0.62);
  fillLight.position.set(-30, 24, 28);
  group.add(fillLight);

  const ambientLight = new THREE.AmbientLight(0xdce8f0, 0.24);
  group.add(ambientLight);

  /* -----------------------------------------------------------------------
     3. High-Resolution Canvas Procedural PBR Textures
     ----------------------------------------------------------------------- */
  const makeCanvasTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
    rep: [number, number] = [1, 1],
    srgb = true
  ): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d')!;
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(cv);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
    t.anisotropy = maxAniso;
    return { tex: t, canvas: cv };
  };

  const derivePBRMaps = (
    source: HTMLCanvasElement,
    rep: [number, number],
    roughMin = 0.74,
    roughMax = 0.92,
    dim = 384
  ): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null => {
    const c = document.createElement('canvas');
    c.width = dim;
    c.height = dim;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(source, 0, 0, dim, dim);
    let data: Uint8ClampedArray;
    try {
      data = ctx.getImageData(0, 0, dim, dim).data;
    } catch {
      return null;
    }
    const bC = document.createElement('canvas');
    bC.width = dim;
    bC.height = dim;
    const rC = document.createElement('canvas');
    rC.width = dim;
    rC.height = dim;
    const bCtx = bC.getContext('2d')!;
    const rCtx = rC.getContext('2d')!;
    const bImg = bCtx.createImageData(dim, dim);
    const rImg = rCtx.createImageData(dim, dim);
    for (let i = 0; i < dim * dim; i++) {
      const k = i * 4;
      const lum = (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2]) / 255;
      const bv = clamp(Math.round(lum * 255), 0, 255);
      const rv = clamp(Math.round(lerp(roughMax, roughMin, clamp(lum * 1.1, 0, 1)) * 255), 184, 246);
      bImg.data[k] = bv;
      bImg.data[k + 1] = bv;
      bImg.data[k + 2] = bv;
      bImg.data[k + 3] = 255;
      rImg.data[k] = rv;
      rImg.data[k + 1] = rv;
      rImg.data[k + 2] = rv;
      rImg.data[k + 3] = 255;
    }
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const wrap = (cv: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rep[0], rep[1]);
      t.anisotropy = maxAniso;
      t.colorSpace = THREE.NoColorSpace;
      return t;
    };
    return { bumpMap: wrap(bC), roughnessMap: wrap(rC) };
  };

  seed(1802);
  const FB_GRASS = makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#5a7f3b';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 200; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const r = 16 + rnd() * 48;
        const col =
          rnd() < 0.18
            ? 'rgba(92,84,56,0.18)'
            : rnd() < 0.62
              ? 'rgba(116,154,64,0.26)'
              : 'rgba(62,102,42,0.24)';
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const px = x + ox * w;
            const py = y + oy * h;
            if (px + r < 0 || px - r > w || py + r < 0 || py - r > h) continue;
            const grad = g.createRadialGradient(px, py, 2, px, py, r);
            grad.addColorStop(0, col);
            grad.addColorStop(1, 'rgba(90,127,59,0)');
            g.fillStyle = grad;
            g.beginPath();
            g.arc(px, py, r, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      for (let i = 0; i < 5200; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const len = 5 + rnd() * 12;
        const ang = (rnd() - 0.5) * 1.45 - Math.PI * 0.5;
        const dx = Math.cos(ang) * len;
        const dy = Math.sin(ang) * len;
        g.strokeStyle =
          rnd() < 0.44
            ? 'rgba(134,172,72,0.44)'
            : rnd() < 0.8
              ? 'rgba(72,114,44,0.44)'
              : 'rgba(162,188,88,0.34)';
        g.lineWidth = 0.85 + rnd() * 1.25;
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const sx = x + ox * w;
            const sy = y + oy * h;
            const ex = sx + dx;
            const ey = sy + dy;
            if (
              Math.max(sx, ex) < 0 ||
              Math.min(sx, ex) > w ||
              Math.max(sy, ey) < 0 ||
              Math.min(sy, ey) > h
            )
              continue;
            g.beginPath();
            g.moveTo(sx, sy);
            g.lineTo(ex, ey);
            g.stroke();
          }
        }
      }
    },
    [22, 22],
    true
  );

  const FB_PEBBLE = makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#737874';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = 'rgba(84,104,64,0.24)';
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, 10 + rnd() * 28, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 520; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const rx = 6 + rnd() * 16;
        const ry = 5 + rnd() * 12;
        const rot = rnd() * Math.PI;
        const tone = 112 + Math.floor(rnd() * 68);
        const warm = Math.floor((rnd() - 0.45) * 18);
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = `rgb(${tone + warm},${tone + 2},${tone - warm * 0.4 + 4})`;
        g.beginPath();
        g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(54,60,56,0.38)';
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }
    },
    [1, 1],
    true
  );

  const FB_BARK = makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#625649';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const bw = 2 + rnd() * 8;
        const bh = 36 + rnd() * 110;
        const v = rnd();
        g.fillStyle =
          v < 0.35
            ? 'rgba(56,48,40,0.48)'
            : v < 0.78
              ? 'rgba(116,104,88,0.38)'
              : 'rgba(92,110,72,0.26)';
        g.fillRect(x, y, bw, bh);
      }
      for (let i = 0; i < 65; i++) {
        g.fillStyle = 'rgba(112,130,84,0.22)';
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, 8 + rnd() * 18, 14 + rnd() * 34, 0, 0, Math.PI * 2);
        g.fill();
      }
    },
    [2.2, 3.6],
    true
  );

  const TEX_BIRCH = makeCanvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#d9d4c8';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = 'rgba(190,184,172,0.32)';
        g.fillRect(0, rnd() * h, w, 2 + rnd() * 8);
      }
      for (let i = 0; i < 240; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        g.fillStyle = rnd() < 0.7 ? 'rgba(66,60,54,0.68)' : 'rgba(104,96,82,0.45)';
        g.fillRect(x, y, 8 + rnd() * 28, 1.4 + rnd() * 2.8);
      }
    },
    [1.5, 4.5],
    true
  );

  const TEX_OAK_LEAF = makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#5c5342';
      g.lineWidth = 4.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(w * 0.5, h * 0.96);
      g.quadraticCurveTo(w * 0.48, h * 0.55, w * 0.52, h * 0.16);
      g.stroke();
      const drawOakLeaf = (
        cx: number,
        cy: number,
        ang: number,
        sc: number,
        col1: string,
        col2: string
      ) => {
        g.save();
        g.translate(cx, cy);
        g.rotate(ang);
        g.scale(sc, sc);
        const grad = g.createLinearGradient(0, 30, 0, -68);
        grad.addColorStop(0, col1);
        grad.addColorStop(1, col2);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(0, 22);
        g.bezierCurveTo(-18, 16, -26, 2, -16, -6);
        g.bezierCurveTo(-30, -14, -32, -32, -18, -36);
        g.bezierCurveTo(-24, -48, -16, -64, 0, -70);
        g.bezierCurveTo(16, -64, 24, -48, 18, -36);
        g.bezierCurveTo(32, -32, 30, -14, 16, -6);
        g.bezierCurveTo(26, 2, 18, 16, 0, 22);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(205,228,124,0.45)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, 20);
        g.lineTo(0, -60);
        g.stroke();
        g.restore();
      };
      const palette: Array<[string, string]> = [
        ['#4f7e34', '#86b84e'],
        ['#5d8d3b', '#9bc85a'],
        ['#6c9c42', '#add668'],
        ['#44702e', '#76a646'],
      ];
      const spots: Array<[number, number, number, number]> = [
        [0.5, 0.24, 0.0, 1.35],
        [0.32, 0.34, -0.58, 1.25],
        [0.68, 0.34, 0.56, 1.25],
        [0.24, 0.52, -0.92, 1.3],
        [0.76, 0.52, 0.9, 1.3],
        [0.4, 0.48, -0.35, 1.22],
        [0.6, 0.48, 0.36, 1.22],
        [0.28, 0.7, -1.1, 1.18],
        [0.72, 0.7, 1.08, 1.18],
        [0.44, 0.68, -0.42, 1.15],
        [0.56, 0.68, 0.4, 1.15],
        [0.5, 0.42, 0.08, 1.28],
        [0.36, 0.22, -0.3, 1.05],
        [0.64, 0.22, 0.32, 1.05],
        [0.18, 0.42, -0.78, 0.98],
        [0.82, 0.42, 0.76, 0.98],
        [0.5, 0.8, 0.04, 1.08],
      ];
      spots.forEach(([px, py, ang, sc], idx) => {
        const [c1, c2] = palette[idx % palette.length];
        drawOakLeaf(px * w, py * h, ang + (rnd() - 0.5) * 0.16, sc, c1, c2);
      });
    },
    [1, 1],
    true
  );
  TEX_OAK_LEAF.tex.wrapS = THREE.ClampToEdgeWrapping;
  TEX_OAK_LEAF.tex.wrapT = THREE.ClampToEdgeWrapping;

  const grassPBR = derivePBRMaps(FB_GRASS.canvas, [22, 22], 0.88, 0.94, 512);
  const pebblePBR = derivePBRMaps(FB_PEBBLE.canvas, [3.2, 3.2], 0.78, 0.92, 384);
  const barkPBR = derivePBRMaps(FB_BARK.canvas, [2.2, 3.6], 0.84, 0.94, 384);

  /* -----------------------------------------------------------------------
     4. Terrain Mesh (Meadow Grass + Pebble Shore + Underwater Caustic Bed)
     ----------------------------------------------------------------------- */
  const windUniforms = { uTime: { value: 0 } };
  const uwUniforms = {
    uTime: { value: 0 },
    uSunDir: skyUniforms.uSunDir,
    uWaterY: { value: DAFFODIL_WATER_Y },
    uUnderwaterMix: { value: 0.0 },
    uMoodMix: { value: 0.0 },
  };
  const terrainUniforms = {
    uPebbleMap: { value: FB_PEBBLE.tex },
    uWaterY: { value: DAFFODIL_WATER_Y },
  };

  const terrainMat = new THREE.MeshStandardMaterial({
    map: FB_GRASS.tex,
    bumpMap: grassPBR?.bumpMap ?? null,
    bumpScale: 0.14,
    roughnessMap: grassPBR?.roughnessMap ?? null,
    roughness: 1.0,
    metalness: 0.0,
    color: 0xeef4e0,
  });

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uPebbleMap = terrainUniforms.uPebbleMap;
    shader.uniforms.uWaterY = terrainUniforms.uWaterY;
    shader.uniforms.uTime = uwUniforms.uTime;
    shader.uniforms.uUnderwaterMix = uwUniforms.uUnderwaterMix;
    shader.uniforms.uMoodMix = uwUniforms.uMoodMix;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        varying vec3 vWNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uPebbleMap;
        uniform float uWaterY;
        uniform float uTime;
        uniform float uUnderwaterMix;
        uniform float uMoodMix;
        varying vec3 vWPos;
        varying vec3 vWNorm;
        float tHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float tNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x),
            mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        ${CAUSTIC_GLSL}`
      )
      .replace(
        '#include <map_fragment>',
        `
        #ifdef USE_MAP
          vec2 gUv1 = vWPos.xz * 0.135;
          vec2 gUv2 = vWPos.xz * 0.042 + vec2(3.1, 7.4);
          vec3 grassCol = mix(
            texture2D(map, gUv1).rgb,
            texture2D(map, gUv2).rgb * vec3(1.03, 1.04, 0.96),
            0.35
          );
          vec3 pebbleCol = texture2D(uPebbleMap, vWPos.xz * 0.24).rgb;
          vec3 pebbleFine = texture2D(uPebbleMap, vWPos.xz * 0.58 + vec2(4.2, 1.7)).rgb;

          vec3 wNorm = normalize(vWNorm);
          float nBlend = (tNoise(vWPos.xz * 0.28) - 0.5) * 0.34 + (tNoise(vWPos.xz * 0.72) - 0.5) * 0.14;
          float hRel = vWPos.y - uWaterY;
          float grassMask = smoothstep(0.16, 0.88, hRel + nBlend);
          float steepRock = (1.0 - smoothstep(0.62, 0.84, wNorm.y)) * 0.45;
          vec3 surf = mix(pebbleCol * vec3(0.98, 0.99, 0.96), grassCol, grassMask * (1.0 - steepRock));

          if (hRel < 0.08) {
            float uwDepth = max(-hRel, 0.0);
            float uwMask = 1.0 - smoothstep(-0.25, 0.08, hRel);
            float siltPatch = tNoise(vWPos.xz * 0.16 + vec2(2.4, -3.1));
            float ripple = sin(vWPos.x * 2.15 + vWPos.z * 0.75 + nBlend * 4.2) * 0.5 + 0.5;
            vec3 warmSand = mix(vec3(0.46, 0.43, 0.35), vec3(0.35, 0.41, 0.39), siltPatch);
            vec3 deepSilt = mix(vec3(0.20, 0.33, 0.35), vec3(0.26, 0.37, 0.32), siltPatch);
            vec3 bedBase = mix(mix(pebbleCol, pebbleFine, 0.38) * vec3(0.76, 0.80, 0.76), warmSand, 0.44 + ripple * 0.12);
            float depthT = smoothstep(0.35, 4.8, uwDepth);
            bedBase = mix(bedBase, deepSilt * (0.86 + 0.24 * pebbleFine), depthT * 0.70);
            vec3 absorb = mix(vec3(0.92, 0.98, 0.96), vec3(0.58, 0.86, 0.88), smoothstep(0.2, 4.6, uwDepth));
            surf = mix(surf, bedBase * absorb, uwMask);
          }

          float meadowPatch = tNoise(vWPos.xz * 0.065 + vec2(1.7, 4.3));
          vec3 meadowTint = mix(vec3(0.92, 0.97, 0.88), vec3(1.06, 1.04, 0.90), meadowPatch);
          surf *= mix(vec3(1.0), meadowTint, grassMask);

          float wetBand = 1.0 - smoothstep(-0.10, 0.36, hRel + nBlend * 0.25);
          surf *= mix(1.0, 0.80, wetBand * smoothstep(-0.65, -0.02, hRel));

          diffuseColor.rgb *= surf;
        #endif
      `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        float hWet = vWPos.y - uWaterY;
        float wetR = 1.0 - smoothstep(-0.08, 0.26, hWet);
        roughnessFactor = mix(clamp(roughnessFactor, 0.88, 0.94), 0.66, wetR * 0.55);
      `
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (vWPos.y < uWaterY + 0.04) {
          float cDepth = max(uWaterY - vWPos.y, 0.0);
          float cFade = smoothstep(-0.02, 0.20, cDepth) * exp(-cDepth * 0.16);
          float upFac = smoothstep(0.08, 0.85, normalize(vWNorm).y);
          float caust = lakeCaustics(vWPos.xz + vWPos.y * vec2(0.18, -0.22), uTime);
          outgoingLight *= mix(1.0, 0.80, cFade * upFac * mix(0.45, 0.85, uUnderwaterMix));
          vec3 caustCol = mix(vec3(0.72, 0.98, 0.90), vec3(1.0, 0.91, 0.64), 0.48 + uMoodMix * 0.34);
          float cBoost = mix(0.55, 0.96, uUnderwaterMix) * mix(1.0, 0.68, uMoodMix);
          outgoingLight += caustCol * caust * cFade * upFac * cBoost;
        }
        #include <opaque_fragment>
      `
      );
  };
  terrainMat.customProgramCacheKey = () => 'villia_daffodils_lake_terrain_v3';

  const TERRAIN_SEG = isMobile ? 168 : 236;
  const terrainGeo = new THREE.PlaneGeometry(220, 220, TERRAIN_SEG, TERRAIN_SEG);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i) + 16;
    const wz = tPos.getZ(i) - 12;
    tPos.setXYZ(i, wx, daffodilTerrainH(wx, wz), wz);
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  /* -----------------------------------------------------------------------
     5. English Oaks, Silver Birch, Moss Boulders & Shore Pebbles
     ----------------------------------------------------------------------- */
  const MAT_BARK = new THREE.MeshStandardMaterial({
    map: FB_BARK.tex,
    bumpMap: barkPBR?.bumpMap ?? null,
    bumpScale: 0.26,
    roughnessMap: barkPBR?.roughnessMap ?? null,
    roughness: 0.88,
    metalness: 0.0,
    color: 0xd8cec0,
  });

  const MAT_BIRCH = new THREE.MeshStandardMaterial({
    map: TEX_BIRCH.tex,
    roughness: 0.84,
    metalness: 0.0,
    color: 0xece8de,
  });

  const MAT_ROCK = new THREE.MeshStandardMaterial({
    map: FB_PEBBLE.tex,
    bumpMap: pebblePBR?.bumpMap ?? null,
    bumpScale: 0.24,
    roughnessMap: pebblePBR?.roughnessMap ?? null,
    roughness: 0.86,
    metalness: 0.0,
    color: 0xb6beb8,
  });
  MAT_ROCK.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uwUniforms.uTime;
    shader.uniforms.uWaterY = uwUniforms.uWaterY;
    shader.uniforms.uUnderwaterMix = uwUniforms.uUnderwaterMix;
    shader.uniforms.uMoodMix = uwUniforms.uMoodMix;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRNorm;\nvarying vec3 vRWPos;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 rWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          rWp = instanceMatrix * rWp;
          vRNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          vRNorm = normalize(mat3(modelMatrix) * objectNormal);
        #endif
        vRWPos = (modelMatrix * rWp).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWaterY;
        uniform float uUnderwaterMix;
        uniform float uMoodMix;
        varying vec3 vRNorm;
        varying vec3 vRWPos;
        ${CAUSTIC_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 rNorm = normalize(vRNorm);
        float moss = smoothstep(0.42, 0.84, rNorm.y);
        float isSub = 1.0 - smoothstep(-0.22, 0.06, vRWPos.y - uWaterY);
        vec3 mossTint = mix(vec3(0.76, 0.94, 0.64), vec3(0.56, 0.86, 0.62), isSub);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mossTint + vec3(0.04, 0.09, 0.03), moss * (0.62 + isSub * 0.16));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.95, 0.94), isSub * 0.45);`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (vRWPos.y < uWaterY + 0.04) {
          float cDepth = max(uWaterY - vRWPos.y, 0.0);
          float cFade = smoothstep(-0.02, 0.20, cDepth) * exp(-cDepth * 0.20);
          float upFac = smoothstep(0.05, 0.85, normalize(vRNorm).y);
          float caust = lakeCaustics(vRWPos.xz + vRWPos.y * vec2(0.18, -0.22), uTime);
          vec3 caustCol = mix(vec3(0.76, 0.98, 0.90), vec3(1.0, 0.88, 0.64), 0.42 + uMoodMix * 0.38);
          float cBoost = mix(0.38, 0.62, uUnderwaterMix) * mix(1.0, 0.68, uMoodMix);
          outgoingLight += caustCol * caust * cFade * upFac * cBoost;
        }
        #include <opaque_fragment>
      `
      );
  };
  MAT_ROCK.customProgramCacheKey = () => 'villia_daffodils_moss_rock_v2';

  const obstacles: DaffodilObstacle[] = [];
  const boulders: DaffodilObstacle[] = [];
  const leafClusters: Array<{
    pos: THREE.Vector3;
    scale: number;
    style: 'oak' | 'birch';
    heightFrac: number;
  }> = [];

  const buildRecursiveTree = (spec: {
    x: number;
    z: number;
    scale: number;
    style: 'oak' | 'birch';
    seedVal: number;
  }) => {
    const { x, z, scale, style, seedVal } = spec;
    seed(seedVal);
    const baseY = daffodilTerrainH(x, z);
    obstacles.push({ x, z, r: (style === 'oak' ? 1.55 : 0.95) * scale });

    const treeGroup = new THREE.Group();
    const barkMat = style === 'birch' ? MAT_BIRCH : MAT_BARK;

    const addBranchTube = (
      pts: THREE.Vector3[],
      rStart: number,
      rEnd: number,
      radialSeg = 10
    ) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubularSeg = Math.max(8, pts.length * 4);
      const geo = new THREE.TubeGeometry(curve, tubularSeg, 1.0, radialSeg, false);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const v = V3();
      for (let i = 0; i <= tubularSeg; i++) {
        const t = i / tubularSeg;
        const center = curve.getPointAt(t);
        const flare =
          rStart > 0.35 && t < 0.25 ? 1.0 + 0.38 * Math.pow(1.0 - t / 0.25, 2.0) : 1.0;
        const rad = lerp(rStart, rEnd, Math.pow(t, 0.85)) * flare;
        for (let j = 0; j <= radialSeg; j++) {
          const idx = i * (radialSeg + 1) + j;
          v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(rad).add(center);
          pos.setXYZ(idx, v.x, v.y, v.z);
          uv.setY(idx, uv.getY(idx) * 2.2);
        }
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, barkMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      treeGroup.add(mesh);
    };

    const rootCount = style === 'oak' ? 5 : 3;
    for (let i = 0; i < rootCount; i++) {
      const ang = (i / rootCount) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
      const reach = (style === 'oak' ? 1.65 : 0.95) * scale * (0.85 + rnd() * 0.35);
      const rx = x + Math.cos(ang) * reach;
      const rz = z + Math.sin(ang) * reach;
      const mx = x + Math.cos(ang) * reach * 0.48;
      const mz = z + Math.sin(ang) * reach * 0.48;
      addBranchTube(
        [
          V3(x, baseY + 0.65 * scale, z),
          V3(mx, daffodilTerrainH(mx, mz) + 0.16 * scale, mz),
          V3(rx, daffodilTerrainH(rx, rz) - 0.32, rz),
        ],
        0.24 * scale,
        0.06 * scale,
        6
      );
    }

    const grow = (
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      len: number,
      radius: number,
      depth: number,
      maxDepth: number
    ) => {
      const mid1 = origin.clone().addScaledVector(dir, len * 0.38);
      mid1.x += (rnd() - 0.5) * len * 0.18;
      mid1.z += (rnd() - 0.5) * len * 0.18;
      mid1.y += (style === 'oak' ? 0.04 : 0.09) * len;

      const mid2 = origin.clone().addScaledVector(dir, len * 0.72);
      mid2.x += (rnd() - 0.5) * len * 0.22;
      mid2.z += (rnd() - 0.5) * len * 0.22;

      const tip = origin.clone().addScaledVector(dir, len);
      tip.x += (rnd() - 0.5) * len * 0.16;
      tip.z += (rnd() - 0.5) * len * 0.16;

      const endR = radius * (depth === 0 ? 0.62 : 0.56);
      addBranchTube(
        [origin, mid1, mid2, tip],
        radius,
        endR,
        depth === 0 ? 14 : depth === 1 ? 8 : 6
      );

      if (depth >= maxDepth) {
        const clusterNum = style === 'oak' ? 8 : 5;
        for (let k = 0; k < clusterNum; k++) {
          const off = V3(
            (rnd() - 0.5) * 2.2,
            (rnd() - 0.28) * 1.65,
            (rnd() - 0.5) * 2.2
          ).multiplyScalar(scale);
          leafClusters.push({
            pos: tip.clone().add(off),
            scale: (style === 'oak' ? 1.38 + rnd() * 0.9 : 1.05 + rnd() * 0.65) * scale,
            style,
            heightFrac: clamp((tip.y - baseY) / (11.5 * scale), 0.15, 1.0),
          });
        }
        return;
      }

      if (depth >= 1 && style === 'oak') {
        const innerNum = depth === 1 ? 3 : 4;
        for (let k = 0; k < innerNum; k++) {
          const anchor = k % 2 === 0 ? mid2 : tip;
          leafClusters.push({
            pos: anchor
              .clone()
              .add(V3((rnd() - 0.5) * 1.8, 0.1 + rnd() * 1.25, (rnd() - 0.5) * 1.8).multiplyScalar(scale)),
            scale: (1.35 + rnd() * 0.72) * scale,
            style,
            heightFrac: clamp((anchor.y - baseY + 0.8) / (11.5 * scale), 0.2, 1.0),
          });
        }
      } else if (depth >= 2) {
        for (let k = 0; k < 2; k++) {
          leafClusters.push({
            pos: mid2
              .clone()
              .add(V3((rnd() - 0.5) * 1.4, (rnd() - 0.2) * 1.0, (rnd() - 0.5) * 1.4).multiplyScalar(scale)),
            scale: (1.15 + rnd() * 0.55) * scale,
            style,
            heightFrac: clamp((mid2.y - baseY) / (10.5 * scale), 0.15, 1.0),
          });
        }
      }

      const children = depth === 0 ? (style === 'oak' ? 5 : 3) : depth === 1 ? 3 : 2;
      const baseAz = rnd() * Math.PI * 2;
      for (let c = 0; c < children; c++) {
        const isCrownLeader = depth === 0 && c === 0 && style === 'oak';
        const az = baseAz + (c / children) * Math.PI * 2 + (rnd() - 0.5) * 0.58;
        const spread = isCrownLeader
          ? 0.16 + rnd() * 0.12
          : style === 'oak'
            ? depth === 0
              ? 0.52 + rnd() * 0.28
              : 0.44 + rnd() * 0.34
            : depth === 0
              ? 0.34 + rnd() * 0.22
              : 0.36 + rnd() * 0.26;
        const childDir = dir.clone();
        const horiz = V3(Math.cos(az), 0, Math.sin(az));
        childDir.lerp(horiz, spread);
        const upBias = isCrownLeader
          ? 0.42
          : style === 'oak'
            ? depth === 0
              ? 0.2 + (c % 2) * 0.12
              : 0.14
            : 0.26;
        childDir.y = clamp(childDir.y + upBias, 0.18, 0.96);
        childDir.normalize();
        const spawnPt = depth === 0 && c === 1 ? mid2.clone() : tip.clone();
        const lenScale = isCrownLeader ? 0.88 + rnd() * 0.12 : 0.66 + rnd() * 0.2;
        grow(
          spawnPt,
          childDir,
          len * lenScale,
          endR * (isCrownLeader ? 0.92 : 0.82 + rnd() * 0.14),
          depth + 1,
          maxDepth
        );
      }
    };

    const trunkStart = V3(x, baseY - 0.45, z);
    const trunkDir = V3(
      (style === 'oak' ? 0.08 : 0.04) * (rnd() > 0.35 ? 1 : -1),
      1.0,
      (rnd() - 0.5) * 0.1
    ).normalize();
    grow(
      trunkStart,
      trunkDir,
      (style === 'oak' ? 3.55 : 4.4) * scale,
      (style === 'oak' ? 0.52 : 0.25) * scale,
      0,
      3
    );

    group.add(treeGroup);
  };

  (
    [
      { x: -10.2, z: 5.4, scale: 1.24, style: 'oak', seedVal: 211 },
      { x: -12.6, z: -13.2, scale: 1.08, style: 'oak', seedVal: 212 },
      { x: -2.8, z: -24.2, scale: 1.04, style: 'birch', seedVal: 203 },
      { x: -15.4, z: 18.8, scale: 1.1, style: 'oak', seedVal: 214 },
      { x: 5.2, z: -33.2, scale: 0.98, style: 'oak', seedVal: 215 },
    ] as const
  ).forEach(buildRecursiveTree);

  const createLeafClusterGeo = (): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vOff = 0;

    const cards = [
      { ry: 0.0, rx: 0.62, rz: 0.14, dy: 0.02, sc: 1.02 },
      { ry: Math.PI / 3, rx: -0.58, rz: 0.22, dy: 0.06, sc: 0.96 },
      { ry: (2 * Math.PI) / 3, rx: 1.18, rz: -0.18, dy: -0.04, sc: 0.98 },
    ];

    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = V3();
    const n = V3();

    cards.forEach((c) => {
      e.set(c.rx, c.ry, c.rz);
      q.setFromEuler(e);
      const w = 0.78 * c.sc;
      const h = 0.78 * c.sc;
      for (let iy = 0; iy <= 2; iy++) {
        for (let ix = 0; ix <= 2; ix++) {
          const u = ix / 2;
          const v = iy / 2;
          const lx = (u - 0.5) * w * 2;
          const ly = (v - 0.5) * h * 2;
          const arch = -0.16 * (Math.pow(u - 0.5, 2) + Math.pow(v - 0.5, 2)) * 4.0;
          p.set(lx, ly + c.dy, arch).applyQuaternion(q);
          n.set(lx * 0.55, ly * 0.55 + 0.62, 0.72).normalize().applyQuaternion(q);
          positions.push(p.x, p.y, p.z);
          normals.push(n.x, n.y, n.z);
          uvs.push(u, v);
        }
      }
      for (let iy = 0; iy < 2; iy++) {
        for (let ix = 0; ix < 2; ix++) {
          const a = vOff + iy * 3 + ix;
          const b = a + 1;
          const d = a + 3;
          const f = d + 1;
          indices.push(a, b, f, a, f, d);
        }
      }
      vOff += 9;
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  };

  const leafMat = new THREE.MeshStandardMaterial({
    map: TEX_OAK_LEAF.tex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
    color: 0xffffff,
  });
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uSunDir = skyUniforms.uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vLWPos;')
      .replace(
        '#include <project_vertex>',
        `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          vec3 baseW = instanceMatrix[3].xyz;
        #else
          vec3 baseW = vec3(0.0);
        #endif
        float rustle = sin(uTime * 2.1 + baseW.x * 0.55 + baseW.z * 0.45 + position.x * 2.0) * 0.085;
        float lift = cos(uTime * 1.7 + baseW.z * 0.62 - baseW.x * 0.38) * 0.045;
        mvPosition.x += rustle;
        mvPosition.z += rustle * 0.65;
        mvPosition.y += lift;
        vLWPos = mvPosition.xyz;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;
      `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uSunDir;\nvarying vec3 vLWPos;'
      )
      .replace(
        '#include <dithering_fragment>',
        `
        vec3 vDir = normalize(cameraPosition - vLWPos);
        float sss = pow(max(dot(-uSunDir, vDir), 0.0), 3.0) * 0.22 + 0.06;
        gl_FragColor.rgb += vec3(0.45, 0.56, 0.14) * sss * diffuseColor.rgb;
        #include <dithering_fragment>
      `
      );
  };
  leafMat.customProgramCacheKey = () => 'villia_daffodils_oak_leaves_v1';

  const leafMesh = new THREE.InstancedMesh(createLeafClusterGeo(), leafMat, leafClusters.length);
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    seed(309);
    leafClusters.forEach((cl, i) => {
      dummy.position.copy(cl.pos);
      dummy.rotation.set((rnd() - 0.5) * 0.6, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.6);
      const s = cl.scale;
      dummy.scale.set(
        s * (0.9 + rnd() * 0.25),
        s * (0.82 + rnd() * 0.24),
        s * (0.9 + rnd() * 0.25)
      );
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);

      if (cl.style === 'birch') {
        col.setHSL(0.24 + (rnd() - 0.5) * 0.03, 0.48, 0.48 + cl.heightFrac * 0.16);
      } else {
        col.setHSL(0.26 + (rnd() - 0.5) * 0.035, 0.44, 0.4 + cl.heightFrac * 0.18 + rnd() * 0.05);
      }
      leafMesh.setColorAt(i, col);
    });
    leafMesh.instanceMatrix.needsUpdate = true;
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  }
  group.add(leafMesh);

  const buildLakeBoulder = (
    x: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    seedVal: number
  ) => {
    seed(seedVal);
    const geo = new THREE.IcosahedronGeometry(1.0, 3);
    const p = geo.attributes.position;
    const v = V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n1 = smoothFbm(v.x * 1.4 + seedVal * 0.17, v.z * 1.4 - v.y * 1.1, 3);
      const n2 = smoothFbm(v.y * 2.2 - 3.1, v.x * 2.2 + v.z * 1.8, 2);
      const disp = 0.78 + n1 * 0.34 + n2 * 0.12;
      const flatBot = v.y < -0.25 ? lerp(1.0, 0.62, sstep(-0.25, -0.95, v.y)) : 1.0;
      p.setXYZ(i, v.x * rx * disp, v.y * ry * disp * flatBot, v.z * rz * disp);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, MAT_ROCK);
    const y = daffodilTerrainH(x, z);
    mesh.position.set(x, y + ry * 0.24 - 0.16, z);
    mesh.rotation.set((rnd() - 0.5) * 0.18, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.18);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const obs = { x, z, r: Math.max(rx, rz) * 1.05 };
    obstacles.push(obs);
    boulders.push(obs);
  };

  (
    [
      [-6.8, 0.8, 1.3, 0.68, 1.02, 401],
      [-5.6, 1.9, 0.68, 0.4, 0.62, 402],
      [-5.8, -9.4, 1.5, 0.78, 1.12, 403],
      [1.4, -15.8, 1.15, 0.58, 0.92, 404],
      [-2.6, 13.4, 1.25, 0.65, 0.98, 405],
      [4.2, 11.2, 0.92, 0.42, 0.78, 406],
      [1.8, -5.2, 0.85, 0.38, 0.7, 407],
      [7.6, -24.5, 1.45, 0.72, 1.18, 408],
    ] as const
  ).forEach(([bx, bz, rx, ry, rz, sv]) => buildLakeBoulder(bx, bz, rx, ry, rz, sv));

  // Shore pebbles InstancedMesh
  {
    const pCount = isMobile ? 260 : 520;
    const pGeo = new THREE.IcosahedronGeometry(0.18, 1);
    pGeo.scale(1.25, 0.54, 0.96);
    const pMesh = new THREE.InstancedMesh(pGeo, MAT_ROCK, pCount);
    pMesh.receiveShadow = true;
    pMesh.castShadow = false;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    seed(512);
    let placed = 0;
    for (let tries = 0; tries < pCount * 4 && placed < pCount; tries++) {
      const z = lerp(-40, 32, rnd());
      const d = lerp(-1.2, 2.5, rnd());
      const x = daffodilShoreX(z) - d;
      const y = daffodilTerrainH(x, z);
      const sc = 0.45 + Math.pow(rnd(), 1.6) * 1.65;
      dummy.position.set(x, y - 0.03 * sc, z);
      dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.4);
      dummy.scale.set(
        sc * (0.8 + rnd() * 0.5),
        sc * (0.65 + rnd() * 0.45),
        sc * (0.8 + rnd() * 0.5)
      );
      dummy.updateMatrix();
      pMesh.setMatrixAt(placed, dummy.matrix);
      const shade = 0.72 + rnd() * 0.34;
      col.setRGB(shade * 0.98, shade * 1.0, shade * 0.97);
      pMesh.setColorAt(placed, col);
      placed++;
    }
    pMesh.count = placed;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    group.add(pMesh);
  }

  /* -----------------------------------------------------------------------
     6. InstancedMesh 10,000 Swaying Golden Daffodils + Meadow Grass Tufts
     ----------------------------------------------------------------------- */
  const RETURN_RIFT_X = -13.4;
  const RETURN_RIFT_Z = 7.6;

  const createDaffodilStemLeavesGeo = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const norm: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    let vOff = 0;

    const segs = 4;
    const sides = 4;
    const stemH = 0.44;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const cy = t * stemH;
      const cx = Math.sin(t * Math.PI * 0.55) * 0.016;
      const cz = t * t * 0.032;
      const r = lerp(0.0115, 0.0072, t);
      const cR = lerp(0.24, 0.36, t);
      const cG = lerp(0.42, 0.62, t);
      const cB = lerp(0.16, 0.22, t);
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        pos.push(cx + nx * r, cy, cz + nz * r);
        norm.push(nx, 0.15, nz);
        col.push(cR, cG, cB);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < sides; j++) {
        const nj = (j + 1) % sides;
        const a = vOff + i * sides + j;
        const b = vOff + i * sides + nj;
        const c = vOff + (i + 1) * sides + j;
        const d = vOff + (i + 1) * sides + nj;
        idx.push(a, b, d, a, d, c);
      }
    }
    vOff += (segs + 1) * sides;

    const leafConfigs = [
      { ang: 0.4, len: 0.37, arch: 0.14, w: 0.022 },
      { ang: 2.55, len: 0.33, arch: 0.13, w: 0.02 },
      { ang: 4.55, len: 0.35, arch: 0.15, w: 0.021 },
    ];
    leafConfigs.forEach((lf) => {
      const ca = Math.cos(lf.ang);
      const sa = Math.sin(lf.ang);
      const px = -sa;
      const pz = ca;
      const lSegs = 3;
      for (let i = 0; i <= lSegs; i++) {
        const t = i / lSegs;
        const out = t * lf.arch + t * t * 0.05;
        const ly = t * lf.len * (1.0 - 0.16 * t * t);
        const hw = lf.w * (1.0 - 0.85 * t * t) * 0.5;
        const cR = lerp(0.22, 0.38, t);
        const cG = lerp(0.42, 0.65, t);
        const cB = lerp(0.16, 0.24, t);
        if (i < lSegs) {
          pos.push(ca * out - px * hw, ly, sa * out - pz * hw);
          norm.push(ca * 0.45, 0.82, sa * 0.45);
          col.push(cR, cG, cB);

          pos.push(ca * out + px * hw, ly, sa * out + pz * hw);
          norm.push(ca * 0.45, 0.82, sa * 0.45);
          col.push(cR, cG, cB);
        } else {
          pos.push(ca * out, ly, sa * out);
          norm.push(ca * 0.5, 0.8, sa * 0.5);
          col.push(cR * 1.06, cG * 1.06, cB);
        }
      }
      for (let i = 0; i < lSegs - 1; i++) {
        const a = vOff + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        idx.push(a, b, d, a, d, c);
      }
      const tipBase = vOff + (lSegs - 1) * 2;
      idx.push(tipBase, tipBase + 1, tipBase + 2);
      vOff += lSegs * 2 + 1;
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  const HEAD_ORIGIN = V3(0.015, 0.44, 0.032);
  const HEAD_QUAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, 0, 0));

  const createDaffodilPetalsGeo = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    let vOff = 0;
    const p = V3();

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.18;
      const isOuter = i % 2 === 0;
      const pLen = isOuter ? 0.118 : 0.11;
      const pWid = isOuter ? 0.045 : 0.041;
      const zOff = isOuter ? -0.005 : 0.003;

      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rx = -sa;
      const ry = ca;

      const localPts: Array<[number, number, number, number, number, number]> = [
        [0.0, 0.008, zOff, 0.88, 0.64, 0.04],
        [-pWid, pLen * 0.46, zOff + 0.014, 0.96, 0.79, 0.12],
        [pWid, pLen * 0.46, zOff + 0.014, 0.96, 0.79, 0.12],
        [0.0, pLen * 0.52, zOff + 0.004, 0.93, 0.74, 0.08],
        [0.0, pLen, zOff + 0.022, 0.99, 0.86, 0.22],
      ];

      localPts.forEach(([u, v, z, cr, cg, cb]) => {
        const lx = ca * v + rx * u;
        const ly = sa * v + ry * u;
        p.set(lx, ly, z).applyQuaternion(HEAD_QUAT).add(HEAD_ORIGIN);
        pos.push(p.x, p.y, p.z);
        col.push(cr, cg, cb);
      });

      idx.push(
        vOff + 0,
        vOff + 1,
        vOff + 3,
        vOff + 0,
        vOff + 3,
        vOff + 2,
        vOff + 1,
        vOff + 4,
        vOff + 3,
        vOff + 3,
        vOff + 4,
        vOff + 2
      );
      vOff += 5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  const createDaffodilCoronaGeo = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const sides = 7;
    const rings = [
      { z: 0.002, r: 0.02, ruffle: 0.0, c: [0.7, 0.34, 0.01] },
      { z: 0.036, r: 0.029, ruffle: 0.001, c: [0.92, 0.54, 0.02] },
      { z: 0.072, r: 0.044, ruffle: 0.006, c: [0.98, 0.66, 0.05] },
    ];
    const p = V3();

    rings.forEach((ring, ri) => {
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const ruf = ri === 2 ? Math.sin(j * 3.0) * ring.ruffle : 0;
        const r = ring.r + ruf;
        p.set(Math.cos(a) * r, Math.sin(a) * r, ring.z + ruf * 0.5)
          .applyQuaternion(HEAD_QUAT)
          .add(HEAD_ORIGIN);
        pos.push(p.x, p.y, p.z);
        col.push(ring.c[0], ring.c[1], ring.c[2]);
      }
    });

    p.set(0, 0, 0.006).applyQuaternion(HEAD_QUAT).add(HEAD_ORIGIN);
    const centerIdx = rings.length * sides;
    pos.push(p.x, p.y, p.z);
    col.push(0.76, 0.44, 0.03);

    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let j = 0; j < sides; j++) {
        const nj = (j + 1) % sides;
        const a = ri * sides + j;
        const b = ri * sides + nj;
        const c = (ri + 1) * sides + j;
        const d = (ri + 1) * sides + nj;
        idx.push(a, b, d, a, d, c);
      }
    }
    for (let j = 0; j < sides; j++) {
      const nj = (j + 1) % sides;
      idx.push(centerIdx, nj, j);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  const attachDaffodilWind = (
    mat: THREE.MeshStandardMaterial,
    key: string,
    translucency = 0.0
  ) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.uniforms.uSunDir = skyUniforms.uSunDir;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          varying vec3 vDFPos;
          varying float vDFH;`
        )
        .replace(
          '#include <project_vertex>',
          `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
            vec3 wBase = instanceMatrix[3].xyz;
          #else
            vec3 wBase = vec3(0.0);
          #endif
          float hFrac = clamp(transformed.y / 0.46, 0.0, 1.35);
          float bend = pow(hFrac, 1.52);
          float headExtra = smoothstep(0.32, 0.48, transformed.y);
          float wave1 = sin(wBase.x * 0.20 - wBase.z * 0.14 - uTime * 1.90);
          float wave2 = sin(wBase.x * 0.44 + wBase.z * 0.32 - uTime * 2.95 + 1.3);
          float gust = 0.56 + 0.44 * sin(wBase.x * 0.095 - wBase.z * 0.068 - uTime * 0.72);
          float phase = fract(sin(dot(wBase.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
          float toss = sin(uTime * 3.55 + phase) * headExtra * 0.032;
          float sway = (wave1 * 0.088 + wave2 * 0.034) * gust + toss;
          vec2 wDir = normalize(vec2(0.84, 0.54));
          vec2 pDir = vec2(-wDir.y, wDir.x);
          vec2 disp = wDir * (sway + 0.022 * gust) * bend
                    + pDir * (wave2 * 0.026 + cos(uTime * 3.05 + phase) * headExtra * 0.020) * bend;
          mvPosition.x += disp.x;
          mvPosition.z += disp.y;
          mvPosition.y -= 0.48 * dot(disp, disp);
          vDFPos = mvPosition.xyz;
          vDFH = hFrac;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;
        `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunDir;
          varying vec3 vDFPos;
          varying float vDFH;`
        )
        .replace(
          '#include <dithering_fragment>',
          `
          gl_FragColor.rgb *= mix(0.76, 1.04, smoothstep(0.0, 0.55, vDFH));
          ${
            translucency > 0
              ? `
          vec3 viewD = normalize(cameraPosition - vDFPos);
          float backLit = pow(max(dot(-uSunDir, viewD), 0.0), 2.5);
          gl_FragColor.rgb += vec3(1.0, 0.88, 0.30) * (${translucency.toFixed(3)} * (0.45 + 0.95 * backLit));
          `
              : ''
          }
          #include <dithering_fragment>
        `
        );
    };
    mat.customProgramCacheKey = () => key;
  };

  const daffodilStemMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachDaffodilWind(daffodilStemMat, 'villia_df_stem_wind_v1', 0.0);

  const daffodilPetalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachDaffodilWind(daffodilPetalMat, 'villia_df_petal_wind_v2', 0.055);

  const daffodilCoronaMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachDaffodilWind(daffodilCoronaMat, 'villia_df_corona_wind_v2', 0.065);

  const DAFFODIL_TARGET = isMobile ? 4800 : 10200;
  const dfMatrices: THREE.Matrix4[] = [];
  const dfStemColors: THREE.Color[] = [];
  const dfPetalColors: THREE.Color[] = [];
  const dfCoronaColors: THREE.Color[] = [];

  {
    seed(10000);
    const dummy = new THREE.Object3D();
    const up = V3(0, 1, 0);
    const qSlope = new THREE.Quaternion();
    const qSpin = new THREE.Quaternion();
    const qLean = new THREE.Quaternion();
    const cStem = new THREE.Color();
    const cPetal = new THREE.Color();
    const cCorona = new THREE.Color();

    const isBlocked = (x: number, z: number): boolean => {
      if (Math.hypot(x - RETURN_RIFT_X, z - RETURN_RIFT_Z) < 1.35) return true;
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        const dx = x - o.x;
        const dz = z - o.z;
        if (dx * dx + dz * dz < o.r * o.r) return true;
      }
      return false;
    };

    let attempts = 0;
    const maxAttempts = DAFFODIL_TARGET * 14;
    while (dfMatrices.length < DAFFODIL_TARGET && attempts < maxAttempts) {
      attempts++;
      const uZ = rnd();
      const z = uZ < 0.78 ? lerp(-28, 25, rnd()) : lerp(-48, -26, rnd());
      const dBand = Math.pow(rnd(), 1.38) * 17.2 + 1.35;
      const x = daffodilShoreX(z) - dBand;

      const drift1 = smoothFbm(x * 0.11 + 2.3, z * 0.09 - 1.7, 3);
      const drift2 = smoothFbm(x * 0.28 - 5.1, z * 0.25 + 3.4, 2);
      const underOak = Math.exp(-((x + 11.0) * (x + 11.0) + (z - 4.5) * (z - 4.5)) / 52.0) * 0.34;
      const density = drift1 * 0.72 + drift2 * 0.36 + underOak;
      if (density < 0.42 && rnd() > 0.16) continue;

      const clumpSize = Math.min(2 + Math.floor(rnd() * 4), DAFFODIL_TARGET - dfMatrices.length);
      for (let k = 0; k < clumpSize; k++) {
        const ang = rnd() * Math.PI * 2;
        const rad = k === 0 ? 0 : 0.09 + rnd() * 0.36;
        const fx = x + Math.cos(ang) * rad;
        const fz = z + Math.sin(ang) * rad;
        const fd = daffodilLandDist(fx, fz);
        if (fd < 1.25 || isBlocked(fx, fz)) continue;

        const fy = daffodilTerrainH(fx, fz);
        if (fy < 0.24) continue;

        const nrm = terrainNormal(fx, fz);
        const blendedUp = up.clone().lerp(nrm, 0.3).normalize();
        qSlope.setFromUnitVectors(up, blendedUp);

        const faceBay = Math.atan2(0.75 + (rnd() - 0.5) * 1.4, -0.35 + (rnd() - 0.5) * 1.5);
        qSpin.setFromAxisAngle(up, faceBay + (rnd() - 0.5) * 1.9);
        qLean.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.24, 0, (rnd() - 0.5) * 0.24));

        dummy.position.set(fx, fy - 0.04, fz);
        dummy.quaternion.copy(qSlope).multiply(qSpin).multiply(qLean);
        const sc = 0.86 + rnd() * 0.52;
        dummy.scale.set(
          sc * (0.94 + rnd() * 0.14),
          sc * (0.9 + rnd() * 0.26),
          sc * (0.94 + rnd() * 0.14)
        );
        dummy.updateMatrix();
        dfMatrices.push(dummy.matrix.clone());

        const vShade = 0.88 + rnd() * 0.22;
        cStem.setRGB(vShade * 0.96, vShade * 1.02, vShade * 0.94);
        const warm = rnd();
        cPetal.setRGB(1.0, lerp(0.93, 1.02, warm), lerp(0.84, 1.02, warm));
        cCorona.setRGB(1.0, lerp(0.88, 1.02, warm), lerp(0.75, 1.0, warm));
        dfStemColors.push(cStem.clone());
        dfPetalColors.push(cPetal.clone());
        dfCoronaColors.push(cCorona.clone());
      }
    }
  }

  const dfCount = dfMatrices.length;
  const dfStemMesh = new THREE.InstancedMesh(createDaffodilStemLeavesGeo(), daffodilStemMat, dfCount);
  const dfPetalMesh = new THREE.InstancedMesh(createDaffodilPetalsGeo(), daffodilPetalMat, dfCount);
  const dfCoronaMesh = new THREE.InstancedMesh(createDaffodilCoronaGeo(), daffodilCoronaMat, dfCount);

  for (let i = 0; i < dfCount; i++) {
    dfStemMesh.setMatrixAt(i, dfMatrices[i]);
    dfPetalMesh.setMatrixAt(i, dfMatrices[i]);
    dfCoronaMesh.setMatrixAt(i, dfMatrices[i]);
    dfStemMesh.setColorAt(i, dfStemColors[i]);
    dfPetalMesh.setColorAt(i, dfPetalColors[i]);
    dfCoronaMesh.setColorAt(i, dfCoronaColors[i]);
  }
  [dfStemMesh, dfPetalMesh, dfCoronaMesh].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    group.add(m);
  });

  // Meadow grass tufts InstancedMesh
  {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    let vOff = 0;
    const blades = 5;
    for (let b = 0; b < blades; b++) {
      const a = (b / blades) * Math.PI * 2 + 0.3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = -sa;
      const pz = ca;
      const h = 0.22 + (b % 3) * 0.055;
      const lean = 0.075 + (b % 2) * 0.04;
      const w = 0.022;
      pos.push(
        ca * 0.02 - px * w,
        0,
        sa * 0.02 - pz * w,
        ca * 0.02 + px * w,
        0,
        sa * 0.02 + pz * w,
        ca * (lean * 0.55) - px * w * 0.55,
        h * 0.55,
        sa * (lean * 0.55) - pz * w * 0.55,
        ca * (lean * 0.55) + px * w * 0.55,
        h * 0.55,
        sa * (lean * 0.55) + pz * w * 0.55,
        ca * lean,
        h,
        sa * lean
      );
      col.push(
        0.24,
        0.42,
        0.16,
        0.24,
        0.42,
        0.16,
        0.38,
        0.6,
        0.22,
        0.38,
        0.6,
        0.22,
        0.52,
        0.74,
        0.28
      );
      idx.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2, vOff + 2, vOff + 3, vOff + 4);
      vOff += 5;
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    gGeo.setIndex(idx);
    gGeo.computeVertexNormals();

    const gMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.91,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    attachDaffodilWind(gMat, 'villia_df_grass_wind_v1', 0.04);

    const gCount = isMobile ? 2200 : 4400;
    const gMesh = new THREE.InstancedMesh(gGeo, gMat, gCount);
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    seed(777);
    let placed = 0;
    for (let t = 0; t < gCount * 3 && placed < gCount; t++) {
      const z = lerp(-44, 28, rnd());
      const d = lerp(1.1, 22.0, Math.pow(rnd(), 1.15));
      const x = daffodilShoreX(z) - d;
      const y = daffodilTerrainH(x, z);
      if (y < 0.2) continue;
      dummy.position.set(x, y - 0.03, z);
      dummy.rotation.set((rnd() - 0.5) * 0.2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
      const sc = 0.8 + rnd() * 0.85;
      dummy.scale.set(sc, sc * (0.8 + rnd() * 0.5), sc);
      dummy.updateMatrix();
      gMesh.setMatrixAt(placed, dummy.matrix);
      const shade = 0.86 + rnd() * 0.28;
      c.setRGB(shade * 0.96, shade * 1.03, shade * 0.9);
      gMesh.setColorAt(placed, c);
      placed++;
    }
    gMesh.count = placed;
    gMesh.instanceMatrix.needsUpdate = true;
    if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
    gMesh.receiveShadow = true;
    gMesh.frustumCulled = false;
    group.add(gMesh);
  }

  /* -----------------------------------------------------------------------
     7. Sparkling Lake Water Shader (with Underwater Snell's Window)
     ----------------------------------------------------------------------- */
  const waterUniforms = {
    uTime: windUniforms.uTime,
    uSunDir: skyUniforms.uSunDir,
    uFogColor: { value: FOG_COLOR.clone() },
    uFogDensity: { value: 0.0046 },
    uSkyTop: { value: new THREE.Color(0x4a86c2) },
    uSkyHorizon: { value: new THREE.Color(0xd6e6f0) },
    uShallowColor: { value: new THREE.Color(0x5ea2a8) },
    uDeepColor: { value: new THREE.Color(0x245878) },
    uUnderwaterMix: uwUniforms.uUnderwaterMix,
    uMoodMix: uwUniforms.uMoodMix,
  };

  const waterGeo = new THREE.PlaneGeometry(240, 240, isMobile ? 96 : 148, isMobile ? 96 : 148);
  waterGeo.rotateX(-Math.PI * 0.5);
  const wPos = waterGeo.attributes.position;
  const wDepth = new Float32Array(wPos.count);
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i) + 48;
    const wz = wPos.getZ(i) - 14;
    wPos.setXYZ(i, wx, DAFFODIL_WATER_Y, wz);
    wDepth[i] = DAFFODIL_WATER_Y - daffodilTerrainH(wx, wz);
  }
  waterGeo.setAttribute('aDepth', new THREE.BufferAttribute(wDepth, 1));

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vDepth;
      void main() {
        vec3 p = position;
        float waveMask = smoothstep(0.05, 0.95, aDepth);
        float w1 = sin(p.x * 0.42 + p.z * 0.28 - uTime * 1.85) * 0.032;
        float w2 = cos(p.x * 0.78 - p.z * 0.56 - uTime * 2.35) * 0.018;
        p.y += (w1 + w2) * waveMask;
        vWorldPos = (modelMatrix * vec4(p, 1.0)).xyz;
        vDepth = aDepth;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uUnderwaterMix;
      uniform float uMoodMix;
      varying vec3 vWorldPos;
      varying float vDepth;

      float wHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float wNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(dot(p, vec2(0.55, 0.34)) - t * 1.95) * 0.34;
        h += sin(dot(p, vec2(-0.36, 0.74)) - t * 2.45 + 1.2) * 0.24;
        h += sin(dot(p, vec2(1.18, -0.62)) - t * 3.15 + 2.5) * 0.14;
        h += (wNoise(p * 1.15 + vec2(-t * 0.65, -t * 0.38)) - 0.5) * 0.36;
        h += (wNoise(p * 2.75 + vec2(t * 0.52, -t * 0.82)) - 0.5) * 0.20;
        return h;
      }

      void main() {
        if (vDepth <= 0.015) discard;
        vec2 p = vWorldPos.xz;
        float dist = length(cameraPosition - vWorldPos);
        float detailFade = 1.0 / (1.0 + dist * 0.018);

        float e = 0.14;
        float h0 = waveHeight(p, uTime);
        float hx = waveHeight(p + vec2(e, 0.0), uTime);
        float hz = waveHeight(p + vec2(0.0, e), uTime);
        float slopeScale = mix(0.06, 0.155, smoothstep(0.02, 0.9, vDepth)) * detailFade;
        vec3 N = normalize(vec3((h0 - hx) / e * slopeScale, 1.0, (h0 - hz) / e * slopeScale));
        vec3 V = normalize(cameraPosition - vWorldPos);

        float fogFactor = clamp(1.0 - exp(-uFogDensity * uFogDensity * dist * dist), 0.0, 1.0);

        // Underwater upward view: Snell's Window bright refraction & Total Internal Reflection
        if (!gl_FrontFacing) {
          vec3 Nu = -N;
          float cosTheta = clamp(dot(Nu, V), 0.0, 1.0);
          float ripplePerturb = h0 * 0.095 + (wNoise(p * 1.9 - uTime * 0.55) - 0.5) * 0.075;
          float snellMask = smoothstep(0.42, 0.62, cosTheta + ripplePerturb);
          float snellRim = exp(-pow((cosTheta + ripplePerturb - 0.52) * 10.0, 2.0));

          vec3 lookUp = normalize(vec3(-V.x, abs(V.y) + 0.14, -V.z) + vec3(N.x, 0.0, N.z) * 1.6);
          vec3 skyThrough = mix(uSkyHorizon * 1.18, uSkyTop * 1.24, smoothstep(0.12, 0.85, lookUp.y));
          float sunThrough = pow(max(dot(lookUp, uSunDir), 0.0), 10.0);
          float sunCore = pow(max(dot(lookUp, uSunDir), 0.0), 68.0);
          vec3 sunTint = mix(vec3(1.0, 0.95, 0.78), vec3(1.0, 0.78, 0.50), uMoodMix);
          skyThrough += sunTint * (sunThrough * 0.68 + sunCore * 1.55);
          skyThrough = mix(skyThrough, vec3(0.88, 1.0, 0.96), 0.18);

          float tirCrest = smoothstep(0.18, 0.82, h0);
          float tirSparkle = tirCrest * 0.36 + pow(clamp(1.0 - abs(h0), 0.0, 1.0), 5.0) * 0.24;
          vec3 tirCol = mix(uDeepColor * 0.44, uDeepColor * 0.82, smoothstep(0.0, 0.48, cosTheta));
          tirCol += vec3(0.24, 0.64, 0.66) * tirSparkle;

          vec3 uCol = mix(tirCol, skyThrough, snellMask);
          uCol += mix(vec3(0.64, 0.98, 0.94), sunTint, 0.52) * snellRim * (0.72 + 0.42 * tirCrest);
          uCol = mix(uCol, uFogColor, fogFactor * 0.88);

          float uAlpha = smoothstep(0.02, 0.28, vDepth) * mix(0.88, 0.46, snellMask);
          uAlpha = mix(uAlpha, 0.94, fogFactor * 0.72);
          gl_FragColor = vec4(uCol, uAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        // Above-water clear lake with Fresnel sky/cloud reflection & sparkling golden glints
        float NdotV = max(dot(N, V), 0.001);
        float fresnel = clamp(0.03 + 0.97 * pow(1.0 - NdotV, 4.4), 0.03, 0.92);

        vec3 R = reflect(-V, N);
        float rY = clamp(R.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.65, rY));
        float rCloud = wNoise(R.xz / (rY + 0.35) * 1.4 + vec2(uTime * 0.012, 0.0));
        skyRefl = mix(skyRefl, vec3(0.97, 0.98, 0.99), smoothstep(0.56, 0.82, rCloud) * 0.36);
        float shoreGlow = exp(-vDepth * 0.72) * smoothstep(-0.2, 0.65, -R.x);
        skyRefl = mix(skyRefl, vec3(0.54, 0.68, 0.42), shoreGlow * 0.26);

        float deepT = smoothstep(0.06, 4.15, vDepth);
        vec3 waterBody = mix(uShallowColor, uDeepColor, deepT);
        waterBody += vec3(0.06, 0.15, 0.15) * smoothstep(0.15, 0.7, h0) * (1.0 - deepT * 0.45);

        vec3 col = mix(waterBody, skyRefl, fresnel * 0.84);

        vec3 H = normalize(uSunDir + V);
        float NdotH = max(dot(N, H), 0.0);
        float broadGlint = pow(NdotH, 36.0) * 0.45;
        float crispSparkle = pow(NdotH, 300.0) * 2.35;
        float microSparkle = pow(max(dot(normalize(N + vec3(0.0, 0.35, 0.0)), H), 0.0), 110.0) * 0.48;
        col += vec3(1.0, 0.90, 0.62) * (broadGlint + crispSparkle + microSparkle) * smoothstep(0.04, 0.45, vDepth);

        float lap = sin(vDepth * 16.0 - uTime * 2.6 + wNoise(p * 1.4) * 3.2);
        float foam = smoothstep(0.28, 0.03, vDepth) * smoothstep(0.15, 0.85, lap) * 0.44;
        col = mix(col, vec3(0.95, 0.98, 1.0), foam);

        col = mix(col, uFogColor, fogFactor);

        float clearBase = mix(0.24, 0.78, deepT);
        float viewOpacity = clearBase + fresnel * 0.44 + foam * 0.48 + (broadGlint + crispSparkle) * 0.16;
        float alpha = smoothstep(0.015, 0.28, vDepth) * clamp(viewOpacity, 0.0, 0.95);
        alpha = mix(alpha, 0.96, fogFactor * 0.82);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.renderOrder = 3;
  group.add(waterMesh);

  /* -----------------------------------------------------------------------
     8. Underwater World: Pebbles, Moss Boulders, Aquatic Weeds, 22 Fish,
        Rising Micro-Bubbles & 16 Snell-Refracted God Rays
     ----------------------------------------------------------------------- */
  const uwBoulders: DaffodilObstacle[] = [];
  {
    const uwPebbleCount = isMobile ? 520 : 960;
    const pebGeo = new THREE.IcosahedronGeometry(0.19, 2);
    {
      const p = pebGeo.attributes.position;
      const v = V3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const n = 0.88 + 0.2 * smoothFbm(v.x * 3.0 + 1.3, v.z * 3.0 - v.y * 2.2, 2);
        p.setXYZ(i, v.x * 1.28 * n, v.y * 0.56 * n, v.z * 0.96 * n);
      }
      pebGeo.computeVertexNormals();
    }

    const uwPebbleMat = new THREE.MeshStandardMaterial({
      map: FB_PEBBLE.tex,
      bumpMap: pebblePBR?.bumpMap ?? null,
      bumpScale: 0.14,
      roughness: 0.66,
      metalness: 0.0,
      color: 0xc2c8c2,
    });
    uwPebbleMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uwUniforms.uTime;
      shader.uniforms.uWaterY = uwUniforms.uWaterY;
      shader.uniforms.uUnderwaterMix = uwUniforms.uUnderwaterMix;
      shader.uniforms.uMoodMix = uwUniforms.uMoodMix;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vUPPos;\nvarying vec3 vUPNorm;'
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 upW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            upW = instanceMatrix * upW;
            vUPNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
          #else
            vUPNorm = normalize(mat3(modelMatrix) * objectNormal);
          #endif
          vUPPos = (modelMatrix * upW).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uWaterY;
          uniform float uUnderwaterMix;
          uniform float uMoodMix;
          varying vec3 vUPPos;
          varying vec3 vUPNorm;
          ${CAUSTIC_GLSL}`
        )
        .replace(
          '#include <opaque_fragment>',
          `
          float cDepth = max(uWaterY - vUPPos.y, 0.0);
          float cFade = smoothstep(-0.02, 0.16, cDepth) * exp(-cDepth * 0.17);
          float upFac = smoothstep(0.05, 0.85, vUPNorm.y);
          float caust = lakeCaustics(vUPPos.xz + vUPPos.y * vec2(0.18, -0.22), uTime);
          outgoingLight *= mix(1.0, 0.82, cFade * upFac * mix(0.4, 0.8, uUnderwaterMix));
          vec3 caustCol = mix(vec3(0.72, 0.98, 0.90), vec3(1.0, 0.91, 0.64), 0.48 + uMoodMix * 0.34);
          float cBoost = mix(0.55, 0.98, uUnderwaterMix) * mix(1.0, 0.68, uMoodMix);
          outgoingLight += caustCol * caust * cFade * upFac * cBoost;
          #include <opaque_fragment>
        `
        );
    };
    uwPebbleMat.customProgramCacheKey = () => 'villia_daffodils_uw_pebble_v1';

    const uwPebMesh = new THREE.InstancedMesh(pebGeo, uwPebbleMat, uwPebbleCount);
    uwPebMesh.receiveShadow = true;
    uwPebMesh.castShadow = false;
    const dummy = new THREE.Object3D();
    const up = V3(0, 1, 0);
    const qAlign = new THREE.Quaternion();
    const qSpin = new THREE.Quaternion();
    const col = new THREE.Color();
    const pebPalette: Array<[number, number, number]> = [
      [0.64, 0.68, 0.66],
      [0.74, 0.68, 0.56],
      [0.54, 0.58, 0.58],
      [0.78, 0.78, 0.74],
      [0.58, 0.64, 0.54],
    ];

    seed(18021);
    let placed = 0;
    for (let tries = 0; tries < uwPebbleCount * 4 && placed < uwPebbleCount; tries++) {
      const focusBay = rnd() < 0.72;
      const z = focusBay ? lerp(-20, 18, rnd()) : lerp(-38, 28, rnd());
      const w = focusBay
        ? 0.35 + Math.pow(rnd(), 1.35) * 16.5
        : 0.35 + Math.pow(rnd(), 1.25) * 24.0;
      const x = daffodilShoreX(z) + w;
      const y = daffodilTerrainH(x, z);
      if (y > DAFFODIL_WATER_Y - 0.14) continue;

      const nrm = terrainNormal(x, z);
      qAlign.setFromUnitVectors(up, up.clone().lerp(nrm, 0.75).normalize());
      qSpin.setFromAxisAngle(up, rnd() * Math.PI * 2);

      const sc = 0.55 + Math.pow(rnd(), 1.5) * 1.95;
      dummy.position.set(x, y - 0.028 * sc, z);
      dummy.quaternion.copy(qAlign).multiply(qSpin);
      dummy.scale.set(
        sc * (0.82 + rnd() * 0.45),
        sc * (0.72 + rnd() * 0.42),
        sc * (0.82 + rnd() * 0.45)
      );
      dummy.updateMatrix();
      uwPebMesh.setMatrixAt(placed, dummy.matrix);

      const baseRgb = pebPalette[Math.floor(rnd() * pebPalette.length)];
      const sh = 0.85 + rnd() * 0.3;
      col.setRGB(baseRgb[0] * sh, baseRgb[1] * sh, baseRgb[2] * sh);
      uwPebMesh.setColorAt(placed, col);
      placed++;
    }
    uwPebMesh.count = placed;
    uwPebMesh.instanceMatrix.needsUpdate = true;
    if (uwPebMesh.instanceColor) uwPebMesh.instanceColor.needsUpdate = true;
    uwPebMesh.frustumCulled = false;
    group.add(uwPebMesh);

    const uwBoulderSpecs: Array<[number, number, number, number, number]> = [
      [1.2, 3.2, 1.05, 0.52, 0.88],
      [3.6, 1.4, 1.35, 0.64, 1.08],
      [5.4, -1.8, 1.2, 0.58, 0.96],
      [2.2, -3.4, 0.95, 0.46, 0.82],
      [7.2, 3.6, 1.42, 0.68, 1.12],
      [4.8, 6.2, 1.1, 0.54, 0.9],
      [0.8, -8.5, 1.15, 0.52, 0.95],
      [6.5, -7.2, 1.48, 0.72, 1.18],
      [9.8, -3.5, 1.55, 0.74, 1.24],
      [11.6, 2.8, 1.32, 0.62, 1.04],
      [6.8, 10.5, 1.22, 0.56, 0.98],
      [2.8, 14.2, 0.98, 0.44, 0.84],
      [4.2, -13.6, 1.3, 0.6, 1.06],
      [12.8, -8.4, 1.62, 0.78, 1.3],
      [8.4, 13.8, 1.18, 0.55, 0.96],
      [0.4, 0.2, 0.86, 0.4, 0.74],
    ];

    const bGeo = new THREE.IcosahedronGeometry(1.0, 3);
    {
      const p = bGeo.attributes.position;
      const v = V3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const n1 = smoothFbm(v.x * 1.45 + 2.7, v.z * 1.45 - v.y * 1.2, 3);
        const n2 = smoothFbm(v.y * 2.1 - 1.8, v.x * 2.1 + v.z * 1.7, 2);
        const disp = 0.8 + n1 * 0.3 + n2 * 0.1;
        const flatBot = v.y < -0.22 ? lerp(1.0, 0.58, sstep(-0.22, -0.95, v.y)) : 1.0;
        p.setXYZ(i, v.x * disp, v.y * disp * flatBot, v.z * disp);
      }
      bGeo.computeVertexNormals();
    }

    const TEX_UW_STONE = makeCanvasTex(
      384,
      384,
      (g, w, h) => {
        g.fillStyle = '#5a6462';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 120; i++) {
          const x = rnd() * w;
          const y = rnd() * h;
          const r = 18 + rnd() * 58;
          const grad = g.createRadialGradient(x, y, 2, x, y, r);
          const colStr =
            rnd() < 0.45
              ? 'rgba(68,78,76,0.34)'
              : rnd() < 0.78
                ? 'rgba(104,112,106,0.28)'
                : 'rgba(62,84,56,0.28)';
          grad.addColorStop(0, colStr);
          grad.addColorStop(1, 'rgba(90,100,98,0)');
          g.fillStyle = grad;
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
        }
        for (let i = 0; i < 240; i++) {
          const x = rnd() * w;
          const y = rnd() * h;
          g.strokeStyle = rnd() < 0.55 ? 'rgba(42,50,48,0.24)' : 'rgba(136,144,136,0.18)';
          g.lineWidth = 0.8 + rnd() * 2.2;
          g.beginPath();
          g.moveTo(x, y);
          g.bezierCurveTo(
            x + 25,
            y + (rnd() - 0.5) * 14,
            x + 55,
            y + (rnd() - 0.5) * 18,
            x + 85,
            y + (rnd() - 0.5) * 12
          );
          g.stroke();
        }
      },
      [2.2, 2.2],
      true
    );
    const uwStonePBR = derivePBRMaps(TEX_UW_STONE.canvas, [2.2, 2.2], 0.68, 0.86, 256);

    const MAT_UW_BOULDER = new THREE.MeshStandardMaterial({
      map: TEX_UW_STONE.tex,
      bumpMap: uwStonePBR?.bumpMap ?? null,
      bumpScale: 0.22,
      roughnessMap: uwStonePBR?.roughnessMap ?? null,
      roughness: 0.76,
      metalness: 0.0,
      color: 0xaab6b0,
    });
    MAT_UW_BOULDER.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uwUniforms.uTime;
      shader.uniforms.uWaterY = uwUniforms.uWaterY;
      shader.uniforms.uUnderwaterMix = uwUniforms.uUnderwaterMix;
      shader.uniforms.uMoodMix = uwUniforms.uMoodMix;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vUBNorm;\nvarying vec3 vUBWPos;'
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 ubW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            ubW = instanceMatrix * ubW;
            vUBNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
          #else
            vUBNorm = normalize(mat3(modelMatrix) * objectNormal);
          #endif
          vUBWPos = (modelMatrix * ubW).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uWaterY;
          uniform float uUnderwaterMix;
          uniform float uMoodMix;
          varying vec3 vUBNorm;
          varying vec3 vUBWPos;
          ${CAUSTIC_GLSL}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float mossMask = smoothstep(0.32, 0.78, vUBNorm.y);
          vec3 algaeCol = vec3(0.22, 0.44, 0.24);
          diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.78, 0.86, 0.86), mix(diffuseColor.rgb * 0.55, algaeCol, 0.78), mossMask * 0.82);`
        )
        .replace(
          '#include <opaque_fragment>',
          `
          float cDepth = max(uWaterY - vUBWPos.y, 0.0);
          float cFade = smoothstep(-0.02, 0.16, cDepth) * exp(-cDepth * 0.16);
          float upFac = smoothstep(0.06, 0.85, vUBNorm.y);
          float caust = lakeCaustics(vUBWPos.xz + vUBWPos.y * vec2(0.18, -0.22), uTime);
          outgoingLight *= mix(1.0, 0.82, cFade * upFac * mix(0.4, 0.8, uUnderwaterMix));
          vec3 caustCol = mix(vec3(0.72, 0.98, 0.90), vec3(1.0, 0.91, 0.64), 0.48 + uMoodMix * 0.34);
          float cBoost = mix(0.58, 1.05, uUnderwaterMix) * mix(1.0, 0.68, uMoodMix);
          outgoingLight += caustCol * caust * cFade * upFac * cBoost;
          #include <opaque_fragment>
        `
        );
    };
    MAT_UW_BOULDER.customProgramCacheKey = () => 'villia_daffodils_uw_boulder_v1';

    const uwBoulderMesh = new THREE.InstancedMesh(bGeo, MAT_UW_BOULDER, uwBoulderSpecs.length);
    uwBoulderMesh.receiveShadow = true;
    uwBoulderMesh.castShadow = false;
    seed(18022);
    let bIdx = 0;
    uwBoulderSpecs.forEach(([x, z, rx, ry, rz]) => {
      const y = daffodilTerrainH(x, z);
      if (y > DAFFODIL_WATER_Y - 0.35) return;
      const maxRy = Math.min(ry, Math.max(0.28, (DAFFODIL_WATER_Y - 0.25 - y) * 0.72));
      dummy.position.set(x, y + maxRy * 0.16 - 0.18, z);
      dummy.rotation.set((rnd() - 0.5) * 0.18, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.18);
      dummy.scale.set(rx, maxRy, rz);
      dummy.updateMatrix();
      uwBoulderMesh.setMatrixAt(bIdx, dummy.matrix);
      const sh = 0.84 + rnd() * 0.26;
      col.setRGB(sh * 0.92, sh * 1.0, sh * 0.94);
      uwBoulderMesh.setColorAt(bIdx, col);
      uwBoulders.push({ x, z, r: Math.max(rx, rz) });
      bIdx++;
    });
    uwBoulderMesh.count = bIdx;
    uwBoulderMesh.instanceMatrix.needsUpdate = true;
    if (uwBoulderMesh.instanceColor) uwBoulderMesh.instanceColor.needsUpdate = true;
    uwBoulderMesh.frustumCulled = false;
    group.add(uwBoulderMesh);
  }

  // Swaying underwater Vallisneria & Myriophyllum aquatic plants
  {
    const attachWaterCurrentSway = (
      mat: THREE.MeshStandardMaterial,
      key: string,
      phaseScale = 1.0
    ) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uwUniforms.uTime;
        shader.uniforms.uSunDir = uwUniforms.uSunDir;
        shader.uniforms.uWaterY = uwUniforms.uWaterY;
        shader.uniforms.uUnderwaterMix = uwUniforms.uUnderwaterMix;
        shader.uniforms.uMoodMix = uwUniforms.uMoodMix;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uTime;
            varying vec3 vUWPos;
            varying float vUWH;`
          )
          .replace(
            '#include <project_vertex>',
            `
            vec4 mvPosition = vec4( transformed, 1.0 );
            #ifdef USE_INSTANCING
              mvPosition = instanceMatrix * mvPosition;
              vec3 wBase = instanceMatrix[3].xyz;
            #else
              vec3 wBase = vec3(0.0);
            #endif
            float hFrac = clamp(transformed.y / 1.15, 0.0, 1.35);
            float bend = pow(hFrac, 1.42);
            float phase = fract(sin(dot(wBase.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
            float wave1 = sin(uTime * 1.15 + wBase.x * 0.28 + wBase.z * 0.22 - hFrac * 2.35 + phase * 0.45);
            float wave2 = cos(uTime * 1.72 - wBase.x * 0.42 + wBase.z * 0.36 - hFrac * 3.10 + phase);
            float swayX = (wave1 * 0.14 + wave2 * 0.048 + 0.045) * bend * ${phaseScale.toFixed(2)};
            float swayZ = (wave2 * 0.10 + sin(uTime * 0.85 + phase) * 0.05) * bend * ${phaseScale.toFixed(2)};
            mvPosition.x += swayX;
            mvPosition.z += swayZ;
            mvPosition.y -= 0.24 * (swayX * swayX + swayZ * swayZ);
            vUWPos = mvPosition.xyz;
            vUWH = hFrac;
            mvPosition = modelViewMatrix * mvPosition;
            gl_Position = projectionMatrix * mvPosition;
          `
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uTime;
            uniform vec3 uSunDir;
            uniform float uWaterY;
            uniform float uUnderwaterMix;
            uniform float uMoodMix;
            varying vec3 vUWPos;
            varying float vUWH;
            ${CAUSTIC_GLSL}`
          )
          .replace(
            '#include <opaque_fragment>',
            `
            outgoingLight *= mix(0.66, 1.12, smoothstep(0.0, 0.78, vUWH));
            vec3 vDir = normalize(cameraPosition - vUWPos);
            float backlit = pow(max(dot(-uSunDir, vDir), 0.0), 2.2) * 0.35 + 0.18;
            outgoingLight += vec3(0.16, 0.42, 0.20) * backlit * smoothstep(0.15, 0.95, vUWH) * mix(0.55, 1.0, uUnderwaterMix);
            float cDepth = max(uWaterY - vUWPos.y, 0.0);
            float caust = lakeCaustics(vUWPos.xz, uTime) * exp(-cDepth * 0.22);
            outgoingLight += vec3(0.42, 0.78, 0.56) * caust * smoothstep(0.1, 0.9, vUWH) * mix(0.18, 0.32, uUnderwaterMix) * mix(1.0, 0.65, uMoodMix);
            #include <opaque_fragment>
          `
          );
      };
      mat.customProgramCacheKey = () => key;
    };

    const createVallisneriaGeo = (): THREE.BufferGeometry => {
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      let vOff = 0;
      const blades = 7;
      const segs = 6;
      for (let b = 0; b < blades; b++) {
        const a = (b / blades) * Math.PI * 2 + (b % 2) * 0.28;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const px = -sa;
        const pz = ca;
        const radOff = 0.025 + (b % 3) * 0.038;
        const h = 0.78 + (b % 4) * 0.15;
        const wBase = 0.032 + (b % 2) * 0.008;
        const arch = 0.12 + (b % 3) * 0.05;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const py = t * h;
          const spread = radOff + Math.sin(t * Math.PI * 0.82) * arch;
          const twist = Math.sin(t * 2.6 + b) * 0.025;
          const hw = wBase * (1.0 - 0.88 * Math.pow(t, 1.4)) * 0.5;
          const cr = lerp(0.11, 0.26, t);
          const cg = lerp(0.32, 0.66, t);
          const cb = lerp(0.16, 0.26, t);
          if (i < segs) {
            pos.push(
              ca * spread - px * hw + pz * twist,
              py,
              sa * spread - pz * hw - px * twist,
              ca * spread + px * hw + pz * twist,
              py,
              sa * spread + pz * hw - px * twist
            );
            col.push(cr, cg, cb, cr, cg, cb);
          } else {
            pos.push(ca * spread, py, sa * spread);
            col.push(cr * 1.12, cg * 1.1, cb * 1.05);
          }
        }
        for (let i = 0; i < segs - 1; i++) {
          const a0 = vOff + i * 2;
          const b0 = a0 + 1;
          const c0 = a0 + 2;
          const d0 = a0 + 3;
          idx.push(a0, b0, d0, a0, d0, c0);
        }
        const tip = vOff + (segs - 1) * 2;
        idx.push(tip, tip + 1, tip + 2);
        vOff += segs * 2 + 1;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };

    const createFoxtailGeo = (): THREE.BufferGeometry => {
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      let vOff = 0;
      const stalks = [
        { ox: 0.0, oz: 0.0, h: 0.96, leanX: 0.05, leanZ: 0.02 },
        { ox: 0.08, oz: -0.05, h: 0.78, leanX: -0.06, leanZ: 0.04 },
        { ox: -0.07, oz: 0.06, h: 0.68, leanX: 0.04, leanZ: -0.05 },
      ];
      stalks.forEach((st, si) => {
        const sSegs = 6;
        const sSides = 3;
        const stemBase = vOff;
        for (let k = 0; k <= sSegs; k++) {
          const t = k / sSegs;
          const sy = t * st.h;
          const cx = st.ox + st.leanX * t * t;
          const cz = st.oz + st.leanZ * t * t;
          const sr = lerp(0.014, 0.006, t);
          const scr = lerp(0.12, 0.24, t);
          const scg = lerp(0.32, 0.56, t);
          const scb = lerp(0.14, 0.22, t);
          for (let j = 0; j < sSides; j++) {
            const a = (j / sSides) * Math.PI * 2;
            pos.push(cx + Math.cos(a) * sr, sy, cz + Math.sin(a) * sr);
            col.push(scr, scg, scb);
          }
        }
        for (let k = 0; k < sSegs; k++) {
          for (let j = 0; j < sSides; j++) {
            const nj = (j + 1) % sSides;
            const a = stemBase + k * sSides + j;
            const b = stemBase + k * sSides + nj;
            const c = stemBase + (k + 1) * sSides + j;
            const d = stemBase + (k + 1) * sSides + nj;
            idx.push(a, b, d, a, d, c);
          }
        }
        vOff += (sSegs + 1) * sSides;

        const tiers = 7;
        for (let ti = 1; ti <= tiers; ti++) {
          const t = ti / tiers;
          const ty = t * st.h;
          const cx = st.ox + st.leanX * t * t;
          const cz = st.oz + st.leanZ * t * t;
          const fronds = 5;
          const fLen = (0.14 - 0.06 * Math.abs(t - 0.55)) * (0.85 + 0.15 * (si === 0 ? 1 : 0.85));
          const cr = lerp(0.14, 0.34, t);
          const cg = lerp(0.38, 0.72, t);
          const cb = lerp(0.16, 0.28, t);
          for (let f = 0; f < fronds; f++) {
            const ang = (f / fronds) * Math.PI * 2 + ti * 0.65 + si;
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const px = -sa;
            const pz = ca;
            const hw = 0.022;
            pos.push(
              cx - px * hw * 0.45,
              ty - 0.015,
              cz - pz * hw * 0.45,
              cx + px * hw * 0.45,
              ty - 0.015,
              cz + pz * hw * 0.45,
              cx + ca * fLen,
              ty + 0.032,
              cz + sa * fLen
            );
            col.push(
              cr * 0.85,
              cg * 0.88,
              cb * 0.85,
              cr * 0.85,
              cg * 0.88,
              cb * 0.85,
              cr * 1.15,
              cg * 1.12,
              cb * 1.05
            );
            idx.push(vOff, vOff + 1, vOff + 2);
            vOff += 3;
          }
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };

    const valMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    attachWaterCurrentSway(valMat, 'villia_daffodils_uw_vallisneria_v1', 1.0);

    const foxMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    attachWaterCurrentSway(foxMat, 'villia_daffodils_uw_foxtail_v1', 0.85);

    const valCount = isMobile ? 440 : 860;
    const foxCount = isMobile ? 200 : 400;
    const valMesh = new THREE.InstancedMesh(createVallisneriaGeo(), valMat, valCount);
    const foxMesh = new THREE.InstancedMesh(createFoxtailGeo(), foxMat, foxCount);
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    const populateAquaticMesh = (
      mesh: THREE.InstancedMesh,
      targetCount: number,
      seedVal: number,
      baseH: number,
      maxHFrac: number
    ) => {
      seed(seedVal);
      let placed = 0;
      for (let tries = 0; tries < targetCount * 6 && placed < targetCount; tries++) {
        let x: number;
        let z: number;
        if (uwBoulders.length > 0 && rnd() < 0.42) {
          const b = uwBoulders[Math.floor(rnd() * uwBoulders.length)];
          const ang = rnd() * Math.PI * 2;
          const rad = b.r * (0.78 + rnd() * 1.45);
          x = b.x + Math.cos(ang) * rad;
          z = b.z + Math.sin(ang) * rad;
        } else {
          const focus = rnd() < 0.75;
          z = focus ? lerp(-18, 16, rnd()) : lerp(-34, 24, rnd());
          const w = 1.6 + Math.pow(rnd(), 1.25) * (focus ? 15.5 : 21.0);
          x = daffodilShoreX(z) + w;
          const patch = smoothFbm(x * 0.22 + 3.1, z * 0.22 - 1.7, 2);
          if (patch < 0.44 && rnd() > 0.2) continue;
        }

        const y = daffodilTerrainH(x, z);
        const depth = DAFFODIL_WATER_Y - y;
        if (depth < 0.62 || depth > 4.95) continue;

        const desiredSc = 0.72 + rnd() * 0.82;
        const maxSy = Math.max(0.36, ((depth - 0.32) / baseH) * maxHFrac);
        const sy = Math.min(desiredSc * (0.85 + rnd() * 0.35), maxSy);
        const sxz = desiredSc * (0.85 + rnd() * 0.35);

        dummy.position.set(x, y - 0.08, z);
        dummy.rotation.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
        dummy.scale.set(sxz, sy, sxz);
        dummy.updateMatrix();
        mesh.setMatrixAt(placed, dummy.matrix);

        const shade = 0.82 + rnd() * 0.34;
        c.setRGB(shade * (0.86 + rnd() * 0.16), shade * 1.04, shade * (0.86 + rnd() * 0.18));
        mesh.setColorAt(placed, c);
        placed++;
      }
      mesh.count = placed;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      group.add(mesh);
    };

    populateAquaticMesh(valMesh, valCount, 18031, 1.23, 0.92);
    populateAquaticMesh(foxMesh, foxCount, 18032, 0.96, 0.88);
  }

  // 22 Swimming Lake Fish (figure-8 & circular underwater shoals)
  interface LakeFishEntity {
    mesh: THREE.Mesh;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    fig8: boolean;
    speed: number;
    phase: number;
    depthPref: number;
    bobAmp: number;
    bobFreq: number;
  }
  const lakeFish: LakeFishEntity[] = [];
  {
    const createFishGeo = (): THREE.BufferGeometry => {
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      const stations = [
        { z: 0.26, rx: 0.004, ry: 0.008, cy: 0.002 },
        { z: 0.2, rx: 0.024, ry: 0.042, cy: 0.004 },
        { z: 0.11, rx: 0.036, ry: 0.068, cy: 0.006 },
        { z: 0.0, rx: 0.034, ry: 0.066, cy: 0.004 },
        { z: -0.11, rx: 0.022, ry: 0.044, cy: 0.001 },
        { z: -0.2, rx: 0.01, ry: 0.022, cy: 0.0 },
        { z: -0.25, rx: 0.005, ry: 0.015, cy: 0.0 },
      ];
      const ringSegs = 8;
      for (let s = 0; s < stations.length; s++) {
        const st = stations[s];
        for (let j = 0; j < ringSegs; j++) {
          const a = (j / ringSegs) * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          pos.push(ca * st.rx, st.cy + sa * st.ry, st.z);
          const backMix = clamp(sa * 0.5 + 0.5, 0, 1);
          col.push(
            lerp(0.76, 0.24, backMix),
            lerp(0.84, 0.38, backMix),
            lerp(0.86, 0.42, backMix)
          );
        }
      }
      for (let s = 0; s < stations.length - 1; s++) {
        for (let j = 0; j < ringSegs; j++) {
          const nj = (j + 1) % ringSegs;
          const a = s * ringSegs + j;
          const b = s * ringSegs + nj;
          const c = (s + 1) * ringSegs + j;
          const d = (s + 1) * ringSegs + nj;
          idx.push(a, b, d, a, d, c);
        }
      }
      let vOff = stations.length * ringSegs;

      pos.push(
        0.0,
        0.014,
        -0.23,
        0.0,
        -0.014,
        -0.23,
        0.0,
        0.082,
        -0.38,
        0.0,
        0.0,
        -0.31,
        0.0,
        -0.078,
        -0.37
      );
      for (let k = 0; k < 5; k++) col.push(0.46, 0.6, 0.62);
      idx.push(vOff, vOff + 2, vOff + 3, vOff, vOff + 3, vOff + 1, vOff + 1, vOff + 3, vOff + 4);
      vOff += 5;

      pos.push(0.0, 0.064, 0.06, 0.0, 0.118, -0.03, 0.0, 0.044, -0.1);
      for (let k = 0; k < 3; k++) col.push(0.36, 0.5, 0.5);
      idx.push(vOff, vOff + 1, vOff + 2);
      vOff += 3;

      [-1, 1].forEach((side) => {
        pos.push(
          side * 0.028,
          -0.018,
          0.1,
          side * 0.095,
          -0.042,
          0.01,
          side * 0.022,
          -0.026,
          -0.01
        );
        for (let k = 0; k < 3; k++) col.push(0.58, 0.72, 0.74);
        idx.push(vOff, vOff + 1, vOff + 2);
        vOff += 3;
      });

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };

    const fishGeo = createFishGeo();
    const fishMatBase = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });

    const makeFishMat = (phase: number, freq: number, tintHex: number) => {
      const mat = fishMatBase.clone();
      mat.color = new THREE.Color(tintHex);
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uwUniforms.uTime;
        shader.uniforms.uPhase = { value: phase };
        shader.uniforms.uFreq = { value: freq };
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uTime;
            uniform float uPhase;
            uniform float uFreq;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float bodyT = clamp((0.18 - transformed.z) / 0.56, 0.0, 1.0);
            float wag = sin(uTime * uFreq + uPhase - bodyT * 4.2) * 0.068 * pow(bodyT, 1.55);
            transformed.x += wag;
          `
          );
      };
      mat.customProgramCacheKey = () => 'villia_daffodils_fish_wag_v1';
      return mat;
    };

    const shoalConfigs = [
      { count: 10, cx: 5.8, cz: 1.2, rx: 3.4, rz: 4.6, fig8: true, speed: 0.24, depthPref: -1.18 },
      { count: 6, cx: 3.4, cz: -4.2, rx: 2.6, rz: 3.4, fig8: false, speed: 0.28, depthPref: -0.92 },
      { count: 6, cx: 10.6, cz: -1.8, rx: 4.5, rz: 5.4, fig8: true, speed: 0.2, depthPref: -1.78 },
    ];
    const fishTints = [0xdde8e6, 0xc8dedc, 0xe4e2d4, 0xbfd4da, 0xd4e2d8];
    seed(18041);

    shoalConfigs.forEach((sh, sIdx) => {
      const basePhase = sIdx * 2.1;
      for (let i = 0; i < sh.count; i++) {
        const mat = makeFishMat(rnd() * Math.PI * 2, 5.8 + rnd() * 2.4, fishTints[i % fishTints.length]);
        const mesh = new THREE.Mesh(fishGeo, mat);
        const sc = 0.72 + rnd() * 0.46;
        mesh.scale.set(sc, sc * (0.95 + rnd() * 0.14), sc * (0.94 + rnd() * 0.18));
        group.add(mesh);
        lakeFish.push({
          mesh,
          cx: sh.cx + (rnd() - 0.5) * 1.1,
          cz: sh.cz + (rnd() - 0.5) * 1.3,
          rx: sh.rx * (0.82 + rnd() * 0.34),
          rz: sh.rz * (0.82 + rnd() * 0.34),
          fig8: sh.fig8,
          speed: sh.speed * (0.88 + rnd() * 0.24),
          phase: basePhase + (i / sh.count) * Math.PI * 2 + (rnd() - 0.5) * 0.45,
          depthPref: sh.depthPref + (rnd() - 0.5) * 0.48,
          bobAmp: 0.12 + rnd() * 0.14,
          bobFreq: 0.55 + rnd() * 0.35,
        });
      }
    });
  }

  // Rising underwater micro-bubbles
  {
    const bCount = isMobile ? 140 : 240;
    const pos = new Float32Array(bCount * 3);
    const meta = new Float32Array(bCount * 3);
    seed(18051);
    let placed = 0;
    for (let tries = 0; tries < bCount * 5 && placed < bCount; tries++) {
      const focus = rnd() < 0.62;
      const z = focus ? lerp(-8, 10, rnd()) : lerp(-16, 15, rnd());
      const w = focus
        ? 2.2 + Math.pow(rnd(), 1.15) * 11.5
        : 1.8 + Math.pow(rnd(), 1.2) * 15.5;
      const x = daffodilShoreX(z) + w;
      const bedY = daffodilTerrainH(x, z);
      const colH = DAFFODIL_WATER_Y - 0.14 - (bedY + 0.12);
      if (colH < 0.55) continue;
      pos[placed * 3] = x;
      pos[placed * 3 + 1] = bedY + 0.12;
      pos[placed * 3 + 2] = z;
      meta[placed * 3] = rnd();
      meta[placed * 3 + 1] = 0.09 + rnd() * 0.14;
      meta[placed * 3 + 2] = colH;
      placed++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, placed * 3), 3));
    geo.setAttribute('aMeta', new THREE.BufferAttribute(meta.subarray(0, placed * 3), 3));

    const bubbleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: uwUniforms.uTime,
        uUnderwaterMix: uwUniforms.uUnderwaterMix,
        uMoodMix: uwUniforms.uMoodMix,
        uFogColor: waterUniforms.uFogColor,
        uFogDensity: waterUniforms.uFogDensity,
      },
      vertexShader: /* glsl */ `
        attribute vec3 aMeta;
        uniform float uTime;
        varying float vLife;
        varying float vDist;
        void main() {
          float life = fract(aMeta.x + uTime * aMeta.y);
          vec3 p = position;
          p.y += life * aMeta.z;
          float wobble = uTime * 2.2 + aMeta.x * 18.0;
          p.x += sin(wobble) * 0.08 * (0.4 + life);
          p.z += cos(wobble * 0.85) * 0.08 * (0.4 + life);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = length(mv.xyz);
          vLife = life;
          gl_PointSize = clamp((24.0 + 24.0 * aMeta.x) / max(-mv.z, 0.5), 2.4, 10.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uUnderwaterMix;
        uniform float uMoodMix;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying float vLife;
        varying float vDist;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float rim = smoothstep(0.16, 0.44, r) * smoothstep(0.50, 0.36, r);
          float spec = smoothstep(0.22, 0.02, length(uv - vec2(-0.14, -0.14)));
          float fill = smoothstep(0.50, 0.0, r) * 0.30;
          float lifeFade = smoothstep(0.0, 0.12, vLife) * smoothstep(1.0, 0.85, vLife);
          float vis = mix(0.26, 0.96, uUnderwaterMix) * mix(1.0, 0.74, uMoodMix);
          float fogFactor = clamp(1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist), 0.0, 1.0);
          vec3 col = mix(vec3(0.78, 0.98, 1.0), vec3(1.0, 0.99, 0.94), spec);
          col = mix(col, uFogColor, fogFactor * 0.78);
          float alpha = (rim * 0.82 + spec * 1.0 + fill) * lifeFade * vis * (1.0 - fogFactor * 0.65);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const bubblePts = new THREE.Points(geo, bubbleMat);
    bubblePts.renderOrder = 6;
    bubblePts.frustumCulled = false;
    group.add(bubblePts);
  }

  // Underwater God Rays (Snell-refracted sunbeams)
  const uwGodRayGroup = new THREE.Group();
  const uwGodRays: THREE.Mesh[] = [];
  {
    const rayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: uwUniforms.uTime,
        uUnderwaterMix: uwUniforms.uUnderwaterMix,
        uMoodMix: uwUniforms.uMoodMix,
        uWaterY: uwUniforms.uWaterY,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying float vRayPhase;
        attribute float aPhase;
        void main() {
          vUv = uv;
          vRayPhase = aPhase;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uUnderwaterMix;
        uniform float uMoodMix;
        uniform float uWaterY;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying float vRayPhase;
        void main() {
          if (vWorldPos.y > uWaterY - 0.02) discard;
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndv = abs(dot(normalize(vNormalW), V));
          float edgeSoft = pow(ndv, 1.55) * 0.68 + pow(ndv, 3.6) * 0.52;
          float topFade = smoothstep(1.0, 0.84, vUv.y) * smoothstep(0.0, -0.18, vWorldPos.y - uWaterY);
          float botFade = smoothstep(0.0, 0.46, vUv.y);
          float streak = 0.68 + 0.32 * sin(vUv.x * 18.85 + vRayPhase * 3.0 + uTime * 0.55);
          float pulse = 0.78 + 0.22 * sin(uTime * 0.88 + vRayPhase * 6.2831 + vUv.y * 2.1);
          float dist = length(cameraPosition - vWorldPos);
          float nearFade = smoothstep(0.75, 2.4, dist);
          float farFade = exp(-dist * 0.026);

          vec3 rayCol = mix(vec3(0.68, 0.98, 0.94), vec3(1.0, 0.94, 0.74), 0.40 + uMoodMix * 0.32);
          float strength = mix(0.072, 0.42, uUnderwaterMix) * mix(1.0, 0.64, uMoodMix);
          float alpha = edgeSoft * topFade * botFade * streak * pulse * nearFade * farFade * strength;
          gl_FragColor = vec4(rayCol * alpha, alpha);
        }
      `,
    });

    const raySpecs = [
      { x: 6.4, z: 3.2, rTop: 0.44, rBot: 1.15 },
      { x: 5.0, z: 1.0, rTop: 0.54, rBot: 1.38 },
      { x: 7.4, z: 0.6, rTop: 0.48, rBot: 1.24 },
      { x: 3.6, z: -1.4, rTop: 0.42, rBot: 1.06 },
      { x: 5.8, z: -2.6, rTop: 0.52, rBot: 1.32 },
      { x: 8.6, z: -1.6, rTop: 0.58, rBot: 1.46 },
      { x: 2.6, z: -4.4, rTop: 0.38, rBot: 0.96 },
      { x: 4.4, z: 4.6, rTop: 0.44, rBot: 1.12 },
      { x: 8.0, z: 4.4, rTop: 0.48, rBot: 1.22 },
      { x: 10.6, z: 2.4, rTop: 0.6, rBot: 1.48 },
      { x: 9.8, z: -5.4, rTop: 0.54, rBot: 1.35 },
      { x: 4.8, z: 8.4, rTop: 0.42, rBot: 1.02 },
      { x: 12.4, z: -2.2, rTop: 0.62, rBot: 1.52 },
      { x: 6.2, z: -8.6, rTop: 0.5, rBot: 1.22 },
      { x: 3.8, z: 11.4, rTop: 0.36, rBot: 0.9 },
      { x: 11.2, z: 7.6, rTop: 0.55, rBot: 1.32 },
    ];

    seed(18061);
    raySpecs.forEach((sp, idx) => {
      const bedY = daffodilTerrainH(sp.x, sp.z);
      const len = DAFFODIL_WATER_Y - bedY + 0.45;
      if (len < 1.3) return;
      const geo = new THREE.CylinderGeometry(sp.rTop, sp.rBot, len, 18, 1, true);
      geo.translate(0, -len * 0.5, 0);
      const phaseArr = new Float32Array(geo.attributes.position.count).fill(
        idx / raySpecs.length + rnd() * 0.3
      );
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
      const mesh = new THREE.Mesh(geo, rayMat);
      mesh.position.set(sp.x, DAFFODIL_WATER_Y - 0.02, sp.z);
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      uwGodRayGroup.add(mesh);
      uwGodRays.push(mesh);
    });
    group.add(uwGodRayGroup);
  }

  const _rayAxisUp = V3(0, 1, 0);
  const _rayRefrDir = V3();
  const _rayQuat = new THREE.Quaternion();
  const updateGodRayAngle = (sunDir: THREE.Vector3) => {
    const invN = 1.0 / 1.333;
    const hx = sunDir.x * invN;
    const hz = sunDir.z * invN;
    const hy = Math.sqrt(Math.max(0.05, 1.0 - hx * hx - hz * hz));
    _rayRefrDir.set(hx, hy, hz).normalize();
    _rayQuat.setFromUnitVectors(_rayAxisUp, _rayRefrDir);
    for (let i = 0; i < uwGodRays.length; i++) {
      uwGodRays[i].quaternion.copy(_rayQuat);
    }
  };
  updateGodRayAngle(SUN_DIR);

  /* -----------------------------------------------------------------------
     9. 4 Layered Lake District Fells, Drifting Clouds, Spring Motes & Birds
     ----------------------------------------------------------------------- */
  const buildFellRange = (opts: {
    radius: number;
    width: number;
    baseH: number;
    peakH: number;
    freq: number;
    seedOff: number;
    colorHex: number;
    fogScale: number;
    startAng: number;
    endAng: number;
  }) => {
    const { radius, width, baseH, peakH, freq, seedOff, colorHex, fogScale, startAng, endAng } =
      opts;
    const segU = 128;
    const segV = 16;
    const pos: number[] = [];
    const norm: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const tv = iv / segV;
      const ridge = Math.pow(Math.sin(tv * Math.PI), 0.88);
      const r = radius + (tv - 0.5) * width;
      for (let iu = 0; iu <= segU; iu++) {
        const tu = iu / segU;
        const ang = lerp(startAng, endAng, tu);
        const wx = Math.cos(ang) * r + 14;
        const wz = Math.sin(ang) * r - 10;
        const n1 = smoothFbm(Math.cos(ang) * freq + seedOff, Math.sin(ang) * freq - seedOff, 4);
        const n2 = smoothFbm(wx * 0.014 + seedOff * 2.1, wz * 0.014, 3);
        const endFade = sstep(0.0, 0.12, tu) * sstep(1.0, 0.88, tu);
        const y = -4.0 + (baseH + (n1 * 0.72 + n2 * 0.28) * peakH) * ridge * endFade;
        pos.push(wx, y, wz);
        norm.push(0, 1, 0);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.92,
      metalness: 0.0,
      fog: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vFH;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvFH = (modelMatrix * vec4(transformed, 1.0)).y;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFH;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float mist = smoothstep(-2.0, 28.0, vFH);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.90, mix(diffuseColor.rgb, vec3(0.84, 0.90, 0.95), ${(0.28 * fogScale).toFixed(2)}), mist);`
        );
    };
    mat.customProgramCacheKey = () => `villia_daffodils_fell_${colorHex}_${fogScale}`;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  };

  buildFellRange({
    radius: 138,
    width: 58,
    baseH: 8,
    peakH: 22,
    freq: 2.2,
    seedOff: 1.4,
    colorHex: 0x6f8c74,
    fogScale: 0.7,
    startAng: -Math.PI * 1.15,
    endAng: Math.PI * 0.35,
  });
  buildFellRange({
    radius: 192,
    width: 74,
    baseH: 14,
    peakH: 34,
    freq: 2.7,
    seedOff: 5.8,
    colorHex: 0x7c97a0,
    fogScale: 1.0,
    startAng: -Math.PI * 1.35,
    endAng: Math.PI * 0.65,
  });
  buildFellRange({
    radius: 256,
    width: 92,
    baseH: 20,
    peakH: 46,
    freq: 3.1,
    seedOff: 11.2,
    colorHex: 0x94aec0,
    fogScale: 1.35,
    startAng: -Math.PI * 1.5,
    endAng: Math.PI * 0.85,
  });
  buildFellRange({
    radius: 328,
    width: 108,
    baseH: 26,
    peakH: 54,
    freq: 2.5,
    seedOff: 19.6,
    colorHex: 0xb2c8d8,
    fogScale: 1.65,
    startAng: -Math.PI * 1.6,
    endAng: Math.PI * 1.1,
  });

  // Drifting 3D Soft White Clouds
  const cloudUniforms = {
    uSunDir: skyUniforms.uSunDir,
    uShadowCol: { value: new THREE.Color(0.75, 0.84, 0.92) },
    uBrightCol: { value: new THREE.Color(1.0, 0.99, 0.96) },
  };
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: cloudUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNorm;
      varying vec3 vView;
      varying vec3 vWPos;
      varying float vLocalY;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNorm = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - wp.xyz);
        vWPos = wp.xyz;
        vLocalY = position.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uShadowCol;
      uniform vec3 uBrightCol;
      varying vec3 vNorm;
      varying vec3 vView;
      varying vec3 vWPos;
      varying float vLocalY;
      float cHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float cNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x),
          mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float cFbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * cNoise(p);
          p = p * 2.05 + vec2(2.3, 4.1);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        float ndv = max(dot(normalize(vNorm), normalize(vView)), 0.0);
        float wisp = cFbm(vWPos.xy * 0.14 + vWPos.zy * 0.09);
        float softEdge = smoothstep(0.16, 0.72, ndv + (wisp - 0.5) * 0.42);
        float sunLit = dot(normalize(vNorm), uSunDir) * 0.5 + 0.5;
        float topGrad = smoothstep(-0.55, 0.75, vLocalY + (wisp - 0.5) * 0.35);
        vec3 col = mix(uShadowCol, uBrightCol, clamp(topGrad * 0.62 + sunLit * 0.46, 0.0, 1.0));
        gl_FragColor = vec4(col, softEdge * 0.62);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const driftingClouds: Array<{
    grp: THREE.Group;
    speed: number;
    baseY: number;
    phase: number;
  }> = [];
  {
    seed(808);
    const puffGeo = new THREE.SphereGeometry(1.0, 16, 12);
    const cloudCount = 13;
    for (let i = 0; i < cloudCount; i++) {
      const grp = new THREE.Group();
      const puffs = 8 + Math.floor(rnd() * 5);
      for (let j = 0; j < puffs; j++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        const t = j / (puffs - 1) - 0.5;
        const isPeak = j % 3 === 1 && Math.abs(t) < 0.35;
        const sx = (isPeak ? 4.8 : 6.2) + (1.0 - Math.abs(t) * 1.1) * 4.6 + rnd() * 2.8;
        const sy = (isPeak ? 3.2 : 1.7) + (1.0 - Math.abs(t) * 1.25) * 2.2 + rnd() * 1.4;
        const sz = 4.0 + rnd() * 3.4;
        m.position.set(
          t * 19.5 + (rnd() - 0.5) * 4.5,
          (isPeak ? 2.4 : 0.2) + (1.0 - Math.abs(t) * 1.4) * 1.5 + (rnd() - 0.5) * 1.3,
          (rnd() - 0.5) * 4.8
        );
        m.scale.set(sx, sy, sz);
        grp.add(m);
      }
      const cx = lerp(-135, 165, i / cloudCount) + (rnd() - 0.5) * 18;
      const cy = 38 + rnd() * 24;
      const cz = lerp(-155, -28, rnd());
      grp.position.set(cx, cy, cz);
      grp.rotation.y = (rnd() - 0.5) * 0.5;
      group.add(grp);
      driftingClouds.push({ grp, speed: 0.48 + rnd() * 0.42, baseY: cy, phase: rnd() * Math.PI * 2 });
    }
  }

  // Warm golden spring pollen shimmer motes
  {
    const count = isMobile ? 90 : 180;
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    seed(909);
    for (let i = 0; i < count; i++) {
      const z = lerp(-26, 22, rnd());
      const d = lerp(0.5, 16.0, rnd());
      const x = daffodilShoreX(z) - d;
      const y = daffodilTerrainH(x, z) + 0.55 + rnd() * 3.4;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      phase[i] = rnd() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: windUniforms.uTime },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aPhase) * 0.95;
          p.y += sin(uTime * 0.72 + aPhase * 1.7) * 0.35;
          p.z += cos(uTime * 0.38 + aPhase * 1.3) * 0.75;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(24.0 / -mv.z, 2.0, 7.5);
          vAlpha = 0.25 + 0.45 * (0.5 + 0.5 * sin(uTime * 1.6 + aPhase * 2.3));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(1.0, 0.94, 0.68, glow * vAlpha * 0.55);
        }
      `,
    });
    group.add(new THREE.Points(geo, mat));
  }

  // 4 High-altitude Soaring Bird Silhouettes
  const soaringBirds: Array<{
    grp: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    y: number;
    speed: number;
    phase: number;
    scale: number;
    flapHz: number;
  }> = [];
  {
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x26323e, side: THREE.DoubleSide });
    const bodyGeo = new THREE.ConeGeometry(0.06, 0.52, 5);
    bodyGeo.rotateX(Math.PI * 0.5);
    const createWingGeo = (side: number) => {
      const g = new THREE.BufferGeometry();
      const verts = new Float32Array([
        0,
        0,
        0.1,
        side * 0.46,
        0.04,
        0.05,
        0,
        0,
        -0.1,
        side * 0.46,
        0.04,
        0.05,
        side * 0.92,
        -0.02,
        -0.08,
        side * 0.38,
        0.01,
        -0.1,
      ]);
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.computeVertexNormals();
      return g;
    };
    const wingGeoL = createWingGeo(-1);
    const wingGeoR = createWingGeo(1);
    const specs = [
      { cx: 14, cz: -18, rx: 24, rz: 16, y: 21.5, speed: 0.16, phase: 0.4, scale: 1.05, flapHz: 3.1 },
      { cx: 18, cz: -14, rx: 28, rz: 19, y: 24.8, speed: 0.14, phase: 1.9, scale: 0.96, flapHz: 2.85 },
      { cx: 6, cz: -24, rx: 21, rz: 14, y: 19.2, speed: 0.18, phase: 3.7, scale: 0.9, flapHz: 3.35 },
      { cx: 24, cz: -28, rx: 32, rz: 22, y: 27.2, speed: 0.125, phase: 5.1, scale: 1.12, flapHz: 2.65 },
    ];
    specs.forEach((sp) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, birdMat);
      const wingL = new THREE.Mesh(wingGeoL, birdMat);
      const wingR = new THREE.Mesh(wingGeoR, birdMat);
      grp.add(body, wingL, wingR);
      grp.scale.setScalar(sp.scale);
      group.add(grp);
      soaringBirds.push({ grp, wingL, wingR, ...sp });
    });
  }

  /* -----------------------------------------------------------------------
     10. Hidden Return Glimmer Rift Behind the Main Ancient English Oak
     ----------------------------------------------------------------------- */
  const returnRiftPos = new THREE.Vector3(
    RETURN_RIFT_X,
    daffodilTerrainH(RETURN_RIFT_X, RETURN_RIFT_Z),
    RETURN_RIFT_Z
  );
  const returnRift = buildReturnRiftBehindOak(radialGlowTex, rippleRingTex, returnRiftPos);
  group.add(returnRift.group);

  /* -----------------------------------------------------------------------
     11. Dual Time-of-Day Moods (晴春朗日 / 云影黄昏) + Underwater Atmosphere
     ----------------------------------------------------------------------- */
  const MOOD_SUNNY = {
    sunDir: SUN_DIR.clone(),
    sunCol: new THREE.Color(0xfff2d6),
    sunInt: 2.02,
    hemiSky: new THREE.Color(0xbbe0fa),
    hemiGnd: new THREE.Color(0x8ea862),
    hemiInt: 1.38,
    fillCol: new THREE.Color(0xd6ebff),
    fillInt: 0.62,
    ambCol: new THREE.Color(0xdce8f0),
    ambInt: 0.24,
    fogCol: new THREE.Color(0xcde0ec),
    fogDensity: 0.0046,
    skyTop: new THREE.Color(0x4682be),
    skyMid: new THREE.Color(0x88b9dc),
    skyHor: new THREE.Color(0xd2e4ee),
    skyWarmHor: new THREE.Color(0xf4ead4),
    skyGnd: new THREE.Color(0xb8cbd4),
    waterSkyTop: new THREE.Color(0x4a86c2),
    waterSkyHor: new THREE.Color(0xd6e6f0),
    waterShallow: new THREE.Color(0x5ea2a8),
    waterDeep: new THREE.Color(0x245878),
    cloudShadow: new THREE.Color(0.75, 0.84, 0.92),
    cloudBright: new THREE.Color(1.0, 0.99, 0.96),
    exposure: 1.04,
    bloomStr: 0.22,
    envInt: 0.58,
  };

  const MOOD_DUSK = {
    sunDir: V3(0.62, 0.21, -0.75).normalize(),
    sunCol: new THREE.Color(0xffb46e),
    sunInt: 1.88,
    hemiSky: new THREE.Color(0x9c88b8),
    hemiGnd: new THREE.Color(0x7c6844),
    hemiInt: 1.14,
    fillCol: new THREE.Color(0xc4a8d8),
    fillInt: 0.56,
    ambCol: new THREE.Color(0xbca8be),
    ambInt: 0.28,
    fogCol: new THREE.Color(0xc8a4a6),
    fogDensity: 0.0052,
    skyTop: new THREE.Color(0x363a64),
    skyMid: new THREE.Color(0x7e6b8e),
    skyHor: new THREE.Color(0xd8a898),
    skyWarmHor: new THREE.Color(0xf7be7c),
    skyGnd: new THREE.Color(0x8c7678),
    waterSkyTop: new THREE.Color(0x444472),
    waterSkyHor: new THREE.Color(0xdca892),
    waterShallow: new THREE.Color(0x5a727e),
    waterDeep: new THREE.Color(0x22324c),
    cloudShadow: new THREE.Color(0x8e7998),
    cloudBright: new THREE.Color(0xfad2a4),
    exposure: 1.0,
    bloomStr: 0.26,
    envInt: 0.48,
  };

  let moodTarget: DaffodilBayMood = 0;
  let moodMix = 0;
  let underwaterMix = 0;

  const _tmpSun = V3();
  const _aboveFogCol = new THREE.Color(0xcde0ec);
  let _aboveFogDensity = 0.0046;
  const _aboveHemiSky = new THREE.Color(0xbbe0fa);
  const _aboveHemiGnd = new THREE.Color(0x8ea862);
  let _aboveHemiInt = 1.38;
  let _aboveExposure = 1.04;
  let _curBloomStr = 0.22;
  let _curEnvInt = 0.58;
  const _uwFogSunny = new THREE.Color(0x287b8c);
  const _uwFogDusk = new THREE.Color(0x1d4a5c);
  const _uwFogCur = new THREE.Color(0x287b8c);
  const _uwHemiSky = new THREE.Color(0x6fd8dc);
  const _uwHemiGnd = new THREE.Color(0x2a6668);
  const _curFogColor = new THREE.Color(0xcde0ec);
  let _curFogDensity = 0.0046;

  const recomputeInternalMood = (m: number) => {
    _tmpSun.lerpVectors(MOOD_SUNNY.sunDir, MOOD_DUSK.sunDir, m).normalize();
    skyUniforms.uSunDir.value.copy(_tmpSun);
    sunLight.position.copy(_tmpSun).multiplyScalar(68);
    sunLight.color.lerpColors(MOOD_SUNNY.sunCol, MOOD_DUSK.sunCol, m);
    sunLight.intensity = lerp(MOOD_SUNNY.sunInt, MOOD_DUSK.sunInt, m);
    updateGodRayAngle(_tmpSun);

    _aboveHemiSky.lerpColors(MOOD_SUNNY.hemiSky, MOOD_DUSK.hemiSky, m);
    _aboveHemiGnd.lerpColors(MOOD_SUNNY.hemiGnd, MOOD_DUSK.hemiGnd, m);
    _aboveHemiInt = lerp(MOOD_SUNNY.hemiInt, MOOD_DUSK.hemiInt, m);

    fillLight.color.lerpColors(MOOD_SUNNY.fillCol, MOOD_DUSK.fillCol, m);
    fillLight.intensity = lerp(MOOD_SUNNY.fillInt, MOOD_DUSK.fillInt, m);

    ambientLight.color.lerpColors(MOOD_SUNNY.ambCol, MOOD_DUSK.ambCol, m);
    ambientLight.intensity = lerp(MOOD_SUNNY.ambInt, MOOD_DUSK.ambInt, m);

    _aboveFogCol.lerpColors(MOOD_SUNNY.fogCol, MOOD_DUSK.fogCol, m);
    _aboveFogDensity = lerp(MOOD_SUNNY.fogDensity, MOOD_DUSK.fogDensity, m);

    skyUniforms.uTop.value.lerpColors(MOOD_SUNNY.skyTop, MOOD_DUSK.skyTop, m);
    skyUniforms.uMid.value.lerpColors(MOOD_SUNNY.skyMid, MOOD_DUSK.skyMid, m);
    skyUniforms.uHorizon.value.lerpColors(MOOD_SUNNY.skyHor, MOOD_DUSK.skyHor, m);
    skyUniforms.uWarmHorizon.value.lerpColors(MOOD_SUNNY.skyWarmHor, MOOD_DUSK.skyWarmHor, m);
    skyUniforms.uGround.value.lerpColors(MOOD_SUNNY.skyGnd, MOOD_DUSK.skyGnd, m);

    waterUniforms.uSkyTop.value.lerpColors(MOOD_SUNNY.waterSkyTop, MOOD_DUSK.waterSkyTop, m);
    waterUniforms.uSkyHorizon.value.lerpColors(MOOD_SUNNY.waterSkyHor, MOOD_DUSK.waterSkyHor, m);
    waterUniforms.uShallowColor.value.lerpColors(
      MOOD_SUNNY.waterShallow,
      MOOD_DUSK.waterShallow,
      m
    );
    waterUniforms.uDeepColor.value.lerpColors(MOOD_SUNNY.waterDeep, MOOD_DUSK.waterDeep, m);

    cloudUniforms.uShadowCol.value.lerpColors(MOOD_SUNNY.cloudShadow, MOOD_DUSK.cloudShadow, m);
    cloudUniforms.uBrightCol.value.lerpColors(MOOD_SUNNY.cloudBright, MOOD_DUSK.cloudBright, m);

    _aboveExposure = lerp(MOOD_SUNNY.exposure, MOOD_DUSK.exposure, m);
    _curBloomStr = lerp(MOOD_SUNNY.bloomStr, MOOD_DUSK.bloomStr, m);
    _curEnvInt = lerp(MOOD_SUNNY.envInt, MOOD_DUSK.envInt, m);
  };

  const recomputeUnderwaterMix = () => {
    _uwFogCur.lerpColors(_uwFogSunny, _uwFogDusk, moodMix);
    _curFogColor.lerpColors(_aboveFogCol, _uwFogCur, underwaterMix);
    _curFogDensity = lerp(_aboveFogDensity, 0.028, underwaterMix);
    waterUniforms.uFogColor.value.copy(_curFogColor);
    waterUniforms.uFogDensity.value = _curFogDensity;

    hemiLight.color.lerpColors(_aboveHemiSky, _uwHemiSky, underwaterMix * 0.72);
    hemiLight.groundColor.lerpColors(_aboveHemiGnd, _uwHemiGnd, underwaterMix * 0.65);
    hemiLight.intensity = lerp(_aboveHemiInt, _aboveHemiInt + 0.24, underwaterMix);

    uwUniforms.uUnderwaterMix.value = underwaterMix;
    uwUniforms.uMoodMix.value = moodMix;
  };

  recomputeInternalMood(0);
  recomputeUnderwaterMix();

  const syncSceneAtmosphere = (
    scene: THREE.Scene,
    activeRenderer: THREE.WebGLRenderer,
    bloomPass: UnrealBloomPass | null
  ) => {
    if (!(scene.fog instanceof THREE.FogExp2)) {
      scene.fog = new THREE.FogExp2(_curFogColor.getHex(), _curFogDensity);
    } else {
      scene.fog.color.copy(_curFogColor);
      scene.fog.density = _curFogDensity;
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_curFogColor);
    } else {
      scene.background = _curFogColor.clone();
    }
    scene.environment = envTexture;
    scene.environmentIntensity = _curEnvInt;
    activeRenderer.toneMappingExposure = lerp(_aboveExposure, _aboveExposure + 0.08, underwaterMix);
    if (bloomPass) {
      bloomPass.strength = _curBloomStr;
      bloomPass.radius = 0.38;
      bloomPass.threshold = 0.86;
    }
  };

  const setMood = (mood: DaffodilBayMood, instant = false) => {
    moodTarget = mood ? 1 : 0;
    if (instant) {
      moodMix = moodTarget;
      recomputeInternalMood(moodMix);
      recomputeUnderwaterMix();
    }
  };

  /* -----------------------------------------------------------------------
     12. Land Movement Clamping (Prevents Deep Water & Tree/Rock Obstacles)
     ----------------------------------------------------------------------- */
  const clampLandPosition = (
    rawX: number,
    rawZ: number,
    playerRadius = 0.36
  ): { x: number; z: number; y: number } => {
    let z = clamp(rawZ, -38.5, 27.5);
    const sx0 = daffodilShoreX(z);
    // Keep within upper meadow pasture & prevent entering deep water (allow ankle-shallow wet shoreline)
    let x = clamp(rawX, sx0 - 25.5, sx0 + 0.32);

    // 2-pass smooth circle push-out against all oak/birch trunks & boulders
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        const minD = obs.r + playerRadius;
        const dx = x - obs.x;
        const dz = z - obs.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          if (d > 1e-4) {
            x = obs.x + (dx / d) * minD;
            z = obs.z + (dz / d) * minD;
          } else {
            x = obs.x + minD;
          }
        }
      }
      z = clamp(z, -38.5, 27.5);
      const sx = daffodilShoreX(z);
      x = clamp(x, sx - 25.5, sx + 0.32);
    }

    // Extra safety: if local FBM dip drops below -0.18m, pull slightly landward
    let y = daffodilTerrainH(x, z);
    if (y < -0.18) {
      x = Math.min(x, daffodilShoreX(z) - 0.15);
      y = daffodilTerrainH(x, z);
    }
    return { x, z, y };
  };

  const clampUnderwaterTarget = (rawX: number, rawY: number, rawZ: number): THREE.Vector3 => {
    const z = clamp(rawZ, -17.0, 15.5);
    const sx = daffodilShoreX(z);
    const x = clamp(rawX, sx + 1.85, sx + 16.5);
    const bedY = daffodilTerrainH(x, z);
    const minY = Math.min(DAFFODIL_WATER_Y - 0.48, bedY + 0.55);
    const maxY = DAFFODIL_WATER_Y - 0.45;
    return new THREE.Vector3(x, clamp(rawY, minY, maxY), z);
  };

  /* -----------------------------------------------------------------------
     13. Per-Frame Animation Update
     ----------------------------------------------------------------------- */
  const update: DaffodilBayRealm['update'] = ({
    timeSec,
    dt,
    playerPos,
    cameraPos,
    scene,
    renderer: activeRenderer,
    bloomPass,
  }) => {
    windUniforms.uTime.value = timeSec;
    skyUniforms.uTime.value = timeSec;
    uwUniforms.uTime.value = timeSec;

    // 1. Swimming lake fish shoals (figure-8 & circular trajectories)
    for (let i = 0; i < lakeFish.length; i++) {
      const f = lakeFish[i];
      const ang = timeSec * f.speed + f.phase;
      let fx: number;
      let fz: number;
      let vx: number;
      let vz: number;
      if (f.fig8) {
        fx = f.cx + Math.sin(ang) * f.rx;
        fz = f.cz + Math.sin(ang * 2.0) * f.rz * 0.52;
        vx = Math.cos(ang) * f.rx * f.speed;
        vz = Math.cos(ang * 2.0) * f.rz * 1.04 * f.speed;
      } else {
        fx = f.cx + Math.cos(ang) * f.rx;
        fz = f.cz + Math.sin(ang) * f.rz;
        vx = -Math.sin(ang) * f.rx * f.speed;
        vz = Math.cos(ang) * f.rz * f.speed;
      }
      const bedY = daffodilTerrainH(fx, fz);
      const minY = bedY + 0.52;
      const maxY = DAFFODIL_WATER_Y - 0.48;
      const rawY = f.depthPref + Math.sin(timeSec * f.bobFreq + f.phase * 1.7) * f.bobAmp;
      const fy = minY < maxY ? clamp(rawY, minY, maxY) : (bedY + DAFFODIL_WATER_Y) * 0.5;
      const vy = Math.cos(timeSec * f.bobFreq + f.phase * 1.7) * f.bobAmp * f.bobFreq;
      f.mesh.position.set(fx, fy, fz);
      const hSpeed = Math.hypot(vx, vz) + 1e-4;
      f.mesh.rotation.y = Math.atan2(vx, vz);
      f.mesh.rotation.x = clamp((-vy / hSpeed) * 0.45, -0.22, 0.22);
      f.mesh.rotation.z = clamp(Math.sin(ang) * 0.14, -0.18, 0.18);
    }

    // 2. Drifting 3D clouds
    for (let i = 0; i < driftingClouds.length; i++) {
      const cl = driftingClouds[i];
      cl.grp.position.x += cl.speed * dt;
      cl.grp.position.y = cl.baseY + Math.sin(timeSec * 0.25 + cl.phase) * 0.45;
      if (cl.grp.position.x > 185) cl.grp.position.x = -165;
    }

    // 3. Soaring birds sinusoidal wingbeats
    for (let i = 0; i < soaringBirds.length; i++) {
      const b = soaringBirds[i];
      const ang = timeSec * b.speed + b.phase;
      const x = b.cx + Math.cos(ang) * b.rx;
      const z = b.cz + Math.sin(ang) * b.rz;
      const y = b.y + Math.sin(ang * 2.0) * 1.15;
      const vx = -Math.sin(ang) * b.rx * b.speed;
      const vz = Math.cos(ang) * b.rz * b.speed;
      b.grp.position.set(x, y, z);
      b.grp.rotation.y = Math.atan2(vx, vz);
      b.grp.rotation.z = 0.22;
      const flap = Math.sin(timeSec * b.flapHz * Math.PI * 2 + b.phase * 3.0) * 0.42;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }

    // 4. Smooth time-of-day mood & camera underwater atmosphere interpolation
    let needSync = false;
    if (Math.abs(moodMix - moodTarget) > 0.0005) {
      moodMix += (moodTarget - moodMix) * Math.min(1, dt * 2.4);
      recomputeInternalMood(moodMix);
      needSync = true;
    }
    const targetUw = sstep(0.06, -0.14, cameraPos.y);
    if (Math.abs(underwaterMix - targetUw) > 0.0005 || needSync) {
      underwaterMix += (targetUw - underwaterMix) * Math.min(1, dt * 7.5);
      recomputeUnderwaterMix();
      needSync = true;
    }
    if (needSync) {
      syncSceneAtmosphere(scene, activeRenderer, bloomPass);
    }

    // 5. Behind-the-oak return glimmer fissure proximity reveal
    const rr = returnRift;
    const returnDist = Math.hypot(playerPos.x - rr.position.x, playerPos.z - rr.position.z);
    const targetReveal =
      returnDist < 6.8 ? THREE.MathUtils.clamp((6.8 - returnDist) / 3.6, 0, 1) : 0;
    rr.revealAmount += (targetReveal - rr.revealAmount) * (1 - Math.exp(-3.4 * dt));
    const rv = rr.revealAmount;

    rr.dewRingMesh.scale.setScalar(0.92 + Math.sin(timeSec * 1.4) * 0.06 + rv * 0.18);
    (rr.dewRingMesh.material as THREE.MeshBasicMaterial).opacity = 0.15 + rv * 0.34;

    for (const ff of rr.fireflies) {
      const breath = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * (1.5 + ff.speed) + ff.phase));
      ff.sprite.position.set(
        ff.base.x + Math.sin(timeSec * ff.speed + ff.phase) * 0.28,
        ff.base.y + Math.sin(timeSec * ff.speed * 1.3 + ff.phase) * 0.18 + rv * 0.22,
        ff.base.z + Math.cos(timeSec * ff.speed * 0.9 + ff.phase) * 0.26
      );
      (ff.sprite.material as THREE.SpriteMaterial).opacity = (0.28 + rv * 0.45) * breath;
      const sc = ff.baseScale * (0.85 + breath * 0.38);
      ff.sprite.scale.set(sc, sc, 1);
    }

    rr.archGroup.visible = rv > 0.015;
    if (rr.archGroup.visible) {
      rr.archGroup.scale.set(0.88 + rv * 0.12, 0.75 + rv * 0.25, 1);
      rr.archOuterMat.opacity = rv * 0.58;
      rr.archInnerMat.opacity = rv * 0.76;
      rr.veilMat.uniforms.uTime.value = timeSec;
      rr.veilMat.uniforms.uReveal.value = rv;
      rr.dustMat.opacity = rv * 0.82;

      const dAttr = rr.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      const dArr = dAttr.array as Float32Array;
      const dCount = dArr.length / 3;
      for (let i = 0; i < dCount; i++) {
        let y = dArr[i * 3 + 1] + (0.35 + (i % 3) * 0.14) * dt;
        if (y > 2.05) y = 0.05;
        dArr[i * 3] = rr.dustBase[i * 3] + Math.sin(timeSec * 1.2 + i) * 0.09;
        dArr[i * 3 + 1] = y;
        dArr[i * 3 + 2] = rr.dustBase[i * 3 + 2] + Math.cos(timeSec * 1.1 + i) * 0.08;
      }
      dAttr.needsUpdate = true;
    }

    return {
      returnRiftDist: returnDist,
      returnRiftReveal: rv,
      underwaterMix,
    };
  };

  const spawnX = -4.8;
  const spawnZ = 11.5;

  return {
    group,
    envTexture,
    obstacles,
    boulders,
    spawnPos: new THREE.Vector3(spawnX, daffodilTerrainH(spawnX, spawnZ), spawnZ),
    underwaterDefaultCamPos: new THREE.Vector3(9.2, -1.62, 7.0),
    underwaterDefaultTarget: new THREE.Vector3(2.2, -0.78, -2.0),
    returnRift,
    windTimeUniform: windUniforms.uTime,
    sunDirUniform: skyUniforms.uSunDir,
    moodMixUniform: uwUniforms.uMoodMix,
    waterY: DAFFODIL_WATER_Y,
    shoreX: daffodilShoreX,
    landDist: daffodilLandDist,
    terrainH: daffodilTerrainH,
    terrainNormal: daffodilTerrainNormal,
    clampLandPosition,
    clampUnderwaterTarget,
    setMood,
    getMoodTarget: () => moodTarget,
    getMoodMix: () => moodMix,
    syncSceneAtmosphere,
    update,
  };
}
