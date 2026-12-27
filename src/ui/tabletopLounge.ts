import { drawPixelHat, resolveOutfitParts } from '../engine/costumeBaker';
import { PARTY_TEXT, tx } from '../i18n';
import type { CharacterId, CostumeId, EmoteId, OutfitParts, PlayerState } from '../types';

export type LoungeThemeId = 'emerald' | 'midnight' | 'burgundy';
export type LoungeOpponentMood = 'idle' | 'thinking' | 'locked' | 'happy' | 'smirk' | 'shock';

const THEME_STORAGE_KEY = 'villa_tabletop_lounge_theme';

const activeLounges = new Set<TabletopLounge>();

export interface TabletopSpriteProvider {
  getLocalPlayer: () => PlayerState;
  getRemotePlayer: () => PlayerState | null;
  getPreviewSpriteCanvas: (
    character: CharacterId,
    costume: CostumeId,
    parts?: OutfitParts
  ) => HTMLCanvasElement;
}

let sharedSpriteProvider: TabletopSpriteProvider | null = null;

/**
 * Registers the live in-game character sprite provider so every TabletopLounge
 * mini-game renders the real pixel character of the online partner (or default AI partner).
 */
export function registerTabletopSpriteProvider(provider: TabletopSpriteProvider): void {
  sharedSpriteProvider = provider;
  activeLounges.forEach((l) => l.syncPixelAvatar(true));
}

function loadStoredTheme(): LoungeThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'emerald' || raw === 'midnight' || raw === 'burgundy') return raw;
  } catch {
    // ignore storage errors
  }
  return 'emerald';
}

function saveStoredTheme(theme: LoungeThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

let sharedTheme: LoungeThemeId = loadStoredTheme();

export interface TabletopLoungeOptions {
  id: string;
  title: string;
  perspective?: 'board' | 'flat';
  extraClass?: string;
  onExit: () => void;
  onEmote?: (emote: EmoteId) => void;
  onThemeChange?: (theme: LoungeThemeId) => void;
  getLocalPlayer?: () => PlayerState;
  getRemotePlayer?: () => PlayerState | null;
  getPreviewSpriteCanvas?: (
    character: CharacterId,
    costume: CostumeId,
    parts?: OutfitParts
  ) => HTMLCanvasElement;
}

/**
 * Unified "Cinematic Tabletop Lounge" (电影感暗调牌桌 / 轻奢酒廊) full-screen shell.
 * Replaces pixel backdrops & white modal cards across all tabletop/board mini-games.
 */
export class TabletopLounge {
  public readonly overlay: HTMLDivElement;
  public readonly titleEl: HTMLDivElement;
  public readonly topCenterEl: HTMLDivElement;
  public readonly topActionsEl: HTMLDivElement;
  public readonly bannerSlotEl: HTMLDivElement;
  public readonly tableWrapEl: HTMLDivElement;
  public readonly feltSurfaceEl: HTMLDivElement;
  public readonly boardSlotEl: HTMLDivElement;
  public readonly winBannerEl: HTMLDivElement;
  public readonly underTableSlotEl: HTMLDivElement;
  public readonly bottomStatusEl: HTMLDivElement;
  public readonly bottomActionsEl: HTMLDivElement;

  private readonly exitBtn: HTMLButtonElement;
  private readonly opponentZoneEl: HTMLDivElement;
  private readonly pixelAvatarWrapEl: HTMLDivElement;
  private readonly pixelAvatarCanvasEl: HTMLCanvasElement;
  private readonly opponentNameEl: HTMLSpanElement;
  private readonly opponentStatusEl: HTMLSpanElement;
  private readonly reactionBubbleEl: HTMLDivElement;
  private readonly fxLayerEl: HTMLDivElement;
  private readonly spotlightEl: HTMLDivElement;

  private opts: TabletopLoungeOptions;
  private isOpen = false;
  private baseMood: LoungeOpponentMood = 'idle';
  private baseStatusText = '';
  private lastSpriteSignature = '';
  private spriteSyncTimer: number | null = null;
  private reactionTimer: number | null = null;
  private flashTimer: number | null = null;
  private shakeTimer: number | null = null;
  private activeParticleTimers: number[] = [];

  constructor(opts: TabletopLoungeOptions) {
    this.opts = opts;

    this.overlay = document.createElement('div');
    this.overlay.id = opts.id;
    this.overlay.className = `tl-overlay hidden theme-${sharedTheme}${opts.perspective === 'flat' ? ' mode-flat' : ' mode-board'}${opts.extraClass ? ` ${opts.extraClass}` : ''}`;

    this.overlay.innerHTML = `
      <div class="tl-bg-layer"></div>
      <div class="tl-bokeh-layer" aria-hidden="true">
        <span class="tl-bokeh b1"></span>
        <span class="tl-bokeh b2"></span>
        <span class="tl-bokeh b3"></span>
        <span class="tl-bokeh b4"></span>
        <span class="tl-bokeh b5"></span>
      </div>
      <div class="tl-spotlight-cone" id="${opts.id}-spotlight" aria-hidden="true"></div>
      <div class="tl-vignette" aria-hidden="true"></div>

      <div class="tl-shell">
        <!-- Top Glassmorphism Bar -->
        <header class="tl-top-bar">
          <div class="tl-top-left">
            <div class="tl-title-pill" data-tl-title></div>
          </div>
          <div class="tl-top-center" data-tl-top-center></div>
          <div class="tl-top-right">
            <div class="tl-top-actions" data-tl-top-actions></div>
            <div class="tl-theme-switcher" role="group" aria-label="Felt theme">
              <button type="button" class="tl-swatch emerald" data-tl-theme="emerald" title="${PARTY_TEXT.loungeThemeEmerald()}"></button>
              <button type="button" class="tl-swatch midnight" data-tl-theme="midnight" title="${PARTY_TEXT.loungeThemeMidnight()}"></button>
              <button type="button" class="tl-swatch burgundy" data-tl-theme="burgundy" title="${PARTY_TEXT.loungeThemeBurgundy()}"></button>
            </div>
            <button type="button" class="tl-glass-btn exit" data-tl-exit>${PARTY_TEXT.exitTabletop()}</button>
          </div>
        </header>

        <!-- Opposite Player Presence (Real In-Game Pixel Character) -->
        <section class="tl-opponent-zone mood-idle" data-tl-opponent-zone>
          <div class="tl-pixel-avatar-wrap" data-tl-pixel-wrap>
            <div class="tl-pixel-halo" aria-hidden="true"></div>
            <canvas class="tl-pixel-avatar-canvas" width="72" height="86" data-tl-pixel-canvas></canvas>
          </div>

          <div class="tl-opponent-capsule">
            <span class="tl-opp-dot"></span>
            <span class="tl-opp-name" data-tl-opp-name>${PARTY_TEXT.memPracticePartner()}</span>
            <span class="tl-opp-sep">·</span>
            <span class="tl-opp-status" data-tl-opp-status>${PARTY_TEXT.loungeReady()}</span>
          </div>
          <div class="tl-reaction-bubble hidden" data-tl-reaction></div>
        </section>

        <!-- Center Stage: Banner + Curved Walnut/Brass Felt Table -->
        <main class="tl-stage-main">
          <div class="tl-banner-slot" data-tl-banner></div>

          <div class="tl-table-wrap" data-tl-table-wrap>
            <div class="tl-walnut-rail">
              <div class="tl-brass-inlay">
                <div class="tl-felt-surface">
                  <div class="tl-felt-grain" aria-hidden="true"></div>
                  <div class="tl-felt-spot" aria-hidden="true"></div>
                  <div class="tl-perspective-plane">
                    <div class="tl-board-slot" data-tl-board></div>
                  </div>
                  <div class="tl-win-banner hidden" data-tl-win></div>
                  <div class="tl-fx-layer" data-tl-fx aria-hidden="true"></div>
                </div>
              </div>
            </div>
          </div>

          <div class="tl-under-table-slot" data-tl-under></div>
        </main>

        <!-- Bottom Glassmorphism Bar -->
        <footer class="tl-bottom-bar">
          <div class="tl-emote-strip">
            <button type="button" class="tl-emote-btn" data-tl-emote="heart" title="爱心">❤️</button>
            <button type="button" class="tl-emote-btn" data-tl-emote="happy" title="开心">😊</button>
            <button type="button" class="tl-emote-btn" data-tl-emote="coffee" title="干杯">☕</button>
            <button type="button" class="tl-emote-btn" data-tl-emote="music" title="哼歌">🎵</button>
            <button type="button" class="tl-emote-btn" data-tl-emote="sleepy" title="犯困">💤</button>
          </div>
          <div class="tl-bottom-status" data-tl-bottom-status></div>
          <div class="tl-bottom-actions" data-tl-bottom-actions></div>
        </footer>
      </div>
    `;

    this.titleEl = this.overlay.querySelector('[data-tl-title]')!;
    this.topCenterEl = this.overlay.querySelector('[data-tl-top-center]')!;
    this.topActionsEl = this.overlay.querySelector('[data-tl-top-actions]')!;
    this.bannerSlotEl = this.overlay.querySelector('[data-tl-banner]')!;
    this.tableWrapEl = this.overlay.querySelector('[data-tl-table-wrap]')!;
    this.feltSurfaceEl = this.overlay.querySelector('.tl-felt-surface')!;
    this.boardSlotEl = this.overlay.querySelector('[data-tl-board]')!;
    this.winBannerEl = this.overlay.querySelector('[data-tl-win]')!;
    this.underTableSlotEl = this.overlay.querySelector('[data-tl-under]')!;
    this.bottomStatusEl = this.overlay.querySelector('[data-tl-bottom-status]')!;
    this.bottomActionsEl = this.overlay.querySelector('[data-tl-bottom-actions]')!;

    this.exitBtn = this.overlay.querySelector('[data-tl-exit]')!;
    this.opponentZoneEl = this.overlay.querySelector('[data-tl-opponent-zone]')!;
    this.pixelAvatarWrapEl = this.overlay.querySelector('[data-tl-pixel-wrap]')!;
    this.pixelAvatarCanvasEl = this.overlay.querySelector('[data-tl-pixel-canvas]')!;
    this.opponentNameEl = this.overlay.querySelector('[data-tl-opp-name]')!;
    this.opponentStatusEl = this.overlay.querySelector('[data-tl-opp-status]')!;
    this.reactionBubbleEl = this.overlay.querySelector('[data-tl-reaction]')!;
    this.fxLayerEl = this.overlay.querySelector('[data-tl-fx]')!;
    this.spotlightEl = this.overlay.querySelector(`#${opts.id}-spotlight`)!;

    this.titleEl.textContent = opts.title;
    this.syncThemeUI();
    this.syncPixelAvatar(true);
    this.bindEvents();

    activeLounges.add(this);
    document.body.appendChild(this.overlay);
  }

  private bindEvents(): void {
    this.exitBtn.addEventListener('click', () => this.opts.onExit());

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tl-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.tlTheme as LoungeThemeId;
        this.setTheme(theme);
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tl-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const em = btn.dataset.tlEmote as EmoteId;
        this.opts.onEmote?.(em);
        this.spawnFloatingEmote(btn.textContent || '✨');
      });
    });
  }

  public setTheme(theme: LoungeThemeId): void {
    sharedTheme = theme;
    saveStoredTheme(theme);
    activeLounges.forEach((l) => l.syncThemeUI());
    this.opts.onThemeChange?.(theme);
  }

  private syncThemeUI(): void {
    this.overlay.classList.remove('theme-emerald', 'theme-midnight', 'theme-burgundy');
    this.overlay.classList.add(`theme-${sharedTheme}`);
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tl-theme]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tlTheme === sharedTheme);
    });
  }

  /**
   * Renders the real in-game pixel character facing the player across the table.
   * Uses remotePlayer's live synced appearance when online, or the default AI partner when solo.
   */
  public syncPixelAvatar(force = false): void {
    const getLocal = this.opts.getLocalPlayer ?? sharedSpriteProvider?.getLocalPlayer;
    const getRemote = this.opts.getRemotePlayer ?? sharedSpriteProvider?.getRemotePlayer;
    const getSheet = this.opts.getPreviewSpriteCanvas ?? sharedSpriteProvider?.getPreviewSpriteCanvas;
    if (!getSheet) return;

    const local = getLocal?.();
    const remote = getRemote?.() ?? null;

    const partnerChar: CharacterId = remote
      ? remote.outfit
      : local?.outfit === 'milo'
        ? 'lin'
        : 'milo';
    const effectiveCostume: CostumeId = remote
      ? remote.wearingBathrobe
        ? 'white_bathrobe'
        : remote.costume || 'casual_hoodie'
      : 'knit_cardigan';
    const resolvedParts = resolveOutfitParts(
      effectiveCostume,
      remote && !remote.wearingBathrobe ? remote.outfitParts : undefined
    );

    const sig = `${remote ? 'R' : 'S'}:${partnerChar}:${effectiveCostume}:${resolvedParts.hat}:${resolvedParts.top}:${resolvedParts.bottom}:${resolvedParts.shoes}`;
    if (!force && sig === this.lastSpriteSignature) return;
    this.lastSpriteSignature = sig;

    const ctx = this.pixelAvatarCanvasEl.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.pixelAvatarCanvasEl.width, this.pixelAvatarCanvasEl.height);
    ctx.imageSmoothingEnabled = false;

    const sheet = getSheet(partnerChar, effectiveCostume, resolvedParts);
    if (!sheet || sheet.width === 0 || sheet.height === 0) return;

    // Row 0, Col 0 is the crisp front-facing (South) standing/looking-at-you sprite frame (64x80)
    // Centered at x=4, y=6 inside 72x86 canvas so wide hats (straw_hat) & tall hats (dino_hood) never clip
    ctx.drawImage(sheet, 0, 0, 64, 80, 4, 6, 64, 80);
    if (resolvedParts.hat !== 'none') {
      drawPixelHat(ctx, resolvedParts.hat, 36, 17, 1);
    }

    this.pixelAvatarWrapEl.dataset.partner = remote ? 'remote' : 'ai';
  }

  public setTitle(title: string): void {
    this.titleEl.textContent = title;
  }

  public refreshLabels(): void {
    this.exitBtn.textContent = PARTY_TEXT.exitTabletop();
    const em = this.overlay.querySelector<HTMLButtonElement>('[data-tl-theme="emerald"]');
    const md = this.overlay.querySelector<HTMLButtonElement>('[data-tl-theme="midnight"]');
    const bg = this.overlay.querySelector<HTMLButtonElement>('[data-tl-theme="burgundy"]');
    if (em) em.title = PARTY_TEXT.loungeThemeEmerald();
    if (md) md.title = PARTY_TEXT.loungeThemeMidnight();
    if (bg) bg.title = PARTY_TEXT.loungeThemeBurgundy();
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.syncThemeUI();
    this.syncPixelAvatar(true);
    this.refreshLabels();
    this.overlay.classList.remove('hidden');
    if (this.spriteSyncTimer === null) {
      this.spriteSyncTimer = window.setInterval(() => {
        if (this.isOpen) this.syncPixelAvatar(false);
      }, 800);
    }
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.spriteSyncTimer !== null) {
      window.clearInterval(this.spriteSyncTimer);
      this.spriteSyncTimer = null;
    }
    this.overlay.classList.add('hidden');
    this.clearTransientFx();
  }

  public clearTransientFx(): void {
    if (this.reactionTimer !== null) {
      window.clearTimeout(this.reactionTimer);
      this.reactionTimer = null;
    }
    if (this.flashTimer !== null) {
      window.clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    if (this.shakeTimer !== null) {
      window.clearTimeout(this.shakeTimer);
      this.shakeTimer = null;
    }
    for (const tid of this.activeParticleTimers) {
      window.clearTimeout(tid);
    }
    this.activeParticleTimers = [];
    this.reactionBubbleEl.classList.add('hidden');
    this.spotlightEl.classList.remove('flash-red', 'flash-gold', 'flash-cyan');
    this.tableWrapEl.classList.remove('tl-shake-hard', 'tl-glow-gold', 'tl-glow-cyan', 'tl-glow-red');
    this.fxLayerEl.innerHTML = '';
  }

  public setOpponent(name: string, mood: LoungeOpponentMood, statusText: string): void {
    this.opponentNameEl.textContent = name || PARTY_TEXT.memPracticePartner();
    this.syncPixelAvatar(false);
    this.baseMood = mood;
    this.baseStatusText = statusText || PARTY_TEXT.loungeReady();
    if (this.reactionTimer === null) {
      this.applyMoodClass(mood);
      this.opponentStatusEl.textContent = this.baseStatusText;
    }
  }

  public triggerReaction(mood: LoungeOpponentMood, text: string, durationMs = 2200): void {
    if (this.reactionTimer !== null) {
      window.clearTimeout(this.reactionTimer);
    }
    this.applyMoodClass(mood);
    if (text) {
      this.reactionBubbleEl.textContent = text;
      this.reactionBubbleEl.classList.remove('hidden');
      this.reactionBubbleEl.classList.remove('pop');
      void this.reactionBubbleEl.offsetWidth;
      this.reactionBubbleEl.classList.add('pop');
    }
    this.reactionTimer = window.setTimeout(() => {
      this.reactionTimer = null;
      this.reactionBubbleEl.classList.add('hidden');
      this.applyMoodClass(this.baseMood);
      this.opponentStatusEl.textContent = this.baseStatusText || PARTY_TEXT.loungeReady();
    }, durationMs);
  }

  private applyMoodClass(mood: LoungeOpponentMood): void {
    this.opponentZoneEl.classList.remove(
      'mood-idle',
      'mood-thinking',
      'mood-locked',
      'mood-happy',
      'mood-smirk',
      'mood-shock'
    );
    this.opponentZoneEl.classList.add(`mood-${mood}`);
    // Subtle mood data attribute on pixel avatar wrap
    this.pixelAvatarWrapEl.dataset.mood = mood;
  }

  public flashSpotlight(color: 'red' | 'gold' | 'cyan', durationMs = 760): void {
    if (this.flashTimer !== null) window.clearTimeout(this.flashTimer);
    this.spotlightEl.classList.remove('flash-red', 'flash-gold', 'flash-cyan');
    this.tableWrapEl.classList.remove('tl-glow-red', 'tl-glow-gold', 'tl-glow-cyan');
    void this.spotlightEl.offsetWidth;
    this.spotlightEl.classList.add(`flash-${color}`);
    this.tableWrapEl.classList.add(`tl-glow-${color}`);
    this.flashTimer = window.setTimeout(() => {
      this.flashTimer = null;
      this.spotlightEl.classList.remove('flash-red', 'flash-gold', 'flash-cyan');
      this.tableWrapEl.classList.remove('tl-glow-red', 'tl-glow-gold', 'tl-glow-cyan');
    }, durationMs);
  }

  public shakeTable(durationMs = 500): void {
    if (this.shakeTimer !== null) window.clearTimeout(this.shakeTimer);
    this.tableWrapEl.classList.remove('tl-shake-hard');
    void this.tableWrapEl.offsetWidth;
    this.tableWrapEl.classList.add('tl-shake-hard');
    this.shakeTimer = window.setTimeout(() => {
      this.shakeTimer = null;
      this.tableWrapEl.classList.remove('tl-shake-hard');
    }, durationMs);
  }

  public spawnBurst(kind: 'gold' | 'boom' | 'heart' | 'cyan', count = 16): void {
    const palette =
      kind === 'boom'
        ? ['#ff6b4a', '#ffb84d', '#ff3b30', '#ffe680']
        : kind === 'cyan'
          ? ['#66e0ff', '#a8f0ff', '#ffffff', '#7eb8ff']
          : kind === 'heart'
            ? ['#ff7ea5', '#ffd180', '#ffb3c6']
            : ['#ffe28a', '#f5c25b', '#fff5d1', '#ffad5c'];

    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'tl-fx-particle';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = 42 + Math.random() * 115;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - (kind === 'gold' ? 24 : 0);
      p.style.left = `${44 + Math.random() * 12}%`;
      p.style.top = `${44 + Math.random() * 12}%`;
      p.style.background = palette[i % palette.length];
      p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
      p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
      this.fxLayerEl.appendChild(p);
      const tid = window.setTimeout(() => {
        p.remove();
        this.activeParticleTimers = this.activeParticleTimers.filter((t) => t !== tid);
      }, 780);
      this.activeParticleTimers.push(tid);
    }
  }

  public spawnFloatingEmote(emoji: string): void {
    const el = document.createElement('span');
    el.className = 'tl-float-emote';
    el.textContent = emoji;
    el.style.left = `${42 + Math.random() * 16}%`;
    this.fxLayerEl.appendChild(el);
    const tid = window.setTimeout(() => {
      el.remove();
      this.activeParticleTimers = this.activeParticleTimers.filter((t) => t !== tid);
    }, 1050);
    this.activeParticleTimers.push(tid);
  }

  public destroy(): void {
    if (this.spriteSyncTimer !== null) {
      window.clearInterval(this.spriteSyncTimer);
      this.spriteSyncTimer = null;
    }
    this.clearTransientFx();
    activeLounges.delete(this);
    this.overlay.remove();
  }
}

export { tx };
