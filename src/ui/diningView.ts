import {
  formatFloorCode,
  type CharacterId,
  type CostumeId,
  type EmoteId,
  type PlayerState,
  type TableItem,
  type WorldSyncState,
} from '../types';
import { getFoodDef } from '../data/foodCatalog';
import { drawPixelFood } from '../engine/foodRenderer';
import { isChristmasActive } from '../systems/calendar';

export interface DiningViewCallbacks {
  getLocalPlayer: () => PlayerState;
  getRemotePlayer: () => PlayerState | null;
  getWorld: () => WorldSyncState;
  getPreviewSpriteCanvas: (character: CharacterId, costume: CostumeId) => HTMLCanvasElement;
  getCatSpriteImage: () => HTMLImageElement | null;
  onTakeBite: (preferredSlot?: number) => { ate: boolean; reactionText?: string; slotIndex?: number };
  onClearEmptyPlates: () => void;
  onPetCat: () => void;
  onGenerateDiningTopic: () => Promise<{ text: string; fromAi: boolean }>;
  onSendChat: (text: string) => void;
  onEmote: (emote: EmoteId) => void;
  onClose: () => void;
}

interface FloatingFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'heart' | 'sparkle' | 'text';
  text?: string;
}

interface HitZone {
  kind: 'dish' | 'cat';
  slotIndex?: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

const EMOTE_ICON: Record<EmoteId, string> = {
  heart: '❤️',
  happy: '😊',
  coffee: '☕',
  sleepy: '💤',
  music: '🎵',
};

export class DiningFirstPersonView {
  private overlay: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private titleEl: HTMLDivElement;
  private eatBtn: HTMLButtonElement;
  private clearBtn: HTMLButtonElement;
  private topicBtn: HTMLButtonElement;
  private topicBannerEl: HTMLDivElement;
  private chatInput: HTMLInputElement;
  private cb: DiningViewCallbacks;
  private topicBusy = false;

  private isOpen = false;
  private rafId: number | null = null;
  private lastMs = 0;
  private fxList: FloatingFx[] = [];
  private hitZones: HitZone[] = [];
  private weatherParticles: Array<{ x: number; y: number; v: number; s: number }> = [];
  private hoverSlot: number | null = null;
  private hoverCat = false;
  private bitePulse = 0;

  constructor(cb: DiningViewCallbacks) {
    this.cb = cb;

    for (let i = 0; i < 42; i++) {
      this.weatherParticles.push({
        x: Math.random(),
        y: Math.random(),
        v: 0.25 + Math.random() * 0.45,
        s: 2 + Math.random() * 3,
      });
    }

    this.overlay = document.createElement('div');
    this.overlay.id = 'dining-fp-overlay';
    this.overlay.className = 'dining-fp-overlay hidden';
    this.overlay.innerHTML = `
      <div class="dining-fp-top">
        <div class="dining-fp-title" id="dining-fp-title">🍽️ 面对面餐桌视角</div>
        <div class="dining-fp-top-actions">
          <button type="button" class="btn-warm dining-fp-btn" id="dining-fp-topic">💬 今日餐桌话题</button>
          <button type="button" class="btn-warm dining-fp-btn" id="dining-fp-eat">🍽️ 品尝一口</button>
          <button type="button" class="btn-secondary dining-fp-btn hidden" id="dining-fp-clear">🧹 收拾空盘</button>
          <button type="button" class="btn-primary dining-fp-btn" id="dining-fp-exit">↩ 切回 2.5D 别墅</button>
        </div>
      </div>

      <div class="dining-fp-stage">
        <canvas id="dining-fp-canvas"></canvas>
        <div class="dining-topic-ribbon hidden" id="dining-topic-ribbon"></div>
      </div>

      <div class="dining-fp-bottom">
        <div class="dining-fp-emotes">
          <button type="button" class="emote-btn" data-fp-emote="heart" title="爱心">❤️</button>
          <button type="button" class="emote-btn" data-fp-emote="happy" title="开心">😊</button>
          <button type="button" class="emote-btn" data-fp-emote="coffee" title="干杯">☕</button>
          <button type="button" class="emote-btn" data-fp-emote="sleepy" title="犯困">💤</button>
          <button type="button" class="emote-btn" data-fp-emote="music" title="哼歌">🎵</button>
        </div>
        <form class="dining-fp-chat-form" id="dining-fp-chat-form">
          <input type="text" id="dining-fp-chat-input" maxlength="80" autocomplete="off" placeholder="边吃饭边和对面聊聊天..." />
          <button type="submit" class="btn-primary" style="padding:7px 14px;">发送</button>
        </form>
      </div>
    `;

    this.canvas = this.overlay.querySelector<HTMLCanvasElement>('#dining-fp-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.titleEl = this.overlay.querySelector<HTMLDivElement>('#dining-fp-title')!;
    this.eatBtn = this.overlay.querySelector<HTMLButtonElement>('#dining-fp-eat')!;
    this.clearBtn = this.overlay.querySelector<HTMLButtonElement>('#dining-fp-clear')!;
    this.topicBtn = this.overlay.querySelector<HTMLButtonElement>('#dining-fp-topic')!;
    this.topicBannerEl = this.overlay.querySelector<HTMLDivElement>('#dining-topic-ribbon')!;
    this.chatInput = this.overlay.querySelector<HTMLInputElement>('#dining-fp-chat-input')!;

    this.overlay.querySelector('#dining-fp-exit')!.addEventListener('click', () => this.close());
    this.eatBtn.addEventListener('click', () => this.performBite());
    this.clearBtn.addEventListener('click', () => {
      this.cb.onClearEmptyPlates();
      this.syncTopControls();
    });
    this.topicBtn.addEventListener('click', async () => {
      if (this.topicBusy) return;
      this.topicBusy = true;
      this.topicBtn.disabled = true;
      this.topicBtn.textContent = '✨ 思考话题中...';
      try {
        const res = await this.cb.onGenerateDiningTopic();
        this.topicBannerEl.textContent = `💬 今日餐桌话题：${res.text}`;
        this.topicBannerEl.classList.remove('hidden');
        this.spawnBurst(this.canvas.clientWidth * 0.5, this.canvas.clientHeight * 0.25, 'sparkle', 8);
      } finally {
        this.topicBusy = false;
        this.topicBtn.disabled = false;
        this.topicBtn.textContent = '💬 今日餐桌话题';
      }
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-fp-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const em = btn.dataset.fpEmote as EmoteId;
        this.cb.onEmote(em);
        this.spawnBurst(this.canvas.clientWidth * 0.5, this.canvas.clientHeight * 0.72, 'heart', 5);
      });
    });

    this.overlay.querySelector('#dining-fp-chat-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInput.value.trim();
      if (!text) return;
      this.chatInput.value = '';
      this.cb.onSendChat(text);
      if (!document.body.classList.contains('mobile-mode')) {
        this.chatInput.blur();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.hoverSlot = null;
      this.hoverCat = false;
      for (const hz of this.hitZones) {
        const nx = (x - hz.cx) / hz.rx;
        const ny = (y - hz.cy) / hz.ry;
        if (nx * nx + ny * ny <= 1) {
          if (hz.kind === 'dish' && hz.slotIndex !== undefined) {
            this.hoverSlot = hz.slotIndex;
          } else if (hz.kind === 'cat') {
            this.hoverCat = true;
          }
          break;
        }
      }
      this.canvas.style.cursor = this.hoverSlot !== null || this.hoverCat ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (const hz of this.hitZones) {
        const nx = (x - hz.cx) / hz.rx;
        const ny = (y - hz.cy) / hz.ry;
        if (nx * nx + ny * ny <= 1) {
          if (hz.kind === 'dish' && hz.slotIndex !== undefined) {
            this.performBite(hz.slotIndex, hz.cx, hz.cy - 18);
            return;
          }
          if (hz.kind === 'cat') {
            this.cb.onPetCat();
            this.spawnBurst(hz.cx, hz.cy - 24, 'heart', 7);
            this.fxList.push({
              x: hz.cx,
              y: hz.cy - 54,
              vx: 0,
              vy: -24,
              life: 0,
              maxLife: 1.7,
              kind: 'text',
              text: '呼噜呼噜～ 橘猫蹭了蹭你的手 🧡',
            });
            return;
          }
        }
      }
    });

    document.body.appendChild(this.overlay);
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.fxList = [];
    this.syncTopControls();
    this.resizeCanvas();
    this.lastMs = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  public close(): void {
    if (!this.isOpen) return;
    this.chatInput.blur();
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cb.onClose();
  }

  public syncTopControls(): void {
    if (!this.isOpen) return;
    const local = this.cb.getLocalPlayer();
    const remote = this.cb.getRemotePlayer();
    const world = this.cb.getWorld();

    const partnerAcross = this.isPartnerSeatedAcross(local, remote);
    if (partnerAcross && remote) {
      this.titleEl.textContent = `🍽️ 面对面餐桌视角 · 正与「${remote.name}」相对而坐`;
    } else {
      this.titleEl.textContent = '🍽️ 面对面餐桌视角 · 暖灯餐桌与小橘猫陪伴';
    }

    const hasEatable = world.tableItems.some((t) => (t.bitesLeft ?? 3) > 0);
    const hasEmpty = world.tableItems.some((t) => (t.bitesLeft ?? 3) === 0);
    this.eatBtn.disabled = !hasEatable;
    this.eatBtn.textContent = hasEatable ? '🍽️ 品尝一口' : '🍽️ 餐桌已光盘';
    this.clearBtn.classList.toggle('hidden', !hasEmpty);
  }

  private performBite(preferredSlot?: number, fxX?: number, fxY?: number): void {
    const res = this.cb.onTakeBite(preferredSlot);
    this.syncTopControls();
    if (!res.ate) return;

    this.bitePulse = 1;
    const bx = fxX ?? this.canvas.clientWidth * 0.5;
    const by = fxY ?? this.canvas.clientHeight * 0.74;
    this.spawnBurst(bx, by, 'heart', 6);
    this.spawnBurst(bx, by, 'sparkle', 6);
    if (res.reactionText) {
      this.fxList.push({
        x: Math.max(140, Math.min(this.canvas.clientWidth - 140, bx)),
        y: Math.max(96, by - 36),
        vx: 0,
        vy: -28,
        life: 0,
        maxLife: 2.1,
        kind: 'text',
        text: res.reactionText,
      });
    }
  }

  private spawnBurst(x: number, y: number, kind: 'heart' | 'sparkle', count: number): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 34 + Math.random() * 58;
      this.fxList.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.45,
        kind,
      });
    }
  }

  private isPartnerSeatedAcross(local: PlayerState, remote: PlayerState | null): boolean {
    if (!remote || remote.floor !== 1) return false;
    return (
      (local.seatId === 'f1_chair_nw' && remote.seatId === 'f1_chair_se') ||
      (local.seatId === 'f1_chair_se' && remote.seatId === 'f1_chair_nw')
    );
  }

  private resizeCanvas(): void {
    // Keep soft keyboard undisturbed on mobile
    const active = document.activeElement;
    if (active instanceof HTMLElement && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      return;
    }
    const stage = this.canvas.parentElement;
    if (!stage) return;
    const w = Math.max(320, Math.floor(stage.clientWidth));
    const h = Math.max(240, Math.floor(stage.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private loop(nowMs: number): void {
    if (!this.isOpen) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    const tSec = nowMs / 1000;

    this.resizeCanvas();
    this.syncTopControls();
    this.bitePulse = Math.max(0, this.bitePulse - dt * 3.5);

    const w = this.canvas.clientWidth || 640;
    const h = this.canvas.clientHeight || 420;
    this.renderScene(w, h, dt, tSec);

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private renderScene(w: number, h: number, dt: number, tSec: number): void {
    const ctx = this.ctx;
    const local = this.cb.getLocalPlayer();
    const remote = this.cb.getRemotePlayer();
    const world = this.cb.getWorld();
    const xmas = isChristmasActive(world.christmasMode);

    ctx.clearRect(0, 0, w, h);
    this.hitZones = [];

    const tableHorizonY = Math.round(h * 0.56);

    // 1. Cozy Warm-Wood Dining Room Backdrop Wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, tableHorizonY);
    if (world.timeOfDay === 'night') {
      wallGrad.addColorStop(0, '#362317');
      wallGrad.addColorStop(1, '#583823');
    } else if (world.timeOfDay === 'dusk') {
      wallGrad.addColorStop(0, '#784830');
      wallGrad.addColorStop(1, '#a96b45');
    } else {
      wallGrad.addColorStop(0, '#d8bc93');
      wallGrad.addColorStop(1, '#eccfa6');
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, tableHorizonY);

    // Wainscoting wooden wall paneling
    ctx.fillStyle = world.timeOfDay === 'night' ? '#422819' : '#9c683d';
    ctx.fillRect(0, tableHorizonY - 58, w, 58);
    ctx.fillStyle = '#5c3821';
    ctx.fillRect(0, tableHorizonY - 60, w, 4);

    // 2. Live Panoramic Villa Window Behind Opposite Seat
    const winW = Math.min(w * 0.64, 560);
    const winH = Math.min(tableHorizonY * 0.72, 235);
    const winX = Math.round((w - winW) * 0.5);
    const winY = Math.max(18, Math.round(tableHorizonY * 0.12));

    this.drawWindowBackdrop(ctx, winX, winY, winW, winH, world, xmas, dt, tSec);

    // Hanging warm brass pendant lamp above table
    const lampX = Math.round(w * 0.5);
    ctx.strokeStyle = '#3a241b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lampX, 0);
    ctx.lineTo(lampX, 26);
    ctx.stroke();
    ctx.fillStyle = '#c99346';
    ctx.beginPath();
    ctx.ellipse(lampX, 30, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Warm pendant glow cone
    const glowGrad = ctx.createRadialGradient(lampX, 42, 10, lampX, tableHorizonY, w * 0.48);
    glowGrad.addColorStop(0, world.timeOfDay === 'night' ? 'rgba(255, 210, 128, 0.34)' : 'rgba(255, 234, 178, 0.22)');
    glowGrad.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Opposite Chair Backrest + Partner Portrait (or Orange Cat Companion!)
    const seatCx = Math.round(w * 0.5);
    const chairTopY = tableHorizonY - 122;
    // Mahogany dining chair back frame
    ctx.fillStyle = '#472a19';
    ctx.fillRect(seatCx - 76, chairTopY, 152, 126);
    ctx.fillStyle = '#7c4c2b';
    ctx.fillRect(seatCx - 70, chairTopY + 6, 140, 116);
    ctx.fillStyle = '#99623b';
    ctx.fillRect(seatCx - 60, chairTopY + 18, 120, 14);
    ctx.fillRect(seatCx - 60, chairTopY + 46, 120, 14);
    ctx.fillRect(seatCx - 60, chairTopY + 74, 120, 14);

    const partnerAcross = this.isPartnerSeatedAcross(local, remote);
    if (partnerAcross && remote) {
      this.drawOppositePartner(ctx, seatCx, tableHorizonY, remote, tSec);
    } else {
      this.drawOppositeCatCompanion(ctx, seatCx, tableHorizonY, remote, tSec);
    }

    // 4. Perspective Honey-Oak Dining Table Surface (Lower Half)
    const tableGrad = ctx.createLinearGradient(0, tableHorizonY, 0, h);
    tableGrad.addColorStop(0, '#a86e3d');
    tableGrad.addColorStop(0.28, '#ba7e49');
    tableGrad.addColorStop(1, '#855029');
    ctx.fillStyle = tableGrad;
    ctx.fillRect(0, tableHorizonY, w, h - tableHorizonY);

    // Table front bevel edge highlight
    ctx.fillStyle = '#d7a16a';
    ctx.fillRect(0, tableHorizonY, w, 4);
    ctx.fillStyle = '#4d2d18';
    ctx.fillRect(0, tableHorizonY - 2, w, 2);

    // Perspective oak plank seams
    ctx.strokeStyle = 'rgba(72, 38, 16, 0.24)';
    ctx.lineWidth = 1.5;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + i * (w * 0.13), tableHorizonY);
      ctx.lineTo(w * 0.5 + i * (w * 0.28), h);
      ctx.stroke();
    }

    // Woven cream & terracotta linen table runner down the center
    ctx.fillStyle = xmas ? 'rgba(176, 52, 48, 0.85)' : 'rgba(243, 231, 208, 0.82)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 88, tableHorizonY);
    ctx.lineTo(w * 0.5 + 88, tableHorizonY);
    ctx.lineTo(w * 0.5 + 168, h);
    ctx.lineTo(w * 0.5 - 168, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = xmas ? '#f0c96e' : '#c69e6d';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Flickering warm table candle on left-mid tabletop
    const candleX = Math.round(w * 0.2);
    const candleY = Math.round(tableHorizonY + (h - tableHorizonY) * 0.22);
    this.drawTableCandle(ctx, candleX, candleY, tSec);

    // 5. Render Tabletop Dishes Across 3 Zones (Opposite / Shared Center / Local Foreground)
    const mySlot = local.seatId === 'f1_chair_nw' ? 0 : 2;
    const oppSlot = local.seatId === 'f1_chair_nw' ? 2 : 0;
    const centerSlot = 1;

    const bySlot = new Map<number, TableItem>();
    for (const ti of world.tableItems) {
      bySlot.set(ti.slotIndex, ti);
    }

    const oppItem = bySlot.get(oppSlot);
    const centerItem = bySlot.get(centerSlot);
    const myItem = bySlot.get(mySlot);

    if (oppItem) {
      const ox = Math.round(w * 0.5);
      const oy = Math.round(tableHorizonY + (h - tableHorizonY) * 0.16);
      this.drawDiningDish(ctx, oppItem, ox, oy, 1.72, false, tSec);
    }

    if (centerItem) {
      const cx = Math.round(w * 0.67);
      const cy = Math.round(tableHorizonY + (h - tableHorizonY) * 0.42);
      const hovered = this.hoverSlot === centerItem.slotIndex;
      this.drawDiningDish(ctx, centerItem, cx, cy, hovered ? 2.48 : 2.32, true, tSec);
      this.hitZones.push({ kind: 'dish', slotIndex: centerItem.slotIndex, cx, cy, rx: 72, ry: 48 });
    }

    if (myItem) {
      const mx = Math.round(w * 0.44);
      const my = Math.round(tableHorizonY + (h - tableHorizonY) * 0.66);
      const hovered = this.hoverSlot === myItem.slotIndex;
      const pulseBoost = this.bitePulse * 0.16;
      const sc = (hovered ? 3.15 : 2.95) + pulseBoost;
      this.drawDiningDish(ctx, myItem, mx, my, sc, true, tSec);
      this.hitZones.push({ kind: 'dish', slotIndex: myItem.slotIndex, cx: mx, cy: my, rx: 98, ry: 64 });
    }

    if (world.tableItems.length === 0) {
      const px = Math.round(w * 0.5);
      const py = Math.round(tableHorizonY + (h - tableHorizonY) * 0.55);
      ctx.fillStyle = 'rgba(48, 28, 16, 0.72)';
      this.roundRect(ctx, px - 190, py - 24, 380, 48, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 206, 138, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff6e4';
      ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('餐桌还空着呢～ 切回 2.5D 去旁边厨房端杯热拿铁或美食吧 ☕🍰', px, py + 5);
    } else if (!myItem && (centerItem || oppItem)) {
      const hintX = Math.round(w * 0.44);
      const hintY = Math.round(tableHorizonY + (h - tableHorizonY) * 0.74);
      ctx.fillStyle = 'rgba(48, 28, 16, 0.6)';
      this.roundRect(ctx, hintX - 135, hintY - 16, 270, 32, 999);
      ctx.fill();
      ctx.fillStyle = '#ffe9bd';
      ctx.font = '600 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ 点击餐桌上的共享美食即可直接品尝', hintX, hintY + 4);
    }

    // 6. Floating Hearts, Sparkles & Bite Reaction Bubbles
    this.updateAndDrawFx(ctx, dt);
  }

  private drawWindowBackdrop(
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
    // Outer oak window frame
    ctx.fillStyle = '#472a19';
    ctx.fillRect(x - 10, y - 10, w + 20, h + 20);
    ctx.fillStyle = '#8b5a34';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);

    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Sky gradient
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

    // Stars & moon at night
    if (world.timeOfDay === 'night') {
      for (let i = 0; i < 24; i++) {
        const sx = x + ((i * 73) % Math.max(10, Math.floor(w)));
        const sy = y + ((i * 41) % Math.max(10, Math.floor(h * 0.65)));
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(tSec * 2 + i));
        ctx.fillStyle = `rgba(255, 248, 212, ${tw})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.fillStyle = '#fff2be';
      ctx.beginPath();
      ctx.arc(x + w * 0.82, y + h * 0.25, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#182445';
      ctx.beginPath();
      ctx.arc(x + w * 0.82 + 6, y + h * 0.25 - 4, 14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Soft drifting clouds
      ctx.fillStyle = world.timeOfDay === 'dusk' ? 'rgba(255, 206, 178, 0.55)' : 'rgba(255, 255, 255, 0.72)';
      const drift = (tSec * 12) % (w + 120);
      ctx.beginPath();
      ctx.ellipse(x + drift - 60, y + h * 0.28, 38, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(x + ((drift + 220) % (w + 120)) - 60, y + h * 0.2, 28, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant garden pine silhouettes
    ctx.fillStyle = world.timeOfDay === 'night' ? '#132126' : world.timeOfDay === 'dusk' ? '#3a343b' : '#4d7a57';
    for (let i = 0; i < 8; i++) {
      const tx = x + (i / 7) * w;
      const th = 38 + (i % 3) * 16;
      ctx.beginPath();
      ctx.moveTo(tx, y + h - th);
      ctx.lineTo(tx - 28, y + h + 4);
      ctx.lineTo(tx + 28, y + h + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Live weather rain / snow inside window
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
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 4, py + 12);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(px, py, p.s * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Window mullions
    ctx.fillStyle = '#6d4425';
    ctx.fillRect(x + Math.round(w * 0.5) - 3, y, 6, h);
    ctx.fillRect(x, y + Math.round(h * 0.55) - 3, w, 6);

    // Optional Christmas fairy lights along top window rail
    if (xmas) {
      const colors = ['#ff6b6b', '#ffe074', '#72d58b', '#7ec8ff'];
      for (let i = 0; i < 12; i++) {
        const lx = x + 18 + (i / 11) * (w - 36);
        const ly = y + 10 + Math.sin(i * 1.1) * 5;
        const blink = 0.65 + 0.35 * Math.sin(tSec * 4 + i);
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = blink;
        ctx.beginPath();
        ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawOppositePartner(
    ctx: CanvasRenderingContext2D,
    cx: number,
    tableHorizonY: number,
    remote: PlayerState,
    tSec: number
  ): void {
    const bob = Math.sin(tSec * 2.2) * 2;
    const sheet = this.cb.getPreviewSpriteCanvas(remote.outfit, remote.costume);
    const drawW = 192;
    const drawH = 240;

    ctx.save();
    // Clip above tabletop so partner sits naturally behind the dining table!
    ctx.beginPath();
    ctx.rect(cx - 140, 0, 280, tableHorizonY + 4);
    ctx.clip();

    ctx.imageSmoothingEnabled = false;
    // Row 0 = Front-facing 'S' idle frame
    ctx.drawImage(sheet, 0, 0, 64, 80, Math.round(cx - drawW * 0.5), Math.round(tableHorizonY - 180 + bob), drawW, drawH);

    // Santa hat if partner is wearing it!
    if (remote.festiveHat) {
      const hy = Math.round(tableHorizonY - 146 + bob);
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(cx - 30, hy - 6, 60, 16);
      ctx.fillRect(cx - 24, hy - 24, 48, 18);
      ctx.fillStyle = '#c94343';
      ctx.fillRect(cx - 21, hy - 21, 42, 16);
      ctx.fillStyle = '#fcf4e3';
      ctx.fillRect(cx - 27, hy - 3, 54, 11);
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(cx + 18, hy - 30, 14, 14);
    }
    ctx.restore();

    // Partner nameplate pill
    ctx.fillStyle = 'rgba(48, 28, 16, 0.78)';
    this.roundRect(ctx, cx - 56, tableHorizonY - 186, 112, 22, 999);
    ctx.fill();
    ctx.fillStyle = '#ffe8b8';
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`💚 ${remote.name}`, cx, tableHorizonY - 171);

    // Partner live emote or speech bubble
    const now = Date.now();
    if (remote.emote && now < remote.emoteUntil) {
      ctx.font = '32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(EMOTE_ICON[remote.emote], cx + 82, tableHorizonY - 122 + Math.sin(tSec * 5) * 4);
    }
    if (remote.bubbleText && now < remote.bubbleUntil) {
      this.drawSpeechBubble(ctx, cx + 108, tableHorizonY - 150, remote.bubbleText);
    }
  }

  private drawOppositeCatCompanion(
    ctx: CanvasRenderingContext2D,
    cx: number,
    tableHorizonY: number,
    remote: PlayerState | null,
    tSec: number
  ): void {
    const bob = Math.sin(tSec * 2.5) * 2;
    const catImg = this.cb.getCatSpriteImage();

    // Cozy terracotta cushion on the opposite chair
    ctx.fillStyle = '#c8724e';
    ctx.beginPath();
    ctx.ellipse(cx, tableHorizonY - 16, 56, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    if (catImg && catImg.complete && catImg.naturalWidth > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const scale = this.hoverCat ? 1.06 : 1;
      const cw = 108 * scale;
      const ch = 108 * scale;
      ctx.drawImage(catImg, Math.round(cx - cw * 0.5), Math.round(tableHorizonY - 102 + bob), cw, ch);
      ctx.restore();
    } else {
      ctx.font = '56px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🐱', cx, tableHorizonY - 34 + bob);
    }

    this.hitZones.push({ kind: 'cat', cx, cy: tableHorizonY - 48, rx: 58, ry: 52 });

    const caption = remote
      ? `🐱 小橘猫跳上对面陪你（${remote.name} 在 ${formatFloorCode(remote.floor)} · 点我摸头）`
      : '🐱 小橘猫正趴在对面椅子陪你吃饭（点击摸摸头～）';
    ctx.fillStyle = 'rgba(48, 28, 16, 0.72)';
    const pillW = Math.min(350, Math.max(240, caption.length * 10.5));
    this.roundRect(ctx, cx - pillW * 0.5, tableHorizonY - 148, pillW, 24, 999);
    ctx.fill();
    ctx.fillStyle = '#ffebc4';
    ctx.font = '600 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(caption, cx, tableHorizonY - 132);
  }

  private drawTableCandle(ctx: CanvasRenderingContext2D, x: number, y: number, tSec: number): void {
    // Brass saucer
    ctx.fillStyle = '#b9883a';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cream pillar candle
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(x - 9, y - 26, 18, 32);
    ctx.fillStyle = '#fff5df';
    ctx.fillRect(x - 7, y - 24, 14, 28);
    // Warm flickering flame
    const sway = Math.sin(tSec * 9) * 1.5;
    const glow = ctx.createRadialGradient(x, y - 34, 2, x, y - 34, 42);
    glow.addColorStop(0, 'rgba(255, 224, 130, 0.55)');
    glow.addColorStop(1, 'rgba(255, 180, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y - 34, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff9d3b';
    ctx.beginPath();
    ctx.ellipse(x + sway, y - 33, 4.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath();
    ctx.ellipse(x + sway * 0.5, y - 31, 2.2, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawDiningDish(
    ctx: CanvasRenderingContext2D,
    item: TableItem,
    cx: number,
    cy: number,
    scale: number,
    interactive: boolean,
    tSec: number
  ): void {
    const def = getFoodDef(item.item);
    const bites = item.bitesLeft ?? 3;
    const hovered = interactive && this.hoverSlot === item.slotIndex;

    if (hovered && bites > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 152, 0.88)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, 25 * scale, 11 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.imageSmoothingEnabled = false;
    drawPixelFood(ctx, item.item, cx, cy, tSec, {
      bitesLeft: bites,
      scale,
      showPlaceSetting: true,
    });

    if (interactive) {
      const dots = '●'.repeat(bites) + '○'.repeat(Math.max(0, 3 - bites));
      const label = bites > 0 ? `${def.name} ${dots}（点我品尝）` : `${def.name} · 已光盘 ✨`;
      ctx.fillStyle = 'rgba(42, 24, 14, 0.78)';
      const w = Math.max(132, label.length * 10.5);
      const ly = cy + Math.round(16 * scale);
      this.roundRect(ctx, cx - w * 0.5, ly - 12, w, 24, 999);
      ctx.fill();
      ctx.fillStyle = bites > 0 ? '#fff2cf' : '#c8e6c9';
      ctx.font = '700 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, ly + 4);
    }
  }

  private drawSpeechBubble(ctx: CanvasRenderingContext2D, x: number, y: number, text: string): void {
    const clipped = text.length > 22 ? `${text.slice(0, 22)}…` : text;
    ctx.font = '600 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = Math.min(220, Math.max(84, ctx.measureText(clipped).width + 24));
    ctx.fillStyle = 'rgba(255, 251, 242, 0.96)';
    this.roundRect(ctx, x - tw * 0.5, y - 20, tw, 34, 12);
    ctx.fill();
    ctx.strokeStyle = '#6f4828';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#3b2416';
    ctx.textAlign = 'center';
    ctx.fillText(clipped, x, y + 1);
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
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (f.kind === 'heart') {
        ctx.font = '20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('❤️', f.x, f.y);
      } else if (f.kind === 'sparkle') {
        ctx.fillStyle = '#ffe588';
        ctx.fillRect(Math.round(f.x), Math.round(f.y), 5, 5);
      } else if (f.text) {
        ctx.font = '700 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(f.text).width + 26;
        ctx.fillStyle = 'rgba(48, 28, 16, 0.88)';
        this.roundRect(ctx, f.x - tw * 0.5, f.y - 16, tw, 30, 999);
        ctx.fill();
        ctx.strokeStyle = '#f2c76e';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fff7e5';
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y + 4);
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
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
