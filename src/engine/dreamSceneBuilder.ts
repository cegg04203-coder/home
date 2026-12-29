import * as THREE from 'three';
import type { CharacterId } from '../types';

export interface DreamPlatform {
  x: number;
  z: number;
  radius: number;
  topY: number;
}

export interface DreamTextureBank {
  waterRippleTex: THREE.Texture;
  cloudVeilTex: THREE.Texture;
  radialGlowTex: THREE.CanvasTexture;
  rippleRingTex: THREE.CanvasTexture;
  dispose: () => void;
}

export interface JellyfishEntity {
  index: number;
  group: THREE.Group;
  bellMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  frillMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  tentacles: Array<{
    line: THREE.Line;
    positions: Float32Array;
    angle: number;
    radiusOffset: number;
    length: number;
    phaseOffset: number;
  }>;
  baseX: number;
  baseY: number;
  baseZ: number;
  orbitRadius: number;
  orbitSpeed: number;
  bobAmp: number;
  pulseSpeed: number;
  phase: number;
  baseScale: number;
  glowHex: number;
  bounceAge: number;
  bounceActive: boolean;
  lastTriggeredAt: number;
  pushOffset: THREE.Vector3;
  pushVel: THREE.Vector3;
}

export interface DreamMemoryFragment {
  id: string;
  zh: string;
  idText: string;
  tagZh: string;
  tagId: string;
}

export const DREAM_MEMORY_FRAGMENTS: DreamMemoryFragment[] = [
  {
    id: 'frag-1',
    tagZh: '晚风微记 · Ⅰ',
    tagId: 'Catatan Angin Senja · I',
    zh: '湖面记得每一阵温柔吹过的晚风，也记得你轻轻落下的脚步。',
    idText: 'Permukaan danau mengingat setiap hembusan angin senja yang lembut, juga langkah pelanmu.',
  },
  {
    id: 'frag-2',
    tagZh: '星光慢步 · Ⅱ',
    tagId: 'Langkah Bintang · II',
    zh: '在梦里，慢慢走也不会错过星光；云朵会替你接住所有匆忙。',
    idText: 'Di dalam mimpi, berjalan pelan pun takkan melewatkan cahaya bintang; awan menampung segala tergesa.',
  },
  {
    id: 'frag-3',
    tagZh: '水母心事 · Ⅲ',
    tagId: 'Rahasia Ubur-ubur · III',
    zh: '玻璃水母把今天的小小疲惫，都折成了轻轻飘起的透明泡泡。',
    idText: 'Ubur-ubur kaca melipat rasa lelah hari ini menjadi gelembung bening yang melayang tenang.',
  },
  {
    id: 'frag-4',
    tagZh: '同频月色 · Ⅳ',
    tagId: 'Cahaya Bulan yang Sama · IV',
    zh: '听见风铃响起的时候，说明有人也在同一片暮紫月色下微笑。',
    idText: 'Saat lonceng angin berbunyi, artinya seseorang juga tersenyum di bawah bulan ungu yang sama.',
  },
  {
    id: 'frag-5',
    tagZh: '雾端微光 · Ⅴ',
    tagId: 'Cahaya di Ujung Kabut · V',
    zh: '星屑落进湖心，在西北雾气深处，悄悄藏着通往另一场梦的风声。',
    idText: 'Debu bintang jatuh ke danau; di balik kabut barat laut, tersimpan hembusan angin menuju mimpi lain.',
  },
];

export interface DriftBottleEntity {
  index: number;
  fragment: DreamMemoryFragment;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  glowSprite: THREE.Sprite;
  haloMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  homeX: number;
  homeZ: number;
  posX: number;
  posZ: number;
  velX: number;
  velZ: number;
  phase: number;
  collected: boolean;
  collectFade: number;
}

export interface HiddenRiftGuideMote {
  sprite: THREE.Sprite;
  progress: number;
  speed: number;
  lateralAmp: number;
  lateralOffset: number;
  baseY: number;
  phase: number;
  baseScale: number;
}

export interface HiddenRiftEntity {
  group: THREE.Group;
  position: THREE.Vector3;
  quietRippleMesh: THREE.Mesh;
  oddJellyGroup: THREE.Group;
  oddJellyBell: THREE.Mesh;
  guideFireflies: HiddenRiftGuideMote[];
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

export interface SpiritPalette {
  id: 'cyan' | 'rose' | 'gold';
  coreHex: number;
  emissiveHex: number;
  haloHex: number;
  auraCss: string;
  trailHex: number;
  rippleHex: number;
}

export const SPIRIT_PALETTES: Record<'cyan' | 'rose' | 'gold', SpiritPalette> = {
  cyan: {
    id: 'cyan',
    coreHex: 0xbef6ff,
    emissiveHex: 0x5fd9ff,
    haloHex: 0x9beeff,
    auraCss: 'rgba(130, 232, 255, 0.92)',
    trailHex: 0x7ce8ff,
    rippleHex: 0x8ef0ff,
  },
  rose: {
    id: 'rose',
    coreHex: 0xffd8f2,
    emissiveHex: 0xff8ad8,
    haloHex: 0xffc4eb,
    auraCss: 'rgba(255, 166, 226, 0.92)',
    trailHex: 0xffa6e2,
    rippleHex: 0xffb8ea,
  },
  gold: {
    id: 'gold',
    coreHex: 0xfff0c8,
    emissiveHex: 0xffc978,
    haloHex: 0xffe3a2,
    auraCss: 'rgba(255, 222, 152, 0.92)',
    trailHex: 0xffd992,
    rippleHex: 0xffe4a8,
  },
};

export function pickDistinctSpiritPalettes(
  localOutfit: CharacterId,
  remoteOutfit?: CharacterId | null
): { local: SpiritPalette; remote: SpiritPalette } {
  const local = localOutfit === 'lin' ? SPIRIT_PALETTES.rose : SPIRIT_PALETTES.cyan;
  if (!remoteOutfit) {
    return { local, remote: local.id === 'cyan' ? SPIRIT_PALETTES.rose : SPIRIT_PALETTES.cyan };
  }
  let remote = remoteOutfit === 'lin' ? SPIRIT_PALETTES.rose : SPIRIT_PALETTES.cyan;
  if (remote.id === local.id) {
    remote = SPIRIT_PALETTES.gold;
  }
  return { local, remote };
}

/**
 * Smooth procedural fallback textures + optional async Nano Banana texture upgrade.
 * Never uses nearest-neighbor pixel filtering — strictly linear smooth interpolation.
 */
export function createDreamTextureBank(
  onUpgrade?: (kind: 'water' | 'cloud', tex: THREE.Texture) => void
): DreamTextureBank {
  const disposables: THREE.Texture[] = [];

  // 1. Procedural smooth sinusoidal caustic/ripple water fallback (256x256 seamless)
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256;
  waterCanvas.height = 256;
  const wCtx = waterCanvas.getContext('2d')!;
  const wImg = wCtx.createImageData(256, 256);
  const TAU = Math.PI * 2;
  for (let y = 0; y < 256; y++) {
    const ny = y / 256;
    for (let x = 0; x < 256; x++) {
      const nx = x / 256;
      const w1 = Math.sin(nx * TAU * 3 + Math.cos(ny * TAU * 2) * 1.4);
      const w2 = Math.cos(ny * TAU * 4 - Math.sin(nx * TAU * 3) * 1.2);
      const w3 = Math.sin((nx + ny) * TAU * 5) * 0.5;
      const v = Math.max(0, Math.min(1, 0.5 + (w1 * 0.22 + w2 * 0.2 + w3 * 0.14)));
      const shimmer = Math.pow(v, 1.8);
      const idx = (y * 256 + x) * 4;
      wImg.data[idx] = Math.round(180 + shimmer * 72);
      wImg.data[idx + 1] = Math.round(212 + shimmer * 42);
      wImg.data[idx + 2] = Math.round(245 + shimmer * 10);
      wImg.data[idx + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  const waterFallback = new THREE.CanvasTexture(waterCanvas);
  waterFallback.wrapS = THREE.RepeatWrapping;
  waterFallback.wrapT = THREE.RepeatWrapping;
  waterFallback.minFilter = THREE.LinearMipmapLinearFilter;
  waterFallback.magFilter = THREE.LinearFilter;
  waterFallback.colorSpace = THREE.SRGBColorSpace;
  disposables.push(waterFallback);

  // 2. Procedural smooth pastel twilight cloud-veil fallback (256x256 seamless)
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 256;
  cloudCanvas.height = 256;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    const ny = y / 256;
    for (let x = 0; x < 256; x++) {
      const nx = x / 256;
      const n1 = Math.sin(nx * TAU * 2) * Math.cos(ny * TAU * 2);
      const n2 = Math.sin((nx * 3 - ny * 2) * TAU) * 0.5;
      const n3 = Math.cos((nx * 5 + ny * 4) * TAU) * 0.25;
      const f = Math.max(0, Math.min(1, 0.52 + n1 * 0.26 + n2 * 0.16 + n3 * 0.1));
      const idx = (y * 256 + x) * 4;
      cImg.data[idx] = Math.round(220 + f * 35);
      cImg.data[idx + 1] = Math.round(188 + f * 52);
      cImg.data[idx + 2] = Math.round(238 + f * 17);
      cImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  const cloudFallback = new THREE.CanvasTexture(cloudCanvas);
  cloudFallback.wrapS = THREE.RepeatWrapping;
  cloudFallback.wrapT = THREE.RepeatWrapping;
  cloudFallback.minFilter = THREE.LinearMipmapLinearFilter;
  cloudFallback.magFilter = THREE.LinearFilter;
  cloudFallback.colorSpace = THREE.SRGBColorSpace;
  disposables.push(cloudFallback);

  // 3. Soft radial bokeh glow sprite texture
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const gCtx = glowCanvas.getContext('2d')!;
  const gGrad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.65)');
  gGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.18)');
  gGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 128, 128);
  const radialGlowTex = new THREE.CanvasTexture(glowCanvas);
  disposables.push(radialGlowTex);

  // 4. Double concentric glowing water ripple ring texture
  const ripCanvas = document.createElement('canvas');
  ripCanvas.width = 128;
  ripCanvas.height = 128;
  const rCtx = ripCanvas.getContext('2d')!;
  const rGrad = rCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  rGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  rGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.22)');
  rGrad.addColorStop(0.52, 'rgba(255, 255, 255, 0.02)');
  rGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.08)');
  rGrad.addColorStop(0.88, 'rgba(255, 255, 255, 0.92)');
  rGrad.addColorStop(0.95, 'rgba(255, 255, 255, 0.35)');
  rGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, 128, 128);
  const rippleRingTex = new THREE.CanvasTexture(ripCanvas);
  disposables.push(rippleRingTex);

  const bank: DreamTextureBank = {
    waterRippleTex: waterFallback,
    cloudVeilTex: cloudFallback,
    radialGlowTex,
    rippleRingTex,
    dispose: () => {
      disposables.forEach((t) => t.dispose());
    },
  };

  // Async upgrade to Nano Banana micro-textures if available over HTTP(S)
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    const loader = new THREE.TextureLoader();
    loader.load(
      './assets/dreamcore/water_ripple.jpg',
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(tex);
        bank.waterRippleTex = tex;
        onUpgrade?.('water', tex);
      },
      undefined,
      () => {}
    );
    loader.load(
      './assets/dreamcore/cloud_veil.jpg',
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(tex);
        bank.cloudVeilTex = tex;
        onUpgrade?.('cloud', tex);
      },
      undefined,
      () => {}
    );
  }

  return bank;
}

/**
 * Pastel Pink-Purple-IceBlue Dreamcore Twilight Sky Dome (GLSL Shader)
 */
export function createDreamSkyDome(cloudVeilTex: THREE.Texture): {
  mesh: THREE.Mesh;
  uniforms: { uTime: { value: number }; uCloudTex: { value: THREE.Texture } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uCloudTex: { value: cloudVeilTex },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uCloudTex;
      varying vec3 vWorldDir;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, -0.2, 1.0);

        // Layered Dusk Violet -> Deep Indigo twilight gradient (rich contrast, zero white-out glare)
        vec3 cHorizon = vec3(0.35, 0.25, 0.50); // misty dusk mauve-violet horizon
        vec3 cLowPink = vec3(0.44, 0.24, 0.49); // muted twilight plum-rose band
        vec3 cMidLav  = vec3(0.19, 0.16, 0.39); // deep twilight amethyst
        vec3 cZenith  = vec3(0.07, 0.08, 0.22); // tranquil deep indigo zenith

        vec3 sky = mix(cHorizon, cLowPink, smoothstep(-0.04, 0.14, h));
        sky = mix(sky, cMidLav, smoothstep(0.13, 0.44, h));
        sky = mix(sky, cZenith, smoothstep(0.40, 0.90, h));

        // Restrained warm dusk twilight glow near the horizon (never overexposed)
        vec3 sunDir = normalize(vec3(0.38, 0.14, -0.91));
        float sunAmt = max(0.0, dot(d, sunDir));
        sky += vec3(0.92, 0.62, 0.72) * pow(sunAmt, 8.0) * 0.22;
        sky += vec3(1.0, 0.88, 0.78) * smoothstep(0.993, 0.9992, sunAmt) * 0.28;

        // Subtle cloud-veil mist scrolling across mid-sky (toned down for atmospheric depth)
        vec2 veilUv = vec2(atan(d.z, d.x) * 0.3183 + uTime * 0.004, h * 1.35 - uTime * 0.002);
        vec3 veil = texture2D(uCloudTex, veilUv).rgb;
        float veilMask = smoothstep(0.0, 0.24, h) * (1.0 - smoothstep(0.52, 0.92, h));
        sky = mix(sky, sky * 0.86 + veil * 0.18, veilMask * 0.22);

        // Crisp twinkling stars against the deep indigo sky
        if (h > 0.12) {
          vec2 starGrid = floor(vec2(atan(d.z, d.x) * 95.0, asin(clamp(h, 0.0, 0.999)) * 95.0));
          float rnd = hash21(starGrid);
          if (rnd > 0.982) {
            float twinkle = 0.50 + 0.50 * sin(uTime * (2.0 + rnd * 4.2) + rnd * 40.0);
            float starAlpha = smoothstep(0.14, 0.48, h) * twinkle;
            sky += vec3(0.92, 0.94, 1.0) * starAlpha * 0.72;
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(155, 48, 32), mat);
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/**
 * High-reflection semi-transparent Mirror Shallow Lake Floor + Luminous Pearl Seabed
 */
export function createMirrorLakeFloor(waterTex: THREE.Texture): {
  group: THREE.Group;
  uniforms: {
    uTime: { value: number };
    uWaterTex: { value: THREE.Texture };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
  };
} {
  const group = new THREE.Group();

  // Deep indigo seabed underneath crystal mirror water for high-contrast reflections
  const bedGeo = new THREE.PlaneGeometry(250, 250, 1, 1);
  bedGeo.rotateX(-Math.PI / 2);
  const bedMat = new THREE.MeshStandardMaterial({
    color: 0x1a1736,
    emissive: 0x221a48,
    emissiveIntensity: 0.18,
    roughness: 0.72,
    metalness: 0.06,
  });
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.position.y = -0.32;
  group.add(bedMesh);

  // Mirror shallow water shader plane at y = 0
  const uniforms = {
    uTime: { value: 0 },
    uWaterTex: { value: waterTex },
    uFogColor: { value: new THREE.Color(0x2b2049) },
    uFogDensity: { value: 0.0082 },
  };

  const waterGeo = new THREE.PlaneGeometry(250, 250, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uWaterTex;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 viewVec = cameraPosition - vWorldPos;
        float dist = length(viewVec);
        vec3 V = normalize(viewVec);

        // Dual-scrolling Nano Banana / procedural water ripple micro-texture
        vec2 uv1 = vWorldPos.xz * 0.095 + vec2(uTime * 0.016, uTime * 0.011);
        vec2 uv2 = vWorldPos.xz * 0.072 - vec2(uTime * 0.012, -uTime * 0.015);
        vec3 t1 = texture2D(uWaterTex, uv1).rgb;
        vec3 t2 = texture2D(uWaterTex, uv2).rgb;
        vec3 rippleMix = (t1 + t2) * 0.5;

        // Perturb surface normal gently for silky mirror reflection
        vec2 rippleOffset = (rippleMix.rg - 0.72) * 0.09;
        vec3 N = normalize(vec3(rippleOffset.x, 1.0, rippleOffset.y));

        // Reflect view ray into the dusk violet -> deep indigo sky gradient (crisp mirror contrast!)
        vec3 R = reflect(-V, N);
        float rh = clamp(R.y, 0.0, 1.0);
        vec3 cHorizon = vec3(0.36, 0.25, 0.50);
        vec3 cPink    = vec3(0.42, 0.24, 0.49);
        vec3 cViolet  = vec3(0.11, 0.11, 0.30);
        vec3 reflCol  = mix(cHorizon, cPink, smoothstep(0.0, 0.22, rh));
        reflCol = mix(reflCol, cViolet, smoothstep(0.20, 0.68, rh));

        // Subtle moon/dusk shimmer path across the dark mirror water
        vec3 sunDir = normalize(vec3(0.38, 0.16, -0.91));
        float spec = pow(max(0.0, dot(R, sunDir)), 44.0);
        reflCol += vec3(0.95, 0.78, 0.88) * spec * 0.34;

        // Deep indigo-teal crystal shallow tint + fine caustic glints
        vec3 shallowTint = vec3(0.11, 0.14, 0.30) + rippleMix * 0.10;
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.15);
        vec3 waterCol = mix(shallowTint, reflCol, clamp(0.42 + fresnel * 0.56, 0.0, 0.96));

        // Delicate sparkle caustics without white-out
        float causticHighlight = smoothstep(0.86, 0.98, (t1.b + t2.r) * 0.5);
        waterCol += vec3(0.68, 0.84, 1.0) * causticHighlight * 0.11;

        // Restrained exponential dusk fog blending cleanly into violet-indigo horizon
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        vec3 finalCol = mix(waterCol, uFogColor, clamp(fogFactor * 0.88, 0.0, 0.94));
        float alpha = mix(0.84, 0.98, clamp(fresnel + fogFactor * 0.45, 0.0, 1.0));

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0;
  waterMesh.renderOrder = -1;
  group.add(waterMesh);

  return { group, uniforms };
}

/**
 * Builds smooth metaball-like floating Cloud/Pearl Islands (walkable via low-gravity jumps!)
 * and majestic giant drifting Cumulonimbus horizon clouds.
 */
export function buildCloudIslandsAndHorizon(): {
  islandsGroup: THREE.Group;
  horizonCloudsGroup: THREE.Group;
  platforms: DreamPlatform[];
} {
  const islandsGroup = new THREE.Group();
  const horizonCloudsGroup = new THREE.Group();
  const platforms: DreamPlatform[] = [];

  const cloudPuffMat = new THREE.MeshStandardMaterial({
    color: 0xc8bde6,
    emissive: 0x3b2c66,
    emissiveIntensity: 0.16,
    roughness: 0.62,
    metalness: 0.02,
  });

  const terraceGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8eaad8,
    emissive: 0x3a528a,
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
  });

  const rimRingMat = new THREE.MeshBasicMaterial({
    color: 0x9ce2ff,
    transparent: true,
    opacity: 0.46,
  });

  const puffSphereGeo = new THREE.SphereGeometry(1, 28, 22);

  const islandSpecs: Array<{ x: number; z: number; r: number; topY: number; seed: number }> = [
    // Central shallow sanctuary pearl sandbar pad right near spawn
    { x: 0, z: -4.8, r: 3.4, topY: 0.36, seed: 1.1 },
    // Gentle ascending spiral of floating cloud islands for low-gravity jumping fun!
    { x: 6.8, z: -3.2, r: 2.6, topY: 1.25, seed: 2.3 },
    { x: 10.6, z: 3.4, r: 2.5, topY: 2.35, seed: 3.7 },
    { x: 5.2, z: 9.2, r: 3.0, topY: 3.45, seed: 4.9 },
    { x: -6.6, z: -2.6, r: 2.7, topY: 1.35, seed: 5.4 },
    { x: -10.4, z: 4.5, r: 2.9, topY: 2.55, seed: 6.8 },
    { x: -3.2, z: -12.2, r: 3.2, topY: 1.85, seed: 8.1 },
  ];

  for (const spec of islandSpecs) {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);

    // Smooth glossy flat-rounded top terrace cylinder
    const capH = 0.28;
    const capGeo = new THREE.CylinderGeometry(spec.r * 0.92, spec.r * 0.98, capH, 36);
    const capMesh = new THREE.Mesh(capGeo, terraceGlassMat);
    capMesh.position.y = spec.topY - capH * 0.5;
    g.add(capMesh);

    // Luminous halo ring around island rim
    const torusGeo = new THREE.TorusGeometry(spec.r * 0.96, 0.045, 12, 48);
    torusGeo.rotateX(Math.PI / 2);
    const torus = new THREE.Mesh(torusGeo, rimRingMat);
    torus.position.y = spec.topY - 0.04;
    g.add(torus);

    // Clustered smooth sphere puffs forming a billowing cloud underside
    const puffCount = 9;
    for (let i = 0; i < puffCount; i++) {
      const ang = (i / puffCount) * Math.PI * 2 + spec.seed;
      const dist = spec.r * (0.42 + (i % 3) * 0.19);
      const pr = spec.r * (0.38 + ((i * 7) % 4) * 0.09);
      const puff = new THREE.Mesh(puffSphereGeo, cloudPuffMat);
      puff.scale.set(pr * 1.15, pr * 0.72, pr * 1.15);
      puff.position.set(
        Math.cos(ang) * dist,
        spec.topY - capH - pr * 0.22 - (i % 2) * 0.16,
        Math.sin(ang) * dist
      );
      g.add(puff);
    }
    // Central belly cloud sphere
    const belly = new THREE.Mesh(puffSphereGeo, cloudPuffMat);
    belly.scale.set(spec.r * 0.85, spec.r * 0.58, spec.r * 0.85);
    belly.position.set(0, spec.topY - capH - spec.r * 0.28, 0);
    g.add(belly);

    islandsGroup.add(g);
    platforms.push({
      x: spec.x,
      z: spec.z,
      radius: spec.r * 0.95,
      topY: spec.topY,
    });
  }

  // Giant majestic horizon Cumulonimbus cloud towers ringing the distant lake (muted dusk violet)
  const horizonCrownMat = new THREE.MeshStandardMaterial({
    color: 0x9882bf,
    emissive: 0x523676,
    emissiveIntensity: 0.18,
    roughness: 0.78,
    metalness: 0.0,
  });
  const horizonBaseMat = new THREE.MeshStandardMaterial({
    color: 0x564482,
    emissive: 0x2c2052,
    emissiveIntensity: 0.16,
    roughness: 0.84,
    metalness: 0.0,
  });

  const towerCount = 12;
  for (let t = 0; t < towerCount; t++) {
    const baseAngle = (t / towerCount) * Math.PI * 2 + 0.18;
    const dist = 54 + (t % 3) * 14;
    const cluster = new THREE.Group();
    cluster.position.set(Math.cos(baseAngle) * dist, -1.2, Math.sin(baseAngle) * dist);
    cluster.lookAt(0, 4, 0);

    const towerScale = 0.85 + (t % 4) * 0.22;
    // Wide lavender cloud base
    for (let b = -2; b <= 2; b++) {
      const puff = new THREE.Mesh(puffSphereGeo, horizonBaseMat);
      const r = (6.5 - Math.abs(b) * 0.9) * towerScale;
      puff.scale.set(r * 1.35, r * 0.82, r * 0.95);
      puff.position.set(b * 4.8 * towerScale, r * 0.45, (Math.abs(b) % 2) * 1.5);
      cluster.add(puff);
    }
    // Billowing rose-gold sun-kissed cumulonimbus crown domes
    const crownSpecs = [
      { x: 0, y: 8.5, r: 7.4 },
      { x: -5.2, y: 6.4, r: 5.8 },
      { x: 5.4, y: 6.8, r: 6.1 },
      { x: -2.2, y: 12.6, r: 5.4 },
      { x: 2.6, y: 11.4, r: 4.9 },
    ];
    for (const cs of crownSpecs) {
      const crown = new THREE.Mesh(puffSphereGeo, horizonCrownMat);
      const r = cs.r * towerScale;
      crown.scale.set(r, r * 0.96, r * 0.88);
      crown.position.set(cs.x * towerScale, cs.y * towerScale, -0.8);
      cluster.add(crown);
    }

    horizonCloudsGroup.add(cluster);
  }

  return { islandsGroup, horizonCloudsGroup, platforms };
}

/**
 * Builds a pod of 16 translucent bioluminescent 3D Glass Jellyfish with pulsing bells & swaying tentacles.
 */
export function buildGlassJellyfishPod(): {
  group: THREE.Group;
  jellyfish: JellyfishEntity[];
} {
  const group = new THREE.Group();
  const jellyfish: JellyfishEntity[] = [];

  // Smooth bell dome profile via LatheGeometry
  const bellPts: THREE.Vector2[] = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 top center -> 1 scalloped skirt lip
    const angle = t * Math.PI * 0.56;
    const r = Math.sin(angle) * (1.0 + 0.08 * Math.sin(t * Math.PI * 3));
    const y = Math.cos(angle) * 0.86;
    bellPts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const bellGeo = new THREE.LatheGeometry(bellPts, 32);
  const coreGeo = new THREE.SphereGeometry(0.34, 20, 16);
  const frillGeo = new THREE.TorusGeometry(0.56, 0.06, 10, 28);
  frillGeo.rotateX(Math.PI / 2);

  const palettes = [
    { bell: 0x9beeff, emissive: 0x45c8ff, core: 0xd8fbff, tentacle: 0x84e8ff }, // Ice Cyan-Blue
    { bell: 0xffb6e8, emissive: 0xff6ec7, core: 0xffe6f7, tentacle: 0xff9ee0 }, // Sakura Pink
    { bell: 0xffe6a6, emissive: 0xffbd59, core: 0xfff7dc, tentacle: 0xffda88 }, // Pale Starlight Gold
    { bell: 0xc9b4ff, emissive: 0x9678ff, core: 0xefe6ff, tentacle: 0xbba2ff }, // Periwinkle Violet
  ];

  const hitSphereGeo = new THREE.SphereGeometry(1.25, 12, 10);
  const hitSphereMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const count = 16;
  const TENTACLE_NODES = 12;

  for (let i = 0; i < count; i++) {
    const pal = palettes[i % palettes.length];
    const jGroup = new THREE.Group();

    const bellMat = new THREE.MeshPhysicalMaterial({
      color: pal.bell,
      emissive: pal.emissive,
      emissiveIntensity: 0.34,
      roughness: 0.1,
      metalness: 0.04,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bellMesh = new THREE.Mesh(bellGeo, bellMat);
    jGroup.add(bellMesh);

    const coreMat = new THREE.MeshBasicMaterial({
      color: pal.core,
      transparent: true,
      opacity: 0.82,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = 0.36;
    jGroup.add(coreMesh);

    const frillMat = new THREE.MeshBasicMaterial({
      color: pal.tentacle,
      transparent: true,
      opacity: 0.48,
    });
    const frillMesh = new THREE.Mesh(frillGeo, frillMat);
    frillMesh.position.y = 0.04;
    jGroup.add(frillMesh);

    // Forgiving invisible tap/click hit volume
    const hitMesh = new THREE.Mesh(hitSphereGeo, hitSphereMat);
    hitMesh.position.y = 0.25;
    hitMesh.userData = { interactType: 'jellyfish', index: i };
    jGroup.add(hitMesh);

    // Add soft local point light to a few hero jellyfish for gentle reflection on the indigo lake
    if (i < 4) {
      const pLight = new THREE.PointLight(pal.bell, 0.9, 13, 1.6);
      pLight.position.set(0, 0.2, 0);
      jGroup.add(pLight);
    }

    // 7 flowing translucent bioluminescent tentacles per jellyfish
    const tentacles: JellyfishEntity['tentacles'] = [];
    const tentacleMat = new THREE.LineBasicMaterial({
      color: pal.tentacle,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
    });

    const tCount = 7;
    for (let t = 0; t < tCount; t++) {
      const isCenterOral = t === 0;
      const ang = ((t - 1) / (tCount - 1)) * Math.PI * 2;
      const rOff = isCenterOral ? 0.0 : 0.52;
      const len = isCenterOral ? 2.25 : 1.75 + (t % 3) * 0.34;
      const positions = new Float32Array(TENTACLE_NODES * 3);
      for (let n = 0; n < TENTACLE_NODES; n++) {
        const frac = n / (TENTACLE_NODES - 1);
        positions[n * 3] = Math.cos(ang) * rOff;
        positions[n * 3 + 1] = 0.05 - frac * len;
        positions[n * 3 + 2] = Math.sin(ang) * rOff;
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const line = new THREE.Line(lineGeo, tentacleMat);
      jGroup.add(line);

      tentacles.push({
        line,
        positions,
        angle: ang,
        radiusOffset: rOff,
        length: len,
        phaseOffset: t * 0.85,
      });
    }

    // Keep first 6 jellyfish close & low enough to touch by walking/lightly jumping; rest float majestically higher
    const ringBand = i < 6 ? 6.2 + i * 2.0 : 15 + (i - 6) * 2.5;
    const theta = (i / count) * Math.PI * 2 + (i % 3) * 0.42;
    const baseX = Math.cos(theta) * ringBand;
    const baseZ = Math.sin(theta) * ringBand - 1.5;
    const baseY = i < 6 ? 1.45 + (i % 3) * 0.62 : 3.4 + (i % 5) * 1.9;
    const baseScale = i < 6 ? 0.78 + (i % 3) * 0.14 : 0.74 + ((i * 3) % 5) * 0.25;

    jGroup.position.set(baseX, baseY, baseZ);
    jGroup.scale.setScalar(baseScale);
    group.add(jGroup);

    jellyfish.push({
      index: i,
      group: jGroup,
      bellMesh,
      coreMesh,
      frillMesh,
      hitMesh,
      tentacles,
      baseX,
      baseY,
      baseZ,
      orbitRadius: i < 6 ? 0.95 + (i % 3) * 0.45 : 1.5 + (i % 4) * 0.8,
      orbitSpeed: 0.11 + (i % 3) * 0.045,
      bobAmp: i < 6 ? 0.26 + (i % 2) * 0.14 : 0.55 + (i % 3) * 0.26,
      pulseSpeed: 1.35 + (i % 4) * 0.22,
      phase: i * 1.17,
      baseScale,
      glowHex: pal.bell,
      bounceAge: 0,
      bounceActive: false,
      lastTriggeredAt: 0,
      pushOffset: new THREE.Vector3(),
      pushVel: new THREE.Vector3(),
    });
  }

  return { group, jellyfish };
}

/**
 * Triggers a squishy spring bounce on a glass jellyfish.
 */
export function triggerJellyfishBounce(jf: JellyfishEntity, nowMs: number): void {
  jf.bounceActive = true;
  jf.bounceAge = 0;
  jf.lastTriggeredAt = nowMs;
  jf.pushVel.y = Math.min(2.4, jf.pushVel.y + 1.45);
}

/**
 * Updates pulsing bells, squishy bounce animation, gentle ripple push physics, and flowing tentacles.
 */
export function updateGlassJellyfishPod(
  jellyfish: JellyfishEntity[],
  timeSec: number,
  dt = 0.016
): void {
  const TENTACLE_NODES = 12;
  const springK = 3.2;
  const damp = Math.exp(-3.4 * dt);

  for (const jf of jellyfish) {
    // Soft spring-back for gentle ripple push or upward bounce lift
    jf.pushVel.x -= jf.pushOffset.x * springK * dt;
    jf.pushVel.y -= jf.pushOffset.y * (springK * 1.3) * dt;
    jf.pushVel.z -= jf.pushOffset.z * springK * dt;
    jf.pushVel.multiplyScalar(damp);
    jf.pushOffset.addScaledVector(jf.pushVel, dt);

    let bounceRadial = 1;
    let bounceVert = 1;
    let bounceEmissiveBoost = 0;
    if (jf.bounceActive) {
      jf.bounceAge += dt;
      if (jf.bounceAge >= 1.15) {
        jf.bounceActive = false;
        jf.bounceAge = 0;
      } else {
        const decay = Math.exp(-jf.bounceAge * 4.2);
        const osc = Math.sin(jf.bounceAge * 21.0);
        bounceRadial = 1 + osc * 0.34 * decay;
        bounceVert = 1 - osc * 0.28 * decay;
        bounceEmissiveBoost = 0.55 * decay;
      }
    }

    const pPhase = timeSec * jf.pulseSpeed + jf.phase;
    const pulse = Math.sin(pPhase);
    // Rhythmic bell contraction + squishy Q-bounce
    const radialScale = (1.0 + pulse * 0.13) * bounceRadial;
    const verticalScale = (1.0 - pulse * 0.11) * bounceVert;
    jf.bellMesh.scale.set(radialScale, verticalScale, radialScale);
    jf.frillMesh.scale.set(radialScale * 0.96, 1, radialScale * 0.96);
    jf.coreMesh.scale.setScalar((0.92 + 0.14 * Math.sin(pPhase * 1.5)) * (1 + bounceEmissiveBoost * 0.45));
    (jf.bellMesh.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.34 + bounceEmissiveBoost;

    // Gentle orbital glide & vertical swim bob + ripple/bounce displacement
    const orbitAng = timeSec * jf.orbitSpeed + jf.phase;
    const swimThrust = Math.cos(pPhase) * 0.16;
    jf.group.position.set(
      jf.baseX + Math.cos(orbitAng) * jf.orbitRadius + jf.pushOffset.x,
      Math.max(0.85, jf.baseY + Math.sin(timeSec * 0.45 + jf.phase) * jf.bobAmp + swimThrust + jf.pushOffset.y),
      jf.baseZ + Math.sin(orbitAng) * jf.orbitRadius + jf.pushOffset.z
    );
    // Subtle graceful tilt into drift
    jf.group.rotation.z = Math.sin(orbitAng) * 0.11 - jf.pushVel.x * 0.08;
    jf.group.rotation.x = Math.cos(orbitAng * 0.8) * 0.09 + jf.pushVel.z * 0.08;

    // Travelling wave down each tentacle
    for (const tent of jf.tentacles) {
      const baseRx = Math.cos(tent.angle) * tent.radiusOffset * radialScale;
      const baseRz = Math.sin(tent.angle) * tent.radiusOffset * radialScale;
      const pos = tent.positions;
      for (let n = 0; n < TENTACLE_NODES; n++) {
        const frac = n / (TENTACLE_NODES - 1);
        const swayAmp = frac * frac * (0.42 + bounceEmissiveBoost * 0.35);
        const wave = pPhase * 1.35 - frac * 3.6 + tent.phaseOffset;
        pos[n * 3] = baseRx + Math.sin(wave) * swayAmp;
        pos[n * 3 + 1] = 0.04 - frac * tent.length * (0.94 + 0.08 * pulse);
        pos[n * 3 + 2] = baseRz + Math.cos(wave * 0.92 + 0.6) * swayAmp;
      }
      (tent.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

/**
 * Builds 5 softly glowing Drift Bottles / Starlight Origami Boats floating across the Mirror Lake.
 */
export function buildDriftBottles(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture
): {
  group: THREE.Group;
  bottles: DriftBottleEntity[];
} {
  const group = new THREE.Group();
  const bottles: DriftBottleEntity[] = [];

  // Scenic coordinates around the mirror lake (reachable by walking on water)
  const spots: Array<{ x: number; z: number; tint: number }> = [
    { x: 5.4, z: 3.6, tint: 0xffe4a8 },
    { x: -6.8, z: 5.2, tint: 0x9cf0ff },
    { x: 11.4, z: -6.2, tint: 0xffbfe8 },
    { x: -12.6, z: -6.8, tint: 0xc9bcff },
    { x: -3.6, z: 13.4, tint: 0xffe09c },
  ];

  // Glass bottle silhouette via LatheGeometry (sleek curved bottle)
  const bottlePts = [
    new THREE.Vector2(0.01, -0.24),
    new THREE.Vector2(0.16, -0.22),
    new THREE.Vector2(0.18, -0.02),
    new THREE.Vector2(0.14, 0.14),
    new THREE.Vector2(0.07, 0.24),
    new THREE.Vector2(0.075, 0.34),
    new THREE.Vector2(0.09, 0.36),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottlePts, 20);
  const corkGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.09, 12);
  const scrollGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10);
  const haloGeo = new THREE.PlaneGeometry(1.55, 1.55);
  haloGeo.rotateX(-Math.PI / 2);
  const hitGeo = new THREE.SphereGeometry(0.95, 10, 8);
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

  spots.forEach((spot, i) => {
    const fragment = DREAM_MEMORY_FRAGMENTS[i % DREAM_MEMORY_FRAGMENTS.length];
    const bGroup = new THREE.Group();
    bGroup.position.set(spot.x, 0.1, spot.z);

    // Tilted floating bottle container
    const tiltPivot = new THREE.Group();
    tiltPivot.rotation.z = 0.62;
    tiltPivot.rotation.y = i * 1.15;
    bGroup.add(tiltPivot);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8f4ff,
      emissive: spot.tint,
      emissiveIntensity: 0.32,
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: 0.62,
    });
    const bodyMesh = new THREE.Mesh(bottleGeo, glassMat);
    tiltPivot.add(bodyMesh);

    const scrollMat = new THREE.MeshBasicMaterial({
      color: spot.tint,
    });
    const scrollMesh = new THREE.Mesh(scrollGeo, scrollMat);
    scrollMesh.position.y = -0.03;
    tiltPivot.add(scrollMesh);

    const corkMat = new THREE.MeshStandardMaterial({
      color: 0xc99c72,
      roughness: 0.82,
    });
    const corkMesh = new THREE.Mesh(corkGeo, corkMat);
    corkMesh.position.y = 0.38;
    tiltPivot.add(corkMesh);

    // Subtle glowing starlight orb above bottle
    const glowMat = new THREE.SpriteMaterial({
      map: radialGlowTex,
      color: spot.tint,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.set(1.25, 1.25, 1);
    glowSprite.position.y = 0.24;
    bGroup.add(glowSprite);

    // Soft concentric water ring under the floating bottle
    const haloMat = new THREE.MeshBasicMaterial({
      map: rippleRingTex,
      color: spot.tint,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = -0.07;
    bGroup.add(haloMesh);

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.2;
    hitMesh.userData = { interactType: 'bottle', index: i };
    bGroup.add(hitMesh);

    group.add(bGroup);
    bottles.push({
      index: i,
      fragment,
      group: bGroup,
      bodyMesh,
      glowSprite,
      haloMesh,
      hitMesh,
      homeX: spot.x,
      homeZ: spot.z,
      posX: spot.x,
      posZ: spot.z,
      velX: 0,
      velZ: 0,
      phase: i * 1.45,
      collected: false,
      collectFade: 1,
    });
  });

  return { group, bottles };
}

export function updateDriftBottles(bottles: DriftBottleEntity[], timeSec: number, dt: number): void {
  const damp = Math.exp(-2.2 * dt);
  for (const b of bottles) {
    if (b.collected) {
      if (b.collectFade > 0) {
        b.collectFade = Math.max(0, b.collectFade - dt * 1.4);
        b.group.position.y += dt * 0.9;
        b.group.scale.setScalar(Math.max(0.01, b.collectFade));
        (b.glowSprite.material as THREE.SpriteMaterial).opacity = 0.52 * b.collectFade;
        (b.haloMesh.material as THREE.MeshBasicMaterial).opacity = 0.36 * b.collectFade;
        if (b.collectFade <= 0.001) {
          b.group.visible = false;
        }
      }
      continue;
    }

    // Gentle restoring drift toward home coordinate after ripple push
    b.velX += (b.homeX - b.posX) * 0.32 * dt;
    b.velZ += (b.homeZ - b.posZ) * 0.32 * dt;
    b.velX *= damp;
    b.velZ *= damp;
    b.posX += b.velX * dt;
    b.posZ += b.velZ * dt;

    const bob = Math.sin(timeSec * 1.85 + b.phase) * 0.065;
    b.group.position.set(b.posX, 0.1 + bob, b.posZ);
    b.group.rotation.y = timeSec * 0.25 + b.phase;
    b.group.rotation.x = Math.sin(timeSec * 1.3 + b.phase) * 0.08;

    const pulse = 0.92 + 0.14 * Math.sin(timeSec * 2.4 + b.phase);
    b.haloMesh.scale.setScalar(pulse);
    (b.glowSprite.material as THREE.SpriteMaterial).opacity = 0.4 + 0.14 * Math.sin(timeSec * 2.8 + b.phase);
  }
}

/**
 * Builds the tucked-away, understated Hidden Reflection Arch Rift in the misty NW corner of Mirror Lake.
 * At rest (revealAmount = 0): only a quiet dark-luminous water ripple & one tiny warm-amber odd jellyfish.
 * On proximity or bubble-ripple sweep: softly unveils a translucent reflection arch fissure + rising stardust.
 */
export function buildHiddenMirrorRift(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture,
  position = new THREE.Vector3(-23.5, 0, -20.5)
): HiddenRiftEntity {
  const group = new THREE.Group();
  group.position.copy(position);
  // Face gently toward the center of the lake
  group.lookAt(0, 0, 0);

  // 1. Always-present understated quiet dark-luminous ripple patch (blends naturally into the indigo lake)
  const quietGeo = new THREE.PlaneGeometry(3.2, 3.2);
  quietGeo.rotateX(-Math.PI / 2);
  const quietMat = new THREE.MeshBasicMaterial({
    map: rippleRingTex,
    color: 0x6a64b8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const quietRippleMesh = new THREE.Mesh(quietGeo, quietMat);
  quietRippleMesh.position.y = 0.025;
  group.add(quietRippleMesh);

  // 2. Always-present tiny odd-colored amber-firefly jellyfish drifting peacefully above the spot
  const oddJellyGroup = new THREE.Group();
  oddJellyGroup.position.set(0.35, 1.35, 0.2);
  const jPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = t * Math.PI * 0.56;
    jPts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * 0.34), Math.cos(a) * 0.28));
  }
  const oddBellMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd27a,
    emissive: 0xd88c3a,
    emissiveIntensity: 0.38,
    roughness: 0.12,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oddJellyBell = new THREE.Mesh(new THREE.LatheGeometry(jPts, 20), oddBellMat);
  oddJellyGroup.add(oddJellyBell);
  const oddCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.8 })
  );
  oddCore.position.y = 0.11;
  oddJellyGroup.add(oddCore);
  for (let t = 0; t < 4; t++) {
    const ang = (t / 4) * Math.PI * 2;
    const pts = [
      new THREE.Vector3(Math.cos(ang) * 0.16, 0.02, Math.sin(ang) * 0.16),
      new THREE.Vector3(Math.cos(ang) * 0.18, -0.32, Math.sin(ang) * 0.18),
      new THREE.Vector3(Math.cos(ang) * 0.12, -0.68, Math.sin(ang) * 0.12),
    ];
    const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
    oddJellyGroup.add(
      new THREE.Line(
        lGeo,
        new THREE.LineBasicMaterial({ color: 0xffd482, transparent: true, opacity: 0.52 })
      )
    );
  }
  group.add(oddJellyGroup);

  // 2b. Subtle warm-amber firefly / stardust guiding trail drifting slowly from the cool lake toward the fissure
  // Local +Z faces the center of the Mirror Lake (0, 0, 0), so motes drift from z ~ 11.8 -> 0.35
  const guideFireflies: HiddenRiftGuideMote[] = [];
  const guideColors = [0xffe38a, 0xffcf6e, 0xfff0b8, 0xffda7a];
  const guideCount = 14;
  for (let i = 0; i < guideCount; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: guideColors[i % guideColors.length],
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const baseScale = 0.2 + (i % 3) * 0.07;
    sp.scale.set(baseScale, baseScale, 1);
    group.add(sp);
    guideFireflies.push({
      sprite: sp,
      progress: i / guideCount,
      speed: 0.052 + (i % 4) * 0.008,
      lateralAmp: 0.55 + (i % 3) * 0.28,
      lateralOffset: ((i % 5) - 2) * 0.24,
      baseY: 0.3 + (i % 4) * 0.2,
      phase: i * 1.18,
      baseScale,
    });
  }

  // 3. Proximity-revealed translucent Reflection Arch Fissure (opacity = 0 until player approaches / ripples)
  const archGroup = new THREE.Group();
  group.add(archGroup);

  const archCurve = new THREE.EllipseCurve(0, 0, 1.32, 2.55, 0, Math.PI, false, 0);
  const curvePts = archCurve.getPoints(36).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const path3 = new THREE.CatmullRomCurve3(curvePts);

  const archOuterMat = new THREE.MeshBasicMaterial({
    color: 0xaad4ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const archOuter = new THREE.Mesh(new THREE.TubeGeometry(path3, 36, 0.045, 10, false), archOuterMat);
  archGroup.add(archOuter);

  const archInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const archInner = new THREE.Mesh(new THREE.TubeGeometry(path3, 32, 0.02, 8, false), archInnerMat);
  archInner.scale.set(0.92, 0.94, 1);
  archGroup.add(archInner);

  // Soft half-ellipse translucent starlight veil inside the reflection arch
  const veilShape = new THREE.Shape();
  veilShape.absellipse(0, 0, 1.24, 2.45, 0, Math.PI, false, 0);
  veilShape.lineTo(-1.24, 0);
  const veilGeo = new THREE.ShapeGeometry(veilShape, 32);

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
        vec2 n = vec2(vPos.x / 1.24, vPos.y / 2.45);
        float r = length(n);
        float edge = smoothstep(1.0, 0.35, r);
        float shimmer = 0.55 + 0.45 * sin(vPos.y * 4.5 - uTime * 2.0 + sin(vPos.x * 3.0));
        vec3 colNight = vec3(0.16, 0.25, 0.52);
        vec3 colGold  = vec3(0.98, 0.84, 0.52);
        vec3 col = mix(colNight, colGold, smoothstep(0.0, 0.9, n.y) * 0.45 + shimmer * 0.22);
        float alpha = edge * (0.28 + 0.22 * shimmer) * uReveal;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const veilMesh = new THREE.Mesh(veilGeo, veilMat);
  archGroup.add(veilMesh);

  // Rising stardust motes inside the revealed fissure
  const dustCount = 28;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = (Math.random() - 0.5) * 2.1;
    const y = Math.random() * 2.6;
    const z = (Math.random() - 0.5) * 0.65;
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
    size: 0.24,
    map: radialGlowTex,
    color: 0xffe6a6,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  archGroup.add(dustPoints);

  // Invisible tap/click hit plane for entering the revealed fissure
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.8, 1.2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.y = 1.3;
  hitMesh.userData = { interactType: 'rift' };
  group.add(hitMesh);

  return {
    group,
    position: position.clone(),
    quietRippleMesh,
    oddJellyGroup,
    oddJellyBell,
    guideFireflies,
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

export function updateHiddenMirrorRift(
  rift: HiddenRiftEntity,
  targetReveal: number,
  timeSec: number,
  dt: number
): void {
  const blend = 1 - Math.exp(-3.0 * dt);
  rift.revealAmount += (THREE.MathUtils.clamp(targetReveal, 0, 1) - rift.revealAmount) * blend;
  const rv = rift.revealAmount;

  // Quiet ripple always breathes gently; grows slightly brighter when revealed
  const rScale = 0.94 + Math.sin(timeSec * 1.4) * 0.08 + rv * 0.22;
  rift.quietRippleMesh.scale.setScalar(rScale);
  (rift.quietRippleMesh.material as THREE.MeshBasicMaterial).opacity = 0.20 + rv * 0.28;

  // Tiny odd amber jellyfish bobs gracefully above the quiet ripple
  const jPulse = Math.sin(timeSec * 2.1);
  rift.oddJellyBell.scale.set(1 + jPulse * 0.12, 1 - jPulse * 0.1, 1 + jPulse * 0.12);
  rift.oddJellyGroup.position.set(
    Math.sin(timeSec * 0.55) * 0.45,
    1.28 + Math.sin(timeSec * 1.1) * 0.18 + rv * 0.55,
    Math.cos(timeSec * 0.48) * 0.35
  );

  // Warm-amber firefly / stardust ribbon drifting slowly along +Z -> 0 toward the hidden fissure
  for (const mote of rift.guideFireflies) {
    mote.progress = (mote.progress + mote.speed * dt) % 1;
    const u = mote.progress; // 0 = outer lake side (~11.8m), 1 = entering fissure (~0.35m)
    const z = THREE.MathUtils.lerp(11.8, 0.35, u);
    const funnel = 1 - u * 0.68;
    const x =
      mote.lateralOffset * funnel +
      Math.sin(u * Math.PI * 2.2 + timeSec * 0.55 + mote.phase) * mote.lateralAmp * funnel;
    const y =
      mote.baseY +
      Math.sin(u * Math.PI) * 0.52 +
      Math.sin(timeSec * 1.65 + mote.phase) * 0.14 +
      rv * 0.15 * u;
    mote.sprite.position.set(x, y, z);

    const fadeIn = THREE.MathUtils.smoothstep(u, 0, 0.18);
    const fadeOut = 1 - THREE.MathUtils.smoothstep(u, 0.84, 1.0);
    const breath = 0.55 + 0.45 * Math.sin(timeSec * 2.1 + mote.phase);
    const alpha = fadeIn * fadeOut * (0.28 + 0.38 * breath + rv * 0.18);
    (mote.sprite.material as THREE.SpriteMaterial).opacity = alpha;
    const sc = mote.baseScale * (0.82 + 0.34 * breath + rv * 0.16);
    mote.sprite.scale.set(sc, sc, 1);
  }

  // Proximity-revealed arch fissure
  rift.archGroup.visible = rv > 0.015;
  if (rift.archGroup.visible) {
    rift.archGroup.scale.set(0.88 + rv * 0.12, 0.72 + rv * 0.28, 1);
    rift.archOuterMat.opacity = rv * 0.56;
    rift.archInnerMat.opacity = rv * 0.74;
    rift.veilMat.uniforms.uTime.value = timeSec;
    rift.veilMat.uniforms.uReveal.value = rv;
    rift.dustMat.opacity = rv * 0.82;

    const posAttr = rift.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const count = arr.length / 3;
    for (let i = 0; i < count; i++) {
      let y = arr[i * 3 + 1] + (0.42 + (i % 4) * 0.14) * dt;
      if (y > 2.7) y = 0.06;
      arr[i * 3] = rift.dustBase[i * 3] + Math.sin(timeSec * 1.2 + i) * 0.14;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = rift.dustBase[i * 3 + 2] + Math.cos(timeSec * 1.1 + i) * 0.12;
    }
    posAttr.needsUpdate = true;
  }
}

export interface LightSpiritEntity {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  capsuleMesh: THREE.Mesh;
  rimShellMesh: THREE.Mesh;
  scarfRingMesh: THREE.Mesh;
  headOrb: THREE.Mesh;
  haloRing: THREE.Mesh;
  auraSprite: THREE.Sprite;
  groundGlow: THREE.Mesh;
  ribbons: Array<{
    mesh: THREE.Mesh;
    positions: Float32Array;
    side: number;
    phase: number;
  }>;
  breathDust: THREE.Points;
  breathDustBase: Float32Array;
  orbitMotes: THREE.Group[];
  orbitMoteCount: number;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameTex: THREE.CanvasTexture;
  lastRenderedName: string;
  trailMesh: THREE.Line;
  trailPositions: Float32Array;
  trailHistory: THREE.Vector3[];
  lastPos: THREE.Vector3;
  moveSpeedSmooth: number;
  palette: SpiritPalette;
}

const TRAIL_POINTS = 22;
const MAX_ORBIT_MOTES = 5;
const RIBBON_SEGS = 8;

function createSpiritRibbonMesh(
  colorHex: number,
  side: number
): { mesh: THREE.Mesh; positions: Float32Array; side: number; phase: number } {
  // Strip of RIBBON_SEGS quads (2 vertices per segment)
  const positions = new Float32Array(RIBBON_SEGS * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i < RIBBON_SEGS - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, positions, side, phase: side > 0 ? 0 : 1.75 };
}

/**
 * Creates a refined "Mirror Lake Spirit" 3D avatar:
 * - Translucent pale-indigo / pearl-white core with crisp Fresnel luminous edge rim
 * - Snug foot-level mirror ripple ring (no oversized white fog blob)
 * - Dual flowing translucent silk ribbons + subtle breathing head/shoulder stardust
 * - Distinct neck scarf / glow color temperature per player
 */
export function createLightSpiritEntity(
  palette: SpiritPalette,
  radialGlowTex: THREE.Texture,
  rippleRingTex?: THREE.Texture
): LightSpiritEntity {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Translucent pale-indigo / pearl-white inner spirit body
  const capsuleGeo = new THREE.CapsuleGeometry(0.225, 0.52, 16, 28);
  const capsuleMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce8ff,
    emissive: palette.emissiveHex,
    emissiveIntensity: 0.24,
    roughness: 0.16,
    metalness: 0.06,
    transparent: true,
    opacity: 0.80,
  });
  const capsuleMesh = new THREE.Mesh(capsuleGeo, capsuleMat);
  capsuleMesh.position.y = 0.62;
  bodyGroup.add(capsuleMesh);

  // Crisp Fresnel luminous edge-rim shell so the spirit silhouette stands out clearly against indigo lake
  const rimGeo = new THREE.CapsuleGeometry(0.236, 0.53, 16, 28);
  const rimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRimColor: { value: new THREE.Color(palette.coreHex) },
      uTintColor: { value: new THREE.Color(palette.emissiveHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimColor;
      uniform vec3 uTintColor;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, 2.15);
        vec3 col = mix(uTintColor, uRimColor, rim);
        gl_FragColor = vec4(col, rim * 0.88);
      }
    `,
  });
  const rimShellMesh = new THREE.Mesh(rimGeo, rimMat);
  rimShellMesh.position.y = 0.62;
  bodyGroup.add(rimShellMesh);

  // Player-distinct luminous scarf / collar ring around neck
  const scarfRingMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.225, 0.042, 10, 28),
    new THREE.MeshStandardMaterial({
      color: palette.coreHex,
      emissive: palette.emissiveHex,
      emissiveIntensity: 0.52,
      roughness: 0.35,
    })
  );
  scarfRingMesh.rotation.x = Math.PI / 2;
  scarfRingMesh.position.y = 0.99;
  bodyGroup.add(scarfRingMesh);

  // Floating luminous pearl-indigo head orb with crisp contrast
  const headGeo = new THREE.SphereGeometry(0.18, 24, 24);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xeef4ff,
    emissive: palette.coreHex,
    emissiveIntensity: 0.36,
    roughness: 0.2,
  });
  const headOrb = new THREE.Mesh(headGeo, headMat);
  headOrb.position.y = 1.24;
  bodyGroup.add(headOrb);

  // Delicate tilted orbital halo ring around spirit
  const haloGeo = new THREE.TorusGeometry(0.34, 0.018, 12, 42);
  haloGeo.rotateX(Math.PI * 0.44);
  const haloMat = new THREE.MeshBasicMaterial({
    color: palette.haloHex,
    transparent: true,
    opacity: 0.78,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.y = 1.18;
  bodyGroup.add(haloRing);

  // Ultra-subtle tight spirit rim glow (eliminates white fog bloom washout)
  const auraMat = new THREE.SpriteMaterial({
    map: radialGlowTex,
    color: palette.emissiveHex,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.scale.set(1.15, 1.32, 1);
  auraSprite.position.y = 0.84;
  bodyGroup.add(auraSprite);

  // Two flowing semi-transparent silk ribbons / cloak tails trailing gently behind shoulders
  const leftRibbon = createSpiritRibbonMesh(palette.haloHex, -1);
  const rightRibbon = createSpiritRibbonMesh(palette.coreHex, 1);
  bodyGroup.add(leftRibbon.mesh, rightRibbon.mesh);
  const ribbons = [leftRibbon, rightRibbon];

  // Delicate breathing stardust motes floating around the head & shoulders
  const dustCount = 6;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const ang = (i / dustCount) * Math.PI * 2;
    const rad = 0.34 + (i % 2) * 0.14;
    const y = 1.15 + (i % 3) * 0.18;
    dustBase[i * 3] = Math.cos(ang) * rad;
    dustBase[i * 3 + 1] = y;
    dustBase[i * 3 + 2] = Math.sin(ang) * rad;
    dustPos[i * 3] = dustBase[i * 3];
    dustPos[i * 3 + 1] = y;
    dustPos[i * 3 + 2] = dustBase[i * 3 + 2];
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const breathDust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      size: 0.14,
      map: radialGlowTex,
      color: palette.coreHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  bodyGroup.add(breathDust);

  // Snug foot-level delicate mirror ripple ring (replaces oversized white floor blob!)
  const groundGeo = new THREE.PlaneGeometry(0.92, 0.92);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({
    map: rippleRingTex ?? radialGlowTex,
    color: palette.haloHex,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const groundGlow = new THREE.Mesh(groundGeo, groundMat);
  groundGlow.position.y = 0.022;
  group.add(groundGlow);

  // Up to 5 orbiting starlight motes unlocked as player collects drift-bottle memory fragments
  const orbitMotes: THREE.Group[] = [];
  const moteColors = [0xffe49c, 0x9cf0ff, 0xffbfe8, 0xc8b8ff, 0xfff0b8];
  const moteCoreGeo = new THREE.SphereGeometry(0.052, 10, 10);
  for (let i = 0; i < MAX_ORBIT_MOTES; i++) {
    const mGroup = new THREE.Group();
    const col = moteColors[i % moteColors.length];
    const core = new THREE.Mesh(moteCoreGeo, new THREE.MeshBasicMaterial({ color: col }));
    mGroup.add(core);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: col,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.scale.set(0.38, 0.38, 1);
    mGroup.add(glow);
    mGroup.visible = false;
    group.add(mGroup);
    orbitMotes.push(mGroup);
  }

  // Crisp high-contrast glassmorphism nametag sprite
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 320;
  nameCanvas.height = 68;
  const nameTex = new THREE.CanvasTexture(nameCanvas);
  nameTex.minFilter = THREE.LinearFilter;
  nameTex.magFilter = THREE.LinearFilter;
  nameTex.colorSpace = THREE.SRGBColorSpace;
  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: false,
    })
  );
  nameSprite.scale.set(2.05, 0.44, 1);
  nameSprite.position.y = 1.78;
  nameSprite.renderOrder = 15;
  group.add(nameSprite);

  // Fading micro-trail line with per-vertex alpha/color fade
  const trailPositions = new Float32Array(TRAIL_POINTS * 3);
  const trailColors = new Float32Array(TRAIL_POINTS * 3);
  const baseCol = new THREE.Color(palette.trailHex);
  for (let i = 0; i < TRAIL_POINTS; i++) {
    const fade = Math.pow(1 - i / (TRAIL_POINTS - 1), 1.65);
    trailColors[i * 3] = baseCol.r * fade;
    trailColors[i * 3 + 1] = baseCol.g * fade;
    trailColors[i * 3 + 2] = baseCol.b * fade;
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trailMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trailMesh = new THREE.Line(trailGeo, trailMat);
  trailMesh.frustumCulled = false;

  const trailHistory: THREE.Vector3[] = [];
  for (let i = 0; i < TRAIL_POINTS; i++) {
    trailHistory.push(new THREE.Vector3(0, 0.7, 0));
  }

  return {
    group,
    bodyGroup,
    capsuleMesh,
    rimShellMesh,
    scarfRingMesh,
    headOrb,
    haloRing,
    auraSprite,
    groundGlow,
    ribbons,
    breathDust,
    breathDustBase: dustBase,
    orbitMotes,
    orbitMoteCount: 0,
    nameSprite,
    nameCanvas,
    nameTex,
    lastRenderedName: '',
    trailMesh,
    trailPositions,
    trailHistory,
    lastPos: new THREE.Vector3(),
    moveSpeedSmooth: 0,
    palette,
  };
}

export function setSpiritOrbitMoteCount(entity: LightSpiritEntity, count: number): void {
  const clamped = Math.max(0, Math.min(entity.orbitMotes.length, count));
  entity.orbitMoteCount = clamped;
  for (let i = 0; i < entity.orbitMotes.length; i++) {
    entity.orbitMotes[i].visible = i < clamped;
  }
}

export function applySpiritPalette(entity: LightSpiritEntity, palette: SpiritPalette): void {
  if (entity.palette.id === palette.id) return;
  entity.palette = palette;
  const capMat = entity.capsuleMesh.material as THREE.MeshPhysicalMaterial;
  capMat.emissive.setHex(palette.emissiveHex);
  const rimMat = entity.rimShellMesh.material as THREE.ShaderMaterial;
  rimMat.uniforms.uRimColor.value.setHex(palette.coreHex);
  rimMat.uniforms.uTintColor.value.setHex(palette.emissiveHex);
  const scarfMat = entity.scarfRingMesh.material as THREE.MeshStandardMaterial;
  scarfMat.color.setHex(palette.coreHex);
  scarfMat.emissive.setHex(palette.emissiveHex);
  (entity.headOrb.material as THREE.MeshStandardMaterial).emissive.setHex(palette.coreHex);
  (entity.haloRing.material as THREE.MeshBasicMaterial).color.setHex(palette.haloHex);
  (entity.auraSprite.material as THREE.SpriteMaterial).color.setHex(palette.emissiveHex);
  (entity.groundGlow.material as THREE.MeshBasicMaterial).color.setHex(palette.haloHex);
  (entity.breathDust.material as THREE.PointsMaterial).color.setHex(palette.coreHex);
  if (entity.ribbons[0]) {
    (entity.ribbons[0].mesh.material as THREE.MeshBasicMaterial).color.setHex(palette.haloHex);
  }
  if (entity.ribbons[1]) {
    (entity.ribbons[1].mesh.material as THREE.MeshBasicMaterial).color.setHex(palette.coreHex);
  }

  const baseCol = new THREE.Color(palette.trailHex);
  const colors = entity.trailMesh.geometry.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < TRAIL_POINTS; i++) {
    const fade = Math.pow(1 - i / (TRAIL_POINTS - 1), 1.65);
    colors.setXYZ(i, baseCol.r * fade, baseCol.g * fade, baseCol.b * fade);
  }
  colors.needsUpdate = true;
  entity.lastRenderedName = ''; // trigger pill re-tint
}

export function updateSpiritVisuals(
  entity: LightSpiritEntity,
  pos: THREE.Vector3,
  yaw: number,
  name: string,
  timeSec: number,
  dt: number,
  surfaceY: number
): void {
  const movedDist = entity.lastPos.distanceTo(pos);
  const instSpeed = dt > 0.0001 ? Math.min(8, movedDist / dt) : 0;
  entity.moveSpeedSmooth += (instSpeed - entity.moveSpeedSmooth) * (1 - Math.exp(-8 * dt));
  entity.lastPos.copy(pos);

  entity.group.position.copy(pos);

  // Gentle breathing hover bob
  const hoverBob = Math.sin(timeSec * 2.6 + (entity.palette.id === 'rose' ? 1.4 : 0)) * 0.055;
  entity.bodyGroup.position.y = hoverBob;
  entity.bodyGroup.rotation.y = yaw;
  entity.haloRing.rotation.z = timeSec * 0.9;
  entity.headOrb.position.y = 1.24 + Math.sin(timeSec * 3.4) * 0.022;

  // Flowing twin silk ribbons trailing behind the spirit's shoulders (sway more when moving!)
  const moveFactor = Math.min(1.0, entity.moveSpeedSmooth / 4.5);
  for (const rib of entity.ribbons) {
    const arr = rib.positions;
    const baseX = rib.side * 0.14;
    const baseY = 0.96;
    const baseZ = -0.17;
    for (let s = 0; s < RIBBON_SEGS; s++) {
      const f = s / (RIBBON_SEGS - 1);
      const halfW = (0.048 - f * 0.028);
      const waveX = Math.sin(timeSec * (2.8 + moveFactor * 3.2) - f * 3.8 + rib.phase) * (0.05 + f * (0.14 + moveFactor * 0.16));
      const waveY = Math.cos(timeSec * 2.2 - f * 3.0 + rib.phase) * 0.04 * f;
      const cx = baseX + rib.side * f * 0.12 + waveX;
      const cy = baseY - f * (0.72 - moveFactor * 0.22) + waveY;
      const cz = baseZ - f * (0.28 + moveFactor * 0.56);
      const idx = s * 6;
      arr[idx] = cx - halfW;
      arr[idx + 1] = cy;
      arr[idx + 2] = cz;
      arr[idx + 3] = cx + halfW;
      arr[idx + 4] = cy;
      arr[idx + 5] = cz;
    }
    (rib.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  // Subtle breathing stardust around head & shoulders
  const dAttr = entity.breathDust.geometry.attributes.position as THREE.BufferAttribute;
  const dArr = dAttr.array as Float32Array;
  const dCount = dArr.length / 3;
  for (let i = 0; i < dCount; i++) {
    const ph = timeSec * 1.15 + i * 1.2;
    const bx = entity.breathDustBase[i * 3];
    const by = entity.breathDustBase[i * 3 + 1];
    const bz = entity.breathDustBase[i * 3 + 2];
    const rot = timeSec * 0.42;
    const rx = bx * Math.cos(rot) - bz * Math.sin(rot);
    const rz = bx * Math.sin(rot) + bz * Math.cos(rot);
    dArr[i * 3] = rx;
    dArr[i * 3 + 1] = by + Math.sin(ph) * 0.08;
    dArr[i * 3 + 2] = rz;
  }
  dAttr.needsUpdate = true;
  (entity.breathDust.material as THREE.PointsMaterial).opacity = 0.48 + 0.28 * Math.sin(timeSec * 2.1);

  // Snug foot-level delicate mirror ripple ring hugs surface underneath the spirit
  const heightAboveSurface = Math.max(0, pos.y - surfaceY);
  entity.groundGlow.position.y = surfaceY - pos.y + 0.022;
  const pulseRing = 0.94 + Math.sin(timeSec * 2.4) * 0.07;
  const glowScale = Math.max(0.32, (1.0 - heightAboveSurface * 0.18) * pulseRing);
  entity.groundGlow.scale.setScalar(glowScale);
  (entity.groundGlow.material as THREE.MeshBasicMaterial).opacity = 0.36 * Math.max(0.25, 1.0 - heightAboveSurface * 0.22);

  // Animate collected orbiting memory motes gently circling the avatar
  if (entity.orbitMoteCount > 0) {
    for (let i = 0; i < entity.orbitMoteCount; i++) {
      const m = entity.orbitMotes[i];
      const ang = timeSec * 1.15 + (i / entity.orbitMoteCount) * Math.PI * 2;
      const rad = 0.68 + (i % 2) * 0.12;
      const yOff = 0.86 + Math.sin(ang * 1.5 + i) * 0.18 + hoverBob;
      m.position.set(Math.cos(ang) * rad, yOff, Math.sin(ang) * rad);
    }
  }

  // Update crisp high-contrast glassmorphism nametag if changed
  const cleanName = (name || '光灵').slice(0, 14);
  if (cleanName !== entity.lastRenderedName) {
    entity.lastRenderedName = cleanName;
    const ctx = entity.nameCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 320, 68);
    ctx.font = '700 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const tw = Math.min(264, ctx.measureText(cleanName).width);
    const pw = tw + 42;
    const ph = 46;
    const px = (320 - pw) * 0.5;
    const py = 11;

    ctx.fillStyle = 'rgba(13, 11, 30, 0.80)';
    ctx.strokeStyle = entity.palette.auraCss;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 23);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = 'rgba(4, 3, 14, 0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName, 160, py + ph * 0.52);
    ctx.restore();
    entity.nameTex.needsUpdate = true;
  }

  // Smooth fading ribbon micro-trail behind spirit core
  const anchor = new THREE.Vector3(pos.x, pos.y + 0.68 + hoverBob, pos.z);
  entity.trailHistory[0].copy(anchor);
  const followFactor = 1 - Math.exp(-26 * dt);
  for (let i = 1; i < TRAIL_POINTS; i++) {
    entity.trailHistory[i].lerp(entity.trailHistory[i - 1], followFactor);
  }
  for (let i = 0; i < TRAIL_POINTS; i++) {
    const p = entity.trailHistory[i];
    entity.trailPositions[i * 3] = p.x;
    entity.trailPositions[i * 3 + 1] = p.y;
    entity.trailPositions[i * 3 + 2] = p.z;
  }
  (entity.trailMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
}

export function resetSpiritTrail(entity: LightSpiritEntity, pos: THREE.Vector3): void {
  for (let i = 0; i < entity.trailHistory.length; i++) {
    entity.trailHistory[i].set(pos.x, pos.y + 0.68, pos.z);
    entity.trailPositions[i * 3] = pos.x;
    entity.trailPositions[i * 3 + 1] = pos.y + 0.68;
    entity.trailPositions[i * 3 + 2] = pos.z;
  }
  (entity.trailMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
}
