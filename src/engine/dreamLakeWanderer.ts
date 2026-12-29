import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  CharacterId,
} from '../types';
import type {
  WandererActionState,
  WandererPaletteId,
} from '../systems/dreamTypes';

export interface WandererPalette {
  id: WandererPaletteId;
  coatHex: number;
  ribbonHex: number;
  shirtHex: number;
  trousersHex: number;
  badgeBorderCss: string;
}

export const WANDERER_PALETTES: Record<WandererPaletteId, WandererPalette> = {
  cerulean: {
    id: 'cerulean',
    coatHex: 0x6294b8,     // 天青蓝复古春日风衣/马甲
    ribbonHex: 0x2b5a7d,   // 深海蓝帽带与领巾
    shirtHex: 0xfbf7ef,    // 奶白亚麻衬衫
    trousersHex: 0xe2dcd0, // 浅燕麦长裤
    badgeBorderCss: 'rgba(138, 206, 244, 0.94)',
  },
  sage: {
    id: 'sage',
    coatHex: 0x739670,     // 鼠尾草绿春日风衣/马甲
    ribbonHex: 0x3c6441,   // 森林苔绿帽带与领巾
    shirtHex: 0xf6edd9,    // 暖奶杏衬衫
    trousersHex: 0xd6c6ac, // 暖燕麦长裤
    badgeBorderCss: 'rgba(164, 218, 156, 0.94)',
  },
  heather: {
    id: 'heather',
    coatHex: 0xa47a76,     // 湖区石楠暖灰粉
    ribbonHex: 0x6b3f45,   // 深石楠紫红帽带与领巾
    shirtHex: 0xfaf3ea,    // 柔奶白衬衫
    trousersHex: 0xdccfc2, // 暖砂色长裤
    badgeBorderCss: 'rgba(236, 184, 178, 0.94)',
  },
};

function hashPlayerId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically assigns distinct Lake District pastoral palettes ("天青蓝 + 奶白" vs "鼠尾草绿 + 暖燕麦")
 * across players using player IDs & outfit fallback so both clients see identical, distinct colors.
 */
export function pickDistinctWandererPalettes(
  localId: string,
  localOutfit: CharacterId,
  remoteId?: string | null,
  remoteOutfit?: CharacterId | null
): { local: WandererPalette; remote: WandererPalette } {
  if (remoteId && localId && remoteId !== localId) {
    const localFirst = localId < remoteId;
    return localFirst
      ? { local: WANDERER_PALETTES.cerulean, remote: WANDERER_PALETTES.sage }
      : { local: WANDERER_PALETTES.sage, remote: WANDERER_PALETTES.cerulean };
  }

  const preferCerulean = localId
    ? (hashPlayerId(localId) & 1) === 0
    : localOutfit === 'lin';
  const local = preferCerulean ? WANDERER_PALETTES.cerulean : WANDERER_PALETTES.sage;
  let remote =
    remoteOutfit === 'lin'
      ? WANDERER_PALETTES.cerulean
      : remoteOutfit === 'milo'
        ? WANDERER_PALETTES.sage
        : local.id === 'cerulean'
          ? WANDERER_PALETTES.sage
          : WANDERER_PALETTES.cerulean;
  if (remote.id === local.id) {
    remote = local.id === 'cerulean' ? WANDERER_PALETTES.sage : WANDERER_PALETTES.cerulean;
  }
  return { local, remote };
}

export interface WandererJointBinding {
  node: THREE.Object3D;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
}

export interface WandererMaterialBank {
  coat: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  trousers: THREE.MeshStandardMaterial;
  straw: THREE.MeshStandardMaterial;
  ribbon: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  basket: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  daffStem: THREE.MeshStandardMaterial;
  daffPetal: THREE.MeshStandardMaterial;
  daffCorona: THREE.MeshStandardMaterial;
}

export interface WandererEnvironmentUniforms {
  uWindTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uMoodMix: { value: number };
}

export interface LakeWandererEntity {
  group: THREE.Group;
  slopeGroup: THREE.Group;
  yawGroup: THREE.Group;
  rigHolder: THREE.Group;
  contactShadow: THREE.Mesh;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameTex: THREE.CanvasTexture;
  lastRenderedName: string;

  materials: WandererMaterialBank;
  envUniforms: WandererEnvironmentUniforms;
  palette: WandererPalette;

  joints: {
    torso: WandererJointBinding | null;
    head: WandererJointBinding | null;
    armL: WandererJointBinding | null;
    armR: WandererJointBinding | null;
    legL: WandererJointBinding | null;
    legR: WandererJointBinding | null;
    ribbon: WandererJointBinding | null;
    basket: WandererJointBinding | null;
    basketFlowers: WandererJointBinding | null;
  };

  // Procedural damped animation state machine
  lastPos: THREE.Vector3;
  lastYaw: number;
  initializedPose: boolean;
  moveSpeedSmooth: number;
  accelSmooth: number;
  yawRateSmooth: number;
  walkPhase: number;
  walkWeight: number;
  admireWeight: number;
  sitWeight: number;
  admireWavePhase: number;
  slopeQuat: THREE.Quaternion;
  shadowQuat: THREE.Quaternion;

  // Damped joint angles for silky zero-pop transitions
  curPelvisY: number;
  curTorsoX: number;
  curTorsoY: number;
  curTorsoZ: number;
  curHeadX: number;
  curHeadY: number;
  curHeadZ: number;
  curArmLX: number;
  curArmLZ: number;
  curArmRX: number;
  curArmRZ: number;
  curLegLX: number;
  curLegLZ: number;
  curLegRX: number;
  curLegRZ: number;
}

/* =========================================================================
   1. Shared Texture & GLB Caches (Nano Banana + Canvas PBR Fallbacks)
   ========================================================================= */
let cachedLinenTex: THREE.Texture | null = null;
let linenTexPromise: Promise<THREE.Texture> | null = null;

let cachedStrawTex: THREE.Texture | null = null;
let strawTexPromise: Promise<THREE.Texture> | null = null;

let cachedShadowTex: THREE.CanvasTexture | null = null;

let cachedWandererGlb: THREE.Group | null = null;
let wandererGlbPromise: Promise<THREE.Group | null> | null = null;

function createProceduralLinenTexture(): THREE.CanvasTexture {
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ece8df';
  g.fillRect(0, 0, size, size);

  // Subtle herringbone & woven linen slub threads (neutral light albedo for clean tinting)
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const chevron = ((Math.floor(x / 6) + Math.floor(y / 6)) % 2 === 0 ? 1 : -1) * 5;
      const weave = ((x >> 1) + (y >> 1)) % 2 === 0 ? 6 : -6;
      const slub = (((x * 73 + y * 139) % 17) - 8) * 0.8;
      const v = Math.max(198, Math.min(252, Math.round(234 + chevron + weave + slub)));
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      g.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralStrawTexture(): THREE.CanvasTexture {
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#d9c394';
  g.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const overX = ((x >> 3) + (y >> 3)) % 2 === 0;
      const jitter = (((x * 31 + y * 57) % 19) - 9);
      const base = 212 + jitter;
      const grad = overX
        ? g.createLinearGradient(x, y, x + 8, y)
        : g.createLinearGradient(x, y, x, y + 8);
      grad.addColorStop(0, `rgb(${base - 24},${base - 32},${base - 52})`);
      grad.addColorStop(0.5, `rgb(${Math.min(250, base + 14)},${Math.min(242, base + 4)},${base - 18})`);
      grad.addColorStop(1, `rgb(${base - 26},${base - 34},${base - 54})`);
      g.fillStyle = grad;
      g.fillRect(x, y, 8, 8);

      g.strokeStyle = 'rgba(110, 88, 52, 0.22)';
      g.lineWidth = 0.8;
      g.strokeRect(x + 0.4, y + 0.4, 7.2, 7.2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(20, 32, 16, 0.62)');
  grad.addColorStop(0.48, 'rgba(24, 36, 18, 0.32)');
  grad.addColorStop(1, 'rgba(24, 36, 18, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);

  cachedShadowTex = new THREE.CanvasTexture(cv);
  cachedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedShadowTex;
}

function getSharedLinenTexture(): Promise<THREE.Texture> {
  if (cachedLinenTex && linenTexPromise) return linenTexPromise;
  const fallback = cachedLinenTex ?? createProceduralLinenTexture();
  cachedLinenTex = fallback;

  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    linenTexPromise = Promise.resolve(fallback);
    return linenTexPromise;
  }

  linenTexPromise = new Promise((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      './assets/dreamcore/wanderer_linen.jpg',
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        cachedLinenTex = tex;
        resolve(tex);
      },
      undefined,
      () => resolve(fallback)
    );
  });
  return linenTexPromise;
}

function getSharedStrawTexture(): Promise<THREE.Texture> {
  if (cachedStrawTex && strawTexPromise) return strawTexPromise;
  const fallback = cachedStrawTex ?? createProceduralStrawTexture();
  cachedStrawTex = fallback;

  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    strawTexPromise = Promise.resolve(fallback);
    return strawTexPromise;
  }

  strawTexPromise = new Promise((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      './assets/dreamcore/wanderer_straw.jpg',
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        cachedStrawTex = tex;
        resolve(tex);
      },
      undefined,
      () => resolve(fallback)
    );
  });
  return strawTexPromise;
}

function loadSharedWandererGlb(): Promise<THREE.Group | null> {
  if (cachedWandererGlb) return Promise.resolve(cachedWandererGlb);
  if (wandererGlbPromise) return wandererGlbPromise;
  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    wandererGlbPromise = Promise.resolve(null);
    return wandererGlbPromise;
  }

  wandererGlbPromise = new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      './assets/dreamcore/lake_wanderer.glb',
      (gltf) => {
        cachedWandererGlb = gltf.scene;
        resolve(gltf.scene);
      },
      undefined,
      () => resolve(null)
    );
  });
  return wandererGlbPromise;
}

/* =========================================================================
   2. Anti-Plastic Matte PBR + Warm Spring Backlight Rim + Wind Flutter Shader
   ========================================================================= */
type FlutterMode = 'none' | 'coat_hem' | 'ribbon' | 'basket_flower';

function attachWandererSpringShader(
  mat: THREE.MeshStandardMaterial,
  envUniforms: WandererEnvironmentUniforms,
  cacheKey: string,
  rimStrength: number,
  flutterMode: FlutterMode = 'none'
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = envUniforms.uWindTime;
    shader.uniforms.uSunDir = envUniforms.uSunDir;
    shader.uniforms.uMoodMix = envUniforms.uMoodMix;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        varying vec3 vLWWorldPos;
        varying vec3 vLWWorldNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 lwWorldOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float lwWave1 = sin(lwWorldOrigin.x * 0.20 - lwWorldOrigin.z * 0.14 - uWindTime * 1.90);
        float lwWave2 = sin(lwWorldOrigin.x * 0.44 + lwWorldOrigin.z * 0.32 - uWindTime * 2.95 + 1.3);
        float lwGust = 0.56 + 0.44 * sin(lwWorldOrigin.x * 0.095 - lwWorldOrigin.z * 0.068 - uWindTime * 0.72);
        ${
          flutterMode === 'coat_hem'
            ? `
        float hemMask = smoothstep(0.06, -0.17, transformed.y);
        transformed.x += (lwWave1 * 0.016 + lwWave2 * 0.008) * lwGust * hemMask;
        transformed.z -= (lwWave1 * 0.020 + 0.008) * lwGust * hemMask;
        `
            : flutterMode === 'ribbon'
              ? `
        float ribMask = smoothstep(-0.01, -0.28, transformed.y);
        float ribRipple = sin(uWindTime * 3.8 + transformed.y * 14.0 + transformed.x * 8.0);
        transformed.x += (lwWave1 * 0.032 + ribRipple * 0.014) * lwGust * ribMask;
        transformed.z -= (lwWave1 * 0.036 + 0.018 + ribRipple * 0.012) * lwGust * ribMask;
        `
              : flutterMode === 'basket_flower'
                ? `
        float flwMask = smoothstep(0.0, 0.13, transformed.y);
        transformed.x += (lwWave1 * 0.014 + lwWave2 * 0.008) * lwGust * flwMask;
        transformed.z += (lwWave2 * 0.012) * lwGust * flwMask;
        `
                : ''
        }`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vLWWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vLWWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform float uMoodMix;
        varying vec3 vLWWorldPos;
        varying vec3 vLWWorldNorm;`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Gentle warm spring / golden-dusk backlight Fresnel rim (anti-plastic, crisp soft silhouette)
        vec3 lwV = normalize(cameraPosition - vLWWorldPos);
        vec3 lwN = normalize(vLWWorldNorm);
        float lwNdotV = clamp(abs(dot(lwN, lwV)), 0.0, 1.0);
        float lwFresnel = pow(1.0 - lwNdotV, 2.65);
        float lwBackSun = clamp(dot(-lwV, normalize(uSunDir)) * 0.55 + dot(lwN, normalize(uSunDir)) * 0.35 + 0.45, 0.25, 1.15);
        vec3 lwRimCol = mix(vec3(1.0, 0.96, 0.82), vec3(1.0, 0.74, 0.44), uMoodMix);
        outgoingLight += lwRimCol * (lwFresnel * lwBackSun * ${rimStrength.toFixed(3)});
        #include <opaque_fragment>
      `
      );
  };
  mat.customProgramCacheKey = () => cacheKey;
}

function createMaterialBank(
  palette: WandererPalette,
  linenTex: THREE.Texture,
  strawTex: THREE.Texture,
  envUniforms: WandererEnvironmentUniforms
): WandererMaterialBank {
  const coat = new THREE.MeshStandardMaterial({
    color: palette.coatHex,
    map: linenTex,
    roughness: 0.89,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachWandererSpringShader(coat, envUniforms, 'lw_coat_v1', 0.22, 'coat_hem');

  const shirt = new THREE.MeshStandardMaterial({
    color: palette.shirtHex,
    map: linenTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  attachWandererSpringShader(shirt, envUniforms, 'lw_shirt_v1', 0.18, 'none');

  const trousers = new THREE.MeshStandardMaterial({
    color: palette.trousersHex,
    map: linenTex,
    roughness: 0.90,
    metalness: 0.0,
  });
  attachWandererSpringShader(trousers, envUniforms, 'lw_trousers_v1', 0.16, 'none');

  const straw = new THREE.MeshStandardMaterial({
    color: 0xf2dfB4,
    map: strawTex,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachWandererSpringShader(straw, envUniforms, 'lw_straw_v1', 0.24, 'none');

  const ribbon = new THREE.MeshStandardMaterial({
    color: palette.ribbonHex,
    map: linenTex,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachWandererSpringShader(ribbon, envUniforms, 'lw_ribbon_v1', 0.22, 'ribbon');

  const hair = new THREE.MeshStandardMaterial({
    color: 0x4b3224,
    roughness: 0.87,
    metalness: 0.0,
  });
  attachWandererSpringShader(hair, envUniforms, 'lw_hair_v1', 0.20, 'none');

  const skin = new THREE.MeshStandardMaterial({
    color: 0xf7dcc8,
    roughness: 0.84,
    metalness: 0.0,
  });
  attachWandererSpringShader(skin, envUniforms, 'lw_skin_v1', 0.16, 'none');

  const basket = new THREE.MeshStandardMaterial({
    color: 0xc89e66,
    map: strawTex,
    roughness: 0.91,
    metalness: 0.0,
  });
  attachWandererSpringShader(basket, envUniforms, 'lw_basket_v1', 0.18, 'none');

  const leather = new THREE.MeshStandardMaterial({
    color: 0x543826,
    roughness: 0.85,
    metalness: 0.0,
  });
  attachWandererSpringShader(leather, envUniforms, 'lw_leather_v1', 0.15, 'none');

  const daffStem = new THREE.MeshStandardMaterial({
    color: 0x4a8a34,
    roughness: 0.85,
    metalness: 0.0,
  });
  attachWandererSpringShader(daffStem, envUniforms, 'lw_dstem_v1', 0.16, 'basket_flower');

  const daffPetal = new THREE.MeshStandardMaterial({
    color: 0xfcd026,
    emissive: 0x3b2a02,
    emissiveIntensity: 0.14,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachWandererSpringShader(daffPetal, envUniforms, 'lw_dpetal_v1', 0.26, 'basket_flower');

  const daffCorona = new THREE.MeshStandardMaterial({
    color: 0xf57c08,
    emissive: 0x3d1800,
    emissiveIntensity: 0.16,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachWandererSpringShader(daffCorona, envUniforms, 'lw_dcorona_v1', 0.24, 'basket_flower');

  return {
    coat,
    shirt,
    trousers,
    straw,
    ribbon,
    hair,
    skin,
    basket,
    leather,
    daffStem,
    daffPetal,
    daffCorona,
  };
}

/* =========================================================================
   3. Procedural Articulated Fallback Rig (Zero-White-Screen Guarantee)
   ========================================================================= */
function buildProceduralWandererRig(mats: WandererMaterialBank): {
  root: THREE.Group;
  joints: LakeWandererEntity['joints'];
} {
  const root = new THREE.Group();
  const markShadow = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Hip joints
  const buildLeg = (signX: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(signX * 0.095, 0.48, 0);

    const trouser = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.056, 0.28, 12), mats.trousers)
    );
    trouser.position.set(0, -0.13, 0);

    const bootShaft = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.17, 12), mats.leather)
    );
    bootShaft.position.set(0, -0.34, 0);

    const bootFoot = markShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.075, 8, 12), mats.leather)
    );
    bootFoot.rotation.x = Math.PI * 0.5;
    bootFoot.scale.set(1.0, 1.0, 0.82);
    bootFoot.position.set(0, -0.435, 0.032);

    leg.add(trouser, bootShaft, bootFoot);
    return leg;
  };

  const legL = buildLeg(+1);
  const legR = buildLeg(-1);
  root.add(legL, legR);

  // Waist / Torso joint
  const torso = new THREE.Group();
  torso.position.set(0, 0.48, 0);
  root.add(torso);

  // Pleated A-line spring coat using LatheGeometry with gentle vertex pleats
  const coatPts = [
    new THREE.Vector2(0.245, -0.17),
    new THREE.Vector2(0.205, -0.06),
    new THREE.Vector2(0.152, 0.06),
    new THREE.Vector2(0.160, 0.20),
    new THREE.Vector2(0.172, 0.36),
    new THREE.Vector2(0.118, 0.42),
  ];
  const coatGeo = new THREE.LatheGeometry(coatPts, 20);
  const cPos = coatGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const ang = Math.atan2(z, x);
    const hemMask = THREE.MathUtils.clamp((0.06 - y) / 0.24, 0, 1);
    const pleat = 1 + 0.065 * hemMask * Math.cos(ang * 8);
    cPos.setXYZ(i, x * pleat, y, z * pleat * 0.82);
  }
  coatGeo.computeVertexNormals();
  const coatMesh = markShadow(new THREE.Mesh(coatGeo, mats.coat));
  torso.add(coatMesh);

  const shirtChest = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.128, 0.30, 14), mats.shirt)
  );
  shirtChest.scale.set(1, 1, 0.86);
  shirtChest.position.set(0, 0.33, 0.018);
  torso.add(shirtChest);

  const beltMesh = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.158, 0.034, 16), mats.leather)
  );
  beltMesh.scale.set(1, 1, 0.82);
  beltMesh.position.set(0, 0.072, 0);
  torso.add(beltMesh);

  const neckScarf = markShadow(
    new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.024, 8, 16), mats.ribbon)
  );
  neckScarf.rotation.x = Math.PI * 0.5;
  neckScarf.position.set(0, 0.445, 0.01);
  const scarfTie = markShadow(
    new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.18, 8), mats.ribbon)
  );
  scarfTie.rotation.x = Math.PI;
  scarfTie.scale.set(1, 1, 0.45);
  scarfTie.position.set(0, 0.34, 0.128);
  torso.add(neckScarf, scarfTie);

  // Arms
  const buildArm = (signX: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(signX * 0.195, 0.41, -0.01);

    const upper = markShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.10, 6, 10), mats.coat)
    );
    upper.position.set(signX * 0.02, -0.075, 0.01);

    const fore = markShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.12, 6, 10), mats.shirt)
    );
    const fwd = signX < 0 ? 0.055 : 0.035;
    fore.position.set(signX * 0.035, -0.22, fwd);
    fore.rotation.x = -0.18;

    const hand = markShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.033, 10, 8), mats.skin)
    );
    hand.position.set(signX * 0.035, -0.335, fwd + 0.022);

    arm.add(upper, fore, hand);
    return arm;
  };
  const armL = buildArm(+1);
  const armR = buildArm(-1);
  torso.add(armL, armR);

  // Crossbody Wicker Flower Basket + 2 Golden Daffodils
  const basket = new THREE.Group();
  basket.position.set(-0.232, 0.055, -0.108);
  const basketBody = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.068, 0.155, 14), mats.basket)
  );
  basketBody.scale.set(0.86, 1, 1.12);
  const basketHandle = markShadow(
    new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.011, 6, 14, Math.PI), mats.basket)
  );
  basketHandle.rotation.y = Math.PI * 0.5;
  basketHandle.position.set(0, 0.075, 0);
  basket.add(basketBody, basketHandle);

  const basketFlowers = new THREE.Group();
  basketFlowers.position.set(-0.01, 0.078, 0.025);
  for (let f = 0; f < 2; f++) {
    const flw = new THREE.Group();
    flw.position.set(f === 0 ? -0.022 : 0.018, 0, f === 0 ? 0.015 : -0.018);
    flw.rotation.set(f === 0 ? 0.25 : 0.12, 0, f === 0 ? 0.24 : -0.16);
    const stem = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.11, 6), mats.daffStem)
    );
    stem.position.y = 0.055;
    const petals = markShadow(
      new THREE.Mesh(new THREE.CircleGeometry(0.048, 6), mats.daffPetal)
    );
    petals.position.set(0, 0.11, 0.012);
    petals.rotation.x = -0.5;
    const corona = markShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.011, 0.032, 7), mats.daffCorona)
    );
    corona.position.set(0, 0.118, 0.024);
    corona.rotation.x = Math.PI * 0.35;
    flw.add(stem, petals, corona);
    basketFlowers.add(flw);
  }
  basket.add(basketFlowers);
  torso.add(basket);

  // Head + Bob Hair + Wide-Brim Straw Hat + Twin Hat Ribbons
  const head = new THREE.Group();
  head.position.set(0, 0.48, 0.005);
  torso.add(head);

  const face = markShadow(new THREE.Mesh(new THREE.SphereGeometry(0.152, 18, 14), mats.skin));
  face.scale.set(0.98, 1.06, 0.98);
  face.position.set(0, 0.148, 0.008);
  head.add(face);

  for (const sx of [-0.054, 0.054]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), mats.hair);
    eye.scale.set(1, 1.25, 0.5);
    eye.position.set(sx, 0.148, 0.152);
    head.add(eye);
  }

  const hairCap = markShadow(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.164, 18, 12, -Math.PI * 0.15, Math.PI * 1.3, 0, Math.PI * 0.78),
      mats.hair
    )
  );
  hairCap.rotation.y = Math.PI;
  hairCap.position.set(0, 0.156, -0.006);
  head.add(hairCap);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.245, -0.012);
  hatGroup.rotation.set(-0.12, 0, -0.03);
  const hatBrim = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.348, 0.016, 24), mats.straw)
  );
  const hatCrown = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.178, 0.135, 20), mats.straw)
  );
  hatCrown.position.y = 0.072;
  const hatBand = markShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.181, 0.185, 0.038, 20), mats.ribbon)
  );
  hatBand.position.y = 0.032;
  hatGroup.add(hatBrim, hatCrown, hatBand);
  head.add(hatGroup);

  const ribbon = new THREE.Group();
  ribbon.position.set(0.118, 0.268, -0.168);
  for (let r = 0; r < 2; r++) {
    const tail = markShadow(
      new THREE.Mesh(new THREE.PlaneGeometry(0.042, r === 0 ? 0.30 : 0.25, 1, 6), mats.ribbon)
    );
    tail.position.set(r === 0 ? -0.015 : 0.022, -0.14, -0.045);
    tail.rotation.x = 0.22;
    tail.rotation.z = r === 0 ? -0.08 : 0.14;
    ribbon.add(tail);
  }
  head.add(ribbon);

  const bind = (node: THREE.Object3D): WandererJointBinding => ({
    node,
    restPos: node.position.clone(),
    restRot: node.rotation.clone(),
  });

  return {
    root,
    joints: {
      torso: bind(torso),
      head: bind(head),
      armL: bind(armL),
      armR: bind(armR),
      legL: bind(legL),
      legR: bind(legR),
      ribbon: bind(ribbon),
      basket: bind(basket),
      basketFlowers: bind(basketFlowers),
    },
  };
}

function assignGlbMaterialsAndJoints(
  glbClone: THREE.Group,
  mats: WandererMaterialBank
): LakeWandererEntity['joints'] {
  glbClone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const origMatName = Array.isArray(obj.material)
      ? obj.material[0]?.name ?? ''
      : obj.material?.name ?? '';
    const key = `${origMatName} ${obj.name}`.toLowerCase();

    if (key.includes('mat_coat') || key.includes('springcoat') || key.includes('uppersleeve')) {
      obj.material = mats.coat;
    } else if (key.includes('mat_shirt') || key.includes('innershirt') || key.includes('foresleeve')) {
      obj.material = mats.shirt;
    } else if (key.includes('mat_trousers') || key.includes('trouser')) {
      obj.material = mats.trousers;
    } else if (key.includes('mat_straw') || key.includes('strawhat')) {
      obj.material = mats.straw;
    } else if (
      key.includes('mat_ribbon') ||
      key.includes('hatband') ||
      key.includes('ribbon_') ||
      key.includes('scarf')
    ) {
      obj.material = mats.ribbon;
    } else if (key.includes('mat_hair') || key.includes('hair') || key.includes('eye')) {
      obj.material = mats.hair;
    } else if (key.includes('mat_skin') || key.includes('skin') || key.includes('hand')) {
      obj.material = mats.skin;
    } else if (key.includes('mat_basket') || key.includes('basket_body') || key.includes('basket_handle')) {
      obj.material = mats.basket;
    } else if (key.includes('mat_leather') || key.includes('boot') || key.includes('belt') || key.includes('strap')) {
      obj.material = mats.leather;
    } else if (key.includes('daffodilstem') || key.includes('_stem')) {
      obj.material = mats.daffStem;
    } else if (key.includes('daffodilpetal') || key.includes('_petals')) {
      obj.material = mats.daffPetal;
    } else if (key.includes('daffodilcorona') || key.includes('_corona')) {
      obj.material = mats.daffCorona;
    }
  });

  const findBind = (exactName: string): WandererJointBinding | null => {
    const found = glbClone.getObjectByName(exactName);
    if (!found) return null;
    return {
      node: found,
      restPos: found.position.clone(),
      restRot: found.rotation.clone(),
    };
  };

  return {
    torso: findBind('torso'),
    head: findBind('head'),
    armL: findBind('armL'),
    armR: findBind('armR'),
    legL: findBind('legL'),
    legR: findBind('legR'),
    ribbon: findBind('ribbon'),
    basket: findBind('basket'),
    basketFlowers: findBind('basketFlowers'),
  };
}

/* =========================================================================
   4. Create, Re-Palette & Animate LakeWandererEntity
   ========================================================================= */
export function createLakeWandererEntity(
  palette: WandererPalette,
  sharedUniforms?: Partial<WandererEnvironmentUniforms>
): LakeWandererEntity {
  const group = new THREE.Group();

  const slopeGroup = new THREE.Group();
  group.add(slopeGroup);

  const yawGroup = new THREE.Group();
  slopeGroup.add(yawGroup);

  const rigHolder = new THREE.Group();
  yawGroup.add(rigHolder);

  const envUniforms: WandererEnvironmentUniforms = {
    uWindTime: sharedUniforms?.uWindTime ?? { value: 0 },
    uSunDir: sharedUniforms?.uSunDir ?? { value: new THREE.Vector3(0.5, 0.48, -0.72).normalize() },
    uMoodMix: sharedUniforms?.uMoodMix ?? { value: 0 },
  };

  const initLinen = cachedLinenTex ?? createProceduralLinenTexture();
  cachedLinenTex = initLinen;
  const initStraw = cachedStrawTex ?? createProceduralStrawTexture();
  cachedStrawTex = initStraw;

  const materials = createMaterialBank(palette, initLinen, initStraw, envUniforms);
  const fallbackRig = buildProceduralWandererRig(materials);
  rigHolder.add(fallbackRig.root);

  // Soft natural dark-olive contact shadow decal hugging terrain normal under feet
  const shadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
  shadowGeo.rotateX(-Math.PI * 0.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.022;
  contactShadow.renderOrder = 2;
  group.add(contactShadow);

  // Crisp pastoral glassmorphism nameplate above straw hat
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
  nameSprite.position.y = 1.72;
  nameSprite.renderOrder = 15;
  group.add(nameSprite);

  const entity: LakeWandererEntity = {
    group,
    slopeGroup,
    yawGroup,
    rigHolder,
    contactShadow,
    nameSprite,
    nameCanvas,
    nameTex,
    lastRenderedName: '',
    materials,
    envUniforms,
    palette,
    joints: fallbackRig.joints,
    lastPos: new THREE.Vector3(),
    lastYaw: 0,
    initializedPose: false,
    moveSpeedSmooth: 0,
    accelSmooth: 0,
    yawRateSmooth: 0,
    walkPhase: 0,
    walkWeight: 0,
    admireWeight: 0,
    sitWeight: 0,
    admireWavePhase: 0,
    slopeQuat: new THREE.Quaternion(),
    shadowQuat: new THREE.Quaternion(),
    curPelvisY: 0,
    curTorsoX: 0,
    curTorsoY: 0,
    curTorsoZ: 0,
    curHeadX: 0,
    curHeadY: 0,
    curHeadZ: 0,
    curArmLX: 0,
    curArmLZ: 0,
    curArmRX: 0,
    curArmRZ: 0,
    curLegLX: 0,
    curLegLZ: 0,
    curLegRX: 0,
    curLegRZ: 0,
  };

  // Async upgrade to Nano Banana fabric/straw textures + Blender lake_wanderer.glb
  void Promise.all([
    loadSharedWandererGlb(),
    getSharedLinenTexture(),
    getSharedStrawTexture(),
  ]).then(([glbScene, linenTex, strawTex]) => {
    for (const mat of [materials.coat, materials.shirt, materials.trousers, materials.ribbon]) {
      mat.map = linenTex;
      mat.needsUpdate = true;
    }
    for (const mat of [materials.straw, materials.basket]) {
      mat.map = strawTex;
      mat.needsUpdate = true;
    }

    if (glbScene) {
      const clone = glbScene.clone(true);
      const glbJoints = assignGlbMaterialsAndJoints(clone, materials);
      rigHolder.clear();
      rigHolder.add(clone);
      entity.joints = glbJoints;
    }
  });

  return entity;
}

export function bindLakeWandererEnvironmentUniforms(
  entity: LakeWandererEntity,
  shared: WandererEnvironmentUniforms
): void {
  entity.envUniforms.uWindTime = shared.uWindTime;
  entity.envUniforms.uSunDir = shared.uSunDir;
  entity.envUniforms.uMoodMix = shared.uMoodMix;
}

export function applyWandererPalette(
  entity: LakeWandererEntity,
  palette: WandererPalette
): void {
  if (entity.palette.id === palette.id) return;
  entity.palette = palette;
  entity.materials.coat.color.setHex(palette.coatHex);
  entity.materials.ribbon.color.setHex(palette.ribbonHex);
  entity.materials.shirt.color.setHex(palette.shirtHex);
  entity.materials.trousers.color.setHex(palette.trousersHex);
  entity.lastRenderedName = ''; // force nameplate border re-tint
}

const _upVec = new THREE.Vector3(0, 1, 0);
const _blendedSlope = new THREE.Vector3();
const _targetSlopeQuat = new THREE.Quaternion();
const _targetShadowQuat = new THREE.Quaternion();

function shortestAngleDiff(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Updates the Lake Wanderer's procedural joint state machine:
 * - Smooth damped transitions across `idle` <-> `walk` <-> `admire` (弯腰赏花) <-> `sit` (湖边小憩)
 * - Terrain height & terrain normal foot alignment + soft ground contact shadow
 * - Speed-driven stride cadence, double-step CoM bobbing, forward lean & turn-banking inertia
 * - Synchronized Lake District breeze sway on hat ribbons & basket daffodils
 */
export function updateLakeWandererVisuals(opts: {
  entity: LakeWandererEntity;
  pos: THREE.Vector3;
  yaw: number;
  name: string;
  actionState: WandererActionState;
  timeSec: number;
  dt: number;
  surfaceY: number;
  terrainNormal: THREE.Vector3;
  explicitSpeed?: number;
}): void {
  const {
    entity,
    pos,
    yaw,
    name,
    actionState,
    timeSec,
    dt,
    surfaceY,
    terrainNormal,
    explicitSpeed,
  } = opts;

  if (!entity.initializedPose) {
    entity.initializedPose = true;
    entity.lastPos.copy(pos);
    entity.lastYaw = yaw;
  }

  // 1. Velocity, acceleration & angular turn-rate estimation
  const movedXZ = Math.hypot(pos.x - entity.lastPos.x, pos.z - entity.lastPos.z);
  const rawSpeed =
    typeof explicitSpeed === 'number'
      ? explicitSpeed
      : dt > 0.0001
        ? Math.min(7.5, movedXZ / dt)
        : 0;
  const prevSpeed = entity.moveSpeedSmooth;
  const velDamp = 1 - Math.exp(-10 * dt);
  entity.moveSpeedSmooth += (rawSpeed - entity.moveSpeedSmooth) * velDamp;

  const rawAccel = dt > 0.0001 ? THREE.MathUtils.clamp((entity.moveSpeedSmooth - prevSpeed) / dt, -14, 14) : 0;
  entity.accelSmooth += (rawAccel - entity.accelSmooth) * (1 - Math.exp(-7 * dt));

  const yawDelta = shortestAngleDiff(yaw, entity.lastYaw);
  const rawYawRate = dt > 0.0001 ? THREE.MathUtils.clamp(yawDelta / dt, -6, 6) : 0;
  entity.yawRateSmooth += (rawYawRate - entity.yawRateSmooth) * (1 - Math.exp(-8 * dt));

  entity.lastPos.copy(pos);
  entity.lastYaw = yaw;

  // 2. Smooth State Machine Weights (Idle / Walk / Admire / Sit)
  const effectiveWalk =
    actionState === 'sit' || actionState === 'admire'
      ? 0
      : THREE.MathUtils.clamp(entity.moveSpeedSmooth / 3.8, 0, 1.2);
  const targetWalkW = actionState === 'walk' ? Math.max(0.25, Math.min(1, effectiveWalk)) : Math.min(1, effectiveWalk);
  const targetAdmireW = actionState === 'admire' ? 1 : 0;
  const targetSitW = actionState === 'sit' ? 1 : 0;

  const stateBlend = 1 - Math.exp(-7.5 * dt);
  entity.walkWeight += (targetWalkW - entity.walkWeight) * stateBlend;
  entity.admireWeight += (targetAdmireW - entity.admireWeight) * stateBlend;
  entity.sitWeight += (targetSitW - entity.sitWeight) * stateBlend;

  const wWalk = entity.walkWeight * (1 - entity.sitWeight) * (1 - entity.admireWeight * 0.85);
  const wAdmire = entity.admireWeight * (1 - entity.sitWeight);
  const wSit = entity.sitWeight;
  const wIdle = Math.max(0, 1 - Math.min(1, wWalk + wAdmire + wSit));

  // Integrate walk stride phase proportional to actual ground speed (eliminates foot sliding!)
  if (entity.moveSpeedSmooth > 0.04 && wSit < 0.5) {
    const strideFreq = 2.5 + entity.moveSpeedSmooth * 1.58;
    entity.walkPhase += dt * strideFreq;
  } else if (wWalk < 0.08) {
    // Gently relax phase toward neutral stance (0 or PI) when coming to a stop
    const nearestNeutral = Math.round(entity.walkPhase / Math.PI) * Math.PI;
    entity.walkPhase += (nearestNeutral - entity.walkPhase) * (1 - Math.exp(-5 * dt));
  }

  if (wAdmire > 0.02) {
    entity.admireWavePhase += dt * 3.1;
  }

  // 3. Terrain Height, Slope Normal Alignment & Soft Ground Contact Shadow
  entity.group.position.copy(pos);

  // Align feet gently (36%) to terrain slope normal so boots stay planted on hillsides without tipping character over
  _blendedSlope.copy(_upVec).lerp(terrainNormal, 0.36).normalize();
  _targetSlopeQuat.setFromUnitVectors(_upVec, _blendedSlope);
  entity.slopeQuat.slerp(_targetSlopeQuat, 1 - Math.exp(-9 * dt));
  entity.slopeGroup.quaternion.copy(entity.slopeQuat);

  entity.yawGroup.rotation.y = yaw;

  // Ground contact shadow hugs the actual terrain surface normal underneath feet
  const heightAboveGround = Math.max(0, pos.y - surfaceY);
  _blendedSlope.copy(_upVec).lerp(terrainNormal, 0.85).normalize();
  _targetShadowQuat.setFromUnitVectors(_upVec, _blendedSlope);
  entity.shadowQuat.slerp(_targetShadowQuat, 1 - Math.exp(-12 * dt));
  entity.contactShadow.position.set(0, surfaceY - pos.y + 0.022, 0);
  entity.contactShadow.quaternion.copy(entity.shadowQuat);
  const shadowScale = Math.max(0.45, (1.0 + wSit * 0.16) * (1.0 - heightAboveGround * 0.16));
  entity.contactShadow.scale.setScalar(shadowScale);
  (entity.contactShadow.material as THREE.MeshBasicMaterial).opacity =
    0.52 * Math.max(0.18, 1.0 - heightAboveGround * 0.28);

  // 4. Compute Target Joint Angles across States
  const ph = entity.walkPhase;
  const sinPh = Math.sin(ph);

  // Idle breathing & occasional gentle scenic look-around
  const breath = Math.sin(timeSec * 2.15);
  const lookScan =
    Math.sin(timeSec * 0.58) * 0.22 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * 0.27 + 0.8), 2.0);
  const lookNod = Math.sin(timeSec * 0.82 + 1.4) * 0.055;

  // Double-step vertical CoM bobbing during walk + breathing + admire knee dip + sit lowering
  const walkBob = Math.abs(sinPh) * 0.044 * wWalk;
  const idleBob = breath * 0.007 * (wIdle + wSit * 0.5);
  const targetPelvisY = walkBob + idleBob - 0.068 * wAdmire - 0.285 * wSit;

  // Forward stride lean + acceleration inertia & lateral turn banking
  const forwardLean = (0.088 * wWalk + THREE.MathUtils.clamp(entity.accelSmooth * 0.012, -0.04, 0.055) * wWalk);
  const turnBank = THREE.MathUtils.clamp(-entity.yawRateSmooth * 0.042, -0.14, 0.14) * wWalk;

  // Note on local X rotation in Three.js (+Y up, +Z forward, +X left):
  //   Positive rotation.x pitches the upper body FORWARD (+Z down) and swings a hanging leg BACKWARD (-Z)!
  //   Negative rotation.x swings a hanging leg or arm FORWARD (+Z)!
  const targetTorsoX =
    breath * 0.018 * wIdle +
    forwardLean +
    0.44 * wAdmire -
    0.11 * wSit;
  const targetTorsoY = -sinPh * 0.065 * wWalk + 0.06 * wAdmire;
  const targetTorsoZ = turnBank + sinPh * 0.024 * wWalk;

  const targetHeadX =
    (lookNod - breath * 0.012) * wIdle -
    forwardLean * 0.45 +
    0.20 * wAdmire +
    (0.06 + lookNod * 0.6) * wSit;
  const targetHeadY =
    lookScan * (wIdle + wSit * 0.85) +
    sinPh * 0.04 * wWalk +
    Math.sin(entity.admireWavePhase * 0.65) * 0.12 * wAdmire;
  const targetHeadZ = -turnBank * 0.4 + 0.07 * wAdmire;

  // Legs: alternating stride in Walk; slight soft knee stance in Admire; extended forward in Sit
  const strideAmp = 0.58 * wWalk;
  const targetLegLX = -sinPh * strideAmp - 0.10 * wAdmire - 1.26 * wSit;
  const targetLegRX = +sinPh * strideAmp + 0.06 * wAdmire - 1.22 * wSit;
  const targetLegLZ = 0.09 * wSit;
  const targetLegRZ = -0.09 * wSit;

  // Arms: counter-phase swing in Walk (armR on basket side has converged, smaller amplitude!);
  // In Admire, free left arm reaches forward & gently brushes across the daffodils!
  const brushWave = Math.sin(entity.admireWavePhase);
  const targetArmLX =
    +sinPh * 0.46 * wWalk +
    breath * 0.018 * wIdle -
    (0.86 + brushWave * 0.08) * wAdmire -
    0.48 * wSit;
  const targetArmLZ =
    0.05 * wIdle +
    0.06 * wWalk +
    (0.14 * brushWave - 0.06) * wAdmire -
    0.12 * wSit;

  // Right arm (crossbody flower-basket side): restrained swing amplitude (0.19 vs 0.46)
  const targetArmRX =
    -sinPh * 0.19 * wWalk -
    0.08 * wIdle -
    0.14 * wAdmire -
    0.42 * wSit;
  const targetArmRZ = -0.06 * (wIdle + wWalk) - 0.10 * wSit;

  // 5. Smooth Joint Damping & Application onto Rest Transforms
  const jDamp = 1 - Math.exp(-13 * dt);
  entity.curPelvisY += (targetPelvisY - entity.curPelvisY) * jDamp;
  entity.curTorsoX += (targetTorsoX - entity.curTorsoX) * jDamp;
  entity.curTorsoY += (targetTorsoY - entity.curTorsoY) * jDamp;
  entity.curTorsoZ += (targetTorsoZ - entity.curTorsoZ) * jDamp;
  entity.curHeadX += (targetHeadX - entity.curHeadX) * jDamp;
  entity.curHeadY += (targetHeadY - entity.curHeadY) * jDamp;
  entity.curHeadZ += (targetHeadZ - entity.curHeadZ) * jDamp;
  entity.curArmLX += (targetArmLX - entity.curArmLX) * jDamp;
  entity.curArmLZ += (targetArmLZ - entity.curArmLZ) * jDamp;
  entity.curArmRX += (targetArmRX - entity.curArmRX) * jDamp;
  entity.curArmRZ += (targetArmRZ - entity.curArmRZ) * jDamp;
  entity.curLegLX += (targetLegLX - entity.curLegLX) * jDamp;
  entity.curLegLZ += (targetLegLZ - entity.curLegLZ) * jDamp;
  entity.curLegRX += (targetLegRX - entity.curLegRX) * jDamp;
  entity.curLegRZ += (targetLegRZ - entity.curLegRZ) * jDamp;

  entity.rigHolder.position.y = entity.curPelvisY;

  const { joints } = entity;
  if (joints.torso) {
    joints.torso.node.rotation.set(
      joints.torso.restRot.x + entity.curTorsoX,
      joints.torso.restRot.y + entity.curTorsoY,
      joints.torso.restRot.z + entity.curTorsoZ
    );
  }
  if (joints.head) {
    joints.head.node.rotation.set(
      joints.head.restRot.x + entity.curHeadX,
      joints.head.restRot.y + entity.curHeadY,
      joints.head.restRot.z + entity.curHeadZ
    );
  }
  if (joints.armL) {
    joints.armL.node.rotation.set(
      joints.armL.restRot.x + entity.curArmLX,
      joints.armL.restRot.y,
      joints.armL.restRot.z + entity.curArmLZ
    );
  }
  if (joints.armR) {
    joints.armR.node.rotation.set(
      joints.armR.restRot.x + entity.curArmRX,
      joints.armR.restRot.y,
      joints.armR.restRot.z + entity.curArmRZ
    );
  }
  if (joints.legL) {
    joints.legL.node.rotation.set(
      joints.legL.restRot.x + entity.curLegLX,
      joints.legL.restRot.y,
      joints.legL.restRot.z + entity.curLegLZ
    );
  }
  if (joints.legR) {
    joints.legR.node.rotation.set(
      joints.legR.restRot.x + entity.curLegRX,
      joints.legR.restRot.y,
      joints.legR.restRot.z + entity.curLegRZ
    );
  }

  // Synchronized wind sway on hat ribbon pivot & basket daffodils using uWindTime!
  const windT = entity.envUniforms.uWindTime.value;
  const worldGust =
    0.56 + 0.44 * Math.sin(pos.x * 0.095 - pos.z * 0.068 - windT * 0.72);
  const breezeWave = Math.sin(pos.x * 0.20 - pos.z * 0.14 - windT * 1.90);

  if (joints.ribbon) {
    const trailLift = Math.min(0.32, entity.moveSpeedSmooth * 0.055);
    joints.ribbon.node.rotation.set(
      joints.ribbon.restRot.x - (0.10 + trailLift + (breezeWave * 0.12 + 0.08) * worldGust),
      joints.ribbon.restRot.y + Math.sin(windT * 2.6 + pos.x) * 0.08 * worldGust,
      joints.ribbon.restRot.z + (breezeWave * 0.14) * worldGust
    );
  }
  if (joints.basket) {
    joints.basket.node.rotation.set(
      joints.basket.restRot.x + sinPh * 0.045 * wWalk - 0.18 * wAdmire,
      joints.basket.restRot.y,
      joints.basket.restRot.z + Math.abs(sinPh) * 0.035 * wWalk
    );
  }
  if (joints.basketFlowers) {
    joints.basketFlowers.node.rotation.set(
      joints.basketFlowers.restRot.x + breezeWave * 0.09 * worldGust,
      joints.basketFlowers.restRot.y,
      joints.basketFlowers.restRot.z + Math.cos(windT * 2.8 + pos.z) * 0.08 * worldGust
    );
  }

  // 6. Crisp Nameplate Update
  entity.nameSprite.position.y = 1.72 + entity.curPelvisY * 0.85;
  const cleanName = (name || '漫步者').slice(0, 14);
  if (cleanName !== entity.lastRenderedName) {
    entity.lastRenderedName = cleanName;
    const ctx = entity.nameCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 320, 68);
    ctx.font = '700 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const tw = Math.min(264, ctx.measureText(cleanName).width);
    const pw = tw + 42;
    const phBox = 46;
    const px = (320 - pw) * 0.5;
    const py = 11;

    ctx.fillStyle = 'rgba(18, 28, 38, 0.78)';
    ctx.strokeStyle = entity.palette.badgeBorderCss;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, phBox, 23);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = 'rgba(6, 12, 18, 0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#fffdf6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName, 160, py + phBox * 0.52);
    ctx.restore();
    entity.nameTex.needsUpdate = true;
  }
}
