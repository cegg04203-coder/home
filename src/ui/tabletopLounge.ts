import { PARTY_TEXT, tx } from '../i18n';
import type { EmoteId } from '../types';

export type LoungeThemeId = 'emerald' | 'midnight' | 'burgundy';
export type LoungeOpponentMood = 'idle' | 'thinking' | 'locked' | 'happy' | 'smirk' | 'shock';

const THEME_STORAGE_KEY = 'villa_tabletop_lounge_theme';
const AVATAR_STORAGE_KEY = 'villa_tabletop_partner_avatar';

const activeLounges = new Set<TabletopLounge>();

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

function loadStoredPartnerAvatar(): string | null {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (raw && raw.startsWith('data:image/')) return raw;
  } catch {
    // ignore
  }
  return null;
}

function saveStoredPartnerAvatar(dataUrl: string | null): void {
  try {
    if (!dataUrl) localStorage.removeItem(AVATAR_STORAGE_KEY);
    else localStorage.setItem(AVATAR_STORAGE_KEY, dataUrl);
  } catch {
    // ignore
  }
}

let sharedTheme: LoungeThemeId = loadStoredTheme();
let sharedPartnerAvatar: string | null = loadStoredPartnerAvatar();

export interface TabletopLoungeOptions {
  id: string;
  title: string;
  perspective?: 'board' | 'flat';
  extraClass?: string;
  onExit: () => void;
  onEmote?: (emote: EmoteId) => void;
  onThemeChange?: (theme: LoungeThemeId) => void;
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
  public readonly boardSlotEl: HTMLDivElement;
  public readonly winBannerEl: HTMLDivElement;
  public readonly underTableSlotEl: HTMLDivElement;
  public readonly bottomStatusEl: HTMLDivElement;
  public readonly bottomActionsEl: HTMLDivElement;

  private readonly exitBtn: HTMLButtonElement;
  private readonly opponentZoneEl: HTMLDivElement;
  private readonly silhouetteEl: HTMLDivElement;
  private readonly avatarImgEl: HTMLImageElement;
  private readonly avatarMonogramEl: HTMLSpanElement;
  private readonly opponentNameEl: HTMLSpanElement;
  private readonly opponentStatusEl: HTMLSpanElement;
  private readonly reactionBubbleEl: HTMLDivElement;
  private readonly fxLayerEl: HTMLDivElement;
  private readonly spotlightEl: HTMLDivElement;
  private readonly avatarInputEl: HTMLInputElement;

  private opts: TabletopLoungeOptions;
  private isOpen = false;
  private baseMood: LoungeOpponentMood = 'idle';
  private baseStatusText = '';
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

        <!-- Opposite Player Presence (Non-Pixel Sculpted Silhouette / Real Avatar) -->
        <section class="tl-opponent-zone mood-idle" data-tl-opponent-zone>
          <div class="tl-silhouette-wrap" data-tl-silhouette>
            <svg class="tl-silhouette-svg" viewBox="0 0 220 96" aria-hidden="true">
              <defs>
                <linearGradient id="${opts.id}-rim" x1="50%" y1="0%" x2="50%" y2="100%">
                  <stop offset="0%" stop-color="rgba(255,228,175,0.62)"/>
                  <stop offset="36%" stop-color="rgba(168,128,84,0.22)"/>
                  <stop offset="100%" stop-color="rgba(14,10,8,0.94)"/>
                </linearGradient>
                <radialGradient id="${opts.id}-body" cx="50%" cy="22%" r="68%">
                  <stop offset="0%" stop-color="#352822"/>
                  <stop offset="65%" stop-color="#181210"/>
                  <stop offset="100%" stop-color="#0b0807"/>
                </radialGradient>
              </defs>
              <!-- Soft pendant rim aura -->
              <ellipse cx="110" cy="40" rx="56" ry="30" fill="rgba(255,214,142,0.09)"/>
              <!-- Shoulders & torso silhouette -->
              <path d="M40,96 C46,66 68,54 110,54 C152,54 174,66 180,96 Z" fill="url(#${opts.id}-body)" stroke="url(#${opts.id}-rim)" stroke-width="1.6"/>
              <!-- Head silhouette -->
              <ellipse cx="110" cy="30" rx="18" ry="21" fill="url(#${opts.id}-body)" stroke="url(#${opts.id}-rim)" stroke-width="1.6"/>
              <!-- Subtle rested hands on far table edge -->
              <ellipse class="tl-hand left" cx="62" cy="88" rx="14" ry="7" fill="#1e1613" stroke="rgba(240,202,142,0.34)" stroke-width="1.2"/>
              <ellipse class="tl-hand right" cx="158" cy="88" rx="14" ry="7" fill="#1e1613" stroke="rgba(240,202,142,0.34)" stroke-width="1.2"/>
            </svg>
            <button type="button" class="tl-avatar-medallion" data-tl-avatar-btn title="${PARTY_TEXT.loungeAvatarTip()}">
              <img class="tl-avatar-img hidden" data-tl-avatar-img alt="" />
              <span class="tl-avatar-mono" data-tl-avatar-mono>✦</span>
            </button>
            <input type="file" accept="image/*" class="hidden" data-tl-avatar-input />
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
    this.boardSlotEl = this.overlay.querySelector('[data-tl-board]')!;
    this.winBannerEl = this.overlay.querySelector('[data-tl-win]')!;
    this.underTableSlotEl = this.overlay.querySelector('[data-tl-under]')!;
    this.bottomStatusEl = this.overlay.querySelector('[data-tl-bottom-status]')!;
    this.bottomActionsEl = this.overlay.querySelector('[data-tl-bottom-actions]')!;

    this.exitBtn = this.overlay.querySelector('[data-tl-exit]')!;
    this.opponentZoneEl = this.overlay.querySelector('[data-tl-opponent-zone]')!;
    this.silhouetteEl = this.overlay.querySelector('[data-tl-silhouette]')!;
    this.avatarImgEl = this.overlay.querySelector('[data-tl-avatar-img]')!;
    this.avatarMonogramEl = this.overlay.querySelector('[data-tl-avatar-mono]')!;
    this.opponentNameEl = this.overlay.querySelector('[data-tl-opp-name]')!;
    this.opponentStatusEl = this.overlay.querySelector('[data-tl-opp-status]')!;
    this.reactionBubbleEl = this.overlay.querySelector('[data-tl-reaction]')!;
    this.fxLayerEl = this.overlay.querySelector('[data-tl-fx]')!;
    this.spotlightEl = this.overlay.querySelector(`#${opts.id}-spotlight`)!;
    this.avatarInputEl = this.overlay.querySelector('[data-tl-avatar-input]')!;

    this.titleEl.textContent = opts.title;
    this.syncThemeUI();
    this.syncAvatarUI();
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

    const avatarBtn = this.overlay.querySelector<HTMLButtonElement>('[data-tl-avatar-btn]');
    avatarBtn?.addEventListener('click', () => {
      this.avatarInputEl.click();
    });
    this.avatarInputEl.addEventListener('change', () => {
      const file = this.avatarInputEl.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const raw = typeof reader.result === 'string' ? reader.result : null;
        if (!raw) return;
        // Downscale avatar gently into a tiny crisp circular JPEG for localStorage safety
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = 128;
          c.height = 128;
          const ctx = c.getContext('2d');
          if (ctx) {
            const side = Math.min(img.width, img.height);
            const sx = (img.width - side) * 0.5;
            const sy = (img.height - side) * 0.5;
            ctx.drawImage(img, sx, sy, side, side, 0, 0, 128, 128);
            const compressed = c.toDataURL('image/jpeg', 0.82);
            sharedPartnerAvatar = compressed;
            saveStoredPartnerAvatar(compressed);
            activeLounges.forEach((l) => l.syncAvatarUI());
          }
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
      this.avatarInputEl.value = '';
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

  private syncAvatarUI(): void {
    if (sharedPartnerAvatar) {
      this.avatarImgEl.src = sharedPartnerAvatar;
      this.avatarImgEl.classList.remove('hidden');
      this.avatarMonogramEl.classList.add('hidden');
    } else {
      this.avatarImgEl.classList.add('hidden');
      this.avatarMonogramEl.classList.remove('hidden');
    }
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
    const av = this.overlay.querySelector<HTMLButtonElement>('[data-tl-avatar-btn]');
    if (av) av.title = PARTY_TEXT.loungeAvatarTip();
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.syncThemeUI();
    this.syncAvatarUI();
    this.refreshLabels();
    this.overlay.classList.remove('hidden');
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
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
    const clean = (name || '✦').trim();
    if (!sharedPartnerAvatar) {
      this.avatarMonogramEl.textContent = clean.slice(0, 1).toUpperCase() || '✦';
    }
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
    // Subtle pulse on silhouette
    this.silhouetteEl.dataset.mood = mood;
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
    this.clearTransientFx();
    activeLounges.delete(this);
    this.overlay.remove();
  }
}

export { tx };
