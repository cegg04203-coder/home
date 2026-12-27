import { drawPixelHat, resolveOutfitParts } from '../../engine/costumeBaker';
import { tx } from '../../i18n';
import type { CharacterId, CostumeId, Dir8, OutfitParts } from '../../types';
import { LanternAudioEngine } from './lanternAudio';
import {
  ACT1_PANTUN,
  ACT1_SOLUTION,
  ACT1_XUAN_PAPER,
  ACT2_SOLUTION,
  ALTAR_SLOTS,
  ARCHIVE_RETROSPECTIVE,
  BOOKSHELF_CHAR_OPTIONS,
  CHARACTER_CARDS,
  DIARY_FRAGMENT,
  ICON_DIAL_OPTIONS,
  LANTERN_ASSETS,
  LANTERN_KEEPSAKES,
  PUPPET_DEFS,
  escapeLanternHtml,
  formatCompletionDate,
  type LanternAct,
  type LanternDirectionId,
  type LanternIconDialId,
  type LanternKeepsakeId,
  type LanternPuppetId,
  type LanternRole,
} from './lanternData';
import type { LanternWalkStatePacket, PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type WalkRoomId = 'cn' | 'id' | 'morning';

type ActivePanel =
  | null
  | 'clock'
  | 'xuan'
  | 'abacus'
  | 'pantun'
  | 'coffee'
  | 'teak'
  | 'wayang'
  | 'curtain'
  | 'bookshelf'
  | 'diary'
  | 'altar';

type ArchiveLang = 'zh' | 'id' | 'bi';

interface ObstacleRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface WalkInteractable {
  id: string;
  panel: ActivePanel | 'archive';
  visualX: number;
  visualY: number;
  triggerX: number;
  triggerY: number;
  radius: number;
  icon: string;
  label: string;
  done?: boolean;
  glow?: boolean;
}

interface WalkerActor {
  x: number;
  y: number;
  dir: Dir8;
  moving: boolean;
  walkPhase: number;
  room: WalkRoomId;
}

interface RemoteWalkerTarget {
  hasData: boolean;
  x: number;
  y: number;
  dir: Dir8;
  moving: boolean;
  walkPhase: number;
  room: WalkRoomId;
  act: LanternAct;
  lastAt: number;
}

interface RainParticle {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface MoteParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

interface ReunionHeart {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface AvatarRenderProfile {
  character: CharacterId;
  costume: CostumeId;
  parts?: OutfitParts;
  label: string;
  accent: string;
}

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

const ROOM_OBSTACLES: Record<WalkRoomId, ObstacleRect[]> = {
  cn: [
    // Carved wooden armchair left of table
    { x1: 0.33, y1: 0.74, x2: 0.43, y2: 0.89 },
    // Center Eight-Immortal table footprint
    { x1: 0.43, y1: 0.73, x2: 0.74, y2: 0.895 },
  ],
  id: [
    // Rattan armchair left
    { x1: 0.085, y1: 0.71, x2: 0.255, y2: 0.87 },
    // Carved coffee table footprint
    { x1: 0.29, y1: 0.755, x2: 0.49, y2: 0.895 },
    // Carved Wayang chest footprint
    { x1: 0.67, y1: 0.80, x2: 0.84, y2: 0.925 },
  ],
  morning: [
    // Foreground wooden tea table with two cups and lit lantern
    { x1: 0.505, y1: 0.805, x2: 0.98, y2: 0.99 },
  ],
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function vectorToDir8(vx: number, vy: number, fallback: Dir8): Dir8 {
  if (Math.hypot(vx, vy) < 0.08) return fallback;
  const angle = Math.atan2(vy, vx); // -PI..PI, 0 = E, PI/2 = S
  const oct = Math.round(angle / (Math.PI / 4));
  switch (oct) {
    case 0:
      return 'E';
    case 1:
      return 'SE';
    case 2:
      return 'S';
    case 3:
      return 'SW';
    case 4:
    case -4:
      return 'W';
    case -3:
      return 'NW';
    case -2:
      return 'N';
    case -1:
      return 'NE';
    default:
      return fallback;
  }
}

function getRoomFloorMinY(room: WalkRoomId, x: number): number {
  if (room === 'cn') {
    if (x < 0.5) {
      const t = clamp((x - 0.09) / 0.41, 0, 1);
      return 0.9 - t * 0.165;
    }
    const t = clamp((x - 0.5) / 0.44, 0, 1);
    return 0.735 + t * 0.055;
  }
  if (room === 'id') {
    if (x < 0.55) {
      const t = clamp((x - 0.07) / 0.48, 0, 1);
      return 0.68 + t * 0.015;
    }
    const t = clamp((x - 0.55) / 0.39, 0, 1);
    return 0.695 + t * 0.135;
  }
  // Morning courtyard terracotta tiles
  if (x < 0.55) return 0.65;
  const t = clamp((x - 0.55) / 0.37, 0, 1);
  return 0.65 + t * 0.06;
}

function getRoomBoundsX(room: WalkRoomId): [number, number] {
  if (room === 'cn') return [0.095, 0.935];
  if (room === 'id') return [0.075, 0.93];
  return [0.14, 0.91];
}

function isPointBlocked(room: WalkRoomId, x: number, y: number): boolean {
  const [minX, maxX] = getRoomBoundsX(room);
  if (x < minX || x > maxX || y > 0.962 || y < getRoomFloorMinY(room, x)) {
    return true;
  }
  const padX = 0.018;
  const padY = 0.015;
  for (const r of ROOM_OBSTACLES[room]) {
    if (x >= r.x1 - padX && x <= r.x2 + padX && y >= r.y1 - padY && y <= r.y2 + padY) {
      return true;
    }
  }
  return false;
}

/**
 * 《雨夜守灯·漫步版 · Penjaga Lentera · Eksplorasi》
 * Independent walkable pixel-character exploration edition for side-by-side comparison
 * with the static point-and-click LanternMansionGame.
 */
export class LanternWalkMansionGame {
  private hooks: PartyGameHooks;
  private audio = new LanternAudioEngine();

  private overlay: HTMLDivElement;
  private stageEl: HTMLDivElement;
  private sceneCanvas: HTMLCanvasElement;
  private sceneCtx: CanvasRenderingContext2D;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private uiLayer: HTMLDivElement;
  private modalLayer: HTMLDivElement;

  // Dynamic HUD refs updated smoothly without rebuilding DOM every frame
  private bubbleBtn: HTMLButtonElement | null = null;
  private actionBtn: HTMLButtonElement | null = null;
  private lastNearestId: string | null = null;

  // Preloaded scene images
  private bgImages: Record<WalkRoomId, HTMLImageElement | null> = {
    cn: null,
    id: null,
    morning: null,
  };
  private bgLoaded: Record<WalkRoomId, boolean> = {
    cn: false,
    id: false,
    morning: false,
  };

  private isOpen = false;
  private phase: 'lobby' | 'playing' = 'lobby';
  private startedOnline = false;
  private gameId = '';

  // Role & perspective
  private myRole: LanternRole = 'cn';
  private viewRole: LanternRole = 'cn';
  private claimedRoles: Partial<Record<PartySlot, LanternRole>> = {};

  // Act & puzzle state (synchronized)
  private act: LanternAct = 1;
  private abacus: [number, number, number] = [0, 0, 0];
  private abacusSolved = false;
  private dialHour = 12;
  private dialMinute = 0;
  private dialIcon: LanternIconDialId = 'tea';
  private dialSolved = false;

  private puppets: Array<LanternPuppetId | null> = [null, null, null];
  private puppetsAligned = false;
  private selectedPuppetToPlace: LanternPuppetId | null = null;
  private lampClose = true;
  private bookshelfChars: [string, string, string] = ['南', '思', '暗'];
  private bookshelfSolved = false;

  private altarSlots: Partial<Record<LanternDirectionId, LanternKeepsakeId | null>> = {};
  private selectedKeepsake: LanternKeepsakeId | null = null;
  private wrongAltarDirs: string[] = [];
  private completedAt: number | null = null;

  // Walkable actors (both cn & id positions kept for solo dual-perspective & online sync)
  private actors: Record<LanternRole, WalkerActor> = {
    cn: { x: 0.24, y: 0.88, dir: 'E', moving: false, walkPhase: 0, room: 'cn' },
    id: { x: 0.57, y: 0.85, dir: 'W', moving: false, walkPhase: 0, room: 'id' },
  };
  private remoteTarget: RemoteWalkerTarget = {
    hasData: false,
    x: 0.57,
    y: 0.85,
    dir: 'W',
    moving: false,
    walkPhase: 0,
    room: 'id',
    act: 1,
    lastAt: 0,
  };
  private stateSeq = 0;
  private lastNetSendMs = 0;
  private wasMovingLastSend = false;

  // Input state (PC keyboard + Mobile virtual joystick)
  private keys = new Set<string>();
  private joyVec = { x: 0, y: 0 };
  private joyPointerId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private joyKnobEl: HTMLDivElement | null = null;
  private nearestInteractable: WalkInteractable | null = null;

  // Camera & viewport layout cache
  private canvasW = 1280;
  private canvasH = 720;
  private camOffsetX = 0;
  private camInitialized = false;
  private lastWorldW = 1280;
  private lastWorldH = 720;
  private lastOffsetY = 0;

  // UI overlays & effects
  private activePanel: ActivePanel = null;
  private showHint = false;
  private showGlossary = false;
  private silenceCaption: string | null = null;
  private silenceFrozen = false;
  private silenceTimer: number | null = null;
  private thirdHandActive = false;
  private archiveOpen = false;
  private archivePage: 0 | 1 | 2 = 0;
  private archiveLang: ArchiveLang = 'bi';
  private reunionHeartCooldown = 0;
  private reunionHearts: ReunionHeart[] = [];

  // RAF loop & particles
  private rafId: number | null = null;
  private lastRafMs = 0;
  private raindrops: RainParticle[] = [];
  private motes: MoteParticle[] = [];
  private resizeHandler: () => void;
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private blurHandler: () => void;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.className = 'lm-overlay lmw-overlay hidden';
    this.overlay.id = 'lantern-walk-mansion-modal';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'lm-stage lmw-stage';
    this.overlay.appendChild(this.stageEl);

    this.sceneCanvas = document.createElement('canvas');
    this.sceneCanvas.className = 'lmw-scene-canvas';
    this.stageEl.appendChild(this.sceneCanvas);
    this.sceneCtx = this.sceneCanvas.getContext('2d')!;

    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d')!;

    this.uiLayer = document.createElement('div');
    this.uiLayer.className = 'lm-ui-layer lmw-ui-layer';
    this.stageEl.appendChild(this.uiLayer);

    this.modalLayer = document.createElement('div');
    this.modalLayer.className = 'lm-modal-layer hidden';
    this.stageEl.appendChild(this.modalLayer);

    this.modalLayer.addEventListener('click', (e) => {
      if (e.target === this.modalLayer && !this.archiveOpen) {
        this.activePanel = null;
        this.showHint = false;
        this.renderModal();
      }
    });

    this.resizeHandler = () => this.resizeCanvas();
    this.keyDownHandler = (e) => this.onKeyDown(e);
    this.keyUpHandler = (e) => this.onKeyUp(e);
    this.blurHandler = () => {
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    };

    document.body.appendChild(this.overlay);
    this.preloadBackgrounds();
    this.seedParticles();
  }

  private preloadBackgrounds(): void {
    const entries: Array<[WalkRoomId, string]> = [
      ['cn', LANTERN_ASSETS.roomCnRain],
      ['id', LANTERN_ASSETS.roomIdRain],
      ['morning', LANTERN_ASSETS.endingMorning],
    ];
    for (const [key, src] of entries) {
      const img = new Image();
      img.onload = () => {
        this.bgLoaded[key] = true;
      };
      img.src = src;
      this.bgImages[key] = img;
    }
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && this.phase === 'playing' && this.act < 4;
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private isSoloDebugAllowed(): boolean {
    return !this.isOnline();
  }

  private getPartnerName(): string {
    return this.isOnline() ? this.hooks.getPartnerName() : tx('单人漫步', 'Mode Solo');
  }

  private getCurrentRoom(): WalkRoomId {
    return this.act === 4 ? 'morning' : this.viewRole;
  }

  private getControlledRole(): LanternRole {
    return this.isOnline() ? this.myRole : this.viewRole;
  }

  private getPartnerRole(): LanternRole {
    return this.getControlledRole() === 'cn' ? 'id' : 'cn';
  }

  private ensureGameId(): string {
    if (!this.gameId) {
      this.gameId = `lmw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    return this.gameId;
  }

  public open(): void {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('keydown', this.keyDownHandler, true);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);
    this.resizeCanvas();
    this.camInitialized = false;
    this.startRaf();
    this.audio.unlock();
    if (this.act === 4) this.audio.switchToMorningHarmony();
    else this.audio.start();

    if (this.isOnline() && this.gameId) {
      this.hooks.sendPacket({ game: 'lanternWalk', k: 'sync_req', gameId: this.gameId });
    }
    this.render();
  }

  public close(notify = true): void {
    if (!this.isOpen) return;
    if (notify && this.startedOnline && this.phase === 'playing') {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'exit',
        gameId: this.gameId || null,
        byName: this.hooks.getLocalName(),
      });
    }
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    this.activePanel = null;
    this.archiveOpen = false;
    this.keys.clear();
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this.joyPointerId = null;
    this.stopRaf();
    this.clearTimers();
    this.audio.stop();
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('keydown', this.keyDownHandler, true);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('blur', this.blurHandler);
  }

  public refreshConnectionState(): void {
    if (this.isOnline()) {
      this.viewRole = this.myRole;
    }
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.isOnline() || !this.gameId) return;
    this.hooks.sendPacket({ game: 'lanternWalk', k: 'sync_req', gameId: this.gameId });
    if (this.phase === 'playing') {
      this.sendFullSync();
      this.broadcastLocalPosition(true);
    }
  }

  private clearTimers(): void {
    if (this.silenceTimer !== null) window.clearTimeout(this.silenceTimer);
    this.silenceTimer = null;
  }

  private resetActorsForRooms(): void {
    this.actors.cn = { x: 0.24, y: 0.88, dir: 'E', moving: false, walkPhase: 0, room: 'cn' };
    this.actors.id = { x: 0.57, y: 0.85, dir: 'W', moving: false, walkPhase: 0, room: 'id' };
    this.camInitialized = false;
  }

  private placeActorsForMorning(): void {
    this.actors.cn = { x: 0.28, y: 0.76, dir: 'SE', moving: false, walkPhase: 0, room: 'morning' };
    this.actors.id = { x: 0.63, y: 0.74, dir: 'SW', moving: false, walkPhase: 0, room: 'morning' };
    this.camInitialized = false;
  }

  private resetGameState(keepRoles = false): void {
    this.clearTimers();
    this.act = 1;
    this.abacus = [0, 0, 0];
    this.abacusSolved = false;
    this.dialHour = 12;
    this.dialMinute = 0;
    this.dialIcon = 'tea';
    this.dialSolved = false;

    this.puppets = [null, null, null];
    this.puppetsAligned = false;
    this.selectedPuppetToPlace = null;
    this.lampClose = true;
    this.bookshelfChars = ['南', '思', '暗'];
    this.bookshelfSolved = false;

    this.altarSlots = {};
    this.selectedKeepsake = null;
    this.wrongAltarDirs = [];
    this.completedAt = null;

    this.activePanel = null;
    this.showHint = false;
    this.showGlossary = false;
    this.silenceCaption = null;
    this.silenceFrozen = false;
    this.thirdHandActive = false;
    this.archiveOpen = false;
    this.archivePage = 0;
    this.nearestInteractable = null;
    this.lastNearestId = null;
    this.reunionHearts = [];
    this.resetActorsForRooms();

    if (!keepRoles) {
      this.claimedRoles = {};
    }
  }

  private pickLobbyRole(role: LanternRole): void {
    this.audio.unlock();
    this.audio.playWoodClick(560);
    this.myRole = role;
    this.viewRole = role;
    const slot = this.getMySlot();
    this.claimedRoles[slot] = role;
    this.ensureGameId();

    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'role_pick',
        gameId: this.gameId,
        role,
        slot,
        senderName: this.hooks.getLocalName(),
      });
    }
    this.render();
  }

  private startGame(): void {
    this.audio.unlock();
    this.audio.playBrassChime(440);
    this.startedOnline = this.isOnline();
    this.gameId = this.ensureGameId();
    this.resetGameState(true);
    this.phase = 'playing';
    this.viewRole = this.myRole;
    this.claimedRoles[this.getMySlot()] = this.myRole;
    this.audio.start();

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'start',
        gameId: this.gameId,
        role: this.myRole,
        starterName: this.hooks.getLocalName(),
      });
      this.broadcastLocalPosition(true);
      this.hooks.onSystemChat(
        `🕯️ ${this.hooks.getLocalName()} 提灯踏入了《雨夜守灯·漫步版》，快来和 TA 在旧宅隔屏漫步解谜吧！`
      );
    }
    this.render();
  }

  private sendFullSync(): void {
    if (!this.isOnline() || !this.gameId) return;
    this.hooks.sendPacket({
      game: 'lanternWalk',
      k: 'sync',
      gameId: this.gameId,
      act: this.act,
      abacus: [...this.abacus] as [number, number, number],
      abacusSolved: this.abacusSolved,
      dialHour: this.dialHour,
      dialMinute: this.dialMinute,
      dialIcon: this.dialIcon,
      dialSolved: this.dialSolved,
      puppets: [...this.puppets],
      puppetsAligned: this.puppetsAligned,
      bookshelfChars: [...this.bookshelfChars] as [string, string, string],
      bookshelfSolved: this.bookshelfSolved,
      altarSlots: { ...this.altarSlots },
      completedAt: this.completedAt,
      roles: { ...this.claimedRoles },
    });
  }

  private broadcastLocalPosition(force = false): void {
    if (!this.isOnline() || this.phase !== 'playing') return;
    const now = performance.now();
    const me = this.actors[this.getControlledRole()];
    const minInterval = me.moving ? 55 : this.wasMovingLastSend ? 40 : 1200;
    if (!force && now - this.lastNetSendMs < minInterval) return;

    this.lastNetSendMs = now;
    this.wasMovingLastSend = me.moving;
    const pkt: LanternWalkStatePacket = {
      gameId: this.ensureGameId(),
      slot: this.getMySlot(),
      room: this.getCurrentRoom(),
      act: this.act,
      x: Math.round(me.x * 1000) / 1000,
      y: Math.round(me.y * 1000) / 1000,
      dir: me.dir,
      moving: me.moving,
      walkPhase: Math.round(me.walkPhase * 100) / 100,
      seq: ++this.stateSeq,
    };

    if (this.hooks.sendLanternWalkState) {
      this.hooks.sendLanternWalkState(pkt);
    } else {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'pos',
        gameId: pkt.gameId,
        slot: pkt.slot,
        room: pkt.room,
        act: pkt.act,
        x: pkt.x,
        y: pkt.y,
        dir: pkt.dir,
        moving: pkt.moving,
      });
    }
  }

  public handleRemoteState(pkt: LanternWalkStatePacket): void {
    if (pkt.slot === this.getMySlot()) return;
    if (this.gameId && pkt.gameId && pkt.gameId !== this.gameId) return;
    this.remoteTarget.hasData = true;
    this.remoteTarget.x = clamp(pkt.x, 0.05, 0.96);
    this.remoteTarget.y = clamp(pkt.y, 0.6, 0.98);
    this.remoteTarget.dir = pkt.dir;
    this.remoteTarget.moving = pkt.moving;
    this.remoteTarget.walkPhase = pkt.walkPhase;
    this.remoteTarget.room = pkt.room;
    this.remoteTarget.act = pkt.act;
    this.remoteTarget.lastAt = performance.now();
  }

  public handleMessage(msg: PartyGameMsg): void {
    if (msg.game !== 'lanternWalk') return;
    switch (msg.k) {
      case 'role_pick': {
        this.gameId = msg.gameId || this.gameId;
        this.claimedRoles[msg.slot] = msg.role;
        if (this.phase === 'lobby' && this.myRole === msg.role && msg.slot !== this.getMySlot()) {
          this.myRole = msg.role === 'cn' ? 'id' : 'cn';
          this.viewRole = this.myRole;
          this.claimedRoles[this.getMySlot()] = this.myRole;
          this.hooks.onToast(
            tx(
              `${msg.senderName} 选择了另一房间，已为你切换至互补视角`,
              `${msg.senderName} memilih ruang lain, peranmu disesuaikan`
            )
          );
        }
        if (this.isOpen) this.render();
        break;
      }
      case 'start': {
        this.gameId = msg.gameId;
        this.startedOnline = true;
        const partnerSlot: PartySlot = this.getMySlot() === 'host' ? 'guest' : 'host';
        this.claimedRoles[partnerSlot] = msg.role;
        this.myRole = msg.role === 'cn' ? 'id' : 'cn';
        this.viewRole = this.myRole;
        this.claimedRoles[this.getMySlot()] = this.myRole;
        this.resetGameState(true);
        this.phase = 'playing';
        if (this.isOpen) {
          this.audio.start();
          this.broadcastLocalPosition(true);
          this.render();
        } else {
          this.hooks.onToast(
            tx(
              `🕯️ ${msg.starterName} 开启了《雨夜守灯·漫步版》，快来小游戏大厅提灯汇合！`,
              `🕯️ ${msg.starterName} membuka Penjaga Lentera · Eksplorasi!`
            )
          );
        }
        break;
      }
      case 'pos': {
        this.handleRemoteState({
          gameId: msg.gameId,
          slot: msg.slot,
          room: msg.room,
          act: msg.act,
          x: msg.x,
          y: msg.y,
          dir: msg.dir,
          moving: msg.moving,
          walkPhase: this.remoteTarget.walkPhase,
          seq: 0,
        });
        break;
      }
      case 'abacus': {
        if (msg.gameId !== this.gameId) return;
        this.abacus = [...msg.rods] as [number, number, number];
        const newlySolved = !this.abacusSolved && msg.solved;
        this.abacusSolved = this.abacusSolved || msg.solved;
        if (newlySolved) {
          this.audio.playBrassChime(587);
          this.hooks.onToast(tx('✨ 中式正堂的算盘已归位！', '✨ Sempoa ruang tengah telah terbuka!'));
        }
        this.checkAct1Completion();
        if (this.isOpen) this.render();
        break;
      }
      case 'teak_dial': {
        if (msg.gameId !== this.gameId) return;
        this.dialHour = msg.hour;
        this.dialMinute = msg.minute;
        this.dialIcon = msg.icon;
        const newlySolved = !this.dialSolved && msg.solved;
        this.dialSolved = this.dialSolved || msg.solved;
        if (newlySolved) {
          this.audio.playBrassChime(659);
          this.hooks.onToast(tx('✨ 爪哇后廊的柚木暗盒已弹开！', '✨ Kotak kayu jati di veranda telah terbuka!'));
        }
        this.checkAct1Completion();
        if (this.isOpen) this.render();
        break;
      }
      case 'puppets': {
        if (msg.gameId !== this.gameId) return;
        this.puppets = [...msg.order];
        const newlyAligned = !this.puppetsAligned && msg.aligned;
        this.puppetsAligned = msg.aligned;
        if (newlyAligned && this.isOpen) {
          this.audio.playBrassChime(523);
          if (this.viewRole === 'cn') {
            this.hooks.onToast(
              tx('🕯️ 白幕布上的皮影与墨迹完全拼合了！快走到屏风旁查看。', '🕯️ Bayangan wayang menyatu sempurna di layar!')
            );
          }
        }
        if (this.isOpen) this.render();
        break;
      }
      case 'bookshelf': {
        if (msg.gameId !== this.gameId) return;
        this.bookshelfChars = [...msg.chars] as [string, string, string];
        if (msg.solved && !this.bookshelfSolved) {
          this.triggerAct2Complete();
        }
        if (this.isOpen) this.render();
        break;
      }
      case 'altar': {
        if (msg.gameId !== this.gameId) return;
        this.altarSlots = { ...msg.slots };
        this.wrongAltarDirs = [];
        this.audio.playWoodClick(490);
        if (this.isOpen) this.render();
        break;
      }
      case 'altar_ignite': {
        if (msg.gameId !== this.gameId) return;
        if (msg.success) {
          this.completedAt = msg.completedAt ?? Date.now();
          this.triggerEndingSequence();
        } else {
          this.wrongAltarDirs = msg.wrongDirs ?? [];
          this.audio.playMismatchSoft();
          this.hooks.onToast(
            tx('仍有方位与五行历法未能相应，请再核对一下。', 'Masih ada arah yang belum selaras dengan Pasaran.')
          );
          if (this.isOpen) this.render();
        }
        break;
      }
      case 'sync_req': {
        if (this.phase === 'playing') {
          this.sendFullSync();
          this.broadcastLocalPosition(true);
        }
        break;
      }
      case 'sync': {
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) {
          if (this.phase === 'lobby') this.gameId = msg.gameId;
          else return;
        }
        this.gameId = msg.gameId || this.gameId;
        const wasAct4 = this.act === 4;
        this.act = msg.act;
        this.abacus = [...msg.abacus] as [number, number, number];
        this.abacusSolved = msg.abacusSolved;
        this.dialHour = msg.dialHour;
        this.dialMinute = msg.dialMinute;
        this.dialIcon = msg.dialIcon;
        this.dialSolved = msg.dialSolved;
        this.puppets = [...msg.puppets];
        this.puppetsAligned = msg.puppetsAligned;
        this.bookshelfChars = [...msg.bookshelfChars] as [string, string, string];
        this.bookshelfSolved = msg.bookshelfSolved;
        this.altarSlots = { ...msg.altarSlots };
        this.completedAt = msg.completedAt;
        this.claimedRoles = { ...this.claimedRoles, ...msg.roles };
        if (this.act === 4 && !wasAct4) {
          this.placeActorsForMorning();
        }
        if (this.isOpen) {
          if (this.act === 4) this.audio.switchToMorningHarmony();
          this.render();
        }
        break;
      }
      case 'reset': {
        this.resetGameState(true);
        this.phase = 'playing';
        this.audio.start();
        this.hooks.onToast(
          tx(
            `🔄 ${msg.starterName} 重置了《雨夜守灯·漫步版》，重新提灯探索。`,
            `🔄 ${msg.starterName} mengulang eksplorasi malam hujan.`
          )
        );
        if (this.isOpen) this.render();
        break;
      }
      case 'exit': {
        this.hooks.onToast(tx(`🕯️ ${msg.byName} 暂时离开了旧宅`, `🕯️ ${msg.byName} meninggalkan rumah tua sebentar`));
        break;
      }
    }
  }

  // ===== Keyboard & Interaction Controls =====
  private onKeyDown(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    if (e.key === 'Escape') {
      if (this.archiveOpen) {
        this.archiveOpen = false;
        this.renderModal();
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (this.activePanel) {
        this.activePanel = null;
        this.showHint = false;
        this.renderModal();
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }

    if (this.phase !== 'playing' || this.activePanel || this.archiveOpen) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.keys.add(code);
      e.preventDefault();
      e.stopPropagation();
    } else if (code === 'KeyE' || code === 'Space') {
      if (this.nearestInteractable) {
        e.preventDefault();
        e.stopPropagation();
        this.openInteractable(this.nearestInteractable);
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private openInteractable(spot: WalkInteractable): void {
    this.audio.unlock();
    this.audio.playPaperTap();
    this.keys.clear();
    if (spot.panel === 'archive') {
      this.archiveOpen = true;
      this.archivePage = 0;
      this.renderModal();
      return;
    }
    this.activePanel = spot.panel;
    this.showHint = false;
    this.renderModal();
  }

  // ===== Silence Drop & Act Transitions =====
  private triggerSilence(
    captionZh: string,
    captionId: string,
    durationMs = 3000,
    toEnding = false,
    after?: () => void
  ): void {
    this.silenceFrozen = true;
    this.silenceCaption = tx(captionZh, captionId);
    this.audio.triggerSilenceDrop(durationMs, toEnding);
    this.renderHudSilence();

    if (this.silenceTimer !== null) window.clearTimeout(this.silenceTimer);
    this.silenceTimer = window.setTimeout(() => {
      this.silenceTimer = null;
      this.silenceFrozen = false;
      this.silenceCaption = null;
      this.renderHudSilence();
      after?.();
    }, durationMs);
  }

  private checkAct1Completion(): void {
    if (this.act !== 1 || !this.abacusSolved || !this.dialSolved) return;
    this.activePanel = null;
    this.showHint = false;
    this.triggerSilence(
      '……雨声与钟声骤停三秒，屏风后透出第一缕暖光……',
      '……Hujan & detak jam terhenti 3 detik, cahaya hangat menyala di balik sekat……',
      3000,
      false,
      () => {
        this.act = 2;
        this.audio.playBrassChime(440);
        this.hooks.onToast(
          tx(
            '✨ 第一幕解开！获得信物：旧怀表（正堂）& 白茉莉（后廊）。快走去屏风与皮影箱吧！',
            '✨ Babak I terbuka! Jam Saku & Melati Putih ditemukan. Hampirilah layar kelir & peti wayang!'
          )
        );
        this.render();
      }
    );
    this.render();
  }

  private triggerAct2Complete(): void {
    if (this.bookshelfSolved) return;
    this.bookshelfSolved = true;
    this.thirdHandActive = true;
    this.activePanel = 'curtain';

    this.triggerSilence(
      '……雨声骤停三秒。幕布边缘，一只温柔的手将油灯往前推亮了半寸……',
      '……Hujan terhenti 3 detik. Tangan lembut mendorong lentera setengah inci lebih terang……',
      3000,
      false,
      () => {
        this.thirdHandActive = false;
        this.activePanel = 'diary';
        this.render();
      }
    );
    this.render();
  }

  private enterAct3FromDiary(): void {
    this.act = 3;
    this.activePanel = 'altar';
    this.showHint = false;
    this.audio.playBrassChime(523.25);
    this.hooks.onToast(
      tx(
        '🕯️ 隔断完全展开！五件信物齐聚，请走到桌前将它们放入五行 × Pasaran 方位。',
        '🕯️ Sekat terbuka! Tempatkan 5 kenangan sesuai arah 五行 × Pasaran.'
      )
    );
    this.render();
  }

  private triggerEndingSequence(): void {
    if (this.act === 4) return;
    this.activePanel = null;
    this.showHint = false;
    this.act = 4;
    if (!this.completedAt) this.completedAt = Date.now();
    this.placeActorsForMorning();
    this.broadcastLocalPosition(true);

    this.triggerSilence(
      '……五方灯火齐明。雨停了，大门缓缓推开，第一道晨光洒入庭院……',
      '……Kelima lentera menyala serentak. Pintu terbuka, fajar keemasan menyinari halaman……',
      3000,
      true,
      () => {
        this.hooks.onCelebrationBurst();
        this.hooks.onToast(
          tx(
            '🌅 欢迎来到清晨庭院！你们可以自由走动汇合，走到茶桌旁打开「百年羁绊档案」。',
            '🌅 Selamat datang di halaman pagi! Berjalanlah bertemu & hampiri meja teh untuk membuka Arsip.'
          )
        );
        this.hooks.onSystemChat(
          `🌅 ${this.hooks.getLocalName()} 点亮了《雨夜守灯·漫步版》的百年守夜灯，推开大门在清晨庭院自由汇合！`,
          true
        );
      }
    );
    this.render();
  }

  // ===== Puzzle Mutation Handlers =====
  private toggleHeavenBead(rodIdx: number): void {
    if (this.abacusSolved) return;
    this.audio.playWoodClick(640);
    const val = this.abacus[rodIdx];
    const hasHeaven = val >= 5;
    const earth = val % 5;
    this.abacus[rodIdx] = (hasHeaven ? 0 : 5) + earth;
    this.checkAndSyncAbacus();
  }

  private clickEarthBead(rodIdx: number, beadNum: number): void {
    if (this.abacusSolved) return;
    this.audio.playWoodClick(480 + beadNum * 40);
    const val = this.abacus[rodIdx];
    const heaven = val >= 5 ? 5 : 0;
    const curEarth = val % 5;
    const nextEarth = beadNum <= curEarth ? beadNum - 1 : beadNum;
    this.abacus[rodIdx] = heaven + nextEarth;
    this.checkAndSyncAbacus();
  }

  private checkAndSyncAbacus(): void {
    const solved =
      this.abacus[0] === ACT1_SOLUTION.abacus[0] &&
      this.abacus[1] === ACT1_SOLUTION.abacus[1] &&
      this.abacus[2] === ACT1_SOLUTION.abacus[2];
    if (solved) {
      this.abacusSolved = true;
      this.audio.playBrassChime(587.33);
    }
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'abacus',
        gameId: this.ensureGameId(),
        rods: [...this.abacus] as [number, number, number],
        solved: this.abacusSolved,
      });
    }
    if (this.abacusSolved) {
      this.hooks.onToast(tx('✨ 算盘清响落定——「5-2-7」，正堂机括已松动！', '✨ Sempoa berbunyi lembut — 5-2-7 terbuka!'));
      this.checkAct1Completion();
    }
    this.renderModal();
    this.renderUi();
  }

  private stepTeakDial(part: 'hour' | 'minute', delta: number): void {
    if (this.dialSolved) return;
    this.audio.playWoodClick(part === 'hour' ? 390 : 510);
    if (part === 'hour') {
      let h = this.dialHour + delta;
      if (h < 1) h = 12;
      if (h > 12) h = 1;
      this.dialHour = h;
    } else {
      let m = this.dialMinute + delta * 5;
      if (m < 0) m = 55;
      if (m > 55) m = 0;
      this.dialMinute = m;
    }
    this.checkAndSyncTeakDial();
  }

  private pickTeakIcon(icon: LanternIconDialId): void {
    if (this.dialSolved) return;
    this.audio.playWoodClick(600);
    this.dialIcon = icon;
    this.checkAndSyncTeakDial();
  }

  private checkAndSyncTeakDial(): void {
    const solved =
      this.dialHour === ACT1_SOLUTION.dialHour &&
      this.dialMinute === ACT1_SOLUTION.dialMinuteNine * 5 &&
      this.dialIcon === ACT1_SOLUTION.dialIcon;
    if (solved) {
      this.dialSolved = true;
      this.audio.playBrassChime(659.25);
    }
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'teak_dial',
        gameId: this.ensureGameId(),
        hour: this.dialHour,
        minute: this.dialMinute,
        icon: this.dialIcon,
        solved: this.dialSolved,
      });
    }
    if (this.dialSolved) {
      this.hooks.onToast(tx('✨ 咔哒轻响——柚木暗盒应声开启，淡淡茉莉香溢了出来！', '✨ Klik pelan — kotak jati terbuka harum melati!'));
      this.checkAct1Completion();
    }
    this.renderModal();
    this.renderUi();
  }

  private clickPuppetSlot(slotIdx: number): void {
    if (this.bookshelfSolved) return;
    this.audio.playPaperTap();
    const existing = this.puppets[slotIdx];
    if (this.selectedPuppetToPlace) {
      const prevIdx = this.puppets.indexOf(this.selectedPuppetToPlace);
      if (prevIdx !== -1 && prevIdx !== slotIdx) {
        this.puppets[prevIdx] = existing;
      }
      this.puppets[slotIdx] = this.selectedPuppetToPlace;
      this.selectedPuppetToPlace = null;
    } else if (existing) {
      this.selectedPuppetToPlace = existing;
      this.puppets[slotIdx] = null;
    }

    this.puppetsAligned =
      this.puppets[0] === ACT2_SOLUTION.puppetOrder[0] &&
      this.puppets[1] === ACT2_SOLUTION.puppetOrder[1] &&
      this.puppets[2] === ACT2_SOLUTION.puppetOrder[2];

    if (this.puppetsAligned) {
      this.audio.playBrassChime(523.25);
    }
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'puppets',
        gameId: this.ensureGameId(),
        order: [...this.puppets],
        aligned: this.puppetsAligned,
      });
    }
    this.renderModal();
    this.renderUi();
  }

  private stepBookshelfChar(idx: number, delta: number): void {
    if (this.bookshelfSolved) return;
    this.audio.playWoodClick(440 + idx * 55);
    const list = BOOKSHELF_CHAR_OPTIONS[idx];
    const cur = list.indexOf(this.bookshelfChars[idx] as never);
    const next = ((cur === -1 ? 0 : cur) + delta + list.length) % list.length;
    this.bookshelfChars[idx] = list[next];
    this.renderModal();
  }

  private tryUnlockBookshelf(): void {
    if (this.bookshelfSolved) return;
    const solved =
      this.bookshelfChars[0] === ACT2_SOLUTION.bookshelfCode[0] &&
      this.bookshelfChars[1] === ACT2_SOLUTION.bookshelfCode[1] &&
      this.bookshelfChars[2] === ACT2_SOLUTION.bookshelfCode[2];
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'bookshelf',
        gameId: this.ensureGameId(),
        chars: [...this.bookshelfChars] as [string, string, string],
        solved,
      });
    }
    if (solved) {
      this.triggerAct2Complete();
    } else {
      this.audio.playMismatchSoft();
      this.hooks.onToast(tx('暗格纹丝未动——请再结合白幕布上的完整拼合字迹。', 'Laci belum terbuka — periksa kembali aksara di layar kelir.'));
    }
  }

  private clickAltarSlot(dir: LanternDirectionId): void {
    if (this.act !== 3) return;
    this.wrongAltarDirs = [];
    const cur = this.altarSlots[dir] ?? null;

    if (this.selectedKeepsake) {
      const item = LANTERN_KEEPSAKES[this.selectedKeepsake];
      if (item.owner !== this.viewRole) return;
      (Object.keys(this.altarSlots) as LanternDirectionId[]).forEach((k) => {
        if (this.altarSlots[k] === this.selectedKeepsake) {
          this.altarSlots[k] = null;
        }
      });
      this.altarSlots[dir] = this.selectedKeepsake;
      this.selectedKeepsake = null;
      this.audio.playWoodClick(590);
      this.syncAltarSlots();
    } else if (cur) {
      const owner = LANTERN_KEEPSAKES[cur].owner;
      if (owner === this.viewRole) {
        this.altarSlots[dir] = null;
        this.selectedKeepsake = cur;
        this.audio.playWoodClick(420);
        this.syncAltarSlots();
      } else {
        this.hooks.onToast(
          tx(
            `此信物属于${owner === 'cn' ? '林砚秋（正堂）' : '拉蒂（后廊）'}，如需挪动请告诉对方。`,
            `Kenangan ini milik ${owner === 'cn' ? 'Lin Yanqiu' : 'Ratri'}.`
          )
        );
      }
    }
    this.renderModal();
  }

  private syncAltarSlots(): void {
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'altar',
        gameId: this.ensureGameId(),
        slots: { ...this.altarSlots },
      });
    }
  }

  private tryIgniteAltar(): void {
    const wrongDirs: string[] = [];
    for (const s of ALTAR_SLOTS) {
      if (this.altarSlots[s.direction] !== s.correctKeepsake) {
        wrongDirs.push(s.direction);
      }
    }
    const success = wrongDirs.length === 0;
    const ts = success ? Date.now() : undefined;
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lanternWalk',
        k: 'altar_ignite',
        gameId: this.ensureGameId(),
        success,
        completedAt: ts,
        wrongDirs,
      });
    }
    if (success) {
      this.completedAt = ts ?? Date.now();
      this.triggerEndingSequence();
    } else {
      this.wrongAltarDirs = wrongDirs;
      this.audio.playMismatchSoft();
      this.hooks.onToast(
        tx(
          `仍有 ${wrongDirs.length} 处方位与星历未合，请与伙伴对照五行与 Pasaran 再微调。`,
          `Masih ada ${wrongDirs.length} arah yang belum selaras.`
        )
      );
      this.renderModal();
    }
  }

  // ===== Interactables Per Room & Act =====
  private getInteractablesForCurrentState(): WalkInteractable[] {
    if (this.act === 4) {
      return [
        {
          id: 'morning-archive',
          panel: 'archive',
          visualX: 0.72,
          visualY: 0.72,
          triggerX: 0.59,
          triggerY: 0.81,
          radius: 0.19,
          icon: '📖',
          label: tx('百年羁绊档案', 'Arsip Seratus Tahun'),
          glow: true,
        },
      ];
    }

    if (this.viewRole === 'cn') {
      if (this.act === 1) {
        return [
          {
            id: 'cn-clock',
            panel: 'clock',
            visualX: 0.36,
            visualY: 0.34,
            triggerX: 0.28,
            triggerY: 0.82,
            radius: 0.135,
            icon: '🕰️',
            label: tx('停摆挂钟', 'Jam Dinding'),
          },
          {
            id: 'cn-xuan',
            panel: 'xuan',
            visualX: 0.52,
            visualY: 0.63,
            triggerX: 0.48,
            triggerY: 0.915,
            radius: 0.135,
            icon: '📜',
            label: tx('宣纸谜笺', 'Kertas Xuan'),
            glow: !this.dialSolved,
          },
          {
            id: 'cn-abacus',
            panel: 'abacus',
            visualX: 0.65,
            visualY: 0.65,
            triggerX: 0.67,
            triggerY: 0.915,
            radius: 0.14,
            icon: '🧮',
            label: tx('正堂算盘', 'Sempoa'),
            done: this.abacusSolved,
            glow: !this.abacusSolved,
          },
        ];
      }
      if (this.act === 2) {
        return [
          {
            id: 'cn-curtain',
            panel: 'curtain',
            visualX: 0.73,
            visualY: 0.48,
            triggerX: 0.78,
            triggerY: 0.8,
            radius: 0.145,
            icon: '🕯️',
            label: tx('白幕投影', 'Layar Kelir'),
            done: this.puppetsAligned,
            glow: true,
          },
          {
            id: 'cn-bookshelf',
            panel: 'bookshelf',
            visualX: 0.94,
            visualY: 0.57,
            triggerX: 0.89,
            triggerY: 0.84,
            radius: 0.13,
            icon: '🗄️',
            label: tx('书柜暗格', 'Laci Rahasia'),
            done: this.bookshelfSolved,
            glow: this.puppetsAligned && !this.bookshelfSolved,
          },
          {
            id: 'cn-xuan-review',
            panel: 'xuan',
            visualX: 0.52,
            visualY: 0.63,
            triggerX: 0.48,
            triggerY: 0.915,
            radius: 0.125,
            icon: '📜',
            label: tx('宣纸回看', 'Kertas Xuan'),
          },
        ];
      }
      return [
        {
          id: 'cn-altar',
          panel: 'altar',
          visualX: 0.59,
          visualY: 0.64,
          triggerX: 0.58,
          triggerY: 0.915,
          radius: 0.16,
          icon: '🧭',
          label: tx('五行机关台', 'Meja Lima Arah'),
          glow: true,
        },
        {
          id: 'cn-diary',
          panel: 'diary',
          visualX: 0.78,
          visualY: 0.56,
          triggerX: 0.8,
          triggerY: 0.81,
          radius: 0.135,
          icon: '📖',
          label: tx('合写日记', 'Buku Harian'),
        },
      ];
    }

    // Javanese Veranda (Ratri)
    if (this.act === 1) {
      return [
        {
          id: 'id-pantun',
          panel: 'pantun',
          visualX: 0.18,
          visualY: 0.56,
          triggerX: 0.22,
          triggerY: 0.905,
          radius: 0.15,
          icon: '📜',
          label: tx('情诗笺 Pantun', 'Pantun Cinta'),
          glow: !this.abacusSolved,
        },
        {
          id: 'id-coffee',
          panel: 'coffee',
          visualX: 0.42,
          visualY: 0.64,
          triggerX: 0.4,
          triggerY: 0.725,
          radius: 0.135,
          icon: '☕',
          label: tx('咖啡与茉莉', 'Kopi & Melati'),
        },
        {
          id: 'id-teak',
          panel: 'teak',
          visualX: 0.39,
          visualY: 0.78,
          triggerX: 0.43,
          triggerY: 0.92,
          radius: 0.14,
          icon: '🧰',
          label: tx('柚木暗盒', 'Kotak Jati'),
          done: this.dialSolved,
          glow: !this.dialSolved,
        },
      ];
    }
    if (this.act === 2) {
      return [
        {
          id: 'id-wayang',
          panel: 'wayang',
          visualX: 0.75,
          visualY: 0.72,
          triggerX: 0.62,
          triggerY: 0.86,
          radius: 0.16,
          icon: '🎭',
          label: tx('皮影戏箱', 'Peti Wayang'),
          done: this.puppetsAligned,
          glow: !this.puppetsAligned,
        },
        {
          id: 'id-pantun-review',
          panel: 'pantun',
          visualX: 0.18,
          visualY: 0.56,
          triggerX: 0.22,
          triggerY: 0.905,
          radius: 0.145,
          icon: '📜',
          label: tx('情诗回看', 'Pantun Cinta'),
        },
      ];
    }
    return [
      {
        id: 'id-altar',
        panel: 'altar',
        visualX: 0.41,
        visualY: 0.66,
        triggerX: 0.44,
        triggerY: 0.915,
        radius: 0.16,
        icon: '🧭',
        label: tx('Pasaran 机关台', 'Meja Pasaran'),
        glow: true,
      },
      {
        id: 'id-diary',
        panel: 'diary',
        visualX: 0.74,
        visualY: 0.74,
        triggerX: 0.62,
        triggerY: 0.86,
        radius: 0.15,
        icon: '📖',
        label: tx('合写日记', 'Buku Harian'),
      },
    ];
  }

  // ===== Avatar Profiles (Reuse real VILLIA pixel characters!) =====
  private getAvatarProfiles(): Record<LanternRole, AvatarRenderProfile> {
    const localP = this.hooks.getLocalPlayer?.();
    const remoteP = this.hooks.getRemotePlayer?.();
    const localChar: CharacterId = localP?.outfit ?? 'milo';
    const localCostume: CostumeId = localP?.costume ?? 'casual_hoodie';
    const localParts = localP?.outfitParts;
    const localName = localP?.name || this.hooks.getLocalName() || 'Me';

    const partnerChar: CharacterId = remoteP?.outfit ?? (localChar === 'milo' ? 'lin' : 'milo');
    const partnerCostume: CostumeId = remoteP?.costume ?? 'knit_cardigan';
    const partnerParts = remoteP?.outfitParts;
    const partnerName = remoteP?.name || (this.isOnline() ? this.hooks.getPartnerName() : '');

    const mySide = this.myRole;
    const otherSide: LanternRole = mySide === 'cn' ? 'id' : 'cn';

    const myProfile: AvatarRenderProfile = {
      character: localChar,
      costume: localCostume,
      parts: localParts,
      label: this.isOnline()
        ? localName
        : `${localName} · ${mySide === 'cn' ? tx('林', 'Lin') : tx('拉蒂', 'Ratri')}`,
      accent: mySide === 'cn' ? '#f6cb7a' : '#8de8cf',
    };
    const otherProfile: AvatarRenderProfile = {
      character: partnerChar,
      costume: partnerCostume,
      parts: partnerParts,
      label: partnerName || (otherSide === 'cn' ? tx('林砚秋', 'Lin Yanqiu') : tx('拉蒂', 'Ratri')),
      accent: otherSide === 'cn' ? '#f6cb7a' : '#8de8cf',
    };

    return mySide === 'cn'
      ? { cn: myProfile, id: otherProfile }
      : { cn: otherProfile, id: myProfile };
  }

  // ===== Main UI Rendering =====
  private render(): void {
    const isEnding = this.act === 4;
    this.stageEl.dataset.act = String(this.act);
    this.stageEl.dataset.role = this.viewRole;
    this.stageEl.classList.toggle('is-ending', isEnding);
    this.stageEl.classList.toggle('is-silenced', this.silenceFrozen);
    this.renderUi();
    this.renderModal();
  }

  private renderHudSilence(): void {
    const el = this.uiLayer.querySelector('.lm-silence-banner');
    if (this.silenceCaption) {
      if (el) {
        el.textContent = this.silenceCaption;
        el.classList.remove('hidden');
      } else {
        this.renderUi();
      }
    } else if (el) {
      el.classList.add('hidden');
    }
    this.stageEl.classList.toggle('is-silenced', this.silenceFrozen);
  }

  private renderUi(): void {
    const isEnding = this.act === 4;
    const online = this.isOnline();

    if (this.phase === 'lobby') {
      this.bubbleBtn = null;
      this.actionBtn = null;
      this.joyKnobEl = null;
      this.uiLayer.innerHTML = this.buildLobbyHtml(online);
      this.bindLobbyEvents();
      return;
    }

    const actTitles: Record<LanternAct, string> = {
      1: tx('第一幕 · 停摆的雨夜', 'Babak I · Malam Hujan'),
      2: tx('第二幕 · 幕后的第三只手', 'Babak II · Tangan Ketiga'),
      3: tx('第三幕 · 百年守灯人', 'Babak III · Penjaga Lentera'),
      4: tx('清晨 · 大门打开庭院合流', 'Fajar · Bertemu di Halaman'),
    };

    const statusBadge = this.hooks.isReconnecting()
      ? `<span class="lm-pill warn">${tx('重连中…', 'Menyambung…')}</span>`
      : online
        ? `<span class="lm-pill live">🟢 ${escapeLanternHtml(this.hooks.getPartnerName())}</span>`
        : `<span class="lm-pill solo">${tx('单人漫步', 'Solo')}</span>`;

    const debugSwitchHtml = this.isSoloDebugAllowed()
      ? `
        <button type="button" class="lm-top-btn lm-debug-switch" data-lmw-swap-view title="${tx('切换操控另一角色视角', 'Tukar karakter')}">
          ⇄ ${
            isEnding
              ? this.viewRole === 'cn'
                ? tx('操控拉蒂', 'Kendalikan Ratri')
                : tx('操控林砚秋', 'Kendalikan Lin')
              : this.viewRole === 'cn'
                ? tx('切至拉蒂后廊', 'Ke Veranda Ratri')
                : tx('切至林砚秋正堂', 'Ke Ruang Lin')
          }
        </button>
      `
      : '';

    const progressTip =
      this.act === 1
        ? `${tx('WASD/摇杆走近物件调查', 'Gerak dekat benda')} · ${tx('算盘', 'Sempoa')}: ${this.abacusSolved ? '✓' : '…'} · ${tx('柚木暗盒', 'Kotak Jati')}: ${this.dialSolved ? '✓' : '…'}`
        : this.act === 2
          ? `${tx('皮影序位', 'Wayang')}: ${this.puppetsAligned ? '✓' : '…'} · ${tx('书柜暗格', 'Laci')}: ${this.bookshelfSolved ? '✓' : '…'}`
          : this.act === 3
            ? `${tx('走向茶桌放置信物', 'Ke meja pasang kenangan')}: ${Object.values(this.altarSlots).filter(Boolean).length}/5`
            : tx('雨停了！在晨光庭院自由走动汇合，靠近茶桌可打开「百年羁绊档案」。', 'Hujan reda! Jalan bebas di halaman & hampiri meja teh untuk membuka Arsip.');

    const endingTopBtns = isEnding
      ? `
        <button type="button" class="lm-top-btn lmw-gold-mini" data-lmw-open-archive>📖 ${tx('百年档案', 'Arsip')}</button>
        <button type="button" class="lm-top-btn" data-lmw-restart title="${tx('重历雨夜', 'Ulangi')}">↺</button>
      `
      : '';

    this.uiLayer.innerHTML = `
      <div class="lm-topbar">
        <div class="lm-top-left">
          <div class="lm-act-title">🕯️ ${actTitles[this.act]}</div>
          <div class="lm-top-sub">
            <span class="lm-role-chip ${this.viewRole}">
              ${
                isEnding
                  ? tx('清晨合流庭院', 'Halaman Fajar')
                  : this.viewRole === 'cn'
                    ? tx('林砚秋 · 中式正堂', 'Lin Yanqiu · Tengah')
                    : tx('拉蒂 · 爪哇后廊', 'Ratri · Veranda')
              }
            </span>
            ${statusBadge}
          </div>
        </div>
        <div class="lm-top-right">
          ${debugSwitchHtml}
          ${endingTopBtns}
          <button type="button" class="lm-top-btn" data-lmw-mute>${this.audio.isMuted() ? '🔇' : '🔊'}</button>
          <button type="button" class="lm-top-btn" data-lmw-exit>✕</button>
        </div>
      </div>

      <div class="lm-progress-whisper lmw-progress-whisper">${progressTip}</div>

      <div class="lm-silence-banner ${this.silenceCaption ? '' : 'hidden'}">${this.silenceCaption ?? ''}</div>

      <!-- Floating proximity [调查] interaction bubble positioned dynamically over nearest clue -->
      <button type="button" class="lmw-interact-bubble hidden" data-lmw-interact-bubble></button>

      <!-- Bottom-left translucent virtual joystick for touch / mobile movement -->
      <div class="lmw-joystick-zone" data-lmw-joy-zone aria-label="Move Joystick">
        <div class="lmw-joy-base">
          <div class="lmw-joy-ring"></div>
          <div class="lmw-joy-knob" data-lmw-joy-knob></div>
        </div>
        <div class="lmw-joy-hint">${tx('拖动提灯漫步', 'Geser jalan')}</div>
      </div>

      <!-- Bottom-right contextual [调查] button + keybind hint -->
      <div class="lmw-right-controls">
        <button type="button" class="lmw-action-btn disabled" data-lmw-action-btn disabled>
          <span class="lmw-action-ico">🕯️</span>
          <span class="lmw-action-txt">${tx('靠近线索调查', 'Dekati objek')}</span>
        </button>
        <div class="lmw-key-tip">${tx('WASD / 方向键移动 · E / 空格 调查', 'WASD/Panah gerak · E/Spasi periksa')}</div>
      </div>
    `;

    this.bubbleBtn = this.uiLayer.querySelector<HTMLButtonElement>('[data-lmw-interact-bubble]');
    this.actionBtn = this.uiLayer.querySelector<HTMLButtonElement>('[data-lmw-action-btn]');
    this.joyKnobEl = this.uiLayer.querySelector<HTMLDivElement>('[data-lmw-joy-knob]');
    this.lastNearestId = null;

    this.bindPlayingEvents();
    this.bindJoystickEvents();
  }

  private buildLobbyHtml(online: boolean): string {
    const partnerSlot: PartySlot = this.getMySlot() === 'host' ? 'guest' : 'host';
    const partnerRole = this.claimedRoles[partnerSlot];
    return `
      <div class="lm-lobby-wrap">
        <div class="lm-lobby-card">
          <div class="lm-lobby-head">
            <div>
              <div class="lm-lobby-kicker">🕯️ ${tx('像素小人自由漫步 · 提灯隔屏探索', 'Eksplorasi Karakter Piksel · Lentera 2 Pemain')}</div>
              <h2 class="lm-lobby-title">${tx('雨夜守灯·漫步版 · Penjaga Lentera', 'Penjaga Lentera · Eksplorasi')}</h2>
            </div>
            <div class="lm-lobby-actions-top">
              <button type="button" class="lm-top-btn" data-lmw-mute>${this.audio.isMuted() ? '🔇' : '🔊'}</button>
              <button type="button" class="lm-top-btn" data-lmw-exit>✕</button>
            </div>
          </div>

          <p class="lm-lobby-desc">
            ${tx(
              '操控你的别墅真实像素小人，提着暖黄油灯在 1927 年南洋雨夜旧宅里自由走动探索！隔着雕花屏风实时看见伙伴提灯走动的剪影与暖光，通关后更可在晨光庭院自由汇合。',
              'Kendalikan karakter piksel vilamu membawa lentera hangat menjelajahi rumah tua tahun 1927! Lihat siluet & cahaya lentera partner di balik sekat secara langsung, lalu bertemu di halaman pagi.'
            )}
          </p>

          <div class="lm-role-grid">
            <button type="button" class="lm-role-card ${this.myRole === 'cn' ? 'selected' : ''}" data-lmw-role="cn">
              <img src="${LANTERN_ASSETS.roomCnRain}" alt="CN Parlor" />
              <div class="lm-role-meta">
                <div class="lm-role-name">🏮 ${tx('中式正堂 · 林砚秋', 'Ruang Tengah · Lin Yanqiu')}</div>
                <div class="lm-role-desc">${tx('提灯漫步 · 算盘 · 宣纸拆字 · 白幕投影 · 五行五方', 'Jalan · Sempoa · Kertas Xuan · Kelir · Lima Unsur')}</div>
                ${partnerRole === 'cn' && online ? `<span class="lm-claimed-tag">${escapeLanternHtml(this.getPartnerName())} ${tx('已选', 'memilih')}</span>` : ''}
              </div>
            </button>

            <button type="button" class="lm-role-card ${this.myRole === 'id' ? 'selected' : ''}" data-lmw-role="id">
              <img src="${LANTERN_ASSETS.roomIdRain}" alt="ID Veranda" />
              <div class="lm-role-meta">
                <div class="lm-role-name">🕯️ ${tx('爪哇后廊 · 拉蒂', 'Veranda Jawa · Ratri')}</div>
                <div class="lm-role-desc">${tx('提灯漫步 · Pantun 情诗 · 柚木暗盒 · 皮影戏箱 · Pasaran', 'Jalan · Pantun · Kotak Jati · Wayang · Pasaran')}</div>
                ${partnerRole === 'id' && online ? `<span class="lm-claimed-tag">${escapeLanternHtml(this.getPartnerName())} ${tx('已选', 'memilih')}</span>` : ''}
              </div>
            </button>
          </div>

          <div class="lm-lobby-foot">
            <span class="lm-pill ${online ? 'live' : 'solo'}">
              ${online ? `🟢 ${tx('已连接伙伴：', 'Terhubung: ')}${escapeLanternHtml(this.hooks.getPartnerName())}` : `🏡 ${tx('单人漫步体验（右上角可随时切换双角色）', 'Mode Solo (Tukar karakter di kanan atas)')}`}
            </span>
            <button type="button" class="lm-btn-gold" data-lmw-start>🕯️ ${tx('提灯入宅 · 自由漫步', 'Masuk & Jelajahi')}</button>
          </div>
        </div>
      </div>
    `;
  }

  private bindLobbyEvents(): void {
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-role]').forEach((btn) => {
      btn.addEventListener('click', () => this.pickLobbyRole(btn.dataset.lmwRole as LanternRole));
    });
    this.uiLayer.querySelector('[data-lmw-start]')?.addEventListener('click', () => this.startGame());
    this.uiLayer.querySelector('[data-lmw-exit]')?.addEventListener('click', () => this.close(false));
    this.uiLayer.querySelector('[data-lmw-mute]')?.addEventListener('click', () => {
      this.audio.setMuted(!this.audio.isMuted());
      this.renderUi();
    });
  }

  private bindPlayingEvents(): void {
    this.uiLayer.querySelector('[data-lmw-exit]')?.addEventListener('click', () => this.close(true));
    this.uiLayer.querySelector('[data-lmw-mute]')?.addEventListener('click', () => {
      this.audio.setMuted(!this.audio.isMuted());
      this.renderUi();
    });
    this.uiLayer.querySelector('[data-lmw-swap-view]')?.addEventListener('click', () => {
      if (!this.isSoloDebugAllowed()) return;
      this.audio.playPaperTap();
      this.viewRole = this.viewRole === 'cn' ? 'id' : 'cn';
      this.activePanel = null;
      this.showHint = false;
      this.camInitialized = false;
      this.render();
    });
    this.uiLayer.querySelector('[data-lmw-open-archive]')?.addEventListener('click', () => {
      this.audio.playPaperTap();
      this.archiveOpen = true;
      this.archivePage = 0;
      this.renderModal();
    });
    this.uiLayer.querySelector('[data-lmw-restart]')?.addEventListener('click', () => {
      this.resetGameState(true);
      this.phase = 'playing';
      this.audio.start();
      if (this.isOnline()) {
        this.hooks.sendPacket({
          game: 'lanternWalk',
          k: 'reset',
          gameId: this.ensureGameId(),
          starterName: this.hooks.getLocalName(),
        });
        this.broadcastLocalPosition(true);
      }
      this.render();
    });
    this.bubbleBtn?.addEventListener('click', () => {
      if (this.nearestInteractable) this.openInteractable(this.nearestInteractable);
    });
    this.actionBtn?.addEventListener('click', () => {
      if (this.nearestInteractable) this.openInteractable(this.nearestInteractable);
    });
  }

  private bindJoystickEvents(): void {
    const zone = this.uiLayer.querySelector<HTMLDivElement>('[data-lmw-joy-zone]');
    if (!zone) return;
    const maxR = 38;

    const updateKnob = (dx: number, dy: number) => {
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const nx = dist > 0.001 ? (dx / dist) * (clamped / maxR) : 0;
      const ny = dist > 0.001 ? (dy / dist) * (clamped / maxR) : 0;
      this.joyVec.x = Math.hypot(nx, ny) < 0.14 ? 0 : nx;
      this.joyVec.y = Math.hypot(nx, ny) < 0.14 ? 0 : ny;
      if (this.joyKnobEl) {
        this.joyKnobEl.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
      }
    };

    zone.addEventListener('pointerdown', (e) => {
      if (this.activePanel || this.archiveOpen) return;
      e.preventDefault();
      this.audio.unlock();
      this.joyPointerId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const rect = zone.querySelector('.lmw-joy-base')!.getBoundingClientRect();
      this.joyOrigin = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
      updateKnob(e.clientX - this.joyOrigin.x, e.clientY - this.joyOrigin.y);
    });

    zone.addEventListener('pointermove', (e) => {
      if (this.joyPointerId !== e.pointerId) return;
      e.preventDefault();
      updateKnob(e.clientX - this.joyOrigin.x, e.clientY - this.joyOrigin.y);
    });

    const endJoy = (e: PointerEvent) => {
      if (this.joyPointerId !== e.pointerId) return;
      this.joyPointerId = null;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      if (this.joyKnobEl) {
        this.joyKnobEl.style.transform = 'translate(0px, 0px)';
      }
    };
    zone.addEventListener('pointerup', endJoy);
    zone.addEventListener('pointercancel', endJoy);
  }

  // ===== Puzzle & Archive Modals (Reusing existing lm-* design system) =====
  private renderModal(): void {
    if (this.archiveOpen) {
      this.modalLayer.classList.remove('hidden');
      this.modalLayer.innerHTML = this.buildArchiveModalHtml();
      this.bindArchiveEvents();
      return;
    }

    if (!this.activePanel) {
      this.modalLayer.classList.add('hidden');
      this.modalLayer.innerHTML = '';
      return;
    }

    this.modalLayer.classList.remove('hidden');
    let bodyHtml = '';
    switch (this.activePanel) {
      case 'clock':
        bodyHtml = this.buildClockPanel();
        break;
      case 'xuan':
        bodyHtml = this.buildXuanPanel();
        break;
      case 'abacus':
        bodyHtml = this.buildAbacusPanel();
        break;
      case 'pantun':
        bodyHtml = this.buildPantunPanel();
        break;
      case 'coffee':
        bodyHtml = this.buildCoffeePanel();
        break;
      case 'teak':
        bodyHtml = this.buildTeakPanel();
        break;
      case 'wayang':
        bodyHtml = this.buildWayangPanel();
        break;
      case 'curtain':
        bodyHtml = this.buildCurtainPanel();
        break;
      case 'bookshelf':
        bodyHtml = this.buildBookshelfPanel();
        break;
      case 'diary':
        bodyHtml = this.buildDiaryPanel();
        break;
      case 'altar':
        bodyHtml = this.buildAltarPanel();
        break;
    }
    this.modalLayer.innerHTML = `<div class="lm-panel-card ${this.activePanel === 'curtain' || this.activePanel === 'altar' ? 'wide' : ''}">${bodyHtml}</div>`;
    this.bindPanelEvents();
  }

  private panelHeader(title: string, badge?: string): string {
    return `
      <div class="lm-panel-head">
        <div>
          ${badge ? `<div class="lm-panel-badge">${badge}</div>` : ''}
          <h3>${title}</h3>
        </div>
        <button type="button" class="lm-panel-close" data-lmw-close-panel>✕</button>
      </div>
    `;
  }

  private hintBox(text: string): string {
    return `
      <div class="lm-hint-wrap">
        <button type="button" class="lm-hint-toggle" data-lmw-toggle-hint>
          💡 ${this.showHint ? tx('收起轻提示', 'Tutup Petunjuk') : tx('需要一点轻提示？', 'Butuh petunjuk kecil?')}
        </button>
        ${this.showHint ? `<div class="lm-hint-body">${text}</div>` : ''}
      </div>
    `;
  }

  private buildClockPanel(): string {
    return `
      ${this.panelHeader(tx('停摆的黄铜挂钟', 'Jam Dinding Kuningan yang Berhenti'), tx('正堂线索', 'Petunjuk Ruang Tengah'))}
      <div class="lm-flavor-art">
        <svg viewBox="0 0 180 180" class="lm-svg-clock">
          <circle cx="90" cy="90" r="74" fill="#1b1410" stroke="#c79e55" stroke-width="6"/>
          <circle cx="90" cy="90" r="64" fill="#f3e6cb" stroke="#7d5c2f" stroke-width="2"/>
          <text x="90" y="42" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">XII</text>
          <text x="142" y="95" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">III</text>
          <text x="90" y="148" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">VI</text>
          <text x="38" y="95" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">IX</text>
          <line x1="90" y1="90" x2="90" y2="128" stroke="#2f1e10" stroke-width="5" stroke-linecap="round" transform="rotate(22 90 90)"/>
          <line x1="90" y1="90" x2="46" y2="90" stroke="#2f1e10" stroke-width="3.5" stroke-linecap="round"/>
          <circle cx="90" cy="90" r="5" fill="#b48332"/>
        </svg>
      </div>
      <p class="lm-prose">${tx(
        '指针凝滞在一个雨暮时分，钟摆静止无声，但屋里依然飘荡着微弱的木质滴答回音。走到茶桌旁看看宣纸笺，它记录了对应的古时辰与拆字密码——或许该告诉后廊的拉蒂去转动她的柚木暗盒。',
        'Jarum jam berhenti di waktu senja berhujan. Hampiri meja untuk melihat Kertas Xuan yang menyimpan petunjuk bagi kotak kayu jati Ratri.'
      )}</p>
    `;
  }

  private buildXuanPanel(): string {
    return `
      ${this.panelHeader(tx(ACT1_XUAN_PAPER.titleZh, ACT1_XUAN_PAPER.titleId), tx('请念给拉蒂听', 'Sampaikan ke Ratri'))}
      <div class="lm-parchment">
        ${ACT1_XUAN_PAPER.riddles
          .map(
            (r) => `
          <div class="lm-riddle-row">
            <div class="lm-riddle-label">${r.labelZh}</div>
            <div class="lm-riddle-verse">${r.verseZh}</div>
            <div class="lm-riddle-hint">${r.hintZh}</div>
          </div>`
          )
          .join('')}
      </div>
      ${this.hintBox(tx('三项谜底分别对应拉蒂柚木暗盒上的「时针（傍晚 6 点）· 分针（45 分 / IX）· 符印（油灯）」。', 'Tiga petunjuk mengarah ke jam 6 sore, menit 45 (IX), dan lambang lentera.'))}
    `;
  }

  private buildAbacusPanel(): string {
    const rodNames = [tx('左梁', 'Kiri'), tx('中梁', 'Tengah'), tx('右梁', 'Kanan')];
    const rodsHtml = this.abacus
      .map((val, idx) => {
        const heavenDown = val >= 5;
        const earthCount = val % 5;
        return `
          <div class="lm-rod">
            <div class="lm-rod-name">${rodNames[idx]}</div>
            <div class="lm-rod-track">
              <div class="lm-rod-bar"></div>
              <button type="button" class="lm-bead heaven ${heavenDown ? 'active' : ''}" data-lmw-heaven="${idx}" title="+5 / -5"></button>
              <div class="lm-beam"></div>
              <div class="lm-earth-stack">
                ${[1, 2, 3, 4]
                  .map(
                    (b) =>
                      `<button type="button" class="lm-bead earth ${b <= earthCount ? 'active' : ''}" data-lmw-earth="${idx}:${b}" title="±1"></button>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="lm-rod-val">${val}</div>
          </div>
        `;
      })
      .join('');

    return `
      ${this.panelHeader(tx('八仙桌老式算盘', 'Sempoa Kayu Meja Tengah'), this.abacusSolved ? tx('✓ 已解锁', '✓ Terbuka') : tx('需要拉蒂 Pantun 线索', 'Butuh petunjuk Pantun'))}
      <p class="lm-prose-sm">${tx('梁上每珠计 5，梁下每珠计 1。点击算珠拨动；听听拉蒂那首印尼语情诗里的数字暗示吧。', 'Manik atas bernilai 5, manik bawah 1. Dengarkan petunjuk angka dari Pantun Cinta Ratri.')}</p>
      <div class="lm-abacus-frame ${this.abacusSolved ? 'solved' : ''}">${rodsHtml}</div>
      ${this.abacusSolved ? `<div class="lm-solved-pill">✨ ${tx('机括松动 · 算盘已停在「5 · 2 · 7」', 'Sempoa terbuka di 5 · 2 · 7')}</div>` : ''}
      ${this.hintBox(tx('Pantun 中的线索：一只手的手指数（5）· 一对灯盏（2）· 一周的天数（7）。', 'Satu tangan = 5 · sepasang = 2 · sepekan = 7.'))}
    `;
  }

  private buildPantunPanel(): string {
    return `
      ${this.panelHeader(tx(ACT1_PANTUN.titleZh, ACT1_PANTUN.titleId), tx('请破译后告知林砚秋', 'Sampaikan ke Lin Yanqiu'))}
      <div class="lm-parchment id-style">
        <div class="lm-pantun-lines">
          ${ACT1_PANTUN.lines.map((l) => `<p>${escapeLanternHtml(l)}</p>`).join('')}
        </div>
        <div class="lm-pantun-margin">✎ ${escapeLanternHtml(ACT1_PANTUN.marginNote)}</div>
      </div>
      <div class="lm-glossary-wrap">
        <button type="button" class="lm-hint-toggle" data-lmw-toggle-glossary>
          📖 ${this.showGlossary ? tx('收起小字典', 'Tutup Glosarium') : tx('印尼语小字典（不剧透数字）', 'Glosarium Kata (Tanpa Spoiler)')}
        </button>
        ${
          this.showGlossary
            ? `<ul class="lm-glossary-list">${ACT1_PANTUN.glossary
                .map((g) => `<li><b>${escapeLanternHtml(g.term)}</b>：${tx(g.zh, g.id)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>
      ${this.hintBox(tx('诗中暗含三位算盘数字：一掌手指（5）、成双（2）、一周日数（7）。', 'Tiga angka untuk sempoa Lin: 5, 2, dan 7.'))}
    `;
  }

  private buildCoffeePanel(): string {
    return `
      ${this.panelHeader(tx('黑咖啡与白茉莉', 'Kopi Hitam & Melati Putih'), tx('后廊气味线索', 'Nuansa Veranda'))}
      <p class="lm-prose">${tx(
        '藤椅旁的黑咖啡还冒着微弱热气，瓷碟边缘散落着刚摘的白茉莉。夜雨顺着香蕉叶滑落，窗外看不见人影，却仿佛有人刚替你点亮了这盏黄铜油灯。',
        'Kopi hitam di meja kayu masih mengepul tipis di samping kelopak melati segar. Seolah seseorang baru saja menyalakan lentera ini sebelum hujan deras turun.'
      )}</p>
    `;
  }

  private buildTeakPanel(): string {
    const minStr = String(this.dialMinute).padStart(2, '0');
    const todWord =
      this.dialHour >= 5 && this.dialHour <= 7
        ? 'Sore / Pagi'
        : this.dialHour >= 8 && this.dialHour <= 11
          ? 'Malam / Pagi'
          : 'Siang / Tengah';
    return `
      ${this.panelHeader(tx('雕花柚木暗盒', 'Kotak Rahasia Kayu Jati'), this.dialSolved ? tx('✓ 已解锁', '✓ Terbuka') : tx('需要林砚秋宣纸线索', 'Butuh petunjuk Kertas Xuan'))}
      <p class="lm-prose-sm">${tx('听取正堂宣纸上的十二时辰与拆字谜，拨动三环黄铜刻度。', 'Putar ketiga lingkaran kuningan sesuai teka-teki Kertas Xuan dari Lin.')}</p>
      <div class="lm-teak-box ${this.dialSolved ? 'solved' : ''}">
        <div class="lm-dial-col">
          <div class="lm-dial-label">${tx('外环 · 时辰', 'Jam (1–12)')}</div>
          <button type="button" class="lm-dial-arrow" data-lmw-dial="hour:1">▲</button>
          <div class="lm-dial-face">${this.dialHour}<span>${todWord}</span></div>
          <button type="button" class="lm-dial-arrow" data-lmw-dial="hour:-1">▼</button>
        </div>
        <div class="lm-dial-col">
          <div class="lm-dial-label">${tx('内环 · 刻数', 'Menit (00–55)')}</div>
          <button type="button" class="lm-dial-arrow" data-lmw-dial="minute:1">▲</button>
          <div class="lm-dial-face">${minStr}<span>×5m</span></div>
          <button type="button" class="lm-dial-arrow" data-lmw-dial="minute:-1">▼</button>
        </div>
      </div>
      <div class="lm-dial-label center">${tx('中枢 · 符印', 'Lambang Tengah')}</div>
      <div class="lm-icon-dial-row">
        ${ICON_DIAL_OPTIONS.map(
          (opt) => `
          <button type="button" class="lm-icon-dial-btn ${this.dialIcon === opt.id ? 'active' : ''}" data-lmw-dial-icon="${opt.id}">
            <span>${opt.icon}</span>
            <small>${tx(opt.zh, opt.idLabel)}</small>
          </button>`
        ).join('')}
      </div>
      ${this.dialSolved ? `<div class="lm-solved-pill">✨ ${tx('暗盒弹开 · 18:45 (酉时三刻) · 油灯符印', 'Kotak terbuka · 6 : 45 · Lentera')}</div>` : ''}
      ${this.hintBox(tx('宣纸拆字谜底：酉正（6 点）· 旭去日（九 = 45 分）· 火+丁（油灯）。', 'Petunjuk: Jam 6 · Menit 45 · Lentera.'))}
    `;
  }

  private renderWayangSvg(kind: LanternPuppetId, cls = ''): string {
    if (kind === 'gunungan') {
      return `
        <svg viewBox="0 0 120 150" class="lm-wayang-svg ${cls}">
          <path d="M60 12 L94 74 C104 94 98 118 82 128 L72 132 L72 142 L48 142 L48 132 L38 128 C22 118 16 94 26 74 Z" fill="currentColor"/>
          <path d="M60 30 L52 54 L68 54 Z M60 58 L40 86 L55 82 L60 98 L65 82 L80 86 Z" fill="rgba(255,220,145,0.42)"/>
          <circle cx="60" cy="112" r="9" fill="rgba(255,220,145,0.35)"/>
          <line x1="60" y1="142" x2="60" y2="150" stroke="currentColor" stroke-width="5"/>
        </svg>
      `;
    }
    if (kind === 'male') {
      return `
        <svg viewBox="0 0 120 150" class="lm-wayang-svg ${cls}">
          <path d="M58 18 C72 14 82 26 76 38 L84 48 L72 52 L82 64 C94 78 96 96 92 108 L78 106 L74 134 L60 134 L56 106 L40 120 L32 112 L48 92 L34 78 L42 66 L52 58 L44 46 C38 34 46 22 58 18 Z" fill="currentColor"/>
          <circle cx="62" cy="40" r="4" fill="rgba(255,220,145,0.5)"/>
          <path d="M50 72 L72 72 L64 96 Z" fill="rgba(255,220,145,0.32)"/>
          <line x1="28" y1="110" x2="22" y2="148" stroke="currentColor" stroke-width="3"/>
          <line x1="66" y1="132" x2="66" y2="150" stroke="currentColor" stroke-width="4"/>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 120 150" class="lm-wayang-svg ${cls}">
        <path d="M62 20 C74 20 82 32 76 44 L80 56 C90 70 86 98 76 130 L64 134 L58 112 L44 132 L36 124 C46 98 46 82 40 72 L30 78 L26 68 L44 56 L50 44 C46 32 52 20 62 20 Z" fill="currentColor"/>
        <circle cx="72" cy="30" r="6" fill="rgba(255,244,214,0.65)"/>
        <circle cx="58" cy="42" r="3.5" fill="rgba(255,220,145,0.48)"/>
        <path d="M54 70 L70 70 L66 104 L52 104 Z" fill="rgba(255,220,145,0.32)"/>
        <line x1="56" y1="130" x2="56" y2="150" stroke="currentColor" stroke-width="4"/>
      </svg>
    `;
  }

  private buildWayangPanel(): string {
    const slotLabels = [tx('第 1 盏 · 开场', 'Slot 1 · Pembuka'), tx('第 2 盏 · 入幕', 'Slot 2 · Masuk'), tx('第 3 盏 · 相逢', 'Slot 3 · Pertemuan')];
    const allPuppets: LanternPuppetId[] = ['gunungan', 'male', 'female'];
    return `
      ${this.panelHeader(tx('Wayang Kulit 皮影戏箱', 'Peti Wayang Kulit'), this.puppetsAligned ? tx('✓ 影迹已对齐', '✓ Bayangan Selaras') : tx('与白幕布实时同步', 'Tersinkron ke Layar Lin'))}
      <p class="lm-prose-sm">${tx(
        '传统爪哇皮影开场必有讲究。点选下方皮影偶，依次贴近油灯摆放；你的每一次移动都会实时投影在林砚秋那边的白幕布上。',
        'Pilih wayang lalu tempatkan di depan lentera sesuai urutan tradisi. Setiap gerakmu langsung terproyeksi ke layar putih Lin.'
      )}</p>
      <div class="lm-wayang-note">
        <em>“Dalam tradisi Wayang, gunung kehidupan selalu membuka layar sebelum perjalanan dan pertemuan dimulai.”</em>
      </div>

      <div class="lm-puppet-stage ${this.lampClose ? 'lamp-near' : ''}">
        ${[0, 1, 2]
          .map((i) => {
            const p = this.puppets[i];
            return `
            <button type="button" class="lm-puppet-slot ${p ? 'filled' : ''}" data-lmw-puppet-slot="${i}">
              <span class="lm-slot-tag">${slotLabels[i]}</span>
              ${p ? `${this.renderWayangSvg(p, 'in-slot')}<span class="lm-slot-name">${PUPPET_DEFS[p].shortTag}</span>` : `<span class="lm-slot-empty">${tx('点击置入', 'Ketuk')}</span>`}
            </button>`;
          })
          .join('')}
      </div>

      <div class="lm-puppet-tray">
        ${allPuppets
          .map((id) => {
            const used = this.puppets.includes(id);
            const active = this.selectedPuppetToPlace === id;
            return `
            <button type="button" class="lm-puppet-pick ${active ? 'selected' : ''} ${used ? 'placed' : ''}" data-lmw-puppet-pick="${id}">
              ${this.renderWayangSvg(id, 'in-tray')}
              <span>${tx(PUPPET_DEFS[id].nameZh, PUPPET_DEFS[id].nameId)}</span>
              <small>${tx(PUPPET_DEFS[id].roleNoteZh, PUPPET_DEFS[id].roleNoteId)}</small>
            </button>`;
          })
          .join('')}
      </div>

      ${this.puppetsAligned ? `<div class="lm-solved-pill">✨ ${tx('三影已按传统序位贴近油灯！请林砚秋走向屏风查看拼合汉字。', 'Bayangan telah selaras! Minta Lin membaca aksara di layar.')}</div>` : ''}
      ${this.hintBox(tx('正确顺序：第 1 盏 Gunungan 开场山偶 → 第 2 盏 男偶 → 第 3 盏 女偶。', 'Urutan benar: Gunungan → Wayang Pria → Wayang Wanita.'))}
    `;
  }

  private buildCurtainPanel(): string {
    const aligned = this.puppetsAligned;
    const p0 = this.puppets[0];
    const p1 = this.puppets[1];
    const p2 = this.puppets[2];
    const anyPlaced = Boolean(p0 || p1 || p2);

    const panelsHtml = [
      { p: p0, ink: '日', shadowRad: '木', full: '東', ok: p0 === 'gunungan', dir: tx('第一字', 'I') },
      { p: p1, ink: '宀', shadowRad: '寸', full: '守', ok: p1 === 'male', dir: tx('第二字', 'II') },
      { p: p2, ink: '日', shadowRad: '月', full: '明', ok: p2 === 'female', dir: tx('第三字', 'III') },
    ]
      .map((cell) => {
        const showMerged = aligned && cell.ok;
        return `
          <div class="lm-kelir-cell ${showMerged ? 'merged' : ''}">
            <div class="lm-kelir-tag">${cell.dir}</div>
            <div class="lm-kelir-figure ${cell.p ? 'lit' : ''} ${cell.p && !cell.ok ? 'skew' : ''}">
              ${cell.p ? this.renderWayangSvg(cell.p, 'shadow-cast') : `<div class="lm-kelir-wait">…</div>`}
              <span class="lm-ink-radical">${cell.ink}</span>
              ${showMerged ? `<span class="lm-merged-char">${cell.full}</span>` : cell.p && cell.ok ? `<span class="lm-shadow-radical">${cell.shadowRad}</span>` : ''}
            </div>
            <div class="lm-kelir-caption">
              ${showMerged ? tx(`墨影合为「${cell.full}」`, `Menyatu: ${cell.full}`) : cell.p ? (cell.ok ? tx('影位渐合…', 'Hampir selaras…') : tx('影迹错位', 'Belum selaras')) : tx('待皮影入幕', 'Menunggu wayang')}
            </div>
          </div>`;
      })
      .join('');

    const handSvg = this.thirdHandActive
      ? `
        <div class="lm-third-hand-overlay">
          <svg viewBox="0 0 260 120" class="lm-hand-svg">
            <path d="M260 72 C226 68 198 62 174 56 L138 46 C130 44 126 52 134 56 L160 64 L118 60 C110 59 109 68 117 70 L156 75 L126 76 C118 77 119 85 127 86 L158 86 L142 92 C136 95 139 102 146 100 L196 92 C222 92 242 96 260 100 Z" fill="rgba(28,16,9,0.78)"/>
          </svg>
          <div class="lm-lamp-push-bloom"></div>
        </div>
      `
      : '';

    return `
      ${this.panelHeader(tx('白幕布实时投影', 'Proyeksi Layar Putih (Kelir)'), aligned ? tx('✓ 拼合完成', '✓ Selaras') : tx('实时接收后廊皮影', 'Siaran Langsung Veranda'))}
      <p class="lm-prose-sm">${
        aligned
          ? tx('三影与墙上残墨彻底咬合！记下这三字密码，走去右侧书柜暗格输入吧。', 'Ketiga bayangan telah menyatu sempurna dengan tinta dinding! Buka laci rak buku.')
          : anyPlaced
            ? tx('后廊已有皮影贴近油灯，但影迹与墙墨尚未对齐，请提醒拉蒂按传统开场顺序重排。', 'Ada bayangan di layar, namun belum selaras dengan tinta. Minta Ratri mengatur ulang urutan wayang.')
            : tx('白幕布一片静谧，请提醒拉蒂走到后廊皮影戏箱旁，将三偶按顺序贴近油灯。', 'Layar masih kosong. Minta Ratri menempatkan wayang di depan lentera.')
      }</p>

      <div class="lm-kelir-screen ${aligned ? 'aligned' : ''} ${this.thirdHandActive ? 'hand-moment' : ''}">
        ${panelsHtml}
        ${handSvg}
      </div>

      ${aligned && !this.bookshelfSolved ? `<div class="lm-panel-foot-cta"><button type="button" class="lm-btn-gold" data-lmw-jump-panel="bookshelf">🗄️ ${tx('前往书柜暗格输入密码', 'Buka Laci Rahasia')}</button></div>` : ''}
    `;
  }

  private buildBookshelfPanel(): string {
    return `
      ${this.panelHeader(tx('书柜三字暗格锁', 'Kunci Laci Rak Buku'), this.bookshelfSolved ? tx('✓ 已打开', '✓ Terbuka') : tx('读取白幕布拼合字', 'Dari Layar Kelir'))}
      <p class="lm-prose-sm">${tx('转动三枚木轮，对齐白幕布上由皮影与残墨拼合出的三个汉字。', 'Putar roda kayu sesuai tiga aksara yang menyatu di layar kelir.')}</p>
      <div class="lm-tumbler-row">
        ${[0, 1, 2]
          .map(
            (i) => `
          <div class="lm-tumbler">
            <button type="button" class="lm-dial-arrow" data-lmw-book="${i}:-1">▲</button>
            <div class="lm-tumbler-face">${this.bookshelfChars[i]}</div>
            <button type="button" class="lm-dial-arrow" data-lmw-book="${i}:1">▼</button>
          </div>`
          )
          .join('')}
      </div>
      <div class="lm-panel-foot-cta">
        <button type="button" class="lm-btn-gold" data-lmw-unlock-book>🔑 ${tx('轻推暗格机括', 'Buka Laci')}</button>
      </div>
      ${this.hintBox(tx('三字谜底：东 · 守 · 明（需拉蒂先按 Gunungan → 男偶 → 女偶 排好皮影）。', 'Tiga aksara: 东 · 守 · 明.'))}
    `;
  }

  private buildDiaryPanel(): string {
    return `
      ${this.panelHeader(tx(DIARY_FRAGMENT.titleZh, DIARY_FRAGMENT.titleId), tx('书柜暗格遗物', 'Temuan Laci'))}
      <div class="lm-parchment diary">
        <p class="lm-diary-cn">${DIARY_FRAGMENT.cnLine}</p>
        <p class="lm-diary-id">${escapeLanternHtml(DIARY_FRAGMENT.idLine)}</p>
        <div class="lm-diary-sign">${tx(DIARY_FRAGMENT.signZh, DIARY_FRAGMENT.signId)}</div>
      </div>
      <div class="lm-keepsake-gain">
        <span>🍵 ${tx('岩茶饼（正堂）', 'Kue Teh Batu')}</span>
        <span>🧣 ${tx('蜡染布（后廊）', 'Kain Batik')}</span>
        <span>🎭 ${tx('定制皮影（后廊）', 'Wayang Khusus')}</span>
      </div>
      ${
        this.act < 3
          ? `<div class="lm-panel-foot-cta"><button type="button" class="lm-btn-gold" data-lmw-go-act3>🧭 ${tx('步入第三幕 · 中央五方机关台', 'Lanjut ke Babak III')}</button></div>`
          : ''
      }
    `;
  }

  private buildAltarPanel(): string {
    const isCn = this.viewRole === 'cn';
    const allIds = Object.keys(LANTERN_KEEPSAKES) as LanternKeepsakeId[];
    const placedValues = Object.values(this.altarSlots).filter(Boolean) as LanternKeepsakeId[];
    const myTray = allIds.filter((id) => LANTERN_KEEPSAKES[id].owner === this.viewRole);
    const filledCount = placedValues.length;

    const slotByPos = (pos: LanternDirectionId) => ALTAR_SLOTS.find((s) => s.direction === pos)!;
    const renderSlot = (pos: LanternDirectionId) => {
      const s = slotByPos(pos);
      const itemId = this.altarSlots[pos] ?? null;
      const item = itemId ? LANTERN_KEEPSAKES[itemId] : null;
      const isWrong = this.wrongAltarDirs.includes(pos);
      return `
        <button type="button" class="lm-altar-slot pos-${pos} ${item ? 'filled' : ''} ${isWrong ? 'wrong' : ''}"
          style="--slot-tint:${s.cnColorHex}" data-lmw-altar-slot="${pos}">
          <span class="lm-slot-head">${isCn ? s.cnLabel : s.pasaran}</span>
          <span class="lm-slot-sub">${isCn ? s.cnSub : s.idDir}</span>
          <span class="lm-slot-item">
            ${item ? `<em>${item.icon}</em><small>${tx(item.nameZh, item.nameId)}</small>` : `<small class="muted">${tx('空槽位', 'Kosong')}</small>`}
          </span>
        </button>`;
    };

    const refScrollHtml = isCn
      ? `
        <div class="lm-ref-scroll">
          <div class="lm-ref-title">📜 ${tx('《五行五方与信物诗签》（仅正堂可见）', 'Gulungan Lima Unsur (Hanya Ruang Tengah)')}</div>
          <div class="lm-ref-grid">
            ${allIds
              .map((id) => {
                const k = LANTERN_KEEPSAKES[id];
                return `<div class="lm-ref-row">${k.icon} <b>${k.nameZh}</b> → ${k.colorZh}${k.elementZh}（${k.poemZh}）</div>`;
              })
              .join('')}
          </div>
        </div>
      `
      : `
        <div class="lm-ref-scroll">
          <div class="lm-ref-title">📜 ${tx('《Kiblat Papat Lima Pancer 古历图》（仅后廊可见）', 'Primbon Kiblat Papat Lima Pancer (Hanya Veranda)')}</div>
          <div class="lm-ref-grid">
            ${ALTAR_SLOTS.map(
              (s) => `<div class="lm-ref-row"><b>${s.pasaran}</b> → ${s.idDir}（${s.idMean}）</div>`
            ).join('')}
          </div>
        </div>
      `;

    return `
      ${this.panelHeader(
        isCn ? tx('中央五方机关台 · 五行', 'Meja Lima Arah · 五行') : tx('中央五方机关台 · Pasaran', 'Meja Lima Arah · Pasaran'),
        tx(`已置入 ${filledCount}/5`, `Terisi ${filledCount}/5`)
      )}
      <p class="lm-prose-sm">${tx(
        '双方持有各自找到的定情信物。请先点选下方信物，再轻触对应的罗盘槽位；与伙伴对照「五行五方 × Kiblat Papat Lima Pancer」归位后共同点灯！',
        'Pilih kenangan milikmu lalu ketuk slot arah yang tepat bersama partner sesuai lima unsur & kalender Pasaran!'
      )}</p>

      <div class="lm-altar-compass">
        ${renderSlot('north')}
        ${renderSlot('west')}
        ${renderSlot('center')}
        ${renderSlot('east')}
        ${renderSlot('south')}
      </div>

      <div class="lm-tray-label">${isCn ? tx('林砚秋持有的信物', 'Kenangan Lin Yanqiu') : tx('拉蒂持有的信物', 'Kenangan Ratri')}</div>
      <div class="lm-keepsake-tray">
        ${myTray
          .map((id) => {
            const k = LANTERN_KEEPSAKES[id];
            const placed = placedValues.includes(id);
            const selected = this.selectedKeepsake === id;
            return `
            <button type="button" class="lm-ks-chip ${selected ? 'selected' : ''} ${placed ? 'placed' : ''}" data-lmw-ks="${id}">
              <span>${k.icon}</span>
              <b>${tx(k.nameZh, k.nameId)}</b>
              <small>${placed ? tx('已放置', 'Terpasang') : tx('点选放置', 'Pilih')}</small>
            </button>`;
          })
          .join('')}
      </div>

      ${refScrollHtml}

      <div class="lm-panel-foot-cta">
        <button type="button" class="lm-btn-gold" ${filledCount < 5 ? 'disabled' : ''} data-lmw-ignite>
          🕯️ ${filledCount < 5 ? tx(`需先放满 5 件信物 (${filledCount}/5)`, `Isi 5 slot dahulu (${filledCount}/5)`) : tx('点亮五方守夜灯 · 打开庭院大门', 'Nyalakan Lentera & Buka Pintu')}
        </button>
      </div>

      ${this.hintBox(tx('对照：东青木·Legi=白茉莉，南赤火·Pahing=定制皮影，西白金·Pon=旧怀表，北黑水·Wage=岩茶饼，中黄土·Kliwon=蜡染布。', 'Timur/Legi=Melati, Selatan/Pahing=Wayang, Barat/Pon=Jam, Utara/Wage=Teh, Tengah/Kliwon=Batik.'))}
    `;
  }

  private buildArchiveModalHtml(): string {
    const lang = this.archiveLang;
    const pick = (zh: string, id: string) =>
      lang === 'zh' ? zh : lang === 'id' ? id : `${zh}<span class="lm-bi-sub">${id}</span>`;
    const dateFmt = formatCompletionDate(this.completedAt ?? Date.now());
    const p1Name = this.hooks.getLocalName();
    const p2Name = this.isOnline() ? this.hooks.getPartnerName() : tx('单人双视角全通关', 'Solo Dua Perspektif');

    let pageContent = '';
    if (this.archivePage === 0) {
      const lin = CHARACTER_CARDS.lin;
      const ratri = CHARACTER_CARDS.ratri;
      pageContent = `
        <div class="lm-id-cards-grid">
          <div class="lm-id-card">
            <div class="lm-id-photo"><img src="${lin.image}" alt="Lin Yanqiu" /></div>
            <div class="lm-id-info">
              <div class="lm-id-name">${pick(lin.nameZh, lin.nameId)}</div>
              <div class="lm-id-epithet">${pick(lin.epithetZh, lin.epithetId)}</div>
              <div class="lm-id-row"><span>${tx('籍贯', 'Asal')}</span><b>${pick(lin.originZh, lin.originId)}</b></div>
              <div class="lm-id-row"><span>${tx('信物', 'Kenangan')}</span><b>${pick(lin.keepsakesZh, lin.keepsakesId)}</b></div>
              <blockquote class="lm-id-promise">${pick(lin.promiseZh, lin.promiseId)}</blockquote>
            </div>
          </div>

          <div class="lm-id-card">
            <div class="lm-id-photo"><img src="${ratri.image}" alt="Ratri" /></div>
            <div class="lm-id-info">
              <div class="lm-id-name">${pick(ratri.nameZh, ratri.nameId)}</div>
              <div class="lm-id-epithet">${pick(ratri.epithetZh, ratri.epithetId)}</div>
              <div class="lm-id-row"><span>${tx('籍贯', 'Asal')}</span><b>${pick(ratri.originZh, ratri.originId)}</b></div>
              <div class="lm-id-row"><span>${tx('信物', 'Kenangan')}</span><b>${pick(ratri.keepsakesZh, ratri.keepsakesId)}</b></div>
              <blockquote class="lm-id-promise">${pick(ratri.promiseZh, ratri.promiseId)}</blockquote>
            </div>
          </div>
        </div>
      `;
    } else if (this.archivePage === 1) {
      pageContent = `
        <div class="lm-retro-list">
          ${ARCHIVE_RETROSPECTIVE.map(
            (item) => `
            <div class="lm-retro-item">
              <div class="lm-retro-head">
                <strong>${pick(item.actLabelZh, item.actLabelId)}</strong>
                <span class="lm-retro-code">${escapeLanternHtml(item.codeBadge)}</span>
              </div>
              <p>${pick(item.storyZh, item.storyId)}</p>
            </div>`
          ).join('')}
        </div>
      `;
    } else {
      pageContent = `
        <div class="lm-commem-page">
          <div class="lm-commem-crest">
            <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
              <defs>
                <radialGradient id="lmwCrestGlow" cx="50%" cy="46%" r="50%">
                  <stop offset="0%" stop-color="#ffe7a0" stop-opacity="0.95"/>
                  <stop offset="55%" stop-color="#e59e3c" stop-opacity="0.35"/>
                  <stop offset="100%" stop-color="#e59e3c" stop-opacity="0"/>
                </radialGradient>
              </defs>
              <circle cx="32" cy="30" r="26" fill="url(#lmwCrestGlow)"/>
              <path d="M24 14 H40 L37 22 H27 Z" fill="#8d6229"/>
              <path d="M27 22 C21 29 21 39 26 44 H38 C43 39 43 29 37 22 Z" fill="rgba(255,244,210,0.68)" stroke="#9e6d2c" stroke-width="2"/>
              <path d="M32 27 C36 32 36 37 32 40 C28 37 28 32 32 27 Z" fill="#f3a63b"/>
              <path d="M32 31 C34 34 34 37 32 38.5 C30 37 30 34 32 31 Z" fill="#fff6cf"/>
              <rect x="23" y="44" width="18" height="6" rx="2" fill="#9c6c2d"/>
              <rect x="19" y="50" width="26" height="5" rx="2.5" fill="#6f481a"/>
            </svg>
          </div>
          <h4>${pick('雨夜终霁 · 庭院重逢', 'Malam Usai · Bertemu di Halaman')}</h4>
          <p class="lm-commem-sub">${pick('谨此记录，两位守灯人提灯漫步并点亮了这座南洋旧宅，在清晨阳光中重逢。', 'Tercatat bahwa dua penjaga telah menyalakan kembali lentera rumah tua ini.')}</p>
          <div class="lm-commem-meta">
            <div><span>${tx('通关日期', 'Tanggal')}</span><b>${lang === 'id' ? dateFmt.id : lang === 'zh' ? dateFmt.zh : `${dateFmt.zh} · ${dateFmt.id}`}</b></div>
            <div><span>${tx('守灯伙伴', 'Penjaga')}</span><b>${escapeLanternHtml(p1Name)} × ${escapeLanternHtml(p2Name)}</b></div>
          </div>
          <div class="lm-wax-stamp">
            <div>已为旧宅点亮守夜灯 · 漫步典藏</div>
            <small>Lentera Telah Dinyalakan · 1927</small>
          </div>
        </div>
      `;
    }

    return `
      <div class="lm-archive-folio">
        <div class="lm-archive-head">
          <div>
            <div class="lm-panel-badge">📖 ${tx('通关典藏', 'Arsip Kenangan')}</div>
            <h3>${tx('百年羁绊档案 · Arsip Ikatan Seratus Tahun', 'Arsip Ikatan Seratus Tahun')}</h3>
          </div>
          <div class="lm-archive-head-right">
            <div class="lm-lang-pills">
              <button type="button" class="${lang === 'zh' ? 'active' : ''}" data-lmw-arch-lang="zh">中</button>
              <button type="button" class="${lang === 'id' ? 'active' : ''}" data-lmw-arch-lang="id">ID</button>
              <button type="button" class="${lang === 'bi' ? 'active' : ''}" data-lmw-arch-lang="bi">双语</button>
            </div>
            <button type="button" class="lm-panel-close" data-lmw-close-archive>✕</button>
          </div>
        </div>

        <div class="lm-archive-tabs">
          <button type="button" class="${this.archivePage === 0 ? 'active' : ''}" data-lmw-arch-page="0">1. ${tx('人物身份卡', 'Kartu Tokoh')}</button>
          <button type="button" class="${this.archivePage === 1 ? 'active' : ''}" data-lmw-arch-page="1">2. ${tx('三幕暗号手记', 'Catatan Tiga Babak')}</button>
          <button type="button" class="${this.archivePage === 2 ? 'active' : ''}" data-lmw-arch-page="2">3. ${tx('通关纪念页', 'Halaman Peringatan')}</button>
        </div>

        <div class="lm-archive-body">${pageContent}</div>

        <div class="lm-archive-foot">
          <button type="button" class="lm-btn-ghost" ${this.archivePage === 0 ? 'disabled' : ''} data-lmw-arch-step="-1">← ${tx('上一页', 'Sebelumnya')}</button>
          <span class="lm-page-ind">${this.archivePage + 1} / 3</span>
          ${
            this.archivePage < 2
              ? `<button type="button" class="lm-btn-gold" data-lmw-arch-step="1">${tx('下一页', 'Berikutnya')} →</button>`
              : `<button type="button" class="lm-btn-gold" data-lmw-close-archive>🌅 ${tx('回到清晨庭院漫步', 'Kembali Berjalan di Halaman')}</button>`
          }
        </div>
      </div>
    `;
  }

  private bindPanelEvents(): void {
    this.modalLayer.querySelector('[data-lmw-close-panel]')?.addEventListener('click', () => {
      this.activePanel = null;
      this.showHint = false;
      this.renderModal();
    });
    this.modalLayer.querySelector('[data-lmw-toggle-hint]')?.addEventListener('click', () => {
      this.showHint = !this.showHint;
      this.renderModal();
    });
    this.modalLayer.querySelector('[data-lmw-toggle-glossary]')?.addEventListener('click', () => {
      this.showGlossary = !this.showGlossary;
      this.renderModal();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-heaven]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleHeavenBead(Number(btn.dataset.lmwHeaven)));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-earth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [r, b] = btn.dataset.lmwEarth!.split(':').map(Number);
        this.clickEarthBead(r, b);
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-dial]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [part, delta] = btn.dataset.lmwDial!.split(':');
        this.stepTeakDial(part as 'hour' | 'minute', Number(delta));
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-dial-icon]').forEach((btn) => {
      btn.addEventListener('click', () => this.pickTeakIcon(btn.dataset.lmwDialIcon as LanternIconDialId));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-puppet-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        const id = btn.dataset.lmwPuppetPick as LanternPuppetId;
        this.selectedPuppetToPlace = this.selectedPuppetToPlace === id ? null : id;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-puppet-slot]').forEach((btn) => {
      btn.addEventListener('click', () => this.clickPuppetSlot(Number(btn.dataset.lmwPuppetSlot)));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [i, d] = btn.dataset.lmwBook!.split(':').map(Number);
        this.stepBookshelfChar(i, d);
      });
    });
    this.modalLayer.querySelector('[data-lmw-unlock-book]')?.addEventListener('click', () => this.tryUnlockBookshelf());
    this.modalLayer.querySelector('[data-lmw-jump-panel]')?.addEventListener('click', (e) => {
      const target = (e.currentTarget as HTMLButtonElement).dataset.lmwJumpPanel as ActivePanel;
      this.activePanel = target;
      this.showHint = false;
      this.renderModal();
    });
    this.modalLayer.querySelector('[data-lmw-go-act3]')?.addEventListener('click', () => this.enterAct3FromDiary());
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-ks]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        const id = btn.dataset.lmwKs as LanternKeepsakeId;
        this.selectedKeepsake = this.selectedKeepsake === id ? null : id;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-altar-slot]').forEach((btn) => {
      btn.addEventListener('click', () => this.clickAltarSlot(btn.dataset.lmwAltarSlot as LanternDirectionId));
    });
    this.modalLayer.querySelector('[data-lmw-ignite]')?.addEventListener('click', () => this.tryIgniteAltar());
  }

  private bindArchiveEvents(): void {
    this.modalLayer.querySelectorAll('[data-lmw-close-archive]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.archiveOpen = false;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-arch-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        this.archiveLang = btn.dataset.lmwArchLang as ArchiveLang;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-arch-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        this.archivePage = Number(btn.dataset.lmwArchPage) as 0 | 1 | 2;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lmw-arch-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        const next = Math.max(0, Math.min(2, this.archivePage + Number(btn.dataset.lmwArchStep)));
        this.archivePage = next as 0 | 1 | 2;
        this.renderModal();
      });
    });
  }

  // ===== Canvas Sizing, Physics Step, and Full Layered Rendering =====
  private seedParticles(): void {
    this.raindrops = Array.from({ length: 105 }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 820,
      len: 14 + Math.random() * 24,
      speed: 440 + Math.random() * 340,
      alpha: 0.14 + Math.random() * 0.24,
    }));
    this.motes = Array.from({ length: 40 }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 820,
      r: 1.4 + Math.random() * 2.8,
      vx: (Math.random() - 0.5) * 18,
      vy: -10 - Math.random() * 18,
      alpha: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvasW = Math.max(320, window.innerWidth);
    this.canvasH = Math.max(240, window.innerHeight);

    this.sceneCanvas.width = Math.floor(this.canvasW * dpr);
    this.sceneCanvas.height = Math.floor(this.canvasH * dpr);
    this.sceneCanvas.style.width = `${this.canvasW}px`;
    this.sceneCanvas.style.height = `${this.canvasH}px`;
    this.sceneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Half-resolution offscreen lighting canvas for silky 60fps lantern gradients
    this.lightCanvas.width = Math.max(160, Math.floor(this.canvasW * 0.5));
    this.lightCanvas.height = Math.max(120, Math.floor(this.canvasH * 0.5));
  }

  private startRaf(): void {
    if (this.rafId !== null) return;
    this.lastRafMs = performance.now();
    const tick = (now: number) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastRafMs) / 1000));
      this.lastRafMs = now;
      this.stepSimulation(dt, now / 1000);
      this.renderScene(dt, now / 1000);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private stepSimulation(dt: number, _tSec: number): void {
    if (this.phase !== 'playing') return;

    const myRole = this.getControlledRole();
    const partnerRole = this.getPartnerRole();
    const room = this.getCurrentRoom();
    const me = this.actors[myRole];
    me.room = room;

    // 1. Gather movement vector (PC keyboard + Mobile joystick)
    let vx = 0;
    let vy = 0;
    if (!this.activePanel && !this.archiveOpen) {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) vx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) vx += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) vy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) vy += 1;

      if (Math.hypot(this.joyVec.x, this.joyVec.y) > 0.05) {
        vx += this.joyVec.x;
        vy += this.joyVec.y;
      }
    }

    const mag = Math.hypot(vx, vy);
    if (mag > 0.05) {
      const normScale = mag > 1 ? 1 / mag : 1;
      const mvx = vx * normScale;
      const mvy = vy * normScale;
      // Perspective-friendly walk speeds (normalized 16:9 units/sec)
      const speedX = 0.21;
      const speedY = 0.145;
      const nextX = me.x + mvx * speedX * dt;
      const nextY = me.y + mvy * speedY * dt;

      // Axis-separated sliding collision
      if (!isPointBlocked(room, nextX, me.y)) {
        me.x = nextX;
      }
      if (!isPointBlocked(room, me.x, nextY)) {
        me.y = nextY;
      }

      me.dir = vectorToDir8(mvx, mvy, me.dir);
      me.moving = true;
      me.walkPhase = (me.walkPhase + dt * 7.8) % 4;
    } else {
      me.moving = false;
      me.walkPhase = 0;
    }

    // 2. Interpolate remote partner in online mode
    if (this.isOnline() && this.remoteTarget.hasData) {
      const partner = this.actors[partnerRole];
      const blend = Math.min(1, dt * 14);
      partner.x += (this.remoteTarget.x - partner.x) * blend;
      partner.y += (this.remoteTarget.y - partner.y) * blend;
      partner.dir = this.remoteTarget.dir;
      partner.room = this.remoteTarget.room;
      const stale = performance.now() - this.remoteTarget.lastAt > 450;
      partner.moving = this.remoteTarget.moving && !stale;
      if (partner.moving) {
        partner.walkPhase = (partner.walkPhase + dt * 7.8) % 4;
      } else {
        partner.walkPhase = 0;
      }
    }

    // 3. Broadcast local position smoothly when online
    this.broadcastLocalPosition(false);

    // 4. Morning reunion heart sparkles when the two avatars walk close together!
    if (this.act === 4) {
      const p1 = this.actors.cn;
      const p2 = this.actors.id;
      const dist = Math.hypot((p1.x - p2.x) * 1.6, p1.y - p2.y);
      this.reunionHeartCooldown = Math.max(0, this.reunionHeartCooldown - dt);
      if (dist < 0.14 && this.reunionHeartCooldown <= 0) {
        this.reunionHeartCooldown = 0.55;
        this.reunionHearts.push({
          x: (p1.x + p2.x) * 0.5 + (Math.random() - 0.5) * 0.03,
          y: Math.min(p1.y, p2.y) - 0.1,
          vy: -0.055 - Math.random() * 0.02,
          life: 1.5,
          maxLife: 1.5,
        });
      }
      for (let i = this.reunionHearts.length - 1; i >= 0; i--) {
        const h = this.reunionHearts[i];
        h.y += h.vy * dt;
        h.life -= dt;
        if (h.life <= 0) this.reunionHearts.splice(i, 1);
      }
    }

    // 5. Find nearest interactable clue object
    const spots = this.getInteractablesForCurrentState();
    let best: WalkInteractable | null = null;
    let bestDist = Infinity;
    for (const spot of spots) {
      // Weighted distance accounting for 16:9 aspect ratio
      const dx = (me.x - spot.triggerX) * 1.35;
      const dy = me.y - spot.triggerY;
      const d = Math.hypot(dx, dy);
      if (d <= spot.radius && d < bestDist) {
        best = spot;
        bestDist = d;
      }
    }
    this.nearestInteractable = best;
  }

  private computeViewportTransform(dt: number): void {
    const room = this.getCurrentRoom();
    const img = this.bgImages[room];
    const natW = img && this.bgLoaded[room] && img.naturalWidth > 0 ? img.naturalWidth : 1600;
    const natH = img && this.bgLoaded[room] && img.naturalHeight > 0 ? img.naturalHeight : 900;

    const scale = Math.max(this.canvasW / natW, this.canvasH / natH);
    this.lastWorldW = natW * scale;
    this.lastWorldH = natH * scale;
    this.lastOffsetY = (this.canvasH - this.lastWorldH) * 0.5;

    if (this.lastWorldW <= this.canvasW + 2) {
      this.camOffsetX = (this.canvasW - this.lastWorldW) * 0.5;
      this.camInitialized = true;
    } else {
      const me = this.actors[this.getControlledRole()];
      const targetOffset = clamp(
        this.canvasW * 0.5 - me.x * this.lastWorldW,
        this.canvasW - this.lastWorldW,
        0
      );
      if (!this.camInitialized) {
        this.camOffsetX = targetOffset;
        this.camInitialized = true;
      } else {
        this.camOffsetX += (targetOffset - this.camOffsetX) * Math.min(1, dt * 8);
      }
    }
  }

  private normToScreen(nx: number, ny: number): { sx: number; sy: number } {
    return {
      sx: this.camOffsetX + nx * this.lastWorldW,
      sy: this.lastOffsetY + ny * this.lastWorldH,
    };
  }

  private renderScene(dt: number, tSec: number): void {
    this.computeViewportTransform(dt);
    const ctx = this.sceneCtx;
    const room = this.getCurrentRoom();
    const isEnding = this.act === 4;

    ctx.clearRect(0, 0, this.canvasW, this.canvasH);
    ctx.fillStyle = '#0d161b';
    ctx.fillRect(0, 0, this.canvasW, this.canvasH);

    // 1. Background artwork
    const img = this.bgImages[room];
    if (img && this.bgLoaded[room]) {
      ctx.save();
      ctx.filter = isEnding ? 'saturate(1.06) brightness(1.02)' : 'saturate(0.88) brightness(0.92) contrast(1.04)';
      ctx.drawImage(img, this.camOffsetX, this.lastOffsetY, this.lastWorldW, this.lastWorldH);
      ctx.restore();
    }

    if (this.phase === 'lobby') {
      this.drawAtmosphereParticles(ctx, dt, tSec, false);
      return;
    }

    const profiles = this.getAvatarProfiles();
    const myRole = this.getControlledRole();
    const partnerRole = this.getPartnerRole();

    // 2. Partner cross-screen silhouette behind the folding screen / veranda partition (Acts 1–3)
    let crossScreenGlowScreen: { sx: number; sy: number } | null = null;
    if (!isEnding) {
      crossScreenGlowScreen = this.drawCrossScreenPartnerSilhouette(
        ctx,
        room,
        this.actors[partnerRole],
        profiles[partnerRole],
        tSec
      );
    }

    // 3. Subtle diegetic sparkles on interactable clues so players can spot them naturally
    const spots = this.getInteractablesForCurrentState();
    this.drawClueMarkers(ctx, spots, tSec);

    // 4. Depth-sorted pixel avatars (in morning courtyard or same room: both avatars; in rain rooms: local avatar)
    const visibleRoles: LanternRole[] = isEnding ? ['cn', 'id'] : [myRole];
    if (!isEnding && this.actors[partnerRole].room === room && this.isOnline() && this.remoteTarget.hasData) {
      visibleRoles.push(partnerRole);
    }
    visibleRoles.sort((a, b) => this.actors[a].y - this.actors[b].y);

    const lanternWorldPositions: Array<{ sx: number; sy: number; scale: number; isPrimary: boolean }> = [];
    for (const role of visibleRoles) {
      const actor = this.actors[role];
      const lanternPt = this.drawPixelAvatar(
        ctx,
        actor,
        profiles[role],
        !isEnding,
        tSec,
        role === myRole
      );
      if (lanternPt) {
        lanternWorldPositions.push({ ...lanternPt, isPrimary: role === myRole });
      }
    }

    // 5. Morning courtyard reunion heart sparkles
    if (isEnding && this.reunionHearts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '18px system-ui, sans-serif';
      for (const h of this.reunionHearts) {
        const pt = this.normToScreen(h.x, h.y);
        ctx.globalAlpha = clamp(h.life / h.maxLife, 0, 1);
        ctx.fillText('💛', pt.sx, pt.sy);
      }
      ctx.restore();
    }

    // 6. Subtle-horror cool cyan dark overlay + dynamic warm handheld lantern glow (Acts 1–3)
    if (!isEnding) {
      this.drawLanternLighting(ctx, room, lanternWorldPositions, crossScreenGlowScreen, tSec);
    }

    // 7. Rain streaks & warm lantern / sunrise dust motes
    this.drawAtmosphereParticles(ctx, dt, tSec, isEnding);

    // 8. Position floating [调查] bubble & bottom-right interact button
    this.syncInteractPromptUI();
  }

  private drawCrossScreenPartnerSilhouette(
    ctx: CanvasRenderingContext2D,
    currentRoom: WalkRoomId,
    partner: WalkerActor,
    profile: AvatarRenderProfile,
    tSec: number
  ): { sx: number; sy: number } | null {
    // Only project across the screen when partner is in the complementary room
    if (currentRoom === 'morning') return null;

    // Map partner's normalized X across the screen / lattice window
    const tX = clamp((partner.x - 0.1) / 0.82, 0, 1);
    const flicker = this.silenceFrozen ? 0.88 : 0.92 + 0.08 * Math.sin(tSec * 3.1 + 1.4);

    let projNormX: number;
    let projNormY: number;
    let clipRect: { x: number; y: number; w: number; h: number };

    if (currentRoom === 'cn') {
      // Carved folding screen in room-cn-rain.jpg spans x: 0.60..0.86, y: 0.29..0.77
      projNormX = 0.64 + tX * 0.19;
      projNormY = 0.67 + (partner.y - 0.8) * 0.16;
      const tl = this.normToScreen(0.605, 0.31);
      const br = this.normToScreen(0.86, 0.77);
      clipRect = { x: tl.sx, y: tl.sy, w: br.sx - tl.sx, h: br.sy - tl.sy };
    } else {
      // Back-left carved veranda lattice / doorway glimpse in room-id-rain.jpg
      projNormX = 0.36 + tX * 0.16;
      projNormY = 0.62 + (partner.y - 0.82) * 0.1;
      const tl = this.normToScreen(0.32, 0.35);
      const br = this.normToScreen(0.54, 0.66);
      clipRect = { x: tl.sx, y: tl.sy, w: br.sx - tl.sx, h: br.sy - tl.sy };
    }

    const pt = this.normToScreen(projNormX, projNormY);
    const scale = (this.lastWorldH / 760) * 0.82;
    const bob = partner.moving ? Math.abs(Math.sin(partner.walkPhase * Math.PI * 0.5)) * 3.5 : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx.clip();

    // Warm backlit lantern halo behind the partition
    const haloR = (currentRoom === 'cn' ? 88 : 66) * scale * flicker;
    const grad = ctx.createRadialGradient(pt.sx, pt.sy - 26 * scale, 4, pt.sx, pt.sy - 26 * scale, haloR);
    const intensity = this.act >= 2 ? 0.52 : 0.36;
    grad.addColorStop(0, `rgba(255, 212, 128, ${intensity * flicker})`);
    grad.addColorStop(0.5, `rgba(225, 146, 62, ${intensity * 0.45 * flicker})`);
    grad.addColorStop(1, 'rgba(225, 146, 62, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy - 26 * scale, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Soft dark pixel-ish silhouette of the partner walking behind the screen
    ctx.fillStyle = currentRoom === 'cn' ? 'rgba(28, 16, 10, 0.54)' : 'rgba(22, 16, 12, 0.42)';
    const sy = pt.sy - bob * scale;
    // Head
    ctx.beginPath();
    ctx.arc(pt.sx, sy - 46 * scale, 10.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    // Shoulders & torso
    ctx.beginPath();
    ctx.roundRect(pt.sx - 12 * scale, sy - 35 * scale, 24 * scale, 26 * scale, 8 * scale);
    ctx.fill();
    // Stepping legs
    const step = partner.moving ? Math.sin(partner.walkPhase * Math.PI) * 5 * scale : 0;
    ctx.fillRect(pt.sx - 8 * scale, sy - 11 * scale, 6 * scale, 13 * scale + step * 0.4);
    ctx.fillRect(pt.sx + 2 * scale, sy - 11 * scale, 6 * scale, 13 * scale - step * 0.4);

    // Held lantern dot on the silhouette
    const handDir = partner.dir.includes('W') ? -1 : 1;
    const lx = pt.sx + handDir * 15 * scale;
    const ly = sy - 23 * scale;
    ctx.fillStyle = `rgba(255, 232, 152, ${0.85 * flicker})`;
    ctx.beginPath();
    ctx.arc(lx, ly, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Subtle tiny name tag behind screen when online
    if (this.isOnline() && this.remoteTarget.hasData) {
      ctx.font = `600 ${Math.max(10, Math.round(11 * scale))}px "PingFang SC", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 232, 182, 0.78)';
      ctx.fillText(`🕯️ ${profile.label}`, pt.sx, sy - 62 * scale);
    }

    ctx.restore();
    return { sx: pt.sx, sy: pt.sy - 24 * scale };
  }

  private drawClueMarkers(ctx: CanvasRenderingContext2D, spots: WalkInteractable[], tSec: number): void {
    const scale = this.lastWorldH / 760;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const isNear = this.nearestInteractable?.id === s.id;
      const vPt = this.normToScreen(s.visualX, s.visualY);
      const pulse = 0.65 + 0.35 * Math.sin(tSec * 2.6 + i * 1.4);

      ctx.save();
      // Subtle floor ring at trigger area when near or glowing
      if (isNear) {
        const fPt = this.normToScreen(s.triggerX, s.triggerY);
        ctx.strokeStyle = 'rgba(255, 224, 148, 0.68)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(fPt.sx, fPt.sy, 26 * scale, 10 * scale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Soft warm glint over the clue object itself
      const r = (isNear ? 22 : s.glow ? 16 : 11) * scale;
      const g = ctx.createRadialGradient(vPt.sx, vPt.sy, 1, vPt.sx, vPt.sy, r);
      const col = s.done ? '138, 226, 168' : '255, 214, 128';
      g.addColorStop(0, `rgba(${col}, ${(isNear ? 0.72 : s.glow ? 0.48 : 0.28) * pulse})`);
      g.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(vPt.sx, vPt.sy, r, 0, Math.PI * 2);
      ctx.fill();

      // Tiny crisp diamond sparkle core
      ctx.fillStyle = s.done ? `rgba(190, 252, 210, ${0.8 * pulse})` : `rgba(255, 244, 206, ${0.82 * pulse})`;
      const cr = (isNear ? 4.2 : 2.8) * scale;
      ctx.beginPath();
      ctx.moveTo(vPt.sx, vPt.sy - cr);
      ctx.lineTo(vPt.sx + cr, vPt.sy);
      ctx.lineTo(vPt.sx, vPt.sy + cr);
      ctx.lineTo(vPt.sx - cr, vPt.sy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPixelAvatar(
    ctx: CanvasRenderingContext2D,
    actor: WalkerActor,
    profile: AvatarRenderProfile,
    carryLantern: boolean,
    tSec: number,
    isLocal: boolean
  ): { sx: number; sy: number; scale: number } {
    const pt = this.normToScreen(actor.x, actor.y);
    const depthT = clamp((actor.y - 0.65) / 0.31, 0, 1);
    const scale = (0.88 + depthT * 0.42) * (this.lastWorldH / 760);

    // 1. Grounded soft foot shadow
    ctx.save();
    ctx.fillStyle = this.act === 4 ? 'rgba(66, 40, 16, 0.28)' : 'rgba(4, 10, 14, 0.52)';
    ctx.beginPath();
    ctx.ellipse(pt.sx, pt.sy + 2 * scale, 19 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Real VILLIA baked walk sprite sheet (64x80 cells, 4 cols x 8 rows)
    const sheet = this.hooks.getPreviewSpriteCanvas?.(profile.character, profile.costume, profile.parts);
    const bob = actor.moving ? 0 : Math.sin(tSec * 3.1) * 0.9 * scale;
    const drawW = 64 * scale;
    const drawH = 80 * scale;
    const dx = Math.round(pt.sx - drawW * 0.5);
    const dy = Math.round(pt.sy - drawH + 9 * scale + bob);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (sheet) {
      const row = DIR_ROW_INDEX[actor.dir] ?? 0;
      const col = actor.moving ? Math.floor(actor.walkPhase) % 4 : 0;
      ctx.drawImage(sheet, col * 64, row * 80, 64, 80, dx, dy, drawW, drawH);

      // Optional mix-and-match pixel hat identical to villa renderer
      const resolvedParts = resolveOutfitParts(profile.costume, profile.parts);
      if (resolvedParts.hat !== 'none') {
        drawPixelHat(ctx, resolvedParts.hat, pt.sx, pt.sy - 65 * scale + bob, scale);
      }
    } else {
      // Graceful fallback capsule if sprite sheet is still loading
      ctx.fillStyle = profile.accent;
      ctx.beginPath();
      ctx.roundRect(pt.sx - 13 * scale, pt.sy - 52 * scale, 26 * scale, 52 * scale, 8 * scale);
      ctx.fill();
    }
    ctx.restore();

    // 3. Hand-held glowing pixel brass lantern (Acts 1–3)
    const facingLeft = actor.dir === 'W' || actor.dir === 'NW' || actor.dir === 'SW';
    const handSide = facingLeft ? -1 : 1;
    const walkSwing = actor.moving ? Math.sin(actor.walkPhase * Math.PI * 0.5) * 2.5 * scale : 0;
    const lx = pt.sx + handSide * 18 * scale + walkSwing * 0.4;
    const ly = pt.sy - 26 * scale + bob + Math.abs(walkSwing) * 0.4;

    if (carryLantern) {
      const flick = this.silenceFrozen ? 0.85 : 0.94 + 0.06 * Math.sin(tSec * 6.5);
      ctx.save();
      // Warm close bloom around the tiny brass lantern
      const bloom = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26 * scale * flick);
      bloom.addColorStop(0, 'rgba(255, 240, 178, 0.92)');
      bloom.addColorStop(0.42, 'rgba(248, 178, 76, 0.36)');
      bloom.addColorStop(1, 'rgba(248, 178, 76, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(lx, ly, 26 * scale * flick, 0, Math.PI * 2);
      ctx.fill();

      // Tiny crisp pixel brass lantern silhouette
      ctx.fillStyle = '#5e3d19';
      ctx.fillRect(lx - 4 * scale, ly - 7 * scale, 8 * scale, 2.5 * scale); // cap
      ctx.fillRect(lx - 4 * scale, ly + 4 * scale, 8 * scale, 2.5 * scale); // base
      ctx.fillStyle = '#ffdf88';
      ctx.fillRect(lx - 3.2 * scale, ly - 4.5 * scale, 6.4 * scale, 8.5 * scale); // warm glass
      ctx.fillStyle = '#fff9df';
      ctx.fillRect(lx - 1.5 * scale, ly - 2 * scale, 3 * scale, 4 * scale); // flame core
      ctx.restore();
    }

    // 4. Small crisp character name pill above head
    ctx.save();
    const fontSize = Math.max(10, Math.round(11.5 * Math.min(1.15, scale)));
    ctx.font = `700 ${fontSize}px "PingFang SC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const labelY = dy - 6 * scale;
    const textW = ctx.measureText(profile.label).width;
    const pillW = textW + 14;
    const pillH = fontSize + 7;
    ctx.fillStyle = isLocal ? 'rgba(22, 16, 12, 0.78)' : 'rgba(14, 30, 28, 0.78)';
    ctx.beginPath();
    ctx.roundRect(pt.sx - pillW * 0.5, labelY - pillH + 3, pillW, pillH, 9);
    ctx.fill();
    ctx.strokeStyle = profile.accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fff4dc';
    ctx.fillText(profile.label, pt.sx, labelY - 1.5);
    ctx.restore();

    return { sx: lx, sy: ly, scale };
  }

  private drawLanternLighting(
    ctx: CanvasRenderingContext2D,
    room: WalkRoomId,
    lanterns: Array<{ sx: number; sy: number; scale: number; isPrimary: boolean }>,
    crossScreenPt: { sx: number; sy: number } | null,
    tSec: number
  ): void {
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;
    const rx = lw / this.canvasW;
    const ry = lh / this.canvasH;
    const lctx = this.lightCtx;

    // Gentle non-strobe organic flame breathing
    const breath = this.silenceFrozen
      ? 0.92
      : 1 + 0.036 * Math.sin(tSec * 2.15) + 0.018 * Math.sin(tSec * 4.9 + 0.7);

    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);

    // Cool cyan-slate rain-night darkness veil (softens progressively across Acts 1 -> 3)
    const veilAlpha = this.act === 1 ? 0.76 : this.act === 2 ? 0.65 : 0.54;
    lctx.fillStyle = `rgba(6, 18, 27, ${veilAlpha})`;
    lctx.fillRect(0, 0, lw, lh);

    // Punch warm clear pools through the darkness
    lctx.globalCompositeOperation = 'destination-out';

    // A. Handheld player lantern pools
    for (const lp of lanterns) {
      const cx = lp.sx * rx;
      const cy = lp.sy * ry;
      const radius = (lp.isPrimary ? 265 : 210) * lp.scale * breath * rx;
      const g = lctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
      g.addColorStop(0.48, 'rgba(0, 0, 0, 0.72)');
      g.addColorStop(0.78, 'rgba(0, 0, 0, 0.25)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(cx, cy, radius, 0, Math.PI * 2);
      lctx.fill();
    }

    // B. Fixed room lantern soft ambient spill
    const roomLampNorm = room === 'cn' ? { x: 0.6, y: 0.22 } : { x: 0.35, y: 0.52 };
    const roomLampPt = this.normToScreen(roomLampNorm.x, roomLampNorm.y);
    const roomLampR = 175 * (this.lastWorldH / 760) * breath * rx;
    const rg = lctx.createRadialGradient(
      roomLampPt.sx * rx,
      roomLampPt.sy * ry,
      4,
      roomLampPt.sx * rx,
      roomLampPt.sy * ry,
      roomLampR
    );
    rg.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
    rg.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lctx.fillStyle = rg;
    lctx.beginPath();
    lctx.arc(roomLampPt.sx * rx, roomLampPt.sy * ry, roomLampR, 0, Math.PI * 2);
    lctx.fill();

    // C. Partner's warm lantern glow shining through the folding screen / lattice
    if (crossScreenPt) {
      const px = crossScreenPt.sx * rx;
      const py = crossScreenPt.sy * ry;
      const pr = (this.act >= 2 ? 175 : 135) * (this.lastWorldH / 760) * breath * rx;
      const pg = lctx.createRadialGradient(px, py, 4, px, py, pr);
      pg.addColorStop(0, this.act >= 2 ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.48)');
      pg.addColorStop(0.55, 'rgba(0, 0, 0, 0.2)');
      pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = pg;
      lctx.beginPath();
      lctx.arc(px, py, pr, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.restore();

    // Composite cool-darkness mask onto scene
    ctx.save();
    ctx.drawImage(this.lightCanvas, 0, 0, this.canvasW, this.canvasH);

    // Add warm amber-gold lantern light wash using screen blending
    ctx.globalCompositeOperation = 'screen';
    for (const lp of lanterns) {
      const r = (lp.isPrimary ? 235 : 185) * lp.scale * breath;
      const wg = ctx.createRadialGradient(lp.sx, lp.sy, 4, lp.sx, lp.sy, r);
      wg.addColorStop(0, 'rgba(255, 208, 118, 0.34)');
      wg.addColorStop(0.42, 'rgba(232, 152, 62, 0.14)');
      wg.addColorStop(1, 'rgba(232, 152, 62, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(lp.sx, lp.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (crossScreenPt) {
      const pr = (this.act >= 2 ? 155 : 110) * (this.lastWorldH / 760) * breath;
      const pg = ctx.createRadialGradient(crossScreenPt.sx, crossScreenPt.sy, 4, crossScreenPt.sx, crossScreenPt.sy, pr);
      pg.addColorStop(0, this.act >= 2 ? 'rgba(255, 198, 108, 0.28)' : 'rgba(255, 188, 96, 0.18)');
      pg.addColorStop(1, 'rgba(255, 188, 96, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(crossScreenPt.sx, crossScreenPt.sy, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAtmosphereParticles(ctx: CanvasRenderingContext2D, dt: number, t: number, isEnding: boolean): void {
    const speedScale = this.silenceFrozen ? 0.04 : 1;

    if (!isEnding) {
      ctx.save();
      ctx.lineWidth = 1.05;
      for (const drop of this.raindrops) {
        drop.x -= drop.speed * 0.22 * dt * speedScale;
        drop.y += drop.speed * dt * speedScale;
        if (drop.y > this.canvasH + 30) {
          drop.y = -30 - Math.random() * 120;
          drop.x = Math.random() * (this.canvasW + 220);
        }
        if (drop.x < -40) drop.x = this.canvasW + 40;

        ctx.strokeStyle = `rgba(195, 228, 240, ${drop.alpha * (this.silenceFrozen ? 0.45 : 0.82)})`;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(t * 0.8 + m.phase) * 8) * dt * (isEnding ? 1.1 : speedScale);
      m.y += m.vy * dt * (isEnding ? 1.3 : speedScale);
      if (m.y < -20) {
        m.y = this.canvasH + 15;
        m.x = Math.random() * this.canvasW;
      }
      if (m.x < -20) m.x = this.canvasW + 15;
      if (m.x > this.canvasW + 20) m.x = -15;

      const twinkle = 0.65 + 0.35 * Math.sin(t * 2.2 + m.phase);
      const a = m.alpha * twinkle * (isEnding ? 0.92 : 0.34);
      ctx.fillStyle = isEnding ? `rgba(255, 232, 165, ${a})` : `rgba(255, 206, 130, ${a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * (isEnding ? 1.25 : 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private syncInteractPromptUI(): void {
    const spot = !this.activePanel && !this.archiveOpen ? this.nearestInteractable : null;
    if (this.bubbleBtn) {
      if (!spot) {
        if (this.lastNearestId !== null) {
          this.bubbleBtn.classList.add('hidden');
        }
      } else {
        const pt = this.normToScreen(spot.visualX, spot.visualY);
        const bx = clamp(pt.sx, 96, this.canvasW - 96);
        const by = clamp(pt.sy - 36, 112, this.canvasH - 135);
        this.bubbleBtn.style.left = `${bx}px`;
        this.bubbleBtn.style.top = `${by}px`;
        if (this.lastNearestId !== spot.id) {
          this.bubbleBtn.innerHTML = `<span class="lmw-bub-tag">[${tx('调查', 'Periksa')}]</span> ${spot.icon} <strong>${escapeLanternHtml(spot.label)}</strong>${spot.done ? ' ✓' : ''}`;
          this.bubbleBtn.classList.remove('hidden');
        }
      }
    }

    if (this.actionBtn && this.lastNearestId !== (spot?.id ?? null)) {
      if (spot) {
        this.actionBtn.disabled = false;
        this.actionBtn.classList.remove('disabled');
        this.actionBtn.classList.add('ready');
        this.actionBtn.innerHTML = `<span class="lmw-action-ico">${spot.icon}</span><span class="lmw-action-txt">${tx('调查', 'Periksa')} · ${escapeLanternHtml(spot.label)}</span>`;
      } else {
        this.actionBtn.disabled = true;
        this.actionBtn.classList.add('disabled');
        this.actionBtn.classList.remove('ready');
        this.actionBtn.innerHTML = `<span class="lmw-action-ico">🕯️</span><span class="lmw-action-txt">${tx('靠近线索调查', 'Dekati objek')}</span>`;
      }
    }
    this.lastNearestId = spot?.id ?? null;
  }
}
