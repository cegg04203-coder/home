import type { CharacterId, CostumeId, OutfitParts } from '../../types';
import { TongxinWorld, type TxOrb, type TxPlayer } from './tongxinEngine';
import type {
  TongxinBgTheme,
  TxAirSwitch,
  TxFragileTile,
  TxGate,
  TxPlatform,
  TxPressurePlate,
  TxRelayDoor,
  TxRelayPad,
  TxSeesaw,
  TxStar,
  TxUpdraft,
} from './tongxinLevels';

export interface TxSpriteInfo {
  character: CharacterId;
  costume: CostumeId;
  parts?: OutfitParts;
  label: string;
}

interface LoadedBorobudurAssets {
  bgFar: HTMLImageElement | null;
  bgMid: HTMLImageElement | null;
  groundPattern: CanvasPattern | null;
  loaded: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function colorHexFor(color: 'amber' | 'jade' | 'gold'): { main: string; glow: string; dark: string } {
  if (color === 'jade') {
    return { main: '#5ef2c8', glow: 'rgba(94, 242, 200, 0.85)', dark: '#1a6656' };
  }
  if (color === 'amber') {
    return { main: '#ffbe55', glow: 'rgba(255, 190, 85, 0.85)', dark: '#8c4b14' };
  }
  return { main: '#ffe17a', glow: 'rgba(255, 225, 122, 0.88)', dark: '#8a6618' };
}

export class TongxinRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly getSpriteSheet: (
    character: CharacterId,
    costume: CostumeId,
    parts?: OutfitParts
  ) => HTMLCanvasElement | undefined;
  private readonly assets: LoadedBorobudurAssets = {
    bgFar: null,
    bgMid: null,
    groundPattern: null,
    loaded: false,
  };
  private theme: TongxinBgTheme = 'pixel_villa';

  constructor(
    ctx: CanvasRenderingContext2D,
    getSpriteSheet: (
      character: CharacterId,
      costume: CostumeId,
      parts?: OutfitParts
    ) => HTMLCanvasElement | undefined
  ) {
    this.ctx = ctx;
    this.getSpriteSheet = getSpriteSheet;
    void this.preloadBorobudur();
  }

  public setTheme(theme: TongxinBgTheme): void {
    this.theme = theme;
  }

  public getTheme(): TongxinBgTheme {
    return this.theme;
  }

  private async preloadBorobudur(): Promise<void> {
    if (this.assets.loaded) return;
    this.assets.loaded = true;
    const [far, mid, ground] = await Promise.all([
      loadImage('./assets/borobudur/bg-far.jpg'),
      loadImage('./assets/borobudur/bg-mid.png'),
      loadImage('./assets/borobudur/ground-stone.jpg'),
    ]);
    this.assets.bgFar = far;
    this.assets.bgMid = mid;
    if (ground) {
      const pattern = this.ctx.createPattern(ground, 'repeat');
      if (pattern && typeof DOMMatrix !== 'undefined') {
        pattern.setTransform(new DOMMatrix().scale(0.32, 0.32));
      }
      this.assets.groundPattern = pattern;
    }
  }

  public render(
    world: TongxinWorld,
    p1Sprite: TxSpriteInfo,
    p2Sprite: TxSpriteInfo
  ): void {
    const ctx = this.ctx;
    const w = world.level.width;
    const h = world.level.height;

    const midX = (world.p1.x + world.p2.x) * 0.5;
    const camX = (midX - w * 0.5) * 0.045;
    const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 1.4 : 0;
    const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 1.4 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Far background (pixel villa morning hills vs painterly Borobudur)
    if (this.theme === 'borobudur' && this.assets.bgFar) {
      this.drawBorobudurFar(ctx, w, h, camX);
    } else {
      this.drawPixelVillaFar(ctx, w, h, camX, world.time);
    }

    // 2. Diagonal warm morning volumetric light rays
    this.drawGodRays(ctx, w, h, world.time, camX);

    // 3. Midground (palm boardwalk & stone arch vs Borobudur arches)
    if (this.theme === 'borobudur' && this.assets.bgMid) {
      this.drawBorobudurMid(ctx, w, h, camX);
    } else {
      this.drawPixelVillaMid(ctx, w, h, camX, world.time);
    }

    // Subtle atmospheric scrim on Borobudur so crisp pixel characters pop effortlessly
    if (this.theme === 'borobudur') {
      const scrim = ctx.createLinearGradient(0, 0, 0, h);
      scrim.addColorStop(0, 'rgba(18, 28, 24, 0.14)');
      scrim.addColorStop(0.55, 'rgba(16, 26, 22, 0.18)');
      scrim.addColorStop(1, 'rgba(10, 18, 16, 0.32)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);
    }

    // 4. Hanging swaying vines
    this.drawHangingVines(ctx, world.time, camX);

    // 5. Back mist band
    this.drawMistBand(ctx, w, h, world.level.mistY, world.time, 0.36, 1.0);

    // 5b. Morning mist updraft columns (translucent golden bands rising from abyss)
    for (const u of world.updrafts) {
      this.drawUpdraft(ctx, u, world.time);
    }

    // 6. Energy conduit lines connecting plates/switches to gates/stele
    this.drawConduits(ctx, world);

    // 7. Solid platforms
    for (const plat of world.level.platforms) {
      this.drawPlatform(ctx, plat);
    }

    // 8. Retractable bridges / gates & relay doors
    for (const g of world.gates) {
      this.drawGate(ctx, g, world.time);
    }
    for (const rd of world.relayDoors) {
      this.drawRelayDoor(ctx, rd, world.time);
    }

    // 9. Fragile stone tiles
    for (const ft of world.fragileTiles) {
      this.drawFragileTile(ctx, ft, world.time);
    }

    // 10. Seesaws
    for (const ss of world.seesaws) {
      this.drawSeesaw(ctx, ss);
    }

    // 11. Pressure plates
    for (const pl of world.plates) {
      this.drawPressurePlate(ctx, pl, world.time);
    }

    // 12. Exit stele monolith & dual-color lamps
    this.drawStele(ctx, world);

    // 13. Orb spawner light shafts & airborne switches
    this.drawOrbSpawners(ctx, world);
    for (const sw of world.switches) {
      this.drawAirSwitch(ctx, sw, world.time);
    }

    // 14. Collectible stars
    for (const st of world.stars) {
      this.drawStar(ctx, st, world.time);
    }

    // 15. Soft contact shadows under players
    this.drawContactShadow(ctx, world, world.p1);
    this.drawContactShadow(ctx, world, world.p2);

    // 16. Glowing Verlet elastic rope
    this.drawRope(ctx, world);

    // 17. Real VILLIA pixel characters!
    this.drawPixelPlayer(ctx, world.p1, p1Sprite, world.time);
    this.drawPixelPlayer(ctx, world.p2, p2Sprite, world.time);

    // 18. Orbs
    for (const orb of world.orbs) {
      this.drawOrb(ctx, orb, world.time);
    }

    // 19. Diegetic rescue prompts
    this.drawDiegeticHints(ctx, world);

    // 20. Floating fireflies / pollen motes & particles
    this.drawFireflies(ctx, world);
    this.drawParticles(ctx, world);

    // 21. Foreground warm morning mist
    this.drawMistBand(ctx, w, h, world.level.mistY + 28, world.time * 1.15, 0.52, 0.72);

    // 22. Soft warm vignette
    const vig = ctx.createRadialGradient(w * 0.52, h * 0.45, w * 0.25, w * 0.5, h * 0.5, w * 0.76);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8,14,12,0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    ctx.restore();
  }

  private drawBorobudurFar(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number): void {
    const img = this.assets.bgFar!;
    const scale = Math.max((w + 64) / img.width, (h + 32) / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (w - dw) * 0.5 - camX * 0.4;
    const dy = (h - dh) * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  private drawBorobudurMid(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number): void {
    const img = this.assets.bgMid!;
    const scale = Math.max((w + 90) / img.width, (h + 24) / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (w - dw) * 0.5 - camX * 0.85;
    const dy = (h - dh) * 0.5 - 10;
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  private drawPixelVillaFar(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number,
    time: number
  ): void {
    // Crisp stepped sunrise sky bands inspired by cozy pixel villa mornings
    const bands = [
      { y: 0, h: 110, c: '#314f5e' },
      { y: 110, h: 90, c: '#4c7378' },
      { y: 200, h: 86, c: '#7ea08b' },
      { y: 286, h: 78, c: '#c8b482' },
      { y: 364, h: 96, c: '#ecc586' },
      { y: 460, h: 120, c: '#f0d49a' },
      { y: 580, h: h - 580, c: '#435e54' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.c;
      ctx.fillRect(0, b.y, w, b.h + 2);
    }

    // Glowing morning sun disc (pixel-stepped rings)
    const sunX = Math.round((w * 0.62 - camX * 0.22) / 4) * 4;
    const sunY = 296;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 270);
    sunHalo.addColorStop(0, 'rgba(255, 248, 208, 0.72)');
    sunHalo.addColorStop(0.45, 'rgba(255, 212, 128, 0.26)');
    sunHalo.addColorStop(1, 'rgba(255, 212, 128, 0)');
    ctx.fillStyle = sunHalo;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#fff3be';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffce4';
    ctx.beginPath();
    ctx.arc(sunX - 6, sunY - 6, 30, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting pixel clouds
    const cloudDrift = (time * 9) % (w + 260);
    ctx.fillStyle = 'rgba(255, 246, 218, 0.45)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 340 + cloudDrift) % (w + 260)) - 130 - camX * 0.2;
      const cy = 92 + (i % 2) * 58;
      ctx.fillRect(cx, cy, 88, 16);
      ctx.fillRect(cx + 16, cy - 12, 54, 14);
      ctx.fillRect(cx - 12, cy + 8, 112, 10);
    }

    // 后山晨雾: distant layered volcanic hills
    ctx.fillStyle = '#536f65';
    ctx.beginPath();
    ctx.moveTo(-40, h);
    ctx.lineTo(-40, 420);
    ctx.lineTo(180 - camX * 0.2, 310);
    ctx.lineTo(390 - camX * 0.2, 385);
    ctx.lineTo(630 - camX * 0.2, 275);
    ctx.lineTo(860 - camX * 0.2, 370);
    ctx.lineTo(1110 - camX * 0.2, 295);
    ctx.lineTo(w + 40, 390);
    ctx.lineTo(w + 40, h);
    ctx.closePath();
    ctx.fill();

    // Warm distant villa gable & temple spire silhouettes
    const vx = 210 - camX * 0.3;
    ctx.fillStyle = '#3f574f';
    ctx.fillRect(vx - 38, 355, 76, 56);
    ctx.beginPath();
    ctx.moveTo(vx - 52, 358);
    ctx.lineTo(vx, 320);
    ctx.lineTo(vx + 52, 358);
    ctx.closePath();
    ctx.fill();
    // Cozy warm lit villa window pixels
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(vx - 18, 368, 12, 14);
    ctx.fillRect(vx + 6, 368, 12, 14);

    // Distant stepped temple silhouette
    const tx = 890 - camX * 0.32;
    ctx.fillStyle = '#3c514a';
    ctx.fillRect(tx - 64, 382, 128, 42);
    ctx.fillRect(tx - 46, 358, 92, 26);
    ctx.fillRect(tx - 28, 336, 56, 24);
    ctx.beginPath();
    ctx.moveTo(tx - 16, 336);
    ctx.lineTo(tx, 298);
    ctx.lineTo(tx + 16, 336);
    ctx.closePath();
    ctx.fill();
  }

  private drawPixelVillaMid(
    ctx: CanvasRenderingContext2D,
    _w: number,
    h: number,
    camX: number,
    time: number
  ): void {
    ctx.save();
    ctx.translate(-camX * 0.65, 0);

    // 古庙石拱: pixel-stepped mossy stone arches flanking midground
    ctx.fillStyle = 'rgba(42, 60, 52, 0.56)';
    // Left broken temple arch
    ctx.fillRect(250, 220, 48, h - 220);
    ctx.fillRect(236, 200, 120, 30);
    ctx.fillRect(298, 228, 36, 20);
    // Right temple arch
    ctx.fillRect(962, 210, 48, h - 210);
    ctx.fillRect(906, 190, 118, 30);
    ctx.fillRect(924, 218, 38, 20);

    // 椰林栈道: stylized palm trees swaying in morning breeze
    const palms = [
      { x: 105, y: 500, h: 195, lean: 24 },
      { x: 430, y: 560, h: 210, lean: -22 },
      { x: 830, y: 565, h: 225, lean: 20 },
      { x: 1180, y: 490, h: 205, lean: -26 },
    ];
    for (let i = 0; i < palms.length; i++) {
      const p = palms[i];
      const sway = Math.sin(time * 1.15 + i * 1.7) * 6;
      const topX = p.x + p.lean + sway;
      const topY = p.y - p.h;
      ctx.strokeStyle = 'rgba(64, 52, 40, 0.68)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + p.lean * 0.3, p.y - p.h * 0.5, topX, topY);
      ctx.stroke();

      // Pixel-ish layered palm fronds
      ctx.fillStyle = 'rgba(54, 98, 66, 0.72)';
      for (let f = 0; f < 5; f++) {
        const ang = -Math.PI + 0.35 + f * 0.6 + sway * 0.012;
        ctx.save();
        ctx.translate(topX, topY);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(26, 4, 30, 7, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Subtle wooden pier stilts along far chasm edge
    ctx.fillStyle = 'rgba(72, 52, 34, 0.32)';
    for (let x = 350; x <= 930; x += 68) {
      ctx.fillRect(x, 535, 10, 185);
    }
    ctx.fillRect(340, 542, 605, 8);

    ctx.restore();
  }

  private drawGodRays(
    ctx: CanvasRenderingContext2D,
    _w: number,
    h: number,
    time: number,
    camX: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rays = [
      { x: 190, width: 130, alpha: 0.11 },
      { x: 485, width: 170, alpha: 0.13 },
      { x: 780, width: 145, alpha: 0.10 },
      { x: 1060, width: 185, alpha: 0.12 },
    ];
    for (let i = 0; i < rays.length; i++) {
      const r = rays[i];
      const pulse = 0.78 + Math.sin(time * 0.55 + i * 1.4) * 0.22;
      const sx = r.x - camX * 0.6;
      const grad = ctx.createLinearGradient(sx, 0, sx - 210, h);
      grad.addColorStop(0, `rgba(255, 226, 150, ${r.alpha * pulse})`);
      grad.addColorStop(0.65, `rgba(255, 206, 120, ${r.alpha * 0.42 * pulse})`);
      grad.addColorStop(1, 'rgba(255, 200, 110, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + r.width, 0);
      ctx.lineTo(sx + r.width - 250, h);
      ctx.lineTo(sx - 230, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawHangingVines(ctx: CanvasRenderingContext2D, time: number, camX: number): void {
    const vines = [
      { x: 295, len: 160, amp: 7 },
      { x: 425, len: 118, amp: 6 },
      { x: 580, len: 98, amp: 7 },
      { x: 735, len: 112, amp: 8 },
      { x: 935, len: 168, amp: 7 },
    ];
    ctx.save();
    ctx.translate(-camX * 0.85, 0);
    for (let i = 0; i < vines.length; i++) {
      const v = vines[i];
      const sway = Math.sin(time * 1.2 + i * 1.1) * v.amp;
      ctx.strokeStyle = 'rgba(42, 78, 52, 0.68)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(v.x, -8);
      ctx.quadraticCurveTo(v.x + sway * 0.6, v.len * 0.5, v.x + sway, v.len);
      ctx.stroke();

      for (let t = 0.25; t <= 0.9; t += 0.22) {
        const lx = v.x + sway * t;
        const ly = v.len * t;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 134, 78, 0.78)' : 'rgba(92, 158, 86, 0.72)';
        ctx.beginPath();
        ctx.ellipse(lx + (t * 10 > 5 ? 6 : -6), ly, 6.5, 3.2, t * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawConduits(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    ctx.save();
    for (const g of world.gates) {
      const targetX = g.x + g.w * 0.5;
      const targetY = g.y + g.h * 0.5;
      for (const plId of g.requiredPlateIds) {
        const pl = world.plates.find((p) => p.id === plId);
        if (!pl) continue;
        const col = colorHexFor(pl.color);
        ctx.strokeStyle = pl.pressed ? col.glow : 'rgba(220, 210, 180, 0.22)';
        ctx.lineWidth = pl.pressed ? 3.5 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(pl.x + pl.w * 0.5, pl.y - 4);
        ctx.quadraticCurveTo((pl.x + targetX) * 0.5, Math.min(pl.y, targetY) + 42, targetX, targetY);
        ctx.stroke();
      }
      for (const swId of g.requiredSwitchIds) {
        const sw = world.switches.find((s) => s.id === swId);
        if (!sw) continue;
        const col = colorHexFor(sw.color);
        ctx.strokeStyle = sw.activated ? col.glow : 'rgba(220, 210, 180, 0.22)';
        ctx.lineWidth = sw.activated ? 3.5 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();
      }
    }
    // Dual-color lamp conduits to stele
    if (world.level.stele.requiresLamps) {
      for (const sw of world.switches) {
        if (!sw.exitLamp) continue;
        const col = colorHexFor(sw.color);
        const lx = world.level.stele.x + (sw.exitLamp === 'amber' ? -18 : 18);
        const ly = world.level.stele.y - 84;
        ctx.strokeStyle = sw.activated ? col.glow : 'rgba(240, 224, 190, 0.2)';
        ctx.lineWidth = sw.activated ? 3.2 : 1.8;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y);
        ctx.quadraticCurveTo((sw.x + lx) * 0.5, sw.y - 50, lx, ly);
        ctx.stroke();
      }
    }
    // Relay door paired pad conduits
    for (const rd of world.relayDoors) {
      const col = colorHexFor(rd.color);
      const topX = rd.x + rd.w * 0.5;
      const topY = rd.y - rd.liftHeight + 12;
      for (const pad of rd.pads) {
        const px = pad.x + pad.w * 0.5;
        const py = pad.y - 6;
        ctx.strokeStyle = pad.pressed
          ? col.glow
          : rd.open
            ? 'rgba(255, 226, 148, 0.42)'
            : 'rgba(220, 210, 180, 0.24)';
        ctx.lineWidth = pad.pressed ? 3.2 : 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, topY);
        ctx.lineTo(topX, topY);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawUpdraft(ctx: CanvasRenderingContext2D, u: TxUpdraft, time: number): void {
    const inten = u.intensity;
    ctx.save();

    // Subtle telegraph shimmer when intermittent wind is off/charging
    if (inten < 0.08) {
      const ghostAlpha = 0.06 + Math.sin(time * 6 + u.x) * 0.03;
      const gg = ctx.createLinearGradient(0, u.y + u.h, 0, u.y);
      gg.addColorStop(0, `rgba(255, 222, 132, ${ghostAlpha * 1.8})`);
      gg.addColorStop(0.5, `rgba(255, 228, 152, ${ghostAlpha})`);
      gg.addColorStop(1, 'rgba(255, 228, 152, 0)');
      ctx.fillStyle = gg;
      ctx.fillRect(u.x, u.y, u.w, u.h);
      ctx.restore();
      return;
    }

    // 1. Soft translucent golden morning mist column gradient
    ctx.globalCompositeOperation = 'screen';
    const colGrad = ctx.createLinearGradient(0, u.y + u.h, 0, u.y);
    colGrad.addColorStop(0, `rgba(255, 218, 128, ${0.34 * inten})`);
    colGrad.addColorStop(0.38, `rgba(255, 232, 158, ${0.22 * inten})`);
    colGrad.addColorStop(0.78, `rgba(255, 240, 188, ${0.11 * inten})`);
    colGrad.addColorStop(1, 'rgba(255, 244, 200, 0)');

    // Taper top edges gently
    ctx.fillStyle = colGrad;
    ctx.beginPath();
    ctx.moveTo(u.x - 8, u.y + u.h);
    ctx.lineTo(u.x + 8, u.y);
    ctx.lineTo(u.x + u.w - 8, u.y);
    ctx.lineTo(u.x + u.w + 8, u.y + u.h);
    ctx.closePath();
    ctx.fill();

    // 2. Flowing undulating golden light ribbons rising continuously
    const ribbonCount = Math.max(3, Math.floor(u.w / 30));
    for (let i = 0; i < ribbonCount; i++) {
      const baseX = u.x + ((i + 0.5) / ribbonCount) * u.w;
      const phase = time * 3.1 + i * 1.45 + u.x * 0.01;
      const sway = 8 + (i % 2) * 5;
      ctx.strokeStyle = `rgba(255, 236, 168, ${(0.18 + (i % 2) * 0.1) * inten})`;
      ctx.lineWidth = 4 + (i % 2) * 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const ry = u.y + u.h * (1 - t);
        const rx = baseX + Math.sin(t * 7.5 - phase) * sway * (0.45 + t * 0.55);
        if (s === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();
    }

    // 3. Upward drifting golden chevron breeze streaks
    const streakCount = Math.max(4, Math.floor(u.w / 24));
    ctx.lineWidth = 2;
    for (let i = 0; i < streakCount; i++) {
      const seed = (i * 0.618 + u.x * 0.003) % 1;
      const speed = 0.38 + (i % 3) * 0.12;
      const progress = ((time * speed + seed) % 1 + 1) % 1;
      const py = u.y + u.h * (1 - progress);
      const px = u.x + 12 + ((i * 37) % Math.max(12, u.w - 24)) + Math.sin(progress * 6 + i) * 6;
      const alpha = Math.sin(progress * Math.PI) * 0.56 * inten;
      ctx.strokeStyle = `rgba(255, 246, 198, ${alpha})`;
      const len = 18 + (i % 3) * 8;
      ctx.beginPath();
      ctx.moveTo(px, py + len);
      ctx.lineTo(px, py);
      ctx.stroke();
    }

    // 4. Upward floating golden pollen/mist particles
    const moteCount = Math.max(10, Math.floor(u.w / 10));
    for (let i = 0; i < moteCount; i++) {
      const seed = (i * 0.371 + u.x * 0.013) % 1;
      const speed = 0.24 + (i % 4) * 0.08;
      const progress = ((time * speed + seed) % 1 + 1) % 1;
      const py = u.y + u.h * (1 - progress);
      const px =
        u.x +
        10 +
        (((i * 53 + Math.sin(time * 1.4 + i) * 14) % Math.max(16, u.w - 20)) + Math.max(16, u.w - 20)) %
          Math.max(16, u.w - 20);
      const r = 1.6 + (i % 3) * 1.1;
      const alpha = Math.sin(progress * Math.PI) * 0.78 * inten;
      ctx.fillStyle = i % 3 === 0 ? `rgba(255, 250, 224, ${alpha})` : `rgba(255, 214, 112, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft glowing base rim emerging from the mist
    const baseRim = ctx.createRadialGradient(
      u.x + u.w * 0.5,
      u.y + u.h,
      8,
      u.x + u.w * 0.5,
      u.y + u.h,
      u.w * 0.72
    );
    baseRim.addColorStop(0, `rgba(255, 228, 148, ${0.42 * inten})`);
    baseRim.addColorStop(1, 'rgba(255, 218, 128, 0)');
    ctx.fillStyle = baseRim;
    ctx.fillRect(u.x - 24, u.y + u.h - 46, u.w + 48, 56);

    // Subtle rising arrow cue near lower third so mechanic reads instantly
    const arrowProgress = (time * 0.65) % 1;
    const arrowY = u.y + u.h * 0.76 - arrowProgress * 36;
    const arrowAlpha = Math.sin(arrowProgress * Math.PI) * 0.55 * inten;
    const cx = u.x + u.w * 0.5;
    ctx.strokeStyle = `rgba(255, 248, 214, ${arrowAlpha})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 10, arrowY + 7);
    ctx.lineTo(cx, arrowY);
    ctx.lineTo(cx + 10, arrowY + 7);
    ctx.stroke();

    ctx.restore();
  }

  private drawRelayDoor(ctx: CanvasRenderingContext2D, rd: TxRelayDoor, time: number): void {
    const col = colorHexFor(rd.color);
    const curY = rd.y - rd.openAnim * rd.liftHeight;
    const frameTopY = rd.y - rd.liftHeight - 10;

    ctx.save();

    // 1. Paired stone drum pads
    for (const pad of rd.pads) {
      this.drawRelayPad(ctx, pad, rd.color, time);
    }

    // 2. Temple doorway vertical rail frame
    ctx.fillStyle = 'rgba(42, 48, 44, 0.78)';
    ctx.fillRect(rd.x - 5, frameTopY, rd.w + 10, rd.y + rd.h - frameTopY);
    ctx.fillStyle = 'rgba(20, 24, 22, 0.65)';
    ctx.fillRect(rd.x - 1, frameTopY + 12, rd.w + 2, rd.y + rd.h - frameTopY - 12);

    // 3. Lifting carved stone door slab
    ctx.save();
    if (rd.open) {
      ctx.shadowColor = col.glow;
      ctx.shadowBlur = rd.anyPressed ? 16 : 10 + Math.sin(time * 9) * 3;
    }
    const dg = ctx.createLinearGradient(rd.x, 0, rd.x + rd.w, 0);
    dg.addColorStop(0, '#727870');
    dg.addColorStop(0.5, '#565c54');
    dg.addColorStop(1, '#313832');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.roundRect(rd.x, curY, rd.w, rd.h, 4);
    ctx.fill();

    // Horizontal stone relief lines
    ctx.strokeStyle = 'rgba(22, 28, 24, 0.65)';
    ctx.lineWidth = 2;
    for (let ry = curY + 22; ry < curY + rd.h - 10; ry += 24) {
      ctx.beginPath();
      ctx.moveTo(rd.x + 2, ry);
      ctx.lineTo(rd.x + rd.w - 2, ry);
      ctx.stroke();
    }

    // Glowing vertical energy rune strip inside the door
    ctx.fillStyle = rd.open ? col.main : col.dark;
    ctx.fillRect(rd.x + rd.w * 0.5 - 2.5, curY + 10, 5, rd.h - 20);

    ctx.strokeStyle = rd.open ? '#fff6d6' : col.main + '99';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(rd.x, curY, rd.w, rd.h);
    ctx.restore();

    // 4. Overhead carved lintel cap
    ctx.fillStyle = '#484f48';
    ctx.beginPath();
    ctx.roundRect(rd.x - 10, frameTopY - 6, rd.w + 20, 16, 4);
    ctx.fill();
    ctx.strokeStyle = rd.open ? col.main : 'rgba(244, 224, 178, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 5. Generous 2.0s grace delay countdown bar & text above lintel when released
    if (rd.open && !rd.anyPressed && rd.graceTimer > 0) {
      const pct = Math.max(0, Math.min(1, rd.graceTimer / rd.graceDelay));
      const bw = 46;
      const bx = rd.x + rd.w * 0.5 - bw * 0.5;
      const by = frameTopY - 18;
      ctx.fillStyle = 'rgba(18, 26, 22, 0.85)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 7, 3.5);
      ctx.fill();
      ctx.fillStyle = pct > 0.35 ? '#ffe16e' : '#ff8f5c';
      ctx.beginPath();
      ctx.roundRect(bx + 1, by + 1, Math.max(2, (bw - 2) * pct), 5, 2.5);
      ctx.fill();

      ctx.font = 'bold 11px "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff5cf';
      ctx.strokeStyle = 'rgba(16, 20, 18, 0.85)';
      ctx.lineWidth = 3;
      const lbl = `${rd.graceTimer.toFixed(1)}s`;
      ctx.strokeText(lbl, rd.x + rd.w * 0.5, by - 4);
      ctx.fillText(lbl, rd.x + rd.w * 0.5, by - 4);
    }

    ctx.restore();
  }

  private drawRelayPad(
    ctx: CanvasRenderingContext2D,
    pad: TxRelayPad,
    color: 'amber' | 'jade' | 'gold',
    time: number
  ): void {
    const col = colorHexFor(color);
    const h = 15 - pad.pressAnim * 7;
    ctx.save();
    if (pad.pressed) {
      ctx.shadowColor = col.glow;
      ctx.shadowBlur = 16 + Math.sin(time * 7) * 3;
    }
    // Stone drum base rim
    ctx.fillStyle = '#3b423c';
    ctx.beginPath();
    ctx.roundRect(pad.x - 4, pad.y - 4, pad.w + 8, 6, 3);
    ctx.fill();

    // Drum body
    ctx.fillStyle = pad.pressed ? col.main : '#6e6a5c';
    ctx.beginPath();
    ctx.roundRect(pad.x, pad.y - h, pad.w, h, [6, 6, 2, 2]);
    ctx.fill();

    // Bright glowing drum head strip
    ctx.fillStyle = pad.pressed ? '#ffffff' : col.main;
    ctx.fillRect(pad.x + 5, pad.y - h + 2, pad.w - 10, 3.5);

    ctx.strokeStyle = pad.pressed ? '#fffce8' : 'rgba(255, 244, 210, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: TxPlatform): void {
    ctx.save();
    const r = plat.kind === 'pillar' ? 10 : 8;
    ctx.beginPath();
    ctx.roundRect(plat.x, plat.y, plat.w, plat.h, [r, r, plat.h < 60 ? 6 : 0, plat.h < 60 ? 6 : 0]);
    ctx.save();
    ctx.clip();

    if (plat.kind === 'wood' && this.theme === 'pixel_villa') {
      const wg = ctx.createLinearGradient(0, plat.y, 0, plat.y + plat.h);
      wg.addColorStop(0, '#9e683b');
      wg.addColorStop(0.25, '#6b4225');
      wg.addColorStop(1, '#2b1b12');
      ctx.fillStyle = wg;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      // Horizontal plank lines
      ctx.fillStyle = 'rgba(34, 18, 10, 0.42)';
      for (let py = plat.y + 18; py < plat.y + plat.h; py += 20) {
        ctx.fillRect(plat.x, py, plat.w, 2);
      }
      // Subtle nail dots
      ctx.fillStyle = '#3d2817';
      for (let px = plat.x + 14; px < plat.x + plat.w - 8; px += 44) {
        ctx.fillRect(px, plat.y + 8, 4, 4);
      }
    } else if (this.theme === 'borobudur' && this.assets.groundPattern) {
      ctx.fillStyle = this.assets.groundPattern;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      const shade = ctx.createLinearGradient(0, plat.y, 0, plat.y + 200);
      shade.addColorStop(0, 'rgba(30, 38, 32, 0.08)');
      shade.addColorStop(0.38, 'rgba(18, 28, 24, 0.36)');
      shade.addColorStop(1, 'rgba(8, 16, 14, 0.85)');
      ctx.fillStyle = shade;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
    } else {
      const sg = ctx.createLinearGradient(0, plat.y, 0, plat.y + Math.min(260, plat.h));
      sg.addColorStop(0, '#5a6058');
      sg.addColorStop(0.3, '#3b423c');
      sg.addColorStop(1, '#1d2420');
      ctx.fillStyle = sg;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

      ctx.strokeStyle = 'rgba(16, 22, 18, 0.48)';
      ctx.lineWidth = 2;
      const rowH = 30;
      for (let ry = plat.y + 24; ry < plat.y + plat.h; ry += rowH) {
        ctx.beginPath();
        ctx.moveTo(plat.x, ry);
        ctx.lineTo(plat.x + plat.w, ry);
        ctx.stroke();
        const off = ((Math.round(ry / rowH) + plat.mossSeed) % 2) * 28;
        for (let rx = plat.x + off; rx < plat.x + plat.w; rx += 56) {
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, ry + rowH);
          ctx.stroke();
        }
      }
    }

    // Subtle carved band
    ctx.fillStyle = 'rgba(24, 30, 26, 0.36)';
    ctx.fillRect(plat.x, plat.y + 12, plat.w, 12);
    ctx.restore();

    // Lush mossy overhang cap (warm wood trim on boardwalk)
    if (plat.kind === 'wood') {
      ctx.fillStyle = '#c88d52';
      ctx.beginPath();
      ctx.roundRect(plat.x - 2, plat.y - 2, plat.w + 4, 11, [6, 6, 3, 3]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 236, 182, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(plat.x + 4, plat.y);
      ctx.lineTo(plat.x + plat.w - 4, plat.y);
      ctx.stroke();
    } else {
      const mg = ctx.createLinearGradient(0, plat.y - 4, 0, plat.y + 14);
      mg.addColorStop(0, '#96cf64');
      mg.addColorStop(0.55, '#4b8a48');
      mg.addColorStop(1, '#275034');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.roundRect(plat.x - 2, plat.y - 3, plat.w + 4, 13, [7, 7, 4, 4]);
      ctx.fill();
      for (let mx = plat.x + 12; mx < plat.x + plat.w - 8; mx += 20) {
        const th = 5 + ((mx * 17 + plat.mossSeed) % 11);
        ctx.beginPath();
        ctx.ellipse(mx, plat.y + 8, 6, th * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255, 238, 168, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(plat.x + 6, plat.y + 0.5);
      ctx.lineTo(plat.x + plat.w - 6, plat.y + 0.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawGate(ctx: CanvasRenderingContext2D, g: TxGate, time: number): void {
    const col = colorHexFor(g.color);
    ctx.save();
    if (g.openAnim < 0.08) {
      // Faint dotted ghost silhouette so players see where bridge will materialize
      ctx.strokeStyle = 'rgba(255, 224, 148, 0.34)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(g.x + 2, g.y + 2, g.w - 4, g.h - 4);
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    const alpha = Math.min(1, g.openAnim);
    ctx.globalAlpha = alpha;
    const drawW = g.w * g.openAnim;
    const drawX = g.x + (g.w - drawW) * 0.5;

    ctx.shadowColor = col.glow;
    ctx.shadowBlur = g.open ? 14 + Math.sin(time * 4) * 3 : 0;
    const bg = ctx.createLinearGradient(0, g.y, 0, g.y + g.h);
    bg.addColorStop(0, '#ffe89c');
    bg.addColorStop(0.5, '#d49d46');
    bg.addColorStop(1, '#7a4f1b');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(drawX, g.y, drawW, g.h, 6);
    ctx.fill();

    ctx.strokeStyle = '#fff5cf';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawFragileTile(ctx: CanvasRenderingContext2D, ft: TxFragileTile, time: number): void {
    ctx.save();
    if (ft.state === 'broken') {
      // Respawning dashed outline with progress ring feel
      const pct = 1 - Math.max(0, ft.timer / 3.0);
      ctx.strokeStyle = `rgba(232, 222, 188, ${0.24 + pct * 0.45})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(ft.x + 1, ft.y + 1, ft.w - 2, ft.h - 2);
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(255, 240, 195, ${0.08 + pct * 0.14})`;
      ctx.fillRect(ft.x + 2, ft.y + 2, (ft.w - 4) * pct, ft.h - 4);
      ctx.restore();
      return;
    }

    const jx = ft.state === 'shaking' ? Math.sin(ft.shakePhase) * 3.5 : 0;
    const jy = ft.state === 'shaking' ? Math.cos(ft.shakePhase * 1.3) * 1.6 : 0;
    ctx.translate(jx, jy);

    ctx.fillStyle = ft.state === 'shaking' ? '#c98863' : '#9c8c72';
    ctx.beginPath();
    ctx.roundRect(ft.x, ft.y, ft.w, ft.h, 4);
    ctx.fill();

    // Top highlight
    ctx.fillStyle = ft.state === 'shaking' ? '#ffd9a8' : '#d8ccb2';
    ctx.fillRect(ft.x + 3, ft.y + 2, ft.w - 6, 4);

    // Cracks!
    ctx.strokeStyle = ft.state === 'shaking' ? '#4a1b10' : 'rgba(54, 42, 30, 0.72)';
    ctx.lineWidth = ft.state === 'shaking' ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(ft.x + ft.w * 0.3, ft.y);
    ctx.lineTo(ft.x + ft.w * 0.42, ft.y + ft.h * 0.55);
    ctx.lineTo(ft.x + ft.w * 0.36, ft.y + ft.h);
    ctx.moveTo(ft.x + ft.w * 0.72, ft.y + 2);
    ctx.lineTo(ft.x + ft.w * 0.62, ft.y + ft.h * 0.65);
    ctx.stroke();

    if (ft.state === 'shaking' && Math.floor(time * 18) % 2 === 0) {
      ctx.strokeStyle = '#ffec9e';
      ctx.lineWidth = 2;
      ctx.strokeRect(ft.x, ft.y, ft.w, ft.h);
    }
    ctx.restore();
  }

  private drawSeesaw(ctx: CanvasRenderingContext2D, ss: TxSeesaw): void {
    ctx.save();
    // Stone fulcrum triangle
    ctx.fillStyle = '#4f554d';
    ctx.beginPath();
    ctx.moveTo(ss.pivotX - 24, ss.pivotY + 36);
    ctx.lineTo(ss.pivotX, ss.pivotY);
    ctx.lineTo(ss.pivotX + 24, ss.pivotY + 36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 152, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tilting wooden plank
    ctx.translate(ss.pivotX, ss.pivotY);
    ctx.rotate(ss.angle);
    const pg = ctx.createLinearGradient(0, -ss.thickness * 0.5, 0, ss.thickness * 0.5);
    pg.addColorStop(0, '#e3a85f');
    pg.addColorStop(0.55, '#a8672e');
    pg.addColorStop(1, '#5e3415');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.roundRect(-ss.halfLen, -ss.thickness * 0.5, ss.halfLen * 2, ss.thickness, 6);
    ctx.fill();
    ctx.strokeStyle = '#fff0c4';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // End bounce pads
    ctx.fillStyle = '#ffd96e';
    ctx.fillRect(-ss.halfLen + 8, -ss.thickness * 0.5 - 2, 26, 4);
    ctx.fillRect(ss.halfLen - 34, -ss.thickness * 0.5 - 2, 26, 4);

    // Center brass pin
    ctx.fillStyle = '#ffe18a';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPressurePlate(ctx: CanvasRenderingContext2D, pl: TxPressurePlate, time: number): void {
    const col = colorHexFor(pl.color);
    const h = 11 - pl.pressAnim * 6;
    ctx.save();
    if (pl.pressed) {
      ctx.shadowColor = col.glow;
      ctx.shadowBlur = 14 + Math.sin(time * 6) * 3;
    }
    ctx.fillStyle = col.dark;
    ctx.fillRect(pl.x - 4, pl.y - 3, pl.w + 8, 5);
    ctx.fillStyle = pl.pressed ? col.main : col.main + 'b8';
    ctx.beginPath();
    ctx.roundRect(pl.x, pl.y - h, pl.w, h, [5, 5, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = pl.pressed ? '#ffffff' : 'rgba(255,248,220,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  private drawAirSwitch(ctx: CanvasRenderingContext2D, sw: TxAirSwitch, time: number): void {
    const col = colorHexFor(sw.color);
    ctx.save();
    const pulse = 0.82 + Math.sin(time * 3.5 + sw.x) * 0.18;
    const glowR = sw.r * (sw.activated ? 1.8 : 1.45) + sw.hitFlash * 20;
    const g = ctx.createRadialGradient(sw.x, sw.y, 4, sw.x, sw.y, glowR);
    g.addColorStop(0, sw.activated ? col.glow : 'rgba(255, 240, 190, 0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Outer target ring
    ctx.strokeStyle = sw.activated ? '#ffffff' : col.main;
    ctx.lineWidth = sw.activated ? 3.5 : 2.5;
    if (!sw.activated) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Diamond crystal core
    ctx.translate(sw.x, sw.y);
    ctx.rotate(sw.activated ? time * 1.4 : Math.sin(time * 2) * 0.12);
    ctx.fillStyle = sw.activated ? col.main : 'rgba(60, 70, 66, 0.82)';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = sw.activated ? '#ffffff' : col.main;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawStar(ctx: CanvasRenderingContext2D, st: TxStar, time: number): void {
    if (st.collected && st.collectAnim >= 1) return;
    ctx.save();
    const bob = Math.sin(st.bobPhase) * 6;
    const scale = st.collected ? 1 + st.collectAnim * 0.9 : 1 + Math.sin(time * 4 + st.bobPhase) * 0.08;
    const alpha = st.collected ? 1 - st.collectAnim : 1;
    ctx.globalAlpha = alpha;
    ctx.translate(st.x, st.y + bob);
    ctx.scale(scale, scale);

    ctx.shadowColor = '#ffd85e';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffe169';
    ctx.strokeStyle = '#9c5a10';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? 15 : 7;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawStele(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    const s = world.level.stele;
    const lampsReady = !s.requiresLamps || (world.lampsLit.amber && world.lampsLit.jade);
    const both = world.p1.onGoal && world.p2.onGoal && lampsReady;
    const anyOn = world.p1.onGoal || world.p2.onGoal;
    const pulse = 0.72 + Math.sin(world.time * 3.2) * 0.28;

    ctx.save();
    const auraR = s.radius * (both ? 1.18 : 1.0);
    const glow = ctx.createRadialGradient(s.x, s.y - 54, 12, s.x, s.y - 48, auraR * 1.35);
    glow.addColorStop(
      0,
      both
        ? `rgba(255, 236, 155, ${0.48 * pulse})`
        : anyOn
          ? `rgba(142, 240, 200, ${0.3 * pulse})`
          : `rgba(244, 188, 92, ${0.18 * pulse})`
    );
    glow.addColorStop(1, 'rgba(244, 188, 92, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 50, auraR * 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Pedestal
    ctx.fillStyle = '#3b433d';
    ctx.beginPath();
    ctx.roundRect(s.x - 48, s.y - 18, 96, 18, 4);
    ctx.fill();

    // Carved monolith
    const bg = ctx.createLinearGradient(s.x - 28, s.y - s.h, s.x + 28, s.y);
    bg.addColorStop(0, '#62685e');
    bg.addColorStop(0.6, '#39403a');
    bg.addColorStop(1, '#222a26');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(s.x - 32, s.y - 16);
    ctx.lineTo(s.x - 26, s.y - s.h + 36);
    ctx.lineTo(s.x, s.y - s.h);
    ctx.lineTo(s.x + 26, s.y - s.h + 36);
    ctx.lineTo(s.x + 32, s.y - 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = both ? '#ffdf8c' : lampsReady ? 'rgba(244, 198, 114, 0.56)' : 'rgba(180, 185, 178, 0.35)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Dual-color runes / Level 4 required lamps
    const amberLit = s.requiresLamps ? world.lampsLit.amber : world.p1.onGoal || both;
    const jadeLit = s.requiresLamps ? world.lampsLit.jade : world.p2.onGoal || both;

    ctx.save();
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    // Left Amber lamp
    ctx.strokeStyle = amberLit ? '#ffd26a' : 'rgba(242, 177, 77, 0.32)';
    ctx.shadowColor = '#ffb94d';
    ctx.shadowBlur = amberLit ? 18 : 3;
    ctx.beginPath();
    ctx.arc(s.x - 12, s.y - 72, 9, Math.PI * 0.2, Math.PI * 1.85);
    ctx.stroke();
    if (amberLit && s.requiresLamps) {
      ctx.fillStyle = '#ffd26a';
      ctx.beginPath();
      ctx.arc(s.x - 12, s.y - 72, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Right Jade lamp
    ctx.strokeStyle = jadeLit ? '#72f7d4' : 'rgba(74, 210, 173, 0.32)';
    ctx.shadowColor = '#4ad2ad';
    ctx.shadowBlur = jadeLit ? 18 : 3;
    ctx.beginPath();
    ctx.arc(s.x + 12, s.y - 72, 9, -Math.PI * 0.8, Math.PI * 0.85);
    ctx.stroke();
    if (jadeLit && s.requiresLamps) {
      ctx.fillStyle = '#72f7d4';
      ctx.beginPath();
      ctx.arc(s.x + 12, s.y - 72, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating crown lotus orb
    const bob = Math.sin(world.time * 2.4) * 5;
    ctx.save();
    ctx.shadowColor = both ? '#fff0a8' : '#f4b65b';
    ctx.shadowBlur = both ? 26 : lampsReady ? 14 : 5;
    ctx.fillStyle = both ? '#fff6cf' : lampsReady ? '#ffcf78' : '#96a09a';
    ctx.beginPath();
    ctx.arc(s.x, s.y - s.h - 20 + bob, both ? 10 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ground circle indicator
    ctx.strokeStyle = both
      ? 'rgba(255, 232, 148, 0.9)'
      : lampsReady
        ? 'rgba(244, 194, 102, 0.48)'
        : 'rgba(200, 195, 185, 0.32)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y - 1, 58, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!lampsReady) {
      ctx.font = 'bold 12px "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff1cf';
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.8)';
      ctx.lineWidth = 3;
      const tip = '先弹球点亮双灯!';
      ctx.strokeText(tip, s.x, s.y - s.h - 38);
      ctx.fillText(tip, s.x, s.y - s.h - 38);
    }

    ctx.restore();
  }

  private drawOrbSpawners(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const sp of world.spawners) {
      const col = colorHexFor(sp.color);
      const pulse = 0.55 + Math.sin(world.time * 2.4 + sp.x) * 0.25;
      const g = ctx.createRadialGradient(sp.x, sp.y - 6, 2, sp.x, sp.y - 6, 36);
      g.addColorStop(0, col.glow);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.38 * pulse;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 6, 36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRope(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    const r = world.rope;
    const nodes = r.nodes;
    if (nodes.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const buildPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(nodes[0].x, nodes[0].y);
      for (let i = 1; i < nodes.length - 1; i++) {
        const mx = (nodes[i].x + nodes[i + 1].x) * 0.5;
        const my = (nodes[i].y + nodes[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(nodes[i].x, nodes[i].y, mx, my);
      }
      ctx.lineTo(nodes[nodes.length - 1].x, nodes[nodes.length - 1].y);
    };

    const start = nodes[0];
    const end = nodes[nodes.length - 1];
    const grad = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    if (r.taut) {
      grad.addColorStop(0, '#ffcb62');
      grad.addColorStop(0.5, '#fff7cf');
      grad.addColorStop(1, '#7cf7d2');
    } else {
      grad.addColorStop(0, '#f4b65b');
      grad.addColorStop(0.5, '#d4f5d2');
      grad.addColorStop(1, '#4ad2ad');
    }

    // Outer glow aura
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    buildPath();
    ctx.strokeStyle = r.taut ? 'rgba(255, 224, 128, 0.6)' : 'rgba(196, 232, 168, 0.32)';
    ctx.lineWidth = 10 + r.tension * 11;
    ctx.stroke();
    ctx.restore();

    // Dark soft backing so rope pops over bright sunlit mist too
    buildPath();
    ctx.strokeStyle = 'rgba(24, 30, 22, 0.38)';
    ctx.lineWidth = 7 + r.tension * 2;
    ctx.stroke();

    // Braid
    buildPath();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4.6 + r.tension * 1.8;
    ctx.stroke();

    // Energy core
    buildPath();
    ctx.strokeStyle = r.taut ? '#fffce2' : 'rgba(255, 248, 224, 0.8)';
    ctx.lineWidth = r.taut ? 2.4 : 1.7;
    ctx.stroke();

    if (r.tension > 0.2 || world.p1.anchored || world.p2.anchored) {
      const t = (r.pulsePhase * 0.22) % 1;
      const idx = Math.min(nodes.length - 1, Math.floor(t * (nodes.length - 1)));
      const bead = nodes[idx];
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = '#fff5be';
      ctx.shadowColor = '#ffd46e';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, 4.2 + r.tension * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pt of [start, end]) {
      ctx.fillStyle = pt === start ? '#ffd77d' : '#80f5d5';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawContactShadow(ctx: CanvasRenderingContext2D, world: TongxinWorld, p: TxPlayer): void {
    let bestY: number | null = null;
    for (const plat of world.level.platforms) {
      if (p.x >= plat.x - 6 && p.x <= plat.x + plat.w + 6 && plat.y >= p.y - 4) {
        if (bestY === null || plat.y < bestY) bestY = plat.y;
      }
    }
    for (const g of world.gates) {
      if (g.kind === 'bridge' && g.openAnim > 0.55 && p.x >= g.x - 4 && p.x <= g.x + g.w + 4 && g.y >= p.y - 4) {
        if (bestY === null || g.y < bestY) bestY = g.y;
      }
    }
    for (const ft of world.fragileTiles) {
      if (ft.state !== 'broken' && p.x >= ft.x - 4 && p.x <= ft.x + ft.w + 4 && ft.y >= p.y - 4) {
        if (bestY === null || ft.y < bestY) bestY = ft.y;
      }
    }
    if (bestY === null) return;
    const dist = Math.max(0, bestY - p.y);
    if (dist > 170) return;
    const scale = Math.max(0.26, 1 - dist / 175);
    ctx.save();
    ctx.fillStyle = `rgba(6, 10, 8, ${0.52 * scale})`;
    ctx.beginPath();
    ctx.ellipse(p.x, bestY + 2, 19 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPixelPlayer(
    ctx: CanvasRenderingContext2D,
    p: TxPlayer,
    info: TxSpriteInfo,
    time: number
  ): void {
    const isP1 = p.id === 'p1';
    ctx.save();

    // Anchor glowing rune ring
    if (p.anchorGlow > 0.04) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = p.colorGlow;
      ctx.globalAlpha = p.anchorGlow * 0.92;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 1, 26 + Math.sin(time * 8) * 2.2, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = p.anchorGlow * 0.48;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 1, 35 + Math.sin(time * 5.2) * 1.5, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Subtle fluttering scarf behind pixel sprite for motion juice
    if (p.scarf.length >= 2) {
      ctx.save();
      ctx.strokeStyle = isP1 ? 'rgba(245, 184, 79, 0.72)' : 'rgba(74, 217, 179, 0.72)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p.scarf[0].x, p.scarf[0].y);
      for (let i = 1; i < p.scarf.length; i++) ctx.lineTo(p.scarf[i].x, p.scarf[i].y);
      ctx.stroke();
      ctx.restore();
    }

    // Draw crisp real VILLIA pixel character sprite!
    ctx.translate(p.x, p.y);
    const crouchY = p.anchored ? 6 : 0;
    const squashX = p.anchored ? p.squashX * 1.12 : p.squashX;
    const squashY = p.anchored ? p.squashY * 0.88 : p.squashY;
    ctx.translate(0, crouchY);
    ctx.scale(squashX, squashY);
    ctx.rotate(p.lean);

    // Subtle contrast halo behind sprite so it stands out sharply over Borobudur background!
    ctx.save();
    const haloR = this.theme === 'borobudur' ? 36 : 26;
    const halo = ctx.createRadialGradient(0, -28, 6, 0, -28, haloR);
    halo.addColorStop(
      0,
      isP1 ? 'rgba(255, 224, 152, 0.42)' : 'rgba(136, 250, 218, 0.42)'
    );
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -28, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const sheet = this.getSpriteSheet(info.character, info.costume, info.parts);
    const drawW = 64;
    const drawH = 80;
    if (sheet) {
      const moving = p.grounded && Math.abs(p.vx) > 20 && !p.anchored;
      const row = p.onGoal || p.anchored ? 0 : p.facing === 1 ? 2 : 6;
      const col = moving ? Math.floor(p.runPhase * 0.75) % 4 : 0;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      // Soft dark drop-shadow contour directly behind pixel sprite for Borobudur separation
      ctx.shadowColor = this.theme === 'borobudur' ? 'rgba(12, 16, 14, 0.85)' : 'rgba(12, 18, 16, 0.42)';
      ctx.shadowBlur = this.theme === 'borobudur' ? 8 : 4;
      ctx.shadowOffsetY = 2;
      ctx.drawImage(sheet, col * 64, row * 80, 64, 80, -drawW * 0.5, -drawH + 9, drawW, drawH);
      ctx.restore();
    } else {
      // Fallback pixel capsule
      ctx.fillStyle = p.colorPrimary;
      ctx.fillRect(-14, -48, 28, 48);
    }

    // Rescue shimmer
    if (p.rescueFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255, 244, 182, ${p.rescueFlash * 0.6})`;
      ctx.beginPath();
      ctx.arc(0, -28, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Kite hover aura when floating inside morning mist updraft while partner anchors!
    if (p.isKiting) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = 'rgba(255, 232, 146, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -2, 24 + Math.sin(time * 9) * 3, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Small crisp player badge above head
    ctx.save();
    ctx.font = 'bold 11px "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const badgeY = p.y - 68 + (p.anchored ? 6 : 0);
    const metrics = ctx.measureText(info.label);
    const bw = metrics.width + 12;
    ctx.fillStyle = isP1 ? 'rgba(42, 26, 12, 0.82)' : 'rgba(12, 38, 32, 0.82)';
    ctx.beginPath();
    ctx.roundRect(p.x - bw * 0.5, badgeY - 12, bw, 17, 8);
    ctx.fill();
    ctx.strokeStyle = isP1 ? '#ffd06e' : '#72f7d4';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = isP1 ? '#ffe8b0' : '#c4fff0';
    ctx.fillText(info.label, p.x, badgeY + 1);

    // Emote reaction bubble
    if (p.emoteTimer > 0 && p.emote) {
      const floatUp = (1.25 - Math.min(1.25, p.emoteTimer)) * 10;
      const ey = badgeY - 26 - floatUp;
      ctx.fillStyle = 'rgba(255, 252, 244, 0.94)';
      ctx.beginPath();
      ctx.arc(p.x, ey, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isP1 ? '#e2983b' : '#35b794';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(p.emote, p.x, ey + 5);
    }
    ctx.restore();
  }

  private drawOrb(ctx: CanvasRenderingContext2D, orb: TxOrb, time: number): void {
    const col = colorHexFor(orb.color);
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.rotate(orb.rotation);

    const glowR = orb.r * (1.7 + orb.glow * 0.7);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
    g.addColorStop(0, col.glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    if (orb.kind === 'stone') {
      ctx.fillStyle = '#736c60';
      ctx.beginPath();
      ctx.arc(0, 0, orb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col.main;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = col.main;
      ctx.beginPath();
      ctx.arc(-orb.r * 0.25, -orb.r * 0.25, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = col.main;
      ctx.shadowColor = col.glow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, orb.r * (0.95 + Math.sin(time * 9) * 0.08), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-3, -3, orb.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDiegeticHints(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    const drawHint = (p: TxPlayer, text: string) => {
      ctx.save();
      ctx.font = 'bold 12px "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(28, 22, 16, 0.85)';
      ctx.beginPath();
      ctx.roundRect(p.x - 42, p.y - 96, 84, 22, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe59c';
      ctx.fillText(text, p.x, p.y - 81);
      ctx.restore();
    };
    if (world.p1DangleHint) drawHint(world.p1, '按住锚定拉起!');
    if (world.p2DangleHint) drawHint(world.p2, '拉住队友!');
    if (world.p1.isKiting) drawHint(world.p1, '🪁 放风筝悬停中!');
    if (world.p2.isKiting) drawHint(world.p2, '🪁 放风筝悬停中!');
  }

  private drawFireflies(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of world.fireflies) {
      const alpha = 0.38 + Math.sin(world.time * 2.2 + f.phase) * 0.32;
      ctx.fillStyle = f.hue === 'jade' ? `rgba(128, 250, 214, ${alpha})` : `rgba(255, 226, 138, ${alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, world: TongxinWorld): void {
    for (const pt of world.particles) {
      const ratio = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      if (pt.additive) ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = pt.alpha * ratio;
      ctx.fillStyle = pt.color;
      if (pt.square) {
        ctx.fillRect(pt.x - pt.r * 0.5, pt.y - pt.r * 0.5, pt.r, pt.r);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (0.6 + ratio * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawMistBand(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mistY: number,
    time: number,
    baseAlpha: number,
    density: number
  ): void {
    ctx.save();
    const grad = ctx.createLinearGradient(0, mistY - 12, 0, h);
    grad.addColorStop(0, 'rgba(232, 236, 216, 0)');
    grad.addColorStop(0.32, `rgba(222, 228, 206, ${baseAlpha * 0.65 * density})`);
    grad.addColorStop(1, `rgba(26, 42, 36, ${Math.min(0.86, baseAlpha * 1.35)})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-20, h + 10);
    for (let x = -20; x <= w + 40; x += 48) {
      const wy = mistY + Math.sin(x * 0.01 + time * 0.7) * 9 + Math.cos(x * 0.005 - time * 0.4) * 5;
      ctx.lineTo(x, wy);
    }
    ctx.lineTo(w + 40, h + 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
