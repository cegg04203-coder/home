import {
  formatFloorCode,
  getFloorOrder,
  type CharacterId,
  type CostumeId,
  type Dir8,
  type EmoteId,
  type FloorId,
  type FurnitureInstance,
  type HeldItem,
  type OutfitParts,
  type Painting,
  type PlayerState,
  type TimeOfDay,
  type Vec2,
  type WeatherType,
  type WorldSyncState,
} from '../types';
import {
  drawGardenPlot,
  drawGreenhouseGlassOverlay,
  drawPortalMat,
  drawYardCampfire,
  drawYardSateGrill,
  drawYardGate,
  drawYardKoiPondDynamic,
  drawYardLantern,
  drawYardLogBench,
  drawYardStaticShell,
  drawYardSwing,
  drawYardSwingRopesFront,
  getYardSwingMotion,
  drawYardTree,
} from './yardRenderer';
import {
  drawFirefliesOverlay,
  drawFishingSpotPost,
  drawLakeArchGate,
  drawLakeStaticShell,
  drawLakeWaterAndReedsDynamic,
  drawOldTreeHollow,
  drawPicnicBasket,
} from './lakeRenderer';
import {
  drawPixelScooter,
  drawRoadDynamicOcean,
  drawRoadFlowerBox,
  drawRoadGarage,
  drawRoadPalmTree,
  drawRoadSateWarung,
  drawRoadStartPost,
  drawRoadStaticShell,
  drawRoadStreetLamp,
} from './roadRenderer';
import { drawMiniPiglet, drawPigPen, drawPigSniffMound } from './pigletRenderer';
import { drawCustomChristmasTree } from './xmasTreeRenderer';
import { createDefaultTreeConfig } from '../data/xmasTreeData';
import type { LoadedAssets } from './assetLoader';
import { CostumeSpriteBaker, drawPixelHat, resolveOutfitParts } from './costumeBaker';
import { drawPixelFood } from './foodRenderer';
import {
  drawAromaCandles,
  drawBathScreen,
  drawBathShower,
  drawBathVanity,
  drawBathrobeRack,
  drawCantileverPoolFrontGlass,
  drawHinokiTub,
  drawHinokiTubFrontRim,
  drawLaundryBasket,
  drawPlanterBox,
  drawPoolDynamic,
  drawPoolLadder,
  drawPoolLounger,
  drawPoolSideTable,
  drawPoolUmbrella,
  drawSwimRing,
} from './bathPoolRenderer';
import {
  drawCellarWorkbench,
  drawGymDumbbellRack,
  drawGymKettlebells,
  drawGymPullupBar,
  drawGymScreen,
  drawGymSideCabinet,
  drawGymSquatRack,
  drawGymTreadmill,
  drawGymYogaMat,
  drawStudyReadingLamp,
  drawVintageGreenBookshelf,
  drawWineBarrel,
} from './gymRenderer';
import {
  drawGameHallNpcBody,
  drawGameHallNpcSignboard,
  drawGameRoomDynamicDecor,
  drawGameRoomStaticShell,
} from './gameRoomRenderer';
import type { GameHallLaunchId } from '../data/gameHallCatalog';
import { getFloorMap, isPointInPool, type FloorMapConfig, type FloorZoneRect } from '../data/villaMaps';
import { getChristmasFestivalPhase, isChristmasActive, type FestivalPhase } from '../systems/calendar';
import { isLunarFestival, type ActiveFestival } from '../systems/newYear';
import {
  drawNewYearAngpaoPouch,
  drawNewYearFireworkTube,
  drawNewYearFortuneTube,
  drawNewYearLivingRoomDecor,
  drawNewYearWishJar,
  drawNewYearYardDecor,
  drawTangerineFruitPlate,
} from './newYearRenderer';
import { MAP_COLS, MAP_ROWS, TILE_H, TILE_W, WALL_HEIGHT, tileToIso } from './iso';

const DIR_ROW_INDEX: Record<Dir8, number> = {
  S: 0,
  SW: 1,
  W: 2,
  NW: 3,
  N: 4,
  NE: 5,
  E: 6,
  SE: 7,
};

const EMOTE_EMOJI: Record<EmoteId, string> = {
  heart: '❤️',
  happy: '😊',
  coffee: '☕',
  sleepy: '💤',
  music: '🎵',
};

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind:
    | 'heart'
    | 'sparkle'
    | 'confetti'
    | 'zzz'
    | 'star'
    | 'snowflake'
    | 'firework'
    | 'note'
    | 'steam'
    | 'bubble'
    | 'ripple'
    | 'splash';
  color?: string;
  noteChar?: string;
  size?: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface ScreenBox {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

interface DrawnCharMeta {
  player: PlayerState;
  box: ScreenBox;
  drawSprite: (targetCtx: CanvasRenderingContext2D) => void;
}

export interface ElevatorVisualState {
  doorOpen: number; // 0 = closed, 1 = open
  moving: boolean;
  fromFloor: FloorId;
  toFloor: FloorId;
  displayFloor: FloorId;
}

export class VillaRenderer {
  private assets: LoadedAssets;
  public costumeBaker = new CostumeSpriteBaker();
  public camX = 0;
  public camY = 0;
  public zoom = 1.92;
  public fadeAlpha = 0;
  public showerOn4F = true;

  public elevatorVis: ElevatorVisualState = {
    doorOpen: 0,
    moving: false,
    fromFloor: 1,
    toFloor: 1,
    displayFloor: 1,
  };

  private weatherDrops: Array<{ x: number; y: number; speed: number; len: number; drift: number }> = [];
  public particles: Particle[] = [];
  private shootingStars: ShootingStar[] = [];

  private paintingCanvasCache = new Map<string, HTMLCanvasElement>();
  private staticLayerCanvas: HTMLCanvasElement | null = null;
  private staticLayerKey = '';

  // Smoothly interpolated ambient tint & lamp boost for graceful Day/Dusk/Night & B1 transitions
  private curTint = { r: 255, g: 240, b: 205, a: 0 };
  private curLampBoost = 0.22;
  private lightingInitialized = false;
  private shakeUntil = 0;
  private shakeAmp = 0;

  public triggerScreenShake(ms = 260, amp = 5.5): void {
    this.shakeUntil = Math.max(this.shakeUntil, performance.now() + ms);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  public panCameraBy(dxScreen: number, dyScreen: number, viewW: number, viewH: number): void {
    this.camX -= dxScreen / this.zoom;
    this.camY -= dyScreen / this.zoom;
    this.clampCameraToInterior(viewW, viewH);
  }

  constructor(assets: LoadedAssets) {
    this.assets = assets;

    for (let i = 0; i < 140; i++) {
      this.weatherDrops.push({
        x: Math.random() * 2000 - 1000,
        y: Math.random() * 1400 - 300,
        speed: 0.75 + Math.random() * 0.65,
        len: 8 + Math.random() * 10,
        drift: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Minimum zoom dynamically guaranteed so all 4 viewport corners stay strictly INSIDE
   * the villa's walls & warm wooden interior diamond (zero outside green/blue void edges!).
   */
  public getMinZoom(viewW: number, viewH: number): number {
    // Diamond span along u = x/2 + y and v = -x/2 + y is [ -WALL_HEIGHT .. 768 ] = 944 units.
    // To keep hw + 2*hh <= 880, zoom must be >= (viewW * 0.5 + viewH) / 880.
    return Math.max(1.5, (viewW * 0.5 + viewH) / 870);
  }

  public clampZoom(nextZoom: number, viewW: number, viewH: number): number {
    const minZ = this.getMinZoom(viewW, viewH);
    const maxZ = Math.max(minZ + 0.9, 2.7);
    return Math.max(minZ, Math.min(maxZ, nextZoom));
  }

  /**
   * Strictly clamp (camX, camY) inside the isometric interior diamond + back-wall envelope
   * so the camera NEVER reveals outside margins or raw background edges.
   */
  public clampCameraToInterior(viewW: number, viewH: number): void {
    this.zoom = this.clampZoom(this.zoom, viewW, viewH);
    const hh = viewH / (2 * this.zoom);
    // Keep camera smoothly bounded inside the warm interior footprint while allowing
    // full visual reachability of far-left kitchen counters, far-right windows & terraces!
    const uMin = -WALL_HEIGHT + hh * 0.42 + 12;
    const uMax = MAP_COLS * TILE_H - hh * 0.42;
    const vMin = -WALL_HEIGHT + hh * 0.42 + 12;
    const vMax = MAP_ROWS * TILE_H - hh * 0.42;

    let u = this.camX * 0.5 + this.camY;
    let v = -this.camX * 0.5 + this.camY;

    u = Math.max(uMin, Math.min(uMax, u));
    v = Math.max(vMin, Math.min(vMax, v));

    this.camX = u - v;
    this.camY = (u + v) * 0.5;
  }

  public snapCameraTo(player: PlayerState, viewW = window.innerWidth, viewH = window.innerHeight): void {
    const iso = tileToIso(player.x, player.y);
    this.camX = iso.x;
    this.camY = iso.y - 42;
    this.clampCameraToInterior(viewW, viewH);
  }

  public updateCamera(player: PlayerState, dt: number, viewW: number, viewH: number): void {
    const iso = tileToIso(player.x, player.y);
    const targetX = iso.x;
    const targetY = iso.y - 42;
    const smooth = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetX - this.camX) * smooth;
    this.camY += (targetY - this.camY) * smooth;
    this.clampCameraToInterior(viewW, viewH);
  }

  public screenToWorldIso(clientX: number, clientY: number, canvas: HTMLCanvasElement): Vec2 {
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left - rect.width * 0.5;
    const cy = clientY - rect.top - rect.height * 0.5;
    return {
      x: cx / this.zoom + this.camX,
      y: cy / this.zoom + this.camY,
    };
  }

  private drawPillowBasket(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const x = Math.round(iso.x);
    const y = Math.round(iso.y);
    ctx.save();
    // Soft ground shadow
    ctx.fillStyle = 'rgba(46,28,16,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      ctx.strokeStyle = 'rgba(255,222,128,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, y + 3, 27, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Woven rattan basket body
    ctx.fillStyle = '#c48f56';
    ctx.strokeStyle = '#734a26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 14);
    ctx.lineTo(x + 18, y - 14);
    ctx.lineTo(x + 14, y + 4);
    ctx.quadraticCurveTo(x, y + 9, x - 14, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Basket weave lines
    ctx.strokeStyle = 'rgba(115,74,38,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 8);
    ctx.lineTo(x + 16, y - 8);
    ctx.moveTo(x - 15, y - 2);
    ctx.lineTo(x + 15, y - 2);
    ctx.stroke();

    // Piled pastel fluffy pillows poking out of basket!
    const bob = Math.sin(timeSec * 2.6) * 0.8;
    // Left blush pillow
    ctx.save();
    ctx.translate(x - 9, y - 21 + bob);
    ctx.rotate(-0.28);
    ctx.fillStyle = '#ffe1eb';
    ctx.strokeStyle = '#d48ca6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11, -8, 22, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Right sky-cream pillow
    ctx.save();
    ctx.translate(x + 9, y - 22 - bob);
    ctx.rotate(0.24);
    ctx.fillStyle = '#e6f5ff';
    ctx.strokeStyle = '#82b6d9';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11, -8, 22, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Front warm cream pillow
    ctx.save();
    ctx.translate(x, y - 17);
    ctx.fillStyle = '#fff9eb';
    ctx.strokeStyle = '#d9a468';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-12, -7, 24, 15, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Gentle floating feather sparkle above basket
    const fy = y - 35 + Math.sin(timeSec * 3.4) * 3;
    ctx.fillStyle = highlighted ? '#fff6a8' : 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(timeSec * 2.2) * 5, fy, 4.5, 2, 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return { x: x - 24, y: y - 36, w: 48, h: 46, footY: y + 6 };
  }

  public getPreviewSpriteCanvas(
    character: CharacterId,
    costume: CostumeId,
    parts?: Partial<OutfitParts> | null
  ): HTMLCanvasElement {
    const raw = this.assets.charWalk[character];
    return this.costumeBaker.getSheet(character, costume, 'walk', raw, parts);
  }

  public getCatSpriteImage(): HTMLImageElement | null {
    return this.assets.furniture['cat'] ?? null;
  }

  public spawnBurst(tx: number, ty: number, kind: Particle['kind'], count = 7): void {
    const iso = tileToIso(tx, ty);
    const confettiPalette = ['#f28c6b', '#f6c85f', '#7cb686', '#83b8d6', '#e68fb4'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: iso.x + (Math.random() - 0.5) * 34,
        y: iso.y - 38 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * (kind === 'confetti' ? 75 : 26),
        vy: kind === 'confetti' ? -55 - Math.random() * 50 : -24 - Math.random() * 22,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.85,
        kind,
        color: confettiPalette[i % confettiPalette.length],
      });
    }
  }

  /** Lightweight festive pixel sparkler & overhead mini-firework bursts */
  public spawnFireworkShow(tx: number, ty: number): void {
    const iso = tileToIso(tx, ty);
    const bursts: Array<{ ox: number; oy: number; colors: string[] }> = [
      { ox: 0, oy: -125, colors: ['#ffe57f', '#ff8c66', '#fff9db'] },
      { ox: -54, oy: -152, colors: ['#ff7878', '#ffd966', '#ffffff'] },
      { ox: 56, oy: -144, colors: ['#7de0a8', '#ffe382', '#9cd8ff'] },
    ];
    for (const b of bursts) {
      const n = 18;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const spd = 34 + Math.random() * 58;
        this.particles.push({
          x: iso.x + b.ox,
          y: iso.y + b.oy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 14,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.55,
          kind: 'firework',
          color: b.colors[i % b.colors.length],
        });
      }
    }
    // Sparkler fountain right above the stand
    this.spawnBurst(tx, ty, 'star', 8);
  }

  public spawnShootingStar(): void {
    const origin = tileToIso(19.5, 9.0);
    this.shootingStars.push({
      x: origin.x + 120 + Math.random() * 90,
      y: origin.y - 160 - Math.random() * 50,
      vx: -230 - Math.random() * 80,
      vy: 95 + Math.random() * 40,
      life: 0,
      maxLife: 1.15,
    });
  }

  public updateLighting(dt: number, floor: FloorId, tod: TimeOfDay, snap = false): void {
    const target =
      floor === 'gameroom'
        ? { r: 24, g: 16, b: 38, a: 0.14, lamp: 0.85 }
        : floor === 0
        ? { r: 28, g: 17, b: 14, a: 0.34, lamp: 0.96 }
        : tod === 'night'
          ? { r: 18, g: 28, b: 62, a: 0.43, lamp: 1.0 }
          : tod === 'dusk'
            ? { r: 225, g: 118, b: 62, a: 0.16, lamp: 0.68 }
            : { r: 255, g: 240, b: 205, a: 0.0, lamp: 0.22 };

    if (snap || !this.lightingInitialized) {
      this.curTint = { r: target.r, g: target.g, b: target.b, a: target.a };
      this.curLampBoost = target.lamp;
      this.lightingInitialized = true;
      return;
    }

    const k = 1 - Math.exp(-3.2 * dt);
    this.curTint.r += (target.r - this.curTint.r) * k;
    this.curTint.g += (target.g - this.curTint.g) * k;
    this.curTint.b += (target.b - this.curTint.b) * k;
    this.curTint.a += (target.a - this.curTint.a) * k;
    this.curLampBoost += (target.lamp - this.curLampBoost) * k;
  }

  public updateParticles(
    dt: number,
    timeSec: number,
    players: PlayerState[],
    currentFloor: FloorId,
    xmasMusicPlaying = false
  ): void {
    if (currentFloor === 1 && xmasMusicPlaying && Math.random() < dt * 2.6) {
      const treeIso = tileToIso(16.8, 7.4);
      const isGold = Math.random() < 0.55;
      this.particles.push({
        x: treeIso.x + (Math.random() - 0.5) * 28,
        y: treeIso.y - 118 + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 18,
        vy: -24 - Math.random() * 14,
        life: 0,
        maxLife: 1.7 + Math.random() * 0.6,
        kind: 'note',
        color: isGold ? '#ffe27a' : '#8ef0bf',
        noteChar: Math.random() < 0.5 ? '♪' : '♫',
      });
    }
    for (const p of players) {
      if (p.floor === currentFloor && p.pose === 'sleep' && Math.random() < dt * 1.1) {
        const iso = tileToIso(p.x, p.y);
        this.particles.push({
          x: iso.x + 8,
          y: iso.y - 68,
          vx: 10 + Math.random() * 6,
          vy: -16,
          life: 0,
          maxLife: 1.8,
          kind: 'zzz',
        });
      }
    }

    // Occasional ambient shooting star on 3F stargazing terrace
    if (currentFloor === 3 && Math.random() < dt * 0.22) {
      this.spawnShootingStar();
    }

    // 4F pool walk ripples/splashes + gym workout sweat sparkles!
    if (currentFloor === 4) {
      const nowMs = Date.now();
      for (const p of players) {
        if (p.floor !== 4) continue;
        if (p.workoutUntil && nowMs < p.workoutUntil && Math.random() < dt * 4.2) {
          const iso = tileToIso(p.x, p.y);
          this.particles.push({
            x: iso.x + (Math.random() - 0.5) * 20,
            y: iso.y - 54 + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 26,
            vy: -18 - Math.random() * 14,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.35,
            kind: 'bubble',
            size: 2.6 + Math.random() * 1.8,
          });
        }
        const wading = p.inPool || isPointInPool(4, p.x, p.y);
        if (wading && p.pose === 'walk') {
          const iso = tileToIso(p.x, p.y);
          if (Math.random() < dt * 4.5) {
            this.particles.push({
              x: iso.x + (Math.random() - 0.5) * 14,
              y: iso.y - 8,
              vx: 0,
              vy: 0,
              life: 0,
              maxLife: 0.9,
              kind: 'ripple',
              size: 16,
            });
          }
          if (Math.random() < dt * 7.0) {
            this.particles.push({
              x: iso.x + (Math.random() - 0.5) * 18,
              y: iso.y - 12,
              vx: (Math.random() - 0.5) * 34,
              vy: -26 - Math.random() * 18,
              life: 0,
              maxLife: 0.45,
              kind: 'splash',
              size: 2.5,
            });
          }
        }
      }
    }

    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const s = this.shootingStars[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shootingStars.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'confetti') {
        p.vy += 120 * dt;
      } else if (p.kind === 'firework') {
        p.vx *= 1 - 1.4 * dt;
        p.vy += 68 * dt;
      } else if (p.kind === 'splash') {
        p.vy += 110 * dt;
      } else if (p.kind === 'heart' || p.kind === 'snowflake' || p.kind === 'note' || p.kind === 'steam' || p.kind === 'bubble') {
        p.x += Math.sin(timeSec * 4 + i) * 7 * dt;
      }
    }
  }

  private getPaintingCanvas(painting: Painting): HTMLCanvasElement {
    const cacheKey = `${painting.id}_${painting.createdAt}`;
    const cached = this.paintingCanvasCache.get(cacheKey);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fcf6e8';
    ctx.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 1024; i++) {
      const col = painting.pixels[i];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(i % 32, Math.floor(i / 32), 1, 1);
    }
    this.paintingCanvasCache.set(cacheKey, c);
    return c;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    timeSec: number,
    floor: FloorId,
    localPlayer: PlayerState,
    remotePlayer: PlayerState | null,
    world: WorldSyncState,
    highlightedFurniture: FurnitureInstance | null,
    hsOverlay?: {
      localPropType?: string | null;
      localPropFlip?: boolean;
      localHideLabel?: boolean;
      localPropGlint?: boolean;
      remotePropType?: string | null;
      remotePropFlip?: boolean;
      remoteHideLabel?: boolean;
      remotePropGlint?: boolean;
      decoys?: Array<{ id: string; propType: string; floor: FloorId; x: number; y: number; flipX: boolean }>;
      verifiedFurnitureIds?: ReadonlySet<string>;
      hoveredFurnitureId?: string | null;
      isMobileUi?: boolean;
      newYearActive?: boolean;
      activeFestival?: ActiveFestival;
      newYearWishCount?: number;
    }
  ): void {
    const map = getFloorMap(floor);
    const xmasOn = isChristmasActive(world.christmasMode);
    const activeFestival: ActiveFestival =
      hsOverlay?.activeFestival ?? (hsOverlay?.newYearActive ? 'new_year' : 'normal');
    const newYearOn = activeFestival !== 'normal';
    const lunarOn = isLunarFestival(activeFestival);
    const newYearWishCount = hsOverlay?.newYearWishCount ?? 0;
    const festPhase = getChristmasFestivalPhase(world.christmasMode);
    const effectiveWeather: WeatherType =
      xmasOn && world.weather === 'clear' ? 'snow' : world.weather;

    // 1. Warm architectural dark-walnut backdrop (zero jarring green/blue void outside!)
    this.drawInteriorBackdrop(ctx, viewW, viewH);

    let shakeX = 0;
    let shakeY = 0;
    const nowPerf = performance.now();
    if (nowPerf < this.shakeUntil) {
      const rem = Math.min(1, (this.shakeUntil - nowPerf) / 260);
      shakeX = (Math.random() - 0.5) * 2 * this.shakeAmp * rem;
      shakeY = (Math.random() - 0.5) * 2 * this.shakeAmp * rem;
    } else {
      this.shakeAmp = 0;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(viewW * 0.5 + shakeX), Math.round(viewH * 0.5 + shakeY));
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));

    // 2-5. Cached static architectural shell (indoor room OR outdoor yard/greenhouse!)
    this.drawStaticShellCached(ctx, map, world, xmasOn);

    // 2b. Animated window panes / B1 sconces / Yard koi pond / Lake water / Coastal road ocean / Game Room lights
    if (floor === 'gameroom') {
      drawGameRoomDynamicDecor(ctx, world.timeOfDay, timeSec);
    } else if (floor === 'yard') {
      drawYardKoiPondDynamic(ctx, world.weather, timeSec);
    } else if (floor === 'lake') {
      drawLakeWaterAndReedsDynamic(ctx, world.timeOfDay, world.weather, timeSec);
    } else if (floor === 'road') {
      drawRoadDynamicOcean(ctx, world.timeOfDay, world.weather, timeSec);
    } else {
      if (map.isBasement) {
        this.drawBasementWallSconces(ctx, timeSec);
      }
      if (floor === 2) {
        this.drawBedroomWallSconces(ctx, world, timeSec);
      }
      if (floor === 4) {
        this.drawGymLinearLights(ctx, world.timeOfDay, timeSec);
      }
      for (const win of map.windows) {
        this.drawPanoramicWindow(ctx, win.wall, win.start, win.end, world, timeSec);
      }
      if (floor === 4) {
        drawPoolDynamic(ctx, world.timeOfDay, effectiveWeather, timeSec);
      }
      if (floor === 1 && newYearOn) {
        drawNewYearLivingRoomDecor(ctx, timeSec, world.timeOfDay, activeFestival);
      }
    }

    // 6. Y-Sorted 2.5D entities (furniture, elevator, telescope, double bed + blanket, table items, players)
    const occluderBoxes: ScreenBox[] = [];
    const drawnChars: DrawnCharMeta[] = [];
    const drawQueue: Array<{ footY: number; draw: () => void }> = [];

    const swingOccupied =
      floor === 'yard' &&
      ((localPlayer.seatId === 'yard_swing_left' || localPlayer.seatId === 'yard_swing_right') ||
        (remotePlayer?.floor === 'yard' &&
          (remotePlayer.seatId === 'yard_swing_left' || remotePlayer.seatId === 'yard_swing_right')));
    const isSnow = effectiveWeather === 'snow';

    for (const furn of map.furniture) {
      if (furn.spriteKey === 'invisible_hotspot') continue;
      if (furn.christmasOnly && !xmasOn) continue;
      if (furn.newYearOnly && !newYearOn) continue;
      if (furn.lunarFestivalOnly && !lunarOn) continue;
      const iso = tileToIso(furn.x, furn.y);
      const isHighlighted = highlightedFurniture?.id === furn.id;
      const baseFootY =
        furn.spriteKey === 'bed_base'
          ? iso.y - 44
          : furn.spriteKey === 'elevator'
            ? iso.y - 16
            : iso.y + (furn.footYOffset ?? 0);

      drawQueue.push({
        footY: baseFootY,
        draw: () => {
          let box: ScreenBox | null = null;
          if (furn.spriteKey === 'elevator') {
            box = this.drawVillaElevator(ctx, iso, floor, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'telescope') {
            box = this.drawBrassTelescope(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'beanbag') {
            box = this.drawBeanbagChair(ctx, iso, Boolean(furn.flipX), isHighlighted, timeSec);
          } else if (furn.spriteKey === 'cabinet') {
            box = this.drawCollectionCabinet(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'fiddle_leaf') {
            box = this.drawFiddleLeafCorner(ctx, iso, isHighlighted, timeSec, world.timeOfDay);
          } else if (furn.spriteKey === 'xmas_tree') {
            box = this.drawChristmasTree(
              ctx,
              iso,
              isHighlighted,
              timeSec,
              world.timeOfDay,
              festPhase,
              world.wishCards?.length ?? 0,
              Boolean(world.xmasTreeMusicPlaying),
              world.treeConfig
            );
          } else if (furn.spriteKey === 'xmas_sparklers') {
            box = this.drawSparklerStand(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'ny_wish_jar') {
            box = drawNewYearWishJar(ctx, iso, isHighlighted, timeSec, newYearWishCount);
          } else if (furn.spriteKey === 'ny_fortune_tube') {
            box = drawNewYearFortuneTube(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'ny_firework_tube') {
            box = drawNewYearFireworkTube(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'ny_angpao_pouch') {
            box = drawNewYearAngpaoPouch(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'cny_tangerine_plate') {
            box = drawTangerineFruitPlate(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'study_cipher_desk') {
            box = this.drawStudyCipherDesk(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'bilingual_bookshelf') {
            box = this.drawBilingualBookshelf(ctx, iso, isHighlighted, timeSec, world.timeOfDay);
          } else if (furn.spriteKey === 'pig_pen') {
            box = drawPigPen(
              ctx,
              iso,
              isHighlighted,
              timeSec,
              world.piglet.pose === 'sleep' && world.piglet.floor === 1
            );
          } else if (furn.spriteKey === 'chair_nw_base') {
            box = this.drawDiningChairNwBase(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'portal_mat_out') {
            box = drawPortalMat(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'yard_gate') {
            box = drawYardGate(ctx, iso, isHighlighted, timeSec, isSnow);
          } else if (furn.spriteKey === 'yard_scooter_portal') {
            box = drawPixelScooter(
              ctx,
              iso,
              localPlayer.scooterLivery ?? 'cream',
              isHighlighted,
              timeSec,
              world.timeOfDay,
              true,
              '🛵 竞速大道'
            );
          } else if (furn.spriteKey === 'road_garage') {
            box = drawRoadGarage(ctx, iso, isHighlighted, timeSec, world.timeOfDay);
          } else if (furn.spriteKey === 'road_scooter_local') {
            box = drawPixelScooter(
              ctx,
              iso,
              localPlayer.scooterLivery ?? 'cream',
              isHighlighted,
              timeSec,
              world.timeOfDay,
              true,
              `🛵 ${localPlayer.name.slice(0, 6)}`
            );
          } else if (furn.spriteKey === 'road_scooter_remote') {
            box = drawPixelScooter(
              ctx,
              iso,
              remotePlayer?.scooterLivery ?? 'mint',
              isHighlighted,
              timeSec,
              world.timeOfDay,
              false,
              remotePlayer ? `💚 ${remotePlayer.name.slice(0, 6)}` : '🛵 展示车'
            );
          } else if (furn.spriteKey === 'road_start_post') {
            box = drawRoadStartPost(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'road_sate_warung') {
            box = drawRoadSateWarung(ctx, iso, isHighlighted, timeSec, world.timeOfDay);
          } else if (furn.spriteKey === 'road_street_lamp') {
            box = drawRoadStreetLamp(ctx, iso, world.timeOfDay, timeSec);
          } else if (furn.spriteKey === 'road_palm') {
            box = drawRoadPalmTree(ctx, iso, timeSec, furn.x * 0.7 + furn.y);
          } else if (furn.spriteKey === 'road_flower_box') {
            box = drawRoadFlowerBox(ctx, iso, timeSec);
          } else if (furn.spriteKey === 'yard_east_gate') {
            box = drawLakeArchGate(ctx, iso, '🌊 湖畔栈桥', isHighlighted, timeSec, isSnow);
          } else if (furn.spriteKey === 'lake_west_gate') {
            box = drawLakeArchGate(ctx, iso, '🌿 返回庭院', isHighlighted, timeSec, isSnow);
          } else if (furn.spriteKey === 'lake_tree_hollow') {
            box = drawOldTreeHollow(ctx, iso, isHighlighted, timeSec, isSnow);
          } else if (furn.spriteKey === 'lake_picnic_basket') {
            box = drawPicnicBasket(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'lake_fish_spot') {
            box = drawFishingSpotPost(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'yard_swing') {
            box = drawYardSwing(ctx, iso, isHighlighted, swingOccupied, timeSec, isSnow);
            drawQueue.push({
              footY: iso.y + 32,
              draw: () => drawYardSwingRopesFront(ctx, iso, swingOccupied, timeSec),
            });
          } else if (furn.spriteKey === 'yard_campfire') {
            box = drawYardCampfire(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'yard_sate_grill') {
            box = drawYardSateGrill(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'yard_log_bench') {
            box = drawYardLogBench(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'yard_lantern') {
            box = drawYardLantern(ctx, iso, world.timeOfDay, timeSec, isSnow);
          } else if (furn.spriteKey === 'yard_tree') {
            box = drawYardTree(ctx, iso, isSnow);
          } else if (furn.spriteKey === 'garden_plot') {
            const plot = world.gardenPlots.find((p) => p.plotIndex === furn.plotIndex);
            box = drawGardenPlot(ctx, iso, plot, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'hinoki_tub') {
            const tubOccupied =
              localPlayer.seatId === 'f4_tub_left' ||
              localPlayer.seatId === 'f4_tub_right' ||
              (remotePlayer?.floor === 4 &&
                (remotePlayer.seatId === 'f4_tub_left' || remotePlayer.seatId === 'f4_tub_right'));
            box = drawHinokiTub(ctx, iso, isHighlighted, timeSec);
            drawQueue.push({
              footY: iso.y + 18,
              draw: () => drawHinokiTubFrontRim(ctx, iso, timeSec, Boolean(tubOccupied)),
            });
          } else if (furn.spriteKey === 'bath_shower') {
            box = drawBathShower(ctx, iso, this.showerOn4F, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'bath_vanity') {
            box = drawBathVanity(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'bathrobe_rack') {
            box = drawBathrobeRack(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'aroma_candles') {
            box = drawAromaCandles(ctx, iso, timeSec);
          } else if (furn.spriteKey === 'laundry_basket') {
            box = drawLaundryBasket(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'bath_screen') {
            box = drawBathScreen(ctx, iso);
          } else if (furn.spriteKey === 'pool_ladder') {
            box = drawPoolLadder(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'pool_lounger') {
            box = drawPoolLounger(ctx, iso, Boolean(furn.flipX), isHighlighted, timeSec);
          } else if (furn.spriteKey === 'pool_umbrella') {
            box = drawPoolUmbrella(ctx, iso, timeSec);
          } else if (furn.spriteKey === 'pool_side_table') {
            box = drawPoolSideTable(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'planter_box') {
            box = drawPlanterBox(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_squat_rack') {
            box = drawGymSquatRack(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_dumbbell_rack') {
            box = drawGymDumbbellRack(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_pullup_bar') {
            box = drawGymPullupBar(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_treadmill') {
            box = drawGymTreadmill(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_kettlebells') {
            box = drawGymKettlebells(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_yoga_mat') {
            box = drawGymYogaMat(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_side_cabinet') {
            box = drawGymSideCabinet(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'gym_screen') {
            box = drawGymScreen(ctx, iso);
          } else if (furn.spriteKey === 'wine_barrel') {
            box = drawWineBarrel(ctx, iso, Boolean(furn.flipX));
          } else if (furn.spriteKey === 'cellar_workbench') {
            box = drawCellarWorkbench(ctx, iso);
          } else if (furn.spriteKey === 'vintage_green_bookshelf') {
            box = drawVintageGreenBookshelf(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'study_reading_lamp') {
            box = drawStudyReadingLamp(ctx, iso, timeSec);
          } else if (furn.spriteKey === 'pillow_basket') {
            box = this.drawPillowBasket(ctx, iso, isHighlighted, timeSec);
          } else if (furn.spriteKey === 'game_hall_npc' && furn.gameNpcId) {
            const isHovered = hsOverlay?.hoveredFurnitureId === furn.id;
            box = drawGameHallNpcBody(
              ctx,
              furn.gameNpcId as GameHallLaunchId,
              iso,
              isHighlighted || isHovered,
              isHighlighted,
              timeSec,
              (ch, co, pa) => this.getPreviewSpriteCanvas(ch, co, pa)
            );
          } else {
            box = this.drawFurnitureSprite(ctx, furn, iso, isHighlighted, world, timeSec);
          }
          if (box && furn.occluder) {
            occluderBoxes.push({ ...box, footY: baseFootY });
          }
          if (hsOverlay?.verifiedFurnitureIds?.has(furn.id)) {
            this.drawVerifiedCheckBadge(ctx, iso.x, iso.y - 34);
          }
        },
      });

      // Separate foreground layer (2F Double Bed quilt OR 1F Front-Facing Dining Chair wooden backrest!)
      if (furn.foregroundSpriteKey) {
        const fgKey = furn.foregroundSpriteKey;
        const fgFootY = iso.y + (furn.foregroundFootYBoost ?? 48);
        drawQueue.push({
          footY: fgFootY,
          draw: () => {
            if (fgKey === 'chair_nw_back') {
              this.drawDiningChairNwBackrest(ctx, iso);
              return;
            }
            const img = this.assets.furniture[fgKey];
            const meta = this.assets.manifest.furniture[fgKey];
            if (!img || !meta) return;
            const scale = (furn.scale ?? 1) * 0.86;
            const w = Math.round(meta.width * scale);
            const h = Math.round(meta.height * scale);
            const dx = Math.round(iso.x - w * 0.25);
            const dy = Math.round(iso.y - h * 0.62);

            if (fgKey === 'bed_blanket') {
              const allPlayers = remotePlayer && remotePlayer.floor === floor ? [localPlayer, remotePlayer] : [localPlayer];
              const leftSleeper = allPlayers.find((p) => p.pose === 'sleep' && p.seatId === 'f2_bed_left');
              const rightSleeper = allPlayers.find((p) => p.pose === 'sleep' && p.seatId === 'f2_bed_right');
              const leftCovered = leftSleeper ? leftSleeper.blanketCovered !== false : true;
              const rightCovered = rightSleeper ? rightSleeper.blanketCovered !== false : true;

              if (leftSleeper || rightSleeper) {
                if (!leftCovered && !rightCovered) {
                  // Both sleepers pulled the blanket off -> neatly folded at the foot of the bed!
                  ctx.save();
                  ctx.beginPath();
                  ctx.rect(dx, dy + Math.round(h * 0.66), w, Math.round(h * 0.36));
                  ctx.clip();
                  ctx.drawImage(img, dx, dy + 8, w, h);
                  ctx.restore();
                  return;
                }
                if (!leftCovered || !rightCovered) {
                  // Only one sleeper is tucked in -> clip quilt cleanly to their side of the bed!
                  ctx.save();
                  ctx.beginPath();
                  if (leftCovered) {
                    ctx.rect(dx, dy, Math.round(w * 0.52), h);
                  } else {
                    ctx.rect(dx + Math.round(w * 0.48), dy, Math.round(w * 0.54), h);
                  }
                  ctx.clip();
                  ctx.drawImage(img, dx, dy, w, h);
                  ctx.restore();
                  return;
                }
              }
            }
            ctx.drawImage(img, dx, dy, w, h);
          },
        });
      }
    }

    // Food items placed on 1F dining table (3 zones: NW seat, Center shared, SE seat) with place settings & portions!
    if (floor === 1 && map.diningTableSlots) {
      const tableIsoY = tileToIso(8.8, 18.8).y;
      if (world.tableItems.length > 0) {
        for (const ti of world.tableItems) {
          const slot = map.diningTableSlots[ti.slotIndex % map.diningTableSlots.length];
          if (!slot) continue;
          const iso = tileToIso(slot.x, slot.y);
          drawQueue.push({
            footY: tableIsoY + 14,
            draw: () =>
              drawPixelFood(ctx, ti.item, iso.x, iso.y - 36, timeSec, {
                bitesLeft: ti.bitesLeft ?? 3,
                scale: 1.0,
                showPlaceSetting: true,
              }),
          });
        }
      } else if (lunarOn) {
        // Auto Reunion Dinner Feast (年夜饭桌): Dumplings, Steamed Fish, Braised Meatballs, Sweet Tangyuan!
        const feastSpots: Array<{ x: number; y: number; item: 'cny_dumplings' | 'cny_steamed_fish' | 'cny_braised_meatballs' | 'cny_tangyuan' }> = [
          { x: 8.2, y: 18.5, item: 'cny_dumplings' },
          { x: 8.85, y: 18.65, item: 'cny_steamed_fish' },
          { x: 9.45, y: 18.85, item: 'cny_braised_meatballs' },
          { x: 8.55, y: 19.25, item: 'cny_tangyuan' },
        ];
        const centerIso = tileToIso(8.8, 18.8);
        drawQueue.push({
          footY: tableIsoY + 12,
          draw: () => {
            ctx.save();
            ctx.fillStyle = 'rgba(186, 44, 38, 0.72)';
            ctx.beginPath();
            ctx.moveTo(centerIso.x - 28, centerIso.y - 34);
            ctx.lineTo(centerIso.x + 2, centerIso.y - 48);
            ctx.lineTo(centerIso.x + 30, centerIso.y - 34);
            ctx.lineTo(centerIso.x, centerIso.y - 20);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(245, 203, 92, 0.85)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          },
        });
        for (const fs of feastSpots) {
          const iso = tileToIso(fs.x, fs.y);
          drawQueue.push({
            footY: tableIsoY + 14,
            draw: () =>
              drawPixelFood(ctx, fs.item, iso.x, iso.y - 36, timeSec, {
                bitesLeft: 3,
                scale: 0.96,
                showPlaceSetting: false,
              }),
          });
        }
      } else if (activeFestival === 'new_year') {
        // Auto New Year Feast: Hot Noodles, Rice Cake (Kue Keranjang), Strawberry Cake!
        const nySpots: Array<{ slotIdx: number; item: 'ny_hot_noodles' | 'ny_rice_cake' | 'cake' }> = [
          { slotIdx: 0, item: 'ny_hot_noodles' },
          { slotIdx: 1, item: 'ny_rice_cake' },
          { slotIdx: 2, item: 'cake' },
        ];
        for (const ns of nySpots) {
          const slot = map.diningTableSlots[ns.slotIdx];
          if (!slot) continue;
          const iso = tileToIso(slot.x, slot.y);
          drawQueue.push({
            footY: tableIsoY + 14,
            draw: () =>
              drawPixelFood(ctx, ns.item, iso.x, iso.y - 36, timeSec, {
                bitesLeft: 3,
                scale: 0.98,
                showPlaceSetting: true,
              }),
          });
        }
      }
    }

    // Food items placed on woodland gingham picnic blanket in 'lake'!
    if (floor === 'lake' && map.picnicSlots) {
      for (const ti of world.picnicItems) {
        const slot = map.picnicSlots[ti.slotIndex % map.picnicSlots.length];
        if (!slot) continue;
        const iso = tileToIso(slot.x, slot.y);
        drawQueue.push({
          footY: iso.y + 6,
          draw: () =>
            drawPixelFood(ctx, ti.item, iso.x, iso.y - 6, timeSec, {
              bitesLeft: ti.bitesLeft ?? 3,
              scale: 0.98,
              showPlaceSetting: true,
            }),
        });
      }
    }

    // Mini Piglet & Outdoor Truffle/Treasure Sniff Mound (strict Y-sorted depth!)
    if (world.piglet) {
      const pig = world.piglet;
      if (pig.sniffSpot?.active && pig.sniffSpot.floor === floor) {
        const sniffIso = tileToIso(pig.sniffSpot.x, pig.sniffSpot.y);
        drawQueue.push({
          footY: sniffIso.y - 4,
          draw: () => drawPigSniffMound(ctx, sniffIso, timeSec),
        });
      }
      if (pig.floor === floor) {
        const pigIso = tileToIso(pig.x, pig.y);
        const pigNear =
          Math.hypot(localPlayer.x - pig.x, localPlayer.y - pig.y) <= 2.6;
        drawQueue.push({
          footY: pigIso.y,
          draw: () => drawMiniPiglet(ctx, pig, pigIso, pigNear, timeSec, activeFestival),
        });
      }
    }

    // Prop Hunt per-round random static Decoy props (rendered identically to disguised props!)
    if (hsOverlay?.decoys?.length) {
      for (const decoy of hsOverlay.decoys) {
        if (decoy.floor !== floor) continue;
        const decoyIso = tileToIso(decoy.x, decoy.y);
        const isVerified = Boolean(hsOverlay.verifiedFurnitureIds?.has(decoy.id));
        drawQueue.push({
          footY: decoyIso.y,
          draw: () => {
            this.drawPropDisguise(ctx, decoy.propType, decoyIso, timeSec, undefined, decoy.flipX, false);
            if (isVerified) {
              this.drawVerifiedCheckBadge(ctx, decoyIso.x, decoyIso.y - 32);
            }
          },
        });
      }
    }

    // Players on current floor (respects spectator cross-floor preview: only draw localPlayer on their real floor!)
    const visiblePlayers: PlayerState[] = [];
    if (localPlayer.floor === floor) {
      visiblePlayers.push(localPlayer);
    }
    if (remotePlayer && remotePlayer.floor === floor) {
      visiblePlayers.push(remotePlayer);
    }

    for (const p of visiblePlayers) {
      const iso = tileToIso(p.x, p.y);
      const isLocal = p.id === localPlayer.id;
      const propType = isLocal ? hsOverlay?.localPropType : hsOverlay?.remotePropType;
      const propFlip = isLocal ? Boolean(hsOverlay?.localPropFlip) : Boolean(hsOverlay?.remotePropFlip);
      const propGlint = isLocal ? Boolean(hsOverlay?.localPropGlint) : Boolean(hsOverlay?.remotePropGlint);
      const footY = propType ? iso.y : p.pose === 'sit' ? iso.y + 8 : iso.y;
      drawQueue.push({
        footY,
        draw: () => {
          if (propType) {
            this.drawPropDisguise(ctx, propType, iso, timeSec, undefined, propFlip, propGlint);
            return;
          }
          const charMeta = this.drawCharacter(ctx, p, iso, map, timeSec);
          if (charMeta) drawnChars.push(charMeta);
        },
      });
    }

    // Balcony / Stargazing Terrace balustrade railing on 2F, 3F & cantilevered glass walls on 4F
    if (map.hasBalconyRailing) {
      const railStartY = floor === 3 ? 9.0 : 15.2;
      drawQueue.push({
        footY: tileToIso(23.2, 23.2).y + 20,
        draw: () => this.drawBalconyRailing(ctx, railStartY),
      });
    }
    if (floor === 4) {
      drawQueue.push({
        footY: tileToIso(21.4, 15.4).y + 18,
        draw: () => drawCantileverPoolFrontGlass(ctx, world.timeOfDay, timeSec),
      });
      drawQueue.push({
        footY: tileToIso(19.2, 21.0).y + 20,
        draw: () => this.drawCantileverDeckGlassRailing(ctx, world.timeOfDay),
      });
    }

    drawQueue.sort((a, b) => a.footY - b.footY);
    for (const entry of drawQueue) {
      entry.draw();
    }

    // 7. Occlusion X-Ray Silhouette Pass (ctx.globalAlpha = 0.35 on top when hidden behind tall furniture!)
    for (const ch of drawnChars) {
      const isOccluded = occluderBoxes.some(
        (occ) => occ.footY > ch.box.footY && this.boxesOverlap(ch.box, occ)
      );
      if (isOccluded) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ch.drawSprite(ctx);
        ctx.restore();
      }
    }

    // 8. Outdoor Greenhouse Glass Roof / Lake Fireflies / Weather / Particles
    if (floor === 'yard') {
      drawGreenhouseGlassOverlay(ctx, world.timeOfDay, effectiveWeather, timeSec, xmasOn);
      if (newYearOn) {
        drawNewYearYardDecor(ctx, timeSec, world.timeOfDay, activeFestival);
      }
    } else if (floor === 'lake') {
      drawFirefliesOverlay(ctx, world.timeOfDay, timeSec);
    }
    if (map.isOutdoor && effectiveWeather !== 'clear') {
      this.drawOutdoorWeatherOverlay(ctx, effectiveWeather, timeSec);
    }
    if (map.hasStringLights) {
      this.drawTerraceStringLights(ctx, timeSec, world.timeOfDay, xmasOn, floor === 4 ? 5.8 : 9.2);
      if (floor === 3) {
        this.drawAtticIndoorStringLights(ctx, timeSec, world.timeOfDay);
      }
    } else if (floor === 2 && xmasOn) {
      this.drawBalconyHolidayLights(ctx, timeSec, world.timeOfDay);
    }
    if (floor === 3 && this.shootingStars.length > 0) {
      this.drawShootingStars(ctx);
    }
    if ((floor === 2 || floor === 3 || floor === 4) && effectiveWeather !== 'clear') {
      const wStartY = floor === 4 ? 5.6 : floor === 3 ? 9.0 : 15.2;
      this.drawBalconyWeatherOverlay(ctx, effectiveWeather, timeSec, wStartY);
    }
    this.drawParticles(ctx);

    // 9. Warm lamp radial glow + Day / Dusk / Night lighting atmosphere
    this.drawLightingAtmosphere(ctx, map, world, timeSec, newYearOn, lunarOn);

    // 10. Crisp character nameplates, emotes & speech bubbles + Game Hall floating NPC signboards!
    if (floor === 'gameroom') {
      const isMobile = Boolean(hsOverlay?.isMobileUi);
      for (const furn of map.furniture) {
        if (furn.spriteKey !== 'game_hall_npc' || !furn.gameNpcId) continue;
        const iso = tileToIso(furn.x, furn.y);
        const isNear = highlightedFurniture?.id === furn.id;
        const isHovered = hsOverlay?.hoveredFurnitureId === furn.id;
        drawGameHallNpcSignboard(
          ctx,
          furn.gameNpcId as GameHallLaunchId,
          iso,
          isNear || isHovered,
          isNear,
          timeSec,
          isMobile
        );
      }
    }

    for (const p of visiblePlayers) {
      const isLocal = p.id === localPlayer.id;
      const hideLabel = isLocal ? Boolean(hsOverlay?.localHideLabel) : Boolean(hsOverlay?.remoteHideLabel);
      if (hideLabel) continue;
      this.drawPlayerOverlayUI(ctx, p, timeSec, isLocal);
    }

    ctx.restore();

    // 11. Soft warm interior vignette & smooth elevator floor transition screen
    this.drawViewportVignette(ctx, viewW, viewH, world.timeOfDay);

    if (this.fadeAlpha > 0.005) {
      ctx.fillStyle = `rgba(26, 17, 12, ${Math.min(0.95, this.fadeAlpha)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      if (this.elevatorVis.moving && this.fadeAlpha > 0.25) {
        this.drawElevatorTransitionDial(ctx, viewW, viewH, this.fadeAlpha);
      }
    }
  }

  private drawElevatorTransitionDial(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    alpha: number
  ): void {
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.15);
    const cx = viewW * 0.5;
    const cy = viewH * 0.5;
    const isOutdoorTrip =
      this.elevatorVis.toFloor === 'gameroom' ||
      this.elevatorVis.fromFloor === 'gameroom' ||
      this.elevatorVis.toFloor === 'yard' ||
      this.elevatorVis.fromFloor === 'yard' ||
      this.elevatorVis.toFloor === 'lake' ||
      this.elevatorVis.fromFloor === 'lake' ||
      this.elevatorVis.toFloor === 'road' ||
      this.elevatorVis.fromFloor === 'road';
    const arrow = getFloorOrder(this.elevatorVis.toFloor) >= getFloorOrder(this.elevatorVis.fromFloor) ? '▲' : '▼';

    ctx.fillStyle = '#3a2418';
    ctx.strokeStyle = '#d9ae62';
    ctx.lineWidth = 3;
    this.roundRect(ctx, cx - 124, cy - 52, 248, 104, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8dfa4';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.elevatorVis.toFloor === 'gameroom'
        ? '🎮 正前往像素游乐大厅 · 游戏室'
        : this.elevatorVis.toFloor === 'road'
          ? '🛵 正驶向椰林海滨竞速大道与车库'
          : this.elevatorVis.toFloor === 'lake'
            ? '🌊 正步入湖畔栈桥与萤火虫林地'
            : this.elevatorVis.toFloor === 'yard'
              ? '🌿 正前往户外庭院与玻璃花房'
              : isOutdoorTrip
                ? '🏠 正返回暖木别墅'
                : '⬆️ 暖木别墅电梯运行中',
      cx,
      cy - 18
    );

    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText(
      `${formatFloorCode(this.elevatorVis.displayFloor)}  ${isOutdoorTrip ? '→' : arrow}  ${formatFloorCode(this.elevatorVis.toFloor)}`,
      cx,
      cy + 20
    );
    ctx.restore();
  }

  private boxesOverlap(a: ScreenBox, b: ScreenBox): boolean {
    const pad = 4;
    return (
      a.x + pad < b.x + b.w - pad &&
      a.x + a.w - pad > b.x + pad &&
      a.y + pad < b.y + b.h - pad &&
      a.y + a.h - pad > b.y + pad
    );
  }

  private drawInteriorBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    grad.addColorStop(0, '#2a1c13');
    grad.addColorStop(1, '#160e09');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private drawArchitecturalFraming(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
    const leftCorner = tileToIso(0, MAP_ROWS);
    const bottomCorner = tileToIso(MAP_COLS, MAP_ROWS);
    const rightCorner = tileToIso(MAP_COLS, 0);
    const slabH = 38;

    ctx.fillStyle = tod === 'night' ? '#2c1d14' : '#4a3120';
    ctx.beginPath();
    ctx.moveTo(leftCorner.x, leftCorner.y);
    ctx.lineTo(bottomCorner.x, bottomCorner.y);
    ctx.lineTo(bottomCorner.x, bottomCorner.y + slabH);
    ctx.lineTo(leftCorner.x, leftCorner.y + slabH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = tod === 'night' ? '#22150e' : '#3a2517';
    ctx.beginPath();
    ctx.moveTo(bottomCorner.x, bottomCorner.y);
    ctx.lineTo(rightCorner.x, rightCorner.y);
    ctx.lineTo(rightCorner.x, rightCorner.y + slabH);
    ctx.lineTo(bottomCorner.x, bottomCorner.y + slabH);
    ctx.closePath();
    ctx.fill();
  }

  private drawStaticShellCached(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig,
    world: WorldSyncState,
    xmasOn: boolean
  ): void {
    const paintingsKey =
      map.floor === 2 ? world.paintings.map((p) => p.id).join(',') : '';
    const polaroidsKey =
      map.floor === 1 ? world.polaroids.slice(0, 6).map((p) => p.id).join(',') : '';
    const key = `${map.floor}|${world.timeOfDay}|${world.weather}|${xmasOn ? 1 : 0}|${paintingsKey}|${polaroidsKey}`;
    const originX = -800;
    const originY = -230;
    const cacheW = 1600;
    const cacheH = 1050;

    if (!this.staticLayerCanvas || this.staticLayerKey !== key) {
      if (!this.staticLayerCanvas) {
        this.staticLayerCanvas = document.createElement('canvas');
        this.staticLayerCanvas.width = cacheW;
        this.staticLayerCanvas.height = cacheH;
      }
      const sctx = this.staticLayerCanvas.getContext('2d')!;
      sctx.imageSmoothingEnabled = false;
      sctx.clearRect(0, 0, cacheW, cacheH);
      sctx.save();
      sctx.translate(-originX, -originY);

      this.drawArchitecturalFraming(sctx, world.timeOfDay);
      if (map.floor === 'gameroom') {
        drawGameRoomStaticShell(sctx, world.timeOfDay);
      } else if (map.floor === 'yard') {
        drawYardStaticShell(sctx, world.timeOfDay, world.weather, xmasOn);
      } else if (map.floor === 'lake') {
        drawLakeStaticShell(sctx, world.timeOfDay, world.weather, xmasOn);
      } else if (map.floor === 'road') {
        drawRoadStaticShell(sctx, world.timeOfDay, world.weather, xmasOn);
      } else {
        this.drawBackWallsStatic(sctx, map, world);
        this.drawInteriorFloors(sctx, map, world, 0);
        this.drawElevatorStaticShaft(sctx, map);
        this.drawWindowLightShafts(sctx, map, world);
      }

      sctx.restore();
      this.staticLayerKey = key;
    }

    ctx.drawImage(this.staticLayerCanvas, originX, originY);
  }

  private drawBackWallsStatic(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig,
    world: WorldSyncState
  ): void {
    const top = tileToIso(0, 0);
    const left = tileToIso(0, MAP_ROWS);
    const right = tileToIso(MAP_COLS, 0);

    // Rich distinct wall palettes per floor:
    // B1: Retro dark-red brick cellar | 1F: Warm cream & honey oak | 2F: Sage Green & deep walnut | 3F: Boho linen & pale pine | 4F: Cool light-grey micro-cement & charcoal aluminum
    const plasterL = map.isBasement
      ? '#6d342d'
      : map.floor === 4
        ? '#d5dae2'
        : map.floor === 3
          ? '#eee4d3'
          : map.floor === 2
            ? '#94a892'
            : '#f3e9d6';
    const plasterR = map.isBasement
      ? '#793b33'
      : map.floor === 4
        ? '#dfe4ec'
        : map.floor === 3
          ? '#f5ede0'
          : map.floor === 2
            ? '#a0b59e'
            : '#f8f0e2';
    const wainscotL = map.isBasement
      ? '#3a241f'
      : map.floor === 4
        ? '#313742'
        : map.floor === 3
          ? '#c7b296'
          : map.floor === 2
            ? '#5b3c27'
            : '#c69360';
    const wainscotR = map.isBasement
      ? '#442b25'
      : map.floor === 4
        ? '#3b424f'
        : map.floor === 3
          ? '#d3c0a5'
          : map.floor === 2
            ? '#68462f'
            : '#d29f6c';
    const trimL = map.isBasement
      ? '#2b1814'
      : map.floor === 4
        ? '#222730'
        : map.floor === 2
          ? '#462d1c'
          : '#8e613a';
    const trimR = map.isBasement
      ? '#341d18'
      : map.floor === 4
        ? '#292f3a'
        : map.floor === 2
          ? '#523522'
          : '#9b6b40';

    this.drawWallPlane(ctx, top, left, plasterL, wainscotL, trimL, '#281a14', map.isBasement, map.floor === 4);
    this.drawWallPlane(ctx, top, right, plasterR, wainscotR, trimR, '#281a14', map.isBasement, map.floor === 4);

    // Ceiling crown bevel customized per floor style
    const crownH = 34;
    ctx.fillStyle = map.isBasement
      ? '#361f1a'
      : map.floor === 4
        ? '#2a303b'
        : map.floor === 2
          ? '#473020'
          : map.floor === 3
            ? '#7d6246'
            : '#5c3c24';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - WALL_HEIGHT - crownH);
    ctx.lineTo(right.x, right.y - WALL_HEIGHT - crownH);
    ctx.lineTo(right.x, right.y - WALL_HEIGHT);
    ctx.lineTo(top.x, top.y - WALL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = map.isBasement
      ? '#2a1814'
      : map.floor === 4
        ? '#212630'
        : map.floor === 2
          ? '#3b2619'
          : map.floor === 3
            ? '#6a5239'
            : '#4a2f1c';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - WALL_HEIGHT - crownH);
    ctx.lineTo(left.x, left.y - WALL_HEIGHT - crownH);
    ctx.lineTo(left.x, left.y - WALL_HEIGHT);
    ctx.lineTo(top.x, top.y - WALL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    if (map.floor === 1) {
      this.drawPhotoWall(ctx, world.polaroids);
    }
    if (map.floor === 2) {
      this.drawGalleryWallFrames(ctx, world.paintings);
    }
    if (map.floor === 3) {
      this.drawAtticRaftersAndTapestry(ctx);
    }
    if (map.floor === 4) {
      this.drawGymMirrorWall(ctx);
    }
  }

  private drawWallPlane(
    ctx: CanvasRenderingContext2D,
    pA: Vec2,
    pB: Vec2,
    plasterColor: string,
    wainscotColor: string,
    trimColor: string,
    outlineColor: string,
    isBrick = false,
    isMicrocement = false
  ): void {
    const wainscotH = isMicrocement ? 32 : 66;
    ctx.fillStyle = plasterColor;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - WALL_HEIGHT);
    ctx.lineTo(pB.x, pB.y - WALL_HEIGHT);
    ctx.lineTo(pB.x, pB.y - wainscotH);
    ctx.lineTo(pA.x, pA.y - wainscotH);
    ctx.closePath();
    ctx.fill();

    if (isBrick) {
      // Procedural isometric red-brick courses for B1 cellar!
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y - WALL_HEIGHT);
      ctx.lineTo(pB.x, pB.y - WALL_HEIGHT);
      ctx.lineTo(pB.x, pB.y - wainscotH);
      ctx.lineTo(pA.x, pA.y - wainscotH);
      ctx.closePath();
      ctx.clip();

      const rows = 9;
      const rowH = (WALL_HEIGHT - wainscotH) / rows;
      ctx.strokeStyle = 'rgba(42, 20, 16, 0.42)';
      ctx.lineWidth = 1.2;
      for (let r = 0; r <= rows; r++) {
        const yOff = wainscotH + r * rowH;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y - yOff);
        ctx.lineTo(pB.x, pB.y - yOff);
        ctx.stroke();

        // Staggered brick vertical mortar joints + varied brick tint blocks
        const cols = 18;
        for (let c = 0; c < cols; c++) {
          const t = (c + (r % 2 === 0 ? 0 : 0.5)) / cols;
          if (t <= 0 || t >= 1) continue;
          const bx = pA.x + (pB.x - pA.x) * t;
          const by = pA.y + (pB.y - pA.y) * t - yOff;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx, by - rowH);
          ctx.stroke();
          if ((c * 7 + r * 3) % 5 === 0) {
            const t2 = Math.min(1, t + 1 / cols);
            const bx2 = pA.x + (pB.x - pA.x) * t2;
            const by2 = pA.y + (pB.y - pA.y) * t2 - yOff;
            ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(145, 58, 44, 0.25)' : 'rgba(54, 22, 18, 0.22)';
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx2, by2);
            ctx.lineTo(bx2, by2 - rowH);
            ctx.lineTo(bx, by - rowH);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      ctx.restore();
    } else if (isMicrocement) {
      // Subtle architectural concrete formwork panel seams for 4F modern gym
      ctx.strokeStyle = 'rgba(90, 102, 120, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i < 8; i++) {
        const t = i / 8;
        const bx = pA.x + (pB.x - pA.x) * t;
        const by = pA.y + (pB.y - pA.y) * t;
        ctx.beginPath();
        ctx.moveTo(bx, by - WALL_HEIGHT);
        ctx.lineTo(bx, by - wainscotH);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(138, 96, 56, 0.16)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        const bx = pA.x + (pB.x - pA.x) * t;
        const by = pA.y + (pB.y - pA.y) * t;
        ctx.beginPath();
        ctx.moveTo(bx, by - WALL_HEIGHT);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
    }

    ctx.fillStyle = wainscotColor;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - wainscotH);
    ctx.lineTo(pB.x, pB.y - wainscotH);
    ctx.lineTo(pB.x, pB.y);
    ctx.lineTo(pA.x, pA.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - wainscotH);
    ctx.lineTo(pB.x, pB.y - wainscotH);
    ctx.stroke();

    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - 2);
    ctx.lineTo(pB.x, pB.y - 2);
    ctx.stroke();
  }

  private drawPanoramicWindow(
    ctx: CanvasRenderingContext2D,
    wall: 'right' | 'left',
    startTile: number,
    endTile: number,
    world: WorldSyncState,
    timeSec: number
  ): void {
    const p1 = wall === 'right' ? tileToIso(startTile, 0) : tileToIso(0, startTile);
    const p2 = wall === 'right' ? tileToIso(endTile, 0) : tileToIso(0, endTile);
    const bottomOff = 18;
    const topOff = WALL_HEIGHT - 16;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - topOff);
    ctx.lineTo(p2.x, p2.y - topOff);
    ctx.lineTo(p2.x, p2.y - bottomOff);
    ctx.lineTo(p1.x, p1.y - bottomOff);
    ctx.closePath();
    ctx.clip();

    const minY = Math.min(p1.y, p2.y) - topOff;
    const maxY = Math.max(p1.y, p2.y) - bottomOff;
    const skyGrad = ctx.createLinearGradient(0, minY, 0, maxY);
    if (world.timeOfDay === 'day') {
      skyGrad.addColorStop(0, world.weather === 'clear' ? '#95c5dc' : '#9aaeb8');
      skyGrad.addColorStop(0.65, world.weather === 'clear' ? '#d9edf5' : '#c6d0d5');
      skyGrad.addColorStop(1, '#b6cca8');
    } else if (world.timeOfDay === 'dusk') {
      skyGrad.addColorStop(0, '#5a4576');
      skyGrad.addColorStop(0.45, '#d47c6a');
      skyGrad.addColorStop(0.85, '#f6be7a');
      skyGrad.addColorStop(1, '#6f5c54');
    } else {
      skyGrad.addColorStop(0, '#101936');
      skyGrad.addColorStop(0.65, '#1e2f59');
      skyGrad.addColorStop(1, '#263a47');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(Math.min(p1.x, p2.x) - 10, minY - 10, Math.abs(p2.x - p1.x) + 20, maxY - minY + 30);

    // Distant soft hillside silhouette inside window glass
    ctx.fillStyle =
      world.timeOfDay === 'night'
        ? '#182b2c'
        : world.timeOfDay === 'dusk'
          ? '#52424a'
          : world.weather === 'snow'
            ? '#dce8ef'
            : '#7c9f72';
    ctx.beginPath();
    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5 - 32;
    ctx.ellipse(midX - 45, midY + 18, 90, 34, 0, 0, Math.PI * 2);
    ctx.ellipse(midX + 55, midY + 38, 100, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    if (world.timeOfDay === 'night') {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(midX + 24, minY + 46, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#142042';
      ctx.beginPath();
      ctx.arc(midX + 29, minY + 43, 10, 0, Math.PI * 2);
      ctx.fill();
      for (let s = 0; s < 16; s++) {
        const sx = Math.min(p1.x, p2.x) + ((s * 53 + 17) % Math.max(20, Math.abs(p2.x - p1.x)));
        const sy = minY + 18 + ((s * 31) % 75);
        const alpha = 0.45 + 0.55 * Math.sin(timeSec * 2.5 + s);
        ctx.fillStyle = `rgba(255, 248, 210, ${alpha})`;
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
    } else if (world.weather === 'clear') {
      const drift = (timeSec * 10) % 240;
      ctx.fillStyle = world.timeOfDay === 'dusk' ? 'rgba(255, 214, 175, 0.55)' : 'rgba(255, 255, 255, 0.65)';
      for (let c = 0; c < 3; c++) {
        const cx = Math.min(p1.x, p2.x) + ((c * 95 + drift) % (Math.abs(p2.x - p1.x) + 60)) - 30;
        const cy = minY + 34 + c * 22;
        ctx.fillRect(Math.round(cx), Math.round(cy), 34, 8);
        ctx.fillRect(Math.round(cx + 6), Math.round(cy - 6), 20, 6);
      }
    }

    if (world.weather === 'rain') {
      ctx.strokeStyle = world.timeOfDay === 'night' ? 'rgba(180, 210, 255, 0.58)' : 'rgba(225, 240, 255, 0.75)';
      ctx.lineWidth = 1.4;
      const winW = Math.abs(p2.x - p1.x) + 40;
      const winH = maxY - minY + 60;
      for (let i = 0; i < 42; i++) {
        const drop = this.weatherDrops[i];
        const rx = Math.min(p1.x, p2.x) - 20 + (((drop.x + timeSec * 55) % winW) + winW) % winW;
        const ry = minY - 20 + (((drop.y + timeSec * 280 * drop.speed) % winH) + winH) % winH;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + drop.len);
        ctx.stroke();
      }
    } else if (world.weather === 'snow' || (isChristmasActive(world.christmasMode) && world.weather === 'clear')) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      const winW = Math.abs(p2.x - p1.x) + 40;
      const winH = maxY - minY + 60;
      for (let i = 0; i < 48; i++) {
        const drop = this.weatherDrops[i];
        const sx =
          Math.min(p1.x, p2.x) -
          20 +
          ((((drop.x + Math.sin(timeSec * 1.4 + drop.drift) * 18) % winW) + winW) % winW);
        const sy = minY - 20 + (((drop.y + timeSec * 48 * drop.speed) % winH) + winH) % winH;
        ctx.fillRect(Math.round(sx), Math.round(sy), 3, 3);
      }
    }

    // Soft sheer cream indoor side curtains + warm top shadow mask for gentle interior blend!
    const drawSideCurtain = (anchor: Vec2, toward: Vec2) => {
      const t = 0.11;
      const nx = anchor.x + (toward.x - anchor.x) * t;
      const ny = anchor.y + (toward.y - anchor.y) * t;
      ctx.fillStyle = 'rgba(250, 241, 224, 0.72)';
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y - topOff);
      ctx.lineTo(nx, ny - topOff);
      ctx.lineTo(nx, ny - bottomOff);
      ctx.lineTo(anchor.x, anchor.y - bottomOff);
      ctx.closePath();
      ctx.fill();
    };
    drawSideCurtain(p1, p2);
    drawSideCurtain(p2, p1);

    // Subtle warm window glaze tint so outdoor sky never feels overly harsh or saturated
    ctx.fillStyle = 'rgba(255, 240, 215, 0.14)';
    ctx.fillRect(Math.min(p1.x, p2.x) - 10, minY - 10, Math.abs(p2.x - p1.x) + 20, maxY - minY + 30);
    ctx.restore();

    // Warm Honey-Oak Window Frame & Mullions
    ctx.strokeStyle = '#6f4828';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - topOff);
    ctx.lineTo(p2.x, p2.y - topOff);
    ctx.lineTo(p2.x, p2.y - bottomOff);
    ctx.lineTo(p1.x, p1.y - bottomOff);
    ctx.closePath();
    ctx.stroke();

    const panes = Math.max(2, Math.round((endTile - startTile) / 2));
    ctx.lineWidth = 3;
    for (let i = 1; i < panes; i++) {
      const t = i / panes;
      const mx = p1.x + (p2.x - p1.x) * t;
      const my = p1.y + (p2.y - p1.y) * t;
      ctx.beginPath();
      ctx.moveTo(mx, my - topOff);
      ctx.lineTo(mx, my - bottomOff);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - topOff + 34);
    ctx.lineTo(p2.x, p2.y - topOff + 34);
    ctx.stroke();
  }

  private drawPhotoWall(
    ctx: CanvasRenderingContext2D,
    polaroids: WorldSyncState['polaroids']
  ): void {
    const startP = tileToIso(3.2, 0);
    const endP = tileToIso(8.8, 0);
    const yOff = -126;

    // Warm wood mounting pegs on wall
    for (const peg of [startP, endP]) {
      ctx.fillStyle = '#5c381f';
      ctx.beginPath();
      ctx.arc(peg.x, peg.y + yOff, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b9824f';
      ctx.beginPath();
      ctx.arc(peg.x - 1, peg.y + yOff - 1, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draped jute twine (gentle catenary curve)
    const midX = (startP.x + endP.x) * 0.5;
    const midY = (startP.y + endP.y) * 0.5 + yOff + 22;
    ctx.strokeStyle = '#9b744c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(startP.x, startP.y + yOff);
    ctx.quadraticCurveTo(midX, midY, endP.x, endP.y + yOff);
    ctx.stroke();

    // Small warm fairy dots along the twine
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const fx = (1 - t) * (1 - t) * startP.x + 2 * (1 - t) * t * midX + t * t * endP.x;
      const fy = (1 - t) * (1 - t) * (startP.y + yOff) + 2 * (1 - t) * t * midY + t * t * (endP.y + yOff);
      ctx.fillStyle = 'rgba(255, 224, 130, 0.32)';
      ctx.beginPath();
      ctx.arc(fx, fy + 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b8';
      ctx.fillRect(Math.round(fx - 1.5), Math.round(fy + 0.5), 3, 3);
    }

    // Up to 5 hanging Polaroid cards with tiny wooden clothespins
    const count = 5;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.65) / (count + 0.3);
      const px = (1 - t) * (1 - t) * startP.x + 2 * (1 - t) * t * midX + t * t * endP.x;
      const py = (1 - t) * (1 - t) * (startP.y + yOff) + 2 * (1 - t) * t * midY + t * t * (endP.y + yOff);
      const tilt = ((i % 2 === 0 ? -1 : 1) * (0.04 + (i % 3) * 0.025));

      ctx.save();
      ctx.translate(px, py + 4);
      ctx.transform(1, 0.5, 0, 1, 0, 0);
      ctx.rotate(tilt);

      // Soft shadow
      ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
      ctx.fillRect(-10, 4, 24, 30);

      // Cream Polaroid paper frame
      ctx.fillStyle = '#faf2e1';
      ctx.fillRect(-12, 0, 24, 30);
      ctx.strokeStyle = 'rgba(130, 96, 62, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-12, 0, 24, 30);

      // Inner photo area
      const photo = polaroids[i];
      if (photo) {
        const cached = this.getPolaroidThumb(photo);
        if (cached && cached.complete && cached.naturalWidth > 0) {
          ctx.drawImage(cached, -10, 3, 20, 18);
        } else {
          ctx.fillStyle = '#c8a98a';
          ctx.fillRect(-10, 3, 20, 18);
        }
      } else {
        ctx.fillStyle = '#e7dac2';
        ctx.fillRect(-10, 3, 20, 18);
        ctx.fillStyle = '#b99d7d';
        ctx.fillRect(-3, 11, 6, 2);
        ctx.fillRect(-1, 9, 2, 6);
      }

      // Tiny wooden clothespin at top center
      ctx.fillStyle = '#b8824c';
      ctx.fillRect(-2, -6, 4, 9);
      ctx.fillStyle = '#734b28';
      ctx.fillRect(-2, -2, 4, 1.5);

      ctx.restore();
    }
  }

  private polaroidThumbCache = new Map<string, HTMLImageElement>();

  private getPolaroidThumb(photo: WorldSyncState['polaroids'][number]): HTMLImageElement | null {
    const existing = this.polaroidThumbCache.get(photo.id);
    if (existing) return existing;
    const img = new Image();
    img.onload = () => {
      // Force static cache rebuild once thumbnail decodes
      this.staticLayerKey = '';
    };
    img.src = photo.imageDataUrl;
    this.polaroidThumbCache.set(photo.id, img);
    return img;
  }

  private drawGalleryWallFrames(ctx: CanvasRenderingContext2D, paintings: Painting[]): void {
    for (let idx = 0; idx < 6; idx++) {
      const tileX = 14.3 + idx * 1.45;
      const base = tileToIso(tileX, 0);
      const cx = base.x;
      const cy = base.y - 106;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.transform(1, 0.5, 0, 1, 0, 0);

      ctx.fillStyle = '#c89c4f';
      ctx.fillRect(-5, -27, 10, 4);
      ctx.fillStyle = 'rgba(255, 232, 165, 0.25)';
      ctx.beginPath();
      ctx.moveTo(-4, -23);
      ctx.lineTo(4, -23);
      ctx.lineTo(18, 12);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#6f4828';
      ctx.fillRect(-19, -19, 38, 38);
      ctx.fillStyle = '#a47043';
      ctx.fillRect(-17, -17, 34, 34);
      ctx.fillStyle = '#f8f1e2';
      ctx.fillRect(-15, -15, 30, 30);

      const painting = paintings[idx];
      if (painting) {
        const artCanvas = this.getPaintingCanvas(painting);
        ctx.drawImage(artCanvas, -14, -14, 28, 28);
      } else {
        ctx.fillStyle = '#e7dac2';
        ctx.fillRect(-13, -13, 26, 26);
        ctx.fillStyle = '#bfa989';
        ctx.fillRect(-4, -1, 8, 2);
        ctx.fillRect(-1, -4, 2, 8);
      }
      ctx.restore();
    }
  }

  private drawBasementWallSconces(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const leftPositions = [4.2, 9.4, 15.2, 20.2];
    const rightPositions = [4.5, 15.4, 20.4];
    const drawSconce = (wx: number, wy: number, phase: number) => {
      const flicker = 0.9 + Math.sin(timeSec * 5.2 + phase) * 0.1;
      // Soft amber wall halo behind lamp
      const halo = ctx.createRadialGradient(wx, wy - 4, 2, wx, wy - 4, 38 * flicker);
      halo.addColorStop(0, 'rgba(255, 224, 138, 0.52)');
      halo.addColorStop(1, 'rgba(255, 180, 82, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(wx, wy - 4, 38 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Brass wall bracket & frosted warm glass lantern
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(Math.round(wx - 5), Math.round(wy - 12), 10, 18);
      ctx.fillStyle = '#c89b4b';
      ctx.fillRect(Math.round(wx - 4), Math.round(wy + 1), 8, 4);
      ctx.fillRect(Math.round(wx - 3), Math.round(wy - 11), 6, 3);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(Math.round(wx - 3), Math.round(wy - 8), 6, 9);
      ctx.fillStyle = '#fff9df';
      ctx.fillRect(Math.round(wx - 1), Math.round(wy - 6), 2, 5);
    };

    leftPositions.forEach((ty, i) => {
      const p = tileToIso(0, ty);
      drawSconce(p.x + 2, p.y - 104, i * 1.3);
    });
    rightPositions.forEach((tx, i) => {
      const p = tileToIso(tx, 0);
      drawSconce(p.x - 2, p.y - 104, i * 1.9 + 2);
    });
  }

  /** 2F 主卧暖光床头壁灯（与床头灯开关联动） */
  private drawBedroomWallSconces(ctx: CanvasRenderingContext2D, world: WorldSyncState, timeSec: number): void {
    const lamps = [
      { ty: 7.4, on: world.bedsideLamps.left, phase: 0.4 },
      { ty: 12.2, on: world.bedsideLamps.right, phase: 2.1 },
    ];
    for (const lp of lamps) {
      const p = tileToIso(0, lp.ty);
      const wx = p.x + 2;
      const wy = p.y - 98;
      if (lp.on) {
        const fl = 0.92 + Math.sin(timeSec * 3.8 + lp.phase) * 0.08;
        const g = ctx.createRadialGradient(wx, wy, 2, wx, wy, 34 * fl);
        g.addColorStop(0, 'rgba(255, 230, 158, 0.56)');
        g.addColorStop(1, 'rgba(255, 198, 108, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wx, wy, 34 * fl, 0, Math.PI * 2);
        ctx.fill();
      }
      // Brass arm + pleated fabric sconce shade
      ctx.fillStyle = '#c59846';
      ctx.fillRect(Math.round(wx - 2), Math.round(wy + 3), 4, 8);
      ctx.fillStyle = lp.on ? '#fff2c6' : '#d8cdb8';
      ctx.beginPath();
      ctx.moveTo(wx - 7, wy + 3);
      ctx.lineTo(wx - 4, wy - 7);
      ctx.lineTo(wx + 4, wy - 7);
      ctx.lineTo(wx + 7, wy + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** 3F 阁楼坡顶木梁、星空暗纹纱帘与波西米亚彩色编织挂毯 */
  private drawAtticRaftersAndTapestry(ctx: CanvasRenderingContext2D): void {
    // 1. Sloped attic timber roof rafters along both walls
    const leftTop = tileToIso(0, 0);
    const leftEnd = tileToIso(0, MAP_ROWS);
    const rightEnd = tileToIso(MAP_COLS, 0);
    ctx.save();
    ctx.strokeStyle = 'rgba(118, 86, 56, 0.52)';
    ctx.lineWidth = 5;
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const lx = leftTop.x + (leftEnd.x - leftTop.x) * t;
      const ly = leftTop.y + (leftEnd.y - leftTop.y) * t;
      ctx.beginPath();
      ctx.moveTo(lx, ly - WALL_HEIGHT - 12);
      ctx.lineTo(lx + 24, ly - WALL_HEIGHT + 28);
      ctx.stroke();

      const rx = leftTop.x + (rightEnd.x - leftTop.x) * t;
      const ry = leftTop.y + (rightEnd.y - leftTop.y) * t;
      ctx.beginPath();
      ctx.moveTo(rx, ry - WALL_HEIGHT - 12);
      ctx.lineTo(rx - 24, ry - WALL_HEIGHT + 28);
      ctx.stroke();
    }

    // 2. Colorful Bohemian woven macramé tapestry on left wall (above fireplace / reading nook)
    const tapBase = tileToIso(0, 14.5);
    ctx.save();
    ctx.translate(tapBase.x + 12, tapBase.y - 108);
    ctx.transform(1, -0.5, 0, 1, 0, 0);
    // Wooden hanging dowel
    ctx.fillStyle = '#7c5332';
    ctx.fillRect(-34, -26, 68, 4);
    // Cream woven textile base
    ctx.fillStyle = '#f5ead6';
    ctx.fillRect(-28, -22, 56, 48);
    // Terracotta, mustard & indigo geometric boho bands
    ctx.fillStyle = '#c85a44';
    ctx.fillRect(-28, -16, 56, 8);
    ctx.fillStyle = '#384c6e';
    ctx.fillRect(-28, -4, 56, 10);
    ctx.fillStyle = '#e0a943';
    for (let d = -20; d <= 20; d += 10) {
      ctx.beginPath();
      ctx.moveTo(d, -3);
      ctx.lineTo(d + 4, 1);
      ctx.lineTo(d, 5);
      ctx.lineTo(d - 4, 1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5f8772';
    ctx.fillRect(-28, 10, 56, 7);
    // Bottom macramé tassels
    ctx.strokeStyle = '#d49a6a';
    ctx.lineWidth = 2;
    for (let x = -24; x <= 24; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x, 34);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Starry sheer curtain swag near 3F right sky window
    const c1 = tileToIso(13.6, 0);
    const c2 = tileToIso(22.6, 0);
    ctx.strokeStyle = 'rgba(62, 76, 128, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y - WALL_HEIGHT + 12);
    ctx.quadraticCurveTo((c1.x + c2.x) * 0.5, (c1.y + c2.y) * 0.5 - WALL_HEIGHT + 34, c2.x, c2.y - WALL_HEIGHT + 12);
    ctx.stroke();
    ctx.restore();
  }

  /** 4F 现代健身房全景落地镜墙（左侧墙整面玻璃镜） */
  private drawGymMirrorWall(ctx: CanvasRenderingContext2D): void {
    const p1 = tileToIso(0, 3.0);
    const p2 = tileToIso(0, 20.6);
    const bottomOff = 14;
    const topOff = WALL_HEIGHT - 16;

    ctx.save();
    // Sleek matte-black outer aluminum frame
    ctx.fillStyle = '#1f242c';
    ctx.beginPath();
    ctx.moveTo(p1.x - 2, p1.y - topOff - 3);
    ctx.lineTo(p2.x + 2, p2.y - topOff - 3);
    ctx.lineTo(p2.x + 2, p2.y - bottomOff + 3);
    ctx.lineTo(p1.x - 2, p1.y - bottomOff + 3);
    ctx.closePath();
    ctx.fill();

    // Clip to mirror glass pane
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - topOff);
    ctx.lineTo(p2.x, p2.y - topOff);
    ctx.lineTo(p2.x, p2.y - bottomOff);
    ctx.lineTo(p1.x, p1.y - bottomOff);
    ctx.closePath();
    ctx.clip();

    // Cool crisp silvery-blue mirror gradient
    const minY = Math.min(p1.y, p2.y) - topOff;
    const maxY = Math.max(p1.y, p2.y) - bottomOff;
    const grad = ctx.createLinearGradient(p1.x, minY, p2.x, maxY);
    grad.addColorStop(0, '#c8dce8');
    grad.addColorStop(0.35, '#e6f2f8');
    grad.addColorStop(0.68, '#bfd5e3');
    grad.addColorStop(1, '#dcebf3');
    ctx.fillStyle = grad;
    ctx.fillRect(Math.min(p1.x, p2.x) - 10, minY - 10, Math.abs(p2.x - p1.x) + 20, maxY - minY + 30);

    // Subtle reflected gym floor charcoal band along lower mirror edge
    ctx.fillStyle = 'rgba(42, 50, 62, 0.22)';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - bottomOff - 36);
    ctx.lineTo(p2.x, p2.y - bottomOff - 36);
    ctx.lineTo(p2.x, p2.y - bottomOff);
    ctx.lineTo(p1.x, p1.y - bottomOff);
    ctx.closePath();
    ctx.fill();

    // Diagonal bright white glass reflection streaks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 10;
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.4) / 6;
      const gx = p1.x + (p2.x - p1.x) * t;
      const gy = p1.y + (p2.y - p1.y) * t;
      ctx.beginPath();
      ctx.moveTo(gx - 28, gy - topOff);
      ctx.lineTo(gx + 18, gy - bottomOff);
      ctx.stroke();
    }

    // Vertical mirror panel seam dividers (5 panoramic mirror panels)
    ctx.strokeStyle = 'rgba(30, 38, 48, 0.42)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      const sx = p1.x + (p2.x - p1.x) * t;
      const sy = p1.y + (p2.y - p1.y) * t;
      ctx.beginPath();
      ctx.moveTo(sx, sy - topOff);
      ctx.lineTo(sx, sy - bottomOff);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 4F 健身房冷白线性顶灯（墙顶 LED 灯带） */
  private drawGymLinearLights(ctx: CanvasRenderingContext2D, tod: TimeOfDay, timeSec: number): void {
    const p1 = tileToIso(0, 2.5);
    const p2 = tileToIso(0, 21.0);
    const p3 = tileToIso(2.0, 0);
    const p4 = tileToIso(9.5, 0);
    const intensity = tod === 'night' ? 0.96 : tod === 'dusk' ? 0.85 : 0.7;
    const pulse = 0.96 + Math.sin(timeSec * 2.2) * 0.04;

    const drawStrip = (a: Vec2, b: Vec2) => {
      // Soft cool-white LED glow halo
      ctx.strokeStyle = `rgba(210, 242, 255, ${(0.34 * intensity * pulse).toFixed(3)})`;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - WALL_HEIGHT + 6);
      ctx.lineTo(b.x, b.y - WALL_HEIGHT + 6);
      ctx.stroke();

      // Crisp LED tube core
      ctx.strokeStyle = `rgba(244, 252, 255, ${(0.95 * intensity).toFixed(3)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - WALL_HEIGHT + 6);
      ctx.lineTo(b.x, b.y - WALL_HEIGHT + 6);
      ctx.stroke();
    };

    ctx.save();
    drawStrip(p1, p2);
    drawStrip(p3, p4);
    ctx.restore();
  }

  private drawInteriorFloors(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig,
    world: WorldSyncState,
    timeSec: number
  ): void {
    const { wood, agedWood, slateStone, walnutWood, paleDriftwood, gymRubber, kitchen, balcony } = this.assets.tiles;

    for (let tx = 0; tx < MAP_COLS; tx++) {
      for (let ty = 0; ty < MAP_ROWS; ty++) {
        // On 4F, leave the cantilevered sky abyss open so sky/clouds/treetops show beneath the pool!
        if (map.floor === 4 && tx >= 14.5 && ty >= 5.2) {
          const inSunDeck = tx <= 19.2 && ty >= 15.6 && ty <= 21.0;
          if (!inSunDeck) continue;
        }

        const iso = tileToIso(tx, ty);
        const dx = Math.round(iso.x - TILE_W * 0.5);
        const dy = Math.round(iso.y);

        let tileCanvas = wood[(tx * 3 + ty * 7) % wood.length];
        for (const z of map.zones) {
          if (tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h) {
            if (z.kind === 'aged_wood') {
              tileCanvas = agedWood[(tx * 5 + ty * 3) % agedWood.length];
            } else if (z.kind === 'slate_stone') {
              tileCanvas = slateStone[(tx * 3 + ty * 5) % slateStone.length];
            } else if (z.kind === 'walnut_wood') {
              tileCanvas = walnutWood[(tx * 3 + ty * 7) % walnutWood.length];
            } else if (z.kind === 'pale_driftwood') {
              tileCanvas = paleDriftwood[(tx * 5 + ty * 3) % paleDriftwood.length];
            } else if (z.kind === 'gym_rubber') {
              tileCanvas = gymRubber[(tx * 3 + ty * 5) % gymRubber.length];
            } else if (z.kind === 'kitchen_tile' || z.kind === 'bath_tile') {
              tileCanvas = kitchen[(tx + ty) & 1];
            } else if (z.kind === 'balcony_deck') {
              tileCanvas = balcony;
            }
          }
        }
        ctx.drawImage(tileCanvas, dx, dy);

        const balconyStartY = map.floor === 4 ? 5.2 : map.floor === 3 ? 9 : 15;
        if ((map.floor === 2 || map.floor === 3 || map.floor === 4) && tx >= 12.5 && ty >= balconyStartY) {
          if (world.weather === 'snow') {
            ctx.fillStyle = 'rgba(244, 250, 255, 0.25)';
            ctx.beginPath();
            ctx.moveTo(iso.x, iso.y);
            ctx.lineTo(iso.x + 32, iso.y + 16);
            ctx.lineTo(iso.x, iso.y + 32);
            ctx.lineTo(iso.x - 32, iso.y + 16);
            ctx.closePath();
            ctx.fill();
          } else if (world.weather === 'rain' && (tx + ty + Math.floor(timeSec * 3)) % 7 === 0) {
            ctx.strokeStyle = 'rgba(210, 232, 255, 0.35)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(iso.x, iso.y + 16, 6, 3, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    }

    // 4F modern gym athletic floor zone markings & glass sliding door threshold!
    if (map.floor === 4) {
      this.drawGymFloorMarkings(ctx);
    }

    for (const z of map.zones) {
      if (z.kind.startsWith('rug_') || z.kind === 'gallery_runner') {
        this.drawCozyRug(ctx, z);
      }
    }
  }

  /** 4F 健身房地面分区线（力量区 / 伸展区）与阳台落地玻璃推拉门轨道 */
  private drawGymFloorMarkings(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    // Subtle cyan/white functional zone boundary lines on charcoal rubber mat
    ctx.strokeStyle = 'rgba(120, 215, 240, 0.28)';
    ctx.lineWidth = 2;
    const drawLine = (x1: number, y1: number, x2: number, y2: number) => {
      const a = tileToIso(x1, y1);
      const b = tileToIso(x2, y2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    // Strength lifting zone box around squat rack & dumbbell area
    drawLine(1.2, 5.0, 10.8, 5.0);
    drawLine(10.8, 5.0, 10.8, 12.8);
    drawLine(1.2, 12.8, 10.8, 12.8);
    // Cardio / Yoga lane divider
    ctx.strokeStyle = 'rgba(226, 236, 246, 0.22)';
    ctx.setLineDash([6, 6]);
    drawLine(4.6, 13.4, 4.6, 21.4);
    ctx.setLineDash([]);

    // Sleek black aluminum sliding glass door threshold track along x = 12.4
    const t1 = tileToIso(12.4, 5.2);
    const t2 = tileToIso(12.4, 21.2);
    ctx.strokeStyle = '#1e242d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(t1.x, t1.y);
    ctx.lineTo(t2.x, t2.y);
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(t1.x + 1, t1.y);
    ctx.lineTo(t2.x + 1, t2.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawCozyRug(ctx: CanvasRenderingContext2D, zone: FloorZoneRect): void {
    if (zone.kind === 'rug_round_bedroom') {
      // 2F Forest-Walnut Bedroom: true isometric circular woven rug!
      const center = tileToIso(zone.x + zone.w * 0.5, zone.y + zone.h * 0.5);
      const rx = 148;
      const ry = 74;
      ctx.save();
      ctx.fillStyle = 'rgba(35, 22, 12, 0.18)';
      ctx.beginPath();
      ctx.ellipse(center.x, center.y + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7e9479';
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2e9d8';
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b99664';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(126, 148, 121, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx * 0.48, ry * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const p1 = tileToIso(zone.x, zone.y);
    const p2 = tileToIso(zone.x + zone.w, zone.y);
    const p3 = tileToIso(zone.x + zone.w, zone.y + zone.h);
    const p4 = tileToIso(zone.x, zone.y + zone.h);

    const styleMap: Record<string, { outer: string; inner: string; accent: string }> = {
      rug_living: { outer: '#c56e52', inner: '#f1e3c8', accent: '#d99e63' },
      rug_entry: { outer: '#b87649', inner: '#e8d4b4', accent: '#8e9e79' },
      rug_bedroom: { outer: '#859c7b', inner: '#f4ebda', accent: '#c9a675' },
      rug_study: { outer: '#526b5c', inner: '#e8dec9', accent: '#c98e4c' },
      rug_cellar: { outer: '#87433a', inner: '#cbb596', accent: '#b37a42' },
      rug_nook: { outer: '#5e6b52', inner: '#d4c3a4', accent: '#b87f47' },
      rug_bath: { outer: '#7ca3a0', inner: '#f3eee2', accent: '#c9a675' },
      gallery_runner: { outer: '#a66246', inner: '#ebd9be', accent: '#d69c5e' },
    };
    const st = styleMap[zone.kind] || styleMap.rug_living;

    ctx.fillStyle = 'rgba(55, 34, 18, 0.16)';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y + 3);
    ctx.lineTo(p2.x, p2.y + 3);
    ctx.lineTo(p3.x, p3.y + 3);
    ctx.lineTo(p4.x, p4.y + 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = st.outer;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();

    const inset = 0.35;
    const i1 = tileToIso(zone.x + inset, zone.y + inset);
    const i2 = tileToIso(zone.x + zone.w - inset, zone.y + inset);
    const i3 = tileToIso(zone.x + zone.w - inset, zone.y + zone.h - inset);
    const i4 = tileToIso(zone.x + inset, zone.y + zone.h - inset);
    ctx.fillStyle = st.inner;
    ctx.beginPath();
    ctx.moveTo(i1.x, i1.y);
    ctx.lineTo(i2.x, i2.y);
    ctx.lineTo(i3.x, i3.y);
    ctx.lineTo(i4.x, i4.y);
    ctx.closePath();
    ctx.fill();

    const m1 = tileToIso(zone.x + zone.w * 0.5, zone.y + inset * 2);
    const m2 = tileToIso(zone.x + zone.w - inset * 2, zone.y + zone.h * 0.5);
    const m3 = tileToIso(zone.x + zone.w * 0.5, zone.y + zone.h - inset * 2);
    const m4 = tileToIso(zone.x + inset * 2, zone.y + zone.h * 0.5);
    ctx.strokeStyle = st.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m1.x, m1.y);
    ctx.lineTo(m2.x, m2.y);
    ctx.lineTo(m3.x, m3.y);
    ctx.lineTo(m4.x, m4.y);
    ctx.closePath();
    ctx.stroke();
  }

  private drawWindowLightShafts(ctx: CanvasRenderingContext2D, map: FloorMapConfig, world: WorldSyncState): void {
    if (world.weather === 'rain' && world.timeOfDay === 'day') return;
    const shaftColor =
      world.timeOfDay === 'day'
        ? 'rgba(255, 244, 198, 0.22)'
        : world.timeOfDay === 'dusk'
          ? 'rgba(255, 178, 108, 0.24)'
          : 'rgba(155, 195, 255, 0.12)';

    ctx.save();
    ctx.fillStyle = shaftColor;
    for (const win of map.windows) {
      if (win.wall === 'right') {
        const a = tileToIso(win.start + 0.2, 0.1);
        const b = tileToIso(win.end - 0.2, 0.1);
        const c = tileToIso(win.end - 0.4, 5.2);
        const d = tileToIso(win.start + 0.0, 5.2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
      } else {
        const a = tileToIso(0.1, win.start + 0.2);
        const b = tileToIso(0.1, win.end - 0.2);
        const c = tileToIso(4.6, win.end - 0.2);
        const d = tileToIso(4.6, win.start + 0.2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Custom 2.5D Hi-Bit Warm-Oak & Brass Villa Elevator with animated sliding doors & glowing floor dial!
   */
  /**
   * Static architectural walnut & brushed-brass elevator shaft casing,
   * pre-baked into the per-floor offscreen static cache for zero per-frame cost!
   */
  private drawElevatorStaticShaft(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig
  ): void {
    const elev = map.furniture.find((f) => f.spriteKey === 'elevator');
    if (!elev) return;
    const iso = tileToIso(elev.x, elev.y);
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    // Subtle recessed floor mat & contact shadow baked on floor
    ctx.fillStyle = 'rgba(34, 20, 11, 0.26)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, 62, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Isometric skewed facade aligned with Top-Right wall (+1x, +0.5y slope)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, 0.5, 0, 1, 0, 0);

    // 3D deep American walnut left-return shaft housing
    ctx.fillStyle = '#331c10';
    ctx.fillRect(-56, -142, 13, 134);
    ctx.fillStyle = '#53301b';
    ctx.fillRect(-54, -140, 10, 130);
    ctx.fillStyle = '#6b4024';
    ctx.fillRect(-52, -138, 3, 126);
    // Horizontal brass reveal bands on shaft side
    ctx.fillStyle = '#ba8b40';
    ctx.fillRect(-54, -136, 10, 2);
    ctx.fillRect(-54, -112, 10, 2);
    ctx.fillRect(-54, -14, 10, 2);

    // Outer stepped walnut cornice crown at top
    ctx.fillStyle = '#2d180e';
    ctx.fillRect(-48, -145, 104, 8);
    ctx.fillStyle = '#6c4124';
    ctx.fillRect(-46, -143, 100, 4);
    ctx.fillStyle = '#ddb15e';
    ctx.fillRect(-46, -139, 100, 2);

    // Main outer walnut portal surround with dark pixel frame
    ctx.fillStyle = '#2e1a10';
    ctx.fillRect(-45, -138, 98, 134);
    ctx.fillStyle = '#5d371f';
    ctx.fillRect(-43, -136, 94, 130);

    // Recessed walnut grain side pilasters (left & right)
    ctx.fillStyle = '#734729';
    ctx.fillRect(-41, -112, 6, 102);
    ctx.fillRect(35, -112, 14, 102);
    ctx.fillStyle = '#482916';
    ctx.fillRect(-39, -108, 2, 94);

    // Brushed brass stepped architrave frame around doorway
    ctx.fillStyle = '#9c6e2c';
    ctx.fillRect(-36, -114, 72, 106);
    ctx.fillStyle = '#deb462'; // Bright brushed brass highlight
    ctx.fillRect(-35, -113, 70, 104);
    ctx.fillStyle = '#f5d792'; // Top/left metallic specular edge
    ctx.fillRect(-35, -113, 70, 2);
    ctx.fillRect(-35, -113, 2, 104);
    ctx.fillStyle = '#7a521d'; // Inner shadow bevel
    ctx.fillRect(-33, -111, 66, 101);

    // Corner brass decorative studs
    ctx.fillStyle = '#fff0b8';
    ctx.fillRect(-40, -132, 2, 2);
    ctx.fillRect(46, -132, 2, 2);
    ctx.fillRect(-40, -14, 2, 2);
    ctx.fillRect(46, -14, 2, 2);

    // Lintel walnut transom panel around LED housing
    ctx.fillStyle = '#4e2d19';
    ctx.fillRect(-35, -134, 70, 19);
    ctx.fillStyle = '#c89848';
    ctx.fillRect(-35, -116, 70, 1);

    // Right-side brushed brass call-button backing plate (static plate; lights animate dynamically)
    ctx.fillStyle = '#3b2213';
    ctx.fillRect(38, -74, 11, 24);
    ctx.fillStyle = '#c99a4a';
    ctx.fillRect(39, -73, 9, 22);
    ctx.fillStyle = '#efd08a';
    ctx.fillRect(39, -73, 9, 1);
    ctx.fillRect(39, -73, 1, 22);
    ctx.fillStyle = '#8b6123';
    ctx.fillRect(40, -72, 7, 20);

    // Brushed brass grooved threshold sill plate
    ctx.fillStyle = '#402616';
    ctx.fillRect(-37, -10, 74, 6);
    ctx.fillStyle = '#d9ac59';
    ctx.fillRect(-36, -9, 72, 4);
    ctx.fillStyle = '#f5dc9b';
    ctx.fillRect(-36, -9, 72, 1);
    ctx.fillStyle = '#8f6524';
    ctx.fillRect(-34, -7, 68, 1);

    ctx.restore();
  }

  private drawVillaElevator(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    floor: FloorId,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);
    const rawOpen = Math.max(0, Math.min(1, this.elevatorVis.doorOpen));
    // Smooth ease-in-out cubic curve for velvet sliding glass doors
    const open = rawOpen < 0.5
      ? 4 * rawOpen * rawOpen * rawOpen
      : 1 - Math.pow(-2 * rawOpen + 2, 3) / 2;

    if (highlighted) {
      const pulse = 0.52 + 0.36 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 5, 65, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Isometric skewed dynamic cabin interior, translucent glass sliding doors, LED dial & breathing buttons
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, 0.5, 0, 1, 0, 0);

    // 1. Warm interior cabin (always rendered behind semi-transparent glass so interior lamp glows through!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(-32, -109, 64, 99);
    ctx.clip();

    const cabGrad = ctx.createLinearGradient(0, -109, 0, -10);
    cabGrad.addColorStop(0, '#ffeab0');
    cabGrad.addColorStop(0.32, '#e3ad68');
    cabGrad.addColorStop(0.72, '#a36a3a');
    cabGrad.addColorStop(1, '#6d4121');
    ctx.fillStyle = cabGrad;
    ctx.fillRect(-32, -109, 64, 99);

    // Interior walnut vertical wainscoting slats
    ctx.fillStyle = 'rgba(72, 40, 18, 0.32)';
    for (let sx = -26; sx <= 26; sx += 8) {
      ctx.fillRect(sx, -56, 2, 46);
    }

    // Interior recessed mirror & warm brass wall sconce lamp
    ctx.fillStyle = 'rgba(255, 248, 224, 0.36)';
    ctx.fillRect(-19, -92, 38, 34);
    ctx.strokeStyle = 'rgba(224, 180, 96, 0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-19, -92, 38, 34);

    // Warm yellow sconce lamps (left & right inside cab + overhead glow)
    const lampPulse = 0.88 + 0.12 * Math.sin(timeSec * 2.4);
    const overheadGlow = ctx.createRadialGradient(0, -103, 2, 0, -92, 36);
    overheadGlow.addColorStop(0, `rgba(255, 244, 190, ${0.75 * lampPulse})`);
    overheadGlow.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = overheadGlow;
    ctx.fillRect(-32, -109, 64, 54);

    // Left & right tiny wall sconces
    ctx.fillStyle = '#fff3b8';
    ctx.fillRect(-26, -86, 4, 6);
    ctx.fillRect(22, -86, 4, 6);
    ctx.fillStyle = '#d4a24d';
    ctx.fillRect(-26, -80, 4, 2);
    ctx.fillRect(22, -80, 4, 2);

    // Brass interior handrail
    ctx.fillStyle = '#e5bd6c';
    ctx.fillRect(-30, -50, 60, 3);
    ctx.fillStyle = '#996a2a';
    ctx.fillRect(-30, -47, 60, 1);

    // 2. Animated Semi-Transparent Sightseeing Glass Double Doors with Diagonal Specular Highlights!
    const slidePx = Math.round(open * 30);

    const drawGlassDoorLeaf = (x0: number, isLeft: boolean) => {
      // Hollow outer walnut stile & rail door frame around the (x0+4, -104, 24x62) glass aperture
      // so the warm amber interior wall sconces & walnut cabin truly shine through the glass!
      ctx.fillStyle = '#5c361d';
      ctx.fillRect(x0, -109, 32, 5);      // Top rail
      ctx.fillRect(x0, -104, 4, 64);      // Left stile
      ctx.fillRect(x0 + 28, -104, 4, 64); // Right stile
      ctx.fillRect(x0, -40, 32, 30);      // Lower solid walnut panel base
      ctx.fillStyle = '#754728';
      ctx.fillRect(x0 + 1, -108, 30, 3);
      ctx.fillRect(x0 + 1, -104, 2, 64);
      ctx.fillRect(x0 + 29, -104, 2, 64);
      ctx.fillRect(x0 + 1, -39, 30, 28);

      // Lower solid walnut kick panel with brass molding
      ctx.fillStyle = '#4a2a15';
      ctx.fillRect(x0 + 4, -38, 24, 25);
      ctx.fillStyle = '#6c4023';
      ctx.fillRect(x0 + 6, -36, 20, 21);
      ctx.fillStyle = '#cfa052';
      ctx.fillRect(x0 + 4, -40, 24, 2);

      // Upper sightseeing glass pane (semi-transparent so interior lamp & walnut panels show through!)
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 + 4, -104, 24, 62);
      ctx.clip();

      const glassTint = ctx.createLinearGradient(x0 + 4, -104, x0 + 28, -42);
      glassTint.addColorStop(0, 'rgba(196, 232, 246, 0.34)');
      glassTint.addColorStop(0.55, 'rgba(154, 198, 218, 0.24)');
      glassTint.addColorStop(1, 'rgba(255, 224, 152, 0.16)');
      ctx.fillStyle = glassTint;
      ctx.fillRect(x0 + 4, -104, 24, 62);

      // Crisp diagonal specular gloss streaks across the glass!
      ctx.fillStyle = 'rgba(255, 253, 245, 0.44)';
      ctx.beginPath();
      ctx.moveTo(x0 + 2, -82);
      ctx.lineTo(x0 + 20, -106);
      ctx.lineTo(x0 + 26, -106);
      ctx.lineTo(x0 + 4, -74);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 253, 245, 0.24)';
      ctx.beginPath();
      ctx.moveTo(x0 + 8, -44);
      ctx.lineTo(x0 + 30, -76);
      ctx.lineTo(x0 + 30, -70);
      ctx.lineTo(x0 + 13, -44);
      ctx.closePath();
      ctx.fill();

      // Delicate brass horizontal mullion transom bar
      ctx.fillStyle = '#cfa052';
      ctx.fillRect(x0 + 4, -74, 24, 2);
      ctx.restore();

      // Brushed brass inner window frame trim
      ctx.strokeStyle = '#d8aa58';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x0 + 4.5, -103.5, 23, 61);

      // Center meeting brass vertical edge + recessed pull handle
      const edgeX = isLeft ? x0 + 30 : x0;
      ctx.fillStyle = '#e2b866';
      ctx.fillRect(edgeX, -109, 2, 99);
      const handleX = isLeft ? x0 + 26 : x0 + 4;
      ctx.fillStyle = '#f5d996';
      ctx.fillRect(handleX, -66, 2, 14);
      ctx.fillStyle = '#7e551f';
      ctx.fillRect(handleX + 1, -66, 1, 14);
    };

    drawGlassDoorLeaf(-32 - slidePx, true);
    drawGlassDoorLeaf(0 + slidePx, false);

    // Subtle interior shadow along top & sides of doorway
    ctx.fillStyle = 'rgba(30, 16, 8, 0.24)';
    ctx.fillRect(-32, -109, 64, 4);
    ctx.restore();

    // 3. Glowing Pixel LED Floor Indicator Display above the doors (live floor + up/down arrows!)
    const ledFloor = this.elevatorVis.moving ? this.elevatorVis.displayFloor : floor;
    const ledCode = formatFloorCode(ledFloor);
    const movingUp =
      this.elevatorVis.moving &&
      getFloorOrder(this.elevatorVis.toFloor) > getFloorOrder(this.elevatorVis.fromFloor);
    const movingDown =
      this.elevatorVis.moving &&
      getFloorOrder(this.elevatorVis.toFloor) < getFloorOrder(this.elevatorVis.fromFloor);

    // Dark recessed LED glass bezel
    ctx.fillStyle = '#1b110c';
    ctx.fillRect(-25, -132, 50, 15);
    ctx.strokeStyle = '#e0b768';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-25, -132, 50, 15);

    // Subtle warm LED amber glow inside display
    const ledGlow = 0.24 + 0.1 * Math.sin(timeSec * 3.5);
    ctx.fillStyle = `rgba(255, 198, 92, ${ledGlow})`;
    ctx.fillRect(-23, -130, 46, 11);

    // Up arrow (left of floor code)
    const upLit = movingUp || (!this.elevatorVis.moving && floor !== 4 && highlighted);
    ctx.fillStyle = upLit ? '#ffe588' : 'rgba(180, 130, 74, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-17, -128);
    ctx.lineTo(-14, -122);
    ctx.lineTo(-20, -122);
    ctx.closePath();
    ctx.fill();

    // Down arrow (right of floor code)
    const downLit = movingDown || (!this.elevatorVis.moving && floor !== 0 && highlighted);
    ctx.fillStyle = downLit ? '#ffe588' : 'rgba(180, 130, 74, 0.35)';
    ctx.beginPath();
    ctx.moveTo(17, -121);
    ctx.lineTo(14, -127);
    ctx.lineTo(20, -127);
    ctx.closePath();
    ctx.fill();

    // Crisp glowing LED floor digits
    ctx.fillStyle = '#ffebb0';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ledCode, 0, -121);

    // 4. Breathing Brushed-Brass Up/Down Call Button Panel on Right Frame
    const breathe = 0.52 + 0.48 * Math.sin(timeSec * 3.2);
    const activeGlow = highlighted || this.elevatorVis.moving || open > 0.05;
    const btnAlpha = activeGlow ? 0.95 : 0.48 + 0.32 * breathe;

    // Upper call button glow + micro triangle
    if (floor !== 3) {
      ctx.fillStyle = `rgba(255, 224, 128, ${btnAlpha * 0.45})`;
      ctx.fillRect(40, -70, 7, 7);
      ctx.fillStyle = `rgba(255, 242, 176, ${btnAlpha})`;
      ctx.fillRect(42, -68, 3, 3);
    } else {
      ctx.fillStyle = '#5c4120';
      ctx.fillRect(42, -68, 3, 3);
    }

    // Lower call button glow + micro triangle
    if (floor !== 0) {
      ctx.fillStyle = `rgba(255, 224, 128, ${btnAlpha * 0.45})`;
      ctx.fillRect(40, -60, 7, 7);
      ctx.fillStyle = `rgba(255, 242, 176, ${btnAlpha})`;
      ctx.fillRect(42, -58, 3, 3);
    } else {
      ctx.fillStyle = '#5c4120';
      ctx.fillRect(42, -58, 3, 3);
    }

    ctx.restore();

    return {
      x: cx - 56,
      y: cy - 146,
      w: 112,
      h: 154,
      footY: cy,
    };
  }

  /**
   * Custom 2.5D Hi-Bit Brass Astronomical Telescope for 3F Stargazing Terrace!
   */
  private drawBrassTelescope(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 24, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 28, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wooden mahogany tripod legs
    ctx.strokeStyle = '#3a241b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx - 16, cy - 2);
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx + 16, cy - 2);
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx - 2, cy + 4);
    ctx.stroke();

    ctx.strokeStyle = '#8b5732';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx - 15, cy - 3);
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx + 15, cy - 3);
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx - 2, cy + 3);
    ctx.stroke();

    // Brass mount collar
    ctx.fillStyle = '#d4a657';
    ctx.fillRect(cx - 5, cy - 47, 10, 8);

    // Tilted polished brass optical tube pointing toward upper-right sky
    ctx.save();
    ctx.translate(cx, cy - 48);
    ctx.rotate(-0.56);
    // Dark pixel outline
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-26, -7, 56, 14);
    // Brass barrel
    ctx.fillStyle = '#d4a348';
    ctx.fillRect(-24, -5, 52, 10);
    // Specular highlight stripe
    ctx.fillStyle = '#f8df96';
    ctx.fillRect(-23, -4, 48, 3);
    // Deep bronze shadow underside
    ctx.fillStyle = '#996a26';
    ctx.fillRect(-23, 2, 48, 3);
    // Wide objective lens hood at front
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(22, -9, 11, 18);
    ctx.fillStyle = '#e4b85e';
    ctx.fillRect(23, -7, 8, 14);
    ctx.fillStyle = '#8fd0f5'; // Starlight lens glint
    ctx.fillRect(30, -6, 3, 12);
    // Eyepiece at rear
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-32, -4, 8, 8);
    ctx.fillStyle = '#b98332';
    ctx.fillRect(-30, -2, 6, 4);
    ctx.restore();

    return {
      x: cx - 28,
      y: cy - 78,
      w: 58,
      h: 82,
      footY: cy,
    };
  }

  /**
   * Custom 2.5D Hi-Bit Plush Corduroy Beanbag Chair for B1 Listening Corner!
   */
  private drawBeanbagChair(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    isSage: boolean,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);
    const main = isSage ? '#6f8f6b' : '#c66d4b';
    const light = isSage ? '#8eb089' : '#df8966';
    const shade = isSage ? '#4d674a' : '#964b31';

    ctx.fillStyle = 'rgba(30, 16, 8, 0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 38, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dark pixel outline shell
    ctx.fillStyle = '#3a241b';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 12, 32, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 10, cy - 28, 22, 18, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Base plump body
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 11, 29, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Seat cushion & high backrest
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 15, 27, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 10, cy - 28, 19, 15, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Soft highlight crease & cozy throw pillow accent
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(cx - 12, cy - 33, 12, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy - 16, 15, 7, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Tiny cream knitted bolster pillow
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 18, cy - 29, 14, 10);
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(cx - 17, cy - 28, 12, 8);

    return { x: cx - 34, y: cy - 48, w: 68, h: 52, footY: cy };
  }

  /**
   * Custom 2.5D Hi-Bit Warm-Oak Glass Curio & Memory Display Cabinet for B1!
   */
  private drawCollectionCabinet(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    ctx.fillStyle = 'rgba(30, 16, 8, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 54, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 58, 23, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, 0.5, 0, 1, 0, 0);

    // Side mahogany depth panel
    ctx.fillStyle = '#4e311d';
    ctx.fillRect(-48, -118, 10, 114);
    ctx.fillStyle = '#341f12';
    ctx.fillRect(-48, -118, 2, 114);

    // Main cabinet body
    ctx.fillStyle = '#341f12';
    ctx.fillRect(-40, -122, 84, 120);
    ctx.fillStyle = '#7b5031';
    ctx.fillRect(-38, -120, 80, 116);
    // Top cornice
    ctx.fillStyle = '#99673e';
    ctx.fillRect(-42, -124, 88, 7);

    // Upper warmly-lit glass display vitrine
    ctx.fillStyle = '#462c1c';
    ctx.fillRect(-32, -110, 68, 62);
    // Warm interior cabinet LED spotlight glow
    const glow = ctx.createLinearGradient(0, -110, 0, -48);
    glow.addColorStop(0, 'rgba(255, 228, 148, 0.45)');
    glow.addColorStop(1, 'rgba(255, 200, 110, 0.08)');
    ctx.fillStyle = glow;
    ctx.fillRect(-32, -110, 68, 62);

    // Shelf bars
    ctx.fillStyle = '#6f4628';
    ctx.fillRect(-32, -82, 68, 4);
    ctx.fillRect(-32, -52, 68, 4);

    // Miniature collectibles on top shelf: ceramic mug, glowing star jar, tiny framed polaroid
    ctx.fillStyle = '#f2e5ce';
    ctx.fillRect(-24, -95, 10, 12); // ceramic vase
    ctx.fillStyle = '#7cb6d9';
    ctx.fillRect(-4, -97, 12, 14); // starry glass jar
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(0, -93, 4, 4); // star glow inside jar
    ctx.fillStyle = '#faf3e4';
    ctx.fillRect(16, -98, 14, 15); // polaroid frame
    ctx.fillStyle = '#e08952';
    ctx.fillRect(18, -96, 10, 9);

    // Bottom shelf: vintage vinyl sleeves & amber scented candle
    const sleeveColors = ['#c9624b', '#6d9470', '#d8a451', '#5a6f94'];
    sleeveColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(-26 + i * 7, -72, 5, 19);
    });
    ctx.fillStyle = '#e59a4a';
    ctx.fillRect(14, -64, 10, 11); // candle jar
    ctx.fillStyle = '#fff2a2';
    ctx.fillRect(18, -68 + Math.round(Math.sin(timeSec * 9)), 2, 4); // tiny candle flame

    // Glass mullion & subtle reflection diagonal
    ctx.fillStyle = '#7b5031';
    ctx.fillRect(1, -110, 3, 62);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(-28, -108, 10, 58);

    // Lower solid wooden storage drawers with brass handles
    ctx.fillStyle = '#643f26';
    ctx.fillRect(-32, -44, 32, 34);
    ctx.fillRect(4, -44, 32, 34);
    ctx.fillStyle = '#d4a657';
    ctx.fillRect(-6, -30, 4, 8);
    ctx.fillRect(7, -30, 4, 8);

    ctx.restore();

    return { x: cx - 50, y: cy - 126, w: 100, h: 132, footY: cy };
  }

  /**
   * Custom Hi-Bit 2.5D Cozy Warm-Wood Pixel Christmas Tree with twinkling fairy lights & gift boxes!
   */
  private drawChristmasTree(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number,
    tod: TimeOfDay,
    festPhase: FestivalPhase = 'none',
    wishCount = 0,
    musicPlaying = false,
    treeConfig?: import('../types').ChristmasTreeConfig
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);
    drawCustomChristmasTree(ctx, cx, cy, 1, treeConfig ?? createDefaultTreeConfig(), {
      tod,
      timeSec,
      highlighted,
      festPhase,
      wishCount,
      musicPlaying,
    });
    return { x: cx - 42, y: cy - 130, w: 84, h: 136, footY: cy };
  }

  private drawSparklerStand(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);
    ctx.fillStyle = 'rgba(42, 24, 12, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 24, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wooden sparkler bucket with red holiday ribbon
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 11, cy - 20, 22, 19);
    ctx.fillStyle = '#8b5b34';
    ctx.fillRect(cx - 10, cy - 19, 20, 17);
    ctx.fillStyle = '#c94343';
    ctx.fillRect(cx - 10, cy - 13, 20, 4);
    ctx.fillStyle = '#f4ce6b';
    ctx.fillRect(cx - 2, cy - 13, 4, 4);

    // Three golden sparkler wands & firework cones sticking out with animated tiny sparks!
    const sticks = [
      { x: cx - 6, topY: cy - 35, col: '#f6d167' },
      { x: cx, topY: cy - 40, col: '#e3554f' },
      { x: cx + 6, topY: cy - 34, col: '#84cfa0' },
    ];
    sticks.forEach((st, idx) => {
      ctx.fillStyle = '#4a2e1b';
      ctx.fillRect(st.x - 1, st.topY, 2, cy - 19 - st.topY);
      ctx.fillStyle = st.col;
      ctx.fillRect(st.x - 2, st.topY, 4, 6);
      const tw = 0.5 + 0.5 * Math.sin(timeSec * 9 + idx * 2.1);
      ctx.fillStyle = `rgba(255, 244, 180, ${0.5 + 0.5 * tw})`;
      ctx.fillRect(st.x - 1, st.topY - 3, 2, 2);
    });

    return { x: cx - 18, y: cy - 44, w: 36, h: 46, footY: cy };
  }

  /** Custom Hi-Bit 2.5D Warm-Oak Study Desk with 4-Color Cipher Box & Deduction Notebook for 2F Study! */
  private drawBilingualBookshelf(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number,
    tod: TimeOfDay
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    // Floor shadow
    ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 1, 38, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Walnut outer frame
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 28, cy - 78, 56, 78);
    ctx.fillStyle = '#6f4225';
    ctx.fillRect(cx - 26, cy - 76, 52, 74);
    // Top walnut bevel crown
    ctx.fillStyle = '#99623b';
    ctx.fillRect(cx - 29, cy - 80, 58, 5);

    // Two recessed dark walnut shelf bays
    ctx.fillStyle = '#3d2417';
    ctx.fillRect(cx - 22, cy - 70, 44, 28);
    ctx.fillRect(cx - 22, cy - 36, 44, 28);

    // Upper shelf colorful book spines
    const upperBooks: Array<[number, number, string]> = [
      [-20, 19, '#c94c4c'],
      [-15, 22, '#e6c88a'],
      [-10, 17, '#4d8066'],
      [-5, 21, '#4f789e'],
      [1, 18, '#d99f4c'],
      [6, 22, '#9e6288'],
      [11, 19, '#5e8f6b'],
      [16, 16, '#c7684b'],
    ];
    for (const [ox, h, col] of upperBooks) {
      ctx.fillStyle = col;
      ctx.fillRect(cx + ox, cy - 43 - h, 4, h);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(cx + ox + 1, cy - 41 - h, 2, 2);
    }

    // Lower shelf colorful book spines + open golden bookmark plaque
    const lowerBooks: Array<[number, number, string]> = [
      [-20, 20, '#4f789e'],
      [-15, 17, '#c94c4c'],
      [-10, 22, '#d99f4c'],
      [-4, 18, '#4d8066'],
      [1, 21, '#b85c5c'],
      [7, 16, '#e6c88a'],
    ];
    for (const [ox, h, col] of lowerBooks) {
      ctx.fillStyle = col;
      ctx.fillRect(cx + ox, cy - 9 - h, 4, h);
    }
    // Small brass Bible bookmark sign on lower right
    ctx.fillStyle = '#e5bd67';
    ctx.fillRect(cx + 13, cy - 22, 8, 12);
    ctx.fillStyle = '#8b572a';
    ctx.fillRect(cx + 16, cy - 19, 2, 6);
    ctx.fillRect(cx + 15, cy - 18, 4, 2);

    // Warm yellow shelf reading lamp on top left
    const lampAlpha = tod === 'night' ? 0.36 : tod === 'dusk' ? 0.28 : 0.16;
    ctx.fillStyle = `rgba(255, 224, 136, ${lampAlpha})`;
    ctx.beginPath();
    ctx.arc(cx - 14, cy - 86, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 16, cy - 88, 5, 8);
    ctx.fillStyle = '#ffe58f';
    ctx.fillRect(cx - 19, cy - 91, 11, 6);

    // Little trailing green plant on top right
    ctx.fillStyle = '#b56e45';
    ctx.fillRect(cx + 12, cy - 87, 8, 7);
    ctx.fillStyle = '#4f8f54';
    ctx.fillRect(cx + 10, cy - 93, 12, 7);
    ctx.fillStyle = '#74b56a';
    ctx.fillRect(cx + 12, cy - 95, 7, 4);
    ctx.fillRect(cx + 19, cy - 86, 3, 6);

    return { x: cx - 34, y: cy - 96, w: 68, h: 100, footY: cy };
  }

  private drawStudyCipherDesk(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    // Floor shadow
    ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 42, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 46, 20, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Four sturdy walnut desk legs
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 32, cy - 28, 6, 26);
    ctx.fillRect(cx + 26, cy - 28, 6, 26);
    ctx.fillRect(cx - 24, cy - 18, 5, 20);
    ctx.fillRect(cx + 19, cy - 18, 5, 20);
    ctx.fillStyle = '#6c4225';
    ctx.fillRect(cx - 31, cy - 27, 4, 24);
    ctx.fillRect(cx + 27, cy - 27, 4, 24);

    // Desk front apron & brass drawer handles
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 34, cy - 36, 68, 13);
    ctx.fillStyle = '#8b5832';
    ctx.fillRect(cx - 32, cy - 34, 64, 9);
    ctx.fillStyle = '#e0b768';
    ctx.fillRect(cx - 18, cy - 31, 8, 2);
    ctx.fillRect(cx + 10, cy - 31, 8, 2);

    // Isometric tabletop diamond / bevelled warm-oak desktop
    ctx.fillStyle = '#3a241b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 54);
    ctx.lineTo(cx + 40, cy - 36);
    ctx.lineTo(cx, cy - 20);
    ctx.lineTo(cx - 40, cy - 36);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#bd8852';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.lineTo(cx + 37, cy - 36);
    ctx.lineTo(cx, cy - 22);
    ctx.lineTo(cx - 37, cy - 36);
    ctx.closePath();
    ctx.fill();

    // Open cream deduction notebook on left side of desk
    ctx.fillStyle = '#f8efd9';
    ctx.fillRect(cx - 20, cy - 42, 15, 11);
    ctx.fillStyle = '#bfa684';
    ctx.fillRect(cx - 13, cy - 42, 1, 11);
    ctx.fillRect(cx - 18, cy - 39, 4, 1);
    ctx.fillRect(cx - 18, cy - 36, 4, 1);
    ctx.fillRect(cx - 11, cy - 39, 4, 1);

    // Brass-framed 4-Color Cipher Puzzle Box on right side of desk with twinkling color pegs!
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx + 1, cy - 44, 22, 13);
    ctx.fillStyle = '#633c22';
    ctx.fillRect(cx + 2, cy - 43, 20, 11);
    ctx.strokeStyle = '#e0b768';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 2.5, cy - 42.5, 19, 10);
    const pegCols = ['#e65552', '#f0ca4d', '#549c64', '#4f8fd4'];
    pegCols.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(cx + 4 + i * 4.5, cy - 39, 3, 4);
    });

    // Tiny glowing brass desk magnifying glass accent
    const gl = 0.6 + 0.4 * Math.sin(timeSec * 3.2);
    ctx.fillStyle = `rgba(255, 240, 175, ${0.45 * gl})`;
    ctx.beginPath();
    ctx.arc(cx + 12, cy - 37, 10, 0, Math.PI * 2);
    ctx.fill();

    return { x: cx - 42, y: cy - 56, w: 84, h: 60, footY: cy };
  }

  private drawBalconyHolidayLights(ctx: CanvasRenderingContext2D, timeSec: number, tod: TimeOfDay): void {
    const a = tileToIso(13.2, 23.6);
    const b = tileToIso(23.6, 23.6);
    const c = tileToIso(23.6, 15.4);
    const glowBoost = tod === 'night' ? 1.0 : tod === 'dusk' ? 0.8 : 0.35;
    const drawRailLights = (p1: Vec2, p2: Vec2, count: number) => {
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const bx = p1.x + (p2.x - p1.x) * t;
        const by = p1.y + (p2.y - p1.y) * t - 32;
        const tw = 0.65 + 0.35 * Math.sin(timeSec * 3.5 + i);
        const col = i % 3 === 0 ? '#e5685d' : '#ffe599';
        ctx.fillStyle = `rgba(255, 224, 140, ${0.28 * glowBoost * tw})`;
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
      }
    };
    drawRailLights(a, b, 9);
    drawRailLights(b, c, 8);
  }

  private drawFurnitureSprite(
    ctx: CanvasRenderingContext2D,
    furn: FurnitureInstance,
    iso: Vec2,
    highlighted: boolean,
    world: WorldSyncState,
    timeSec: number
  ): ScreenBox | null {
    const img = this.assets.furniture[furn.spriteKey];
    const meta = this.assets.manifest.furniture[furn.spriteKey];
    if (!img || !meta) return null;

    const scale = furn.scale ?? 1;
    const w = Math.round(meta.width * scale);
    const h = Math.round(meta.height * scale);
    const ax = Math.round(meta.anchorX * scale);
    const ay = Math.round(meta.anchorY * scale);
    const drawX = Math.round(iso.x - ax);
    const drawY = Math.round(iso.y - ay);

    ctx.fillStyle = 'rgba(42, 24, 12, 0.22)';
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y - 2, w * 0.42, Math.max(8, w * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y - 2, w * 0.48, Math.max(11, w * 0.2), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    let extraY = 0;
    if (furn.spriteKey === 'cat') {
      const sincePet = (Date.now() - world.catLastPetAt) / 1000;
      if (sincePet < 1.2) {
        extraY = -Math.abs(Math.sin(sincePet * Math.PI * 4)) * 5;
      } else {
        extraY = Math.sin(timeSec * 2.2) * 0.8;
      }
    }

    ctx.save();
    if (furn.flipX) {
      ctx.translate(Math.round(iso.x), 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, Math.round(-ax), Math.round(drawY + extraY), w, h);
    } else {
      ctx.drawImage(img, drawX, Math.round(drawY + extraY), w, h);
    }
    ctx.restore();

    return { x: drawX, y: drawY, w, h, footY: iso.y };
  }

  private drawCharacter(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    iso: Vec2,
    map: FloorMapConfig,
    timeSec: number
  ): DrawnCharMeta | null {
    const manifest = this.assets.manifest.characters[player.outfit];
    const rawWalkImg = this.assets.charWalk[player.outfit];
    const rawPosesImg = this.assets.charPoses[player.outfit];
    if (!manifest || !rawWalkImg || !rawPosesImg) return null;

    const costume: CostumeId = player.costume || 'casual_hoodie';
    const resolvedParts = player.wearingBathrobe
      ? resolveOutfitParts('white_bathrobe')
      : resolveOutfitParts(costume, player.outfitParts);
    const walkSheet = this.costumeBaker.getSheet(player.outfit, costume, 'walk', rawWalkImg, resolvedParts);
    const posesSheet = this.costumeBaker.getSheet(player.outfit, costume, 'poses', rawPosesImg, resolvedParts);

    let offX = 0;
    let offY = 0;
    let swingAngle = 0;
    const isFloorPicnicSit =
      player.pose === 'sit' &&
      (player.seatId === 'lake_picnic_left' || player.seatId === 'lake_picnic_right');
    const isInTub =
      Boolean(player.inBath) ||
      player.seatId === 'f4_tub_left' ||
      player.seatId === 'f4_tub_right';
    const isInPool =
      !isInTub &&
      (Boolean(player.inPool) || isPointInPool(map.floor, player.x, player.y));

    if (player.seatId) {
      for (const f of map.furniture) {
        const s = f.seats?.find((slot) => slot.id === player.seatId);
        if (s) {
          offX = s.drawOffsetX ?? 0;
          offY = s.drawOffsetY ?? 0;
          if (s.id === 'yard_swing_left' || s.id === 'yard_swing_right') {
            const motion = getYardSwingMotion(true, timeSec);
            offX += motion.sway;
            offY -= motion.lift;
            swingAngle = motion.swingAngle;
          }
          break;
        }
      }
    }

    const drawSpriteFn = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      if (swingAngle !== 0) {
        const pivotX = Math.round(iso.x + offX);
        const pivotY = Math.round(iso.y + offY - 10);
        targetCtx.translate(pivotX, pivotY);
        targetCtx.rotate(swingAngle);
        targetCtx.translate(-pivotX, -pivotY);
      }

      if (player.pose === 'sit' || player.pose === 'sleep') {
        let col = 0;
        if (player.pose === 'sleep') {
          col = 5;
        } else if (player.dir === 'SW' || player.dir === 'W') {
          col = 1;
        } else if (player.dir === 'S') {
          col = 2;
        } else if (player.dir === 'NE' || player.dir === 'N') {
          col = 3;
        } else if (player.dir === 'NW') {
          col = 4;
        }
        const cw = manifest.poseCellW;
        const ch = manifest.poseCellH;
        const dx = Math.round(iso.x - cw * 0.5 + offX);
        const dy = Math.round(iso.y - (player.pose === 'sleep' ? ch * 0.68 : manifest.footY) + offY);
        if (isFloorPicnicSit) {
          // Dedicated floor cross-legged / tucked-knees sitting pose on picnic blanket
          const clipH = Math.round(ch * 0.72);
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.rect(dx - 4, dy - 4, cw + 8, clipH);
          targetCtx.clip();
          targetCtx.drawImage(posesSheet, col * cw, 0, cw, ch, dx, dy, cw, ch);
          targetCtx.restore();

          // Tucked cross-legged knees & cozy socks resting flush on blanket
          const kx = Math.round(iso.x + offX);
          const ky = Math.round(iso.y + offY - 6);
          targetCtx.fillStyle = '#3a241b';
          targetCtx.fillRect(kx - 13, ky - 4, 26, 8);
          targetCtx.fillStyle = player.outfit === 'lin' ? '#4a4e69' : '#3d5a80';
          targetCtx.fillRect(kx - 12, ky - 3, 24, 6);
          targetCtx.fillStyle = '#f5ead6';
          targetCtx.fillRect(kx - 4, ky - 1, 8, 3);
        } else if (isInTub) {
          // Clip lower body neatly beneath the warm hinoki tub water surface!
          const clipH = Math.round(ch * 0.62);
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.rect(dx - 6, dy - 6, cw + 12, clipH);
          targetCtx.clip();
          targetCtx.drawImage(posesSheet, col * cw, 0, cw, ch, dx, dy, cw, ch);
          targetCtx.restore();
        } else {
          targetCtx.drawImage(posesSheet, col * cw, 0, cw, ch, dx, dy, cw, ch);
        }
      } else {
        const isWorkingOut = Boolean(player.workoutUntil && Date.now() < player.workoutUntil);
        const row = DIR_ROW_INDEX[player.dir] ?? 7;
        const col =
          player.pose === 'walk'
            ? Math.floor(player.walkPhase) % 4
            : isWorkingOut && player.workoutKind === 'treadmill'
              ? Math.floor(timeSec * 12) % 4
              : 0;
        let workoutBob = 0;
        if (isWorkingOut) {
          if (player.workoutKind === 'pullup') {
            workoutBob = -8 - Math.abs(Math.sin(timeSec * 5.2)) * 10;
          } else if (player.workoutKind === 'treadmill') {
            workoutBob = -Math.abs(Math.sin(timeSec * 12)) * 3.5;
          } else if (player.workoutKind === 'yoga') {
            workoutBob = Math.sin(timeSec * 2.2) * 2.2;
          } else {
            workoutBob = -Math.abs(Math.sin(timeSec * 6.8)) * 5.5;
          }
        }
        const bob = isWorkingOut ? workoutBob : player.pose === 'idle' ? Math.sin(timeSec * 3.1) * 0.7 : 0;
        const cw = manifest.cellW;
        const ch = manifest.cellH;
        const dx = Math.round(iso.x - cw * 0.5 + offX);
        const dy = Math.round(iso.y - manifest.footY + bob + offY);
        if (isInPool) {
          // Half-body submerged swimming pose with adorable inflatable swim ring & ripples!
          const swimBob = Math.sin(timeSec * 3.8) * 1.4;
          const clipH = Math.round(ch * 0.66);
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.rect(dx - 8, dy - 6 + swimBob, cw + 16, clipH);
          targetCtx.clip();
          targetCtx.drawImage(walkSheet, col * cw, row * ch, cw, ch, dx, dy + swimBob, cw, ch);
          targetCtx.restore();
          drawSwimRing(targetCtx, iso, timeSec);
        } else {
          targetCtx.drawImage(walkSheet, col * cw, row * ch, cw, ch, dx, dy, cw, ch);
          if (isWorkingOut) {
            // Animated flying sweat droplets & energetic strength sparks!
            const dropPhase = (timeSec * 3.5) % 1;
            const sx1 = Math.round(iso.x - 14 - dropPhase * 8);
            const sy1 = Math.round(iso.y - 62 + bob - Math.sin(dropPhase * Math.PI) * 10);
            const sx2 = Math.round(iso.x + 14 + dropPhase * 8);
            const sy2 = Math.round(iso.y - 60 + bob - Math.sin(dropPhase * Math.PI) * 8);
            targetCtx.fillStyle = `rgba(116, 224, 255, ${(1 - dropPhase).toFixed(2)})`;
            targetCtx.fillRect(sx1, sy1, 3, 4);
            targetCtx.fillRect(sx2, sy2, 3, 4);
          }
        }
      }

      // Mix-and-match pixel hat layered cleanly above original hair
      const activeHat = resolvedParts.hat;
      if (activeHat !== 'none' && player.pose !== 'sleep') {
        const sitDrop = player.pose === 'sit' ? 7 : 0;
        const hx = Math.round(iso.x + offX);
        const hy = Math.round(iso.y - 65 + sitDrop + offY);
        drawPixelHat(targetCtx, activeHat, hx, hy, 1);
      }

      if (player.heldItem !== 'none' && player.pose !== 'sleep') {
        const handOffX = player.dir.includes('W') ? -18 : 18;
        drawPixelFood(ctx, player.heldItem, iso.x + handOffX, iso.y - 30, timeSec, {
          bitesLeft: 3,
          scale: 0.95,
          showPlaceSetting: false,
        });
      }
      targetCtx.restore();
    };

    if (player.pose !== 'sleep' && !isInPool && !isInTub) {
      ctx.fillStyle = 'rgba(42, 24, 12, 0.28)';
      ctx.beginPath();
      ctx.ellipse(iso.x + offX, iso.y - 1 + offY, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawSpriteFn(ctx);

    return {
      player,
      box: {
        x: Math.round(iso.x - 22 + offX),
        y: Math.round(iso.y - 68 + offY),
        w: 44,
        h: 68,
        footY: iso.y,
      },
      drawSprite: drawSpriteFn,
    };
  }

  /**
   * 1F Living Room Evergreen Corner: Tall Fiddle-Leaf Fig (琴叶榕) in warm terracotta/cream planter
   * paired with a cozy brass warm floor lamp beside it (replaced the Christmas tree).
   */
  private drawFiddleLeafCorner(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number,
    timeOfDay: TimeOfDay
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);
    const sway = Math.sin(timeSec * 1.4) * 1.2;

    // Ground soft shadow
    ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, cy - 2, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy - 2, 32, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Woven seagrass / ceramic planter pot
    ctx.fillStyle = '#d8b48a';
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 4);
    ctx.lineTo(cx - 18, cy - 26);
    ctx.lineTo(cx + 12, cy - 26);
    ctx.lineTo(cx + 9, cy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b98d5e';
    ctx.fillRect(cx - 16, cy - 16, 26, 3);
    ctx.fillRect(cx - 15, cy - 10, 24, 3);
    ctx.fillStyle = '#e8cba5';
    ctx.fillRect(cx - 19, cy - 29, 32, 5);
    ctx.strokeStyle = '#3a241b';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(cx - 19, cy - 29, 32, 5);

    // Rich dark soil
    ctx.fillStyle = '#5c3c24';
    ctx.beginPath();
    ctx.ellipse(cx - 3, cy - 26, 13, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Woody fiddle-leaf trunk & branches
    ctx.strokeStyle = '#6b4428';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 26);
    ctx.lineTo(cx - 4, cy - 68);
    ctx.moveTo(cx - 4, cy - 46);
    ctx.lineTo(cx - 16, cy - 60);
    ctx.moveTo(cx - 3, cy - 52);
    ctx.lineTo(cx + 11, cy - 66);
    ctx.stroke();

    // Lush broad fiddle-leaf fig leaves (layered dark -> mid -> sunlit green)
    const drawLeaf = (lx: number, ly: number, rx: number, ry: number, rot: number, fill: string, vein: string) => {
      ctx.save();
      ctx.translate(lx + sway * 0.6, ly);
      ctx.rotate(rot);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#244028';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.strokeStyle = vein;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.65, 0);
      ctx.lineTo(rx * 0.65, 0);
      ctx.stroke();
      ctx.restore();
    };

    drawLeaf(cx - 17, cy - 54, 11, 7, -0.45, '#2f5d38', '#4e8755');
    drawLeaf(cx + 10, cy - 56, 11, 7, 0.42, '#2f5d38', '#4e8755');
    drawLeaf(cx - 14, cy - 68, 12, 7.5, -0.32, '#3d7446', '#67a66a');
    drawLeaf(cx + 11, cy - 70, 11.5, 7, 0.35, '#3d7446', '#67a66a');
    drawLeaf(cx - 3, cy - 62, 11, 7, 0.1, '#488551', '#78ba7a');
    drawLeaf(cx - 9, cy - 79, 10.5, 6.8, -0.22, '#53945b', '#87c988');
    drawLeaf(cx + 4, cy - 81, 10.5, 6.8, 0.25, '#5ba063', '#92d492');
    drawLeaf(cx - 2, cy - 89, 9.5, 6.2, -0.05, '#68b06d', '#a4e0a2');

    // Warm cozy brass floor lamp tucked beside the plant
    const lx = cx + 22;
    const ly = cy - 4;
    ctx.fillStyle = '#a87d44';
    ctx.beginPath();
    ctx.ellipse(lx, ly, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c49652';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 1);
    ctx.lineTo(lx, ly - 56);
    ctx.stroke();
    // Pleated cream linen lampshade
    ctx.fillStyle = timeOfDay === 'day' ? '#fbf0d9' : '#ffe8a8';
    ctx.beginPath();
    ctx.moveTo(lx - 10, ly - 52);
    ctx.lineTo(lx - 6, ly - 66);
    ctx.lineTo(lx + 6, ly - 66);
    ctx.lineTo(lx + 10, ly - 52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5c3f28';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Soft warm glow halo around lampshade
    const glowAlpha = timeOfDay === 'night' ? 0.34 : timeOfDay === 'dusk' ? 0.24 : 0.12;
    const grad = ctx.createRadialGradient(lx, ly - 58, 2, lx, ly - 58, 34);
    grad.addColorStop(0, `rgba(255, 224, 148, ${glowAlpha})`);
    grad.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly - 58, 34, 0, Math.PI * 2);
    ctx.fill();

    return { x: cx - 28, y: cy - 98, w: 62, h: 98, footY: cy };
  }

  /**
   * Front-side (SE) Warm-Oak Dining Chair facing NW:
   * Base + cream cushion renders BEHIND seated player; wooden backrest renders IN FRONT
   * of seated player's legs/lower torso so there is ZERO leg clipping!
   */
  private drawDiningChairNwBase(
    ctx: CanvasRenderingContext2D,
    iso: Vec2,
    highlighted: boolean,
    timeSec: number
  ): ScreenBox {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    ctx.fillStyle = 'rgba(42, 24, 12, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 26, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Back-left wooden legs (under cushion)
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 17, cy - 22, 5, 20);
    ctx.fillRect(cx - 3, cy - 28, 5, 20);
    ctx.fillStyle = '#8b5b34';
    ctx.fillRect(cx - 16, cy - 21, 3, 18);
    ctx.fillRect(cx - 2, cy - 27, 3, 18);

    // Isometric diamond seat frame & plush cream cushion
    ctx.fillStyle = '#3a241b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30);
    ctx.lineTo(cx + 21, cy - 19);
    ctx.lineTo(cx, cy - 8);
    ctx.lineTo(cx - 21, cy - 19);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#a46f41';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 28);
    ctx.lineTo(cx + 19, cy - 19);
    ctx.lineTo(cx, cy - 10);
    ctx.lineTo(cx - 19, cy - 19);
    ctx.closePath();
    ctx.fill();

    // Cream linen seat cushion
    ctx.fillStyle = '#f4ead7';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 26);
    ctx.lineTo(cx + 15, cy - 19);
    ctx.lineTo(cx, cy - 12);
    ctx.lineTo(cx - 15, cy - 19);
    ctx.closePath();
    ctx.fill();

    return { x: cx - 22, y: cy - 58, w: 44, h: 62, footY: cy };
  }

  private drawDiningChairNwBackrest(ctx: CanvasRenderingContext2D, iso: Vec2): void {
    const cx = Math.round(iso.x);
    const cy = Math.round(iso.y);

    // Front-right wooden legs + vertical backrest posts rising along the SE side (in front of seated player!)
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 2, cy - 12, 5, 16);
    ctx.fillRect(cx + 14, cy - 21, 5, 18);
    ctx.fillStyle = '#9a663b';
    ctx.fillRect(cx - 1, cy - 11, 3, 14);
    ctx.fillRect(cx + 15, cy - 20, 3, 16);

    // Slanted wooden backrest posts rising up along SE edge
    ctx.save();
    ctx.translate(cx + 8, cy - 15);
    ctx.transform(1, -0.5, 0, 1, 0, 0);
    // Left & right backrest stiles
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-11, -36, 5, 38);
    ctx.fillRect(7, -36, 5, 38);
    // Top rail & middle slat (graceful open ladder-back so seated character's back stays visible!)
    ctx.fillRect(-11, -36, 23, 8);
    ctx.fillRect(-9, -22, 19, 6);

    ctx.fillStyle = '#a87243';
    ctx.fillRect(-10, -35, 3, 36);
    ctx.fillRect(8, -35, 3, 36);
    ctx.fillStyle = '#c48d5a';
    ctx.fillRect(-10, -35, 21, 6);
    ctx.fillStyle = '#b17b4b';
    ctx.fillRect(-8, -21, 17, 4);
    ctx.restore();
  }

  private drawReindeerAntlers(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
    // Festive plush headband with warm chestnut pixel antlers, holly leaves & tiny gold bell!
    // Headband arch
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 10, topY - 1, 20, 4);
    ctx.fillStyle = '#c84240';
    ctx.fillRect(cx - 9, topY, 18, 2);

    // Left antler branch
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 11, topY - 12, 4, 12);
    ctx.fillRect(cx - 15, topY - 10, 5, 3);
    ctx.fillRect(cx - 8, topY - 9, 4, 3);
    ctx.fillStyle = '#9c6236';
    ctx.fillRect(cx - 10, topY - 11, 2, 10);
    ctx.fillRect(cx - 14, topY - 9, 4, 2);
    ctx.fillRect(cx - 8, topY - 8, 3, 2);

    // Right antler branch
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx + 7, topY - 12, 4, 12);
    ctx.fillRect(cx + 10, topY - 10, 5, 3);
    ctx.fillRect(cx + 4, topY - 9, 4, 3);
    ctx.fillStyle = '#9c6236';
    ctx.fillRect(cx + 8, topY - 11, 2, 10);
    ctx.fillRect(cx + 10, topY - 9, 4, 2);
    ctx.fillRect(cx + 5, topY - 8, 3, 2);

    // Holly leaf & golden jingle bell at center
    ctx.fillStyle = '#4c8256';
    ctx.fillRect(cx - 4, topY - 2, 8, 3);
    ctx.fillStyle = '#f7d15c';
    ctx.fillRect(cx - 1, topY - 1, 3, 3);
  }

  private drawFestiveSantaHat(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
    // Crisp dark outline + red tapered cap + fluffy cream trim & pom-pom perched above hair
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx - 10, topY - 2, 20, 6);
    ctx.fillRect(cx - 8, topY - 8, 16, 6);
    ctx.fillRect(cx - 4, topY - 12, 10, 4);
    // Red velvet cone
    ctx.fillStyle = '#c94343';
    ctx.fillRect(cx - 7, topY - 7, 14, 5);
    ctx.fillRect(cx - 3, topY - 11, 8, 4);
    ctx.fillStyle = '#e35c59';
    ctx.fillRect(cx - 5, topY - 7, 6, 3);
    // Fluffy cream trim brim
    ctx.fillStyle = '#fcf4e3';
    ctx.fillRect(cx - 9, topY - 1, 18, 4);
    // Pom-pom tip drooping gently right
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(cx + 5, topY - 12, 6, 6);
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(cx + 6, topY - 11, 4, 4);
  }

  private drawTableItem(
    ctx: CanvasRenderingContext2D,
    item: Exclude<HeldItem, 'none'>,
    x: number,
    y: number,
    timeSec: number
  ): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (item === 'coffee') {
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(ix - 7, iy + 2, 14, 3);
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 6, iy - 7, 12, 10);
      ctx.fillStyle = '#f8f0e2';
      ctx.fillRect(ix - 5, iy - 6, 10, 8);
      ctx.fillStyle = '#8b522c';
      ctx.fillRect(ix - 4, iy - 6, 8, 2);
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix + 5, iy - 5, 3, 5);
      const sOff = Math.sin(timeSec * 5) * 2;
      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.fillRect(Math.round(ix - 2 + sOff), iy - 12, 2, 3);
      ctx.fillRect(Math.round(ix + 2 - sOff), iy - 15, 2, 3);
    } else if (item === 'mulled_cocoa') {
      // Christmas Cranberry Mug with Marshmallows + Red-White Candy Cane + Steam!
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(ix - 7, iy + 2, 14, 3);
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 6, iy - 7, 12, 10);
      ctx.fillStyle = '#c44643';
      ctx.fillRect(ix - 5, iy - 6, 10, 8);
      ctx.fillStyle = '#f4d178';
      ctx.fillRect(ix - 5, iy - 2, 10, 1); // gold festive stripe
      ctx.fillStyle = '#fff9ee'; // marshmallow dome
      ctx.fillRect(ix - 4, iy - 9, 8, 4);
      // Candy cane sticking out right
      ctx.fillStyle = '#e65555';
      ctx.fillRect(ix + 2, iy - 13, 2, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix + 2, iy - 11, 2, 2);
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix + 5, iy - 5, 3, 5);
      const sOff = Math.sin(timeSec * 5) * 2;
      ctx.fillStyle = 'rgba(255, 244, 224, 0.75)';
      ctx.fillRect(Math.round(ix - 2 + sOff), iy - 15, 2, 3);
    } else if (item === 'gingerbread') {
      // Christmas Yule Log / Gingerbread Cake with powdered snow & holly berry!
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 9, iy + 1, 18, 4);
      ctx.fillStyle = '#fbf6ec';
      ctx.fillRect(ix - 8, iy + 2, 16, 2);
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(ix - 7, iy - 7, 14, 9);
      ctx.fillStyle = '#7d4a2c'; // rich cocoa sponge roll
      ctx.fillRect(ix - 6, iy - 6, 12, 7);
      ctx.fillStyle = '#fffaf2'; // powdered snow frosting top
      ctx.fillRect(ix - 6, iy - 7, 12, 3);
      ctx.fillStyle = '#467d50'; // holly leaves
      ctx.fillRect(ix - 3, iy - 9, 6, 2);
      ctx.fillStyle = '#e04c4c'; // bright holly berries
      ctx.fillRect(ix - 1, iy - 10, 3, 2);
    } else {
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 8, iy + 1, 16, 4);
      ctx.fillStyle = '#fbf6ec';
      ctx.fillRect(ix - 7, iy + 2, 14, 2);
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 6, iy - 7, 12, 9);
      ctx.fillStyle = '#f6d68f';
      ctx.fillRect(ix - 5, iy - 6, 10, 7);
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(ix - 5, iy - 6, 10, 3);
      ctx.fillStyle = '#e85f6b';
      ctx.fillRect(ix - 5, iy - 2, 10, 2);
      ctx.fillRect(ix - 2, iy - 9, 4, 3);
    }
  }

  private drawBalconyRailing(ctx: CanvasRenderingContext2D, startY: number): void {
    const drawRailSegment = (a: Vec2, b: Vec2) => {
      const h = 34;
      ctx.fillStyle = 'rgba(215, 238, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - h);
      ctx.lineTo(b.x, b.y - h);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(a.x, a.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#6f4828';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - h);
      ctx.lineTo(b.x, b.y - h);
      ctx.stroke();

      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 4);
      ctx.lineTo(b.x, b.y - 4);
      ctx.stroke();

      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        ctx.beginPath();
        ctx.moveTo(px, py - h);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    };

    drawRailSegment(tileToIso(13.0, 23.8), tileToIso(23.8, 23.8));
    drawRailSegment(tileToIso(23.8, startY), tileToIso(23.8, 23.8));
  }

  /** 4F 悬挑阳台露台边缘的无框钢化玻璃护栏 */
  private drawCantileverDeckGlassRailing(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
    const h = 28;
    const tint = tod === 'night' ? 'rgba(135, 224, 255, 0.2)' : 'rgba(215, 245, 255, 0.26)';
    const drawGlass = (a: Vec2, b: Vec2) => {
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - h);
      ctx.lineTo(b.x, b.y - h);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(a.x, a.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(235, 250, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - h);
      ctx.lineTo(b.x, b.y - h);
      ctx.stroke();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 2);
      ctx.lineTo(b.x, b.y - 2);
      ctx.stroke();
    };
    drawGlass(tileToIso(12.4, 21.0), tileToIso(19.2, 21.0));
    drawGlass(tileToIso(19.2, 15.6), tileToIso(19.2, 21.0));
  }

  /** 3F 波西米亚阁楼室内串灯天幕 */
  private drawAtticIndoorStringLights(ctx: CanvasRenderingContext2D, timeSec: number, tod: TimeOfDay): void {
    const glowBoost = tod === 'night' ? 1.0 : tod === 'dusk' ? 0.8 : 0.45;
    const strands: Array<[Vec2, Vec2, number]> = [
      [tileToIso(1.2, 6.2), tileToIso(11.6, 9.8), 7],
      [tileToIso(1.4, 13.8), tileToIso(11.4, 17.4), 7],
    ];
    for (const [p1, p2, bulbs] of strands) {
      const h = 88;
      ctx.strokeStyle = 'rgba(72, 48, 30, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y - h);
      ctx.quadraticCurveTo((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5 - h + 18, p2.x, p2.y - h);
      ctx.stroke();
      for (let i = 1; i < bulbs; i++) {
        const t = i / bulbs;
        const bx = p1.x + (p2.x - p1.x) * t;
        const sag = 4 * t * (1 - t) * 9;
        const by = p1.y + (p2.y - p1.y) * t - h + sag;
        const tw = 0.72 + 0.28 * Math.sin(timeSec * 3.4 + i * 1.6);
        ctx.fillStyle = `rgba(255, 224, 136, ${0.34 * glowBoost * tw})`;
        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i % 3 === 0 ? '#ffd08a' : '#fff5c8';
        ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
      }
    }
  }

  private drawTerraceStringLights(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    tod: TimeOfDay,
    xmasOn = false,
    startY = 9.2
  ): void {
    const a = tileToIso(13.2, startY);
    const b = tileToIso(23.2, startY);
    const c = tileToIso(23.2, 22.8);
    const h = 82;

    const drawStrand = (p1: Vec2, p2: Vec2, bulbs: number) => {
      ctx.strokeStyle = 'rgba(58, 36, 24, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y - h);
      ctx.quadraticCurveTo((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5 - h + 18, p2.x, p2.y - h);
      ctx.stroke();

      const glowBoost = tod === 'night' ? 1.0 : tod === 'dusk' ? 0.78 : 0.4;
      for (let i = 1; i < bulbs; i++) {
        const t = i / bulbs;
        const bx = p1.x + (p2.x - p1.x) * t;
        const sag = 4 * t * (1 - t) * 9;
        const by = p1.y + (p2.y - p1.y) * t - h + sag;
        const tw = 0.75 + 0.25 * Math.sin(timeSec * 3.2 + i * 1.4);

        ctx.fillStyle = `rgba(255, 226, 138, ${0.32 * glowBoost * tw})`;
        ctx.beginPath();
        ctx.arc(bx, by, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = xmasOn && i % 3 === 0 ? '#f06e63' : '#fff3bf';
        ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
      }
    };

    drawStrand(a, b, 7);
    drawStrand(b, c, 9);
  }

  private drawShootingStars(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const s of this.shootingStars) {
      const alpha = Math.sin((s.life / s.maxLife) * Math.PI);
      ctx.strokeStyle = `rgba(255, 246, 198, ${alpha * 0.9})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.18, s.y - s.vy * 0.18);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 235, ${alpha})`;
      ctx.fillRect(Math.round(s.x - 2), Math.round(s.y - 2), 4, 4);
    }
    ctx.restore();
  }

  private drawBalconyWeatherOverlay(
    ctx: CanvasRenderingContext2D,
    weather: WeatherType,
    timeSec: number,
    startY: number
  ): void {
    const p1 = tileToIso(12.8, startY);
    const p2 = tileToIso(24.2, startY);
    const p3 = tileToIso(24.2, 24.2);
    const p4 = tileToIso(12.8, 24.2);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - 120);
    ctx.lineTo(p2.x, p2.y - 120);
    ctx.lineTo(p3.x, p3.y + 40);
    ctx.lineTo(p4.x, p4.y + 40);
    ctx.closePath();
    ctx.clip();

    const minX = p4.x - 20;
    const maxX = p2.x + 20;
    const minY = p1.y - 110;
    const maxY = p3.y + 30;
    const spanW = maxX - minX;
    const spanH = maxY - minY;

    if (weather === 'rain') {
      ctx.strokeStyle = 'rgba(210, 232, 255, 0.58)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 65; i++) {
        const d = this.weatherDrops[i];
        const x = minX + ((((d.x + timeSec * 45) % spanW) + spanW) % spanW);
        const y = minY + ((((d.y + timeSec * 310 * d.speed) % spanH) + spanH) % spanH);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + d.len * 1.2);
        ctx.stroke();
      }
    } else if (weather === 'snow') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      for (let i = 0; i < 75; i++) {
        const d = this.weatherDrops[i];
        const x = minX + ((((d.x + Math.sin(timeSec * 1.6 + d.drift) * 22) % spanW) + spanW) % spanW);
        const y = minY + ((((d.y + timeSec * 45 * d.speed) % spanH) + spanH) % spanH);
        ctx.fillRect(Math.round(x), Math.round(y), 3, 3);
      }
    }
    ctx.restore();
  }

  private drawOutdoorWeatherOverlay(
    ctx: CanvasRenderingContext2D,
    weather: WeatherType,
    timeSec: number
  ): void {
    const minX = -780;
    const maxX = 780;
    const minY = -120;
    const maxY = 780;
    const spanW = maxX - minX;
    const spanH = maxY - minY;

    ctx.save();
    if (weather === 'rain') {
      ctx.strokeStyle = 'rgba(206, 232, 255, 0.52)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 110; i++) {
        const d = this.weatherDrops[i % this.weatherDrops.length];
        const x = minX + ((((d.x + timeSec * 52) % spanW) + spanW) % spanW);
        const y = minY + ((((d.y + timeSec * 330 * d.speed) % spanH) + spanH) % spanH);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + d.len);
        ctx.stroke();
      }
    } else if (weather === 'snow') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      for (let i = 0; i < 105; i++) {
        const d = this.weatherDrops[i % this.weatherDrops.length];
        const x = minX + ((((d.x + Math.sin(timeSec * 1.4 + i) * 28) % spanW) + spanW) % spanW);
        const y = minY + ((((d.y + timeSec * 62 * d.speed) % spanH) + spanH) % spanH);
        ctx.beginPath();
        ctx.arc(x, y, i % 3 === 0 ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'heart') {
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.fillText('❤️', p.x, p.y);
      } else if (p.kind === 'snowflake') {
        ctx.font = '13px serif';
        ctx.textAlign = 'center';
        ctx.fillText('❄️', p.x, p.y);
      } else if (p.kind === 'firework') {
        ctx.fillStyle = p.color || '#ffe57f';
        const sz = alpha > 0.5 ? 3 : 2;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, sz);
      } else if (p.kind === 'note') {
        ctx.font = 'bold 14px serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#2d1c12';
        ctx.lineWidth = 2.5;
        ctx.strokeText(p.noteChar || '♪', p.x, p.y);
        ctx.fillStyle = p.color || '#ffe27a';
        ctx.fillText(p.noteChar || '♪', p.x, p.y);
      } else if (p.kind === 'star') {
        ctx.font = '13px serif';
        ctx.textAlign = 'center';
        ctx.fillText('✨', p.x, p.y);
      } else if (p.kind === 'zzz') {
        ctx.font = 'bold 12px monospace';
        ctx.fillStyle = '#fff5d6';
        ctx.strokeStyle = '#3a241b';
        ctx.lineWidth = 3;
        ctx.strokeText('Zzz', p.x, p.y);
        ctx.fillText('Zzz', p.x, p.y);
      } else if (p.kind === 'confetti') {
        ctx.fillStyle = p.color || '#f6c85f';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4);
      } else if (p.kind === 'steam') {
        const r = (p.size ?? 8) * (0.9 + (p.life / p.maxLife) * 0.9);
        ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'bubble') {
        const r = p.size ?? 4;
        ctx.strokeStyle = 'rgba(220, 248, 255, 0.9)';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(Math.round(p.x - r * 0.45), Math.round(p.y - r * 0.45), 1.5, 1.5);
      } else if (p.kind === 'ripple') {
        const rx = (p.size ?? 14) + (p.life / p.maxLife) * 20;
        ctx.strokeStyle = `rgba(235, 253, 255, ${(alpha * 0.65).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rx, rx * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'splash') {
        ctx.fillStyle = '#e0f8ff';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2.5, 2.5);
      } else {
        ctx.fillStyle = '#fff2a8';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
      }
      ctx.restore();
    }
  }

  private drawLightingAtmosphere(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig,
    world: WorldSyncState,
    timeSec: number,
    newYearOn = false,
    lunarOn = false
  ): void {
    // 1. Smoothly interpolated global Day/Dusk/Night or B1 low-light private cellar tint
    if (this.curTint.a > 0.005) {
      ctx.fillStyle = `rgba(${Math.round(this.curTint.r)}, ${Math.round(this.curTint.g)}, ${Math.round(this.curTint.b)}, ${this.curTint.a.toFixed(3)})`;
      ctx.fillRect(this.camX - 1600, this.camY - 1200, 3200, 2400);
    }

    // 2. Warm glowing light pools for active lamps, fireplace & B1 wall sconces
    const boost = this.curLampBoost;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (map.isBasement) {
      const sconceTiles: Array<[number, number]> = [
        [0.4, 4.2], [0.4, 9.4], [0.4, 15.2], [0.4, 20.2],
        [4.5, 0.4], [15.4, 0.4], [20.4, 0.4],
      ];
      for (const [tx, ty] of sconceTiles) {
        const p = tileToIso(tx, ty);
        const ly = p.y - 96;
        const grad = ctx.createRadialGradient(p.x, ly, 4, p.x, ly, 125);
        grad.addColorStop(0, 'rgba(255, 212, 122, 0.34)');
        grad.addColorStop(0.55, 'rgba(255, 178, 86, 0.14)');
        grad.addColorStop(1, 'rgba(255, 160, 70, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, ly, 125, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const xmasOn = isChristmasActive(world.christmasMode);
    for (const furn of map.furniture) {
      if (!furn.lightKey) continue;
      if (furn.christmasOnly && !xmasOn) continue;
      if (furn.newYearOnly && !newYearOn) continue;
      if (furn.lunarFestivalOnly && !lunarOn) continue;
      if (furn.lightKey === 'left' && !world.bedsideLamps.left) continue;
      if (furn.lightKey === 'right' && !world.bedsideLamps.right) continue;

      const iso = tileToIso(furn.x, furn.y);
      const isFire = furn.lightKey === 'fireplace';
      const isTree = furn.lightKey === 'xmas_tree';
      const flicker = isFire ? 0.92 + Math.sin(timeSec * 14) * 0.08 : isTree ? 0.9 + Math.sin(timeSec * 4.2) * 0.1 : 1;
      const radius = (isFire ? 165 : isTree ? 158 : furn.lightKey === 'always' ? 135 : 118) * flicker;
      const ly = isFire ? iso.y - 36 : isTree ? iso.y - 68 : iso.y - 52;

      const grad = ctx.createRadialGradient(iso.x, ly, 6, iso.x, ly, radius);
      const alpha = (isFire ? 0.44 : isTree ? 0.42 : 0.36) * boost;
      grad.addColorStop(
        0,
        isFire
          ? `rgba(255, 168, 72, ${alpha})`
          : isTree
            ? `rgba(255, 224, 132, ${alpha})`
            : `rgba(255, 218, 130, ${alpha})`
      );
      grad.addColorStop(
        0.55,
        isFire
          ? `rgba(255, 128, 48, ${alpha * 0.4})`
          : isTree
            ? `rgba(245, 152, 112, ${alpha * 0.38})`
            : `rgba(255, 190, 95, ${alpha * 0.35})`
      );
      grad.addColorStop(1, 'rgba(255, 180, 80, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(iso.x, ly, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPlayerOverlayUI(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    timeSec: number,
    isLocal: boolean
  ): void {
    const iso = tileToIso(player.x, player.y);
    const now = Date.now();
    const headY = iso.y - (player.pose === 'sleep' ? 88 : 78);

    ctx.font = 'bold 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    const label = player.name || (isLocal ? '我' : '伙伴');
    const tw = ctx.measureText(label).width;
    const pillW = tw + 12;
    const pillH = 16;

    ctx.fillStyle = isLocal ? 'rgba(54, 34, 22, 0.78)' : 'rgba(65, 92, 68, 0.85)';
    this.roundRect(ctx, iso.x - pillW * 0.5, headY - 8, pillW, pillH, 6);
    ctx.fill();
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(label, iso.x, headY + 3.5);

    if (player.emote && now < player.emoteUntil) {
      const rem = (player.emoteUntil - now) / 1000;
      const bounce = Math.sin(timeSec * 8) * 3;
      ctx.save();
      ctx.globalAlpha = Math.min(1, rem * 2);
      ctx.fillStyle = 'rgba(255, 250, 238, 0.96)';
      ctx.strokeStyle = '#5c3c24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(iso.x, headY - 26 + bounce, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '15px serif';
      ctx.fillText(EMOTE_EMOJI[player.emote], iso.x, headY - 20.5 + bounce);
      ctx.restore();
    }

    if (player.bubbleText && now < player.bubbleUntil) {
      const rem = (player.bubbleUntil - now) / 1000;
      const text = player.bubbleText.length > 26 ? `${player.bubbleText.slice(0, 26)}…` : player.bubbleText;
      ctx.save();
      ctx.globalAlpha = Math.min(1, rem * 1.8);
      ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
      const bw = Math.max(40, ctx.measureText(text).width + 18);
      const bh = 22;
      const by = headY - (player.emote && now < player.emoteUntil ? 64 : 38);

      ctx.fillStyle = 'rgba(255, 251, 242, 0.96)';
      ctx.strokeStyle = '#5c3c24';
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, iso.x - bw * 0.5, by, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(iso.x - 4, by + bh);
      ctx.lineTo(iso.x + 4, by + bh);
      ctx.lineTo(iso.x, by + bh + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#3b2416';
      ctx.fillText(text, iso.x, by + 14.5);
      ctx.restore();
    }
  }

  private drawInteractionHint(
    ctx: CanvasRenderingContext2D,
    furn: FurnitureInstance,
    timeSec: number,
    viewW: number
  ): void {
    const iso = tileToIso(furn.x, furn.y);
    const bob = Math.sin(timeSec * 4.5) * 2.5;
    const text = `[E] ${furn.label}`;
    ctx.save();
    ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 18;
    const h = 21;
    // Clamp prompt horizontally inside current viewport so edge furniture labels never clip!
    const halfViewWorld = viewW / (2 * this.zoom);
    const minWorldX = this.camX - halfViewWorld + w * 0.5 + 10;
    const maxWorldX = this.camX + halfViewWorld - w * 0.5 - 10;
    const clampedX = Math.max(minWorldX, Math.min(maxWorldX, iso.x));
    const x = clampedX - w * 0.5;
    const y = iso.y - 112 + bob;

    ctx.fillStyle = 'rgba(48, 30, 18, 0.88)';
    ctx.strokeStyle = '#f5d28c';
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5dc';
    ctx.fillText(text, clampedX, y + 14);
    ctx.restore();
  }

  public getPropPreviewDataUrl(propType: string): string {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    this.drawPropDisguise(g, propType, { x: 32, y: 54 }, 0, 0.52);
    return c.toDataURL();
  }

  private drawVerifiedCheckBadge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = 'rgba(46, 114, 72, 0.88)';
    ctx.beginPath();
    ctx.arc(Math.round(x), Math.round(y), 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 236, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = '#fff9ec';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 3.5, y + 0.2);
    ctx.lineTo(x - 0.8, y + 3.0);
    ctx.lineTo(x + 3.8, y - 2.6);
    ctx.stroke();
    ctx.restore();
  }

  private drawPropGlintOverlay(ctx: CanvasRenderingContext2D, iso: Vec2, timeSec: number): void {
    const pulse = 0.55 + 0.45 * Math.sin(timeSec * 24);
    ctx.save();
    ctx.translate(Math.round(iso.x), Math.round(iso.y - 16));
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    grad.addColorStop(0, `rgba(255, 246, 198, ${(0.72 * pulse).toFixed(2)})`);
    grad.addColorStop(0.55, `rgba(255, 214, 120, ${(0.34 * pulse).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    // Crisp 4-point star glint
    ctx.strokeStyle = `rgba(255, 252, 230, ${(0.88 * pulse).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.restore();
  }

  private drawPropDisguise(
    ctx: CanvasRenderingContext2D,
    propType: string,
    iso: Vec2,
    timeSec: number,
    scaleOverride?: number,
    flipX = false,
    glint = false
  ): void {
    const img = this.assets.furniture[propType];
    const meta = this.assets.manifest.furniture[propType];
    if (img && meta) {
      const baseScale = propType === 'sofa' ? 0.56 : propType === 'bookshelf' ? 0.52 : propType === 'coffee_table' ? 0.72 : propType === 'floor_lamp' ? 0.62 : 0.68;
      const scale = scaleOverride ?? baseScale;
      const w = Math.round(meta.width * scale);
      const h = Math.round(meta.height * scale);
      const ax = Math.round(meta.anchorX * scale);
      const ay = Math.round(meta.anchorY * scale);
      ctx.save();
      ctx.fillStyle = 'rgba(42, 24, 12, 0.24)';
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y - 2, Math.max(12, w * 0.4), Math.max(6, w * 0.14), 0, 0, Math.PI * 2);
      ctx.fill();
      if (flipX) {
        ctx.translate(Math.round(iso.x), Math.round(iso.y));
        ctx.scale(-1, 1);
        ctx.drawImage(img, -ax, -ay, w, h);
      } else {
        ctx.drawImage(img, Math.round(iso.x - ax), Math.round(iso.y - ay), w, h);
      }
      ctx.restore();
      if (glint) this.drawPropGlintOverlay(ctx, iso, timeSec);
      return;
    }

    // Procedural 2.5D pixel props matching the cozy villa aesthetic
    const s = scaleOverride ? scaleOverride * 1.4 : 1;
    ctx.save();
    ctx.translate(Math.round(iso.x), Math.round(iso.y));
    ctx.scale(flipX ? -s : s, s);
    // Soft contact shadow
    ctx.fillStyle = 'rgba(42, 24, 12, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, -1, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    switch (propType) {
      case 'prop_barrel': {
        ctx.fillStyle = '#5c361e';
        ctx.fillRect(-12, -32, 24, 30);
        ctx.fillStyle = '#8b5732';
        ctx.fillRect(-11, -30, 22, 26);
        ctx.fillStyle = '#a56c42';
        ctx.fillRect(-7, -30, 6, 26);
        ctx.fillStyle = '#3b2416';
        ctx.fillRect(-12, -24, 24, 3);
        ctx.fillRect(-12, -10, 24, 3);
        ctx.fillStyle = '#a06a40';
        ctx.beginPath();
        ctx.ellipse(0, -30, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4d2b16';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }
      case 'prop_boxes': {
        // Bottom box
        ctx.fillStyle = '#b98d5c';
        ctx.fillRect(-16, -20, 26, 18);
        ctx.fillStyle = '#cf9f6e';
        ctx.fillRect(-16, -20, 26, 6);
        ctx.fillStyle = '#8c6239';
        ctx.fillRect(-6, -20, 4, 18);
        // Top tilted smaller box
        ctx.fillStyle = '#c99b68';
        ctx.fillRect(-8, -36, 22, 16);
        ctx.fillStyle = '#dfba8c';
        ctx.fillRect(-8, -36, 22, 5);
        ctx.fillStyle = '#9e7346';
        ctx.fillRect(1, -36, 3, 16);
        ctx.strokeStyle = '#5c3d22';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-16, -20, 26, 18);
        ctx.strokeRect(-8, -36, 22, 16);
        break;
      }
      case 'prop_olive_pot':
      case 'prop_gift': {
        // Evergreen ceramic olive/fiddle potted plant prop (replaced Christmas gift box)
        ctx.fillStyle = '#c8845c';
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(-13, -15);
        ctx.lineTo(13, -15);
        ctx.lineTo(10, -2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dfa078';
        ctx.fillRect(-14, -18, 28, 4);
        ctx.fillStyle = '#6b472c';
        ctx.fillRect(-2, -26, 4, 10);
        // Lush olive green foliage clusters
        ctx.fillStyle = '#3f6e44';
        ctx.beginPath();
        ctx.arc(0, -28, 11, 0, Math.PI * 2);
        ctx.arc(-8, -24, 7, 0, Math.PI * 2);
        ctx.arc(8, -24, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6ca165';
        ctx.beginPath();
        ctx.arc(-3, -31, 6, 0, Math.PI * 2);
        ctx.arc(5, -27, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a241b';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-14, -18, 28, 4);
        break;
      }
      case 'prop_stool': {
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(-9, -15, 4, 14);
        ctx.fillRect(5, -15, 4, 14);
        ctx.fillRect(-2, -13, 4, 12);
        ctx.fillStyle = '#b9824f';
        ctx.beginPath();
        ctx.ellipse(0, -16, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d39f6b';
        ctx.beginPath();
        ctx.ellipse(0, -17.5, 10, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4e2e18';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      }
      case 'prop_books': {
        const books = [
          { y: -8, w: 26, c: '#7a9e7e' },
          { y: -15, w: 22, c: '#c96f53' },
          { y: -22, w: 20, c: '#6f8ea6' },
          { y: -28, w: 18, c: '#d8b46a' },
        ];
        books.forEach((b, i) => {
          const ox = i % 2 === 0 ? -1 : 1;
          ctx.fillStyle = b.c;
          ctx.fillRect(-b.w / 2 + ox, b.y, b.w, 6);
          ctx.fillStyle = '#f5ecd9';
          ctx.fillRect(-b.w / 2 + ox + 2, b.y + 1, b.w - 4, 3);
          ctx.strokeStyle = '#3f2c1f';
          ctx.lineWidth = 1;
          ctx.strokeRect(-b.w / 2 + ox, b.y, b.w, 6);
        });
        break;
      }
      case 'prop_flowerpot': {
        // Terracotta pot
        ctx.fillStyle = '#b85f3e';
        ctx.beginPath();
        ctx.moveTo(-10, -18);
        ctx.lineTo(10, -18);
        ctx.lineTo(7, -2);
        ctx.lineTo(-7, -2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#cc704e';
        ctx.fillRect(-12, -22, 24, 5);
        // Leaves & blossoms
        const sway = Math.sin(timeSec * 2.2) * 1.2;
        ctx.fillStyle = '#538a4f';
        ctx.beginPath();
        ctx.ellipse(-6 + sway, -30, 6, 9, -0.45, 0, Math.PI * 2);
        ctx.ellipse(6 + sway, -30, 6, 9, 0.45, 0, Math.PI * 2);
        ctx.ellipse(sway, -34, 5, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f29eb0';
        ctx.beginPath();
        ctx.arc(-5 + sway, -36, 4, 0, Math.PI * 2);
        ctx.arc(5 + sway, -34, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe28a';
        ctx.beginPath();
        ctx.arc(sway, -40, 4.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'prop_crate': {
        ctx.fillStyle = '#8d623b';
        ctx.fillRect(-14, -26, 28, 24);
        ctx.fillStyle = '#a8784d';
        ctx.fillRect(-12, -24, 24, 5);
        ctx.fillRect(-12, -16, 24, 5);
        ctx.fillRect(-12, -8, 24, 5);
        ctx.strokeStyle = '#52341c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-14, -26, 28, 24);
        ctx.beginPath();
        ctx.moveTo(-12, -24);
        ctx.lineTo(12, -4);
        ctx.stroke();
        break;
      }
      case 'prop_pillow': {
        ctx.fillStyle = '#e8b9a3';
        ctx.beginPath();
        ctx.ellipse(0, -10, 15, 9, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f5d7c8';
        ctx.beginPath();
        ctx.ellipse(0, -12, 11, 5.5, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8d5b4c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, -10, 15, 9, -0.08, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'prop_bowl': {
        ctx.fillStyle = '#5f87a8';
        ctx.beginPath();
        ctx.ellipse(0, -8, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-12, -8, 24, 6);
        ctx.fillStyle = '#476882';
        ctx.beginPath();
        ctx.ellipse(0, -2, 12, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c88d55';
        ctx.beginPath();
        ctx.ellipse(0, -8.5, 9, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8c499';
        ctx.fillRect(-4, -10, 2, 2);
        ctx.fillRect(2, -9, 2, 2);
        break;
      }
      case 'prop_dumbbell': {
        // Pair of 4F gym dumbbells resting angled on the floor
        ctx.fillStyle = '#9aa8b8';
        ctx.fillRect(-9, -11, 18, 4);
        ctx.fillStyle = '#2d3744';
        ctx.fillRect(-15, -16, 7, 14);
        ctx.fillRect(8, -16, 7, 14);
        ctx.fillStyle = '#4a586b';
        ctx.fillRect(-14, -15, 2, 12);
        ctx.fillRect(9, -15, 2, 12);
        ctx.fillStyle = '#e06d44';
        ctx.fillRect(-9, -14, 2, 10);
        ctx.fillRect(7, -14, 2, 10);
        ctx.strokeStyle = '#18202b';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-15, -16, 7, 14);
        ctx.strokeRect(8, -16, 7, 14);
        break;
      }
      case 'prop_kettlebell': {
        // Cast-iron 4F kettlebell with curved handle
        ctx.strokeStyle = '#2a3340';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, -21, 6.5, Math.PI, 0, false);
        ctx.stroke();
        ctx.fillStyle = '#333e4d';
        ctx.beginPath();
        ctx.arc(0, -11, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#232b36';
        ctx.fillRect(-7, -3, 14, 3);
        ctx.fillStyle = '#d95d48';
        ctx.fillRect(-8, -14, 16, 3);
        ctx.fillStyle = '#62738a';
        ctx.beginPath();
        ctx.ellipse(-3.5, -15.5, 2.6, 1.5, -0.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'prop_yoga_mat': {
        // Rolled sage-green yoga mat with carry strap
        ctx.save();
        ctx.rotate(-0.24);
        ctx.fillStyle = '#4e9980';
        ctx.fillRect(-15, -14, 30, 11);
        ctx.fillStyle = '#73bfa5';
        ctx.fillRect(-15, -14, 30, 4);
        ctx.fillStyle = '#29333f';
        ctx.fillRect(-6, -14.5, 3, 12);
        ctx.fillRect(5, -14.5, 3, 12);
        ctx.fillStyle = '#9be0c8';
        ctx.beginPath();
        ctx.ellipse(-15, -8.5, 3.6, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#265445';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-15, -8.5, 1.5, 2.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'prop_swim_ring': {
        // 4F balcony pool inflatable coral & cream swim ring
        ctx.fillStyle = '#f26f63';
        ctx.beginPath();
        ctx.ellipse(0, -10, 16, 9.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Cream stripes
        ctx.fillStyle = '#fff5e4';
        ctx.beginPath();
        ctx.ellipse(-9, -11, 4.5, 3.5, -0.5, 0, Math.PI * 2);
        ctx.ellipse(9, -11, 4.5, 3.5, 0.5, 0, Math.PI * 2);
        ctx.ellipse(0, -4, 4.8, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
        // Center hole
        ctx.fillStyle = 'rgba(42, 24, 12, 0.34)';
        ctx.beginPath();
        ctx.ellipse(0, -10, 6.8, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9e3830';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, -10, 16, 9.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'prop_shaker': {
        // 4F gym protein shaker bottle with flip-top lid & measurement ticks
        ctx.fillStyle = '#dce8f2';
        ctx.beginPath();
        ctx.moveTo(-6, -24);
        ctx.lineTo(6, -24);
        ctx.lineTo(5, -2);
        ctx.lineTo(-5, -2);
        ctx.closePath();
        ctx.fill();
        // Protein shake liquid level
        ctx.fillStyle = '#8ec5d6';
        ctx.fillRect(-4.6, -15, 9.2, 12);
        // Lid & flip spout
        ctx.fillStyle = '#2b3645';
        ctx.fillRect(-7, -28, 14, 5);
        ctx.fillStyle = '#e8774d';
        ctx.fillRect(-3, -31, 6, 3.5);
        // Measurement lines
        ctx.fillStyle = '#53677d';
        ctx.fillRect(1.5, -20, 3, 1);
        ctx.fillRect(1.5, -16, 3, 1);
        ctx.fillRect(1.5, -12, 3, 1);
        ctx.strokeStyle = '#1f2833';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-6, -24, 12, 22);
        break;
      }
      case 'prop_squat_stand': {
        // 4F gym large prop: compact squat stand / barbell weight plate rack
        ctx.fillStyle = '#2b323d';
        // Base feet
        ctx.fillRect(-16, -4, 32, 4);
        // Twin uprights
        ctx.fillRect(-13, -38, 4, 35);
        ctx.fillRect(9, -38, 4, 35);
        // Crossbar
        ctx.fillRect(-11, -18, 22, 3);
        // Barbell resting on J-cups
        ctx.fillStyle = '#adb8c7';
        ctx.fillRect(-20, -32, 40, 3);
        // Weight plates on ends
        ctx.fillStyle = '#3d4859';
        ctx.fillRect(-19, -39, 5, 17);
        ctx.fillRect(14, -39, 5, 17);
        ctx.fillStyle = '#d95d48';
        ctx.fillRect(-18, -37, 2, 13);
        ctx.fillRect(16, -37, 2, 13);
        ctx.strokeStyle = '#171c24';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-13, -38, 4, 35);
        ctx.strokeRect(9, -38, 4, 35);
        break;
      }
      default: {
        ctx.fillStyle = '#b9824f';
        ctx.fillRect(-10, -20, 20, 18);
      }
    }
    ctx.restore();
    if (glint) this.drawPropGlintOverlay(ctx, iso, timeSec);
  }

  private drawViewportVignette(ctx: CanvasRenderingContext2D, w: number, h: number, tod: TimeOfDay): void {
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.38,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.74
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(
      1,
      tod === 'night' ? 'rgba(8, 12, 26, 0.48)' : tod === 'dusk' ? 'rgba(42, 20, 18, 0.30)' : 'rgba(44, 28, 16, 0.24)'
    );
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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
}
