import { resolveOutfitParts } from '../../engine/costumeBaker';
import { PARTY_TEXT, tx } from '../../i18n';
import { getSystemTimeOfDay } from '../timeOfDay';
import type { CharacterId, CostumeId, OutfitParts, TimeOfDay } from '../../types';
import type {
  PartyGameHooks,
  PartyGameMsg,
  PartySlot,
  PillowDuelFighterState,
  PillowDuelItemKind,
  PillowDuelMoveKind,
  PillowDuelStage,
  PillowStatePacket,
} from './types';

type MatchPhase = 'lobby' | 'round_intro' | 'fighting' | 'round_over' | 'match_over';

interface Fighter {
  slot: PartySlot;
  name: string;
  character: CharacterId;
  costume: CostumeId;
  parts?: OutfitParts;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  state: PillowDuelFighterState;
  stateTime: number;
  hp: number;
  trailHp: number;
  energy: number;
  item: PillowDuelItemKind | null;
  itemCharges: number;
  walkCycle: number;
  dashCooldown: number;
  guardPressedAt: number;
  hitConfirmedThisSwing: boolean;
  hurtFlash: number;
  stunDur: number;
  swingHeavyGiant: boolean;
  parryFlash: number;
  lastRemoteSeq: number;
  invulnTimer: number;
  comboHitsTaken: number;
  squashTimer: number;
  squashKind: 'none' | 'takeoff' | 'land';
  airSlamPlunged: boolean;
  miniThrowCooldown: number;
  miniThrowShake: number;
}

interface BalloonItem {
  id: number;
  kind: PillowDuelItemKind;
  x: number;
  y: number;
  targetY: number;
  swayPhase: number;
  picked: boolean;
}

interface Projectile {
  id: string;
  owner: PartySlot;
  kind: 'slipper' | 'mini_pillow' | 'tornado' | 'cannon';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  spin: number;
  reflected: boolean;
  hitDone: boolean;
}

interface FeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  swayPhase: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'feather' | 'star' | 'puff' | 'ring';
}

interface ComicPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  stroke: string;
  scale: number;
  life: number;
  maxLife: number;
}

const ARENA_W = 960;
const ARENA_H = 540;
const GROUND_Y = 432;
const LEFT_WALL = 78;
const RIGHT_WALL = ARENA_W - 78;

const GRAVITY = 1920;
const JUMP_VY = -760;
const MOVE_SPEED = 305;
const DASH_SPEED = 675;
const DASH_DUR = 0.17;
const DASH_COOLDOWN = 0.44;
const DOUBLE_TAP_MS = 260;

const MAX_HP = 100;
const MAX_ENERGY = 100;
const ROUND_TIME_SEC = 60;
const PARRY_WINDOW_MS = 170;
const WAKEUP_INVULN_SEC = 0.42;

const LIGHT_STARTUP = 0.085;
const LIGHT_ACTIVE = 0.12;
const LIGHT_TOTAL = 0.34;

const HEAVY_STARTUP = 0.255;
const HEAVY_ACTIVE = 0.135;
const HEAVY_TOTAL = 0.64;

const AIR_SLAM_STARTUP = 0.1;
const AIR_SLAM_ACTIVE = 0.24;
const AIR_SLAM_TOTAL = 0.46;

const GIANT_STARTUP = 0.16;
const GIANT_ACTIVE = 0.15;
const GIANT_TOTAL = 0.52;

const THROW_STARTUP = 0.08;
const THROW_TOTAL = 0.3;

const MINI_THROW_COOLDOWN = 4.0;
const MINI_THROW_STARTUP = 0.18;
const MINI_THROW_TOTAL = 0.44;

const SPECIAL_STARTUP = 0.22;
const SPECIAL_ACTIVE = 0.16;
const SPECIAL_TOTAL = 0.62;

const LIGHT_WORDS = ['POOF!', 'FLUFF!', 'BOP!'];
const HEAVY_WORDS = ['BONK!', 'WHAM!', 'BOOF!'];
const AIR_SLAM_WORDS = ['SLAM!', 'CRASH!', 'BONK!'];
const GIANT_WORDS = ['MEGA POOF!', 'SUPER FLUFF!', 'BIG BONK!'];
const MINI_PILLOW_WORDS = ['POOF!', 'BOOP!', 'FLUFF!'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makeFighter(
  slot: PartySlot,
  name: string,
  character: CharacterId,
  costume: CostumeId,
  parts?: OutfitParts
): Fighter {
  const startX = slot === 'host' ? 250 : ARENA_W - 250;
  return {
    slot,
    name,
    character,
    costume,
    parts,
    x: startX,
    y: GROUND_Y,
    targetX: startX,
    targetY: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: slot === 'host' ? 1 : -1,
    state: 'idle',
    stateTime: 0,
    hp: MAX_HP,
    trailHp: MAX_HP,
    energy: 0,
    item: null,
    itemCharges: 0,
    walkCycle: 0,
    dashCooldown: 0,
    guardPressedAt: 0,
    hitConfirmedThisSwing: false,
    hurtFlash: 0,
    stunDur: 0.3,
    swingHeavyGiant: false,
    parryFlash: 0,
    lastRemoteSeq: 0,
    invulnTimer: 0,
    comboHitsTaken: 0,
    squashTimer: 0,
    squashKind: 'none',
    airSlamPlunged: false,
    miniThrowCooldown: 0,
    miniThrowShake: 0,
  };
}

export class PillowDuelGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private shellEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private flashCanvas: HTMLCanvasElement;
  private flashCtx: CanvasRenderingContext2D;

  private rotateBtn: HTMLButtonElement;
  private portraitTipEl: HTMLDivElement;
  private stageChipsEl: HTMLDivElement;
  private netBadgeEl: HTMLSpanElement;
  private exitBtn: HTMLButtonElement;

  private p1NameEl: HTMLSpanElement;
  private p2NameEl: HTMLSpanElement;
  private p1HpFill: HTMLDivElement;
  private p1HpTrail: HTMLDivElement;
  private p2HpFill: HTMLDivElement;
  private p2HpTrail: HTMLDivElement;
  private p1EnFill: HTMLDivElement;
  private p2EnFill: HTMLDivElement;
  private p1WinsEl: HTMLSpanElement;
  private p2WinsEl: HTMLSpanElement;
  private p1ItemEl: HTMLSpanElement;
  private p2ItemEl: HTMLSpanElement;
  private timerEl: HTMLDivElement;
  private roundTagEl: HTMLDivElement;

  private centerBannerEl: HTMLDivElement;
  private lobbyCardEl: HTMLDivElement;

  private btnLeft: HTMLButtonElement;
  private btnRight: HTMLButtonElement;
  private btnJump: HTMLButtonElement;
  private btnLight: HTMLButtonElement;
  private btnHeavy: HTMLButtonElement;
  private btnGuard: HTMLButtonElement;
  private btnSpecial: HTMLButtonElement;
  private btnThrow: HTMLButtonElement;
  private btnThrowCdMask: HTMLSpanElement;
  private btnThrowCdNum: HTMLSpanElement;

  private isOpen = false;
  private cssRotated = false;
  private phase: MatchPhase = 'lobby';
  private soloAiMode = true;
  private stage: PillowDuelStage = 'living';
  private gameId = '';
  private round = 1;
  private wins: { host: number; guest: number } = { host: 0, guest: 0 };
  private roundTimeLeft = ROUND_TIME_SEC;
  private phaseTimer = 0;

  private hostFighter!: Fighter;
  private guestFighter!: Fighter;
  private balloonItems: BalloonItem[] = [];
  private projectiles: Projectile[] = [];
  private particles: FeatherParticle[] = [];
  private popups: ComicPopup[] = [];

  private nextItemId = 1;
  private nextItemSpawnIn = 12.5;
  private hitSeq = 1;
  private projSeq = 1;
  private stateSendSeq = 1;
  private lastStateSentAt = 0;
  private seenHitIds = new Set<string>();

  private hitStopMs = 0;
  private shakeAmp = 0;
  private specialBannerText = '';
  private specialBannerTimer = 0;
  private elapsedSec = 0;

  // Input state
  private inputLeft = false;
  private inputRight = false;
  private inputGuard = false;
  private lastTapLeftAt = 0;
  private lastTapRightAt = 0;
  private dpadPointerId: number | null = null;

  // AI state
  private aiThinkTimer = 0;
  private aiMoveDir: -1 | 0 | 1 = 0;
  private aiGuardUntil = 0;
  private aiAggression = 0.55;
  private aiNextMiniThrowAt = 0;

  // Loop & Listeners
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private timers: number[] = [];
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundResize: () => void;
  private boundBlur: () => void;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.id = 'pillow-duel-overlay';
    this.overlay.className = 'pillow-duel-overlay hidden';
    this.overlay.innerHTML = `
      <div class="pd-viewport-shell" id="pd-shell">
        <div class="pd-stage-wrap">
          <canvas id="pd-canvas" width="${ARENA_W}" height="${ARENA_H}"></canvas>

          <!-- Top Bar & Fighting HUD -->
          <div class="pd-hud-top">
            <div class="pd-top-utils">
              <div class="pd-top-left-tools">
                <button type="button" class="pd-util-btn exit" id="pd-exit-btn">${PARTY_TEXT.pdReturnVilla()}</button>
                <span class="pd-net-badge" id="pd-net-badge"></span>
              </div>
              <div class="pd-stage-chips" id="pd-stage-chips">
                <button type="button" class="pd-chip active" data-stage="living">${PARTY_TEXT.pdStageLiving()}</button>
                <button type="button" class="pd-chip" data-stage="terrace">${PARTY_TEXT.pdStageTerrace()}</button>
                <button type="button" class="pd-chip" data-stage="beach">${PARTY_TEXT.pdStageBeach()}</button>
              </div>
              <div class="pd-top-right-tools">
                <div class="pd-portrait-tip hidden" id="pd-portrait-tip">${PARTY_TEXT.pdLandscapeTip()}</div>
                <button type="button" class="pd-util-btn rotate" id="pd-rotate-btn">${PARTY_TEXT.pdRotateLandscape()}</button>
              </div>
            </div>

            <div class="pd-bars-row">
              <!-- P1 (Host / Left) -->
              <div class="pd-fighter-hud left">
                <div class="pd-name-row">
                  <span class="pd-fighter-name" id="pd-p1-name">Host</span>
                  <span class="pd-wins" id="pd-p1-wins">☆ ☆</span>
                  <span class="pd-item-pill hidden" id="pd-p1-item"></span>
                </div>
                <div class="pd-hp-track">
                  <div class="pd-hp-trail" id="pd-p1-hp-trail"></div>
                  <div class="pd-hp-fill p1" id="pd-p1-hp-fill"></div>
                  <span class="pd-bar-caption">${PARTY_TEXT.pdVitality()}</span>
                </div>
                <div class="pd-en-track">
                  <div class="pd-en-fill" id="pd-p1-en-fill"></div>
                  <span class="pd-en-caption">${PARTY_TEXT.pdEnergy()}</span>
                </div>
              </div>

              <!-- Center Clock & BO3 -->
              <div class="pd-center-clock">
                <div class="pd-timer-val" id="pd-timer">60</div>
                <div class="pd-round-tag" id="pd-round-tag">BO3</div>
              </div>

              <!-- P2 (Guest / AI / Right) -->
              <div class="pd-fighter-hud right">
                <div class="pd-name-row">
                  <span class="pd-item-pill hidden" id="pd-p2-item"></span>
                  <span class="pd-wins" id="pd-p2-wins">☆ ☆</span>
                  <span class="pd-fighter-name" id="pd-p2-name">Guest</span>
                </div>
                <div class="pd-hp-track">
                  <div class="pd-hp-trail" id="pd-p2-hp-trail"></div>
                  <div class="pd-hp-fill p2" id="pd-p2-hp-fill"></div>
                  <span class="pd-bar-caption">${PARTY_TEXT.pdVitality()}</span>
                </div>
                <div class="pd-en-track">
                  <div class="pd-en-fill" id="pd-p2-en-fill"></div>
                  <span class="pd-en-caption">${PARTY_TEXT.pdEnergy()}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Center Announcement Banner -->
          <div class="pd-center-banner hidden" id="pd-center-banner"></div>

          <!-- Lobby / Result Modal Card -->
          <div class="pd-lobby-card" id="pd-lobby-card"></div>

          <!-- Handheld Touch Controls Overlay -->
          <div class="pd-controls-layer" id="pd-controls-layer">
            <div class="pd-left-pad" id="pd-left-pad">
              <button type="button" class="pd-pad-btn jump" id="pd-btn-jump">
                <span class="pd-btn-ico">⬆</span>
                <span class="pd-btn-lbl">${PARTY_TEXT.pdJump()}</span>
              </button>
              <div class="pd-lr-row" id="pd-lr-row">
                <button type="button" class="pd-pad-btn dir" id="pd-btn-left">←</button>
                <button type="button" class="pd-pad-btn dir" id="pd-btn-right">→</button>
              </div>
            </div>

            <div class="pd-right-pad">
              <button type="button" class="pd-throw-mini-btn" id="pd-btn-throw" title="${PARTY_TEXT.pdThrowRule()}">
                <svg class="pd-throw-mini-ico" viewBox="0 0 28 20" aria-hidden="true">
                  <rect x="4" y="3" width="20" height="14" rx="5.5" fill="#fff7eb" stroke="#f3b778" stroke-width="2.2"/>
                  <circle cx="4" cy="3.5" r="2.1" fill="#f3b778"/>
                  <circle cx="24" cy="3.5" r="2.1" fill="#f3b778"/>
                  <circle cx="4" cy="16.5" r="2.1" fill="#f3b778"/>
                  <circle cx="24" cy="16.5" r="2.1" fill="#f3b778"/>
                  <path d="M11.5 10h5M14 7.5v5" stroke="#e49b6c" stroke-width="1.6" stroke-linecap="round"/>
                </svg>
                <span class="pd-throw-mini-lbl">${PARTY_TEXT.pdThrowMini()}</span>
                <span class="pd-throw-cd-mask" id="pd-throw-cd-mask"></span>
                <span class="pd-throw-cd-num" id="pd-throw-cd-num"></span>
              </button>
              <div class="pd-act-row top">
                <button type="button" class="pd-act-btn special" id="pd-btn-special" disabled>
                  <span class="pd-btn-ico">🌟</span>
                  <span class="pd-btn-lbl">${PARTY_TEXT.pdSpecial()}</span>
                </button>
                <button type="button" class="pd-act-btn heavy" id="pd-btn-heavy">
                  <span class="pd-btn-ico">💥</span>
                  <span class="pd-btn-lbl">${PARTY_TEXT.pdHeavy()}</span>
                </button>
              </div>
              <div class="pd-act-row bottom">
                <button type="button" class="pd-act-btn guard" id="pd-btn-guard">
                  <span class="pd-btn-ico">🛡️</span>
                  <span class="pd-btn-lbl">${PARTY_TEXT.pdGuard()}</span>
                </button>
                <button type="button" class="pd-act-btn light" id="pd-btn-light">
                  <span class="pd-btn-ico">☁️</span>
                  <span class="pd-btn-lbl">${PARTY_TEXT.pdLight()}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.overlay);

    this.shellEl = this.overlay.querySelector('#pd-shell')!;
    this.canvas = this.overlay.querySelector('#pd-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.flashCanvas = document.createElement('canvas');
    this.flashCanvas.width = 128;
    this.flashCanvas.height = 160;
    this.flashCtx = this.flashCanvas.getContext('2d')!;
    this.rotateBtn = this.overlay.querySelector('#pd-rotate-btn')!;
    this.portraitTipEl = this.overlay.querySelector('#pd-portrait-tip')!;
    this.stageChipsEl = this.overlay.querySelector('#pd-stage-chips')!;
    this.netBadgeEl = this.overlay.querySelector('#pd-net-badge')!;
    this.exitBtn = this.overlay.querySelector('#pd-exit-btn')!;

    this.p1NameEl = this.overlay.querySelector('#pd-p1-name')!;
    this.p2NameEl = this.overlay.querySelector('#pd-p2-name')!;
    this.p1HpFill = this.overlay.querySelector('#pd-p1-hp-fill')!;
    this.p1HpTrail = this.overlay.querySelector('#pd-p1-hp-trail')!;
    this.p2HpFill = this.overlay.querySelector('#pd-p2-hp-fill')!;
    this.p2HpTrail = this.overlay.querySelector('#pd-p2-hp-trail')!;
    this.p1EnFill = this.overlay.querySelector('#pd-p1-en-fill')!;
    this.p2EnFill = this.overlay.querySelector('#pd-p2-en-fill')!;
    this.p1WinsEl = this.overlay.querySelector('#pd-p1-wins')!;
    this.p2WinsEl = this.overlay.querySelector('#pd-p2-wins')!;
    this.p1ItemEl = this.overlay.querySelector('#pd-p1-item')!;
    this.p2ItemEl = this.overlay.querySelector('#pd-p2-item')!;
    this.timerEl = this.overlay.querySelector('#pd-timer')!;
    this.roundTagEl = this.overlay.querySelector('#pd-round-tag')!;
    this.centerBannerEl = this.overlay.querySelector('#pd-center-banner')!;
    this.lobbyCardEl = this.overlay.querySelector('#pd-lobby-card')!;

    this.btnLeft = this.overlay.querySelector('#pd-btn-left')!;
    this.btnRight = this.overlay.querySelector('#pd-btn-right')!;
    this.btnJump = this.overlay.querySelector('#pd-btn-jump')!;
    this.btnLight = this.overlay.querySelector('#pd-btn-light')!;
    this.btnHeavy = this.overlay.querySelector('#pd-btn-heavy')!;
    this.btnGuard = this.overlay.querySelector('#pd-btn-guard')!;
    this.btnSpecial = this.overlay.querySelector('#pd-btn-special')!;
    this.btnThrow = this.overlay.querySelector('#pd-btn-throw')!;
    this.btnThrowCdMask = this.overlay.querySelector('#pd-throw-cd-mask')!;
    this.btnThrowCdNum = this.overlay.querySelector('#pd-throw-cd-num')!;

    this.boundKeyDown = (e) => this.onKeyDown(e);
    this.boundKeyUp = (e) => this.onKeyUp(e);
    this.boundResize = () => this.updateViewportLayout();
    this.boundBlur = () => this.clearHeldInputs();

    this.initFighters();
    this.bindUiEvents();
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && (this.phase === 'round_intro' || this.phase === 'fighting' || this.phase === 'round_over');
  }

  private getMySlot(): PartySlot {
    if (this.soloAiMode) return 'host';
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnlineAvailable(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private isOnlineMatch(): boolean {
    return !this.soloAiMode && this.isOnlineAvailable();
  }

  private getLocalFighter(): Fighter {
    return this.getMySlot() === 'host' ? this.hostFighter : this.guestFighter;
  }

  private getOpponentFighter(): Fighter {
    return this.getMySlot() === 'host' ? this.guestFighter : this.hostFighter;
  }

  private initFighters(): void {
    const localP = this.hooks.getLocalPlayer?.();
    const remoteP = this.hooks.getRemotePlayer?.();
    const role = this.hooks.getRole();

    const localChar: CharacterId = localP?.outfit ?? 'milo';
    const localCostume: CostumeId = localP?.wearingBathrobe ? 'white_bathrobe' : localP?.costume ?? 'casual_hoodie';
    const localParts: OutfitParts | undefined = localP?.wearingBathrobe
      ? resolveOutfitParts('white_bathrobe')
      : localP?.outfitParts;
    const localName = localP?.name || this.hooks.getLocalName() || 'Milo';

    const partnerChar: CharacterId = remoteP?.outfit ?? (localChar === 'milo' ? 'lin' : 'milo');
    const partnerCostume: CostumeId = remoteP?.wearingBathrobe
      ? 'white_bathrobe'
      : remoteP?.costume ?? 'knit_cardigan';
    const partnerParts: OutfitParts | undefined = remoteP?.wearingBathrobe
      ? resolveOutfitParts('white_bathrobe')
      : remoteP?.outfitParts;
    const partnerName = remoteP
      ? remoteP.name
      : `${tx('AI 伙伴', 'Partner AI')} · ${partnerChar === 'lin' ? 'Lin' : 'Milo'}`;

    if (!this.soloAiMode && role === 'guest') {
      this.hostFighter = makeFighter('host', partnerName, partnerChar, partnerCostume, partnerParts);
      this.guestFighter = makeFighter('guest', localName, localChar, localCostume, localParts);
    } else {
      this.hostFighter = makeFighter('host', localName, localChar, localCostume, localParts);
      this.guestFighter = makeFighter('guest', partnerName, partnerChar, partnerCostume, partnerParts);
    }
  }

  private getNetworkHintInfo(): { text: string; tone: 'p2p' | 'cf' | 'mqtt' | 'solo' } {
    if (!this.isOnlineAvailable()) {
      return { text: PARTY_TEXT.pdNetSolo(), tone: 'solo' };
    }
    const diag = this.hooks.getNetworkDiagnostics?.();
    if (diag?.channel === 'P2P') {
      return { text: PARTY_TEXT.pdNetP2p(diag.pingMs), tone: 'p2p' };
    }
    if (diag?.channel === 'CF') {
      return { text: PARTY_TEXT.pdNetCf(diag.pingMs), tone: 'cf' };
    }
    if (diag?.channel === 'MQTT') {
      return { text: PARTY_TEXT.pdNetMqtt(diag.pingMs), tone: 'mqtt' };
    }
    return { text: PARTY_TEXT.pdNetSolo(), tone: 'solo' };
  }

  private updateNetworkBadge(): void {
    const info = this.getNetworkHintInfo();
    this.netBadgeEl.textContent = info.text;
    this.netBadgeEl.className = `pd-net-badge ${info.tone}`;
  }

  public open(preferredStage?: PillowDuelStage): void {
    // Default home stage is always 1F warm wood living room carpet (switchable anytime)
    this.stage = preferredStage ?? 'living';

    this.isOpen = true;
    this.soloAiMode = !this.isOnlineAvailable();
    this.phase = 'lobby';
    this.wins = { host: 0, guest: 0 };
    this.round = 1;
    this.roundTimeLeft = ROUND_TIME_SEC;
    this.balloonItems = [];
    this.projectiles = [];
    this.particles = [];
    this.popups = [];
    this.seenHitIds.clear();
    this.initFighters();

    this.overlay.classList.remove('hidden');
    this.syncStageChipUI();
    this.updateNetworkBadge();
    this.refreshHudLabels();
    this.renderLobbyCard();
    this.syncBarsUI();
    this.updateViewportLayout();

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
    window.addEventListener('blur', this.boundBlur);

    this.tryEnterLandscapeFullscreen();
    this.startLoop();
  }

  public close(): void {
    if (!this.isOpen) return;
    if (this.isOnlineMatch() && this.gameId) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.isOpen = false;
    this.phase = 'lobby';
    this.gameId = '';
    this.stopLoop();
    this.clearTimers();
    this.clearHeldInputs();

    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
    window.removeEventListener('blur', this.boundBlur);

    this.cssRotated = false;
    this.shellEl.classList.remove('css-rotated');
    this.shellEl.style.width = '';
    this.shellEl.style.height = '';
    this.overlay.classList.add('hidden');
    this.exitLandscapeFullscreen();
  }

  private tryEnterLandscapeFullscreen(): void {
    const isTouchOrPortrait =
      window.innerHeight > window.innerWidth ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    if (!isTouchOrPortrait) return;

    const reqFs =
      this.overlay.requestFullscreen?.bind(this.overlay) ??
      (this.overlay as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen?.bind(
        this.overlay
      );
    const lockLandscape = () => {
      try {
        const ori = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
        ori?.lock?.('landscape').catch(() => {
          // iOS / WeChat fallback handled by CSS rotate button
        });
      } catch {
        // ignore unsupported browsers
      }
    };

    if (reqFs) {
      try {
        const res = reqFs();
        if (res && typeof (res as Promise<void>).then === 'function') {
          (res as Promise<void>)
            .then(() => lockLandscape())
            .catch(() => lockLandscape());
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

  private toggleCssRotate(): void {
    this.cssRotated = !this.cssRotated;
    this.hooks.onPlayPop(this.cssRotated ? 640 : 480);
    this.updateViewportLayout();
  }

  private updateViewportLayout(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPortrait = vh > vw;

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

    this.portraitTipEl.classList.toggle('hidden', !isPortrait || this.cssRotated);
    this.rotateBtn.classList.toggle('hidden', !isPortrait && !this.cssRotated);
    this.rotateBtn.textContent = this.cssRotated
      ? PARTY_TEXT.pdRestorePortrait()
      : PARTY_TEXT.pdRotateLandscape();
  }

  /**
   * Maps a viewport client coordinate (e.g. touch pointer on D-pad) into the shell's
   * unrotated local space so touch sliding works identically in CSS-rotated landscape!
   */
  private mapClientToRectProgressX(clientX: number, clientY: number, el: HTMLElement): number {
    const rect = el.getBoundingClientRect();
    if (this.cssRotated) {
      // Element is rotated +90deg clockwise: its visual local +X runs along screen +Y
      const denom = Math.max(1, rect.height);
      return clamp((clientY - rect.top) / denom, 0, 1);
    }
    const denom = Math.max(1, rect.width);
    return clamp((clientX - rect.left) / denom, 0, 1);
  }

  public refreshConnectionState(): void {
    if (!this.isOpen) return;
    this.updateNetworkBadge();
    if (this.phase === 'lobby') {
      this.renderLobbyCard();
    }
  }

  public refreshLanguage(): void {
    if (!this.isOpen) return;
    this.refreshHudLabels();
    this.updateNetworkBadge();
    if (this.phase === 'lobby' || this.phase === 'match_over') {
      this.renderLobbyCard();
    }
  }

  public resyncOnReconnect(): void {
    if (!this.isOpen || !this.isOnlineMatch() || !this.gameId) return;
    this.hooks.sendPacket({
      game: 'pillowduel',
      k: 'sync_req',
      gameId: this.gameId,
      slot: this.getMySlot(),
    });
  }

  private refreshHudLabels(): void {
    this.exitBtn.textContent = PARTY_TEXT.pdReturnVilla();
    this.portraitTipEl.textContent = PARTY_TEXT.pdLandscapeTip();
    this.rotateBtn.textContent = this.cssRotated
      ? PARTY_TEXT.pdRestorePortrait()
      : PARTY_TEXT.pdRotateLandscape();
    const chips = this.stageChipsEl.querySelectorAll<HTMLButtonElement>('[data-stage]');
    chips.forEach((btn) => {
      const s = btn.dataset.stage as PillowDuelStage;
      if (s === 'living') btn.textContent = PARTY_TEXT.pdStageLiving();
      else if (s === 'terrace') btn.textContent = PARTY_TEXT.pdStageTerrace();
      else btn.textContent = PARTY_TEXT.pdStageBeach();
    });
    const jumpLbl = this.btnJump.querySelector('.pd-btn-lbl');
    if (jumpLbl) jumpLbl.textContent = PARTY_TEXT.pdJump();
    const guardLbl = this.btnGuard.querySelector('.pd-btn-lbl');
    if (guardLbl) guardLbl.textContent = PARTY_TEXT.pdGuard();
    const specLbl = this.btnSpecial.querySelector('.pd-btn-lbl');
    if (specLbl) specLbl.textContent = PARTY_TEXT.pdSpecial();
    const throwLbl = this.btnThrow.querySelector('.pd-throw-mini-lbl');
    if (throwLbl) throwLbl.textContent = PARTY_TEXT.pdThrowMini();
    this.btnThrow.title = PARTY_TEXT.pdThrowRule();
    this.syncActionButtonsUI();
  }

  private syncStageChipUI(): void {
    this.stageChipsEl.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === this.stage);
    });
  }

  private bindUiEvents(): void {
    this.exitBtn.addEventListener('click', () => {
      this.hooks.onPlayPop(440);
      this.close();
    });

    this.rotateBtn.addEventListener('click', () => {
      this.toggleCssRotate();
    });

    this.stageChipsEl.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStage = btn.dataset.stage as PillowDuelStage;
        if (!nextStage || nextStage === this.stage) return;
        this.stage = nextStage;
        this.syncStageChipUI();
        this.hooks.onPlayPop(560);
        if (this.isOnlineMatch() && this.gameId) {
          this.hooks.sendPacket({
            game: 'pillowduel',
            k: 'stage',
            gameId: this.gameId,
            stage: nextStage,
          });
        }
      });
    });

    // Thoroughly prevent long-press text selection & context menus across fullscreen arena & touch pads
    this.overlay.addEventListener('contextmenu', (e) => e.preventDefault());
    this.overlay.addEventListener('selectstart', (e) => e.preventDefault());

    // Smooth sliding D-Pad on Left/Right row (supports CSS rotated coords + double-tap dash!)
    const lrRow = this.overlay.querySelector<HTMLDivElement>('#pd-lr-row')!;
    const touchPadEls: HTMLElement[] = [
      lrRow,
      this.btnLeft,
      this.btnRight,
      this.btnJump,
      this.btnLight,
      this.btnHeavy,
      this.btnGuard,
      this.btnSpecial,
      this.btnThrow,
    ];
    for (const el of touchPadEls) {
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('selectstart', (e) => e.preventDefault());
      el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
      el.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
    }
    const applyLrFromPointer = (e: PointerEvent, isInitialDown: boolean) => {
      const ratio = this.mapClientToRectProgressX(e.clientX, e.clientY, lrRow);
      const wantLeft = ratio < 0.5;
      const wantRight = !wantLeft;
      if (isInitialDown) {
        if (wantLeft) this.handleDirTap(-1);
        else this.handleDirTap(1);
      }
      this.inputLeft = wantLeft;
      this.inputRight = wantRight;
      this.btnLeft.classList.toggle('pressed', wantLeft);
      this.btnRight.classList.toggle('pressed', wantRight);
    };

    lrRow.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.dpadPointerId = e.pointerId;
      try {
        lrRow.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      applyLrFromPointer(e, true);
    });
    lrRow.addEventListener('pointermove', (e) => {
      if (this.dpadPointerId !== e.pointerId) return;
      e.preventDefault();
      applyLrFromPointer(e, false);
    });
    const endLr = (e: PointerEvent) => {
      if (this.dpadPointerId !== e.pointerId) return;
      this.dpadPointerId = null;
      this.inputLeft = false;
      this.inputRight = false;
      this.btnLeft.classList.remove('pressed');
      this.btnRight.classList.remove('pressed');
    };
    lrRow.addEventListener('pointerup', endLr);
    lrRow.addEventListener('pointercancel', endLr);

    // Jump button
    this.btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.btnJump.classList.add('pressed');
      this.triggerJump();
    });
    const releaseJump = () => this.btnJump.classList.remove('pressed');
    this.btnJump.addEventListener('pointerup', releaseJump);
    this.btnJump.addEventListener('pointercancel', releaseJump);

    // Light / Throw button
    this.btnLight.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.btnLight.classList.add('pressed');
      this.triggerLight();
    });
    const releaseLight = () => this.btnLight.classList.remove('pressed');
    this.btnLight.addEventListener('pointerup', releaseLight);
    this.btnLight.addEventListener('pointercancel', releaseLight);

    // Heavy button
    this.btnHeavy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.btnHeavy.classList.add('pressed');
      this.triggerHeavy();
    });
    const releaseHeavy = () => this.btnHeavy.classList.remove('pressed');
    this.btnHeavy.addEventListener('pointerup', releaseHeavy);
    this.btnHeavy.addEventListener('pointercancel', releaseHeavy);

    // Guard button (hold)
    this.btnGuard.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.btnGuard.classList.add('pressed');
      this.setGuardHeld(true);
    });
    const releaseGuard = () => {
      this.btnGuard.classList.remove('pressed');
      this.setGuardHeld(false);
    };
    this.btnGuard.addEventListener('pointerup', releaseGuard);
    this.btnGuard.addEventListener('pointercancel', releaseGuard);
    this.btnGuard.addEventListener('pointerleave', releaseGuard);

    // Special button
    this.btnSpecial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.btnSpecial.classList.add('pressed');
      this.triggerSpecial();
    });
    const releaseSpecial = () => this.btnSpecial.classList.remove('pressed');
    this.btnSpecial.addEventListener('pointerup', releaseSpecial);
    this.btnSpecial.addEventListener('pointercancel', releaseSpecial);

    // Compact Throw Mini-Pillow edge button
    this.btnThrow.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.btnThrow.classList.add('pressed');
      this.triggerMiniPillowThrow();
    });
    const releaseThrow = () => this.btnThrow.classList.remove('pressed');
    this.btnThrow.addEventListener('pointerup', releaseThrow);
    this.btnThrow.addEventListener('pointercancel', releaseThrow);
  }

  private clearHeldInputs(): void {
    this.inputLeft = false;
    this.inputRight = false;
    this.inputGuard = false;
    this.dpadPointerId = null;
    this.btnLeft.classList.remove('pressed');
    this.btnRight.classList.remove('pressed');
    this.btnJump.classList.remove('pressed');
    this.btnLight.classList.remove('pressed');
    this.btnHeavy.classList.remove('pressed');
    this.btnGuard.classList.remove('pressed');
    this.btnSpecial.classList.remove('pressed');
    this.btnThrow.classList.remove('pressed');
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    const code = e.code;
    if (
      code === 'KeyA' ||
      code === 'KeyD' ||
      code === 'KeyW' ||
      code === 'KeyJ' ||
      code === 'KeyK' ||
      code === 'KeyL' ||
      code === 'KeyU' ||
      code === 'KeyI' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (code === 'KeyA' || code === 'ArrowLeft') {
      this.handleDirTap(-1);
      this.inputLeft = true;
      this.btnLeft.classList.add('pressed');
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      this.handleDirTap(1);
      this.inputRight = true;
      this.btnRight.classList.add('pressed');
    } else if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') {
      this.btnJump.classList.add('pressed');
      this.triggerJump();
    } else if (code === 'KeyJ') {
      this.btnLight.classList.add('pressed');
      this.triggerLight();
    } else if (code === 'KeyK') {
      this.btnHeavy.classList.add('pressed');
      this.triggerHeavy();
    } else if (code === 'KeyL') {
      this.btnGuard.classList.add('pressed');
      this.setGuardHeld(true);
    } else if (code === 'KeyU') {
      this.btnSpecial.classList.add('pressed');
      this.triggerSpecial();
    } else if (code === 'KeyI') {
      this.btnThrow.classList.add('pressed');
      this.triggerMiniPillowThrow();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    const code = e.code;
    if (code === 'KeyA' || code === 'ArrowLeft') {
      this.inputLeft = false;
      this.btnLeft.classList.remove('pressed');
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      this.inputRight = false;
      this.btnRight.classList.remove('pressed');
    } else if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') {
      this.btnJump.classList.remove('pressed');
    } else if (code === 'KeyJ') {
      this.btnLight.classList.remove('pressed');
    } else if (code === 'KeyK') {
      this.btnHeavy.classList.remove('pressed');
    } else if (code === 'KeyL') {
      this.btnGuard.classList.remove('pressed');
      this.setGuardHeld(false);
    } else if (code === 'KeyU') {
      this.btnSpecial.classList.remove('pressed');
    } else if (code === 'KeyI') {
      this.btnThrow.classList.remove('pressed');
    }
  }

  private handleDirTap(dir: -1 | 1): void {
    if (this.phase !== 'fighting') return;
    const now = performance.now();
    if (dir === -1) {
      if (now - this.lastTapLeftAt <= DOUBLE_TAP_MS) {
        this.triggerDash(-1);
        this.lastTapLeftAt = 0;
      } else {
        this.lastTapLeftAt = now;
      }
    } else {
      if (now - this.lastTapRightAt <= DOUBLE_TAP_MS) {
        this.triggerDash(1);
        this.lastTapRightAt = 0;
      } else {
        this.lastTapRightAt = now;
      }
    }
  }

  private canAct(f: Fighter): boolean {
    return f.state === 'idle' || f.state === 'walk' || f.state === 'jump' || f.state === 'guard';
  }

  private getOpponentOf(f: Fighter): Fighter {
    return f.slot === 'host' ? this.guestFighter : this.hostFighter;
  }

  /**
   * Classic arcade fighting auto-facing: unless airborne in hitstun/knockback (or KO/Win),
   * both fighters automatically face their opponent based on relative X position.
   */
  private updateAutoFacing(self: Fighter, opp: Fighter, force = false): void {
    if (self.state === 'ko' || self.state === 'win') return;
    const isAirborneHurt =
      (self.state === 'hurt' || self.state === 'guard_break') && self.y < GROUND_Y - 2;
    if (isAirborneHurt && !force) return;
    const dx = opp.x - self.x;
    if (force || Math.abs(dx) >= 2) {
      self.facing = dx >= 0 ? 1 : -1;
    }
  }

  private triggerDash(dir: -1 | 1, fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;
    if (f.dashCooldown > 0 || !this.canAct(f)) return;
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);
    f.state = 'dash';
    f.stateTime = 0;
    f.vx = dir * DASH_SPEED;
    f.dashCooldown = DASH_COOLDOWN;
    this.hooks.onPlayPillowWhoosh?.(false);
    this.spawnPuffBurst(f.x - dir * 16, f.y - 12, 6, '#fff7e8');
  }

  private triggerJump(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;
    if (f.y < GROUND_Y - 2) return;
    if (!this.canAct(f) && f.state !== 'dash') return;
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);
    if (!fighter) {
      const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);
      if (moveDir !== 0) {
        f.vx = moveDir * MOVE_SPEED * 1.12;
      }
    }
    f.vy = JUMP_VY;
    f.state = 'jump';
    f.stateTime = 0;
    f.squashKind = 'takeoff';
    f.squashTimer = 0.18;
    this.hooks.onPlayPillowJump?.();
    this.spawnPuffBurst(f.x, GROUND_Y - 4, 6, '#fff5e4');
  }

  private triggerAirSlam(f: Fighter): void {
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);
    const usingGiant = f.item === 'giant_pillow' && f.itemCharges > 0;
    f.state = 'air_slam';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = usingGiant;
    f.airSlamPlunged = false;
    // Brief hang anticipation before diving downward toward opponent
    f.vy = Math.min(f.vy, -135);
    f.vx = f.facing * MOVE_SPEED * 0.72;
    if (usingGiant) {
      f.itemCharges -= 1;
      if (f.itemCharges <= 0) f.item = null;
    }
    this.hooks.onPlayPillowWhoosh?.(true);
    this.syncActionButtonsUI();
  }

  private triggerLight(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;

    // Combo trigger: Guard + Light throws a small throw pillow!
    if (!fighter && (this.inputGuard || f.state === 'guard')) {
      this.triggerMiniPillowThrow(f);
      return;
    }

    if (!this.canAct(f) && f.state !== 'dash') return;

    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);

    // If holding plush slipper, throw it!
    if (f.item === 'slipper') {
      this.performSlipperThrow(f);
      return;
    }

    // Airborne light attack triggers tactical overhead Air Slam!
    if (f.y < GROUND_Y - 18) {
      this.triggerAirSlam(f);
      return;
    }

    const usingGiant = f.item === 'giant_pillow' && f.itemCharges > 0;
    f.state = 'light';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = usingGiant;
    if (usingGiant) {
      f.itemCharges -= 1;
      if (f.itemCharges <= 0) f.item = null;
      this.hooks.onPlayPillowWhoosh?.(true);
    } else {
      this.hooks.onPlayPillowWhoosh?.(false);
    }
    this.syncActionButtonsUI();
  }

  private triggerHeavy(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;
    if (!this.canAct(f) && f.state !== 'dash') return;

    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);

    // Airborne heavy attack triggers tactical overhead Air Slam!
    if (f.y < GROUND_Y - 18) {
      this.triggerAirSlam(f);
      return;
    }

    const usingGiant = f.item === 'giant_pillow' && f.itemCharges > 0;
    f.state = 'heavy';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = usingGiant;
    if (usingGiant) {
      f.itemCharges -= 1;
      if (f.itemCharges <= 0) f.item = null;
    }
    this.hooks.onPlayPillowWhoosh?.(true);
    this.syncActionButtonsUI();
  }

  private setGuardHeld(held: boolean): void {
    const f = this.getLocalFighter();
    if (held && !this.inputGuard) {
      f.guardPressedAt = performance.now();
    }
    this.inputGuard = held;
    if (!held && f.state === 'guard') {
      f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
      f.stateTime = 0;
    }
  }

  private triggerSpecial(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;
    if (f.energy < MAX_ENERGY) return;
    if (!this.canAct(f) && f.state !== 'dash') return;

    this.updateAutoFacing(f, this.getOpponentOf(f), true);
    f.energy = 0;
    f.state = 'special';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.vx = 0;
    this.hooks.onPlayPillowSpecial?.();

    const kind: 'tornado' | 'cannon' = f.character === 'lin' ? 'tornado' : 'cannon';
    this.specialBannerText =
      kind === 'tornado' ? PARTY_TEXT.pdSpecialTornado() : PARTY_TEXT.pdSpecialCannon();
    this.specialBannerTimer = 1.05;
    this.spawnFeathers(f.x, f.y - 54, 18, true);
    this.syncActionButtonsUI();
  }

  private triggerThrowCooldownFeedback(f: Fighter): void {
    f.miniThrowShake = 0.28;
    this.hooks.onPlayPop(240);
    this.btnThrow.classList.remove('cd-shake');
    // Force reflow so rapid presses replay the shake smoothly
    void this.btnThrow.offsetWidth;
    this.btnThrow.classList.add('cd-shake');
  }

  private triggerMiniPillowThrow(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;

    if (f.miniThrowCooldown > 0) {
      if (!fighter || f.slot === this.getMySlot()) {
        this.triggerThrowCooldownFeedback(f);
      }
      return;
    }

    if (!this.canAct(f) && f.state !== 'dash') return;

    this.updateAutoFacing(f, this.getOpponentOf(f), true);
    f.state = 'mini_throw';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = false;
    f.miniThrowCooldown = MINI_THROW_COOLDOWN;
    f.miniThrowShake = 0;
    this.syncActionButtonsUI();
  }

  private performSlipperThrow(f: Fighter): void {
    this.updateAutoFacing(f, this.getOpponentOf(f), true);
    f.item = null;
    f.itemCharges = 0;
    f.state = 'throw';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    this.hooks.onPlayPillowWhoosh?.(false);

    const projId = `${f.slot}-slp-${this.projSeq++}-${Date.now().toString(36)}`;
    const px = f.x + f.facing * 42;
    const py = f.y - 46;
    const vx = f.facing * 530;
    const vy = -42;

    this.projectiles.push({
      id: projId,
      owner: f.slot,
      kind: 'slipper',
      x: px,
      y: py,
      vx,
      vy,
      age: 0,
      maxAge: 2.2,
      spin: 0,
      reflected: false,
      hitDone: false,
    });

    if (this.isOnlineMatch() && f.slot === this.getMySlot()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'projectile',
        gameId: this.gameId,
        round: this.round,
        projId,
        ownerSlot: f.slot,
        kind: 'slipper',
        x: px,
        y: py,
        vx,
        vy,
      });
    }
    this.syncActionButtonsUI();
  }

  // === Match Flow ===

  private startMatch(useAi: boolean): void {
    this.soloAiMode = useAi || !this.isOnlineAvailable();
    this.gameId = `pd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.wins = { host: 0, guest: 0 };
    this.round = 1;
    this.initFighters();

    if (this.isOnlineMatch()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'start',
        gameId: this.gameId,
        stage: this.stage,
        starterName: this.hooks.getLocalName(),
      });
    }

    this.hooks.onPlayPop(680);
    this.beginRound(1);
  }

  private beginRound(roundNo: number): void {
    this.round = roundNo;
    this.phase = 'round_intro';
    this.phaseTimer = 1.45;
    this.roundTimeLeft = ROUND_TIME_SEC;
    this.balloonItems = [];
    this.projectiles = [];
    this.seenHitIds.clear();
    this.hitStopMs = 0;
    this.shakeAmp = 0;
    this.nextItemSpawnIn = 12 + Math.random() * 3;
    this.lobbyCardEl.classList.add('hidden');

    const resetFighter = (f: Fighter) => {
      f.x = f.slot === 'host' ? 240 : ARENA_W - 240;
      f.y = GROUND_Y;
      f.targetX = f.x;
      f.targetY = f.y;
      f.vx = 0;
      f.vy = 0;
      f.facing = f.slot === 'host' ? 1 : -1;
      f.state = 'idle';
      f.stateTime = 0;
      f.hp = MAX_HP;
      f.trailHp = MAX_HP;
      // Keep partial energy carry-over (up to 35%) between rounds for exciting pacing
      f.energy = roundNo === 1 ? 0 : Math.min(35, Math.round(f.energy * 0.5));
      f.item = null;
      f.itemCharges = 0;
      f.dashCooldown = 0;
      f.hurtFlash = 0;
      f.parryFlash = 0;
      f.hitConfirmedThisSwing = false;
      f.swingHeavyGiant = false;
      f.invulnTimer = 0;
      f.comboHitsTaken = 0;
      f.squashTimer = 0;
      f.squashKind = 'none';
      f.airSlamPlunged = false;
      f.miniThrowCooldown = 0;
      f.miniThrowShake = 0;
    };
    resetFighter(this.hostFighter);
    resetFighter(this.guestFighter);
    this.aiNextMiniThrowAt = performance.now() + 3500 + Math.random() * 2500;
    this.btnThrow.classList.remove('cd-shake');

    this.showBanner(PARTY_TEXT.pdRoundLabel(roundNo), 1.0);
    this.syncBarsUI();
    this.syncActionButtonsUI();

    if (this.isOnlineMatch() && this.getMySlot() === 'host') {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'round_start',
        gameId: this.gameId,
        round: roundNo,
        winsHost: this.wins.host,
        winsGuest: this.wins.guest,
      });
    }
  }

  private finishRound(winnerSlot: PartySlot | 'draw', reason: 'ko' | 'timeout', broadcast = true): void {
    if (this.phase !== 'fighting') return;
    this.phase = 'round_over';
    this.phaseTimer = 2.4;

    if (winnerSlot === 'host') this.wins.host += 1;
    else if (winnerSlot === 'guest') this.wins.guest += 1;

    if (winnerSlot === 'host') {
      this.hostFighter.state = 'win';
      this.hostFighter.stateTime = 0;
      if (this.guestFighter.hp <= 0 || reason === 'ko') {
        this.guestFighter.state = 'ko';
        this.guestFighter.stateTime = 0;
      }
    } else if (winnerSlot === 'guest') {
      this.guestFighter.state = 'win';
      this.guestFighter.stateTime = 0;
      if (this.hostFighter.hp <= 0 || reason === 'ko') {
        this.hostFighter.state = 'ko';
        this.hostFighter.stateTime = 0;
      }
    }

    const matchWinner: PartySlot | 'draw' | null =
      this.wins.host >= 2
        ? 'host'
        : this.wins.guest >= 2
          ? 'guest'
          : this.round >= 3
            ? this.wins.host > this.wins.guest
              ? 'host'
              : this.wins.guest > this.wins.host
                ? 'guest'
                : 'draw'
            : null;

    if (reason === 'ko') {
      this.hooks.onPlayPillowKo?.();
    }
    this.spawnFeathers(ARENA_W * 0.5, 160, 26, true);

    if (winnerSlot === 'draw') {
      this.showBanner(PARTY_TEXT.pdRoundDraw(), 2.0);
    } else {
      const wName = winnerSlot === 'host' ? this.hostFighter.name : this.guestFighter.name;
      this.showBanner(PARTY_TEXT.pdRoundWin(wName), 2.0);
    }

    this.hostFighter.miniThrowCooldown = 0;
    this.guestFighter.miniThrowCooldown = 0;
    this.syncBarsUI();
    this.syncActionButtonsUI();

    if (broadcast && this.isOnlineMatch()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'round_end',
        gameId: this.gameId,
        round: this.round,
        winnerSlot,
        winsHost: this.wins.host,
        winsGuest: this.wins.guest,
        matchWinner,
        reason,
      });
    }

    if (matchWinner !== null) {
      this.scheduleTimer(() => {
        if (!this.isOpen || this.phase !== 'round_over') return;
        this.enterMatchOver(matchWinner);
      }, 2100);
    }
  }

  private enterMatchOver(matchWinner: PartySlot | 'draw'): void {
    this.phase = 'match_over';
    this.hooks.onPlayCelebration();
    const mySlot = this.getMySlot();
    if (matchWinner === mySlot) {
      this.hooks.onCelebrationBurst();
      this.hooks.onEmote?.('happy');
    }
    if (this.isOnlineMatch() && matchWinner !== 'draw') {
      const wName = matchWinner === 'host' ? this.hostFighter.name : this.guestFighter.name;
      this.hooks.onSystemChat(
        tx(
          `🥊 枕头大乱斗结束！${wName} 以 ${this.wins.host}:${this.wins.guest} 赢得枕头冠军！`,
          `🥊 Perang Bantal selesai! ${wName} menang (${this.wins.host}:${this.wins.guest})!`
        ),
        true
      );
    }
    this.renderLobbyCard(matchWinner);
  }

  private showBanner(text: string, sec: number): void {
    this.centerBannerEl.textContent = text;
    this.centerBannerEl.classList.remove('hidden');
    this.scheduleTimer(() => {
      if (this.centerBannerEl.textContent === text) {
        this.centerBannerEl.classList.add('hidden');
      }
    }, Math.round(sec * 1000));
  }

  private renderLobbyCard(matchWinner?: PartySlot | 'draw'): void {
    const online = this.isOnlineAvailable();
    const net = this.getNetworkHintInfo();
    const mySlot = this.getMySlot();

    let headerHtml = `
      <div class="pd-card-badge">${PARTY_TEXT.pdTitle()}</div>
      <p class="pd-card-sub">${PARTY_TEXT.pdSub()}</p>
    `;

    if (this.phase === 'match_over' && matchWinner !== undefined) {
      const winnerTitle =
        matchWinner === 'draw'
          ? PARTY_TEXT.drawTitle()
          : matchWinner === mySlot
            ? PARTY_TEXT.pdMatchWinYou()
            : PARTY_TEXT.pdMatchWinOther(
                matchWinner === 'host' ? this.hostFighter.name : this.guestFighter.name
              );
      headerHtml = `
        <div class="pd-card-badge win">${winnerTitle}</div>
        <div class="pd-final-score">
          <span>${this.hostFighter.name}</span>
          <strong>${this.wins.host} : ${this.wins.guest}</strong>
          <span>${this.guestFighter.name}</span>
        </div>
      `;
    }

    this.lobbyCardEl.innerHTML = `
      ${headerHtml}
      <div class="pd-card-net ${net.tone}">${net.text}</div>
      <div class="pd-card-rules">
        <span>☁️ <b>${PARTY_TEXT.pdLight()}</b> ${tx('快攻打断', 'Cepat')}</span>
        <span>💥 <b>${PARTY_TEXT.pdHeavy()}</b> ${tx('前摇破防', 'Tembus')}</span>
        <span>🛡️ <b>${PARTY_TEXT.pdGuard()}</b> ${tx('瞬按弹反', 'Tangkis')}</span>
        <span>🧸 <b>${PARTY_TEXT.pdThrowRule()}</b></span>
        <span>🌟 <b>${PARTY_TEXT.pdSpecial()}</b> ${tx('满气一键', 'Penuh')}</span>
      </div>
      <div class="pd-card-items-note">
        🎈 ${PARTY_TEXT.pdItemGiant()} · ${PARTY_TEXT.pdItemSlipper()}
      </div>
      <div class="pd-card-actions">
        ${
          online
            ? `<button type="button" class="pd-primary-btn" id="pd-start-online">${
                this.phase === 'match_over' ? PARTY_TEXT.playAgain() : PARTY_TEXT.pdStartOnline()
              }</button>`
            : ''
        }
        <button type="button" class="${online ? 'pd-secondary-btn' : 'pd-primary-btn'}" id="pd-start-ai">
          ${PARTY_TEXT.pdStartAi()}
        </button>
      </div>
      <div class="pd-kbd-hint">${PARTY_TEXT.pdControlsHint()}</div>
    `;

    this.lobbyCardEl.classList.remove('hidden');
    this.lobbyCardEl.querySelector('#pd-start-online')?.addEventListener('click', () => {
      this.startMatch(false);
    });
    this.lobbyCardEl.querySelector('#pd-start-ai')?.addEventListener('click', () => {
      this.startMatch(true);
    });
  }

  // === Network Handlers ===

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'pillowduel' }>): void {
    switch (msg.k) {
      case 'start': {
        if (!this.isOpen) {
          this.open(msg.stage);
        }
        this.soloAiMode = false;
        this.gameId = msg.gameId;
        this.stage = msg.stage;
        this.wins = { host: 0, guest: 0 };
        this.initFighters();
        this.syncStageChipUI();
        this.hooks.onToast(
          tx(`🥊 ${msg.starterName} 发起了枕头大乱斗！`, `🥊 ${msg.starterName} memulai Perang Bantal!`)
        );
        this.beginRound(1);
        break;
      }
      case 'stage': {
        if (this.gameId && msg.gameId !== this.gameId) return;
        this.stage = msg.stage;
        this.syncStageChipUI();
        break;
      }
      case 'round_start': {
        if (this.gameId && msg.gameId !== this.gameId) return;
        this.wins = { host: msg.winsHost, guest: msg.winsGuest };
        if (this.round !== msg.round || this.phase !== 'fighting') {
          this.beginRound(msg.round);
        }
        break;
      }
      case 'projectile': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.ownerSlot === this.getMySlot()) return;
        if (this.projectiles.some((p) => p.id === msg.projId)) return;
        this.projectiles.push({
          id: msg.projId,
          owner: msg.ownerSlot,
          kind: msg.kind,
          x: msg.x,
          y: msg.y,
          vx: msg.vx,
          vy: msg.vy,
          age: 0,
          maxAge: msg.kind === 'slipper' ? 2.2 : 2.0,
          spin: 0,
          reflected: false,
          hitDone: false,
        });
        if (msg.kind === 'mini_pillow') {
          this.hooks.onPlayPillowWhoosh?.(false);
          this.spawnFeathers(msg.x, msg.y, 5, false);
        } else if (msg.kind === 'tornado' || msg.kind === 'cannon') {
          this.hooks.onPlayPillowSpecial?.();
          this.specialBannerText =
            msg.kind === 'tornado' ? PARTY_TEXT.pdSpecialTornado() : PARTY_TEXT.pdSpecialCannon();
          this.specialBannerTimer = 1.0;
        }
        break;
      }
      case 'item_spawn': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (this.balloonItems.some((b) => b.id === msg.itemId)) return;
        this.balloonItems.push({
          id: msg.itemId,
          kind: msg.kind,
          x: msg.x,
          y: 44,
          targetY: GROUND_Y - 56,
          swayPhase: Math.random() * Math.PI * 2,
          picked: false,
        });
        break;
      }
      case 'item_pick': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        const item = this.balloonItems.find((b) => b.id === msg.itemId);
        if (item && !item.picked) {
          item.picked = true;
          this.spawnPuffBurst(item.x, item.y, 10, '#ffe8a8');
          const picker = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
          this.equipItem(picker, item.kind);
        }
        break;
      }
      case 'hit': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.attackerSlot === this.getMySlot()) return;
        if (this.seenHitIds.has(msg.hitId)) return;
        this.seenHitIds.add(msg.hitId);
        this.handleIncomingHitOnLocal(msg);
        break;
      }
      case 'parry': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.defenderSlot === this.getMySlot()) return;
        const local = this.getLocalFighter();
        const defender = this.getOpponentFighter();
        defender.parryFlash = 0.45;
        this.hooks.onPlayPillowParry?.();
        this.hitStopMs = 70;
        this.shakeAmp = 6;
        this.spawnParryEffect(defender.x, defender.y - 54);
        // Push local melee attacker back if close
        if (!msg.reflectedProj && Math.abs(local.x - defender.x) < 200) {
          const pushDir = local.x < defender.x ? -1 : 1;
          local.vx = pushDir * 320;
          local.state = 'hurt';
          local.stateTime = 0;
          local.stunDur = 0.36;
        }
        if (msg.reflectedProj) {
          const r = msg.reflectedProj;
          this.projectiles.push({
            id: r.id,
            owner: msg.defenderSlot,
            kind: r.kind ?? 'slipper',
            x: r.x,
            y: r.y,
            vx: r.vx,
            vy: r.vy,
            age: 0,
            maxAge: 2.0,
            spin: 0,
            reflected: true,
            hitDone: false,
          });
        }
        break;
      }
      case 'blocked': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        const defender = msg.defenderSlot === 'host' ? this.hostFighter : this.guestFighter;
        this.hooks.onPlayEnergyBlock?.();
        this.spawnPopup(defender.x, defender.y - 98, 'BOING!', '#7fd6ff', '#1b4766', 0.95);
        break;
      }
      case 'round_end': {
        if (msg.gameId !== this.gameId) return;
        this.wins = { host: msg.winsHost, guest: msg.winsGuest };
        if (this.phase === 'fighting') {
          this.finishRound(msg.winnerSlot, msg.reason, false);
        }
        if (msg.matchWinner !== null && this.phase !== 'match_over') {
          this.scheduleTimer(() => {
            if (this.isOpen) this.enterMatchOver(msg.matchWinner!);
          }, 1800);
        }
        break;
      }
      case 'sync_req': {
        if (!this.isOpen || !this.isOnlineMatch() || !this.gameId) return;
        if (this.getMySlot() === 'host') {
          this.hooks.sendPacket({
            game: 'pillowduel',
            k: 'round_start',
            gameId: this.gameId,
            round: this.round,
            winsHost: this.wins.host,
            winsGuest: this.wins.guest,
          });
        }
        break;
      }
      case 'exit': {
        if (!this.isOpen || !this.isOnlineMatch()) return;
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(
          tx(`🏡 ${msg.byName} 退出了枕头大乱斗，已切换单人 AI 陪练`, `🏡 ${msg.byName} keluar, beralih ke AI Solo`)
        );
        this.soloAiMode = true;
        this.updateNetworkBadge();
        break;
      }
    }
  }

  public handleRemoteState(pkt: PillowStatePacket): void {
    if (!this.isOpen || this.soloAiMode) return;
    if (pkt.gameId !== this.gameId || pkt.round !== this.round) return;
    if (pkt.slot === this.getMySlot()) return;

    const remote = pkt.slot === 'host' ? this.hostFighter : this.guestFighter;
    if (pkt.seq < remote.lastRemoteSeq && remote.lastRemoteSeq - pkt.seq < 200) return;
    remote.lastRemoteSeq = pkt.seq;

    remote.targetX = clamp(pkt.x, LEFT_WALL, RIGHT_WALL);
    remote.targetY = clamp(pkt.y, 60, GROUND_Y);
    remote.vx = pkt.vx;
    remote.vy = pkt.vy;
    remote.facing = pkt.facing;
    remote.state = pkt.state;
    remote.stateTime = pkt.stateTime;
    remote.hp = clamp(pkt.hp, 0, MAX_HP);
    remote.energy = clamp(pkt.energy, 0, MAX_ENERGY);
    remote.item = pkt.item;
    remote.itemCharges = pkt.itemCharges;
  }

  private handleIncomingHitOnLocal(
    msg: Extract<PartyGameMsg, { game: 'pillowduel'; k: 'hit' }>
  ): void {
    const local = this.getLocalFighter();
    if (local.invulnTimer > 0) return;
    const now = performance.now();
    const inParryWindow =
      (local.state === 'guard' || this.inputGuard) && now - local.guardPressedAt <= PARRY_WINDOW_MS + 40;

    if (inParryWindow) {
      // PERFECT PARRY!
      local.state = 'parry';
      local.stateTime = 0;
      local.parryFlash = 0.45;
      local.energy = Math.min(MAX_ENERGY, local.energy + 28);
      this.hitStopMs = 70;
      this.shakeAmp = 6;
      this.hooks.onPlayPillowParry?.();
      this.spawnParryEffect(local.x, local.y - 54);

      let reflectedProj:
        | { id: string; kind?: 'slipper' | 'mini_pillow'; x: number; y: number; vx: number; vy: number }
        | undefined;
      if (msg.moveKind === 'slipper' || msg.moveKind === 'mini_pillow') {
        if (msg.projId) {
          const existing = this.projectiles.find((p) => p.id === msg.projId);
          if (existing) existing.hitDone = true;
        }
        const opp = this.getOpponentFighter();
        const dir: 1 | -1 = opp.x >= local.x ? 1 : -1;
        local.facing = dir;
        const isMini = msg.moveKind === 'mini_pillow';
        const rId = `${local.slot}-ref-${this.projSeq++}`;
        reflectedProj = {
          id: rId,
          kind: isMini ? 'mini_pillow' : 'slipper',
          x: local.x + dir * 36,
          y: local.y - 50,
          vx: dir * (isMini ? 640 : 670),
          vy: isMini ? -38 : -55,
        };
        this.projectiles.push({
          id: rId,
          owner: local.slot,
          kind: isMini ? 'mini_pillow' : 'slipper',
          x: reflectedProj.x,
          y: reflectedProj.y,
          vx: reflectedProj.vx,
          vy: reflectedProj.vy,
          age: 0,
          maxAge: 2.0,
          spin: 0,
          reflected: true,
          hitDone: false,
        });
      }

      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'parry',
        gameId: this.gameId,
        round: this.round,
        hitId: msg.hitId,
        defenderSlot: local.slot,
        reflectedProj,
      });
      this.syncActionButtonsUI();
      return;
    }

    const holdingGuard = local.state === 'guard' || this.inputGuard;
    const isOverheadBypass = msg.moveKind === 'air_slam';
    if (holdingGuard && !msg.guardBreak && !isOverheadBypass && msg.moveKind !== 'special') {
      // Blocked cleanly
      local.energy = Math.min(MAX_ENERGY, local.energy + 10);
      local.vx = msg.knockbackX * 0.45;
      this.hitStopMs = 45;
      this.hooks.onPlayEnergyBlock?.();
      this.spawnPuffBurst(local.x + local.facing * 22, local.y - 52, 7, '#d9f4ff');
      this.spawnPopup(local.x, local.y - 98, 'BOING!', '#7fd6ff', '#1b4766', 0.95);
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'blocked',
        gameId: this.gameId,
        round: this.round,
        hitId: msg.hitId,
        defenderSlot: local.slot,
      });
      return;
    }

    // Apply damage
    let dmg = msg.damage;
    let brokeGuard = false;
    if (holdingGuard && (msg.guardBreak || isOverheadBypass)) {
      dmg = isOverheadBypass ? Math.round(msg.damage * 0.85) : Math.round(msg.damage * 0.65);
      brokeGuard = true;
    } else if (holdingGuard && msg.moveKind === 'special') {
      dmg = Math.max(6, Math.round(msg.damage * 0.28));
    }

    this.applyDamageToFighter(
      local,
      dmg,
      msg.knockbackX,
      msg.knockbackY,
      msg.moveKind,
      brokeGuard
    );
  }

  // === Main Loop ===

  private startLoop(): void {
    this.stopLoop();
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (!this.isOpen) return;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.update(rawDt, now);
      this.render();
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

  private scheduleTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((t) => t !== id);
      fn();
    }, ms);
    this.timers.push(id);
  }

  private clearTimers(): void {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
  }

  private update(dt: number, nowMs: number): void {
    this.elapsedSec += dt;

    if (this.specialBannerTimer > 0) {
      this.specialBannerTimer = Math.max(0, this.specialBannerTimer - dt);
    }
    if (this.shakeAmp > 0) {
      this.shakeAmp = Math.max(0, this.shakeAmp - dt * 28);
    }

    // Particles & popups still animate gently during hitstop for luscious visual pop
    this.updateParticles(dt);

    // Hit-stop simulation freeze (50~70ms)
    if (this.hitStopMs > 0) {
      this.hitStopMs = Math.max(0, this.hitStopMs - dt * 1000);
      return;
    }

    // Smooth trailing HP bars
    for (const f of [this.hostFighter, this.guestFighter]) {
      if (f.trailHp > f.hp) {
        f.trailHp = Math.max(f.hp, f.trailHp - dt * 55);
      } else {
        f.trailHp = f.hp;
      }
      if (f.hurtFlash > 0) f.hurtFlash = Math.max(0, f.hurtFlash - dt);
      if (f.parryFlash > 0) f.parryFlash = Math.max(0, f.parryFlash - dt);
      if (f.invulnTimer > 0) f.invulnTimer = Math.max(0, f.invulnTimer - dt);
      if (f.miniThrowShake > 0) f.miniThrowShake = Math.max(0, f.miniThrowShake - dt);
      if (f.squashTimer > 0) {
        f.squashTimer = Math.max(0, f.squashTimer - dt);
        if (f.squashTimer <= 0) f.squashKind = 'none';
      }
    }

    if (this.phase === 'round_intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.showBanner(PARTY_TEXT.pdFightGo(), 0.72);
        this.hooks.onPlayComboChord(2);
      }
      this.syncBarsUI();
      return;
    }

    if (this.phase === 'round_over') {
      this.phaseTimer -= dt;
      this.stepFighterPhysics(this.hostFighter, dt, false);
      this.stepFighterPhysics(this.guestFighter, dt, false);
      if (this.phaseTimer <= 0 && this.wins.host < 2 && this.wins.guest < 2 && this.round < 3) {
        if (!this.isOnlineMatch() || this.getMySlot() === 'host') {
          this.beginRound(this.round + 1);
        }
      }
      this.syncBarsUI();
      return;
    }

    if (this.phase !== 'fighting') {
      // Gentle idle animation in lobby / match_over
      this.hostFighter.stateTime += dt;
      this.guestFighter.stateTime += dt;
      return;
    }

    // Round timer
    this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
    if (this.roundTimeLeft <= 0 && (!this.isOnlineMatch() || this.getMySlot() === 'host')) {
      const winner: PartySlot | 'draw' =
        this.hostFighter.hp > this.guestFighter.hp
          ? 'host'
          : this.guestFighter.hp > this.hostFighter.hp
            ? 'guest'
            : 'draw';
      this.finishRound(winner, 'timeout', true);
      return;
    }

    // Local fighter control
    const local = this.getLocalFighter();
    const opp = this.getOpponentFighter();
    this.applyLocalControl(local, opp, dt);
    this.stepFighterPhysics(local, dt, true);

    // Opponent: AI or network interpolated
    if (this.soloAiMode) {
      this.updateAi(opp, local, dt, nowMs);
      this.stepFighterPhysics(opp, dt, true);
    } else {
      // Smooth remote interpolation
      opp.x += (opp.targetX - opp.x) * Math.min(1, dt * 18);
      opp.y += (opp.targetY - opp.y) * Math.min(1, dt * 18);
      opp.stateTime += dt;
      if (opp.state === 'walk' || opp.state === 'dash') {
        opp.walkCycle += dt * (opp.state === 'dash' ? 14 : 9);
      }
    }

    // Soft body push-apart ONLY when both fighters are grounded (allows jumping over opponent's head to escape corners!)
    const dx = this.guestFighter.x - this.hostFighter.x;
    const minSep = 54;
    const bothGrounded =
      this.hostFighter.y >= GROUND_Y - 24 && this.guestFighter.y >= GROUND_Y - 24;
    if (bothGrounded && Math.abs(dx) < minSep) {
      const push = (minSep - Math.abs(dx)) * 0.5;
      const sign = dx >= 0 ? 1 : -1;
      if (this.soloAiMode) {
        this.hostFighter.x = clamp(this.hostFighter.x - sign * push, LEFT_WALL, RIGHT_WALL);
        this.guestFighter.x = clamp(this.guestFighter.x + sign * push, LEFT_WALL, RIGHT_WALL);
      } else {
        const mySign = local.slot === 'host' ? -sign : sign;
        local.x = clamp(local.x + mySign * push * 0.8, LEFT_WALL, RIGHT_WALL);
      }
    }

    // Classic arcade auto-face opponent (whenever not in airborne hitstun)
    this.updateAutoFacing(this.hostFighter, this.guestFighter);
    this.updateAutoFacing(this.guestFighter, this.hostFighter);

    // Balloon items spawning (Host or Solo)
    if (!this.isOnlineMatch() || this.getMySlot() === 'host') {
      this.nextItemSpawnIn -= dt;
      if (this.nextItemSpawnIn <= 0 && this.balloonItems.filter((b) => !b.picked).length < 1) {
        this.nextItemSpawnIn = 12 + Math.random() * 3;
        const kind: PillowDuelItemKind = Math.random() < 0.5 ? 'giant_pillow' : 'slipper';
        const x = 310 + Math.random() * 340;
        const id = this.nextItemId++;
        this.balloonItems.push({
          id,
          kind,
          x,
          y: 44,
          targetY: GROUND_Y - 56,
          swayPhase: Math.random() * Math.PI * 2,
          picked: false,
        });
        if (this.isOnlineMatch()) {
          this.hooks.sendPacket({
            game: 'pillowduel',
            k: 'item_spawn',
            gameId: this.gameId,
            round: this.round,
            itemId: id,
            kind,
            x,
          });
        }
      }
    }

    this.updateBalloonItems(dt);
    this.updateMeleeAndSpecialSpawns();
    this.updateProjectiles(dt);

    // Check KO
    if (local.hp <= 0) {
      this.finishRound(opp.slot, 'ko', true);
    } else if (this.soloAiMode && opp.hp <= 0) {
      this.finishRound(local.slot, 'ko', false);
    }

    // Stream local state at ~25Hz (38ms P2P / 42ms CF / 50ms MQTT)
    if (this.isOnlineMatch() && this.hooks.sendPillowState) {
      const diag = this.hooks.getNetworkDiagnostics?.();
      const interval = diag?.channel === 'P2P' ? 38 : diag?.channel === 'CF' ? 42 : 50;
      if (nowMs - this.lastStateSentAt >= interval) {
        this.lastStateSentAt = nowMs;
        this.hooks.sendPillowState({
          gameId: this.gameId,
          slot: local.slot,
          round: this.round,
          x: Math.round(local.x * 10) / 10,
          y: Math.round(local.y * 10) / 10,
          vx: Math.round(local.vx),
          vy: Math.round(local.vy),
          facing: local.facing,
          state: local.state,
          stateTime: Math.round(local.stateTime * 1000) / 1000,
          hp: Math.round(local.hp),
          energy: Math.round(local.energy),
          item: local.item,
          itemCharges: local.itemCharges,
          seq: this.stateSendSeq++,
        });
      }
    }

    this.syncBarsUI();
    this.syncActionButtonsUI();
  }

  private applyLocalControl(f: Fighter, opp: Fighter, dt: number): void {
    const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);

    if (this.inputGuard && (f.state === 'idle' || f.state === 'walk' || f.state === 'guard')) {
      f.state = 'guard';
      f.vx *= Math.max(0, 1 - dt * 14);
      this.updateAutoFacing(f, opp);
      return;
    }

    if (f.state === 'idle' || f.state === 'walk') {
      this.updateAutoFacing(f, opp);
      if (moveDir !== 0) {
        // Walking backward is slightly more measured, walking forward is brisk
        const speedMul = moveDir === f.facing ? 1 : 0.92;
        f.vx = moveDir * MOVE_SPEED * speedMul;
        f.state = 'walk';
      } else {
        f.vx *= Math.max(0, 1 - dt * 18);
        f.state = 'idle';
      }
    } else if (f.state === 'jump') {
      this.updateAutoFacing(f, opp);
      if (moveDir !== 0) {
        f.vx += moveDir * MOVE_SPEED * 9.5 * dt;
        f.vx = clamp(f.vx, -MOVE_SPEED * 1.2, MOVE_SPEED * 1.2);
      }
    }
  }

  private stepFighterPhysics(f: Fighter, dt: number, advanceStates: boolean): void {
    f.stateTime += dt;
    if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    if (f.miniThrowCooldown > 0) f.miniThrowCooldown = Math.max(0, f.miniThrowCooldown - dt);

    // Air slam dive impulse once anticipation completes
    if (f.state === 'air_slam' && !f.airSlamPlunged && f.stateTime >= AIR_SLAM_STARTUP) {
      f.airSlamPlunged = true;
      f.vy = Math.max(f.vy, 540);
      f.vx = f.facing * MOVE_SPEED * 1.18;
    }

    // Friction on ground during attacks/hurt
    if (
      f.y >= GROUND_Y - 1 &&
      (f.state === 'light' ||
        f.state === 'heavy' ||
        f.state === 'air_slam' ||
        f.state === 'throw' ||
        f.state === 'mini_throw' ||
        f.state === 'special' ||
        f.state === 'hurt' ||
        f.state === 'guard_break' ||
        f.state === 'parry' ||
        f.state === 'ko' ||
        f.state === 'win')
    ) {
      f.vx *= Math.max(0, 1 - dt * (f.state === 'hurt' ? 6.5 : 10));
    }

    // Gravity
    const wasAirborne = f.y < GROUND_Y - 1;
    if (f.y < GROUND_Y || f.vy < 0) {
      const gravMul = f.state === 'air_slam' && !f.airSlamPlunged ? 0.35 : 1;
      f.vy += GRAVITY * gravMul * dt;
    }

    f.x = clamp(f.x + f.vx * dt, LEFT_WALL, RIGHT_WALL);
    f.y += f.vy * dt;

    if (f.y >= GROUND_Y) {
      f.y = GROUND_Y;
      f.vy = 0;
      if (wasAirborne) {
        // Trigger landing squash & elastic rebound!
        f.squashKind = 'land';
        f.squashTimer = 0.2;
        this.spawnPuffBurst(f.x, GROUND_Y - 2, f.state === 'air_slam' ? 8 : 4, '#fff7e8');
        if (f.state === 'jump') {
          f.state = 'idle';
          f.stateTime = 0;
          this.updateAutoFacing(f, this.getOpponentOf(f), true);
        } else if (f.state === 'air_slam' && f.stateTime < AIR_SLAM_STARTUP + AIR_SLAM_ACTIVE) {
          // Brief touchdown shockwave recovery after landing an air slam
          f.stateTime = Math.max(f.stateTime, AIR_SLAM_STARTUP + AIR_SLAM_ACTIVE - 0.05);
        }
      }
    }

    if (f.state === 'walk' || f.state === 'dash') {
      f.walkCycle += dt * (f.state === 'dash' ? 14 : 9);
    }

    if (!advanceStates) return;

    // State duration transitions
    if (f.state === 'dash' && f.stateTime >= DASH_DUR) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
    } else if (f.state === 'light') {
      const dur = f.swingHeavyGiant ? GIANT_TOTAL : LIGHT_TOTAL;
      if (f.stateTime >= dur) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
      }
    } else if (f.state === 'heavy') {
      const dur = f.swingHeavyGiant ? GIANT_TOTAL : HEAVY_TOTAL;
      if (f.stateTime >= dur) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
      }
    } else if (f.state === 'air_slam') {
      if (f.stateTime >= AIR_SLAM_TOTAL) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
        f.airSlamPlunged = false;
      }
    } else if (f.state === 'throw' && f.stateTime >= THROW_TOTAL) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
    } else if (f.state === 'mini_throw' && f.stateTime >= MINI_THROW_TOTAL) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
    } else if (f.state === 'special' && f.stateTime >= SPECIAL_TOTAL) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
    } else if (f.state === 'parry' && f.stateTime >= 0.24) {
      f.state = 'idle';
      f.stateTime = 0;
    } else if (f.state === 'hurt' && f.stateTime >= f.stunDur) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
      // Grant wakeup / recovery invulnerability (~0.42s) to prevent infinite corner traps
      f.invulnTimer = Math.max(f.invulnTimer, WAKEUP_INVULN_SEC);
      f.comboHitsTaken = 0;
      this.updateAutoFacing(f, this.getOpponentOf(f), true);
    } else if (f.state === 'guard_break' && f.stateTime >= 0.52) {
      f.state = 'idle';
      f.stateTime = 0;
      f.invulnTimer = Math.max(f.invulnTimer, WAKEUP_INVULN_SEC);
      f.comboHitsTaken = 0;
      this.updateAutoFacing(f, this.getOpponentOf(f), true);
    }
  }

  private updateAi(ai: Fighter, player: Fighter, dt: number, nowMs: number): void {
    this.aiThinkTimer -= dt;
    const dx = player.x - ai.x;
    const dist = Math.abs(dx);
    const dirToPlayer: 1 | -1 = dx >= 0 ? 1 : -1;
    const playerCornered = player.x < LEFT_WALL + 110 || player.x > RIGHT_WALL - 110;
    this.updateAutoFacing(ai, player);

    // React to incoming slipper or giant cannon!
    const incomingProj = this.projectiles.find(
      (p) => p.owner !== ai.slot && !p.hitDone && Math.abs(p.x - ai.x) < 145
    );
    if (incomingProj && this.canAct(ai)) {
      if (Math.random() < 0.075) {
        if ((incomingProj.kind === 'slipper' || incomingProj.kind === 'mini_pillow') && Math.random() < 0.5) {
          ai.guardPressedAt = nowMs;
          ai.state = 'guard';
          this.aiGuardUntil = nowMs + 260;
          return;
        } else {
          this.triggerJump(ai);
          return;
        }
      }
    }

    // Release temporary AI guard
    if (ai.state === 'guard') {
      if (nowMs >= this.aiGuardUntil) {
        ai.state = 'idle';
        ai.stateTime = 0;
      } else {
        ai.vx *= Math.max(0, 1 - dt * 12);
        ai.facing = dirToPlayer;
        return;
      }
    }

    if (this.aiThinkTimer <= 0) {
      // Relax corner cadence slightly so players aren't endlessly trapped against the wall
      this.aiThinkTimer = playerCornered
        ? 0.28 + Math.random() * 0.24
        : 0.16 + Math.random() * 0.18;
      this.aiAggression = clamp(this.aiAggression + (Math.random() - 0.5) * 0.18, 0.32, 0.72);

      // Respect player's wakeup invulnerability frames — step back slightly instead of spamming
      if (player.invulnTimer > 0.05) {
        this.aiMoveDir = dist < 130 ? (-dirToPlayer as -1 | 1) : 0;
      } else {
        // Chase dropped balloon item if close and reachable
        const activeItem = this.balloonItems.find((b) => !b.picked && b.y > GROUND_Y - 125);
        if (activeItem && Math.abs(activeItem.x - ai.x) < 260 && dist > 100) {
          this.aiMoveDir = activeItem.x > ai.x ? 1 : -1;
        } else if (ai.energy >= MAX_ENERGY && dist < 440 && this.canAct(ai) && Math.random() < 0.4) {
          ai.facing = dirToPlayer;
          this.triggerSpecial(ai);
          return;
        } else if (ai.item === 'slipper' && dist > 170 && dist < 560 && this.canAct(ai) && Math.random() < 0.5) {
          ai.facing = dirToPlayer;
          this.triggerLight(ai);
          return;
        } else if (
          dist >= 210 &&
          dist <= 560 &&
          ai.miniThrowCooldown <= 0 &&
          nowMs >= this.aiNextMiniThrowAt &&
          this.canAct(ai) &&
          Math.random() < 0.28
        ) {
          ai.facing = dirToPlayer;
          this.aiNextMiniThrowAt = nowMs + 6000 + Math.random() * 2500;
          this.triggerMiniPillowThrow(ai);
          return;
        } else if (dist < 118 && this.canAct(ai)) {
          ai.facing = dirToPlayer;
          const playerSwingingHeavy = player.state === 'heavy' && player.stateTime < HEAVY_STARTUP;
          const roll = Math.random();
          if (playerCornered && roll < 0.38) {
            // Give breathing room at the corner!
            this.aiMoveDir = -dirToPlayer as -1 | 1;
          } else if (playerSwingingHeavy && roll < 0.5) {
            this.triggerLight(ai);
            return;
          } else if (player.state === 'guard' && roll < 0.54) {
            this.triggerHeavy(ai);
            return;
          } else if ((player.state === 'light' || player.state === 'heavy') && roll < 0.3) {
            ai.guardPressedAt = nowMs;
            ai.state = 'guard';
            this.aiGuardUntil = nowMs + 320;
            return;
          } else if (roll < 0.54) {
            this.triggerLight(ai);
            return;
          } else if (roll < 0.72) {
            this.triggerHeavy(ai);
            return;
          } else {
            this.aiMoveDir = -dirToPlayer as -1 | 1;
          }
        } else if (dist > 140) {
          this.aiMoveDir = dirToPlayer;
          if (dist > 260 && ai.dashCooldown <= 0 && Math.random() < 0.18) {
            this.triggerDash(dirToPlayer, ai);
            return;
          }
        } else {
          this.aiMoveDir = Math.random() < 0.45 ? dirToPlayer : 0;
        }
      }
    }

    if (ai.state === 'idle' || ai.state === 'walk') {
      if (this.aiMoveDir !== 0) {
        ai.vx = this.aiMoveDir * MOVE_SPEED * 0.86;
        ai.state = 'walk';
      } else {
        ai.vx *= Math.max(0, 1 - dt * 16);
        ai.state = 'idle';
      }
    }
  }

  private updateBalloonItems(dt: number): void {
    const local = this.getLocalFighter();
    const candidates = this.soloAiMode ? [this.hostFighter, this.guestFighter] : [local];

    for (const item of this.balloonItems) {
      if (item.picked) continue;
      item.swayPhase += dt * 2.6;
      if (item.y < item.targetY) {
        item.y = Math.min(item.targetY, item.y + dt * 92);
      }
      const drawX = item.x + Math.sin(item.swayPhase) * 14;
      const drawY = item.y + Math.cos(item.swayPhase * 1.4) * 5;

      for (const f of candidates) {
        if (f.state === 'ko' || f.state === 'win') continue;
        const fCenterY = f.y - 48;
        if (Math.hypot(f.x - drawX, fCenterY - drawY) < 52) {
          item.picked = true;
          this.equipItem(f, item.kind);
          this.spawnPuffBurst(drawX, drawY, 12, '#ffe8a3');
          this.hooks.onPlayPillowPickup?.();
          if (this.isOnlineMatch()) {
            this.hooks.sendPacket({
              game: 'pillowduel',
              k: 'item_pick',
              gameId: this.gameId,
              round: this.round,
              itemId: item.id,
              slot: f.slot,
            });
          }
          break;
        }
      }
    }
    this.balloonItems = this.balloonItems.filter((b) => !b.picked);
  }

  private equipItem(f: Fighter, kind: PillowDuelItemKind): void {
    f.item = kind;
    f.itemCharges = kind === 'giant_pillow' ? 2 : 1;
    const label = kind === 'giant_pillow' ? '☁️ ×2!' : '🩴 GET!';
    this.spawnPopup(f.x, f.y - 108, label, '#fff29c', '#7c4814', 1.0);
    this.syncActionButtonsUI();
  }

  private updateMeleeAndSpecialSpawns(): void {
    const attackers = this.soloAiMode ? [this.hostFighter, this.guestFighter] : [this.getLocalFighter()];

    for (const atk of attackers) {
      const def = atk.slot === 'host' ? this.guestFighter : this.hostFighter;

      // Mini-pillow ranged throw release (after 0.18s startup wind-up)
      if (atk.state === 'mini_throw' && !atk.hitConfirmedThisSwing && atk.stateTime >= MINI_THROW_STARTUP) {
        atk.hitConfirmedThisSwing = true;
        const projId = `${atk.slot}-mp-${this.projSeq++}-${Date.now().toString(36)}`;
        const px = atk.x + atk.facing * 40;
        const py = atk.y - 48;
        const vx = atk.facing * 455;
        const vy = -52;
        this.projectiles.push({
          id: projId,
          owner: atk.slot,
          kind: 'mini_pillow',
          x: px,
          y: py,
          vx,
          vy,
          age: 0,
          maxAge: 2.0,
          spin: 0,
          reflected: false,
          hitDone: false,
        });
        this.hooks.onPlayPillowWhoosh?.(false);
        this.spawnFeathers(px, py, 5, false);
        if (this.isOnlineMatch() && atk.slot === this.getMySlot()) {
          this.hooks.sendPacket({
            game: 'pillowduel',
            k: 'projectile',
            gameId: this.gameId,
            round: this.round,
            projId,
            ownerSlot: atk.slot,
            kind: 'mini_pillow',
            x: px,
            y: py,
            vx,
            vy,
          });
        }
        continue;
      }

      // Special projectile spawn
      if (atk.state === 'special' && !atk.hitConfirmedThisSwing && atk.stateTime >= SPECIAL_STARTUP) {
        atk.hitConfirmedThisSwing = true;
        const kind: 'tornado' | 'cannon' = atk.character === 'lin' ? 'tornado' : 'cannon';
        const projId = `${atk.slot}-sp-${this.projSeq++}-${Date.now().toString(36)}`;
        const px = atk.x + atk.facing * 56;
        const py = atk.y - (kind === 'cannon' ? 48 : 52);
        const vx = atk.facing * (kind === 'tornado' ? 430 : 535);
        this.projectiles.push({
          id: projId,
          owner: atk.slot,
          kind,
          x: px,
          y: py,
          vx,
          vy: 0,
          age: 0,
          maxAge: 2.0,
          spin: 0,
          reflected: false,
          hitDone: false,
        });
        this.shakeAmp = 5;
        if (this.isOnlineMatch() && atk.slot === this.getMySlot()) {
          this.hooks.sendPacket({
            game: 'pillowduel',
            k: 'projectile',
            gameId: this.gameId,
            round: this.round,
            projId,
            ownerSlot: atk.slot,
            kind,
            x: px,
            y: py,
            vx,
            vy: 0,
          });
        }
        continue;
      }

      // Melee & Air Slam active window checks
      if (atk.hitConfirmedThisSwing) continue;
      if (atk.state !== 'light' && atk.state !== 'heavy' && atk.state !== 'air_slam') continue;
      if (def.invulnTimer > 0) continue;

      const isGiant = atk.swingHeavyGiant;
      const isAirSlam = atk.state === 'air_slam';
      const isHeavy = atk.state === 'heavy';
      const startup = isAirSlam
        ? AIR_SLAM_STARTUP
        : isGiant
          ? GIANT_STARTUP
          : isHeavy
            ? HEAVY_STARTUP
            : LIGHT_STARTUP;
      const active = isAirSlam
        ? AIR_SLAM_ACTIVE
        : isGiant
          ? GIANT_ACTIVE
          : isHeavy
            ? HEAVY_ACTIVE
            : LIGHT_ACTIVE;

      if (atk.stateTime < startup || atk.stateTime > startup + active) continue;

      const reach = isGiant ? 168 : isHeavy ? 124 : isAirSlam ? 116 : 98;
      const hitCenterX = atk.x + atk.facing * (reach * 0.52);
      const dx = Math.abs(def.x - hitCenterX);
      const dySigned = def.y - atk.y;
      const verticalOk = isAirSlam ? dySigned >= -36 && dySigned <= 152 : Math.abs(dySigned) <= 78;
      const inFront = (def.x - atk.x) * atk.facing >= (isAirSlam ? -38 : -24);

      if (inFront && dx <= reach * 0.58 + 26 && verticalOk && def.state !== 'ko') {
        atk.hitConfirmedThisSwing = true;
        const moveKind: PillowDuelMoveKind = isGiant
          ? 'giant'
          : isAirSlam
            ? 'air_slam'
            : isHeavy
              ? 'heavy'
              : 'light';
        const damage = isGiant ? 24 : isHeavy ? 22 : isAirSlam ? 16 : 10;
        const kbX = atk.facing * (isGiant ? 435 : isHeavy ? 395 : isAirSlam ? 305 : 205);
        const kbY = isGiant ? -275 : isHeavy ? -245 : isAirSlam ? -195 : -145;
        const guardBreak = isGiant || isHeavy || isAirSlam;
        const hitX = (atk.x + def.x) * 0.5;
        const hitY = def.y - 52;

        atk.energy = Math.min(MAX_ENERGY, atk.energy + (isGiant ? 16 : isHeavy || isAirSlam ? 15 : 12));
        this.resolveHitByAttacker(atk, def, moveKind, damage, kbX, kbY, guardBreak, hitX, hitY);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const localSlot = this.getMySlot();

    for (const p of this.projectiles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'slipper') {
        p.vy += 220 * dt;
        p.spin += dt * 16 * (p.vx >= 0 ? 1 : -1);
        if (p.y > GROUND_Y - 14) {
          p.y = GROUND_Y - 14;
          p.vy = -Math.abs(p.vy) * 0.45;
        }
      } else if (p.kind === 'mini_pillow') {
        p.vy += (p.reflected ? 120 : 145) * dt;
        p.spin += dt * (p.reflected ? 19 : 13.5) * (p.vx >= 0 ? 1 : -1);
        // Fluffy feather trail behind spinning throw pillow
        if (Math.random() < Math.min(0.85, dt * 26)) {
          this.particles.push({
            x: p.x - Math.sign(p.vx || 1) * 10 + (Math.random() - 0.5) * 8,
            y: p.y + (Math.random() - 0.5) * 8,
            vx: -p.vx * 0.12 + (Math.random() - 0.5) * 34,
            vy: -16 + (Math.random() - 0.5) * 26,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 7,
            swayPhase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 0.42 + Math.random() * 0.25,
            size: 5 + Math.random() * 3.5,
            color: p.reflected ? '#fff0a6' : p.owner === 'host' ? '#fff7eb' : '#ffeef5',
            kind: 'feather',
          });
        }
        if (p.reflected && Math.random() < Math.min(0.5, dt * 14)) {
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: -p.vx * 0.08,
            vy: (Math.random() - 0.5) * 30,
            rot: Math.random() * Math.PI,
            vrot: 6,
            swayPhase: 0,
            life: 0,
            maxLife: 0.26,
            size: 5,
            color: '#ffe066',
            kind: 'star',
          });
        }
        if (p.y > GROUND_Y - 14) {
          p.y = GROUND_Y - 14;
          if (Math.abs(p.vy) > 95) {
            p.vy = -Math.abs(p.vy) * 0.36;
            p.vx *= 0.82;
            this.spawnPuffBurst(p.x, GROUND_Y - 8, 4, '#fff7e8');
          } else {
            p.hitDone = true;
            this.spawnFeathers(p.x, GROUND_Y - 12, 5, false);
          }
        }
      } else {
        p.spin += dt * 12;
        if (Math.random() < 0.65) {
          this.spawnFeathers(p.x, p.y, 1, false);
        }
      }

      if (p.hitDone) continue;

      const target = p.owner === 'host' ? this.guestFighter : this.hostFighter;
      const ownerFighter = p.owner === 'host' ? this.hostFighter : this.guestFighter;
      if (target.invulnTimer > 0) continue;

      // Accurate elliptical hitbox so normal jumps clearly hop over mini pillows, slippers & giant pillow cannons
      const hitRx =
        p.kind === 'mini_pillow' ? 34 : p.kind === 'slipper' ? 40 : p.kind === 'cannon' ? 58 : 56;
      const hitRy =
        p.kind === 'mini_pillow' ? 28 : p.kind === 'slipper' ? 34 : p.kind === 'cannon' ? 44 : 50;
      const targetHurtY = target.y < GROUND_Y - 24 ? target.y - 54 : target.y - 46;
      const normDist =
        Math.pow((target.x - p.x) / hitRx, 2) + Math.pow((targetHurtY - p.y) / hitRy, 2);

      if (target.state !== 'ko' && normDist <= 1) {
        p.hitDone = true;
        // Authoritative hit check only from projectile owner (or both in solo AI)
        if (this.soloAiMode || p.owner === localSlot) {
          const dir = p.vx >= 0 ? 1 : -1;
          const moveKind: PillowDuelMoveKind =
            p.kind === 'slipper' ? 'slipper' : p.kind === 'mini_pillow' ? 'mini_pillow' : 'special';
          const dmg =
            p.kind === 'mini_pillow'
              ? p.reflected
                ? 13
                : 8
              : p.kind === 'slipper'
                ? p.reflected
                  ? 18
                  : 14
                : 30;
          const kbX =
            dir *
            (p.kind === 'mini_pillow'
              ? p.reflected
                ? 225
                : 185
              : p.kind === 'slipper'
                ? 255
                : 455);
          const kbY =
            p.kind === 'mini_pillow'
              ? p.reflected
                ? -145
                : -125
              : p.kind === 'slipper'
                ? -155
                : -290;
          if (p.kind === 'mini_pillow') {
            ownerFighter.energy = Math.min(MAX_ENERGY, ownerFighter.energy + 7);
          }
          this.resolveHitByAttacker(
            ownerFighter,
            target,
            moveKind,
            dmg,
            kbX,
            kbY,
            false,
            p.x,
            p.y,
            p
          );
        } else {
          // Visual puff on non-owner client while waiting for qos:1 hit packet
          this.spawnFeathers(p.x, p.y, 8, false);
        }
      }
    }

    this.projectiles = this.projectiles.filter(
      (p) => !p.hitDone && p.age < p.maxAge && p.x > -100 && p.x < ARENA_W + 100
    );
  }

  private resolveHitByAttacker(
    atk: Fighter,
    def: Fighter,
    moveKind: PillowDuelMoveKind,
    damage: number,
    kbX: number,
    kbY: number,
    guardBreak: boolean,
    hitX: number,
    hitY: number,
    proj?: Projectile
  ): void {
    if (!this.soloAiMode) {
      // Online: attacker immediately plays juicy feedback & broadcasts qos:1 hit event
      const hitId = `${atk.slot}-h-${this.hitSeq++}-${Date.now().toString(36)}`;
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'hit',
        gameId: this.gameId,
        round: this.round,
        hitId,
        attackerSlot: atk.slot,
        moveKind,
        damage,
        knockbackX: kbX,
        knockbackY: kbY,
        guardBreak,
        hitX,
        hitY,
        projId: proj?.id,
      });

      const isBig =
        moveKind === 'heavy' || moveKind === 'air_slam' || moveKind === 'giant' || moveKind === 'special';
      this.hitStopMs = isBig ? 70 : 50;
      this.shakeAmp = moveKind === 'special' || moveKind === 'giant' ? 8 : isBig ? 6 : 3;
      this.hooks.onPlayPillowHit?.(
        moveKind === 'slipper' || moveKind === 'mini_pillow'
          ? 'light'
          : moveKind === 'air_slam'
            ? 'heavy'
            : moveKind
      );
      this.spawnFeathers(hitX, hitY, moveKind === 'giant' ? 32 : isBig ? 18 : 10, isBig);
      const word =
        moveKind === 'giant'
          ? GIANT_WORDS[Math.floor(Math.random() * GIANT_WORDS.length)]
          : moveKind === 'air_slam'
            ? AIR_SLAM_WORDS[Math.floor(Math.random() * AIR_SLAM_WORDS.length)]
            : moveKind === 'slipper'
              ? 'BONK!'
              : moveKind === 'mini_pillow'
                ? damage >= 12
                  ? 'BONK!'
                  : MINI_PILLOW_WORDS[Math.floor(Math.random() * MINI_PILLOW_WORDS.length)]
                : isBig
                  ? HEAVY_WORDS[Math.floor(Math.random() * HEAVY_WORDS.length)]
                  : LIGHT_WORDS[Math.floor(Math.random() * LIGHT_WORDS.length)];
      this.spawnPopup(hitX, hitY - 24, word, '#fff7cf', '#c45836', isBig ? 1.2 : 0.95);
      return;
    }

    if (def.invulnTimer > 0) return;

    // Solo AI mode: full local resolution including Perfect Parry & Slipper Reflect!
    const now = performance.now();
    const isDefenderLocal = def.slot === this.getMySlot();
    const defGuarding = def.state === 'guard' || (isDefenderLocal && this.inputGuard);
    const inParryWindow = defGuarding && now - def.guardPressedAt <= PARRY_WINDOW_MS;

    if (inParryWindow) {
      def.state = 'parry';
      def.stateTime = 0;
      def.parryFlash = 0.45;
      def.energy = Math.min(MAX_ENERGY, def.energy + 28);
      this.hitStopMs = 70;
      this.shakeAmp = 6;
      this.hooks.onPlayPillowParry?.();
      this.spawnParryEffect(def.x, def.y - 54);

      if (proj && (proj.kind === 'slipper' || proj.kind === 'mini_pillow')) {
        const dir: 1 | -1 = atk.x >= def.x ? 1 : -1;
        def.facing = dir;
        const isMini = proj.kind === 'mini_pillow';
        this.projectiles.push({
          id: `${def.slot}-ref-${this.projSeq++}`,
          owner: def.slot,
          kind: isMini ? 'mini_pillow' : 'slipper',
          x: def.x + dir * 36,
          y: def.y - 50,
          vx: dir * (isMini ? 640 : 670),
          vy: isMini ? -38 : -55,
          age: 0,
          maxAge: 2.0,
          spin: 0,
          reflected: true,
          hitDone: false,
        });
      } else if (!proj) {
        // Bounce melee attacker back
        const pushDir = atk.x < def.x ? -1 : 1;
        atk.vx = pushDir * 320;
        atk.state = 'hurt';
        atk.stateTime = 0;
        atk.stunDur = 0.36;
      }
      return;
    }

    const isOverheadBypass = moveKind === 'air_slam';
    if (defGuarding && !guardBreak && !isOverheadBypass && moveKind !== 'special') {
      def.energy = Math.min(MAX_ENERGY, def.energy + 10);
      def.vx = kbX * 0.42;
      this.hitStopMs = 45;
      this.hooks.onPlayEnergyBlock?.();
      this.spawnPuffBurst(hitX, hitY, 8, '#d9f4ff');
      this.spawnPopup(def.x, def.y - 98, 'BOING!', '#7fd6ff', '#1b4766', 0.95);
      return;
    }

    let finalDmg = damage;
    let brokeGuard = false;
    if (defGuarding && (guardBreak || isOverheadBypass)) {
      finalDmg = isOverheadBypass ? Math.round(damage * 0.85) : Math.round(damage * 0.65);
      brokeGuard = true;
    } else if (defGuarding && moveKind === 'special') {
      finalDmg = Math.max(6, Math.round(damage * 0.28));
    }

    this.applyDamageToFighter(def, finalDmg, kbX, kbY, moveKind, brokeGuard);
  }

  private applyDamageToFighter(
    target: Fighter,
    damage: number,
    kbX: number,
    kbY: number,
    moveKind: PillowDuelMoveKind,
    brokeGuard: boolean
  ): void {
    const isBig =
      moveKind === 'heavy' || moveKind === 'air_slam' || moveKind === 'giant' || moveKind === 'special';
    target.comboHitsTaken =
      target.state === 'hurt' || target.state === 'guard_break' ? target.comboHitsTaken + 1 : 1;
    target.hp = Math.max(0, target.hp - damage);
    target.energy = Math.min(MAX_ENERGY, target.energy + Math.round(damage * 0.45));
    target.vx = kbX;
    target.vy = kbY;
    target.hurtFlash = 0.26;
    target.swingHeavyGiant = false;
    target.airSlamPlunged = false;

    const nearCorner = target.x < LEFT_WALL + 115 || target.x > RIGHT_WALL - 115;

    if (target.hp <= 0) {
      target.state = 'ko';
      target.stateTime = 0;
    } else if (brokeGuard) {
      target.state = 'guard_break';
      target.stateTime = 0;
      this.hooks.onPlayEnergyBreak?.();
    } else {
      target.state = 'hurt';
      target.stateTime = 0;
      target.stunDur = isBig ? 0.32 : moveKind === 'mini_pillow' ? 0.2 : 0.22;
      // Corner combo escape protection: after 2 consecutive hits in a combo, grant immediate brief invuln window!
      if (target.comboHitsTaken >= 2 && nearCorner) {
        target.invulnTimer = Math.max(target.invulnTimer, WAKEUP_INVULN_SEC);
        target.stunDur = 0.24;
      }
    }

    this.hitStopMs = isBig || brokeGuard ? 70 : 50;
    this.shakeAmp = moveKind === 'giant' || moveKind === 'special' ? 8.5 : isBig ? 6 : 3.2;

    this.hooks.onPlayPillowHit?.(
      moveKind === 'slipper' || moveKind === 'mini_pillow'
        ? 'light'
        : moveKind === 'air_slam'
          ? 'heavy'
          : moveKind
    );
    const featherCount = moveKind === 'giant' ? 38 : moveKind === 'special' ? 28 : isBig ? 18 : 10;
    this.spawnFeathers(target.x, target.y - 54, featherCount, isBig || brokeGuard);

    if (brokeGuard) {
      const popTxt = moveKind === 'air_slam' ? PARTY_TEXT.pdAirSlamPop() : PARTY_TEXT.pdGuardBreakPop();
      this.spawnPopup(target.x, target.y - 106, popTxt, '#ffdf6b', '#a82c2c', 1.25);
    } else {
      const word =
        moveKind === 'giant'
          ? GIANT_WORDS[Math.floor(Math.random() * GIANT_WORDS.length)]
          : moveKind === 'air_slam'
            ? AIR_SLAM_WORDS[Math.floor(Math.random() * AIR_SLAM_WORDS.length)]
            : moveKind === 'slipper'
              ? 'BONK!'
              : moveKind === 'mini_pillow'
                ? damage >= 12
                  ? 'BONK!'
                  : MINI_PILLOW_WORDS[Math.floor(Math.random() * MINI_PILLOW_WORDS.length)]
                : isBig
                  ? HEAVY_WORDS[Math.floor(Math.random() * HEAVY_WORDS.length)]
                  : LIGHT_WORDS[Math.floor(Math.random() * LIGHT_WORDS.length)];
      this.spawnPopup(
        target.x + (Math.random() - 0.5) * 24,
        target.y - 96,
        word,
        isBig ? '#ffe57f' : '#fff7dc',
        isBig ? '#c4462b' : '#b86c36',
        isBig ? 1.22 : 0.96
      );
    }
  }

  // === Particles & Juice ===

  private spawnFeathers(x: number, y: number, count: number, includeStars: boolean): void {
    const featherColors = ['#ffffff', '#fff8ee', '#ffe8f0', '#e8f5ff', '#fff2cc'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 230;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 24,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        swayPhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.85,
        size: 7 + Math.random() * 6,
        color: featherColors[i % featherColors.length],
        kind: 'feather',
      });
    }
    if (includeStars) {
      const starColors = ['#ffd95e', '#ff9ec7', '#7ee4ff', '#a8f0a5'];
      const n = Math.min(10, Math.max(4, Math.round(count * 0.35)));
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + Math.random() * 0.3;
        const spd = 130 + Math.random() * 140;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 8,
          swayPhase: 0,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.3,
          size: 7 + Math.random() * 5,
          color: starColors[i % starColors.length],
          kind: 'star',
        });
      }
    }
  }

  private spawnPuffBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        rot: 0,
        vrot: 0,
        swayPhase: 0,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.22,
        size: 6 + Math.random() * 7,
        color,
        kind: 'puff',
      });
    }
  }

  private spawnParryEffect(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      swayPhase: 0,
      life: 0,
      maxLife: 0.36,
      size: 20,
      color: '#ffe066',
      kind: 'ring',
    });
    this.spawnFeathers(x, y, 8, true);
    this.spawnPopup(x, y - 48, PARTY_TEXT.pdParryPop(), '#fff48f', '#b56c00', 1.25);
  }

  private spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    stroke: string,
    scale = 1
  ): void {
    this.popups.push({
      x: clamp(x, 90, ARENA_W - 90),
      y: clamp(y, 90, GROUND_Y - 40),
      vy: -52,
      text,
      color,
      stroke,
      scale,
      life: 0,
      maxLife: 0.72,
    });
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.life += dt;
      if (p.kind === 'feather') {
        p.swayPhase += dt * 4.2;
        p.vx *= Math.max(0, 1 - dt * 3.8);
        p.vy = Math.min(72, p.vy + 220 * dt);
        p.x += (p.vx + Math.sin(p.swayPhase) * 34) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      } else if (p.kind === 'star' || p.kind === 'puff') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.max(0, 1 - dt * 4);
        p.vy *= Math.max(0, 1 - dt * 4);
        p.rot += p.vrot * dt;
      } else if (p.kind === 'ring') {
        p.size += dt * 290;
      }
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const pop of this.popups) {
      pop.life += dt;
      pop.y += pop.vy * dt;
      pop.vy *= Math.max(0, 1 - dt * 4);
    }
    this.popups = this.popups.filter((pop) => pop.life < pop.maxLife);
  }

  // === DOM HUD Sync ===

  private syncBarsUI(): void {
    this.p1NameEl.textContent = this.hostFighter.name;
    this.p2NameEl.textContent = this.guestFighter.name;

    this.p1HpFill.style.width = `${clamp(this.hostFighter.hp, 0, 100)}%`;
    this.p1HpTrail.style.width = `${clamp(this.hostFighter.trailHp, 0, 100)}%`;
    this.p2HpFill.style.width = `${clamp(this.guestFighter.hp, 0, 100)}%`;
    this.p2HpTrail.style.width = `${clamp(this.guestFighter.trailHp, 0, 100)}%`;

    this.p1EnFill.style.width = `${clamp(this.hostFighter.energy, 0, 100)}%`;
    this.p2EnFill.style.width = `${clamp(this.guestFighter.energy, 0, 100)}%`;
    this.p1EnFill.classList.toggle('full', this.hostFighter.energy >= MAX_ENERGY);
    this.p2EnFill.classList.toggle('full', this.guestFighter.energy >= MAX_ENERGY);

    this.p1WinsEl.textContent = `${this.wins.host >= 1 ? '★' : '☆'} ${this.wins.host >= 2 ? '★' : '☆'}`;
    this.p2WinsEl.textContent = `${this.wins.guest >= 1 ? '★' : '☆'} ${this.wins.guest >= 2 ? '★' : '☆'}`;

    const setItemPill = (el: HTMLSpanElement, f: Fighter) => {
      if (!f.item) {
        el.classList.add('hidden');
      } else {
        el.classList.remove('hidden');
        el.textContent = f.item === 'giant_pillow' ? `☁️ ×${f.itemCharges}` : '🩴';
      }
    };
    setItemPill(this.p1ItemEl, this.hostFighter);
    setItemPill(this.p2ItemEl, this.guestFighter);

    this.timerEl.textContent = String(Math.ceil(this.roundTimeLeft));
    this.timerEl.classList.toggle('urgent', this.roundTimeLeft <= 10 && this.phase === 'fighting');
    this.roundTagEl.textContent = `R${this.round} · BO3`;
  }

  private syncActionButtonsUI(): void {
    const local = this.getLocalFighter();
    const specReady = local.energy >= MAX_ENERGY && this.phase === 'fighting';
    this.btnSpecial.disabled = !specReady;
    this.btnSpecial.classList.toggle('ready', specReady);

    const lightIco = this.btnLight.querySelector('.pd-btn-ico')!;
    const lightLbl = this.btnLight.querySelector('.pd-btn-lbl')!;
    const heavyIco = this.btnHeavy.querySelector('.pd-btn-ico')!;
    const heavyLbl = this.btnHeavy.querySelector('.pd-btn-lbl')!;

    if (local.item === 'slipper') {
      this.btnLight.classList.add('item-glow');
      this.btnHeavy.classList.remove('item-glow');
      lightIco.textContent = '🩴';
      lightLbl.textContent = PARTY_TEXT.pdThrowSlipper();
      heavyIco.textContent = '💥';
      heavyLbl.textContent = PARTY_TEXT.pdHeavy();
    } else if (local.item === 'giant_pillow' && local.itemCharges > 0) {
      this.btnLight.classList.add('item-glow');
      this.btnHeavy.classList.add('item-glow');
      lightIco.textContent = '☁️';
      lightLbl.textContent = `${PARTY_TEXT.pdLight()} ×${local.itemCharges}`;
      heavyIco.textContent = '☁️';
      heavyLbl.textContent = `${PARTY_TEXT.pdHeavy()} ×${local.itemCharges}`;
    } else {
      this.btnLight.classList.remove('item-glow');
      this.btnHeavy.classList.remove('item-glow');
      lightIco.textContent = '☁️';
      lightLbl.textContent = PARTY_TEXT.pdLight();
      heavyIco.textContent = '💥';
      heavyLbl.textContent = PARTY_TEXT.pdHeavy();
    }

    // Mini-pillow throw 4.0s circular radial cooldown mask
    const throwCd = local.miniThrowCooldown;
    const onThrowCd = throwCd > 0.01;
    this.btnThrow.classList.toggle('on-cd', onThrowCd);
    if (onThrowCd) {
      const deg = Math.round(clamp(throwCd / MINI_THROW_COOLDOWN, 0, 1) * 360);
      this.btnThrowCdMask.style.setProperty('--cd-deg', `${deg}deg`);
      this.btnThrowCdNum.textContent = throwCd.toFixed(1);
    } else {
      this.btnThrowCdMask.style.setProperty('--cd-deg', '0deg');
      this.btnThrowCdNum.textContent = '';
    }
  }

  // === Canvas 16:9 Renderer ===

  private getActiveTimeOfDay(): TimeOfDay {
    const w = this.hooks.getWorld?.();
    if (!w) return getSystemTimeOfDay();
    return w.autoTimeOfDay ? getSystemTimeOfDay() : w.timeOfDay;
  }

  private render(): void {
    const ctx = this.ctx;
    const tod = this.getActiveTimeOfDay();

    ctx.save();
    if (this.shakeAmp > 0.2) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeAmp;
      const sy = (Math.random() - 0.5) * 2 * this.shakeAmp;
      ctx.translate(sx, sy);
    }

    // 1. Background stage
    if (this.stage === 'living') this.drawLivingRoomStage(ctx, tod);
    else if (this.stage === 'terrace') this.drawTerraceStage(ctx, tod);
    else this.drawBeachStage(ctx, tod);

    // 2. Balloon items
    this.drawBalloonItems(ctx);

    // 3. Fighters (draw attacker on top)
    const hostOnTop =
      this.hostFighter.state === 'light' ||
      this.hostFighter.state === 'heavy' ||
      this.hostFighter.state === 'air_slam' ||
      this.hostFighter.state === 'mini_throw' ||
      this.hostFighter.state === 'special';
    if (hostOnTop) {
      this.drawFighter(ctx, this.guestFighter);
      this.drawFighter(ctx, this.hostFighter);
    } else {
      this.drawFighter(ctx, this.hostFighter);
      this.drawFighter(ctx, this.guestFighter);
    }

    // 4. Projectiles (plush slippers, feather tornadoes, giant pillow cannons)
    this.drawProjectiles(ctx);

    // 5. Particles & Comic Popups
    this.drawParticles(ctx);
    this.drawPopups(ctx);

    // 6. Special move banner flash
    if (this.specialBannerTimer > 0) {
      this.drawSpecialBanner(ctx);
    }

    // 7. Gentle day/dusk/night ambient overlay
    this.drawAmbientLighting(ctx, tod);

    ctx.restore();
  }

  private drawSkyRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    tod: TimeOfDay
  ): void {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    if (tod === 'day') {
      g.addColorStop(0, '#72c5f8');
      g.addColorStop(0.65, '#bce5ff');
      g.addColorStop(1, '#fff4d6');
    } else if (tod === 'dusk') {
      g.addColorStop(0, '#5a4e8c');
      g.addColorStop(0.42, '#db7b74');
      g.addColorStop(0.78, '#ffb673');
      g.addColorStop(1, '#ffe39f');
    } else {
      g.addColorStop(0, '#131b38');
      g.addColorStop(0.6, '#23325c');
      g.addColorStop(1, '#394c7a');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    if (tod === 'night') {
      // Twinkling stars & crescent moon
      ctx.fillStyle = '#fff9d6';
      for (let i = 0; i < 24; i++) {
        const sx = x + ((i * 97 + 31) % Math.max(10, Math.floor(w)));
        const sy = y + ((i * 53 + 17) % Math.max(10, Math.floor(h * 0.65)));
        const a = 0.45 + 0.55 * Math.sin(this.elapsedSec * 2.5 + i);
        ctx.globalAlpha = a;
        ctx.fillRect(sx, sy, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x + w * 0.78, y + h * 0.25, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#fff6c4';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + w * 0.78 + 8, y + h * 0.25 - 4, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#1b274b';
      ctx.fill();
    } else {
      // Warm sun / sunset orb
      const sunY = tod === 'dusk' ? y + h * 0.64 : y + h * 0.26;
      const sunX = x + w * 0.74;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 68);
      sunGlow.addColorStop(0, tod === 'dusk' ? 'rgba(255,235,165,0.95)' : 'rgba(255,252,220,0.95)');
      sunGlow.addColorStop(0.5, tod === 'dusk' ? 'rgba(255,160,105,0.35)' : 'rgba(255,244,180,0.28)');
      sunGlow.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 68, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy drifting clouds
      ctx.fillStyle = tod === 'dusk' ? 'rgba(255,222,204,0.72)' : 'rgba(255,255,255,0.82)';
      for (let i = 0; i < 3; i++) {
        const cx = x + ((this.elapsedSec * (9 + i * 3) + i * 240) % (w + 140)) - 70;
        const cy = y + 36 + i * 28;
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.arc(cx + 22, cy - 6, 24, 0, Math.PI * 2);
        ctx.arc(cx + 44, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawLivingRoomStage(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
    // Cream warm plaster wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    if (tod === 'night') {
      wallGrad.addColorStop(0, '#50423c');
      wallGrad.addColorStop(1, '#3e322d');
    } else if (tod === 'dusk') {
      wallGrad.addColorStop(0, '#f3d9bf');
      wallGrad.addColorStop(1, '#e1b894');
    } else {
      wallGrad.addColorStop(0, '#fbf1df');
      wallGrad.addColorStop(1, '#efdcb9');
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, ARENA_W, GROUND_Y);

    // Large center living room window
    const wx = 290;
    const wy = 98;
    const ww = 380;
    const wh = 192;
    this.drawSkyRect(ctx, wx, wy, ww, wh, tod);
    // Window wooden mullions
    ctx.strokeStyle = '#7e5337';
    ctx.lineWidth = 8;
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy);
    ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.52);
    ctx.lineTo(wx + ww, wy + wh * 0.52);
    ctx.stroke();

    // Soft curtains on sides of window
    ctx.fillStyle = tod === 'night' ? '#8c7465' : '#f7e9d4';
    ctx.fillRect(wx - 34, wy - 6, 40, wh + 28);
    ctx.fillRect(wx + ww - 6, wy - 6, 40, wh + 28);
    ctx.fillStyle = '#6c4730';
    ctx.fillRect(wx - 44, wy - 10, ww + 88, 7);

    // Lower wooden wainscoting
    ctx.fillStyle = tod === 'night' ? '#4a3629' : '#c69362';
    ctx.fillRect(0, GROUND_Y - 108, ARENA_W, 108);
    ctx.fillStyle = tod === 'night' ? '#3a291f' : '#a87549';
    ctx.fillRect(0, GROUND_Y - 112, ARENA_W, 6);

    // Cozy fireplace on left background
    ctx.fillStyle = tod === 'night' ? '#6d4034' : '#b86850';
    ctx.fillRect(58, GROUND_Y - 148, 124, 148);
    ctx.fillStyle = '#f2e0c4';
    ctx.fillRect(48, GROUND_Y - 156, 144, 12);
    ctx.fillStyle = '#291c18';
    ctx.beginPath();
    ctx.roundRect(82, GROUND_Y - 96, 76, 96, [28, 28, 0, 0]);
    ctx.fill();
    // Crackling flame
    const flicker = Math.sin(this.elapsedSec * 12) * 4;
    ctx.fillStyle = '#ff8b3d';
    ctx.beginPath();
    ctx.arc(120, GROUND_Y - 26, 22 + flicker * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(120, GROUND_Y - 22, 11 + flicker * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Potted monstera on right background
    ctx.fillStyle = '#c4724f';
    ctx.fillRect(822, GROUND_Y - 48, 42, 48);
    ctx.fillStyle = tod === 'night' ? '#2c5c3e' : '#4a8f5c';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(843 + (i - 2) * 16, GROUND_Y - 78 - (i % 2) * 16, 16, 26, (i - 2) * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cream sofa silhouette in mid background
    ctx.fillStyle = tod === 'night' ? '#7b685a' : '#f4e6cf';
    ctx.beginPath();
    ctx.roundRect(310, GROUND_Y - 92, 340, 82, 18);
    ctx.fill();
    ctx.fillStyle = tod === 'night' ? '#635247' : '#e5d1b0';
    ctx.fillRect(326, GROUND_Y - 46, 308, 36);

    // Warm string lights overhead
    this.drawStringLights(ctx, 115, tod);

    // Warm hardwood floor + iconic 1F living carpet (rug_living)
    ctx.fillStyle = tod === 'night' ? '#5c3f2b' : '#b7814f';
    ctx.fillRect(0, GROUND_Y - 8, ARENA_W, ARENA_H - GROUND_Y + 8);
    ctx.strokeStyle = 'rgba(72,42,20,0.18)';
    ctx.lineWidth = 2;
    for (let y = GROUND_Y + 12; y < ARENA_H; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_W, y);
      ctx.stroke();
    }

    // Cozy rug_living carpet centered in arena
    ctx.fillStyle = '#c56e52';
    ctx.beginPath();
    ctx.roundRect(76, GROUND_Y - 6, ARENA_W - 152, 62, 14);
    ctx.fill();
    ctx.fillStyle = '#f1e3c8';
    ctx.beginPath();
    ctx.roundRect(92, GROUND_Y, ARENA_W - 184, 50, 10);
    ctx.fill();
    // Rug diamond pattern
    ctx.fillStyle = '#d99e63';
    for (let rx = 140; rx <= ARENA_W - 140; rx += 68) {
      ctx.beginPath();
      ctx.moveTo(rx, GROUND_Y + 12);
      ctx.lineTo(rx + 18, GROUND_Y + 25);
      ctx.lineTo(rx, GROUND_Y + 38);
      ctx.lineTo(rx - 18, GROUND_Y + 25);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawTerraceStage(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
    this.drawSkyRect(ctx, 0, 0, ARENA_W, GROUND_Y - 30, tod);

    // Distant twilight mountains
    ctx.fillStyle = tod === 'night' ? '#1c2a4d' : tod === 'dusk' ? '#7a597a' : '#85b8c7';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 40);
    ctx.lineTo(180, GROUND_Y - 120);
    ctx.lineTo(390, GROUND_Y - 72);
    ctx.lineTo(620, GROUND_Y - 140);
    ctx.lineTo(840, GROUND_Y - 82);
    ctx.lineTo(ARENA_W, GROUND_Y - 105);
    ctx.lineTo(ARENA_W, GROUND_Y);
    ctx.lineTo(0, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Shimmering cantilevered rooftop glass pool strip
    const poolGrad = ctx.createLinearGradient(0, GROUND_Y - 62, 0, GROUND_Y - 10);
    poolGrad.addColorStop(0, tod === 'night' ? '#25587c' : '#58c7e0');
    poolGrad.addColorStop(1, tod === 'night' ? '#173852' : '#3aa8cc');
    ctx.fillStyle = poolGrad;
    ctx.fillRect(0, GROUND_Y - 58, ARENA_W, 50);

    // Water sparkles
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 83 + this.elapsedSec * 22) % (ARENA_W - 40)) + 20;
      const ry = GROUND_Y - 44 + (i % 3) * 11;
      ctx.fillRect(rx, ry, 24, 3);
    }

    // Glass balcony railing
    ctx.fillStyle = 'rgba(220,245,255,0.22)';
    ctx.fillRect(0, GROUND_Y - 106, ARENA_W, 48);
    ctx.fillStyle = '#4e5b68';
    ctx.fillRect(0, GROUND_Y - 110, ARENA_W, 6);
    for (let px = 60; px < ARENA_W; px += 140) {
      ctx.fillRect(px, GROUND_Y - 108, 6, 54);
    }

    // Overhead string lights
    this.drawStringLights(ctx, 118, tod);

    // Wooden balcony deck floor
    ctx.fillStyle = tod === 'night' ? '#584132' : '#c79565';
    ctx.fillRect(0, GROUND_Y - 8, ARENA_W, ARENA_H - GROUND_Y + 8);
    ctx.strokeStyle = 'rgba(72,44,24,0.24)';
    ctx.lineWidth = 2;
    for (let y = GROUND_Y + 8; y < ARENA_H; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_W, y);
      ctx.stroke();
    }

    // Cozy fitness yoga mat strip in center
    ctx.fillStyle = '#6db6a6';
    ctx.beginPath();
    ctx.roundRect(140, GROUND_Y + 2, ARENA_W - 280, 40, 12);
    ctx.fill();
  }

  private drawBeachStage(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
    this.drawSkyRect(ctx, 0, 0, ARENA_W, 275, tod);

    // Ocean water
    const seaGrad = ctx.createLinearGradient(0, 260, 0, GROUND_Y - 25);
    if (tod === 'night') {
      seaGrad.addColorStop(0, '#173759');
      seaGrad.addColorStop(1, '#225277');
    } else if (tod === 'dusk') {
      seaGrad.addColorStop(0, '#c2797c');
      seaGrad.addColorStop(1, '#4b8fa8');
    } else {
      seaGrad.addColorStop(0, '#2ca8cc');
      seaGrad.addColorStop(1, '#6ee0de');
    }
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 260, ARENA_W, GROUND_Y - 280);

    // Gentle animated foam wave
    const waveOff = Math.sin(this.elapsedSec * 2.2) * 8;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 28 + waveOff);
    for (let x = 0; x <= ARENA_W; x += 60) {
      ctx.quadraticCurveTo(x + 30, GROUND_Y - 36 + waveOff, x + 60, GROUND_Y - 28 + waveOff);
    }
    ctx.lineTo(ARENA_W, GROUND_Y);
    ctx.lineTo(0, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Swaying palm trees on left and right
    const sway = Math.sin(this.elapsedSec * 1.8) * 6;
    const drawPalm = (baseX: number, lean: number) => {
      ctx.strokeStyle = '#7e5638';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(baseX, GROUND_Y - 12);
      ctx.quadraticCurveTo(baseX + lean * 0.6, GROUND_Y - 130, baseX + lean + sway, GROUND_Y - 245);
      ctx.stroke();

      const topX = baseX + lean + sway;
      const topY = GROUND_Y - 245;
      ctx.fillStyle = tod === 'night' ? '#1f4d35' : '#3a8c4e';
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6 + sway * 0.012;
        ctx.beginPath();
        ctx.ellipse(topX + Math.cos(ang) * 34, topY + Math.sin(ang) * 18, 42, 11, ang, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawPalm(74, 42);
    drawPalm(ARENA_W - 74, -42);

    // Warm sandy beach & coastal wooden boardwalk
    ctx.fillStyle = tod === 'night' ? '#8c7a5e' : '#f4d9a6';
    ctx.fillRect(0, GROUND_Y - 22, ARENA_W, 44);
    ctx.fillStyle = tod === 'night' ? '#634a36' : '#c9935f';
    ctx.fillRect(0, GROUND_Y - 4, ARENA_W, ARENA_H - GROUND_Y + 4);
    ctx.strokeStyle = 'rgba(84,48,22,0.22)';
    ctx.lineWidth = 2;
    for (let x = 30; x < ARENA_W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - 4);
      ctx.lineTo(x, ARENA_H);
      ctx.stroke();
    }
  }

  private drawStringLights(ctx: CanvasRenderingContext2D, yTop: number, tod: TimeOfDay): void {
    ctx.strokeStyle = 'rgba(72,52,40,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, yTop);
    ctx.quadraticCurveTo(ARENA_W * 0.25, yTop + 34, ARENA_W * 0.5, yTop + 6);
    ctx.quadraticCurveTo(ARENA_W * 0.75, yTop + 34, ARENA_W, yTop);
    ctx.stroke();

    const glowStrength = tod === 'night' ? 0.6 : tod === 'dusk' ? 0.4 : 0.22;
    for (let i = 1; i <= 11; i++) {
      const t = i / 12;
      const lx = t * ARENA_W;
      const sag = Math.sin(((t * 2) % 1) * Math.PI) * 20;
      const ly = yTop + sag + 4;
      ctx.fillStyle = `rgba(255,226,140,${glowStrength})`;
      ctx.beginPath();
      ctx.arc(lx, ly, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawAmbientLighting(ctx: CanvasRenderingContext2D, tod: TimeOfDay): void {
    if (tod === 'dusk') {
      ctx.fillStyle = 'rgba(255, 148, 88, 0.09)';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    } else if (tod === 'night') {
      ctx.fillStyle = 'rgba(24, 34, 72, 0.16)';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    }
  }

  private drawBalloonItems(ctx: CanvasRenderingContext2D): void {
    for (const item of this.balloonItems) {
      if (item.picked) continue;
      const x = item.x + Math.sin(item.swayPhase) * 14;
      const y = item.y + Math.cos(item.swayPhase * 1.4) * 5;

      // Ground shadow
      ctx.fillStyle = 'rgba(52,32,20,0.16)';
      ctx.beginPath();
      ctx.ellipse(x, GROUND_Y + 4, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Balloon string
      ctx.strokeStyle = 'rgba(130,96,76,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x, y - 56);
      ctx.stroke();

      // Cute pastel balloon
      ctx.fillStyle = item.kind === 'giant_pillow' ? '#ff9fc2' : '#7ad6f5';
      ctx.beginPath();
      ctx.ellipse(x, y - 74, 18, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(x - 6, y - 81, 4, 7, -0.3, 0, Math.PI * 2);
      ctx.fill();

      // Glowing item badge bubble
      const pulse = 1 + Math.sin(this.elapsedSec * 5) * 0.06;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(255,251,240,0.92)';
      ctx.strokeStyle = item.kind === 'giant_pillow' ? '#ffb84d' : '#58b4e6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.kind === 'giant_pillow' ? '☁️' : '🩴', 0, 2);
      ctx.restore();
    }
  }

  private drawFighter(ctx: CanvasRenderingContext2D, f: Fighter): void {
    const isHitJitter = this.hitStopMs > 0 && f.hurtFlash > 0;
    const jitterX = isHitJitter ? (Math.random() - 0.5) * 8 : 0;
    const drawX = Math.round(f.x + jitterX);
    const drawY = Math.round(f.y);

    // Shadow on rug/floor
    const heightRatio = clamp(1 - (GROUND_Y - f.y) / 240, 0.35, 1);
    ctx.fillStyle = 'rgba(46,28,18,0.24)';
    ctx.beginPath();
    ctx.ellipse(drawX, GROUND_Y + 4, 34 * heightRatio, 10 * heightRatio, 0, 0, Math.PI * 2);
    ctx.fill();

    // Special / Heavy anticipation charge aura
    if (
      (f.state === 'heavy' && f.stateTime < HEAVY_STARTUP) ||
      (f.state === 'special' && f.stateTime < SPECIAL_STARTUP)
    ) {
      const dur = f.state === 'special' ? SPECIAL_STARTUP : HEAVY_STARTUP;
      const p = clamp(f.stateTime / dur, 0, 1);
      ctx.save();
      ctx.strokeStyle =
        f.state === 'special'
          ? `rgba(255, 224, 102, ${0.48 + p * 0.5})`
          : `rgba(255, 178, 66, ${0.4 + p * 0.55})`;
      ctx.lineWidth = f.state === 'special' ? 5 : 4;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 52, 58 - p * 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Wakeup / hit-protection invulnerability shimmer ring
    if (f.invulnTimer > 0 && f.state !== 'ko') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 210, 0.62)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(drawX, drawY - 50, 44, this.elapsedSec * 6, this.elapsedSec * 6 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Special full-energy soft aura
    if (f.energy >= MAX_ENERGY && f.state !== 'ko') {
      const pulse = 0.25 + 0.15 * Math.sin(this.elapsedSec * 7);
      const aura = ctx.createRadialGradient(drawX, drawY - 50, 12, drawX, drawY - 50, 62);
      aura.addColorStop(0, `rgba(255,226,120,${pulse})`);
      aura.addColorStop(1, 'rgba(255,226,120,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 50, 62, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (f.invulnTimer > 0 && f.state !== 'ko') {
      ctx.globalAlpha = Math.floor(this.elapsedSec * 22) % 2 === 0 ? 0.42 : 0.96;
    }
    ctx.translate(drawX, drawY);

    // Expressive Squash & Stretch + 3-Phase (Anticipation -> Active -> Recovery) Motion
    let scaleX = 1;
    let scaleY = 1;
    let rot = 0;
    let offsetX = 0;
    let offsetY = 0;

    // Takeoff & Landing spring squash/stretch overlay
    if (f.squashTimer > 0 && f.squashKind === 'takeoff') {
      const t = clamp(f.squashTimer / 0.18, 0, 1);
      scaleX *= 1 - 0.16 * t;
      scaleY *= 1 + 0.2 * t;
    } else if (f.squashTimer > 0 && f.squashKind === 'land') {
      const p = 1 - clamp(f.squashTimer / 0.2, 0, 1);
      const wave = Math.sin(p * Math.PI * 1.5) * (1 - p);
      scaleX *= 1 + 0.22 * wave;
      scaleY *= 1 - 0.2 * wave;
    }

    if (f.state === 'idle') {
      offsetY = Math.sin(this.elapsedSec * 3.6 + (f.slot === 'host' ? 0 : 1.7)) * 2.2;
    } else if (f.state === 'walk') {
      offsetY = -Math.abs(Math.sin(f.walkCycle * 1.5)) * 3.5;
      rot = f.vx >= 0 ? 0.045 : -0.045;
    } else if (f.state === 'dash') {
      const dashDir = f.vx >= 0 ? 1 : -1;
      rot = dashDir * 0.18;
      scaleX *= 1.12;
      scaleY *= 0.91;
    } else if (f.state === 'jump') {
      if (f.vy < -180) {
        scaleX *= 0.91;
        scaleY *= 1.11;
      } else if (f.vy > 260) {
        scaleX *= 0.94;
        scaleY *= 1.07;
      }
      rot = clamp(f.vx / 900, -0.14, 0.14);
    } else if (f.state === 'light') {
      const startup = f.swingHeavyGiant ? GIANT_STARTUP : LIGHT_STARTUP;
      const active = f.swingHeavyGiant ? GIANT_ACTIVE : LIGHT_ACTIVE;
      const total = f.swingHeavyGiant ? GIANT_TOTAL : LIGHT_TOTAL;
      if (f.stateTime < startup) {
        // Phase 1: Anticipation (coil slightly back)
        const p = f.stateTime / startup;
        rot = -f.facing * (0.14 * p);
        scaleX *= 1 - 0.06 * p;
        scaleY *= 1 + 0.05 * p;
        offsetX = -f.facing * (5 * p);
      } else if (f.stateTime <= startup + active) {
        // Phase 2: Active (forward lunge + stretch!)
        const p = (f.stateTime - startup) / active;
        const punch = Math.sin(p * Math.PI);
        rot = f.facing * (0.17 + 0.05 * punch);
        scaleX *= 1.13 + 0.04 * punch;
        scaleY *= 0.91 - 0.03 * punch;
        offsetX = f.facing * (10 + 4 * punch);
      } else {
        // Phase 3: Recovery (elastic settle)
        const p = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        const ease = 1 - p;
        const spring = Math.sin(p * Math.PI) * 0.04;
        rot = f.facing * 0.14 * ease - f.facing * spring;
        scaleX *= 1 + 0.08 * ease - spring;
        scaleY *= 1 - 0.06 * ease + spring;
        offsetX = f.facing * 8 * ease;
      }
    } else if (f.state === 'heavy') {
      const startup = f.swingHeavyGiant ? GIANT_STARTUP : HEAVY_STARTUP;
      const active = f.swingHeavyGiant ? GIANT_ACTIVE : HEAVY_ACTIVE;
      const total = f.swingHeavyGiant ? GIANT_TOTAL : HEAVY_TOTAL;
      if (f.stateTime < startup) {
        // Phase 1: Anticipation (deep bow-draw windup)
        const p = f.stateTime / startup;
        rot = -f.facing * (0.1 + 0.2 * p);
        scaleX *= 1.04 + 0.07 * p;
        scaleY *= 0.94 - 0.09 * p;
        offsetX = -f.facing * (10 * p);
      } else if (f.stateTime <= startup + active) {
        // Phase 2: Active (explosive forward lunge + horizontal stretch)
        const p = (f.stateTime - startup) / active;
        const slam = Math.sin(p * Math.PI);
        rot = f.facing * (0.25 + 0.07 * slam);
        scaleX *= 1.18 + 0.07 * slam;
        scaleY *= 0.86 - 0.04 * slam;
        offsetX = f.facing * (16 + 6 * slam);
      } else {
        // Phase 3: Recovery (springy follow-through bounce back)
        const p = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        const ease = 1 - p;
        const rebound = Math.sin(p * Math.PI * 1.4) * (1 - p) * 0.08;
        rot = f.facing * (0.2 * ease - rebound);
        scaleX *= 1 + 0.1 * ease - rebound;
        scaleY *= 1 - 0.08 * ease + rebound;
        offsetX = f.facing * 12 * ease;
      }
    } else if (f.state === 'air_slam') {
      if (f.stateTime < AIR_SLAM_STARTUP) {
        // Phase 1: Mid-air overhead anticipation!
        const p = f.stateTime / AIR_SLAM_STARTUP;
        rot = -f.facing * (0.22 * p);
        scaleX *= 0.92;
        scaleY *= 1.12;
        offsetY = -6 * p;
      } else if (f.stateTime <= AIR_SLAM_STARTUP + AIR_SLAM_ACTIVE) {
        // Phase 2: Downward overhead cleave!
        rot = f.facing * 0.3;
        scaleX *= 1.12;
        scaleY *= 0.9;
        offsetX = f.facing * 10;
      } else {
        // Phase 3: Elastic recovery
        const p = clamp(
          (f.stateTime - AIR_SLAM_STARTUP - AIR_SLAM_ACTIVE) /
            Math.max(0.01, AIR_SLAM_TOTAL - AIR_SLAM_STARTUP - AIR_SLAM_ACTIVE),
          0,
          1
        );
        const ease = 1 - p;
        rot = f.facing * 0.22 * ease;
        scaleX *= 1 + 0.1 * ease;
        scaleY *= 1 - 0.08 * ease;
      }
    } else if (f.state === 'mini_throw') {
      if (f.stateTime < MINI_THROW_STARTUP) {
        const p = f.stateTime / MINI_THROW_STARTUP;
        rot = -f.facing * (0.16 * p);
        scaleX *= 1 - 0.05 * p;
        scaleY *= 1 + 0.05 * p;
        offsetX = -f.facing * (7 * p);
      } else {
        const p = clamp(
          (f.stateTime - MINI_THROW_STARTUP) / Math.max(0.01, MINI_THROW_TOTAL - MINI_THROW_STARTUP),
          0,
          1
        );
        const ease = 1 - p;
        rot = f.facing * (0.16 * ease);
        scaleX *= 1 + 0.08 * ease;
        scaleY *= 1 - 0.05 * ease;
        offsetX = f.facing * (9 * ease);
      }
    } else if (f.state === 'special') {
      if (f.stateTime < SPECIAL_STARTUP) {
        const p = f.stateTime / SPECIAL_STARTUP;
        rot = -f.facing * (0.24 * p);
        scaleX *= 1.12;
        scaleY *= 0.86;
        offsetX = -f.facing * (8 * p);
      } else if (f.stateTime <= SPECIAL_STARTUP + SPECIAL_ACTIVE) {
        rot = f.facing * 0.26;
        scaleX *= 1.22;
        scaleY *= 0.86;
        offsetX = f.facing * 14;
      } else {
        const p = clamp(
          (f.stateTime - SPECIAL_STARTUP - SPECIAL_ACTIVE) /
            Math.max(0.01, SPECIAL_TOTAL - SPECIAL_STARTUP - SPECIAL_ACTIVE),
          0,
          1
        );
        const ease = 1 - p;
        rot = f.facing * 0.18 * ease;
        scaleX *= 1 + 0.1 * ease;
        scaleY *= 1 - 0.07 * ease;
      }
    } else if (f.state === 'hurt' || f.state === 'guard_break') {
      // Lean backward & stretch slightly on impact
      rot = -f.facing * 0.28;
      scaleX *= 0.88;
      scaleY *= 1.12;
      offsetX = -f.facing * 6;
    } else if (f.state === 'ko') {
      scaleX = 1.14;
      scaleY = 0.76;
      offsetY = 8;
    } else if (f.state === 'win') {
      offsetY = -Math.abs(Math.sin(this.elapsedSec * 7)) * 18;
    }

    ctx.translate(offsetX, offsetY);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);

    // Draw player's wardrobe pixel sprite!
    // Calibrated directly against char_milo_walk.png & char_lin_walk.png:
    // Row 0 = Front (KO/Win), Row 2 = Facing RIGHT (+1), Row 6 = Facing LEFT (-1)
    const sheet = this.hooks.getPreviewSpriteCanvas?.(f.character, f.costume, f.parts);
    const drawW = 104;
    const drawH = 130;
    if (sheet) {
      const row = f.state === 'ko' || f.state === 'win' ? 0 : f.facing === 1 ? 2 : 6;
      const col = f.state === 'walk' || f.state === 'dash' ? Math.floor(f.walkCycle) % 4 : 0;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sheet, col * 64, row * 80, 64, 80, -drawW * 0.5, -drawH + 12, drawW, drawH);

      // Clean sprite-only white hit-flash (no rectangular artifact over background!)
      if (f.hurtFlash > 0) {
        const fc = this.flashCtx;
        fc.clearRect(0, 0, this.flashCanvas.width, this.flashCanvas.height);
        fc.globalCompositeOperation = 'source-over';
        fc.imageSmoothingEnabled = false;
        fc.drawImage(sheet, col * 64, row * 80, 64, 80, 0, 0, drawW, drawH);
        fc.globalCompositeOperation = 'source-atop';
        fc.fillStyle = `rgba(255, 255, 255, ${clamp(f.hurtFlash * 3.4, 0, 0.88)})`;
        fc.fillRect(0, 0, drawW, drawH);
        fc.globalCompositeOperation = 'source-over';
        ctx.drawImage(this.flashCanvas, 0, 0, drawW, drawH, -drawW * 0.5, -drawH + 12, drawW, drawH);
      }
      ctx.imageSmoothingEnabled = true;
    } else {
      // Fallback cute capsule
      ctx.fillStyle = f.hurtFlash > 0 ? '#ffffff' : f.slot === 'host' ? '#f5b78e' : '#b7d6f5';
      ctx.beginPath();
      ctx.roundRect(-24, -92, 48, 92, 18);
      ctx.fill();
    }

    // Draw fluffy pillow / giant pillow / guard cushion prop!
    this.drawFighterPillowProp(ctx, f);

    ctx.restore();

    // Dizzy spinning stars & surrender bubble on KO or Guard Break
    if (f.state === 'ko' || f.state === 'guard_break') {
      for (let i = 0; i < 3; i++) {
        const ang = this.elapsedSec * 5.2 + (i * Math.PI * 2) / 3;
        const sx = drawX + Math.cos(ang) * 28;
        const sy = drawY - (f.state === 'ko' ? 92 : 114) + Math.sin(ang) * 8;
        this.drawTinyStar(ctx, sx, sy, 7, '#ffe052');
      }
    }
    if (f.state === 'ko') {
      this.drawSpeechBubble(ctx, drawX, drawY - 118, PARTY_TEXT.pdSurrenderBubble());
    }

    // Clear circular sector cooldown indicator near local fighter during throw CD
    if (
      this.phase === 'fighting' &&
      f.slot === this.getMySlot() &&
      f.miniThrowCooldown > 0.01 &&
      f.state !== 'ko'
    ) {
      const ratio = clamp(f.miniThrowCooldown / MINI_THROW_COOLDOWN, 0, 1);
      const shakeOff = f.miniThrowShake > 0 ? Math.sin(f.miniThrowShake * 62) * 3.5 : 0;
      const cx = drawX - f.facing * 38 + shakeOff;
      const cy = drawY - 88;
      const r = 14;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(34, 21, 15, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Radial sector sweep mask
      ctx.fillStyle = 'rgba(255, 214, 132, 0.34)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r - 1.5, -Math.PI * 0.5, -Math.PI * 0.5 + ratio * Math.PI * 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = f.miniThrowShake > 0 ? '#ff9f78' : 'rgba(255, 240, 206, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '900 10px "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff8e2';
      ctx.fillText(f.miniThrowCooldown.toFixed(1), 0, 0.5);
      ctx.restore();
    }
  }

  private drawFighterPillowProp(ctx: CanvasRenderingContext2D, f: Fighter): void {
    const baseFill = f.slot === 'host' ? '#fff7eb' : '#ffeef5';
    const trimFill = f.slot === 'host' ? '#f3b778' : '#e69cc0';
    const isGiantBuff = f.swingHeavyGiant || (f.item === 'giant_pillow' && f.itemCharges > 0);

    if (f.state === 'guard' || f.state === 'parry') {
      // Raised cozy embroidered cushion shield
      const gx = f.facing * 32;
      const gy = -56;
      ctx.save();
      ctx.translate(gx, gy);
      if (f.state === 'parry' || f.parryFlash > 0) {
        ctx.strokeStyle = '#ffe159';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#e8f7ff';
      ctx.strokeStyle = '#6db8e6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-16, -24, 32, 48, 12);
      ctx.fill();
      ctx.stroke();
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡️', 0, 1);
      ctx.restore();
      return;
    }

    if (f.state === 'ko' || f.state === 'win') return;

    // Calculate pillow swing transform
    let px = f.facing * 26;
    let py = -48;
    let pRot = f.facing * 0.2;
    let pw = isGiantBuff ? 76 : 40;
    let ph = isGiantBuff ? 48 : 26;

    if (f.state === 'light') {
      const startup = f.swingHeavyGiant ? GIANT_STARTUP : LIGHT_STARTUP;
      const active = f.swingHeavyGiant ? GIANT_ACTIVE : LIGHT_ACTIVE;
      const total = f.swingHeavyGiant ? GIANT_TOTAL : LIGHT_TOTAL;
      if (f.stateTime < startup) {
        const t = f.stateTime / startup;
        px = -f.facing * (8 + t * 12);
        py = -60 - t * 8;
        pRot = -f.facing * (0.45 + t * 0.35);
      } else if (f.stateTime <= startup + active) {
        const t = (f.stateTime - startup) / active;
        px = f.facing * (f.swingHeavyGiant ? 82 : 62);
        py = -56 + t * 10;
        pRot = f.facing * (0.05 + t * 0.32);
        this.drawSwingArc(
          ctx,
          f.facing,
          f.swingHeavyGiant ? 94 : 64,
          'horizontal',
          f.swingHeavyGiant ? 'gold' : 'cream'
        );
      } else {
        const t = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        px = f.facing * (44 - t * 18);
        py = -38 - t * 10;
        pRot = f.facing * (0.62 - t * 0.42);
      }
    } else if (f.state === 'heavy') {
      const startup = f.swingHeavyGiant ? GIANT_STARTUP : HEAVY_STARTUP;
      const active = f.swingHeavyGiant ? GIANT_ACTIVE : HEAVY_ACTIVE;
      const total = f.swingHeavyGiant ? GIANT_TOTAL : HEAVY_TOTAL;
      if (f.stateTime < startup) {
        const t = f.stateTime / startup;
        px = -f.facing * (18 + t * 16);
        py = -76 - t * 20;
        pRot = -f.facing * (0.85 + t * 0.55);
      } else if (f.stateTime <= startup + active) {
        const t = (f.stateTime - startup) / active;
        px = f.facing * (f.swingHeavyGiant ? 94 : 76);
        py = -50 + t * 12;
        pRot = f.facing * (0.2 + t * 0.35);
        this.drawSwingArc(ctx, f.facing, f.swingHeavyGiant ? 106 : 82, 'horizontal', 'gold');
      } else {
        const t = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        px = f.facing * (54 - t * 28);
        py = -26 - t * 22;
        pRot = f.facing * (0.9 - t * 0.7);
      }
    } else if (f.state === 'air_slam') {
      if (f.stateTime < AIR_SLAM_STARTUP) {
        const t = f.stateTime / AIR_SLAM_STARTUP;
        px = -f.facing * (6 + t * 8);
        py = -84 - t * 18;
        pRot = -f.facing * (1.1 + t * 0.4);
      } else if (f.stateTime <= AIR_SLAM_STARTUP + AIR_SLAM_ACTIVE) {
        const t = (f.stateTime - AIR_SLAM_STARTUP) / AIR_SLAM_ACTIVE;
        px = f.facing * (f.swingHeavyGiant ? 72 : 56);
        py = -74 + t * 54;
        pRot = f.facing * (-0.3 + t * 1.15);
        this.drawSwingArc(ctx, f.facing, f.swingHeavyGiant ? 92 : 74, 'overhead', 'gold');
      } else {
        const t = clamp(
          (f.stateTime - AIR_SLAM_STARTUP - AIR_SLAM_ACTIVE) /
            Math.max(0.01, AIR_SLAM_TOTAL - AIR_SLAM_STARTUP - AIR_SLAM_ACTIVE),
          0,
          1
        );
        px = f.facing * (48 - t * 22);
        py = -22 - t * 26;
        pRot = f.facing * (0.85 - t * 0.65);
      }
    } else if (f.state === 'special') {
      if (f.stateTime < SPECIAL_STARTUP) {
        const t = f.stateTime / SPECIAL_STARTUP;
        px = -f.facing * (18 + t * 12);
        py = -66 - t * 12;
        pRot = -f.facing * (0.7 + t * 0.5);
      } else if (f.stateTime <= SPECIAL_STARTUP + SPECIAL_ACTIVE) {
        px = f.facing * 72;
        py = -52;
        pRot = f.facing * 0.12;
        this.drawSwingArc(ctx, f.facing, 96, 'horizontal', 'gold');
      } else {
        const t = clamp(
          (f.stateTime - SPECIAL_STARTUP - SPECIAL_ACTIVE) /
            Math.max(0.01, SPECIAL_TOTAL - SPECIAL_STARTUP - SPECIAL_ACTIVE),
          0,
          1
        );
        px = f.facing * (54 - t * 28);
        py = -46;
        pRot = f.facing * (0.4 - t * 0.2);
      }
    } else if (f.state === 'mini_throw') {
      if (f.stateTime < MINI_THROW_STARTUP) {
        // Pull cute small throw pillow behind shoulder during 0.18s wind-up
        const t = f.stateTime / MINI_THROW_STARTUP;
        const mpx = -f.facing * (12 + t * 14);
        const mpy = -60 - t * 8;
        ctx.save();
        ctx.translate(mpx, mpy);
        ctx.rotate(-f.facing * (0.4 + t * 0.45));
        ctx.fillStyle = baseFill;
        ctx.strokeStyle = trimFill;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-15, -10, 30, 20, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = trimFill;
        ctx.beginPath();
        ctx.arc(-14, -9, 3, 0, Math.PI * 2);
        ctx.arc(14, -9, 3, 0, Math.PI * 2);
        ctx.arc(-14, 9, 3, 0, Math.PI * 2);
        ctx.arc(14, 9, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    } else if (f.item === 'slipper') {
      // Holding plush slipper ready to toss!
      ctx.save();
      ctx.translate(f.facing * 26, -50);
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🩴', 0, 0);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pRot);
    // Fluffy cloud pillow shape
    ctx.fillStyle = isGiantBuff ? '#fffef6' : baseFill;
    ctx.strokeStyle = isGiantBuff ? '#f5a94c' : trimFill;
    ctx.lineWidth = isGiantBuff ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, ph * 0.44);
    ctx.fill();
    ctx.stroke();

    // Cute corner tassels
    ctx.fillStyle = isGiantBuff ? '#ffbe55' : trimFill;
    ctx.beginPath();
    ctx.arc(-pw * 0.48, -ph * 0.42, 4, 0, Math.PI * 2);
    ctx.arc(pw * 0.48, -ph * 0.42, 4, 0, Math.PI * 2);
    ctx.arc(-pw * 0.48, ph * 0.42, 4, 0, Math.PI * 2);
    ctx.arc(pw * 0.48, ph * 0.42, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Renders a lush multi-layered semi-transparent cream/gold curved smear arc
   * (supports both horizontal swings and overhead air-slam cleaves).
   */
  private drawSwingArc(
    ctx: CanvasRenderingContext2D,
    facing: 1 | -1,
    radius: number,
    style: 'horizontal' | 'overhead',
    tone: 'cream' | 'gold'
  ): void {
    ctx.save();
    // Mirror horizontally cleanly around center when facing left
    ctx.scale(facing, 1);

    const cx = style === 'overhead' ? 4 : 8;
    const cy = style === 'overhead' ? -64 : -52;
    const startAng = style === 'overhead' ? -Math.PI * 0.72 : -1.05;
    const endAng = style === 'overhead' ? 0.58 : 0.52;

    const outerGlow =
      tone === 'gold' ? 'rgba(255, 206, 102, 0.36)' : 'rgba(255, 246, 224, 0.36)';
    const midBand =
      tone === 'gold' ? 'rgba(255, 226, 138, 0.66)' : 'rgba(255, 250, 236, 0.68)';
    const coreRibbon =
      tone === 'gold' ? 'rgba(255, 248, 214, 0.92)' : 'rgba(255, 255, 252, 0.92)';

    // 1. Soft outer atmospheric glow band
    ctx.strokeStyle = outerGlow;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.96, startAng, endAng);
    ctx.stroke();

    // 2. Tapered crescent smear silhouette
    ctx.fillStyle = midBand;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAng, endAng, false);
    ctx.arc(cx - 12, cy + 4, radius * 0.72, endAng, startAng, true);
    ctx.closePath();
    ctx.fill();

    // 3. Crisp cream-white leading edge highlight
    ctx.strokeStyle = coreRibbon;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.98, startAng + 0.16, endAng);
    ctx.stroke();

    // 4. Secondary motion speed streak
    ctx.strokeStyle = outerGlow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.78, startAng + 0.25, endAng - 0.1);
    ctx.stroke();

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'slipper') {
        if (p.reflected) {
          ctx.fillStyle = 'rgba(255,224,96,0.45)';
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.rotate(p.spin);
        ctx.font = '30px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🩴', 0, 0);
      } else if (p.kind === 'mini_pillow') {
        // Soft motion speed streaks behind the flying mini throw pillow
        const dir = p.vx >= 0 ? 1 : -1;
        ctx.strokeStyle = p.reflected ? 'rgba(255, 228, 110, 0.72)' : 'rgba(255, 246, 224, 0.62)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-dir * 16, -6);
        ctx.lineTo(-dir * 34, -8);
        ctx.moveTo(-dir * 18, 5);
        ctx.lineTo(-dir * 32, 7);
        ctx.stroke();

        if (p.reflected) {
          const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 30);
          glow.addColorStop(0, 'rgba(255, 234, 118, 0.8)');
          glow.addColorStop(1, 'rgba(255, 212, 84, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, 30, 0, Math.PI * 2);
          ctx.fill();
        }

        const fillCol = p.reflected ? '#fffbe6' : p.owner === 'host' ? '#fff7eb' : '#ffeef5';
        const trimCol = p.reflected ? '#ffb833' : p.owner === 'host' ? '#f3b778' : '#e69cc0';
        ctx.rotate(p.spin);
        ctx.fillStyle = fillCol;
        ctx.strokeStyle = trimCol;
        ctx.lineWidth = p.reflected ? 3.2 : 2.5;
        ctx.beginPath();
        ctx.roundRect(-16, -11, 32, 22, 8);
        ctx.fill();
        ctx.stroke();

        // Corner tassels & cute center button stitch
        ctx.fillStyle = trimCol;
        ctx.beginPath();
        ctx.arc(-15, -10, 3.2, 0, Math.PI * 2);
        ctx.arc(15, -10, 3.2, 0, Math.PI * 2);
        ctx.arc(-15, 10, 3.2, 0, Math.PI * 2);
        ctx.arc(15, 10, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = trimCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.moveTo(0, -4);
        ctx.lineTo(0, 4);
        ctx.stroke();
      } else if (p.kind === 'tornado') {
        // Swirling Feather Tornado!
        for (let i = 0; i < 6; i++) {
          const yOff = (i - 2.5) * 18;
          const w = 22 + (5 - i) * 9;
          const wobble = Math.sin(this.elapsedSec * 16 + i) * 8;
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,248,235,0.88)' : 'rgba(255,198,224,0.82)';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.ellipse(wobble, yOff, w, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        this.drawTinyStar(ctx, Math.cos(p.spin) * 34, -22, 9, '#ffe26a');
        this.drawTinyStar(ctx, Math.sin(p.spin) * 32, 18, 8, '#8be4ff');
      } else {
        // Giant Pillow Cannonball!
        const g = ctx.createRadialGradient(0, 0, 12, 0, 0, 62);
        g.addColorStop(0, 'rgba(255,244,185,0.9)');
        g.addColorStop(1, 'rgba(255,195,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 62, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(p.spin * 0.45);
        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = '#f5a94c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(-42, -28, 84, 56, 22);
        ctx.fill();
        ctx.stroke();
        this.drawTinyStar(ctx, 0, 0, 14, '#ffd24c');
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.kind === 'feather') {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = 'rgba(180,152,132,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-p.size * 0.85, 0);
        ctx.lineTo(p.size * 0.85, 0);
        ctx.stroke();
      } else if (p.kind === 'star') {
        this.drawTinyStar(ctx, 0, 0, p.size, p.color);
      } else if (p.kind === 'puff') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (0.6 + (1 - alpha) * 0.7), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    for (const pop of this.popups) {
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.7 ? 1 : clamp(1 - (t - 0.7) / 0.3, 0, 1);
      const bounce = t < 0.16 ? 0.7 + (t / 0.16) * 0.42 : 1.0;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(pop.scale * bounce, pop.scale * bounce);
      ctx.font = '900 24px "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = pop.stroke;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  private drawSpecialBanner(ctx: CanvasRenderingContext2D): void {
    const a = clamp(this.specialBannerTimer * 1.4, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * 0.92;
    const grad = ctx.createLinearGradient(0, 180, ARENA_W, 250);
    grad.addColorStop(0, 'rgba(255,176,92,0)');
    grad.addColorStop(0.2, 'rgba(255,152,96,0.88)');
    grad.addColorStop(0.8, 'rgba(255,198,108,0.88)');
    grad.addColorStop(1, 'rgba(255,176,92,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 192, ARENA_W, 56);
    ctx.font = '900 30px "Segoe UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#6b3214';
    ctx.lineWidth = 6;
    ctx.strokeText(this.specialBannerText, ARENA_W * 0.5, 220);
    ctx.fillStyle = '#fffdf0';
    ctx.fillText(this.specialBannerText, ARENA_W * 0.5, 220);
    ctx.restore();
  }

  private drawTinyStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * i) / 5 - Math.PI * 0.5;
      const rad = i % 2 === 0 ? r : r * 0.45;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string
  ): void {
    ctx.save();
    ctx.font = '700 15px "Segoe UI", "PingFang SC", sans-serif';
    const w = Math.max(94, ctx.measureText(text).width + 22);
    const h = 30;
    ctx.fillStyle = 'rgba(255,252,244,0.95)';
    ctx.strokeStyle = '#9a6b48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h, w, h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#472c1e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - h * 0.5 + 1);
    ctx.restore();
  }
}
