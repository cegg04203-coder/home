import type { OutfitId } from '../types';

export interface CharacterManifestEntry {
  walkFile: string;
  posesFile: string;
  cellW: number;
  cellH: number;
  poseCellW: number;
  poseCellH: number;
  footY: number;
}

export interface FurnitureManifestEntry {
  file: string;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
}

export interface SpriteManifest {
  characters: Record<OutfitId, CharacterManifestEntry>;
  furniture: Record<string, FurnitureManifestEntry>;
}

export interface LoadedAssets {
  manifest: SpriteManifest;
  charWalk: Record<OutfitId, HTMLImageElement>;
  charPoses: Record<OutfitId, HTMLImageElement>;
  furniture: Record<string, HTMLImageElement>;
  tiles: {
    wood: HTMLCanvasElement[];
    agedWood: HTMLCanvasElement[];
    slateStone: HTMLCanvasElement[];
    walnutWood: HTMLCanvasElement[];
    paleDriftwood: HTMLCanvasElement[];
    gymRubber: HTMLCanvasElement[];
    kitchen: HTMLCanvasElement[];
    balcony: HTMLCanvasElement;
    grass: HTMLCanvasElement;
  };
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
    img.src = src;
  });
}

function createIsoDiamondCanvas(drawFn: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.lineTo(64, 16);
  ctx.lineTo(32, 32);
  ctx.lineTo(0, 16);
  ctx.closePath();
  ctx.clip();
  drawFn(ctx);
  ctx.restore();
  return c;
}

function buildProceduralTiles(): LoadedAssets['tiles'] {
  // 3 subtle warm honey-oak wood plank variations for rich natural floor tiling
  const woodPalettes = [
    ['#c99763', '#bf8c58', '#d0a06c', '#b47f4d'],
    ['#c4915d', '#ba8652', '#cb9a66', '#af7a48'],
    ['#cc9b68', '#c18e5a', '#d3a472', '#b88350'],
  ];

  const wood = woodPalettes.map((pal, v) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = pal[0];
      ctx.fillRect(0, 0, 64, 32);

      // Draw diagonal isometric oak planks running along the SE axis
      for (let i = -2; i < 6; i++) {
        const offset = i * 16;
        ctx.fillStyle = pal[(i + v + 8) % pal.length];
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 16, 0);
        ctx.lineTo(offset + 48, 32);
        ctx.lineTo(offset + 32, 32);
        ctx.closePath();
        ctx.fill();

        // Crisp dark plank seam line
        ctx.strokeStyle = 'rgba(84, 52, 28, 0.34)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 32, 32);
        ctx.stroke();

        // Subtle sunlit wood grain pixels
        ctx.fillStyle = 'rgba(255, 238, 204, 0.16)';
        ctx.fillRect((offset + 22 + v * 5) % 58, (i * 7 + 19) % 26, 4, 1);
      }
      // Subtle diamond tile outline
      ctx.strokeStyle = 'rgba(72, 43, 22, 0.16)';
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  // Cream & warm sage ceramic kitchen tiles (2 checkerboard variations)
  const kitchenColors = [
    { base: '#f0e5d1', hi: '#f8f0e2', edge: '#d3c2a8' },
    { base: '#e2dbc9', hi: '#ece6d7', edge: '#c4b89f' },
  ];
  const kitchen = kitchenColors.map((kc) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = kc.base;
      ctx.fillRect(0, 0, 64, 32);
      // Inner subtle highlight bevel
      ctx.fillStyle = kc.hi;
      ctx.beginPath();
      ctx.moveTo(32, 3);
      ctx.lineTo(58, 16);
      ctx.lineTo(32, 29);
      ctx.lineTo(6, 16);
      ctx.closePath();
      ctx.fill();

      // Grout lines
      ctx.strokeStyle = kc.edge;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  // Outdoor cedar slatted balcony deck
  const balcony = createIsoDiamondCanvas((ctx) => {
    ctx.fillStyle = '#9c714a';
    ctx.fillRect(0, 0, 64, 32);
    for (let i = -3; i < 8; i++) {
      const x = i * 11;
      ctx.fillStyle = i % 2 === 0 ? '#a77b52' : '#966b45';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 9, 0);
      ctx.lineTo(x + 41, 32);
      ctx.lineTo(x + 32, 32);
      ctx.closePath();
      ctx.fill();
      // Deep shadow gap between cedar deck slats
      ctx.strokeStyle = 'rgba(46, 28, 15, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 9.5, 0);
      ctx.lineTo(x + 41.5, 32);
      ctx.stroke();
    }
  });

  // Exterior garden lush moss-grass tile
  const grass = createIsoDiamondCanvas((ctx) => {
    ctx.fillStyle = '#5c7c52';
    ctx.fillRect(0, 0, 64, 32);
    ctx.fillStyle = '#688a5c';
    ctx.fillRect(14, 10, 6, 2);
    ctx.fillRect(36, 16, 8, 2);
    ctx.fillRect(24, 21, 5, 2);
    ctx.fillStyle = '#4e6c46';
    ctx.fillRect(28, 8, 4, 2);
    ctx.fillRect(42, 12, 4, 2);
  });

  // 3 deep weathered dark-walnut plank variations for cozy private B1 basement
  const agedWoodPalettes = [
    ['#755138', '#6b4830', '#7e593e', '#5f3f29'],
    ['#6f4c33', '#65432c', '#78543a', '#593a25'],
    ['#7a563c', '#6e4b32', '#825d42', '#62422b'],
  ];

  const agedWood = agedWoodPalettes.map((pal, v) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = pal[0];
      ctx.fillRect(0, 0, 64, 32);

      for (let i = -2; i < 6; i++) {
        const offset = i * 16;
        ctx.fillStyle = pal[(i + v + 8) % pal.length];
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 16, 0);
        ctx.lineTo(offset + 48, 32);
        ctx.lineTo(offset + 32, 32);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(34, 19, 10, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 32, 32);
        ctx.stroke();

        ctx.fillStyle = 'rgba(235, 196, 148, 0.1)';
        ctx.fillRect((offset + 18 + v * 7) % 58, (i * 9 + 13) % 26, 5, 1);
      }
      ctx.strokeStyle = 'rgba(30, 16, 8, 0.24)';
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  // 3 dark-grey slate flagstone variations for B1 retro brick cellar & workshop
  const slatePalettes = [
    ['#3d4149', '#373b42', '#444952', '#31353c'],
    ['#3a3e46', '#33373e', '#41464f', '#2e3239'],
    ['#41454d', '#3a3e46', '#484d56', '#343840'],
  ];
  const slateStone = slatePalettes.map((pal, v) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = pal[0];
      ctx.fillRect(0, 0, 64, 32);
      ctx.fillStyle = pal[1];
      ctx.fillRect(0, 0, 32, 16);
      ctx.fillStyle = pal[2];
      ctx.fillRect(32, 16, 32, 16);
      ctx.strokeStyle = 'rgba(20, 22, 26, 0.58)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(16, 8);
      ctx.lineTo(48, 24);
      ctx.moveTo(48, 8);
      ctx.lineTo(16, 24);
      ctx.stroke();
      ctx.fillStyle = 'rgba(200, 210, 220, 0.1)';
      ctx.fillRect((14 + v * 9) % 52, (9 + v * 5) % 22, 3, 1);
      ctx.fillRect((38 + v * 7) % 54, (17 + v * 4) % 24, 2, 1);
      ctx.strokeStyle = 'rgba(18, 20, 24, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  // 3 deep rich walnut plank variations for 2F forest-sage bedroom & study
  const walnutPalettes = [
    ['#65442d', '#5c3c26', '#6f4c34', '#523420'],
    ['#5f3f29', '#563722', '#694730', '#4d301d'],
    ['#6a4831', '#604029', '#735038', '#563823'],
  ];
  const walnutWood = walnutPalettes.map((pal, v) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = pal[0];
      ctx.fillRect(0, 0, 64, 32);
      for (let i = -2; i < 6; i++) {
        const offset = i * 16;
        ctx.fillStyle = pal[(i + v + 8) % pal.length];
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 16, 0);
        ctx.lineTo(offset + 48, 32);
        ctx.lineTo(offset + 32, 32);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 19, 10, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 32, 32);
        ctx.stroke();
        ctx.fillStyle = 'rgba(220, 180, 138, 0.1)';
        ctx.fillRect((offset + 20 + v * 5) % 58, (i * 7 + 15) % 26, 4, 1);
      }
      ctx.strokeStyle = 'rgba(32, 18, 9, 0.22)';
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  // 3 distressed pale bleached driftwood plank variations for 3F bohemian art attic
  const palePalettes = [
    ['#e2d5be', '#d9cab1', '#eae0cc', '#cfc0a6'],
    ['#ddd0b8', '#d4c4ab', '#e5dac6', '#cabaa0'],
    ['#e6dac4', '#dcd0b8', '#efe5d3', '#d2c3aa'],
  ];
  const paleDriftwood = palePalettes.map((pal, v) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = pal[0];
      ctx.fillRect(0, 0, 64, 32);
      for (let i = -2; i < 6; i++) {
        const offset = i * 16;
        ctx.fillStyle = pal[(i + v + 8) % pal.length];
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 16, 0);
        ctx.lineTo(offset + 48, 32);
        ctx.lineTo(offset + 32, 32);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 108, 82, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + 32, 32);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 250, 240, 0.28)';
        ctx.fillRect((offset + 16 + v * 6) % 56, (i * 8 + 11) % 24, 5, 1);
      }
      ctx.strokeStyle = 'rgba(120, 98, 74, 0.16)';
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  // 3 dark charcoal speckled rubber gym mat tiles for 4F modern fitness studio
  const gymRubberPalettes = ['#2c313a', '#282d35', '#303640'];
  const gymRubber = gymRubberPalettes.map((base, v) =>
    createIsoDiamondCanvas((ctx) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 64, 32);
      const flecks = [
        [18, 12, 'rgba(200,215,230,0.22)'],
        [34, 9, 'rgba(130,210,235,0.2)'],
        [44, 17, 'rgba(200,215,230,0.18)'],
        [26, 22, 'rgba(180,195,210,0.2)'],
        [38, 20, 'rgba(255,255,255,0.14)'],
        [22, 16, 'rgba(110,190,220,0.18)'],
      ] as const;
      for (let i = 0; i < flecks.length; i++) {
        const [fx, fy, col] = flecks[i];
        ctx.fillStyle = col;
        ctx.fillRect((fx + v * 5) % 52 + 6, (fy + v * 3) % 20 + 6, 1.5, 1.5);
      }
      ctx.strokeStyle = 'rgba(12, 16, 22, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(32, 0.5);
      ctx.lineTo(63.5, 16);
      ctx.lineTo(32, 31.5);
      ctx.lineTo(0.5, 16);
      ctx.closePath();
      ctx.stroke();
    })
  );

  return { wood, agedWood, slateStone, walnutWood, paleDriftwood, gymRubber, kitchen, balcony, grass };
}

export async function loadAllAssets(): Promise<LoadedAssets> {
  const res = await fetch('./sprites/manifest.json');
  if (!res.ok) throw new Error('Could not load sprites/manifest.json');
  const manifest = (await res.json()) as SpriteManifest;

  const [miloWalk, miloPoses, linWalk, linPoses] = await Promise.all([
    loadImg(`./${manifest.characters.milo.walkFile}`),
    loadImg(`./${manifest.characters.milo.posesFile}`),
    loadImg(`./${manifest.characters.lin.walkFile}`),
    loadImg(`./${manifest.characters.lin.posesFile}`),
  ]);

  const furnEntries = Object.entries(manifest.furniture);
  const furnImgs = await Promise.all(furnEntries.map(([, entry]) => loadImg(`./${entry.file}`)));
  const furniture: Record<string, HTMLImageElement> = {};
  furnEntries.forEach(([key], idx) => {
    furniture[key] = furnImgs[idx];
  });

  return {
    manifest,
    charWalk: { milo: miloWalk, lin: linWalk },
    charPoses: { milo: miloPoses, lin: linPoses },
    furniture,
    tiles: buildProceduralTiles(),
  };
}
