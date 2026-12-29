import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterId } from '../types';

export interface TravelerPalette {
  id: 'amber' | 'crimson' | 'teal';
  scarfHex: number;
  scarfEmissiveHex: number;
  lanternHex: number;
  lanternHaloCss: string;
}

export const TRAVELER_PALETTES: Record<'amber' | 'crimson' | 'teal', TravelerPalette> = {
  amber: {
    id: 'amber',
    scarfHex: 0xdba058,
    scarfEmissiveHex: 0x6b4316,
    lanternHex: 0xffcf70,
    lanternHaloCss: 'rgba(255, 212, 130, 0.92)',
  },
  crimson: {
    id: 'crimson',
    scarfHex: 0xd97c98,
    scarfEmissiveHex: 0x69263c,
    lanternHex: 0xffbe7a,
    lanternHaloCss: 'rgba(255, 178, 206, 0.92)',
  },
  teal: {
    id: 'teal',
    scarfHex: 0x6ec2c8,
    scarfEmissiveHex: 0x1e565e,
    lanternHex: 0xffe296,
    lanternHaloCss: 'rgba(154, 232, 238, 0.92)',
  },
};

export function pickDistinctTravelerPalettes(
  localOutfit: CharacterId,
  remoteOutfit?: CharacterId | null
): { local: TravelerPalette; remote: TravelerPalette } {
  const local = localOutfit === 'lin' ? TRAVELER_PALETTES.crimson : TRAVELER_PALETTES.amber;
  if (!remoteOutfit) {
    return { local, remote: local.id === 'amber' ? TRAVELER_PALETTES.crimson : TRAVELER_PALETTES.amber };
  }
  let remote = remoteOutfit === 'lin' ? TRAVELER_PALETTES.crimson : TRAVELER_PALETTES.amber;
  if (remote.id === local.id) {
    remote = TRAVELER_PALETTES.teal;
  }
  return { local, remote };
}

export interface LanternTravelerEntity {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  modelHolder: THREE.Group;
  lanternHolder: THREE.Group;
  lanternLight: THREE.PointLight;
  lanternHaloSprite: THREE.Sprite;
  groundGlow: THREE.Mesh;
  scarfMeshes: THREE.Mesh[];
  cloakMeshes: THREE.Mesh[];
  lanternCoreMeshes: THREE.Mesh[];
  scarfTails: Array<{
    mesh: THREE.Mesh;
    positions: Float32Array;
    side: number;
    phase: number;
  }>;
  sitBubbleSprite: THREE.Sprite;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameTex: THREE.CanvasTexture;
  lastRenderedName: string;
  lastPos: THREE.Vector3;
  moveSpeedSmooth: number;
  sitBlend: number;
  palette: TravelerPalette;
}

const TAIL_SEGS = 7;

// Shared async asset cache (loaded once over HTTP/HTTPS; seamlessly falls back to procedural geometry & canvas cloth)
let cachedCloakTex: THREE.Texture | null = null;
let cloakTexPromise: Promise<THREE.Texture> | null = null;
let cachedGlbTemplate: THREE.Group | null = null;
let glbLoadPromise: Promise<THREE.Group | null> | null = null;

function createProceduralFabricTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e243a';
  ctx.fillRect(0, 0, 128, 128);
  // Pixel-cozy woven cloth crosshatch grain
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const weave = ((x >> 1) + (y >> 1)) % 2 === 0;
      const jitter = ((x * 37 + y * 17) % 15) - 7;
      const baseR = (weave ? 36 : 26) + jitter;
      const baseG = (weave ? 42 : 32) + jitter;
      const baseB = (weave ? 66 : 52) + jitter;
      ctx.fillStyle = `rgb(${Math.max(12, baseR)},${Math.max(14, baseG)},${Math.max(24, baseB)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getSharedCloakTexture(): Promise<THREE.Texture> {
  if (cachedCloakTex) return Promise.resolve(cachedCloakTex);
  if (cloakTexPromise) return cloakTexPromise;

  const fallback = createProceduralFabricTexture();
  cachedCloakTex = fallback;

  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    cloakTexPromise = Promise.resolve(fallback);
    return cloakTexPromise;
  }

  cloakTexPromise = new Promise((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      './assets/dreamcore/cloak_fabric.jpg',
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2);
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        cachedCloakTex = tex;
        resolve(tex);
      },
      undefined,
      () => resolve(fallback)
    );
  });
  return cloakTexPromise;
}

function loadSharedTravelerGlb(): Promise<THREE.Group | null> {
  if (cachedGlbTemplate) return Promise.resolve(cachedGlbTemplate);
  if (glbLoadPromise) return glbLoadPromise;
  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    glbLoadPromise = Promise.resolve(null);
    return glbLoadPromise;
  }

  glbLoadPromise = new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      './assets/dreamcore/lantern_traveler.glb',
      (gltf) => {
        cachedGlbTemplate = gltf.scene;
        resolve(gltf.scene);
      },
      undefined,
      () => resolve(null)
    );
  });
  return glbLoadPromise;
}

function createScarfTail(
  palette: TravelerPalette,
  side: number
): { mesh: THREE.Mesh; positions: Float32Array; side: number; phase: number } {
  const positions = new Float32Array(TAIL_SEGS * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i < TAIL_SEGS - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshStandardMaterial({
    color: palette.scarfHex,
    emissive: palette.scarfEmissiveHex,
    emissiveIntensity: 0.34,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, positions, side, phase: side > 0 ? 0.3 : 2.05 };
}

function createSitBubbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 96);

  ctx.fillStyle = 'rgba(22, 26, 56, 0.56)';
  ctx.strokeStyle = 'rgba(255, 224, 152, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(18, 16, 92, 52, 26);
  ctx.fill();
  ctx.stroke();

  // Soft tiny dots / moon sparkle inside bubble
  ctx.fillStyle = '#fff0c4';
  ctx.font = '600 26px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✨ 🌙', 64, 43);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the exclusive "提灯旅人" (Lantern Traveler) avatar for the Firefly Starry Station.
 * Immediately renders a clean procedural Three.js model, then seamlessly upgrades to Blender
 * `lantern_traveler.glb` + Nano Banana `cloak_fabric.jpg` if available over HTTP(S).
 */
export function createLanternTravelerEntity(
  palette: TravelerPalette,
  radialGlowTex: THREE.Texture
): LanternTravelerEntity {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const modelHolder = new THREE.Group();
  bodyGroup.add(modelHolder);

  const lanternHolder = new THREE.Group();
  lanternHolder.position.set(0.35, 0.64, 0.16);
  bodyGroup.add(lanternHolder);

  const scarfMeshes: THREE.Mesh[] = [];
  const cloakMeshes: THREE.Mesh[] = [];
  const lanternCoreMeshes: THREE.Mesh[] = [];

  const fallbackTex = createProceduralFabricTexture();
  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x262e4a,
    map: fallbackTex,
    emissive: 0x10152a,
    emissiveIntensity: 0.28,
    roughness: 0.86,
    metalness: 0.04,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf4ede4,
    emissive: 0x463d48,
    emissiveIntensity: 0.22,
    roughness: 0.45,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: palette.scarfHex,
    emissive: palette.scarfEmissiveHex,
    emissiveIntensity: 0.36,
    roughness: 0.8,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f28,
    roughness: 0.45,
    metalness: 0.62,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: palette.lanternHex,
  });

  // Procedural immediate fallback traveler body (conical cloak + cape + head + hood + scarf)
  const cloakMesh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.86, 12), cloakMat);
  cloakMesh.position.y = 0.46;
  const capeMesh = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.28, 12), cloakMat);
  capeMesh.position.y = 0.80;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), headMat);
  headMesh.position.y = 1.09;
  const hoodMesh = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.26, 10), cloakMat);
  hoodMesh.position.set(0, 1.20, -0.03);
  hoodMesh.rotation.x = -0.25;
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.052, 8, 18), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 0.93;

  modelHolder.add(cloakMesh, capeMesh, headMesh, hoodMesh, scarfRing);
  for (const m of [cloakMesh, capeMesh, headMesh, hoodMesh, scarfRing]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  cloakMeshes.push(cloakMesh, capeMesh, hoodMesh);
  scarfMeshes.push(scarfRing);

  // Procedural immediate fallback small hand-held lantern
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.09, 6), frameMat);
  lCap.position.y = 0.11;
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.04, 6), frameMat);
  lBase.position.y = -0.09;
  const lCore = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.15, 6), coreMat);
  const lHandle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 10), frameMat);
  lHandle.position.y = 0.17;
  lanternHolder.add(lCap, lBase, lCore, lHandle);
  lanternCoreMeshes.push(lCore);

  // Dynamic warm amber lantern PointLight & soft halo sprite
  const lanternLight = new THREE.PointLight(palette.lanternHex, 1.35, 7.5, 1.6);
  lanternLight.position.set(0, 0.02, 0);
  lanternHolder.add(lanternLight);

  const lanternHaloSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialGlowTex,
      color: palette.lanternHex,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  lanternHaloSprite.scale.set(0.92, 0.92, 1);
  lanternHolder.add(lanternHaloSprite);

  // Flowing twin woven scarf tails behind the traveler
  const tailL = createScarfTail(palette, -1);
  const tailR = createScarfTail(palette, 1);
  bodyGroup.add(tailL.mesh, tailR.mesh);
  const scarfTails = [tailL, tailR];

  // Warm amber lantern ground light pool under traveler's feet
  const groundGeo = new THREE.PlaneGeometry(2.15, 2.15);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({
    map: radialGlowTex,
    color: palette.lanternHex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const groundGlow = new THREE.Mesh(groundGeo, groundMat);
  groundGlow.position.y = 0.024;
  group.add(groundGlow);

  // Faint overhead glow bubble shown peacefully while sitting on the station bench
  const sitBubbleSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSitBubbleTexture(),
      transparent: true,
      opacity: 0,
      depthTest: false,
    })
  );
  sitBubbleSprite.scale.set(0.95, 0.72, 1);
  sitBubbleSprite.position.set(0, 2.02, 0);
  sitBubbleSprite.renderOrder = 16;
  sitBubbleSprite.visible = false;
  group.add(sitBubbleSprite);

  // Crisp high-contrast nameplate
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

  const entity: LanternTravelerEntity = {
    group,
    bodyGroup,
    modelHolder,
    lanternHolder,
    lanternLight,
    lanternHaloSprite,
    groundGlow,
    scarfMeshes,
    cloakMeshes,
    lanternCoreMeshes,
    scarfTails,
    sitBubbleSprite,
    nameSprite,
    nameCanvas,
    nameTex,
    lastRenderedName: '',
    lastPos: new THREE.Vector3(),
    moveSpeedSmooth: 0,
    sitBlend: 0,
    palette,
  };

  // Async upgrade: apply Nano Banana cloak fabric texture & Blender lantern_traveler.glb when available
  void Promise.all([loadSharedTravelerGlb(), getSharedCloakTexture()]).then(([glbScene, tex]) => {
    if (glbScene) {
      // Replace procedural body & lantern geometry cleanly with the Blender GLB parts
      const clone = glbScene.clone(true);
      const newCloaks: THREE.Mesh[] = [];
      const newScarves: THREE.Mesh[] = [];
      const newCores: THREE.Mesh[] = [];

      // Detach LanternRoot from clone so we can move it dynamically onto the bench when sitting!
      const glbLantern = clone.getObjectByName('LanternRoot');
      if (glbLantern) {
        glbLantern.parent?.remove(glbLantern);
        glbLantern.position.set(0, 0, 0);
        // Remove procedural lantern meshes (preserve lanternLight & lanternHaloSprite)
        for (let i = lanternHolder.children.length - 1; i >= 0; i--) {
          const ch = lanternHolder.children[i];
          if (ch !== lanternLight && ch !== lanternHaloSprite) {
            lanternHolder.remove(ch);
          }
        }
        lanternHolder.add(glbLantern);
      }

      const classifyMesh = (obj: THREE.Object3D) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const n = obj.name.toLowerCase();
        if (n.includes('cloak') || n.includes('hood')) {
          obj.material = new THREE.MeshStandardMaterial({
            color: 0x2a3352,
            map: tex,
            emissive: 0x10152a,
            emissiveIntensity: 0.26,
            roughness: 0.86,
            metalness: 0.04,
          });
          newCloaks.push(obj);
        } else if (n.includes('scarf')) {
          obj.material = new THREE.MeshStandardMaterial({
            color: entity.palette.scarfHex,
            emissive: entity.palette.scarfEmissiveHex,
            emissiveIntensity: 0.36,
            roughness: 0.82,
          });
          newScarves.push(obj);
        } else if (n.includes('lanterncore')) {
          obj.material = new THREE.MeshBasicMaterial({
            color: entity.palette.lanternHex,
          });
          newCores.push(obj);
        } else if (n.includes('head')) {
          obj.material = new THREE.MeshStandardMaterial({
            color: 0xf4ede4,
            emissive: 0x463d48,
            emissiveIntensity: 0.22,
            roughness: 0.45,
          });
        }
      };

      clone.traverse(classifyMesh);
      if (glbLantern) glbLantern.traverse(classifyMesh);

      modelHolder.clear();
      modelHolder.add(clone);
      entity.cloakMeshes = newCloaks;
      entity.scarfMeshes = newScarves;
      entity.lanternCoreMeshes = newCores;
    } else {
      // Apply Nano Banana texture onto procedural cloak meshes
      for (const m of entity.cloakMeshes) {
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.map = tex;
        mat.needsUpdate = true;
      }
    }
  });

  return entity;
}

export function applyTravelerPalette(entity: LanternTravelerEntity, palette: TravelerPalette): void {
  if (entity.palette.id === palette.id) return;
  entity.palette = palette;
  for (const m of entity.scarfMeshes) {
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.color.setHex(palette.scarfHex);
    mat.emissive.setHex(palette.scarfEmissiveHex);
  }
  for (const tail of entity.scarfTails) {
    const mat = tail.mesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(palette.scarfHex);
    mat.emissive.setHex(palette.scarfEmissiveHex);
  }
  for (const m of entity.lanternCoreMeshes) {
    (m.material as THREE.MeshBasicMaterial).color.setHex(palette.lanternHex);
  }
  entity.lanternLight.color.setHex(palette.lanternHex);
  (entity.lanternHaloSprite.material as THREE.SpriteMaterial).color.setHex(palette.lanternHex);
  (entity.groundGlow.material as THREE.MeshBasicMaterial).color.setHex(palette.lanternHex);
  entity.lastRenderedName = '';
}

export function updateLanternTravelerVisuals(
  entity: LanternTravelerEntity,
  pos: THREE.Vector3,
  yaw: number,
  name: string,
  timeSec: number,
  dt: number,
  surfaceY: number,
  sitting: boolean,
  lanternGlowScale = 1
): void {
  const movedDist = entity.lastPos.distanceTo(pos);
  const instSpeed = dt > 0.0001 ? Math.min(8, movedDist / dt) : 0;
  entity.moveSpeedSmooth += (instSpeed - entity.moveSpeedSmooth) * (1 - Math.exp(-8 * dt));
  entity.lastPos.copy(pos);

  // Smooth blend between standing/walking and cozy bench-seated silhouette
  const targetSit = sitting ? 1 : 0;
  entity.sitBlend += (targetSit - entity.sitBlend) * (1 - Math.exp(-7.5 * dt));
  const sb = entity.sitBlend;

  entity.group.position.copy(pos);
  entity.bodyGroup.rotation.y = yaw;

  // Walking step bob vs calm seated posture
  const moveFactor = Math.min(1, entity.moveSpeedSmooth / 4.2) * (1 - sb);
  const walkBob = Math.abs(Math.sin(timeSec * 8.2)) * 0.055 * moveFactor;
  const breathe = Math.sin(timeSec * 2.1) * 0.015 * (1 - sb * 0.45);
  // Cloak hem sits at local y = 0.03; when seated (pos.y === benchSeatTopY),
  // align body cleanly onto the bench top with gentle seated compression.
  const bodyY = walkBob + breathe - sb * 0.025;
  entity.bodyGroup.position.y = bodyY;
  entity.modelHolder.scale.set(1 + sb * 0.04, 1 - sb * 0.12, 1 + sb * 0.04);
  entity.modelHolder.rotation.x = moveFactor * 0.06 + sb * 0.03;

  // Lantern gently swings while walking, and rests flush on top of the bench seat beside the traveler when sitting.
  // Lantern base bottom sits at local y = -0.11 in lanternHolder, so seatedLanternY = 0.11 - bodyY -> lampBottomY === benchSeatTopY.
  const lanternSwing = Math.sin(timeSec * 4.4) * 0.06 * (0.3 + moveFactor);
  const lx = THREE.MathUtils.lerp(0.35, 0.47, sb);
  const standLanternY = 0.64 + Math.sin(timeSec * 2.6) * 0.02;
  const seatedLanternY = 0.11 - bodyY;
  const ly = THREE.MathUtils.lerp(standLanternY, seatedLanternY, sb);
  const lz = THREE.MathUtils.lerp(0.16, 0.06, sb);
  entity.lanternHolder.position.set(lx, ly, lz);
  entity.lanternHolder.rotation.z = lanternSwing * (1 - sb);

  // Warm candlelight flicker (scaled down subtly during bright spring daylight)
  const flicker = 0.92 + Math.sin(timeSec * 5.3) * 0.05 + Math.sin(timeSec * 11.7) * 0.03;
  entity.lanternLight.intensity = 1.32 * flicker * lanternGlowScale;
  (entity.lanternHaloSprite.material as THREE.SpriteMaterial).opacity =
    0.62 * flicker * (0.35 + 0.65 * lanternGlowScale);

  // Dynamic flowing scarf tails behind traveler
  for (const tail of entity.scarfTails) {
    const arr = tail.positions;
    const baseX = tail.side * 0.09;
    const baseY = 0.92 - sb * 0.10;
    const baseZ = THREE.MathUtils.lerp(-0.18, -0.14, sb);
    for (let s = 0; s < TAIL_SEGS; s++) {
      const f = s / (TAIL_SEGS - 1);
      const hw = 0.048 - f * 0.014;
      const sway =
        Math.sin(timeSec * (2.6 + moveFactor * 3.8) - f * 3.4 + tail.phase) *
        (0.035 + f * (0.08 + moveFactor * 0.19)) *
        (1 - sb * 0.65);
      const cx = baseX + tail.side * f * 0.08 + sway;
      const cy = baseY - f * (0.58 - moveFactor * 0.22 - sb * 0.08);
      const cz = baseZ - f * (0.18 * (1 - sb * 0.6) + moveFactor * 0.48);
      const idx = s * 6;
      arr[idx] = cx - hw;
      arr[idx + 1] = cy;
      arr[idx + 2] = cz;
      arr[idx + 3] = cx + hw;
      arr[idx + 4] = cy;
      arr[idx + 5] = cz;
    }
    (tail.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  // Warm lantern pool projected on the surface beneath the lantern
  const heightAboveSurface = Math.max(0, pos.y - surfaceY);
  const worldOffX = Math.sin(yaw) * lz + Math.cos(yaw) * lx;
  const worldOffZ = Math.cos(yaw) * lz - Math.sin(yaw) * lx;
  entity.groundGlow.position.set(worldOffX * 0.55, surfaceY - pos.y + 0.026, worldOffZ * 0.55);
  const gScale = Math.max(0.42, (1.0 - heightAboveSurface * 0.14) * (0.96 + 0.06 * flicker));
  entity.groundGlow.scale.setScalar(gScale);
  (entity.groundGlow.material as THREE.MeshBasicMaterial).opacity =
    0.34 * flicker * gScale * lanternGlowScale;

  // Faint overhead glow bubble when resting on the bench
  entity.sitBubbleSprite.visible = sb > 0.2;
  if (entity.sitBubbleSprite.visible) {
    const bubbleAlpha = Math.max(0, (sb - 0.2) / 0.8) * (0.52 + 0.2 * Math.sin(timeSec * 1.9));
    (entity.sitBubbleSprite.material as THREE.SpriteMaterial).opacity = bubbleAlpha;
    entity.sitBubbleSprite.position.y = 1.96 - sb * 0.10 + Math.sin(timeSec * 1.8) * 0.05;
  }

  // Crisp nameplate
  entity.nameSprite.position.y = 1.72 - sb * 0.14;
  const cleanName = (name || '旅人').slice(0, 14);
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

    ctx.fillStyle = 'rgba(13, 15, 34, 0.84)';
    ctx.strokeStyle = entity.palette.lanternHaloCss;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 23);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = 'rgba(4, 3, 14, 0.92)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#fff9ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName, 160, py + ph * 0.52);
    ctx.restore();
    entity.nameTex.needsUpdate = true;
  }
}
