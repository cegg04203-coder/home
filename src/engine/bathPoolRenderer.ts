import { POOL_4F_RECT } from '../data/villaMaps';
import type { TimeOfDay, Vec2, WeatherType } from '../types';
import { tileToIso } from './iso';

interface BoxOut {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

/**
 * Draw the 4F cantilevered balcony mini-pool extending out over the open sky,
 * with deep sky/cloud/treetop abyss below, 3D structural underside, underwater blue-warm LEDs,
 * water ripples, and snow-weather warm steam mist.
 */
export function drawPoolDynamic(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  weather: WeatherType,
  timeSec: number
): void {
  const { x, y, w, h } = POOL_4F_RECT;
  const p1 = tileToIso(x, y); // top (north)
  const p2 = tileToIso(x + w, y); // right (east)
  const p3 = tileToIso(x + w, y + h); // bottom (south)
  const p4 = tileToIso(x, y + h); // left (west)

  // === 0. Open-air high-altitude sky & distant treetop abyss beneath the cantilevered pool ===
  const voidTL = tileToIso(14.4, 5.2);
  const voidTR = tileToIso(24.0, 5.2);
  const voidBR = tileToIso(24.0, 24.0);
  const voidBL = tileToIso(14.4, 24.0);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(voidTL.x, voidTL.y - 12);
  ctx.lineTo(voidTR.x + 28, voidTR.y - 12);
  ctx.lineTo(voidBR.x + 28, voidBR.y + 42);
  ctx.lineTo(voidBL.x - 16, voidBL.y + 42);
  ctx.closePath();
  ctx.clip();

  const minSkyY = voidTL.y - 16;
  const maxSkyY = voidBR.y + 46;
  const skyGrad = ctx.createLinearGradient(0, minSkyY, 0, maxSkyY);
  if (tod === 'day') {
    if (weather === 'rain') {
      skyGrad.addColorStop(0, '#7c94a8');
      skyGrad.addColorStop(0.55, '#9eb3c4');
      skyGrad.addColorStop(1, '#bccbd4');
    } else if (weather === 'snow') {
      skyGrad.addColorStop(0, '#96b4cc');
      skyGrad.addColorStop(0.55, '#c4dae8');
      skyGrad.addColorStop(1, '#e4eff5');
    } else {
      skyGrad.addColorStop(0, '#5ba8dc');
      skyGrad.addColorStop(0.52, '#99d5f5');
      skyGrad.addColorStop(1, '#d8f1fa');
    }
  } else if (tod === 'dusk') {
    skyGrad.addColorStop(0, '#443566');
    skyGrad.addColorStop(0.36, '#a95c78');
    skyGrad.addColorStop(0.68, '#eb9268');
    skyGrad.addColorStop(1, '#f7cc8c');
  } else {
    skyGrad.addColorStop(0, '#0b142c');
    skyGrad.addColorStop(0.55, '#142447');
    skyGrad.addColorStop(1, '#1d3254');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(voidBL.x - 40, minSkyY, voidTR.x - voidBL.x + 120, maxSkyY - minSkyY);

  // Drifting clouds far below the cantilevered pool
  const cloudDrift = (timeSec * 8) % 340;
  const cloudColor =
    tod === 'night'
      ? 'rgba(130, 165, 220, 0.14)'
      : tod === 'dusk'
        ? 'rgba(255, 205, 168, 0.44)'
        : 'rgba(255, 255, 255, 0.56)';
  ctx.fillStyle = cloudColor;
  for (let c = 0; c < 6; c++) {
    const cx = voidBL.x + ((c * 78 + cloudDrift) % 360) - 30;
    const cy = minSkyY + 60 + c * 48;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46 + (c % 3) * 14, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 22, cy - 6, 30, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Night stars visible in the sky void below
  if (tod === 'night') {
    for (let s = 0; s < 22; s++) {
      const sx = voidBL.x + ((s * 61 + 23) % 340);
      const sy = minSkyY + 28 + ((s * 43) % 270);
      const tw = 0.35 + 0.65 * Math.sin(timeSec * 2.2 + s);
      ctx.fillStyle = `rgba(255, 248, 214, ${tw * 0.78})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
    }
  }

  // Distant low-altitude treetop canopies peeking up from far below for dramatic height perception!
  const treeBaseY = maxSkyY - 22;
  const treeColorFar =
    tod === 'night' ? '#12242d' : tod === 'dusk' ? '#473a48' : weather === 'snow' ? '#c8dce6' : '#588263';
  const treeColorNear =
    tod === 'night' ? '#172e36' : tod === 'dusk' ? '#3a303d' : weather === 'snow' ? '#d8e9f2' : '#466f53';
  ctx.fillStyle = treeColorFar;
  for (let t = 0; t < 10; t++) {
    const tx = voidBL.x - 10 + t * 44;
    const tr = 28 + (t % 3) * 10;
    ctx.beginPath();
    ctx.arc(tx, treeBaseY - (t % 2) * 14, tr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = treeColorNear;
  for (let t = 0; t < 9; t++) {
    const tx = voidBL.x + 12 + t * 46;
    const tr = 24 + ((t + 1) % 3) * 8;
    ctx.beginPath();
    ctx.arc(tx, treeBaseY + 10 - (t % 2) * 8, tr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // === 1. Cantilevered 3D concrete & dark-slate structural basin underside + diagonal support beams ===
  const rim = 0.32;
  const r1 = tileToIso(x - rim, y - rim);
  const r2 = tileToIso(x + w + rim, y - rim);
  const r3 = tileToIso(x + w + rim, y + h + rim);
  const r4 = tileToIso(x - rim, y + h + rim);
  const slabDepth = 42;

  ctx.save();
  // Two diagonal structural steel cantilever support struts anchoring back to the building wall
  ctx.strokeStyle = tod === 'night' ? '#1e2633' : '#353e4a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(r4.x + 12, r4.y + slabDepth - 4);
  ctx.lineTo(r4.x - 36, r4.y + slabDepth + 44);
  ctx.moveTo(r3.x - 24, r3.y + slabDepth - 2);
  ctx.lineTo(r3.x - 74, r3.y + slabDepth + 42);
  ctx.stroke();

  // Outer SW vertical concrete fascia slab (r4 -> r3)
  ctx.fillStyle = tod === 'night' ? '#2c3340' : tod === 'dusk' ? '#6c5c63' : '#7b8491';
  ctx.beginPath();
  ctx.moveTo(r4.x, r4.y);
  ctx.lineTo(r3.x, r3.y);
  ctx.lineTo(r3.x, r3.y + slabDepth);
  ctx.lineTo(r4.x, r4.y + slabDepth);
  ctx.closePath();
  ctx.fill();

  // Outer SE vertical concrete fascia slab (r3 -> r2)
  ctx.fillStyle = tod === 'night' ? '#1f2530' : tod === 'dusk' ? '#52444d' : '#5f6875';
  ctx.beginPath();
  ctx.moveTo(r3.x, r3.y);
  ctx.lineTo(r2.x, r2.y);
  ctx.lineTo(r2.x, r2.y + slabDepth);
  ctx.lineTo(r3.x, r3.y + slabDepth);
  ctx.closePath();
  ctx.fill();

  // Architectural shadow & recessed underside bevel strip
  ctx.strokeStyle = 'rgba(15, 20, 28, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r4.x, r4.y + slabDepth);
  ctx.lineTo(r3.x, r3.y + slabDepth);
  ctx.lineTo(r2.x, r2.y + slabDepth);
  ctx.stroke();

  // Night warm/cyan under-cantilever LED accent strip along the outer bottom lip
  if (tod === 'night' || tod === 'dusk') {
    ctx.strokeStyle = tod === 'night' ? 'rgba(98, 224, 255, 0.65)' : 'rgba(255, 214, 148, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(r4.x + 2, r4.y + slabDepth - 4);
    ctx.lineTo(r3.x, r3.y + slabDepth - 4);
    ctx.lineTo(r2.x - 2, r2.y + slabDepth - 4);
    ctx.stroke();
  }

  // Sleek light-stone / slate coping rim
  const stoneColor =
    tod === 'night' ? '#7a8494' : tod === 'dusk' ? '#dfd0c4' : '#e6eaef';
  const stoneStroke =
    tod === 'night' ? '#3d4554' : tod === 'dusk' ? '#8c7268' : '#9aa4b2';
  ctx.fillStyle = stoneColor;
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r1.x, r1.y);
  ctx.lineTo(r2.x, r2.y);
  ctx.lineTo(r3.x, r3.y);
  ctx.lineTo(r4.x, r4.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rear NE frameless tempered glass infinity wall (p1 -> p2, sits behind swimmers)
  const glassH = 26;
  ctx.fillStyle = tod === 'night' ? 'rgba(150, 225, 255, 0.22)' : 'rgba(215, 245, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(r1.x, r1.y - glassH);
  ctx.lineTo(r2.x, r2.y - glassH);
  ctx.lineTo(r2.x, r2.y);
  ctx.lineTo(r1.x, r1.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(235, 250, 255, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r1.x, r1.y - glassH);
  ctx.lineTo(r2.x, r2.y - glassH);
  ctx.stroke();

  // 2. Clipped water basin interior
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.lineTo(p4.x, p4.y);
  ctx.closePath();
  ctx.clip();

  // Water base gradient synced to Time of Day
  const waterGrad = ctx.createLinearGradient(p1.x, p1.y, p3.x, p3.y);
  if (tod === 'day') {
    waterGrad.addColorStop(0, '#44d0d9');
    waterGrad.addColorStop(0.5, '#2bb6cc');
    waterGrad.addColorStop(1, '#1d96b5');
  } else if (tod === 'dusk') {
    waterGrad.addColorStop(0, '#f29e7e');
    waterGrad.addColorStop(0.38, '#a06e9a');
    waterGrad.addColorStop(1, '#2b5e80');
  } else {
    waterGrad.addColorStop(0, '#12385c');
    waterGrad.addColorStop(0.55, '#105173');
    waterGrad.addColorStop(1, '#0b2c4a');
  }
  ctx.fillStyle = waterGrad;
  ctx.fillRect(p4.x - 10, p1.y - 10, p2.x - p4.x + 20, p3.y - p1.y + 20);

  // Inner mosaic recessed wall lip along NW & NE sides for 2.5D depth
  const depth = 16;
  ctx.fillStyle = tod === 'night' ? '#1c5478' : tod === 'dusk' ? '#705875' : '#82dfe3';
  ctx.beginPath();
  ctx.moveTo(p4.x, p4.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p1.x, p1.y + depth);
  ctx.lineTo(p4.x, p4.y + depth);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = tod === 'night' ? '#246b94' : tod === 'dusk' ? '#a66e76' : '#a8ecef';
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p2.x, p2.y + depth);
  ctx.lineTo(p1.x, p1.y + depth);
  ctx.closePath();
  ctx.fill();

  // Underwater pool steps near ladder (west corner)
  for (let s = 0; s < 3; s++) {
    const sx = x + 0.15 + s * 0.35;
    const sy = y + 3.4;
    const sp = tileToIso(sx, sy);
    ctx.strokeStyle =
      tod === 'night' ? 'rgba(130, 224, 240, 0.42)' : 'rgba(225, 252, 255, 0.58)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sp.x - 14, sp.y - 7);
    ctx.lineTo(sp.x + 14, sp.y + 7);
    ctx.stroke();
  }

  // Animated underwater caustics grid lines
  const causticAlpha = tod === 'day' ? 0.24 : tod === 'dusk' ? 0.17 : 0.14;
  ctx.strokeStyle =
    tod === 'dusk'
      ? `rgba(255, 214, 178, ${causticAlpha})`
      : `rgba(210, 252, 255, ${causticAlpha})`;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) {
    const gx = x + 0.5 + ((i * 0.8 + Math.sin(timeSec * 0.8 + i) * 0.18) % Math.max(1, w - 0.6));
    const gy = y + 0.6 + ((i * 0.88 + Math.cos(timeSec * 0.7 + i * 1.4) * 0.16) % Math.max(1, h - 0.8));
    const gp = tileToIso(gx, gy);
    const rx = 18 + Math.sin(timeSec * 2.1 + i * 1.3) * 5;
    const ry = rx * 0.44;
    ctx.beginPath();
    ctx.ellipse(gp.x, gp.y + 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shimmering surface ripples
  ctx.strokeStyle =
    tod === 'dusk'
      ? 'rgba(255, 198, 146, 0.42)'
      : tod === 'night'
        ? 'rgba(155, 224, 255, 0.34)'
        : 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const phase = (timeSec * 1.15 + i * 1.7) % 5;
    const rx = 8 + phase * 5.5;
    const ry = rx * 0.42;
    const alpha = Math.max(0, 1 - phase / 5) * 0.55;
    const wx = x + 1.1 + ((i * 1.65) % Math.max(1, w - 2.0));
    const wy = y + 1.1 + ((i * 2.05) % Math.max(1, h - 2.0));
    const wp = tileToIso(wx, wy);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(wp.x, wp.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Dusk orange-pink sunset sky reflection ribbons
  if (tod === 'dusk') {
    for (let i = 0; i < 5; i++) {
      const rp = tileToIso(x + 1.2 + i * 1.0, y + 1.5 + (i % 3) * 1.8);
      const sw = 26 + Math.sin(timeSec * 1.8 + i) * 9;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 178, 126, 0.28)' : 'rgba(255, 148, 174, 0.22)';
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, sw, 6, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Night underwater blue-warm LED strip lighting + starry reflections!
  if (tod === 'night') {
    // Glowing cyan-blue & warm-gold perimeter LED strip along the recessed underwater wall
    ctx.strokeStyle = 'rgba(84, 226, 255, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p4.x + 2, p4.y + 12);
    ctx.lineTo(p1.x, p1.y + 12);
    ctx.lineTo(p2.x - 2, p2.y + 12);
    ctx.stroke();

    const lampTiles = [
      { tx: x + 1.8, ty: y + 2.2 },
      { tx: x + 4.6, ty: y + 5.6 },
    ];
    for (const lp of lampTiles) {
      const iso = tileToIso(lp.tx, lp.ty);
      const pulse = 0.88 + 0.12 * Math.sin(timeSec * 2.6 + lp.tx);
      const grad = ctx.createRadialGradient(iso.x, iso.y, 4, iso.x, iso.y, 78 * pulse);
      grad.addColorStop(0, 'rgba(255, 226, 158, 0.56)');
      grad.addColorStop(0.45, 'rgba(72, 222, 240, 0.34)');
      grad.addColorStop(1, 'rgba(32, 130, 180, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(iso.x, iso.y, 78 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 12; i++) {
      const stx = x + 0.8 + ((i * 1.53) % Math.max(1, w - 1.4));
      const sty = y + 0.8 + ((i * 1.91) % Math.max(1, h - 1.4));
      const sp = tileToIso(stx, sty);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * 1.9 + i * 1.7));
      ctx.fillStyle = `rgba(255, 248, 214, ${tw * 0.72})`;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    }
  }

  // Day sun glint sparkles
  if (tod === 'day' && weather === 'clear') {
    for (let i = 0; i < 9; i++) {
      const sx = x + 0.9 + ((i * 1.73) % Math.max(1, w - 1.8));
      const sy = y + 0.9 + ((i * 1.97) % Math.max(1, h - 1.8));
      const sp = tileToIso(sx, sy);
      const tw = Math.max(0, Math.sin(timeSec * 2.8 + i * 2.3));
      if (tw > 0.55) {
        ctx.fillStyle = `rgba(255, 255, 245, ${(tw - 0.55) * 2.1})`;
        ctx.fillRect(Math.round(sp.x - 1), Math.round(sp.y - 1), 3, 3);
      }
    }
  }

  // Rain ripples inside pool
  if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(220, 244, 255, 0.58)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) {
      const t = (timeSec * 2.4 + i * 0.43) % 1;
      const rx = x + 0.7 + ((i * 1.51 + Math.floor(timeSec + i) * 0.7) % Math.max(1, w - 1.4));
      const ry = y + 0.7 + ((i * 1.87 + Math.floor(timeSec + i) * 0.9) % Math.max(1, h - 1.4));
      const rp = tileToIso(rx, ry);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, 3 + t * 12, (3 + t * 12) * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Cozy floating yellow rubber ducky bobbing gently in the north-east corner
  const duckIso = tileToIso(x + w - 1.4, y + 1.6);
  const duckBob = Math.sin(timeSec * 2.6) * 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(duckIso.x, duckIso.y + 4, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f6cc44';
  ctx.beginPath();
  ctx.ellipse(duckIso.x, duckIso.y + duckBob, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(duckIso.x + 4, duckIso.y - 5 + duckBob, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eb7c34';
  ctx.fillRect(Math.round(duckIso.x + 7), Math.round(duckIso.y - 6 + duckBob), 4, 2);
  ctx.fillStyle = '#2d241b';
  ctx.fillRect(Math.round(duckIso.x + 5), Math.round(duckIso.y - 7 + duckBob), 2, 2);

  // Subtle tile inner border line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.lineTo(p4.x, p4.y);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();

  // Winter / Snow onsen warm steam mist rising smoothly over the heated cantilevered pool!
  if (weather === 'snow') {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const cycle = (timeSec * 0.42 + i * 0.55) % 1;
      const sx = x + 1.0 + ((i * 1.25) % Math.max(1, w - 2.0));
      const sy = y + 1.2 + ((i * 1.65) % Math.max(1, h - 2.4));
      const sp = tileToIso(sx, sy);
      const lift = cycle * 36;
      const alpha = Math.sin(cycle * Math.PI) * 0.36;
      ctx.fillStyle = `rgba(250, 254, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sp.x + Math.sin(timeSec * 1.1 + i) * 10, sp.y - lift, 26 + cycle * 15, 12 + cycle * 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draw the front-side frameless transparent tempered glass infinity walls (SE & SW)
 * of the 4F cantilevered pool, Y-sorted in front of swimmers.
 */
export function drawCantileverPoolFrontGlass(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  timeSec: number
): void {
  const { x, y, w, h } = POOL_4F_RECT;
  const rim = 0.32;
  const r2 = tileToIso(x + w + rim, y - rim);
  const r3 = tileToIso(x + w + rim, y + h + rim);
  const r4 = tileToIso(x - rim, y + h + rim);
  const glassH = 26;

  ctx.save();
  const glassTint =
    tod === 'night'
      ? 'rgba(135, 224, 255, 0.22)'
      : tod === 'dusk'
        ? 'rgba(255, 228, 214, 0.24)'
        : 'rgba(205, 245, 255, 0.28)';

  const drawGlassEdge = (a: Vec2, b: Vec2) => {
    ctx.fillStyle = glassTint;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - glassH);
    ctx.lineTo(b.x, b.y - glassH);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(a.x, a.y);
    ctx.closePath();
    ctx.fill();

    // Diagonal specular glass sheen streaks
    const shimmer = 0.22 + 0.1 * Math.sin(timeSec * 1.8);
    ctx.strokeStyle = `rgba(255, 255, 255, ${shimmer})`;
    ctx.lineWidth = 4;
    for (let s = 1; s <= 3; s++) {
      const t = s / 4;
      const sx = a.x + (b.x - a.x) * t;
      const sy = a.y + (b.y - a.y) * t;
      ctx.beginPath();
      ctx.moveTo(sx - 6, sy - glassH + 3);
      ctx.lineTo(sx + 6, sy - 3);
      ctx.stroke();
    }

    // Polished top glass edge highlight
    ctx.strokeStyle = 'rgba(240, 252, 255, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - glassH);
    ctx.lineTo(b.x, b.y - glassH);
    ctx.stroke();

    // Brushed stainless steel base spigots
    ctx.fillStyle = '#94a3b8';
    for (const t of [0.15, 0.5, 0.85]) {
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      ctx.fillRect(Math.round(px - 2.5), Math.round(py - 5), 5, 6);
    }
  };

  drawGlassEdge(r4, r3);
  drawGlassEdge(r3, r2);

  // Corner chrome glass clamp brackets
  ctx.fillStyle = '#cbd5e1';
  for (const pt of [r2, r3, r4]) {
    ctx.fillRect(Math.round(pt.x - 2), Math.round(pt.y - glassH), 4, glassH);
  }
  ctx.restore();
}

/**
 * Cute coral & cream striped inflatable swim ring + animated ripples around a wading/swimming player.
 */
export function drawSwimRing(ctx: CanvasRenderingContext2D, iso: Vec2, timeSec: number): void {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y - 14);
  const bob = Math.sin(timeSec * 3.8) * 1.2;

  ctx.save();
  // Animated expanding water ripples
  for (let i = 0; i < 2; i++) {
    const t = (timeSec * 0.9 + i * 0.5) % 1;
    const rx = 20 + t * 18;
    const ry = rx * 0.44;
    ctx.strokeStyle = `rgba(235, 252, 255, ${(1 - t) * 0.55})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Swim ring tube back half/rim
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#ff9482';
  ctx.beginPath();
  ctx.ellipse(cx, cy + bob, 18, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Cream stripes on swim ring
  ctx.strokeStyle = '#fff5e6';
  ctx.lineWidth = 8.2;
  ctx.setLineDash([8, 12]);
  ctx.lineDashOffset = -timeSec * 6;
  ctx.beginPath();
  ctx.ellipse(cx, cy + bob, 18, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp warm outline highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 2.5 + bob, 17, 7.5, 0, Math.PI * 0.1, Math.PI * 0.9);
  ctx.stroke();
  ctx.restore();
}

export function drawHinokiTub(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // Soft contact shadow
  ctx.fillStyle = 'rgba(42, 26, 14, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, 62, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 68, 32, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer cedar wood tub back wall (raised isometric oval/box)
  ctx.fillStyle = '#5c3c22';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 16, 56, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c4905c';
  ctx.fillRect(cx - 56, cy - 16, 112, 24);
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 56, 24, 0, 0, Math.PI);
  ctx.fill();

  // Horizontal brushed brass barrel hoops
  ctx.strokeStyle = '#d4aa60';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, 56, 23, 0, 0, Math.PI);
  ctx.stroke();

  // Inner cedar top rim
  ctx.fillStyle = '#dfaf78';
  ctx.strokeStyle = '#6f4828';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 16, 56, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm turquoise mineral bathwater surface
  const waterGrad = ctx.createRadialGradient(cx, cy - 15, 6, cx, cy - 15, 48);
  waterGrad.addColorStop(0, '#c6f4ef');
  waterGrad.addColorStop(0.55, '#8adbd8');
  waterGrad.addColorStop(1, '#61b8be');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 15, 48, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle floating water ripples & yuzu citrus fruits
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1.2;
  const r1 = 10 + ((timeSec * 8) % 22);
  ctx.beginPath();
  ctx.ellipse(cx - 12, cy - 14, r1, r1 * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Floating yuzu citrus
  ctx.fillStyle = '#f5ca48';
  ctx.beginPath();
  ctx.arc(cx - 28, cy - 16 + Math.sin(timeSec * 2.4) * 1.1, 4.2, 0, Math.PI * 2);
  ctx.arc(cx + 26, cy - 12 + Math.cos(timeSec * 2.1) * 1.1, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Brushed-brass gooseneck faucet on back-right edge
  ctx.strokeStyle = '#d4a652';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx + 38, cy - 30);
  ctx.lineTo(cx + 38, cy - 48);
  ctx.quadraticCurveTo(cx + 38, cy - 55, cx + 29, cy - 55);
  ctx.lineTo(cx + 26, cy - 48);
  ctx.stroke();

  // Wooden bath caddy tray resting across center-back
  ctx.fillStyle = '#b9824f';
  ctx.strokeStyle = '#5c3c22';
  ctx.lineWidth = 1.2;
  ctx.fillRect(cx - 14, cy - 26, 28, 7);
  ctx.strokeRect(cx - 14, cy - 26, 28, 7);
  // Tiny ceramic cup on tray
  ctx.fillStyle = '#faf5ea';
  ctx.fillRect(cx - 4, cy - 31, 6, 5);

  return { x: cx - 58, y: cy - 58, w: 116, h: 90, footY: cy };
}

/**
 * Foreground cedar wall & frothy bath foam drawn IN FRONT of players soaking in the tub!
 */
export function drawHinokiTubFrontRim(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  timeSec: number,
  occupied: boolean
): void {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.save();
  // Front cedar slat rim band
  ctx.fillStyle = '#b8834f';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 16, 56, 26, 0, 0.08, Math.PI - 0.08);
  ctx.lineTo(cx - 56, cy + 8);
  ctx.ellipse(cx, cy + 8, 56, 24, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();

  // Vertical cedar slat seams
  ctx.strokeStyle = 'rgba(84, 52, 26, 0.35)';
  ctx.lineWidth = 1.2;
  for (let i = -4; i <= 4; i++) {
    const sx = cx + i * 11;
    ctx.beginPath();
    ctx.moveTo(sx, cy - 2);
    ctx.lineTo(sx, cy + 26 - Math.abs(i) * 2.2);
    ctx.stroke();
  }

  // Front top brass hoop
  ctx.strokeStyle = '#e0b768';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 55, 22, 0, 0.08, Math.PI - 0.08);
  ctx.stroke();

  // Rim highlight
  ctx.strokeStyle = '#e4bc8a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 14, 53, 24, 0, 0.12, Math.PI - 0.12);
  ctx.stroke();

  // Frothy white bath foam puffs when someone is soaking!
  if (occupied) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    for (let i = 0; i < 8; i++) {
      const fx = cx - 34 + i * 10 + Math.sin(timeSec * 2 + i) * 1.4;
      const fy = cy - 12 + Math.cos(timeSec * 1.7 + i * 1.3) * 1.6;
      const r = 4.8 + (i % 3) * 1.8;
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawBathShower(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  showerOn: boolean,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // Wooden duckboard mat
  ctx.fillStyle = '#a47041';
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 20);
  ctx.lineTo(cx + 30, cy - 5);
  ctx.lineTo(cx, cy + 10);
  ctx.lineTo(cx - 30, cy - 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass shower pipe column
  ctx.fillStyle = '#d4a652';
  ctx.strokeStyle = '#73501c';
  ctx.lineWidth = 1.2;
  ctx.fillRect(cx - 22, cy - 88, 5, 76);
  ctx.strokeRect(cx - 22, cy - 88, 5, 76);
  // Curved overhead arm + wide rainfall showerhead
  ctx.fillRect(cx - 22, cy - 90, 26, 4);
  ctx.fillStyle = '#e6c373';
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy - 85, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Frosted glass divider panel
  ctx.fillStyle = 'rgba(220, 242, 248, 0.42)';
  ctx.strokeStyle = 'rgba(130, 152, 162, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 22, cy - 8);
  ctx.lineTo(cx + 22, cy - 92);
  ctx.lineTo(cx - 6, cy - 106);
  ctx.lineTo(cx - 6, cy - 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 34, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Animated falling warm shower water streaks when turned on!
  if (showerOn) {
    ctx.strokeStyle = 'rgba(214, 244, 255, 0.72)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 9; i++) {
      const dropY = ((timeSec * 120 + i * 17) % 72);
      const dx = cx - 4 + (i % 5) * 4.2 + Math.sin(timeSec * 6 + i) * 0.8;
      ctx.beginPath();
      ctx.moveTo(dx, cy - 82 + dropY);
      ctx.lineTo(dx - 1, cy - 72 + dropY);
      ctx.stroke();
    }
    // Gentle rising warm mist puff at floor
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, cy - 6, 20 + Math.sin(timeSec * 2) * 3, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return { x: cx - 32, y: cy - 108, w: 62, h: 120, footY: cy };
}

export function drawBathVanity(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // Warm backlit arched mirror glow
  const glow = 0.28 + 0.08 * Math.sin(timeSec * 2.4);
  const grad = ctx.createRadialGradient(cx, cy - 74, 8, cx, cy - 74, 42);
  grad.addColorStop(0, `rgba(255, 236, 182, ${glow})`);
  grad.addColorStop(1, 'rgba(255, 210, 130, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 74, 42, 0, Math.PI * 2);
  ctx.fill();

  // Arched mirror cabinet frame
  ctx.fillStyle = '#5c3c22';
  ctx.beginPath();
  ctx.roundRect(cx - 18, cy - 98, 36, 46, [18, 18, 3, 3]);
  ctx.fill();
  ctx.fillStyle = '#cde6ec';
  ctx.beginPath();
  ctx.roundRect(cx - 14, cy - 94, 28, 38, [14, 14, 2, 2]);
  ctx.fill();
  // Diagonal glass reflection stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy - 90);
  ctx.lineTo(cx - 3, cy - 90);
  ctx.lineTo(cx - 12, cy - 64);
  ctx.lineTo(cx - 14, cy - 68);
  ctx.closePath();
  ctx.fill();

  // Vanity wooden cabinet base
  ctx.fillStyle = '#4a2e1a';
  ctx.fillRect(cx - 24, cy - 42, 48, 40);
  ctx.fillStyle = '#b9824f';
  ctx.fillRect(cx - 22, cy - 40, 44, 34);
  // Slatted cabinet doors
  ctx.strokeStyle = '#754b27';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 38);
  ctx.lineTo(cx, cy - 8);
  ctx.stroke();
  ctx.fillStyle = '#e0b768';
  ctx.fillRect(cx - 5, cy - 26, 2, 5);
  ctx.fillRect(cx + 3, cy - 26, 2, 5);

  // Cream marble countertop & white ceramic vessel sink
  ctx.fillStyle = '#f4eee2';
  ctx.strokeStyle = '#9b8e7b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 41, 26, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 44, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Soap bottle & tiny plant sprig
  ctx.fillStyle = '#7ca892';
  ctx.fillRect(cx + 12, cy - 52, 5, 9);
  ctx.fillStyle = '#d4a652';
  ctx.fillRect(cx - 2, cy - 53, 4, 8);

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 30, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  return { x: cx - 26, y: cy - 100, w: 52, h: 104, footY: cy };
}

export function drawBathrobeRack(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(42, 24, 12, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 27, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cedar wooden rack frame (A-frame legs + top rail)
  ctx.strokeStyle = '#6f4828';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy - 2);
  ctx.lineTo(cx - 12, cy - 68);
  ctx.moveTo(cx + 16, cy - 2);
  ctx.lineTo(cx + 12, cy - 68);
  ctx.moveTo(cx - 16, cy - 68);
  ctx.lineTo(cx + 16, cy - 68);
  ctx.moveTo(cx - 15, cy - 22);
  ctx.lineTo(cx + 15, cy - 22);
  ctx.stroke();

  // Fluffy hanging white cotton bathrobe on top bar!
  ctx.fillStyle = '#fcf9f2';
  ctx.strokeStyle = '#b9ab96';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy - 64);
  ctx.lineTo(cx + 11, cy - 64);
  ctx.lineTo(cx + 14, cy - 28);
  ctx.lineTo(cx - 14, cy - 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Collar lapel & sash belt
  ctx.strokeStyle = '#d4c3aa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy - 64);
  ctx.lineTo(cx, cy - 51);
  ctx.lineTo(cx + 4, cy - 64);
  ctx.moveTo(cx - 11, cy - 45);
  ctx.lineTo(cx + 11, cy - 45);
  ctx.stroke();

  // Folded cream towels on lower shelf
  ctx.fillStyle = '#f2ebd9';
  ctx.strokeStyle = '#b9ab96';
  ctx.lineWidth = 1;
  ctx.fillRect(cx - 10, cy - 20, 20, 6);
  ctx.strokeRect(cx - 10, cy - 20, 20, 6);
  ctx.fillStyle = '#cfe2df';
  ctx.fillRect(cx - 9, cy - 14, 18, 5);
  ctx.strokeRect(cx - 9, cy - 14, 18, 5);

  return { x: cx - 22, y: cy - 72, w: 44, h: 78, footY: cy };
}

export function drawAromaCandles(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // Small round cedar spa stool
  ctx.fillStyle = '#6f4828';
  ctx.fillRect(cx - 10, cy - 18, 4, 16);
  ctx.fillRect(cx + 6, cy - 18, 4, 16);
  ctx.fillStyle = '#b9824f';
  ctx.strokeStyle = '#5c3c22';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 18, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Three ivory pillar candles with flickering golden flames!
  const candles = [
    { dx: -7, h: 11 },
    { dx: 0, h: 15 },
    { dx: 7, h: 9 },
  ];
  candles.forEach((c, idx) => {
    const x = cx + c.dx;
    ctx.fillStyle = '#fbf3de';
    ctx.strokeStyle = '#c4a87e';
    ctx.lineWidth = 1;
    ctx.fillRect(x - 3, cy - 19 - c.h, 6, c.h);
    ctx.strokeRect(x - 3, cy - 19 - c.h, 6, c.h);
    const flicker = Math.sin(timeSec * 12 + idx * 2.1) * 1.1;
    ctx.fillStyle = 'rgba(255, 200, 92, 0.45)';
    ctx.beginPath();
    ctx.arc(x + flicker * 0.4, cy - 22 - c.h, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe685';
    ctx.beginPath();
    ctx.ellipse(x + flicker * 0.3, cy - 22 - c.h, 2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  return { x: cx - 18, y: cy - 40, w: 36, h: 42, footY: cy };
}

export function drawLaundryBasket(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  _highlighted: boolean,
  _timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(42, 24, 12, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 18, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Woven bamboo tapered cylinder
  ctx.fillStyle = '#c89b60';
  ctx.strokeStyle = '#6f4e28';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy - 26);
  ctx.lineTo(cx + 15, cy - 26);
  ctx.lineTo(cx + 11, cy - 2);
  ctx.lineTo(cx - 11, cy - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal weave lines
  ctx.strokeStyle = 'rgba(110, 74, 34, 0.42)';
  ctx.lineWidth = 1;
  for (let y = -20; y < -4; y += 5) {
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy + y);
    ctx.lineTo(cx + 13, cy + y);
    ctx.stroke();
  }

  // Soft cream folded towel peeking out the top
  ctx.fillStyle = '#faf4e6';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 27, 14, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b9ab96';
  ctx.stroke();
  ctx.fillStyle = '#f2e8d4';
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy - 30, 8, 4.5, -0.25, 0, Math.PI * 2);
  ctx.fill();

  return { x: cx - 18, y: cy - 36, w: 36, h: 40, footY: cy };
}

export function drawBathScreen(ctx: CanvasRenderingContext2D, iso: Vec2): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  // Slatted warm cedar privacy screen separating bathroom & open terrace
  ctx.fillStyle = '#754b28';
  ctx.strokeStyle = '#3d2412';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy + 16);
  ctx.lineTo(cx + 18, cy - 2);
  ctx.lineTo(cx + 18, cy - 84);
  ctx.lineTo(cx - 18, cy - 66);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Frosted shoji rice-paper translucent center panels
  ctx.fillStyle = 'rgba(248, 240, 224, 0.72)';
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy + 8);
  ctx.lineTo(cx + 13, cy - 5);
  ctx.lineTo(cx + 13, cy - 75);
  ctx.lineTo(cx - 13, cy - 62);
  ctx.closePath();
  ctx.fill();

  // Fine cedar lattice bars
  ctx.strokeStyle = '#8b5b34';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    const lx = cx - 13 + 26 * t;
    const ly1 = cy + 8 - 13 * t;
    const ly2 = cy - 62 - 13 * t;
    ctx.beginPath();
    ctx.moveTo(lx, ly1);
    ctx.lineTo(lx, ly2);
    ctx.stroke();
  }
  return { x: cx - 20, y: cy - 88, w: 40, h: 108, footY: cy };
}

export function drawPoolLadder(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx + 6, cy + 2, 22, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Twin curved brushed stainless steel handrails entering the pool
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4e5d6c';
  ctx.lineWidth = 5;
  for (const off of [-9, 9]) {
    ctx.beginPath();
    ctx.moveTo(cx + off - 6, cy + 4);
    ctx.lineTo(cx + off - 6, cy - 22);
    ctx.quadraticCurveTo(cx + off, cy - 32, cx + off + 8, cy - 20);
    ctx.lineTo(cx + off + 10, cy + 12);
    ctx.stroke();
  }
  ctx.strokeStyle = '#e4eff5';
  ctx.lineWidth = 2.6;
  for (const off of [-9, 9]) {
    ctx.beginPath();
    ctx.moveTo(cx + off - 6, cy + 4);
    ctx.lineTo(cx + off - 6, cy - 22);
    ctx.quadraticCurveTo(cx + off, cy - 32, cx + off + 8, cy - 20);
    ctx.lineTo(cx + off + 10, cy + 12);
    ctx.stroke();
  }
  // Rung steps
  ctx.strokeStyle = '#d3e5ee';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 2, cy - 2);
  ctx.lineTo(cx + 16, cy - 2);
  ctx.moveTo(cx - 1, cy + 6);
  ctx.lineTo(cx + 17, cy + 6);
  ctx.stroke();

  return { x: cx - 18, y: cy - 34, w: 40, h: 48, footY: cy };
}

export function drawPoolLounger(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  flipX: boolean,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.save();
  ctx.fillStyle = 'rgba(38, 24, 12, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 34, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 38, 17, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (flipX) {
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.translate(-cx, 0);
  }

  // Teak wooden frame legs
  ctx.fillStyle = '#6f4828';
  ctx.fillRect(cx - 26, cy - 8, 5, 10);
  ctx.fillRect(cx + 21, cy - 8, 5, 10);

  // Lounger flat slatted base
  ctx.fillStyle = '#b9824f';
  ctx.strokeStyle = '#5c3c22';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy - 12);
  ctx.lineTo(cx + 28, cy - 12);
  ctx.lineTo(cx + 34, cy - 2);
  ctx.lineTo(cx - 24, cy - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Reclined cream cushion backrest
  ctx.fillStyle = '#f8f0df';
  ctx.strokeStyle = '#baa88f';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy - 12);
  ctx.lineTo(cx - 10, cy - 30);
  ctx.lineTo(cx - 2, cy - 24);
  ctx.lineTo(cx - 20, cy - 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Flat cream mattress pad + teal striped towel accent
  ctx.fillStyle = '#fbf5e8';
  ctx.fillRect(cx - 22, cy - 14, 46, 6);
  ctx.fillStyle = '#5eaeb8';
  ctx.fillRect(cx + 2, cy - 14, 16, 6);
  ctx.fillStyle = '#fff9f0';
  ctx.fillRect(cx + 7, cy - 14, 4, 6);

  ctx.restore();
  return { x: cx - 34, y: cy - 32, w: 68, h: 42, footY: cy };
}

export function drawPoolUmbrella(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const sway = Math.sin(timeSec * 1.4) * 1.5;

  // Umbrella shadow on deck
  ctx.fillStyle = 'rgba(28, 20, 12, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx + 8, cy + 4, 52, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wooden center pole
  ctx.fillStyle = '#6f4828';
  ctx.fillRect(cx - 3, cy - 92, 6, 94);

  // Scalloped warm-cream & terracotta canvas canopy
  const topY = cy - 118 + sway * 0.2;
  ctx.save();
  ctx.fillStyle = '#f8f0e0';
  ctx.strokeStyle = '#9c7858';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx + sway, topY);
  ctx.lineTo(cx - 56, cy - 78);
  ctx.quadraticCurveTo(cx - 30, cy - 68, cx, cy - 70);
  ctx.quadraticCurveTo(cx + 30, cy - 68, cx + 56, cy - 78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle terracotta wedge stripe panels
  ctx.fillStyle = 'rgba(218, 128, 96, 0.36)';
  ctx.beginPath();
  ctx.moveTo(cx + sway, topY);
  ctx.lineTo(cx - 26, cy - 73);
  ctx.lineTo(cx + 2, cy - 70);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + sway, topY);
  ctx.lineTo(cx + 26, cy - 73);
  ctx.lineTo(cx + 52, cy - 78);
  ctx.closePath();
  ctx.fill();

  // Tiny brass finial cap
  ctx.fillStyle = '#e0b768';
  ctx.beginPath();
  ctx.arc(cx + sway, topY - 2, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return { x: cx - 56, y: cy - 122, w: 112, h: 126, footY: cy };
}

export function drawPoolSideTable(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(38, 24, 12, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 22, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Round teak table
  ctx.fillStyle = '#6f4828';
  ctx.fillRect(cx - 10, cy - 16, 4, 16);
  ctx.fillRect(cx + 6, cy - 16, 4, 16);
  ctx.fillStyle = '#c48f5a';
  ctx.strokeStyle = '#5c3c22';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 18, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Two iced citrus juice glasses with striped straws!
  const glasses = [
    { gx: cx - 6, col: '#ffae42' },
    { gx: cx + 6, col: '#f7788a' },
  ];
  for (const g of glasses) {
    ctx.fillStyle = 'rgba(240, 252, 255, 0.8)';
    ctx.fillRect(g.gx - 3, cy - 29, 6, 11);
    ctx.fillStyle = g.col;
    ctx.fillRect(g.gx - 2.5, cy - 25, 5, 6.5);
    // Citrus slice & straw
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(g.gx + 2, cy - 29, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff5e6';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(g.gx, cy - 26);
    ctx.lineTo(g.gx + 3, cy - 34);
    ctx.stroke();
  }

  return { x: cx - 18, y: cy - 36, w: 36, h: 42, footY: cy };
}

export function drawPlanterBox(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  _highlighted: boolean,
  timeSec: number
): BoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(38, 24, 12, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 28, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rectangular cedar wood planter box
  ctx.fillStyle = '#9e6c3f';
  ctx.strokeStyle = '#4e3018';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy - 20);
  ctx.lineTo(cx + 26, cy - 20);
  ctx.lineTo(cx + 24, cy);
  ctx.lineTo(cx - 24, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Top dark soil rim
  ctx.fillStyle = '#4e3726';
  ctx.fillRect(cx - 24, cy - 22, 48, 5);

  // Lush swaying ferns & pastel blossoms
  const sway = Math.sin(timeSec * 2.1 + cx * 0.05) * 1.4;
  ctx.fillStyle = '#4f8c58';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(cx + i * 9 + sway, cy - 31 - Math.abs(i % 2) * 5, 7, 13, i * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#73b36e';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.ellipse(cx + i * 11 + sway, cy - 36, 5.5, 11, i * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f8b4be';
  ctx.beginPath();
  ctx.arc(cx - 10 + sway, cy - 41, 3.6, 0, Math.PI * 2);
  ctx.arc(cx + 12 + sway, cy - 38, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff099';
  ctx.beginPath();
  ctx.arc(cx + 2 + sway, cy - 45, 3.2, 0, Math.PI * 2);
  ctx.fill();

  return { x: cx - 28, y: cy - 50, w: 56, h: 56, footY: cy };
}
