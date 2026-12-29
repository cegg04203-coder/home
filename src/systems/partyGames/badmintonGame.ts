import { resolveOutfitParts } from '../../engine/costumeBaker';
import { tx } from '../../i18n';
import type { CharacterId, CostumeId, OutfitParts } from '../../types';
import type {
  BadmintonCourtId,
  BadmintonRacketSkinId,
  BadmintonScoreLimit,
  BadmintonShotType,
  BadmintonStatePacket,
  PartyGameHooks,
  PartyGameMsg,
  PartySlot,
} from './types';
import {
  BADMINTON_COURTS,
  BADMINTON_COURT_IDS,
  BADMINTON_RACKETS,
  BADMINTON_RACKET_IDS,
  BADMINTON_SCORE_LIMITS,
  COURT_HALF_LEN,
  COURT_HALF_WID,
  ZONE_FRONT_MAX_X,
  ZONE_MID_MAX_X,
  getShotDisplayLabel,
  isValidBadmintonCourt,
  isValidBadmintonRacket,
  isValidScoreLimit,
  loadBadmintonMutedPref,
  loadHideTutorialPref,
  loadSavedRacketSkin,
  saveBadmintonMutedPref,
  saveHideTutorialPref,
  saveRacketSkin,
  type BadmintonPlayer3D,
  type BadmintonPopup,
  type BadmintonShuttle3D,
  type BadmintonSpark,
  type NetRippleState,
} from './badmintonTypes';
import {
  PLAYER_JUMP_VZ,
  PLAYER_STAMINA_MAX,
  clamp,
  computeBadmintonShot3D,
  evaluatePlayerHitReach,
  getReceiverPosition,
  getServePosition,
  isPointInSinglesCourt,
  predictShuttleLanding3D,
  stepPlayerMovement3D,
  stepShuttlePhysics3D,
  type BadmintonInputButton,
} from './badmintonPhysics';
import {
  BADMINTON_CANVAS_H,
  BADMINTON_CANVAS_W,
  BadmintonRenderer25D,
} from './badmintonRenderer';

type BadmintonPhase = 'lobby' | 'countdown' | 'serving' | 'rally' | 'point_pause' | 'match_over';

interface BufferedSwing {
  btn: BadmintonInputButton;
  expireAt: number;
}

function makePlayer(
  slot: PartySlot,
  name: string,
  character: CharacterId,
  costume: CostumeId,
  parts: OutfitParts | undefined,
  racketSkin: BadmintonRacketSkinId
): BadmintonPlayer3D {
  const startX = slot === 'host' ? -3.3 : 3.3;
  return {
    slot,
    name,
    character,
    costume,
    parts,
    racketSkin,
    x: startX,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    targetX: startX,
    targetY: 0,
    targetZ: 0,
    facing: slot === 'host' ? 1 : -1,
    stamina: PLAYER_STAMINA_MAX,
    walkCycle: 0,
    swingTimer: 0,
    swingDuration: 0.24,
    swingKind: null,
    swingSweet: false,
    lungeTimer: 0,
    lungeDirX: 0,
    lungeDirY: 0,
    landSquash: 0,
    lastRemoteSeq: 0,
  };
}

function makeInitialShuttle(serverSlot: PartySlot): BadmintonShuttle3D {
  const pos = getServePosition(serverSlot, 0);
  return {
    x: pos.x + (serverSlot === 'host' ? 0.42 : -0.42),
    y: pos.y,
    z: 1.15,
    vx: 0,
    vy: 0,
    vz: 0,
    inPlay: false,
    waitingServe: true,
    serverSlot,
    lastHitter: null,
    lastShot: null,
    lastSweet: false,
    hitSeq: 0,
    netTouchedThisFlight: false,
    predX: 0,
    predY: 0,
    predInBounds: true,
    predTimeLeft: 0,
    trail: [],
  };
}

export class BadmintonGame {
  private hooks: PartyGameHooks;
  private renderer = new BadmintonRenderer25D();

  // DOM elements
  private overlay: HTMLDivElement;
  private shellEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hudTopEl: HTMLDivElement;
  private hudRestoreBtn: HTMLButtonElement;
  private exitBtn: HTMLButtonElement;
  private netBadgeEl: HTMLSpanElement;
  private scoreP1NameEl: HTMLSpanElement;
  private scoreP2NameEl: HTMLSpanElement;
  private scoreValEl: HTMLSpanElement;
  private scoreRuleTagEl: HTMLSpanElement;
  private rallyTagEl: HTMLSpanElement;
  private p1DotEl: HTMLSpanElement;
  private p2DotEl: HTMLSpanElement;
  private courtChipsEl: HTMLDivElement;
  private skinStripEl: HTMLDivElement;
  private soundBtn: HTMLButtonElement;
  private helpBtn: HTMLButtonElement;
  private hudToggleBtn: HTMLButtonElement;
  private rotateBtn: HTMLButtonElement;
  private centerBannerEl: HTMLDivElement;
  private lobbyCardEl: HTMLDivElement;
  private tutorialModalEl: HTMLDivElement;
  private controlsLayerEl: HTMLDivElement;

  // Virtual joystick & action buttons
  private joyZoneEl: HTMLDivElement;
  private joyKnobEl: HTMLDivElement;
  private btnLight: HTMLButtonElement;
  private btnFar: HTMLButtonElement;
  private btnSmash: HTMLButtonElement;
  private btnJump: HTMLButtonElement;
  private btnLightSub: HTMLSpanElement;
  private btnFarSub: HTMLSpanElement;
  private btnSmashSub: HTMLSpanElement;

  // Match state
  private isOpen = false;
  private soloAiMode = true;
  private phase: BadmintonPhase = 'lobby';
  private gameId = '';
  private court: BadmintonCourtId = 'courtyard';
  private scoreLimit: BadmintonScoreLimit = 7;
  private localRacketSkin: BadmintonRacketSkinId = loadSavedRacketSkin();
  private remoteRacketSkin: BadmintonRacketSkinId = 'mint';
  private soundMuted = loadBadmintonMutedPref();
  private hudHidden = false;
  private cssRotated = false;
  private tutorialOpen = false;

  // Dual-ready lobby / rematch flow
  private readyState: { host: boolean; guest: boolean } = { host: false, guest: false };
  private readyCountdownSec = 0;
  private readyCountdownTimer: number | null = null;
  private guestStartFallbackTimer: number | null = null;

  // Players & 3D Shuttle
  private hostPlayer!: BadmintonPlayer3D;
  private guestPlayer!: BadmintonPlayer3D;
  private shuttle: BadmintonShuttle3D = makeInitialShuttle('host');
  private netRipple: NetRippleState = { amp: 0, phase: 0, impactY: 0, impactDir: 1 };
  private sparks: BadmintonSpark[] = [];
  private popups: BadmintonPopup[] = [];

  // Score & Rally tracking
  private scores: { host: number; guest: number } = { host: 0, guest: 0 };
  private serverSlot: PartySlot = 'host';
  private rallyId = 0;
  private rallyStrokes = 0;
  private longestRally = 0;
  private sweetCountLocal = 0;
  private lastWinner: PartySlot | null = null;
  private lastPointNote = '';

  // Feel & Timing
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;
  private stateSendAccum = 0;
  private localSeq = 0;
  private pendingTimers: number[] = [];

  // Online ground-grace buffer (prevents false drops on remote player's court due to network latency)
  private pendingGroundFault: {
    timer: number;
    winnerSlot: PartySlot;
    reason: 'in' | 'out' | 'net';
    landX: number;
    landY: number;
  } | null = null;

  // Input state
  private keysHeld = new Set<string>();
  private joyPointerId: number | null = null;
  private joyX = 0;
  private joyY = 0;
  private bufferedSwing: BufferedSwing | null = null;

  // AI state (fair, fun, human-paced)
  private aiServeTimer = 0;
  private aiReactTimer = 0;
  private aiTrackedHitSeq = -1;
  private aiTargetX = 3.4;
  private aiTargetY = 0;
  private aiWantJump = false;
  private aiChosenBtn: BadmintonInputButton = 'far';
  private aiChosenAimY = 0;
  private aiSwingCd = 0;

  // Bound window listeners
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundResize: () => void;
  private boundBlur: () => void;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.id = 'badminton-overlay';
    this.overlay.className = 'badminton-overlay hidden';
    this.overlay.innerHTML = this.buildOverlayHtml();
    document.body.appendChild(this.overlay);

    this.shellEl = this.overlay.querySelector('#bd-shell')!;
    this.canvas = this.overlay.querySelector('#bd-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.hudTopEl = this.overlay.querySelector('#bd-hud-top')!;
    this.hudRestoreBtn = this.overlay.querySelector('#bd-hud-restore')!;
    this.exitBtn = this.overlay.querySelector('#bd-exit-btn')!;
    this.netBadgeEl = this.overlay.querySelector('#bd-net-badge')!;
    this.scoreP1NameEl = this.overlay.querySelector('#bd-p1-name')!;
    this.scoreP2NameEl = this.overlay.querySelector('#bd-p2-name')!;
    this.scoreValEl = this.overlay.querySelector('#bd-score-val')!;
    this.scoreRuleTagEl = this.overlay.querySelector('#bd-rule-tag')!;
    this.rallyTagEl = this.overlay.querySelector('#bd-rally-tag')!;
    this.p1DotEl = this.overlay.querySelector('#bd-p1-dot')!;
    this.p2DotEl = this.overlay.querySelector('#bd-p2-dot')!;
    this.courtChipsEl = this.overlay.querySelector('#bd-court-chips')!;
    this.skinStripEl = this.overlay.querySelector('#bd-skin-strip')!;
    this.soundBtn = this.overlay.querySelector('#bd-sound-btn')!;
    this.helpBtn = this.overlay.querySelector('#bd-help-btn')!;
    this.hudToggleBtn = this.overlay.querySelector('#bd-hud-toggle')!;
    this.rotateBtn = this.overlay.querySelector('#bd-rotate-btn')!;
    this.centerBannerEl = this.overlay.querySelector('#bd-center-banner')!;
    this.lobbyCardEl = this.overlay.querySelector('#bd-lobby-card')!;
    this.tutorialModalEl = this.overlay.querySelector('#bd-tutorial-modal')!;
    this.controlsLayerEl = this.overlay.querySelector('#bd-controls-layer')!;

    this.joyZoneEl = this.overlay.querySelector('#bd-joy-zone')!;
    this.joyKnobEl = this.overlay.querySelector('#bd-joy-knob')!;
    this.btnLight = this.overlay.querySelector('#bd-btn-light')!;
    this.btnFar = this.overlay.querySelector('#bd-btn-far')!;
    this.btnSmash = this.overlay.querySelector('#bd-btn-smash')!;
    this.btnJump = this.overlay.querySelector('#bd-btn-jump')!;
    this.btnLightSub = this.overlay.querySelector('#bd-btn-light-sub')!;
    this.btnFarSub = this.overlay.querySelector('#bd-btn-far-sub')!;
    this.btnSmashSub = this.overlay.querySelector('#bd-btn-smash-sub')!;

    this.boundKeyDown = (e) => this.onKeyDown(e);
    this.boundKeyUp = (e) => this.onKeyUp(e);
    this.boundResize = () => this.updateViewportLayout();
    this.boundBlur = () => this.clearHeldInputs();

    this.initPlayers();
    this.bindUiEvents();
  }

  private buildOverlayHtml(): string {
    return `
      <div class="bd-viewport-shell" id="bd-shell">
        <div class="bd-stage-wrap">
          <canvas id="bd-canvas" width="${BADMINTON_CANVAS_W}" height="${BADMINTON_CANVAS_H}"></canvas>

          <!-- Minimal floating restore pill when HUD is hidden (H key) -->
          <button type="button" class="bd-hud-restore hidden" id="bd-hud-restore" title="${tx('显示界面 (H)', 'Tampilkan HUD (H)')}">
            👁️ ${tx('显示 HUD', 'HUD')}
          </button>

          <!-- Compact Top HUD -->
          <div class="bd-hud-top" id="bd-hud-top">
            <div class="bd-top-row">
              <div class="bd-top-left">
                <button type="button" class="bd-pill-btn exit" id="bd-exit-btn">🏡 ${tx('返回别墅', 'Kembali')}</button>
                <span class="bd-net-badge" id="bd-net-badge"></span>
              </div>

              <!-- Scoreboard Capsule -->
              <div class="bd-scoreboard">
                <span class="bd-sb-player left">
                  <span class="bd-sb-racket-dot" id="bd-p1-dot"></span>
                  <span class="bd-sb-name" id="bd-p1-name">Host</span>
                </span>
                <span class="bd-sb-center">
                  <strong class="bd-sb-score" id="bd-score-val">0 : 0</strong>
                  <span class="bd-sb-meta">
                    <span id="bd-rule-tag">7分制</span>
                    <span class="bd-sb-sep">·</span>
                    <span id="bd-rally-tag">${tx('准备中', 'Siap')}</span>
                  </span>
                </span>
                <span class="bd-sb-player right">
                  <span class="bd-sb-name" id="bd-p2-name">Guest</span>
                  <span class="bd-sb-racket-dot" id="bd-p2-dot"></span>
                </span>
              </div>

              <div class="bd-top-right">
                <button type="button" class="bd-icon-btn" id="bd-sound-btn" title="${tx('音效开关', 'Suara')}">🔊</button>
                <button type="button" class="bd-icon-btn" id="bd-help-btn" title="${tx('玩法教程', 'Panduan')}">?</button>
                <button type="button" class="bd-icon-btn" id="bd-hud-toggle" title="${tx('隐藏/显示 HUD (H)', 'Sembunyikan HUD (H)')}">👁️</button>
                <button type="button" class="bd-pill-btn rotate hidden" id="bd-rotate-btn">🔄 ${tx('横屏', 'Lanskap')}</button>
              </div>
            </div>

            <!-- Second Slim Row: Court Switcher + 5 Racket Skins (compact, auto-tucks during rally) -->
            <div class="bd-prep-bar" id="bd-prep-bar">
              <div class="bd-court-chips" id="bd-court-chips">
                ${BADMINTON_COURT_IDS.map((id) => {
                  const c = BADMINTON_COURTS[id];
                  return `<button type="button" class="bd-chip${id === this.court ? ' active' : ''}" data-court="${id}">${c.icon} ${c.shortName()}</button>`;
                }).join('')}
              </div>
              <div class="bd-skin-strip" id="bd-skin-strip">
                <span class="bd-skin-lbl">🏸 ${tx('球拍皮肤', 'Raket')}</span>
                ${BADMINTON_RACKET_IDS.map((id) => {
                  const sk = BADMINTON_RACKETS[id];
                  return `<button type="button" class="bd-skin-swatch${id === this.localRacketSkin ? ' active' : ''}" data-racket="${id}" style="background:${sk.swatchBg}" title="${sk.name()} · ${sk.desc()}" aria-label="${sk.name()}"></button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <!-- Center Announcement Banner (Countdown / Point / Deuce) -->
          <div class="bd-center-banner hidden" id="bd-center-banner"></div>

          <!-- Room Prep & Settlement Card (Pillow Duel Warm Cozy Style) -->
          <div class="bd-lobby-card hidden" id="bd-lobby-card"></div>

          <!-- Pre-game Quick Tutorial Card -->
          <div class="bd-tutorial-modal hidden" id="bd-tutorial-modal"></div>

          <!-- Touch Controls Layer (Left Virtual Joystick + Right 3+1 Smart Buttons) -->
          <div class="bd-controls-layer" id="bd-controls-layer">
            <div class="bd-joy-wrap">
              <div class="bd-joy-zone" id="bd-joy-zone" aria-label="Move Joystick">
                <div class="bd-joy-ring"></div>
                <span class="bd-joy-axis up">▲ ${tx('斜线', 'Silang')}</span>
                <span class="bd-joy-axis down">▼ ${tx('斜线', 'Silang')}</span>
                <div class="bd-joy-knob" id="bd-joy-knob"></div>
              </div>
            </div>

            <div class="bd-actions-wrap">
              <button type="button" class="bd-jump-btn" id="bd-btn-jump">
                <span class="bd-jump-ico">⬆</span>
                <span class="bd-jump-lbl">${tx('跳', 'Lompat')}</span>
              </button>
              <div class="bd-main-btns">
                <button type="button" class="bd-act-btn light" id="bd-btn-light">
                  <span class="bd-act-main">${tx('轻', 'Ringan')}</span>
                  <span class="bd-act-sub" id="bd-btn-light-sub">${tx('吊球', 'Drop')}</span>
                  <span class="bd-act-key">J</span>
                </button>
                <button type="button" class="bd-act-btn far" id="bd-btn-far">
                  <span class="bd-act-main">${tx('远', 'Jauh')}</span>
                  <span class="bd-act-sub" id="bd-btn-far-sub">${tx('高远', 'Clear')}</span>
                  <span class="bd-act-key">K</span>
                </button>
                <button type="button" class="bd-act-btn smash" id="bd-btn-smash">
                  <span class="bd-act-main">${tx('杀', 'Smash')}</span>
                  <span class="bd-act-sub" id="bd-btn-smash-sub">${tx('重杀', 'Smash')}</span>
                  <span class="bd-act-key">L</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return (
      this.isOpen &&
      (this.phase === 'countdown' ||
        this.phase === 'serving' ||
        this.phase === 'rally' ||
        this.phase === 'point_pause')
    );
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

  private getLocalPlayer3D(): BadmintonPlayer3D {
    return this.getMySlot() === 'host' ? this.hostPlayer : this.guestPlayer;
  }

  private getRemotePlayer3D(): BadmintonPlayer3D {
    return this.getMySlot() === 'host' ? this.guestPlayer : this.hostPlayer;
  }

  private initPlayers(): void {
    const localP = this.hooks.getLocalPlayer?.();
    const remoteP = this.hooks.getRemotePlayer?.();
    const role = this.hooks.getRole();

    const localChar: CharacterId = localP?.outfit ?? 'milo';
    const localCostume: CostumeId = localP?.wearingBathrobe
      ? 'white_bathrobe'
      : localP?.costume ?? 'gym_sport';
    const localParts: OutfitParts | undefined = localP?.wearingBathrobe
      ? resolveOutfitParts('white_bathrobe')
      : localP?.outfitParts;
    const localName = localP?.name || this.hooks.getLocalName() || 'Milo';

    const partnerChar: CharacterId = remoteP?.outfit ?? (localChar === 'milo' ? 'lin' : 'milo');
    const partnerCostume: CostumeId = remoteP?.wearingBathrobe
      ? 'white_bathrobe'
      : remoteP?.costume ?? 'gym_sport';
    const partnerParts: OutfitParts | undefined = remoteP?.wearingBathrobe
      ? resolveOutfitParts('white_bathrobe')
      : remoteP?.outfitParts;
    const partnerName =
      !this.soloAiMode && remoteP
        ? remoteP.name
        : `${tx('AI 球友', 'AI Sparring')} · ${partnerChar === 'lin' ? 'Lin' : 'Milo'}`;

    const aiSkin =
      BADMINTON_RACKET_IDS[
        (BADMINTON_RACKET_IDS.indexOf(this.localRacketSkin) + 1) % BADMINTON_RACKET_IDS.length
      ];
    const partnerSkin = this.soloAiMode ? aiSkin : this.remoteRacketSkin;

    if (!this.soloAiMode && role === 'guest') {
      this.hostPlayer = makePlayer(
        'host',
        partnerName,
        partnerChar,
        partnerCostume,
        partnerParts,
        partnerSkin
      );
      this.guestPlayer = makePlayer(
        'guest',
        localName,
        localChar,
        localCostume,
        localParts,
        this.localRacketSkin
      );
    } else {
      this.hostPlayer = makePlayer(
        'host',
        localName,
        localChar,
        localCostume,
        localParts,
        this.localRacketSkin
      );
      this.guestPlayer = makePlayer(
        'guest',
        partnerName,
        partnerChar,
        partnerCostume,
        partnerParts,
        partnerSkin
      );
    }
  }

  public open(): void {
    this.isOpen = true;
    this.soloAiMode = !this.isOnlineAvailable();
    this.phase = 'lobby';
    this.resetReadyState();
    this.scores = { host: 0, guest: 0 };
    this.rallyId = 0;
    this.rallyStrokes = 0;
    this.longestRally = 0;
    this.sweetCountLocal = 0;
    this.lastWinner = null;
    this.lastPointNote = '';
    this.sparks = [];
    this.popups = [];
    this.pendingGroundFault = null;
    this.netRipple = { amp: 0, phase: 0, impactY: 0, impactDir: 1 };
    this.initPlayers();
    this.setupServePositions('host');

    this.overlay.classList.remove('hidden');
    this.syncSoundUi();
    this.syncHudVisibilityUi();
    this.syncCourtChipsUi();
    this.syncRacketSkinUi();
    this.updateNetworkBadge();
    this.syncScoreboardUi();
    this.renderLobbyCard();
    this.updateViewportLayout();

    // Sync local racket skin & request partner's current lobby state immediately upon entering room
    if (this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'skin',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        racketSkin: this.localRacketSkin,
      });
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'sync_req',
        gameId: this.gameId || '',
        slot: this.getMySlot(),
      });
    }

    // Pop up concise quick tutorial automatically unless user opted out
    if (!loadHideTutorialPref()) {
      this.openTutorial();
    } else {
      this.closeTutorial();
    }

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
    window.addEventListener('blur', this.boundBlur);

    this.startLoop();
  }

  public close(): void {
    if (!this.isOpen) return;
    if (
      this.isOnlineAvailable() &&
      (this.isOnlineMatch() ||
        this.phase === 'match_over' ||
        this.readyState[this.getMySlot()])
    ) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'exit',
        gameId: this.gameId || null,
        byName: this.hooks.getLocalName(),
      });
    }
    this.isOpen = false;
    this.phase = 'lobby';
    this.gameId = '';
    this.resetReadyState();
    this.stopLoop();
    this.clearTimers();
    this.clearHeldInputs();
    this.closeTutorial();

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
  }

  public refreshConnectionState(): void {
    if (!this.isOpen) return;
    this.updateNetworkBadge();
    if (!this.isOnlineAvailable()) {
      this.resetReadyState();
    }
    if (this.phase === 'lobby' || this.phase === 'match_over') {
      this.renderLobbyCard();
    }
  }

  public refreshLanguage(): void {
    if (!this.isOpen) return;
    this.updateNetworkBadge();
    this.syncScoreboardUi();
    this.syncCourtChipsUi();
    if (this.tutorialOpen) this.renderTutorialCard();
    if (this.phase === 'lobby' || this.phase === 'match_over') {
      this.renderLobbyCard();
    }
  }

  public resyncOnReconnect(): void {
    if (!this.isOpen || !this.isOnlineMatch() || !this.gameId) return;
    this.hooks.sendPacket({
      game: 'badminton',
      k: 'sync_req',
      gameId: this.gameId,
      slot: this.getMySlot(),
    });
  }

  // =========================================================================
  // SOUND WRAPPER (RESPECTS LOCAL BADMINTON SFX TOGGLE)
  // =========================================================================

  private sfxPop(pitch?: number): void {
    if (!this.soundMuted) this.hooks.onPlayPop(pitch);
  }

  private sfxHit(kind: 'soft' | 'normal' | 'sweet' | 'smash'): void {
    if (this.soundMuted) return;
    if (this.hooks.onPlayBadmintonHit) {
      this.hooks.onPlayBadmintonHit(kind);
    } else {
      this.hooks.onPlayPop(kind === 'smash' ? 880 : kind === 'sweet' ? 760 : kind === 'soft' ? 480 : 620);
    }
  }

  private sfxNetClip(): void {
    if (this.soundMuted) return;
    if (this.hooks.onPlayBadmintonNetClip) {
      this.hooks.onPlayBadmintonNetClip();
    } else {
      this.hooks.onPlayLowThud();
    }
  }

  private sfxJump(): void {
    if (this.soundMuted) return;
    if (this.hooks.onPlayBadmintonJump) {
      this.hooks.onPlayBadmintonJump();
    } else {
      this.hooks.onPlayPillowJump?.();
    }
  }

  private sfxPoint(won: boolean): void {
    if (this.soundMuted) return;
    if (this.hooks.onPlayBadmintonPoint) {
      this.hooks.onPlayBadmintonPoint(won);
    } else if (won) {
      this.hooks.onPlayComboChord(2);
    } else {
      this.hooks.onPlayLowThud();
    }
  }

  private sfxCelebration(): void {
    if (!this.soundMuted) this.hooks.onPlayCelebration();
  }

  // =========================================================================
  // PRE-GAME QUICK TUTORIAL CARD
  // =========================================================================

  private openTutorial(): void {
    this.tutorialOpen = true;
    this.renderTutorialCard();
    this.tutorialModalEl.classList.remove('hidden');
  }

  private closeTutorial(): void {
    this.tutorialOpen = false;
    this.tutorialModalEl.classList.add('hidden');
  }

  private renderTutorialCard(): void {
    const dontShow = loadHideTutorialPref();
    this.tutorialModalEl.innerHTML = `
      <div class="bd-tut-card">
        <div class="bd-tut-head">
          <div class="bd-tut-title">🏸 ${tx('纯粹羽毛球 · 速成指南', 'Panduan Cepat Bulutangkis')}</div>
          <button type="button" class="bd-tut-x" id="bd-tut-close" aria-label="Close">✕</button>
        </div>
        <p class="bd-tut-lead">${tx('回归纯粹拉吊与进攻博弈 · 无花哨超能力 · 真实二次空气阻力弧线', 'Murni reli & serangan · Tanpa skill aneh · Fisika drag udara asli')}</p>

        <div class="bd-tut-grid">
          <div class="bd-tut-item">
            <div class="bd-tut-num">1</div>
            <div class="bd-tut-body">
              <div class="bd-tut-name">🕹️ ${tx('移动与控落点', 'Gerak & Arah Bola')}</div>
              <div class="bd-tut-desc">${tx('摇杆 / WASD 全向走位。击球瞬间推<b>上下方向</b>打<b>斜线对角球</b>，不推斜向默认打<b>直线</b>。', 'Joystick / WASD bergerak bebas. Dorong <b>Atas/Bawah</b> saat memukul untuk <b>Silang</b>, netral untuk <b>Lurus</b>.')}</div>
            </div>
          </div>

          <div class="bd-tut-item">
            <div class="bd-tut-num">2</div>
            <div class="bd-tut-body">
              <div class="bd-tut-name">🎯 ${tx('前中后场智能出拍', 'Pukulan Pintar 3 Zona')}</div>
              <div class="bd-tut-desc">
                <span class="bd-tut-key light">${tx('轻 (J)', 'Ringan (J)')}</span> ${tx('网前搓放 · 中场软挡 · 后场吊球', 'Netting · Blok · Drop')}<br/>
                <span class="bd-tut-key far">${tx('远 (K)', 'Jauh (K)')}</span> ${tx('网前挑球 · 中场平抽 · 后场高远', 'Lob · Drive · Clear')}<br/>
                <span class="bd-tut-key smash">${tx('杀 (L)', 'Smash (L)')}</span> ${tx('点杀 / 重杀压制', 'Smash Tajam')}
              </div>
            </div>
          </div>

          <div class="bd-tut-item">
            <div class="bd-tut-num">3</div>
            <div class="bd-tut-body">
              <div class="bd-tut-name">✨ ${tx('起跳进阶与假动作', 'Lompat & Tipuan')}</div>
              <div class="bd-tut-desc">${tx('按 <b>跳 (Space)</b> 跃至空中：按<b>杀</b> = <b>起跳大力扣杀</b>；按<b>轻</b> = <b>假动作劈吊</b>（扣杀起手轻搓网前）。', 'Tekan <b>Lompat (Space)</b>: <b>Smash</b> di udara = <b>Jump Smash</b>; <b>Ringan</b> di udara = <b>Tipuan Slice</b>.')}</div>
            </div>
          </div>

          <div class="bd-tut-item">
            <div class="bd-tut-num">4</div>
            <div class="bd-tut-body">
              <div class="bd-tut-name">⚡ ${tx('甜区击球与体力', 'Sweet Spot & Stamina')}</div>
              <div class="bd-tut-desc">${tx('球靠近身侧高点时击球触发 <b>Sweet Spot</b>（微顿帧 + 清脆提速）；连续重杀与大跨步扑救会消耗体力，善用拉吊调动对手！', 'Pukul di titik tinggi ideal untuk <b>Sweet Spot</b> (hitstop + bunyi renyah). Atur stamina agar tidak kehabisan tenaga!')}</div>
            </div>
          </div>
        </div>

        <div class="bd-tut-foot">
          <label class="bd-tut-check">
            <input type="checkbox" id="bd-tut-dont-show"${dontShow ? ' checked' : ''} />
            <span>${tx('不再自动弹出（右上角 ? 随时可重看）', 'Jangan tampilkan otomatis (buka lagi lewat ?)')}</span>
          </label>
          <button type="button" class="bd-primary-btn" id="bd-tut-ok">${tx('明白了，开始准备', 'Mengerti, Siap Main')}</button>
        </div>
      </div>
    `;

    const commitCheck = () => {
      const cb = this.tutorialModalEl.querySelector<HTMLInputElement>('#bd-tut-dont-show');
      if (cb) saveHideTutorialPref(cb.checked);
    };
    this.tutorialModalEl.querySelector('#bd-tut-dont-show')?.addEventListener('change', commitCheck);
    this.tutorialModalEl.querySelector('#bd-tut-close')?.addEventListener('click', () => {
      commitCheck();
      this.sfxPop(460);
      this.closeTutorial();
    });
    this.tutorialModalEl.querySelector('#bd-tut-ok')?.addEventListener('click', () => {
      commitCheck();
      this.sfxPop(640);
      this.closeTutorial();
    });
  }

  // =========================================================================
  // LOBBY / SETTLEMENT CARD & DUAL-READY MECHANISM
  // =========================================================================

  private getNetworkHintInfo(): { text: string; tone: 'p2p' | 'cf' | 'mqtt' | 'solo' } {
    if (!this.isOnlineAvailable()) {
      return { text: tx('🤖 单人 AI 练手', '🤖 Latihan AI Solo'), tone: 'solo' };
    }
    const diag = this.hooks.getNetworkDiagnostics?.();
    if (diag?.channel === 'P2P') {
      return { text: `⚡ P2P ${diag.pingMs}ms`, tone: 'p2p' };
    }
    if (diag?.channel === 'CF') {
      return { text: `☁️ Relay ${diag.pingMs}ms`, tone: 'cf' };
    }
    if (diag?.channel === 'MQTT') {
      return { text: `📡 MQTT ${diag.pingMs}ms`, tone: 'mqtt' };
    }
    return { text: tx('🤖 单人 AI 练手', '🤖 Latihan AI Solo'), tone: 'solo' };
  }

  private updateNetworkBadge(): void {
    const info = this.getNetworkHintInfo();
    this.netBadgeEl.textContent = info.text;
    this.netBadgeEl.className = `bd-net-badge ${info.tone}`;
  }

  private clearReadyCountdown(): void {
    if (this.readyCountdownTimer !== null) {
      window.clearInterval(this.readyCountdownTimer);
      this.readyCountdownTimer = null;
    }
    if (this.guestStartFallbackTimer !== null) {
      window.clearTimeout(this.guestStartFallbackTimer);
      this.guestStartFallbackTimer = null;
    }
    this.readyCountdownSec = 0;
  }

  private resetReadyState(): void {
    this.clearReadyCountdown();
    this.readyState = { host: false, guest: false };
  }

  private sendReadyState(ready: boolean): void {
    if (!this.isOnlineAvailable()) return;
    this.hooks.sendPacket({
      game: 'badminton',
      k: 'ready',
      gameId: this.gameId || null,
      slot: this.getMySlot(),
      ready,
      court: this.court,
      scoreLimit: this.scoreLimit,
      racketSkin: this.localRacketSkin,
      senderName: this.hooks.getLocalName(),
    });
  }

  private toggleLocalReady(): void {
    if (!this.isOnlineAvailable()) return;
    if (this.phase !== 'lobby' && this.phase !== 'match_over') return;
    this.soloAiMode = false;
    this.initPlayers();
    const mySlot = this.getMySlot();
    const nextReady = !this.readyState[mySlot];
    this.readyState[mySlot] = nextReady;
    this.sfxPop(nextReady ? 720 : 420);
    this.sendReadyState(nextReady);
    if (!nextReady) {
      this.clearReadyCountdown();
    } else if (this.readyState.host && this.readyState.guest) {
      this.maybeStartDualReadyCountdown();
    }
    this.renderLobbyCard();
  }

  private maybeStartDualReadyCountdown(): void {
    if (!this.isOnlineAvailable()) return;
    if (this.phase !== 'lobby' && this.phase !== 'match_over') return;
    if (!this.readyState.host || !this.readyState.guest) return;
    if (this.readyCountdownTimer !== null) return;

    this.readyCountdownSec = 3;
    if (!this.soundMuted) this.hooks.onPlayComboChord(2);
    this.renderLobbyCard();

    this.readyCountdownTimer = window.setInterval(() => {
      if (
        !this.isOpen ||
        (this.phase !== 'lobby' && this.phase !== 'match_over') ||
        !this.readyState.host ||
        !this.readyState.guest ||
        !this.isOnlineAvailable()
      ) {
        this.clearReadyCountdown();
        if (this.isOpen && (this.phase === 'lobby' || this.phase === 'match_over')) {
          this.renderLobbyCard();
        }
        return;
      }

      this.readyCountdownSec -= 1;
      if (this.readyCountdownSec > 0) {
        this.sfxPop(540 + (3 - this.readyCountdownSec) * 120);
        this.renderLobbyCard();
        return;
      }

      this.clearReadyCountdown();
      if (this.getMySlot() === 'host') {
        this.startMatch(false);
      } else {
        this.renderLobbyCard();
        this.guestStartFallbackTimer = window.setTimeout(() => {
          this.guestStartFallbackTimer = null;
          if (
            this.isOpen &&
            (this.phase === 'lobby' || this.phase === 'match_over') &&
            this.readyState.host &&
            this.readyState.guest &&
            this.isOnlineAvailable()
          ) {
            this.startMatch(false);
          }
        }, 1200);
      }
    }, 800);
  }

  private renderLobbyCard(): void {
    const online = this.isOnlineAvailable();
    const net = this.getNetworkHintInfo();
    const mySlot = this.getMySlot();
    const oppSlot: PartySlot = mySlot === 'host' ? 'guest' : 'host';
    const myReady = this.readyState[mySlot];
    const oppReady = this.readyState[oppSlot];
    const bothReady = myReady && oppReady;
    const isSettlement = this.phase === 'match_over' && this.lastWinner !== null;

    let headHtml = `
      <div class="bd-card-badge">🏸 ${tx('纯粹羽毛球对战', 'Bulutangkis Murni')}</div>
      <p class="bd-card-sub">${tx('2.5D 暖调像素球场 · 真实空气阻力弧线 · 3 键智能拉吊与起跳扣杀', 'Lapangan piksel hangat 2.5D · Fisika drag udara asli · 3 tombol pintar')}</p>
    `;

    if (isSettlement && this.lastWinner) {
      const iWon = this.lastWinner === mySlot;
      const winName = this.lastWinner === 'host' ? this.hostPlayer.name : this.guestPlayer.name;
      headHtml = `
        <div class="bd-card-badge win">${
          iWon
            ? tx('🏆 漂亮！拿下本局胜利！', '🏆 Mantap! Kamu Menang!')
            : tx(`🏸 ${winName} 赢得本局！`, `🏸 ${winName} Memenangkan Laga!`)
        }</div>
        <div class="bd-final-score">
          <span>${this.hostPlayer.name}</span>
          <strong>${this.scores.host} : ${this.scores.guest}</strong>
          <span>${this.guestPlayer.name}</span>
        </div>
        <div class="bd-match-stats">
          <span>🔥 ${tx(`最长回合 ${this.longestRally} 拍`, `Reli Terpanjang ${this.longestRally}`)}</span>
          <span>✨ ${tx(`甜区击球 ${this.sweetCountLocal} 次`, `Sweet Spot ${this.sweetCountLocal}x`)}</span>
          <span>📋 ${this.scoreLimit}${tx('分制', ' Poin')}</span>
        </div>
      `;
    }

    const courtButtonsHtml = BADMINTON_COURT_IDS.map((id) => {
      const c = BADMINTON_COURTS[id];
      return `
        <button type="button" class="bd-opt-btn${this.court === id ? ' active' : ''}" data-lobby-court="${id}">
          <span class="bd-opt-title">${c.icon} ${c.name()}</span>
          <span class="bd-opt-desc">${c.desc()}</span>
        </button>
      `;
    }).join('');

    const racketButtonsHtml = BADMINTON_RACKET_IDS.map((id) => {
      const sk = BADMINTON_RACKETS[id];
      return `
        <button type="button" class="bd-racket-pill${this.localRacketSkin === id ? ' active' : ''}" data-lobby-racket="${id}" title="${sk.desc()}">
          <span class="bd-skin-swatch mini" style="background:${sk.swatchBg}"></span>
          <span>${sk.shortName()}</span>
        </button>
      `;
    }).join('');

    const ruleButtonsHtml = BADMINTON_SCORE_LIMITS.map((lim) => {
      return `
        <button type="button" class="bd-rule-pill${this.scoreLimit === lim ? ' active' : ''}" data-lobby-rule="${lim}">
          ${lim}${tx(' 分制', ' Poin')} <small>${tx('领先2分胜', 'Selisih 2')}</small>
        </button>
      `;
    }).join('');

    const onlineReadyHtml = online
      ? `
      <div class="bd-ready-panel">
        <div class="bd-ready-pills">
          <span class="bd-ready-pill${myReady ? ' ready' : ''}">
            👤 ${this.getLocalPlayer3D().name}：${myReady ? tx('✅ 已准备', '✅ Siap') : tx('⏳ 未确认', '⏳ Belum')}
          </span>
          <span class="bd-ready-pill${oppReady ? ' ready' : ''}">
            💚 ${this.getRemotePlayer3D().name}：${oppReady ? tx('✅ 已准备', '✅ Siap') : tx('⏳ 未确认', '⏳ Belum')}
          </span>
        </div>
        <div class="bd-ready-tip">
          ${
            bothReady
              ? this.readyCountdownSec > 0
                ? tx(`🚀 双方已确认！${this.readyCountdownSec} 秒后同步开球…`, `🚀 Keduanya siap! Mulai dalam ${this.readyCountdownSec}d…`)
                : tx('🚀 双方已确认！即将同步发球…', '🚀 Keduanya siap! Memulai…')
              : myReady
                ? tx('✅ 已准备 · 等待对方点击确认', '✅ Siap · Menunggu lawan konfirmasi')
                : oppReady
                  ? tx(`🔥 ${this.getRemotePlayer3D().name} 已准备！点击确认同步开局`, `🔥 ${this.getRemotePlayer3D().name} sudah siap! Ketuk konfirmasi`)
                  : tx('🤝 双方均点击确认准备后，同步倒计时开球', '🤝 Keduanya klik siap untuk hitung mundur bersamaan')
          }
        </div>
      </div>
    `
      : '';

    this.lobbyCardEl.innerHTML = `
      ${headHtml}
      <div class="bd-card-net-row">
        <span class="bd-net-badge ${net.tone}">${net.text}</span>
        <button type="button" class="bd-mini-link" id="bd-lobby-tut-btn">❓ ${tx('速成教程', 'Panduan')}</button>
      </div>

      <div class="bd-section">
        <div class="bd-sec-head">
          <span>🏟️ ${tx('切换球场', 'Pilih Lapangan')}</span>
          <div class="bd-rule-group">${ruleButtonsHtml}</div>
        </div>
        <div class="bd-court-grid">${courtButtonsHtml}</div>
      </div>

      <div class="bd-section">
        <div class="bd-sec-head">
          <span>🏸 ${tx('球拍皮肤（纯外观区分 · 同步对手可见）', 'Skin Raket (Visual · Sinkron ke Lawan)')}</span>
        </div>
        <div class="bd-racket-row">${racketButtonsHtml}</div>
      </div>

      ${onlineReadyHtml}

      <div class="bd-card-actions">
        ${
          online
            ? `<button type="button" class="bd-primary-btn${myReady ? ' ready-locked' : ''}" id="bd-btn-ready-online">${
                bothReady
                  ? tx(`🚀 同步倒计时 (${this.readyCountdownSec || 'GO'})`, `🚀 Mulai (${this.readyCountdownSec || 'GO'})`)
                  : myReady
                    ? tx('✅ 已准备（点击取消）', '✅ Siap (Batal)')
                    : isSettlement
                      ? tx('✅ 确认准备 · 再来一局', '✅ Siap · Main Lagi')
                      : tx('✅ 双方确认准备', '✅ Konfirmasi Siap')
              }</button>`
            : ''
        }
        <button type="button" class="${online ? 'bd-secondary-btn' : 'bd-primary-btn'}" id="bd-btn-start-ai">
          ${isSettlement ? tx('🤖 单人 AI 再来一局', '🤖 Main Lagi vs AI') : tx('🤖 单人练手 AI 模式', '🤖 Latihan vs AI')}
        </button>
      </div>

      <div class="bd-kbd-hint">
        ${tx('电脑端：WASD / 方向键移动 · J 轻 · K 远 · L 杀 · Space 跳 · H 隐藏界面', 'PC: WASD/Panah gerak · J Ringan · K Jauh · L Smash · Space Lompat · H HUD')}
      </div>
    `;

    this.lobbyCardEl.classList.remove('hidden');

    this.lobbyCardEl.querySelector('#bd-lobby-tut-btn')?.addEventListener('click', () => {
      this.sfxPop(560);
      this.openTutorial();
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-court]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.lobbyCourt as BadmintonCourtId;
        if (!isValidBadmintonCourt(next) || next === this.court) return;
        this.setCourt(next, true);
        this.renderLobbyCard();
      });
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-racket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.lobbyRacket as BadmintonRacketSkinId;
        if (!isValidBadmintonRacket(next) || next === this.localRacketSkin) return;
        this.setLocalRacketSkin(next, true);
        this.renderLobbyCard();
      });
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lim = Number(btn.dataset.lobbyRule) as BadmintonScoreLimit;
        if (!isValidScoreLimit(lim) || lim === this.scoreLimit) return;
        this.setScoreLimit(lim, true);
        this.renderLobbyCard();
      });
    });
    this.lobbyCardEl.querySelector('#bd-btn-ready-online')?.addEventListener('click', () => {
      this.toggleLocalReady();
    });
    this.lobbyCardEl.querySelector('#bd-btn-start-ai')?.addEventListener('click', () => {
      if (this.readyState[this.getMySlot()]) {
        this.sendReadyState(false);
      }
      this.startMatch(true);
    });
  }

  // =========================================================================
  // SETTINGS SYNC (COURT, RACKET SKIN, SCORE FORMAT, HUD, SOUND)
  // =========================================================================

  private setCourt(court: BadmintonCourtId, broadcast: boolean): void {
    this.court = court;
    this.syncCourtChipsUi();
    this.sfxPop(560);
    if (broadcast && this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'court',
        gameId: this.gameId || null,
        court,
      });
    }
  }

  private setScoreLimit(limit: BadmintonScoreLimit, broadcast: boolean): void {
    this.scoreLimit = limit;
    this.syncScoreboardUi();
    this.sfxPop(600);
    if (broadcast && this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'rule',
        gameId: this.gameId || null,
        scoreLimit: limit,
      });
    }
  }

  private setLocalRacketSkin(skin: BadmintonRacketSkinId, broadcast: boolean): void {
    this.localRacketSkin = skin;
    saveRacketSkin(skin);
    const local = this.getLocalPlayer3D();
    if (local) local.racketSkin = skin;
    this.syncRacketSkinUi();
    this.syncScoreboardUi();
    this.sfxPop(640);
    if (broadcast && this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'skin',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        racketSkin: skin,
      });
    }
  }

  private syncCourtChipsUi(): void {
    this.courtChipsEl.querySelectorAll<HTMLButtonElement>('[data-court]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.court === this.court);
    });
  }

  private syncRacketSkinUi(): void {
    this.skinStripEl.querySelectorAll<HTMLButtonElement>('[data-racket]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.racket === this.localRacketSkin);
    });
  }

  private syncSoundUi(): void {
    this.soundBtn.textContent = this.soundMuted ? '🔇' : '🔊';
    this.soundBtn.classList.toggle('muted', this.soundMuted);
  }

  private syncHudVisibilityUi(): void {
    this.hudTopEl.classList.toggle('hud-hidden', this.hudHidden);
    this.hudRestoreBtn.classList.toggle('hidden', !this.hudHidden);
    this.controlsLayerEl.classList.toggle('hud-minimal', this.hudHidden);
  }

  private toggleHudHidden(): void {
    this.hudHidden = !this.hudHidden;
    this.syncHudVisibilityUi();
    this.sfxPop(this.hudHidden ? 440 : 620);
  }

  private syncScoreboardUi(): void {
    if (!this.hostPlayer || !this.guestPlayer) return;
    this.scoreP1NameEl.textContent = this.hostPlayer.name;
    this.scoreP2NameEl.textContent = this.guestPlayer.name;
    this.scoreValEl.textContent = `${this.scores.host} : ${this.scores.guest}`;

    const hSkin = BADMINTON_RACKETS[this.hostPlayer.racketSkin] ?? BADMINTON_RACKETS.wood;
    const gSkin = BADMINTON_RACKETS[this.guestPlayer.racketSkin] ?? BADMINTON_RACKETS.wood;
    this.p1DotEl.style.background = hSkin.swatchBg;
    this.p2DotEl.style.background = gSkin.swatchBg;

    const deuce =
      this.scores.host >= this.scoreLimit - 1 &&
      this.scores.guest >= this.scoreLimit - 1 &&
      this.scores.host === this.scores.guest;
    const matchPoint =
      !deuce &&
      (this.isMatchPointFor('host') || this.isMatchPointFor('guest'));

    if (deuce) {
      this.scoreRuleTagEl.textContent = tx('DEUCE · 领先2分', 'DEUCE · +2');
      this.scoreRuleTagEl.className = 'deuce';
    } else if (matchPoint) {
      this.scoreRuleTagEl.textContent = tx('赛点!', 'MATCH PT!');
      this.scoreRuleTagEl.className = 'matchpt';
    } else {
      this.scoreRuleTagEl.textContent = `${this.scoreLimit}${tx('分制', 'pt')}`;
      this.scoreRuleTagEl.className = '';
    }

    if (this.phase === 'rally') {
      this.rallyTagEl.textContent = tx(`第 ${this.rallyStrokes} 拍`, `Reli ${this.rallyStrokes}`);
    } else if (this.phase === 'serving') {
      const srvName = this.serverSlot === 'host' ? this.hostPlayer.name : this.guestPlayer.name;
      this.rallyTagEl.textContent = tx(`${srvName} 发球`, `Servis ${srvName}`);
    } else if (this.phase === 'point_pause') {
      this.rallyTagEl.textContent = this.lastPointNote || tx('得分!', 'Poin!');
    } else {
      this.rallyTagEl.textContent = tx('准备中', 'Siap');
    }

    // Hide the slim prep bar during active rally so court visibility is maximum!
    const prepBar = this.overlay.querySelector<HTMLDivElement>('#bd-prep-bar');
    if (prepBar) {
      const inAction = this.phase === 'rally' || this.phase === 'serving' || this.phase === 'countdown';
      prepBar.classList.toggle('compact-hide', inAction);
    }
  }

  private isMatchPointFor(slot: PartySlot): boolean {
    const mine = this.scores[slot];
    const opp = this.scores[slot === 'host' ? 'guest' : 'host'];
    const cap = this.scoreLimit + 4;
    return (mine >= this.scoreLimit - 1 && mine > opp) || mine === cap - 1;
  }

  private checkMatchWinner(): PartySlot | null {
    const cap = this.scoreLimit + 4;
    const h = this.scores.host;
    const g = this.scores.guest;
    if ((h >= this.scoreLimit && h - g >= 2) || h >= cap) return 'host';
    if ((g >= this.scoreLimit && g - h >= 2) || g >= cap) return 'guest';
    return null;
  }

  // =========================================================================
  // MATCH LIFECYCLE
  // =========================================================================

  private startMatch(useAi: boolean, incoming?: {
    gameId: string;
    court: BadmintonCourtId;
    scoreLimit: BadmintonScoreLimit;
    firstServer: PartySlot;
    hostSkin?: BadmintonRacketSkinId;
    guestSkin?: BadmintonRacketSkinId;
  }): void {
    this.resetReadyState();
    this.clearTimers();
    this.closeTutorial();

    this.soloAiMode = useAi || !this.isOnlineAvailable();
    if (incoming) {
      this.gameId = incoming.gameId;
      this.court = incoming.court;
      this.scoreLimit = incoming.scoreLimit;
      if (incoming.hostSkin && isValidBadmintonRacket(incoming.hostSkin) && this.getMySlot() === 'guest') {
        this.remoteRacketSkin = incoming.hostSkin;
      }
      if (incoming.guestSkin && isValidBadmintonRacket(incoming.guestSkin) && this.getMySlot() === 'host') {
        this.remoteRacketSkin = incoming.guestSkin;
      }
    } else {
      this.gameId = `bd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    this.scores = { host: 0, guest: 0 };
    this.serverSlot = incoming?.firstServer ?? 'host';
    this.rallyId = 1;
    this.rallyStrokes = 0;
    this.longestRally = 0;
    this.sweetCountLocal = 0;
    this.lastWinner = null;
    this.lastPointNote = '';
    this.sparks = [];
    this.popups = [];
    this.pendingGroundFault = null;
    this.netRipple = { amp: 0, phase: 0, impactY: 0, impactDir: 1 };

    this.initPlayers();
    this.syncCourtChipsUi();
    this.syncRacketSkinUi();
    this.updateNetworkBadge();
    this.lobbyCardEl.classList.add('hidden');
    this.setupServePositions(this.serverSlot);

    if (!this.soloAiMode && !incoming) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'start',
        gameId: this.gameId,
        court: this.court,
        scoreLimit: this.scoreLimit,
        firstServer: this.serverSlot,
        hostSkin: this.hostPlayer.racketSkin,
        guestSkin: this.guestPlayer.racketSkin,
        starterName: this.hooks.getLocalName(),
      });
    }

    // Crisp 3-2-1 Opening Countdown!
    this.phase = 'countdown';
    this.syncScoreboardUi();
    this.showBanner('3', 550);
    this.sfxPop(520);
    this.scheduleTimer(() => {
      if (!this.isOpen || this.phase !== 'countdown') return;
      this.showBanner('2', 550);
      this.sfxPop(620);
    }, 580);
    this.scheduleTimer(() => {
      if (!this.isOpen || this.phase !== 'countdown') return;
      this.showBanner('1', 550);
      this.sfxPop(740);
    }, 1160);
    this.scheduleTimer(() => {
      if (!this.isOpen || this.phase !== 'countdown') return;
      this.phase = 'serving';
      this.aiServeTimer = 0.85;
      this.showBanner(tx('发球!', 'SERVIS!'), 750);
      if (!this.soundMuted) this.hooks.onPlayComboChord(2);
      this.syncScoreboardUi();
    }, 1740);
  }

  private setupServePositions(server: PartySlot): void {
    this.serverSlot = server;
    const serverScore = this.scores[server];
    const srvPos = getServePosition(server, serverScore);
    const rcvSlot: PartySlot = server === 'host' ? 'guest' : 'host';
    const rcvPos = getReceiverPosition(rcvSlot, serverScore);

    const srvP = server === 'host' ? this.hostPlayer : this.guestPlayer;
    const rcvP = rcvSlot === 'host' ? this.hostPlayer : this.guestPlayer;

    srvP.x = srvPos.x;
    srvP.y = srvPos.y;
    srvP.z = 0;
    srvP.vx = 0;
    srvP.vy = 0;
    srvP.vz = 0;
    srvP.targetX = srvPos.x;
    srvP.targetY = srvPos.y;
    srvP.targetZ = 0;
    srvP.stamina = Math.max(srvP.stamina, 85);
    srvP.lungeTimer = 0;
    srvP.swingTimer = 0;

    rcvP.x = rcvPos.x;
    rcvP.y = rcvPos.y;
    rcvP.z = 0;
    rcvP.vx = 0;
    rcvP.vy = 0;
    rcvP.vz = 0;
    rcvP.targetX = rcvPos.x;
    rcvP.targetY = rcvPos.y;
    rcvP.targetZ = 0;
    rcvP.stamina = Math.max(rcvP.stamina, 85);
    rcvP.lungeTimer = 0;
    rcvP.swingTimer = 0;

    this.shuttle = makeInitialShuttle(server);
    this.shuttle.x = srvP.x + srvP.facing * 0.45;
    this.shuttle.y = srvP.y;
    this.shuttle.z = 1.15;
    this.rallyStrokes = 0;
    this.pendingGroundFault = null;
    this.aiTrackedHitSeq = -1;
    this.aiServeTimer = 0.9;
  }

  private awardPoint(
    winnerSlot: PartySlot,
    reason: 'in' | 'out' | 'net',
    landX: number,
    landY: number,
    broadcast: boolean
  ): void {
    if (this.phase !== 'rally' && this.phase !== 'serving') return;
    this.pendingGroundFault = null;
    this.phase = 'point_pause';
    this.shuttle.inPlay = false;

    this.scores[winnerSlot] += 1;
    if (this.rallyStrokes > this.longestRally) {
      this.longestRally = this.rallyStrokes;
    }

    const mySlot = this.getMySlot();
    const iWonPoint = winnerSlot === mySlot;
    const winName = winnerSlot === 'host' ? this.hostPlayer.name : this.guestPlayer.name;
    const reasonLabel =
      reason === 'out'
        ? tx('界外 OUT', 'KELUAR OUT')
        : reason === 'net'
          ? tx('挂网失误', 'TERSANGKUT NET')
          : tx('漂亮得分!', 'POIN BAGUS!');

    this.lastPointNote = `${reasonLabel}`;
    this.sfxPoint(iWonPoint);

    // Subtle crisp landing callout popup on court
    this.spawnPopup(
      landX,
      landY,
      0.55,
      reason === 'out' ? tx('界外 OUT', 'OUT') : reason === 'net' ? tx('挂网', 'NET') : `+1 ${winName}`,
      reason === 'in' ? undefined : `${winName} +1`,
      reason === 'out' ? '#ff9f8e' : iWonPoint ? '#ffe894' : '#d8ebff',
      '#2c1a10',
      1.15
    );

    const matchWinner = this.checkMatchWinner();
    const nextServer: PartySlot = winnerSlot;

    if (broadcast && this.isOnlineMatch()) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'point',
        gameId: this.gameId,
        rallyId: this.rallyId,
        winnerSlot,
        reason,
        scoreHost: this.scores.host,
        scoreGuest: this.scores.guest,
        nextServer,
        matchWinner,
        landX,
        landY,
      });
    }

    this.syncScoreboardUi();

    if (matchWinner) {
      this.showBanner(
        matchWinner === mySlot ? tx('🏆 MATCH WIN!', '🏆 MENANG!') : tx('MATCH OVER', 'SELESAI'),
        1500
      );
      if (matchWinner === mySlot) {
        this.sfxCelebration();
        this.hooks.onCelebrationBurst();
      }
      this.scheduleTimer(() => {
        if (!this.isOpen) return;
        this.enterMatchOver(matchWinner);
      }, 1450);
    } else {
      const deuce =
        this.scores.host >= this.scoreLimit - 1 &&
        this.scores.guest >= this.scoreLimit - 1 &&
        this.scores.host === this.scores.guest;
      this.showBanner(
        deuce
          ? tx(`DEUCE ${this.scores.host}:${this.scores.guest}`, `DEUCE ${this.scores.host}:${this.scores.guest}`)
          : `${this.scores.host} : ${this.scores.guest}`,
        1100
      );
      this.scheduleTimer(() => {
        if (!this.isOpen || this.phase !== 'point_pause') return;
        this.rallyId += 1;
        this.setupServePositions(nextServer);
        this.phase = 'serving';
        this.syncScoreboardUi();
      }, 1200);
    }
  }

  private enterMatchOver(winner: PartySlot): void {
    this.phase = 'match_over';
    this.lastWinner = winner;
    this.resetReadyState();
    this.clearHeldInputs();
    this.syncScoreboardUi();
    this.renderLobbyCard();

    if (this.isOnlineMatch() && this.getMySlot() === 'host') {
      const winName = winner === 'host' ? this.hostPlayer.name : this.guestPlayer.name;
      this.hooks.onSystemChat(
        `🏸 ${tx('纯粹羽毛球对战结束', 'Bulutangkis selesai')}：${this.hostPlayer.name} ${this.scores.host} : ${this.scores.guest} ${this.guestPlayer.name}，${winName} ${tx('获胜！', 'menang!')}`,
        true
      );
    }
  }

  // =========================================================================
  // PLAYER ACTIONS & STROKE EXECUTION
  // =========================================================================

  private getCurrentMoveVector(): { mx: number; my: number } {
    let kx = 0;
    let ky = 0;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) kx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) kx += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) ky -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) ky += 1;

    const mx = Math.abs(this.joyX) > 0.08 ? this.joyX : kx;
    const my = Math.abs(this.joyY) > 0.08 ? this.joyY : ky;
    return { mx: clamp(mx, -1, 1), my: clamp(my, -1, 1) };
  }

  private triggerJump(): void {
    if (!this.isOpen || this.tutorialOpen) return;
    if (this.phase !== 'rally' && this.phase !== 'serving') return;
    const p = this.getLocalPlayer3D();
    if (p.z > 0.02 || p.stamina < 8) return;
    p.vz = PLAYER_JUMP_VZ;
    p.z = 0.03;
    p.stamina = Math.max(0, p.stamina - 10);
    this.sfxJump();
  }

  private triggerActionButton(btn: BadmintonInputButton): void {
    if (!this.isOpen || this.tutorialOpen) return;
    const local = this.getLocalPlayer3D();

    if (this.phase === 'serving') {
      if (this.serverSlot !== local.slot) return;
      this.executePlayerStroke(local, btn, this.getCurrentMoveVector().my, true, false, false);
      return;
    }

    if (this.phase !== 'rally') return;

    const evalHit = evaluatePlayerHitReach(local, this.shuttle, btn);
    if (evalHit.canHit) {
      this.bufferedSwing = null;
      this.executePlayerStroke(
        local,
        btn,
        this.getCurrentMoveVector().my,
        false,
        evalHit.isSweetSpot,
        evalHit.isLunge
      );
    } else {
      // Buffer swing briefly (125ms) so early clicks connect smoothly as shuttle enters reach!
      this.bufferedSwing = {
        btn,
        expireAt: performance.now() + 125,
      };
      // Show subtle quick whiff swing if clearly nowhere near shuttle so button feels tactile
      if (local.swingTimer <= 0 && evalHit.dist3D > 2.2) {
        local.swingDuration = 0.2;
        local.swingTimer = 0.2;
        local.swingKind = btn;
        local.swingSweet = false;
        this.sfxHit('soft');
      }
    }
  }

  private executePlayerStroke(
    player: BadmintonPlayer3D,
    btn: BadmintonInputButton,
    moveY: number,
    isServe: boolean,
    isSweetSpot: boolean,
    isLunge: boolean
  ): void {
    const computed = computeBadmintonShot3D(
      player,
      this.shuttle,
      btn,
      moveY,
      isServe,
      isSweetSpot,
      isLunge
    );

    // Stamina cost for heavy attacks & diving lunges
    if (!isServe) {
      if (computed.shotType === 'jump_smash') {
        player.stamina = Math.max(0, player.stamina - 24);
      } else if (computed.shotType === 'smash') {
        player.stamina = Math.max(0, player.stamina - 16);
      } else if (isLunge) {
        player.stamina = Math.max(0, player.stamina - 20);
      }
    }

    // Lunge impulse visual toward shuttle on far save
    if (isLunge) {
      const dx = this.shuttle.x - player.x;
      const dy = this.shuttle.y - player.y;
      const d = Math.max(0.1, Math.hypot(dx, dy));
      player.lungeTimer = 0.24;
      player.lungeDirX = dx / d;
      player.lungeDirY = dy / d;
    }

    // Apply exact 3D trajectory to shuttle
    this.shuttle.inPlay = true;
    this.shuttle.waitingServe = false;
    this.shuttle.vx = computed.vx;
    this.shuttle.vy = computed.vy;
    this.shuttle.vz = computed.vz;
    this.shuttle.lastHitter = player.slot;
    this.shuttle.lastShot = computed.shotType;
    this.shuttle.lastSweet = isSweetSpot;
    this.shuttle.hitSeq += 1;
    this.shuttle.netTouchedThisFlight = false;
    this.pendingGroundFault = null;

    if (isServe) {
      this.phase = 'rally';
      this.rallyStrokes = 1;
    } else {
      this.rallyStrokes += 1;
    }

    // Update predicted landing immediately
    const pred = predictShuttleLanding3D(this.shuttle);
    this.shuttle.predX = pred.x;
    this.shuttle.predY = pred.y;
    this.shuttle.predInBounds = pred.inBounds;
    this.shuttle.predTimeLeft = pred.timeLeft;

    // Trigger swing animation + crisp tactile feedback
    this.applyStrokePresentation(
      player,
      computed.shotType,
      isSweetSpot,
      computed.isDiagonal,
      isServe
    );

    if (isSweetSpot && player.slot === this.getMySlot()) {
      this.sweetCountLocal += 1;
    }

    // Broadcast authoritative stroke reliably over villia-relay / P2P / MQTT!
    if (this.isOnlineMatch() && player.slot === this.getMySlot()) {
      this.hooks.sendPacket({
        game: 'badminton',
        k: 'stroke',
        gameId: this.gameId,
        rallyId: this.rallyId,
        hitSeq: this.shuttle.hitSeq,
        hitterSlot: player.slot,
        shotType: computed.shotType,
        sweetSpot: isSweetSpot,
        isServe,
        isDiagonal: computed.isDiagonal,
        sx: this.shuttle.x,
        sy: this.shuttle.y,
        sz: this.shuttle.z,
        vx: this.shuttle.vx,
        vy: this.shuttle.vy,
        vz: this.shuttle.vz,
      });
    }

    this.syncScoreboardUi();
  }

  private applyStrokePresentation(
    player: BadmintonPlayer3D,
    shotType: BadmintonShotType,
    isSweetSpot: boolean,
    isDiagonal: boolean,
    isServe: boolean
  ): void {
    const isSmash = shotType === 'smash' || shotType === 'jump_smash';
    const isSoft =
      shotType === 'net_drop' ||
      shotType === 'soft_block' ||
      shotType === 'drop' ||
      shotType === 'jump_slice' ||
      shotType === 'serve_short';

    player.swingDuration = isSmash ? 0.27 : isSoft ? 0.21 : 0.24;
    player.swingTimer = player.swingDuration;
    player.swingKind =
      shotType === 'jump_smash'
        ? 'jump_smash'
        : shotType === 'jump_slice'
          ? 'jump_slice'
          : isSmash
            ? 'smash'
            : isSoft
              ? 'light'
              : 'far';
    player.swingSweet = isSweetSpot;

    // Restrained, solid hit feel:
    // Sweet Spot triggers 45ms hitstop + gentle micro-shake + crisp white/pale-gold sparks + snap SFX!
    if (isSweetSpot) {
      this.hitstopTimer = 0.045;
      this.shakeTimer = 0.12;
      this.shakeAmp = shotType === 'jump_smash' ? 4.6 : isSmash ? 3.5 : 2.4;
      this.sfxHit(isSmash ? 'smash' : 'sweet');
      this.spawnImpactSparks(this.shuttle.x, this.shuttle.y, this.shuttle.z, true, isSmash);
    } else if (isSmash) {
      this.shakeTimer = 0.09;
      this.shakeAmp = 2.4;
      this.sfxHit('smash');
      this.spawnImpactSparks(this.shuttle.x, this.shuttle.y, this.shuttle.z, false, true);
    } else {
      this.sfxHit(isSoft ? 'soft' : 'normal');
      this.spawnImpactSparks(this.shuttle.x, this.shuttle.y, this.shuttle.z, false, false);
    }

    // Minimalist tactical shot callout
    const label = getShotDisplayLabel(shotType);
    const dirSuffix = !isServe && isDiagonal ? tx('·斜线', '·Silang') : '';
    if (isSweetSpot) {
      this.spawnPopup(
        this.shuttle.x,
        this.shuttle.y,
        this.shuttle.z + 0.42,
        'SWEET SPOT!',
        `${label}${dirSuffix}`,
        '#fff3ba',
        '#6e4214',
        shotType === 'jump_smash' ? 1.15 : 1.02
      );
    } else if (shotType === 'jump_smash' || shotType === 'jump_slice' || shotType === 'net_drop') {
      this.spawnPopup(
        this.shuttle.x,
        this.shuttle.y,
        this.shuttle.z + 0.35,
        `${label}${dirSuffix}`,
        undefined,
        shotType === 'jump_smash' ? '#ffe09c' : '#eef8ff',
        '#2b1b12',
        0.92
      );
    }
  }

  // =========================================================================
  // FAIR, HUMAN-PACED SOLO AI OPPONENT
  // =========================================================================

  private updateAi(dt: number): void {
    const ai = this.guestPlayer;
    const human = this.hostPlayer;
    this.aiSwingCd = Math.max(0, this.aiSwingCd - dt);

    if (this.phase === 'serving') {
      if (this.serverSlot === 'guest') {
        this.aiServeTimer -= dt;
        if (this.aiServeTimer <= 0) {
          const r = Math.random();
          const btn: BadmintonInputButton = r < 0.42 ? 'light' : r < 0.8 ? 'far' : 'smash';
          const aimY = Math.random() < 0.35 ? (Math.random() < 0.5 ? -0.8 : 0.8) : 0;
          this.executePlayerStroke(ai, btn, aimY, true, false, false);
        }
      } else {
        // Wait smoothly in ready stance
        stepPlayerMovement3D(ai, 0, 0, dt);
      }
      return;
    }

    if (this.phase !== 'rally') {
      stepPlayerMovement3D(ai, 0, 0, dt);
      return;
    }

    const comingToAi =
      this.shuttle.inPlay &&
      this.shuttle.lastHitter === 'host' &&
      (this.shuttle.vx > -0.2 || this.shuttle.x > -0.5);

    if (comingToAi) {
      // Fresh reaction window each time human strikes the shuttle
      if (this.aiTrackedHitSeq !== this.shuttle.hitSeq) {
        this.aiTrackedHitSeq = this.shuttle.hitSeq;
        this.aiReactTimer = 0.13 + Math.random() * 0.08;
        this.aiTargetX = clamp(this.shuttle.predX + 0.28, 0.72, COURT_HALF_LEN + 0.8);
        this.aiTargetY = clamp(this.shuttle.predY, -COURT_HALF_WID - 0.3, COURT_HALF_WID + 0.3);

        // Pick smart varied tactical return
        const humanNearNet = Math.abs(human.x) < 2.8;
        const ballHighMidRear = this.shuttle.predX > 2.2 && this.shuttle.predX < 5.6;
        this.aiWantJump = ballHighMidRear && ai.stamina > 36 && Math.random() < 0.32;

        if (this.aiTargetX < ZONE_FRONT_MAX_X) {
          this.aiChosenBtn = Math.random() < 0.52 ? 'light' : 'far';
        } else if (this.aiWantJump) {
          this.aiChosenBtn = Math.random() < 0.68 ? 'smash' : 'light'; // Jump smash or deceptive jump slice!
        } else if (humanNearNet && Math.random() < 0.62) {
          this.aiChosenBtn = 'far'; // Push human back with clear/drive
        } else {
          const roll = Math.random();
          this.aiChosenBtn =
            roll < 0.34 ? 'light' : roll < 0.72 ? 'far' : ai.stamina > 25 ? 'smash' : 'far';
        }

        // Aim away from human's current Y side about 58% of the time (cross-court tactics!)
        if (Math.random() < 0.58) {
          this.aiChosenAimY = human.y >= 0 ? -0.9 : 0.9;
        } else {
          this.aiChosenAimY = 0;
        }
      }

      if (this.aiReactTimer > 0) {
        this.aiReactTimer -= dt;
        stepPlayerMovement3D(ai, 0, 0, dt);
        return;
      }

      const dx = this.aiTargetX - ai.x;
      const dy = this.aiTargetY - ai.y;
      const dist = Math.hypot(dx, dy);
      const mx = dist > 0.16 ? clamp(dx * 2.4, -1, 1) : 0;
      const my = dist > 0.16 ? clamp(dy * 2.4, -1, 1) : 0;
      stepPlayerMovement3D(ai, mx, my, dt);

      // Jump when shuttle descends into peak jump-smash window
      if (
        this.aiWantJump &&
        ai.z <= 0.02 &&
        ai.stamina >= 18 &&
        this.shuttle.x > 0.4 &&
        Math.hypot(this.shuttle.x - ai.x, this.shuttle.y - ai.y) < 1.35 &&
        this.shuttle.z > 2.25 &&
        this.shuttle.z < 3.6 &&
        this.shuttle.vz < 1.2
      ) {
        ai.vz = PLAYER_JUMP_VZ;
        ai.z = 0.03;
        ai.stamina = Math.max(0, ai.stamina - 10);
        this.aiWantJump = false;
        this.sfxJump();
      }

      // Check strike window (wait slightly if shuttle is still very high unless jumping)
      if (this.aiSwingCd <= 0 && this.shuttle.x > 0.1) {
        const evalHit = evaluatePlayerHitReach(ai, this.shuttle, this.aiChosenBtn);
        const goodMoment =
          evalHit.canHit &&
          (evalHit.isSweetSpot ||
            this.shuttle.z < 1.55 ||
            this.shuttle.vz < -1.8 ||
            ai.z > 0.25);
        if (goodMoment) {
          this.aiSwingCd = 0.26;
          this.executePlayerStroke(
            ai,
            this.aiChosenBtn,
            this.aiChosenAimY,
            false,
            evalHit.isSweetSpot,
            evalHit.isLunge
          );
        }
      }
    } else {
      // Gracefully recover toward balanced center court ready position
      const baseX = 3.35;
      const baseY = clamp(human.y * 0.25, -0.7, 0.7);
      const dx = baseX - ai.x;
      const dy = baseY - ai.y;
      const dist = Math.hypot(dx, dy);
      const mx = dist > 0.22 ? clamp(dx * 1.4, -0.85, 0.85) : 0;
      const my = dist > 0.22 ? clamp(dy * 1.4, -0.85, 0.85) : 0;
      stepPlayerMovement3D(ai, mx, my, dt);
    }
  }

  // =========================================================================
  // MAIN SIMULATION & RENDER LOOP
  // =========================================================================

  private startLoop(): void {
    this.stopLoop();
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (!this.isOpen) return;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.update(rawDt, now);
      this.drawFrame();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private update(dt: number, nowMs: number): void {
    this.elapsedSec += dt;

    // Decay subtle camera shake & elastic net ripple even during hitstop
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.netRipple.amp > 0.004) {
      this.netRipple.phase += dt * 36;
      this.netRipple.amp *= Math.exp(-dt * 4.4);
    } else {
      this.netRipple.amp = 0;
    }

    // Sweet-spot 45ms crisp hitstop freeze!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Update sparks & popups
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      sp.vz -= 6.5 * dt;
      if (sp.age >= sp.maxAge) this.sparks.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      if (this.popups[i].age >= this.popups[i].maxAge) this.popups.splice(i, 1);
    }

    // Pause simulation while tutorial modal is open in solo mode (never freeze live online match!)
    if (this.tutorialOpen && this.soloAiMode) {
      return;
    }

    const local = this.getLocalPlayer3D();
    const remote = this.getRemotePlayer3D();

    // Local player movement during active play
    if (this.phase === 'rally' || this.phase === 'serving') {
      const { mx, my } = this.getCurrentMoveVector();
      // Server stays gently in service box while waiting to serve
      if (this.phase === 'serving' && this.serverSlot === local.slot) {
        stepPlayerMovement3D(local, mx * 0.35, my * 0.55, dt);
        this.shuttle.x = local.x + local.facing * 0.45;
        this.shuttle.y = local.y;
        this.shuttle.z = 1.15 + Math.sin(this.elapsedSec * 5) * 0.04;
      } else {
        stepPlayerMovement3D(local, mx, my, dt);
      }

      // Check buffered swing auto-connect!
      if (this.bufferedSwing && this.phase === 'rally') {
        if (nowMs > this.bufferedSwing.expireAt) {
          this.bufferedSwing = null;
        } else {
          const evalHit = evaluatePlayerHitReach(local, this.shuttle, this.bufferedSwing.btn);
          if (evalHit.canHit) {
            const btn = this.bufferedSwing.btn;
            this.bufferedSwing = null;
            this.executePlayerStroke(
              local,
              btn,
              my,
              false,
              evalHit.isSweetSpot,
              evalHit.isLunge
            );
          }
        }
      }
    } else {
      // Gentle idle animation in lobby / countdown / point_pause
      stepPlayerMovement3D(local, 0, 0, dt);
    }

    // Opponent update: Solo AI vs Online Remote Interpolation
    if (this.soloAiMode) {
      this.updateAi(dt);
      if (this.phase === 'serving' && this.serverSlot === 'guest') {
        this.shuttle.x = this.guestPlayer.x - 0.45;
        this.shuttle.y = this.guestPlayer.y;
        this.shuttle.z = 1.15 + Math.sin(this.elapsedSec * 5) * 0.04;
      }
    } else {
      this.stepRemotePlayerInterp(remote, dt);
      if (this.phase === 'serving' && this.serverSlot === remote.slot) {
        this.shuttle.x = remote.x + remote.facing * 0.45;
        this.shuttle.y = remote.y;
        this.shuttle.z = 1.15 + Math.sin(this.elapsedSec * 5) * 0.04;
      }
    }

    // Live contextual button sub-labels (changes as local player moves front/mid/rear or jumps!)
    this.updateDynamicActionLabels(local);

    // Step 3D Quadratic-Drag Shuttlecock Physics
    if (this.phase === 'rally' && this.shuttle.inPlay) {
      const stepRes = stepShuttlePhysics3D(this.shuttle, dt);

      // Push slender streamline trail point
      this.shuttle.trail.push({
        x: this.shuttle.x,
        y: this.shuttle.y,
        z: this.shuttle.z,
        age: 0,
        sweet: this.shuttle.lastSweet,
        smash:
          this.shuttle.lastShot === 'smash' || this.shuttle.lastShot === 'jump_smash',
      });
      if (this.shuttle.trail.length > 18) this.shuttle.trail.shift();

      // Elastic net ripple on tape graze or net block
      if (stepRes.netCollision !== 'none') {
        this.netRipple = {
          amp: stepRes.netCollision === 'net_block' ? 1.0 : 0.72,
          phase: 0,
          impactY: stepRes.netImpactY,
          impactDir: stepRes.netImpactDir,
        };
        this.sfxNetClip();
        this.spawnImpactSparks(0, stepRes.netImpactY, 1.54, false, false);
        if (stepRes.netCollision === 'tape_over') {
          this.spawnPopup(0, stepRes.netImpactY, 1.85, tx('擦网滚过!', 'Kena Net!'), undefined, '#fff3c4', '#4a2e14', 0.92);
        }
        // Refresh predicted landing after net deflection
        const pred = predictShuttleLanding3D(this.shuttle);
        this.shuttle.predX = pred.x;
        this.shuttle.predY = pred.y;
        this.shuttle.predInBounds = pred.inBounds;
        this.shuttle.predTimeLeft = pred.timeLeft;
      }

      // Ground impact -> determine in/out/net fault!
      if (stepRes.hitGround) {
        this.handleShuttleGroundImpact(stepRes.groundX, stepRes.groundY);
      }
    }

    // Age shuttle trail smoothly
    for (let i = this.shuttle.trail.length - 1; i >= 0; i--) {
      this.shuttle.trail[i].age += dt;
      if (this.shuttle.trail[i].age > 0.28) {
        this.shuttle.trail.splice(i, 1);
      }
    }

    // Online ground-fault grace window countdown (Host authoritative)
    if (this.pendingGroundFault) {
      this.pendingGroundFault.timer -= dt;
      if (this.pendingGroundFault.timer <= 0) {
        const pf = this.pendingGroundFault;
        this.pendingGroundFault = null;
        if (this.phase === 'rally') {
          this.awardPoint(pf.winnerSlot, pf.reason, pf.landX, pf.landY, true);
        }
      }
    }

    // Broadcast high-frequency local player state over QoS 0 (P2P / villia-relay / MQTT)
    if (this.isOnlineMatch() && this.isActiveMatch()) {
      this.stateSendAccum += dt;
      if (this.stateSendAccum >= 0.04) {
        this.stateSendAccum = 0;
        this.localSeq += 1;
        this.hooks.sendBadmintonState?.({
          gameId: this.gameId,
          slot: local.slot,
          rallyId: this.rallyId,
          x: Number(local.x.toFixed(3)),
          y: Number(local.y.toFixed(3)),
          z: Number(local.z.toFixed(3)),
          vx: Number(local.vx.toFixed(2)),
          vy: Number(local.vy.toFixed(2)),
          vz: Number(local.vz.toFixed(2)),
          stamina: Math.round(local.stamina),
          racketSkin: local.racketSkin,
          swingKind: local.swingKind,
          swingTimer: Number(local.swingTimer.toFixed(3)),
          lungeTimer: Number(local.lungeTimer.toFixed(3)),
          seq: this.localSeq,
        });
      }
    }
  }

  private handleShuttleGroundImpact(gx: number, gy: number): void {
    const hitter: PartySlot = this.shuttle.lastHitter ?? this.serverSlot;
    const opp: PartySlot = hitter === 'host' ? 'guest' : 'host';

    // Did it land on the hitter's own side (e.g. caught in net)?
    const landedOnHitterSide = hitter === 'host' ? gx <= 0 : gx >= 0;
    let winnerSlot: PartySlot;
    let reason: 'in' | 'out' | 'net';

    if (landedOnHitterSide) {
      winnerSlot = opp;
      reason = 'net';
    } else if (isPointInSinglesCourt(gx, gy)) {
      winnerSlot = hitter;
      reason = 'in';
    } else {
      winnerSlot = opp;
      reason = 'out';
    }

    if (this.soloAiMode) {
      this.awardPoint(winnerSlot, reason, gx, gy, false);
      return;
    }

    // Online mode: Host is authoritative; allow 180ms latency rescue grace if shuttle landed on Guest's court
    if (this.getMySlot() === 'host') {
      const landedOnGuestSide = gx > 0;
      if (landedOnGuestSide && !this.pendingGroundFault) {
        this.shuttle.inPlay = false;
        this.pendingGroundFault = {
          timer: 0.18,
          winnerSlot,
          reason,
          landX: gx,
          landY: gy,
        };
      } else {
        this.awardPoint(winnerSlot, reason, gx, gy, true);
      }
    } else {
      // Guest stops local shuttle bounce and awaits Host's authoritative 'point' packet
      this.shuttle.inPlay = false;
    }
  }

  private stepRemotePlayerInterp(p: BadmintonPlayer3D, dt: number): void {
    const prevX = p.x;
    const prevY = p.y;
    const blend = Math.min(1, dt * 16);
    p.x += (p.targetX - p.x) * blend;
    p.y += (p.targetY - p.y) * blend;
    p.z += (p.targetZ - p.z) * Math.min(1, dt * 18);

    const moved = Math.hypot(p.x - prevX, p.y - prevY) / Math.max(0.001, dt);
    if (p.z <= 0.04 && moved > 0.35) {
      p.walkCycle += dt * (4.8 + moved * 1.1);
    } else if (p.z <= 0.04) {
      p.walkCycle = 0;
    }

    if (p.swingTimer > 0) {
      p.swingTimer = Math.max(0, p.swingTimer - dt);
      if (p.swingTimer === 0) {
        p.swingKind = null;
        p.swingSweet = false;
      }
    }
    if (p.lungeTimer > 0) {
      p.lungeTimer = Math.max(0, p.lungeTimer - dt);
    }
  }

  private updateDynamicActionLabels(local: BadmintonPlayer3D): void {
    const isServe = this.phase === 'serving' && this.serverSlot === local.slot;
    if (isServe) {
      this.btnLightSub.textContent = tx('短发', 'Pendek');
      this.btnFarSub.textContent = tx('高远发', 'Tinggi');
      this.btnSmashSub.textContent = tx('偷后场', 'Flick');
      return;
    }

    const airborne = local.z > 0.16;
    if (airborne) {
      this.btnLightSub.textContent = tx('假劈吊', 'Slice');
      this.btnFarSub.textContent = tx('平高球', 'Attack');
      this.btnSmashSub.textContent = tx('跳杀!', 'Jump!');
      return;
    }

    const d = Math.abs(local.x);
    if (d < ZONE_FRONT_MAX_X) {
      this.btnLightSub.textContent = tx('搓放网', 'Net');
      this.btnFarSub.textContent = tx('挑后场', 'Lob');
      this.btnSmashSub.textContent = tx('扑杀', 'Kill');
    } else if (d <= ZONE_MID_MAX_X) {
      this.btnLightSub.textContent = tx('软挡', 'Blok');
      this.btnFarSub.textContent = tx('平抽', 'Drive');
      this.btnSmashSub.textContent = tx('点杀', 'Smash');
    } else {
      this.btnLightSub.textContent = tx('吊球', 'Drop');
      this.btnFarSub.textContent = tx('高远', 'Clear');
      this.btnSmashSub.textContent = tx('重杀', 'Smash');
    }
  }

  private drawFrame(): void {
    const shakeScale = this.shakeTimer > 0 ? (this.shakeTimer / 0.12) * this.shakeAmp : 0;
    const shakeX = shakeScale > 0 ? (Math.random() * 2 - 1) * shakeScale : 0;
    const shakeY = shakeScale > 0 ? (Math.random() * 2 - 1) * shakeScale : 0;

    this.renderer.render(this.ctx, {
      court: this.court,
      timeSec: this.elapsedSec,
      host: this.hostPlayer,
      guest: this.guestPlayer,
      shuttle: this.shuttle,
      netRipple: this.netRipple,
      sparks: this.sparks,
      popups: this.popups,
      shakeX,
      shakeY,
      localSlot: this.getMySlot(),
      showServePrompt: this.phase === 'serving',
      servePromptSlot: this.serverSlot,
      getPreviewSpriteCanvas: this.hooks.getPreviewSpriteCanvas,
    });
  }

  // =========================================================================
  // ONLINE PACKET HANDLERS (RELIABLE PARTY_GAME + FAST BADMINTON_STATE)
  // =========================================================================

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'badminton' }>): void {
    switch (msg.k) {
      case 'court': {
        if (!isValidBadmintonCourt(msg.court)) return;
        this.court = msg.court;
        this.syncCourtChipsUi();
        if (this.isOpen && (this.phase === 'lobby' || this.phase === 'match_over')) {
          this.renderLobbyCard();
        }
        break;
      }
      case 'rule': {
        if (!isValidScoreLimit(msg.scoreLimit)) return;
        this.scoreLimit = msg.scoreLimit;
        this.syncScoreboardUi();
        if (this.isOpen && (this.phase === 'lobby' || this.phase === 'match_over')) {
          this.renderLobbyCard();
        }
        break;
      }
      case 'skin': {
        if (!isValidBadmintonRacket(msg.racketSkin)) return;
        if (msg.slot === this.getMySlot()) return;
        this.remoteRacketSkin = msg.racketSkin;
        const opp = msg.slot === 'host' ? this.hostPlayer : this.guestPlayer;
        if (opp) opp.racketSkin = msg.racketSkin;
        this.syncScoreboardUi();
        break;
      }
      case 'ready': {
        if (!this.isOpen) {
          this.hooks.onToast(
            tx(
              `🏸 ${msg.senderName} 在羽毛球场等你准备开球！`,
              `🏸 ${msg.senderName} menunggumu di lapangan bulutangkis!`
            )
          );
          return;
        }
        if (msg.slot === this.getMySlot()) return;
        this.soloAiMode = false;
        if (isValidBadmintonCourt(msg.court)) {
          this.court = msg.court;
          this.syncCourtChipsUi();
        }
        if (isValidScoreLimit(msg.scoreLimit)) {
          this.scoreLimit = msg.scoreLimit;
        }
        if (isValidBadmintonRacket(msg.racketSkin)) {
          this.remoteRacketSkin = msg.racketSkin;
        }
        this.initPlayers();
        this.syncScoreboardUi();

        this.readyState[msg.slot] = Boolean(msg.ready);
        if (!msg.ready) {
          this.clearReadyCountdown();
        } else {
          this.sfxPop(680);
          if (!this.readyState[this.getMySlot()]) {
            this.hooks.onToast(
              tx(
                `✅ ${msg.senderName} 已确认准备，点击准备即可同步倒计时开球！`,
                `✅ ${msg.senderName} sudah siap! Ketuk siap untuk mulai!`
              )
            );
          }
          if (this.readyState.host && this.readyState.guest) {
            this.maybeStartDualReadyCountdown();
          }
        }
        if (this.phase === 'lobby' || this.phase === 'match_over') {
          this.renderLobbyCard();
        }
        break;
      }
      case 'start': {
        if (!this.isOpen) {
          this.open();
        }
        this.startMatch(false, {
          gameId: msg.gameId,
          court: isValidBadmintonCourt(msg.court) ? msg.court : 'courtyard',
          scoreLimit: isValidScoreLimit(msg.scoreLimit) ? msg.scoreLimit : 7,
          firstServer: msg.firstServer,
          hostSkin: msg.hostSkin,
          guestSkin: msg.guestSkin,
        });
        break;
      }
      case 'stroke': {
        if (!this.isOpen || this.soloAiMode) return;
        if (msg.gameId !== this.gameId) return;
        if (msg.hitterSlot === this.getMySlot()) return;
        if (msg.rallyId < this.rallyId) return;
        if (msg.rallyId === this.rallyId && msg.hitSeq <= this.shuttle.hitSeq) return;

        // Cancel any tentative remote ground fault if partner rescued within grace window!
        this.pendingGroundFault = null;

        this.rallyId = msg.rallyId;
        this.shuttle.x = msg.sx;
        this.shuttle.y = msg.sy;
        this.shuttle.z = msg.sz;
        this.shuttle.vx = msg.vx;
        this.shuttle.vy = msg.vy;
        this.shuttle.vz = msg.vz;
        this.shuttle.inPlay = true;
        this.shuttle.waitingServe = false;
        this.shuttle.lastHitter = msg.hitterSlot;
        this.shuttle.lastShot = msg.shotType;
        this.shuttle.lastSweet = msg.sweetSpot;
        this.shuttle.hitSeq = msg.hitSeq;
        this.shuttle.netTouchedThisFlight = false;
        this.phase = 'rally';
        this.rallyStrokes = msg.isServe ? 1 : this.rallyStrokes + 1;

        const pred = predictShuttleLanding3D(this.shuttle);
        this.shuttle.predX = pred.x;
        this.shuttle.predY = pred.y;
        this.shuttle.predInBounds = pred.inBounds;
        this.shuttle.predTimeLeft = pred.timeLeft;

        const hitterP = msg.hitterSlot === 'host' ? this.hostPlayer : this.guestPlayer;
        this.applyStrokePresentation(
          hitterP,
          msg.shotType,
          msg.sweetSpot,
          msg.isDiagonal,
          msg.isServe
        );
        this.syncScoreboardUi();
        break;
      }
      case 'point': {
        if (!this.isOpen || this.soloAiMode) return;
        if (msg.gameId !== this.gameId) return;
        if (this.getMySlot() === 'host') return;
        if (msg.rallyId < this.rallyId) return;

        this.rallyId = msg.rallyId;
        this.scores = { host: msg.scoreHost, guest: msg.scoreGuest };
        // Subtract 1 before calling awardPoint so scores match exact host truth
        this.scores[msg.winnerSlot] = Math.max(0, this.scores[msg.winnerSlot] - 1);
        this.phase = 'rally';
        this.awardPoint(msg.winnerSlot, msg.reason, msg.landX, msg.landY, false);
        this.scores = { host: msg.scoreHost, guest: msg.scoreGuest };
        this.syncScoreboardUi();
        break;
      }
      case 'sync_req': {
        if (!this.isOpen || !this.isOnlineAvailable()) return;
        const mySlot = this.getMySlot();
        this.hooks.sendPacket({
          game: 'badminton',
          k: 'skin',
          gameId: this.gameId || null,
          slot: mySlot,
          racketSkin: this.localRacketSkin,
        });
        if (this.phase === 'lobby' || this.phase === 'match_over') {
          if (this.readyState[mySlot]) {
            this.sendReadyState(true);
          } else if (mySlot === 'host') {
            this.hooks.sendPacket({
              game: 'badminton',
              k: 'court',
              gameId: this.gameId || null,
              court: this.court,
            });
            this.hooks.sendPacket({
              game: 'badminton',
              k: 'rule',
              gameId: this.gameId || null,
              scoreLimit: this.scoreLimit,
            });
          }
          break;
        }
        if (this.isOnlineMatch() && this.gameId && mySlot === 'host') {
          this.hooks.sendPacket({
            game: 'badminton',
            k: 'sync',
            gameId: this.gameId,
            court: this.court,
            scoreLimit: this.scoreLimit,
            scoreHost: this.scores.host,
            scoreGuest: this.scores.guest,
            serverSlot: this.serverSlot,
            rallyId: this.rallyId,
          });
        }
        break;
      }
      case 'sync': {
        if (!this.isOpen || msg.gameId !== this.gameId) return;
        this.court = isValidBadmintonCourt(msg.court) ? msg.court : this.court;
        this.scoreLimit = isValidScoreLimit(msg.scoreLimit) ? msg.scoreLimit : this.scoreLimit;
        this.scores = { host: msg.scoreHost, guest: msg.scoreGuest };
        this.serverSlot = msg.serverSlot;
        this.rallyId = msg.rallyId;
        this.syncCourtChipsUi();
        this.syncScoreboardUi();
        break;
      }
      case 'exit': {
        if (!this.isOpen) return;
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        this.resetReadyState();
        if (this.phase === 'lobby' || this.phase === 'match_over') {
          this.soloAiMode = true;
          this.updateNetworkBadge();
          this.hooks.onToast(
            tx(`🏡 ${msg.byName} 离开了羽毛球场`, `🏡 ${msg.byName} meninggalkan lapangan`)
          );
          this.renderLobbyCard();
        } else if (this.isOnlineMatch()) {
          this.soloAiMode = true;
          this.updateNetworkBadge();
          this.hooks.onToast(
            tx(
              `🏡 ${msg.byName} 退出了羽毛球对战，已切换为单人 AI 陪练`,
              `🏡 ${msg.byName} keluar, beralih ke AI Solo`
            )
          );
        }
        break;
      }
    }
  }

  public handleRemoteState(pkt: BadmintonStatePacket): void {
    if (!this.isOpen || this.soloAiMode) return;
    if (pkt.gameId !== this.gameId) return;
    if (pkt.slot === this.getMySlot()) return;

    const remote = pkt.slot === 'host' ? this.hostPlayer : this.guestPlayer;
    if (pkt.seq < remote.lastRemoteSeq && remote.lastRemoteSeq - pkt.seq < 200) return;
    remote.lastRemoteSeq = pkt.seq;

    remote.targetX = pkt.x;
    remote.targetY = pkt.y;
    remote.targetZ = pkt.z;
    remote.vx = pkt.vx;
    remote.vy = pkt.vy;
    remote.vz = pkt.vz;
    remote.stamina = clamp(pkt.stamina, 0, PLAYER_STAMINA_MAX);
    if (isValidBadmintonRacket(pkt.racketSkin) && remote.racketSkin !== pkt.racketSkin) {
      remote.racketSkin = pkt.racketSkin;
      this.remoteRacketSkin = pkt.racketSkin;
      this.syncScoreboardUi();
    }
    if (pkt.swingTimer > 0.01 && remote.swingTimer <= 0.02) {
      remote.swingKind = pkt.swingKind;
      remote.swingTimer = pkt.swingTimer;
      remote.swingDuration = Math.max(0.2, pkt.swingTimer);
    }
    if (pkt.lungeTimer > remote.lungeTimer) {
      remote.lungeTimer = pkt.lungeTimer;
    }
  }

  // =========================================================================
  // VISUAL PARTICLES & BANNERS
  // =========================================================================

  private spawnImpactSparks(
    x: number,
    y: number,
    z: number,
    sweet: boolean,
    smash: boolean
  ): void {
    const count = sweet ? 10 : smash ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = (sweet ? 2.8 : 1.7) + Math.random() * 1.4;
      this.sparks.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.7,
        vz: 1.2 + Math.random() * 1.8,
        age: 0,
        maxAge: sweet ? 0.28 : 0.18,
        size: sweet ? 4.5 : 3.2,
        color: sweet ? (i % 2 === 0 ? '#ffffff' : '#ffe896') : '#faf6ec',
      });
    }
  }

  private spawnPopup(
    x: number,
    y: number,
    z: number,
    text: string,
    subText: string | undefined,
    color: string,
    stroke: string,
    scale = 1
  ): void {
    this.popups.push({
      x,
      y,
      z,
      text,
      subText,
      color,
      stroke,
      age: 0,
      maxAge: 0.92,
      scale,
    });
  }

  private showBanner(text: string, durationMs: number): void {
    this.centerBannerEl.textContent = text;
    this.centerBannerEl.classList.remove('hidden');
    this.scheduleTimer(() => {
      if (this.centerBannerEl.textContent === text) {
        this.centerBannerEl.classList.add('hidden');
      }
    }, durationMs);
  }

  // =========================================================================
  // UI EVENTS, VIRTUAL JOYSTICK & KEYBOARD CONTROLS
  // =========================================================================

  private bindUiEvents(): void {
    this.exitBtn.addEventListener('click', () => {
      this.sfxPop(440);
      this.close();
    });

    this.soundBtn.addEventListener('click', () => {
      this.soundMuted = !this.soundMuted;
      saveBadmintonMutedPref(this.soundMuted);
      this.syncSoundUi();
      if (!this.soundMuted) this.hooks.onPlayPop(620);
    });

    this.helpBtn.addEventListener('click', () => {
      this.sfxPop(560);
      if (this.tutorialOpen) this.closeTutorial();
      else this.openTutorial();
    });

    this.hudToggleBtn.addEventListener('click', () => this.toggleHudHidden());
    this.hudRestoreBtn.addEventListener('click', () => this.toggleHudHidden());

    this.rotateBtn.addEventListener('click', () => {
      this.cssRotated = !this.cssRotated;
      this.sfxPop(this.cssRotated ? 640 : 480);
      this.updateViewportLayout();
    });

    this.courtChipsEl.querySelectorAll<HTMLButtonElement>('[data-court]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.court as BadmintonCourtId;
        if (!isValidBadmintonCourt(next) || next === this.court) return;
        this.setCourt(next, true);
        if (this.phase === 'lobby' || this.phase === 'match_over') {
          this.renderLobbyCard();
        }
      });
    });

    this.skinStripEl.querySelectorAll<HTMLButtonElement>('[data-racket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.racket as BadmintonRacketSkinId;
        if (!isValidBadmintonRacket(next) || next === this.localRacketSkin) return;
        this.setLocalRacketSkin(next, true);
        if (this.phase === 'lobby' || this.phase === 'match_over') {
          this.renderLobbyCard();
        }
      });
    });

    // Prevent browser context menu & text selection on mobile touch controls
    this.overlay.addEventListener('contextmenu', (e) => e.preventDefault());
    this.overlay.addEventListener('selectstart', (e) => e.preventDefault());

    // === Smooth 360° Virtual Joystick (supports CSS rotated landscape!) ===
    const updateJoystickFromPointer = (e: PointerEvent) => {
      const rect = this.joyZoneEl.getBoundingClientRect();
      const maxR = Math.max(24, Math.min(rect.width, rect.height) * 0.36);
      let dx: number;
      let dy: number;
      if (this.cssRotated) {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        // Rotated +90deg clockwise: local +X = screen +Y, local +Y = screen -X
        dx = e.clientY - cy;
        dy = -(e.clientX - cx);
      } else {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        dx = e.clientX - cx;
        dy = e.clientY - cy;
      }
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, maxR);
      const nx = dist > 1 ? (dx / dist) * (clampedDist / maxR) : 0;
      const ny = dist > 1 ? (dy / dist) * (clampedDist / maxR) : 0;
      this.joyX = Math.abs(nx) < 0.08 ? 0 : nx;
      this.joyY = Math.abs(ny) < 0.08 ? 0 : ny;
      this.joyKnobEl.style.transform = `translate(${Math.round(nx * maxR)}px, ${Math.round(ny * maxR)}px)`;
    };

    this.joyZoneEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.joyPointerId = e.pointerId;
      try {
        this.joyZoneEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.joyZoneEl.classList.add('active');
      updateJoystickFromPointer(e);
    });
    this.joyZoneEl.addEventListener('pointermove', (e) => {
      if (this.joyPointerId !== e.pointerId) return;
      e.preventDefault();
      updateJoystickFromPointer(e);
    });
    const endJoy = (e: PointerEvent) => {
      if (this.joyPointerId !== e.pointerId) return;
      this.joyPointerId = null;
      this.joyX = 0;
      this.joyY = 0;
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
      this.joyZoneEl.classList.remove('active');
    };
    this.joyZoneEl.addEventListener('pointerup', endJoy);
    this.joyZoneEl.addEventListener('pointercancel', endJoy);

    // === 3 Primary Smart Action Buttons + Small Jump Button ===
    const wireBtn = (el: HTMLButtonElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        fn();
      });
      const rel = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', rel);
      el.addEventListener('pointercancel', rel);
      el.addEventListener('pointerleave', rel);
    };

    wireBtn(this.btnLight, () => this.triggerActionButton('light'));
    wireBtn(this.btnFar, () => this.triggerActionButton('far'));
    wireBtn(this.btnSmash, () => this.triggerActionButton('smash'));
    wireBtn(this.btnJump, () => this.triggerJump());
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.tutorialOpen) this.closeTutorial();
      else this.close();
      return;
    }

    const code = e.code;
    if (code === 'KeyH' && !e.repeat) {
      e.preventDefault();
      this.toggleHudHidden();
      return;
    }

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'KeyJ' ||
      code === 'KeyK' ||
      code === 'KeyL' ||
      code === 'KeyZ' ||
      code === 'KeyX' ||
      code === 'KeyC'
    ) {
      e.preventDefault();
    }

    this.keysHeld.add(code);
    if (e.repeat) return;

    if (code === 'KeyJ' || code === 'KeyZ') {
      this.btnLight.classList.add('pressed');
      this.triggerActionButton('light');
    } else if (code === 'KeyK' || code === 'KeyX') {
      this.btnFar.classList.add('pressed');
      this.triggerActionButton('far');
    } else if (code === 'KeyL' || code === 'KeyC') {
      this.btnSmash.classList.add('pressed');
      this.triggerActionButton('smash');
    } else if (code === 'Space' || code === 'KeyU') {
      this.btnJump.classList.add('pressed');
      this.triggerJump();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    this.keysHeld.delete(code);
    if (code === 'KeyJ' || code === 'KeyZ') this.btnLight.classList.remove('pressed');
    if (code === 'KeyK' || code === 'KeyX') this.btnFar.classList.remove('pressed');
    if (code === 'KeyL' || code === 'KeyC') this.btnSmash.classList.remove('pressed');
    if (code === 'Space' || code === 'KeyU') this.btnJump.classList.remove('pressed');
  }

  private clearHeldInputs(): void {
    this.keysHeld.clear();
    this.joyPointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    this.joyZoneEl.classList.remove('active');
    this.bufferedSwing = null;
    this.btnLight.classList.remove('pressed');
    this.btnFar.classList.remove('pressed');
    this.btnSmash.classList.remove('pressed');
    this.btnJump.classList.remove('pressed');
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

    this.rotateBtn.classList.toggle('hidden', !isPortrait && !this.cssRotated);
    this.rotateBtn.textContent = this.cssRotated
      ? `📱 ${tx('竖屏', 'Potret')}`
      : `🔄 ${tx('横屏', 'Lanskap')}`;
  }

  private scheduleTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      const idx = this.pendingTimers.indexOf(id);
      if (idx >= 0) this.pendingTimers.splice(idx, 1);
      fn();
    }, ms);
    this.pendingTimers.push(id);
  }

  private clearTimers(): void {
    for (const id of this.pendingTimers) {
      window.clearTimeout(id);
    }
    this.pendingTimers = [];
  }
}
