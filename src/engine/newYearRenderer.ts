import type { TimeOfDay } from '../types';
import { tileToIso, WALL_HEIGHT } from './iso';

export interface NewYearBox {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

function drawPixelLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number,
  phase: number,
  glowBoost: number
): void {
  const sway = Math.sin(timeSec * 1.9 + phase) * 2.2;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Soft warm red-gold halo
  const grad = ctx.createRadialGradient(sway, 16, 2, sway, 16, 36);
  grad.addColorStop(0, `rgba(255, 198, 108, ${0.34 * glowBoost})`);
  grad.addColorStop(0.55, `rgba(232, 82, 68, ${0.18 * glowBoost})`);
  grad.addColorStop(1, 'rgba(232, 82, 68, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sway, 16, 36, 0, Math.PI * 2);
  ctx.fill();

  // Hanging cord
  ctx.fillStyle = '#5c3420';
  ctx.fillRect(-1, 0, 2, 7);

  ctx.translate(Math.round(sway), 7);
  // Gold top cap
  ctx.fillStyle = '#3a2016';
  ctx.fillRect(-5, 0, 10, 3);
  ctx.fillStyle = '#f2c155';
  ctx.fillRect(-4, 1, 8, 2);

  // Pixel lantern body (warm crimson-red with amber core)
  ctx.fillStyle = '#3a2016';
  ctx.fillRect(-8, 3, 16, 13);
  ctx.fillRect(-9, 5, 18, 9);
  ctx.fillStyle = '#c83a34';
  ctx.fillRect(-7, 4, 14, 11);
  ctx.fillRect(-8, 6, 16, 7);
  // Inner warm glow ribs
  ctx.fillStyle = '#e85d44';
  ctx.fillRect(-4, 5, 8, 9);
  ctx.fillStyle = '#ffcf70';
  ctx.fillRect(-2, 7, 4, 5);

  // Gold bottom cap
  ctx.fillStyle = '#3a2016';
  ctx.fillRect(-5, 16, 10, 3);
  ctx.fillStyle = '#f2c155';
  ctx.fillRect(-4, 16, 8, 2);

  // Swaying golden-red tassel
  const tSway = Math.round(Math.sin(timeSec * 2.5 + phase) * 1.4);
  ctx.fillStyle = '#f5cb5c';
  ctx.fillRect(-1 + tSway, 19, 2, 3);
  ctx.fillStyle = '#d9483b';
  ctx.fillRect(-2 + tSway, 22, 4, 5);
  ctx.fillStyle = '#f5cb5c';
  ctx.fillRect(-1 + tSway, 25, 2, 2);

  ctx.restore();
}

function drawGoldenStringSegment(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bulbs: number,
  sag: number,
  timeSec: number,
  glowBoost: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(116, 74, 42, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo((ax + bx) * 0.5, (ay + by) * 0.5 + sag, bx, by);
  ctx.stroke();

  for (let i = 1; i < bulbs; i++) {
    const t = i / bulbs;
    const inv = 1 - t;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5 + sag;
    const px = inv * inv * ax + 2 * inv * t * mx + t * t * bx;
    const py = inv * inv * ay + 2 * inv * t * my + t * t * by;
    const twinkle = 0.68 + 0.32 * Math.sin(timeSec * 3.1 + i * 1.3);
    const isRedAccent = i % 4 === 0;

    const grad = ctx.createRadialGradient(px, py, 1, px, py, 10 * twinkle);
    grad.addColorStop(
      0,
      isRedAccent
        ? `rgba(255, 138, 102, ${0.42 * glowBoost})`
        : `rgba(255, 232, 148, ${0.46 * glowBoost})`
    );
    grad.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, 10 * twinkle, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isRedAccent ? '#ff8264' : '#ffe896';
    ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4);
    ctx.fillStyle = '#fff9df';
    ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 2, 2);
  }
  ctx.restore();
}

function drawNewYearWallCharm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number
): void {
  const pulse = 0.85 + 0.15 * Math.sin(timeSec * 2.2);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Red cord
  ctx.fillStyle = '#c83a34';
  ctx.fillRect(-1, -10, 2, 8);

  // Diamond red plaque with gold border (Fu / New Year charm)
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#3a2016';
  ctx.fillRect(-11, -11, 22, 22);
  ctx.fillStyle = '#c93832';
  ctx.fillRect(-10, -10, 20, 20);
  ctx.strokeStyle = `rgba(245, 203, 92, ${pulse})`;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-8, -8, 16, 16);
  ctx.restore();

  // Stylized pixel gold knot / "福" motif
  ctx.fillStyle = '#ffe285';
  ctx.fillRect(-4, -4, 8, 2);
  ctx.fillRect(-1, -6, 2, 12);
  ctx.fillRect(-4, 0, 8, 2);
  ctx.fillRect(-3, 3, 6, 2);

  // Bottom tiny tassel
  ctx.fillStyle = '#f2c155';
  ctx.fillRect(-1, 14, 2, 3);
  ctx.fillStyle = '#d4443b';
  ctx.fillRect(-2, 17, 4, 6);
  ctx.restore();
}

/**
 * Lightweight warm-wood pixel New Year decor for 1F Living Room:
 * golden string lights along upper walls, 4 swaying red lanterns, and 2 wall charms.
 */
export function drawNewYearLivingRoomDecor(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  timeOfDay: TimeOfDay
): void {
  const glowBoost = timeOfDay === 'night' ? 1.25 : timeOfDay === 'dusk' ? 1.05 : 0.72;
  const top = tileToIso(0, 0);
  const nwMid = tileToIso(0, 12);
  const neMid = tileToIso(12, 0);
  const neEnd = tileToIso(23, 0);

  // Golden string lights along upper crown trim (high on wall, never blocks gameplay)
  drawGoldenStringSegment(
    ctx,
    top.x - 10,
    top.y - WALL_HEIGHT + 10,
    nwMid.x + 12,
    nwMid.y - WALL_HEIGHT + 10,
    9,
    18,
    timeSec,
    glowBoost
  );
  drawGoldenStringSegment(
    ctx,
    top.x + 10,
    top.y - WALL_HEIGHT + 10,
    neMid.x - 8,
    neMid.y - WALL_HEIGHT + 10,
    9,
    18,
    timeSec + 1.2,
    glowBoost
  );
  drawGoldenStringSegment(
    ctx,
    neMid.x + 6,
    neMid.y - WALL_HEIGHT + 10,
    neEnd.x - 14,
    neEnd.y - WALL_HEIGHT + 10,
    8,
    16,
    timeSec + 2.4,
    glowBoost
  );

  // Warm red pixel lanterns hung gently under the upper trim
  const l1 = tileToIso(0, 4.2);
  const l2 = tileToIso(0, 9.6);
  const l3 = tileToIso(6.2, 0);
  const l4 = tileToIso(15.4, 0);
  drawPixelLantern(ctx, l1.x + 16, l1.y - WALL_HEIGHT + 16, timeSec, 0.3, glowBoost);
  drawPixelLantern(ctx, l2.x + 16, l2.y - WALL_HEIGHT + 16, timeSec, 1.4, glowBoost);
  drawPixelLantern(ctx, l3.x - 12, l3.y - WALL_HEIGHT + 16, timeSec, 2.2, glowBoost);
  drawPixelLantern(ctx, l4.x - 12, l4.y - WALL_HEIGHT + 16, timeSec, 3.1, glowBoost);

  // Small New Year diamond wall charms on warm plaster
  const c1 = tileToIso(0, 7.0);
  const c2 = tileToIso(10.8, 0);
  drawNewYearWallCharm(ctx, c1.x + 22, c1.y - WALL_HEIGHT + 58, timeSec);
  drawNewYearWallCharm(ctx, c2.x - 18, c2.y - WALL_HEIGHT + 58, timeSec + 1.1);
}

/**
 * Lightweight warm New Year decor for the Outdoor Yard:
 * golden string lights & red lanterns along upper garden borders / greenhouse corner.
 */
export function drawNewYearYardDecor(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  timeOfDay: TimeOfDay
): void {
  const glowBoost = timeOfDay === 'night' ? 1.3 : timeOfDay === 'dusk' ? 1.08 : 0.78;
  const pA = tileToIso(3.2, 2.4);
  const pB = tileToIso(11.6, 2.4);
  const pC = tileToIso(19.6, 2.6);

  drawGoldenStringSegment(ctx, pA.x, pA.y - 68, pB.x, pB.y - 68, 8, 15, timeSec, glowBoost);
  drawGoldenStringSegment(ctx, pB.x, pB.y - 68, pC.x, pC.y - 68, 8, 15, timeSec + 1.5, glowBoost);

  drawPixelLantern(ctx, pA.x + 6, pA.y - 68, timeSec, 0.5, glowBoost);
  drawPixelLantern(ctx, pB.x, pB.y - 68, timeSec, 1.8, glowBoost);
  drawPixelLantern(ctx, pC.x - 6, pC.y - 68, timeSec, 2.9, glowBoost);
}

/** Interactive 1F Living Room prop: Glowing New Year Wishing Jar */
export function drawNewYearWishJar(
  ctx: CanvasRenderingContext2D,
  iso: { x: number; y: number },
  highlighted: boolean,
  timeSec: number,
  wishCount: number
): NewYearBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  const pulse = 0.78 + 0.22 * Math.sin(timeSec * 2.8);

  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(42, 24, 16, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    ctx.strokeStyle = '#ffe58f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 21, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm wooden low stool/pedestal
  ctx.fillStyle = '#3a2216';
  ctx.fillRect(x - 14, y - 9, 28, 13);
  ctx.fillStyle = '#a86f42';
  ctx.fillRect(x - 13, y - 8, 26, 5);
  ctx.fillStyle = '#c88c58';
  ctx.fillRect(x - 12, y - 7, 24, 2);
  ctx.fillStyle = '#7e4e2c';
  ctx.fillRect(x - 12, y - 3, 4, 6);
  ctx.fillRect(x + 8, y - 3, 4, 6);

  // Soft golden inner glow
  const grad = ctx.createRadialGradient(x, y - 22, 2, x, y - 22, 24);
  grad.addColorStop(0, `rgba(255, 224, 130, ${0.42 * pulse})`);
  grad.addColorStop(1, 'rgba(255, 200, 96, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y - 22, 24, 0, Math.PI * 2);
  ctx.fill();

  // Glass jar outline & translucent body
  ctx.fillStyle = '#3a2216';
  ctx.fillRect(x - 10, y - 31, 20, 23);
  ctx.fillRect(x - 7, y - 35, 14, 5);
  ctx.fillStyle = 'rgba(255, 248, 228, 0.82)';
  ctx.fillRect(x - 9, y - 30, 18, 21);

  // Warm red & gold folded wish stars inside jar
  const starColors = ['#ffcf5c', '#e85a4f', '#ffe89c', '#ff9b70'];
  const dots = Math.min(8, Math.max(4, wishCount + 3));
  for (let i = 0; i < dots; i++) {
    const sx = x - 6 + ((i * 5) % 12);
    const sy = y - 13 - Math.floor(i / 3) * 4;
    ctx.fillStyle = starColors[i % starColors.length];
    ctx.fillRect(sx, sy, 3, 3);
  }

  // Cork lid & red ribbon bow
  ctx.fillStyle = '#c88c52';
  ctx.fillRect(x - 6, y - 34, 12, 4);
  ctx.fillStyle = '#d4423b';
  ctx.fillRect(x - 8, y - 30, 16, 2);
  ctx.fillStyle = '#f5cb5c';
  ctx.fillRect(x - 2, y - 30, 4, 3);

  // Glass specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(x - 7, y - 27, 2, 13);

  ctx.restore();
  return { x: x - 16, y: y - 38, w: 32, h: 44, footY: y + 4 };
}

/** Interactive 1F Living Room prop: Lucky New Year Fortune Tube */
export function drawNewYearFortuneTube(
  ctx: CanvasRenderingContext2D,
  iso: { x: number; y: number },
  highlighted: boolean,
  timeSec: number
): NewYearBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  const sparkle = Math.sin(timeSec * 3.4) > 0.4;

  ctx.save();
  ctx.fillStyle = 'rgba(42, 24, 16, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 15, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    ctx.strokeStyle = '#ffe58f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 19, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bamboo fortune sticks peeking out of the top
  const sticks = [
    { dx: -5, h: 11, c: '#f2d08a' },
    { dx: -2, h: 14, c: '#ffe4a8' },
    { dx: 1, h: 12, c: '#e8bd6d' },
    { dx: 4, h: 10, c: '#f7d996' },
  ];
  for (const st of sticks) {
    ctx.fillStyle = '#3a2216';
    ctx.fillRect(x + st.dx - 1, y - 26 - st.h, 4, st.h + 2);
    ctx.fillStyle = st.c;
    ctx.fillRect(x + st.dx, y - 25 - st.h, 2, st.h);
    ctx.fillStyle = '#d4423b';
    ctx.fillRect(x + st.dx, y - 25 - st.h, 2, 2);
  }

  // Crimson cylinder body with gold bands
  ctx.fillStyle = '#3a2216';
  ctx.fillRect(x - 10, y - 27, 20, 29);
  ctx.fillStyle = '#b9342e';
  ctx.fillRect(x - 9, y - 26, 18, 27);
  ctx.fillStyle = '#d6473d';
  ctx.fillRect(x - 7, y - 25, 6, 25);

  // Gold rims & diamond badge
  ctx.fillStyle = '#f2c155';
  ctx.fillRect(x - 9, y - 25, 18, 3);
  ctx.fillRect(x - 9, y - 3, 18, 3);
  ctx.fillStyle = '#ffe58f';
  ctx.fillRect(x - 3, y - 16, 6, 6);
  ctx.fillStyle = '#9c2520';
  ctx.fillRect(x - 1, y - 14, 2, 2);

  if (sparkle) {
    ctx.fillStyle = '#fff3b8';
    ctx.fillRect(x + 9, y - 34, 3, 3);
  }

  ctx.restore();
  return { x: x - 14, y: y - 42, w: 28, h: 48, footY: y + 4 };
}

/** Interactive Yard prop: Clickable New Year Firework Tube */
export function drawNewYearFireworkTube(
  ctx: CanvasRenderingContext2D,
  iso: { x: number; y: number },
  highlighted: boolean,
  timeSec: number
): NewYearBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);

  ctx.save();
  ctx.fillStyle = 'rgba(30, 18, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    ctx.strokeStyle = '#ffe58f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 20, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Wooden base stand
  ctx.fillStyle = '#3a2216';
  ctx.fillRect(x - 12, y - 5, 24, 8);
  ctx.fillStyle = '#8d5b34';
  ctx.fillRect(x - 11, y - 4, 22, 6);

  // Festive red-and-gold firework tube
  ctx.fillStyle = '#3a2216';
  ctx.fillRect(x - 8, y - 33, 16, 29);
  ctx.fillStyle = '#c83a34';
  ctx.fillRect(x - 7, y - 32, 14, 27);
  // Gold spiral stripes
  ctx.fillStyle = '#f5cb5c';
  ctx.fillRect(x - 7, y - 28, 14, 3);
  ctx.fillRect(x - 7, y - 19, 14, 3);
  ctx.fillRect(x - 7, y - 10, 14, 3);
  // Dark nozzle opening
  ctx.fillStyle = '#2d1a14';
  ctx.fillRect(x - 6, y - 33, 12, 3);

  // Tiny twinkling golden fuse spark
  const sparkY = y - 37 - Math.round(Math.sin(timeSec * 12) * 1.5);
  ctx.fillStyle = '#ffe885';
  ctx.fillRect(x - 1, sparkY, 3, 3);
  ctx.fillStyle = '#ff8a5c';
  ctx.fillRect(x + 2, sparkY - 2, 2, 2);

  ctx.restore();
  return { x: x - 15, y: y - 40, w: 30, h: 46, footY: y + 4 };
}

interface OverlayParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

/**
 * Lightweight full-screen pixel-art firework canvas overlay (works above both 2D & 3D views!).
 * Strictly pointer-events: none and auto-stops its RAF loop when no particles remain.
 */
export class NewYearFireworkOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: OverlayParticle[] = [];
  private rafId: number | null = null;
  private lastTs = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'ny-firework-overlay';
    this.canvas.className = 'ny-firework-overlay';
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  public launchSingle(normX = 0.5, normY = 0.28): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * normX;
    const cy = h * normY;
    const palettes = [
      ['#ffe57f', '#ff8c66', '#fff8d6', '#f25c54'],
      ['#ffd966', '#ff9ecd', '#fff4cc', '#ffb36b'],
      ['#8ef0c0', '#ffe382', '#a8dcff', '#ffffff'],
      ['#ff7c7c', '#ffd166', '#ffe9a8', '#ffad70'],
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];
    const count = 28;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const spd = 52 + Math.random() * 115;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.55,
        color: pal[i % pal.length],
        size: i % 3 === 0 ? 5 : 4,
      });
    }
    this.ensureLoop();
  }

  public launchMidnightShow(onBurstSound?: () => void): void {
    const spots: Array<[number, number, number]> = [
      [0.5, 0.24, 0],
      [0.28, 0.3, 280],
      [0.72, 0.28, 520],
      [0.42, 0.2, 860],
      [0.62, 0.22, 1180],
      [0.34, 0.26, 1520],
      [0.68, 0.25, 1850],
    ];
    for (const [nx, ny, delay] of spots) {
      window.setTimeout(() => {
        this.launchSingle(nx, ny);
        if (onBurstSound && (delay === 0 || delay === 520 || delay === 1180)) {
          onBurstSound();
        }
      }, delay);
    }
  }

  private ensureLoop(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.ctx.clearRect(0, 0, w, h);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 95 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = p.color;
        const sz = Math.max(2, Math.round(p.size * (0.65 + alpha * 0.45)));
        this.ctx.fillRect(Math.round(p.x - sz * 0.5), Math.round(p.y - sz * 0.5), sz, sz);
      }
      this.ctx.globalAlpha = 1;

      if (this.particles.length > 0) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
