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
  group: THREE.Group;
  bellMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  frillMesh: THREE.Mesh;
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

        // Dreamcore pastel twilight gradient: ice-blue horizon -> sakura rose -> orchid violet -> periwinkle zenith
        vec3 cHorizon = vec3(0.77, 0.93, 1.00); // pale ice cyan-blue
        vec3 cLowPink = vec3(0.97, 0.75, 0.88); // soft sakura cotton-candy pink
        vec3 cMidLav  = vec3(0.74, 0.62, 0.93); // dreamy lavender purple
        vec3 cZenith  = vec3(0.42, 0.40, 0.80); // deep calm twilight periwinkle

        vec3 sky = mix(cHorizon, cLowPink, smoothstep(-0.04, 0.16, h));
        sky = mix(sky, cMidLav, smoothstep(0.14, 0.46, h));
        sky = mix(sky, cZenith, smoothstep(0.42, 0.92, h));

        // Subtle warm pearl-peach twilight sun/moon glow on the horizon (-Z / +X quadrant)
        vec3 sunDir = normalize(vec3(0.38, 0.14, -0.91));
        float sunAmt = max(0.0, dot(d, sunDir));
        sky += vec3(1.0, 0.86, 0.74) * pow(sunAmt, 7.0) * 0.34;
        sky += vec3(1.0, 0.95, 0.88) * smoothstep(0.992, 0.9992, sunAmt) * 0.55;

        // Nano Banana / procedural cloud-veil mist scrolling softly across mid-sky
        vec2 veilUv = vec2(atan(d.z, d.x) * 0.3183 + uTime * 0.004, h * 1.35 - uTime * 0.002);
        vec3 veil = texture2D(uCloudTex, veilUv).rgb;
        float veilMask = smoothstep(0.0, 0.25, h) * (1.0 - smoothstep(0.55, 0.95, h));
        sky = mix(sky, sky * 0.75 + veil * 0.42, veilMask * 0.32);

        // Twinkling upper-dome starlight
        if (h > 0.15) {
          vec2 starGrid = floor(vec2(atan(d.z, d.x) * 95.0, asin(clamp(h, 0.0, 0.999)) * 95.0));
          float rnd = hash21(starGrid);
          if (rnd > 0.986) {
            float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + rnd * 4.0) + rnd * 40.0);
            float starAlpha = smoothstep(0.18, 0.55, h) * twinkle;
            sky += vec3(0.98, 0.96, 1.0) * starAlpha * 0.65;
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

  // Subtle luminous seabed underneath ankle-deep crystal water
  const bedGeo = new THREE.PlaneGeometry(250, 250, 1, 1);
  bedGeo.rotateX(-Math.PI / 2);
  const bedMat = new THREE.MeshStandardMaterial({
    color: 0xd8cff5,
    emissive: 0x5c4f8a,
    emissiveIntensity: 0.25,
    roughness: 0.65,
    metalness: 0.05,
  });
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.position.y = -0.32;
  group.add(bedMesh);

  // Mirror shallow water shader plane at y = 0
  const uniforms = {
    uTime: { value: 0 },
    uWaterTex: { value: waterTex },
    uFogColor: { value: new THREE.Color(0xdcc9f2) },
    uFogDensity: { value: 0.0105 },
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

        // Reflect view ray into the pastel twilight sky gradient!
        vec3 R = reflect(-V, N);
        float rh = clamp(R.y, 0.0, 1.0);
        vec3 cHorizon = vec3(0.76, 0.93, 1.00);
        vec3 cPink    = vec3(0.96, 0.74, 0.89);
        vec3 cViolet  = vec3(0.68, 0.58, 0.92);
        vec3 reflCol  = mix(cHorizon, cPink, smoothstep(0.0, 0.24, rh));
        reflCol = mix(reflCol, cViolet, smoothstep(0.22, 0.72, rh));

        // Moon/dusk shimmer path across the mirror water
        vec3 sunDir = normalize(vec3(0.38, 0.16, -0.91));
        float spec = pow(max(0.0, dot(R, sunDir)), 36.0);
        reflCol += vec3(1.0, 0.91, 0.82) * spec * 0.52;

        // Shallow turquoise-lavender crystal tint + caustic highlights
        vec3 shallowTint = vec3(0.66, 0.86, 0.97) * 0.82 + rippleMix * 0.24;
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.35);
        vec3 waterCol = mix(shallowTint, reflCol, clamp(0.46 + fresnel * 0.52, 0.0, 0.98));

        // Soft sparkle caustics
        float causticHighlight = smoothstep(0.84, 0.98, (t1.b + t2.r) * 0.5);
        waterCol += vec3(0.86, 0.95, 1.0) * causticHighlight * 0.16;

        // Exponential dream fog blending seamlessly into sky horizon
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        vec3 finalCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));
        float alpha = mix(0.80, 0.98, clamp(fresnel + fogFactor * 0.5, 0.0, 1.0));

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
    color: 0xfff6fb,
    emissive: 0x9b82c8,
    emissiveIntensity: 0.16,
    roughness: 0.52,
    metalness: 0.02,
  });

  const terraceGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f8ff,
    emissive: 0x8cc8f8,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
  });

  const rimRingMat = new THREE.MeshBasicMaterial({
    color: 0xbff2ff,
    transparent: true,
    opacity: 0.55,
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

  // Giant majestic horizon Cumulonimbus cloud towers ringing the distant lake
  const horizonCrownMat = new THREE.MeshStandardMaterial({
    color: 0xfff5fa,
    emissive: 0xf4b6d8,
    emissiveIntensity: 0.24,
    roughness: 0.68,
    metalness: 0.0,
  });
  const horizonBaseMat = new THREE.MeshStandardMaterial({
    color: 0xd9c7f2,
    emissive: 0x7d6bb8,
    emissiveIntensity: 0.18,
    roughness: 0.75,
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

  const count = 16;
  const TENTACLE_NODES = 12;

  for (let i = 0; i < count; i++) {
    const pal = palettes[i % palettes.length];
    const jGroup = new THREE.Group();

    const bellMat = new THREE.MeshPhysicalMaterial({
      color: pal.bell,
      emissive: pal.emissive,
      emissiveIntensity: 0.36,
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bellMesh = new THREE.Mesh(bellGeo, bellMat);
    jGroup.add(bellMesh);

    const coreMat = new THREE.MeshBasicMaterial({
      color: pal.core,
      transparent: true,
      opacity: 0.88,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = 0.36;
    jGroup.add(coreMesh);

    const frillMat = new THREE.MeshBasicMaterial({
      color: pal.tentacle,
      transparent: true,
      opacity: 0.52,
    });
    const frillMesh = new THREE.Mesh(frillGeo, frillMat);
    frillMesh.position.y = 0.04;
    jGroup.add(frillMesh);

    // Add soft local point light to a few hero jellyfish for gentle lighting on nearby clouds
    if (i < 4) {
      const pLight = new THREE.PointLight(pal.bell, 1.1, 14, 1.6);
      pLight.position.set(0, 0.2, 0);
      jGroup.add(pLight);
    }

    // 7 flowing translucent bioluminescent tentacles per jellyfish
    const tentacles: JellyfishEntity['tentacles'] = [];
    const tentacleMat = new THREE.LineBasicMaterial({
      color: pal.tentacle,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
    });

    const tCount = 7;
    for (let t = 0; t < tCount; t++) {
      const isCenterOral = t === 0;
      const ang = ((t - 1) / (tCount - 1)) * Math.PI * 2;
      const rOff = isCenterOral ? 0.0 : 0.52;
      const len = isCenterOral ? 2.45 : 1.85 + (t % 3) * 0.38;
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

    const ringBand = i < 6 ? 10 + i * 2.1 : 17 + (i - 6) * 2.6;
    const theta = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
    const baseX = Math.cos(theta) * ringBand;
    const baseZ = Math.sin(theta) * ringBand - 2;
    const baseY = 2.8 + (i % 5) * 2.1;
    const baseScale = 0.72 + ((i * 3) % 5) * 0.26;

    jGroup.position.set(baseX, baseY, baseZ);
    jGroup.scale.setScalar(baseScale);
    group.add(jGroup);

    jellyfish.push({
      group: jGroup,
      bellMesh,
      coreMesh,
      frillMesh,
      tentacles,
      baseX,
      baseY,
      baseZ,
      orbitRadius: 1.4 + (i % 4) * 0.8,
      orbitSpeed: 0.12 + (i % 3) * 0.05,
      bobAmp: 0.55 + (i % 3) * 0.28,
      pulseSpeed: 1.35 + (i % 4) * 0.22,
      phase: i * 1.17,
      baseScale,
    });
  }

  return { group, jellyfish };
}

/**
 * Updates pulsing bells, swimming bobbing, and flowing sine-wave tentacle physics for all 3D Glass Jellyfish.
 */
export function updateGlassJellyfishPod(jellyfish: JellyfishEntity[], timeSec: number): void {
  const TENTACLE_NODES = 12;
  for (const jf of jellyfish) {
    const pPhase = timeSec * jf.pulseSpeed + jf.phase;
    const pulse = Math.sin(pPhase);
    // Rhythmic bell contraction & propulsion
    const radialScale = 1.0 + pulse * 0.13;
    const verticalScale = 1.0 - pulse * 0.11;
    jf.bellMesh.scale.set(radialScale, verticalScale, radialScale);
    jf.frillMesh.scale.set(radialScale * 0.96, 1, radialScale * 0.96);
    jf.coreMesh.scale.setScalar(0.92 + 0.14 * Math.sin(pPhase * 1.5));

    // Gentle orbital glide & vertical swim bob
    const orbitAng = timeSec * jf.orbitSpeed + jf.phase;
    const swimThrust = Math.cos(pPhase) * 0.16;
    jf.group.position.set(
      jf.baseX + Math.cos(orbitAng) * jf.orbitRadius,
      jf.baseY + Math.sin(timeSec * 0.45 + jf.phase) * jf.bobAmp + swimThrust,
      jf.baseZ + Math.sin(orbitAng) * jf.orbitRadius
    );
    // Subtle graceful tilt into drift
    jf.group.rotation.z = Math.sin(orbitAng) * 0.11;
    jf.group.rotation.x = Math.cos(orbitAng * 0.8) * 0.09;

    // Travelling wave down each tentacle
    for (const tent of jf.tentacles) {
      const baseRx = Math.cos(tent.angle) * tent.radiusOffset * radialScale;
      const baseRz = Math.sin(tent.angle) * tent.radiusOffset * radialScale;
      const pos = tent.positions;
      for (let n = 0; n < TENTACLE_NODES; n++) {
        const frac = n / (TENTACLE_NODES - 1);
        const swayAmp = frac * frac * 0.42;
        const wave = pPhase * 1.35 - frac * 3.6 + tent.phaseOffset;
        pos[n * 3] = baseRx + Math.sin(wave) * swayAmp;
        pos[n * 3 + 1] = 0.04 - frac * tent.length * (0.94 + 0.08 * pulse);
        pos[n * 3 + 2] = baseRz + Math.cos(wave * 0.92 + 0.6) * swayAmp;
      }
      (tent.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

export interface LightSpiritEntity {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  capsuleMesh: THREE.Mesh;
  headOrb: THREE.Mesh;
  haloRing: THREE.Mesh;
  auraSprite: THREE.Sprite;
  groundGlow: THREE.Mesh;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameTex: THREE.CanvasTexture;
  lastRenderedName: string;
  trailMesh: THREE.Line;
  trailPositions: Float32Array;
  trailHistory: THREE.Vector3[];
  palette: SpiritPalette;
}

const TRAIL_POINTS = 22;

/**
 * Creates a minimalist 3D Light-Spirit / glowing capsule avatar with soft aura & fading micro-trail.
 */
export function createLightSpiritEntity(
  palette: SpiritPalette,
  radialGlowTex: THREE.Texture
): LightSpiritEntity {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Smooth glowing minimalist capsule body
  const capsuleGeo = new THREE.CapsuleGeometry(0.23, 0.52, 16, 28);
  const capsuleMat = new THREE.MeshPhysicalMaterial({
    color: palette.coreHex,
    emissive: palette.emissiveHex,
    emissiveIntensity: 0.68,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.92,
  });
  const capsuleMesh = new THREE.Mesh(capsuleGeo, capsuleMat);
  capsuleMesh.position.y = 0.62;
  bodyGroup.add(capsuleMesh);

  // Floating luminous pearl head orb
  const headGeo = new THREE.SphereGeometry(0.185, 24, 24);
  const headMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const headOrb = new THREE.Mesh(headGeo, headMat);
  headOrb.position.y = 1.24;
  bodyGroup.add(headOrb);

  // Delicate tilted orbital halo ring around spirit
  const haloGeo = new THREE.TorusGeometry(0.36, 0.022, 12, 42);
  haloGeo.rotateX(Math.PI * 0.44);
  const haloMat = new THREE.MeshBasicMaterial({
    color: palette.haloHex,
    transparent: true,
    opacity: 0.85,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.y = 1.18;
  bodyGroup.add(haloRing);

  // Soft outer radial light-halo sprite
  const auraMat = new THREE.SpriteMaterial({
    map: radialGlowTex,
    color: palette.emissiveHex,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.scale.set(2.35, 2.55, 1);
  auraSprite.position.y = 0.82;
  bodyGroup.add(auraSprite);

  // Mirror-surface light projection disc underneath spirit
  const groundGeo = new THREE.PlaneGeometry(1.45, 1.45);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({
    map: radialGlowTex,
    color: palette.haloHex,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const groundGlow = new THREE.Mesh(groundGeo, groundMat);
  groundGlow.position.y = 0.025;
  group.add(groundGlow);

  // Clean smooth glassmorphism nametag sprite
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 256;
  nameCanvas.height = 56;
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
  nameSprite.scale.set(1.85, 0.41, 1);
  nameSprite.position.y = 1.76;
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
    opacity: 0.85,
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
    headOrb,
    haloRing,
    auraSprite,
    groundGlow,
    nameSprite,
    nameCanvas,
    nameTex,
    lastRenderedName: '',
    trailMesh,
    trailPositions,
    trailHistory,
    palette,
  };
}

export function applySpiritPalette(entity: LightSpiritEntity, palette: SpiritPalette): void {
  if (entity.palette.id === palette.id) return;
  entity.palette = palette;
  const capMat = entity.capsuleMesh.material as THREE.MeshPhysicalMaterial;
  capMat.color.setHex(palette.coreHex);
  capMat.emissive.setHex(palette.emissiveHex);
  (entity.haloRing.material as THREE.MeshBasicMaterial).color.setHex(palette.haloHex);
  (entity.auraSprite.material as THREE.SpriteMaterial).color.setHex(palette.emissiveHex);
  (entity.groundGlow.material as THREE.MeshBasicMaterial).color.setHex(palette.haloHex);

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
  entity.group.position.copy(pos);

  // Gentle breathing hover bob
  const hoverBob = Math.sin(timeSec * 2.6 + (entity.palette.id === 'rose' ? 1.4 : 0)) * 0.06;
  entity.bodyGroup.position.y = hoverBob;
  entity.bodyGroup.rotation.y = yaw;
  entity.haloRing.rotation.z = timeSec * 0.9;
  entity.headOrb.position.y = 1.24 + Math.sin(timeSec * 3.4) * 0.025;

  // Ground reflection glow hugs the surface (mirror lake or island pad) underneath the jumping spirit
  const heightAboveSurface = Math.max(0, pos.y - surfaceY);
  entity.groundGlow.position.y = surfaceY - pos.y + 0.025;
  const glowScale = Math.max(0.35, 1.0 - heightAboveSurface * 0.16);
  entity.groundGlow.scale.setScalar(glowScale);
  (entity.groundGlow.material as THREE.MeshBasicMaterial).opacity = 0.55 * glowScale;

  // Update smooth glassmorphism nametag if changed
  const cleanName = (name || '光灵').slice(0, 14);
  if (cleanName !== entity.lastRenderedName) {
    entity.lastRenderedName = cleanName;
    const ctx = entity.nameCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 56);
    ctx.font = '600 22px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const tw = Math.min(210, ctx.measureText(cleanName).width);
    const pw = tw + 34;
    const ph = 38;
    const px = (256 - pw) * 0.5;
    const py = 9;

    ctx.fillStyle = 'rgba(26, 20, 48, 0.46)';
    ctx.strokeStyle = entity.palette.auraCss;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 19);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName, 128, py + ph * 0.52);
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
