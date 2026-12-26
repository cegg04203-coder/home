import { PARTY_TEXT } from '../i18n';
import { isChristmasActive } from '../systems/calendar';
import type {
  CharacterId,
  CostumeId,
  EmoteId,
  OutfitParts,
  PlayerState,
  WorldSyncState,
} from '../types';

export type PartnerMood = 'idle' | 'thinking' | 'happy' | 'smirk' | 'shock';

export interface TabletopBackdropHooks {
  getLocalPlayer: () => PlayerState;
  getRemotePlayer: () => PlayerState | null;
  getWorld: () => WorldSyncState;
  getPreviewSpriteCanvas: (character: CharacterId, costume: CostumeId, parts?: OutfitParts) => HTMLCanvasElement;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'heart' | 'sparkle' | 'boom' | 'smoke';
  color?: string;
}

const EMOTE_ICON: Record<EmoteId, string> = {
  heart: '❤️',
  happy: '😊',
  coffee: '☕',
  sleepy: '💤',
  music: '🎵',
};

/**
 * Reusable 1st-person face-to-face card table backdrop (window with live day/night/weather,
 * opposite seated partner pixel sprite, mood reaction bubble, live emotes & particles).
 * Shared by Memory Cards Tabletop and Bomb Grid 3x3!
 */
export class TabletopBackdropCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hooks: TabletopBackdropHooks;

  private running = false;
  private rafId: number | null = null;
  private lastMs = 0;

  private weatherParticles: Array<{ x: number; y: number; v: number; s: number }> = [];
  private fxList: FloatingParticle[] = [];

  private baseMood: PartnerMood = 'idle';
  private baseBubble = '';
  private transientMood: PartnerMood | null = null;
  private transientBubble = '';
  private transientUntil = 0;
  private bouncePhase = 0;

  constructor(canvas: HTMLCanvasElement, hooks: TabletopBackdropHooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.hooks = hooks;

    for (let i = 0; i < 34; i++) {
      this.weatherParticles.push({
        x: Math.random(),
        y: Math.random(),
        v: 0.25 + Math.random() * 0.45,
        s: 2 + Math.random() * 2.5,
      });
    }
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.fxList = [];
    this.resize();
    this.lastMs = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setBaseStatus(mood: PartnerMood, bubbleText: string): void {
    this.baseMood = mood;
    this.baseBubble = bubbleText;
  }

  public triggerReaction(mood: PartnerMood, bubbleText: string, durationMs = 2200): void {
    this.transientMood = mood;
    this.transientBubble = bubbleText;
    this.transientUntil = Date.now() + durationMs;
    this.bouncePhase = 1;
    const w = this.canvas.clientWidth || 420;
    const h = this.canvas.clientHeight || 160;
    if (mood === 'happy' || mood === 'smirk') {
      this.spawnBurst(w * 0.5, h * 0.58, 'sparkle', 9);
    } else if (mood === 'shock') {
      this.spawnBurst(w * 0.5, h * 0.62, 'boom', 12);
    }
  }

  public spawnBurst(x: number, y: number, kind: 'heart' | 'sparkle' | 'boom' | 'smoke', count: number): void {
    const boomColors = ['#ff6b4a', '#ffb84d', '#ffe066', '#d64545'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const spd = kind === 'boom' ? 45 + Math.random() * 85 : 28 + Math.random() * 52;
      this.fxList.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 16,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45,
        kind,
        color: kind === 'boom' ? boomColors[i % boomColors.length] : undefined,
      });
    }
  }

  public spawnEmoteHeart(): void {
    const w = this.canvas.clientWidth || 420;
    const h = this.canvas.clientHeight || 160;
    this.spawnBurst(w * 0.5, h * 0.75, 'heart', 6);
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(280, Math.floor(parent.clientWidth));
    const h = Math.max(110, Math.floor(parent.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private loop(nowMs: number): void {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    this.bouncePhase = Math.max(0, this.bouncePhase - dt * 2.8);

    this.resize();
    const w = this.canvas.clientWidth || 420;
    const h = this.canvas.clientHeight || 160;
    this.render(w, h, dt, nowMs / 1000);

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private render(w: number, h: number, dt: number, tSec: number): void {
    const ctx = this.ctx;
    const local = this.hooks.getLocalPlayer();
    const remote = this.hooks.getRemotePlayer();
    const world = this.hooks.getWorld();
    const xmas = isChristmasActive(world.christmasMode);

    ctx.clearRect(0, 0, w, h);

    const horizonY = Math.round(h * 0.88);

    // 1. Cozy Warm-Wood Wall Backdrop
    const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    if (world.timeOfDay === 'night') {
      wallGrad.addColorStop(0, '#322015');
      wallGrad.addColorStop(1, '#543520');
    } else if (world.timeOfDay === 'dusk') {
      wallGrad.addColorStop(0, '#72442d');
      wallGrad.addColorStop(1, '#a46540');
    } else {
      wallGrad.addColorStop(0, '#d7b98f');
      wallGrad.addColorStop(1, '#ebd0a8');
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, horizonY);

    // Wainscoting wooden panel
    const wainH = Math.round(h * 0.24);
    ctx.fillStyle = world.timeOfDay === 'night' ? '#3f2617' : '#966339';
    ctx.fillRect(0, horizonY - wainH, w, wainH);
    ctx.fillStyle = '#5a361e';
    ctx.fillRect(0, horizonY - wainH - 3, w, 3);

    // 2. Live Panoramic Window Behind Opposite Seat
    const winW = Math.min(w * 0.72, 520);
    const winH = Math.max(66, Math.round(horizonY * 0.78));
    const winX = Math.round((w - winW) * 0.5);
    const winY = Math.max(8, Math.round((horizonY - winH) * 0.42));
    this.drawWindow(ctx, winX, winY, winW, winH, world, xmas, dt, tSec);

    // Warm overhead pendant lamp & radial glow
    const cx = Math.round(w * 0.5);
    ctx.strokeStyle = '#3a241b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, 12);
    ctx.stroke();
    ctx.fillStyle = '#c99346';
    ctx.beginPath();
    ctx.ellipse(cx, 14, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const glow = ctx.createRadialGradient(cx, 20, 8, cx, horizonY, w * 0.46);
    glow.addColorStop(0, world.timeOfDay === 'night' ? 'rgba(255, 210, 128, 0.34)' : 'rgba(255, 236, 184, 0.22)');
    glow.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 3. Opposite Mahogany Chair Backrest
    const chairScale = Math.min(1, h / 165);
    const chairW = Math.round(126 * chairScale);
    const chairH = Math.round(98 * chairScale);
    const chairTopY = horizonY - chairH + 4;
    ctx.fillStyle = '#472a19';
    ctx.fillRect(cx - Math.round(chairW * 0.5), chairTopY, chairW, chairH);
    ctx.fillStyle = '#7c4c2b';
    ctx.fillRect(cx - Math.round(chairW * 0.46), chairTopY + 5, Math.round(chairW * 0.92), chairH - 6);
    ctx.fillStyle = '#99623b';
    const slatW = Math.round(chairW * 0.78);
    ctx.fillRect(cx - Math.round(slatW * 0.5), chairTopY + Math.round(chairH * 0.16), slatW, 9);
    ctx.fillRect(cx - Math.round(slatW * 0.5), chairTopY + Math.round(chairH * 0.44), slatW, 9);

    // 4. Opposite Partner Pixel Character (online real costume OR cute default solo practice partner)
    const now = Date.now();
    const activeMood: PartnerMood =
      this.transientMood && now < this.transientUntil ? this.transientMood : this.baseMood;
    const activeBubble: string =
      this.transientBubble && now < this.transientUntil ? this.transientBubble : this.baseBubble;

    const partnerChar: CharacterId = remote ? remote.outfit : local.outfit === 'milo' ? 'lin' : 'milo';
    const partnerCostume: CostumeId = remote ? remote.costume : 'knit_cardigan';
    const partnerParts = remote ? remote.outfitParts : undefined;
    const partnerName = remote
      ? remote.name
      : `${PARTY_TEXT.memPracticePartner()} · ${partnerChar === 'lin' ? 'Lin' : 'Milo'}`;

    const sheet = this.hooks.getPreviewSpriteCanvas(partnerChar, partnerCostume, partnerParts);
    const spriteScale = Math.min(1, h / 168);
    const drawW = Math.round(156 * spriteScale);
    const drawH = Math.round(195 * spriteScale);

    const idleBob = Math.sin(tSec * 2.4) * 2;
    const reactionBounce =
      activeMood === 'happy' || activeMood === 'smirk'
        ? -Math.abs(Math.sin(tSec * 8)) * 5 * Math.max(0.35, this.bouncePhase)
        : activeMood === 'shock'
          ? Math.sin(tSec * 28) * 3.5 * this.bouncePhase
          : 0;
    const shockX = activeMood === 'shock' ? Math.sin(tSec * 36) * 4 * this.bouncePhase : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - drawW, 0, drawW * 2, horizonY + 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      sheet,
      0,
      0,
      64,
      80,
      Math.round(cx - drawW * 0.5 + shockX),
      Math.round(horizonY - drawH * 0.72 + idleBob + reactionBounce),
      drawW,
      drawH
    );
    ctx.restore();

    // Small expression badge on partner's cheek/head when reacting
    if (activeMood === 'happy') {
      ctx.font = `${Math.round(20 * spriteScale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('😄', cx - Math.round(44 * spriteScale), horizonY - Math.round(92 * spriteScale) + reactionBounce);
    } else if (activeMood === 'smirk') {
      ctx.font = `${Math.round(20 * spriteScale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('😏', cx - Math.round(44 * spriteScale), horizonY - Math.round(92 * spriteScale) + reactionBounce);
    } else if (activeMood === 'shock') {
      ctx.font = `${Math.round(22 * spriteScale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('😱', cx - Math.round(44 * spriteScale), horizonY - Math.round(94 * spriteScale));
    }

    // Nameplate Pill (cleanly positioned top-left of partner or top center)
    ctx.save();
    ctx.font = '700 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const labelText = remote ? `💚 ${partnerName}` : `🧸 ${partnerName}`;
    const pillW = Math.min(w - 24, Math.max(94, ctx.measureText(labelText).width + 22));
    const pillY = Math.max(6, horizonY - Math.round(138 * spriteScale));
    ctx.fillStyle = 'rgba(42, 24, 14, 0.8)';
    this.roundRect(ctx, cx - pillW * 0.5, pillY, pillW, 21, 999);
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 188, 108, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffe9bd';
    ctx.textAlign = 'center';
    ctx.fillText(labelText, cx, pillY + 14.5);
    ctx.restore();

    // Live Remote Emote floating beside partner
    if (remote && remote.emote && now < remote.emoteUntil) {
      ctx.font = '26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        EMOTE_ICON[remote.emote],
        cx - Math.round(74 * spriteScale),
        horizonY - Math.round(58 * spriteScale) + Math.sin(tSec * 5) * 4
      );
    }

    // Partner Status / Reaction Bubble (right side of partner)
    const bubbleToShow =
      activeBubble ||
      (remote && remote.bubbleText && now < remote.bubbleUntil ? remote.bubbleText : '');
    if (bubbleToShow) {
      const bx = Math.min(w - 14, cx + Math.round(52 * spriteScale));
      const by = Math.max(26, horizonY - Math.round(88 * spriteScale) + Math.sin(tSec * 3.2) * 2);
      this.drawStatusBubble(ctx, bx, by, w, bubbleToShow, activeMood);
    }

    // 5. Warm-Wood Table Rim Transition into the Velvet Mat Below
    const rimGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    rimGrad.addColorStop(0, '#a66b3a');
    rimGrad.addColorStop(0.5, '#7c4c27');
    rimGrad.addColorStop(1, '#4f2f18');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);
    ctx.fillStyle = '#d9a76e';
    ctx.fillRect(0, horizonY, w, 3);
    ctx.fillStyle = '#3b2112';
    ctx.fillRect(0, horizonY - 2, w, 2);

    // 6. Floating FX
    this.updateAndDrawFx(ctx, dt);
  }

  private drawWindow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    world: WorldSyncState,
    xmas: boolean,
    dt: number,
    tSec: number
  ): void {
    ctx.save();
    ctx.fillStyle = '#472a19';
    ctx.fillRect(x - 8, y - 8, w + 16, h + 16);
    ctx.fillStyle = '#8b5a34';
    ctx.fillRect(x - 5, y - 5, w + 10, h + 10);

    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(0, y, 0, y + h);
    if (world.timeOfDay === 'day') {
      skyGrad.addColorStop(0, '#78b7e8');
      skyGrad.addColorStop(0.65, '#c2e3f6');
      skyGrad.addColorStop(1, '#f4e7c8');
    } else if (world.timeOfDay === 'dusk') {
      skyGrad.addColorStop(0, '#43386b');
      skyGrad.addColorStop(0.55, '#c96f63');
      skyGrad.addColorStop(1, '#f5b873');
    } else {
      skyGrad.addColorStop(0, '#0f162e');
      skyGrad.addColorStop(0.65, '#1e2c52');
      skyGrad.addColorStop(1, '#313d63');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(x, y, w, h);

    if (world.timeOfDay === 'night') {
      for (let i = 0; i < 18; i++) {
        const sx = x + ((i * 73) % Math.max(10, Math.floor(w)));
        const sy = y + ((i * 41) % Math.max(10, Math.floor(h * 0.65)));
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(tSec * 2 + i));
        ctx.fillStyle = `rgba(255, 248, 212, ${tw})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.fillStyle = '#fff2be';
      ctx.beginPath();
      ctx.arc(x + w * 0.84, y + h * 0.28, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#182445';
      ctx.beginPath();
      ctx.arc(x + w * 0.84 + 4, y + h * 0.28 - 3, 9.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = world.timeOfDay === 'dusk' ? 'rgba(255, 206, 178, 0.55)' : 'rgba(255, 255, 255, 0.72)';
      const drift = (tSec * 11) % (w + 100);
      ctx.beginPath();
      ctx.ellipse(x + drift - 50, y + h * 0.3, 30, 9, 0, 0, Math.PI * 2);
      ctx.ellipse(x + ((drift + 190) % (w + 100)) - 50, y + h * 0.22, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant pine silhouettes
    ctx.fillStyle = world.timeOfDay === 'night' ? '#132126' : world.timeOfDay === 'dusk' ? '#3a343b' : '#4d7a57';
    for (let i = 0; i < 8; i++) {
      const tx = x + (i / 7) * w;
      const th = 22 + (i % 3) * 10;
      ctx.beginPath();
      ctx.moveTo(tx, y + h - th);
      ctx.lineTo(tx - 20, y + h + 4);
      ctx.lineTo(tx + 20, y + h + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Live rain / snow
    if (world.weather === 'rain' || world.weather === 'snow') {
      for (const p of this.weatherParticles) {
        p.y += dt * p.v * (world.weather === 'rain' ? 2.6 : 0.45);
        p.x += dt * (world.weather === 'rain' ? -0.18 : Math.sin(tSec * 2 + p.s) * 0.06);
        if (p.y > 1) {
          p.y = 0;
          p.x = Math.random();
        }
        if (p.x < 0) p.x = 1;
        if (p.x > 1) p.x = 0;
        const px = x + p.x * w;
        const py = y + p.y * h;
        if (world.weather === 'rain') {
          ctx.strokeStyle = 'rgba(205, 232, 255, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 3, py + 10);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(px, py, p.s * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Mullions
    ctx.fillStyle = '#6d4425';
    ctx.fillRect(x + Math.round(w * 0.5) - 2.5, y, 5, h);
    ctx.fillRect(x, y + Math.round(h * 0.55) - 2.5, w, 5);

    if (xmas) {
      const colors = ['#ff6b6b', '#ffe074', '#72d58b', '#7ec8ff'];
      for (let i = 0; i < 10; i++) {
        const lx = x + 14 + (i / 9) * (w - 28);
        const ly = y + 8 + Math.sin(i * 1.1) * 4;
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(tSec * 4 + i);
        ctx.beginPath();
        ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawStatusBubble(
    ctx: CanvasRenderingContext2D,
    leftX: number,
    cy: number,
    canvasW: number,
    text: string,
    mood: PartnerMood
  ): void {
    ctx.save();
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    const clipped = text.length > 18 ? `${text.slice(0, 17)}…` : text;
    const textW = ctx.measureText(clipped).width;
    const bw = Math.min(Math.max(82, textW + 22), Math.max(96, canvasW - leftX - 10));
    const bh = 28;
    const bx = Math.min(leftX, canvasW - bw - 8);
    const by = cy - bh * 0.5;

    const bg =
      mood === 'shock'
        ? '#fff0ec'
        : mood === 'happy' || mood === 'smirk'
          ? '#fff9e4'
          : 'rgba(255, 250, 240, 0.96)';
    const border =
      mood === 'shock'
        ? '#d94c3d'
        : mood === 'happy' || mood === 'smirk'
          ? '#d69c36'
          : '#8a5a34';

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    this.roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    // Small tail pointing left toward partner
    ctx.beginPath();
    ctx.moveTo(bx + 2, cy - 4);
    ctx.lineTo(bx - 7, cy + 2);
    ctx.lineTo(bx + 2, cy + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#382318';
    ctx.textAlign = 'center';
    ctx.fillText(clipped, bx + bw * 0.5, cy + 4.5, bw - 14);
    ctx.restore();
  }

  private updateAndDrawFx(ctx: CanvasRenderingContext2D, dt: number): void {
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const f = this.fxList[i];
      f.life += dt;
      if (f.life >= f.maxLife) {
        this.fxList.splice(i, 1);
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.kind === 'boom') f.vy += 120 * dt;
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (f.kind === 'heart') {
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('❤️', f.x, f.y);
      } else if (f.kind === 'sparkle') {
        ctx.fillStyle = '#ffe685';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.kind === 'boom') {
        ctx.fillStyle = f.color || '#ff7b4a';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 4.5 * (1 - f.life / f.maxLife) + 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(210, 210, 210, 0.7)';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 6 + f.life * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
