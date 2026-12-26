import type { GardenPlotState, SeedType, TimeOfDay, Vec2, WeatherType } from '../types';
import { MAP_COLS, MAP_ROWS, tileToIso } from './iso';

export interface YardBox {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

const SEED_PALETTE: Record<SeedType, { petal: string; center: string; leaf: string }> = {
  sunflower: { petal: '#f7c948', center: '#6b3e1e', leaf: '#5c9450' },
  tulip: { petal: '#eb6c7e', center: '#ffd1dc', leaf: '#4f8c58' },
  lavender: { petal: '#9e7ad6', center: '#cbb3f2', leaf: '#5c8a66' },
  holly: { petal: '#d63e45', center: '#ff7078', leaf: '#2f6b47' },
};

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string
): void {
  const p0 = tileToIso(tx, ty);
  const p1 = tileToIso(tx + w, ty);
  const p2 = tileToIso(tx + w, ty + h);
  const p3 = tileToIso(tx, ty + h);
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

/**
 * Static outdoor courtyard + greenhouse base rendered ONCE into the offscreen staticLayerCanvas
 * (re-drawn only when floor / timeOfDay / weather / christmas changes!).
 */
export function drawYardStaticShell(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  weather: WeatherType,
  xmasOn: boolean
): void {
  const isSnow = weather === 'snow';
  const grassA = isSnow
    ? tod === 'night'
      ? '#8fa5b8'
      : '#dbe8f0'
    : tod === 'night'
      ? '#3d5c43'
      : tod === 'dusk'
        ? '#6a824d'
        : '#75a35e';
  const grassB = isSnow
    ? tod === 'night'
      ? '#8399ad'
      : '#cfe0eb'
    : tod === 'night'
      ? '#35523b'
      : tod === 'dusk'
        ? '#5f7645'
        : '#6b9855';

  // 1. 24x24 Meadow Grass / Snow Ground Tiles
  for (let ty = 0; ty < MAP_ROWS; ty++) {
    for (let tx = 0; tx < MAP_COLS; tx++) {
      const alt = (tx + ty) % 2 === 0;
      drawIsoDiamond(ctx, tx, ty, 1, 1, alt ? grassA : grassB);
      if ((tx * 17 + ty * 31) % 7 === 0) {
        const c = tileToIso(tx + 0.5, ty + 0.5);
        ctx.fillStyle = isSnow ? 'rgba(255,255,255,0.55)' : 'rgba(54, 92, 42, 0.35)';
        ctx.fillRect(Math.round(c.x - 4), Math.round(c.y - 1), 3, 2);
        ctx.fillRect(Math.round(c.x + 2), Math.round(c.y + 1), 2, 2);
      }
      if (!isSnow && (tx * 13 + ty * 29) % 19 === 0 && (tx < 12 || ty > 14)) {
        const c = tileToIso(tx + 0.45, ty + 0.55);
        ctx.fillStyle = (tx + ty) % 3 === 0 ? '#fff29c' : (tx + ty) % 3 === 1 ? '#f5a6be' : '#fffdf4';
        ctx.fillRect(Math.round(c.x), Math.round(c.y), 3, 3);
      }
    }
  }

  // 2. Winding Cobblestone Stepping Path
  const stoneTiles: Array<[number, number]> = [
    [4, 2], [4, 3], [5, 3], [5, 4], [5, 5], [6, 5], [6, 6], [7, 6], [7, 7], [8, 7],
    [8, 8], [9, 8], [9, 9], [10, 9], [10, 10], [11, 10], [11, 11],
    [9, 10], [8, 11], [7, 12], [7, 13], [7, 14], [7, 15], [7, 16],
    [12, 10], [13, 10], [13, 9], [14, 9], [14, 8],
    [11, 12], [12, 13], [12, 14], [13, 15], [13, 16],
  ];
  for (const [sx, sy] of stoneTiles) {
    const c = tileToIso(sx + 0.5, sy + 0.5);
    ctx.fillStyle = isSnow ? '#b8c3cc' : '#8d8274';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isSnow ? '#dce5ec' : '#c7baa5';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - 1.5, 17, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Pixel Koi Pond Basin
  const pondCenter = tileToIso(16.6, 18.6);
  ctx.fillStyle = '#5c5349';
  ctx.beginPath();
  ctx.ellipse(pondCenter.x, pondCenter.y + 4, 112, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isSnow ? '#d4e2ec' : '#a89f91';
  ctx.beginPath();
  ctx.ellipse(pondCenter.x, pondCenter.y, 108, 50, 0, 0, Math.PI * 2);
  ctx.fill();

  const waterGrad = ctx.createRadialGradient(
    pondCenter.x - 16,
    pondCenter.y - 8,
    12,
    pondCenter.x,
    pondCenter.y,
    98
  );
  if (tod === 'night') {
    waterGrad.addColorStop(0, '#2a566b');
    waterGrad.addColorStop(1, '#163142');
  } else if (tod === 'dusk') {
    waterGrad.addColorStop(0, '#558796');
    waterGrad.addColorStop(1, '#31546b');
  } else {
    waterGrad.addColorStop(0, '#6bc2cf');
    waterGrad.addColorStop(1, '#3b8da3');
  }
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(pondCenter.x, pondCenter.y + 2, 94, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  const pads: Array<[number, number, number]> = [
    [-46, -10, 12],
    [38, 12, 14],
    [54, -8, 10],
    [-22, 18, 9],
  ];
  for (const [ox, oy, r] of pads) {
    ctx.fillStyle = '#488a51';
    ctx.beginPath();
    ctx.ellipse(pondCenter.x + ox, pondCenter.y + oy, r, r * 0.55, 0, 0.25, Math.PI * 1.92);
    ctx.lineTo(pondCenter.x + ox, pondCenter.y + oy);
    ctx.closePath();
    ctx.fill();
    if (r >= 12) {
      ctx.fillStyle = '#f7a6c1';
      ctx.fillRect(Math.round(pondCenter.x + ox - 2), Math.round(pondCenter.y + oy - 4), 4, 4);
    }
  }

  // 4. Glass Conservatory Greenhouse Brick Floor & Back Glass Walls
  drawIsoDiamond(ctx, 13.6, 3.4, 8.2, 9.4, '#d9c5a7', '#8b5e38');
  for (let ty = 4; ty < 12; ty++) {
    for (let tx = 14; tx < 21; tx++) {
      if ((tx + ty) % 2 === 0) {
        drawIsoDiamond(ctx, tx, ty, 1, 1, 'rgba(182, 134, 88, 0.22)');
      }
    }
  }

  const ghH = 112;
  const gTL = tileToIso(13.6, 3.4);
  const gTR = tileToIso(21.8, 3.4);
  const gBR = tileToIso(21.8, 12.8);
  const glassTint =
    tod === 'night'
      ? 'rgba(255, 224, 142, 0.22)'
      : tod === 'dusk'
        ? 'rgba(255, 198, 136, 0.28)'
        : 'rgba(218, 245, 250, 0.34)';

  const drawGlassWall = (a: Vec2, b: Vec2, panes: number) => {
    ctx.fillStyle = glassTint;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - ghH);
    ctx.lineTo(b.x, b.y - ghH);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(a.x, a.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#b4784d';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 24);
    ctx.lineTo(b.x, b.y - 24);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(a.x, a.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#6b4326';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - ghH);
    ctx.lineTo(b.x, b.y - ghH);
    ctx.moveTo(a.x, a.y - 24);
    ctx.lineTo(b.x, b.y - 24);
    ctx.stroke();

    for (let i = 0; i <= panes; i++) {
      const t = i / panes;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      ctx.beginPath();
      ctx.moveTo(px, py - ghH);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
  };
  drawGlassWall(gTL, gTR, 5);
  drawGlassWall(gTR, gBR, 5);

  const shelf = tileToIso(17.7, 4.1);
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(Math.round(shelf.x - 30), Math.round(shelf.y - 34), 60, 28);
  ctx.fillStyle = '#a36b3f';
  ctx.fillRect(Math.round(shelf.x - 28), Math.round(shelf.y - 32), 56, 24);
  ctx.fillStyle = '#cc6b49';
  ctx.fillRect(Math.round(shelf.x - 20), Math.round(shelf.y - 40), 9, 8);
  ctx.fillRect(Math.round(shelf.x - 6), Math.round(shelf.y - 40), 9, 8);
  ctx.fillStyle = '#5da3c9';
  ctx.fillRect(Math.round(shelf.x + 10), Math.round(shelf.y - 41), 12, 9);
  ctx.fillStyle = '#62a357';
  ctx.fillRect(Math.round(shelf.x - 19), Math.round(shelf.y - 45), 7, 5);
  ctx.fillRect(Math.round(shelf.x - 5), Math.round(shelf.y - 46), 7, 6);

  // 5. Warm Honey-Oak Perimeter Picket Fence
  const drawFenceEdge = (x0: number, y0: number, x1: number, y1: number, posts: number) => {
    const pA = tileToIso(x0, y0);
    const pB = tileToIso(x1, y1);
    const fh = 34;
    ctx.strokeStyle = '#4a2e1b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - 24);
    ctx.lineTo(pB.x, pB.y - 24);
    ctx.moveTo(pA.x, pA.y - 10);
    ctx.lineTo(pB.x, pB.y - 10);
    ctx.stroke();

    ctx.strokeStyle = '#a87243';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - 24);
    ctx.lineTo(pB.x, pB.y - 24);
    ctx.moveTo(pA.x, pA.y - 10);
    ctx.lineTo(pB.x, pB.y - 10);
    ctx.stroke();

    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const px = Math.round(pA.x + (pB.x - pA.x) * t);
      const py = Math.round(pA.y + (pB.y - pA.y) * t);
      ctx.fillStyle = '#4a2e1b';
      ctx.fillRect(px - 4, py - fh, 8, fh);
      ctx.fillStyle = '#bc8452';
      ctx.fillRect(px - 3, py - fh + 1, 6, fh - 2);
      if (isSnow) {
        ctx.fillStyle = '#f4f9fc';
        ctx.fillRect(px - 4, py - fh - 2, 8, 5);
      }
      if (xmasOn) {
        // Warm golden festive string lights draped along the courtyard wooden fence (pre-baked into offscreen cache!)
        const bulbY = py - 24 + (i % 2 === 0 ? 0 : 4);
        ctx.fillStyle = 'rgba(255, 224, 134, 0.34)';
        ctx.beginPath();
        ctx.arc(px, bulbY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i % 3 === 0 ? '#e3554f' : '#ffe89c';
        ctx.fillRect(px - 2, bulbY - 2, 4, 4);
      }
    }
  };

  drawFenceEdge(0.4, 0.4, 23.6, 0.4, 20);
  drawFenceEdge(0.4, 0.4, 0.4, 23.6, 20);
}

export function drawYardKoiPondDynamic(
  ctx: CanvasRenderingContext2D,
  weather: WeatherType,
  timeSec: number
): void {
  const c = tileToIso(16.6, 18.6);
  const koiList = [
    { rx: 52, ry: 20, speed: 0.48, phase: 0, body: '#f06d3c', spot: '#fff7e8' },
    { rx: 38, ry: 15, speed: -0.56, phase: 2.1, body: '#f7c443', spot: '#d94c34' },
    { rx: 60, ry: 22, speed: 0.36, phase: 4.2, body: '#fff4e4', spot: '#e3563b' },
  ];

  for (const k of koiList) {
    const a = timeSec * k.speed + k.phase;
    const x = c.x + Math.cos(a) * k.rx;
    const y = c.y + Math.sin(a * 1.4) * k.ry;
    const vx = -Math.sin(a) * k.rx * k.speed;
    const vy = Math.cos(a * 1.4) * k.ry * k.speed * 1.4;
    const ang = Math.atan2(vy, vx);
    const tailWag = Math.sin(timeSec * 10 + k.phase) * 0.25;

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(ang);
    ctx.fillStyle = k.body;
    ctx.fillRect(-5, -2, 10, 4);
    ctx.fillStyle = k.spot;
    ctx.fillRect(-1, -2, 4, 3);
    ctx.rotate(tailWag);
    ctx.fillStyle = k.body;
    ctx.fillRect(-8, -2, 3, 4);
    ctx.restore();
  }

  const rippleCount = weather === 'rain' ? 6 : 2;
  for (let i = 0; i < rippleCount; i++) {
    const prog = (timeSec * (weather === 'rain' ? 1.3 : 0.45) + i * 0.37) % 1;
    const rx = c.x + Math.sin(i * 4.7) * 58;
    const ry = c.y + Math.cos(i * 3.1) * 22;
    ctx.strokeStyle = `rgba(230, 248, 255, ${(1 - prog) * 0.55})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 4 + prog * 18, 2 + prog * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawPortalMat(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const pulse = 0.5 + 0.45 * Math.sin(timeSec * 4);

  ctx.fillStyle = `rgba(255, 224, 134, ${highlighted ? 0.45 : 0.24 * pulse})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 2, 42, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#5c3c24';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 18);
  ctx.lineTo(cx + 34, cy - 1);
  ctx.lineTo(cx, cy + 16);
  ctx.lineTo(cx - 34, cy - 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c88c4b';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 15);
  ctx.lineTo(cx + 29, cy - 1);
  ctx.lineTo(cx, cy + 13);
  ctx.lineTo(cx - 29, cy - 1);
  ctx.closePath();
  ctx.fill();

  const bob = Math.sin(timeSec * 4.5) * 3;
  ctx.fillStyle = '#fff8dc';
  ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🌿 前往庭院', cx, cy - 22 + bob);

  return { x: cx - 36, y: cy - 24, w: 72, h: 42, footY: cy - 30 };
}

export function drawYardGate(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number,
  isSnow: boolean
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 228, 136, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 48, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 36, cy - 86, 12, 86);
  ctx.fillRect(cx + 24, cy - 86, 12, 86);
  ctx.fillRect(cx - 42, cy - 96, 84, 16);

  ctx.fillStyle = '#996339';
  ctx.fillRect(cx - 34, cy - 84, 8, 82);
  ctx.fillRect(cx + 26, cy - 84, 8, 82);
  ctx.fillStyle = '#b47a47';
  ctx.fillRect(cx - 40, cy - 94, 80, 12);

  ctx.fillStyle = '#4e874e';
  ctx.fillRect(cx - 36, cy - 82, 16, 12);
  ctx.fillRect(cx + 20, cy - 82, 16, 14);
  if (isSnow) {
    ctx.fillStyle = '#f5fafd';
    ctx.fillRect(cx - 42, cy - 100, 84, 7);
  }

  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 28, cy - 78, 56, 18);
  ctx.fillStyle = '#f4e4c4';
  ctx.fillRect(cx - 26, cy - 76, 52, 14);
  ctx.fillStyle = '#4a2c18';
  ctx.font = 'bold 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏠 返回 1F', cx, cy - 66);

  return { x: cx - 42, y: cy - 100, w: 84, h: 102, footY: cy };
}

export function getYardSwingMotion(
  occupied: boolean,
  timeSec: number
): { sway: number; lift: number; swingAngle: number } {
  const phase = occupied ? Math.sin(timeSec * 2.1) : Math.sin(timeSec * 0.9) * 0.2;
  return {
    sway: phase * 5.5,
    lift: occupied ? Math.abs(phase) * 2.2 : 0,
    swingAngle: phase * 0.055,
  };
}

export function drawYardSwing(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  occupied: boolean,
  timeSec: number,
  isSnow: boolean
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const { sway, lift, swingAngle } = getYardSwingMotion(occupied, timeSec);

  ctx.fillStyle = 'rgba(34, 24, 14, 0.26)';
  ctx.beginPath();
  ctx.ellipse(cx + sway * 0.5, cy + 4, 52, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 58, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#3a241b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(cx - 52, cy + 6);
  ctx.lineTo(cx - 42, cy - 92);
  ctx.moveTo(cx + 52, cy - 6);
  ctx.lineTo(cx + 42, cy - 102);
  ctx.stroke();

  ctx.strokeStyle = '#8b5732';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 52, cy + 6);
  ctx.lineTo(cx - 42, cy - 92);
  ctx.moveTo(cx + 52, cy - 6);
  ctx.lineTo(cx + 42, cy - 102);
  ctx.stroke();

  ctx.strokeStyle = '#3a241b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(cx - 50, cy - 90);
  ctx.lineTo(cx + 50, cy - 104);
  ctx.stroke();
  ctx.strokeStyle = '#a86e3f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx - 50, cy - 90);
  ctx.lineTo(cx + 50, cy - 104);
  ctx.stroke();

  const vineColors = ['#468249', '#62a35c', '#f5a9c0', '#ffe388'];
  for (let i = 0; i < 9; i++) {
    const vx = cx - 40 + i * 10;
    const vy = cy - 91 - i * 1.4;
    ctx.fillStyle = vineColors[i % 2];
    ctx.fillRect(Math.round(vx), Math.round(vy), 8, 9 + (i % 3) * 4);
    if (i % 3 === 1) {
      ctx.fillStyle = vineColors[2 + (i % 2)];
      ctx.fillRect(Math.round(vx + 2), Math.round(vy + 4), 4, 4);
    }
  }
  if (isSnow) {
    ctx.strokeStyle = '#f4fafe';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 48, cy - 94);
    ctx.lineTo(cx + 48, cy - 108);
    ctx.stroke();
  }

  const seatX = cx + sway;
  const seatY = cy - 18 - lift;

  ctx.save();
  ctx.translate(Math.round(seatX), Math.round(seatY));
  ctx.rotate(swingAngle);
  ctx.fillStyle = '#3a241b';
  ctx.beginPath();
  ctx.moveTo(-36, 4);
  ctx.lineTo(32, -16);
  ctx.lineTo(40, -6);
  ctx.lineTo(-28, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b47843';
  ctx.beginPath();
  ctx.moveTo(-34, 4);
  ctx.lineTo(30, -14);
  ctx.lineTo(37, -7);
  ctx.lineTo(-27, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#faf0dc';
  ctx.fillRect(-24, -4, 18, 8);
  ctx.fillRect(6, -13, 18, 8);
  ctx.restore();

  return { x: cx - 54, y: cy - 108, w: 108, h: 118, footY: cy - 16 };
}

export function drawYardSwingRopesFront(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  occupied: boolean,
  timeSec: number
): void {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const { sway, lift, swingAngle } = getYardSwingMotion(occupied, timeSec);
  const seatX = cx + sway;
  const seatY = cy - 18 - lift;
  const cos = Math.cos(swingAngle);
  const sin = Math.sin(swingAngle);
  const lx = seatX + (-30 * cos - 2 * sin);
  const ly = seatY + (-30 * sin + 2 * cos);
  const rx = seatX + (30 * cos + 10 * sin);
  const ry = seatY + (30 * sin - 10 * cos);
  ctx.save();
  ctx.strokeStyle = '#d4b483';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 92);
  ctx.lineTo(lx, ly);
  ctx.moveTo(cx + 32, cy - 100);
  ctx.lineTo(rx, ry);
  ctx.stroke();
  ctx.restore();
}

export function drawYardCampfire(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#3d3632';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 34, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 26;
    const sy = cy + Math.sin(a) * 12;
    ctx.fillStyle = i % 2 === 0 ? '#9c9286' : '#7d7368';
    ctx.fillRect(Math.round(sx - 6), Math.round(sy - 5), 12, 9);
  }

  ctx.fillStyle = '#5e3920';
  ctx.fillRect(cx - 16, cy - 4, 32, 6);
  ctx.fillStyle = '#d9572b';
  ctx.fillRect(cx - 10, cy - 3, 20, 5);

  const f1 = Math.sin(timeSec * 13) * 3;
  const f2 = Math.cos(timeSec * 16 + 1) * 2.5;
  ctx.fillStyle = '#e8612c';
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy);
  ctx.lineTo(cx + f1, cy - 30 - Math.abs(f2));
  ctx.lineTo(cx + 14, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f7a531';
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 1);
  ctx.lineTo(cx - f2, cy - 22);
  ctx.lineTo(cx + 9, cy - 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff2a6';
  ctx.fillRect(Math.round(cx - 4), Math.round(cy - 11), 8, 8);

  for (let i = 0; i < 5; i++) {
    const sp = (timeSec * 0.9 + i * 0.23) % 1;
    const ex = cx + Math.sin(timeSec * 4 + i * 2) * 10;
    const ey = cy - 18 - sp * 38;
    ctx.fillStyle = `rgba(255, 220, 120, ${1 - sp})`;
    ctx.fillRect(Math.round(ex), Math.round(ey), 2.5, 2.5);
  }

  return { x: cx - 34, y: cy - 42, w: 68, h: 52, footY: cy };
}

export function drawYardSateGrill(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // Soft shadow
  ctx.fillStyle = 'rgba(28, 16, 8, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 26, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 30, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Iron legs
  ctx.fillStyle = '#38302c';
  ctx.fillRect(cx - 18, cy - 16, 4, 18);
  ctx.fillRect(cx + 14, cy - 16, 4, 18);
  ctx.fillRect(cx - 10, cy - 12, 3, 14);
  ctx.fillRect(cx + 7, cy - 12, 3, 14);

  // Charcoal grill trough (warm iron & brick trim)
  ctx.fillStyle = '#4a3d38';
  ctx.fillRect(cx - 21, cy - 28, 42, 13);
  ctx.fillStyle = '#2d2420';
  ctx.fillRect(cx - 19, cy - 26, 38, 7);
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - 21, cy - 28, 42, 13);

  // Glowing embers pulsing
  const glow = 0.72 + 0.28 * Math.sin(timeSec * 6.5);
  ctx.fillStyle = `rgba(245, 110, 42, ${glow.toFixed(2)})`;
  ctx.fillRect(cx - 17, cy - 24, 34, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(cx - 13, cy - 23, 8, 2);
  ctx.fillRect(cx + 2, cy - 23, 10, 2);

  // 4 sizzling satay skewers laid across the grill
  for (let i = 0; i < 4; i++) {
    const sx = cx - 14 + i * 9;
    ctx.strokeStyle = '#e8c488';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - 2, cy - 31);
    ctx.lineTo(sx + 3, cy - 21);
    ctx.stroke();
    ctx.fillStyle = i % 2 === 0 ? '#c96f2d' : '#e08b36';
    ctx.fillRect(sx - 2, cy - 29, 5, 3);
    ctx.fillRect(sx - 1, cy - 25, 5, 3);
  }

  // Rising fragrant smoke wisps
  for (let i = 0; i < 3; i++) {
    const phase = (timeSec * 0.7 + i * 0.34) % 1;
    const sx = cx - 8 + i * 8 + Math.sin(timeSec * 2.5 + i) * 3;
    const sy = cy - 32 - phase * 22;
    ctx.fillStyle = `rgba(255, 245, 228, ${((1 - phase) * 0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 3 + phase * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  return { x: cx - 26, y: cy - 42, w: 52, h: 46, footY: cy };
}

export function drawGardenPlot(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  plot: GardenPlotState | undefined,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 232, 140, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 40, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#5c3820';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 18);
  ctx.lineTo(cx + 34, cy - 1);
  ctx.lineTo(cx + 34, cy + 7);
  ctx.lineTo(cx, cy + 24);
  ctx.lineTo(cx - 34, cy + 7);
  ctx.lineTo(cx - 34, cy - 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#99643a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 18);
  ctx.lineTo(cx + 34, cy - 1);
  ctx.lineTo(cx, cy + 16);
  ctx.lineTo(cx - 34, cy - 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = plot?.seed ? '#593924' : '#734b30';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 13);
  ctx.lineTo(cx + 27, cy - 1);
  ctx.lineTo(cx, cy + 11);
  ctx.lineTo(cx - 27, cy - 1);
  ctx.closePath();
  ctx.fill();

  if (plot && plot.seed) {
    const pal = SEED_PALETTE[plot.seed];
    const sway = Math.sin(timeSec * 2.6 + plot.plotIndex) * 1.6;
    const spots: Array<[number, number]> = [
      [-10, -2],
      [8, -3],
      [0, 3],
    ];

    for (const [ox, oy] of spots) {
      const px = Math.round(cx + ox);
      const py = Math.round(cy + oy);
      if (plot.stage === 0) {
        ctx.fillStyle = '#3d2415';
        ctx.fillRect(px - 3, py - 2, 6, 3);
        ctx.fillStyle = '#e5cf99';
        ctx.fillRect(px - 1, py - 3, 2, 2);
      } else if (plot.stage === 1) {
        ctx.fillStyle = pal.leaf;
        ctx.fillRect(px - 1, py - 8, 2, 7);
        ctx.fillRect(px - 5, py - 9, 4, 3);
        ctx.fillRect(px + 1, py - 9, 4, 3);
      } else if (plot.stage === 2) {
        ctx.fillStyle = pal.leaf;
        ctx.fillRect(px - 1, py - 16, 3, 15);
        ctx.fillRect(px - 6, py - 10, 5, 3);
        ctx.fillRect(px + 2, py - 11, 5, 3);
        ctx.fillStyle = pal.petal;
        ctx.fillRect(Math.round(px - 3 + sway * 0.5), py - 20, 6, 6);
      } else {
        ctx.fillStyle = pal.leaf;
        ctx.fillRect(px - 1, py - 22, 3, 21);
        ctx.fillRect(px - 7, py - 12, 6, 4);
        ctx.fillRect(px + 2, py - 13, 6, 4);
        const bx = Math.round(px + sway);
        const by = py - 24;
        ctx.fillStyle = '#3a241b';
        ctx.fillRect(bx - 6, by - 6, 12, 12);
        ctx.fillStyle = pal.petal;
        ctx.fillRect(bx - 5, by - 5, 10, 10);
        ctx.fillStyle = pal.center;
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      }
    }

    if (plot.stage === 3) {
      const spY = Math.sin(timeSec * 4 + plot.plotIndex) * 4;
      ctx.fillStyle = '#fff29c';
      ctx.fillRect(cx - 14, Math.round(cy - 32 + spY), 3, 3);
      ctx.fillRect(cx + 12, Math.round(cy - 28 - spY), 3, 3);
    }
  }

  return { x: cx - 34, y: cy - 32, w: 68, h: 56, footY: cy };
}

export function drawYardLantern(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  tod: TimeOfDay,
  timeSec: number,
  isSnow: boolean
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const lit = tod !== 'day';

  ctx.fillStyle = 'rgba(32, 20, 10, 0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 4, cy - 58, 8, 58);
  ctx.fillStyle = '#8b5732';
  ctx.fillRect(cx - 2, cy - 56, 4, 54);

  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 9, cy - 72, 18, 16);
  ctx.fillStyle = lit ? '#ffeb9c' : '#dfe8ec';
  ctx.fillRect(cx - 6, cy - 69, 12, 10);
  if (lit) {
    const fl = 0.8 + 0.2 * Math.sin(timeSec * 6 + cx);
    ctx.fillStyle = `rgba(255, 224, 130, ${0.38 * fl})`;
    ctx.beginPath();
    ctx.arc(cx, cy - 64, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  if (isSnow) {
    ctx.fillStyle = '#f5fafd';
    ctx.fillRect(cx - 10, cy - 76, 20, 5);
  }

  return { x: cx - 12, y: cy - 76, w: 24, h: 80, footY: cy };
}

export function drawYardLogBench(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a241b';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 6, 30, 11, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#996038';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 7, 27, 9, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9b07c';
  ctx.beginPath();
  ctx.ellipse(cx + 21, cy - 14, 5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  return { x: cx - 32, y: cy - 22, w: 64, h: 30, footY: cy - 4 };
}

export function drawYardTree(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  isSnow: boolean
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(28, 18, 10, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 30, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#5c3922';
  ctx.fillRect(cx - 7, cy - 34, 14, 34);

  const layers = [
    { y: -32, rx: 32, ry: 22, col: '#3a6e44' },
    { y: -54, rx: 26, ry: 20, col: '#4a8552' },
    { y: -74, rx: 18, ry: 16, col: '#619e64' },
  ];
  for (const l of layers) {
    ctx.fillStyle = '#27422d';
    ctx.beginPath();
    ctx.ellipse(cx, cy + l.y, l.rx + 2, l.ry + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = l.col;
    ctx.beginPath();
    ctx.ellipse(cx, cy + l.y, l.rx, l.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isSnow) {
      ctx.fillStyle = '#eef7fc';
      ctx.beginPath();
      ctx.ellipse(cx, cy + l.y - l.ry * 0.45, l.rx * 0.82, l.ry * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { x: cx - 34, y: cy - 94, w: 68, h: 98, footY: cy };
}

export function drawGreenhouseGlassOverlay(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  weather: WeatherType,
  timeSec: number,
  xmasOn = false
): void {
  const ghH = 112;
  const ridgeH = 148;
  const gTL = tileToIso(13.6, 3.4);
  const gTR = tileToIso(21.8, 3.4);
  const gBL = tileToIso(13.6, 12.8);
  const gBR = tileToIso(21.8, 12.8);
  const ridgeA = { x: (gTL.x + gTR.x) * 0.5, y: (gTL.y + gTR.y) * 0.5 - ridgeH };
  const ridgeB = { x: (gBL.x + gBR.x) * 0.5, y: (gBL.y + gBR.y) * 0.5 - ridgeH };

  ctx.save();
  ctx.fillStyle =
    weather === 'snow'
      ? 'rgba(232, 245, 252, 0.36)'
      : tod === 'night'
        ? 'rgba(255, 224, 140, 0.14)'
        : 'rgba(220, 248, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(gTL.x, gTL.y - ghH);
  ctx.lineTo(ridgeA.x, ridgeA.y);
  ctx.lineTo(ridgeB.x, ridgeB.y);
  ctx.lineTo(gBL.x, gBL.y - ghH);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(ridgeA.x, ridgeA.y);
  ctx.lineTo(gTR.x, gTR.y - ghH);
  ctx.lineTo(gBR.x, gBR.y - ghH);
  ctx.lineTo(ridgeB.x, ridgeB.y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = weather === 'snow' ? '#e6f2fa' : '#6b4326';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gTL.x, gTL.y - ghH);
  ctx.lineTo(ridgeA.x, ridgeA.y);
  ctx.lineTo(gTR.x, gTR.y - ghH);
  ctx.moveTo(gBL.x, gBL.y - ghH);
  ctx.lineTo(ridgeB.x, ridgeB.y);
  ctx.lineTo(gBR.x, gBR.y - ghH);
  ctx.moveTo(ridgeA.x, ridgeA.y);
  ctx.lineTo(ridgeB.x, ridgeB.y);
  ctx.moveTo(gTL.x, gTL.y - ghH);
  ctx.lineTo(gBL.x, gBL.y - ghH);
  ctx.moveTo(gBL.x, gBL.y - ghH);
  ctx.lineTo(gBR.x, gBR.y - ghH);
  ctx.stroke();

  ctx.strokeStyle = '#6b4326';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(gBL.x, gBL.y - ghH);
  ctx.lineTo(gBL.x, gBL.y);
  ctx.moveTo(gBR.x, gBR.y - ghH);
  ctx.lineTo(gBR.x, gBR.y);
  ctx.stroke();

  const glowBoost = tod === 'night' ? 1.0 : tod === 'dusk' ? 0.8 : xmasOn ? 0.65 : 0.32;
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const bx = gBL.x + (gBR.x - gBL.x) * t;
    const by = gBL.y + (gBR.y - gBL.y) * t - ghH + Math.sin(t * Math.PI) * 5;
    const tw = 0.78 + 0.22 * Math.sin(timeSec * 3.5 + i);
    ctx.fillStyle = `rgba(255, 224, 134, ${0.42 * glowBoost * tw})`;
    ctx.beginPath();
    ctx.arc(bx, by, xmasOn ? 11 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = xmasOn && i % 3 === 0 ? '#f0635a' : '#fff5c4';
    ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
  }
  if (xmasOn) {
    // Festive warm-gold holiday lights along the greenhouse left roof eave too!
    for (let i = 1; i <= 6; i++) {
      const t = i / 7;
      const bx = gTL.x + (gBL.x - gTL.x) * t;
      const by = gTL.y + (gBL.y - gTL.y) * t - ghH + Math.sin(t * Math.PI) * 4;
      const tw = 0.72 + 0.28 * Math.sin(timeSec * 3.8 + i * 1.2);
      ctx.fillStyle = `rgba(255, 220, 130, ${0.38 * glowBoost * tw})`;
      ctx.beginPath();
      ctx.arc(bx, by, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#ffe89c' : '#e65b53';
      ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
    }
  }

  ctx.restore();
}
