import * as THREE from 'three';
import type { DreamPlatform } from './dreamSceneBuilder';

export interface FloatingBookEntity {
  index: number;
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  hitMesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  flutterTimer: number;
}

export interface ReturnRiftEntity {
  group: THREE.Group;
  position: THREE.Vector3;
  archOuterMat: THREE.MeshBasicMaterial;
  archInnerMat: THREE.MeshBasicMaterial;
  veilMat: THREE.ShaderMaterial;
  ringMesh: THREE.Mesh;
  dustPoints: THREE.Points;
  dustBase: Float32Array;
  dustMat: THREE.PointsMaterial;
  hitMesh: THREE.Mesh;
  revealAmount: number;
}

export interface StarryLibraryRealm {
  group: THREE.Group;
  platforms: DreamPlatform[];
  skyUniforms: { uTime: { value: number } };
  floorUniforms: { uTime: { value: number } };
  firefliesPoints: THREE.Points;
  fireflyBase: Float32Array;
  fireflyPhases: Float32Array;
  floatingShelves: Array<{ group: THREE.Group; baseY: number; phase: number; speed: number }>;
  floatingBooks: FloatingBookEntity[];
  returnRift: ReturnRiftEntity;
  spawnPos: THREE.Vector3;
  maxRadius: number;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
}

/**
 * Builds the Second Dream Realm: "🌌 星空悬浮书阁 / 萤火虫站台" (Starry Floating Library / Firefly Station).
 * Designed as a modular, self-contained realm group so future 3rd/4th dream realms can plug into
 * DreamWorldController with the same clean interface.
 */
export function buildStarryLibraryRealm(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture
): StarryLibraryRealm {
  const group = new THREE.Group();
  const platforms: DreamPlatform[] = [];

  // 1. Calm Low-Saturation Deep Navy Night Sky Dome (zero glare, crisp avatar contrast)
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

        vec3 cHorizon = vec3(0.11, 0.14, 0.27); // calm dusky slate-navy horizon
        vec3 cMid     = vec3(0.06, 0.09, 0.20); // deep calm midnight blue
        vec3 cZenith  = vec3(0.03, 0.05, 0.13); // hushed observatory night

        vec3 col = mix(cHorizon, cMid, smoothstep(-0.08, 0.30, h));
        col = mix(col, cZenith, smoothstep(0.28, 0.88, h));

        // Faint soft diagonal Milky Way haze
        float band = exp(-pow((d.x * 0.65 + d.y * 0.55 - d.z * 0.35), 2.0) * 9.0);
        col += vec3(0.10, 0.13, 0.24) * band * smoothstep(-0.05, 0.25, h) * 0.42;

        // Soft warm crescent-moon horizon glow behind the library arches
        vec3 moonDir = normalize(vec3(-0.32, 0.28, -0.90));
        float mAmt = max(0.0, dot(d, moonDir));
        col += vec3(0.95, 0.84, 0.62) * pow(mAmt, 14.0) * 0.18;
        col += vec3(1.0, 0.94, 0.82) * smoothstep(0.9965, 0.9992, mAmt) * 0.36;

        // Gentle multi-scale twinkling starfield
        if (h > -0.05) {
          vec2 sg = floor(vec2(atan(d.z, d.x) * 115.0, asin(clamp(h, -0.99, 0.99)) * 115.0));
          float r = hash21(sg);
          if (r > 0.976) {
            float tw = 0.45 + 0.55 * sin(uTime * (1.4 + r * 3.2) + r * 62.0);
            float warm = step(0.988, r);
            vec3 starCol = mix(vec3(0.84, 0.90, 1.0), vec3(1.0, 0.90, 0.68), warm);
            col += starCol * tw * smoothstep(-0.02, 0.22, h) * 0.68;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(145, 40, 28), skyMat);
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // 2. Calm Deep-Navy Star-Glass Sea Floor (walkable everywhere so roaming feels effortless & soothing)
  const floorUniforms = { uTime: { value: 0 } };
  const floorGeo = new THREE.PlaneGeometry(210, 210, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: floorUniforms,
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
        float dist = length(vWorldPos.xz);
        vec3 base = vec3(0.055, 0.08, 0.175);
        vec3 horizon = vec3(0.095, 0.125, 0.245);

        // Subtle star reflections gently shimmering in the dark night glass floor
        vec2 cell = floor(vWorldPos.xz * 0.65);
        float rnd = hash21(cell);
        float glint = 0.0;
        if (rnd > 0.945) {
          float tw = 0.4 + 0.6 * sin(uTime * (1.2 + rnd * 2.5) + rnd * 40.0);
          glint = tw * 0.26 * (1.0 - smoothstep(10.0, 56.0, dist));
        }

        float fogF = 1.0 - exp(-0.00028 * dist * dist);
        vec3 col = mix(base + vec3(0.95, 0.85, 0.58) * glint, horizon, clamp(fogF, 0.0, 0.95));
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = 0;
  floorMesh.renderOrder = -1;
  group.add(floorMesh);

  // 3. Central Firefly Station Timber Platform & Starlight Railway Track
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c2a,
    emissive: 0x1a1214,
    emissiveIntensity: 0.2,
    roughness: 0.76,
    metalness: 0.08,
  });
  const trimBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a36a,
    emissive: 0x5c3f1c,
    emissiveIntensity: 0.25,
    roughness: 0.36,
    metalness: 0.55,
  });
  const warmLampMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
  });

  // Main station deck (walkable raised timber terrace)
  const deckRadius = 6.2;
  const deckH = 0.24;
  const deckGeo = new THREE.CylinderGeometry(deckRadius, deckRadius + 0.35, deckH, 36);
  const deckMesh = new THREE.Mesh(deckGeo, walnutMat);
  deckMesh.position.set(0, deckH * 0.5, 0);
  group.add(deckMesh);

  const deckRim = new THREE.Mesh(
    new THREE.TorusGeometry(deckRadius, 0.055, 10, 48),
    trimBrassMat
  );
  deckRim.rotation.x = Math.PI / 2;
  deckRim.position.y = deckH + 0.01;
  group.add(deckRim);

  platforms.push({ x: 0, z: 0, radius: deckRadius, topY: deckH });

  // Soft warm ambient light on the station deck (kept gentle so scene stays calm)
  const stationGlow = new THREE.PointLight(0xffcf7a, 1.35, 18, 1.7);
  stationGlow.position.set(0, 3.2, 0);
  group.add(stationGlow);

  // Dreamy Starlight Railway sleepers stretching north & south across the dark sky-sea
  const sleeperGeo = new THREE.BoxGeometry(2.1, 0.08, 0.24);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x8ea2c8,
    emissive: 0x3d4f7a,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.72,
  });
  const railGeo = new THREE.BoxGeometry(0.06, 0.06, 38);
  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-0.72, 0.05, -2);
  const rightRail = new THREE.Mesh(railGeo, railMat);
  rightRail.position.set(0.72, 0.05, -2);
  group.add(leftRail, rightRail);

  for (let z = -20; z <= 16; z += 1.25) {
    if (Math.abs(z) < deckRadius - 0.3) continue;
    const sleeper = new THREE.Mesh(sleeperGeo, walnutMat);
    sleeper.position.set(0, 0.03, z);
    group.add(sleeper);
  }

  // 4 Vintage Station Lantern Posts around the Firefly Platform
  const postAngles = [Math.PI * 0.22, Math.PI * 0.78, Math.PI * 1.22, Math.PI * 1.78];
  const poleGeo = new THREE.CylinderGeometry(0.045, 0.06, 2.75, 10);
  const lampHeadGeo = new THREE.OctahedronGeometry(0.22, 1);
  for (const ang of postAngles) {
    const px = Math.cos(ang) * (deckRadius - 0.55);
    const pz = Math.sin(ang) * (deckRadius - 0.55);
    const post = new THREE.Group();
    post.position.set(px, deckH, pz);

    const pole = new THREE.Mesh(poleGeo, trimBrassMat);
    pole.position.y = 1.38;
    post.add(pole);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), walnutMat);
    cap.position.y = 2.86;
    post.add(cap);

    const orb = new THREE.Mesh(lampHeadGeo, warmLampMat);
    orb.position.y = 2.6;
    post.add(orb);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: 0xffd27a,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.85, 1.85, 1);
    halo.position.y = 2.6;
    post.add(halo);

    group.add(post);
  }

  // Cozy Wooden Station Bench on the platform
  const benchGroup = new THREE.Group();
  benchGroup.position.set(3.2, deckH, 0.2);
  benchGroup.rotation.y = -Math.PI * 0.5;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.62), walnutMat);
  seat.position.y = 0.45;
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 0.1), walnutMat);
  backrest.position.set(0, 0.78, -0.26);
  const legGeo = new THREE.BoxGeometry(0.1, 0.45, 0.54);
  const legL = new THREE.Mesh(legGeo, trimBrassMat);
  legL.position.set(-0.88, 0.225, 0);
  const legR = new THREE.Mesh(legGeo, trimBrassMat);
  legR.position.set(0.88, 0.225, 0);
  benchGroup.add(seat, backrest, legL, legR);
  group.add(benchGroup);

  // 4. Floating Stepping Reading-Islands (walkable via low-gravity jumps!)
  const islandSpecs = [
    { x: 9.2, z: -2.4, r: 2.3, topY: 1.15 },
    { x: 11.4, z: 4.8, r: 2.5, topY: 2.2 },
    { x: -8.8, z: -3.2, r: 2.4, topY: 1.25 },
    { x: -10.8, z: 4.6, r: 2.6, topY: 2.35 },
    { x: 0.4, z: 10.6, r: 2.8, topY: 1.45 },
  ];
  for (const sp of islandSpecs) {
    const pad = new THREE.Group();
    pad.position.set(sp.x, 0, sp.z);
    const slab = new THREE.Mesh(
      new THREE.CylinderGeometry(sp.r, sp.r * 0.82, 0.34, 24),
      walnutMat
    );
    slab.position.y = sp.topY - 0.17;
    pad.add(slab);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(sp.r * 0.98, 0.04, 8, 32),
      trimBrassMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = sp.topY - 0.02;
    pad.add(rim);
    group.add(pad);
    platforms.push({ x: sp.x, z: sp.z, radius: sp.r, topY: sp.topY });
  }

  // 5. Floating Antique Bookshelves hovering peacefully in the starry observatory void
  const floatingShelves: StarryLibraryRealm['floatingShelves'] = [];
  const shelfFrameMat = new THREE.MeshStandardMaterial({
    color: 0x332428,
    emissive: 0x160f14,
    emissiveIntensity: 0.18,
    roughness: 0.72,
  });
  const bookPalette = [0x9e5f58, 0x4f6d8c, 0xc99c5e, 0x6f5a8c, 0x567b6e, 0xd4b686];
  const shelfPositions = [
    { x: -9.8, y: 4.0, z: -9.5, rotY: 0.52 },
    { x: 9.6, y: 4.4, z: -9.2, rotY: -0.58 },
    { x: -13.6, y: 5.1, z: 0.6, rotY: 1.45 },
    { x: 13.8, y: 4.8, z: 1.4, rotY: -1.35 },
    { x: -8.2, y: 5.4, z: 10.2, rotY: 2.4 },
    { x: 8.6, y: 5.2, z: 10.6, rotY: -2.45 },
    { x: 0.2, y: 6.2, z: -18.5, rotY: 0.04 },
  ];

  shelfPositions.forEach((sp, idx) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(sp.x, sp.y, sp.z);
    sGroup.rotation.y = sp.rotY;

    // Back panel + 2 side panels + 4 horizontal shelves
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.6, 0.12), shelfFrameMat);
    back.position.z = -0.26;
    sGroup.add(back);

    const sideGeo = new THREE.BoxGeometry(0.14, 3.6, 0.62);
    const leftSide = new THREE.Mesh(sideGeo, shelfFrameMat);
    leftSide.position.x = -1.36;
    const rightSide = new THREE.Mesh(sideGeo, shelfFrameMat);
    rightSide.position.x = 1.36;
    sGroup.add(leftSide, rightSide);

    for (let row = 0; row < 4; row++) {
      const y = -1.55 + row * 1.02;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.12, 0.64), shelfFrameMat);
      plank.position.y = y;
      sGroup.add(plank);

      if (row < 3) {
        // Populate row with stylized warm-toned books
        let bx = -1.1;
        for (let b = 0; b < 7; b++) {
          const bw = 0.18 + ((idx + row + b) % 3) * 0.05;
          const bh = 0.58 + ((idx * 3 + b * 2) % 4) * 0.08;
          const col = bookPalette[(idx + row * 2 + b) % bookPalette.length];
          const bMat = new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: b === 3 ? 0.24 : 0.08,
            roughness: 0.65,
          });
          const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.42), bMat);
          book.position.set(bx + bw * 0.5, y + 0.06 + bh * 0.5, 0.02);
          sGroup.add(book);
          bx += bw + 0.08;
          if (bx > 1.02) break;
        }
      }
    }

    // Small warm reading lantern perched atop each floating bookcase
    const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), warmLampMat);
    topOrb.position.set(0, 1.98, 0.06);
    sGroup.add(topOrb);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: 0xffd680,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.scale.set(1.6, 1.6, 1);
    glow.position.set(0, 1.98, 0.06);
    sGroup.add(glow);

    group.add(sGroup);
    floatingShelves.push({
      group: sGroup,
      baseY: sp.y,
      phase: idx * 1.13,
      speed: 0.42 + (idx % 3) * 0.09,
    });
  });

  // 6. Floating Luminous Open Books (interactive: tap to make pages flutter & chime!)
  const floatingBooks: FloatingBookEntity[] = [];
  const bookSpots = [
    new THREE.Vector3(-3.4, 2.0, -2.6),
    new THREE.Vector3(3.6, 2.2, -3.4),
    new THREE.Vector3(-4.2, 2.3, 3.8),
    new THREE.Vector3(4.5, 2.1, 3.2),
    new THREE.Vector3(0.0, 2.7, 6.2),
    new THREE.Vector3(-6.4, 2.4, -0.4),
  ];
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d8,
    emissive: 0xffd588,
    emissiveIntensity: 0.32,
    roughness: 0.45,
  });
  const bookHitGeo = new THREE.SphereGeometry(0.85, 10, 8);
  const bookHitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

  bookSpots.forEach((pos, idx) => {
    const bGroup = new THREE.Group();
    bGroup.position.copy(pos);

    const wingGeo = new THREE.BoxGeometry(0.46, 0.04, 0.62);
    wingGeo.translate(0.23, 0, 0);
    const rightWing = new THREE.Mesh(wingGeo, pageMat);
    rightWing.rotation.z = 0.24;

    const leftGeo = new THREE.BoxGeometry(0.46, 0.04, 0.62);
    leftGeo.translate(-0.23, 0, 0);
    const leftWing = new THREE.Mesh(leftGeo, pageMat);
    leftWing.rotation.z = -0.24;

    bGroup.add(leftWing, rightWing);

    const bGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTex,
        color: 0xffe296,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bGlow.scale.set(1.25, 1.25, 1);
    bGroup.add(bGlow);

    const hitMesh = new THREE.Mesh(bookHitGeo, bookHitMat);
    hitMesh.userData = { interactType: 'book', index: idx };
    bGroup.add(hitMesh);

    group.add(bGroup);
    floatingBooks.push({
      index: idx,
      group: bGroup,
      leftWing,
      rightWing,
      hitMesh,
      basePos: pos.clone(),
      phase: idx * 1.37,
      flutterTimer: 0,
    });
  });

  // 7. 220 Floating Warm-Yellow Fireflies drifting softly through the starry library
  const ffCount = 220;
  const ffPos = new Float32Array(ffCount * 3);
  const ffBase = new Float32Array(ffCount * 3);
  const ffColors = new Float32Array(ffCount * 3);
  const ffPhases = new Float32Array(ffCount);

  const fc1 = new THREE.Color(0xffe79a);
  const fc2 = new THREE.Color(0xffc96b);
  const fc3 = new THREE.Color(0xfff4c8);

  for (let i = 0; i < ffCount; i++) {
    const rad = 1.8 + Math.sqrt(Math.random()) * 26;
    const ang = Math.random() * Math.PI * 2;
    const x = Math.cos(ang) * rad;
    const y = 0.45 + Math.random() * 9.5;
    const z = Math.sin(ang) * rad;
    ffBase[i * 3] = x;
    ffBase[i * 3 + 1] = y;
    ffBase[i * 3 + 2] = z;
    ffPos[i * 3] = x;
    ffPos[i * 3 + 1] = y;
    ffPos[i * 3 + 2] = z;
    ffPhases[i] = Math.random() * Math.PI * 2;

    const c = i % 3 === 0 ? fc1 : i % 3 === 1 ? fc2 : fc3;
    ffColors[i * 3] = c.r;
    ffColors[i * 3 + 1] = c.g;
    ffColors[i * 3 + 2] = c.b;
  }

  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('color', new THREE.BufferAttribute(ffColors, 3));
  const ffMat = new THREE.PointsMaterial({
    size: 0.34,
    map: radialGlowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const firefliesPoints = new THREE.Points(ffGeo, ffMat);
  group.add(firefliesPoints);

  // 8. Quiet Return Rift at the northern edge of the railway tracks -> smoothly returns to Cloud Mirror Lake
  const returnPos = new THREE.Vector3(0, 0, -13.2);
  const returnRift = buildReturnLakeRift(radialGlowTex, rippleRingTex, returnPos);
  group.add(returnRift.group);

  return {
    group,
    platforms,
    skyUniforms,
    floorUniforms,
    firefliesPoints,
    fireflyBase: ffBase,
    fireflyPhases: ffPhases,
    floatingShelves,
    floatingBooks,
    returnRift,
    spawnPos: new THREE.Vector3(0, deckH, 2.2),
    maxRadius: 30,
    backgroundHex: 0x0b1024,
    fogHex: 0x101730,
    fogDensity: 0.011,
  };
}

function buildReturnLakeRift(
  radialGlowTex: THREE.Texture,
  rippleRingTex: THREE.Texture,
  position: THREE.Vector3
): ReturnRiftEntity {
  const group = new THREE.Group();
  group.position.copy(position);

  const ringGeo = new THREE.PlaneGeometry(3.0, 3.0);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      map: rippleRingTex,
      color: 0x99d8ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ringMesh.position.y = 0.03;
  group.add(ringMesh);

  const archCurve = new THREE.EllipseCurve(0, 0, 1.22, 2.4, 0, Math.PI, false, 0);
  const pts = archCurve.getPoints(32).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const path3 = new THREE.CatmullRomCurve3(pts);

  const archOuterMat = new THREE.MeshBasicMaterial({
    color: 0xa2b6ff,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const archOuter = new THREE.Mesh(new THREE.TubeGeometry(path3, 32, 0.038, 8, false), archOuterMat);
  group.add(archOuter);

  const archInnerMat = new THREE.MeshBasicMaterial({
    color: 0x9ef0ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const archInner = new THREE.Mesh(new THREE.TubeGeometry(path3, 28, 0.018, 8, false), archInnerMat);
  archInner.scale.set(0.92, 0.94, 1);
  group.add(archInner);

  const veilShape = new THREE.Shape();
  veilShape.absellipse(0, 0, 1.15, 2.32, 0, Math.PI, false, 0);
  veilShape.lineTo(-1.15, 0);
  const veilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0.45 },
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
        vec2 n = vec2(vPos.x / 1.15, vPos.y / 2.32);
        float edge = smoothstep(1.0, 0.32, length(n));
        float wave = 0.55 + 0.45 * sin(vPos.y * 4.2 - uTime * 1.9);
        vec3 col = mix(vec3(0.45, 0.34, 0.78), vec3(0.55, 0.88, 1.0), wave * 0.55);
        gl_FragColor = vec4(col, edge * (0.22 + 0.20 * wave) * uReveal);
      }
    `,
  });
  group.add(new THREE.Mesh(new THREE.ShapeGeometry(veilShape, 28), veilMat));

  const dustCount = 22;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = (Math.random() - 0.5) * 1.9;
    const y = Math.random() * 2.4;
    const z = (Math.random() - 0.5) * 0.5;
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
    size: 0.22,
    map: radialGlowTex,
    color: 0xaef2ff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 2.7, 1.2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.y = 1.25;
  hitMesh.userData = { interactType: 'return_rift' };
  group.add(hitMesh);

  return {
    group,
    position: position.clone(),
    archOuterMat,
    archInnerMat,
    veilMat,
    ringMesh,
    dustPoints,
    dustBase,
    dustMat,
    hitMesh,
    revealAmount: 0.45,
  };
}

export function updateStarryLibraryRealm(
  realm: StarryLibraryRealm,
  playerPos: THREE.Vector3,
  timeSec: number,
  dt: number
): { returnRiftDist: number; returnRiftReveal: number } {
  realm.skyUniforms.uTime.value = timeSec;
  realm.floorUniforms.uTime.value = timeSec;

  // Drift fireflies gently with organic wavy float
  const ffAttr = realm.firefliesPoints.geometry.attributes.position as THREE.BufferAttribute;
  const ffArr = ffAttr.array as Float32Array;
  const ffCount = realm.fireflyPhases.length;
  for (let i = 0; i < ffCount; i++) {
    const ph = realm.fireflyPhases[i];
    const bx = realm.fireflyBase[i * 3];
    const by = realm.fireflyBase[i * 3 + 1];
    const bz = realm.fireflyBase[i * 3 + 2];
    ffArr[i * 3] = bx + Math.sin(timeSec * 0.55 + ph) * 0.65;
    ffArr[i * 3 + 1] = by + Math.sin(timeSec * 0.85 + ph * 1.7) * 0.42;
    ffArr[i * 3 + 2] = bz + Math.cos(timeSec * 0.52 + ph * 1.2) * 0.65;
  }
  ffAttr.needsUpdate = true;

  // Float antique bookshelves serenely
  for (const sh of realm.floatingShelves) {
    sh.group.position.y = sh.baseY + Math.sin(timeSec * sh.speed + sh.phase) * 0.28;
    sh.group.rotation.z = Math.sin(timeSec * 0.32 + sh.phase) * 0.025;
  }

  // Float open books & animate page flutter if tapped
  for (const bk of realm.floatingBooks) {
    if (bk.flutterTimer > 0) {
      bk.flutterTimer = Math.max(0, bk.flutterTimer - dt);
    }
    const flutter = bk.flutterTimer > 0 ? Math.sin(bk.flutterTimer * 24) * 0.34 * bk.flutterTimer : 0;
    bk.group.position.y = bk.basePos.y + Math.sin(timeSec * 1.1 + bk.phase) * 0.22 + (bk.flutterTimer > 0 ? 0.16 * bk.flutterTimer : 0);
    bk.group.rotation.y = timeSec * 0.22 + bk.phase;
    const flap = 0.22 + Math.sin(timeSec * 2.1 + bk.phase) * 0.08 + flutter;
    bk.rightWing.rotation.z = flap;
    bk.leftWing.rotation.z = -flap;
  }

  // Update quiet return rift proximity shimmer
  const rr = realm.returnRift;
  const dist = Math.hypot(playerPos.x - rr.position.x, playerPos.z - rr.position.z);
  const targetReveal = dist < 8.5 ? THREE.MathUtils.clamp(0.45 + (8.5 - dist) / 5.5 * 0.55, 0.45, 1.0) : 0.36;
  rr.revealAmount += (targetReveal - rr.revealAmount) * (1 - Math.exp(-3.2 * dt));

  rr.archOuterMat.opacity = rr.revealAmount * 0.55;
  rr.archInnerMat.opacity = rr.revealAmount * 0.72;
  rr.veilMat.uniforms.uTime.value = timeSec;
  rr.veilMat.uniforms.uReveal.value = rr.revealAmount;
  rr.dustMat.opacity = rr.revealAmount * 0.78;
  rr.ringMesh.scale.setScalar(0.95 + Math.sin(timeSec * 1.5) * 0.06 + rr.revealAmount * 0.14);

  const dAttr = rr.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
  const dArr = dAttr.array as Float32Array;
  const dCount = dArr.length / 3;
  for (let i = 0; i < dCount; i++) {
    let y = dArr[i * 3 + 1] + (0.38 + (i % 3) * 0.14) * dt;
    if (y > 2.5) y = 0.05;
    dArr[i * 3] = rr.dustBase[i * 3] + Math.sin(timeSec * 1.2 + i) * 0.12;
    dArr[i * 3 + 1] = y;
    dArr[i * 3 + 2] = rr.dustBase[i * 3 + 2] + Math.cos(timeSec * 1.1 + i) * 0.1;
  }
  dAttr.needsUpdate = true;

  return { returnRiftDist: dist, returnRiftReveal: rr.revealAmount };
}
