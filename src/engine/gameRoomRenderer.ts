import { GAME_HALL_BY_ID, type GameHallEntry, type GameHallLaunchId, type GameNpcPropKind } from '../data/gameHallCatalog';
import { tx } from '../i18n';
import type { CharacterId, CostumeId, OutfitParts, TimeOfDay, Vec2 } from '../types';
import { resolveOutfitParts } from './costumeBaker';
import { MAP_COLS, MAP_ROWS, WALL_HEIGHT, tileToIso } from './iso';

export interface GameRoomBox {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

function drawIsoQuad(
  ctx: CanvasRenderingContext2D,
  tx0: number,
  ty0: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string
): void {
  const p0 = tileToIso(tx0, ty0);
  const p1 = tileToIso(tx0 + w, ty0);
  const p2 = tileToIso(tx0 + w, ty0 + h);
  const p3 = tileToIso(tx0, ty0 + h);
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws the cached static 2D pixel arcade hall shell:
 * warm wood parquet floor + grand red-and-gold Hypixel carpet runways +
 * dark wood/indigo back walls + retro pixel arcade cabinets & marquee!
 */
export function drawGameRoomStaticShell(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
  const top = tileToIso(0, 0);
  const left = tileToIso(0, MAP_ROWS);
  const right = tileToIso(MAP_COLS, 0);
  const night = tod === 'night';

  // === 1. Back Walls (NW left wall + NE right wall) ===
  const wallL = night ? '#271e38' : '#3a2c4a';
  const wallR = night ? '#1f172e' : '#302340';
  const wainscotL = night ? '#3c261d' : '#583929';
  const wainscotR = night ? '#2f1d16' : '#482e21';

  // NW Wall
  ctx.fillStyle = wallL;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - WALL_HEIGHT);
  ctx.lineTo(left.x, left.y - WALL_HEIGHT);
  ctx.lineTo(left.x, left.y);
  ctx.lineTo(top.x, top.y);
  ctx.closePath();
  ctx.fill();

  // NE Wall
  ctx.fillStyle = wallR;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - WALL_HEIGHT);
  ctx.lineTo(right.x, right.y - WALL_HEIGHT);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(top.x, top.y);
  ctx.closePath();
  ctx.fill();

  // Lower warm wood wainscoting on both back walls
  const wH = 66;
  ctx.fillStyle = wainscotL;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - wH);
  ctx.lineTo(left.x, left.y - wH);
  ctx.lineTo(left.x, left.y);
  ctx.lineTo(top.x, top.y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = wainscotR;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - wH);
  ctx.lineTo(right.x, right.y - wH);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(top.x, top.y);
  ctx.closePath();
  ctx.fill();

  // Gold brass trim molding + subtle retro neon accent line along top cornice
  ctx.strokeStyle = '#d4a359';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y - wH);
  ctx.lineTo(top.x, top.y - wH);
  ctx.lineTo(right.x, right.y - wH);
  ctx.stroke();

  ctx.strokeStyle = '#ff63c3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left.x + 12, left.y - WALL_HEIGHT + 16);
  ctx.lineTo(top.x, top.y - WALL_HEIGHT + 16);
  ctx.stroke();

  ctx.strokeStyle = '#3ef0ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - WALL_HEIGHT + 16);
  ctx.lineTo(right.x - 12, right.y - WALL_HEIGHT + 16);
  ctx.stroke();

  // Crown beam & center corner pillar
  ctx.strokeStyle = '#241815';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y - WALL_HEIGHT);
  ctx.lineTo(top.x, top.y - WALL_HEIGHT);
  ctx.lineTo(right.x, right.y - WALL_HEIGHT);
  ctx.stroke();

  ctx.fillStyle = '#4e3326';
  ctx.fillRect(top.x - 6, top.y - WALL_HEIGHT, 12, WALL_HEIGHT);
  ctx.fillStyle = '#d4a359';
  ctx.fillRect(top.x - 2, top.y - WALL_HEIGHT, 4, WALL_HEIGHT);

  // Decorative wall arcade poster frames & retro pixel screens on NW & NE walls
  drawWallArcadeCabinetDeco(ctx, 'nw', 6.5, '#ff6ec7', '#42f5ff');
  drawWallArcadeCabinetDeco(ctx, 'nw', 11.2, '#ffd166', '#ff8c42');
  drawWallArcadeCabinetDeco(ctx, 'nw', 16.2, '#6ee7b7', '#38bdf8');
  drawWallArcadeCabinetDeco(ctx, 'ne', 6.5, '#42f5ff', '#a78bfa');
  drawWallArcadeCabinetDeco(ctx, 'ne', 11.2, '#ff8fab', '#ffe066');
  drawWallArcadeCabinetDeco(ctx, 'ne', 16.2, '#fb923c', '#f472b6');

  // Grand Center Marquee Sign on Top Apex
  ctx.save();
  ctx.translate(top.x, top.y - WALL_HEIGHT + 58);
  ctx.fillStyle = '#24142e';
  ctx.strokeStyle = '#f5c451';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -124, -24, 248, 46, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, -118, -18, 236, 34, 7);
  ctx.stroke();
  ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe58f';
  ctx.fillText('🎮 VILLIA ARCADE · 游戏大厅', 0, -2);
  ctx.font = '700 9.5px ui-monospace, monospace';
  ctx.fillStyle = '#8ef5ff';
  ctx.fillText('★ CLICK ANY NPC TO PLAY ★', 0, 12);
  ctx.restore();

  // === 2. Warm Wood Parquet Floor ===
  const floorBase = night ? '#6f4c34' : '#966847';
  drawIsoQuad(ctx, 0, 0, MAP_COLS, MAP_ROWS, floorBase, '#3d2618');

  // Alternating warm wood checkerboard planks for crisp pixel floor depth
  for (let ty = 0; ty < MAP_ROWS; ty += 2) {
    for (let tx = 0; tx < MAP_COLS; tx += 2) {
      const alt = ((tx + ty) >> 1) % 2 === 0;
      const col = alt
        ? night
          ? '#785238'
          : '#a1714d'
        : night
          ? '#68452e'
          : '#8c6040';
      drawIsoQuad(ctx, tx, ty, 2, 2, col, 'rgba(52,30,18,0.16)');
    }
  }

  // Outer brass-inlaid floor border trim
  drawIsoQuad(ctx, 0.5, 0.5, MAP_COLS - 1, MAP_ROWS - 1, 'rgba(0,0,0,0)', 'rgba(232,190,114,0.34)');

  // === 3. Grand Hypixel Red & Gold Velvet Carpet Aisle ===
  const carpetMain = night ? '#822337' : '#a82d46';
  const carpetTrim = '#e8bd63';
  const carpetInner = night ? '#992c43' : '#be3854';

  // Main diagonal runway straight down the center (tx ≈ ty, from 5.6 to 20.6)
  // Draw as clean diagonal runner segments along center axis (v = 0)
  for (let s = 5.4; s <= 20.2; s += 0.9) {
    const c = tileToIso(s, s);
    ctx.save();
    ctx.translate(c.x, c.y);
    // Gold border strip
    ctx.fillStyle = carpetTrim;
    ctx.fillRect(-52, -16, 104, 32);
    // Crimson velvet core
    ctx.fillStyle = carpetMain;
    ctx.fillRect(-46, -16, 92, 32);
    // Subtle inner stripe
    ctx.fillStyle = carpetInner;
    ctx.fillRect(-30, -16, 60, 32);
    ctx.restore();
  }

  // Grand circular/octagonal velvet carpet medallion under Center Hero Spotlight (6.9, 6.9)
  const heroIso = tileToIso(6.9, 6.9);
  ctx.save();
  ctx.translate(heroIso.x, heroIso.y);
  ctx.fillStyle = carpetTrim;
  ctx.beginPath();
  ctx.ellipse(0, 0, 82, 41, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = carpetMain;
  ctx.beginPath();
  ctx.ellipse(0, 0, 74, 37, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 28, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Horizontal wing carpet strips connecting Left & Right NPC wings (Row 2 & Row 3 walkways)
  const drawWingRunner = (uCenter: number, halfSpanX: number) => {
    const cy = uCenter * 16;
    ctx.save();
    ctx.fillStyle = carpetTrim;
    ctx.fillRect(-halfSpanX, cy - 22, halfSpanX * 2, 44);
    ctx.fillStyle = carpetMain;
    ctx.fillRect(-halfSpanX + 5, cy - 17, halfSpanX * 2 - 10, 34);
    ctx.restore();
  };
  drawWingRunner(19.0, 415);
  drawWingRunner(27.5, 430);

  // Welcome entrance plaza rug near spawn (18.6, 18.6)
  const spawnIso = tileToIso(18.6, 18.6);
  ctx.save();
  ctx.translate(spawnIso.x, spawnIso.y);
  ctx.fillStyle = carpetTrim;
  ctx.beginPath();
  ctx.ellipse(0, 0, 74, 37, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#31224a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 66, 33, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#63e8ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 52, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 11px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('★ GAME LOBBY ★', 0, 1);
  ctx.restore();
}

function drawWallArcadeCabinetDeco(
  ctx: CanvasRenderingContext2D,
  wall: 'nw' | 'ne',
  pos: number,
  colA: string,
  colB: string
): void {
  const base = wall === 'nw' ? tileToIso(0.3, pos) : tileToIso(pos, 0.3);
  ctx.save();
  ctx.translate(Math.round(base.x), Math.round(base.y - 10));
  const dir = wall === 'nw' ? 1 : -1;

  // Tall pixel arcade machine cabinet silhouette flush against back wall
  ctx.fillStyle = '#211830';
  ctx.fillRect(-20, -86, 40, 86);
  ctx.strokeStyle = colA;
  ctx.lineWidth = 2;
  ctx.strokeRect(-19, -85, 38, 84);

  // Illuminated marquee header
  ctx.fillStyle = colA;
  ctx.fillRect(-16, -82, 32, 11);
  ctx.fillStyle = '#fff9e6';
  ctx.fillRect(-10, -79, 20, 4);

  // CRT pixel game screen
  ctx.fillStyle = '#10182b';
  ctx.fillRect(-15, -66, 30, 24);
  ctx.fillStyle = colB;
  ctx.fillRect(-11, -60, 8, 5);
  ctx.fillStyle = colA;
  ctx.fillRect(2, -54, 9, 5);
  ctx.fillStyle = '#ffe066';
  ctx.fillRect(-3, -51, 4, 4);

  // Joystick & arcade buttons deck
  ctx.fillStyle = '#382a4f';
  ctx.fillRect(-17, -40, 34, 8);
  ctx.fillStyle = '#ff5978';
  ctx.fillRect(dir * -9, -39, 4, 4);
  ctx.fillStyle = '#5ef2ff';
  ctx.fillRect(dir * 5, -38, 3, 3);
  ctx.fillStyle = '#ffe066';
  ctx.fillRect(dir * 10, -38, 3, 3);

  // Lower coin door
  ctx.fillStyle = '#171022';
  ctx.fillRect(-10, -24, 20, 16);
  ctx.fillStyle = '#ff6b6b';
  ctx.fillRect(-5, -19, 4, 5);
  ctx.fillRect(2, -19, 4, 5);

  ctx.restore();
}

/**
 * Animated warm wall sconces & subtle neon marquee shimmer inside the Game Room.
 */
export function drawGameRoomDynamicDecor(
  ctx: CanvasRenderingContext2D,
  _tod: TimeOfDay,
  timeSec: number
): void {
  const top = tileToIso(0, 0);

  // Blinking warm pixel bulbs around the top marquee
  const pulse = 0.65 + 0.35 * Math.sin(timeSec * 4.2);
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const bx = top.x - 112 + i * 28;
    const on = (Math.floor(timeSec * 3.2) + i) % 2 === 0;
    ctx.fillStyle = on ? '#fff3a8' : '#f5a64c';
    ctx.globalAlpha = on ? 0.95 : 0.45;
    ctx.beginPath();
    ctx.arc(bx, top.y - WALL_HEIGHT + 34, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Warm lantern sconces along NW & NE back walls
  const lampPositions: Array<{ wall: 'nw' | 'ne'; pos: number; color: string }> = [
    { wall: 'nw', pos: 4.0, color: '#ffcf70' },
    { wall: 'nw', pos: 9.0, color: '#ff85d0' },
    { wall: 'nw', pos: 14.0, color: '#ffcf70' },
    { wall: 'nw', pos: 19.0, color: '#63e8ff' },
    { wall: 'ne', pos: 4.0, color: '#ffcf70' },
    { wall: 'ne', pos: 9.0, color: '#63e8ff' },
    { wall: 'ne', pos: 14.0, color: '#ffcf70' },
    { wall: 'ne', pos: 19.0, color: '#ff85d0' },
  ];

  for (const lamp of lampPositions) {
    const p = lamp.wall === 'nw' ? tileToIso(0.1, lamp.pos) : tileToIso(lamp.pos, 0.1);
    const lx = Math.round(p.x);
    const ly = Math.round(p.y - 118);

    // Soft radial warm glow
    const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, 44);
    grad.addColorStop(0, `rgba(255, 224, 150, ${0.32 * pulse})`);
    grad.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, 44, 0, Math.PI * 2);
    ctx.fill();

    // Pixel brass sconce fixture
    ctx.fillStyle = '#5a3a26';
    ctx.fillRect(lx - 4, ly - 6, 8, 12);
    ctx.fillStyle = lamp.color;
    ctx.fillRect(lx - 3, ly - 3, 6, 6);
  }
}

/**
 * Computes the generous screen-space clickable hitbox for a Game Hall NPC
 * (covering its pixel pedestal, pixel character body, AND overhead floating signboard).
 */
export function hitTestGameHallNpcIso(
  isoX: number,
  isoY: number,
  npcTx: number,
  npcTy: number
): boolean {
  const npcIso = tileToIso(npcTx, npcTy);
  return (
    isoX >= npcIso.x - 62 &&
    isoX <= npcIso.x + 62 &&
    isoY >= npcIso.y - 148 &&
    isoY <= npcIso.y + 18
  );
}

/**
 * Renders the Y-sorted physical part of a Hypixel-style Game Hall NPC:
 *   1. Stepped stone/gold pixel pedestal (with golden glow frame on hover or proximity)
 *   2. Pixel character sprite reused from CostumeBaker with idle breathing animation
 *   3. Distinct hand-held pixel prop (pillow, lantern, rope, palette, dice, bomb, etc.)
 */
export function drawGameHallNpcBody(
  ctx: CanvasRenderingContext2D,
  gameId: GameHallLaunchId,
  iso: Vec2,
  isHighlighted: boolean,
  isProximityNearest: boolean,
  timeSec: number,
  getPreviewSpriteCanvas: (
    character: CharacterId,
    costume: CostumeId,
    parts?: OutfitParts
  ) => HTMLCanvasElement | null
): GameRoomBox {
  const entry = GAME_HALL_BY_ID[gameId];
  if (!entry) {
    return { x: iso.x, y: iso.y, w: 0, h: 0, footY: iso.y };
  }
  const phase = (entry.tx * 1.7 + entry.ty * 2.3) % (Math.PI * 2);
  const breathe = Math.sin(timeSec * 2.7 + phase);
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // === 1. Hover / Proximity Golden Highlight Aura under Pedestal ===
  if (isHighlighted || isProximityNearest) {
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 6.5);
    ctx.save();
    const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 46);
    glow.addColorStop(0, `rgba(255, 222, 92, ${0.46 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 198, 66, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 46, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 224, 102, ${0.95 * pulse})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 34, 17, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // === 2. Stepped Pixel Pedestal ===
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(18, 10, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, 30, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower dark stone plinth base
  ctx.fillStyle = '#362d47';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 27, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 27, cy - 6, 54, 8);

  // Middle glowing signature trim band
  ctx.fillStyle = isHighlighted || isProximityNearest ? '#ffe066' : entry.pedestalAccent;
  ctx.fillRect(cx - 24, cy - 8, 48, 3);

  // Top marble/gold pedestal slab
  ctx.fillStyle = entry.featured ? '#f3d487' : '#53466b';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 7, 25, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isHighlighted || isProximityNearest ? '#fff3a8' : '#d6b46c';
  ctx.lineWidth = isHighlighted || isProximityNearest ? 2.4 : 1.4;
  ctx.stroke();

  // Inner gem tile inlay on top surface
  ctx.fillStyle = entry.pedestalAccent;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 7, 16, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // === 3. Pixel Character NPC (Reused CostumeBaker Sprite + Idle Breathing) ===
  const parts = resolveOutfitParts(entry.npcCostume, {
    hat: entry.npcHat,
  });
  const sheet = getPreviewSpriteCanvas(entry.npcChar, entry.npcCostume, parts);
  const npcFootY = cy - 8;
  const bobY = Math.round(breathe * 1.4);
  const scaleY = 1 + breathe * 0.018;
  const scaleX = 1 - breathe * 0.01;

  if (sheet) {
    // Row 0 = Front facing S (welcoming player toward the camera!)
    const drawW = 62;
    const drawH = 77;
    ctx.save();
    ctx.translate(cx, npcFootY + bobY);
    ctx.scale(scaleX, scaleY);
    ctx.imageSmoothingEnabled = false;
    if (isHighlighted || isProximityNearest) {
      ctx.shadowColor = '#ffd866';
      ctx.shadowBlur = 12;
    }
    ctx.drawImage(sheet, 0, 0, 64, 80, -drawW * 0.5, -drawH + 9, drawW, drawH);
    ctx.restore();
  } else {
    // Clean pixel fallback if assets are still loading
    ctx.fillStyle = entry.pedestalAccent;
    ctx.fillRect(cx - 12, npcFootY - 46 + bobY, 24, 42);
  }

  // === 4. Signature Hand-Held Pixel Prop ===
  drawNpcHeldProp(ctx, entry.propKind, cx + 19, npcFootY - 26 + bobY, timeSec, entry.pedestalAccent);

  return {
    x: cx - 34,
    y: cy - 88,
    w: 68,
    h: 96,
    footY: cy + 2,
  };
}

/**
 * Renders the crisp floating Hypixel-style hologram signboard & optional proximity
 * "[进入]" bubble above a Game Hall NPC (drawn in the top UI pass so it always stays readable).
 */
export function drawGameHallNpcSignboard(
  ctx: CanvasRenderingContext2D,
  gameId: GameHallLaunchId,
  iso: Vec2,
  isHighlighted: boolean,
  isProximityNearest: boolean,
  timeSec: number,
  isMobileUi: boolean
): void {
  const entry = GAME_HALL_BY_ID[gameId];
  if (!entry) return;
  const phase = (entry.tx * 1.7 + entry.ty * 2.3) % (Math.PI * 2);
  const floatY = Math.sin(timeSec * 2.2 + phase) * 2.8;
  const cx = Math.round(iso.x);
  const npcFootY = Math.round(iso.y) - 8;

  const signY = Math.round(npcFootY - 82 + floatY);
  const titleText = `${entry.icon} ${entry.name()}`;
  const badgeText = entry.categoryBadge();
  const topLine = tx('点击游玩', 'KLIK MAIN');

  ctx.save();
  ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  const titleW = ctx.measureText(titleText).width;
  ctx.font = '800 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 10;
  const boardW = Math.max(92, Math.min(142, Math.ceil(titleW + badgeW + 18)));
  const boardH = 34;
  const bx = Math.round(cx - boardW * 0.5);
  const by = signY - boardH;

  // Semi-transparent dark-velvet pixel plaque
  ctx.fillStyle = isHighlighted || isProximityNearest ? 'rgba(38, 24, 48, 0.94)' : 'rgba(20, 14, 28, 0.82)';
  ctx.strokeStyle = isHighlighted || isProximityNearest ? '#ffe066' : 'rgba(246, 212, 146, 0.52)';
  ctx.lineWidth = isHighlighted || isProximityNearest ? 2.2 : 1.2;
  roundRectPath(ctx, bx, by, boardW, boardH, 7);
  ctx.fill();
  ctx.stroke();

  // Golden corner pixel accents on hover / proximity
  if (isHighlighted || isProximityNearest) {
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(bx - 1, by - 1, 4, 4);
    ctx.fillRect(bx + boardW - 3, by - 1, 4, 4);
    ctx.fillRect(bx - 1, by + boardH - 3, 4, 4);
    ctx.fillRect(bx + boardW - 3, by + boardH - 3, 4, 4);
  }

  // Top line: Highlighted "点击游玩"
  ctx.font = '900 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isHighlighted || isProximityNearest ? '#fff28c' : '#ffd859';
  ctx.fillText(`▶ ${topLine}`, cx, by + 10);

  // Bottom line: Game Name + Mini Category Badge
  const contentW = titleW + 4 + badgeW;
  const startX = cx - contentW * 0.5;
  ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fffaf0';
  ctx.fillText(titleText, startX, by + 24);

  const pillX = startX + titleW + 4;
  const pillY = by + 17.5;
  ctx.fillStyle = entry.categoryColor;
  roundRectPath(ctx, pillX, pillY, badgeW, 12.5, 4);
  ctx.fill();
  ctx.font = '800 8px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fffef9';
  ctx.fillText(badgeText, pillX + badgeW * 0.5, pillY + 6.5);
  ctx.restore();

  // Proximity "[进入]" Floating Bubble
  if (isProximityNearest) {
    const bounce = Math.abs(Math.sin(timeSec * 5.2)) * 4;
    const enterText = isMobileUi ? tx('[进入]', '[Masuk]') : tx('[进入] E / 空格', '[Masuk] E');
    ctx.save();
    ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    const ew = Math.ceil(ctx.measureText(enterText).width + 18);
    const eh = 22;
    const ex = Math.round(cx - ew * 0.5);
    const ey = Math.round(by - eh - 7 - bounce);

    ctx.fillStyle = '#ffe169';
    ctx.strokeStyle = '#5c3110';
    ctx.lineWidth = 2;
    roundRectPath(ctx, ex, ey, ew, eh, 11);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle
    ctx.fillStyle = '#ffe169';
    ctx.beginPath();
    ctx.moveTo(cx - 5, ey + eh - 1);
    ctx.lineTo(cx + 5, ey + eh - 1);
    ctx.lineTo(cx, ey + eh + 5);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3f1e09';
    ctx.fillText(enterText, cx, ey + eh * 0.5 + 0.5);
    ctx.restore();
  }
}

/**
 * Draws a charming pixel-art hand-held prop beside each Game Hall NPC so
 * players can visually recognize every game at a glance!
 */
export function drawNpcHeldProp(
  ctx: CanvasRenderingContext2D,
  kind: GameNpcPropKind,
  x: number,
  y: number,
  timeSec: number,
  accent: string
): void {
  const sway = Math.sin(timeSec * 3.4 + x * 0.05) * 1.5;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + sway));

  switch (kind) {
    case 'pillow': {
      // Fluffy cream pixel pillow with gold tassels
      ctx.fillStyle = '#fff8ec';
      ctx.strokeStyle = '#e89b5a';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, -10, -7, 20, 14, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5b851';
      ctx.fillRect(-11, -8, 3, 3);
      ctx.fillRect(8, -8, 3, 3);
      ctx.fillRect(-11, 5, 3, 3);
      ctx.fillRect(8, 5, 3, 3);
      break;
    }
    case 'racket': {
      // Warm wood classic badminton racket + crisp white shuttlecock
      ctx.save();
      ctx.rotate(-0.42);
      ctx.fillStyle = '#b57b4a';
      ctx.fillRect(-1.5, 4, 3, 7);
      ctx.fillStyle = '#8b5c34';
      ctx.fillRect(-1, -2, 2, 6);
      ctx.strokeStyle = '#f5efe2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -8, 5.5, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(246, 240, 226, 0.72)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-3, -12);
      ctx.lineTo(-3, -4);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, -2);
      ctx.moveTo(3, -12);
      ctx.lineTo(3, -4);
      ctx.moveTo(-5, -8);
      ctx.lineTo(5, -8);
      ctx.stroke();
      ctx.restore();
      // Tiny crisp shuttlecock hovering next to racket
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.moveTo(7, -1);
      ctx.lineTo(12, -5);
      ctx.lineTo(12, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d95b48';
      ctx.fillRect(6, -2, 2, 3);
      break;
    }
    case 'lantern':
    case 'lantern_walk': {
      // Warm glowing yellow paper/brass lantern
      const glow = ctx.createRadialGradient(0, 2, 2, 0, 2, 16);
      glow.addColorStop(0, 'rgba(255, 224, 118, 0.65)');
      glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a2d1b';
      ctx.fillRect(-5, -8, 10, 3);
      ctx.fillStyle = kind === 'lantern_walk' ? '#ff9f43' : '#ffe066';
      ctx.fillRect(-5, -5, 10, 12);
      ctx.fillStyle = '#fff9d6';
      ctx.fillRect(-2, -3, 4, 8);
      ctx.fillStyle = '#4a2d1b';
      ctx.fillRect(-5, 7, 10, 2);
      break;
    }
    case 'rope': {
      // Glowing co-op golden-cyan rope loop
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#5ef2d6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0.3, Math.PI * 1.7);
      ctx.stroke();
      break;
    }
    case 'magnifier': {
      // Detective magnifying glass
      ctx.strokeStyle = '#7c4e2a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(4, 4);
      ctx.lineTo(10, 10);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160, 232, 255, 0.72)';
      ctx.strokeStyle = '#d9b15f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'crystal':
    case 'energy': {
      // Glowing telepathy / energy orb
      const col = kind === 'energy' ? '#5ef2ff' : '#82c4ff';
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      glow.addColorStop(0, col);
      glow.addColorStop(1, 'rgba(90, 200, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'helmet': {
      // Cute retro scooter helmet
      ctx.fillStyle = '#58d6ec';
      ctx.strokeStyle = '#244b66';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 1, 7.5, Math.PI, 0);
      ctx.lineTo(7.5, 5);
      ctx.lineTo(-7.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5cc';
      ctx.fillRect(-5, -1, 10, 4);
      break;
    }
    case 'skewer': {
      // Sizzling sate skewer
      ctx.strokeStyle = '#d9b578';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, 7);
      ctx.lineTo(7, -7);
      ctx.stroke();
      ctx.fillStyle = '#b85324';
      ctx.fillRect(-4, 0, 4, 4);
      ctx.fillRect(-1, -3, 4, 4);
      ctx.fillRect(2, -6, 4, 4);
      break;
    }
    case 'palette': {
      // Wooden artist palette + color dots
      ctx.fillStyle = '#d9a46c';
      ctx.strokeStyle = '#6e4522';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 6.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5978';
      ctx.fillRect(-5, -3, 3, 3);
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(0, -4, 3, 3);
      ctx.fillStyle = '#4ecbff';
      ctx.fillRect(3, 0, 3, 3);
      break;
    }
    case 'choice_cards':
    case 'memory_cards': {
      // Fanned pixel cards
      ctx.fillStyle = '#fff7e8';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.fillRect(-8, -6, 9, 12);
      ctx.strokeRect(-8, -6, 9, 12);
      ctx.fillStyle = accent;
      ctx.fillRect(-1, -4, 9, 12);
      ctx.strokeStyle = '#fff7e8';
      ctx.strokeRect(-1, -4, 9, 12);
      break;
    }
    case 'scroll': {
      // Cream bilingual word scroll
      ctx.fillStyle = '#f8ecd0';
      ctx.strokeStyle = '#8c5d32';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-6, -8, 12, 16);
      ctx.strokeRect(-6, -8, 12, 16);
      ctx.fillStyle = '#6b4728';
      ctx.fillRect(-4, -4, 8, 2);
      ctx.fillRect(-4, 0, 6, 2);
      ctx.fillRect(-4, 4, 8, 2);
      break;
    }
    case 'bomb': {
      // Cute pixel bomb with sparkling fuse
      ctx.fillStyle = '#2b2738';
      ctx.beginPath();
      ctx.arc(0, 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#635c7a';
      ctx.fillRect(-3, -1, 3, 3);
      ctx.fillStyle = '#ff6b4a';
      ctx.fillRect(1, -9, 4, 4);
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(2, -8, 2, 2);
      break;
    }
    case 'dice': {
      // Ivory red-pipped pixel die
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = '#5c4636';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -6.5, -6.5, 13, 13, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d94848';
      ctx.fillRect(-4, -4, 2.5, 2.5);
      ctx.fillRect(1.5, 1.5, 2.5, 2.5);
      ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
      break;
    }
    case 'gobblet': {
      // Nested bright orange/cyan Gobblet rings
      ctx.strokeStyle = '#ff9848';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#56d8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'code_pegs': {
      // 4 colorful Mastermind pegs on miniature board
      ctx.fillStyle = '#4e3120';
      roundRectPath(ctx, -8, -5, 16, 10, 3);
      ctx.fill();
      const pegColors = ['#e05a47', '#f4c44e', '#4fa36b', '#4d8ad6'];
      pegColors.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(-5.4 + i * 3.6, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'fishing_rod': {
      // Bamboo fishing rod + line + red/white bobber
      ctx.strokeStyle = '#c9974c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-7, 7);
      ctx.lineTo(5, -8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(5, -8);
      ctx.lineTo(7, 4);
      ctx.stroke();
      ctx.fillStyle = '#e84848';
      ctx.beginPath();
      ctx.arc(7, 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'gomoku': {
      // Black & white Go stones
      ctx.fillStyle = '#1f232c';
      ctx.strokeStyle = '#8b99ad';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-4, 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fbff';
      ctx.strokeStyle = '#6b7788';
      ctx.beginPath();
      ctx.arc(4, -2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'mystery_card': {
      // Warm mystery portrait card with golden "?"
      ctx.fillStyle = '#4a2f1d';
      ctx.strokeStyle = '#f5c25b';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -7, -9, 14, 18, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe58f';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
      break;
    }
    case 'poker_cards': {
      // Twin fanned poker cards with "7" and red heart
      ctx.fillStyle = '#fff9ee';
      ctx.strokeStyle = '#5c4230';
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, -9, -7, 11, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffdf7';
      roundRectPath(ctx, -2, -5, 11, 14, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d93b3b';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7', 3.5, 2);
      break;
    }
    case 'uno_cards': {
      // Vivid 3-card red/yellow/blue UNO fan
      const cols = ['#d93b3b', '#e5b024', '#2c78d4'];
      cols.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#fff9ed';
        ctx.lineWidth = 1.3;
        roundRectPath(ctx, -9 + i * 5, -7 + i * 1.5, 9, 13, 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }
  }
  ctx.restore();
}
