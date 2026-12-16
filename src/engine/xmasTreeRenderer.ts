import type {
  ChristmasTreeConfig,
  TimeOfDay,
  TreeBaseItemId,
  TreeOrnamentId,
  TreeTopperStyle,
} from '../types';
import { TREE_CANOPY_SLOTS, TREE_FOLIAGE_OPTIONS } from '../data/xmasTreeData';
import type { FestivalPhase } from '../systems/calendar';

export interface TreeRenderOptions {
  tod: TimeOfDay;
  timeSec: number;
  highlighted?: boolean;
  festPhase?: FestivalPhase;
  wishCount?: number;
  musicPlaying?: boolean;
  /** Optional interactive designer mode: shows all 14 canopy slot outlines & collab halo */
  designerMode?: boolean;
  selectedSlot?: number | null;
  collabSlot?: { slotIdx: number; byName: string; until: number } | null;
}

function drawOrnamentPixel(
  ctx: CanvasRenderingContext2D,
  id: TreeOrnamentId,
  x: number,
  y: number,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(x, y);
  switch (id) {
    case 'red_ball':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.fillStyle = '#d64045';
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.fillStyle = '#ff9aa2';
      ctx.fillRect(-1.5, -1.5, 2, 2);
      break;
    case 'gold_ball':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.fillStyle = '#ebb844';
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(-1.5, -1.5, 2, 2);
      break;
    case 'candy_cane':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-2, -4, 5, 8);
      ctx.fillStyle = '#fff8ee';
      ctx.fillRect(-1, -3, 3, 6);
      ctx.fillStyle = '#d93d44';
      ctx.fillRect(-1, -3, 3, 1.5);
      ctx.fillRect(-1, 0, 3, 1.5);
      break;
    case 'gingerbread':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3.5, -4, 7, 8);
      ctx.fillStyle = '#b8723a';
      ctx.fillRect(-2.5, -3, 5, 6);
      ctx.fillStyle = '#fff5e4';
      ctx.fillRect(-1, -2, 2, 1);
      ctx.fillRect(-0.5, 0, 1, 2);
      break;
    case 'gold_bell':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.fillStyle = '#f0c24d';
      ctx.fillRect(-2.5, -2.5, 5, 4);
      ctx.fillRect(-3, 1.5, 6, 1.5);
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(-1.5, -1.5, 2, 2);
      break;
    case 'red_bow':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.fillStyle = '#d94149';
      ctx.fillRect(-3, -1.5, 2.5, 3);
      ctx.fillRect(0.5, -1.5, 2.5, 3);
      ctx.fillStyle = '#f7cf6a';
      ctx.fillRect(-0.8, -1, 1.6, 2);
      break;
    case 'stocking':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3, -4, 6, 7);
      ctx.fillStyle = '#fbf2dc';
      ctx.fillRect(-2, -3, 4, 2);
      ctx.fillStyle = '#d14340';
      ctx.fillRect(-2, -1, 4, 3);
      ctx.fillRect(0, 1, 3, 2);
      break;
    case 'pinecone':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3, -3.5, 6, 7);
      ctx.fillStyle = '#85532c';
      ctx.fillRect(-2, -2.5, 4, 5);
      ctx.fillStyle = '#b87c49';
      ctx.fillRect(-1.5, -1.5, 3, 1.5);
      ctx.fillRect(-1, 0.5, 2, 1.5);
      break;
    case 'mini_pig':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-4, -3.5, 8, 7);
      ctx.fillStyle = '#f7b2bf';
      ctx.fillRect(-3, -2.5, 6, 5);
      ctx.fillStyle = '#f07892';
      ctx.fillRect(-1.5, -0.5, 3, 2);
      ctx.fillStyle = '#2c1a14';
      ctx.fillRect(-2, -1.5, 1, 1);
      ctx.fillRect(1, -1.5, 1, 1);
      break;
    case 'cat_face':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-4, -3.5, 8, 7);
      ctx.fillStyle = '#f29c4b';
      ctx.fillRect(-3, -2.5, 6, 5);
      ctx.fillStyle = '#d6702b';
      ctx.fillRect(-3, -3.5, 2, 1.5);
      ctx.fillRect(1, -3.5, 2, 1.5);
      ctx.fillStyle = '#2c1a14';
      ctx.fillRect(-2, -1, 1, 1);
      ctx.fillRect(1, -1, 1, 1);
      break;
    case 'strawberry_cake':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.fillStyle = '#fff5e4';
      ctx.fillRect(-2.5, -1.5, 5, 4);
      ctx.fillStyle = '#e04f58';
      ctx.fillRect(-1.5, -3, 3, 2);
      break;
    case 'firefly_jar': {
      const tw = 0.6 + 0.4 * Math.sin(timeSec * 5 + x);
      ctx.fillStyle = '#2a3d59';
      ctx.fillRect(-3, -3.5, 6, 7);
      ctx.fillStyle = '#b87e4b';
      ctx.fillRect(-2, -4, 4, 1.5);
      ctx.fillStyle = `rgba(255, 238, 120, ${tw})`;
      ctx.fillRect(-1.5, -1, 3, 3);
      break;
    }
    case 'vinyl':
      ctx.fillStyle = '#232329';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.fillStyle = '#d95b50';
      ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
      break;
    case 'snowman':
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-3, -4, 6, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -3, 4, 3);
      ctx.fillRect(-2.5, 0, 5, 3);
      ctx.fillStyle = '#d94c45';
      ctx.fillRect(-2, -0.5, 4, 1.2);
      break;
  }
  ctx.restore();
}

function drawTopperPixel(
  ctx: CanvasRenderingContext2D,
  topper: TreeTopperStyle,
  cx: number,
  topY: number,
  starGlow: number
): void {
  ctx.fillStyle = `rgba(255, 232, 138, ${0.42 * starGlow})`;
  ctx.beginPath();
  ctx.arc(cx, topY, 14, 0, Math.PI * 2);
  ctx.fill();

  if (topper === 'gold_star') {
    ctx.fillStyle = '#f8d35e';
    ctx.fillRect(cx - 2, topY - 7, 4, 14);
    ctx.fillRect(cx - 7, topY - 2, 14, 4);
    ctx.fillStyle = '#fff9d6';
    ctx.fillRect(cx - 1, topY - 2, 2, 4);
  } else if (topper === 'crystal_snowflake') {
    ctx.fillStyle = '#bfefff';
    ctx.fillRect(cx - 1, topY - 7, 2, 14);
    ctx.fillRect(cx - 7, topY - 1, 14, 2);
    ctx.fillRect(cx - 5, topY - 5, 2, 2);
    ctx.fillRect(cx + 3, topY - 5, 2, 2);
    ctx.fillRect(cx - 5, topY + 3, 2, 2);
    ctx.fillRect(cx + 3, topY + 3, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1.5, topY - 1.5, 3, 3);
  } else if (topper === 'piglet_topper') {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 6, topY - 5, 12, 10);
    ctx.fillStyle = '#f7b2bf';
    ctx.fillRect(cx - 5, topY - 4, 10, 8);
    ctx.fillStyle = '#f07892';
    ctx.fillRect(cx - 2, topY - 1, 4, 3);
    ctx.fillStyle = '#2c1a14';
    ctx.fillRect(cx - 3, topY - 2, 1.5, 1.5);
    ctx.fillRect(cx + 1.5, topY - 2, 1.5, 1.5);
  } else if (topper === 'cat_topper') {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 6, topY - 5, 12, 10);
    ctx.fillStyle = '#f29c4b';
    ctx.fillRect(cx - 5, topY - 4, 10, 8);
    ctx.fillStyle = '#d6702b';
    ctx.fillRect(cx - 5, topY - 6, 3, 2);
    ctx.fillRect(cx + 2, topY - 6, 3, 2);
    ctx.fillStyle = '#2c1a14';
    ctx.fillRect(cx - 3, topY - 1, 1.5, 1.5);
    ctx.fillRect(cx + 1.5, topY - 1, 1.5, 1.5);
  }
}

function drawBaseItemPixel(
  ctx: CanvasRenderingContext2D,
  item: TreeBaseItemId,
  bx: number,
  by: number
): void {
  if (item === 'cranberry_gift') {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(bx - 8, by - 12, 16, 13);
    ctx.fillStyle = '#c44b45';
    ctx.fillRect(bx - 7, by - 11, 14, 11);
    ctx.fillStyle = '#f5cf74';
    ctx.fillRect(bx - 1, by - 11, 2, 11);
    ctx.fillRect(bx - 7, by - 7, 14, 2);
  } else if (item === 'cream_gift') {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(bx - 7, by - 10, 14, 11);
    ctx.fillStyle = '#f2e4c9';
    ctx.fillRect(bx - 6, by - 9, 12, 9);
    ctx.fillStyle = '#4e7f5a';
    ctx.fillRect(bx - 1, by - 9, 2, 9);
    ctx.fillRect(bx - 6, by - 5, 12, 2);
  } else if (item === 'gold_gift') {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(bx - 7, by - 11, 15, 12);
    ctx.fillStyle = '#e6b84c';
    ctx.fillRect(bx - 6, by - 10, 13, 10);
    ctx.fillStyle = '#c93e3e';
    ctx.fillRect(bx - 1, by - 10, 3, 10);
    ctx.fillRect(bx - 6, by - 6, 13, 2);
  } else if (item === 'mini_train') {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(bx - 9, by - 10, 18, 10);
    ctx.fillStyle = '#c8453f';
    ctx.fillRect(bx - 8, by - 8, 10, 6);
    ctx.fillStyle = '#3e7351';
    ctx.fillRect(bx + 2, by - 9, 6, 7);
    ctx.fillStyle = '#2d1b12';
    ctx.fillRect(bx - 7, by - 2, 3, 3);
    ctx.fillRect(bx - 1, by - 2, 3, 3);
    ctx.fillRect(bx + 4, by - 2, 3, 3);
    ctx.fillStyle = '#f7d15c';
    ctx.fillRect(bx - 7, by - 11, 3, 3);
  }
}

/**
 * Shared 1:1 Hi-Bit Pixel Christmas Tree Renderer used by BOTH the 1F living room
 * and the zoomed-in Tree Designer Studio canvas!
 */
export function drawCustomChristmasTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  config: ChristmasTreeConfig,
  opts: TreeRenderOptions
): void {
  const pal =
    TREE_FOLIAGE_OPTIONS.find((f) => f.id === config.foliage) ??
    TREE_FOLIAGE_OPTIONS[0];

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.scale(scale, scale);

  // Cream woven tree skirt & soft shadow
  ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, -2, 42, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e8d7bc';
  ctx.beginPath();
  ctx.ellipse(0, -4, 34, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b44943';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (opts.highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(opts.timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -2, 46, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sturdy wooden trunk
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(-8, -26, 16, 22);
  ctx.fillStyle = '#7c4e2d';
  ctx.fillRect(-6, -24, 12, 18);

  // 4 tiered foliage layers styled from player's chosen palette
  const tiers = [
    { y: -24, halfW: 40, h: 32 },
    { y: -48, halfW: 33, h: 30 },
    { y: -72, halfW: 25, h: 28 },
    { y: -94, halfW: 16, h: 24 },
  ];
  for (const t of tiers) {
    ctx.fillStyle = pal.outline;
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h - 2);
    ctx.lineTo(t.halfW + 2, t.y + 2);
    ctx.lineTo(-t.halfW - 2, t.y + 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(t.halfW, t.y);
    ctx.lineTo(-t.halfW, t.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.mid;
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(t.halfW * 0.28, t.y);
    ctx.lineTo(-t.halfW + 3, t.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.tip;
    ctx.fillRect(-Math.round(t.halfW * 0.55), t.y - 6, 6, 3);
    ctx.fillRect(-Math.round(t.halfW * 0.2), t.y - 12, 5, 3);
  }

  // Tree Topper
  const starGlow = opts.tod === 'night' ? 1.0 : opts.tod === 'dusk' ? 0.78 : 0.45;
  drawTopperPixel(ctx, config.topper, 0, -121, starGlow);

  // Fairy lights according to chosen light mode!
  const bulbs: Array<[number, number, string]> = [
    [-18, -32, '#ffd97a'],
    [4, -36, '#e05b52'],
    [22, -30, '#fff3c4'],
    [-12, -56, '#e05b52'],
    [10, -54, '#ffd97a'],
    [20, -48, '#a8dcf5'],
    [-8, -78, '#fff3c4'],
    [8, -74, '#e05b52'],
    [-16, -42, '#a8dcf5'],
    [0, -96, '#ffd97a'],
    [-6, -90, '#e05b52'],
    [6, -88, '#fff3c4'],
  ];
  bulbs.forEach(([ox, oy, rainbowCol], i) => {
    const mode = config.lights;
    const isMusic = mode === 'music_pulse' || Boolean(opts.musicPlaying);
    const tw =
      mode === 'warm_steady'
        ? 0.92
        : isMusic
          ? 0.48 + 0.52 * Math.sin((opts.timeSec * Math.PI * 2) / 1.14 + (i % 3) * ((Math.PI * 2) / 3))
          : 0.5 + 0.5 * Math.sin(opts.timeSec * 3.8 + i * 1.15);

    const col = mode === 'warm_steady' ? '#ffe599' : rainbowCol;
    if (isMusic || opts.tod !== 'day' || tw > 0.68) {
      const halo =
        isMusic && i % 2 === 1
          ? `rgba(142, 240, 191, ${0.42 * tw})`
          : `rgba(255, 224, 145, ${(isMusic ? 0.54 : 0.36 * starGlow) * tw})`;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ox, oy, isMusic ? 8.5 : 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = col;
    ctx.fillRect(ox - 1.5, oy - 1.5, 3, 3);
  });

  // 14 DIY Canopy Ornament Slots!
  const now = Date.now();
  TREE_CANOPY_SLOTS.forEach((slot, idx) => {
    const orn = config.ornaments[idx];
    if (opts.designerMode) {
      const isSel = opts.selectedSlot === idx;
      const isCollab = opts.collabSlot && opts.collabSlot.slotIdx === idx && opts.collabSlot.until > now;
      ctx.strokeStyle = isCollab
        ? '#58d68d'
        : isSel
          ? '#ffe066'
          : 'rgba(255, 245, 210, 0.55)';
      ctx.lineWidth = isCollab || isSel ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(slot.x, slot.y, isCollab ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (orn) {
      drawOrnamentPixel(ctx, orn, slot.x, slot.y, opts.timeSec);
    }
  });

  // Tiny sealed wish-card envelopes on Eve
  if ((opts.wishCount ?? 0) > 0 || opts.festPhase === 'eve') {
    const cardOffsets: Array<[number, number]> = [
      [-14, -46],
      [14, -40],
      [-7, -68],
      [9, -64],
    ];
    const showN = Math.min(cardOffsets.length, Math.max(opts.wishCount ?? 0, opts.festPhase === 'eve' ? 2 : 0));
    for (let i = 0; i < showN; i++) {
      const [ox, oy] = cardOffsets[i];
      const sway = Math.round(Math.sin(opts.timeSec * 2.6 + i * 1.3));
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(ox + sway - 4, oy - 3, 8, 6);
      ctx.fillStyle = '#fff3cf';
      ctx.fillRect(ox + sway - 3, oy - 2, 6, 4);
      ctx.fillStyle = '#d44943';
      ctx.fillRect(ox + sway - 1, oy - 1, 2, 2);
    }
  }

  // Up to 3 base gifts / mini train under the tree
  const baseOffsets: Array<[number, number]> = [
    [-19, -1],
    [16, -1],
    [-1, 2],
  ];
  config.baseItems.slice(0, 3).forEach((itemId, idx) => {
    const [bx, by] = baseOffsets[idx];
    drawBaseItemPixel(ctx, itemId, bx, by);
  });

  // Wooden commemorative plaque under the tree
  if (config.plaqueText.trim()) {
    ctx.fillStyle = '#4a2b17';
    ctx.fillRect(-26, 7, 52, 10);
    ctx.strokeStyle = '#d7aa58';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-25.5, 7.5, 51, 9);
    ctx.fillStyle = '#fff4d4';
    ctx.font = 'bold 5.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(config.plaqueText.slice(0, 12), 0, 14);
  }

  ctx.restore();
}
