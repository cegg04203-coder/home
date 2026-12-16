import type { TimeOfDay, Vec2, WeatherType } from '../types';
import { MAP_COLS, MAP_ROWS, tileToIso } from './iso';
import type { YardBox } from './yardRenderer';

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
 * Static Lakeside Pier & Firefly Woodland base rendered ONCE into offscreen staticLayerCanvas!
 */
export function drawLakeStaticShell(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  weather: WeatherType,
  xmasOn: boolean
): void {
  const isSnow = weather === 'snow';
  const grassA = isSnow
    ? tod === 'night'
      ? '#8ba1b5'
      : '#dce9f2'
    : tod === 'night'
      ? '#2d4d3a'
      : tod === 'dusk'
        ? '#587246'
        : '#5f9151';
  const grassB = isSnow
    ? tod === 'night'
      ? '#7f95a9'
      : '#cfe0eb'
    : tod === 'night'
      ? '#264433'
      : tod === 'dusk'
        ? '#4e673e'
        : '#568549';

  const waterA =
    tod === 'night' ? '#17304a' : tod === 'dusk' ? '#425e7d' : '#4a9eb8';
  const waterB =
    tod === 'night' ? '#132840' : tod === 'dusk' ? '#3a5473' : '#4192ad';
  const shoreCol = isSnow ? '#c2d0db' : '#b8a381';

  // 1. 24x24 Terrain: Woodland Shore (tx < 13) + Shimmering Lake (tx >= 13)
  for (let ty = 0; ty < MAP_ROWS; ty++) {
    const shoreCurve = 12.6 + Math.sin(ty * 0.42) * 0.85;
    for (let tx = 0; tx < MAP_COLS; tx++) {
      const alt = (tx + ty) % 2 === 0;
      if (tx >= shoreCurve) {
        drawIsoDiamond(ctx, tx, ty, 1, 1, alt ? waterA : waterB);
      } else if (tx >= shoreCurve - 0.95) {
        drawIsoDiamond(ctx, tx, ty, 1, 1, shoreCol);
      } else {
        drawIsoDiamond(ctx, tx, ty, 1, 1, alt ? grassA : grassB);
        if ((tx * 19 + ty * 23) % 8 === 0) {
          const c = tileToIso(tx + 0.5, ty + 0.5);
          ctx.fillStyle = isSnow ? 'rgba(255,255,255,0.5)' : 'rgba(34, 68, 36, 0.35)';
          ctx.fillRect(Math.round(c.x - 3), Math.round(c.y - 1), 3, 2);
          ctx.fillRect(Math.round(c.x + 2), Math.round(c.y + 1), 2, 2);
        }
      }
    }
  }

  // 2. Winding Woodland Pebble Trail (West Gate -> Pier Entrance & Picnic Clearing)
  const pathTiles: Array<[number, number]> = [
    [3, 8], [4, 8], [5, 8], [6, 9], [7, 9], [8, 10], [9, 10], [10, 10], [11, 11], [12, 11],
    [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [5, 7], [5, 6], [5, 5],
  ];
  for (const [px, py] of pathTiles) {
    const c = tileToIso(px + 0.5, py + 0.5);
    ctx.fillStyle = isSnow ? '#bac8d4' : '#8c7a62';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 19, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isSnow ? '#dbe6ef' : '#c6b394';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - 1.5, 16, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Woodland Red-and-Cream Gingham Double Picnic Blanket (x: 5.0..8.6, y: 14.2..17.6)
  drawIsoDiamond(ctx, 4.9, 14.1, 3.8, 3.6, '#5c312c');
  for (let gx = 0; gx < 6; gx++) {
    for (let gy = 0; gy < 6; gy++) {
      const col = (gx + gy) % 2 === 0 ? '#faf2e1' : gx % 2 === 0 ? '#d96b63' : '#e89990';
      drawIsoDiamond(ctx, 5.0 + gx * 0.6, 14.2 + gy * 0.56, 0.6, 0.56, col);
    }
  }

  // 4. Long Honey-Oak Wooden Pier Extending Over Lake (x: 12.2..20.4, y: 9.6..12.4)
  // Support pilings dipping into water first
  const pilingCoords: Array<[number, number]> = [
    [14.2, 12.4], [16.4, 12.4], [18.6, 12.4], [20.2, 12.4],
    [20.2, 9.8], [16.4, 9.8],
  ];
  for (const [px, py] of pilingCoords) {
    const p = tileToIso(px, py);
    ctx.fillStyle = 'rgba(12, 24, 38, 0.4)';
    ctx.fillRect(Math.round(p.x - 5), Math.round(p.y + 4), 10, 18);
    ctx.fillStyle = '#472c1a';
    ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 8), 10, 22);
    ctx.fillStyle = '#7c4e2e';
    ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 8), 6, 20);
  }

  // Pier wooden side skirt & plank deck
  drawIsoDiamond(ctx, 12.2, 9.5, 8.3, 3.0, '#4d2f1c');
  for (let i = 0; i < 16; i++) {
    const px = 12.3 + i * 0.5;
    const tone = i % 2 === 0 ? (isSnow ? '#cfdbe4' : '#b8824e') : isSnow ? '#c2d1dc' : '#a87241';
    drawIsoDiamond(ctx, px, 9.65, 0.48, 2.7, tone, '#5e3c22');
  }

  // Pier wooden corner bollards
  const bollards: Array<[number, number]> = [
    [13.0, 9.6], [16.2, 9.6], [19.8, 9.6],
    [13.0, 12.3], [16.2, 12.3], [19.8, 12.3],
  ];
  for (const [bx, by] of bollards) {
    const p = tileToIso(bx, by);
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(Math.round(p.x - 4), Math.round(p.y - 18), 8, 18);
    ctx.fillStyle = '#996339';
    ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 17), 6, 16);
    if (isSnow) {
      ctx.fillStyle = '#f4f9fc';
      ctx.fillRect(Math.round(p.x - 4), Math.round(p.y - 20), 8, 4);
    }
    if (xmasOn) {
      ctx.fillStyle = '#e0534f';
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 12), 4, 3);
    }
  }
}

/**
 * Live Lake Reflections, Swaying Shoreline Reeds, Water Shimmer & Rain Ripples!
 */
export function drawLakeWaterAndReedsDynamic(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  weather: WeatherType,
  timeSec: number
): void {
  // 1. Shimmering sky/sunset/moon reflection bars across the open lake
  const reflColor =
    tod === 'night'
      ? 'rgba(255, 244, 198, 0.28)'
      : tod === 'dusk'
        ? 'rgba(255, 192, 124, 0.34)'
        : 'rgba(224, 250, 255, 0.36)';
  ctx.fillStyle = reflColor;
  const shimmerSpots: Array<[number, number, number]> = [
    [16.0, 5.0, 34], [18.5, 6.8, 44], [21.0, 8.2, 28],
    [17.2, 15.2, 42], [20.2, 16.5, 36], [15.8, 19.2, 32],
    [19.6, 20.4, 38], [21.8, 13.0, 30],
  ];
  for (let i = 0; i < shimmerSpots.length; i++) {
    const [tx, ty, len] = shimmerSpots[i];
    const p = tileToIso(tx, ty);
    const shift = Math.sin(timeSec * 1.8 + i * 1.3) * 6;
    ctx.fillRect(Math.round(p.x - len * 0.5 + shift), Math.round(p.y), len, 2.5);
  }

  // Moon reflection disc in lake at night
  if (tod === 'night') {
    const m = tileToIso(19.5, 5.5);
    ctx.fillStyle = 'rgba(255, 245, 198, 0.22)';
    ctx.beginPath();
    ctx.ellipse(m.x, m.y, 26 + Math.sin(timeSec * 2) * 3, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Raindrop concentric ripples across lake surface
  if (weather === 'rain') {
    for (let i = 0; i < 10; i++) {
      const prog = (timeSec * 1.2 + i * 0.29) % 1;
      const rx = 14.5 + ((i * 3.7) % 8.2);
      const ry = 3.0 + ((i * 5.3) % 18.5);
      const p = tileToIso(rx, ry);
      ctx.strokeStyle = `rgba(220, 244, 255, ${(1 - prog) * 0.52})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 3 + prog * 16, 1.5 + prog * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 3. Swaying Shoreline Reeds & Cattails
  const reedSpots: Array<[number, number]> = [
    [12.4, 4.2], [12.8, 5.8], [12.6, 7.6], [12.9, 13.8],
    [12.4, 15.6], [12.7, 17.8], [12.2, 20.2], [13.2, 21.8],
  ];
  for (let i = 0; i < reedSpots.length; i++) {
    const [rx, ry] = reedSpots[i];
    const p = tileToIso(rx, ry);
    const sway = Math.sin(timeSec * 2.2 + i * 1.1) * 3.5;
    for (let s = -1; s <= 1; s++) {
      const bx = Math.round(p.x + s * 6);
      const by = Math.round(p.y + Math.abs(s) * 2);
      ctx.strokeStyle = tod === 'night' ? '#3d6347' : '#588a4f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + sway * 0.5, by - 14, bx + sway + s * 2, by - 26 - (s === 0 ? 5 : 0));
      ctx.stroke();
      if (s === 0) {
        // Brown cattail tip
        ctx.fillStyle = '#6e4228';
        ctx.fillRect(Math.round(bx + sway - 2), Math.round(by - 30), 4, 8);
      }
    }
  }
}

/**
 * Warm Glowing Fireflies floating across the woodland & shoreline at Dusk & Night!
 */
export function drawFirefliesOverlay(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  timeSec: number
): void {
  if (tod === 'day') return;
  const intensity = tod === 'night' ? 1.0 : 0.65;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const baseTx = 2.0 + ((i * 5.3) % 17.5);
    const baseTy = 2.5 + ((i * 7.1) % 19.5);
    const base = tileToIso(baseTx, baseTy);
    const fx = base.x + Math.sin(timeSec * (0.7 + (i % 4) * 0.22) + i * 2.1) * 24;
    const fy = base.y - 26 + Math.cos(timeSec * (0.9 + (i % 3) * 0.25) + i * 1.7) * 16;
    const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * (2.2 + (i % 5) * 0.5) + i), 2);
    const a = blink * intensity;

    const grad = ctx.createRadialGradient(fx, fy, 1, fx, fy, 12);
    grad.addColorStop(0, `rgba(246, 255, 168, ${0.85 * a})`);
    grad.addColorStop(0.5, `rgba(218, 245, 110, ${0.32 * a})`);
    grad.addColorStop(1, 'rgba(200, 240, 90, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fx, fy, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 224, ${a})`;
    ctx.fillRect(Math.round(fx - 1.5), Math.round(fy - 1.5), 3, 3);
  }
  ctx.restore();
}

export function drawLakeArchGate(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  label: string,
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
    ctx.ellipse(cx, cy + 2, 46, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 32, cy - 82, 10, 82);
  ctx.fillRect(cx + 22, cy - 82, 10, 82);
  ctx.fillRect(cx - 38, cy - 92, 76, 15);

  ctx.fillStyle = '#996339';
  ctx.fillRect(cx - 30, cy - 80, 6, 78);
  ctx.fillRect(cx + 24, cy - 80, 6, 78);
  ctx.fillStyle = '#b87d48';
  ctx.fillRect(cx - 36, cy - 90, 72, 11);

  ctx.fillStyle = '#4e8c52';
  ctx.fillRect(cx - 32, cy - 78, 14, 12);
  ctx.fillRect(cx + 18, cy - 78, 14, 12);
  if (isSnow) {
    ctx.fillStyle = '#f5fafd';
    ctx.fillRect(cx - 38, cy - 96, 76, 6);
  }

  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 32, cy - 75, 64, 18);
  ctx.fillStyle = '#f5e7ca';
  ctx.fillRect(cx - 30, cy - 73, 60, 14);
  ctx.fillStyle = '#4a2c18';
  ctx.font = 'bold 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy - 63);

  return { x: cx - 38, y: cy - 96, w: 76, h: 98, footY: cy };
}

export function drawOldTreeHollow(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number,
  isSnow: boolean
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(26, 18, 10, 0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 42, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 228, 136, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 48, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Wide ancient oak trunk + roots
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 20, cy - 58, 40, 58);
  ctx.fillStyle = '#754b2c';
  ctx.fillRect(cx - 17, cy - 56, 34, 54);
  ctx.fillStyle = '#8c5b37';
  ctx.fillRect(cx - 14, cy - 54, 10, 50);

  // Glowing tree hollow storing drift-bottle letters!
  const glow = 0.65 + 0.35 * Math.sin(timeSec * 3.2);
  ctx.fillStyle = '#26160c';
  ctx.beginPath();
  ctx.ellipse(cx + 1, cy - 26, 9, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 228, 146, ${0.55 * glow})`;
  ctx.beginPath();
  ctx.ellipse(cx + 1, cy - 25, 6, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tiny rolled bottle parchment visible inside hollow
  ctx.fillStyle = '#fff5dc';
  ctx.fillRect(cx - 2, cy - 27, 6, 5);

  // Grand leafy canopy
  const puffs = [
    { x: -24, y: -74, rx: 30, ry: 22, c: '#3a6b42' },
    { x: 24, y: -72, rx: 30, ry: 22, c: '#3f7346' },
    { x: 0, y: -92, rx: 38, ry: 26, c: '#4d8753' },
    { x: 0, y: -108, rx: 26, ry: 18, c: '#639e66' },
  ];
  for (const pf of puffs) {
    ctx.fillStyle = '#253f29';
    ctx.beginPath();
    ctx.ellipse(cx + pf.x, cy + pf.y, pf.rx + 2, pf.ry + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pf.c;
    ctx.beginPath();
    ctx.ellipse(cx + pf.x, cy + pf.y, pf.rx, pf.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isSnow) {
      ctx.fillStyle = '#edf7fc';
      ctx.beginPath();
      ctx.ellipse(cx + pf.x, cy + pf.y - pf.ry * 0.45, pf.rx * 0.8, pf.ry * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { x: cx - 54, y: cy - 128, w: 108, h: 132, footY: cy };
}

export function drawPicnicBasket(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 228, 136, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 30, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Wicker basket body + arched handle
  ctx.strokeStyle = '#5c3820';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy - 14, 11, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx - 15, cy - 16, 30, 18);
  ctx.fillStyle = '#c88c4b';
  ctx.fillRect(cx - 13, cy - 14, 26, 14);
  ctx.fillStyle = '#d95854'; // gingham napkin peeking out
  ctx.fillRect(cx - 12, cy - 14, 24, 4);
  return { x: cx - 18, y: cy - 26, w: 36, h: 30, footY: cy - 4 };
}

export function drawFishingSpotPost(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): YardBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const bob = Math.sin(timeSec * 3.6 + cx) * 2.5;

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 232, 140, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 24, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Wooden rod rest + bamboo fishing rod angled over the shimmering lake!
  ctx.fillStyle = '#5c3820';
  ctx.fillRect(cx - 3, cy - 20, 6, 20);
  ctx.strokeStyle = '#a87241';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.lineTo(cx + 32, cy - 38);
  ctx.stroke();

  // Fishing line dipping to bobbing red/white float in water
  const floatX = cx + 44;
  const floatY = cy + 6 + bob;
  ctx.strokeStyle = 'rgba(240, 248, 255, 0.72)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx + 32, cy - 38);
  ctx.lineTo(floatX, floatY);
  ctx.stroke();

  // Red & white fishing bobber + gentle water ring
  ctx.fillStyle = '#e04f48';
  ctx.fillRect(Math.round(floatX - 2.5), Math.round(floatY - 4), 5, 4);
  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(Math.round(floatX - 2.5), Math.round(floatY), 5, 3);
  ctx.strokeStyle = 'rgba(230, 248, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(floatX, floatY + 2, 8 + Math.abs(bob), 3.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  return { x: cx - 12, y: cy - 40, w: 60, h: 52, footY: cy };
}
