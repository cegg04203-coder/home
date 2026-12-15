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

  return { wood, agedWood, kitchen, balcony, grass };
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
