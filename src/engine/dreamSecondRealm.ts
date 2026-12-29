import * as THREE from 'three';
import type { DreamPlatform } from './dreamSceneBuilder';

export interface StationLampEntity {
  index: number;
  group: THREE.Group;
  position: THREE.Vector3;
  light: THREE.PointLight;
  orbMat: THREE.MeshBasicMaterial;
  haloSprite: THREE.Sprite;
  chimePivot: THREE.Group;
  hitMesh: THREE.Mesh;
  bright: boolean;
  swayTimer: number;
}

export interface StationBenchEntity {
  group: THREE.Group;
  position: THREE.Vector3;
  seats: Array<{ x: number; y: number; z: number; yaw: number }>;
  hitMesh: THREE.Mesh;
  twinGlowSprite: THREE.Sprite;
}

export interface TrainBellEntity {
  group: THREE.Group;
  position: THREE.Vector3;
  bellPivot: THREE.Group;
  haloSprite: THREE.Sprite;
  hitMesh: THREE.Mesh;
  ringTimer: number;
}

export interface StarryTrainEntity {
  group: THREE.Group;
  active: boolean;
  progress: number;
  durationSec: number;
  nextAutoInSec: number;
  dustPoints: THREE.Points;
  dustOffsets: Float32Array;
}

export interface ReturnRiftEntity {
  group: THREE.Group;
  position: THREE.Vector3;
  archOuterMat: THREE.MeshBasicMaterial;
  archInnerMat: THREE.MeshBasicMaterial;
  veilMat: THREE.ShaderMaterial;
  puddleMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  dustPoints: THREE.Points;
  dustBase: Float32Array;
  dustMat: THREE.PointsMaterial;
  hitMesh: THREE.Mesh;
  revealAmount: number;
  daffodilStems?: Array<{
    pivot: THREE.Object3D;
    baseRotZ: number;
    baseRotX: number;
    phase: number;
    speed: number;
  }>;
  daffodilMotes?: Array<{
    sprite: THREE.Sprite;
    progress: number;
    speed: number;
    baseX: number;
    baseY: number;
    phase: number;
    baseScale: number;
  }>;
  daffodilGlowMesh?: THREE.Mesh;
}

export interface FireflyStationRealm {
  group: THREE.Group;
  platforms: DreamPlatform[];
  getSupportY: (x: number, z: number, prevY: number) => number;
  skyUniforms: { uTime: { value: number } };
  waterUniforms: { uTime: { value: number } };
  fireflies: Array<{
    sprite: THREE.Sprite;
    base: THREE.Vector3;
    phase: number;
    speed: number;
    baseScale: number;
  }>;
  lamps: StationLampEntity[];
  bench: StationBenchEntity;
  trainBell: TrainBellEntity;
  starryTrain: StarryTrainEntity;
  returnRift: ReturnRiftEntity;
  meadowRift: ReturnRiftEntity;
  spawnPos: THREE.Vector3;
  returnFromMeadowPos: THREE.Vector3;
  maxRadius: number;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
}

function createPixelPlatformTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#24223a';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle cozy stone/timber tile grid with gentle wear
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 256; x += 32) {
      const ox = (y / 16) % 2 === 0 ? 0 : 16;
      const shade = ((x * 13 + y * 29) % 14) - 7;
      ctx.fillStyle = `rgb(${39 + shade}, ${36 + shade}, ${60 + shade})`;
      ctx.fillRect((x + ox) % 256, y, 30, 14);
      ctx.strokeStyle = 'rgba(14, 13, 28, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect((x + ox) % 256 + 0.5, y + 0.5, 30, 14);
    }
  }
  // Subtle warm yellow tactile safety edge strip along front edge
  ctx.fillStyle = 'rgba(214, 172, 102, 0.34)';
  ctx.fillRect(0, 4, 256, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStationSignTexture(titleZh: string, subId: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b203a';
  ctx.fillRect(0, 0, 384, 160);
  ctx.strokeStyle = '#d4aa6a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 368, 144);
  ctx.strokeStyle = 'rgba(255, 232, 178, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 352, 128);

  ctx.fillStyle = '#fff1cc';
  ctx.font = '700 32px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleZh, 192, 64);

  ctx.fillStyle = '#c8d4f4';
  ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(subId, 192, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Second Hidden Dream Realm: "🌌 萤火虫星空站台" (Firefly Starry Station).
 */
export function buildFireflyStationRealm(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture
): FireflyStationRealm {
  const group = new THREE.Group();
  const platforms: DreamPlatform[] = [];

  // 1. Deep Indigo Starry Night Sky Dome with soft Milky Way band
  const skyUniforms = { uTime: { value: 0 } };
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
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.25, 1.0);

        vec3 cHorizon = vec3(0.11, 0.14, 0.29); // calm deep indigo horizon
        vec3 cMid     = vec3(0.06, 0.09, 0.22); // serene starry navy
        vec3 cZenith  = vec3(0.03, 0.045, 0.13); // deep night zenith

        vec3 col = mix(cHorizon, cMid, smoothstep(-0.06, 0.30, h));
        col = mix(col, cZenith, smoothstep(0.28, 0.90, h));

        // Soft glowing diagonal Milky Way star-band across the northern horizon
        float band = exp(-pow((d.x * 0.42 + d.y * 0.62 + d.z * 0.28 - 0.14), 2.0) * 10.5);
        col += vec3(0.16, 0.20, 0.38) * band * smoothstep(-0.04, 0.28, h) * 0.55;

        // Subtle warm crescent moon glow
        vec3 moonDir = normalize(vec3(-0.36, 0.32, -0.88));
        float mAmt = max(0.0, dot(d, moonDir));
        col += vec3(0.95, 0.84, 0.62) * pow(mAmt, 16.0) * 0.16;
        col += vec3(1.0, 0.95, 0.84) * smoothstep(0.9968, 0.9993, mAmt) * 0.38;

        // Crisp twinkling stars
        if (h > -0.04) {
          vec2 sg = floor(vec2(atan(d.z, d.x) * 120.0, asin(clamp(h, -0.99, 0.99)) * 120.0));
          float r = hash21(sg);
          if (r > 0.975) {
            float tw = 0.48 + 0.52 * sin(uTime * (1.4 + r * 3.0) + r * 58.0);
            float warm = step(0.988, r);
            vec3 starCol = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.90, 0.68), warm);
            col += starCol * tw * smoothstep(-0.02, 0.20, h) * 0.72;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(155, 42, 28), skyMat);
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // 2. Reflective Shallow Mirror-Water Floor (underneath the railway tracks & surrounding the station)
  const waterUniforms = { uTime: { value: 0 } };
  const waterGeo = new THREE.PlaneGeometry(230, 230, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 viewVec = cameraPosition - vWorldPos;
        float dist = length(viewVec);
        vec3 V = normalize(viewVec);

        // Gentle shallow-water ripple normal perturbation
        float w1 = sin(vWorldPos.x * 0.9 + uTime * 0.85) * cos(vWorldPos.z * 0.85 - uTime * 0.65);
        float w2 = cos((vWorldPos.x - vWorldPos.z) * 0.55 + uTime * 0.55);
        vec3 N = normalize(vec3((w1 + w2) * 0.035, 1.0, (w1 - w2) * 0.035));
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);

        vec3 deepWater = vec3(0.055, 0.08, 0.185);
        vec3 skyRefl   = vec3(0.12, 0.16, 0.34);
        vec3 col = mix(deepWater, skyRefl, clamp(0.28 + fresnel * 0.58, 0.0, 0.92));

        // Subtle star glints mirrored on the dark shallow water
        vec2 cell = floor(vWorldPos.xz * 0.72);
        float rnd = hash21(cell);
        if (rnd > 0.946) {
          float tw = 0.45 + 0.55 * sin(uTime * (1.5 + rnd * 2.5) + rnd * 42.0);
          col += vec3(0.95, 0.86, 0.64) * tw * 0.28 * (1.0 - smoothstep(12.0, 62.0, dist));
        }

        // Soft warm amber water reflection near the station platform streetlights
        float nearDeck = exp(-pow((vWorldPos.z + 4.4) * 0.32, 2.0)) * exp(-pow(vWorldPos.x * 0.095, 2.0));
        col += vec3(0.95, 0.68, 0.32) * nearDeck * (0.14 + 0.04 * w1);

        float fogF = 1.0 - exp(-0.00022 * dist * dist);
        vec3 fogCol = vec3(0.09, 0.12, 0.25);
        col = mix(col, fogCol, clamp(fogF, 0.0, 0.94));
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0;
  waterMesh.renderOrder = -1;
  group.add(waterMesh);

  // 3. Mirror Shallow-Water Railway Tracks (foreground track at z = -5.4 & horizon starry train track at z = -15.2)
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x352928,
    roughness: 0.85,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x9fb4da,
    emissive: 0x3a4d7c,
    emissiveIntensity: 0.28,
    roughness: 0.3,
    metalness: 0.75,
  });

  const buildTrackLine = (zCenter: number, spanHalfX: number, stepX: number) => {
    const railGeo = new THREE.BoxGeometry(spanHalfX * 2, 0.055, 0.065);
    const r1 = new THREE.Mesh(railGeo, railMat);
    r1.position.set(0, 0.05, zCenter - 0.68);
    const r2 = new THREE.Mesh(railGeo, railMat);
    r2.position.set(0, 0.05, zCenter + 0.68);
    group.add(r1, r2);

    const sleeperGeo = new THREE.BoxGeometry(0.24, 0.06, 1.92);
    for (let x = -spanHalfX; x <= spanHalfX; x += stepX) {
      const sl = new THREE.Mesh(sleeperGeo, sleeperMat);
      sl.position.set(x, 0.025, zCenter);
      group.add(sl);
    }
  };
  buildTrackLine(-5.4, 48, 1.35);
  buildTrackLine(-15.2, 82, 2.2);

  // 4. Cozy Elevated Station Platform (x in [-11.5, +11.5], z in [-3.4, +3.6], topY = 0.28)
  const DECK_MIN_X = -11.5;
  const DECK_MAX_X = 11.5;
  const DECK_MIN_Z = -3.4;
  const DECK_MAX_Z = 3.6;
  const DECK_TOP_Y = 0.28;

  const deckTex = createPixelPlatformTexture();
  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    color: 0xd0d4ea,
    roughness: 0.82,
    metalness: 0.06,
  });
  const deckSideMat = new THREE.MeshStandardMaterial({
    color: 0x25233b,
    roughness: 0.86,
  });
  const trimBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc89e64,
    emissive: 0x4f3514,
    emissiveIntensity: 0.22,
    roughness: 0.4,
    metalness: 0.52,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x45312c,
    emissive: 0x1a100e,
    emissiveIntensity: 0.16,
    roughness: 0.78,
  });

  const deckW = DECK_MAX_X - DECK_MIN_X;
  const deckD = DECK_MAX_Z - DECK_MIN_Z;
  const deckCx = (DECK_MIN_X + DECK_MAX_X) * 0.5;
  const deckCz = (DECK_MIN_Z + DECK_MAX_Z) * 0.5;

  const deckMesh = new THREE.Mesh(
    new THREE.BoxGeometry(deckW, DECK_TOP_Y, deckD),
    [deckSideMat, deckSideMat, deckMat, deckSideMat, deckSideMat, deckSideMat]
  );
  deckMesh.position.set(deckCx, DECK_TOP_Y * 0.5, deckCz);
  group.add(deckMesh);

  // Subtle brass front & back coping rails along the platform
  const edgeGeo = new THREE.BoxGeometry(deckW + 0.08, 0.04, 0.08);
  const frontEdge = new THREE.Mesh(edgeGeo, trimBrassMat);
  frontEdge.position.set(deckCx, DECK_TOP_Y + 0.01, DECK_MIN_Z + 0.04);
  group.add(frontEdge);

  // Cozy Vintage Wooden Shelter Canopy behind the central bench
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(0, DECK_TOP_Y, 1.45);
  const pillarGeo = new THREE.CylinderGeometry(0.065, 0.075, 3.0, 10);
  for (const px of [-3.2, 3.2]) {
    const pil = new THREE.Mesh(pillarGeo, walnutMat);
    pil.position.set(px, 1.5, 0.75);
    canopyGroup.add(pil);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.16, 2.5), walnutMat);
  roof.position.set(0, 3.05, 0.25);
  roof.rotation.x = 0.08;
  canopyGroup.add(roof);
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(7.68, 0.06, 0.08), trimBrassMat);
  roofTrim.position.set(0, 2.94, -0.96);
  canopyGroup.add(roofTrim);

  // Vintage overhead hanging station board under the canopy
  const boardTex = createStationSignTexture('🌌 萤火虫星空站台', 'Stasiun Bintang Kunang-kunang');
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.05, 0.08),
    new THREE.MeshStandardMaterial({
      map: boardTex,
      emissive: 0x3b3352,
      emissiveIntensity: 0.35,
      roughness: 0.45,
    })
  );
  boardMesh.position.set(0, 2.38, -0.62);
  canopyGroup.add(boardMesh);
  group.add(canopyGroup);

  // 5. 4 Warm Amber Vintage Streetlights with Hanging Railway Wind Chimes
  const lamps: StationLampEntity[] = [];
  const lampXs = [-8.4, -3.1, 3.1, 8.4];
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262535,
    roughness: 0.46,
    metalness: 0.64,
  });
  const lampHitGeo = new THREE.CylinderGeometry(0.85, 0.85, 3.3, 10);
  const invisibleHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  lampXs.forEach((lx, i) => {
    const lGroup = new THREE.Group();
    const pos = new THREE.Vector3(lx, DECK_TOP_Y, DECK_MIN_Z + 0.48);
    lGroup.position.copy(pos);

    // Tall iron lamppost + pedestal + curved bracket arm
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.32, 10), ironMat);
    base.position.y = 0.16;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 3.15, 10), ironMat);
    pole.position.y = 1.62;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.62), ironMat);
    arm.position.set(0, 3.14, -0.26);
    lGroup.add(base, pole, arm);

    // Warm Amber Lantern Housing
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), ironMat);
    cap.position.set(0, 3.04, -0.52);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    const orb = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.24, 6), orbMat);
    orb.position.set(0, 2.86, -0.52);
    const lBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.06, 6), ironMat);
    lBot.position.set(0, 2.72, -0.52);
    lGroup.add(cap, orb, lBot);

    // Warm Amber PointLight casting cozy glow onto platform & nearby mirror water
    const light = new THREE.PointLight(0xffbe62, 1.55, 11.5, 1.65);
    light.position.set(0, 2.75, -0.55);
    lGroup.add(light);

    const haloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: 0xffc86b,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    haloSprite.scale.set(2.1, 2.1, 1);
    haloSprite.position.set(0, 2.86, -0.52);
    lGroup.add(haloSprite);

    // Delicate Hanging Glass Railway Wind Chime suspended under bracket
    const chimePivot = new THREE.Group();
    chimePivot.position.set(0, 3.1, -0.18);
    const bellGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      new THREE.MeshPhysicalMaterial({
        color: 0xbcecff,
        emissive: 0x72b6f0,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        transparent: true,
        opacity: 0.72,
      })
    );
    bellGlass.position.y = -0.22;
    const tagPaper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.08, 0.26),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffe4a8 : 0xffc4e2,
        side: THREE.DoubleSide,
      })
    );
    tagPaper.position.y = -0.45;
    chimePivot.add(bellGlass, tagPaper);
    lGroup.add(chimePivot);

    const hitMesh = new THREE.Mesh(lampHitGeo, invisibleHitMat);
    hitMesh.position.set(0, 1.65, -0.2);
    hitMesh.userData = { interactType: 'station_lamp', index: i };
    lGroup.add(hitMesh);

    group.add(lGroup);
    lamps.push({
      index: i,
      group: lGroup,
      position: pos,
      light,
      orbMat,
      haloSprite,
      chimePivot,
      hitMesh,
      bright: false,
      swayTimer: 0,
    });
  });

  // 6. Cozy 2-Seat Station Bench (faces -Z mirror-water tracks & horizon Starry Train!)
  const benchGroup = new THREE.Group();
  const benchPos = new THREE.Vector3(0, DECK_TOP_Y, -0.55);
  benchGroup.position.copy(benchPos);

  const seatPlank = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.11, 0.68), walnutMat);
  seatPlank.position.set(0, 0.44, 0);
  const backPlank = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.56, 0.1), walnutMat);
  backPlank.position.set(0, 0.78, 0.28);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.64), trimBrassMat);
  armL.position.set(-1.26, 0.58, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.64), trimBrassMat);
  armR.position.set(1.26, 0.58, 0);
  const legGeo = new THREE.BoxGeometry(0.1, 0.44, 0.56);
  const legL = new THREE.Mesh(legGeo, ironMat);
  legL.position.set(-1.05, 0.22, 0);
  const legR = new THREE.Mesh(legGeo, ironMat);
  legR.position.set(1.05, 0.22, 0);
  benchGroup.add(seatPlank, backPlank, armL, armR, legL, legR);

  // Subtle warm twin-star harmony glow sprite shown when both players sit together!
  const twinGlowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialGlowTex,
      color: 0xffe4a0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  twinGlowSprite.scale.set(1.4, 1.4, 1);
  twinGlowSprite.position.set(0, 1.68, 0);
  benchGroup.add(twinGlowSprite);

  const benchHit = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.25, 1.15), invisibleHitMat);
  benchHit.position.set(0, 0.6, 0);
  benchHit.userData = { interactType: 'station_bench' };
  benchGroup.add(benchHit);
  group.add(benchGroup);

  const bench: StationBenchEntity = {
    group: benchGroup,
    position: benchPos,
    seats: [
      { x: -0.62, y: DECK_TOP_Y + 0.16, z: -0.62, yaw: Math.PI },
      { x: 0.62, y: DECK_TOP_Y + 0.16, z: -0.62, yaw: Math.PI },
    ],
    hitMesh: benchHit,
    twinGlowSprite,
  };

  // 7. Station Starlight Summoning Wind Bell Post (ring to summon the Starry Glass Train!)
  const bellGroup = new THREE.Group();
  const bellPos = new THREE.Vector3(5.9, DECK_TOP_Y, -1.9);
  bellGroup.position.copy(bellPos);

  const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.35, 10), walnutMat);
  bPost.position.y = 1.175;
  const bArm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.06), trimBrassMat);
  bArm.position.set(-0.34, 2.25, 0);
  bellGroup.add(bPost, bArm);

  const bellPivot = new THREE.Group();
  bellPivot.position.set(-0.68, 2.22, 0);
  const bellDome = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.24, 14),
    new THREE.MeshStandardMaterial({
      color: 0xffdf8c,
      emissive: 0xc28a2e,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.72,
    })
  );
  bellDome.position.y = -0.22;
  const bellStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xffe8a8, side: THREE.DoubleSide })
  );
  bellStrip.position.y = -0.52;
  bellPivot.add(bellDome, bellStrip);
  bellGroup.add(bellPivot);

  const bellHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialGlowTex,
      color: 0xffe494,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  bellHalo.scale.set(1.25, 1.25, 1);
  bellHalo.position.set(-0.68, 1.98, 0);
  bellGroup.add(bellHalo);

  const bellHit = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.5, 10), invisibleHitMat);
  bellHit.position.set(-0.32, 1.25, 0);
  bellHit.userData = { interactType: 'train_bell' };
  bellGroup.add(bellHit);
  group.add(bellGroup);

  const trainBell: TrainBellEntity = {
    group: bellGroup,
    position: bellPos,
    bellPivot,
    haloSprite: bellHalo,
    hitMesh: bellHit,
    ringTimer: 0,
  };

  // 8. Luminous Glass Starry Train Easter Egg (glides along horizon mirror track z = -15.2)
  const starryTrain = buildStarryGlassTrain(radialGlowTex);
  group.add(starryTrain.group);

  // 9. Breathing Warm-Yellow Fireflies (78 gentle sprites drifting around platform & tracks)
  const fireflies: FireflyStationRealm['fireflies'] = [];
  const ffColors = [0xffe796, 0xffca64, 0xfff4c6];
  for (let i = 0; i < 78; i++) {
    const mat = new THREE.SpriteMaterial({
      map: radialGlowTex,
      color: ffColors[i % ffColors.length],
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const fx = (Math.random() - 0.5) * 30;
    const fy = 0.55 + Math.random() * 4.4;
    const fz = -9.5 + Math.random() * 16.5;
    const baseScale = 0.16 + Math.random() * 0.2;
    sp.position.set(fx, fy, fz);
    sp.scale.set(baseScale, baseScale, 1);
    group.add(sp);
    fireflies.push({
      sprite: sp,
      base: new THREE.Vector3(fx, fy, fz),
      phase: Math.random() * Math.PI * 2,
      speed: 0.55 + Math.random() * 0.65,
      baseScale,
    });
  }

  // 10. Quiet Return Rift at the western platform edge beside an old weathered sign & mirror puddle
  const returnPos = new THREE.Vector3(-10.4, DECK_TOP_Y, -0.35);
  const returnRift = buildQuietPuddleReturnRift(radialGlowTex, rippleRingTex, returnPos, walnutMat, ironMat);
  group.add(returnRift.group);

  // 11. Hidden Forward Meadow Rift tucked behind a weathered trackside sign beside the distant eastern rails
  const meadowPos = new THREE.Vector3(13.8, 0, -6.45);
  const meadowRift = buildTracksideMeadowRift(
    radialGlowTex,
    rippleRingTex,
    meadowPos,
    walnutMat,
    ironMat
  );
  group.add(meadowRift.group);

  // Clean rectangular platform height resolver
  const getSupportY = (x: number, z: number, prevY: number): number => {
    if (
      x >= DECK_MIN_X &&
      x <= DECK_MAX_X &&
      z >= DECK_MIN_Z &&
      z <= DECK_MAX_Z &&
      prevY >= DECK_TOP_Y - 0.34
    ) {
      return DECK_TOP_Y;
    }
    return 0;
  };

  return {
    group,
    platforms,
    getSupportY,
    skyUniforms,
    waterUniforms,
    fireflies,
    lamps,
    bench,
    trainBell,
    starryTrain,
    returnRift,
    meadowRift,
    spawnPos: new THREE.Vector3(0, DECK_TOP_Y, 1.35),
    returnFromMeadowPos: new THREE.Vector3(9.6, DECK_TOP_Y, -1.15),
    maxRadius: 24,
    backgroundHex: 0x0a1024,
    fogHex: 0x0e1530,
    fogDensity: 0.0105,
  };
}

function buildStarryGlassTrain(radialGlowTex: THREE.Texture): StarryTrainEntity {
  const group = new THREE.Group();
  group.visible = false;
  group.position.set(-84, 0.15, -15.2);

  const glassBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x8cc8ff,
    emissive: 0x3b68c8,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.64,
  });
  const roofMat = new THREE.MeshBasicMaterial({
    color: 0xdbeeff,
    transparent: true,
    opacity: 0.85,
  });
  const windowMat = new THREE.MeshBasicMaterial({
    color: 0xffe49c,
  });
  const trimGoldMat = new THREE.MeshBasicMaterial({
    color: 0xffd478,
    transparent: true,
    opacity: 0.85,
  });

  // Locomotive (front at +X) + 4 translucent starry passenger carriages trailing toward -X
  const carCount = 5;
  for (let c = 0; c < carCount; c++) {
    const car = new THREE.Group();
    const xOff = -c * 6.4;
    car.position.set(xOff, 0, 0);

    const isLoco = c === 0;
    const len = isLoco ? 5.6 : 5.8;
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 1.85, 1.68), glassBodyMat);
    body.position.y = 1.15;
    car.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 0.12, 0.18, 1.76), roofMat);
    roof.position.y = 2.12;
    car.add(roof);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.1, 1.72), trimGoldMat);
    stripe.position.y = 0.56;
    car.add(stripe);

    // Warm glowing cabin windows along both sides
    const winCount = isLoco ? 3 : 4;
    for (let w = 0; w < winCount; w++) {
      const wx = -len * 0.34 + (w / Math.max(1, winCount - 1)) * (len * 0.68);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.64, 1.73), windowMat);
      win.position.set(wx, 1.32, 0);
      car.add(win);
    }

    if (isLoco) {
      // Headlight beam & soft warm headlight flare at front nose
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.9, 12), glassBodyMat);
      nose.rotation.z = Math.PI / 2;
      nose.position.set(len * 0.5 + 0.3, 1.08, 0);
      car.add(nose);

      const headGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: radialGlowTex,
          color: 0xffe8a6,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      headGlow.scale.set(3.8, 3.8, 1);
      headGlow.position.set(len * 0.5 + 0.85, 1.12, 0);
      car.add(headGlow);
    }

    group.add(car);
  }

  // Golden stardust particle ribbon trailing behind the Starry Glass Train
  const dustCount = 90;
  const dustPos = new Float32Array(dustCount * 3);
  const dustOffsets = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const ox = -Math.random() * 44;
    const oy = 0.4 + Math.random() * 2.8;
    const oz = (Math.random() - 0.5) * 2.6;
    dustOffsets[i * 3] = ox;
    dustOffsets[i * 3 + 1] = oy;
    dustOffsets[i * 3 + 2] = oz;
    dustPos[i * 3] = ox;
    dustPos[i * 3 + 1] = oy;
    dustPos[i * 3 + 2] = oz;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      size: 0.48,
      map: radialGlowTex,
      color: 0xffe494,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(dustPoints);

  return {
    group,
    active: false,
    progress: 0,
    durationSec: 15.5,
    nextAutoInSec: 26 + Math.random() * 14, // first poetic pass soon after arrival, then 60-90s
    dustPoints,
    dustOffsets,
  };
}

function buildQuietPuddleReturnRift(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture,
  position: THREE.Vector3,
  walnutMat: THREE.Material,
  ironMat: THREE.Material
): ReturnRiftEntity {
  const group = new THREE.Group();
  group.position.copy(position);
  group.rotation.y = Math.PI * 0.5;

  // Old weathered wooden station sign beside the shallow reflection puddle
  const signPost = new THREE.Group();
  signPost.position.set(1.38, 0, -0.35);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.95, 8), ironMat);
  post.position.y = 0.975;
  const oldBoard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 0.06), walnutMat);
  oldBoard.position.y = 1.72;
  oldBoard.rotation.z = -0.06;
  signPost.add(post, oldBoard);
  group.add(signPost);

  // Quiet mirror-lake puddle lying calmly on the western platform end
  const puddleGeo = new THREE.CircleGeometry(1.35, 28);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshBasicMaterial({
    color: 0x5c5aa8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const puddleMesh = new THREE.Mesh(puddleGeo, puddleMat);
  puddleMesh.position.y = 0.015;
  group.add(puddleMesh);

  const ringGeo = new THREE.PlaneGeometry(2.8, 2.8);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      map: rippleRingTex,
      color: 0x9cd8ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ringMesh.position.y = 0.024;
  group.add(ringMesh);

  // Subtle proximity-revealed mirror-lake reflection arch
  const archCurve = new THREE.EllipseCurve(0, 0, 1.1, 2.2, 0, Math.PI, false, 0);
  const pts = archCurve.getPoints(30).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const path3 = new THREE.CatmullRomCurve3(pts);

  const archOuterMat = new THREE.MeshBasicMaterial({
    color: 0xa6b4ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Mesh(new THREE.TubeGeometry(path3, 30, 0.036, 8, false), archOuterMat));

  const archInnerMat = new THREE.MeshBasicMaterial({
    color: 0x9ef0ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const inner = new THREE.Mesh(new THREE.TubeGeometry(path3, 26, 0.018, 8, false), archInnerMat);
  inner.scale.set(0.92, 0.94, 1);
  group.add(inner);

  const veilShape = new THREE.Shape();
  veilShape.absellipse(0, 0, 1.04, 2.12, 0, Math.PI, false, 0);
  veilShape.lineTo(-1.04, 0);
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
        vec2 n = vec2(vPos.x / 1.04, vPos.y / 2.12);
        float edge = smoothstep(1.0, 0.34, length(n));
        float wave = 0.55 + 0.45 * sin(vPos.y * 4.4 - uTime * 2.0);
        vec3 col = mix(vec3(0.46, 0.34, 0.78), vec3(0.56, 0.88, 1.0), wave * 0.55);
        gl_FragColor = vec4(col, edge * (0.24 + 0.20 * wave) * uReveal);
      }
    `,
  });
  group.add(new THREE.Mesh(new THREE.ShapeGeometry(veilShape, 26), veilMat));

  const dustCount = 20;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = (Math.random() - 0.5) * 1.7;
    const y = Math.random() * 2.1;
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
    size: 0.20,
    map: radialGlowTex,
    color: 0xaef2ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.5, 1.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.y = 1.15;
  hitMesh.userData = { interactType: 'return_rift' };
  group.add(hitMesh);

  return {
    group,
    position: position.clone(),
    archOuterMat,
    archInnerMat,
    veilMat,
    puddleMat,
    ringMesh,
    dustPoints,
    dustBase,
    dustMat,
    hitMesh,
    revealAmount: 0,
  };
}

function buildTracksideMeadowRift(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture,
  position: THREE.Vector3,
  walnutMat: THREE.Material,
  ironMat: THREE.Material
): ReturnRiftEntity {
  const group = new THREE.Group();
  group.position.copy(position);
  // Face gently back toward the eastern station platform & foreground rails
  group.lookAt(5.5, 0.28, -2.2);

  // Weathered old wooden railway milepost/station sign shielding the subtle rift from afar
  const signPost = new THREE.Group();
  signPost.position.set(-0.22, 0, 0.72);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.054, 1.88, 8), ironMat);
  post.position.y = 0.94;
  const oldBoard = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.48, 0.06), walnutMat);
  oldBoard.position.y = 1.62;
  oldBoard.rotation.z = 0.07;
  oldBoard.rotation.y = 0.14;
  signPost.add(post, oldBoard);
  group.add(signPost);

  // Subtle warm spring-gold water reflection pool behind the weathered sign
  const puddleGeo = new THREE.CircleGeometry(1.25, 26);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshBasicMaterial({
    color: 0x4b6a64,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const puddleMesh = new THREE.Mesh(puddleGeo, puddleMat);
  puddleMesh.position.y = 0.016;
  group.add(puddleMesh);

  const ringGeo = new THREE.PlaneGeometry(2.5, 2.5);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      map: rippleRingTex,
      color: 0xffe48e,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ringMesh.position.y = 0.025;
  group.add(ringMesh);

  // Proximity-revealed gossamer spring-lake hairline fissure (completely invisible at rest!)
  const archCurve = new THREE.EllipseCurve(0, 0, 0.98, 2.12, 0, Math.PI, false, 0);
  const pts = archCurve.getPoints(30).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const path3 = new THREE.CatmullRomCurve3(pts);

  const archOuterMat = new THREE.MeshBasicMaterial({
    color: 0x8ec8f6,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Mesh(new THREE.TubeGeometry(path3, 30, 0.032, 8, false), archOuterMat));

  const archInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffe27a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const inner = new THREE.Mesh(new THREE.TubeGeometry(path3, 26, 0.016, 8, false), archInnerMat);
  inner.scale.set(0.92, 0.94, 1);
  group.add(inner);

  const veilShape = new THREE.Shape();
  veilShape.absellipse(0, 0, 0.92, 2.04, 0, Math.PI, false, 0);
  veilShape.lineTo(-0.92, 0);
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
        vec2 n = vec2(vPos.x / 0.92, vPos.y / 2.04);
        float edge = smoothstep(1.0, 0.30, length(n));
        float wave = 0.55 + 0.45 * sin(vPos.y * 4.5 - uTime * 2.1);
        vec3 lakeSky = vec3(0.36, 0.72, 0.88);
        vec3 daffGold = vec3(1.0, 0.88, 0.44);
        vec3 col = mix(lakeSky, daffGold, wave * 0.52);
        gl_FragColor = vec4(col, edge * (0.22 + 0.20 * wave) * uReveal);
      }
    `,
  });
  group.add(new THREE.Mesh(new THREE.ShapeGeometry(veilShape, 26), veilMat));

  const dustCount = 22;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = (Math.random() - 0.5) * 1.55;
    const y = Math.random() * 2.0;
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
    color: 0xffe88c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.4, 1.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.y = 1.15;
  hitMesh.userData = { interactType: 'meadow_rift' };
  group.add(hitMesh);

  // Subtle natural clue: a small cluster of golden daffodils & swaying spring grass blades
  // peeking gently out on the platform-facing (+Z) side of the weathered trackside sign
  const daffodilStems: NonNullable<ReturnRiftEntity['daffodilStems']> = [];
  const grassBladeGeo = new THREE.PlaneGeometry(0.055, 0.56);
  grassBladeGeo.translate(0, 0.28, 0);
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0x62a858,
    emissive: 0x2c5c26,
    emissiveIntensity: 0.42,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const stemGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.54, 6);
  stemGeo.translate(0, 0.27, 0);
  const petalGeo = new THREE.ConeGeometry(0.095, 0.032, 6);
  petalGeo.rotateX(Math.PI * 0.5);
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffe46b,
    emissive: 0xd9a828,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const trumpetGeo = new THREE.CylinderGeometry(0.036, 0.024, 0.062, 8);
  trumpetGeo.rotateX(Math.PI * 0.5);
  const trumpetMat = new THREE.MeshStandardMaterial({
    color: 0xffb832,
    emissive: 0xc97b14,
    emissiveIntensity: 0.52,
    roughness: 0.38,
  });

  const grassSpecs = [
    { x: -0.78, z: 0.96, sc: 0.95, rz: 0.16, rx: 0.1, ph: 0.2 },
    { x: -0.56, z: 1.16, sc: 1.12, rz: -0.14, rx: 0.14, ph: 1.1 },
    { x: -0.12, z: 1.24, sc: 0.88, rz: 0.12, rx: 0.08, ph: 2.0 },
    { x: 0.34, z: 1.12, sc: 1.06, rz: -0.18, rx: 0.12, ph: 2.9 },
    { x: 0.68, z: 0.92, sc: 0.94, rz: 0.15, rx: 0.06, ph: 3.7 },
    { x: 0.92, z: 0.62, sc: 0.82, rz: -0.12, rx: -0.08, ph: 4.5 },
    { x: -0.96, z: 0.58, sc: 0.86, rz: 0.18, rx: -0.05, ph: 5.3 },
  ];
  for (let i = 0; i < grassSpecs.length; i++) {
    const gs = grassSpecs[i];
    const pivot = new THREE.Group();
    pivot.position.set(gs.x, 0.02, gs.z);
    pivot.rotation.set(gs.rx, i * 0.75, gs.rz);
    pivot.scale.setScalar(gs.sc);
    const bladeA = new THREE.Mesh(grassBladeGeo, grassBladeMat);
    const bladeB = new THREE.Mesh(grassBladeGeo, grassBladeMat);
    bladeB.rotation.y = Math.PI * 0.45;
    bladeB.rotation.z = 0.22;
    bladeB.scale.set(0.85, 0.78, 1);
    pivot.add(bladeA, bladeB);
    group.add(pivot);
    daffodilStems.push({
      pivot,
      baseRotZ: gs.rz,
      baseRotX: gs.rx,
      phase: gs.ph,
      speed: 1.45 + (i % 3) * 0.28,
    });
  }

  const daffSpecs = [
    { x: -0.62, z: 1.05, sc: 1.05, ry: 0.35, ph: 0.4 },
    { x: -0.28, z: 1.18, sc: 0.92, ry: -0.22, ph: 1.6 },
    { x: 0.24, z: 1.16, sc: 1.1, ry: 0.18, ph: 2.7 },
    { x: 0.58, z: 0.96, sc: 0.96, ry: -0.4, ph: 3.8 },
    { x: 0.78, z: 0.56, sc: 0.88, ry: 0.52, ph: 4.9 },
  ];
  for (let i = 0; i < daffSpecs.length; i++) {
    const ds = daffSpecs[i];
    const pivot = new THREE.Group();
    pivot.position.set(ds.x, 0.02, ds.z);
    pivot.rotation.y = ds.ry;
    pivot.scale.setScalar(ds.sc);
    const stem = new THREE.Mesh(stemGeo, grassBladeMat);
    const bloom = new THREE.Group();
    bloom.position.set(0, 0.54, 0.04);
    bloom.rotation.x = 0.28;
    const petals = new THREE.Mesh(petalGeo, petalMat);
    const trumpet = new THREE.Mesh(trumpetGeo, trumpetMat);
    trumpet.position.z = 0.036;
    bloom.add(petals, trumpet);
    pivot.add(stem, bloom);
    group.add(pivot);
    daffodilStems.push({
      pivot,
      baseRotZ: (i % 2 === 0 ? 1 : -1) * 0.07,
      baseRotX: 0.06,
      phase: ds.ph,
      speed: 1.3 + (i % 3) * 0.24,
    });
  }

  // Soft golden ground shimmer beneath the daffodil tuft
  const daffGlowGeo = new THREE.PlaneGeometry(2.8, 2.8);
  daffGlowGeo.rotateX(-Math.PI / 2);
  const daffodilGlowMesh = new THREE.Mesh(
    daffGlowGeo,
    new THREE.MeshBasicMaterial({
      map: radialGlowTex,
      color: 0xffe27a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  daffodilGlowMesh.position.set(0.05, 0.032, 0.95);
  group.add(daffodilGlowMesh);

  // 7 gentle golden daffodil-pollen motes drifting softly from the platform edge toward the fissure
  const daffodilMotes: NonNullable<ReturnRiftEntity['daffodilMotes']> = [];
  const moteCols = [0xffe77a, 0xffd55c, 0xfff3b0];
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: moteCols[i % moteCols.length],
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const baseScale = 0.16 + (i % 3) * 0.05;
    sp.scale.set(baseScale, baseScale, 1);
    group.add(sp);
    daffodilMotes.push({
      sprite: sp,
      progress: i / 7,
      speed: 0.075 + (i % 3) * 0.015,
      baseX: ((i % 5) - 2) * 0.38,
      baseY: 0.34 + (i % 3) * 0.24,
      phase: i * 1.35,
      baseScale,
    });
  }

  return {
    group,
    position: position.clone(),
    archOuterMat,
    archInnerMat,
    veilMat,
    puddleMat,
    ringMesh,
    dustPoints,
    dustBase,
    dustMat,
    hitMesh,
    revealAmount: 0,
    daffodilStems,
    daffodilMotes,
    daffodilGlowMesh,
  };
}

export function triggerStarryTrainPass(realm: FireflyStationRealm): boolean {
  const tr = realm.starryTrain;
  if (tr.active) return false;
  tr.active = true;
  tr.progress = 0;
  tr.nextAutoInSec = 62 + Math.random() * 28; // next automatic pass in 62~90s
  tr.group.visible = true;
  tr.group.position.set(-86, 0.16, -15.2);
  return true;
}

export function setStationLampBright(lamp: StationLampEntity, bright: boolean): void {
  lamp.bright = bright;
  lamp.swayTimer = 2.6;
  lamp.orbMat.color.setHex(bright ? 0xfff0be : 0xffd27a);
}

export function updateFireflyStationRealm(
  realm: FireflyStationRealm,
  playerPos: THREE.Vector3,
  bothSeated: boolean,
  timeSec: number,
  dt: number,
  onAutoTrainLaunch: () => void
): {
  returnRiftDist: number;
  returnRiftReveal: number;
  meadowRiftDist: number;
  meadowRiftReveal: number;
  nearBench: boolean;
  nearTrainBell: boolean;
} {
  realm.skyUniforms.uTime.value = timeSec;
  realm.waterUniforms.uTime.value = timeSec;

  // 1. Breathing warm-yellow fireflies
  for (const ff of realm.fireflies) {
    const breath = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * (1.3 + ff.speed) + ff.phase), 1.6);
    ff.sprite.position.set(
      ff.base.x + Math.sin(timeSec * ff.speed + ff.phase) * 0.72,
      ff.base.y + Math.sin(timeSec * (ff.speed * 1.35) + ff.phase * 1.4) * 0.36,
      ff.base.z + Math.cos(timeSec * (ff.speed * 0.85) + ff.phase) * 0.68
    );
    (ff.sprite.material as THREE.SpriteMaterial).opacity = 0.22 + breath * 0.72;
    const sc = ff.baseScale * (0.78 + breath * 0.48);
    ff.sprite.scale.set(sc, sc, 1);
  }

  // 2. Vintage amber streetlights & hanging railway wind chimes
  for (const lamp of realm.lamps) {
    if (lamp.swayTimer > 0) {
      lamp.swayTimer = Math.max(0, lamp.swayTimer - dt);
    }
    const targetIntensity = lamp.bright ? 2.55 : 1.45;
    const targetHaloOp = lamp.bright ? 0.72 : 0.42;
    const flicker = 0.94 + Math.sin(timeSec * 3.8 + lamp.index * 1.9) * 0.06;
    lamp.light.intensity += (targetIntensity * flicker - lamp.light.intensity) * (1 - Math.exp(-5 * dt));
    const hMat = lamp.haloSprite.material as THREE.SpriteMaterial;
    hMat.opacity += (targetHaloOp * flicker - hMat.opacity) * (1 - Math.exp(-5 * dt));
    const hScale = lamp.bright ? 2.65 : 2.05;
    lamp.haloSprite.scale.set(hScale, hScale, 1);

    const swayAmp = 0.08 + (lamp.swayTimer > 0 ? 0.32 * (lamp.swayTimer / 2.6) : 0);
    lamp.chimePivot.rotation.z = Math.sin(timeSec * (lamp.swayTimer > 0 ? 7.5 : 2.1) + lamp.index) * swayAmp;
  }

  // 3. Station summoning wind bell
  if (realm.trainBell.ringTimer > 0) {
    realm.trainBell.ringTimer = Math.max(0, realm.trainBell.ringTimer - dt);
  }
  const bellSway =
    0.06 + (realm.trainBell.ringTimer > 0 ? 0.42 * (realm.trainBell.ringTimer / 2.4) : 0);
  realm.trainBell.bellPivot.rotation.z =
    Math.sin(timeSec * (realm.trainBell.ringTimer > 0 ? 9.2 : 1.9)) * bellSway;
  (realm.trainBell.haloSprite.material as THREE.SpriteMaterial).opacity =
    0.34 + 0.18 * Math.sin(timeSec * 2.2) + (realm.trainBell.ringTimer > 0 ? 0.35 : 0);

  // 4. Twin companionship bench harmony sparkle when both players sit together
  const tMat = realm.bench.twinGlowSprite.material as THREE.SpriteMaterial;
  const targetTwin = bothSeated ? 0.56 + 0.16 * Math.sin(timeSec * 2.4) : 0;
  tMat.opacity += (targetTwin - tMat.opacity) * (1 - Math.exp(-4 * dt));

  // 5. Starry Glass Train periodic / summoned passage across horizon tracks
  const tr = realm.starryTrain;
  if (tr.active) {
    tr.progress += dt / tr.durationSec;
    if (tr.progress >= 1) {
      tr.active = false;
      tr.group.visible = false;
    } else {
      const tx = THREE.MathUtils.lerp(-88, 108, tr.progress);
      tr.group.position.set(tx, 0.16 + Math.sin(timeSec * 3.5) * 0.025, -15.2);

      const dAttr = tr.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      const dArr = dAttr.array as Float32Array;
      const dCount = dArr.length / 3;
      for (let i = 0; i < dCount; i++) {
        const ox = tr.dustOffsets[i * 3];
        const oy = tr.dustOffsets[i * 3 + 1];
        const oz = tr.dustOffsets[i * 3 + 2];
        dArr[i * 3] = ox - ((timeSec * 6 + i * 0.7) % 14);
        dArr[i * 3 + 1] = oy + Math.sin(timeSec * 2.8 + i) * 0.22;
        dArr[i * 3 + 2] = oz + Math.cos(timeSec * 2.2 + i) * 0.18;
      }
      dAttr.needsUpdate = true;
    }
  } else {
    tr.nextAutoInSec -= dt;
    if (tr.nextAutoInSec <= 0) {
      if (triggerStarryTrainPass(realm)) {
        onAutoTrainLaunch();
      }
    }
  }

  // 6. Quiet puddle return rift proximity reveal
  const rr = realm.returnRift;
  const returnDist = Math.hypot(playerPos.x - rr.position.x, playerPos.z - rr.position.z);
  const targetReveal = returnDist < 6.4 ? THREE.MathUtils.clamp((6.4 - returnDist) / 3.4, 0, 1) : 0;
  rr.revealAmount += (targetReveal - rr.revealAmount) * (1 - Math.exp(-3.4 * dt));
  const rv = rr.revealAmount;

  rr.puddleMat.opacity = 0.28 + rv * 0.28;
  rr.ringMesh.scale.setScalar(0.92 + Math.sin(timeSec * 1.5) * 0.06 + rv * 0.18);
  (rr.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.20 + rv * 0.32;
  rr.archOuterMat.opacity = rv * 0.56;
  rr.archInnerMat.opacity = rv * 0.74;
  rr.veilMat.uniforms.uTime.value = timeSec;
  rr.veilMat.uniforms.uReveal.value = rv;
  rr.dustMat.opacity = rv * 0.78;

  if (rv > 0.02) {
    const dAttr = rr.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    const dArr = dAttr.array as Float32Array;
    const dCount = dArr.length / 3;
    for (let i = 0; i < dCount; i++) {
      let y = dArr[i * 3 + 1] + (0.36 + (i % 3) * 0.14) * dt;
      if (y > 2.2) y = 0.05;
      dArr[i * 3] = rr.dustBase[i * 3] + Math.sin(timeSec * 1.2 + i) * 0.1;
      dArr[i * 3 + 1] = y;
      dArr[i * 3 + 2] = rr.dustBase[i * 3 + 2] + Math.cos(timeSec * 1.1 + i) * 0.09;
    }
    dAttr.needsUpdate = true;
  }

  // 6b. Trackside forward meadow rift proximity reveal (behind old eastern track sign)
  const mr = realm.meadowRift;
  const meadowDist = Math.hypot(playerPos.x - mr.position.x, playerPos.z - mr.position.z);
  const targetMeadowReveal =
    meadowDist < 8.2 ? THREE.MathUtils.clamp((8.2 - meadowDist) / 4.2, 0, 1) : 0;
  mr.revealAmount += (targetMeadowReveal - mr.revealAmount) * (1 - Math.exp(-3.4 * dt));
  const mrv = mr.revealAmount;

  mr.puddleMat.opacity = 0.16 + mrv * 0.30;
  mr.ringMesh.scale.setScalar(0.90 + Math.sin(timeSec * 1.45 + 1.2) * 0.06 + mrv * 0.20);
  (mr.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.16 + mrv * 0.34;
  mr.archOuterMat.opacity = mrv * 0.56;
  mr.archInnerMat.opacity = mrv * 0.76;
  mr.veilMat.uniforms.uTime.value = timeSec;
  mr.veilMat.uniforms.uReveal.value = mrv;
  mr.dustMat.opacity = mrv * 0.80;

  // Swaying golden daffodil & grass-blade natural clue at the trackside meadow rift
  if (mr.daffodilStems) {
    for (const st of mr.daffodilStems) {
      st.pivot.rotation.z = st.baseRotZ + Math.sin(timeSec * st.speed + st.phase) * (0.11 + mrv * 0.06);
      st.pivot.rotation.x = st.baseRotX + Math.cos(timeSec * (st.speed * 0.8) + st.phase) * 0.06;
    }
  }
  if (mr.daffodilGlowMesh) {
    const gPulse = 0.5 + 0.5 * Math.sin(timeSec * 1.75);
    (mr.daffodilGlowMesh.material as THREE.MeshBasicMaterial).opacity = 0.18 + gPulse * 0.10 + mrv * 0.18;
    const gScale = 0.94 + gPulse * 0.1 + mrv * 0.16;
    mr.daffodilGlowMesh.scale.setScalar(gScale);
  }
  if (mr.daffodilMotes) {
    for (const m of mr.daffodilMotes) {
      m.progress = (m.progress + m.speed * dt) % 1;
      const u = m.progress;
      const z = THREE.MathUtils.lerp(2.55, 0.15, u);
      const x = m.baseX * (1 - u * 0.45) + Math.sin(timeSec * 1.3 + m.phase) * 0.18;
      const y = m.baseY + Math.sin(u * Math.PI) * 0.36 + Math.sin(timeSec * 1.9 + m.phase) * 0.1;
      m.sprite.position.set(x, y, z);
      const fadeIn = THREE.MathUtils.smoothstep(u, 0, 0.2);
      const fadeOut = 1 - THREE.MathUtils.smoothstep(u, 0.82, 1.0);
      const breath = 0.55 + 0.45 * Math.sin(timeSec * 2.2 + m.phase);
      (m.sprite.material as THREE.SpriteMaterial).opacity =
        fadeIn * fadeOut * (0.28 + 0.34 * breath + mrv * 0.22);
      const sc = m.baseScale * (0.84 + 0.32 * breath);
      m.sprite.scale.set(sc, sc, 1);
    }
  }

  if (mrv > 0.02) {
    const mdAttr = mr.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    const mdArr = mdAttr.array as Float32Array;
    const mdCount = mdArr.length / 3;
    for (let i = 0; i < mdCount; i++) {
      let y = mdArr[i * 3 + 1] + (0.34 + (i % 3) * 0.13) * dt;
      if (y > 2.05) y = 0.05;
      mdArr[i * 3] = mr.dustBase[i * 3] + Math.sin(timeSec * 1.15 + i) * 0.1;
      mdArr[i * 3 + 1] = y;
      mdArr[i * 3 + 2] = mr.dustBase[i * 3 + 2] + Math.cos(timeSec * 1.05 + i) * 0.09;
    }
    mdAttr.needsUpdate = true;
  }

  const benchDist = Math.hypot(
    playerPos.x - realm.bench.position.x,
    playerPos.z - realm.bench.position.z
  );
  const bellDist = Math.hypot(
    playerPos.x - realm.trainBell.position.x,
    playerPos.z - realm.trainBell.position.z
  );

  return {
    returnRiftDist: returnDist,
    returnRiftReveal: rv,
    meadowRiftDist: meadowDist,
    meadowRiftReveal: mrv,
    nearBench: benchDist < 2.65,
    nearTrainBell: bellDist < 2.55,
  };
}
