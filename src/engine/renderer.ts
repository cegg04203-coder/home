import type {
  Dir8,
  EmoteId,
  FloorId,
  FurnitureInstance,
  HeldItem,
  Painting,
  PlayerState,
  TimeOfDay,
  Vec2,
  WeatherType,
  WorldSyncState,
} from '../types';
import type { LoadedAssets } from './assetLoader';
import { getFloorMap, type FloorMapConfig, type FloorZoneRect } from '../data/villaMaps';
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
  x: number; // world iso screen x
  y: number; // world iso screen y
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'heart' | 'sparkle' | 'confetti' | 'zzz';
  color?: string;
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

export class VillaRenderer {
  private assets: LoadedAssets;
  public camX = 0;
  public camY = 0;
  public zoom = 1.85;
  public fadeAlpha = 0;

  private weatherDrops: Array<{ x: number; y: number; speed: number; len: number; drift: number }> = [];
  public particles: Particle[] = [];

  // Cache offscreen canvases for 32x32 gallery paintings
  private paintingCanvasCache = new Map<string, HTMLCanvasElement>();
  // Reusable offscreen silhouette canvas for crisp 0.35 alpha X-ray rendering
  private silhouetteCanvas: HTMLCanvasElement;
  private silhouetteCtx: CanvasRenderingContext2D;

  constructor(assets: LoadedAssets) {
    this.assets = assets;
    this.silhouetteCanvas = document.createElement('canvas');
    this.silhouetteCanvas.width = 96;
    this.silhouetteCanvas.height = 96;
    this.silhouetteCtx = this.silhouetteCanvas.getContext('2d')!;
    this.silhouetteCtx.imageSmoothingEnabled = false;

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

  public snapCameraTo(player: PlayerState): void {
    const iso = tileToIso(player.x, player.y);
    this.camX = iso.x;
    this.camY = iso.y - 42;
  }

  public updateCamera(player: PlayerState, dt: number, viewW: number): void {
    const iso = tileToIso(player.x, player.y);
    const targetX = iso.x;
    const targetY = iso.y - 42;
    const smooth = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetX - this.camX) * smooth;
    this.camY += (targetY - this.camY) * smooth;

    // Gentle responsive baseline if user hasn't manually zoomed far away
    if (viewW < 640 && this.zoom > 1.55) {
      this.zoom = 1.45;
    }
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

  public spawnBurst(tx: number, ty: number, kind: Particle['kind'], count = 7): void {
    const iso = tileToIso(tx, ty);
    const confettiPalette = ['#f28c6b', '#f6c85f', '#7cb686', '#83b8d6', '#e68fb4'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: iso.x + (Math.random() - 0.5) * 34,
        y: iso.y - 38 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * (kind === 'confetti' ? 75 : 22),
        vy: kind === 'confetti' ? -55 - Math.random() * 50 : -24 - Math.random() * 20,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.8,
        kind,
        color: confettiPalette[i % confettiPalette.length],
      });
    }
  }

  public updateParticles(dt: number, timeSec: number, players: PlayerState[], currentFloor: FloorId): void {
    // Periodic gentle Zzz for sleeping players
    for (const p of players) {
      if (p.floor === currentFloor && p.pose === 'sleep' && Math.random() < dt * 1.1) {
        const iso = tileToIso(p.x, p.y);
        this.particles.push({
          x: iso.x + 8,
          y: iso.y - 36,
          vx: 10 + Math.random() * 6,
          vy: -16,
          life: 0,
          maxLife: 1.8,
          kind: 'zzz',
        });
      }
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
      } else if (p.kind === 'heart') {
        p.x += Math.sin(timeSec * 4 + i) * 6 * dt;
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
    highlightedFurniture: FurnitureInstance | null
  ): void {
    const map = getFloorMap(floor);

    // 1. Rich atmospheric exterior backdrop (NO sterile empty black void!)
    this.drawAmbientBackdrop(ctx, viewW, viewH, world.timeOfDay, floor);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(viewW * 0.5), Math.round(viewH * 0.5));
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));

    // 2. Extended exterior garden tiles around the villa so floors seamlessly bleed past viewport edges
    this.drawExteriorSurround(ctx, world.timeOfDay, world.weather);

    // 3. Tall architectural 2.5D back walls + panoramic windows + live outdoor sky/weather + 2F Gallery Frames
    this.drawBackWalls(ctx, map, world, timeSec);

    // 4. Main 24x24 spacious villa interior floors (oak planks, kitchen tiles, rugs, balcony deck)
    this.drawInteriorFloors(ctx, map, world, timeSec);

    // 5. Warm diagonal window light shafts cast across wooden floors
    this.drawWindowLightShafts(ctx, map, world);

    // 6. Y-Sorted 2.5D entities (furniture, double bed base + blanket overlay, table items, players)
    const occluderBoxes: ScreenBox[] = [];
    const drawnChars: DrawnCharMeta[] = [];

    const drawQueue: Array<{ footY: number; draw: () => void }> = [];

    // Collect furniture
    for (const furn of map.furniture) {
      if (furn.spriteKey === 'invisible_hotspot') continue;
      const iso = tileToIso(furn.x, furn.y);
      const isHighlighted = highlightedFurniture?.id === furn.id;
      const baseFootY =
        furn.spriteKey === 'bed_base'
          ? iso.y - 44
          : iso.y + (furn.footYOffset ?? 0);

      drawQueue.push({
        footY: baseFootY,
        draw: () => {
          const box = this.drawFurnitureSprite(ctx, furn, iso, isHighlighted, world, timeSec);
          if (box && furn.occluder) {
            occluderBoxes.push({ ...box, footY: baseFootY });
          }
        },
      });

      // Separate foreground quilt layer for 2F Double Bed so sleeping players tuck UNDER the blanket!
      if (furn.foregroundSpriteKey) {
        const fgKey = furn.foregroundSpriteKey;
        const fgFootY = iso.y + (furn.foregroundFootYBoost ?? 48);
        drawQueue.push({
          footY: fgFootY,
          draw: () => {
            const img = this.assets.furniture[fgKey];
            const meta = this.assets.manifest.furniture[fgKey];
            if (!img || !meta) return;
            const scale = (furn.scale ?? 1) * 0.86;
            const w = Math.round(meta.width * scale);
            const h = Math.round(meta.height * scale);
            // Drape folded quilt over lower two-thirds of bed_base so pillows & sleepers' heads stay clearly visible!
            const dx = Math.round(iso.x - w * 0.25);
            const dy = Math.round(iso.y - h * 0.62);
            ctx.drawImage(img, dx, dy, w, h);
          },
        });
      }
    }

    // Collect food items placed on 1F dining table
    if (floor === 1 && map.diningTableSlots) {
      for (const ti of world.tableItems) {
        const slot = map.diningTableSlots[ti.slotIndex % map.diningTableSlots.length];
        if (!slot) continue;
        const iso = tileToIso(slot.x, slot.y);
        drawQueue.push({
          footY: iso.y + 18,
          draw: () => this.drawTableItem(ctx, ti.item, iso.x, iso.y - 34, timeSec),
        });
      }
    }

    // Collect players on current floor
    const visiblePlayers: PlayerState[] = [localPlayer];
    if (remotePlayer && remotePlayer.floor === floor) {
      visiblePlayers.push(remotePlayer);
    }

    for (const p of visiblePlayers) {
      const iso = tileToIso(p.x, p.y);
      const footY = p.pose === 'sit' ? iso.y + 8 : iso.y;
      drawQueue.push({
        footY,
        draw: () => {
          const charMeta = this.drawCharacter(ctx, p, iso, map, timeSec);
          if (charMeta) drawnChars.push(charMeta);
        },
      });
    }

    // Low balcony balustrade railing on 2F (foreground edge)
    if (floor === 2) {
      drawQueue.push({
        footY: tileToIso(23.2, 23.2).y + 20,
        draw: () => this.drawBalconyRailing(ctx),
      });
    }

    // Sort strictly by footY ascending!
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

    // 8. Balcony live outdoor rain/snow particles + interactive particles (cat hearts, Zzz, confetti)
    if (floor === 2 && world.weather !== 'clear') {
      this.drawBalconyWeatherOverlay(ctx, world.weather, timeSec);
    }
    this.drawParticles(ctx);

    // 9. Warm lamp radial glow + Day / Dusk / Night color grading
    this.drawLightingAtmosphere(ctx, map, world, timeSec);

    // 10. Crisp character nameplates, quick emotes, speech bubbles & interactive prompt pill
    for (const p of visiblePlayers) {
      this.drawPlayerOverlayUI(ctx, p, timeSec, p.id === localPlayer.id);
    }
    if (highlightedFurniture) {
      this.drawInteractionHint(ctx, highlightedFurniture, timeSec);
    }

    ctx.restore();

    // 11. Subtle warm vignette around viewport edges + smooth floor transition fade
    this.drawViewportVignette(ctx, viewW, viewH, world.timeOfDay);

    if (this.fadeAlpha > 0.005) {
      ctx.fillStyle = `rgba(30, 20, 14, ${Math.min(1, this.fadeAlpha)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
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

  private drawAmbientBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tod: TimeOfDay,
    floor: FloorId
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (tod === 'day') {
      grad.addColorStop(0, floor === 2 ? '#8bb6cf' : '#6c8d64');
      grad.addColorStop(1, floor === 2 ? '#5d7c60' : '#4a6345');
    } else if (tod === 'dusk') {
      grad.addColorStop(0, '#6a4854');
      grad.addColorStop(1, '#3c2b30');
    } else {
      grad.addColorStop(0, '#182138');
      grad.addColorStop(1, '#121828');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private drawExteriorSurround(ctx: CanvasRenderingContext2D, tod: TimeOfDay, weather: WeatherType): void {
    // Draw a lush garden ring outside the 24x24 interior footprint so corners never reveal blank void
    const pad = 7;
    const grassTile = this.assets.tiles.grass;
    for (let tx = -pad; tx < MAP_COLS + pad; tx++) {
      for (let ty = -pad; ty < MAP_ROWS + pad; ty++) {
        if (tx >= 0 && tx < MAP_COLS && ty >= 0 && ty < MAP_ROWS) continue;
        const iso = tileToIso(tx, ty);
        ctx.drawImage(grassTile, Math.round(iso.x - TILE_W * 0.5), Math.round(iso.y));
        if (weather === 'snow') {
          ctx.fillStyle = 'rgba(235, 245, 255, 0.45)';
          ctx.beginPath();
          ctx.moveTo(iso.x, iso.y);
          ctx.lineTo(iso.x + 32, iso.y + 16);
          ctx.lineTo(iso.x, iso.y + 32);
          ctx.lineTo(iso.x - 32, iso.y + 16);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Thick architectural exterior foundation bevel below front-left & front-right cutaway edges
    const leftCorner = tileToIso(0, MAP_ROWS);
    const bottomCorner = tileToIso(MAP_COLS, MAP_ROWS);
    const rightCorner = tileToIso(MAP_COLS, 0);
    const slabH = 26;

    ctx.fillStyle = tod === 'night' ? '#3d2a1e' : '#6e4c32';
    ctx.beginPath();
    ctx.moveTo(leftCorner.x, leftCorner.y);
    ctx.lineTo(bottomCorner.x, bottomCorner.y);
    ctx.lineTo(bottomCorner.x, bottomCorner.y + slabH);
    ctx.lineTo(leftCorner.x, leftCorner.y + slabH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = tod === 'night' ? '#2e1f15' : '#583b26';
    ctx.beginPath();
    ctx.moveTo(bottomCorner.x, bottomCorner.y);
    ctx.lineTo(rightCorner.x, rightCorner.y);
    ctx.lineTo(rightCorner.x, rightCorner.y + slabH);
    ctx.lineTo(bottomCorner.x, bottomCorner.y + slabH);
    ctx.closePath();
    ctx.fill();
  }

  private drawBackWalls(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig,
    world: WorldSyncState,
    timeSec: number
  ): void {
    const top = tileToIso(0, 0);
    const left = tileToIso(0, MAP_ROWS);
    const right = tileToIso(MAP_COLS, 0);

    // === LEFT BACK WALL (x = 0, y: 0..24) ===
    this.drawWallPlane(ctx, top, left, '#efe2cc', '#c3905e', '#8e613a', '#4a301f');

    // === RIGHT BACK WALL (y = 0, x: 0..24) ===
    this.drawWallPlane(ctx, top, right, '#f5ebd8', '#ce9b67', '#9b6b40', '#4a301f');

    // Roof thickness bevel on top of back walls
    ctx.fillStyle = '#7b5231';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - WALL_HEIGHT - 14);
    ctx.lineTo(right.x, right.y - WALL_HEIGHT - 14);
    ctx.lineTo(right.x, right.y - WALL_HEIGHT);
    ctx.lineTo(top.x, top.y - WALL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#674327';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - WALL_HEIGHT - 14);
    ctx.lineTo(left.x, left.y - WALL_HEIGHT - 14);
    ctx.lineTo(left.x, left.y - WALL_HEIGHT);
    ctx.lineTo(top.x, top.y - WALL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Panoramic Floor-to-Ceiling Windows with LIVE Sky + Weather
    for (const win of map.windows) {
      this.drawPanoramicWindow(ctx, win.wall, win.start, win.end, world, timeSec);
    }

    // 2F Gallery Corridor: 6 Carved Isometric Picture Frames displaying real collected 32x32 paintings!
    if (map.floor === 2) {
      this.drawGalleryWallFrames(ctx, world.paintings);
    }
  }

  private drawWallPlane(
    ctx: CanvasRenderingContext2D,
    pA: Vec2,
    pB: Vec2,
    plasterColor: string,
    wainscotColor: string,
    trimColor: string,
    outlineColor: string
  ): void {
    const wainscotH = 66;
    // Upper warm plaster
    ctx.fillStyle = plasterColor;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - WALL_HEIGHT);
    ctx.lineTo(pB.x, pB.y - WALL_HEIGHT);
    ctx.lineTo(pB.x, pB.y - wainscotH);
    ctx.lineTo(pA.x, pA.y - wainscotH);
    ctx.closePath();
    ctx.fill();

    // Subtle vertical wallpaper/plaster wood beams every 4 tiles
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

    // Lower honey-oak wainscoting
    ctx.fillStyle = wainscotColor;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - wainscotH);
    ctx.lineTo(pB.x, pB.y - wainscotH);
    ctx.lineTo(pB.x, pB.y);
    ctx.lineTo(pA.x, pA.y);
    ctx.closePath();
    ctx.fill();

    // Wainscot chair rail & baseboard trim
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
    // Clip to panoramic glass polygon
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - topOff);
    ctx.lineTo(p2.x, p2.y - topOff);
    ctx.lineTo(p2.x, p2.y - bottomOff);
    ctx.lineTo(p1.x, p1.y - bottomOff);
    ctx.closePath();
    ctx.clip();

    // Sky gradient based on TimeOfDay
    const minY = Math.min(p1.y, p2.y) - topOff;
    const maxY = Math.max(p1.y, p2.y) - bottomOff;
    const skyGrad = ctx.createLinearGradient(0, minY, 0, maxY);
    if (world.timeOfDay === 'day') {
      skyGrad.addColorStop(0, world.weather === 'clear' ? '#7ec3e6' : '#8fa9b8');
      skyGrad.addColorStop(0.65, world.weather === 'clear' ? '#cdebf8' : '#bccad2');
      skyGrad.addColorStop(1, '#9fc493');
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

    // Distant scenic hills / garden trees through window
    ctx.fillStyle =
      world.timeOfDay === 'night'
        ? '#182b2c'
        : world.timeOfDay === 'dusk'
          ? '#52424a'
          : world.weather === 'snow'
            ? '#dce8ef'
            : '#6f9c64';
    ctx.beginPath();
    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5 - 32;
    ctx.ellipse(midX - 45, midY + 18, 90, 34, 0, 0, Math.PI * 2);
    ctx.ellipse(midX + 55, midY + 38, 100, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sun / Crescent Moon / Stars / Drifting Clouds
    if (world.timeOfDay === 'night') {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(midX + 24, minY + 46, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#142042';
      ctx.beginPath();
      ctx.arc(midX + 29, minY + 43, 10, 0, Math.PI * 2);
      ctx.fill();
      // Twinkling pixel stars
      for (let s = 0; s < 14; s++) {
        const sx = Math.min(p1.x, p2.x) + ((s * 53 + 17) % Math.max(20, Math.abs(p2.x - p1.x)));
        const sy = minY + 18 + ((s * 31) % 75);
        const alpha = 0.45 + 0.55 * Math.sin(timeSec * 2.5 + s);
        ctx.fillStyle = `rgba(255, 248, 210, ${alpha})`;
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
    } else if (world.weather === 'clear') {
      // Soft drifting clouds
      const drift = (timeSec * 10) % 240;
      ctx.fillStyle = world.timeOfDay === 'dusk' ? 'rgba(255, 214, 175, 0.6)' : 'rgba(255, 255, 255, 0.72)';
      for (let c = 0; c < 3; c++) {
        const cx = Math.min(p1.x, p2.x) + ((c * 95 + drift) % (Math.abs(p2.x - p1.x) + 60)) - 30;
        const cy = minY + 34 + c * 22;
        ctx.fillRect(Math.round(cx), Math.round(cy), 34, 8);
        ctx.fillRect(Math.round(cx + 6), Math.round(cy - 6), 20, 6);
      }
    }

    // Live Rain Streaks or Snowflakes outside the window glass!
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
    } else if (world.weather === 'snow') {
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

    // Glass reflection sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(p1.x + 12, p1.y - topOff);
    ctx.lineTo(p1.x + 48, p1.y - topOff);
    ctx.lineTo(p1.x + 18, p1.y - bottomOff);
    ctx.lineTo(p1.x - 10, p1.y - bottomOff);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Warm Honey-Oak Window Frame & Vertical Mullions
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
    // Horizontal transom bar
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - topOff + 34);
    ctx.lineTo(p2.x, p2.y - topOff + 34);
    ctx.stroke();
  }

  private drawGalleryWallFrames(ctx: CanvasRenderingContext2D, paintings: Painting[]): void {
    for (let idx = 0; idx < 6; idx++) {
      const tileX = 14.3 + idx * 1.45;
      const base = tileToIso(tileX, 0);
      const cx = base.x;
      const cy = base.y - 106;

      // Isometric skewed matrix aligned to Right Back Wall slope (+2x, +1y)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.transform(1, 0.5, 0, 1, 0, 0);

      // Brass tiny wall spotlight above frame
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

      // Carved warm oak picture frame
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
        // Subtle empty placeholder frame icon
        ctx.fillStyle = '#e7dac2';
        ctx.fillRect(-13, -13, 26, 26);
        ctx.fillStyle = '#bfa989';
        ctx.fillRect(-4, -1, 8, 2);
        ctx.fillRect(-1, -4, 2, 8);
      }

      ctx.restore();
    }
  }

  private drawInteriorFloors(
    ctx: CanvasRenderingContext2D,
    map: FloorMapConfig,
    world: WorldSyncState,
    timeSec: number
  ): void {
    const { wood, kitchen, balcony } = this.assets.tiles;

    // Draw base 24x24 isometric tiles
    for (let tx = 0; tx < MAP_COLS; tx++) {
      for (let ty = 0; ty < MAP_ROWS; ty++) {
        const iso = tileToIso(tx, ty);
        const dx = Math.round(iso.x - TILE_W * 0.5);
        const dy = Math.round(iso.y);

        // Check special tile floor zones (kitchen tiles or balcony deck)
        let tileCanvas = wood[(tx * 3 + ty * 7) % wood.length];
        for (const z of map.zones) {
          if (tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h) {
            if (z.kind === 'kitchen_tile') {
              tileCanvas = kitchen[(tx + ty) & 1];
            } else if (z.kind === 'balcony_deck') {
              tileCanvas = balcony;
            }
          }
        }
        ctx.drawImage(tileCanvas, dx, dy);

        // Subtle wet sheen on balcony when raining or snow dust when snowing
        if (map.floor === 2 && tx >= 13 && ty >= 15) {
          if (world.weather === 'snow') {
            ctx.fillStyle = 'rgba(244, 250, 255, 0.25)';
            ctx.beginPath();
            ctx.moveTo(iso.x, iso.y);
            ctx.lineTo(iso.x + 32, iso.y + 16);
            ctx.lineTo(iso.x, iso.y + 32);
            ctx.lineTo(iso.x - 32, iso.y + 16);
            ctx.closePath();
            ctx.fill();
          } else if (world.weather === 'rain' && ((tx + ty + Math.floor(timeSec * 3)) % 7 === 0)) {
            ctx.strokeStyle = 'rgba(210, 232, 255, 0.35)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(iso.x, iso.y + 16, 6, 3, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    }

    // Draw cozy woven area rugs on top of wood planks
    for (const z of map.zones) {
      if (z.kind.startsWith('rug_') || z.kind === 'gallery_runner') {
        this.drawCozyRug(ctx, z);
      }
    }
  }

  private drawCozyRug(ctx: CanvasRenderingContext2D, zone: FloorZoneRect): void {
    const p1 = tileToIso(zone.x, zone.y);
    const p2 = tileToIso(zone.x + zone.w, zone.y);
    const p3 = tileToIso(zone.x + zone.w, zone.y + zone.h);
    const p4 = tileToIso(zone.x, zone.y + zone.h);

    const styleMap: Record<string, { outer: string; inner: string; accent: string }> = {
      rug_living: { outer: '#c56e52', inner: '#f1e3c8', accent: '#d99e63' },
      rug_entry: { outer: '#b87649', inner: '#e8d4b4', accent: '#8e9e79' },
      rug_bedroom: { outer: '#859c7b', inner: '#f4ebda', accent: '#c9a675' },
      gallery_runner: { outer: '#a66246', inner: '#ebd9be', accent: '#d69c5e' },
    };
    const st = styleMap[zone.kind] || styleMap.rug_living;

    // Soft drop shadow under rug
    ctx.fillStyle = 'rgba(55, 34, 18, 0.16)';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y + 3);
    ctx.lineTo(p2.x, p2.y + 3);
    ctx.lineTo(p3.x, p3.y + 3);
    ctx.lineTo(p4.x, p4.y + 3);
    ctx.closePath();
    ctx.fill();

    // Outer border
    ctx.fillStyle = st.outer;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();

    // Inner woven field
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

    // Decorative woven center diamond motif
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

    // Soft grounded floor contact shadow under every piece
    ctx.fillStyle = 'rgba(42, 24, 12, 0.22)';
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y - 2, w * 0.42, Math.max(8, w * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle warm interactive highlight ring when player is near
    if (highlighted) {
      const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y - 2, w * 0.48, Math.max(11, w * 0.2), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Gentle happy bounce when orange cat was recently petted!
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
    const walkImg = this.assets.charWalk[player.outfit];
    const posesImg = this.assets.charPoses[player.outfit];
    if (!manifest || !walkImg || !posesImg) return null;

    // Optional seat pixel offset for crisp alignment on sofa / chairs / double bed
    let offX = 0;
    let offY = 0;
    if (player.seatId) {
      for (const f of map.furniture) {
        const s = f.seats?.find((slot) => slot.id === player.seatId);
        if (s) {
          offX = s.drawOffsetX ?? 0;
          offY = s.drawOffsetY ?? 0;
          break;
        }
      }
    }

    const drawSpriteFn = (targetCtx: CanvasRenderingContext2D) => {
      if (player.pose === 'sit' || player.pose === 'sleep') {
        // Pose sheet columns: 0=sit_SE, 1=sit_SW, 2=sit_S, 3=sit_NE, 4=sit_NW, 5=sleep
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
        targetCtx.drawImage(posesImg, col * cw, 0, cw, ch, dx, dy, cw, ch);
      } else {
        const row = DIR_ROW_INDEX[player.dir] ?? 7;
        const col = player.pose === 'walk' ? Math.floor(player.walkPhase) % 4 : 0;
        const bob = player.pose === 'idle' ? Math.sin(timeSec * 3.1) * 0.7 : 0;
        const cw = manifest.cellW;
        const ch = manifest.cellH;
        const dx = Math.round(iso.x - cw * 0.5 + offX);
        const dy = Math.round(iso.y - manifest.footY + bob + offY);
        targetCtx.drawImage(walkImg, col * cw, row * ch, cw, ch, dx, dy, cw, ch);
      }

      // Draw held coffee or cake cleanly beside the character's hand
      if (player.heldItem !== 'none' && player.pose !== 'sleep') {
        const handOffX = player.dir.includes('W') ? -18 : 18;
        this.drawTableItem(targetCtx, player.heldItem, iso.x + handOffX, iso.y - 30, timeSec);
      }
    };

    // Grounded soft shadow when standing/walking
    if (player.pose !== 'sleep') {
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
      // Saucer
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(ix - 7, iy + 2, 14, 3);
      // Warm ceramic mug
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 6, iy - 7, 12, 10);
      ctx.fillStyle = '#f8f0e2';
      ctx.fillRect(ix - 5, iy - 6, 10, 8);
      // Latte top
      ctx.fillStyle = '#8b522c';
      ctx.fillRect(ix - 4, iy - 6, 8, 2);
      // Handle
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix + 5, iy - 5, 3, 5);
      // Rising cozy steam pixel wisps
      const sOff = Math.sin(timeSec * 5) * 2;
      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.fillRect(Math.round(ix - 2 + sOff), iy - 12, 2, 3);
      ctx.fillRect(Math.round(ix + 2 - sOff), iy - 15, 2, 3);
    } else {
      // Plate
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 8, iy + 1, 16, 4);
      ctx.fillStyle = '#fbf6ec';
      ctx.fillRect(ix - 7, iy + 2, 14, 2);
      // Strawberry shortcake slice
      ctx.fillStyle = '#4a301f';
      ctx.fillRect(ix - 6, iy - 7, 12, 9);
      ctx.fillStyle = '#f6d68f'; // sponge
      ctx.fillRect(ix - 5, iy - 6, 10, 7);
      ctx.fillStyle = '#fffaf0'; // whipped cream frosting
      ctx.fillRect(ix - 5, iy - 6, 10, 3);
      ctx.fillStyle = '#e85f6b'; // strawberry layer & berry on top
      ctx.fillRect(ix - 5, iy - 2, 10, 2);
      ctx.fillRect(ix - 2, iy - 9, 4, 3);
    }
  }

  private drawBalconyRailing(ctx: CanvasRenderingContext2D): void {
    // Low warm-oak & glass balustrade framing the 2F scenic balcony (x: 13..23.6, y: 23.6 & x: 23.6, y: 15.2..23.6)
    const drawRailSegment = (a: Vec2, b: Vec2) => {
      const h = 34;
      // Glass panel
      ctx.fillStyle = 'rgba(215, 238, 255, 0.2)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - h);
      ctx.lineTo(b.x, b.y - h);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(a.x, a.y);
      ctx.closePath();
      ctx.fill();

      // Top oak handrail
      ctx.strokeStyle = '#6f4828';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - h);
      ctx.lineTo(b.x, b.y - h);
      ctx.stroke();

      // Bottom rail & vertical posts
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
    drawRailSegment(tileToIso(23.8, 15.2), tileToIso(23.8, 23.8));
  }

  private drawBalconyWeatherOverlay(ctx: CanvasRenderingContext2D, weather: WeatherType, timeSec: number): void {
    const p1 = tileToIso(12.8, 15.2);
    const p2 = tileToIso(24.2, 15.2);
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

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'heart') {
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.fillText('❤️', p.x, p.y);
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
    timeSec: number
  ): void {
    // 1. Global Day / Dusk / Night ambient tint over room
    if (world.timeOfDay === 'dusk') {
      ctx.fillStyle = 'rgba(225, 118, 62, 0.14)';
      ctx.fillRect(this.camX - 1600, this.camY - 1200, 3200, 2400);
    } else if (world.timeOfDay === 'night') {
      ctx.fillStyle = 'rgba(18, 28, 62, 0.42)';
      ctx.fillRect(this.camX - 1600, this.camY - 1200, 3200, 2400);
    }

    // 2. Warm glowing light pools for active lamps & fireplace
    const boost = world.timeOfDay === 'night' ? 1.0 : world.timeOfDay === 'dusk' ? 0.65 : 0.22;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const furn of map.furniture) {
      if (!furn.lightKey) continue;
      if (furn.lightKey === 'left' && !world.bedsideLamps.left) continue;
      if (furn.lightKey === 'right' && !world.bedsideLamps.right) continue;

      const iso = tileToIso(furn.x, furn.y);
      const isFire = furn.lightKey === 'fireplace';
      const flicker = isFire ? 0.92 + Math.sin(timeSec * 14) * 0.08 : 1;
      const radius = (isFire ? 165 : furn.lightKey === 'always' ? 135 : 118) * flicker;
      const ly = isFire ? iso.y - 36 : iso.y - 52;

      const grad = ctx.createRadialGradient(iso.x, ly, 6, iso.x, ly, radius);
      const alpha = (isFire ? 0.44 : 0.36) * boost;
      grad.addColorStop(0, isFire ? `rgba(255, 168, 72, ${alpha})` : `rgba(255, 218, 130, ${alpha})`);
      grad.addColorStop(0.55, isFire ? `rgba(255, 128, 48, ${alpha * 0.4})` : `rgba(255, 190, 95, ${alpha * 0.35})`);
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

    // Compact nameplate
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

    // Quick floating emote above head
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

    // Speech bubble above character head!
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

      // Tiny tail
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

  private drawInteractionHint(ctx: CanvasRenderingContext2D, furn: FurnitureInstance, timeSec: number): void {
    const iso = tileToIso(furn.x, furn.y);
    const bob = Math.sin(timeSec * 4.5) * 2.5;
    const text = `[E] ${furn.label}`;
    ctx.save();
    ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 18;
    const h = 21;
    const x = iso.x - w * 0.5;
    const y = iso.y - 108 + bob;

    ctx.fillStyle = 'rgba(48, 30, 18, 0.88)';
    ctx.strokeStyle = '#f5d28c';
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5dc';
    ctx.fillText(text, iso.x, y + 14);
    ctx.restore();
  }

  private drawViewportVignette(ctx: CanvasRenderingContext2D, w: number, h: number, tod: TimeOfDay): void {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(
      1,
      tod === 'night' ? 'rgba(8, 12, 26, 0.48)' : tod === 'dusk' ? 'rgba(42, 20, 18, 0.32)' : 'rgba(54, 34, 18, 0.22)'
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
