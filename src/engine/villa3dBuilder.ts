import * as THREE from 'three';
import { GAME_HALL_BY_ID, type GameHallLaunchId } from '../data/gameHallCatalog';
import { POOL_4F_RECT, type FloorMapConfig, type FloorZoneRect } from '../data/villaMaps';
import { getFoodDef } from '../data/foodCatalog';
import { isLunarFestival, type ActiveFestival } from '../systems/newYear';
import { MAP_COLS, MAP_ROWS } from './iso';
import type { LoadedAssets } from './assetLoader';
import type { FloorId, FurnitureInstance, Painting, TimeOfDay, WorldSyncState } from '../types';

export interface BuiltFurnitureEntry3D {
  instance: FurnitureInstance;
  group: THREE.Group;
  pointLight?: THREE.PointLight;
  lightKind?: 'fireplace' | 'always' | 'left' | 'right' | 'xmas_tree';
  pedestalRing?: THREE.Mesh;
  pedestalHalo?: THREE.Mesh;
  fireEmberMesh?: THREE.Mesh;
}

export interface BuiltRoom3D {
  floor: FloorId;
  root: THREE.Group;
  floorClickMeshes: THREE.Object3D[];
  interactiveMeshes: THREE.Object3D[];
  furnitureEntries: Map<string, BuiltFurnitureEntry3D>;
  wallLeftGroup: THREE.Group | null;
  wallRightGroup: THREE.Group | null;
  wallFadeMaterialsLeft: THREE.MeshStandardMaterial[];
  wallFadeMaterialsRight: THREE.MeshStandardMaterial[];
  windowPanes: THREE.MeshStandardMaterial[];
  waterMesh: THREE.Mesh | null;
  marqueeBulbs: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export interface Villa3DTextureBank {
  woodOak: THREE.Texture;
  woodWalnut: THREE.Texture;
  woodDriftwood: THREE.Texture;
  woodParquet: THREE.Texture;
  slateStone: THREE.Texture;
  gymRubber: THREE.Texture;
  kitchenTile: THREE.Texture;
  balconyDeck: THREE.Texture;
  wallpaperWarm: THREE.Texture;
  wallpaperSage: THREE.Texture;
  wallpaperBrick: THREE.Texture;
  wallpaperArcade: THREE.Texture;
  carpetHypixel: THREE.Texture;
  grassYard: THREE.Texture;
  asphaltRoad: THREE.Texture;
  dispose: () => void;
}

function makePixelCanvasTex(
  w: number,
  h: number,
  repeatX: number,
  repeatY: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function configurePixelTex(tex: THREE.Texture, rx: number, ry: number): THREE.Texture {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds procedural HD-2D pixel textures immediately (zero-latency fallback)
 * and upgrades woodOak & wallpaperWarm with Nano Banana textures if present in public/assets/hd2d/.
 */
export function createVilla3DTextureBank(onAsyncUpgrade?: () => void): Villa3DTextureBank {
  const allTextures: THREE.Texture[] = [];

  const drawPlankTex = (
    ctx: CanvasRenderingContext2D,
    pal: [string, string, string, string],
    seam: string,
    grain: string
  ) => {
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, 64, 64);
    for (let row = 0; row < 4; row++) {
      const y = row * 16;
      const shift = (row % 2) * 32;
      ctx.fillStyle = pal[row % pal.length];
      ctx.fillRect(0, y, 64, 15);
      ctx.fillStyle = pal[(row + 2) % pal.length];
      ctx.fillRect(shift, y, 32, 15);
      ctx.fillStyle = seam;
      ctx.fillRect(0, y + 15, 64, 1);
      ctx.fillRect(shift % 64, y, 1, 16);
      ctx.fillRect((shift + 32) % 64, y, 1, 16);
      ctx.fillStyle = grain;
      ctx.fillRect((10 + row * 13) % 56, y + 5, 7, 1);
      ctx.fillRect((34 + row * 17) % 54, y + 10, 9, 1);
    }
  };

  const woodOak = makePixelCanvasTex(64, 64, 8, 8, (ctx) =>
    drawPlankTex(ctx, ['#c99763', '#bf8c58', '#d0a06c', '#b47f4d'], '#6b4326', 'rgba(255,238,205,0.25)')
  );
  const woodWalnut = makePixelCanvasTex(64, 64, 8, 8, (ctx) =>
    drawPlankTex(ctx, ['#65442d', '#5c3c26', '#6f4c34', '#523420'], '#2e1b0f', 'rgba(225,185,140,0.16)')
  );
  const woodDriftwood = makePixelCanvasTex(64, 64, 8, 8, (ctx) =>
    drawPlankTex(ctx, ['#e2d5be', '#d9cab1', '#eae0cc', '#cfc0a6'], '#9c8669', 'rgba(255,252,244,0.35)')
  );
  const woodParquet = makePixelCanvasTex(64, 64, 10, 10, (ctx) => {
    const cA = '#9c6c49';
    const cB = '#895d3d';
    for (let gy = 0; gy < 2; gy++) {
      for (let gx = 0; gx < 2; gx++) {
        const ox = gx * 32;
        const oy = gy * 32;
        const horiz = (gx + gy) % 2 === 0;
        ctx.fillStyle = horiz ? cA : cB;
        ctx.fillRect(ox, oy, 32, 32);
        ctx.fillStyle = 'rgba(48,26,14,0.35)';
        if (horiz) {
          for (let i = 1; i <= 4; i++) ctx.fillRect(ox, oy + i * 8 - 1, 32, 1);
        } else {
          for (let i = 1; i <= 4; i++) ctx.fillRect(ox + i * 8 - 1, oy, 1, 32);
        }
      }
    }
  });

  const slateStone = makePixelCanvasTex(64, 64, 8, 8, (ctx) => {
    ctx.fillStyle = '#3d4149';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#353941';
    ctx.fillRect(0, 0, 31, 31);
    ctx.fillStyle = '#454a54';
    ctx.fillRect(32, 32, 31, 31);
    ctx.fillStyle = '#23262c';
    ctx.fillRect(0, 31, 64, 2);
    ctx.fillRect(31, 0, 2, 64);
    ctx.fillStyle = 'rgba(210,220,235,0.12)';
    ctx.fillRect(8, 12, 5, 2);
    ctx.fillRect(42, 46, 6, 2);
  });

  const gymRubber = makePixelCanvasTex(64, 64, 8, 8, (ctx) => {
    ctx.fillStyle = '#2c313a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#22262e';
    ctx.strokeStyle = '#20242c';
    ctx.strokeRect(0.5, 0.5, 63, 63);
    const specks = [
      [10, 14, '#6ad7f0'],
      [28, 8, '#cfd8e3'],
      [48, 22, '#6ad7f0'],
      [18, 42, '#cfd8e3'],
      [38, 50, '#9be7ff'],
      [54, 44, '#cfd8e3'],
    ] as const;
    for (const [sx, sy, col] of specks) {
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, 2, 2);
    }
  });

  const kitchenTile = makePixelCanvasTex(64, 64, 4, 4, (ctx) => {
    for (let gy = 0; gy < 2; gy++) {
      for (let gx = 0; gx < 2; gx++) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? '#f0e5d1' : '#e2dbc9';
        ctx.fillRect(gx * 32, gy * 32, 32, 32);
        ctx.fillStyle = (gx + gy) % 2 === 0 ? '#f8f1e4' : '#ece6d8';
        ctx.fillRect(gx * 32 + 3, gy * 32 + 3, 25, 25);
        ctx.fillStyle = '#c8baa2';
        ctx.fillRect(gx * 32, gy * 32 + 31, 32, 1);
        ctx.fillRect(gx * 32 + 31, gy * 32, 1, 32);
      }
    }
  });

  const balconyDeck = makePixelCanvasTex(64, 64, 4, 4, (ctx) => {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#a77b52' : '#966b45';
      ctx.fillRect(0, i * 16, 64, 14);
      ctx.fillStyle = '#3a2313';
      ctx.fillRect(0, i * 16 + 14, 64, 2);
    }
  });

  const wallpaperWarm = makePixelCanvasTex(64, 64, 10, 2, (ctx) => {
    ctx.fillStyle = '#f3e6cf';
    ctx.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? '#eadac0' : '#efe1c9';
      ctx.fillRect(x, 0, 4, 64);
      ctx.fillStyle = 'rgba(168, 134, 96, 0.16)';
      ctx.fillRect(x + 4, 0, 1, 64);
    }
  });

  const wallpaperSage = makePixelCanvasTex(64, 64, 10, 2, (ctx) => {
    ctx.fillStyle = '#7d947b';
    ctx.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? '#738a71' : '#859c83';
      ctx.fillRect(x, 0, 4, 64);
    }
  });

  const wallpaperBrick = makePixelCanvasTex(64, 64, 10, 3, (ctx) => {
    ctx.fillStyle = '#8d7868';
    ctx.fillRect(0, 0, 64, 64);
    const cols = ['#6f3428', '#7d3c2f', '#612c22', '#75382c'];
    for (let row = 0; row < 4; row++) {
      const y = row * 16;
      const off = (row % 2) * 16;
      for (let bx = -16; bx < 64; bx += 32) {
        ctx.fillStyle = cols[(row + Math.abs(bx)) % cols.length];
        ctx.fillRect(bx + off + 1, y + 1, 30, 14);
      }
    }
  });

  const wallpaperArcade = makePixelCanvasTex(64, 64, 10, 2, (ctx) => {
    ctx.fillStyle = '#2d2040';
    ctx.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 16) {
      ctx.fillStyle = '#35264b';
      ctx.fillRect(x, 0, 8, 64);
    }
    ctx.fillStyle = 'rgba(255, 214, 112, 0.14)';
    ctx.fillRect(6, 14, 2, 2);
    ctx.fillRect(38, 42, 2, 2);
  });

  const carpetHypixel = makePixelCanvasTex(64, 64, 1, 6, (ctx) => {
    ctx.fillStyle = '#e8bd63';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#a82d46';
    ctx.fillRect(5, 0, 54, 64);
    ctx.fillStyle = '#be3854';
    ctx.fillRect(14, 0, 36, 64);
    ctx.fillStyle = 'rgba(255, 232, 158, 0.35)';
    ctx.fillRect(10, 0, 1, 64);
    ctx.fillRect(53, 0, 1, 64);
  });

  const grassYard = makePixelCanvasTex(64, 64, 8, 8, (ctx) => {
    ctx.fillStyle = '#5c7c52';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#6a8d5e';
    ctx.fillRect(8, 10, 6, 3);
    ctx.fillRect(38, 24, 7, 3);
    ctx.fillRect(20, 48, 6, 3);
    ctx.fillStyle = '#4c6943';
    ctx.fillRect(24, 16, 5, 3);
    ctx.fillRect(48, 52, 5, 3);
  });

  const asphaltRoad = makePixelCanvasTex(64, 64, 8, 3, (ctx) => {
    ctx.fillStyle = '#363c45';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#414852';
    ctx.fillRect(12, 18, 3, 2);
    ctx.fillRect(44, 42, 3, 2);
    ctx.fillStyle = '#f2d16b';
    ctx.fillRect(8, 30, 22, 3);
  });

  allTextures.push(
    woodOak,
    woodWalnut,
    woodDriftwood,
    woodParquet,
    slateStone,
    gymRubber,
    kitchenTile,
    balconyDeck,
    wallpaperWarm,
    wallpaperSage,
    wallpaperBrick,
    wallpaperArcade,
    carpetHypixel,
    grassYard,
    asphaltRoad
  );

  const bank: Villa3DTextureBank = {
    woodOak,
    woodWalnut,
    woodDriftwood,
    woodParquet,
    slateStone,
    gymRubber,
    kitchenTile,
    balconyDeck,
    wallpaperWarm,
    wallpaperSage,
    wallpaperBrick,
    wallpaperArcade,
    carpetHypixel,
    grassYard,
    asphaltRoad,
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };

  // Optional Nano Banana HD-2D texture upgrade (gracefully falls back to procedural canvas textures if absent/offline)
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    const loader = new THREE.TextureLoader();
    loader.load(
      './assets/hd2d/wood_floor.png',
      (loaded) => {
        configurePixelTex(loaded, 7, 7);
        allTextures.push(loaded);
        bank.woodOak = loaded;
        onAsyncUpgrade?.();
      },
      undefined,
      () => {}
    );
    loader.load(
      './assets/hd2d/warm_wallpaper.png',
      (loaded) => {
        configurePixelTex(loaded, 8, 2);
        allTextures.push(loaded);
        bank.wallpaperWarm = loaded;
        onAsyncUpgrade?.();
      },
      undefined,
      () => {}
    );
  }

  return bank;
}

function makeArcadeMarqueeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#21112d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f5c451';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.strokeStyle = '#3ef0ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 480, 96);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 34px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#ffe58f';
  ctx.fillText('🎮 VILLIA ARCADE · 游戏大厅', 256, 50);
  ctx.font = '800 20px ui-monospace, monospace';
  ctx.fillStyle = '#8ef5ff';
  ctx.fillText('★ CLICK ANY NPC OR PRESS [E] TO PLAY ★', 256, 88);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePaintingTexture(painting?: Painting): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fbf3e2';
  ctx.fillRect(0, 0, 32, 32);
  if (painting && painting.pixels?.length === 1024) {
    for (let i = 0; i < 1024; i++) {
      const col = painting.pixels[i];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(i % 32, Math.floor(i / 32), 1, 1);
    }
  } else {
    // Cozy default landscape sketch
    ctx.fillStyle = '#fce1b6';
    ctx.fillRect(2, 2, 28, 18);
    ctx.fillStyle = '#eb985b';
    ctx.fillRect(20, 6, 6, 6);
    ctx.fillStyle = '#6f966d';
    ctx.fillRect(2, 17, 28, 13);
    ctx.fillStyle = '#4f7350';
    ctx.fillRect(6, 13, 8, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function zoneStyleForKind(
  kind: FloorZoneRect['kind'],
  textures: Villa3DTextureBank
): { color: number; map?: THREE.Texture; y: number; round?: boolean; trim?: number } {
  switch (kind) {
    case 'kitchen_tile':
      return { color: 0xffffff, map: textures.kitchenTile, y: 0.012 };
    case 'walnut_wood':
      return { color: 0xffffff, map: textures.woodWalnut, y: 0.008 };
    case 'pale_driftwood':
      return { color: 0xffffff, map: textures.woodDriftwood, y: 0.008 };
    case 'slate_stone':
      return { color: 0xffffff, map: textures.slateStone, y: 0.008 };
    case 'gym_rubber':
      return { color: 0xffffff, map: textures.gymRubber, y: 0.01 };
    case 'balcony_deck':
      return { color: 0xffffff, map: textures.balconyDeck, y: 0.014 };
    case 'rug_living':
      return { color: 0xead8be, y: 0.022, trim: 0xc49563 };
    case 'rug_entry':
      return { color: 0xc9825b, y: 0.022, trim: 0xf0d9b5 };
    case 'rug_bedroom':
    case 'rug_round_bedroom':
      return { color: 0xe6d6c3, y: 0.022, round: true, trim: 0xb08b67 };
    case 'gallery_runner':
      return { color: 0x8f4038, y: 0.022, trim: 0xdfc082 };
    case 'rug_study':
      return { color: 0xc47b5a, y: 0.022, trim: 0xeed7b2 };
    case 'rug_cellar':
      return { color: 0x7b3330, y: 0.022, trim: 0xc89d5c };
    case 'rug_nook':
      return { color: 0x677e66, y: 0.022, trim: 0xd8c8a8 };
    default:
      return { color: 0xd8be9c, y: 0.018 };
  }
}

export function getWindowGlassColor(tod: TimeOfDay): { color: number; emissive: number; intensity: number } {
  if (tod === 'night') {
    return { color: 0x263c6e, emissive: 0x1d315c, intensity: 0.65 };
  }
  if (tod === 'dusk') {
    return { color: 0xffb273, emissive: 0xf07f42, intensity: 0.92 };
  }
  return { color: 0xc4ecff, emissive: 0x9ad8ff, intensity: 0.88 };
}

/**
 * Constructs the complete HD-2D 3D miniature room diorama directly from the 2D `FloorMapConfig`.
 */
export function buildRoom3D(
  map: FloorMapConfig,
  world: WorldSyncState,
  assets: LoadedAssets,
  textures: Villa3DTextureBank,
  xmasActive: boolean,
  activeFestival: ActiveFestival = 'normal'
): BuiltRoom3D {
  const newYearActive = activeFestival !== 'normal';
  const lunarActive = isLunarFestival(activeFestival);
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const floorClickMeshes: THREE.Object3D[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];
  const furnitureEntries = new Map<string, BuiltFurnitureEntry3D>();
  const wallFadeMaterialsLeft: THREE.MeshStandardMaterial[] = [];
  const wallFadeMaterialsRight: THREE.MeshStandardMaterial[] = [];
  const windowPanes: THREE.MeshStandardMaterial[] = [];
  const marqueeBulbs: THREE.MeshStandardMaterial[] = [];
  let waterMesh: THREE.Mesh | null = null;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    cast = true,
    receive = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  };

  // === 1. Miniature Diorama Plinth & Main Floor ===
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2417, roughness: 0.85, metalness: 0.05 })
  );
  addBox(root, MAP_COLS + 1.1, 0.52, MAP_ROWS + 1.1, plinthMat, 12, -0.34, 12, false, true);

  const brassRimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc89952, roughness: 0.45, metalness: 0.45 })
  );
  addBox(root, MAP_COLS + 1.24, 0.06, MAP_ROWS + 1.24, brassRimMat, 12, -0.1, 12, false, false);

  const baseTex =
    map.floor === 'gameroom'
      ? textures.woodParquet
      : map.floor === 2
        ? textures.woodWalnut
        : map.floor === 3
          ? textures.woodDriftwood
          : map.floor === 4
            ? textures.gymRubber
            : map.floor === 0
              ? textures.slateStone
              : map.floor === 'yard' || map.floor === 'lake'
                ? textures.grassYard
                : map.floor === 'road'
                  ? textures.asphaltRoad
                  : textures.woodOak;

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: baseTex,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const mainFloor = addBox(root, MAP_COLS, 0.16, MAP_ROWS, floorMat, 12, -0.08, 12, false, true);
  mainFloor.userData.isFloor = true;
  floorClickMeshes.push(mainFloor);

  // === 2. Zone Rugs & Tile Mats (reused directly from 2D `map.zones`) ===
  for (const z of map.zones) {
    if (z.w >= 23.5 && z.h >= 23.5) continue; // full-floor base already applied
    const st = zoneStyleForKind(z.kind, textures);
    const cx = z.x + z.w * 0.5;
    const cz = z.y + z.h * 0.5;
    const zMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: st.color,
        map: st.map ?? null,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    if (st.round) {
      const r = Math.min(z.w, z.h) * 0.48;
      if (st.trim) {
        const trimM = trackMat(new THREE.MeshStandardMaterial({ color: st.trim, roughness: 0.9 }));
        const outer = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r + 0.14, r + 0.14, 0.02, 28)), trimM);
        outer.position.set(cx, st.y * 0.6, cz);
        outer.receiveShadow = true;
        outer.userData.isFloor = true;
        root.add(outer);
        floorClickMeshes.push(outer);
      }
      const rug = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r, r, 0.028, 28)), zMat);
      rug.position.set(cx, st.y, cz);
      rug.receiveShadow = true;
      rug.userData.isFloor = true;
      root.add(rug);
      floorClickMeshes.push(rug);
    } else {
      if (st.trim) {
        const trimM = trackMat(new THREE.MeshStandardMaterial({ color: st.trim, roughness: 0.9 }));
        const border = addBox(root, z.w + 0.22, 0.018, z.h + 0.22, trimM, cx, st.y * 0.6, cz, false, true);
        border.userData.isFloor = true;
        floorClickMeshes.push(border);
      }
      const slab = addBox(root, z.w, 0.026, z.h, zMat, cx, st.y, cz, false, true);
      slab.userData.isFloor = true;
      floorClickMeshes.push(slab);
    }
  }

  // === 3. Special Floor Diorama Features (Game Room Carpets, 4F Pool, Outdoor Water/Road) ===
  if (map.floor === 'gameroom') {
    const carpetMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.carpetHypixel, roughness: 0.88 })
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe8bd63, roughness: 0.45, metalness: 0.35 })
    );
    const crimsonMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa82d46, roughness: 0.86 })
    );
    // Grand diagonal Hypixel velvet carpet runway from (5.4, 5.4) to (20.2, 20.2)
    const diagLen = Math.hypot(20.2 - 5.4, 20.2 - 5.4);
    const runway = addBox(root, 2.35, 0.025, diagLen, carpetMat, 12.8, 0.015, 12.8, false, true);
    runway.rotation.y = Math.PI / 4;
    runway.userData.isFloor = true;
    floorClickMeshes.push(runway);

    // Hero center circular medallion under Pillow Duel spotlight (6.9, 6.9)
    const heroGold = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.15, 2.15, 0.024, 32)), goldMat);
    heroGold.position.set(6.9, 0.018, 6.9);
    heroGold.receiveShadow = true;
    heroGold.userData.isFloor = true;
    root.add(heroGold);
    floorClickMeshes.push(heroGold);

    const heroRed = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.92, 1.92, 0.03, 32)), crimsonMat);
    heroRed.position.set(6.9, 0.022, 6.9);
    heroRed.receiveShadow = true;
    heroRed.userData.isFloor = true;
    root.add(heroRed);
    floorClickMeshes.push(heroRed);

    // Entrance lobby circular medallion near (18.6, 18.6)
    const lobbyGold = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.9, 1.9, 0.024, 28)), goldMat);
    lobbyGold.position.set(18.6, 0.018, 18.6);
    lobbyGold.receiveShadow = true;
    lobbyGold.userData.isFloor = true;
    root.add(lobbyGold);
    floorClickMeshes.push(lobbyGold);

    const lobbyCore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.68, 1.68, 0.03, 28)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x34234f, roughness: 0.82 }))
    );
    lobbyCore.position.set(18.6, 0.022, 18.6);
    lobbyCore.receiveShadow = true;
    lobbyCore.userData.isFloor = true;
    root.add(lobbyCore);
    floorClickMeshes.push(lobbyCore);
  } else if (map.floor === 4) {
    // 4F Cantilevered glass swimming pool
    const px = POOL_4F_RECT.x + POOL_4F_RECT.w * 0.5;
    const pz = POOL_4F_RECT.y + POOL_4F_RECT.h * 0.5;
    const poolBasinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x248fb2, roughness: 0.4 }));
    addBox(root, POOL_4F_RECT.w, 0.06, POOL_4F_RECT.h, poolBasinMat, px, 0.02, pz, false, true);

    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5ce0ff,
        emissive: 0x1b6d8c,
        emissiveIntensity: 0.38,
        transparent: true,
        opacity: 0.76,
        roughness: 0.16,
        metalness: 0.1,
      })
    );
    waterMesh = addBox(root, POOL_4F_RECT.w - 0.2, 0.24, POOL_4F_RECT.h - 0.2, waterMat, px, 0.15, pz, false, false);
    waterMesh.userData.isFloor = true;
    floorClickMeshes.push(waterMesh);

    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd7f7ff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.12,
      })
    );
    addBox(root, POOL_4F_RECT.w, 0.55, 0.08, glassMat, px, 0.28, POOL_4F_RECT.y, false, false);
    addBox(root, POOL_4F_RECT.w, 0.55, 0.08, glassMat, px, 0.28, POOL_4F_RECT.y + POOL_4F_RECT.h, false, false);
    addBox(root, 0.08, 0.55, POOL_4F_RECT.h, glassMat, POOL_4F_RECT.x + POOL_4F_RECT.w, 0.28, pz, false, false);
  } else if (map.floor === 'lake') {
    const lakeWaterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3889b8,
        emissive: 0x113a59,
        emissiveIntensity: 0.3,
        roughness: 0.22,
      })
    );
    waterMesh = addBox(root, 10.8, 0.08, 24, lakeWaterMat, 18.6, 0.02, 12, false, true);
    const pierMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.balconyDeck, roughness: 0.85 }));
    const pier = addBox(root, 8.2, 0.14, 3.0, pierMat, 16.5, 0.09, 11.0, true, true);
    pier.userData.isFloor = true;
    floorClickMeshes.push(pier);
  } else if (map.floor === 'yard') {
    const pondMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3d94b5, roughness: 0.25 }));
    waterMesh = addBox(root, 4.2, 0.06, 3.0, pondMat, 16.6, 0.03, 18.6, false, true);
  } else if (map.floor === 'road') {
    const sandMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6cfa8, roughness: 0.92 }));
    addBox(root, 24, 0.03, 7.6, sandMat, 12, 0.015, 3.8, false, true);
    const curbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.85 }));
    const promenade = addBox(root, 24, 0.04, 8.2, curbMat, 12, 0.02, 19.8, false, true);
    promenade.userData.isFloor = true;
    floorClickMeshes.push(promenade);
  }

  // === 4. Double-Sided Back Walls, Windows & Architectural Stairs (Indoor Rooms) ===
  let wallLeftGroup: THREE.Group | null = null;
  let wallRightGroup: THREE.Group | null = null;

  if (!map.isOutdoor) {
    const WALL_H = 3.75;
    const WALL_T = 0.34;
    const WAINSCOT_H = 1.15;

    const wallTex =
      map.floor === 'gameroom'
        ? textures.wallpaperArcade
        : map.floor === 2
          ? textures.wallpaperSage
          : map.floor === 0
            ? textures.wallpaperBrick
            : textures.wallpaperWarm;

    const makeWallMat = (color: number, mapTex: THREE.Texture | null, sideList: THREE.MeshStandardMaterial[]) => {
      const m = trackMat(
        new THREE.MeshStandardMaterial({
          color,
          map: mapTex,
          roughness: 0.86,
          metalness: 0.03,
          side: THREE.DoubleSide,
        })
      );
      sideList.push(m);
      return m;
    };

    const wainscotColor = map.floor === 'gameroom' ? 0x4f3224 : map.floor === 0 ? 0x472c1e : 0x7c5335;
    const trimColor = map.floor === 'gameroom' ? 0xd4a359 : 0x543622;
    const outerShellColor = 0x3b2417;

    // --- NW Left Wall (along X = 0, Z = 0..24) ---
    wallLeftGroup = new THREE.Group();
    root.add(wallLeftGroup);
    const wlUpperMat = makeWallMat(0xffffff, wallTex, wallFadeMaterialsLeft);
    const wlWainscotMat = makeWallMat(wainscotColor, null, wallFadeMaterialsLeft);
    const wlOuterMat = makeWallMat(outerShellColor, null, wallFadeMaterialsLeft);
    const wlTrimMat = makeWallMat(trimColor, null, wallFadeMaterialsLeft);

    // Outer wooden back face + interior wallpaper + interior wainscot
    addBox(wallLeftGroup, 0.14, WALL_H, MAP_ROWS + WALL_T, wlOuterMat, -0.2, WALL_H * 0.5, 12 - WALL_T * 0.5);
    addBox(
      wallLeftGroup,
      0.2,
      WALL_H - WAINSCOT_H,
      MAP_ROWS,
      wlUpperMat,
      -0.03,
      WAINSCOT_H + (WALL_H - WAINSCOT_H) * 0.5,
      12
    );
    addBox(wallLeftGroup, 0.22, WAINSCOT_H, MAP_ROWS, wlWainscotMat, -0.02, WAINSCOT_H * 0.5, 12);
    addBox(wallLeftGroup, 0.28, 0.08, MAP_ROWS, wlTrimMat, 0.01, WAINSCOT_H, 12);
    addBox(wallLeftGroup, 0.36, 0.12, MAP_ROWS + WALL_T, wlTrimMat, -0.09, WALL_H + 0.04, 12 - WALL_T * 0.5);

    // --- NE Right Wall (along Z = 0, X = 0..24) ---
    wallRightGroup = new THREE.Group();
    root.add(wallRightGroup);
    const wrUpperMat = makeWallMat(0xf7efe4, wallTex, wallFadeMaterialsRight);
    const wrWainscotMat = makeWallMat(wainscotColor, null, wallFadeMaterialsRight);
    const wrOuterMat = makeWallMat(outerShellColor, null, wallFadeMaterialsRight);
    const wrTrimMat = makeWallMat(trimColor, null, wallFadeMaterialsRight);

    addBox(wallRightGroup, MAP_COLS + WALL_T, WALL_H, 0.14, wrOuterMat, 12 - WALL_T * 0.5, WALL_H * 0.5, -0.2);
    addBox(
      wallRightGroup,
      MAP_COLS,
      WALL_H - WAINSCOT_H,
      0.2,
      wrUpperMat,
      12,
      WAINSCOT_H + (WALL_H - WAINSCOT_H) * 0.5,
      -0.03
    );
    addBox(wallRightGroup, MAP_COLS, WAINSCOT_H, 0.22, wrWainscotMat, 12, WAINSCOT_H * 0.5, -0.02);
    addBox(wallRightGroup, MAP_COLS, 0.08, 0.28, wrTrimMat, 12, WAINSCOT_H, 0.01);
    addBox(wallRightGroup, MAP_COLS + WALL_T, 0.12, 0.36, wrTrimMat, 12 - WALL_T * 0.5, WALL_H + 0.04, -0.09);

    // Corner apex pillar
    const cornerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b2f1e, roughness: 0.75 }));
    addBox(root, 0.36, WALL_H + 0.14, 0.36, cornerMat, -0.04, (WALL_H + 0.14) * 0.5, -0.04);

    // --- 3D Windows from `map.windows` ---
    const winColor = getWindowGlassColor(world.timeOfDay);
    for (const win of map.windows) {
      const span = Math.max(1.4, win.end - win.start);
      const mid = (win.start + win.end) * 0.5;
      const paneMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: winColor.color,
          emissive: winColor.emissive,
          emissiveIntensity: winColor.intensity,
          roughness: 0.18,
          metalness: 0.08,
        })
      );
      windowPanes.push(paneMat);
      const frameMat = win.wall === 'left' ? wlTrimMat : wrTrimMat;
      const parent = win.wall === 'left' ? wallLeftGroup : wallRightGroup;
      if (win.wall === 'left') {
        wallFadeMaterialsLeft.push(paneMat);
        addBox(parent, 0.1, 1.85, span, paneMat, 0.11, 2.18, mid, false, false);
        addBox(parent, 0.16, 0.1, span + 0.2, frameMat, 0.12, 3.14, mid);
        addBox(parent, 0.16, 0.12, span + 0.24, frameMat, 0.13, 1.24, mid);
        const mullions = Math.max(1, Math.round(span / 2.2));
        for (let i = 0; i <= mullions; i++) {
          const mz = win.start + (span * i) / mullions;
          addBox(parent, 0.14, 1.9, 0.08, frameMat, 0.12, 2.18, mz);
        }
      } else {
        wallFadeMaterialsRight.push(paneMat);
        addBox(parent, span, 1.85, 0.1, paneMat, mid, 2.18, 0.11, false, false);
        addBox(parent, span + 0.2, 0.1, 0.16, frameMat, mid, 3.14, 0.12);
        addBox(parent, span + 0.24, 0.12, 0.16, frameMat, mid, 1.24, 0.13);
        const mullions = Math.max(1, Math.round(span / 2.2));
        for (let i = 0; i <= mullions; i++) {
          const mx = win.start + (span * i) / mullions;
          addBox(parent, 0.08, 1.9, 0.14, frameMat, mx, 2.18, 0.12);
        }
      }
    }

    // --- Architectural Warm-Wood Stepped Staircase (楼梯) beside Sightseeing Elevator on Villa Floors ---
    if (typeof map.floor === 'number') {
      const stairGroup = new THREE.Group();
      const stairOakMat = makeWallMat(0xb8814d, null, wallFadeMaterialsRight);
      const stairDarkMat = makeWallMat(0x5e3c23, null, wallFadeMaterialsRight);
      const stepCount = 9;
      const startX = 12.55;
      const stepW = 0.22;
      const stepH = 0.26;
      const stairD = 0.92;
      for (let i = 0; i < stepCount; i++) {
        const h = (i + 1) * stepH;
        const sx = startX + i * stepW;
        addBox(stairGroup, stepW + 0.03, 0.07, stairD, stairOakMat, sx, h, 0.56);
        addBox(stairGroup, stepW, h - 0.04, stairD - 0.08, stairDarkMat, sx, (h - 0.04) * 0.5, 0.53);
        if (i % 2 === 0 || i === stepCount - 1) {
          addBox(stairGroup, 0.05, 0.62, 0.05, stairDarkMat, sx, h + 0.31, 0.98);
        }
      }
      // Angled wooden handrail
      const railLen = Math.hypot(stepCount * stepW, stepCount * stepH);
      const rail = addBox(
        stairGroup,
        railLen + 0.2,
        0.06,
        0.07,
        stairOakMat,
        startX + (stepCount - 1) * stepW * 0.5,
        stepCount * stepH * 0.5 + 0.75,
        0.98
      );
      rail.rotation.z = Math.atan2(stepCount * stepH, stepCount * stepW);
      wallRightGroup.add(stairGroup);
    }

    // --- 1F Front Door & Photo Wall ---
    if (map.floor === 1) {
      const doorFrameMat = makeWallMat(0x593822, null, wallFadeMaterialsRight);
      const doorPanelMat = makeWallMat(0x9b683e, null, wallFadeMaterialsRight);
      addBox(wallRightGroup, 1.5, 2.55, 0.14, doorFrameMat, 4.5, 1.28, 0.1);
      addBox(wallRightGroup, 1.26, 2.38, 0.16, doorPanelMat, 4.5, 1.22, 0.12);
      // Warm twine photo wall cards (x: 5.5..7.6)
      const cardMat = makeWallMat(0xfff8ea, null, wallFadeMaterialsRight);
      for (let i = 0; i < 4; i++) {
        const card = addBox(wallRightGroup, 0.38, 0.46, 0.05, cardMat, 5.65 + i * 0.52, 2.05 + (i % 2) * 0.14, 0.12);
        card.rotation.z = (i % 2 === 0 ? -1 : 1) * 0.07;
      }
    }

    // --- 2F Gallery Frames & Balcony Railing ---
    if (map.floor === 2) {
      const frameGoldMat = makeWallMat(0xc89a54, null, wallFadeMaterialsRight);
      for (let idx = 0; idx < 6; idx++) {
        const fx = 14.3 + idx * 1.45;
        addBox(wallRightGroup, 0.92, 0.92, 0.08, frameGoldMat, fx, 2.15, 0.11);
        const pTex = makePaintingTexture(world.paintings[idx]);
        ownedTextures.push(pTex);
        const pMat = trackMat(
          new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.75 })
        );
        wallFadeMaterialsRight.push(pMat);
        addBox(wallRightGroup, 0.76, 0.76, 0.09, pMat, fx, 2.15, 0.12, false, false);
      }
    }

    if (map.hasBalconyRailing) {
      const railWood = trackMat(new THREE.MeshStandardMaterial({ color: 0x8c5f3b, roughness: 0.8 }));
      addBox(root, 10.6, 0.08, 0.09, railWood, 18.1, 0.92, 23.4);
      for (let rx = 13.2; rx <= 23.2; rx += 1.25) {
        addBox(root, 0.08, 0.92, 0.08, railWood, rx, 0.46, 23.4);
      }
    }

    // --- 4F Gym Mirror Panels ---
    if (map.floor === 4) {
      const mirrorMat = makeWallMat(0xcfe4f2, null, wallFadeMaterialsLeft);
      mirrorMat.roughness = 0.08;
      mirrorMat.metalness = 0.75;
      for (let mz = 4.2; mz <= 17.5; mz += 3.4) {
        addBox(wallLeftGroup, 0.08, 2.25, 2.9, mirrorMat, 0.11, 1.95, mz, false, false);
      }
    }

    // --- Game Room Arcade Cabinets, Neon Cornice & Corner Marquee ---
    if (map.floor === 'gameroom') {
      const neonPink = makeWallMat(0xff63c3, null, wallFadeMaterialsLeft);
      neonPink.emissive.setHex(0xff4db8);
      neonPink.emissiveIntensity = 1.1;
      addBox(wallLeftGroup, 0.1, 0.09, 22.4, neonPink, 0.14, 3.45, 12, false, false);

      const neonCyan = makeWallMat(0x3ef0ff, null, wallFadeMaterialsRight);
      neonCyan.emissive.setHex(0x22d8f0);
      neonCyan.emissiveIntensity = 1.1;
      addBox(wallRightGroup, 22.4, 0.09, 0.1, neonCyan, 12, 3.45, 0.14, false, false);

      const cabBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x201730, roughness: 0.7 }));
      const buildWallCabinet = (wall: 'nw' | 'ne', pos: number, accentHex: number, screenHex: number) => {
        const g = new THREE.Group();
        const accMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: accentHex,
            emissive: accentHex,
            emissiveIntensity: 0.85,
            roughness: 0.35,
          })
        );
        const scrMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: screenHex,
            emissive: screenHex,
            emissiveIntensity: 0.7,
            roughness: 0.25,
          })
        );
        addBox(g, 0.82, 2.15, 1.05, cabBodyMat, 0, 1.08, 0);
        addBox(g, 0.86, 0.26, 0.96, accMat, 0.04, 2.02, 0, false, false);
        addBox(g, 0.12, 0.62, 0.82, scrMat, 0.4, 1.46, 0, false, false);
        addBox(g, 0.34, 0.12, 0.92, accMat, 0.46, 1.04, 0);
        if (wall === 'nw') {
          g.position.set(0.55, 0, pos);
          wallLeftGroup!.add(g);
        } else {
          g.position.set(pos, 0, 0.55);
          g.rotation.y = -Math.PI / 2;
          wallRightGroup!.add(g);
        }
      };

      buildWallCabinet('nw', 6.5, 0xff6ec7, 0x42f5ff);
      buildWallCabinet('nw', 11.2, 0xffd166, 0xff8c42);
      buildWallCabinet('nw', 16.2, 0x6ee7b7, 0x38bdf8);
      buildWallCabinet('ne', 6.5, 0x42f5ff, 0xa78bfa);
      buildWallCabinet('ne', 11.2, 0xff8fab, 0xffe066);
      buildWallCabinet('ne', 16.2, 0xfb923c, 0xf472b6);

      // Grand 3D Corner Marquee Signboard
      const marqueeGroup = new THREE.Group();
      marqueeGroup.position.set(1.15, 3.08, 1.15);
      marqueeGroup.rotation.y = Math.PI / 4;
      const mqTex = makeArcadeMarqueeTexture();
      ownedTextures.push(mqTex);
      const mqFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: mqTex,
          emissive: 0xffffff,
          emissiveMap: mqTex,
          emissiveIntensity: 0.68,
          roughness: 0.35,
        })
      );
      const mqFrameMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xd4a359, roughness: 0.4, metalness: 0.5 })
      );
      addBox(marqueeGroup, 5.2, 1.32, 0.22, mqFrameMat, 0, 0, 0);
      addBox(marqueeGroup, 5.0, 1.16, 0.26, mqFaceMat, 0, 0, 0.02, false, false);
      for (let i = 0; i < 9; i++) {
        const bulbMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xfff0a0,
            emissive: 0xffcf56,
            emissiveIntensity: 1.0,
          })
        );
        marqueeBulbs.push(bulbMat);
        const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 8, 8)), bulbMat);
        bulb.position.set(-2.2 + i * 0.55, 0.66, 0.14);
        marqueeGroup.add(bulb);
      }
      root.add(marqueeGroup);
    }
  }

  // === 4b. Lightweight 3D New Year Warm Lanterns & Golden String Lights (1F & Yard) ===
  if (newYearActive && (map.floor === 1 || map.floor === 'yard')) {
    const lanternMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd93b34,
        emissive: 0xff6238,
        emissiveIntensity: 0.72,
        roughness: 0.45,
      })
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf5cb5c,
        emissive: 0xffcf56,
        emissiveIntensity: 0.65,
        roughness: 0.35,
      })
    );
    const positions: Array<[number, number, number]> =
      map.floor === 1
        ? [
            [0.65, 3.15, 5.2],
            [0.65, 3.15, 11.4],
            [6.4, 3.15, 0.65],
            [15.2, 3.15, 0.65],
          ]
        : [
            [4.0, 2.75, 2.4],
            [11.6, 2.75, 2.4],
            [19.2, 2.75, 2.6],
          ];
    for (const [lx, ly, lz] of positions) {
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, ly, lz);
      addBox(lGroup, 0.24, 0.08, 0.24, goldMat, 0, 0.24, 0, false, false);
      addBox(lGroup, 0.38, 0.36, 0.38, lanternMat, 0, 0, 0, false, false);
      addBox(lGroup, 0.22, 0.07, 0.22, goldMat, 0, -0.22, 0, false, false);
      addBox(lGroup, 0.06, 0.22, 0.06, lanternMat, 0, -0.36, 0, false, false);
      const glow = new THREE.PointLight(0xffae5c, 0.65, 5.5, 1.8);
      glow.position.set(0, -0.05, 0);
      lGroup.add(glow);
      root.add(lGroup);
    }
    // Golden string fairy bulbs
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.06, 6, 6));
    for (let i = 0; i < 10; i++) {
      const bulb = new THREE.Mesh(bulbGeo, goldMat);
      if (map.floor === 1) {
        bulb.position.set(2.2 + i * 2.0, 3.42 - Math.sin((i / 9) * Math.PI) * 0.22, 0.42);
      } else {
        bulb.position.set(4.0 + i * 1.65, 2.95 - Math.sin((i / 9) * Math.PI) * 0.24, 2.4);
      }
      root.add(bulb);
    }

    // Spring Festival / Lunar Eve 3D Couplets (春联) & Inverted Fu diamond plaque (倒福) on 1F wall
    if (lunarActive && map.floor === 1) {
      const coupletGroup = new THREE.Group();
      // Top horizontal banner
      addBox(coupletGroup, 1.35, 0.26, 0.06, lanternMat, 10.8, 2.92, 0.26, false, false);
      addBox(coupletGroup, 1.15, 0.1, 0.07, goldMat, 10.8, 2.92, 0.27, false, false);
      // Left & Right vertical couplet scrolls
      for (const cx of [9.75, 11.85]) {
        addBox(coupletGroup, 0.24, 1.45, 0.06, lanternMat, cx, 2.05, 0.26, false, false);
        addBox(coupletGroup, 0.1, 1.15, 0.07, goldMat, cx, 2.05, 0.27, false, false);
      }
      // Diamond Fu plaque rotated 45 deg
      const fuMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.56, 0.06)), lanternMat);
      fuMesh.position.set(10.8, 2.15, 0.26);
      fuMesh.rotation.z = Math.PI / 4;
      coupletGroup.add(fuMesh);
      const fuGold = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.07)), goldMat);
      fuGold.position.set(10.8, 2.15, 0.27);
      fuGold.rotation.z = Math.PI / 4;
      coupletGroup.add(fuGold);
      root.add(coupletGroup);
    }
  }

  // === 5. Furniture & Game Room 3D Pedestals (Single-Source Mapped from `map.furniture`) ===
  for (const furn of map.furniture) {
    if (furn.christmasOnly && !xmasActive) continue;
    if (furn.newYearOnly && !newYearActive) continue;
    if (furn.lunarFestivalOnly && !lunarActive) continue;
    const entry = buildFurnitureEntry3D(furn, world, assets, trackGeo, trackMat, ownedTextures, activeFestival);
    root.add(entry.group);
    furnitureEntries.set(furn.id, entry);

    if (furn.interaction) {
      entry.group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData.furnitureId = furn.id;
          if (furn.gameNpcId) {
            child.userData.gameNpcId = furn.gameNpcId;
          }
          interactiveMeshes.push(child);
        }
      });
    }
  }

  return {
    floor: map.floor,
    root,
    floorClickMeshes,
    interactiveMeshes,
    furnitureEntries,
    wallLeftGroup,
    wallRightGroup,
    wallFadeMaterialsLeft,
    wallFadeMaterialsRight,
    windowPanes,
    waterMesh,
    marqueeBulbs,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}

function buildFurnitureEntry3D(
  furn: FurnitureInstance,
  world: WorldSyncState,
  assets: LoadedAssets,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  ownedTextures: THREE.Texture[],
  activeFestival: ActiveFestival = 'normal'
): BuiltFurnitureEntry3D {
  const group = new THREE.Group();
  group.position.set(furn.x, 0, furn.y);
  const s = furn.scale ?? 1;

  const box = (
    w: number,
    h: number,
    d: number,
    color: number,
    x: number,
    y: number,
    z: number,
    opts?: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number; opacity?: number }
  ) => {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color,
        emissive: opts?.emissive ?? 0x000000,
        emissiveIntensity: opts?.emissiveIntensity ?? 0,
        roughness: opts?.roughness ?? 0.8,
        metalness: opts?.metalness ?? 0.06,
        transparent: opts?.opacity !== undefined,
        opacity: opts?.opacity ?? 1,
      })
    );
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * s, h * s, d * s)), mat);
    m.position.set(x * s, y * s, z * s);
    m.castShadow = opts?.opacity === undefined;
    m.receiveShadow = opts?.opacity === undefined;
    group.add(m);
    return m;
  };

  let pointLight: THREE.PointLight | undefined;
  let pedestalRing: THREE.Mesh | undefined;
  let pedestalHalo: THREE.Mesh | undefined;
  let fireEmberMesh: THREE.Mesh | undefined;

  // Determine orientation toward room interior when placed near left (X < 3.6) vs back/right (Z < 4.5) wall
  const nearLeftWall = furn.x < 3.6 && furn.y > 4.0;
  const wallRotY = nearLeftWall ? Math.PI / 2 : 0;

  switch (furn.spriteKey) {
    case 'game_hall_npc': {
      // === Hypixel-style 3D Stepped Arcade Pedestal ===
      const gameEntry = furn.gameNpcId ? GAME_HALL_BY_ID[furn.gameNpcId as GameHallLaunchId] : undefined;
      const accentCol = new THREE.Color(gameEntry?.pedestalAccent ?? '#ffd166').getHex();
      const topCol = gameEntry?.featured ? 0xf3d487 : 0x584a73;

      const baseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x362d47, roughness: 0.72 }));
      const baseMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.76, 0.16, 12)), baseMat);
      baseMesh.position.y = 0.08;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      group.add(baseMesh);

      const ringMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: accentCol,
          emissive: accentCol,
          emissiveIntensity: 0.75,
          roughness: 0.3,
        })
      );
      pedestalRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.63, 0.65, 0.07, 12)), ringMat);
      pedestalRing.position.y = 0.195;
      group.add(pedestalRing);

      const topMat = trackMat(
        new THREE.MeshStandardMaterial({ color: topCol, roughness: 0.48, metalness: 0.22 })
      );
      const topMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.58, 0.61, 0.11, 12)), topMat);
      topMesh.position.y = 0.285;
      topMesh.castShadow = true;
      topMesh.receiveShadow = true;
      group.add(topMesh);

      // Golden hover / proximity halo ring on floor
      const haloMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffe26a,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      pedestalHalo = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.76, 0.96, 28)), haloMat);
      pedestalHalo.rotation.x = -Math.PI / 2;
      pedestalHalo.position.y = 0.028;
      group.add(pedestalHalo);
      break;
    }

    case 'fireplace': {
      // Cozy 3D Brick & Carved Oak Fireplace + Glowing Firebox + Flickering Warm PointLight
      group.rotation.y = wallRotY;
      box(1.9, 0.16, 1.15, 0x5c534e, 0, 0.08, 0); // stone hearth slab
      box(1.65, 1.45, 0.92, 0x7d3d30, 0, 0.88, -0.05); // brick body
      box(0.95, 2.25, 0.68, 0x70362a, 0, 1.75, -0.14); // chimney breast
      box(1.86, 0.16, 1.08, 0x8f5d38, 0, 1.62, 0.02); // carved oak mantelpiece
      box(0.86, 0.84, 0.45, 0x1e1310, 0, 0.56, 0.24); // dark firebox recess
      // Logs & glowing fire core
      box(0.58, 0.14, 0.16, 0x4a2c19, 0, 0.24, 0.28);
      fireEmberMesh = box(0.52, 0.36, 0.22, 0xff9d3b, 0, 0.42, 0.28, {
        emissive: 0xff6a1a,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      });
      pointLight = new THREE.PointLight(0xff943d, 2.2, 10.5, 1.6);
      pointLight.position.set(0, 0.85, 0.65);
      group.add(pointLight);
      break;
    }

    case 'bookshelf':
    case 'vintage_green_bookshelf':
    case 'bilingual_bookshelf': {
      group.rotation.y = wallRotY;
      const woodCol =
        furn.spriteKey === 'vintage_green_bookshelf'
          ? 0x2f5441
          : furn.spriteKey === 'bilingual_bookshelf'
            ? 0x7d4e2d
            : 0x9c683d;
      box(1.72, 2.28, 0.68, woodCol, 0, 1.14, 0);
      box(1.54, 2.06, 0.52, 0x3b2416, 0, 1.16, 0.1);
      const bookPalette = [0xc95244, 0x4d7ea8, 0x679462, 0xe0aa4f, 0x8d5b99, 0xd97f54];
      for (let tier = 0; tier < 4; tier++) {
        const sy = 0.32 + tier * 0.52;
        box(1.58, 0.06, 0.58, woodCol, 0, sy, 0.06);
        for (let b = 0; b < 7; b++) {
          const bh = 0.28 + ((tier + b) % 3) * 0.05;
          const col = bookPalette[(tier * 3 + b) % bookPalette.length];
          box(0.16, bh, 0.38, col, -0.58 + b * 0.19, sy + 0.03 + bh * 0.5, 0.12);
        }
      }
      break;
    }

    case 'elevator': {
      // Sightseeing Warm-Wood & Brass Glass Elevator Cabin
      box(2.1, 0.14, 1.7, 0x4c3120, 0, 0.07, 0);
      box(2.05, 2.85, 0.16, 0x5c3b26, 0, 1.48, -0.76);
      // Brass corner pillars
      for (const px of [-0.95, 0.95]) {
        for (const pz of [-0.75, 0.75]) {
          box(0.14, 2.85, 0.14, 0xc89a52, px, 1.48, pz, { metalness: 0.45, roughness: 0.38 });
        }
      }
      box(2.16, 0.24, 1.82, 0x5c3b26, 0, 2.96, 0);
      // Glowing floor indicator dial
      box(0.68, 0.18, 0.1, 0xffdf85, 0, 2.96, 0.88, { emissive: 0xffc24b, emissiveIntensity: 0.9 });
      // Translucent warm glass doors
      box(1.76, 2.65, 0.08, 0xd9f2ff, 0, 1.42, 0.74, { opacity: 0.36, roughness: 0.15 });
      // Interior warm ceiling glow
      box(1.5, 0.06, 1.2, 0xfff0c2, 0, 2.78, 0, { emissive: 0xffcf78, emissiveIntensity: 0.85 });
      break;
    }

    case 'coffee_table': {
      // Cozy Warm-Oak Tea Table (茶桌) with lower shelf & board game / tea tray
      box(2.25, 0.12, 1.28, 0xb6804d, 0, 0.62, 0);
      box(1.95, 0.07, 1.0, 0x99673b, 0, 0.24, 0);
      for (const lx of [-0.96, 0.96]) {
        for (const lz of [-0.5, 0.5]) {
          box(0.11, 0.6, 0.11, 0x704828, lx, 0.3, lz);
        }
      }
      // Miniature wooden board & teacups on top
      box(0.66, 0.04, 0.66, 0xe8c98e, -0.25, 0.7, 0);
      box(0.18, 0.14, 0.18, 0xf7efe2, 0.48, 0.74, -0.16);
      box(0.18, 0.14, 0.18, 0xf7efe2, 0.68, 0.74, 0.16);
      break;
    }

    case 'dining_table': {
      box(1.95, 0.12, 1.62, 0xb37c49, 0, 0.82, 0);
      for (const lx of [-0.82, 0.82]) {
        for (const lz of [-0.66, 0.66]) {
          box(0.12, 0.8, 0.12, 0x754b2a, lx, 0.4, lz);
        }
      }
      // Render active 1F table food items if present, or automatic festival feast spread!
      if (world.tableItems.length > 0) {
        for (const item of world.tableItems) {
          const def = getFoodDef(item.item);
          const sx = item.slotIndex === 0 ? -0.52 : item.slotIndex === 2 ? 0.52 : 0;
          const sz = item.slotIndex === 0 ? -0.24 : item.slotIndex === 2 ? 0.24 : 0;
          box(0.42, 0.04, 0.42, 0xfaf4e8, sx, 0.9, sz);
          if ((item.bitesLeft ?? 3) > 0) {
            const foodCol = def.preferCenter ? 0xe68a5c : 0xd4944e;
            box(0.24, 0.14, 0.24, foodCol, sx, 0.98, sz);
          }
        }
      } else if (isLunarFestival(activeFestival)) {
        // Festive crimson-gold runner + 4 Reunion Dinner dishes (Dumplings, Fish, Meatballs, Tangyuan)
        box(1.5, 0.02, 0.72, 0xc8342e, 0, 0.89, 0);
        box(1.54, 0.015, 0.76, 0xf5cb5c, 0, 0.885, 0);
        // Dumplings
        box(0.38, 0.04, 0.38, 0xfaf4e8, -0.52, 0.92, -0.24);
        box(0.24, 0.12, 0.24, 0xfff3d4, -0.52, 0.99, -0.24);
        // Steamed Fish
        box(0.52, 0.04, 0.32, 0xfaf4e8, 0.04, 0.92, -0.14);
        box(0.38, 0.11, 0.18, 0xd8d0c0, 0.04, 0.99, -0.14);
        // Four-Joy Braised Meatballs
        box(0.38, 0.04, 0.38, 0xfaf4e8, 0.54, 0.92, 0.2);
        box(0.22, 0.14, 0.22, 0x8f3b22, 0.54, 1.0, 0.2);
        // Sweet Tangyuan red bowl
        box(0.34, 0.12, 0.34, 0xc83a34, -0.18, 0.95, 0.32);
        box(0.22, 0.06, 0.22, 0xfff5e4, -0.18, 1.02, 0.32);
      } else if (activeFestival === 'new_year') {
        // New Year spread: Hot Noodles, Kue Keranjang Rice Cake, Strawberry Cake
        box(0.36, 0.12, 0.36, 0xc83a34, -0.52, 0.95, -0.22);
        box(0.26, 0.06, 0.26, 0xffefad, -0.52, 1.02, -0.22);
        box(0.4, 0.04, 0.4, 0xc83a34, 0, 0.91, 0);
        box(0.26, 0.13, 0.26, 0xd48334, 0, 0.99, 0);
        box(0.38, 0.04, 0.38, 0xfaf4e8, 0.52, 0.91, 0.22);
        box(0.24, 0.15, 0.24, 0xfff2e2, 0.52, 0.99, 0.22);
      }
      break;
    }

    case 'sofa': {
      // Cream Fabric 3-Seater Cozy Sofa facing SE
      box(3.05, 0.36, 1.28, 0xefe3cf, 0, 0.24, 0); // seat cushion base
      box(3.05, 0.72, 0.32, 0xe5d6be, 0, 0.72, -0.48); // plush backrest
      box(0.26, 0.62, 1.28, 0x9b683e, -1.42, 0.38, 0); // left wood/fabric armrest
      box(0.26, 0.62, 1.28, 0x9b683e, 1.42, 0.38, 0); // right wood/fabric armrest
      // Cozy throw pillows
      box(0.44, 0.38, 0.22, 0xd67a5c, -0.95, 0.62, -0.22);
      box(0.44, 0.38, 0.22, 0x7b9c75, 0.95, 0.62, -0.22);
      break;
    }

    case 'bed_base': {
      // 2F Walnut Double Bed + Pillows + Cozy Plaid Blanket
      box(2.75, 0.32, 2.55, 0x61402a, 0, 0.2, 0); // walnut bed frame
      box(2.75, 1.18, 0.2, 0x543622, 0, 0.68, -1.2); // headboard
      box(2.52, 0.26, 2.32, 0xfaf3e6, 0, 0.44, 0.04); // cream mattress
      box(0.86, 0.16, 0.48, 0xfffaf0, -0.58, 0.62, -0.78); // left pillow
      box(0.86, 0.16, 0.48, 0xfffaf0, 0.58, 0.62, -0.78); // right pillow
      box(2.56, 0.22, 1.56, 0x749470, 0, 0.52, 0.42); // sage forest quilt
      box(2.57, 0.06, 0.34, 0xf2e6d0, 0, 0.61, -0.24); // folded top sheet edge
      break;
    }

    case 'chair':
    case 'chair_nw_base':
    case 'rattan_chair':
    case 'pool_lounger': {
      const isLounger = furn.spriteKey === 'pool_lounger';
      const isRattan = furn.spriteKey === 'rattan_chair';
      const col = isRattan ? 0xc2905a : 0x9b683e;
      if (isLounger) {
        box(1.65, 0.16, 0.92, 0xa8764a, 0, 0.32, 0);
        box(0.56, 0.42, 0.88, 0xf5ebd8, -0.52, 0.54, 0);
      } else {
        const backZ = furn.spriteKey === 'chair_nw_base' ? 0.34 : -0.34;
        box(0.76, 0.1, 0.76, col, 0, 0.46, 0);
        box(0.76, 0.58, 0.1, col, 0, 0.78, backZ);
        for (const lx of [-0.3, 0.3]) {
          for (const lz of [-0.3, 0.3]) {
            box(0.09, 0.44, 0.09, 0x6b4528, lx, 0.22, lz);
          }
        }
      }
      break;
    }

    case 'beanbag': {
      const mat = trackMat(new THREE.MeshStandardMaterial({ color: furn.flipX ? 0x7b9a76 : 0xd48856, roughness: 0.92 }));
      const bag = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.68 * s, 16, 12)), mat);
      bag.scale.set(1.05, 0.68, 1.05);
      bag.position.y = 0.42 * s;
      bag.castShadow = true;
      bag.receiveShadow = true;
      group.add(bag);
      break;
    }

    case 'kitchen_counter': {
      box(2.2, 0.92, 1.15, 0xf2e7d3, 0, 0.46, 0);
      box(2.3, 0.1, 1.24, 0xa67346, 0, 0.96, 0);
      if (furn.interaction === 'coffee_maker') {
        box(0.52, 0.48, 0.44, 0x363b42, -0.45, 1.24, -0.1, { metalness: 0.35, roughness: 0.4 });
        box(0.18, 0.2, 0.18, 0xfff7e8, 0.35, 1.1, 0.1);
      } else {
        box(0.62, 0.14, 0.46, 0xe8c391, 0.2, 1.06, 0);
        box(0.36, 0.24, 0.36, 0xf29bb0, -0.45, 1.12, 0);
      }
      break;
    }

    case 'fridge': {
      group.rotation.y = wallRotY;
      box(1.22, 2.22, 1.08, 0xf6ecda, 0, 1.11, 0, { roughness: 0.42 });
      box(0.08, 0.52, 0.08, 0xc89e5b, 0.44, 1.48, 0.56, { metalness: 0.5 });
      box(0.08, 0.38, 0.08, 0xc89e5b, 0.44, 0.78, 0.56, { metalness: 0.5 });
      // Sticky notes on fridge door
      const noteCols = [0xffe47a, 0xffb5c2, 0x9ef0c8, 0xc8b6ff];
      for (let i = 0; i < 4; i++) {
        box(0.18, 0.18, 0.03, noteCols[i], -0.24 + (i % 2) * 0.28, 1.66 - Math.floor(i / 2) * 0.26, 0.55);
      }
      break;
    }

    case 'floor_lamp':
    case 'nightstand_lamp':
    case 'study_reading_lamp':
    case 'yard_lantern':
    case 'road_street_lamp': {
      const tall = furn.spriteKey === 'floor_lamp' || furn.spriteKey === 'yard_lantern' || furn.spriteKey === 'road_street_lamp';
      const h = tall ? 1.85 : 0.96;
      box(0.42, 0.08, 0.42, 0x6b4528, 0, 0.04, 0);
      box(0.09, h, 0.09, 0x855634, 0, h * 0.5, 0);
      const shadeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfff0c4,
          emissive: 0xffbf5e,
          emissiveIntensity: 0.95,
          roughness: 0.5,
        })
      );
      const shade = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.24 * s, 0.38 * s, 0.42 * s, 12)),
        shadeMat
      );
      shade.position.y = (h + 0.12) * s;
      group.add(shade);

      if (furn.lightKey) {
        pointLight = new THREE.PointLight(0xffc46b, 1.35, 8.5, 1.7);
        pointLight.position.set(0, h + 0.1, 0);
        group.add(pointLight);
      }
      break;
    }

    case 'study_cipher_desk':
    case 'cellar_workbench':
    case 'cabinet':
    case 'gym_side_cabinet': {
      box(1.85, 0.88, 1.05, furn.spriteKey === 'cabinet' ? 0x7c5032 : 0x8e5e3b, 0, 0.44, 0);
      box(1.96, 0.1, 1.14, 0xa9764a, 0, 0.92, 0);
      if (furn.spriteKey === 'study_cipher_desk') {
        box(0.62, 0.08, 0.44, 0x3b4d5e, 0, 1.0, 0);
      }
      break;
    }

    case 'wine_barrel': {
      const barrelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7d4e2d, roughness: 0.82 }));
      const cyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.52, 0.56, 1.18, 14)), barrelMat);
      cyl.position.y = 0.59;
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      group.add(cyl);
      break;
    }

    case 'radio': {
      box(0.92, 0.56, 0.62, 0x8a5836, 0, 0.28, 0);
      box(0.76, 0.62, 0.48, 0x4f301d, 0, 0.86, 0);
      box(0.46, 0.24, 0.06, 0xf5dfb8, -0.06, 0.9, 0.25, { emissive: 0xffc766, emissiveIntensity: 0.45 });
      break;
    }

    case 'easel': {
      box(0.95, 0.1, 0.82, 0x8b5d3b, 0, 0.65, 0);
      box(0.1, 1.75, 0.1, 0x8b5d3b, -0.36, 0.88, 0.12);
      box(0.1, 1.75, 0.1, 0x8b5d3b, 0.36, 0.88, 0.12);
      box(0.1, 1.7, 0.1, 0x754c2e, 0, 0.85, -0.28);
      box(0.92, 0.86, 0.08, 0xfbf3e4, 0, 1.24, 0.18);
      break;
    }

    case 'telescope': {
      box(0.65, 1.1, 0.65, 0x5c3c24, 0, 0.55, 0);
      const brass = box(0.22, 0.22, 1.15, 0xd9a84e, 0, 1.28, 0, { metalness: 0.65, roughness: 0.3 });
      brass.rotation.x = -0.35;
      break;
    }

    case 'pillow_basket': {
      box(0.92, 0.46, 0.78, 0xb88655, 0, 0.23, 0);
      box(0.42, 0.32, 0.36, 0xfff6e8, -0.16, 0.52, 0);
      box(0.42, 0.32, 0.36, 0xf4a7b9, 0.18, 0.54, 0.05);
      break;
    }

    case 'pig_pen': {
      box(1.58, 0.08, 1.38, 0xf0dcc0, 0, 0.04, 0);
      box(1.58, 0.38, 0.1, 0x9c683d, 0, 0.23, -0.64);
      box(0.1, 0.38, 1.38, 0x9c683d, -0.74, 0.23, 0);
      box(0.88, 0.12, 0.76, 0xe8c484, -0.1, 0.12, 0);
      box(0.32, 0.16, 0.32, 0x73b2cc, 0.48, 0.14, 0.36);
      break;
    }

    case 'gym_squat_rack': {
      box(1.6, 0.08, 1.4, 0x222830, 0, 0.04, 0);
      box(0.12, 2.25, 0.12, 0x262d36, -0.68, 1.14, -0.35);
      box(0.12, 2.25, 0.12, 0x262d36, 0.68, 1.14, -0.35);
      box(1.48, 0.1, 0.1, 0x262d36, 0, 2.2, -0.35);
      box(2.05, 0.07, 0.07, 0xc4cdd8, 0, 1.42, -0.22, { metalness: 0.7, roughness: 0.25 });
      box(0.14, 0.54, 0.54, 0x36404e, -0.86, 1.42, -0.22);
      box(0.14, 0.54, 0.54, 0x36404e, 0.86, 1.42, -0.22);
      break;
    }

    case 'gym_dumbbell_rack': {
      box(1.72, 0.78, 0.68, 0x2b333e, 0, 0.39, 0);
      for (let i = 0; i < 4; i++) {
        box(0.28, 0.18, 0.36, 0x485466, -0.56 + i * 0.37, 0.86, 0);
      }
      break;
    }

    case 'gym_pullup_bar': {
      box(0.1, 2.35, 0.1, 0x28303a, -0.65, 1.18, 0);
      box(0.1, 2.35, 0.1, 0x28303a, 0.65, 1.18, 0);
      box(1.45, 0.09, 0.09, 0xb8c4d0, 0, 2.28, 0, { metalness: 0.6 });
      break;
    }

    case 'gym_treadmill': {
      box(1.25, 0.16, 1.75, 0x2b323c, 0, 0.08, 0);
      box(0.95, 0.05, 1.5, 0x1c2026, 0, 0.18, 0.06);
      box(1.15, 1.18, 0.16, 0x36404d, 0, 0.66, -0.74);
      box(0.72, 0.34, 0.14, 0x222933, 0, 1.32, -0.7, { emissive: 0x35b8e8, emissiveIntensity: 0.35 });
      break;
    }

    case 'gym_kettlebells': {
      for (let i = 0; i < 3; i++) {
        box(0.32, 0.36, 0.32, 0x323d4b, -0.36 + i * 0.36, 0.18, 0);
      }
      break;
    }

    case 'gym_yoga_mat': {
      box(0.92, 0.03, 1.85, 0x56a388, 0, 0.02, 0);
      break;
    }

    case 'gym_screen': {
      box(0.14, 2.1, 2.35, 0xd8ecf5, 0, 1.05, 0, { opacity: 0.48, roughness: 0.25 });
      break;
    }

    case 'pool_ladder': {
      box(0.1, 0.95, 0.1, 0xd8e2ec, -0.25, 0.48, 0, { metalness: 0.75, roughness: 0.2 });
      box(0.1, 0.95, 0.1, 0xd8e2ec, 0.25, 0.48, 0, { metalness: 0.75, roughness: 0.2 });
      box(0.56, 0.07, 0.08, 0xd8e2ec, 0, 0.72, 0, { metalness: 0.75 });
      break;
    }

    case 'pool_side_table': {
      box(0.88, 0.56, 0.88, 0xa8764a, 0, 0.28, 0);
      box(0.18, 0.24, 0.18, 0xff8a5b, 0, 0.68, 0);
      break;
    }

    case 'portal_mat_out': {
      box(1.5, 0.04, 0.95, 0xb87b4b, 0, 0.02, 0);
      break;
    }

    case 'invisible_hotspot': {
      // Transparent raycastable hitbox so wall photos, windows & gallery slots can be clicked in 3D!
      box(1.3, 1.8, 1.3, 0xffffff, 0, 0.9, 0, { opacity: 0 });
      break;
    }

    default: {
      // Check if an authentic 2D pixel sprite exists in `assets.furniture` -> render as crisp HD-2D vertical cutout!
      const spriteImg = assets.furniture[furn.spriteKey];
      const spriteMeta = assets.manifest.furniture[furn.spriteKey];
      if (spriteImg && spriteMeta) {
        const tex = new THREE.Texture(spriteImg);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        ownedTextures.push(tex);

        const worldW = (spriteMeta.width / 44) * s;
        const worldH = (spriteMeta.height / 44) * s;
        const geo = trackGeo(new THREE.PlaneGeometry(worldW, worldH));
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            alphaTest: 0.45,
            roughness: 0.85,
            side: THREE.DoubleSide,
          })
        );
        const mesh = new THREE.Mesh(geo, mat);
        if (furn.flipX) mesh.scale.x = -1;
        mesh.position.y = worldH * 0.48;
        mesh.rotation.y = Math.PI / 4; // face isometric camera naturally
        mesh.userData.billboardY = true;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.customDepthMaterial = trackMat(
          new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: tex,
            alphaTest: 0.45,
          })
        );
        group.add(mesh);
      } else {
        // Cozy decorative low-poly block fallback (plants, outdoor props, scooters, lanterns)
        const isPlant = furn.spriteKey.includes('plant') || furn.spriteKey.includes('fiddle') || furn.spriteKey.includes('tree') || furn.spriteKey.includes('palm');
        if (isPlant) {
          box(0.58, 0.48, 0.58, 0xc47b54, 0, 0.24, 0);
          box(0.64, 0.08, 0.64, 0xd8916a, 0, 0.48, 0);
          box(0.14, 0.82, 0.14, 0x6b472b, 0, 0.82, 0);
          const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b824e, roughness: 0.85 }));
          const leafHiMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x629c60, roughness: 0.85 }));
          const canopy = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.62 * s, 12, 10)), leafMat);
          canopy.position.y = 1.38 * s;
          canopy.castShadow = true;
          group.add(canopy);
          const canopyL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42 * s, 10, 8)), leafHiMat);
          canopyL.position.set(-0.28 * s, 1.18 * s, 0.2 * s);
          canopyL.castShadow = true;
          group.add(canopyL);
          const canopyR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.38 * s, 10, 8)), leafHiMat);
          canopyR.position.set(0.28 * s, 1.54 * s, -0.16 * s);
          canopyR.castShadow = true;
          group.add(canopyR);
          if (furn.lightKey) {
            pointLight = new THREE.PointLight(0xffcb74, 1.1, 7.5, 1.7);
            pointLight.position.set(0, 1.4, 0.35);
            group.add(pointLight);
          }
        } else if (furn.spriteKey === 'ny_wish_jar') {
          // Warm wooden pedestal + glowing glass wish jar
          box(0.68, 0.34, 0.68, 0xa86f42, 0, 0.17, 0);
          const glassMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: 0xfff3d4,
              emissive: 0xffcf6e,
              emissiveIntensity: 0.48,
              transparent: true,
              opacity: 0.85,
              roughness: 0.25,
            })
          );
          const glassMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.56, 0.42)), glassMat);
          glassMesh.position.set(0, 0.62, 0);
          glassMesh.castShadow = true;
          group.add(glassMesh);
          box(0.28, 0.12, 0.28, 0xc88c52, 0, 0.96, 0);
          box(0.46, 0.08, 0.46, 0xd6453b, 0, 0.86, 0);
          pointLight = new THREE.PointLight(0xffd27a, 0.9, 5.5, 1.8);
          pointLight.position.set(0, 0.85, 0);
          group.add(pointLight);
        } else if (furn.spriteKey === 'ny_fortune_tube') {
          // Crimson & gold bamboo fortune tube
          box(0.46, 0.68, 0.46, 0xb9342e, 0, 0.34, 0);
          box(0.5, 0.08, 0.5, 0xf2c155, 0, 0.64, 0);
          box(0.5, 0.08, 0.5, 0xf2c155, 0, 0.06, 0);
          box(0.06, 0.36, 0.06, 0xf7d996, -0.1, 0.82, 0.04);
          box(0.06, 0.42, 0.06, 0xffe4a8, 0.04, 0.86, -0.05);
          box(0.06, 0.34, 0.06, 0xe8bd6d, 0.12, 0.8, 0.08);
          pointLight = new THREE.PointLight(0xffc864, 0.7, 4.8, 1.8);
          pointLight.position.set(0, 0.9, 0);
          group.add(pointLight);
        } else if (furn.spriteKey === 'ny_firework_tube') {
          // Festive yard firework launcher tube
          box(0.58, 0.14, 0.58, 0x8d5b34, 0, 0.07, 0);
          box(0.36, 0.78, 0.36, 0xc83a34, 0, 0.52, 0);
          box(0.4, 0.08, 0.4, 0xf5cb5c, 0, 0.74, 0);
          box(0.4, 0.08, 0.4, 0xf5cb5c, 0, 0.36, 0);
          pointLight = new THREE.PointLight(0xffb85c, 0.85, 5.2, 1.8);
          pointLight.position.set(0, 1.0, 0);
          group.add(pointLight);
        } else if (furn.spriteKey === 'ny_angpao_pouch') {
          // Tabletop red envelope (Angpao) pouch on warm wooden tray
          box(0.52, 0.12, 0.42, 0xa86f42, 0, 0.06, 0);
          box(0.34, 0.42, 0.14, 0xcf302b, 0, 0.32, 0);
          box(0.14, 0.14, 0.16, 0xf5cb5c, 0, 0.34, 0, { emissive: 0xffcf56, emissiveIntensity: 0.4 });
        } else if (furn.spriteKey === 'cny_tangerine_plate') {
          // Festive red-gold tray with bright mandarin oranges
          box(0.54, 0.12, 0.54, 0xb9342e, 0, 0.06, 0);
          box(0.58, 0.04, 0.58, 0xf5cb5c, 0, 0.13, 0);
          box(0.16, 0.14, 0.16, 0xf28724, -0.11, 0.21, -0.06);
          box(0.16, 0.14, 0.16, 0xf28724, 0.11, 0.21, -0.04);
          box(0.16, 0.14, 0.16, 0xff9b38, 0, 0.22, 0.1);
          box(0.14, 0.12, 0.14, 0xf28724, 0, 0.33, 0);
          box(0.1, 0.04, 0.08, 0x4e9c46, 0.03, 0.4, 0);
        } else {
          box(1.05, 0.75, 1.05, 0xa8764b, 0, 0.38, 0);
        }
      }
      break;
    }
  }

  return {
    instance: furn,
    group,
    pointLight,
    lightKind: furn.lightKey,
    pedestalRing,
    pedestalHalo,
    fireEmberMesh,
  };
}
