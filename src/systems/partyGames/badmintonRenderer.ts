import type { CharacterId, CostumeId, OutfitParts } from '../../types';
import type { BadmintonCourtId, PartySlot } from './types';
import {
  BADMINTON_RACKETS,
  COURT_HALF_LEN,
  COURT_HALF_WID,
  LONG_SERVICE_X,
  NET_BOTTOM_Z,
  NET_HEIGHT,
  NET_POST_Y,
  SHORT_SERVICE_X,
  type BadmintonPlayer3D,
  type BadmintonPopup,
  type BadmintonShuttle3D,
  type BadmintonSpark,
  type NetRippleState,
} from './badmintonTypes';
import { clamp } from './badmintonPhysics';

export const BADMINTON_CANVAS_W = 960;
export const BADMINTON_CANVAS_H = 540;

// 2.5D perspective projection parameters (strictly separate from 3D physics meters)
const ORIGIN_X = 480;
const ORIGIN_Y = 398;
const SCALE_X = 52.5;
const SCALE_Y = 23.5;
const SCALE_Z = 47.0;

export interface ProjectedPoint {
  sx: number;
  sy: number;
  groundY: number;
  scale: number;
}

/**
 * Pure 3D -> 2.5D screen projection.
 * x: left/right along court (-6.7 .. +6.7)
 * y: back/front depth (-2.59 far .. +2.59 near)
 * z: vertical height (0 ground .. 7m sky)
 */
export function project3D(x: number, y: number, z: number): ProjectedPoint {
  const depthScale = 1 + y / 14.8;
  const sx = ORIGIN_X + x * SCALE_X * depthScale;
  const groundY = ORIGIN_Y + y * SCALE_Y * (0.94 + 0.06 * depthScale);
  const sy = groundY - z * SCALE_Z * depthScale;
  return { sx, sy, groundY, scale: depthScale };
}

export interface BadmintonRenderFrame {
  court: BadmintonCourtId;
  timeSec: number;
  host: BadmintonPlayer3D;
  guest: BadmintonPlayer3D;
  shuttle: BadmintonShuttle3D;
  netRipple: NetRippleState;
  sparks: BadmintonSpark[];
  popups: BadmintonPopup[];
  shakeX: number;
  shakeY: number;
  localSlot: PartySlot;
  showServePrompt: boolean;
  servePromptSlot: PartySlot;
  getPreviewSpriteCanvas?: (
    character: CharacterId,
    costume: CostumeId,
    parts?: OutfitParts
  ) => HTMLCanvasElement;
}

interface DrawItem {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export class BadmintonRenderer25D {
  private bgCache: Partial<Record<BadmintonCourtId, HTMLCanvasElement>> = {};

  private getStaticBg(court: BadmintonCourtId): HTMLCanvasElement {
    const existing = this.bgCache[court];
    if (existing) return existing;

    const c = document.createElement('canvas');
    c.width = BADMINTON_CANVAS_W;
    c.height = BADMINTON_CANVAS_H;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    if (court === 'courtyard') {
      this.paintCourtyardBg(ctx);
    } else if (court === 'seaside') {
      this.paintSeasideBg(ctx);
    } else {
      this.paintNightHallBg(ctx);
    }

    this.bgCache[court] = c;
    return c;
  }

  public render(ctx: CanvasRenderingContext2D, frame: BadmintonRenderFrame): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Apply restrained camera shake on Sweet Spot / Jump Smash
    if (Math.abs(frame.shakeX) > 0.1 || Math.abs(frame.shakeY) > 0.1) {
      ctx.translate(Math.round(frame.shakeX), Math.round(frame.shakeY));
    }

    // 1. Static cached warm pixel court backdrop
    ctx.drawImage(this.getStaticBg(frame.court), 0, 0);

    // 2. Subtle animated ambient elements per court
    this.drawCourtAmbient(ctx, frame.court, frame.timeSec);

    // 3. Ground shadows & predicted landing reticle ring
    this.drawGroundIndicators(ctx, frame);

    // 4. Unified Y-sorted 2.5D Painter's list: players, shuttle, and segmented elastic net!
    const drawList: DrawItem[] = [];

    // Far net post
    drawList.push({
      sortY: -NET_POST_Y - 0.04,
      draw: (c) => this.drawNetPost(c, -NET_POST_Y, frame.court),
    });

    // Net mesh broken into 12 depth segments for exact 2.5D occlusion with players & shuttle
    const NET_SEGMENTS = 12;
    for (let i = 0; i < NET_SEGMENTS; i++) {
      const y0 = -NET_POST_Y + (i / NET_SEGMENTS) * (NET_POST_Y * 2);
      const y1 = -NET_POST_Y + ((i + 1) / NET_SEGMENTS) * (NET_POST_Y * 2);
      const midY = (y0 + y1) * 0.5;
      drawList.push({
        sortY: midY,
        draw: (c) => this.drawNetSegment(c, y0, y1, frame.netRipple, frame.court),
      });
    }

    // Near net post
    drawList.push({
      sortY: NET_POST_Y + 0.04,
      draw: (c) => this.drawNetPost(c, NET_POST_Y, frame.court),
    });

    // Host & Guest characters (Villa wardrobe pixel sprites + chosen racket skin)
    drawList.push({
      sortY: frame.host.y,
      draw: (c) => this.drawPlayer(c, frame.host, frame),
    });
    drawList.push({
      sortY: frame.guest.y,
      draw: (c) => this.drawPlayer(c, frame.guest, frame),
    });

    // Shuttlecock + slender streamline trail
    if (frame.shuttle.inPlay || frame.shuttle.waitingServe) {
      drawList.push({
        sortY: frame.shuttle.y + 0.02,
        draw: (c) => this.drawShuttleAndTrail(c, frame.shuttle),
      });
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) {
      item.draw(ctx);
    }

    // 5. Crisp pixel impact sparks & tactical popups
    this.drawSparks(ctx, frame.sparks);
    this.drawPopups(ctx, frame.popups);

    ctx.restore();
  }

  // =========================================================================
  // STATIC BACKDROPS FOR 3 WARM PIXEL-ART COURTS
  // =========================================================================

  private paintCourtyardBg(ctx: CanvasRenderingContext2D): void {
    const W = BADMINTON_CANVAS_W;
    const H = BADMINTON_CANVAS_H;

    // Warm golden-hour banded pixel sky
    const skyBands = [
      { y: 0, h: 48, col: '#dca574' },
      { y: 48, h: 46, col: '#e6b684' },
      { y: 94, h: 46, col: '#efc997' },
      { y: 140, h: 48, col: '#f5d9ae' },
      { y: 188, h: 52, col: '#f9e6c4' },
    ];
    for (const b of skyBands) {
      ctx.fillStyle = b.col;
      ctx.fillRect(0, b.y, W, b.h);
    }

    // Soft warm amber afternoon sun in upper-left sky
    ctx.fillStyle = 'rgba(255, 244, 210, 0.34)';
    this.fillPixelCircle(ctx, 168, 78, 54);
    ctx.fillStyle = 'rgba(255, 248, 224, 0.62)';
    this.fillPixelCircle(ctx, 168, 78, 30);
    ctx.fillStyle = '#fff9e6';
    this.fillPixelCircle(ctx, 168, 78, 16);

    // Gentle sunlit clouds (pixel stepped silhouettes)
    this.drawPixelCloud(ctx, 320, 68, 1.1, '#fff3dc', '#eed4b2');
    this.drawPixelCloud(ctx, 640, 52, 1.25, '#fff3dc', '#eed4b2');
    this.drawPixelCloud(ctx, 815, 92, 0.85, '#fff4de', '#ecd0ac');

    // Distant warm villa roof & terracotta eaves silhouette
    ctx.fillStyle = '#b48a6b';
    ctx.fillRect(0, 178, W, 62);
    // Warm distant garden trees silhouette
    const treeHills = [60, 145, 235, 345, 460, 585, 705, 825, 915];
    for (let i = 0; i < treeHills.length; i++) {
      const tx = treeHills[i];
      const tr = 34 + (i % 3) * 10;
      ctx.fillStyle = i % 2 === 0 ? '#799166' : '#6c855b';
      this.fillPixelCircle(ctx, tx, 198, tr);
      ctx.fillStyle = '#8fa677';
      this.fillPixelCircle(ctx, tx - 8, 188, Math.round(tr * 0.56));
    }

    // Cozy courtyard terracotta villa wall & warm arched window hints in mid-back
    ctx.fillStyle = '#d9bea0';
    ctx.fillRect(0, 216, W, 42);
    ctx.fillStyle = '#b98d68';
    ctx.fillRect(0, 212, W, 6);
    for (let x = 36; x < W; x += 156) {
      ctx.fillStyle = '#c8aa89';
      ctx.fillRect(x, 222, 42, 30);
      ctx.fillStyle = '#73533d';
      ctx.fillRect(x + 4, 226, 34, 24);
      ctx.fillStyle = '#f5d292';
      ctx.fillRect(x + 8, 230, 11, 16);
      ctx.fillRect(x + 23, 230, 11, 16);
    }

    // Warm sunlit cedar terrace deck apron (fills lower screen)
    ctx.fillStyle = '#b88656';
    ctx.fillRect(0, 290, W, H - 290);
    // Horizontal wooden deck planks with pixel seams
    for (let py = 294; py < H; py += 16) {
      ctx.fillStyle = (py / 16) % 2 === 0 ? '#be8c5c' : '#b27f50';
      ctx.fillRect(0, py, W, 14);
      ctx.fillStyle = 'rgba(72, 43, 22, 0.28)';
      ctx.fillRect(0, py + 14, W, 2);
      // Occasional plank joint
      const jointX = ((py * 17) % 240) + 40;
      for (let jx = jointX; jx < W; jx += 220) {
        ctx.fillRect(jx, py, 2, 14);
      }
    }

    // Back warm wooden terrace railing + garden greenery strip
    this.drawCourtyardFenceAndShrubs(ctx);

    // Subtle slanting warm amber afternoon light rays over back courtyard
    ctx.save();
    ctx.fillStyle = 'rgba(255, 234, 178, 0.08)';
    for (let i = 0; i < 4; i++) {
      const rx = 80 + i * 230;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 96, 0);
      ctx.lineTo(rx + 210, 320);
      ctx.lineTo(rx + 95, 320);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Standard matte sage-forest anti-slip badminton mat + crisp ivory lines
    this.drawBadmintonCourtSurface(ctx, {
      apronFill: '#2f5842',
      apronBorder: '#244533',
      innerFill: '#3f7657',
      innerStripe: '#3a6e51',
      lineColor: '#f5f0e2',
      glossAlpha: 0,
    });
  }

  private drawCourtyardFenceAndShrubs(ctx: CanvasRenderingContext2D): void {
    const W = BADMINTON_CANVAS_W;
    const fenceTop = 250;
    const fenceBottom = 298;

    // Soft pixel green hedges right behind wooden fence
    for (let x = -10; x < W + 20; x += 34) {
      const hOff = ((x * 13) % 9) - 4;
      ctx.fillStyle = '#4f7048';
      this.fillPixelCircle(ctx, x + 16, 266 + hOff, 22);
      ctx.fillStyle = '#628757';
      this.fillPixelCircle(ctx, x + 12, 260 + hOff, 16);
      ctx.fillStyle = '#7ca36b';
      this.fillPixelCircle(ctx, x + 8, 255 + hOff, 9);
      // Occasional tiny warm cream garden blossoms
      if ((x / 34) % 3 === 1) {
        ctx.fillStyle = '#fff1c9';
        ctx.fillRect(x + 14, 254 + hOff, 4, 4);
        ctx.fillStyle = '#f2b880';
        ctx.fillRect(x + 22, 262 + hOff, 4, 4);
      }
    }

    // Horizontal cedar terrace rails
    ctx.fillStyle = '#8b5c37';
    ctx.fillRect(0, fenceTop + 8, W, 6);
    ctx.fillStyle = '#a8744a';
    ctx.fillRect(0, fenceTop + 8, W, 2);

    ctx.fillStyle = '#7c502e';
    ctx.fillRect(0, fenceBottom - 14, W, 6);
    ctx.fillStyle = '#9b6840';
    ctx.fillRect(0, fenceBottom - 14, W, 2);

    // Vertical wooden fence balusters + warm lantern posts
    for (let x = 12; x < W; x += 28) {
      const isMainPost = (x - 12) % 168 === 0;
      if (isMainPost) {
        ctx.fillStyle = '#6b4326';
        ctx.fillRect(x - 4, fenceTop - 6, 12, fenceBottom - fenceTop + 10);
        ctx.fillStyle = '#99663e';
        ctx.fillRect(x - 2, fenceTop - 6, 6, fenceBottom - fenceTop + 8);
        // Post cap + warm glowing amber mini terrace lamp
        ctx.fillStyle = '#57351d';
        ctx.fillRect(x - 6, fenceTop - 10, 16, 5);
        ctx.fillStyle = '#f7d58b';
        ctx.fillRect(x - 2, fenceTop - 18, 8, 8);
        ctx.fillStyle = '#5c3b24';
        ctx.fillRect(x - 4, fenceTop - 21, 12, 3);
      } else {
        ctx.fillStyle = '#875935';
        ctx.fillRect(x, fenceTop + 6, 6, fenceBottom - fenceTop - 6);
        ctx.fillStyle = '#a6744b';
        ctx.fillRect(x, fenceTop + 6, 2, fenceBottom - fenceTop - 6);
      }
    }

    // Soft pixel potted olive/herb shrubs on far corners of the wooden deck
    this.drawPottedShrub(ctx, 64, 314);
    this.drawPottedShrub(ctx, W - 64, 314);
  }

  private drawPottedShrub(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    // Ground contact shadow
    ctx.fillStyle = 'rgba(42, 24, 12, 0.28)';
    ctx.fillRect(x - 18, y + 6, 36, 8);
    // Terracotta pot
    ctx.fillStyle = '#b4623e';
    ctx.fillRect(x - 12, y - 10, 24, 18);
    ctx.fillStyle = '#cc7952';
    ctx.fillRect(x - 14, y - 14, 28, 6);
    ctx.fillStyle = '#8d482b';
    ctx.fillRect(x + 4, y - 10, 8, 18);
    // Lush pixel foliage mound
    ctx.fillStyle = '#486b42';
    this.fillPixelCircle(ctx, x, y - 24, 18);
    ctx.fillStyle = '#608856';
    this.fillPixelCircle(ctx, x - 4, y - 28, 13);
    ctx.fillStyle = '#7da86f';
    this.fillPixelCircle(ctx, x - 7, y - 32, 7);
  }

  private paintSeasideBg(ctx: CanvasRenderingContext2D): void {
    const W = BADMINTON_CANVAS_W;
    const H = BADMINTON_CANVAS_H;

    // Crisp coastal sky bands
    const skyBands = [
      { y: 0, h: 46, col: '#69b0d4' },
      { y: 46, h: 46, col: '#84c3e0' },
      { y: 92, h: 44, col: '#a4d6eb' },
      { y: 136, h: 44, col: '#c7e8f3' },
      { y: 180, h: 24, col: '#e3f3f4' },
    ];
    for (const b of skyBands) {
      ctx.fillStyle = b.col;
      ctx.fillRect(0, b.y, W, b.h);
    }

    // Crisp bright coastal cumulus clouds
    this.drawPixelCloud(ctx, 180, 62, 1.2, '#ffffff', '#d7ebf2');
    this.drawPixelCloud(ctx, 510, 48, 1.35, '#ffffff', '#d7ebf2');
    this.drawPixelCloud(ctx, 810, 74, 1.0, '#ffffff', '#d7ebf2');

    // Distant serene ocean water bands
    ctx.fillStyle = '#4688ad';
    ctx.fillRect(0, 204, W, 24);
    ctx.fillStyle = '#5399be';
    ctx.fillRect(0, 228, W, 26);
    ctx.fillStyle = '#64aacb';
    ctx.fillRect(0, 254, W, 22);

    // Distant soft pixel headland & tiny sailboat
    ctx.fillStyle = '#7ea6a3';
    ctx.fillRect(24, 192, 132, 12);
    ctx.fillRect(46, 184, 78, 8);
    // Tiny distant white pixel sailboat
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(722, 188, 2, 14);
    ctx.fillRect(724, 190, 8, 10);
    ctx.fillRect(724, 194, 12, 6);
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(718, 202, 18, 3);

    // Bleached cream-white wooden seaside terrace deck apron
    ctx.fillStyle = '#ded2be';
    ctx.fillRect(0, 276, W, H - 276);
    for (let py = 280; py < H; py += 16) {
      ctx.fillStyle = (py / 16) % 2 === 0 ? '#e3d8c5' : '#d8cab4';
      ctx.fillRect(0, py, W, 14);
      ctx.fillStyle = 'rgba(128, 110, 86, 0.25)';
      ctx.fillRect(0, py + 14, W, 2);
      const jStart = ((py * 19) % 200) + 30;
      for (let jx = jStart; jx < W; jx += 230) {
        ctx.fillRect(jx, py, 2, 14);
      }
    }

    // Coastal cream-white wooden balustrade with warm driftwood handrail
    const railY = 248;
    const deckY = 294;
    ctx.fillStyle = '#b99268';
    ctx.fillRect(0, railY, W, 7);
    ctx.fillStyle = '#d3b088';
    ctx.fillRect(0, railY, W, 2);
    ctx.fillStyle = '#e7dfd0';
    ctx.fillRect(0, deckY - 8, W, 6);

    for (let x = 18; x < W; x += 26) {
      const isPost = (x - 18) % 156 === 0;
      if (isPost) {
        ctx.fillStyle = '#f2ece0';
        ctx.fillRect(x - 4, railY - 4, 12, deckY - railY + 8);
        ctx.fillStyle = '#d2c5b0';
        ctx.fillRect(x + 4, railY - 4, 4, deckY - railY + 8);
        ctx.fillStyle = '#b99268';
        ctx.fillRect(x - 6, railY - 8, 16, 4);
      } else {
        ctx.fillStyle = '#f0e9db';
        ctx.fillRect(x, railY + 7, 5, deckY - railY - 15);
        ctx.fillStyle = '#d1c4af';
        ctx.fillRect(x + 3, railY + 7, 2, deckY - railY - 15);
      }
    }

    // Marine blue badminton mat + crisp ivory lines
    this.drawBadmintonCourtSurface(ctx, {
      apronFill: '#2c5875',
      apronBorder: '#21455c',
      innerFill: '#3b7396',
      innerStripe: '#366a8c',
      lineColor: '#f7f3e8',
      glossAlpha: 0,
    });
  }

  private paintNightHallBg(ctx: CanvasRenderingContext2D): void {
    const W = BADMINTON_CANVAS_W;
    const H = BADMINTON_CANVAS_H;

    // Deep slate-indigo timber indoor cabin wall
    ctx.fillStyle = '#182133';
    ctx.fillRect(0, 0, W, 195);
    ctx.fillStyle = '#1f2b42';
    ctx.fillRect(0, 120, W, 110);

    // Subtle timber wall columns & ceiling beams
    ctx.fillStyle = '#2d211b';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#402f25';
    ctx.fillRect(0, 22, W, 4);

    for (let x = 60; x < W; x += 210) {
      ctx.fillStyle = '#2c201a';
      ctx.fillRect(x, 22, 16, 260);
      ctx.fillStyle = '#423026';
      ctx.fillRect(x + 2, 22, 4, 260);
    }

    // High frosted night cabin clerestory windows showing quiet starry blue sky
    for (let x = 104; x < W - 120; x += 210) {
      ctx.fillStyle = '#3b2b22';
      ctx.fillRect(x - 4, 66, 124, 62);
      ctx.fillStyle = '#16243d';
      ctx.fillRect(x, 70, 116, 54);
      // Window mullions
      ctx.fillStyle = '#3b2b22';
      ctx.fillRect(x + 56, 70, 4, 54);
      ctx.fillRect(x, 96, 116, 4);
      // Tiny calm pixel stars
      ctx.fillStyle = '#f6e7b8';
      ctx.fillRect(x + 18, 80, 2, 2);
      ctx.fillRect(x + 86, 84, 2, 2);
      ctx.fillRect(x + 36, 108, 2, 2);
      ctx.fillRect(x + 98, 112, 2, 2);
    }

    // Warm dark-cedar lower wall wainscoting
    ctx.fillStyle = '#462f21';
    ctx.fillRect(0, 212, W, 82);
    ctx.fillStyle = '#644430';
    ctx.fillRect(0, 210, W, 5);
    for (let x = 0; x < W; x += 24) {
      ctx.fillStyle = 'rgba(22, 13, 8, 0.28)';
      ctx.fillRect(x, 215, 2, 79);
    }

    // Warm dark-walnut indoor gym hardwood floor apron
    ctx.fillStyle = '#4d3525';
    ctx.fillRect(0, 290, W, H - 290);
    for (let py = 292; py < H; py += 14) {
      ctx.fillStyle = (py / 14) % 2 === 0 ? '#543b2a' : '#4a3324';
      ctx.fillRect(0, py, W, 12);
      ctx.fillStyle = 'rgba(20, 12, 8, 0.32)';
      ctx.fillRect(0, py + 12, W, 2);
    }

    // Classic deep pine-teal satin indoor badminton floor with subtle warm sheen
    this.drawBadmintonCourtSurface(ctx, {
      apronFill: '#193632',
      apronBorder: '#122825',
      innerFill: '#234c43',
      innerStripe: '#1f453d',
      lineColor: '#f2ead6',
      glossAlpha: 0.08,
    });

    // Hanging warm golden pendant lamps along top beam casting soft glow cones!
    const lampXs = [210, 480, 750];
    for (const lx of lampXs) {
      // Soft radial downward warm light cone
      const cone = ctx.createRadialGradient(lx, 62, 10, lx, 220, 250);
      cone.addColorStop(0, 'rgba(255, 224, 152, 0.26)');
      cone.addColorStop(0.55, 'rgba(255, 206, 120, 0.08)');
      cone.addColorStop(1, 'rgba(255, 198, 108, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(lx - 260, 22, 520, 420);

      // Floor warm lamp reflection pool
      const floorPool = ctx.createRadialGradient(lx, 398, 14, lx, 398, 140);
      floorPool.addColorStop(0, 'rgba(255, 222, 146, 0.14)');
      floorPool.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = floorPool;
      ctx.beginPath();
      ctx.ellipse(lx, 398, 138, 42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pendant cord & matte brass-wood lampshade
      ctx.fillStyle = '#181412';
      ctx.fillRect(lx - 1, 22, 2, 26);
      ctx.fillStyle = '#3b2e26';
      ctx.fillRect(lx - 18, 48, 36, 8);
      ctx.fillStyle = '#b9884c';
      ctx.fillRect(lx - 14, 44, 28, 4);
      // Warm amber glowing bulb
      ctx.fillStyle = '#ffe59c';
      ctx.fillRect(lx - 8, 56, 16, 5);
      ctx.fillStyle = '#fff9df';
      ctx.fillRect(lx - 4, 56, 8, 4);
    }
  }

  private drawBadmintonCourtSurface(
    ctx: CanvasRenderingContext2D,
    pal: {
      apronFill: string;
      apronBorder: string;
      innerFill: string;
      innerStripe: string;
      lineColor: string;
      glossAlpha: number;
    }
  ): void {
    // Outer mat surround
    const mX = COURT_HALF_LEN + 0.72;
    const mY = COURT_HALF_WID + 0.44;
    this.fillCourtQuad(ctx, -mX, -mY, mX, mY, pal.apronFill, pal.apronBorder, 2);

    // Inner playable court surface
    this.fillCourtQuad(ctx, -COURT_HALF_LEN, -COURT_HALF_WID, COURT_HALF_LEN, COURT_HALF_WID, pal.innerFill);

    // Subtle alternating matte texture bands along X for clear depth reference
    const stripes = [-COURT_HALF_LEN, -LONG_SERVICE_X, -SHORT_SERVICE_X, 0, SHORT_SERVICE_X, LONG_SERVICE_X, COURT_HALF_LEN];
    for (let i = 0; i < stripes.length - 1; i++) {
      if (i % 2 === 1) {
        this.fillCourtQuad(ctx, stripes[i], -COURT_HALF_WID, stripes[i + 1], COURT_HALF_WID, pal.innerStripe);
      }
    }

    // Subtle satin floor specular highlight for indoor night hall
    if (pal.glossAlpha > 0) {
      ctx.save();
      const grad = ctx.createLinearGradient(160, 330, 800, 465);
      grad.addColorStop(0, `rgba(255, 232, 180, ${pal.glossAlpha * 0.4})`);
      grad.addColorStop(0.5, `rgba(255, 240, 200, ${pal.glossAlpha})`);
      grad.addColorStop(1, `rgba(255, 232, 180, ${pal.glossAlpha * 0.35})`);
      this.fillCourtQuad(ctx, -COURT_HALF_LEN, -COURT_HALF_WID, COURT_HALF_LEN, COURT_HALF_WID, grad);
      ctx.restore();
    }

    // Crisp regulation painted court lines
    ctx.save();
    ctx.strokeStyle = pal.lineColor;
    ctx.lineCap = 'square';

    const drawLine3D = (x1: number, y1: number, x2: number, y2: number, w = 2.5) => {
      const p1 = project3D(x1, y1, 0);
      const p2 = project3D(x2, y2, 0);
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(Math.round(p1.sx), Math.round(p1.sy));
      ctx.lineTo(Math.round(p2.sx), Math.round(p2.sy));
      ctx.stroke();
    };

    // Outer boundary (baselines & singles sidelines)
    drawLine3D(-COURT_HALF_LEN, -COURT_HALF_WID, COURT_HALF_LEN, -COURT_HALF_WID, 2.5);
    drawLine3D(-COURT_HALF_LEN, COURT_HALF_WID, COURT_HALF_LEN, COURT_HALF_WID, 3);
    drawLine3D(-COURT_HALF_LEN, -COURT_HALF_WID, -COURT_HALF_LEN, COURT_HALF_WID, 2.8);
    drawLine3D(COURT_HALF_LEN, -COURT_HALF_WID, COURT_HALF_LEN, COURT_HALF_WID, 2.8);

    // Short service lines
    drawLine3D(-SHORT_SERVICE_X, -COURT_HALF_WID, -SHORT_SERVICE_X, COURT_HALF_WID, 2.2);
    drawLine3D(SHORT_SERVICE_X, -COURT_HALF_WID, SHORT_SERVICE_X, COURT_HALF_WID, 2.2);

    // Subtle doubles back service lines (adds authentic badminton court look)
    ctx.globalAlpha = 0.48;
    drawLine3D(-LONG_SERVICE_X, -COURT_HALF_WID, -LONG_SERVICE_X, COURT_HALF_WID, 1.8);
    drawLine3D(LONG_SERVICE_X, -COURT_HALF_WID, LONG_SERVICE_X, COURT_HALF_WID, 1.8);
    ctx.globalAlpha = 1;

    // Center service lines (short service line to baseline on each side)
    drawLine3D(-COURT_HALF_LEN, 0, -SHORT_SERVICE_X, 0, 2.2);
    drawLine3D(SHORT_SERVICE_X, 0, COURT_HALF_LEN, 0, 2.2);

    // Faint net ground shadow tape along x = 0
    ctx.strokeStyle = 'rgba(18, 18, 16, 0.24)';
    drawLine3D(0, -NET_POST_Y, 0, NET_POST_Y, 4);

    ctx.restore();
  }

  private fillCourtQuad(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    fill: string | CanvasGradient,
    stroke?: string,
    lineWidth = 2
  ): void {
    const p0 = project3D(x1, y1, 0);
    const p1 = project3D(x2, y1, 0);
    const p2 = project3D(x2, y2, 0);
    const p3 = project3D(x1, y2, 0);
    ctx.beginPath();
    ctx.moveTo(Math.round(p0.sx), Math.round(p0.sy));
    ctx.lineTo(Math.round(p1.sx), Math.round(p1.sy));
    ctx.lineTo(Math.round(p2.sx), Math.round(p2.sy));
    ctx.lineTo(Math.round(p3.sx), Math.round(p3.sy));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  private drawPixelCloud(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    topCol: string,
    botCol: string
  ): void {
    const s = Math.round(6 * scale);
    ctx.fillStyle = botCol;
    ctx.fillRect(cx - s * 4, cy + s, s * 8, s * 2);
    ctx.fillStyle = topCol;
    ctx.fillRect(cx - s * 5, cy, s * 10, s * 2);
    ctx.fillRect(cx - s * 3, cy - s, s * 6, s * 2);
    ctx.fillRect(cx - s, cy - s * 2, s * 3, s);
  }

  private fillPixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    const step = 4;
    for (let dy = -r; dy <= r; dy += step) {
      const span = Math.sqrt(Math.max(0, r * r - dy * dy));
      const w = Math.max(step, Math.round((span * 2) / step) * step);
      ctx.fillRect(Math.round(cx - w * 0.5), Math.round(cy + dy), w, step);
    }
  }

  // =========================================================================
  // ANIMATED COURT AMBIENCE
  // =========================================================================

  private drawCourtAmbient(
    ctx: CanvasRenderingContext2D,
    court: BadmintonCourtId,
    timeSec: number
  ): void {
    if (court === 'courtyard') {
      // Drifting warm golden sunlit pollen motes
      ctx.fillStyle = 'rgba(255, 244, 198, 0.55)';
      for (let i = 0; i < 12; i++) {
        const px = ((i * 89 + timeSec * (11 + (i % 4) * 3)) % (BADMINTON_CANVAS_W + 20)) - 10;
        const py = 74 + ((i * 47) % 190) + Math.sin(timeSec * 1.4 + i) * 7;
        ctx.fillRect(Math.round(px), Math.round(py), 3, 3);
      }
    } else if (court === 'seaside') {
      // Shimmering pixel ocean wave glints
      for (let i = 0; i < 18; i++) {
        const waveShift = Math.sin(timeSec * 2.1 + i * 1.3) * 10;
        const wx = ((i * 63 + 22) % (BADMINTON_CANVAS_W - 40)) + waveShift;
        const wy = 212 + (i % 5) * 11;
        const alpha = 0.25 + 0.4 * Math.max(0, Math.sin(timeSec * 2.8 + i * 1.9));
        ctx.fillStyle = `rgba(255, 252, 240, ${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(wx), Math.round(wy), 10 + (i % 3) * 4, 2);
      }
    } else {
      // Night hall: subtle warm dust motes inside the 3 pendant lamp beams
      const lampXs = [210, 480, 750];
      for (let i = 0; i < 12; i++) {
        const lx = lampXs[i % 3];
        const mx = lx + Math.sin(timeSec * 0.8 + i * 2.1) * 44;
        const my = 80 + ((i * 33 + timeSec * 7) % 165);
        const a = 0.22 + 0.25 * Math.sin(timeSec * 2.0 + i);
        ctx.fillStyle = `rgba(255, 232, 168, ${a.toFixed(2)})`;
        ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
      }
    }
  }

  // =========================================================================
  // GROUND SHADOWS & PREDICTED LANDING RETICLE
  // =========================================================================

  private drawGroundIndicators(ctx: CanvasRenderingContext2D, frame: BadmintonRenderFrame): void {
    // Player shadows
    for (const p of [frame.host, frame.guest]) {
      const g = project3D(p.x, p.y, 0);
      const airShrink = clamp(1 - p.z * 0.24, 0.56, 1.0);
      const rx = Math.round(23 * g.scale * airShrink);
      const ry = Math.round(8 * g.scale * airShrink);
      ctx.fillStyle = 'rgba(18, 16, 14, 0.34)';
      ctx.beginPath();
      ctx.ellipse(Math.round(g.sx), Math.round(g.groundY), rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle floor stamina bar under player ONLY when stamina < 96%
      if (p.stamina < 96) {
        const bw = 38;
        const bh = 4;
        const bx = Math.round(g.sx - bw * 0.5);
        const by = Math.round(g.groundY + ry + 5);
        const ratio = clamp(p.stamina / 100, 0, 1);
        ctx.fillStyle = 'rgba(24, 18, 14, 0.68)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle =
          ratio < 0.22 ? '#e8685c' : ratio < 0.48 ? '#f0b859' : '#80d8a8';
        ctx.fillRect(bx, by, Math.round(bw * ratio), bh);
      }
    }

    // Shuttle ground shadow + predicted landing circle
    const s = frame.shuttle;
    if (s.inPlay && !s.waitingServe) {
      // Direct ground shadow beneath shuttlecock
      const sg = project3D(s.x, s.y, 0);
      const heightFade = clamp(1 - s.z / 7.5, 0.26, 0.9);
      const sr = clamp(9 * sg.scale * (1 - s.z * 0.08), 3.5, 9.5);
      ctx.fillStyle = `rgba(14, 14, 12, ${(0.42 * heightFade).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(Math.round(sg.sx), Math.round(sg.groundY), sr, sr * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      // Predicted landing circle ring (clear, crisp ground drop marker!)
      const lg = project3D(s.predX, s.predY, 0);
      const urgency = clamp(1 - s.predTimeLeft / 1.4, 0.15, 1.0);
      const ringRx = Math.round((13 + (1 - urgency) * 10) * lg.scale);
      const ringRy = Math.round(ringRx * 0.45);
      const ringColor = s.predInBounds
        ? frame.court === 'nighthall'
          ? `rgba(255, 232, 152, ${(0.48 + urgency * 0.42).toFixed(2)})`
          : `rgba(255, 248, 220, ${(0.52 + urgency * 0.4).toFixed(2)})`
        : `rgba(242, 120, 102, ${(0.5 + urgency * 0.38).toFixed(2)})`;

      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      if (!s.predInBounds) {
        ctx.setLineDash([5, 4]);
      }
      ctx.beginPath();
      ctx.ellipse(Math.round(lg.sx), Math.round(lg.groundY), ringRx, ringRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner landing crosshair dot
      ctx.setLineDash([]);
      ctx.fillStyle = ringColor;
      ctx.beginPath();
      ctx.ellipse(Math.round(lg.sx), Math.round(lg.groundY), 3, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // =========================================================================
  // FINE PIXEL-MESH NET WITH ELASTIC SPRING SHAKE
  // =========================================================================

  private drawNetPost(ctx: CanvasRenderingContext2D, y: number, court: BadmintonCourtId): void {
    const bot = project3D(0, y, 0);
    const top = project3D(0, y, NET_HEIGHT + 0.08);
    const w = Math.max(4, Math.round(5 * bot.scale));

    ctx.fillStyle = court === 'seaside' ? '#cfc4b2' : '#3a3430';
    ctx.fillRect(Math.round(top.sx - w * 0.5), Math.round(top.sy), w, Math.round(bot.sy - top.sy));
    ctx.fillStyle = court === 'seaside' ? '#f5efe2' : '#6e645c';
    ctx.fillRect(Math.round(top.sx - w * 0.5), Math.round(top.sy), Math.max(1, Math.floor(w * 0.4)), Math.round(bot.sy - top.sy));

    // Post base cap
    ctx.fillStyle = '#25211f';
    ctx.fillRect(Math.round(bot.sx - w), Math.round(bot.sy - 3), w * 2, 4);
  }

  private drawNetSegment(
    ctx: CanvasRenderingContext2D,
    y0: number,
    y1: number,
    ripple: NetRippleState,
    court: BadmintonCourtId
  ): void {
    const evalOffsetX = (y: number, z: number): number => {
      if (ripple.amp <= 0.004) return 0;
      const distY = Math.abs(y - ripple.impactY);
      const spatial = Math.exp(-distY * 0.72);
      const heightFactor = clamp((z - NET_BOTTOM_Z) / (NET_HEIGHT - NET_BOTTOM_Z), 0.15, 1);
      return (
        Math.sin(ripple.phase - distY * 2.2) *
        ripple.amp *
        0.16 *
        spatial *
        heightFactor *
        ripple.impactDir
      );
    };

    const t0 = project3D(evalOffsetX(y0, NET_HEIGHT), y0, NET_HEIGHT);
    const t1 = project3D(evalOffsetX(y1, NET_HEIGHT), y1, NET_HEIGHT);
    const b0 = project3D(evalOffsetX(y0, NET_BOTTOM_Z), y0, NET_BOTTOM_Z);
    const b1 = project3D(evalOffsetX(y1, NET_BOTTOM_Z), y1, NET_BOTTOM_Z);

    // Subtle translucent net dark body backdrop
    ctx.fillStyle = court === 'nighthall' ? 'rgba(18, 26, 36, 0.34)' : 'rgba(28, 30, 28, 0.24)';
    ctx.beginPath();
    ctx.moveTo(t0.sx, t0.sy);
    ctx.lineTo(t1.sx, t1.sy);
    ctx.lineTo(b1.sx, b1.sy);
    ctx.lineTo(b0.sx, b0.sy);
    ctx.closePath();
    ctx.fill();

    // Fine pixel horizontal net cords (5 rows)
    ctx.strokeStyle = court === 'nighthall' ? 'rgba(220, 230, 232, 0.42)' : 'rgba(244, 240, 232, 0.46)';
    ctx.lineWidth = 1;
    const rows = 5;
    for (let r = 0; r <= rows; r++) {
      const f = r / rows;
      const lx = t0.sx + (b0.sx - t0.sx) * f;
      const ly = t0.sy + (b0.sy - t0.sy) * f;
      const rx = t1.sx + (b1.sx - t1.sx) * f;
      const ry = t1.sy + (b1.sy - t1.sy) * f;
      ctx.beginPath();
      ctx.moveTo(Math.round(lx), Math.round(ly));
      ctx.lineTo(Math.round(rx), Math.round(ry));
      ctx.stroke();
    }

    // Fine pixel vertical net strands (2 per segment = 24 crisp strands across court!)
    const cols = 2;
    for (let c = 0; c <= cols; c++) {
      const f = c / cols;
      const ux = t0.sx + (t1.sx - t0.sx) * f;
      const uy = t0.sy + (t1.sy - t0.sy) * f;
      const dx = b0.sx + (b1.sx - b0.sx) * f;
      const dy = b0.sy + (b1.sy - b0.sy) * f;
      ctx.beginPath();
      ctx.moveTo(Math.round(ux), Math.round(uy));
      ctx.lineTo(Math.round(dx), Math.round(dy));
      ctx.stroke();
    }

    // Crisp white top net tape band
    ctx.strokeStyle = '#f8f4ea';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(Math.round(t0.sx), Math.round(t0.sy));
    ctx.lineTo(Math.round(t1.sx), Math.round(t1.sy));
    ctx.stroke();
  }

  // =========================================================================
  // VILLA PIXEL CHARACTER + BADMINTON RACKET (5 SKINS)
  // =========================================================================

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: BadmintonPlayer3D,
    frame: BadmintonRenderFrame
  ): void {
    const pos = project3D(p.x, p.y, p.z);
    const baseScale = pos.scale;
    const drawW = Math.round(78 * baseScale);
    const drawH = Math.round(98 * baseScale);

    // Subtle footwork squash & stretch
    let scaleX = 1;
    let scaleY = 1;
    let tilt = 0;

    if (p.z > 0.04) {
      // Athletic airborne jump stretch
      scaleX = 0.94;
      scaleY = 1.07;
      tilt = p.facing * (p.swingTimer > 0 ? 0.12 : -0.06);
    } else if (p.landSquash > 0) {
      scaleX = 1 + p.landSquash * 0.1;
      scaleY = 1 - p.landSquash * 0.09;
    } else if (p.lungeTimer > 0) {
      const l = p.lungeTimer / 0.24;
      scaleX = 1 + l * 0.08;
      scaleY = 1 - l * 0.06;
      tilt = p.facing * 0.18 * l;
    } else if (Math.hypot(p.vx, p.vy) > 0.4) {
      tilt = clamp(p.vx * 0.018, -0.1, 0.1);
    }

    ctx.save();
    ctx.translate(Math.round(pos.sx), Math.round(pos.sy));

    // Draw subtle ground indicator ring under local player so you never lose yourself
    if (p.slot === frame.localSlot) {
      const groundDeltaY = pos.groundY - pos.sy;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 238, 170, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, Math.round(groundDeltaY), Math.round(22 * baseScale), Math.round(8 * baseScale), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(tilt);
    ctx.scale(scaleX, scaleY);

    // Render Villa player pixel sprite sheet (Row 2 = Right, Row 6 = Left)
    const sheet = frame.getPreviewSpriteCanvas?.(p.character, p.costume, p.parts);
    const col = p.z > 0.05 ? 1 : Math.floor(p.walkCycle) % 4;
    const row = p.facing === 1 ? 2 : 6;

    if (sheet) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sheet,
        col * 64,
        row * 80,
        64,
        80,
        Math.round(-drawW * 0.5),
        Math.round(-drawH + 9 * baseScale),
        drawW,
        drawH
      );
    } else {
      ctx.fillStyle = p.slot === 'host' ? '#e8a87c' : '#8cb8dc';
      ctx.fillRect(-16, -66, 32, 64);
    }

    // Draw crisp pixel-art badminton racket in hand + subtle skin-colored swing arc!
    this.drawPlayerRacket(ctx, p, baseScale, frame.timeSec);

    ctx.restore();

    // Serve prompt pill gently floating above server when waiting to serve
    if (frame.showServePrompt && frame.servePromptSlot === p.slot && p.slot === frame.localSlot) {
      const bob = Math.sin(frame.timeSec * 5.2) * 3;
      const py = Math.round(pos.sy - drawH - 12 + bob);
      const text = '轻 / 远 / 杀 发球';
      ctx.save();
      ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(text).width + 16;
      ctx.fillStyle = 'rgba(38, 25, 17, 0.84)';
      ctx.strokeStyle = '#f5d48e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(Math.round(pos.sx - tw * 0.5), py - 11, Math.round(tw), 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, Math.round(pos.sx), py + 0.5);
      ctx.restore();
    }
  }

  private drawPlayerRacket(
    ctx: CanvasRenderingContext2D,
    p: BadmintonPlayer3D,
    scale: number,
    timeSec: number
  ): void {
    const skin = BADMINTON_RACKETS[p.racketSkin] ?? BADMINTON_RACKETS.wood;
    const f = p.facing;
    const handX = Math.round(f * 15 * scale);
    const handY = Math.round(-36 * scale);

    // Compute clean racket angle through idle ready vs active swing
    let angle = f === 1 ? -0.68 : Math.PI + 0.68;
    let swingProgress = -1;

    if (p.swingTimer > 0 && p.swingDuration > 0) {
      swingProgress = 1 - p.swingTimer / p.swingDuration; // 0 -> 1
      const isOverhead =
        p.swingKind === 'smash' ||
        p.swingKind === 'jump_smash' ||
        p.swingKind === 'jump_slice' ||
        p.swingKind === 'far';
      const startAng = isOverhead ? -2.35 : 0.72;
      const endAng = isOverhead ? 0.62 : -1.22;
      // Fast snap through impact, gentle follow-through
      const eased = 1 - Math.pow(1 - clamp(swingProgress * 1.45, 0, 1), 3);
      const localAng = startAng + (endAng - startAng) * eased;
      angle = f === 1 ? localAng : Math.PI - localAng;

      // Subtle slender swing motion arc tinted by racket skin!
      if (swingProgress < 0.68) {
        const arcAlpha = (1 - swingProgress / 0.68) * (p.swingSweet ? 0.92 : 0.68);
        ctx.save();
        ctx.translate(handX, handY);
        ctx.globalAlpha = arcAlpha;
        const radius = 38 * scale;
        const a0 = f === 1 ? startAng : Math.PI - startAng;
        const a1 = angle;
        const ccw = (f === 1 && endAng < startAng) || (f === -1 && endAng > startAng);

        ctx.strokeStyle = skin.arcOuter;
        ctx.lineWidth = (p.swingSweet ? 7 : 5) * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, radius, a0, a1, ccw);
        ctx.stroke();

        ctx.strokeStyle = p.swingSweet ? '#fff9df' : skin.arcCore;
        ctx.lineWidth = (p.swingSweet ? 2.6 : 1.8) * scale;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 1.5 * scale, a0, a1, ccw);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Gentle alive ready-stance bob
      const bob = Math.sin(timeSec * 4.2 + (p.slot === 'host' ? 0 : 1.7)) * 0.06;
      angle += f * bob;
    }

    // Draw crisp badminton racket geometry aligned to hand
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(angle);

    const gripLen = Math.round(11 * scale);
    const shaftLen = Math.round(17 * scale);
    const headRx = Math.round(10.5 * scale);
    const headRy = Math.round(7.5 * scale);
    const headCx = gripLen + shaftLen + headRx - 1;

    // Handle grip
    ctx.fillStyle = skin.gripColor;
    ctx.fillRect(0, -2, gripLen, 4);
    // Subtle grip wrap pixel notch
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(Math.round(gripLen * 0.35), -2, 1, 4);
    ctx.fillRect(Math.round(gripLen * 0.7), -2, 1, 4);

    // Slender shaft
    ctx.fillStyle = skin.shaftColor;
    ctx.fillRect(gripLen, -1, shaftLen, 2.2);

    // T-joint collar
    ctx.fillStyle = skin.tJointColor;
    ctx.fillRect(gripLen + shaftLen - 2, -2.5, 4, 5);

    // Subtle pixel string bed inside oval frame
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(headCx, 0, headRx - 1.5, headRy - 1.5, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = skin.stringColor;
    ctx.lineWidth = 1;
    for (let sx = -headRx; sx <= headRx; sx += 4) {
      ctx.beginPath();
      ctx.moveTo(headCx + sx, -headRy);
      ctx.lineTo(headCx + sx, headRy);
      ctx.stroke();
    }
    for (let sy = -headRy; sy <= headRy; sy += 3.5) {
      ctx.beginPath();
      ctx.moveTo(headCx - headRx, sy);
      ctx.lineTo(headCx + headRx, sy);
      ctx.stroke();
    }
    ctx.restore();

    // Oval racket frame with crisp accent highlight
    ctx.strokeStyle = skin.frameColor;
    ctx.lineWidth = Math.max(2, 2.6 * scale);
    ctx.beginPath();
    ctx.ellipse(headCx, 0, headRx, headRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Frame accent trim (top/outer arc — looks especially striking on cyan_night & sunset!)
    ctx.strokeStyle = skin.frameAccent;
    ctx.lineWidth = Math.max(1.2, 1.5 * scale);
    ctx.beginPath();
    ctx.ellipse(headCx, 0, headRx, headRy, 0, -0.95, 0.95);
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // FEATHERED SHUTTLECOCK & CLEAN SWEET-SPOT STREAMLINE
  // =========================================================================

  private drawShuttleAndTrail(ctx: CanvasRenderingContext2D, s: BadmintonShuttle3D): void {
    // 1. Clean slender streamline trail (white / pale-gold on Sweet Spot or Smash)
    if (s.trail.length >= 2 && s.inPlay && !s.waitingServe) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < s.trail.length; i++) {
        const a = s.trail[i - 1];
        const b = s.trail[i];
        const pA = project3D(a.x, a.y, a.z);
        const pB = project3D(b.x, b.y, b.z);
        const frac = i / s.trail.length;
        const life = clamp(1 - b.age / (b.sweet ? 0.24 : 0.14), 0, 1);
        const alpha = frac * life * (b.sweet ? 0.78 : b.smash ? 0.56 : 0.24);
        if (alpha <= 0.02) continue;

        ctx.strokeStyle = b.sweet
          ? `rgba(255, 248, 212, ${alpha.toFixed(2)})`
          : `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = (b.sweet ? 3.8 : b.smash ? 2.8 : 1.6) * frac * pB.scale;
        ctx.beginPath();
        ctx.moveTo(pA.sx, pA.sy);
        ctx.lineTo(pB.sx, pB.sy);
        ctx.stroke();

        // Extra ultra-thin bright white core on Sweet Spot
        if (b.sweet && frac > 0.35) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(2)})`;
          ctx.lineWidth = 1.4 * frac * pB.scale;
          ctx.beginPath();
          ctx.moveTo(pA.sx, pA.sy);
          ctx.lineTo(pB.sx, pB.sy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2. Feathered shuttlecock oriented along its 2.5D velocity vector
    const pos = project3D(s.x, s.y, s.z);
    const nextPos = project3D(s.x + s.vx * 0.03, s.y + s.vy * 0.03, s.z + s.vz * 0.03);
    const speed = Math.hypot(s.vx, s.vy, s.vz);
    const angle =
      speed > 0.4
        ? Math.atan2(nextPos.sy - pos.sy, nextPos.sx - pos.sx)
        : s.serverSlot === 'host'
          ? -0.45
          : Math.PI + 0.45;
    const sc = clamp(pos.scale, 0.82, 1.2);

    ctx.save();
    ctx.translate(Math.round(pos.sx), Math.round(pos.sy));
    ctx.rotate(angle);

    // Subtle crisp outline halo so shuttle always reads sharply against bright clouds or dark night rafters
    ctx.fillStyle = 'rgba(26, 20, 16, 0.55)';
    ctx.beginPath();
    ctx.moveTo(5.5 * sc, 0);
    ctx.lineTo(-9.5 * sc, -5.8 * sc);
    ctx.lineTo(-9.5 * sc, 5.8 * sc);
    ctx.closePath();
    ctx.fill();

    // Feather skirt cone (white ivory feathers trailing behind cork)
    ctx.fillStyle = '#fcfaf2';
    ctx.beginPath();
    ctx.moveTo(1.5 * sc, -1.5 * sc);
    ctx.lineTo(-8.5 * sc, -4.8 * sc);
    ctx.lineTo(-7.2 * sc, 0);
    ctx.lineTo(-8.5 * sc, 4.8 * sc);
    ctx.lineTo(1.5 * sc, 1.5 * sc);
    ctx.closePath();
    ctx.fill();

    // Feather rib accents
    ctx.strokeStyle = '#d4ccb8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-7.5 * sc, -2.2 * sc);
    ctx.moveTo(0, 0);
    ctx.lineTo(-7.5 * sc, 2.2 * sc);
    ctx.stroke();

    // Classic red-gold cork collar band
    ctx.fillStyle = s.lastSweet ? '#e8b948' : '#c95648';
    ctx.fillRect(Math.round(0.5 * sc), Math.round(-2.6 * sc), Math.max(2, Math.round(2 * sc)), Math.round(5.2 * sc));

    // Rounded ivory cork tip at leading nose
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(3.4 * sc, 0, 3.0 * sc, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // SPARKS & MINIMAL TACTICAL POPUPS
  // =========================================================================

  private drawSparks(ctx: CanvasRenderingContext2D, sparks: BadmintonSpark[]): void {
    for (const sp of sparks) {
      const life = clamp(1 - sp.age / sp.maxAge, 0, 1);
      if (life <= 0) continue;
      const p = project3D(sp.x, sp.y, sp.z);
      const sz = Math.max(2, Math.round(sp.size * life * p.scale));
      ctx.save();
      ctx.globalAlpha = life;
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(p.sx - sz * 0.5), Math.round(p.sy - sz * 0.5), sz, sz);
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D, popups: BadmintonPopup[]): void {
    for (const pop of popups) {
      const life = clamp(1 - pop.age / pop.maxAge, 0, 1);
      if (life <= 0) continue;
      const p = project3D(pop.x, pop.y, pop.z);
      const rise = pop.age * 28;
      const alpha = life < 0.3 ? life / 0.3 : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(Math.round(p.sx), Math.round(p.sy - rise));
      const fontSize = Math.round(14 * pop.scale);
      ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = pop.stroke;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);

      if (pop.subText) {
        ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.lineWidth = 2.8;
        ctx.strokeText(pop.subText, 0, 15);
        ctx.fillStyle = '#fff8e6';
        ctx.fillText(pop.subText, 0, 15);
      }
      ctx.restore();
    }
  }
}
