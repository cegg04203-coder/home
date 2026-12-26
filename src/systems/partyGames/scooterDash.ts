import { SCOOTER_LIVERIES } from '../../engine/roadRenderer';
import { PARTY_TEXT, tx } from '../../i18n';
import type { ScooterLiveryId, TimeOfDay } from '../../types';
import type { PartyGameHooks, PartyGameMsg, PartySlot, ScooterProgressPacket } from './types';

type RacePhase = 'lobby' | 'countdown' | 'racing' | 'finished';

type TrackItemKind = 'puddle' | 'coconut' | 'crate' | 'cat' | 'pig' | 'sate' | 'esteh';

interface TrackItem {
  id: number;
  kind: TrackItemKind;
  dist: number; // meters along 0..500
  baseLane: number; // 0 | 1 | 2
  crossSpeed: number; // for cat/pig gentle crossing
  crossPhase: number;
  hit: boolean;
}

interface DashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const TOTAL_DISTANCE_M = 500;
const BASE_SPEED_MPS = 21.5; // ~23s race base
const NITRO_SPEED_BOOST = 14.5;
const ESTEH_SPEED_BOOST = 6.5;
const NITRO_DURATION_S = 2.8;
const ESTEH_DURATION_S = 1.65;
const PROGRESS_SYNC_INTERVAL_MS = 165;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateTrackFromSeed(seed: number): TrackItem[] {
  const rng = mulberry32(seed);
  const items: TrackItem[] = [];
  let id = 1;

  for (let dist = 26; dist <= TOTAL_DISTANCE_M - 16; dist += 13 + rng() * 6.5) {
    const lane = Math.floor(rng() * 3);
    const roll = rng();

    if (roll < 0.34) {
      // Collectibles: Sate (Nitro fuel) or Es Teh (mini boost)
      const kind: TrackItemKind = rng() < 0.68 ? 'sate' : 'esteh';
      items.push({ id: id++, kind, dist, baseLane: lane, crossSpeed: 0, crossPhase: 0, hit: false });
      // Occasionally add a second sate in same lane slightly ahead
      if (kind === 'sate' && rng() < 0.32 && dist + 5 < TOTAL_DISTANCE_M - 14) {
        items.push({ id: id++, kind: 'sate', dist: dist + 5, baseLane: lane, crossSpeed: 0, crossPhase: 0, hit: false });
      }
    } else if (roll < 0.56) {
      items.push({ id: id++, kind: 'puddle', dist, baseLane: lane, crossSpeed: 0, crossPhase: 0, hit: false });
    } else if (roll < 0.8) {
      const kind: TrackItemKind = rng() < 0.55 ? 'coconut' : 'crate';
      items.push({ id: id++, kind, dist, baseLane: lane, crossSpeed: 0, crossPhase: 0, hit: false });
      // Sometimes put a collectible in an adjacent safe lane
      if (rng() < 0.45) {
        const safeLane = (lane + (rng() < 0.5 ? 1 : 2)) % 3;
        items.push({
          id: id++,
          kind: rng() < 0.72 ? 'sate' : 'esteh',
          dist: dist + 1.5,
          baseLane: safeLane,
          crossSpeed: 0,
          crossPhase: 0,
          hit: false,
        });
      }
    } else {
      const kind: TrackItemKind = rng() < 0.55 ? 'cat' : 'pig';
      items.push({
        id: id++,
        kind,
        dist,
        baseLane: lane,
        crossSpeed: (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.35),
        crossPhase: rng() * Math.PI * 2,
        hit: false,
      });
    }
  }
  return items;
}

export class ScooterDashGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  private titleEl: HTMLDivElement;
  private exitBtn: HTMLButtonElement;
  private progressSelfMarker: HTMLDivElement;
  private progressOppMarker: HTMLDivElement;
  private progressFillSelf: HTMLDivElement;
  private hudDistEl: HTMLSpanElement;
  private hudSpeedEl: HTMLSpanElement;
  private nitroBtn: HTMLButtonElement;
  private nitroBarFill: HTMLDivElement;
  private centerCardEl: HTMLDivElement;
  private hintEl: HTMLDivElement;

  private isOpen = false;
  private phase: RacePhase = 'lobby';
  private gameId = '';
  private seed = 1024;
  private items: TrackItem[] = [];
  private particles: DashParticle[] = [];

  // Local player physics
  private lane = 1; // 0 = left, 1 = mid, 2 = right
  private visualLane = 1;
  private leanAngle = 0;
  private distance = 0;
  private speed = BASE_SPEED_MPS;
  private nitro = 0; // 0..100
  private nitroTimer = 0;
  private esTehTimer = 0;
  private stunTimer = 0;
  private puddleTimer = 0;
  private shakeTimer = 0;
  private raceStartedAt = 0;
  private localFinishMs: number | null = null;
  private sateCollected = 0;

  // Remote ghost mirror (or Solo AI pace ghost)
  private ghostDist = 0;
  private ghostTargetDist = 0;
  private ghostLane = 1;
  private ghostTargetLane = 1;
  private ghostBoosting = false;
  private ghostLivery: ScooterLiveryId = 'mint';
  private ghostFinishMs: number | null = null;
  private ghostName = '';
  private soloGhostSpeed = 20.8;

  private countdownLeft = 3;
  private countdownTimer: number | null = null;
  private rafId: number | null = null;
  private lastMs = 0;
  private lastSyncAt = 0;
  private lastTapAt = 0;

  // Touch swipe tracking
  private touchStartX: number | null = null;
  private touchStartY: number | null = null;
  private keyDownHandler: (e: KeyboardEvent) => void;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.id = 'scooter-dash-overlay';
    this.overlay.className = 'scooter-dash-overlay hidden';
    this.overlay.innerHTML = `
      <div class="sd-top-bar">
        <div class="sd-title" id="sd-title">${PARTY_TEXT.scooterTitle()}</div>
        <div class="sd-progress-wrap">
          <div class="sd-progress-track">
            <div class="sd-progress-fill" id="sd-prog-fill"></div>
            <div class="sd-marker opp" id="sd-marker-opp" title="伙伴">🛵</div>
            <div class="sd-marker self" id="sd-marker-self" title="你">🛵</div>
            <span class="sd-flag">🏁</span>
          </div>
          <div class="sd-metrics">
            <span id="sd-dist">0m / 500m</span>
            <span id="sd-speed">0 km/h</span>
          </div>
        </div>
        <button type="button" class="btn-primary tabletop-btn" id="sd-exit-btn">${PARTY_TEXT.scooterBackRoad()}</button>
      </div>

      <div class="sd-stage">
        <canvas id="sd-canvas"></canvas>
        <div class="sd-center-card hidden" id="sd-center-card"></div>
      </div>

      <div class="sd-bottom-bar">
        <div class="sd-lane-pad">
          <button type="button" class="sd-lane-btn" id="sd-left-btn">◀</button>
          <button type="button" class="sd-nitro-btn" id="sd-nitro-btn" disabled>
            <div class="sd-nitro-fill" id="sd-nitro-fill"></div>
            <span class="sd-nitro-label">${PARTY_TEXT.scooterNitroCharging(0)}</span>
          </button>
          <button type="button" class="sd-lane-btn" id="sd-right-btn">▶</button>
        </div>
        <div class="sd-hint" id="sd-hint">${PARTY_TEXT.scooterHintControls()}</div>
      </div>
    `;

    this.canvas = this.overlay.querySelector('#sd-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.titleEl = this.overlay.querySelector('#sd-title') as HTMLDivElement;
    this.exitBtn = this.overlay.querySelector('#sd-exit-btn') as HTMLButtonElement;
    this.progressSelfMarker = this.overlay.querySelector('#sd-marker-self') as HTMLDivElement;
    this.progressOppMarker = this.overlay.querySelector('#sd-marker-opp') as HTMLDivElement;
    this.progressFillSelf = this.overlay.querySelector('#sd-prog-fill') as HTMLDivElement;
    this.hudDistEl = this.overlay.querySelector('#sd-dist') as HTMLSpanElement;
    this.hudSpeedEl = this.overlay.querySelector('#sd-speed') as HTMLSpanElement;
    this.nitroBtn = this.overlay.querySelector('#sd-nitro-btn') as HTMLButtonElement;
    this.nitroBarFill = this.overlay.querySelector('#sd-nitro-fill') as HTMLDivElement;
    this.centerCardEl = this.overlay.querySelector('#sd-center-card') as HTMLDivElement;
    this.hintEl = this.overlay.querySelector('#sd-hint') as HTMLDivElement;

    this.exitBtn.addEventListener('click', () => this.close());
    this.overlay.querySelector('#sd-left-btn')!.addEventListener('click', () => this.shiftLane(-1));
    this.overlay.querySelector('#sd-right-btn')!.addEventListener('click', () => this.shiftLane(1));
    this.nitroBtn.addEventListener('click', () => this.tryTriggerNitro());

    // Canvas touch swipe + tap left/right + double-tap nitro
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'racing') return;
      this.touchStartX = e.clientX;
      this.touchStartY = e.clientY;
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (this.phase !== 'racing' || this.touchStartX === null || this.touchStartY === null) return;
      const dx = e.clientX - this.touchStartX;
      const dy = e.clientY - this.touchStartY;
      this.touchStartX = null;
      this.touchStartY = null;

      if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
        this.shiftLane(dx < 0 ? -1 : 1);
        return;
      }

      const now = Date.now();
      if (now - this.lastTapAt < 260 && this.nitro >= 100) {
        this.lastTapAt = 0;
        this.tryTriggerNitro();
        return;
      }
      this.lastTapAt = now;

      const rect = this.canvas.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      this.shiftLane(relX < rect.width * 0.5 ? -1 : 1);
    });

    this.keyDownHandler = (e: KeyboardEvent) => {
      if (!this.isOpen) return;
      if (this.phase === 'racing') {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          this.shiftLane(-1);
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          this.shiftLane(1);
        } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          this.tryTriggerNitro();
        }
      }
    };

    document.body.appendChild(this.overlay);
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && (this.phase === 'countdown' || this.phase === 'racing');
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isSessionLive() && this.hooks.getRole() !== 'solo';
  }

  private getLocalLivery(): ScooterLiveryId {
    return this.hooks.getLocalPlayer?.().scooterLivery ?? 'cream';
  }

  private getTimeOfDay(): TimeOfDay {
    return this.hooks.getWorld?.().timeOfDay ?? 'day';
  }

  public open(): void {
    if (!this.isOpen) {
      this.isOpen = true;
      this.overlay.classList.remove('hidden');
      window.addEventListener('keydown', this.keyDownHandler);
      this.resizeCanvas();
      this.lastMs = performance.now();
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
    this.refreshLanguage();
    if (this.phase === 'lobby' || this.phase === 'finished') {
      this.showLobbyCard();
    }
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    window.removeEventListener('keydown', this.keyDownHandler);
    this.stopTimersAndEngine();
    if (this.isOnline() && this.gameId) {
      this.hooks.sendPacket({
        game: 'scooter',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.phase = 'lobby';
    this.gameId = '';
  }

  private stopTimersAndEngine(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.hooks.onSetScooterEngine?.(false);
  }

  public refreshConnectionState(): void {
    if (this.isOpen && this.phase === 'lobby') {
      this.showLobbyCard();
    }
  }

  public refreshLanguage(): void {
    this.titleEl.textContent = PARTY_TEXT.scooterTitle();
    this.exitBtn.textContent = PARTY_TEXT.scooterBackRoad();
    this.hintEl.textContent = PARTY_TEXT.scooterHintControls();
    if (this.isOpen && this.phase === 'lobby') this.showLobbyCard();
    if (this.isOpen && this.phase === 'finished') this.showFinishCard();
  }

  public resyncOnReconnect(): void {
    if (!this.isOpen || !this.isOnline() || !this.gameId) return;
    this.hooks.sendPacket({ game: 'scooter', k: 'sync_req', gameId: this.gameId });
  }

  private showLobbyCard(): void {
    this.phase = 'lobby';
    this.hooks.onSetScooterEngine?.(false);
    const online = this.isOnline();
    const myLiv = SCOOTER_LIVERIES[this.getLocalLivery()];
    this.centerCardEl.classList.remove('hidden');
    this.centerCardEl.innerHTML = `
      <div class="sd-card-title">${PARTY_TEXT.scooterTitle()}</div>
      <div class="sd-card-sub">${PARTY_TEXT.scooterSub()}</div>
      <div class="sd-card-badges">
        <span class="sd-pill">🛵 ${myLiv.name()}</span>
        <span class="sd-pill">🍢 ${tx('沙爹 +25% 氮气', 'Sate +25% Nitro')}</span>
        <span class="sd-pill">🧋 ${tx('冰茶短暂加速', 'Es Teh Boost')}</span>
      </div>
      <div class="sd-card-status">
        ${
          online
            ? PARTY_TEXT.onlineTag(this.hooks.getPartnerName())
            : tx('🏡 单人冲刺（带海滨幽灵配速员 · 联机自动 1v1 同种子竞速）', '🏡 Mode Solo (Otomatis 1v1 seed sama saat online)')
        }
      </div>
      <div class="sd-card-actions">
        <button type="button" class="btn-primary" id="sd-start-btn">
          ${online ? PARTY_TEXT.scooterStart1v1() : PARTY_TEXT.scooterStartSolo()}
        </button>
        <button type="button" class="btn-secondary" id="sd-back-btn">${PARTY_TEXT.scooterBackRoad()}</button>
      </div>
    `;
    this.centerCardEl.querySelector('#sd-start-btn')?.addEventListener('click', () => {
      this.initiateRace(true);
    });
    this.centerCardEl.querySelector('#sd-back-btn')?.addEventListener('click', () => {
      this.close();
    });
  }

  private initiateRace(broadcast: boolean, incomingSeed?: number, incomingGameId?: string, oppLivery?: ScooterLiveryId): void {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }

    this.gameId = incomingGameId ?? `sd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.seed = incomingSeed ?? Math.floor(Math.random() * 899999 + 100000);
    this.items = generateTrackFromSeed(this.seed);
    this.particles = [];

    this.lane = 1;
    this.visualLane = 1;
    this.leanAngle = 0;
    this.distance = 0;
    this.speed = 0;
    this.nitro = 0;
    this.nitroTimer = 0;
    this.esTehTimer = 0;
    this.stunTimer = 0;
    this.puddleTimer = 0;
    this.shakeTimer = 0;
    this.localFinishMs = null;
    this.sateCollected = 0;

    this.ghostDist = 0;
    this.ghostTargetDist = 0;
    this.ghostLane = 1;
    this.ghostTargetLane = 1;
    this.ghostBoosting = false;
    this.ghostFinishMs = null;
    this.ghostLivery = oppLivery ?? (this.hooks.getRemotePlayer?.()?.scooterLivery ?? 'mint');
    this.ghostName = this.isOnline() ? this.hooks.getPartnerName() : tx('海滨配速员', 'Rival Pantai');
    this.soloGhostSpeed = 20.6 + (this.seed % 15) * 0.14;

    if (broadcast && this.isOnline()) {
      this.hooks.sendPacket({
        game: 'scooter',
        k: 'start',
        gameId: this.gameId,
        seed: this.seed,
        startedAt: Date.now(),
        starterName: this.hooks.getLocalName(),
        livery: this.getLocalLivery(),
      });
    }

    this.phase = 'countdown';
    this.countdownLeft = 3;
    this.hooks.onPlayPop(520);
    this.renderCountdownCard();

    this.countdownTimer = window.setInterval(() => {
      this.countdownLeft -= 1;
      if (this.countdownLeft > 0) {
        this.hooks.onPlayPop(520 + (3 - this.countdownLeft) * 110);
        this.renderCountdownCard();
      } else {
        if (this.countdownTimer !== null) {
          clearInterval(this.countdownTimer);
          this.countdownTimer = null;
        }
        this.phase = 'racing';
        this.raceStartedAt = performance.now();
        this.speed = BASE_SPEED_MPS * 0.7;
        this.centerCardEl.classList.add('hidden');
        this.hooks.onPlayComboChord(3);
        this.hooks.onSetScooterEngine?.(true, 0.7, false);
      }
    }, 780);
  }

  private renderCountdownCard(): void {
    this.centerCardEl.classList.remove('hidden');
    this.centerCardEl.innerHTML = `
      <div class="sd-countdown-num">${this.countdownLeft}</div>
      <div class="sd-card-sub">${tx('准备冲刺！500m 椰林海滨大道', 'Bersiap! 500m Jalan Pantai')}</div>
    `;
  }

  private shiftLane(delta: -1 | 1): void {
    if (this.phase !== 'racing') return;
    const next = Math.max(0, Math.min(2, this.lane + delta));
    if (next === this.lane) return;
    this.lane = next;
    this.leanAngle = delta * 0.28;
    this.hooks.onPlayScooterLaneWhoosh?.();
  }

  private tryTriggerNitro(): void {
    if (this.phase !== 'racing') return;
    if (this.nitro < 100 || this.nitroTimer > 0) return;
    this.nitro = 0;
    this.nitroTimer = NITRO_DURATION_S;
    this.stunTimer = 0;
    this.puddleTimer = 0;
    this.hooks.onPlayNitroBoost?.();
    this.spawnBurst(this.canvas.clientWidth * 0.5, this.canvas.clientHeight * 0.78, '#55d6ff', 14);
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'scooter' }>): void {
    switch (msg.k) {
      case 'start': {
        if (!this.isOpen) {
          this.open();
        }
        this.hooks.onToast(
          tx(`🛵 ${msg.starterName} 发起了 500m 小摩托冲刺赛！同种子起跑！`, `🛵 ${msg.starterName} memulai Balap Motor 500m!`)
        );
        this.initiateRace(false, msg.seed, msg.gameId, msg.livery);
        break;
      }
      case 'finish': {
        if (msg.gameId !== this.gameId) return;
        if (msg.slot === this.getMySlot()) return;
        this.ghostFinishMs = msg.elapsedMs;
        this.ghostDist = TOTAL_DISTANCE_M;
        this.ghostTargetDist = TOTAL_DISTANCE_M;
        this.ghostLivery = msg.livery;
        if (this.phase === 'finished') {
          this.showFinishCard();
        } else {
          this.hooks.onToast(
            tx(`🏁 ${msg.senderName} 已率先冲线（${(msg.elapsedMs / 1000).toFixed(2)}s），快冲刺完赛！`, `🏁 ${msg.senderName} sudah finis (${(msg.elapsedMs / 1000).toFixed(2)}d)!`)
          );
        }
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        if (this.localFinishMs !== null) {
          this.hooks.sendPacket({
            game: 'scooter',
            k: 'finish',
            gameId: this.gameId,
            slot: this.getMySlot(),
            elapsedMs: this.localFinishMs,
            senderName: this.hooks.getLocalName(),
            livery: this.getLocalLivery(),
          });
        }
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(tx(`🛵 ${msg.byName} 结束了小摩托冲刺`, `🛵 ${msg.byName} keluar dari Balap Motor`));
        break;
      }
    }
  }

  public handleRemoteProgress(pkt: ScooterProgressPacket): void {
    if (pkt.gameId !== this.gameId) return;
    if (pkt.slot === this.getMySlot()) return;
    this.ghostTargetDist = Math.max(this.ghostTargetDist, pkt.distance);
    this.ghostTargetLane = pkt.lane;
    this.ghostBoosting = pkt.boosting;
    this.ghostLivery = pkt.livery;
  }

  private resizeCanvas(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(300, Math.floor(parent.clientWidth));
    const h = Math.max(260, Math.floor(parent.clientHeight));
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

    this.resizeCanvas();
    this.updatePhysics(dt, nowMs);
    this.renderScene(dt, nowMs / 1000);
    this.updateHud();

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private updatePhysics(dt: number, nowMs: number): void {
    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (this.phase !== 'racing') return;

    this.nitroTimer = Math.max(0, this.nitroTimer - dt);
    this.esTehTimer = Math.max(0, this.esTehTimer - dt);
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.puddleTimer = Math.max(0, this.puddleTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Smooth lane & lean
    this.visualLane += (this.lane - this.visualLane) * Math.min(1, dt * 15);
    this.leanAngle *= Math.pow(0.02, dt);

    // Target speed computation
    let targetSpeed = BASE_SPEED_MPS;
    if (this.nitroTimer > 0) {
      targetSpeed += NITRO_SPEED_BOOST;
    } else if (this.esTehTimer > 0) {
      targetSpeed += ESTEH_SPEED_BOOST;
    }
    if (this.puddleTimer > 0 && this.nitroTimer <= 0) {
      targetSpeed *= 0.56;
    }
    if (this.stunTimer > 0 && this.nitroTimer <= 0) {
      targetSpeed = 4.2;
    }

    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6.5);
    this.distance = Math.min(TOTAL_DISTANCE_M, this.distance + this.speed * dt);

    // Audio engine modulation
    this.hooks.onSetScooterEngine?.(true, this.speed / BASE_SPEED_MPS, this.nitroTimer > 0);

    // Exhaust / nitro particles
    const cw = this.canvas.clientWidth || 380;
    const ch = this.canvas.clientHeight || 480;
    const playerX = this.laneToScreenX(this.visualLane, 0, cw);
    const playerY = ch * 0.81;
    if (Math.random() < (this.nitroTimer > 0 ? 0.9 : 0.35)) {
      this.particles.push({
        x: playerX + (Math.random() - 0.5) * 10,
        y: playerY + 14,
        vx: (Math.random() - 0.5) * 28,
        vy: 60 + Math.random() * 55,
        life: 0,
        maxLife: this.nitroTimer > 0 ? 0.38 : 0.32,
        color: this.nitroTimer > 0 ? (Math.random() < 0.5 ? '#55e1ff' : '#ffd84d') : 'rgba(225,220,210,0.65)',
        size: this.nitroTimer > 0 ? 7 : 4,
      });
    }

    // Check track item collisions
    const tSec = nowMs / 1000;
    for (const item of this.items) {
      if (item.hit) continue;
      const dz = item.dist - this.distance;
      if (dz < -2.4 || dz > 1.8) continue;

      const itemLane = this.getItemCurrentLane(item, tSec);
      if (Math.abs(itemLane - this.visualLane) > 0.48) continue;

      item.hit = true;
      if (item.kind === 'sate') {
        this.sateCollected += 1;
        this.nitro = Math.min(100, this.nitro + 25);
        this.hooks.onPlaySatePickup?.();
        this.spawnBurst(playerX, playerY - 12, '#ffcf54', 10);
      } else if (item.kind === 'esteh') {
        this.esTehTimer = ESTEH_DURATION_S;
        this.nitro = Math.min(100, this.nitro + 10);
        this.hooks.onPlayPop(860);
        this.spawnBurst(playerX, playerY - 12, '#7ee8fa', 10);
      } else if (this.nitroTimer > 0) {
        // Nitro shield blasts right past obstacles!
        this.hooks.onPlayPop(700);
        this.spawnBurst(playerX, playerY - 10, '#ffd84d', 8);
      } else if (item.kind === 'puddle') {
        this.puddleTimer = 1.25;
        this.leanAngle = (Math.random() < 0.5 ? -1 : 1) * 0.35;
        this.hooks.onPlayScooterCrash?.('puddle');
        this.spawnBurst(playerX, playerY, '#75d3f5', 12);
      } else {
        // coconut / crate / cat / pig -> brief stun + screen shake
        this.stunTimer = 0.65;
        this.shakeTimer = 0.34;
        this.hooks.onPlayScooterCrash?.('hard');
        this.spawnBurst(playerX, playerY - 8, '#ff7b4a', 12);
      }
    }

    // Update Ghost Mirror (1v1 online interpolation OR Solo AI pacer)
    if (this.isOnline()) {
      this.ghostDist += (this.ghostTargetDist - this.ghostDist) * Math.min(1, dt * 8);
      this.ghostLane += (this.ghostTargetLane - this.ghostLane) * Math.min(1, dt * 10);

      if (nowMs - this.lastSyncAt >= PROGRESS_SYNC_INTERVAL_MS) {
        this.lastSyncAt = nowMs;
        this.hooks.sendScooterProgress?.({
          gameId: this.gameId,
          slot: this.getMySlot(),
          distance: Number(this.distance.toFixed(1)),
          lane: this.lane,
          boosting: this.nitroTimer > 0,
          livery: this.getLocalLivery(),
        });
      }
    } else if (this.ghostFinishMs === null) {
      const waveBoost = Math.sin(tSec * 1.4) > 0.72 ? 5.5 : 0;
      this.ghostBoosting = waveBoost > 0;
      this.ghostDist = Math.min(TOTAL_DISTANCE_M, this.ghostDist + (this.soloGhostSpeed + waveBoost) * dt);
      const desiredLane = Math.floor((Math.sin(tSec * 0.9 + this.seed) + 1) * 1.49);
      this.ghostLane += (desiredLane - this.ghostLane) * Math.min(1, dt * 4);
      if (this.ghostDist >= TOTAL_DISTANCE_M) {
        this.ghostFinishMs = Math.round(nowMs - this.raceStartedAt);
      }
    }

    // Check Finish Line!
    if (this.distance >= TOTAL_DISTANCE_M) {
      this.localFinishMs = Math.round(nowMs - this.raceStartedAt);
      this.phase = 'finished';
      this.hooks.onSetScooterEngine?.(false);

      if (this.isOnline()) {
        this.hooks.sendScooterProgress?.({
          gameId: this.gameId,
          slot: this.getMySlot(),
          distance: TOTAL_DISTANCE_M,
          lane: this.lane,
          boosting: false,
          livery: this.getLocalLivery(),
        });
        this.hooks.sendPacket({
          game: 'scooter',
          k: 'finish',
          gameId: this.gameId,
          slot: this.getMySlot(),
          elapsedMs: this.localFinishMs,
          senderName: this.hooks.getLocalName(),
          livery: this.getLocalLivery(),
        });
      }

      const iWon = this.ghostFinishMs === null || this.localFinishMs <= this.ghostFinishMs;
      if (iWon) {
        this.hooks.onPlayCelebration();
        this.hooks.onCelebrationBurst();
        this.hooks.onSystemChat(
          `🛵 ${this.hooks.getLocalName()} 以 ${(this.localFinishMs / 1000).toFixed(2)}s 冲过 500m 椰林海滨大道终点线！`,
          true
        );
      } else {
        this.hooks.onPlayPop(640);
      }
      this.showFinishCard();
    }
  }

  private getItemCurrentLane(item: TrackItem, tSec: number): number {
    if (item.kind !== 'cat' && item.kind !== 'pig') return item.baseLane;
    // Gently stroll back and forth across lanes 0..2
    const wave = Math.sin(tSec * Math.abs(item.crossSpeed) * 1.6 + item.crossPhase);
    return 1 + wave * 0.92;
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 45 + Math.random() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        color,
        size: 4 + Math.random() * 3,
      });
    }
  }

  private showFinishCard(): void {
    const mySec = this.localFinishMs !== null ? (this.localFinishMs / 1000).toFixed(2) : '--';
    const oppSec = this.ghostFinishMs !== null ? (this.ghostFinishMs / 1000).toFixed(2) : null;
    const iWon = this.ghostFinishMs === null || (this.localFinishMs ?? 999999) <= this.ghostFinishMs;

    const headline = iWon
      ? tx('🏆 率先冲线！椰林车神！', '🏆 Juara Jalan Pantai!')
      : tx(`🎉 完赛啦！${this.ghostName} 略胜一筹`, `🎉 Finis! ${this.ghostName} lebih cepat`);

    this.centerCardEl.classList.remove('hidden');
    this.centerCardEl.innerHTML = `
      <div class="sd-card-title">${headline}</div>
      <div class="sd-finish-times">
        <div class="sd-time-row self">
          <span>🛵 ${this.hooks.getLocalName()}</span>
          <strong>${mySec}s</strong>
        </div>
        <div class="sd-time-row opp">
          <span>👻 ${this.ghostName}</span>
          <strong>${oppSec ? `${oppSec}s` : tx('冲刺中…', 'Masih melaju…')}</strong>
        </div>
      </div>
      <div class="sd-card-sub">🍢 ${tx(`本局收集沙爹 ${this.sateCollected} 串`, `Sate terkumpul: ${this.sateCollected}`)}</div>
      <div class="sd-card-actions">
        <button type="button" class="btn-primary" id="sd-rematch-btn">${PARTY_TEXT.playAgain()}</button>
        <button type="button" class="btn-secondary" id="sd-finish-exit-btn">${PARTY_TEXT.scooterBackRoad()}</button>
      </div>
    `;
    this.centerCardEl.querySelector('#sd-rematch-btn')?.addEventListener('click', () => {
      this.initiateRace(true);
    });
    this.centerCardEl.querySelector('#sd-finish-exit-btn')?.addEventListener('click', () => {
      this.close();
    });
  }

  private laneToScreenX(lanePos: number, depth01: number, viewW: number): number {
    // depth01: 0 = player near bottom, 1 = horizon
    const nearRoadW = Math.min(viewW * 0.86, 460);
    const farRoadW = nearRoadW * 0.22;
    const roadW = nearRoadW + (farRoadW - nearRoadW) * depth01;
    const laneOffset = (lanePos - 1) * (roadW / 3);
    return viewW * 0.5 + laneOffset;
  }

  private distAheadToDepth(dz: number): number {
    // Maps 0..56m ahead -> 0..1 perspective depth (nonlinear foreshortening)
    const clamped = Math.max(-6, Math.min(56, dz));
    const norm = (clamped + 6) / 62;
    return Math.pow(norm, 0.72);
  }

  private renderScene(_dt: number, tSec: number): void {
    const ctx = this.ctx;
    const w = this.canvas.clientWidth || 380;
    const h = this.canvas.clientHeight || 480;
    const tod = this.getTimeOfDay();

    ctx.save();
    if (this.shakeTimer > 0) {
      const amp = 7 * (this.shakeTimer / 0.34);
      ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
    }

    const horizonY = Math.round(h * 0.29);

    // 1. Sky + Ocean Horizon synced to autoTimeOfDay
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    if (tod === 'day') {
      sky.addColorStop(0, '#59aee8');
      sky.addColorStop(0.7, '#bae5fa');
      sky.addColorStop(1, '#f7e9c6');
    } else if (tod === 'dusk') {
      sky.addColorStop(0, '#44356b');
      sky.addColorStop(0.55, '#d96f66');
      sky.addColorStop(1, '#ffc378');
    } else {
      sky.addColorStop(0, '#0d152e');
      sky.addColorStop(0.7, '#1d2d57');
      sky.addColorStop(1, '#313f6b');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY);

    // Sun / Sunset / Moon
    if (tod === 'night') {
      ctx.fillStyle = '#fff3be';
      ctx.beginPath();
      ctx.arc(w * 0.78, horizonY * 0.36, 16, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 18; i++) {
        const sx = ((i * 89) % w);
        const sy = ((i * 37) % Math.max(20, horizonY - 20));
        ctx.fillStyle = `rgba(255,248,215,${0.4 + 0.5 * Math.sin(tSec * 2 + i)})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
    } else {
      ctx.fillStyle = tod === 'dusk' ? '#ff9f5a' : '#fff5b8';
      ctx.beginPath();
      ctx.arc(w * 0.5, horizonY - (tod === 'dusk' ? 10 : 34), tod === 'dusk' ? 28 : 20, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coastal ocean strip on left & sandy ground
    const groundY = horizonY;
    ctx.fillStyle = tod === 'night' ? '#18304d' : tod === 'dusk' ? '#7a5c73' : '#40adc9';
    ctx.fillRect(0, groundY, w * 0.5, h - groundY);
    ctx.fillStyle = tod === 'night' ? '#3d392d' : tod === 'dusk' ? '#a67b54' : '#e4c98f';
    ctx.fillRect(w * 0.5, groundY, w * 0.5, h - groundY);

    // 2. 3-Lane Perspective Asphalt Road
    const nearW = Math.min(w * 0.86, 460);
    const farW = nearW * 0.22;
    const roadTopY = horizonY;
    const roadBotY = h;

    // Sandy shoulder border
    ctx.fillStyle = tod === 'night' ? '#5e5546' : '#e0c794';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - farW * 0.62, roadTopY);
    ctx.lineTo(w * 0.5 + farW * 0.62, roadTopY);
    ctx.lineTo(w * 0.5 + nearW * 0.62, roadBotY);
    ctx.lineTo(w * 0.5 - nearW * 0.62, roadBotY);
    ctx.closePath();
    ctx.fill();

    // Main Asphalt Trapezoid
    const roadGrad = ctx.createLinearGradient(0, roadTopY, 0, roadBotY);
    roadGrad.addColorStop(0, tod === 'night' ? '#242933' : '#484d57');
    roadGrad.addColorStop(1, tod === 'night' ? '#323845' : '#585f6b');
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - farW * 0.5, roadTopY);
    ctx.lineTo(w * 0.5 + farW * 0.5, roadTopY);
    ctx.lineTo(w * 0.5 + nearW * 0.5, roadBotY);
    ctx.lineTo(w * 0.5 - nearW * 0.5, roadBotY);
    ctx.closePath();
    ctx.fill();

    // Yellow Road Shoulders
    ctx.strokeStyle = '#ebc052';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - farW * 0.48, roadTopY);
    ctx.lineTo(w * 0.5 - nearW * 0.48, roadBotY);
    ctx.moveTo(w * 0.5 + farW * 0.48, roadTopY);
    ctx.lineTo(w * 0.5 + nearW * 0.48, roadBotY);
    ctx.stroke();

    // Scrolling Dashed Lane Dividers (3 lanes)
    const dashStep = 6;
    const firstDash = Math.floor(this.distance / dashStep) * dashStep;
    ctx.strokeStyle = tod === 'night' ? 'rgba(220,232,248,0.68)' : 'rgba(255,248,230,0.82)';
    for (let d = firstDash; d < this.distance + 54; d += dashStep) {
      const dz1 = d - this.distance;
      const dz2 = dz1 + 2.8;
      if (dz2 < -4) continue;
      const dep1 = this.distAheadToDepth(dz1);
      const dep2 = this.distAheadToDepth(dz2);
      const y1 = roadBotY - dep1 * (roadBotY - roadTopY);
      const y2 = roadBotY - dep2 * (roadBotY - roadTopY);
      const lw = Math.max(1.2, (1 - dep1) * 4);
      ctx.lineWidth = lw;
      for (const div of [-0.166, 0.166]) {
        const rw1 = nearW + (farW - nearW) * dep1;
        const rw2 = nearW + (farW - nearW) * dep2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + div * rw1, y1);
        ctx.lineTo(w * 0.5 + div * rw2, y2);
        ctx.stroke();
      }
    }

    // Checkered Finish Line at 500m when within view!
    const finishDz = TOTAL_DISTANCE_M - this.distance;
    if (finishDz > -4 && finishDz < 54) {
      const dep = this.distAheadToDepth(finishDz);
      const fy = roadBotY - dep * (roadBotY - roadTopY);
      const rw = nearW + (farW - nearW) * dep;
      const bandH = Math.max(4, (1 - dep) * 18);
      const cols = 10;
      const cw = rw / cols;
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = c % 2 === 0 ? '#fffaf0' : '#221f1e';
        ctx.fillRect(w * 0.5 - rw * 0.5 + c * cw, fy - bandH * 0.5, cw + 0.5, bandH);
      }
    }

    // 3. Roadside Scrolling Palm Trees & Night Streetlamps (drawn back-to-front)
    const propStep = 14;
    const firstProp = Math.floor(this.distance / propStep) * propStep;
    for (let d = firstProp + 56; d >= firstProp - 6; d -= propStep) {
      const dz = d - this.distance;
      if (dz < -5 || dz > 56) continue;
      const dep = this.distAheadToDepth(dz);
      const py = roadBotY - dep * (roadBotY - roadTopY);
      const rw = nearW + (farW - nearW) * dep;
      const scale = Math.max(0.22, 1.15 - dep * 0.92);

      // Left & Right Palms
      this.drawPerspectivePalm(ctx, w * 0.5 - rw * 0.68, py, scale, tod, tSec + d);
      this.drawPerspectivePalm(ctx, w * 0.5 + rw * 0.68, py, scale, tod, tSec + d * 1.3);

      // Night/Dusk warm streetlamp on alternating posts
      if ((Math.round(d / propStep) % 2 === 0) && (tod === 'night' || tod === 'dusk')) {
        const lx = w * 0.5 + rw * 0.56;
        const lampGlow = ctx.createRadialGradient(lx, py - 58 * scale, 2, lx, py - 58 * scale, 48 * scale);
        lampGlow.addColorStop(0, 'rgba(255, 224, 128, 0.58)');
        lampGlow.addColorStop(1, 'rgba(255, 200, 90, 0)');
        ctx.fillStyle = lampGlow;
        ctx.beginPath();
        ctx.arc(lx, py - 58 * scale, 48 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Visible Track Items (Obstacles & Collectibles) sorted far-to-near
    const visibleItems = this.items
      .filter((it) => !it.hit && it.dist - this.distance > -3 && it.dist - this.distance < 52)
      .sort((a, b) => b.dist - a.dist);

    for (const item of visibleItems) {
      const dz = item.dist - this.distance;
      const dep = this.distAheadToDepth(dz);
      const lanePos = this.getItemCurrentLane(item, tSec);
      const ix = this.laneToScreenX(lanePos, dep, w);
      const iy = roadBotY - dep * (roadBotY - roadTopY);
      const sc = Math.max(0.26, 1.12 - dep * 0.86);
      this.drawTrackItem(ctx, item.kind, ix, iy, sc, tSec);
    }

    // 5. Opponent Ghost Mirror Scooter (semi-transparent, zero collision!)
    const ghostDz = this.ghostDist - this.distance;
    const drawGhost = ghostDz > -5 && ghostDz < 50;
    const ghostAhead = ghostDz >= 0;

    if (drawGhost && ghostAhead) {
      this.drawGhostScooter(ctx, ghostDz, w, roadTopY, roadBotY, tSec);
    }

    // 6. Local Player Scooter
    const playerDep = this.distAheadToDepth(0);
    const playerX = this.laneToScreenX(this.visualLane, playerDep, w);
    const playerY = roadBotY - playerDep * (roadBotY - roadTopY);
    this.drawPlayerRearScooter(
      ctx,
      playerX,
      playerY,
      this.getLocalLivery(),
      this.leanAngle,
      this.nitroTimer > 0,
      this.esTehTimer > 0,
      this.stunTimer > 0,
      tod,
      tSec,
      1
    );

    if (drawGhost && !ghostAhead) {
      this.drawGhostScooter(ctx, ghostDz, w, roadTopY, roadBotY, tSec);
    }

    // 7. Particles & Nitro Speed Lines
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.nitroTimer > 0) {
      ctx.strokeStyle = 'rgba(130, 232, 255, 0.42)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + (tSec * 2);
        const r1 = Math.min(w, h) * 0.3;
        const r2 = Math.max(w, h) * 0.65;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + Math.cos(ang) * r1, h * 0.5 + Math.sin(ang) * r1);
        ctx.lineTo(w * 0.5 + Math.cos(ang) * r2, h * 0.5 + Math.sin(ang) * r2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawGhostScooter(
    ctx: CanvasRenderingContext2D,
    ghostDz: number,
    w: number,
    roadTopY: number,
    roadBotY: number,
    tSec: number
  ): void {
    const dep = this.distAheadToDepth(ghostDz);
    const gx = this.laneToScreenX(this.ghostLane, dep, w);
    const gy = roadBotY - dep * (roadBotY - roadTopY);
    const sc = Math.max(0.32, 1.05 - dep * 0.72);
    ctx.save();
    ctx.globalAlpha = 0.62;
    this.drawPlayerRearScooter(
      ctx,
      gx,
      gy,
      this.ghostLivery,
      0,
      this.ghostBoosting,
      false,
      false,
      this.getTimeOfDay(),
      tSec,
      sc
    );
    ctx.globalAlpha = 0.9;
    ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(30, 22, 16, 0.75)';
    const label = `👻 ${this.ghostName.slice(0, 8)}`;
    const tw = ctx.measureText(label).width + 12;
    ctx.beginPath();
    ctx.roundRect(gx - tw * 0.5, gy - 72 * sc, tw, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#c8f2ff';
    ctx.fillText(label, gx, gy - 60 * sc);
    ctx.restore();
  }

  private drawPerspectivePalm(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    tod: TimeOfDay,
    phase: number
  ): void {
    const sway = Math.sin(phase * 1.4) * 5 * scale;
    const h = 76 * scale;
    ctx.save();
    ctx.strokeStyle = tod === 'night' ? '#4a3524' : '#855835';
    ctx.lineWidth = Math.max(2, 7 * scale);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway * 0.4, y - h * 0.5, x + sway, y - h);
    ctx.stroke();

    const cx = x + sway;
    const cy = y - h;
    ctx.strokeStyle = tod === 'night' ? '#21472c' : '#45944f';
    ctx.lineWidth = Math.max(2, 5 * scale);
    const dirs = [-2.6, -1.9, -1.2, -0.4, 0.3];
    for (const a of dirs) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 32 * scale, cy + Math.sin(a) * 26 * scale + 10 * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTrackItem(
    ctx: CanvasRenderingContext2D,
    kind: TrackItemKind,
    x: number,
    y: number,
    sc: number,
    tSec: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);

    if (kind === 'puddle') {
      ctx.fillStyle = 'rgba(78, 178, 224, 0.78)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 34, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(205, 244, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 3, 24, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'crate') {
      ctx.fillStyle = '#996030';
      ctx.fillRect(-19, -28, 38, 30);
      ctx.strokeStyle = '#4f2f16';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-19, -28, 38, 30);
      ctx.beginPath();
      ctx.moveTo(-19, -28);
      ctx.lineTo(19, 2);
      ctx.moveTo(19, -28);
      ctx.lineTo(-19, 2);
      ctx.stroke();
    } else if (kind === 'coconut') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#633c1e';
      ctx.beginPath();
      ctx.arc(0, -10, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38200f';
      ctx.beginPath();
      ctx.arc(-4, -12, 2.2, 0, Math.PI * 2);
      ctx.arc(4, -12, 2.2, 0, Math.PI * 2);
      ctx.arc(0, -7, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'cat' || kind === 'pig') {
      const hop = Math.abs(Math.sin(tSec * 8)) * 4;
      ctx.font = '32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(kind === 'cat' ? '🐱' : '🐷', 0, -2 - hop);
    } else if (kind === 'sate' || kind === 'esteh') {
      const bob = Math.sin(tSec * 6) * 4;
      const glow = ctx.createRadialGradient(0, -16 + bob, 4, 0, -16 + bob, 26);
      glow.addColorStop(0, kind === 'sate' ? 'rgba(255, 212, 92, 0.72)' : 'rgba(116, 234, 255, 0.72)');
      glow.addColorStop(1, 'rgba(255, 212, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -16 + bob, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(kind === 'sate' ? '🍢' : '🧋', 0, -6 + bob);
    }

    ctx.restore();
  }

  private drawPlayerRearScooter(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    liveryId: ScooterLiveryId,
    lean: number,
    boosting: boolean,
    esTeh: boolean,
    stunned: boolean,
    tod: TimeOfDay,
    tSec: number,
    scale: number
  ): void {
    const liv = SCOOTER_LIVERIES[liveryId] ?? SCOOTER_LIVERIES.cream;
    const vib = Math.sin(tSec * 28) * 1.1;
    ctx.save();
    ctx.translate(x, y + vib);
    ctx.scale(scale, scale);
    ctx.rotate(lean);

    // Night headlight beam projecting ahead onto the road!
    if (tod === 'night' || tod === 'dusk') {
      const beam = ctx.createLinearGradient(0, -26, 0, -145);
      beam.addColorStop(0, tod === 'night' ? 'rgba(255, 240, 168, 0.45)' : 'rgba(255, 232, 150, 0.2)');
      beam.addColorStop(1, 'rgba(255, 230, 140, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-12, -26);
      ctx.lineTo(12, -26);
      ctx.lineTo(44, -145);
      ctx.lineTo(-44, -145);
      ctx.closePath();
      ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(18, 12, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nitro exhaust flame
    if (boosting) {
      const flameH = 22 + Math.sin(tSec * 40) * 7;
      ctx.fillStyle = '#55e1ff';
      ctx.beginPath();
      ctx.moveTo(-8, 8);
      ctx.lineTo(8, 8);
      ctx.lineTo(0, 8 + flameH);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff394';
      ctx.beginPath();
      ctx.moveTo(-4, 8);
      ctx.lineTo(4, 8);
      ctx.lineTo(0, 8 + flameH * 0.65);
      ctx.closePath();
      ctx.fill();
    } else if (esTeh) {
      ctx.strokeStyle = 'rgba(130, 235, 255, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -18, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rear Tire
    ctx.fillStyle = '#221f1e';
    ctx.beginPath();
    ctx.roundRect(-7, -2, 14, 16, 4);
    ctx.fill();

    // Scooter Rear Body (livery!)
    ctx.fillStyle = liv.shade;
    ctx.beginPath();
    ctx.roundRect(-20, -24, 40, 26, 12);
    ctx.fill();
    ctx.fillStyle = liv.body;
    ctx.beginPath();
    ctx.roundRect(-18, -26, 36, 22, 10);
    ctx.fill();
    // Accent stripe & taillight
    ctx.fillStyle = liv.accent;
    ctx.fillRect(-16, -14, 32, 3);
    ctx.fillStyle = '#ff4444';
    ctx.beginPath();
    ctx.roundRect(-6, -19, 12, 6, 3);
    ctx.fill();

    // Handlebars & Mirrors
    ctx.fillStyle = '#3b332f';
    ctx.fillRect(-22, -40, 44, 4);
    ctx.fillStyle = '#dcebf5';
    ctx.beginPath();
    ctx.arc(-20, -45, 3.5, 0, Math.PI * 2);
    ctx.arc(20, -45, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Rider Torso & Cute Retro Helmet
    ctx.fillStyle = '#4c6e8f';
    ctx.beginPath();
    ctx.roundRect(-12, -44, 24, 20, 7);
    ctx.fill();
    ctx.fillStyle = liv.accent === '#35271f' ? '#fff3d6' : liv.body;
    ctx.beginPath();
    ctx.arc(0, -52, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#36241a';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (stunned) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫', Math.sin(tSec * 14) * 10, -68);
    }

    ctx.restore();
  }

  private updateHud(): void {
    const pctSelf = Math.min(100, (this.distance / TOTAL_DISTANCE_M) * 100);
    const pctOpp = Math.min(100, (this.ghostDist / TOTAL_DISTANCE_M) * 100);
    this.progressSelfMarker.style.left = `${pctSelf.toFixed(1)}%`;
    this.progressOppMarker.style.left = `${pctOpp.toFixed(1)}%`;
    this.progressFillSelf.style.width = `${pctSelf.toFixed(1)}%`;

    this.hudDistEl.textContent = `${Math.floor(this.distance)}m / ${TOTAL_DISTANCE_M}m`;
    const kmh = Math.round(this.speed * 2.4);
    this.hudSpeedEl.textContent = `${kmh} km/h`;

    const nitroReady = this.nitro >= 100 && this.nitroTimer <= 0 && this.phase === 'racing';
    this.nitroBtn.disabled = !nitroReady;
    this.nitroBtn.classList.toggle('ready', nitroReady);
    this.nitroBtn.classList.toggle('active-boost', this.nitroTimer > 0);
    this.nitroBarFill.style.width = `${this.nitroTimer > 0 ? Math.round((this.nitroTimer / NITRO_DURATION_S) * 100) : Math.round(this.nitro)}%`;
    const labelEl = this.nitroBtn.querySelector('.sd-nitro-label');
    if (labelEl) {
      if (this.nitroTimer > 0) {
        labelEl.textContent = `🔥 ${PARTY_TEXT.scooterNitroBtn()}!`;
      } else if (nitroReady) {
        labelEl.textContent = `⚡ ${PARTY_TEXT.scooterNitroBtn()}!`;
      } else {
        labelEl.textContent = PARTY_TEXT.scooterNitroCharging(Math.round(this.nitro));
      }
    }
  }
}
