import { tx } from '../../i18n';
import type { CharacterId, CostumeId, OutfitParts } from '../../types';
import {
  emptyTxInput,
  loadTongxinStars,
  TongxinWorld,
  type TxInput,
} from './tongxinEngine';
import {
  TONGXIN_LEVELS,
  TX_WORLD_H,
  TX_WORLD_W,
  type TongxinAiMode,
  type TongxinBgTheme,
  type TongxinPlayerId,
} from './tongxinLevels';
import { TongxinRenderer, type TxSpriteInfo } from './tongxinRenderer';
import type { PartyGameHooks, PartyGameMsg, TongxinStatePacket } from './types';

const BG_STORAGE_KEY = 'villa150_tongxin_bg_v1';

/** Tiny zero-asset Web Audio synth for cozy gamelan/wood/bounce feedback */
class TxSfx {
  private ctx: AudioContext | null = null;
  private muted = false;
  private pentatonic = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
  private twangIdx = 0;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    vol: number,
    type: OscillatorType = 'triangle',
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public jump(isP2: boolean, boost = false): void {
    const base = isP2 ? 265 : 225;
    if (boost) {
      this.tone(base * 1.15, base * 3.1, 0.22, 0.11, 'triangle');
      this.tone(base * 2.1, base * 3.8, 0.18, 0.06, 'sine', 0.03);
    } else {
      this.tone(base, base * 1.95, 0.15, 0.085, 'triangle');
    }
  }
  public land(intensity: number): void {
    this.tone(115 + intensity * 35, 48, 0.09, Math.min(0.11, 0.04 + intensity * 0.07), 'sine');
  }
  public anchor(active: boolean): void {
    this.tone(active ? 150 : 196, active ? 76 : 132, 0.09, active ? 0.08 : 0.035, 'sine');
  }
  public ropeTwang(tension: number): void {
    const f = this.pentatonic[this.twangIdx++ % this.pentatonic.length] * (0.72 + tension * 0.45);
    this.tone(f * 1.04, f, 0.34, Math.min(0.1, 0.03 + tension * 0.07), 'triangle');
  }
  public orbBounce(combo: number): void {
    const f = this.pentatonic[Math.min(this.pentatonic.length - 1, Math.max(0, combo))] * 1.5;
    this.tone(f, f, 0.38, 0.1, 'sine');
    this.tone(f * 2.5, f * 2.5, 0.22, 0.035, 'triangle');
  }
  public switchHit(): void {
    this.tone(523.25, 523.25, 0.25, 0.09, 'sine', 0);
    this.tone(659.25, 659.25, 0.28, 0.09, 'sine', 0.06);
    this.tone(783.99, 783.99, 0.36, 0.1, 'triangle', 0.12);
  }
  public plate(pressed: boolean): void {
    this.tone(pressed ? 240 : 180, pressed ? 310 : 140, 0.08, 0.06, 'square');
  }
  public gateOpen(): void {
    [293.66, 392.0, 493.88].forEach((f, i) => this.tone(f, f * 1.02, 0.3, 0.075, 'triangle', i * 0.06));
  }
  public tileCrack(): void {
    this.tone(185, 110, 0.07, 0.06, 'sawtooth');
  }
  public tileBreak(): void {
    this.tone(130, 52, 0.18, 0.09, 'sawtooth');
  }
  public star(count: number): void {
    const base = 523.25 + count * 65;
    this.tone(base, base * 1.25, 0.2, 0.095, 'sine');
    this.tone(base * 1.5, base * 1.5, 0.3, 0.07, 'triangle', 0.06);
  }
  public rescue(): void {
    [392, 493.88, 587.33, 783.99].forEach((f, i) => this.tone(f, f, 0.36, 0.075, 'sine', i * 0.05));
  }
  public seesawLaunch(): void {
    this.tone(180, 620, 0.24, 0.11, 'triangle');
  }
  public victory(): void {
    [293.66, 369.99, 440, 587.33, 739.99].forEach((f, i) =>
      this.tone(f, f, 1.1, 0.085, i === 0 ? 'triangle' : 'sine', i * 0.09)
    );
  }
}

function loadSavedBgTheme(): TongxinBgTheme {
  try {
    const v = localStorage.getItem(BG_STORAGE_KEY);
    return v === 'borobudur' ? 'borobudur' : 'pixel_villa';
  } catch {
    return 'pixel_villa';
  }
}

function saveBgTheme(t: TongxinBgTheme): void {
  try {
    localStorage.setItem(BG_STORAGE_KEY, t);
  } catch {
    // ignore
  }
}

export class TongxinGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private shellEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private world: TongxinWorld;
  private renderer: TongxinRenderer;
  private sfx = new TxSfx();

  // HUD refs
  private levelPillEl!: HTMLButtonElement;
  private netBadgeEl!: HTMLSpanElement;
  private starsHudEl!: HTMLSpanElement;
  private aiBtnEl!: HTMLButtonElement;
  private bgBtnEl!: HTMLButtonElement;
  private menuBtnEl!: HTMLButtonElement;
  private rotateBtnEl!: HTMLButtonElement;
  private lobbyEl!: HTMLDivElement;
  private menuPopEl!: HTMLDivElement;
  private winBarEl!: HTMLDivElement;
  private hintToastEl!: HTMLDivElement;
  private lrSliderEl!: HTMLDivElement;
  private btnLeftEl!: HTMLDivElement;
  private btnRightEl!: HTMLDivElement;
  private btnJumpEl!: HTMLButtonElement;
  private btnAnchorEl!: HTMLButtonElement;

  public openState = false;
  private phase: 'lobby' | 'playing' | 'won' = 'lobby';
  private levelIndex = 0;
  private bgTheme: TongxinBgTheme = loadSavedBgTheme();
  private aiMode: TongxinAiMode = 'smart';
  private cssRotated = false;
  private menuOpen = false;
  private gameId = `tx_${Date.now()}`;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastNetSendMs = 0;
  private lastOrbSyncMs = 0;
  private stateSeq = 0;
  private winAutoTimer = 0;

  // Input state
  private keys = new Set<string>();
  private jumpEdge = false;
  private touchLeft = false;
  private touchRight = false;
  private touchJump = false;
  private touchAnchor = false;
  private lrPointerId: number | null = null;
  private jumpPointerId: number | null = null;
  private anchorPointerId: number | null = null;

  // Remote interpolation
  private remoteState: {
    hasData: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    grounded: boolean;
    anchored: boolean;
    dangling: boolean;
    emote: string;
    lastAt: number;
  } = {
    hasData: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    anchored: false,
    dangling: false,
    emote: '',
    lastAt: 0,
  };

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.world = new TongxinWorld(0, {
      onJump: (isP2, boost) => this.sfx.jump(isP2, boost),
      onLand: (i) => this.sfx.land(i),
      onAnchor: (a) => this.sfx.anchor(a),
      onRopeTwang: (t) => this.sfx.ropeTwang(t),
      onOrbBounce: (c) => this.sfx.orbBounce(c),
      onSwitchHit: () => {
        this.sfx.switchHit();
        this.hooks.onPlayComboChord(2);
      },
      onPlateToggle: (pr) => this.sfx.plate(pr),
      onGateOpen: () => this.sfx.gateOpen(),
      onTileCrack: () => this.sfx.tileCrack(),
      onTileBreak: () => this.sfx.tileBreak(),
      onStarCollect: (cnt) => {
        this.sfx.star(cnt);
        this.updateHud();
      },
      onRescue: () => this.sfx.rescue(),
      onSeesawLaunch: () => this.sfx.seesawLaunch(),
      onVictory: () => {
        this.sfx.victory();
        this.hooks.onPlayCelebration();
        this.hooks.onCelebrationBurst();
        this.onLevelWon();
      },
    });

    this.world.onWorldEvent = (ev) => {
      if (this.isOnlineHost()) {
        this.hooks.sendPacket({
          game: 'tongxin',
          k: 'event',
          gameId: this.gameId,
          levelIndex: this.levelIndex,
          eventKind: ev.kind,
          targetId: ev.id,
          stars: ev.stars,
        });
      }
    };

    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay tx-overlay hidden';
    this.overlay.id = 'tongxin-modal';
    this.overlay.innerHTML = this.buildMarkup();
    document.body.appendChild(this.overlay);

    this.shellEl = this.overlay.querySelector('#tx-shell')!;
    this.canvas = this.overlay.querySelector('#tx-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.renderer = new TongxinRenderer(this.ctx, (c, co, pa) =>
      this.hooks.getPreviewSpriteCanvas?.(c, co, pa)
    );
    this.renderer.setTheme(this.bgTheme);

    this.bindElements();
    this.bindEvents();
  }

  public isActiveMatch(): boolean {
    return this.openState && this.phase === 'playing';
  }

  private buildMarkup(): string {
    return `
      <div class="tx-viewport-shell" id="tx-shell">
        <div class="tx-stage-wrap">
          <canvas id="tx-canvas" width="${TX_WORLD_W}" height="${TX_WORLD_H}"></canvas>

          <!-- Compact Top HUD: scrollable status strip + pinned rotate/menu/exit -->
          <div class="tx-hud-top">
            <div class="tx-hud-scroll">
              <div class="tx-hud-left">
                <button type="button" class="tx-pill-btn level" id="tx-level-pill">第 1 关</button>
                <span class="tx-net-badge solo" id="tx-net-badge">AI</span>
                <span class="tx-stars-pill" id="tx-stars-hud">☆☆☆</span>
              </div>
              <div class="tx-hud-right">
                <button type="button" class="tx-pill-btn" id="tx-ai-btn">🤖 智能协同</button>
                <button type="button" class="tx-pill-btn" id="tx-bg-btn">🏡 像素</button>
              </div>
            </div>
            <div class="tx-hud-fixed">
              <button type="button" class="tx-pill-btn rotate" id="tx-rotate-btn" title="${tx('横屏', 'Lanskap')}">${tx('🔄 横屏', '🔄 Lanskap')}</button>
              <button type="button" class="tx-pill-btn icon" id="tx-menu-btn" title="${tx('菜单', 'Menu')}">☰</button>
              <button type="button" class="tx-pill-btn exit" id="tx-exit-btn" title="${tx('退出', 'Keluar')}">✕</button>
            </div>
          </div>

          <!-- Level hint strip -->
          <div class="tx-hint-strip hidden" id="tx-hint-strip"></div>

          <!-- In-game quick menu popover -->
          <div class="tx-menu-pop hidden" id="tx-menu-pop">
            <div class="tx-menu-title">${tx('快捷菜单', 'Menu Cepat')}</div>
            <div class="tx-menu-row">
              <span>${tx('背景风格', 'Latar')}</span>
              <div class="tx-seg">
                <button type="button" data-tx-bg="pixel_villa">🏡 ${tx('像素别墅', 'Vila')}</button>
                <button type="button" data-tx-bg="borobudur">🏛️ ${tx('婆罗浮屠', 'Candi')}</button>
              </div>
            </div>
            <div class="tx-menu-row">
              <span>${tx('AI 搭档', 'AI')}</span>
              <div class="tx-seg">
                <button type="button" data-tx-ai="smart">🤖</button>
                <button type="button" data-tx-ai="anchor">⚓</button>
                <button type="button" data-tx-ai="follow">🪂</button>
              </div>
            </div>
            <div class="tx-menu-actions">
              <button type="button" class="tx-btn-sm" id="tx-menu-reset">↺ ${tx('重开本关', 'Ulang')}</button>
              <button type="button" class="tx-btn-sm" id="tx-menu-lobby">≡ ${tx('选关', 'Level')}</button>
            </div>
          </div>

          <!-- Lobby / Level Select Card -->
          <div class="tx-lobby-card" id="tx-lobby-card"></div>

          <!-- Victory Auto-Advance Bar -->
          <div class="tx-win-bar hidden" id="tx-win-bar"></div>

          <!-- Ergonomic Curved Mobile Touch Controls (Zero Extra Buttons: ←/→, 跳, 锚定) -->
          <div class="tx-controls-layer" id="tx-controls-layer">
            <div class="tx-left-slider" id="tx-lr-slider">
              <div class="tx-slider-half left" id="tx-btn-left">←</div>
              <div class="tx-slider-divider"></div>
              <div class="tx-slider-half right" id="tx-btn-right">→</div>
            </div>

            <div class="tx-right-arc">
              <button type="button" class="tx-arc-btn anchor" id="tx-btn-anchor">
                <span class="tx-btn-ico">⚓</span>
                <span class="tx-btn-lbl">${tx('锚定', 'Jangkar')}</span>
              </button>
              <button type="button" class="tx-arc-btn jump" id="tx-btn-jump">
                <span class="tx-btn-ico">⬆</span>
                <span class="tx-btn-lbl">${tx('跳', 'Lompat')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private bindElements(): void {
    this.levelPillEl = this.overlay.querySelector('#tx-level-pill')!;
    this.netBadgeEl = this.overlay.querySelector('#tx-net-badge')!;
    this.starsHudEl = this.overlay.querySelector('#tx-stars-hud')!;
    this.aiBtnEl = this.overlay.querySelector('#tx-ai-btn')!;
    this.bgBtnEl = this.overlay.querySelector('#tx-bg-btn')!;
    this.rotateBtnEl = this.overlay.querySelector('#tx-rotate-btn')!;
    this.menuBtnEl = this.overlay.querySelector('#tx-menu-btn')!;
    this.lobbyEl = this.overlay.querySelector('#tx-lobby-card')!;
    this.menuPopEl = this.overlay.querySelector('#tx-menu-pop')!;
    this.winBarEl = this.overlay.querySelector('#tx-win-bar')!;
    this.hintToastEl = this.overlay.querySelector('#tx-hint-strip')!;
    this.lrSliderEl = this.overlay.querySelector('#tx-lr-slider')!;
    this.btnLeftEl = this.overlay.querySelector('#tx-btn-left')!;
    this.btnRightEl = this.overlay.querySelector('#tx-btn-right')!;
    this.btnJumpEl = this.overlay.querySelector('#tx-btn-jump')!;
    this.btnAnchorEl = this.overlay.querySelector('#tx-btn-anchor')!;
  }

  private bindEvents(): void {
    // Globally disable long-press selection / context menu / callouts
    const prevent = (e: Event) => e.preventDefault();
    this.overlay.addEventListener('contextmenu', prevent);
    this.overlay.addEventListener('selectstart', prevent);

    const padEls: HTMLElement[] = [
      this.lrSliderEl,
      this.btnLeftEl,
      this.btnRightEl,
      this.btnJumpEl,
      this.btnAnchorEl,
    ];
    for (const el of padEls) {
      el.addEventListener('contextmenu', prevent);
      el.addEventListener('selectstart', prevent);
      el.addEventListener('touchstart', prevent, { passive: false });
      el.addEventListener('touchmove', prevent, { passive: false });
      el.addEventListener('touchend', prevent, { passive: false });
    }

    // Bottom-left wide sliding ←/→ control supporting drag-to-reverse & CSS rotation
    const applyLr = (clientX: number, clientY: number) => {
      const ratio = this.mapClientToProgressX(clientX, clientY, this.lrSliderEl);
      const wantLeft = ratio < 0.5;
      this.touchLeft = wantLeft;
      this.touchRight = !wantLeft;
      this.btnLeftEl.classList.toggle('pressed', wantLeft);
      this.btnRightEl.classList.toggle('pressed', !wantLeft);
    };

    this.lrSliderEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sfx.unlock();
      this.lrPointerId = e.pointerId;
      try {
        this.lrSliderEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      applyLr(e.clientX, e.clientY);
    });
    this.lrSliderEl.addEventListener('pointermove', (e) => {
      if (this.lrPointerId !== e.pointerId) return;
      e.preventDefault();
      applyLr(e.clientX, e.clientY);
    });
    const endLr = (e: PointerEvent) => {
      if (this.lrPointerId !== e.pointerId) return;
      this.lrPointerId = null;
      this.touchLeft = false;
      this.touchRight = false;
      this.btnLeftEl.classList.remove('pressed');
      this.btnRightEl.classList.remove('pressed');
    };
    this.lrSliderEl.addEventListener('pointerup', endLr);
    this.lrSliderEl.addEventListener('pointercancel', endLr);

    // Enlarged Jump button
    this.btnJumpEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sfx.unlock();
      this.jumpPointerId = e.pointerId;
      try {
        this.btnJumpEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.touchJump = true;
      this.jumpEdge = true;
      this.btnJumpEl.classList.add('pressed');
    });
    const endJump = (e: PointerEvent) => {
      if (this.jumpPointerId !== e.pointerId) return;
      this.jumpPointerId = null;
      this.touchJump = false;
      this.btnJumpEl.classList.remove('pressed');
    };
    this.btnJumpEl.addEventListener('pointerup', endJump);
    this.btnJumpEl.addEventListener('pointercancel', endJump);

    // Upper-left 45° Anchor / Interact button
    this.btnAnchorEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sfx.unlock();
      this.anchorPointerId = e.pointerId;
      try {
        this.btnAnchorEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.touchAnchor = true;
      this.btnAnchorEl.classList.add('pressed');
    });
    const endAnchor = (e: PointerEvent) => {
      if (this.anchorPointerId !== e.pointerId) return;
      this.anchorPointerId = null;
      this.touchAnchor = false;
      this.btnAnchorEl.classList.remove('pressed');
    };
    this.btnAnchorEl.addEventListener('pointerup', endAnchor);
    this.btnAnchorEl.addEventListener('pointercancel', endAnchor);

    // Top HUD buttons
    this.levelPillEl.addEventListener('click', () => {
      this.sfx.unlock();
      this.hooks.onPlayPop(540);
      this.showLobby();
    });
    this.aiBtnEl.addEventListener('click', () => {
      this.sfx.unlock();
      this.cycleAiMode();
    });
    this.bgBtnEl.addEventListener('click', () => {
      this.sfx.unlock();
      this.setBgTheme(this.bgTheme === 'pixel_villa' ? 'borobudur' : 'pixel_villa', true);
    });
    this.rotateBtnEl.addEventListener('click', () => {
      this.sfx.unlock();
      this.toggleCssRotate();
    });
    this.menuBtnEl.addEventListener('click', () => {
      this.sfx.unlock();
      this.menuOpen = !this.menuOpen;
      this.menuPopEl.classList.toggle('hidden', !this.menuOpen);
      this.syncMenuButtons();
    });
    this.overlay.querySelector('#tx-exit-btn')?.addEventListener('click', () => this.close());

    // Menu actions
    this.menuPopEl.querySelectorAll<HTMLButtonElement>('[data-tx-bg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.txBg as TongxinBgTheme;
        this.setBgTheme(theme, true);
        this.syncMenuButtons();
      });
    });
    this.menuPopEl.querySelectorAll<HTMLButtonElement>('[data-tx-ai]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.aiMode = btn.dataset.txAi as TongxinAiMode;
        this.updateHud();
        this.syncMenuButtons();
        this.hooks.onPlayPop(600);
      });
    });
    this.menuPopEl.querySelector('#tx-menu-reset')?.addEventListener('click', () => {
      this.menuOpen = false;
      this.menuPopEl.classList.add('hidden');
      this.restartLevel(true);
    });
    this.menuPopEl.querySelector('#tx-menu-lobby')?.addEventListener('click', () => {
      this.menuOpen = false;
      this.menuPopEl.classList.add('hidden');
      this.showLobby();
    });

    // Keyboard listeners
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.openState) return;
    const code = e.code;
    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(code)
    ) {
      e.preventDefault();
    }
    this.sfx.unlock();
    if (!this.keys.has(code) && (code === 'Space' || code === 'ArrowUp' || code === 'KeyW')) {
      this.jumpEdge = true;
    }
    this.keys.add(code);
    if (code === 'KeyR' && this.phase === 'playing') {
      this.restartLevel(true);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private mapClientToProgressX(clientX: number, clientY: number, el: HTMLElement): number {
    const rect = el.getBoundingClientRect();
    if (!this.cssRotated) {
      return Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    }
    // When shell is rotated 90deg clockwise, visual X runs along clientY top→bottom
    return Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
  }

  private onViewportChange = (): void => {
    if (!this.openState) return;
    this.updateViewportLayout();
  };

  private tryLockLandscape(): void {
    const lockLandscape = () => {
      try {
        const ori = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
        ori?.lock?.('landscape').catch(() => {
          // Fallback handled by CSS rotation (iOS Safari / WeChat / desktop)
        });
      } catch {
        // ignore unsupported browsers
      }
    };

    const reqFs =
      this.overlay.requestFullscreen?.bind(this.overlay) ??
      (this.overlay as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen?.bind(
        this.overlay
      );
    if (reqFs && !document.fullscreenElement) {
      try {
        const res = reqFs();
        if (res && typeof (res as Promise<void>).then === 'function') {
          (res as Promise<void>).then(() => lockLandscape()).catch(() => lockLandscape());
        } else {
          lockLandscape();
        }
      } catch {
        lockLandscape();
      }
    } else {
      lockLandscape();
    }
  }

  private exitLandscapeFullscreen(): void {
    try {
      const ori = screen.orientation as unknown as { unlock?: () => void };
      ori?.unlock?.();
    } catch {
      // ignore
    }
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  private updateViewportLayout(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPortrait = vh > vw;

    // If the device has rotated natively to landscape, clear CSS rotation to avoid double-rotating
    if (!isPortrait && this.cssRotated) {
      this.cssRotated = false;
    }

    if (this.cssRotated && isPortrait) {
      this.shellEl.classList.add('css-rotated');
      this.shellEl.style.width = `${vh}px`;
      this.shellEl.style.height = `${vw}px`;
    } else {
      this.shellEl.classList.remove('css-rotated');
      this.shellEl.style.width = '';
      this.shellEl.style.height = '';
    }

    this.updateRotateButton();
  }

  private updateRotateButton(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    if (this.cssRotated) {
      this.rotateBtnEl.textContent = tx('↩ 竖屏', '↩ Potret');
      this.rotateBtnEl.title = tx('切回竖屏', 'Kembali Potret');
      this.rotateBtnEl.classList.add('active');
    } else if (isPortrait) {
      this.rotateBtnEl.textContent = tx('🔄 横屏', '🔄 Lanskap');
      this.rotateBtnEl.title = tx('强制横屏', 'Mode Lanskap');
      this.rotateBtnEl.classList.remove('active');
    } else {
      this.rotateBtnEl.textContent = tx('🔄 横屏', '🔄 Lanskap');
      this.rotateBtnEl.title = tx('横屏模式', 'Lanskap');
      this.rotateBtnEl.classList.remove('active');
    }
  }

  private toggleCssRotate(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    if (!this.cssRotated) {
      this.cssRotated = isPortrait;
      this.tryLockLandscape();
      this.hooks.onPlayPop(640);
    } else {
      this.cssRotated = false;
      this.exitLandscapeFullscreen();
      this.hooks.onPlayPop(480);
    }
    this.updateViewportLayout();
  }

  public open(initialLevel?: number): void {
    this.openState = true;
    if (typeof initialLevel === 'number') this.levelIndex = initialLevel;
    this.overlay.classList.remove('hidden');
    this.menuOpen = false;
    this.menuPopEl.classList.add('hidden');
    this.sfx.unlock();

    window.addEventListener('resize', this.onViewportChange);
    window.addEventListener('orientationchange', this.onViewportChange);

    // Auto-apply CSS rotate on narrow portrait touch phones
    const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 680;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (portrait && isTouch && !this.cssRotated) {
      this.cssRotated = true;
    }
    this.updateViewportLayout();

    this.world.loadLevel(this.levelIndex);
    this.showLobby();
    this.startLoop();

    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'tongxin',
        k: 'sync_req',
        gameId: this.gameId,
      });
    }
  }

  public close(): void {
    if (!this.openState) return;
    this.openState = false;
    window.removeEventListener('resize', this.onViewportChange);
    window.removeEventListener('orientationchange', this.onViewportChange);
    this.cssRotated = false;
    this.shellEl.classList.remove('css-rotated');
    this.shellEl.style.width = '';
    this.shellEl.style.height = '';
    this.exitLandscapeFullscreen();
    this.overlay.classList.add('hidden');
    this.stopLoop();
    this.keys.clear();
    this.touchLeft = false;
    this.touchRight = false;
    this.touchJump = false;
    this.touchAnchor = false;
    this.btnLeftEl.classList.remove('pressed');
    this.btnRightEl.classList.remove('pressed');
    this.btnJumpEl.classList.remove('pressed');
    this.btnAnchorEl.classList.remove('pressed');

    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'tongxin',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
  }

  public refreshConnectionState(): void {
    if (!this.openState) return;
    this.updateHud();
    if (this.phase === 'lobby') this.renderLobby();
  }

  public refreshLanguage(): void {
    if (!this.openState) return;
    this.updateHud();
    if (this.phase === 'lobby') this.renderLobby();
  }

  public resyncOnReconnect(): void {
    if (!this.openState || !this.isOnline()) return;
    this.hooks.sendPacket({
      game: 'tongxin',
      k: 'sync_req',
      gameId: this.gameId,
    });
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private isOnlineHost(): boolean {
    return this.isOnline() && this.hooks.getRole() === 'host';
  }

  private isOnlineGuest(): boolean {
    return this.isOnline() && this.hooks.getRole() === 'guest';
  }

  private localPlayerId(): TongxinPlayerId {
    return this.isOnlineGuest() ? 'p2' : 'p1';
  }

  private setBgTheme(theme: TongxinBgTheme, broadcast: boolean): void {
    this.bgTheme = theme;
    saveBgTheme(theme);
    this.renderer.setTheme(theme);
    this.updateHud();
    this.hooks.onPlayPop(580);
    if (this.phase === 'lobby') this.renderLobby();
    if (broadcast && this.isOnline()) {
      this.hooks.sendPacket({
        game: 'tongxin',
        k: 'bg',
        gameId: this.gameId,
        theme,
      });
    }
  }

  private cycleAiMode(): void {
    const order: TongxinAiMode[] = ['smart', 'anchor', 'follow'];
    const idx = order.indexOf(this.aiMode);
    this.aiMode = order[(idx + 1) % order.length];
    this.updateHud();
    this.syncMenuButtons();
    const label =
      this.aiMode === 'smart'
        ? tx('AI：🤖 智能协同', 'AI: Pintar')
        : this.aiMode === 'anchor'
          ? tx('AI：⚓ 原地死锚', 'AI: Jangkar')
          : tx('AI：🪂 主动跟跳', 'AI: Ikuti');
    this.hooks.onToast(label);
    this.hooks.onPlayPop(600);
  }

  private syncMenuButtons(): void {
    this.menuPopEl.querySelectorAll<HTMLButtonElement>('[data-tx-bg]').forEach((b) => {
      b.classList.toggle('active', b.dataset.txBg === this.bgTheme);
    });
    this.menuPopEl.querySelectorAll<HTMLButtonElement>('[data-tx-ai]').forEach((b) => {
      b.classList.toggle('active', b.dataset.txAi === this.aiMode);
    });
  }

  private showLobby(): void {
    this.phase = 'lobby';
    this.winBarEl.classList.add('hidden');
    this.hintToastEl.classList.add('hidden');
    this.lobbyEl.classList.remove('hidden');
    this.renderLobby();
    this.updateHud();
  }

  private startLevel(idx: number, broadcast: boolean): void {
    this.levelIndex = Math.max(0, Math.min(TONGXIN_LEVELS.length - 1, idx));
    this.phase = 'playing';
    this.winAutoTimer = 0;
    this.lobbyEl.classList.add('hidden');
    this.winBarEl.classList.add('hidden');
    this.menuOpen = false;
    this.menuPopEl.classList.add('hidden');
    this.world.loadLevel(this.levelIndex);
    this.remoteState.hasData = false;
    this.updateHud();

    const lv = this.world.level;
    this.hintToastEl.textContent = tx(lv.hintZh, lv.hintId);
    this.hintToastEl.classList.remove('hidden');
    window.setTimeout(() => {
      if (this.phase === 'playing') this.hintToastEl.classList.add('hidden');
    }, 5200);

    if (broadcast && this.isOnline()) {
      this.gameId = `tx_${Date.now()}`;
      this.hooks.sendPacket({
        game: 'tongxin',
        k: 'start',
        gameId: this.gameId,
        levelIndex: this.levelIndex,
        bgTheme: this.bgTheme,
        starterName: this.hooks.getLocalName(),
      });
    }
  }

  private restartLevel(broadcast: boolean): void {
    this.startLevel(this.levelIndex, false);
    if (broadcast && this.isOnline()) {
      this.hooks.sendPacket({
        game: 'tongxin',
        k: 'reset',
        gameId: this.gameId,
        levelIndex: this.levelIndex,
      });
    }
  }

  private onLevelWon(): void {
    this.phase = 'won';
    this.winAutoTimer = 3.2;
    this.renderWinBar();
    this.winBarEl.classList.remove('hidden');
    this.updateHud();
  }

  private renderWinBar(): void {
    const lv = this.world.level;
    const stars = this.world.stats.starsCollected;
    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const hasNext = this.levelIndex < TONGXIN_LEVELS.length - 1;
    const sec = this.world.stats.elapsed.toFixed(1);
    this.winBarEl.innerHTML = `
      <div class="tx-win-title">🎉 ${tx(lv.titleZh, lv.titleId)} · ${tx('通关！', 'Selesai!')}</div>
      <div class="tx-win-stats">
        <span class="tx-win-stars">${starText}</span>
        <span>⏱ ${sec}s</span>
        <span>🤝 ${this.world.stats.rescues}</span>
        <span>⬆ ${this.world.stats.shoulderBoosts}</span>
      </div>
      <div class="tx-win-actions">
        <button type="button" class="tx-btn-sm" id="tx-win-replay">↺ ${tx('再玩一次', 'Ulang')}</button>
        ${
          hasNext
            ? `<button type="button" class="tx-primary-btn" id="tx-win-next">${tx('下一关 →', 'Lanjut →')}</button>`
            : `<button type="button" class="tx-primary-btn" id="tx-win-lobby">${tx('全部通关 · 选关', 'Selesai Semua!')}</button>`
        }
      </div>
    `;
    this.winBarEl.querySelector('#tx-win-replay')?.addEventListener('click', () => {
      this.restartLevel(true);
    });
    this.winBarEl.querySelector('#tx-win-next')?.addEventListener('click', () => {
      this.startLevel(this.levelIndex + 1, true);
    });
    this.winBarEl.querySelector('#tx-win-lobby')?.addEventListener('click', () => {
      this.showLobby();
    });
  }

  private renderLobby(): void {
    const saved = loadTongxinStars();
    const online = this.isOnline();
    const diag = this.hooks.getNetworkDiagnostics?.();
    const netLabel = !online
      ? tx('单人 AI 搭档 · 可随时切模式', 'Mode Solo · AI Siaga')
      : diag?.channel === 'P2P'
        ? tx(`P2P 丝滑联机 · 伙伴：${this.hooks.getPartnerName()}`, `P2P Lancar · ${this.hooks.getPartnerName()}`)
        : diag?.channel === 'CF'
          ? tx(`CF 专属房 · 伙伴：${this.hooks.getPartnerName()}`, `CF Relay · ${this.hooks.getPartnerName()}`)
          : tx(`MQTT 联机 · 伙伴：${this.hooks.getPartnerName()}`, `MQTT · ${this.hooks.getPartnerName()}`);

    const lvCards = TONGXIN_LEVELS.map((lv) => {
      const s = saved[lv.id] ?? 0;
      const starStr = '★'.repeat(s) + '☆'.repeat(3 - s);
      const selected = lv.index === this.levelIndex;
      return `
        <button type="button" class="tx-lv-card ${selected ? 'selected' : ''}" data-lv-idx="${lv.index}">
          <div class="tx-lv-top">
            <span class="tx-lv-name">${tx(lv.titleZh, lv.titleId)}</span>
            <span class="tx-lv-stars">${starStr}</span>
          </div>
          <div class="tx-lv-sub">${tx(lv.subtitleZh, lv.subtitleId)}</div>
        </button>
      `;
    }).join('');

    this.lobbyEl.innerHTML = `
      <div class="tx-lobby-head">
        <h3>🪢 ${tx('同心闯关', 'Tali Kompak')}</h3>
        <span class="tx-lobby-net">${netLabel}</span>
      </div>

      <div class="tx-bg-switch-row">
        <span class="tx-lbl">${tx('背景风格', 'Tema Latar')}：</span>
        <button type="button" class="tx-theme-chip ${this.bgTheme === 'pixel_villa' ? 'active' : ''}" data-pick-bg="pixel_villa">
          🏡 ${tx('像素风别墅场景', 'Vila Piksel')}
        </button>
        <button type="button" class="tx-theme-chip ${this.bgTheme === 'borobudur' ? 'active' : ''}" data-pick-bg="borobudur">
          🏛️ ${tx('婆罗浮屠晨雾遗迹', 'Candi Borobudur')}
        </button>
      </div>

      <div class="tx-lv-grid">${lvCards}</div>

      <div class="tx-lobby-footer">
        <div class="tx-lobby-rules">
          <span>←/→ ${tx('移动/滑向', 'Gerak')}</span>
          <span>⬆ ${tx('跳 / 踩肩高跳', 'Lompat')}</span>
          <span>⚓ ${tx('锚定当支点/拉人', 'Jangkar')}</span>
          <span>🪢 ${tx('拉紧弹球', 'Pantul Bola')}</span>
        </div>
        <button type="button" class="tx-primary-btn" id="tx-start-btn">
          🚀 ${tx(`开始 ${TONGXIN_LEVELS[this.levelIndex].titleZh}`, `Mulai Lv ${this.levelIndex + 1}`)}
        </button>
      </div>
    `;

    this.lobbyEl.querySelectorAll<HTMLButtonElement>('[data-pick-bg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBgTheme(btn.dataset.pickBg as TongxinBgTheme, true);
      });
    });

    this.lobbyEl.querySelectorAll<HTMLButtonElement>('[data-lv-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.levelIndex = Number(btn.dataset.lvIdx);
        this.world.loadLevel(this.levelIndex);
        this.hooks.onPlayPop(580);
        this.renderLobby();
      });
    });

    this.lobbyEl.querySelector('#tx-start-btn')?.addEventListener('click', () => {
      this.sfx.unlock();
      this.hooks.onPlayPop(640);
      this.startLevel(this.levelIndex, true);
    });
  }

  private updateHud(): void {
    const lv = this.world.level;
    this.levelPillEl.textContent = tx(`第 ${lv.index + 1} 关 · ${lv.titleZh.split('·')[1]?.trim() || ''}`, `Lv ${lv.index + 1}`);
    const s = this.world.stats.starsCollected;
    this.starsHudEl.textContent = '★'.repeat(s) + '☆'.repeat(3 - s);

    const online = this.isOnline();
    this.aiBtnEl.classList.toggle('hidden', online);
    this.aiBtnEl.textContent =
      this.aiMode === 'smart'
        ? '🤖 智能协同'
        : this.aiMode === 'anchor'
          ? '⚓ 原地死锚'
          : '🪂 主动跟跳';

    this.bgBtnEl.textContent = this.bgTheme === 'pixel_villa' ? '🏡 像素' : '🏛️ 浮屠';
    this.updateRotateButton();

    const diag = this.hooks.getNetworkDiagnostics?.();
    if (!online) {
      this.netBadgeEl.className = 'tx-net-badge solo';
      this.netBadgeEl.textContent = 'AI';
    } else if (diag?.channel === 'P2P') {
      this.netBadgeEl.className = 'tx-net-badge p2p';
      this.netBadgeEl.textContent = 'P2P';
    } else if (diag?.channel === 'CF') {
      this.netBadgeEl.className = 'tx-net-badge cf';
      this.netBadgeEl.textContent = 'CF';
    } else {
      this.netBadgeEl.className = 'tx-net-badge mqtt';
      this.netBadgeEl.textContent = 'MQTT';
    }
  }

  private getSpriteInfos(): { p1: TxSpriteInfo; p2: TxSpriteInfo } {
    const local = this.hooks.getLocalPlayer?.();
    const remote = this.hooks.getRemotePlayer?.();
    const localChar: CharacterId = local?.outfit ?? 'milo';
    const localCostume: CostumeId = local?.costume ?? 'knit_cardigan';
    const localParts: OutfitParts | undefined = local?.outfitParts;

    if (!this.isOnline()) {
      const aiChar: CharacterId = localChar === 'milo' ? 'lin' : 'milo';
      return {
        p1: {
          character: localChar,
          costume: localCostume,
          parts: localParts,
          label: local?.name || 'P1',
        },
        p2: {
          character: aiChar,
          costume: 'knit_cardigan',
          label: this.world.getP2Badge(),
        },
      };
    }

    const rChar: CharacterId = remote?.outfit ?? (localChar === 'milo' ? 'lin' : 'milo');
    const rCostume: CostumeId = remote?.costume ?? 'knit_cardigan';
    const rParts: OutfitParts | undefined = remote?.outfitParts;

    if (this.isOnlineGuest()) {
      return {
        p1: { character: rChar, costume: rCostume, parts: rParts, label: remote?.name || 'P1' },
        p2: { character: localChar, costume: localCostume, parts: localParts, label: local?.name || 'P2' },
      };
    }
    return {
      p1: { character: localChar, costume: localCostume, parts: localParts, label: local?.name || 'P1' },
      p2: { character: rChar, costume: rCostume, parts: rParts, label: remote?.name || 'P2' },
    };
  }

  private gatherLocalInput(): TxInput {
    const left = this.touchLeft || this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.touchRight || this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const jumpHeld =
      this.touchJump || this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const anchor =
      this.touchAnchor ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyE');
    const jumpPressed = this.jumpEdge;
    this.jumpEdge = false;
    return { left, right, jumpHeld, jumpPressed, anchor };
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      if (!this.openState) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      this.stepFrame(dt, nowMs);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private stepFrame(dt: number, nowMs: number): void {
    const online = this.isOnline();
    const myId = this.localPlayerId();
    const remoteId: TongxinPlayerId | null = online ? (myId === 'p1' ? 'p2' : 'p1') : null;

    // Smoothly interpolate remote player from QoS 0 state packets
    if (remoteId && this.remoteState.hasData) {
      const rp = remoteId === 'p1' ? this.world.p1 : this.world.p2;
      const blend = Math.min(1, dt * 16);
      rp.x += (this.remoteState.x - rp.x) * blend;
      rp.y += (this.remoteState.y - rp.y) * blend;
      rp.vx = this.remoteState.vx;
      rp.vy = this.remoteState.vy;
      rp.facing = this.remoteState.facing;
      rp.grounded = this.remoteState.grounded;
      rp.anchored = this.remoteState.anchored;
      rp.dangling = this.remoteState.dangling;
      if (this.remoteState.emote && rp.emote !== this.remoteState.emote) {
        this.world.showEmote(rp, this.remoteState.emote, 0.9);
      }
    }

    if (this.phase === 'playing') {
      const localIn = this.gatherLocalInput();
      const in1 = myId === 'p1' ? localIn : emptyTxInput();
      const in2 = myId === 'p2' ? localIn : emptyTxInput();

      this.world.step(dt, in1, in2, {
        remotePlayer: remoteId,
        aiFor: online ? null : 'p2',
        aiMode: this.aiMode,
        isAuthority: !this.isOnlineGuest(),
      });

      // Broadcast real-time player state (~22Hz) when online
      if (online && nowMs - this.lastNetSendMs >= 45) {
        this.lastNetSendMs = nowMs;
        const me = myId === 'p1' ? this.world.p1 : this.world.p2;
        this.hooks.sendTongxinState?.({
          gameId: this.gameId,
          slot: this.isOnlineGuest() ? 'guest' : 'host',
          levelIndex: this.levelIndex,
          x: Math.round(me.x * 10) / 10,
          y: Math.round(me.y * 10) / 10,
          vx: Math.round(me.vx),
          vy: Math.round(me.vy),
          facing: me.facing,
          grounded: me.grounded,
          anchored: me.anchored,
          dangling: me.dangling,
          emote: me.emoteTimer > 0 ? me.emote : '',
          seq: ++this.stateSeq,
        });
      }

      // Host broadcasts authoritative orbs periodically
      if (this.isOnlineHost() && this.world.orbs.length > 0 && nowMs - this.lastOrbSyncMs >= 160) {
        this.lastOrbSyncMs = nowMs;
        this.hooks.sendPacket({
          game: 'tongxin',
          k: 'orb_sync',
          gameId: this.gameId,
          levelIndex: this.levelIndex,
          orbs: this.world.orbs.map((o) => ({
            id: o.id,
            x: Math.round(o.x),
            y: Math.round(o.y),
            vx: Math.round(o.vx),
            vy: Math.round(o.vy),
            r: o.r,
            kind: o.kind,
            color: o.color,
            bounces: o.bounces,
            rotation: Number(o.rotation.toFixed(2)),
            vRot: Number(o.vRot.toFixed(2)),
            life: Number(o.life.toFixed(1)),
          })),
        });
      }
    } else if (this.phase === 'won') {
      this.world.step(dt, emptyTxInput(), emptyTxInput(), {
        remotePlayer: remoteId,
        aiFor: null,
        isAuthority: false,
      });
      if (this.winAutoTimer > 0 && this.levelIndex < TONGXIN_LEVELS.length - 1 && !this.isOnlineGuest()) {
        this.winAutoTimer -= dt;
        if (this.winAutoTimer <= 0) {
          this.startLevel(this.levelIndex + 1, true);
        }
      }
    } else {
      // Gentle living background preview while selecting level
      this.world.step(dt, emptyTxInput(), emptyTxInput(), {
        aiFor: null,
        isAuthority: false,
      });
    }

    const sprites = this.getSpriteInfos();
    this.renderer.render(this.world, sprites.p1, sprites.p2);
  }

  public handleRemoteState(pkt: TongxinStatePacket): void {
    if (!this.openState) return;
    if (pkt.levelIndex !== this.levelIndex && this.phase === 'playing') return;
    this.remoteState.hasData = true;
    this.remoteState.x = pkt.x;
    this.remoteState.y = pkt.y;
    this.remoteState.vx = pkt.vx;
    this.remoteState.vy = pkt.vy;
    this.remoteState.facing = pkt.facing;
    this.remoteState.grounded = pkt.grounded;
    this.remoteState.anchored = pkt.anchored;
    this.remoteState.dangling = pkt.dangling;
    this.remoteState.emote = pkt.emote;
    this.remoteState.lastAt = performance.now();
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'tongxin' }>): void {
    switch (msg.k) {
      case 'start': {
        this.gameId = msg.gameId;
        this.bgTheme = msg.bgTheme;
        this.renderer.setTheme(msg.bgTheme);
        if (!this.openState) this.open(msg.levelIndex);
        this.startLevel(msg.levelIndex, false);
        this.hooks.onToast(
          tx(`🪢 ${msg.starterName} 邀请你一起玩「同心闯关」！`, `🪢 ${msg.starterName} mengajak main Tali Kompak!`)
        );
        break;
      }
      case 'reset': {
        if (!this.openState) return;
        this.levelIndex = msg.levelIndex;
        this.startLevel(msg.levelIndex, false);
        break;
      }
      case 'bg': {
        this.setBgTheme(msg.theme, false);
        break;
      }
      case 'orb_sync': {
        if (!this.openState || !this.isOnlineGuest()) return;
        if (msg.levelIndex === this.levelIndex) {
          this.world.applyOrbSync(msg.orbs);
        }
        break;
      }
      case 'event': {
        if (!this.openState || msg.levelIndex !== this.levelIndex) return;
        if (msg.eventKind === 'star' && msg.targetId) {
          const st = this.world.stars.find((s) => s.id === msg.targetId);
          if (st && !st.collected) {
            st.collected = true;
            st.collectAnim = 0;
            this.world.stats.starsCollected = msg.stars ?? this.world.stats.starsCollected + 1;
            this.sfx.star(this.world.stats.starsCollected);
            this.world.spawnSparkBurst(st.x, st.y, '#ffe57a', 16);
            this.updateHud();
          }
        } else if (msg.eventKind === 'switch' && msg.targetId) {
          const sw = this.world.switches.find((s) => s.id === msg.targetId);
          if (sw && !sw.activated) {
            sw.activated = true;
            sw.hitFlash = 1;
            if (sw.exitLamp === 'amber') this.world.lampsLit.amber = true;
            if (sw.exitLamp === 'jade') this.world.lampsLit.jade = true;
            this.sfx.switchHit();
            this.world.spawnSparkBurst(sw.x, sw.y, '#ffe696', 18);
          }
        } else if (msg.eventKind === 'tile_break' && msg.targetId) {
          const ft = this.world.fragileTiles.find((f) => f.id === msg.targetId);
          if (ft && ft.state !== 'broken') {
            ft.state = 'broken';
            ft.timer = 3.0;
            this.sfx.tileBreak();
          }
        } else if (msg.eventKind === 'victory' && !this.world.stats.won) {
          this.world.stats.won = true;
          if (typeof msg.stars === 'number') this.world.stats.starsCollected = msg.stars;
          this.sfx.victory();
          this.hooks.onPlayCelebration();
          this.hooks.onCelebrationBurst();
          this.onLevelWon();
        }
        break;
      }
      case 'sync_req': {
        if (this.isOnlineHost() && this.openState && this.phase === 'playing') {
          this.hooks.sendPacket({
            game: 'tongxin',
            k: 'start',
            gameId: this.gameId,
            levelIndex: this.levelIndex,
            bgTheme: this.bgTheme,
            starterName: this.hooks.getLocalName(),
          });
        }
        break;
      }
      case 'exit': {
        if (this.openState && this.isOnline()) {
          this.hooks.onToast(tx(`${msg.byName} 离开了「同心闯关」`, `${msg.byName} keluar dari Tali Kompak`));
        }
        break;
      }
    }
  }
}
