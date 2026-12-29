import { resolveOutfitParts } from '../../engine/costumeBaker';
import { PARTY_TEXT, tx } from '../../i18n';
import { getSystemTimeOfDay } from '../timeOfDay';
import type { CharacterId, CostumeId, OutfitParts, TimeOfDay } from '../../types';
import type {
  PajamaArmorId,
  PartyGameHooks,
  PartyGameMsg,
  PartySlot,
  PillowComboStep,
  PillowDuelFighterState,
  PillowDuelItemKind,
  PillowDuelMoveKind,
  PillowDuelStage,
  PillowLoadout,
  PillowMaterialId,
  PillowSkinId,
  PillowStatePacket,
  PillowTrinketId,
  PillowUltSkillId,
} from './types';
import {
  computeFighterStats,
  DEFAULT_PILLOW_LOADOUT,
  generateRandomAiLoadout,
  getLoadoutCost,
  getLoadoutHudIcons,
  loadSavedPillowLoadout,
  PAJAMA_ARMOR_IDS,
  PAJAMA_ARMORS,
  PILLOW_LOADOUT_BUDGET,
  PILLOW_MATERIAL_IDS,
  PILLOW_MATERIALS,
  PILLOW_MAX_TRINKETS,
  PILLOW_TRINKET_IDS,
  PILLOW_TRINKETS,
  sanitizePillowLoadout,
  savePillowLoadout,
  type ComputedFighterStats,
} from './pillowLoadout';

type MatchPhase = 'lobby' | 'round_intro' | 'fighting' | 'round_over' | 'match_over';

const PILLOW_SKIN_STORAGE_KEY = 'villia_pillow_skin_v1';
const PILLOW_SKIN_IDS: readonly PillowSkinId[] = ['cloud', 'batik', 'porcelain', 'cyber', 'baguette'];

const PILLOW_ULT_STORAGE_KEY = 'villia_pillow_ult_v1';
const PILLOW_ULT_SKILL_IDS: readonly PillowUltSkillId[] = [
  'pillow_nova',
  'meteor_pillows',
  'phantom_strike',
  'feather_tornado',
  'spring_shield',
  'feather_veil',
];

interface PillowUltSkillMeta {
  id: PillowUltSkillId;
  icon: string;
  name: () => string;
  tag: () => string;
  isAttack: boolean;
}

const PILLOW_ULT_META: Record<PillowUltSkillId, PillowUltSkillMeta> = {
  pillow_nova: {
    id: 'pillow_nova',
    icon: '💥',
    name: () => PARTY_TEXT.pdUltNovaName(),
    tag: () => PARTY_TEXT.pdUltNovaTag(),
    isAttack: true,
  },
  meteor_pillows: {
    id: 'meteor_pillows',
    icon: '☄️',
    name: () => PARTY_TEXT.pdUltMeteorName(),
    tag: () => PARTY_TEXT.pdUltMeteorTag(),
    isAttack: true,
  },
  phantom_strike: {
    id: 'phantom_strike',
    icon: '👻',
    name: () => PARTY_TEXT.pdUltPhantomName(),
    tag: () => PARTY_TEXT.pdUltPhantomTag(),
    isAttack: true,
  },
  feather_tornado: {
    id: 'feather_tornado',
    icon: '🌪️',
    name: () => PARTY_TEXT.pdUltTornadoName(),
    tag: () => PARTY_TEXT.pdUltTornadoTag(),
    isAttack: true,
  },
  spring_shield: {
    id: 'spring_shield',
    icon: '🛡️',
    name: () => PARTY_TEXT.pdUltSpringName(),
    tag: () => PARTY_TEXT.pdUltSpringTag(),
    isAttack: false,
  },
  feather_veil: {
    id: 'feather_veil',
    icon: '🦚',
    name: () => PARTY_TEXT.pdUltVeilName(),
    tag: () => PARTY_TEXT.pdUltVeilTag(),
    isAttack: false,
  },
};

function isValidPillowUlt(v: unknown): v is PillowUltSkillId {
  return typeof v === 'string' && (PILLOW_ULT_SKILL_IDS as readonly string[]).includes(v);
}

function loadSavedPillowUlt(): PillowUltSkillId {
  try {
    const raw = window.localStorage.getItem(PILLOW_ULT_STORAGE_KEY);
    if (isValidPillowUlt(raw)) return raw;
  } catch {
    // ignore storage restriction
  }
  return 'pillow_nova';
}

function savePillowUlt(skill: PillowUltSkillId): void {
  try {
    window.localStorage.setItem(PILLOW_ULT_STORAGE_KEY, skill);
  } catch {
    // ignore storage restriction
  }
}

type SkinParticleKind = 'feather' | 'petal' | 'porcelain' | 'pixel_sq' | 'crumb';

interface PillowSkinMeta {
  id: PillowSkinId;
  label: () => string;
  particleKind: SkinParticleKind;
  particleColors: string[];
  accentColors: string[];
  arcOuter: string;
  arcMid: string;
  arcCore: string;
  shockwaveColor: string;
  popupFill: string;
  popupStroke: string;
  popupBigFill: string;
  popupBigStroke: string;
}

const PILLOW_SKIN_META: Record<PillowSkinId, PillowSkinMeta> = {
  cloud: {
    id: 'cloud',
    label: () => PARTY_TEXT.pdSkinCloud(),
    particleKind: 'feather',
    particleColors: ['#ffffff', '#fff8ee', '#ffe8f0', '#e8f5ff', '#fff2cc'],
    accentColors: ['#ffd95e', '#ff9ec7', '#7ee4ff', '#a8f0a5'],
    arcOuter: 'rgba(255, 246, 224, 0.36)',
    arcMid: 'rgba(255, 250, 236, 0.68)',
    arcCore: 'rgba(255, 255, 252, 0.92)',
    shockwaveColor: '#fff4d6',
    popupFill: '#fff7dc',
    popupStroke: '#b86c36',
    popupBigFill: '#ffe57f',
    popupBigStroke: '#c4462b',
  },
  batik: {
    id: 'batik',
    label: () => PARTY_TEXT.pdSkinBatik(),
    particleKind: 'petal',
    particleColors: ['#fffef2', '#f7f1d5', '#ffd85e', '#e6a938', '#fff5cc'],
    accentColors: ['#ffd95e', '#f5b83d', '#fff9d6', '#c98428'],
    arcOuter: 'rgba(138, 86, 36, 0.4)',
    arcMid: 'rgba(235, 184, 72, 0.68)',
    arcCore: 'rgba(255, 244, 190, 0.94)',
    shockwaveColor: '#f5c451',
    popupFill: '#fff2ba',
    popupStroke: '#5c3114',
    popupBigFill: '#ffd95e',
    popupBigStroke: '#6b3410',
  },
  porcelain: {
    id: 'porcelain',
    label: () => PARTY_TEXT.pdSkinPorcelain(),
    particleKind: 'porcelain',
    particleColors: ['#eef8ff', '#9ad9ff', '#4da3e8', '#1f62b5', '#d6f0ff'],
    accentColors: ['#7ee4ff', '#3a88d8', '#ffffff', '#1e5aa8'],
    arcOuter: 'rgba(30, 90, 168, 0.38)',
    arcMid: 'rgba(77, 163, 232, 0.68)',
    arcCore: 'rgba(232, 248, 255, 0.94)',
    shockwaveColor: '#5cb8ff',
    popupFill: '#e6f7ff',
    popupStroke: '#154485',
    popupBigFill: '#9ce0ff',
    popupBigStroke: '#0e3269',
  },
  cyber: {
    id: 'cyber',
    label: () => PARTY_TEXT.pdSkinCyber(),
    particleKind: 'pixel_sq',
    particleColors: ['#00f5ff', '#ff38c7', '#b46bff', '#ffffff', '#63ffea'],
    accentColors: ['#00f5ff', '#ff38c7', '#ffe84d', '#b46bff'],
    arcOuter: 'rgba(255, 56, 199, 0.36)',
    arcMid: 'rgba(0, 245, 255, 0.66)',
    arcCore: 'rgba(255, 255, 255, 0.94)',
    shockwaveColor: '#00f5ff',
    popupFill: '#7efcff',
    popupStroke: '#8f1473',
    popupBigFill: '#ff70e0',
    popupBigStroke: '#1a0a3d',
  },
  baguette: {
    id: 'baguette',
    label: () => PARTY_TEXT.pdSkinBaguette(),
    particleKind: 'crumb',
    particleColors: ['#f5c878', '#d99340', '#ffe3a8', '#b86e24', '#f2ba63'],
    accentColors: ['#ffe08a', '#e8a245', '#fff2cc', '#c47424'],
    arcOuter: 'rgba(200, 121, 40, 0.36)',
    arcMid: 'rgba(242, 184, 92, 0.68)',
    arcCore: 'rgba(255, 244, 206, 0.94)',
    shockwaveColor: '#f5be64',
    popupFill: '#ffe9ad',
    popupStroke: '#8c4912',
    popupBigFill: '#ffd066',
    popupBigStroke: '#6e3208',
  },
};

function isValidPillowSkin(v: unknown): v is PillowSkinId {
  return typeof v === 'string' && (PILLOW_SKIN_IDS as readonly string[]).includes(v);
}

function loadSavedPillowSkin(): PillowSkinId {
  try {
    const raw = window.localStorage.getItem(PILLOW_SKIN_STORAGE_KEY);
    if (isValidPillowSkin(raw)) return raw;
  } catch {
    // ignore storage restriction
  }
  return 'cloud';
}

function savePillowSkin(skin: PillowSkinId): void {
  try {
    window.localStorage.setItem(PILLOW_SKIN_STORAGE_KEY, skin);
  } catch {
    // ignore storage restriction
  }
}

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
  invulnUntilMs: number;
  comboHitsTaken: number;
  squashTimer: number;
  squashKind: 'none' | 'takeoff' | 'land';
  airSlamPlunged: boolean;
  airSlamLanded: boolean;
  airSlamRecoverTimer: number;
  wallBouncedThisHurt: boolean;
  heavyCooldown: number;
  heavyBufferedUntilMs: number;
  heavyReadyFlash: number;
  lightComboStep: PillowComboStep;
  lightComboWindowUntilMs: number;
  lightComboQueued: boolean;
  miniThrowCooldown: number;
  miniThrowShake: number;
  dodgeDir: 1 | -1;
  dodgeTriggeredAt: number;
  airJumpsLeft: number;
  hpSyncLockUntilMs: number;
  specialWarnPlayed: boolean;
  pillowSkin: PillowSkinId;
  ultSkillId: PillowUltSkillId;
  ultCooldown: number;
  guardGauge: number;
  guardHitsLeft: number;
  guardRepairTimer: number;
  guardCrackFlash: number;
  guardExhaustLock: number;
  guardRechargeDelay: number;
  springShieldTimer: number;
  blindTimer: number;
  tookDamageThisRound: boolean;
  loadout: PillowLoadout;
  stats: ComputedFighterStats;
}

interface NovaWave {
  id: string;
  owner: PartySlot;
  x: number;
  radius: number;
  maxRadius: number;
  speed: number;
  pillowSkin: PillowSkinId;
  hitDone: boolean;
}

interface MeteorStrike {
  id: string;
  owner: PartySlot;
  x: number;
  delay: number;
  warnAge: number;
  warnDur: number;
  pillowSkin: PillowSkinId;
  impacted: boolean;
  fadeAge: number;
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
  pillowSkin?: PillowSkinId;
  lastHitAt?: number;
  hitCount?: number;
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
  kind:
    | 'feather'
    | 'star'
    | 'puff'
    | 'ring'
    | 'petal'
    | 'gold_flake'
    | 'porcelain'
    | 'pixel_sq'
    | 'crumb'
    | 'shockwave'
    | 'afterimage'
    | 'confetti';
  w?: number;
  h?: number;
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
const SPECIAL_PARRY_WINDOW_MS = 120;
const SPECIAL_DODGE_WINDOW_MS = 150;
const MAX_INVULN_SEC = 0.5;
const WAKEUP_INVULN_SEC = 0.36;
const DODGE_INVULN_SEC = 0.22;
const DODGE_DUR = 0.22;
const DODGE_SPEED = 560;
const HEAVY_COOLDOWN_SEC = 4.0;
const HEAVY_BUFFER_WINDOW_SEC = 0.14;
const LIGHT_HIT_HEAVY_CD_REFUND_SEC = 0.2;
const LIGHT_FINISHER_HEAVY_CD_REFUND_SEC = 0.6;
const LIGHT_COMBO_WINDOW_MS = 520;
const LIGHT_FINISHER_HITSTOP_MS = 35;

const LIGHT_STARTUP = 0.105;
const LIGHT_ACTIVE = 0.115;
const LIGHT_TOTAL = 0.38;

function getLightFrameData(
  step: PillowComboStep,
  isGiant: boolean,
  frameScale = 1
): { startup: number; active: number; total: number } {
  if (isGiant) {
    return { startup: GIANT_STARTUP, active: GIANT_ACTIVE, total: GIANT_TOTAL };
  }
  const base =
    step === 2
      ? { startup: 0.12, active: 0.13, total: 0.42 }
      : step === 3
        ? { startup: 0.15, active: 0.16, total: 0.54 }
        : { startup: LIGHT_STARTUP, active: LIGHT_ACTIVE, total: LIGHT_TOTAL };
  if (frameScale === 1) return base;
  const startup = base.startup * frameScale;
  const recovery = Math.max(0.04, (base.total - base.startup - base.active) * frameScale);
  return { startup, active: base.active, total: startup + base.active + recovery };
}

const HEAVY_STARTUP = 0.255;
const HEAVY_ACTIVE = 0.135;
const HEAVY_TOTAL = 0.64;

const AIR_SLAM_STARTUP = 0.095;
const AIR_SLAM_ACTIVE = 0.42;
const AIR_SLAM_TOTAL = 0.72;
const AIR_SLAM_WHIFF_RECOVER = 0.22;

const UPPERCUT_STARTUP = 0.08;
const UPPERCUT_ACTIVE = 0.19;
const UPPERCUT_TOTAL = 0.56;

const GIANT_STARTUP = 0.16;
const GIANT_ACTIVE = 0.15;
const GIANT_TOTAL = 0.52;

const THROW_STARTUP = 0.08;
const THROW_TOTAL = 0.3;

const MINI_THROW_COOLDOWN = 4.0;
const MINI_THROW_STARTUP = 0.18;
const MINI_THROW_TOTAL = 0.44;

const SPECIAL_STARTUP = 0.45;
const SPECIAL_UTILITY_STARTUP = 0.16;
const SPECIAL_ACTIVE = 0.18;
const SPECIAL_TOTAL = 0.82;
const SPECIAL_UTILITY_TOTAL = 0.36;

const ULT_COOLDOWN_SEC = 18.0;
const GUARD_MAX_SEC = 2.0;
const GUARD_MAX_HEAVY_HITS = 2;
const GUARD_REPAIR_SEC = 8.0;
const HEAVY_CHIP_DAMAGE_RATIO = 0.3;
const GUARD_EXHAUST_LOCK_SEC = 0.6;
const GUARD_RECHARGE_DELAY_SEC = 0.35;
const GUARD_RECHARGE_RATE = 1.65;

const SPRING_SHIELD_DUR = 1.8;
const FEATHER_VEIL_BLIND_DUR = 0.9;
const FEATHER_VEIL_HEAL_HP = 11;
const TORNADO_DUR = 2.0;
const TORNADO_TICK_SEC = 0.45;
const METEOR_WARN_DUR = 0.42;
const METEOR_RADIUS = 54;
const NOVA_MAX_RADIUS = 215;
const NOVA_SPEED = 560;

const LIGHT_WORDS = ['POOF!', 'FLUFF!', 'BOP!'];
const HEAVY_WORDS = ['BONK!', 'WHAM!', 'BOOF!'];
const AIR_SLAM_WORDS = ['SLAM!', 'CRASH!', 'BOOM!'];
const UPPERCUT_WORDS = ['RISING!', 'UPPER!', 'SOAR!'];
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
  parts?: OutfitParts,
  pillowSkin: PillowSkinId = 'cloud',
  ultSkillId: PillowUltSkillId = 'pillow_nova',
  loadout: PillowLoadout = DEFAULT_PILLOW_LOADOUT
): Fighter {
  const startX = slot === 'host' ? 250 : ARENA_W - 250;
  const safeLoadout = sanitizePillowLoadout(loadout);
  const stats = computeFighterStats(safeLoadout);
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
    hp: stats.maxHp,
    trailHp: stats.maxHp,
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
    invulnUntilMs: 0,
    comboHitsTaken: 0,
    squashTimer: 0,
    squashKind: 'none',
    airSlamPlunged: false,
    airSlamLanded: false,
    airSlamRecoverTimer: 0,
    wallBouncedThisHurt: false,
    heavyCooldown: 0,
    heavyBufferedUntilMs: 0,
    heavyReadyFlash: 0,
    lightComboStep: 1,
    lightComboWindowUntilMs: 0,
    lightComboQueued: false,
    miniThrowCooldown: 0,
    miniThrowShake: 0,
    dodgeDir: slot === 'host' ? 1 : -1,
    dodgeTriggeredAt: 0,
    airJumpsLeft: 1,
    hpSyncLockUntilMs: 0,
    specialWarnPlayed: false,
    pillowSkin,
    ultSkillId,
    ultCooldown: 0,
    guardGauge: stats.shieldMaxDuration,
    guardHitsLeft: GUARD_MAX_HEAVY_HITS,
    guardRepairTimer: 0,
    guardCrackFlash: 0,
    guardExhaustLock: 0,
    guardRechargeDelay: 0,
    springShieldTimer: 0,
    blindTimer: 0,
    tookDamageThisRound: false,
    loadout: safeLoadout,
    stats,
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
  private skinStripEl: HTMLDivElement;
  private netBadgeEl: HTMLSpanElement;
  private exitBtn: HTMLButtonElement;

  private p1NameEl: HTMLSpanElement;
  private p2NameEl: HTMLSpanElement;
  private p1HpFill: HTMLDivElement;
  private p1HpTrail: HTMLDivElement;
  private p2HpFill: HTMLDivElement;
  private p2HpTrail: HTMLDivElement;
  private p1WinsEl: HTMLSpanElement;
  private p2WinsEl: HTMLSpanElement;
  private p1ItemEl: HTMLSpanElement;
  private p2ItemEl: HTMLSpanElement;
  private p1GearEl: HTMLDivElement;
  private p2GearEl: HTMLDivElement;
  private timerEl: HTMLDivElement;
  private roundTagEl: HTMLDivElement;

  private centerBannerEl: HTMLDivElement;
  private perfectBadgeEl: HTMLDivElement;
  private lobbyCardEl: HTMLDivElement;

  private btnLeft: HTMLButtonElement;
  private btnRight: HTMLButtonElement;
  private btnJump: HTMLButtonElement;
  private btnLight: HTMLButtonElement;
  private btnHeavy: HTMLButtonElement;
  private btnHeavyCdMask: HTMLSpanElement;
  private btnHeavyCdNum: HTMLSpanElement;
  private btnGuard: HTMLButtonElement;
  private btnGuardRing: HTMLSpanElement;
  private btnSpecial: HTMLButtonElement;
  private btnSpecialCdMask: HTMLSpanElement;
  private btnSpecialCdNum: HTMLSpanElement;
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
  private novaWaves: NovaWave[] = [];
  private meteorStrikes: MeteorStrike[] = [];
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
  private roundWinnerPerfect = false;
  private lastRoundWinnerSlot: PartySlot | 'draw' | null = null;
  private celebrationEmitAccum = 0;

  // Skin, Ultimate & 10pt Loadout selection state
  private localPillowSkin: PillowSkinId = loadSavedPillowSkin();
  private remotePillowSkin: PillowSkinId = 'cloud';
  private localUltSkill: PillowUltSkillId = loadSavedPillowUlt();
  private remoteUltSkill: PillowUltSkillId = 'pillow_nova';
  private localLoadout: PillowLoadout = loadSavedPillowLoadout();
  private remoteLoadout: PillowLoadout = { ...DEFAULT_PILLOW_LOADOUT, trinkets: [] };
  private lobbyTab: 'ult' | 'loadout' | 'skin' = 'ult';

  // Between-match dual-confirmation rematch state
  private rematchReady: { host: boolean; guest: boolean } = { host: false, guest: false };
  private lastMatchWinner: PartySlot | 'draw' | undefined = undefined;
  private rematchCountdownSec = 0;
  private rematchCountdownTimer: number | null = null;
  private rematchGuestFallbackTimer: number | null = null;

  // Input state
  private inputLeft = false;
  private inputRight = false;
  private inputUp = false;
  private inputUpBias = false;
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
  private aiNextAirSlamAt = 0;
  private aiNextUppercutAt = 0;
  private aiPendingAirSlam = false;
  private aiComboRemaining = 0;
  private aiPlayerGuardHoldSec = 0;
  private aiPlayerAirRecentSec = 0;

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
              <div class="pd-skin-strip" id="pd-skin-strip" aria-label="${PARTY_TEXT.pdSkinLabel()}">
                <span class="pd-skin-strip-lbl">${PARTY_TEXT.pdSkinLabel()}</span>
                ${PILLOW_SKIN_IDS.map(
                  (id) =>
                    `<button type="button" class="pd-skin-swatch${
                      id === this.localPillowSkin ? ' active' : ''
                    }" data-skin="${id}" title="${PILLOW_SKIN_META[id].label()}" aria-label="${PILLOW_SKIN_META[id].label()}"></button>`
                ).join('')}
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
                <div class="pd-gear-hud left" id="pd-p1-gear"></div>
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
                <div class="pd-gear-hud right" id="pd-p2-gear"></div>
              </div>
            </div>
          </div>

          <!-- Center Announcement Banner -->
          <div class="pd-center-banner hidden" id="pd-center-banner"></div>
          <div class="pd-perfect-badge hidden" id="pd-perfect-badge" aria-live="polite">
            <span class="pd-perfect-stars">✦ ★ ✦</span>
            <span class="pd-perfect-main">PERFECT!</span>
            <span class="pd-perfect-sub">${tx('无伤完胜', 'MENANG SEMPURNA')}</span>
          </div>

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
                <button type="button" class="pd-act-btn special" id="pd-btn-special">
                  <span class="pd-btn-ico">${PILLOW_ULT_META[this.localUltSkill].icon}</span>
                  <span class="pd-btn-lbl">${PARTY_TEXT.pdSpecial()}</span>
                  <span class="pd-special-cd-mask" id="pd-special-cd-mask"></span>
                  <span class="pd-special-cd-num" id="pd-special-cd-num"></span>
                </button>
                <button type="button" class="pd-act-btn heavy" id="pd-btn-heavy">
                  <span class="pd-btn-ico">💥</span>
                  <span class="pd-btn-lbl">${PARTY_TEXT.pdHeavy()}</span>
                  <span class="pd-heavy-cd-mask" id="pd-heavy-cd-mask"></span>
                  <span class="pd-heavy-cd-num" id="pd-heavy-cd-num"></span>
                </button>
              </div>
              <div class="pd-act-row bottom">
                <button type="button" class="pd-act-btn guard" id="pd-btn-guard">
                  <span class="pd-guard-ring" id="pd-guard-ring"></span>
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
    this.skinStripEl = this.overlay.querySelector('#pd-skin-strip')!;
    this.netBadgeEl = this.overlay.querySelector('#pd-net-badge')!;
    this.exitBtn = this.overlay.querySelector('#pd-exit-btn')!;

    this.p1NameEl = this.overlay.querySelector('#pd-p1-name')!;
    this.p2NameEl = this.overlay.querySelector('#pd-p2-name')!;
    this.p1HpFill = this.overlay.querySelector('#pd-p1-hp-fill')!;
    this.p1HpTrail = this.overlay.querySelector('#pd-p1-hp-trail')!;
    this.p2HpFill = this.overlay.querySelector('#pd-p2-hp-fill')!;
    this.p2HpTrail = this.overlay.querySelector('#pd-p2-hp-trail')!;
    this.p1WinsEl = this.overlay.querySelector('#pd-p1-wins')!;
    this.p2WinsEl = this.overlay.querySelector('#pd-p2-wins')!;
    this.p1ItemEl = this.overlay.querySelector('#pd-p1-item')!;
    this.p2ItemEl = this.overlay.querySelector('#pd-p2-item')!;
    this.p1GearEl = this.overlay.querySelector('#pd-p1-gear')!;
    this.p2GearEl = this.overlay.querySelector('#pd-p2-gear')!;
    this.timerEl = this.overlay.querySelector('#pd-timer')!;
    this.roundTagEl = this.overlay.querySelector('#pd-round-tag')!;
    this.centerBannerEl = this.overlay.querySelector('#pd-center-banner')!;
    this.perfectBadgeEl = this.overlay.querySelector('#pd-perfect-badge')!;
    this.lobbyCardEl = this.overlay.querySelector('#pd-lobby-card')!;

    this.btnLeft = this.overlay.querySelector('#pd-btn-left')!;
    this.btnRight = this.overlay.querySelector('#pd-btn-right')!;
    this.btnJump = this.overlay.querySelector('#pd-btn-jump')!;
    this.btnLight = this.overlay.querySelector('#pd-btn-light')!;
    this.btnHeavy = this.overlay.querySelector('#pd-btn-heavy')!;
    this.btnHeavyCdMask = this.overlay.querySelector('#pd-heavy-cd-mask')!;
    this.btnHeavyCdNum = this.overlay.querySelector('#pd-heavy-cd-num')!;
    this.btnGuard = this.overlay.querySelector('#pd-btn-guard')!;
    this.btnGuardRing = this.overlay.querySelector('#pd-guard-ring')!;
    this.btnSpecial = this.overlay.querySelector('#pd-btn-special')!;
    this.btnSpecialCdMask = this.overlay.querySelector('#pd-special-cd-mask')!;
    this.btnSpecialCdNum = this.overlay.querySelector('#pd-special-cd-num')!;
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

    const aiPartnerSkin: PillowSkinId =
      this.soloAiMode
        ? PILLOW_SKIN_IDS[(PILLOW_SKIN_IDS.indexOf(this.localPillowSkin) + 1) % PILLOW_SKIN_IDS.length]
        : this.remotePillowSkin;
    const aiPartnerUlt: PillowUltSkillId = this.soloAiMode
      ? PILLOW_ULT_SKILL_IDS[Math.floor(Math.random() * PILLOW_ULT_SKILL_IDS.length)]
      : this.remoteUltSkill;
    const aiPartnerLoadout: PillowLoadout = this.soloAiMode
      ? generateRandomAiLoadout()
      : sanitizePillowLoadout(this.remoteLoadout);

    if (!this.soloAiMode && role === 'guest') {
      this.hostFighter = makeFighter(
        'host',
        partnerName,
        partnerChar,
        partnerCostume,
        partnerParts,
        aiPartnerSkin,
        aiPartnerUlt,
        aiPartnerLoadout
      );
      this.guestFighter = makeFighter(
        'guest',
        localName,
        localChar,
        localCostume,
        localParts,
        this.localPillowSkin,
        this.localUltSkill,
        this.localLoadout
      );
    } else {
      this.hostFighter = makeFighter(
        'host',
        localName,
        localChar,
        localCostume,
        localParts,
        this.localPillowSkin,
        this.localUltSkill,
        this.localLoadout
      );
      this.guestFighter = makeFighter(
        'guest',
        partnerName,
        partnerChar,
        partnerCostume,
        partnerParts,
        aiPartnerSkin,
        aiPartnerUlt,
        aiPartnerLoadout
      );
    }
    this.syncGearHudUI();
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
    this.resetRematchReady();
    this.lastMatchWinner = undefined;
    this.wins = { host: 0, guest: 0 };
    this.round = 1;
    this.roundTimeLeft = ROUND_TIME_SEC;
    this.balloonItems = [];
    this.projectiles = [];
    this.novaWaves = [];
    this.meteorStrikes = [];
    this.particles = [];
    this.popups = [];
    this.seenHitIds.clear();
    this.initFighters();

    this.overlay.classList.remove('hidden');
    this.syncStageChipUI();
    this.syncSkinUi();
    this.updateNetworkBadge();
    this.refreshHudLabels();
    this.renderLobbyCard();
    this.syncBarsUI();
    this.updateViewportLayout();
    if (this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'skin',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        pillowSkin: this.localPillowSkin,
      });
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'ult_skill',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        ultSkillId: this.localUltSkill,
      });
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'loadout',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        loadout: this.localLoadout,
      });
    }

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
    if (
      this.isOnlineAvailable() &&
      (this.isOnlineMatch() || this.phase === 'match_over' || this.rematchReady[this.getMySlot()])
    ) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'exit',
        gameId: this.gameId || null,
        byName: this.hooks.getLocalName(),
      });
    }
    this.isOpen = false;
    this.phase = 'lobby';
    this.gameId = '';
    this.resetRematchReady();
    this.lastMatchWinner = undefined;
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

  private mapClientToRectProgressY(clientX: number, clientY: number, el: HTMLElement): number {
    const rect = el.getBoundingClientRect();
    if (this.cssRotated) {
      // Element is rotated +90deg clockwise: its visual local +Y runs along screen -X (right -> left)
      const denom = Math.max(1, rect.width);
      return clamp((rect.right - clientX) / denom, 0, 1);
    }
    const denom = Math.max(1, rect.height);
    return clamp((clientY - rect.top) / denom, 0, 1);
  }

  public refreshConnectionState(): void {
    if (!this.isOpen) return;
    this.updateNetworkBadge();
    if (!this.isOnlineAvailable()) {
      this.resetRematchReady();
    }
    if (this.phase === 'lobby' || this.phase === 'match_over') {
      this.renderLobbyCard(this.lastMatchWinner);
    }
  }

  public refreshLanguage(): void {
    if (!this.isOpen) return;
    this.refreshHudLabels();
    this.updateNetworkBadge();
    if (this.phase === 'lobby' || this.phase === 'match_over') {
      this.renderLobbyCard(this.lastMatchWinner);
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
    if (this.phase === 'match_over' && this.rematchReady[this.getMySlot()]) {
      this.sendRematchReadyState(true);
    }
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
    const skinLbl = this.skinStripEl.querySelector('.pd-skin-strip-lbl');
    if (skinLbl) skinLbl.textContent = PARTY_TEXT.pdSkinLabel();
    this.skinStripEl.setAttribute('aria-label', PARTY_TEXT.pdSkinLabel());
    this.skinStripEl.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
      const id = btn.dataset.skin as PillowSkinId;
      if (isValidPillowSkin(id)) {
        const lbl = PILLOW_SKIN_META[id].label();
        btn.title = lbl;
        btn.setAttribute('aria-label', lbl);
      }
    });
    this.syncActionButtonsUI();
  }

  private syncStageChipUI(): void {
    this.stageChipsEl.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === this.stage);
    });
  }

  private syncSkinUi(): void {
    this.skinStripEl.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.skin === this.localPillowSkin);
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-skin]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lobbySkin === this.localPillowSkin);
    });
  }

  private setLocalPillowSkin(skin: PillowSkinId, broadcast = true): void {
    if (!isValidPillowSkin(skin)) return;
    this.localPillowSkin = skin;
    savePillowSkin(skin);
    const local = this.getLocalFighter();
    if (local) {
      local.pillowSkin = skin;
      this.spawnSkinParticles(local.x + local.facing * 24, local.y - 54, 8, skin, false);
    }
    this.syncSkinUi();
    this.hooks.onPlayPop(600);
    if (broadcast && this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'skin',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        pillowSkin: skin,
      });
    }
  }

  private syncUltUi(): void {
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-ult]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lobbyUlt === this.localUltSkill);
    });
    const specIco = this.btnSpecial.querySelector('.pd-btn-ico');
    if (specIco) specIco.textContent = PILLOW_ULT_META[this.localUltSkill].icon;
  }

  private setLocalUltSkill(skill: PillowUltSkillId, broadcast = true): void {
    if (!isValidPillowUlt(skill)) return;
    this.localUltSkill = skill;
    savePillowUlt(skill);
    const local = this.getLocalFighter();
    if (local) {
      local.ultSkillId = skill;
    }
    this.syncUltUi();
    this.syncGearHudUI();
    this.syncActionButtonsUI();
    this.hooks.onPlayPop(640);
    if (broadcast && this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'ult_skill',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        ultSkillId: skill,
      });
    }
  }

  private applyLoadoutToFighter(f: Fighter, loadout: PillowLoadout, resetVitals = false): void {
    const safe = sanitizePillowLoadout(loadout);
    f.loadout = safe;
    f.stats = computeFighterStats(safe);
    if (resetVitals) {
      f.hp = f.stats.maxHp;
      f.trailHp = f.stats.maxHp;
      f.guardGauge = f.stats.shieldMaxDuration;
    } else {
      f.hp = Math.min(f.hp, f.stats.maxHp);
      f.trailHp = Math.min(f.trailHp, f.stats.maxHp);
      f.guardGauge = Math.min(f.guardGauge, f.stats.shieldMaxDuration);
    }
  }

  private setLocalLoadout(next: PillowLoadout, broadcast = true): void {
    const safe = sanitizePillowLoadout(next);
    this.localLoadout = safe;
    savePillowLoadout(safe);
    const local = this.getLocalFighter();
    if (local) {
      this.applyLoadoutToFighter(local, safe, this.phase === 'lobby' || this.phase === 'match_over');
    }
    this.syncGearHudUI();
    this.syncBarsUI();
    this.syncActionButtonsUI();
    this.hooks.onPlayPop(610);
    if (broadcast && this.isOnlineAvailable()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'loadout',
        gameId: this.gameId || null,
        slot: this.getMySlot(),
        loadout: safe,
      });
    }
  }

  private syncGearHudUI(): void {
    const renderStrip = (el: HTMLDivElement, f: Fighter) => {
      if (!el || !f) return;
      const ult = PILLOW_ULT_META[f.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
      const gearIcons = getLoadoutHudIcons(f.loadout);
      const hpTip = `HP ${f.stats.maxHp}`;
      const gearHtml = gearIcons
        .map(
          (g) =>
            `<span class="pd-gear-chip" title="${g.label.replace(/"/g, '&quot;')}">${g.icon}</span>`
        )
        .join('');
      el.innerHTML = `<span class="pd-gear-chip ult" title="${ult.name().replace(/"/g, '&quot;')} (${f.stats.ultCdMax.toFixed(1)}s)">${ult.icon}</span>${gearHtml}<span class="pd-gear-hp-tag" title="${hpTip}">${f.stats.maxHp}</span>`;
    };
    renderStrip(this.p1GearEl, this.hostFighter);
    renderStrip(this.p2GearEl, this.guestFighter);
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

    this.skinStripEl.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSkin = btn.dataset.skin as PillowSkinId;
        if (!isValidPillowSkin(nextSkin) || nextSkin === this.localPillowSkin) return;
        this.setLocalPillowSkin(nextSkin, true);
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
      const ratioX = this.mapClientToRectProgressX(e.clientX, e.clientY, lrRow);
      const ratioY = this.mapClientToRectProgressY(e.clientX, e.clientY, lrRow);
      const wantLeft = ratioX < 0.5;
      const wantRight = !wantLeft;
      const upBiased = ratioY < 0.34;
      if (isInitialDown) {
        if (wantLeft) this.handleDirTap(-1);
        else this.handleDirTap(1);
      }
      this.inputLeft = wantLeft;
      this.inputRight = wantRight;
      this.inputUpBias = upBiased;
      this.btnLeft.classList.toggle('pressed', wantLeft);
      this.btnRight.classList.toggle('pressed', wantRight);
      this.btnJump.classList.toggle('up-bias', upBiased);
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
      this.inputUpBias = false;
      this.btnLeft.classList.remove('pressed');
      this.btnRight.classList.remove('pressed');
      this.btnJump.classList.remove('up-bias');
    };
    lrRow.addEventListener('pointerup', endLr);
    lrRow.addEventListener('pointercancel', endLr);

    // Jump button (also holds inputUp for ↑+Heavy uppercut!)
    this.btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.inputUp = true;
      this.btnJump.classList.add('pressed');
      this.triggerJump();
    });
    const releaseJump = () => {
      this.inputUp = false;
      this.btnJump.classList.remove('pressed');
    };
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
    this.inputUp = false;
    this.inputUpBias = false;
    this.inputGuard = false;
    this.dpadPointerId = null;
    this.btnLeft.classList.remove('pressed');
    this.btnRight.classList.remove('pressed');
    this.btnJump.classList.remove('pressed', 'up-bias');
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
      if (code === 'KeyW' || code === 'ArrowUp') this.inputUp = true;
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
      if (code === 'KeyW' || code === 'ArrowUp') this.inputUp = false;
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
    const f = this.getLocalFighter();
    // Reverse-order Just Dodge: pressing Direction right after tapping Guard (<=120ms) during imminent threat!
    if (
      this.inputGuard &&
      now - f.guardPressedAt <= 120 &&
      (this.canAct(f) || f.state === 'dash') &&
      this.isSpecialThreatImminent(f, now)
    ) {
      this.performJustDodge(f, dir, undefined, true);
      return;
    }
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

  private getRttGraceMs(): number {
    if (!this.isOnlineMatch()) return 0;
    const rtt = this.hooks.getNetworkDiagnostics?.()?.pingMs;
    if (typeof rtt !== 'number' || !Number.isFinite(rtt) || rtt <= 0) return 35;
    return clamp(Math.round(rtt * 0.35), 15, 80);
  }

  private grantInvuln(f: Fighter, durSec: number, nowMs = performance.now()): void {
    const capped = clamp(durSec, 0, MAX_INVULN_SEC);
    if (capped <= 0) return;
    f.invulnTimer = clamp(Math.max(f.invulnTimer, capped), 0, MAX_INVULN_SEC);
    const maxDeadline = nowMs + MAX_INVULN_SEC * 1000;
    f.invulnUntilMs = Math.min(maxDeadline, Math.max(f.invulnUntilMs, nowMs + capped * 1000));
  }

  private clearInvuln(f: Fighter): void {
    f.invulnTimer = 0;
    f.invulnUntilMs = 0;
  }

  private isInvulnerable(f: Fighter, nowMs = performance.now()): boolean {
    if (f.invulnTimer <= 0) return false;
    if (f.invulnUntilMs > 0 && nowMs >= f.invulnUntilMs) {
      f.invulnTimer = 0;
      f.invulnUntilMs = 0;
      return false;
    }
    return true;
  }

  private isSpecialThreatImminent(def: Fighter, nowMs = performance.now()): boolean {
    const opp = this.getOpponentOf(def);
    const graceSec = this.getRttGraceMs() / 1000;
    const dodgeSec = (SPECIAL_DODGE_WINDOW_MS + def.stats.justDodgeBonusMs) / 1000 + graceSec;

    // 1) Opponent winding up an attack ultimate in the final 150ms (+RTT grace) before release
    const oppUltMeta = PILLOW_ULT_META[opp.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
    if (
      opp.state === 'special' &&
      oppUltMeta.isAttack &&
      opp.stateTime >= Math.max(0.08, SPECIAL_STARTUP - dodgeSec) &&
      opp.stateTime <= SPECIAL_STARTUP + 0.14
    ) {
      if (opp.ultSkillId === 'phantom_strike' || Math.abs(opp.x - def.x) < 440) return true;
    }

    // 2) Enemy special projectile (tornado/cannon) about to collide within 150ms (+RTT grace)
    for (const p of this.projectiles) {
      if (p.hitDone || p.owner === def.slot) continue;
      if (p.kind !== 'tornado' && p.kind !== 'cannon') continue;
      const distX = def.x - p.x;
      const movingToward = (p.vx > 0 && distX >= -46) || (p.vx < 0 && distX <= 46);
      if (!movingToward) continue;
      const speed = Math.max(120, Math.abs(p.vx));
      const tti = Math.max(0, (Math.abs(distX) - 52) / speed);
      if (tti <= dodgeSec + 0.05 && Math.abs(def.y - 46 - p.y) < 110) {
        return true;
      }
    }

    // 2b) Expanding Nova Shockwave approaching defender along the ground
    for (const w of this.novaWaves) {
      if (w.hitDone || w.owner === def.slot) continue;
      const distFromEdge = Math.abs(Math.abs(def.x - w.x) - w.radius);
      const tti = distFromEdge / Math.max(120, w.speed);
      if (tti <= dodgeSec + 0.05 && def.y >= GROUND_Y - 72) {
        return true;
      }
    }

    // 2c) Incoming Meteor Pillow about to impact near defender
    for (const m of this.meteorStrikes) {
      if (m.impacted || m.owner === def.slot || m.delay > 0) continue;
      const rem = m.warnDur - m.warnAge;
      if (rem >= -0.05 && rem <= dodgeSec + 0.04 && Math.abs(def.x - m.x) <= METEOR_RADIUS + 36) {
        return true;
      }
    }

    // 3) Close-range heavy / air_slam about to connect within dodge window
    if (opp.state === 'heavy' && !opp.hitConfirmedThisSwing) {
      const timeToHit = HEAVY_STARTUP - opp.stateTime;
      if (timeToHit >= -0.06 && timeToHit <= dodgeSec && Math.abs(opp.x - def.x) < 175) {
        return true;
      }
    } else if (opp.state === 'air_slam' && !opp.hitConfirmedThisSwing && Math.abs(opp.x - def.x) < 165 && opp.y > def.y - 165) {
      return true;
    }
    void nowMs;
    return false;
  }

  private performJustDodge(f: Fighter, dir: 1 | -1, hitId?: string, broadcast = true): void {
    const nowMs = performance.now();
    f.state = 'dodge';
    f.stateTime = 0;
    f.dodgeDir = dir;
    f.dodgeTriggeredAt = nowMs;
    f.vx = dir * DODGE_SPEED;
    if (f.y < GROUND_Y - 6) {
      f.vy = Math.min(f.vy, -190);
    }
    this.grantInvuln(f, DODGE_INVULN_SEC, nowMs);

    // Reward Just Dodge: immediately reset 3.5s heavy CD!
    const hadCd = f.heavyCooldown > 0.02;
    f.heavyCooldown = 0;
    f.heavyBufferedUntilMs = 0;
    f.heavyReadyFlash = hadCd ? 0.55 : 0.35;
    if (f.slot === this.getMySlot()) {
      this.triggerHeavyReadyHighlight();
    }

    // Crisp ~90ms hitstop/freeze feel + ghost afterimages + popup + crisp chime!
    this.hitStopMs = Math.max(this.hitStopMs, 90);
    this.shakeAmp = Math.max(this.shakeAmp, 3.8);
    this.hooks.onPlayComboChord?.(4);
    this.hooks.onPlayPillowWhoosh?.(false);
    for (let i = 0; i < 3; i++) {
      this.spawnCyberAfterimage(f.x - dir * i * 16, f.y - 54, dir * 0.14, 48, 72);
    }
    this.spawnPuffBurst(f.x, f.y - 36, 10, '#88f4ff');
    this.particles.push({
      x: f.x,
      y: f.y - 52,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      swayPhase: 0,
      life: 0,
      maxLife: 0.3,
      size: 18,
      color: '#7efcff',
      kind: 'ring',
    });
    this.spawnPopup(f.x, f.y - 104, 'DODGE!', '#8cfaff', '#105c7a', 1.24);
    this.syncActionButtonsUI();

    if (broadcast && this.isOnlineMatch() && f.slot === this.getMySlot()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'dodge',
        gameId: this.gameId,
        round: this.round,
        hitId,
        defenderSlot: f.slot,
        dodgeDir: dir,
        x: Math.round(f.x),
        y: Math.round(f.y),
      });
      this.sendLocalStateNow();
    }
  }

  private resetLightCombo(f: Fighter): void {
    f.lightComboStep = 1;
    f.lightComboWindowUntilMs = 0;
    f.lightComboQueued = false;
  }

  private refundHeavyCdOnLightHit(atk: Fighter, comboStep: PillowComboStep = 1): void {
    if (atk.heavyCooldown <= 0) return;
    const refund =
      comboStep === 3 ? LIGHT_FINISHER_HEAVY_CD_REFUND_SEC : LIGHT_HIT_HEAVY_CD_REFUND_SEC;
    const nextCd = Math.max(0, atk.heavyCooldown - refund);
    atk.heavyCooldown = nextCd;
    if (nextCd <= 0.001) {
      atk.heavyCooldown = 0;
      atk.heavyReadyFlash = 0.42;
      if (atk.slot === this.getMySlot()) {
        this.triggerHeavyReadyHighlight();
      }
    }
    this.syncActionButtonsUI();
  }

  private triggerHeavyReadyHighlight(): void {
    this.btnHeavy.classList.remove('cd-ready-flash');
    void this.btnHeavy.offsetWidth;
    this.btnHeavy.classList.add('cd-ready-flash');
  }

  private sendLocalStateNow(): void {
    if (!this.isOnlineMatch() || !this.hooks.sendPillowState || !this.gameId) return;
    const local = this.getLocalFighter();
    this.lastStateSentAt = performance.now();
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
      energy: 0,
      item: local.item,
      itemCharges: local.itemCharges,
      pillowSkin: local.pillowSkin,
      ultSkillId: local.ultSkillId,
      comboStep: local.lightComboStep,
      invulnMs: Math.max(0, Math.round(local.invulnTimer * 1000)),
      guardGauge: Math.round((local.guardGauge / Math.max(0.1, local.stats.shieldMaxDuration)) * 100),
      guardHitsLeft: local.guardHitsLeft,
      guardExhaustMs: Math.max(0, Math.round(local.guardExhaustLock * 1000)),
      springShieldMs: Math.max(0, Math.round(local.springShieldTimer * 1000)),
      seq: this.stateSendSeq++,
    });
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

    // Mid-air double jump / air-evade reposition (great for dodging specials!)
    if (f.y < GROUND_Y - 2) {
      if (f.airJumpsLeft > 0 && (f.state === 'jump' || f.state === 'dash')) {
        const opp = this.getOpponentOf(f);
        const isThreat = this.isSpecialThreatImminent(f);
        f.airJumpsLeft -= 1;
        const moveDir: 1 | -1 = !fighter
          ? this.inputLeft
            ? -1
            : this.inputRight
              ? 1
              : (-f.facing as 1 | -1)
          : (-f.facing as 1 | -1);
        f.vy = f.stats.jumpVy * 0.86;
        f.vx = moveDir * f.stats.moveSpeed * 1.28;
        f.squashKind = 'takeoff';
        f.squashTimer = 0.16;
        this.hooks.onPlayPillowJump?.();
        this.spawnPuffBurst(f.x, f.y - 6, 8, '#d9f4ff');
        if (isThreat) {
          this.performJustDodge(f, moveDir, undefined, !fighter);
        } else {
          this.updateAutoFacing(f, opp, true);
        }
      }
      return;
    }

    if (!this.canAct(f) && f.state !== 'dash') return;
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);
    if (!fighter) {
      const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);
      if (moveDir !== 0) {
        f.vx = moveDir * f.stats.moveSpeed * 1.12;
      }
    }
    f.vy = f.stats.jumpVy;
    f.state = 'jump';
    f.stateTime = 0;
    f.airJumpsLeft = 1;
    f.squashKind = 'takeoff';
    f.squashTimer = 0.18;
    this.hooks.onPlayPillowJump?.();
    this.spawnPuffBurst(f.x, GROUND_Y - 4, 6, '#fff5e4');
  }

  private triggerAirSlam(f: Fighter): void {
    this.clearInvuln(f);
    this.resetLightCombo(f);
    f.springShieldTimer = 0;
    f.heavyCooldown = f.stats.heavyCdMax;
    f.heavyBufferedUntilMs = 0;
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);
    const usingGiant = f.item === 'giant_pillow' && f.itemCharges > 0;
    f.state = 'air_slam';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = usingGiant;
    f.airSlamPlunged = false;
    f.airSlamLanded = false;
    f.airSlamRecoverTimer = 0;
    // Brief mid-air coil before plunging fast downward
    f.vy = Math.min(f.vy, -110);
    f.vx = f.facing * f.stats.moveSpeed * 0.56;
    if (usingGiant) {
      f.itemCharges -= 1;
      if (f.itemCharges <= 0) f.item = null;
    }
    this.hooks.onPlayPillowWhoosh?.(true);
    this.syncActionButtonsUI();
  }

  private triggerUppercut(f: Fighter): void {
    this.clearInvuln(f);
    this.resetLightCombo(f);
    f.springShieldTimer = 0;
    f.heavyCooldown = f.stats.heavyCdMax;
    f.heavyBufferedUntilMs = 0;
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);
    const usingGiant = f.item === 'giant_pillow' && f.itemCharges > 0;
    f.state = 'uppercut';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = usingGiant;
    f.airSlamPlunged = false;
    f.airSlamLanded = false;
    f.airSlamRecoverTimer = 0;
    // Slight rising hop + forward momentum for anti-air uppercut arc
    f.vy = -445;
    f.vx = f.facing * 150;
    f.squashKind = 'takeoff';
    f.squashTimer = 0.16;
    if (usingGiant) {
      f.itemCharges -= 1;
      if (f.itemCharges <= 0) f.item = null;
    }
    this.hooks.onPlayPillowWhoosh?.(true);
    this.spawnUppercutLaunchVfx(f.x, f.y, f.facing, f.pillowSkin);
    if (this.isOnlineMatch() && f.slot === this.getMySlot()) {
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'vfx',
        gameId: this.gameId,
        round: this.round,
        slot: f.slot,
        kind: 'uppercut_launch',
        x: Math.round(f.x),
        y: Math.round(f.y),
        facing: f.facing,
        pillowSkin: f.pillowSkin,
      });
    }
    this.syncActionButtonsUI();
  }

  private startLightComboSwing(f: Fighter, step: PillowComboStep, usingGiant: boolean): void {
    const nowMs = performance.now();
    this.clearInvuln(f);
    f.springShieldTimer = 0;
    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);

    f.state = 'light';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = usingGiant;
    f.lightComboStep = usingGiant ? 1 : step;
    f.lightComboQueued = false;
    // Step 1 & 2 open/refresh the 450ms combo window; Step 3 is the finisher and clears chaining
    f.lightComboWindowUntilMs = !usingGiant && step < 3 ? nowMs + LIGHT_COMBO_WINDOW_MS : 0;

    if (!usingGiant && step === 2) {
      // Step 2 (顺势横扫): small forward step to stick onto opponent
      f.vx = f.facing * 260;
    } else if (!usingGiant && step === 3) {
      // Step 3 (旋风甩拍): spin-in forward momentum + skin feathers burst
      f.vx = f.facing * 220;
      this.spawnSkinParticles(f.x, f.y - 50, 6, f.pillowSkin, false);
    }

    if (usingGiant) {
      f.itemCharges -= 1;
      if (f.itemCharges <= 0) f.item = null;
      this.hooks.onPlayPillowWhoosh?.(true);
    } else {
      this.hooks.onPlayPillowWhoosh?.(step === 3);
    }
    this.syncActionButtonsUI();
    if (this.isOnlineMatch() && f.slot === this.getMySlot()) {
      this.sendLocalStateNow();
    }
  }

  private triggerLight(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;

    // Combo trigger: Guard + Light throws a small throw pillow!
    if (!fighter && (this.inputGuard || f.state === 'guard')) {
      this.resetLightCombo(f);
      this.triggerMiniPillowThrow(f);
      return;
    }

    // 3-hit Light Combo chaining during active light swing (on hit or late recovery, or queued)
    if (f.state === 'light' && !f.swingHeavyGiant && f.lightComboStep < 3) {
      const fd = getLightFrameData(f.lightComboStep, false, f.stats.lightFrameScale);
      const canChainNow =
        f.stateTime >= fd.startup + fd.active ||
        (f.hitConfirmedThisSwing && f.stateTime >= fd.startup + fd.active * 0.85);
      if (canChainNow) {
        const nextStep = (f.lightComboStep + 1) as PillowComboStep;
        this.startLightComboSwing(f, nextStep, false);
      } else if (f.stateTime >= fd.startup * 0.45) {
        f.lightComboQueued = true;
      }
      return;
    }

    if (!this.canAct(f) && f.state !== 'dash') return;

    // If holding plush slipper, throw it!
    if (f.item === 'slipper') {
      this.resetLightCombo(f);
      this.performSlipperThrow(f);
      return;
    }

    const usingGiant = f.item === 'giant_pillow' && f.itemCharges > 0;
    const nowMs = performance.now();
    let step: PillowComboStep = 1;
    if (
      !usingGiant &&
      nowMs <= f.lightComboWindowUntilMs &&
      (f.lightComboStep === 1 || f.lightComboStep === 2)
    ) {
      step = (f.lightComboStep + 1) as PillowComboStep;
    }
    this.startLightComboSwing(f, step, usingGiant);
  }

  private triggerHeavy(fighter?: Fighter, fromBuffer = false): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;

    // Shared 4.0s Heavy Cooldown across ground heavy, air_slam, and uppercut!
    if (f.heavyCooldown > 0.005) {
      if (!fighter && !fromBuffer) {
        if (f.heavyCooldown <= HEAVY_BUFFER_WINDOW_SEC) {
          // Input buffer only within final <= 0.14s of cooldown
          f.heavyBufferedUntilMs = performance.now() + 180;
        } else {
          this.hooks.onPlayPop(260);
        }
      }
      return;
    }

    if (!this.canAct(f) && f.state !== 'dash') {
      if (!fighter && !fromBuffer) {
        f.heavyBufferedUntilMs = performance.now() + 120;
      }
      return;
    }

    const opp = this.getOpponentOf(f);
    this.updateAutoFacing(f, opp, true);

    // Move B: ↑ (held or mobile D-pad up-bias, including early jump startup kara-cancel) + Heavy -> 升龙甩枕!
    if (!fighter && (this.inputUp || this.inputUpBias)) {
      const groundedOrJustJumped =
        f.y >= GROUND_Y - 18 || (f.state === 'jump' && f.stateTime <= 0.18 && f.y >= GROUND_Y - 96);
      if (groundedOrJustJumped) {
        this.triggerUppercut(f);
        return;
      }
    }

    // Move A: Airborne Heavy -> 空中泰山压顶!
    if (f.y < GROUND_Y - 18) {
      this.triggerAirSlam(f);
      return;
    }

    this.clearInvuln(f);
    this.resetLightCombo(f);
    f.springShieldTimer = 0;
    f.heavyCooldown = f.stats.heavyCdMax;
    f.heavyBufferedUntilMs = 0;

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
      const now = performance.now();
      // Just Dodge (zero new buttons): Direction + Guard during imminent special/heavy threat!
      const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);
      if (
        this.phase === 'fighting' &&
        moveDir !== 0 &&
        (this.canAct(f) || f.state === 'dash') &&
        this.isSpecialThreatImminent(f, now)
      ) {
        f.guardPressedAt = now;
        this.inputGuard = true;
        this.performJustDodge(f, moveDir as 1 | -1, undefined, true);
        return;
      }
      if (f.guardExhaustLock > 0 || f.guardGauge <= 0.02) {
        this.inputGuard = false;
        this.hooks.onPlayPop(210);
        return;
      }
      f.guardPressedAt = now;
    }
    this.inputGuard = held;
    if (!held && f.state === 'guard') {
      f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
      f.stateTime = 0;
      f.guardRechargeDelay = Math.max(f.guardRechargeDelay, GUARD_RECHARGE_DELAY_SEC);
    }
  }

  private triggerSpecial(fighter?: Fighter): void {
    const f = fighter ?? this.getLocalFighter();
    if (this.phase !== 'fighting') return;
    if (f.ultCooldown > 0.01) {
      if (!fighter) this.hooks.onPlayPop(240);
      return;
    }
    if (!this.canAct(f) && f.state !== 'dash') return;

    this.clearInvuln(f);
    this.resetLightCombo(f);
    f.springShieldTimer = 0;
    this.updateAutoFacing(f, this.getOpponentOf(f), true);
    f.ultCooldown = f.stats.ultCdMax;
    f.state = 'special';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.specialWarnPlayed = true;
    f.vx = 0;

    const meta = PILLOW_ULT_META[f.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
    if (meta.isAttack) {
      // Clear 0.45s telegraph sound & visual cue before release!
      this.hooks.onPlayEnergyCharge?.();
    }
    this.hooks.onPlayPillowSpecial?.();
    this.specialBannerText = `${meta.icon} ${meta.name()}!`;
    this.specialBannerTimer = 1.05;
    this.spawnSkinParticles(f.x, f.y - 54, 14, f.pillowSkin, true);
    this.syncActionButtonsUI();
    if (this.isOnlineMatch() && f.slot === this.getMySlot()) {
      this.sendLocalStateNow();
    }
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
    this.resetLightCombo(f);
    f.springShieldTimer = 0;
    f.state = 'mini_throw';
    f.stateTime = 0;
    f.hitConfirmedThisSwing = false;
    f.swingHeavyGiant = false;
    f.miniThrowCooldown = f.stats.miniThrowCdMax;
    f.miniThrowShake = 0;
    this.syncActionButtonsUI();
  }

  private performSlipperThrow(f: Fighter): void {
    this.updateAutoFacing(f, this.getOpponentOf(f), true);
    f.springShieldTimer = 0;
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

  private clearRematchCountdown(): void {
    if (this.rematchCountdownTimer !== null) {
      window.clearInterval(this.rematchCountdownTimer);
      this.rematchCountdownTimer = null;
    }
    if (this.rematchGuestFallbackTimer !== null) {
      window.clearTimeout(this.rematchGuestFallbackTimer);
      this.rematchGuestFallbackTimer = null;
    }
    this.rematchCountdownSec = 0;
  }

  private resetRematchReady(): void {
    this.clearRematchCountdown();
    this.rematchReady = { host: false, guest: false };
  }

  private sendRematchReadyState(ready: boolean): void {
    if (!this.isOnlineAvailable()) return;
    this.hooks.sendPacket({
      game: 'pillowduel',
      k: 'rematch_ready',
      gameId: this.gameId,
      slot: this.getMySlot(),
      ready,
      stage: this.stage,
      pillowSkin: this.localPillowSkin,
      ultSkillId: this.localUltSkill,
      loadout: this.localLoadout,
      senderName: this.hooks.getLocalName(),
    });
  }

  private toggleLocalRematchReady(): void {
    if (!this.isOnlineAvailable() || this.phase !== 'match_over') return;
    const mySlot = this.getMySlot();
    const nextReady = !this.rematchReady[mySlot];
    this.rematchReady[mySlot] = nextReady;
    this.hooks.onPlayPop(nextReady ? 720 : 420);
    this.sendRematchReadyState(nextReady);
    if (!nextReady) {
      this.clearRematchCountdown();
    } else if (this.rematchReady.host && this.rematchReady.guest) {
      this.maybeStartRematchCountdown();
    }
    this.renderLobbyCard(this.lastMatchWinner);
  }

  private maybeStartRematchCountdown(): void {
    if (!this.isOnlineAvailable() || this.phase !== 'match_over') return;
    if (!this.rematchReady.host || !this.rematchReady.guest) return;
    if (this.rematchCountdownTimer !== null) return;

    this.rematchCountdownSec = 3;
    this.hooks.onPlayComboChord(2);
    this.renderLobbyCard(this.lastMatchWinner);

    this.rematchCountdownTimer = window.setInterval(() => {
      if (
        !this.isOpen ||
        this.phase !== 'match_over' ||
        !this.rematchReady.host ||
        !this.rematchReady.guest ||
        !this.isOnlineAvailable()
      ) {
        this.clearRematchCountdown();
        if (this.isOpen && this.phase === 'match_over') {
          this.renderLobbyCard(this.lastMatchWinner);
        }
        return;
      }

      this.rematchCountdownSec -= 1;
      if (this.rematchCountdownSec > 0) {
        this.hooks.onPlayPop(540 + (3 - this.rematchCountdownSec) * 110);
        this.renderLobbyCard(this.lastMatchWinner);
        return;
      }

      this.clearRematchCountdown();
      if (this.getMySlot() === 'host') {
        this.startMatch(false);
      } else {
        this.renderLobbyCard(this.lastMatchWinner);
        // Fallback if host start packet is delayed or dropped
        this.rematchGuestFallbackTimer = window.setTimeout(() => {
          this.rematchGuestFallbackTimer = null;
          if (
            this.isOpen &&
            this.phase === 'match_over' &&
            this.rematchReady.host &&
            this.rematchReady.guest &&
            this.isOnlineAvailable()
          ) {
            this.startMatch(false);
          }
        }, 1200);
      }
    }, 850);
  }

  private startMatch(useAi: boolean): void {
    this.resetRematchReady();
    this.lastMatchWinner = undefined;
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
        starterSlot: this.getMySlot(),
        pillowSkin: this.localPillowSkin,
        ultSkillId: this.localUltSkill,
        loadout: this.localLoadout,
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
    this.novaWaves = [];
    this.meteorStrikes = [];
    this.seenHitIds.clear();
    this.hitStopMs = 0;
    this.shakeAmp = 0;
    this.roundWinnerPerfect = false;
    this.lastRoundWinnerSlot = null;
    this.celebrationEmitAccum = 0;
    this.perfectBadgeEl.classList.add('hidden');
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
      f.hp = f.stats.maxHp;
      f.trailHp = f.stats.maxHp;
      f.energy = 0;
      f.ultCooldown = 0;
      f.guardGauge = f.stats.shieldMaxDuration;
      f.guardHitsLeft = GUARD_MAX_HEAVY_HITS;
      f.guardRepairTimer = 0;
      f.guardCrackFlash = 0;
      f.guardExhaustLock = 0;
      f.guardRechargeDelay = 0;
      f.springShieldTimer = 0;
      f.blindTimer = 0;
      f.item = null;
      f.itemCharges = 0;
      f.dashCooldown = 0;
      f.hurtFlash = 0;
      f.parryFlash = 0;
      f.hitConfirmedThisSwing = false;
      f.swingHeavyGiant = false;
      f.invulnTimer = 0;
      f.invulnUntilMs = 0;
      f.comboHitsTaken = 0;
      f.squashTimer = 0;
      f.squashKind = 'none';
      f.airSlamPlunged = false;
      f.airSlamLanded = false;
      f.airSlamRecoverTimer = 0;
      f.wallBouncedThisHurt = false;
      f.heavyCooldown = 0;
      f.heavyBufferedUntilMs = 0;
      f.heavyReadyFlash = 0;
      f.lightComboStep = 1;
      f.lightComboWindowUntilMs = 0;
      f.lightComboQueued = false;
      f.miniThrowCooldown = 0;
      f.miniThrowShake = 0;
      f.dodgeDir = f.slot === 'host' ? 1 : -1;
      f.dodgeTriggeredAt = 0;
      f.airJumpsLeft = 1;
      f.hpSyncLockUntilMs = 0;
      f.specialWarnPlayed = false;
      f.tookDamageThisRound = false;
    };
    resetFighter(this.hostFighter);
    resetFighter(this.guestFighter);
    const nowInit = performance.now();
    this.aiNextMiniThrowAt = nowInit + 3500 + Math.random() * 2500;
    this.aiNextAirSlamAt = nowInit + 4500 + Math.random() * 2500;
    this.aiNextUppercutAt = nowInit + 4000 + Math.random() * 2500;
    this.aiPendingAirSlam = false;
    this.aiComboRemaining = 0;
    this.aiPlayerGuardHoldSec = 0;
    this.aiPlayerAirRecentSec = 0;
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

  private finishRound(
    winnerSlot: PartySlot | 'draw',
    reason: 'ko' | 'timeout',
    broadcast = true,
    remotePerfect?: boolean
  ): void {
    if (this.phase !== 'fighting') return;
    this.phase = 'round_over';

    if (winnerSlot === 'host') this.wins.host += 1;
    else if (winnerSlot === 'guest') this.wins.guest += 1;

    const winnerFighter =
      winnerSlot === 'host'
        ? this.hostFighter
        : winnerSlot === 'guest'
          ? this.guestFighter
          : null;
    const loserFighter =
      winnerSlot === 'host'
        ? this.guestFighter
        : winnerSlot === 'guest'
          ? this.hostFighter
          : null;

    const isPerfect =
      winnerFighter !== null &&
      (remotePerfect !== undefined
        ? remotePerfect
        : winnerFighter.hp >= winnerFighter.stats.maxHp && !winnerFighter.tookDamageThisRound);

    this.roundWinnerPerfect = isPerfect;
    this.lastRoundWinnerSlot = winnerSlot;
    this.celebrationEmitAccum = 0;
    this.phaseTimer = isPerfect ? 2.95 : 2.5;

    if (winnerFighter && loserFighter) {
      winnerFighter.state = 'win';
      winnerFighter.stateTime = 0;
      winnerFighter.vx = 0;
      loserFighter.state = 'ko';
      loserFighter.stateTime = 0;
      loserFighter.vx = 0;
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
    if (winnerFighter) {
      this.spawnVictoryCelebration(winnerFighter, isPerfect);
    } else {
      this.spawnFeathers(ARENA_W * 0.5, 160, 26, true);
    }

    if (isPerfect) {
      this.hooks.onPlayPillowPerfect?.();
      this.showPerfectBadge(2.55);
      this.shakeAmp = Math.max(this.shakeAmp, 6);
    } else {
      this.perfectBadgeEl.classList.add('hidden');
    }

    if (winnerSlot === 'draw') {
      this.showBanner(PARTY_TEXT.pdRoundDraw(), 2.0);
    } else {
      const wName = winnerSlot === 'host' ? this.hostFighter.name : this.guestFighter.name;
      this.showBanner(PARTY_TEXT.pdRoundWin(wName), isPerfect ? 2.45 : 2.1);
    }

    this.hostFighter.miniThrowCooldown = 0;
    this.guestFighter.miniThrowCooldown = 0;
    this.hostFighter.heavyCooldown = 0;
    this.guestFighter.heavyCooldown = 0;
    this.hostFighter.ultCooldown = 0;
    this.guestFighter.ultCooldown = 0;
    this.hostFighter.guardGauge = this.hostFighter.stats.shieldMaxDuration;
    this.guestFighter.guardGauge = this.guestFighter.stats.shieldMaxDuration;
    this.hostFighter.guardHitsLeft = GUARD_MAX_HEAVY_HITS;
    this.guestFighter.guardHitsLeft = GUARD_MAX_HEAVY_HITS;
    this.hostFighter.guardRepairTimer = 0;
    this.guestFighter.guardRepairTimer = 0;
    this.hostFighter.guardCrackFlash = 0;
    this.guestFighter.guardCrackFlash = 0;
    this.hostFighter.guardExhaustLock = 0;
    this.guestFighter.guardExhaustLock = 0;
    this.hostFighter.springShieldTimer = 0;
    this.guestFighter.springShieldTimer = 0;
    this.hostFighter.blindTimer = 0;
    this.guestFighter.blindTimer = 0;
    this.novaWaves = [];
    this.meteorStrikes = [];
    this.resetLightCombo(this.hostFighter);
    this.resetLightCombo(this.guestFighter);
    this.clearInvuln(this.hostFighter);
    this.clearInvuln(this.guestFighter);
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
        perfect: isPerfect,
      });
    }

    if (matchWinner !== null) {
      this.scheduleTimer(() => {
        if (!this.isOpen || this.phase !== 'round_over') return;
        this.enterMatchOver(matchWinner);
      }, isPerfect ? 2650 : 2150);
    }
  }

  private enterMatchOver(matchWinner: PartySlot | 'draw'): void {
    this.phase = 'match_over';
    this.lastMatchWinner = matchWinner;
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
    if (this.isOnlineAvailable() && !this.soloAiMode && this.rematchReady.host && this.rematchReady.guest) {
      this.maybeStartRematchCountdown();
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

  private showPerfectBadge(sec: number): void {
    this.perfectBadgeEl.classList.remove('hidden');
    this.perfectBadgeEl.classList.remove('pop');
    void this.perfectBadgeEl.offsetWidth;
    this.perfectBadgeEl.classList.add('pop');
    this.scheduleTimer(() => {
      this.perfectBadgeEl.classList.add('hidden');
      this.perfectBadgeEl.classList.remove('pop');
    }, Math.round(sec * 1000));
  }

  private spawnVictoryCelebration(winner: Fighter, isPerfect: boolean): void {
    const cx = winner.x;
    const cy = winner.y - 68;
    const confettiPalette = ['#ff6b8b', '#ffd166', '#66d9ef', '#9be564', '#c78dff', '#ff9f5a'];

    const ribbonCount = isPerfect ? 32 : 22;
    for (let i = 0; i < ribbonCount; i++) {
      const ang = -Math.PI * 0.95 + Math.random() * Math.PI * 0.9;
      const spd = (isPerfect ? 180 : 140) + Math.random() * 220;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 44,
        y: cy + (Math.random() - 0.5) * 28,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isPerfect ? 150 : 110),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        swayPhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 1.45 + Math.random() * 0.9,
        size: 7 + Math.random() * 5,
        color: isPerfect && i % 3 === 0 ? '#ffe066' : confettiPalette[i % confettiPalette.length],
        kind: 'confetti',
      });
    }

    this.spawnFeathers(cx, cy - 10, isPerfect ? 22 : 18, true);
    this.spawnFeathers(ARENA_W * 0.5, 130, 14, false);

    if (isPerfect) {
      const goldPalette = ['#fff2a6', '#ffd644', '#ffba26', '#fff9d6', '#ffb703'];
      for (let i = 0; i < 36; i++) {
        const ang = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.16;
        const spd = 140 + Math.random() * 270;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 120,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 9,
          swayPhase: Math.random() * Math.PI * 2,
          life: 0,
          maxLife: 1.35 + Math.random() * 0.85,
          size: 8.5 + Math.random() * 5.5,
          color: goldPalette[i % goldPalette.length],
          kind: i % 3 === 0 ? 'star' : i % 3 === 1 ? 'gold_flake' : 'feather',
        });
      }
      this.particles.push({
        x: cx,
        y: winner.y - 44,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        swayPhase: 0,
        life: 0,
        maxLife: 0.62,
        size: 18,
        color: '#ffe052',
        kind: 'ring',
      });
      this.particles.push({
        x: cx,
        y: GROUND_Y - 4,
        vx: 0,
        vy: 0,
        rot: 0,
        vrot: 0,
        swayPhase: 0,
        life: 0,
        maxLife: 0.56,
        size: 28,
        color: '#ffd23f',
        kind: 'shockwave',
      });
    }
  }

  private renderLobbyCard(matchWinner?: PartySlot | 'draw'): void {
    const effectiveWinner = matchWinner ?? this.lastMatchWinner;
    const online = this.isOnlineAvailable();
    const net = this.getNetworkHintInfo();
    const mySlot = this.getMySlot();
    const oppSlot: PartySlot = mySlot === 'host' ? 'guest' : 'host';
    const myReady = this.rematchReady[mySlot];
    const oppReady = this.rematchReady[oppSlot];
    const bothReady = myReady && oppReady;
    const isOnlineSettlement = this.phase === 'match_over' && online && !this.soloAiMode;

    let headerHtml = `
      <div class="pd-card-badge">${PARTY_TEXT.pdTitle()}</div>
      <p class="pd-card-sub">${PARTY_TEXT.pdSub()}</p>
    `;

    if (this.phase === 'match_over' && effectiveWinner !== undefined) {
      const winnerTitle =
        effectiveWinner === 'draw'
          ? PARTY_TEXT.drawTitle()
          : effectiveWinner === mySlot
            ? PARTY_TEXT.pdMatchWinYou()
            : PARTY_TEXT.pdMatchWinOther(
                effectiveWinner === 'host' ? this.hostFighter.name : this.guestFighter.name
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

    const usedPts = getLoadoutCost(this.localLoadout);
    const remainPts = PILLOW_LOADOUT_BUDGET - usedPts;
    const matCur = PILLOW_MATERIALS[this.localLoadout.material];
    const armCur = PAJAMA_ARMORS[this.localLoadout.armor];
    const activeUlt = PILLOW_ULT_META[this.localUltSkill] ?? PILLOW_ULT_META.pillow_nova;
    const activeSkin = PILLOW_SKIN_META[this.localPillowSkin] ?? PILLOW_SKIN_META.cloud;
    const loadoutSummaryIcons = getLoadoutHudIcons(this.localLoadout)
      .map((g) => `<span title="${g.label.replace(/"/g, '&quot;')}">${g.icon}</span>`)
      .join(' ');

    const renderLoadoutPanel = (): string => {
      const matCostCur = matCur.cost;
      const armCostCur = armCur.cost;
      const matBtns = PILLOW_MATERIAL_IDS.map((id) => {
        const m = PILLOW_MATERIALS[id];
        const selected = this.localLoadout.material === id;
        const delta = m.cost - matCostCur;
        const disabled = !selected && delta > remainPts;
        return `
          <button type="button" class="pd-gear-opt${selected ? ' active' : ''}${disabled ? ' over-budget' : ''}" data-gear-mat="${id}" ${disabled ? 'disabled' : ''}>
            <span class="pd-gear-opt-top">
              <span class="pd-gear-opt-name">${m.icon} ${m.name()}</span>
              <span class="pd-gear-pt${m.cost === 0 ? ' free' : ''}">${m.cost}pt</span>
            </span>
            <span class="pd-gear-opt-desc">${m.desc()}</span>
          </button>`;
      }).join('');

      const armBtns = PAJAMA_ARMOR_IDS.map((id) => {
        const a = PAJAMA_ARMORS[id];
        const selected = this.localLoadout.armor === id;
        const delta = a.cost - armCostCur;
        const disabled = !selected && delta > remainPts;
        return `
          <button type="button" class="pd-gear-opt${selected ? ' active' : ''}${disabled ? ' over-budget' : ''}" data-gear-arm="${id}" ${disabled ? 'disabled' : ''}>
            <span class="pd-gear-opt-top">
              <span class="pd-gear-opt-name">${a.icon} ${a.name()}</span>
              <span class="pd-gear-pt${a.cost === 0 ? ' free' : ''}">${a.cost}pt</span>
            </span>
            <span class="pd-gear-opt-desc">${a.desc()}</span>
          </button>`;
      }).join('');

      const triBtns = PILLOW_TRINKET_IDS.map((id) => {
        const t = PILLOW_TRINKETS[id];
        const selected = this.localLoadout.trinkets.includes(id);
        const atCap = !selected && this.localLoadout.trinkets.length >= PILLOW_MAX_TRINKETS;
        const disabled = !selected && (atCap || t.cost > remainPts);
        return `
          <button type="button" class="pd-gear-opt${selected ? ' active' : ''}${disabled ? ' over-budget' : ''}" data-gear-tri="${id}" ${disabled ? 'disabled' : ''}>
            <span class="pd-gear-opt-top">
              <span class="pd-gear-opt-name">${t.icon} ${t.name()}</span>
              <span class="pd-gear-pt">${t.cost}pt</span>
            </span>
            <span class="pd-gear-opt-desc">${t.desc()}</span>
          </button>`;
      }).join('');

      return `
        <div class="pd-loadout-panel">
          <div class="pd-loadout-bar">
            <span class="pd-loadout-budget${remainPts === 0 ? ' full' : ''}">
              🎒 ${tx(`剩余：${remainPts} / ${PILLOW_LOADOUT_BUDGET}`, `Sisa: ${remainPts} / ${PILLOW_LOADOUT_BUDGET}`)}
            </span>
            <span class="pd-loadout-mini-stats">
              HP ${this.getLocalFighter().stats.maxHp} · ${tx('重击', 'Berat')} ${this.getLocalFighter().stats.heavyCdMax.toFixed(1)}s · ${tx('必杀', 'Ult')} ${this.getLocalFighter().stats.ultCdMax.toFixed(1)}s
            </span>
            <button type="button" class="pd-loadout-reset-btn" id="pd-loadout-reset">${tx('清空重配', 'Reset')}</button>
          </div>
          <div class="pd-loadout-slot">
            <div class="pd-loadout-slot-title">1️⃣ ${tx('枕头材质（单选）', 'Bahan Bantal (Pilih 1)')}</div>
            <div class="pd-loadout-grid">${matBtns}</div>
          </div>
          <div class="pd-loadout-slot">
            <div class="pd-loadout-slot-title">2️⃣ ${tx('睡衣护具（单选）', 'Piyama Pelindung (Pilih 1)')}</div>
            <div class="pd-loadout-grid">${armBtns}</div>
          </div>
          <div class="pd-loadout-slot">
            <div class="pd-loadout-slot-title">3️⃣ ${tx(`随身挂件（最多 2 个 · 已选 ${this.localLoadout.trinkets.length}/2）`, `Aksesori (Maks 2 · ${this.localLoadout.trinkets.length}/2)`)}</div>
            <div class="pd-loadout-grid trinkets">${triBtns}</div>
          </div>
        </div>
      `;
    };

    const tabContentHtml =
      this.lobbyTab === 'ult'
        ? `
        <div class="pd-lobby-ults">
          <div class="pd-lobby-skins-head">🌟 ${PARTY_TEXT.pdUltLabel()}</div>
          <div class="pd-lobby-ults-grid">
            ${PILLOW_ULT_SKILL_IDS.map((id) => {
              const m = PILLOW_ULT_META[id];
              return `
              <button type="button" class="pd-lobby-ult-btn${
                id === this.localUltSkill ? ' active' : ''
              }" data-lobby-ult="${id}">
                <span class="pd-ult-ico">${m.icon}</span>
                <span class="pd-ult-info">
                  <span class="pd-ult-name">${m.name()}</span>
                  <span class="pd-ult-tag">${m.tag()}</span>
                </span>
              </button>`;
            }).join('')}
          </div>
        </div>`
        : this.lobbyTab === 'loadout'
          ? renderLoadoutPanel()
          : `
        <div class="pd-lobby-skins">
          <div class="pd-lobby-skins-head">🎨 ${PARTY_TEXT.pdSkinLabel()}</div>
          <div class="pd-lobby-skins-row">
            ${PILLOW_SKIN_IDS.map(
              (id) => `
              <button type="button" class="pd-lobby-skin-btn${
                id === this.localPillowSkin ? ' active' : ''
              }" data-lobby-skin="${id}">
                <span class="pd-skin-swatch" data-skin="${id}"></span>
                <span>${PILLOW_SKIN_META[id].label()}</span>
              </button>`
            ).join('')}
          </div>
        </div>`;

    this.lobbyCardEl.innerHTML = `
      ${headerHtml}
      <div class="pd-card-net ${net.tone}">${net.text}</div>
      <div class="pd-card-rules">
        <span>☁️ <b>${PARTY_TEXT.pdLight()}</b> ${tx('三连快攻', 'Kombo 3x')}</span>
        <span>💥 <b>${PARTY_TEXT.pdHeavy()}</b> ${tx('4.0s·2击破盾', '4.0d·2x Pecah')}</span>
        <span>🛡️ <b>${PARTY_TEXT.pdGuard()}</b> ${tx('2重击破盾/削血', '2x Kuat/Chip')}</span>
        <span>🧸 <b>${PARTY_TEXT.pdThrowRule()}</b></span>
        <span>🌟 <b>${PARTY_TEXT.pdSpecial()}</b> ${tx('18s自选必杀', 'CD 18d')}</span>
      </div>
      <div class="pd-prep-tabs">
        <button type="button" class="pd-prep-tab${this.lobbyTab === 'ult' ? ' active' : ''}" data-prep-tab="ult">
          ${activeUlt.icon} ${tx('必杀技', 'Jurus')}
        </button>
        <button type="button" class="pd-prep-tab${this.lobbyTab === 'loadout' ? ' active' : ''}" data-prep-tab="loadout">
          🎒 ${tx(`配装 (${usedPts}/${PILLOW_LOADOUT_BUDGET}pt)`, `Gear (${usedPts}/${PILLOW_LOADOUT_BUDGET}pt)`)}
        </button>
        <button type="button" class="pd-prep-tab${this.lobbyTab === 'skin' ? ' active' : ''}" data-prep-tab="skin">
          🎨 ${activeSkin.label()}
        </button>
      </div>
      <div class="pd-prep-summary">
        <span>${activeUlt.icon} ${activeUlt.name()}</span>
        <span class="pd-prep-sep">·</span>
        <span>${loadoutSummaryIcons || tx('🎒 标准基础配装 (0pt)', '🎒 Gear Standar (0pt)')}</span>
      </div>
      ${tabContentHtml}
      <div class="pd-card-items-note">
        🎈 ${PARTY_TEXT.pdItemGiant()} · ${PARTY_TEXT.pdItemSlipper()}
      </div>
      ${
        isOnlineSettlement
          ? `
        <div class="pd-rematch-panel">
          <div class="pd-rematch-pills">
            <span class="pd-ready-pill${myReady ? ' ready' : ''}">
              👤 ${this.getLocalFighter().name}：${myReady ? tx('✅ 已准备', '✅ Siap') : tx('⏳ 未确认', '⏳ Belum')}
            </span>
            <span class="pd-ready-pill${oppReady ? ' ready' : ''}">
              💚 ${this.getOpponentFighter().name}：${oppReady ? tx('✅ 已准备', '✅ Siap') : tx('⏳ 未确认', '⏳ Belum')}
            </span>
          </div>
          <div class="pd-rematch-countdown">
            ${
              bothReady
                ? this.rematchCountdownSec > 0
                  ? tx(`🚀 双方已确认！${this.rematchCountdownSec} 秒后同时开局…`, `🚀 Keduanya siap! Mulai dalam ${this.rematchCountdownSec}d…`)
                  : tx('🚀 双方已确认！正在同时开局…', '🚀 Keduanya siap! Memulai ronde…')
                : myReady
                  ? tx('✅ 已准备 · 等待对方确认', '✅ Siap · Menunggu konfirmasi lawan')
                  : oppReady
                    ? tx(`🔥 ${this.getOpponentFighter().name} 已准备！点击确认立即开局`, `🔥 ${this.getOpponentFighter().name} sudah siap! Ketuk konfirmasi`)
                    : tx('🤝 双方均点击确认后同时开启下一局', '🤝 Keduanya konfirmasi untuk mulai ronde berikutnya')
            }
          </div>
        </div>
      `
          : ''
      }
      <div class="pd-card-actions">
        ${
          isOnlineSettlement
            ? `<button type="button" class="pd-primary-btn${myReady ? ' ready-locked' : ''}" id="pd-rematch-ready">${
                bothReady
                  ? tx(`🚀 即将开局 (${this.rematchCountdownSec || 'GO'})`, `🚀 Mulai (${this.rematchCountdownSec || 'GO'})`)
                  : myReady
                    ? tx('✅ 已准备 · 等待对方确认', '✅ Siap · Menunggu lawan')
                    : tx('✅ 确认 / 再来一局', '✅ Konfirmasi / Main Lagi')
              }</button>`
            : online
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
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-prep-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.prepTab as 'ult' | 'loadout' | 'skin';
        if (!nextTab || nextTab === this.lobbyTab) return;
        this.lobbyTab = nextTab;
        this.hooks.onPlayPop(540);
        this.renderLobbyCard(matchWinner);
      });
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-ult]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextUlt = btn.dataset.lobbyUlt as PillowUltSkillId;
        if (!isValidPillowUlt(nextUlt) || nextUlt === this.localUltSkill) return;
        this.setLocalUltSkill(nextUlt, true);
        this.renderLobbyCard(matchWinner);
      });
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-lobby-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSkin = btn.dataset.lobbySkin as PillowSkinId;
        if (!isValidPillowSkin(nextSkin) || nextSkin === this.localPillowSkin) return;
        this.setLocalPillowSkin(nextSkin, true);
        this.renderLobbyCard(matchWinner);
      });
    });
    this.lobbyCardEl.querySelector('#pd-loadout-reset')?.addEventListener('click', () => {
      this.setLocalLoadout({ ...DEFAULT_PILLOW_LOADOUT, trinkets: [] }, true);
      this.renderLobbyCard(matchWinner);
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-gear-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.gearMat as PillowMaterialId;
        if (!id || id === this.localLoadout.material) return;
        const candidate: PillowLoadout = {
          ...this.localLoadout,
          material: id,
          trinkets: [...this.localLoadout.trinkets],
        };
        if (getLoadoutCost(candidate) > PILLOW_LOADOUT_BUDGET) {
          this.hooks.onPlayPop(240);
          return;
        }
        this.setLocalLoadout(candidate, true);
        this.renderLobbyCard(matchWinner);
      });
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-gear-arm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.gearArm as PajamaArmorId;
        if (!id || id === this.localLoadout.armor) return;
        const candidate: PillowLoadout = {
          ...this.localLoadout,
          armor: id,
          trinkets: [...this.localLoadout.trinkets],
        };
        if (getLoadoutCost(candidate) > PILLOW_LOADOUT_BUDGET) {
          this.hooks.onPlayPop(240);
          return;
        }
        this.setLocalLoadout(candidate, true);
        this.renderLobbyCard(matchWinner);
      });
    });
    this.lobbyCardEl.querySelectorAll<HTMLButtonElement>('[data-gear-tri]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.gearTri as PillowTrinketId;
        if (!id) return;
        const cur = this.localLoadout.trinkets;
        const nextTrinkets = cur.includes(id)
          ? cur.filter((t) => t !== id)
          : [...cur, id];
        if (nextTrinkets.length > PILLOW_MAX_TRINKETS) {
          this.hooks.onPlayPop(240);
          return;
        }
        const candidate: PillowLoadout = {
          ...this.localLoadout,
          trinkets: nextTrinkets,
        };
        if (getLoadoutCost(candidate) > PILLOW_LOADOUT_BUDGET) {
          this.hooks.onPlayPop(240);
          return;
        }
        this.setLocalLoadout(candidate, true);
        this.renderLobbyCard(matchWinner);
      });
    });
    this.lobbyCardEl.querySelector('#pd-rematch-ready')?.addEventListener('click', () => {
      this.toggleLocalRematchReady();
    });
    this.lobbyCardEl.querySelector('#pd-start-online')?.addEventListener('click', () => {
      this.startMatch(false);
    });
    this.lobbyCardEl.querySelector('#pd-start-ai')?.addEventListener('click', () => {
      if (this.rematchReady[this.getMySlot()]) {
        this.sendRematchReadyState(false);
      }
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
        this.resetRematchReady();
        this.lastMatchWinner = undefined;
        this.soloAiMode = false;
        this.gameId = msg.gameId;
        this.stage = msg.stage;
        if (isValidPillowSkin(msg.pillowSkin)) {
          this.remotePillowSkin = msg.pillowSkin;
        }
        if (isValidPillowUlt(msg.ultSkillId)) {
          this.remoteUltSkill = msg.ultSkillId;
        }
        if (msg.loadout) {
          this.remoteLoadout = sanitizePillowLoadout(msg.loadout);
        }
        this.wins = { host: 0, guest: 0 };
        this.initFighters();
        if (isValidPillowSkin(msg.pillowSkin)) {
          const opp = this.getOpponentFighter();
          opp.pillowSkin = msg.pillowSkin;
        }
        if (isValidPillowUlt(msg.ultSkillId)) {
          const opp = this.getOpponentFighter();
          opp.ultSkillId = msg.ultSkillId;
        }
        if (msg.loadout) {
          this.applyLoadoutToFighter(this.getOpponentFighter(), msg.loadout, true);
        }
        this.syncStageChipUI();
        this.syncSkinUi();
        this.syncUltUi();
        this.syncGearHudUI();
        // Reply immediately with our own pillow skin, ult skill & 10pt loadout so starter sees them right away
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'skin',
          gameId: this.gameId,
          slot: this.getMySlot(),
          pillowSkin: this.localPillowSkin,
        });
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_skill',
          gameId: this.gameId,
          slot: this.getMySlot(),
          ultSkillId: this.localUltSkill,
        });
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'loadout',
          gameId: this.gameId,
          slot: this.getMySlot(),
          loadout: this.localLoadout,
        });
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
      case 'skin': {
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        if (!isValidPillowSkin(msg.pillowSkin)) return;
        if (msg.slot === this.getMySlot()) return;
        this.remotePillowSkin = msg.pillowSkin;
        const opp = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
        if (opp) {
          opp.pillowSkin = msg.pillowSkin;
          this.spawnSkinParticles(opp.x + opp.facing * 24, opp.y - 54, 7, msg.pillowSkin, false);
        }
        break;
      }
      case 'ult_skill': {
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        if (!isValidPillowUlt(msg.ultSkillId)) return;
        if (msg.slot === this.getMySlot()) return;
        this.remoteUltSkill = msg.ultSkillId;
        const opp = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
        if (opp) {
          opp.ultSkillId = msg.ultSkillId;
          this.syncGearHudUI();
        }
        break;
      }
      case 'loadout': {
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        if (msg.slot === this.getMySlot()) return;
        const safe = sanitizePillowLoadout(msg.loadout);
        this.remoteLoadout = safe;
        const opp = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
        if (opp) {
          this.applyLoadoutToFighter(
            opp,
            safe,
            this.phase === 'lobby' || this.phase === 'round_intro' || this.phase === 'match_over'
          );
          this.syncGearHudUI();
          this.syncBarsUI();
        }
        break;
      }
      case 'ult_cast': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.slot === this.getMySlot()) return;
        const caster = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
        const local = this.getLocalFighter();
        const skin = isValidPillowSkin(msg.pillowSkin) ? msg.pillowSkin : caster.pillowSkin;
        const meta = PILLOW_ULT_META[msg.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
        this.specialBannerText = `${meta.icon} ${meta.name()}!`;
        this.specialBannerTimer = 0.95;
        this.hooks.onPlayPillowSpecial?.();
        if (msg.ultSkillId === 'pillow_nova') {
          this.novaWaves.push({
            id: `${msg.slot}-nova-r-${this.projSeq++}`,
            owner: msg.slot,
            x: msg.x,
            radius: 26,
            maxRadius: NOVA_MAX_RADIUS,
            speed: NOVA_SPEED,
            pillowSkin: skin,
            hitDone: false,
          });
          this.shakeAmp = Math.max(this.shakeAmp, 6);
          this.hooks.onPlayLowThud();
          this.spawnSkinParticles(msg.x, GROUND_Y - 18, 16, skin, true);
        } else if (msg.ultSkillId === 'meteor_pillows') {
          const xs = msg.targets && msg.targets.length > 0 ? msg.targets : [local.x];
          xs.forEach((txPos, idx) => {
            this.meteorStrikes.push({
              id: `${msg.slot}-met-r-${this.projSeq++}`,
              owner: msg.slot,
              x: clamp(txPos, LEFT_WALL + 20, RIGHT_WALL - 20),
              delay: idx * 0.36,
              warnAge: 0,
              warnDur: METEOR_WARN_DUR,
              pillowSkin: skin,
              impacted: false,
              fadeAge: 0,
            });
          });
        } else if (msg.ultSkillId === 'phantom_strike') {
          for (let i = 0; i < 3; i++) {
            this.spawnCyberAfterimage(caster.x, caster.y - 54, caster.facing * 0.14, 44, 68);
          }
          caster.x = clamp(msg.x, LEFT_WALL, RIGHT_WALL);
          caster.targetX = caster.x;
          caster.facing = msg.facing;
          this.spawnSkinParticles(caster.x, caster.y - 52, 12, skin, true);
        } else if (msg.ultSkillId === 'spring_shield') {
          caster.springShieldTimer = SPRING_SHIELD_DUR;
          this.spawnPuffBurst(caster.x, caster.y - 52, 10, '#88f4ff');
          this.spawnPopup(caster.x, caster.y - 102, `${meta.icon}`, '#a8f0ff', '#165a7a', 1.1);
        } else if (msg.ultSkillId === 'feather_veil') {
          const healAmt = typeof msg.healHp === 'number' ? msg.healHp : FEATHER_VEIL_HEAL_HP;
          caster.hp = Math.min(caster.stats.maxHp, caster.hp + healAmt);
          local.blindTimer = FEATHER_VEIL_BLIND_DUR;
          this.spawnSkinParticles(caster.x, caster.y - 54, 18, skin, true);
          this.spawnPopup(caster.x, caster.y - 104, PARTY_TEXT.pdVeilHealPop(healAmt), '#98ffbe', '#1b6b3a', 1.08);
          this.syncBarsUI();
        }
        break;
      }
      case 'vfx': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.slot === this.getMySlot()) return;
        const skin = isValidPillowSkin(msg.pillowSkin) ? msg.pillowSkin : 'cloud';
        if (msg.kind === 'air_slam_land') {
          this.spawnAirSlamShockwave(msg.x, msg.y, skin);
        } else if (msg.kind === 'uppercut_launch') {
          this.spawnUppercutLaunchVfx(msg.x, msg.y, msg.facing, skin);
        }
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
        const projOwner = msg.ownerSlot === 'host' ? this.hostFighter : this.guestFighter;
        const projSkin = isValidPillowSkin(msg.pillowSkin)
          ? msg.pillowSkin
          : projOwner?.pillowSkin ?? 'cloud';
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
          pillowSkin: projSkin,
        });
        if (msg.kind === 'mini_pillow') {
          this.hooks.onPlayPillowWhoosh?.(false);
          this.spawnSkinParticles(msg.x, msg.y, 5, projSkin, false);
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
      case 'hit_confirm': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.attackerSlot !== this.getMySlot()) return;
        const atk = this.getLocalFighter();
        const def = this.getOpponentFighter();
        const atkSkin = isValidPillowSkin(msg.attackerSkin) ? msg.attackerSkin : atk.pillowSkin;
        const skinMeta = PILLOW_SKIN_META[atkSkin] ?? PILLOW_SKIN_META.cloud;
        const isBig =
          msg.moveKind === 'heavy' ||
          msg.moveKind === 'air_slam' ||
          msg.moveKind === 'uppercut' ||
          msg.moveKind === 'giant' ||
          msg.moveKind === 'special';

        // Authoritatively sync defender's confirmed HP & prevent stale state packets from reverting it!
        def.hp = clamp(msg.newHp, 0, def.stats.maxHp);
        def.energy = clamp(msg.newEnergy, 0, MAX_ENERGY);
        def.hurtFlash = msg.chipGuard ? 0.16 : 0.26;
        def.hpSyncLockUntilMs = performance.now() + 260;

        if (typeof msg.guardHitsLeft === 'number') {
          def.guardHitsLeft = clamp(Math.round(msg.guardHitsLeft), 0, GUARD_MAX_HEAVY_HITS);
        }

        // 1st Heavy Hit on Guard (Chip Damage + Shield Crack, no guard break yet!)
        if (msg.chipGuard) {
          def.guardCrackFlash = 0.48;
          this.hitStopMs = 85;
          this.shakeAmp = Math.max(this.shakeAmp, 5.5);
          this.hooks.onPlayEnergyBlock?.();
          this.hooks.onPlayLowThud();
          this.spawnShieldCrackSparks(msg.hitX, msg.hitY, def.facing, false);
          this.spawnPopup(
            msg.hitX,
            msg.hitY - 46,
            `-${msg.damage} ${tx('削血', 'CHIP')}`,
            '#ffb357',
            '#7c2d08',
            1.12
          );
          this.spawnPopup(
            msg.hitX,
            msg.hitY - 18,
            tx('🛡️ 护盾受裂 (1/2)', '🛡️ RETAK (1/2)'),
            '#ffe294',
            '#6b3b09',
            0.96
          );
          this.syncBarsUI();
          break;
        }

        // Reward light attack landing with -0.2s (step 1/2) or -0.6s (step 3 finisher) heavy CD refund
        const hitComboStep: PillowComboStep =
          msg.comboStep === 2 || msg.comboStep === 3 ? msg.comboStep : 1;
        const isLightFinisher = msg.moveKind === 'light' && hitComboStep === 3;
        if (msg.moveKind === 'light') {
          this.refundHeavyCdOnLightHit(atk, hitComboStep);
          if (hitComboStep < 3) {
            atk.lightComboWindowUntilMs = Math.max(
              atk.lightComboWindowUntilMs,
              performance.now() + LIGHT_COMBO_WINDOW_MS
            );
          }
        }

        // Now emit authoritative hitstop, shake, sound, particles, and FLUFF!/BOP!/BONK!/COMBO! popup!
        this.hitStopMs = msg.brokeGuard
          ? 95
          : isLightFinisher
            ? LIGHT_FINISHER_HITSTOP_MS
            : isBig
              ? 70
              : 50;
        this.shakeAmp = msg.brokeGuard
          ? 8.5
          : msg.moveKind === 'giant' || msg.moveKind === 'special'
            ? 8.5
            : msg.moveKind === 'uppercut' && msg.antiAir
              ? 7.5
              : isBig
                ? 6
                : isLightFinisher
                  ? 5.6
                  : 3.2;
        this.hooks.onPlayPillowHit?.(
          msg.moveKind === 'slipper' || msg.moveKind === 'mini_pillow'
            ? 'light'
            : msg.moveKind === 'air_slam' || msg.moveKind === 'uppercut'
              ? 'heavy'
              : msg.moveKind
        );
        if (isLightFinisher) {
          this.hooks.onPlayComboChord?.(3);
        }
        if (msg.brokeGuard) {
          def.guardHitsLeft = 0;
          this.hooks.onPlayEnergyBreak?.();
          this.spawnShieldCrackSparks(msg.hitX, msg.hitY, def.facing, true);
        }
        const particleCount =
          msg.moveKind === 'giant'
            ? 32
            : msg.moveKind === 'special'
              ? 24
              : isLightFinisher
                ? 22
                : isBig
                  ? 18
                  : 10;
        this.spawnSkinParticles(
          msg.hitX,
          msg.hitY,
          particleCount,
          atkSkin,
          isBig || msg.brokeGuard || isLightFinisher
        );
        const word = msg.brokeGuard
          ? msg.moveKind === 'air_slam'
            ? PARTY_TEXT.pdAirSlamPop()
            : PARTY_TEXT.pdGuardBreakPop()
          : msg.antiAir && msg.moveKind === 'uppercut'
            ? PARTY_TEXT.pdAntiAirPop()
            : isLightFinisher
              ? 'COMBO!'
              : msg.moveKind === 'uppercut'
                ? UPPERCUT_WORDS[Math.floor(Math.random() * UPPERCUT_WORDS.length)]
                : msg.moveKind === 'giant'
                  ? GIANT_WORDS[Math.floor(Math.random() * GIANT_WORDS.length)]
                  : msg.moveKind === 'air_slam'
                    ? AIR_SLAM_WORDS[Math.floor(Math.random() * AIR_SLAM_WORDS.length)]
                    : msg.moveKind === 'slipper'
                      ? 'BONK!'
                      : msg.moveKind === 'mini_pillow'
                        ? msg.damage >= 12
                          ? 'BONK!'
                          : MINI_PILLOW_WORDS[Math.floor(Math.random() * MINI_PILLOW_WORDS.length)]
                        : isBig
                          ? HEAVY_WORDS[Math.floor(Math.random() * HEAVY_WORDS.length)]
                          : LIGHT_WORDS[Math.floor(Math.random() * LIGHT_WORDS.length)];
        this.spawnPopup(
          msg.hitX,
          msg.hitY - 26,
          word,
          isBig || msg.brokeGuard || isLightFinisher ? skinMeta.popupBigFill : skinMeta.popupFill,
          isBig || msg.brokeGuard || isLightFinisher ? skinMeta.popupBigStroke : skinMeta.popupStroke,
          isBig || msg.brokeGuard || isLightFinisher ? 1.22 : 0.96
        );
        this.syncBarsUI();
        break;
      }
      case 'dodge': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.defenderSlot === this.getMySlot()) return;
        const defender = this.getOpponentFighter();
        defender.state = 'dodge';
        defender.stateTime = 0;
        defender.dodgeDir = msg.dodgeDir;
        this.grantInvuln(defender, DODGE_INVULN_SEC);
        this.hitStopMs = Math.max(this.hitStopMs, 85);
        this.hooks.onPlayComboChord?.(4);
        this.hooks.onPlayPillowWhoosh?.(false);
        for (let i = 0; i < 3; i++) {
          this.spawnCyberAfterimage(msg.x - msg.dodgeDir * i * 16, msg.y - 54, msg.dodgeDir * 0.14, 48, 72);
        }
        this.spawnPuffBurst(msg.x, msg.y - 36, 10, '#88f4ff');
        this.spawnPopup(msg.x, msg.y - 104, 'DODGE!', '#8cfaff', '#105c7a', 1.24);
        break;
      }
      case 'parry': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        if (msg.defenderSlot === this.getMySlot()) return;
        const local = this.getLocalFighter();
        const defender = this.getOpponentFighter();
        defender.parryFlash = 0.45;
        if (typeof msg.newHp === 'number') {
          defender.hp = clamp(msg.newHp, 0, defender.stats.maxHp);
          this.syncBarsUI();
        }
        if (typeof msg.healedHp === 'number' && msg.healedHp > 0) {
          this.spawnPopup(defender.x, defender.y - 122, `+${msg.healedHp} HP`, '#98ffbe', '#1b6b3a', 1.0);
        }
        this.hooks.onPlayPillowParry?.();
        this.hitStopMs = msg.specialParry ? 95 : 70;
        this.shakeAmp = msg.specialParry ? 8 : 6;
        this.spawnParryEffect(defender.x, defender.y - 54, defender.pillowSkin);
        // Push local attacker back strongly on special parry or close melee parry
        if (msg.specialParry || (!msg.reflectedProj && Math.abs(local.x - defender.x) < 220)) {
          const pushDir = local.x < defender.x ? -1 : 1;
          local.vx = pushDir * (msg.specialParry ? 440 : 320);
          local.vy = msg.specialParry ? -220 : local.vy;
          local.state = 'hurt';
          local.stateTime = 0;
          local.stunDur = msg.specialParry ? 0.62 : 0.36;
          this.resetLightCombo(local);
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
            pillowSkin: isValidPillowSkin(r.pillowSkin) ? r.pillowSkin : defender.pillowSkin,
          });
        }
        break;
      }
      case 'blocked': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        const defender = msg.defenderSlot === this.getMySlot() ? this.getLocalFighter() : this.getOpponentFighter();
        if (msg.reason === 'spring_shield') {
          const local = this.getLocalFighter();
          this.hooks.onPlayEnergyBlock?.();
          this.hooks.onPlayPop(540);
          this.spawnPopup(defender.x, defender.y - 104, PARTY_TEXT.pdSpringBouncePop(), '#9cf4ff', '#13557a', 1.12);
          if (msg.defenderSlot !== this.getMySlot()) {
            const pushDir = local.x < defender.x ? -1 : 1;
            local.vx = pushDir * 290;
            local.vy = -120;
            local.state = 'hurt';
            local.stateTime = 0;
            local.stunDur = 0.26;
            this.resetLightCombo(local);
          }
        } else if (msg.reason === 'normal_guard' || !msg.reason) {
          this.hooks.onPlayEnergyBlock?.();
          this.spawnPopup(defender.x, defender.y - 98, 'BOING!', '#7fd6ff', '#1b4766', 0.95);
        }
        break;
      }
      case 'round_end': {
        if (msg.gameId !== this.gameId) return;
        this.wins = { host: msg.winsHost, guest: msg.winsGuest };
        if (this.phase === 'fighting') {
          this.finishRound(msg.winnerSlot, msg.reason, false, msg.perfect);
        }
        if (msg.matchWinner !== null && this.phase !== 'match_over') {
          this.scheduleTimer(() => {
            if (this.isOpen) this.enterMatchOver(msg.matchWinner!);
          }, 1800);
        }
        break;
      }
      case 'rematch_ready': {
        if (!this.isOpen || msg.slot === this.getMySlot()) return;
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        this.soloAiMode = false;
        this.stage = msg.stage;
        if (isValidPillowSkin(msg.pillowSkin)) {
          this.remotePillowSkin = msg.pillowSkin;
          const opp = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
          if (opp) opp.pillowSkin = msg.pillowSkin;
        }
        if (isValidPillowUlt(msg.ultSkillId)) {
          this.remoteUltSkill = msg.ultSkillId;
          const opp = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
          if (opp) opp.ultSkillId = msg.ultSkillId;
        }
        if (msg.loadout) {
          const safe = sanitizePillowLoadout(msg.loadout);
          this.remoteLoadout = safe;
          const opp = msg.slot === 'host' ? this.hostFighter : this.guestFighter;
          if (opp) this.applyLoadoutToFighter(opp, safe, true);
        }
        this.syncStageChipUI();
        this.syncGearHudUI();

        this.rematchReady[msg.slot] = Boolean(msg.ready);
        if (!msg.ready) {
          this.clearRematchCountdown();
        } else {
          this.hooks.onPlayPop(680);
          if (this.phase === 'match_over' && !this.rematchReady[this.getMySlot()]) {
            this.hooks.onToast(
              tx(`✅ ${msg.senderName} 已确认再来一局，等你确认后同时开局！`, `✅ ${msg.senderName} siap main lagi! Konfirmasi untuk mulai!`)
            );
          }
          if (this.phase === 'match_over' && this.rematchReady.host && this.rematchReady.guest) {
            this.maybeStartRematchCountdown();
          }
        }
        if (this.phase === 'match_over') {
          this.renderLobbyCard(this.lastMatchWinner);
        }
        break;
      }
      case 'sync_req': {
        if (!this.isOpen || !this.isOnlineMatch() || !this.gameId) return;
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'skin',
          gameId: this.gameId,
          slot: this.getMySlot(),
          pillowSkin: this.localPillowSkin,
        });
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_skill',
          gameId: this.gameId,
          slot: this.getMySlot(),
          ultSkillId: this.localUltSkill,
        });
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'loadout',
          gameId: this.gameId,
          slot: this.getMySlot(),
          loadout: this.localLoadout,
        });
        if (this.phase === 'match_over' && this.rematchReady[this.getMySlot()]) {
          this.sendRematchReadyState(true);
        }
        if (this.getMySlot() === 'host' && this.phase !== 'match_over' && this.phase !== 'lobby') {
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
        if (!this.isOpen) return;
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) return;
        const hadReady = this.rematchReady.host || this.rematchReady.guest;
        this.resetRematchReady();
        if (this.phase === 'match_over') {
          this.soloAiMode = true;
          this.updateNetworkBadge();
          this.hooks.onToast(
            tx(
              `🏡 ${msg.byName} 退出了枕头大乱斗${hadReady ? '，已自动取消准备状态' : ''}`,
              `🏡 ${msg.byName} keluar${hadReady ? ', status siap dibatalkan' : ''}`
            )
          );
          this.renderLobbyCard(this.lastMatchWinner);
          break;
        }
        if (!this.isOnlineMatch()) return;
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

    const prevState = remote.state;
    const prevComboStep = remote.lightComboStep;
    remote.targetX = clamp(pkt.x, LEFT_WALL, RIGHT_WALL);
    remote.targetY = clamp(pkt.y, 60, GROUND_Y);
    remote.vx = pkt.vx;
    remote.vy = pkt.vy;
    remote.facing = pkt.facing;
    remote.state = pkt.state;
    remote.stateTime = pkt.stateTime;
    remote.lightComboStep =
      pkt.comboStep === 2 || pkt.comboStep === 3 ? pkt.comboStep : 1;

    // Prevent stale in-flight state packets from temporarily reverting freshly confirmed hit_confirm HP!
    const incomingHp = clamp(pkt.hp, 0, remote.stats.maxHp);
    if (performance.now() < remote.hpSyncLockUntilMs) {
      remote.hp = Math.min(remote.hp, incomingHp);
    } else {
      remote.hp = incomingHp;
    }
    remote.energy = clamp(pkt.energy, 0, MAX_ENERGY);
    remote.item = pkt.item;
    remote.itemCharges = pkt.itemCharges;
    if (typeof pkt.invulnMs === 'number') {
      const sec = clamp(pkt.invulnMs / 1000, 0, MAX_INVULN_SEC);
      remote.invulnTimer = sec;
      remote.invulnUntilMs = sec > 0 ? performance.now() + sec * 1000 : 0;
    }
    if (pkt.state === 'special' && prevState !== 'special') {
      // Play clear telegraph cue when remote opponent begins 0.45s special charge!
      this.hooks.onPlayEnergyCharge?.();
    }
    if (
      pkt.state === 'light' &&
      remote.lightComboStep === 3 &&
      (prevState !== 'light' || prevComboStep !== 3)
    ) {
      this.hooks.onPlayPillowWhoosh?.(true);
      this.spawnSkinParticles(remote.x, remote.y - 50, 6, remote.pillowSkin, false);
    }
    if (isValidPillowSkin(pkt.pillowSkin)) {
      remote.pillowSkin = pkt.pillowSkin;
      this.remotePillowSkin = pkt.pillowSkin;
    }
    if (isValidPillowUlt(pkt.ultSkillId)) {
      const changedUlt = remote.ultSkillId !== pkt.ultSkillId;
      remote.ultSkillId = pkt.ultSkillId;
      this.remoteUltSkill = pkt.ultSkillId;
      if (changedUlt) this.syncGearHudUI();
    }
    if (typeof pkt.guardGauge === 'number') {
      remote.guardGauge = clamp(
        (pkt.guardGauge / 100) * remote.stats.shieldMaxDuration,
        0,
        remote.stats.shieldMaxDuration
      );
    }
    if (typeof pkt.guardHitsLeft === 'number') {
      remote.guardHitsLeft = clamp(Math.round(pkt.guardHitsLeft), 0, GUARD_MAX_HEAVY_HITS);
    }
    if (typeof pkt.guardExhaustMs === 'number') {
      remote.guardExhaustLock = clamp(pkt.guardExhaustMs / 1000, 0, GUARD_EXHAUST_LOCK_SEC);
    }
    if (typeof pkt.springShieldMs === 'number') {
      remote.springShieldTimer = clamp(pkt.springShieldMs / 1000, 0, SPRING_SHIELD_DUR);
    }
    if (pkt.state === 'air_slam') {
      remote.airSlamPlunged = pkt.stateTime >= AIR_SLAM_STARTUP;
      const landedNow = pkt.y >= GROUND_Y - 4 && pkt.stateTime >= AIR_SLAM_STARTUP;
      if (landedNow && !remote.airSlamLanded) {
        remote.airSlamRecoverTimer = AIR_SLAM_WHIFF_RECOVER;
      }
      remote.airSlamLanded = landedNow;
    } else {
      remote.airSlamPlunged = false;
      remote.airSlamLanded = false;
      remote.airSlamRecoverTimer = 0;
    }
  }

  private handleIncomingHitOnLocal(
    msg: Extract<PartyGameMsg, { game: 'pillowduel'; k: 'hit' }>
  ): void {
    const local = this.getLocalFighter();
    const now = performance.now();
    const logBlocked = (damageBlockedReason: string) => {
      console.debug('[PillowDuel] damageBlockedReason:', damageBlockedReason, {
        hitId: msg.hitId,
        moveKind: msg.moveKind,
        state: local.state,
        invulnTimer: Number(local.invulnTimer.toFixed(3)),
        hp: local.hp,
      });
    };

    if (this.phase !== 'fighting') {
      logBlocked('phase_not_fighting');
      return;
    }
    if (local.state === 'ko') {
      logBlocked('already_ko');
      return;
    }

    const rttGraceMs = this.getRttGraceMs();

    // 1. Check active invulnerability (strictly bounded by MAX_INVULN_SEC & wall-clock deadline)
    if (this.isInvulnerable(local, now)) {
      const reason = local.state === 'dodge' ? 'just_dodge_invuln' : 'invuln_active';
      logBlocked(reason);
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'blocked',
        gameId: this.gameId,
        round: this.round,
        hitId: msg.hitId,
        defenderSlot: local.slot,
        reason,
      });
      return;
    }

    // 1b. Check active Spring Shield (reflects ranged mini-pillows/slippers & bounces normal melee attacks!)
    if (local.springShieldTimer > 0) {
      const isRanged = msg.moveKind === 'mini_pillow' || msg.moveKind === 'slipper';
      const isNormalMelee =
        msg.moveKind === 'light' ||
        msg.moveKind === 'heavy' ||
        msg.moveKind === 'air_slam' ||
        msg.moveKind === 'uppercut' ||
        msg.moveKind === 'giant';
      if (isRanged) {
        logBlocked('spring_shield_reflect');
        if (msg.projId) {
          const existing = this.projectiles.find((p) => p.id === msg.projId);
          if (existing) existing.hitDone = true;
        }
        const opp = this.getOpponentFighter();
        const dir: 1 | -1 = opp.x >= local.x ? 1 : -1;
        const isMini = msg.moveKind === 'mini_pillow';
        const rId = `${local.slot}-sref-${this.projSeq++}`;
        const reflectedProj = {
          id: rId,
          kind: (isMini ? 'mini_pillow' : 'slipper') as 'slipper' | 'mini_pillow',
          pillowSkin: isMini ? local.pillowSkin : undefined,
          x: local.x + dir * 38,
          y: local.y - 50,
          vx: dir * (isMini ? 600 : 620),
          vy: isMini ? -38 : -52,
        };
        this.projectiles.push({
          id: rId,
          owner: local.slot,
          kind: reflectedProj.kind,
          x: reflectedProj.x,
          y: reflectedProj.y,
          vx: reflectedProj.vx,
          vy: reflectedProj.vy,
          age: 0,
          maxAge: 2.0,
          spin: 0,
          reflected: true,
          hitDone: false,
          pillowSkin: reflectedProj.pillowSkin,
        });
        this.hooks.onPlayEnergyBlock?.();
        this.spawnPopup(local.x, local.y - 102, PARTY_TEXT.pdSpringBouncePop(), '#9cf4ff', '#13557a', 1.12);
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'parry',
          gameId: this.gameId,
          round: this.round,
          hitId: msg.hitId,
          defenderSlot: local.slot,
          specialParry: false,
          reflectedProj,
        });
        return;
      }
      if (isNormalMelee) {
        logBlocked('spring_shield');
        this.hitStopMs = 55;
        this.hooks.onPlayEnergyBlock?.();
        this.spawnPuffBurst(local.x + local.facing * 24, local.y - 52, 10, '#9cf4ff');
        this.spawnPopup(local.x, local.y - 104, PARTY_TEXT.pdSpringBouncePop(), '#9cf4ff', '#13557a', 1.12);
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'blocked',
          gameId: this.gameId,
          round: this.round,
          hitId: msg.hitId,
          defenderSlot: local.slot,
          reason: 'spring_shield',
        });
        return;
      }
    }

    // 2. Check Just Dodge (Direction + Guard pressed within 150ms + gear bonus + RTT grace)
    const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);
    const guardAgeMs = now - local.guardPressedAt;
    const isSpecialHit = msg.moveKind === 'special';
    const dodgeWindowMs = SPECIAL_DODGE_WINDOW_MS + local.stats.justDodgeBonusMs + rttGraceMs;
    const inDodgeWindow =
      (isSpecialHit || msg.moveKind === 'heavy' || msg.moveKind === 'air_slam' || msg.moveKind === 'giant') &&
      moveDir !== 0 &&
      (local.state === 'guard' || this.inputGuard) &&
      guardAgeMs <= dodgeWindowMs;

    if (inDodgeWindow) {
      logBlocked('just_dodge');
      if (msg.projId) {
        const existing = this.projectiles.find((p) => p.id === msg.projId);
        if (existing) existing.hitDone = true;
      }
      this.performJustDodge(local, moveDir as 1 | -1, msg.hitId, true);
      return;
    }

    // 3. Check Perfect Parry: Special requires tight 120ms (+RTT grace) timing; normal moves use 170ms (+RTT grace)
    const guardAvailable = local.guardExhaustLock <= 0 && local.guardGauge > 0.01;
    const parryLimitMs = (isSpecialHit ? SPECIAL_PARRY_WINDOW_MS : PARRY_WINDOW_MS) + rttGraceMs;
    const inParryWindow =
      guardAvailable && (local.state === 'guard' || this.inputGuard) && guardAgeMs <= parryLimitMs;

    if (inParryWindow) {
      logBlocked('perfect_parry');
      local.state = 'parry';
      local.stateTime = 0;
      local.parryFlash = 0.45;
      this.hitStopMs = isSpecialHit ? 95 : 70;
      this.shakeAmp = isSpecialHit ? 8 : 6;
      this.hooks.onPlayPillowParry?.();
      this.spawnParryEffect(local.x, local.y - 54, local.pillowSkin);

      let healedHp = 0;
      if (local.stats.parryHealRatio > 0 && local.hp < local.stats.maxHp) {
        const rawHeal = Math.max(1, Math.round(local.stats.maxHp * local.stats.parryHealRatio));
        const prevHp = local.hp;
        local.hp = Math.min(local.stats.maxHp, local.hp + rawHeal);
        healedHp = Math.round(local.hp - prevHp);
        if (healedHp > 0) {
          this.spawnPopup(local.x, local.y - 122, `+${healedHp} HP`, '#98ffbe', '#1b6b3a', 1.02);
          this.syncBarsUI();
        }
      }

      if (msg.projId) {
        const existing = this.projectiles.find((p) => p.id === msg.projId);
        if (existing) existing.hitDone = true;
      }

      let reflectedProj:
        | {
            id: string;
            kind?: 'slipper' | 'mini_pillow';
            pillowSkin?: PillowSkinId;
            x: number;
            y: number;
            vx: number;
            vy: number;
          }
        | undefined;
      if (msg.moveKind === 'slipper' || msg.moveKind === 'mini_pillow') {
        const opp = this.getOpponentFighter();
        const dir: 1 | -1 = opp.x >= local.x ? 1 : -1;
        local.facing = dir;
        const isMini = msg.moveKind === 'mini_pillow';
        const rId = `${local.slot}-ref-${this.projSeq++}`;
        reflectedProj = {
          id: rId,
          kind: isMini ? 'mini_pillow' : 'slipper',
          pillowSkin: isMini ? local.pillowSkin : undefined,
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
          pillowSkin: isMini ? local.pillowSkin : undefined,
        });
      }

      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'parry',
        gameId: this.gameId,
        round: this.round,
        hitId: msg.hitId,
        defenderSlot: local.slot,
        specialParry: isSpecialHit,
        healedHp: healedHp > 0 ? healedHp : undefined,
        newHp: healedHp > 0 ? Math.round(local.hp) : undefined,
        reflectedProj,
      });
      this.syncActionButtonsUI();
      return;
    }

    // 4. Normal Guard (cannot block Specials — holding Guard > 120ms gets guard-broken by Specials!)
    const holdingGuard = guardAvailable && (local.state === 'guard' || this.inputGuard);
    const isOverheadBypass = msg.moveKind === 'air_slam';
    if (holdingGuard && !msg.guardBreak && !isOverheadBypass && !isSpecialHit) {
      logBlocked('normal_guard');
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
        reason: 'normal_guard',
      });
      return;
    }

    // 5. Authoritative damage settlement!
    let dmg = msg.damage;
    let brokeGuard = false;
    const gbMul = typeof msg.guardBreakMul === 'number' && msg.guardBreakMul > 0 ? msg.guardBreakMul : 1;
    const poiseBonus = typeof msg.poiseBonus === 'number' && msg.poiseBonus > 0 ? msg.poiseBonus : 0;

    // KOF 97 style 2-hit guard break + chip damage for heavy/guardBreak hits!
    if (holdingGuard && !isSpecialHit && (msg.guardBreak || isOverheadBypass)) {
      if (local.guardHitsLeft > 1) {
        // 1st heavy hit on intact shield: crack shield (-1 durability) + deal 30% chip damage, NO guard break!
        local.guardHitsLeft = Math.max(1, local.guardHitsLeft - 1);
        local.guardRepairTimer = GUARD_REPAIR_SEC;
        local.guardCrackFlash = 0.48;
        local.guardGauge = Math.max(0.25, local.guardGauge - 0.35);
        const chipDmg = Math.max(1, Math.round(msg.damage * HEAVY_CHIP_DAMAGE_RATIO));
        local.hp = Math.max(0, local.hp - chipDmg);
        local.tookDamageThisRound = true;
        local.vx = msg.knockbackX * 0.52;
        local.hurtFlash = 0.16;
        if (local.hp <= 0) {
          local.state = 'ko';
          local.stateTime = 0;
          this.clearInvuln(local);
        }
        this.hitStopMs = 85;
        this.shakeAmp = Math.max(this.shakeAmp, 5.5);
        this.hooks.onPlayEnergyBlock?.();
        this.hooks.onPlayLowThud();
        const sparkX = Math.round(local.x + local.facing * 26);
        const sparkY = Math.round(local.y - 54);
        this.spawnShieldCrackSparks(sparkX, sparkY, local.facing, false);
        this.spawnPopup(
          local.x,
          local.y - 114,
          `-${chipDmg} ${tx('削血', 'CHIP')}`,
          '#ffb357',
          '#7c2d08',
          1.12
        );
        this.spawnPopup(
          local.x,
          local.y - 84,
          tx('🛡️ 护盾受裂 (1/2)', '🛡️ RETAK (1/2)'),
          '#ffe294',
          '#6b3b09',
          0.96
        );
        const oppSkinChip = isValidPillowSkin(msg.attackerSkin)
          ? msg.attackerSkin
          : this.getOpponentFighter().pillowSkin;
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'hit_confirm',
          gameId: this.gameId,
          round: this.round,
          hitId: msg.hitId,
          attackerSlot: msg.attackerSlot,
          defenderSlot: local.slot,
          attackerSkin: oppSkinChip,
          moveKind: msg.moveKind,
          damage: chipDmg,
          newHp: Math.round(local.hp),
          newEnergy: Math.round(local.energy),
          brokeGuard: false,
          chipGuard: true,
          guardHitsLeft: local.guardHitsLeft,
          hitX: sparkX,
          hitY: sparkY,
        });
        this.sendLocalStateNow();
        this.syncBarsUI();
        this.syncActionButtonsUI();
        return;
      }

      // 2nd heavy hit on cracked shield: shatter shield completely!
      local.guardHitsLeft = 0;
      local.guardRepairTimer = 0;
      dmg = isOverheadBypass
        ? Math.round(msg.damage * Math.min(1.0, 0.92 * gbMul))
        : Math.round(msg.damage * Math.min(0.95, 0.78 * gbMul));
      brokeGuard = true;
    } else if (holdingGuard && isSpecialHit) {
      local.guardHitsLeft = 0;
      local.guardRepairTimer = 0;
      dmg = msg.damage;
      brokeGuard = true;
    }

    const oppSkin = isValidPillowSkin(msg.attackerSkin)
      ? msg.attackerSkin
      : this.getOpponentFighter().pillowSkin;

    const hitComboStep: PillowComboStep =
      msg.comboStep === 2 || msg.comboStep === 3 ? msg.comboStep : 1;

    this.applyDamageToFighter(
      local,
      dmg,
      msg.knockbackX,
      msg.knockbackY,
      msg.moveKind,
      brokeGuard,
      oppSkin,
      !!msg.antiAir,
      hitComboStep,
      poiseBonus,
      gbMul
    );

    // Send authoritative hit_confirm back to attacker so BOTH screens show popup & HP drop identically!
    this.hooks.sendPacket({
      game: 'pillowduel',
      k: 'hit_confirm',
      gameId: this.gameId,
      round: this.round,
      hitId: msg.hitId,
      attackerSlot: msg.attackerSlot,
      defenderSlot: local.slot,
      attackerSkin: oppSkin,
      moveKind: msg.moveKind,
      comboStep: msg.moveKind === 'light' ? hitComboStep : undefined,
      damage: dmg,
      newHp: Math.round(local.hp),
      newEnergy: Math.round(local.energy),
      brokeGuard,
      guardHitsLeft: local.guardHitsLeft,
      antiAir: !!msg.antiAir,
      hitX: Math.round(local.x),
      hitY: Math.round(local.y - 52),
    });
    this.sendLocalStateNow();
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

    // ALWAYS tick invulnTimer & cooldown timers with strict wall-clock deadline cap (never stuck during hitstop!)
    for (const f of [this.hostFighter, this.guestFighter]) {
      if (f.invulnTimer > 0) {
        f.invulnTimer = clamp(f.invulnTimer - dt, 0, MAX_INVULN_SEC);
        if (f.invulnUntilMs > 0 && nowMs >= f.invulnUntilMs) {
          f.invulnTimer = 0;
          f.invulnUntilMs = 0;
        }
      }
      if (f.heavyCooldown > 0) {
        const prevHeavyCd = f.heavyCooldown;
        f.heavyCooldown = Math.max(0, f.heavyCooldown - dt);
        if (prevHeavyCd > 0 && f.heavyCooldown <= 0) {
          f.heavyReadyFlash = 0.42;
          if (f.slot === this.getMySlot()) {
            this.triggerHeavyReadyHighlight();
          }
        }
      }
      if (f.heavyReadyFlash > 0) f.heavyReadyFlash = Math.max(0, f.heavyReadyFlash - dt);
      if (f.ultCooldown > 0) f.ultCooldown = Math.max(0, f.ultCooldown - dt);
      if (f.guardExhaustLock > 0) f.guardExhaustLock = Math.max(0, f.guardExhaustLock - dt);
      if (f.guardCrackFlash > 0) f.guardCrackFlash = Math.max(0, f.guardCrackFlash - dt);
      if (f.springShieldTimer > 0) f.springShieldTimer = Math.max(0, f.springShieldTimer - dt);
      if (f.blindTimer > 0) f.blindTimer = Math.max(0, f.blindTimer - dt);
      if (f.hurtFlash > 0) f.hurtFlash = Math.max(0, f.hurtFlash - dt);
      if (f.parryFlash > 0) f.parryFlash = Math.max(0, f.parryFlash - dt);
      if (f.miniThrowShake > 0) f.miniThrowShake = Math.max(0, f.miniThrowShake - dt);
    }

    // Hit-stop simulation freeze (50~90ms)
    if (this.hitStopMs > 0) {
      this.hitStopMs = Math.max(0, this.hitStopMs - dt * 1000);
      this.syncBarsUI();
      this.syncActionButtonsUI();
      return;
    }

    // Smooth trailing HP bars & squash timers
    for (const f of [this.hostFighter, this.guestFighter]) {
      if (f.trailHp > f.hp) {
        f.trailHp = Math.max(f.hp, f.trailHp - dt * 55);
      } else {
        f.trailHp = f.hp;
      }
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
      const winF =
        this.lastRoundWinnerSlot === 'host'
          ? this.hostFighter
          : this.lastRoundWinnerSlot === 'guest'
            ? this.guestFighter
            : null;
      if (winF) {
        this.celebrationEmitAccum += dt;
        const interval = this.roundWinnerPerfect ? 0.14 : 0.24;
        if (this.celebrationEmitAccum >= interval) {
          this.celebrationEmitAccum = 0;
          const colors = this.roundWinnerPerfect
            ? ['#ffe052', '#fff4a8', '#ffb703', '#ffd166']
            : ['#ff6b8b', '#ffd166', '#66d9ef', '#9be564', '#ffffff'];
          for (let i = 0; i < (this.roundWinnerPerfect ? 4 : 2); i++) {
            this.particles.push({
              x: winF.x + (Math.random() - 0.5) * 86,
              y: winF.y - 95 - Math.random() * 55,
              vx: (Math.random() - 0.5) * 90,
              vy: -55 - Math.random() * 85,
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 10,
              swayPhase: Math.random() * Math.PI * 2,
              life: 0,
              maxLife: 1.05 + Math.random() * 0.55,
              size: 6.5 + Math.random() * 4.5,
              color: colors[Math.floor(Math.random() * colors.length)],
              kind: this.roundWinnerPerfect
                ? i % 2 === 0
                  ? 'star'
                  : 'feather'
                : i % 2 === 0
                  ? 'confetti'
                  : 'feather',
            });
          }
        }
      }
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

    // Local fighter control + buffered heavy execution (only within <=0.14s CD buffer)
    const local = this.getLocalFighter();
    const opp = this.getOpponentFighter();

    // Expire 450ms light combo window when idle/acting outside light swing
    for (const f of [this.hostFighter, this.guestFighter]) {
      if (f.state !== 'light' && f.lightComboWindowUntilMs > 0 && nowMs > f.lightComboWindowUntilMs) {
        this.resetLightCombo(f);
      }
    }

    // Fire queued light combo step as soon as hit confirms or recovery window opens
    if (
      local.lightComboQueued &&
      local.state === 'light' &&
      !local.swingHeavyGiant &&
      local.lightComboStep < 3
    ) {
      const fd = getLightFrameData(local.lightComboStep, false, local.stats.lightFrameScale);
      if (
        local.stateTime >= fd.startup + fd.active ||
        (local.hitConfirmedThisSwing && local.stateTime >= fd.startup + fd.active * 0.85)
      ) {
        const nextStep = (local.lightComboStep + 1) as PillowComboStep;
        this.startLightComboSwing(local, nextStep, false);
      }
    }

    if (
      local.heavyBufferedUntilMs > 0 &&
      nowMs <= local.heavyBufferedUntilMs &&
      local.heavyCooldown <= 0.005 &&
      (this.canAct(local) || local.state === 'dash')
    ) {
      local.heavyBufferedUntilMs = 0;
      this.triggerHeavy(undefined, true);
    } else if (local.heavyBufferedUntilMs > 0 && nowMs > local.heavyBufferedUntilMs) {
      local.heavyBufferedUntilMs = 0;
    }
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
      if (opp.airSlamRecoverTimer > 0) {
        opp.airSlamRecoverTimer = Math.max(0, opp.airSlamRecoverTimer - dt);
      }
      if (opp.state === 'walk' || opp.state === 'dash') {
        opp.walkCycle += dt * (opp.state === 'dash' ? 14 : 9);
      }
      // Mirror skin-colored dive/rising trails for remote fighter's air_slam & uppercut
      if (opp.state === 'air_slam' && opp.airSlamPlunged && !opp.airSlamLanded && opp.y < GROUND_Y - 6) {
        if (Math.random() < Math.min(0.85, dt * 34)) {
          this.spawnSkinParticles(opp.x + (Math.random() - 0.5) * 26, opp.y - 44, 1, opp.pillowSkin, false);
        }
        if (opp.pillowSkin === 'cyber' && Math.random() < Math.min(0.6, dt * 22)) {
          this.spawnCyberAfterimage(opp.x, opp.y - 54, opp.facing * 0.4, 46, 26);
        }
      } else if (
        opp.state === 'uppercut' &&
        opp.stateTime >= UPPERCUT_STARTUP &&
        opp.stateTime <= UPPERCUT_STARTUP + UPPERCUT_ACTIVE
      ) {
        if (Math.random() < Math.min(0.8, dt * 30)) {
          this.spawnSkinParticles(opp.x + opp.facing * 26, opp.y - 68, 1, opp.pillowSkin, false);
        }
        if (opp.pillowSkin === 'cyber' && Math.random() < Math.min(0.6, dt * 22)) {
          this.spawnCyberAfterimage(opp.x + opp.facing * 28, opp.y - 76, -opp.facing * 0.8, 46, 26);
        }
      } else if (opp.state === 'light' && opp.lightComboStep === 3 && !opp.swingHeavyGiant) {
        const fd3 = getLightFrameData(3, false, opp.stats.lightFrameScale);
        if (opp.stateTime >= fd3.startup && opp.stateTime <= fd3.startup + fd3.active) {
          if (Math.random() < Math.min(0.9, dt * 38)) {
            this.spawnSkinParticles(opp.x + opp.facing * 36, opp.y - 52, 1, opp.pillowSkin, false);
          }
        }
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
    this.updateUltimates(dt);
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
          energy: 0,
          item: local.item,
          itemCharges: local.itemCharges,
          pillowSkin: local.pillowSkin,
          ultSkillId: local.ultSkillId,
          comboStep: local.lightComboStep,
          invulnMs: Math.max(0, Math.round(local.invulnTimer * 1000)),
          guardGauge: Math.round((local.guardGauge / Math.max(0.1, local.stats.shieldMaxDuration)) * 100),
          guardHitsLeft: local.guardHitsLeft,
          guardExhaustMs: Math.max(0, Math.round(local.guardExhaustLock * 1000)),
          springShieldMs: Math.max(0, Math.round(local.springShieldTimer * 1000)),
          seq: this.stateSendSeq++,
        });
      }
    }

    this.syncBarsUI();
    this.syncActionButtonsUI();
  }

  private applyLocalControl(f: Fighter, opp: Fighter, dt: number): void {
    const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);

    if (
      this.inputGuard &&
      f.guardExhaustLock <= 0 &&
      f.guardGauge > 0.01 &&
      (f.state === 'idle' || f.state === 'walk' || f.state === 'guard')
    ) {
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
        f.vx = moveDir * f.stats.moveSpeed * speedMul;
        f.state = 'walk';
      } else {
        f.vx *= Math.max(0, 1 - dt * 18);
        f.state = 'idle';
      }
    } else if (f.state === 'jump') {
      this.updateAutoFacing(f, opp);
      if (moveDir !== 0) {
        f.vx += moveDir * f.stats.moveSpeed * 9.5 * dt;
        f.vx = clamp(f.vx, -f.stats.moveSpeed * 1.2, f.stats.moveSpeed * 1.2);
      }
    }
  }

  private stepFighterPhysics(f: Fighter, dt: number, advanceStates: boolean): void {
    f.stateTime += dt;
    if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    if (f.miniThrowCooldown > 0) f.miniThrowCooldown = Math.max(0, f.miniThrowCooldown - dt);

    // Guard duration limit (2.0s max continuous guard -> 0.6s exhaust recovery lock; quick auto-recharge after release)
    if (advanceStates) {
      if (f.state === 'guard') {
        f.guardGauge = Math.max(0, f.guardGauge - dt);
        if (f.guardGauge <= 0) {
          f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
          f.stateTime = 0;
          f.guardExhaustLock = GUARD_EXHAUST_LOCK_SEC;
          f.guardRechargeDelay = GUARD_EXHAUST_LOCK_SEC;
          this.hooks.onPlayLowThud();
          this.spawnPuffBurst(f.x, f.y - 44, 8, '#ff9f9f');
          this.spawnPopup(f.x, f.y - 102, PARTY_TEXT.pdGuardExhaustPop(), '#ffb8b8', '#7a1c1c', 1.04);
        }
      } else {
        if (f.guardRechargeDelay > 0) {
          f.guardRechargeDelay = Math.max(0, f.guardRechargeDelay - dt);
        } else if (f.guardExhaustLock <= 0 && f.guardGauge < f.stats.shieldMaxDuration) {
          f.guardGauge = Math.min(
            f.stats.shieldMaxDuration,
            f.guardGauge + f.stats.guardRechargeRate * dt
          );
        }
        // Slowly repair a cracked shield (1/2 -> 2/2) after 8s calm recovery at full gauge
        if (f.state !== 'guard_break' && f.guardHitsLeft < GUARD_MAX_HEAVY_HITS) {
          if (f.guardRepairTimer > 0) {
            f.guardRepairTimer = Math.max(0, f.guardRepairTimer - dt);
          } else if (f.guardExhaustLock <= 0 && f.guardGauge >= f.stats.shieldMaxDuration * 0.98) {
            f.guardHitsLeft = GUARD_MAX_HEAVY_HITS;
          }
        }
      }
    }

    // Air slam dive impulse once anticipation completes (fast vertical slam + acceleration)
    if (f.state === 'air_slam' && !f.airSlamPlunged && f.stateTime >= AIR_SLAM_STARTUP) {
      f.airSlamPlunged = true;
      f.vy = Math.max(f.vy, 660);
      f.vx = f.facing * f.stats.moveSpeed * 0.65;
    }

    // Downward plunge trail particles for air_slam & rising trail for uppercut
    if (f.state === 'air_slam' && f.airSlamPlunged && !f.airSlamLanded && f.y < GROUND_Y - 6) {
      if (Math.random() < Math.min(0.85, dt * 34)) {
        this.spawnSkinParticles(f.x + (Math.random() - 0.5) * 26, f.y - 44, 1, f.pillowSkin, false);
      }
      if (f.pillowSkin === 'cyber' && Math.random() < Math.min(0.6, dt * 22)) {
        this.spawnCyberAfterimage(f.x, f.y - 54, f.facing * 0.4, 46, 26);
      }
    } else if (
      f.state === 'uppercut' &&
      f.stateTime >= UPPERCUT_STARTUP &&
      f.stateTime <= UPPERCUT_STARTUP + UPPERCUT_ACTIVE
    ) {
      if (Math.random() < Math.min(0.8, dt * 30)) {
        this.spawnSkinParticles(f.x + f.facing * 26, f.y - 68, 1, f.pillowSkin, false);
      }
      if (f.pillowSkin === 'cyber' && Math.random() < Math.min(0.6, dt * 22)) {
        this.spawnCyberAfterimage(f.x + f.facing * 28, f.y - 76, -f.facing * 0.8, 46, 26);
      }
    } else if (f.state === 'light' && f.lightComboStep === 3 && !f.swingHeavyGiant) {
      const fd3 = getLightFrameData(3, false, f.stats.lightFrameScale);
      if (f.stateTime >= fd3.startup && f.stateTime <= fd3.startup + fd3.active) {
        if (Math.random() < Math.min(0.9, dt * 38)) {
          this.spawnSkinParticles(f.x + f.facing * 36, f.y - 52, 1, f.pillowSkin, false);
        }
        if (f.pillowSkin === 'cyber' && Math.random() < Math.min(0.65, dt * 24)) {
          this.spawnCyberAfterimage(f.x + f.facing * 34, f.y - 54, f.facing * 0.35, 50, 28);
        }
      }
    }

    // Friction on ground during attacks/hurt
    if (
      f.y >= GROUND_Y - 1 &&
      (f.state === 'light' ||
        f.state === 'heavy' ||
        f.state === 'air_slam' ||
        f.state === 'uppercut' ||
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
      const gravMul =
        f.state === 'air_slam'
          ? !f.airSlamPlunged
            ? 0.35
            : 1.48
          : f.state === 'hurt' && f.vy < 0
            ? 0.88
            : 1;
      f.vy += GRAVITY * gravMul * dt;
    }

    const rawNextX = f.x + f.vx * dt;
    // Wall bounce when launched airborne in hurt state (pairs with Uppercut anti-air!)
    if (
      advanceStates &&
      f.state === 'hurt' &&
      f.y < GROUND_Y - 16 &&
      !f.wallBouncedThisHurt &&
      ((rawNextX <= LEFT_WALL + 2 && f.vx < -210) || (rawNextX >= RIGHT_WALL - 2 && f.vx > 210))
    ) {
      f.wallBouncedThisHurt = true;
      const wallX = rawNextX <= LEFT_WALL + 2 ? LEFT_WALL + 6 : RIGHT_WALL - 6;
      f.vx = -f.vx * 0.56;
      f.vy = Math.min(f.vy, -250);
      f.stunDur = Math.max(f.stunDur, f.stateTime + 0.34);
      this.shakeAmp = Math.max(this.shakeAmp, 4.5);
      this.hooks.onPlayEnergyBlock?.();
      this.spawnPuffBurst(wallX, f.y - 46, 7, '#fff7e8');
      this.spawnPopup(wallX, f.y - 86, 'BOING!', '#ffe57f', '#9c4c1c', 0.96);
    }

    f.x = clamp(rawNextX, LEFT_WALL, RIGHT_WALL);
    f.y += f.vy * dt;

    if (f.y >= GROUND_Y) {
      f.y = GROUND_Y;
      f.vy = 0;
      f.airJumpsLeft = 1;
      if (wasAirborne) {
        // Trigger landing squash & elastic rebound!
        f.squashKind = 'land';
        f.squashTimer = 0.2;
        this.spawnPuffBurst(f.x, GROUND_Y - 2, f.state === 'air_slam' ? 8 : 4, '#fff7e8');
        if (f.state === 'jump') {
          f.state = 'idle';
          f.stateTime = 0;
          this.updateAutoFacing(f, this.getOpponentOf(f), true);
        } else if (f.state === 'air_slam' && !f.airSlamLanded) {
          f.airSlamLanded = true;
          f.vx *= 0.25;
          // Shockwave burst using fighter's pillow skin palette!
          this.spawnAirSlamShockwave(f.x, GROUND_Y - 4, f.pillowSkin);
          if (this.isOnlineMatch() && f.slot === this.getMySlot()) {
            this.hooks.sendPacket({
              game: 'pillowduel',
              k: 'vfx',
              gameId: this.gameId,
              round: this.round,
              slot: f.slot,
              kind: 'air_slam_land',
              x: Math.round(f.x),
              y: GROUND_Y - 4,
              facing: f.facing,
              pillowSkin: f.pillowSkin,
            });
          }
          // Small landing shockwave splash hitbox if mid-air dive didn't already hit
          if (advanceStates && !f.hitConfirmedThisSwing && (this.soloAiMode || f.slot === this.getMySlot())) {
            const def = this.getOpponentOf(f);
            if (
              def.state !== 'ko' &&
              def.invulnTimer <= 0 &&
              Math.abs(def.x - f.x) <= 132 &&
              def.y >= GROUND_Y - 58
            ) {
              f.hitConfirmedThisSwing = true;
              const dir: 1 | -1 = def.x >= f.x ? 1 : -1;
              const isGiant = f.swingHeavyGiant;
              const dmg = isGiant ? 24 : Math.round(16 * f.stats.heavyDamageMul);
              const kbMul = isGiant ? 1 : f.stats.finisherHeavyKbMul;
              f.energy = Math.min(MAX_ENERGY, f.energy + 15);
              this.resolveHitByAttacker(
                f,
                def,
                isGiant ? 'giant' : 'air_slam',
                dmg,
                Math.round(dir * (isGiant ? 410 : 295) * kbMul),
                Math.round((isGiant ? -260 : -190) * (1 + (kbMul - 1) * 0.5)),
                true,
                def.x,
                GROUND_Y - 38
              );
            }
          }
          // Whiffed air slam has ~0.22s brief landing recovery; landed hit recovers snappier
          f.airSlamRecoverTimer = f.hitConfirmedThisSwing ? 0.1 : AIR_SLAM_WHIFF_RECOVER;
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
    } else if (f.state === 'dodge') {
      f.vx *= Math.max(0, 1 - dt * 6);
      if (Math.random() < Math.min(0.85, dt * 36)) {
        this.spawnCyberAfterimage(f.x, f.y - 54, f.dodgeDir * 0.12, 42, 66);
      }
      if (f.stateTime >= DODGE_DUR) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        this.updateAutoFacing(f, this.getOpponentOf(f), true);
      }
    } else if (f.state === 'light') {
      const fd = getLightFrameData(f.lightComboStep, f.swingHeavyGiant, f.stats.lightFrameScale);
      if (f.stateTime >= fd.total) {
        const wasGiant = f.swingHeavyGiant;
        const finishedStep = f.lightComboStep;
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
        f.lightComboQueued = false;
        if (!wasGiant && finishedStep < 3) {
          // Ensure a full 450ms follow-up window from the end of step 1 / step 2
          f.lightComboWindowUntilMs = Math.max(
            f.lightComboWindowUntilMs,
            performance.now() + LIGHT_COMBO_WINDOW_MS
          );
        } else {
          this.resetLightCombo(f);
        }
      }
    } else if (f.state === 'heavy') {
      const dur = f.swingHeavyGiant ? GIANT_TOTAL : HEAVY_TOTAL;
      if (f.stateTime >= dur) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
      }
    } else if (f.state === 'air_slam') {
      if (f.airSlamLanded) {
        f.airSlamRecoverTimer = Math.max(0, f.airSlamRecoverTimer - dt);
        if (f.airSlamRecoverTimer <= 0) {
          f.state = 'idle';
          f.stateTime = 0;
          f.swingHeavyGiant = false;
          f.airSlamPlunged = false;
          f.airSlamLanded = false;
        }
      } else if (f.stateTime >= AIR_SLAM_TOTAL + 0.5) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
        f.airSlamPlunged = false;
      }
    } else if (f.state === 'uppercut') {
      if (f.stateTime >= UPPERCUT_TOTAL) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
        f.swingHeavyGiant = false;
      }
    } else if (f.state === 'throw' && f.stateTime >= THROW_TOTAL) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
    } else if (f.state === 'mini_throw' && f.stateTime >= MINI_THROW_TOTAL) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
    } else if (f.state === 'special') {
      const ultMeta = PILLOW_ULT_META[f.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
      const specTotal = ultMeta.isAttack ? SPECIAL_TOTAL : SPECIAL_UTILITY_TOTAL;
      if (f.stateTime >= specTotal) {
        f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'parry' && f.stateTime >= 0.24) {
      f.state = 'idle';
      f.stateTime = 0;
    } else if (f.state === 'hurt' && f.stateTime >= f.stunDur) {
      f.state = f.y < GROUND_Y - 1 ? 'jump' : 'idle';
      f.stateTime = 0;
      f.wallBouncedThisHurt = false;
      // Grant capped wakeup / recovery invulnerability (<= 0.5s hard cap)
      this.grantInvuln(f, WAKEUP_INVULN_SEC);
      f.comboHitsTaken = 0;
      this.updateAutoFacing(f, this.getOpponentOf(f), true);
    } else if (f.state === 'guard_break' && f.stateTime >= f.stunDur) {
      f.state = 'idle';
      f.stateTime = 0;
      f.wallBouncedThisHurt = false;
      f.guardHitsLeft = GUARD_MAX_HEAVY_HITS;
      f.guardRepairTimer = 0;
      f.guardExhaustLock = 0;
      f.guardGauge = f.stats.shieldMaxDuration;
      this.grantInvuln(f, WAKEUP_INVULN_SEC);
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

    // Track player tendencies (turtling guard / frequent jumping) for low-frequency smart counters
    if (player.state === 'guard') {
      this.aiPlayerGuardHoldSec = Math.min(3, this.aiPlayerGuardHoldSec + dt);
    } else {
      this.aiPlayerGuardHoldSec = Math.max(0, this.aiPlayerGuardHoldSec - dt * 1.4);
    }
    if (player.y < GROUND_Y - 26) {
      this.aiPlayerAirRecentSec = Math.min(3, this.aiPlayerAirRecentSec + dt * 1.6);
    } else {
      this.aiPlayerAirRecentSec = Math.max(0, this.aiPlayerAirRecentSec - dt * 0.45);
    }

    // Complete a queued AI Air Slam near the apex of its jump
    if (this.aiPendingAirSlam) {
      if (ai.state === 'jump' && ai.heavyCooldown <= 0 && ai.y < GROUND_Y - 76 && (ai.vy > -180 || dist < 125)) {
        this.aiPendingAirSlam = false;
        this.triggerAirSlam(ai);
        return;
      } else if (ai.y >= GROUND_Y - 4 && ai.state !== 'jump') {
        this.aiPendingAirSlam = false;
      }
    }

    // AI moderate 3-hit light combo follow-up
    if (this.aiComboRemaining > 0) {
      if (
        ai.state === 'hurt' ||
        ai.state === 'guard_break' ||
        ai.state === 'ko' ||
        player.state === 'ko' ||
        player.invulnTimer > 0.05 ||
        dist > 158
      ) {
        this.aiComboRemaining = 0;
      } else if (ai.state === 'light' && !ai.swingHeavyGiant && ai.lightComboStep < 3) {
        const fd = getLightFrameData(ai.lightComboStep, false, ai.stats.lightFrameScale);
        const readyToChain =
          ai.stateTime >= fd.startup + fd.active ||
          (ai.hitConfirmedThisSwing && ai.stateTime >= fd.startup + 0.055);
        if (readyToChain) {
          this.aiComboRemaining -= 1;
          ai.facing = dirToPlayer;
          this.triggerLight(ai);
          return;
        }
      }
    }

    // Low-frequency AI anti-air Uppercut when player jumps or dives in close!
    if (
      ai.y >= GROUND_Y - 4 &&
      ai.heavyCooldown <= 0 &&
      this.canAct(ai) &&
      nowMs >= this.aiNextUppercutAt &&
      dist < 142 &&
      (player.state === 'air_slam' || (player.y < GROUND_Y - 46 && this.aiPlayerAirRecentSec > 0.35))
    ) {
      this.aiNextUppercutAt = nowMs + 5800 + Math.random() * 3500;
      if (Math.random() < (player.state === 'air_slam' ? 0.38 : 0.24)) {
        ai.facing = dirToPlayer;
        this.triggerUppercut(ai);
        return;
      }
    }

    // React to incoming slipper or mini-pillow!
    const incomingProj = this.projectiles.find(
      (p) => p.owner !== ai.slot && !p.hitDone && Math.abs(p.x - ai.x) < 145
    );
    if (incomingProj && this.canAct(ai)) {
      if (
        ai.ultSkillId === 'spring_shield' &&
        ai.ultCooldown <= 0.01 &&
        (incomingProj.kind === 'mini_pillow' || incomingProj.kind === 'slipper') &&
        Math.random() < 0.28
      ) {
        ai.facing = dirToPlayer;
        this.triggerSpecial(ai);
        return;
      }
      if (Math.random() < 0.075) {
        if (
          ai.guardExhaustLock <= 0 &&
          ai.guardGauge > 0.35 &&
          (incomingProj.kind === 'slipper' || incomingProj.kind === 'mini_pillow') &&
          Math.random() < 0.5
        ) {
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
      if (nowMs >= this.aiGuardUntil || ai.guardGauge < 0.35 || ai.guardExhaustLock > 0) {
        ai.state = 'idle';
        ai.stateTime = 0;
        ai.guardRechargeDelay = Math.max(ai.guardRechargeDelay, GUARD_RECHARGE_DELAY_SEC);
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
        const aiCanCastUlt = ai.ultCooldown <= 0.01 && this.canAct(ai);
        const aiShouldCastUlt =
          aiCanCastUlt &&
          ((ai.ultSkillId === 'pillow_nova' && dist < 210 && Math.random() < 0.35) ||
            (ai.ultSkillId === 'meteor_pillows' && dist > 150 && dist < 560 && Math.random() < 0.32) ||
            (ai.ultSkillId === 'phantom_strike' && dist > 130 && dist < 480 && Math.random() < 0.34) ||
            (ai.ultSkillId === 'feather_tornado' && dist > 120 && dist < 500 && Math.random() < 0.34) ||
            (ai.ultSkillId === 'spring_shield' &&
              dist < 175 &&
              (player.state === 'light' || player.state === 'heavy' || player.state === 'dash') &&
              Math.random() < 0.42) ||
            (ai.ultSkillId === 'feather_veil' && (ai.hp <= ai.stats.maxHp * 0.84 || dist > 150) && Math.random() < 0.32));
        if (activeItem && Math.abs(activeItem.x - ai.x) < 260 && dist > 100) {
          this.aiMoveDir = activeItem.x > ai.x ? 1 : -1;
        } else if (aiShouldCastUlt) {
          ai.facing = dirToPlayer;
          this.triggerSpecial(ai);
          return;
        } else if (ai.item === 'slipper' && dist > 170 && dist < 560 && this.canAct(ai) && Math.random() < 0.5) {
          ai.facing = dirToPlayer;
          this.triggerLight(ai);
          return;
        } else if (
          dist >= 100 &&
          dist <= 230 &&
          ai.y >= GROUND_Y - 4 &&
          ai.heavyCooldown <= 0 &&
          nowMs >= this.aiNextAirSlamAt &&
          (player.state === 'guard' || this.aiPlayerGuardHoldSec > 0.55) &&
          this.canAct(ai) &&
          Math.random() < 0.26
        ) {
          // Low-frequency jump -> Air Slam to crack a turtling/guarding player
          ai.facing = dirToPlayer;
          this.aiNextAirSlamAt = nowMs + 6500 + Math.random() * 3500;
          ai.vx = dirToPlayer * ai.stats.moveSpeed * 0.95;
          this.triggerJump(ai);
          this.aiPendingAirSlam = true;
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
            this.aiComboRemaining = !playerCornered && Math.random() < 0.45 ? 1 : 0;
            this.triggerLight(ai);
            return;
          } else if (player.state === 'guard' && ai.heavyCooldown <= 0 && roll < 0.48) {
            this.triggerHeavy(ai);
            return;
          } else if (
            (player.state === 'light' || player.state === 'heavy') &&
            ai.guardExhaustLock <= 0 &&
            ai.guardGauge > 0.45 &&
            roll < 0.3
          ) {
            ai.guardPressedAt = nowMs;
            ai.state = 'guard';
            this.aiGuardUntil = nowMs + 320;
            return;
          } else if (roll < 0.58) {
            const comboRoll = Math.random();
            this.aiComboRemaining = playerCornered
              ? comboRoll < 0.28
                ? 1
                : 0
              : comboRoll < 0.36
                ? 2
                : comboRoll < 0.72
                  ? 1
                  : 0;
            this.triggerLight(ai);
            return;
          } else if (ai.heavyCooldown <= 0 && roll < 0.72) {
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
        ai.vx = this.aiMoveDir * ai.stats.moveSpeed * 0.86;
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
        const vx = Math.round(atk.facing * 455 * atk.stats.miniThrowSpeedMul);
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
          pillowSkin: atk.pillowSkin,
        });
        this.hooks.onPlayPillowWhoosh?.(false);
        this.spawnSkinParticles(px, py, 5, atk.pillowSkin, false);
        if (this.isOnlineMatch() && atk.slot === this.getMySlot()) {
          this.hooks.sendPacket({
            game: 'pillowduel',
            k: 'projectile',
            gameId: this.gameId,
            round: this.round,
            projId,
            ownerSlot: atk.slot,
            kind: 'mini_pillow',
            pillowSkin: atk.pillowSkin,
            x: px,
            y: py,
            vx,
            vy,
          });
        }
        continue;
      }

      // Ultimate skill execution (0.45s telegraph for 4 attack ults, 0.16s flourish for 2 utility ults)
      if (atk.state === 'special' && !atk.hitConfirmedThisSwing) {
        const ultMeta = PILLOW_ULT_META[atk.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
        const releaseAt = ultMeta.isAttack ? SPECIAL_STARTUP : SPECIAL_UTILITY_STARTUP;
        if (atk.stateTime >= releaseAt) {
          atk.hitConfirmedThisSwing = true;
          this.executeUltSkill(atk, def);
        }
        continue;
      }

      // Melee, Air Slam & Uppercut active window checks
      if (atk.hitConfirmedThisSwing) continue;
      if (
        atk.state !== 'light' &&
        atk.state !== 'heavy' &&
        atk.state !== 'air_slam' &&
        atk.state !== 'uppercut'
      ) {
        continue;
      }
      if (def.invulnTimer > 0) continue;

      const isGiant = atk.swingHeavyGiant;
      const isAirSlam = atk.state === 'air_slam';
      const isUppercut = atk.state === 'uppercut';
      const isHeavy = atk.state === 'heavy';
      const lightFd = getLightFrameData(atk.lightComboStep, isGiant, atk.stats.lightFrameScale);
      const startup = isAirSlam
        ? AIR_SLAM_STARTUP
        : isUppercut
          ? UPPERCUT_STARTUP
          : isGiant
            ? GIANT_STARTUP
            : isHeavy
              ? HEAVY_STARTUP
              : lightFd.startup;
      const active = isAirSlam
        ? AIR_SLAM_ACTIVE
        : isUppercut
          ? UPPERCUT_ACTIVE
          : isGiant
            ? GIANT_ACTIVE
            : isHeavy
              ? HEAVY_ACTIVE
              : lightFd.active;

      if (atk.stateTime < startup || atk.stateTime > startup + active) continue;

      if (isUppercut) {
        // Overhead + front-diagonal semicircle anti-air hitbox
        const reach = isGiant ? 148 : 118;
        const signedDx = (def.x - atk.x) * atk.facing;
        const dySigned = def.y - atk.y; // negative when opponent is above attacker!
        const inArcX = signedDx >= -32 && signedDx <= reach + 24;
        const inArcY = dySigned >= -178 && dySigned <= 38;
        if (inArcX && inArcY && def.state !== 'ko') {
          atk.hitConfirmedThisSwing = true;
          const isAntiAir = def.y < GROUND_Y - 14 || def.state === 'air_slam' || def.state === 'jump';
          const moveKind: PillowDuelMoveKind = isGiant ? 'giant' : 'uppercut';
          const damage = isGiant ? 24 : Math.round((isAntiAir ? 20 : 15) * atk.stats.heavyDamageMul);
          const kbMul = isGiant ? 1 : atk.stats.finisherHeavyKbMul;
          const kbX = Math.round(atk.facing * (isAntiAir ? 325 : 235) * kbMul);
          const kbY = Math.round((isAntiAir ? -565 : -435) * (1 + (kbMul - 1) * 0.35));
          const guardBreak = isGiant;
          const hitX = (atk.x + def.x) * 0.5;
          const hitY = Math.min(atk.y, def.y) - 62;
          this.resolveHitByAttacker(
            atk,
            def,
            moveKind,
            damage,
            kbX,
            kbY,
            guardBreak,
            hitX,
            hitY,
            undefined,
            isAntiAir
          );
        }
        continue;
      }

      const comboStep: PillowComboStep =
        !isGiant && atk.state === 'light' ? atk.lightComboStep : 1;
      const lightReach = comboStep === 3 ? 128 : comboStep === 2 ? 112 : 96;
      const reach = isGiant ? 168 : isHeavy ? 124 : isAirSlam ? 116 : lightReach;
      const hitCenterX = atk.x + atk.facing * (reach * 0.52);
      const dx = Math.abs(def.x - hitCenterX);
      const dySigned = def.y - atk.y;
      const verticalOk = isAirSlam ? dySigned >= -36 && dySigned <= 152 : Math.abs(dySigned) <= 78;
      const lightBackMargin = comboStep === 3 ? -34 : comboStep === 2 ? -28 : -24;
      const inFront = (def.x - atk.x) * atk.facing >= (isAirSlam ? -38 : lightBackMargin);

      if (inFront && dx <= reach * 0.58 + 26 && verticalOk && def.state !== 'ko') {
        atk.hitConfirmedThisSwing = true;
        const moveKind: PillowDuelMoveKind = isGiant
          ? 'giant'
          : isAirSlam
            ? 'air_slam'
            : isHeavy
              ? 'heavy'
              : 'light';
        const lightDmg = comboStep === 3 ? 15 : comboStep === 2 ? 12 : 10;
        const isLightFinisherHit = moveKind === 'light' && comboStep === 3;
        const lightKbScale = atk.stats.lightKbScale;
        const finisherHeavyMul =
          !isGiant && (isHeavy || isAirSlam || isLightFinisherHit) ? atk.stats.finisherHeavyKbMul : 1;
        const lightKbX = Math.round((comboStep === 3 ? 385 : comboStep === 2 ? 195 : 170) * lightKbScale * (isLightFinisherHit ? finisherHeavyMul : 1));
        const lightKbY = Math.round((comboStep === 3 ? -235 : comboStep === 2 ? -125 : -110) * lightKbScale * (isLightFinisherHit ? 1 + (finisherHeavyMul - 1) * 0.4 : 1));
        const damage = isGiant
          ? 24
          : isHeavy
            ? Math.round(22 * atk.stats.heavyDamageMul)
            : isAirSlam
              ? Math.round(16 * atk.stats.heavyDamageMul)
              : lightDmg;
        const kbX = atk.facing * (isGiant ? 435 : isHeavy ? Math.round(395 * finisherHeavyMul) : isAirSlam ? Math.round(305 * finisherHeavyMul) : lightKbX);
        const kbY = isGiant
          ? -275
          : isHeavy
            ? Math.round(-245 * (1 + (finisherHeavyMul - 1) * 0.4))
            : isAirSlam
              ? Math.round(-195 * (1 + (finisherHeavyMul - 1) * 0.4))
              : lightKbY;
        const guardBreak = isGiant || isHeavy || isAirSlam || (isLightFinisherHit && atk.stats.finisherGuardBreak);
        const hitX = (atk.x + def.x) * 0.5;
        const hitY = def.y - 52;

        if (moveKind === 'light' && comboStep < 3) {
          atk.lightComboWindowUntilMs = Math.max(
            atk.lightComboWindowUntilMs,
            performance.now() + LIGHT_COMBO_WINDOW_MS
          );
        }

        this.resolveHitByAttacker(
          atk,
          def,
          moveKind,
          damage,
          kbX,
          kbY,
          guardBreak,
          hitX,
          hitY,
          undefined,
          false,
          comboStep
        );
      }
    }
  }

  private executeUltSkill(atk: Fighter, def: Fighter): void {
    const isLocalCast = this.isOnlineMatch() && atk.slot === this.getMySlot();
    const skill = atk.ultSkillId;

    if (skill === 'pillow_nova') {
      // 1. 巨型枕芯爆破 (范围): ground-hugging shockwave left & right, medium-low dmg (24), jumpable/dodgeable/parryable
      const novaId = `${atk.slot}-nova-${this.projSeq++}`;
      this.novaWaves.push({
        id: novaId,
        owner: atk.slot,
        x: atk.x,
        radius: 26,
        maxRadius: NOVA_MAX_RADIUS,
        speed: NOVA_SPEED,
        pillowSkin: atk.pillowSkin,
        hitDone: false,
      });
      this.shakeAmp = Math.max(this.shakeAmp, 6);
      this.hooks.onPlayLowThud();
      this.spawnSkinParticles(atk.x, GROUND_Y - 18, 16, atk.pillowSkin, true);
      if (isLocalCast) {
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_cast',
          gameId: this.gameId,
          round: this.round,
          slot: atk.slot,
          ultSkillId: skill,
          x: Math.round(atk.x),
          y: Math.round(atk.y),
          facing: atk.facing,
          pillowSkin: atk.pillowSkin,
        });
      }
      return;
    }

    if (skill === 'meteor_pillows') {
      // 2. 陨石连环抱枕 (远程): 3 staggered small-radius pillows with red warning circles near opponent (9 dmg each)
      const spreadDir = def.x >= atk.x ? 1 : -1;
      const targets = [
        clamp(Math.round(def.x), LEFT_WALL + 24, RIGHT_WALL - 24),
        clamp(Math.round(def.x + spreadDir * 76), LEFT_WALL + 24, RIGHT_WALL - 24),
        clamp(Math.round(def.x - spreadDir * 68), LEFT_WALL + 24, RIGHT_WALL - 24),
      ];
      targets.forEach((txPos, idx) => {
        this.meteorStrikes.push({
          id: `${atk.slot}-met-${this.projSeq++}`,
          owner: atk.slot,
          x: txPos,
          delay: idx * 0.36,
          warnAge: 0,
          warnDur: METEOR_WARN_DUR,
          pillowSkin: atk.pillowSkin,
          impacted: false,
          fadeAge: 0,
        });
      });
      if (isLocalCast) {
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_cast',
          gameId: this.gameId,
          round: this.round,
          slot: atk.slot,
          ultSkillId: skill,
          x: Math.round(atk.x),
          y: Math.round(atk.y),
          facing: atk.facing,
          pillowSkin: atk.pillowSkin,
          targets,
        });
      }
      return;
    }

    if (skill === 'phantom_strike') {
      // 3. 幽灵闪现背拍 (突进): blink behind opponent and deliver a swift back-slap (26 dmg, moderate kb)
      for (let i = 0; i < 3; i++) {
        this.spawnCyberAfterimage(atk.x, atk.y - 54, atk.facing * 0.14, 44, 68);
      }
      const behindX = clamp(def.x - def.facing * 72, LEFT_WALL + 14, RIGHT_WALL - 14);
      atk.x = behindX;
      atk.targetX = behindX;
      atk.facing = def.x >= atk.x ? 1 : -1;
      this.hooks.onPlayPillowWhoosh?.(true);
      this.spawnSkinParticles(atk.x, atk.y - 52, 12, atk.pillowSkin, true);
      if (isLocalCast) {
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_cast',
          gameId: this.gameId,
          round: this.round,
          slot: atk.slot,
          ultSkillId: skill,
          x: Math.round(atk.x),
          y: Math.round(atk.y),
          facing: atk.facing,
          pillowSkin: atk.pillowSkin,
        });
        this.sendLocalStateNow();
      }
      if (
        def.state !== 'ko' &&
        def.invulnTimer <= 0 &&
        Math.abs(def.x - atk.x) <= 132 &&
        Math.abs(def.y - atk.y) <= 95
      ) {
        this.resolveHitByAttacker(
          atk,
          def,
          'special',
          26,
          atk.facing * 310,
          -185,
          true,
          (atk.x + def.x) * 0.5,
          def.y - 54
        );
      }
      return;
    }

    if (skill === 'feather_tornado') {
      // 4. 羽毛龙卷风 (控场): slow-moving compact pixel feather whirlwind (~2.0s), multi-hit low dmg & gentle push
      const projId = `${atk.slot}-tor-${this.projSeq++}-${Date.now().toString(36)}`;
      const px = atk.x + atk.facing * 48;
      const py = GROUND_Y - 50;
      const vx = atk.facing * 175;
      this.projectiles.push({
        id: projId,
        owner: atk.slot,
        kind: 'tornado',
        x: px,
        y: py,
        vx,
        vy: 0,
        age: 0,
        maxAge: TORNADO_DUR,
        spin: 0,
        reflected: false,
        hitDone: false,
        pillowSkin: atk.pillowSkin,
        lastHitAt: -10,
        hitCount: 0,
      });
      this.shakeAmp = Math.max(this.shakeAmp, 3.8);
      if (isLocalCast) {
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'projectile',
          gameId: this.gameId,
          round: this.round,
          projId,
          ownerSlot: atk.slot,
          kind: 'tornado',
          pillowSkin: atk.pillowSkin,
          x: px,
          y: py,
          vx,
          vy: 0,
        });
      }
      return;
    }

    if (skill === 'spring_shield') {
      // 5. 弹簧枕盾 (反制): 1.8s elastic barrier reflecting ranged pillows & bouncing back normal melee
      atk.springShieldTimer = SPRING_SHIELD_DUR;
      this.hooks.onPlayEnergyBlock?.();
      this.spawnPuffBurst(atk.x, atk.y - 52, 10, '#9cf4ff');
      this.spawnPopup(atk.x, atk.y - 102, '🛡️ BOING!', '#a8f0ff', '#165a7a', 1.08);
      if (isLocalCast) {
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_cast',
          gameId: this.gameId,
          round: this.round,
          slot: atk.slot,
          ultSkillId: skill,
          x: Math.round(atk.x),
          y: Math.round(atk.y),
          facing: atk.facing,
          pillowSkin: atk.pillowSkin,
        });
        this.sendLocalStateNow();
      }
      return;
    }

    if (skill === 'feather_veil') {
      // 6. 彩羽遮目 (干扰/微续航): lightly obscure opponent vision for 0.9s + heal caster 11% HP
      const healBase = Math.max(1, Math.round(atk.stats.maxHp * (FEATHER_VEIL_HEAL_HP / MAX_HP)));
      const healAmt = Math.min(healBase, atk.stats.maxHp - atk.hp);
      atk.hp = Math.min(atk.stats.maxHp, atk.hp + healBase);
      def.blindTimer = FEATHER_VEIL_BLIND_DUR;
      this.hooks.onPlayComboChord?.(3);
      this.spawnSkinParticles(atk.x, atk.y - 54, 22, atk.pillowSkin, true);
      this.spawnPopup(
        atk.x,
        atk.y - 104,
        PARTY_TEXT.pdVeilHealPop(Math.max(1, Math.round(healAmt || healBase))),
        '#98ffbe',
        '#1b6b3a',
        1.1
      );
      if (isLocalCast) {
        this.hooks.sendPacket({
          game: 'pillowduel',
          k: 'ult_cast',
          gameId: this.gameId,
          round: this.round,
          slot: atk.slot,
          ultSkillId: skill,
          x: Math.round(atk.x),
          y: Math.round(atk.y),
          facing: atk.facing,
          pillowSkin: atk.pillowSkin,
          healHp: healBase,
        });
        this.sendLocalStateNow();
      }
      this.syncBarsUI();
    }
  }

  private updateUltimates(dt: number): void {
    const localSlot = this.getMySlot();

    // 1. Update Pillow Nova ground-hugging shockwaves
    for (const w of this.novaWaves) {
      w.radius += w.speed * dt;
      if (!w.hitDone) {
        const target = w.owner === 'host' ? this.guestFighter : this.hostFighter;
        const ownerFighter = w.owner === 'host' ? this.hostFighter : this.guestFighter;
        const distX = Math.abs(target.x - w.x);
        const onGround = target.y >= GROUND_Y - 58;
        if (
          target.state !== 'ko' &&
          target.invulnTimer <= 0 &&
          onGround &&
          distX <= w.radius + 16 &&
          distX >= Math.max(0, w.radius - 46)
        ) {
          w.hitDone = true;
          if (this.soloAiMode || w.owner === localSlot) {
            const dir: 1 | -1 = target.x >= w.x ? 1 : -1;
            this.resolveHitByAttacker(
              ownerFighter,
              target,
              'special',
              24,
              dir * 290,
              -195,
              true,
              target.x,
              GROUND_Y - 36
            );
          }
        }
      }
    }
    this.novaWaves = this.novaWaves.filter((w) => w.radius < w.maxRadius);

    // 2. Update Meteor Pillow strikes (3 staggered red-circle drops)
    for (const m of this.meteorStrikes) {
      if (m.delay > 0) {
        m.delay = Math.max(0, m.delay - dt);
        continue;
      }
      if (!m.impacted) {
        m.warnAge += dt;
        if (m.warnAge >= m.warnDur) {
          m.impacted = true;
          this.hooks.onPlayLowThud();
          this.shakeAmp = Math.max(this.shakeAmp, 4.2);
          this.spawnSkinParticles(m.x, GROUND_Y - 18, 12, m.pillowSkin, true);
          const target = m.owner === 'host' ? this.guestFighter : this.hostFighter;
          const ownerFighter = m.owner === 'host' ? this.hostFighter : this.guestFighter;
          if (
            target.state !== 'ko' &&
            target.invulnTimer <= 0 &&
            Math.abs(target.x - m.x) <= METEOR_RADIUS + 20 &&
            target.y >= GROUND_Y - 96
          ) {
            if (this.soloAiMode || m.owner === localSlot) {
              const dir: 1 | -1 = target.x >= m.x ? 1 : -1;
              this.resolveHitByAttacker(
                ownerFighter,
                target,
                'special',
                9,
                dir * 180,
                -140,
                true,
                m.x,
                GROUND_Y - 40
              );
            }
          }
        }
      } else {
        m.fadeAge += dt;
      }
    }
    this.meteorStrikes = this.meteorStrikes.filter((m) => !m.impacted || m.fadeAge < 0.25);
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
        const pSkin: PillowSkinId = p.pillowSkin ?? 'cloud';
        const skinMeta = PILLOW_SKIN_META[pSkin];
        // Skin-matched trail particles behind spinning throw pillow
        if (Math.random() < Math.min(0.85, dt * 26)) {
          const pCol = p.reflected
            ? '#fff0a6'
            : skinMeta.particleColors[Math.floor(Math.random() * skinMeta.particleColors.length)];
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
            color: pCol,
            kind: skinMeta.particleKind,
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
            this.spawnPuffBurst(p.x, GROUND_Y - 8, 4, skinMeta.shockwaveColor);
          } else {
            p.hitDone = true;
            this.spawnSkinParticles(p.x, GROUND_Y - 12, 5, pSkin, false);
          }
        }
      } else {
        p.spin += dt * 12;
        if (Math.random() < 0.65) {
          this.spawnSkinParticles(p.x, p.y, 1, p.pillowSkin ?? 'cloud', false);
        }
      }

      if (p.hitDone) continue;

      const target = p.owner === 'host' ? this.guestFighter : this.hostFighter;
      const ownerFighter = p.owner === 'host' ? this.hostFighter : this.guestFighter;
      if (target.invulnTimer > 0) continue;

      // Accurate elliptical hitbox so normal jumps clearly hop over mini pillows, slippers & compact tornadoes
      const hitRx =
        p.kind === 'mini_pillow' ? 34 : p.kind === 'slipper' ? 40 : p.kind === 'tornado' ? 44 : 58;
      const hitRy =
        p.kind === 'mini_pillow' ? 28 : p.kind === 'slipper' ? 34 : p.kind === 'tornado' ? 48 : 44;
      const targetHurtY = target.y < GROUND_Y - 24 ? target.y - 54 : target.y - 46;
      const normDist =
        Math.pow((target.x - p.x) / hitRx, 2) + Math.pow((targetHurtY - p.y) / hitRy, 2);

      if (target.state !== 'ko' && normDist <= 1) {
        if (p.kind === 'tornado') {
          // Low-frequency multi-hit gentle pushback tornado (every 0.45s, 6 dmg, stays alive up to 2.0s)
          const lastAt = p.lastHitAt ?? -10;
          if (p.age - lastAt < TORNADO_TICK_SEC) continue;
          p.lastHitAt = p.age;
          p.hitCount = (p.hitCount ?? 0) + 1;
          if (this.soloAiMode || p.owner === localSlot) {
            const dir = p.vx >= 0 ? 1 : -1;
            this.resolveHitByAttacker(
              ownerFighter,
              target,
              'special',
              6,
              dir * 145,
              -70,
              false,
              p.x,
              p.y,
              p
            );
          } else {
            this.spawnSkinParticles(p.x, p.y, 6, p.pillowSkin ?? 'cloud', false);
          }
          continue;
        }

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
                : 24;
          const kbX =
            dir *
            (p.kind === 'mini_pillow'
              ? p.reflected
                ? 225
                : 185
              : p.kind === 'slipper'
                ? 255
                : 300);
          const kbY =
            p.kind === 'mini_pillow'
              ? p.reflected
                ? -145
                : -125
              : p.kind === 'slipper'
                ? -155
                : -190;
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
          this.spawnSkinParticles(p.x, p.y, 8, p.pillowSkin ?? 'cloud', false);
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
    proj?: Projectile,
    antiAir = false,
    comboStep: PillowComboStep = 1
  ): void {
    const atkSkin: PillowSkinId = proj?.pillowSkin ?? atk.pillowSkin ?? 'cloud';
    const isHeavyCategory =
      moveKind === 'heavy' || moveKind === 'air_slam' || moveKind === 'uppercut';
    const isFinisherOrHeavy = isHeavyCategory || (moveKind === 'light' && comboStep === 3);
    const poiseBonus = isHeavyCategory ? atk.stats.heavyStunBonus : 0;
    const guardBreakMul = isFinisherOrHeavy ? atk.stats.guardBreakBonusMul : 1;

    if (!this.soloAiMode) {
      // Online: send authoritative hit request — defer FLUFF!/BOP! popup & HP drop until defender's hit_confirm!
      const hitId = `${atk.slot}-h-${this.hitSeq++}-${Date.now().toString(36)}`;
      this.hooks.sendPacket({
        game: 'pillowduel',
        k: 'hit',
        gameId: this.gameId,
        round: this.round,
        hitId,
        attackerSlot: atk.slot,
        attackerSkin: atkSkin,
        moveKind,
        comboStep: moveKind === 'light' ? comboStep : undefined,
        damage,
        knockbackX: kbX,
        knockbackY: kbY,
        guardBreak,
        poiseBonus: poiseBonus > 0 ? poiseBonus : undefined,
        guardBreakMul: guardBreakMul > 1 ? guardBreakMul : undefined,
        antiAir,
        hitX,
        hitY,
        projId: proj?.id,
      });
      this.spawnPuffBurst(hitX, hitY, 4, '#fff7e8');
      return;
    }

    const now = performance.now();
    if (this.isInvulnerable(def, now)) {
      console.debug('[PillowDuel] damageBlockedReason: invuln_active (solo)', {
        moveKind,
        state: def.state,
        invulnTimer: Number(def.invulnTimer.toFixed(3)),
      });
      return;
    }

    // Solo AI mode: check Spring Shield first (reflects ranged pillows & bounces normal melee!)
    if (def.springShieldTimer > 0) {
      const isRanged = moveKind === 'mini_pillow' || moveKind === 'slipper';
      const isNormalMelee =
        moveKind === 'light' ||
        moveKind === 'heavy' ||
        moveKind === 'air_slam' ||
        moveKind === 'uppercut' ||
        moveKind === 'giant';
      if (isRanged && proj) {
        const dir: 1 | -1 = atk.x >= def.x ? 1 : -1;
        const isMini = proj.kind === 'mini_pillow';
        this.projectiles.push({
          id: `${def.slot}-sref-${this.projSeq++}`,
          owner: def.slot,
          kind: isMini ? 'mini_pillow' : 'slipper',
          x: def.x + dir * 38,
          y: def.y - 50,
          vx: dir * (isMini ? 600 : 620),
          vy: isMini ? -38 : -52,
          age: 0,
          maxAge: 2.0,
          spin: 0,
          reflected: true,
          hitDone: false,
          pillowSkin: isMini ? def.pillowSkin : undefined,
        });
        this.hooks.onPlayEnergyBlock?.();
        this.spawnPopup(def.x, def.y - 102, PARTY_TEXT.pdSpringBouncePop(), '#9cf4ff', '#13557a', 1.12);
        return;
      }
      if (isNormalMelee) {
        const pushDir = atk.x < def.x ? -1 : 1;
        atk.vx = pushDir * 290;
        atk.vy = -120;
        atk.state = 'hurt';
        atk.stateTime = 0;
        atk.stunDur = 0.26;
        this.resetLightCombo(atk);
        this.hitStopMs = 55;
        this.hooks.onPlayEnergyBlock?.();
        this.spawnPuffBurst(def.x + def.facing * 24, def.y - 52, 10, '#9cf4ff');
        this.spawnPopup(def.x, def.y - 104, PARTY_TEXT.pdSpringBouncePop(), '#9cf4ff', '#13557a', 1.12);
        return;
      }
    }

    // Solo AI mode: full local resolution including Just Dodge, Perfect Parry, & Special Guard Break!
    const isDefenderLocal = def.slot === this.getMySlot();
    const defGuardAvail = def.guardExhaustLock <= 0 && def.guardGauge > 0.01;
    const defGuarding = defGuardAvail && (def.state === 'guard' || (isDefenderLocal && this.inputGuard));
    const guardAgeMs = now - def.guardPressedAt;
    const isSpecialHit = moveKind === 'special';

    if (isDefenderLocal && (isSpecialHit || moveKind === 'heavy' || moveKind === 'air_slam' || moveKind === 'giant')) {
      const moveDir = (this.inputRight ? 1 : 0) - (this.inputLeft ? 1 : 0);
      if (
        moveDir !== 0 &&
        (def.state === 'guard' || this.inputGuard) &&
        guardAgeMs <= SPECIAL_DODGE_WINDOW_MS + def.stats.justDodgeBonusMs
      ) {
        this.performJustDodge(def, moveDir as 1 | -1, undefined, false);
        return;
      }
    }

    const parryLimitMs = isSpecialHit ? SPECIAL_PARRY_WINDOW_MS : PARRY_WINDOW_MS;
    const inParryWindow = defGuarding && guardAgeMs <= parryLimitMs;

    if (inParryWindow) {
      def.state = 'parry';
      def.stateTime = 0;
      def.parryFlash = 0.45;
      this.hitStopMs = isSpecialHit ? 95 : 70;
      this.shakeAmp = isSpecialHit ? 8 : 6;
      this.hooks.onPlayPillowParry?.();
      this.spawnParryEffect(def.x, def.y - 54, def.pillowSkin);
      if (def.stats.parryHealRatio > 0 && def.hp < def.stats.maxHp) {
        const healAmt = Math.max(1, Math.round(def.stats.maxHp * def.stats.parryHealRatio));
        const prevHp = def.hp;
        def.hp = Math.min(def.stats.maxHp, def.hp + healAmt);
        const gained = Math.round(def.hp - prevHp);
        if (gained > 0) {
          this.spawnPopup(def.x, def.y - 122, `+${gained} HP`, '#98ffbe', '#1b6b3a', 1.02);
          this.syncBarsUI();
        }
      }

      if (proj && proj.kind === 'tornado') {
        proj.hitDone = true;
      } else if (proj && (proj.kind === 'slipper' || proj.kind === 'mini_pillow')) {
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
          pillowSkin: isMini ? def.pillowSkin : undefined,
        });
      } else if (!proj || isSpecialHit) {
        const pushDir = atk.x < def.x ? -1 : 1;
        atk.vx = pushDir * (isSpecialHit ? 420 : 320);
        if (isSpecialHit) atk.vy = -210;
        atk.state = 'hurt';
        atk.stateTime = 0;
        atk.stunDur = isSpecialHit ? 0.56 : 0.36;
        this.resetLightCombo(atk);
      }
      return;
    }

    const isOverheadBypass = moveKind === 'air_slam';
    if (defGuarding && !guardBreak && !isOverheadBypass && !isSpecialHit) {
      def.vx = kbX * 0.42;
      this.hitStopMs = 45;
      this.hooks.onPlayEnergyBlock?.();
      this.spawnPuffBurst(hitX, hitY, 8, '#d9f4ff');
      this.spawnPopup(def.x, def.y - 98, 'BOING!', '#7fd6ff', '#1b4766', 0.95);
      return;
    }

    let finalDmg = damage;
    let brokeGuard = false;
    if (defGuarding && !isSpecialHit && (guardBreak || isOverheadBypass)) {
      if (def.guardHitsLeft > 1) {
        // 1st heavy hit on intact shield: crack shield (-1 durability) + 30% chip damage, NO guard break!
        def.guardHitsLeft = Math.max(1, def.guardHitsLeft - 1);
        def.guardRepairTimer = GUARD_REPAIR_SEC;
        def.guardCrackFlash = 0.48;
        def.guardGauge = Math.max(0.25, def.guardGauge - 0.35);
        const chipDmg = Math.max(1, Math.round(damage * HEAVY_CHIP_DAMAGE_RATIO));
        def.hp = Math.max(0, def.hp - chipDmg);
        def.tookDamageThisRound = true;
        def.vx = kbX * 0.52;
        def.hurtFlash = 0.16;
        if (def.hp <= 0) {
          def.state = 'ko';
          def.stateTime = 0;
          this.clearInvuln(def);
        }
        this.hitStopMs = 85;
        this.shakeAmp = Math.max(this.shakeAmp, 5.5);
        this.hooks.onPlayEnergyBlock?.();
        this.hooks.onPlayLowThud();
        this.spawnShieldCrackSparks(def.x + def.facing * 26, def.y - 54, def.facing, false);
        this.spawnPopup(
          def.x,
          def.y - 114,
          `-${chipDmg} ${tx('削血', 'CHIP')}`,
          '#ffb357',
          '#7c2d08',
          1.12
        );
        this.spawnPopup(
          def.x,
          def.y - 84,
          tx('🛡️ 护盾受裂 (1/2)', '🛡️ RETAK (1/2)'),
          '#ffe294',
          '#6b3b09',
          0.96
        );
        this.syncBarsUI();
        this.syncActionButtonsUI();
        return;
      }
      // 2nd heavy hit on cracked shield: shatter shield completely!
      def.guardHitsLeft = 0;
      def.guardRepairTimer = 0;
      finalDmg = isOverheadBypass
        ? Math.round(damage * Math.min(1.0, 0.92 * guardBreakMul))
        : Math.round(damage * Math.min(0.95, 0.78 * guardBreakMul));
      brokeGuard = true;
    } else if (defGuarding && isSpecialHit) {
      def.guardHitsLeft = 0;
      def.guardRepairTimer = 0;
      finalDmg = damage;
      brokeGuard = true;
    }

    if (moveKind === 'light') {
      this.refundHeavyCdOnLightHit(atk, comboStep);
    }

    this.applyDamageToFighter(
      def,
      finalDmg,
      kbX,
      kbY,
      moveKind,
      brokeGuard,
      atkSkin,
      antiAir,
      comboStep,
      poiseBonus,
      guardBreakMul
    );
  }

  private applyDamageToFighter(
    target: Fighter,
    damage: number,
    kbX: number,
    kbY: number,
    moveKind: PillowDuelMoveKind,
    brokeGuard: boolean,
    attackerSkin: PillowSkinId = 'cloud',
    antiAir = false,
    comboStep: PillowComboStep = 1,
    poiseBonus = 0,
    guardBreakMul = 1
  ): void {
    const skinMeta = PILLOW_SKIN_META[attackerSkin] ?? PILLOW_SKIN_META.cloud;
    const isLightFinisher = moveKind === 'light' && comboStep === 3;
    const isBig =
      moveKind === 'heavy' ||
      moveKind === 'air_slam' ||
      moveKind === 'uppercut' ||
      moveKind === 'giant' ||
      moveKind === 'special';
    target.comboHitsTaken =
      target.state === 'hurt' || target.state === 'guard_break' ? target.comboHitsTaken + 1 : 1;
    target.hp = Math.max(0, target.hp - damage);
    if (damage > 0) target.tookDamageThisRound = true;
    target.vx = kbX;
    target.vy = kbY;
    target.hurtFlash = 0.26;
    target.swingHeavyGiant = false;
    target.airSlamPlunged = false;
    target.airSlamLanded = false;
    target.airSlamRecoverTimer = 0;
    target.wallBouncedThisHurt = false;
    this.resetLightCombo(target);

    const nearCorner = target.x < LEFT_WALL + 115 || target.x > RIGHT_WALL - 115;

    if (target.hp <= 0) {
      target.state = 'ko';
      target.stateTime = 0;
      this.clearInvuln(target);
    } else if (brokeGuard) {
      target.state = 'guard_break';
      target.stateTime = 0;
      target.guardHitsLeft = 0;
      target.guardRepairTimer = 0;
      const baseGbStun = moveKind === 'air_slam' ? 0.68 : moveKind === 'special' ? 0.56 : 0.78;
      target.stunDur = baseGbStun * Math.min(1.25, guardBreakMul) + poiseBonus;
      this.hooks.onPlayEnergyBreak?.();
      this.spawnShieldCrackSparks(target.x + target.facing * 20, target.y - 54, target.facing, true);
    } else {
      target.state = 'hurt';
      target.stateTime = 0;
      target.stunDur =
        (moveKind === 'special'
          ? damage <= 10
            ? 0.18
            : 0.34
          : moveKind === 'uppercut' && antiAir
            ? 0.58
            : moveKind === 'uppercut'
              ? 0.42
              : isBig
                ? 0.32
                : isLightFinisher
                  ? 0.34
                  : moveKind === 'light' && comboStep === 2
                    ? 0.25
                    : moveKind === 'mini_pillow'
                      ? 0.2
                      : 0.21) + poiseBonus;
      // Corner combo escape protection: allow a full 3-hit light combo before granting capped wakeup invuln!
      const hitLimit = moveKind === 'light' ? 3 : 2;
      if (target.comboHitsTaken >= hitLimit && nearCorner && !antiAir) {
        this.grantInvuln(target, WAKEUP_INVULN_SEC);
        target.stunDur = 0.24;
      }
    }

    this.hitStopMs = brokeGuard
      ? 95
      : isLightFinisher
        ? LIGHT_FINISHER_HITSTOP_MS
        : isBig
          ? 70
          : 50;
    this.shakeAmp = brokeGuard
      ? 8.5
      : moveKind === 'giant' || moveKind === 'special'
        ? 8.5
        : moveKind === 'uppercut' && antiAir
          ? 7.5
          : isBig
            ? 6
            : isLightFinisher
              ? 5.6
              : 3.2;

    this.hooks.onPlayPillowHit?.(
      moveKind === 'slipper' || moveKind === 'mini_pillow'
        ? 'light'
        : moveKind === 'air_slam' || moveKind === 'uppercut'
          ? 'heavy'
          : moveKind
    );
    if (isLightFinisher) {
      this.hooks.onPlayComboChord?.(3);
    }
    const particleCount =
      moveKind === 'giant'
        ? 38
        : moveKind === 'special'
          ? 28
          : isLightFinisher
            ? 22
            : isBig
              ? 20
              : 10;
    this.spawnSkinParticles(
      target.x,
      target.y - 54,
      particleCount,
      attackerSkin,
      isBig || brokeGuard || isLightFinisher
    );

    if (brokeGuard) {
      const popTxt = moveKind === 'air_slam' ? PARTY_TEXT.pdAirSlamPop() : PARTY_TEXT.pdGuardBreakPop();
      this.spawnPopup(
        target.x,
        target.y - 106,
        popTxt,
        skinMeta.popupBigFill,
        skinMeta.popupBigStroke,
        1.25
      );
    } else if (moveKind === 'uppercut' && antiAir) {
      this.spawnPopup(
        target.x,
        target.y - 108,
        PARTY_TEXT.pdAntiAirPop(),
        skinMeta.popupBigFill,
        skinMeta.popupBigStroke,
        1.26
      );
    } else if (isLightFinisher) {
      this.spawnPopup(
        target.x,
        target.y - 104,
        'COMBO!',
        skinMeta.popupBigFill,
        skinMeta.popupBigStroke,
        1.22
      );
    } else {
      const word =
        moveKind === 'giant'
          ? GIANT_WORDS[Math.floor(Math.random() * GIANT_WORDS.length)]
          : moveKind === 'air_slam'
            ? AIR_SLAM_WORDS[Math.floor(Math.random() * AIR_SLAM_WORDS.length)]
            : moveKind === 'uppercut'
              ? UPPERCUT_WORDS[Math.floor(Math.random() * UPPERCUT_WORDS.length)]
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
        isBig ? skinMeta.popupBigFill : skinMeta.popupFill,
        isBig ? skinMeta.popupBigStroke : skinMeta.popupStroke,
        isBig ? 1.22 : 0.96
      );
    }
  }

  // === Particles & Juice ===

  private spawnFeathers(x: number, y: number, count: number, includeStars: boolean): void {
    this.spawnSkinParticles(x, y, count, 'cloud', includeStars);
  }

  private spawnSkinParticles(
    x: number,
    y: number,
    count: number,
    skin: PillowSkinId,
    includeStars: boolean
  ): void {
    const meta = PILLOW_SKIN_META[skin] ?? PILLOW_SKIN_META.cloud;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 230;
      const pKind =
        skin === 'batik' && i % 2 === 1 ? 'gold_flake' : meta.particleKind;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 24,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7,
        swayPhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 0.78 + Math.random() * 0.72,
        size: pKind === 'crumb' || pKind === 'pixel_sq' ? 5 + Math.random() * 4.5 : 7 + Math.random() * 5.5,
        color: meta.particleColors[i % meta.particleColors.length],
        kind: pKind,
      });
    }
    if (includeStars) {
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
          maxLife: 0.48 + Math.random() * 0.28,
          size: 7 + Math.random() * 5,
          color: meta.accentColors[i % meta.accentColors.length],
          kind: skin === 'cyber' ? 'pixel_sq' : 'star',
        });
      }
    }
  }

  private spawnAirSlamShockwave(x: number, y: number, skin: PillowSkinId): void {
    const meta = PILLOW_SKIN_META[skin] ?? PILLOW_SKIN_META.cloud;
    this.shakeAmp = Math.max(this.shakeAmp, 6.5);
    this.hooks.onPlayLowThud();
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      swayPhase: 0,
      life: 0,
      maxLife: 0.34,
      size: 28,
      color: meta.shockwaveColor,
      kind: 'shockwave',
    });
    this.spawnSkinParticles(x, y - 14, 14, skin, true);
    this.spawnPopup(x, y - 54, 'SLAM!', meta.popupBigFill, meta.popupBigStroke, 1.08);
  }

  private spawnUppercutLaunchVfx(x: number, y: number, facing: 1 | -1, skin: PillowSkinId): void {
    const meta = PILLOW_SKIN_META[skin] ?? PILLOW_SKIN_META.cloud;
    this.spawnPuffBurst(x, y - 6, 7, meta.shockwaveColor);
    this.spawnSkinParticles(x + facing * 18, y - 56, 8, skin, false);
    this.spawnPopup(x + facing * 14, y - 92, PARTY_TEXT.pdUppercutPop(), meta.popupFill, meta.popupStroke, 0.94);
  }

  private spawnShieldCrackSparks(x: number, y: number, facing: 1 | -1, shattered: boolean): void {
    const count = shattered ? 18 : 11;
    const colors = shattered
      ? ['#ff7b54', '#ffe169', '#88e8ff', '#ffffff']
      : ['#ffb84d', '#ffe885', '#9ce8ff', '#ffffff'];
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      swayPhase: 0,
      life: 0,
      maxLife: shattered ? 0.34 : 0.24,
      size: shattered ? 24 : 16,
      color: shattered ? '#ff935c' : '#ffd166',
      kind: 'ring',
    });
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = (shattered ? 170 : 120) + Math.random() * (shattered ? 220 : 150);
      this.particles.push({
        x: x + facing * 4,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (shattered ? 80 : 40),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        swayPhase: 0,
        life: 0,
        maxLife: (shattered ? 0.56 : 0.38) + Math.random() * 0.22,
        size: shattered ? 6.5 + Math.random() * 4.5 : 5 + Math.random() * 3.5,
        color: colors[i % colors.length],
        kind: i % 2 === 0 ? 'star' : 'porcelain',
      });
    }
  }

  private spawnCyberAfterimage(x: number, y: number, rot: number, w: number, h: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      rot,
      vrot: 0,
      swayPhase: 0,
      life: 0,
      maxLife: 0.22,
      size: 1,
      color: Math.random() < 0.5 ? '#00f5ff' : '#ff38c7',
      kind: 'afterimage',
      w,
      h,
    });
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

  private spawnParryEffect(x: number, y: number, skin: PillowSkinId = 'cloud'): void {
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
    this.spawnSkinParticles(x, y, 8, skin, true);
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
      if (p.kind === 'feather' || p.kind === 'petal' || p.kind === 'confetti') {
        p.swayPhase += dt * (p.kind === 'confetti' ? 5.6 : 4.2);
        p.vx *= Math.max(0, 1 - dt * (p.kind === 'confetti' ? 2.4 : 3.8));
        p.vy = Math.min(p.kind === 'confetti' ? 115 : 72, p.vy + 220 * dt);
        p.x += (p.vx + Math.sin(p.swayPhase) * (p.kind === 'confetti' ? 42 : 34)) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      } else if (p.kind === 'gold_flake' || p.kind === 'porcelain' || p.kind === 'crumb') {
        p.vx *= Math.max(0, 1 - dt * 2.8);
        p.vy = Math.min(260, p.vy + 420 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      } else if (p.kind === 'pixel_sq') {
        p.vx *= Math.max(0, 1 - dt * 3.6);
        p.vy *= Math.max(0, 1 - dt * 3.2);
        p.x += p.vx * dt;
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
      } else if (p.kind === 'shockwave') {
        p.size += dt * 410;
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

    const p1Max = Math.max(1, this.hostFighter.stats.maxHp);
    const p2Max = Math.max(1, this.guestFighter.stats.maxHp);
    this.p1HpFill.style.width = `${clamp((this.hostFighter.hp / p1Max) * 100, 0, 100)}%`;
    this.p1HpTrail.style.width = `${clamp((this.hostFighter.trailHp / p1Max) * 100, 0, 100)}%`;
    this.p2HpFill.style.width = `${clamp((this.guestFighter.hp / p2Max) * 100, 0, 100)}%`;
    this.p2HpTrail.style.width = `${clamp((this.guestFighter.trailHp / p2Max) * 100, 0, 100)}%`;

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
    const ultCd = local.ultCooldown;
    const onUltCd = ultCd > 0.01;
    const specReady = !onUltCd && this.phase === 'fighting';
    this.btnSpecial.disabled = this.phase !== 'fighting' || onUltCd;
    this.btnSpecial.classList.toggle('ready', specReady);
    this.btnSpecial.classList.toggle('on-cd', onUltCd);
    const specIco = this.btnSpecial.querySelector('.pd-btn-ico');
    if (specIco) specIco.textContent = (PILLOW_ULT_META[local.ultSkillId] ?? PILLOW_ULT_META.pillow_nova).icon;
    if (onUltCd) {
      const deg = Math.round(clamp(ultCd / Math.max(0.1, local.stats.ultCdMax), 0, 1) * 360);
      this.btnSpecialCdMask.style.setProperty('--cd-deg', `${deg}deg`);
      this.btnSpecialCdNum.textContent = ultCd.toFixed(1);
    } else {
      this.btnSpecialCdMask.style.setProperty('--cd-deg', '0deg');
      this.btnSpecialCdNum.textContent = '';
    }

    // Basic guard shield ring indicator around guard button (cracked amber when 1/2, blinks red when low, dims when exhausted)
    const guardRatio = clamp(local.guardGauge / Math.max(0.1, local.stats.shieldMaxDuration), 0, 1);
    const guardExhausted = local.guardExhaustLock > 0;
    const guardLow = !guardExhausted && guardRatio < 0.35;
    const guardCracked = !guardExhausted && local.guardHitsLeft <= 1;
    this.btnGuard.classList.toggle('cracked-shield', guardCracked);
    this.btnGuard.classList.toggle('low-shield', guardLow);
    this.btnGuard.classList.toggle('exhausted', guardExhausted);
    this.btnGuardRing.style.setProperty('--guard-deg', `${Math.round(guardRatio * 360)}deg`);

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

    // Shared Heavy radial cooldown mask + countdown + ready highlight
    const heavyCd = local.heavyCooldown;
    const onHeavyCd = heavyCd > 0.01;
    this.btnHeavy.classList.toggle('on-cd', onHeavyCd);
    if (onHeavyCd) {
      const deg = Math.round(clamp(heavyCd / Math.max(0.1, local.stats.heavyCdMax), 0, 1) * 360);
      this.btnHeavyCdMask.style.setProperty('--cd-deg', `${deg}deg`);
      this.btnHeavyCdNum.textContent = heavyCd.toFixed(1);
    } else {
      this.btnHeavyCdMask.style.setProperty('--cd-deg', '0deg');
      this.btnHeavyCdNum.textContent = '';
    }

    // Mini-pillow throw circular radial cooldown mask
    const throwCd = local.miniThrowCooldown;
    const onThrowCd = throwCd > 0.01;
    this.btnThrow.classList.toggle('on-cd', onThrowCd);
    if (onThrowCd) {
      const deg = Math.round(clamp(throwCd / Math.max(0.1, local.stats.miniThrowCdMax), 0, 1) * 360);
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
      this.hostFighter.state === 'uppercut' ||
      this.hostFighter.state === 'mini_throw' ||
      this.hostFighter.state === 'special';
    if (hostOnTop) {
      this.drawFighter(ctx, this.guestFighter);
      this.drawFighter(ctx, this.hostFighter);
    } else {
      this.drawFighter(ctx, this.hostFighter);
      this.drawFighter(ctx, this.guestFighter);
    }

    // 4. Projectiles & Ultimate ground/aerial effects (nova shockwaves, meteor pillows)
    this.drawUltEffects(ctx);
    this.drawProjectiles(ctx);

    // 5. Particles & Comic Popups
    this.drawParticles(ctx);
    this.drawPopups(ctx);

    // 6. Special move banner flash & Feather Veil blind overlay
    if (this.specialBannerTimer > 0) {
      this.drawSpecialBanner(ctx);
    }
    this.drawBlindVeil(ctx);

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

    // Downward plunge speed lines during Air Slam!
    if (f.state === 'air_slam' && f.airSlamPlunged && !f.airSlamLanded && f.y < GROUND_Y - 8) {
      const skinMeta = PILLOW_SKIN_META[f.pillowSkin] ?? PILLOW_SKIN_META.cloud;
      ctx.save();
      ctx.strokeStyle = skinMeta.arcMid;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const lx = drawX + i * 22;
        const ly = drawY - 78 - Math.abs(i) * 14;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly - 44);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Special (0.45s telegraph ring + sweet-spot flash for attack ults!) & Heavy anticipation charge aura
    const ultMetaDraw = PILLOW_ULT_META[f.ultSkillId] ?? PILLOW_ULT_META.pillow_nova;
    if (
      (f.state === 'heavy' && f.stateTime < HEAVY_STARTUP) ||
      (f.state === 'special' && ultMetaDraw.isAttack && f.stateTime < SPECIAL_STARTUP)
    ) {
      const isSpec = f.state === 'special';
      const dur = isSpec ? SPECIAL_STARTUP : HEAVY_STARTUP;
      const p = clamp(f.stateTime / dur, 0, 1);
      const inSweetSpot = isSpec && SPECIAL_STARTUP - f.stateTime <= SPECIAL_DODGE_WINDOW_MS / 1000;
      ctx.save();
      if (isSpec) {
        // Outer shrinking telegraph ring
        ctx.strokeStyle = inSweetSpot
          ? `rgba(255, 92, 92, ${0.82 + 0.18 * Math.sin(this.elapsedSec * 45)})`
          : `rgba(255, 220, 96, ${0.52 + p * 0.45})`;
        ctx.lineWidth = inSweetSpot ? 6.5 : 4.5;
        ctx.beginPath();
        ctx.arc(drawX, drawY - 52, 74 - p * 42, 0, Math.PI * 2);
        ctx.stroke();

        // Inner inflating glow aura
        const glow = ctx.createRadialGradient(drawX, drawY - 52, 8, drawX, drawY - 52, 48 + p * 24);
        glow.addColorStop(0, inSweetSpot ? 'rgba(255, 110, 90, 0.48)' : 'rgba(255, 232, 120, 0.42)');
        glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(drawX, drawY - 52, 48 + p * 24, 0, Math.PI * 2);
        ctx.fill();

        // Crisp warning badge above caster head
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = inSweetSpot ? '#ff595e' : '#ffe066';
        ctx.strokeStyle = '#381a12';
        ctx.lineWidth = 3.5;
        const warnTxt = inSweetSpot ? '⚡ DODGE / PARRY!' : '⚠️ 蓄力预警';
        ctx.strokeText(warnTxt, drawX, drawY - 122);
        ctx.fillText(warnTxt, drawX, drawY - 122);
      } else {
        ctx.strokeStyle = `rgba(255, 178, 66, ${0.4 + p * 0.55})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(drawX, drawY - 52, 58 - p * 22, 0, Math.PI * 2);
        ctx.stroke();
      }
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

    // Spring Shield elastic pillow barrier (1.8s counterplay dome!)
    if (f.springShieldTimer > 0 && f.state !== 'ko') {
      const pulse = 1 + Math.sin(this.elapsedSec * 14) * 0.04;
      const alpha = clamp(f.springShieldTimer / 0.35, 0.3, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(drawX, drawY - 52);
      ctx.scale(pulse, pulse);
      const dome = ctx.createRadialGradient(0, 0, 14, 0, 0, 56);
      dome.addColorStop(0, 'rgba(162, 244, 255, 0.14)');
      dome.addColorStop(0.75, 'rgba(110, 224, 255, 0.36)');
      dome.addColorStop(1, 'rgba(255, 255, 255, 0.65)');
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7efcff';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 56, this.elapsedSec * 4, this.elapsedSec * 4 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Basic Guard Shield Gauge under fighter's feet (visible while guarding, low, or exhausted)
    if (
      this.phase === 'fighting' &&
      f.state !== 'ko' &&
      (f.state === 'guard' || f.guardExhaustLock > 0 || f.guardGauge < f.stats.shieldMaxDuration - 0.04)
    ) {
      const ratio = clamp(f.guardGauge / Math.max(0.1, f.stats.shieldMaxDuration), 0, 1);
      const isExhausted = f.guardExhaustLock > 0;
      const isLow = !isExhausted && ratio < 0.35;
      const blinkRed = isLow && Math.floor(this.elapsedSec * 14) % 2 === 0;
      const barW = 54;
      const barH = 6;
      const bx = drawX - barW * 0.5;
      const by = GROUND_Y + 13;
      ctx.save();
      ctx.fillStyle = 'rgba(28, 18, 14, 0.72)';
      ctx.beginPath();
      ctx.roundRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 5);
      ctx.fill();
      if (isExhausted) {
        const recRatio = clamp(1 - f.guardExhaustLock / GUARD_EXHAUST_LOCK_SEC, 0, 1);
        ctx.fillStyle = 'rgba(255, 108, 108, 0.78)';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW * recRatio, barH, 3);
        ctx.fill();
      } else {
        ctx.fillStyle = blinkRed ? '#ff595e' : isLow ? '#ff9f43' : '#74d6ff';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW * ratio, barH, 3);
        ctx.fill();
      }
      ctx.restore();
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
    } else if (f.state === 'dodge') {
      rot = f.dodgeDir * 0.22;
      scaleX *= 1.16;
      scaleY *= 0.86;
      offsetY = -4;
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
      const step: PillowComboStep = f.swingHeavyGiant ? 1 : f.lightComboStep;
      const { startup, active, total } = getLightFrameData(step, f.swingHeavyGiant);
      if (f.stateTime < startup) {
        // Phase 1: Anticipation
        const p = f.stateTime / startup;
        if (step === 3) {
          // Turnaround wind-up spin for whirlwind finisher!
          rot = -f.facing * (0.26 * p);
          scaleX *= 1 - 0.34 * p;
          scaleY *= 1 + 0.08 * p;
          offsetX = -f.facing * (10 * p);
        } else if (step === 2) {
          rot = -f.facing * (0.18 * p);
          scaleX *= 1 - 0.08 * p;
          scaleY *= 1 + 0.06 * p;
          offsetX = -f.facing * (6 * p);
        } else {
          rot = -f.facing * (0.14 * p);
          scaleX *= 1 - 0.06 * p;
          scaleY *= 1 + 0.05 * p;
          offsetX = -f.facing * (5 * p);
        }
      } else if (f.stateTime <= startup + active) {
        // Phase 2: Active
        const p = (f.stateTime - startup) / active;
        const punch = Math.sin(p * Math.PI);
        if (step === 3) {
          // Explosive spinning whirlwind follow-through!
          const spinFlip = Math.cos(p * Math.PI * 2);
          rot = f.facing * (0.28 * punch - 0.08);
          scaleX *= (1.2 + 0.08 * punch) * (0.72 + 0.28 * Math.abs(spinFlip));
          scaleY *= 0.88 - 0.04 * punch;
          offsetX = f.facing * (16 + 8 * punch);
          offsetY = -4 * punch;
        } else if (step === 2) {
          // Wide forward-stepping horizontal sweep!
          rot = f.facing * (0.21 + 0.06 * punch);
          scaleX *= 1.16 + 0.05 * punch;
          scaleY *= 0.9 - 0.03 * punch;
          offsetX = f.facing * (13 + 5 * punch);
        } else {
          // Quick forward jab!
          rot = f.facing * (0.16 + 0.05 * punch);
          scaleX *= 1.12 + 0.04 * punch;
          scaleY *= 0.92 - 0.03 * punch;
          offsetX = f.facing * (9 + 4 * punch);
        }
      } else {
        // Phase 3: Recovery (elastic settle)
        const p = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        const ease = 1 - p;
        const spring = Math.sin(p * Math.PI) * 0.04;
        rot = f.facing * (step === 3 ? 0.2 : 0.14) * ease - f.facing * spring;
        scaleX *= 1 + (step === 3 ? 0.1 : 0.08) * ease - spring;
        scaleY *= 1 - (step === 3 ? 0.08 : 0.06) * ease + spring;
        offsetX = f.facing * (step === 3 ? 12 : 8) * ease;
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
      } else if (!f.airSlamLanded) {
        // Phase 2: Fast vertical downward slam!
        rot = f.facing * 0.24;
        scaleX *= 0.94;
        scaleY *= 1.14;
        offsetX = f.facing * 6;
      } else {
        // Phase 3: Grounded shockwave squash & brief 0.22s whiff recovery
        const p = clamp(f.airSlamRecoverTimer / AIR_SLAM_WHIFF_RECOVER, 0, 1);
        rot = f.facing * 0.16 * p;
        scaleX *= 1 + 0.14 * p;
        scaleY *= 1 - 0.12 * p;
      }
    } else if (f.state === 'uppercut') {
      if (f.stateTime < UPPERCUT_STARTUP) {
        // Phase 1: Quick low coil before rising uppercut!
        const p = f.stateTime / UPPERCUT_STARTUP;
        rot = -f.facing * (0.16 * p);
        scaleX *= 1 + 0.12 * p;
        scaleY *= 1 - 0.14 * p;
        offsetY = 6 * p;
      } else if (f.stateTime <= UPPERCUT_STARTUP + UPPERCUT_ACTIVE) {
        // Phase 2: Explosive upward anti-air swing!
        const p = (f.stateTime - UPPERCUT_STARTUP) / UPPERCUT_ACTIVE;
        rot = f.facing * (0.2 - p * 0.34);
        scaleX *= 0.9;
        scaleY *= 1.16;
        offsetX = f.facing * 10;
        offsetY = -8;
      } else {
        // Phase 3: Airborne settle
        const p = clamp(
          (f.stateTime - UPPERCUT_STARTUP - UPPERCUT_ACTIVE) /
            Math.max(0.01, UPPERCUT_TOTAL - UPPERCUT_STARTUP - UPPERCUT_ACTIVE),
          0,
          1
        );
        const ease = 1 - p;
        rot = -f.facing * 0.12 * ease;
        scaleX *= 1 - 0.06 * ease;
        scaleY *= 1 + 0.06 * ease;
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
      rot = Math.sin(this.elapsedSec * 4.5) * 0.09;
      scaleX = 1.14;
      scaleY = 0.76;
      offsetY = 10;
    } else if (f.state === 'win') {
      if (this.roundWinnerPerfect) {
        const hop = Math.abs(Math.sin(f.stateTime * 6.8));
        const spin = Math.cos(f.stateTime * 9.6);
        offsetY = -hop * 34;
        scaleX *= Math.abs(spin) < 0.2 ? (spin >= 0 ? 0.2 : -0.2) : spin;
        scaleY *= 1 + hop * 0.12 - (1 - hop) * 0.07;
        rot = Math.sin(f.stateTime * 6.8) * 0.1;

        ctx.save();
        const pulse = 0.75 + 0.25 * Math.sin(this.elapsedSec * 9);
        const haloR = 68 + 10 * pulse;
        const grad = ctx.createRadialGradient(0, -56 + offsetY * 0.5, 10, 0, -56 + offsetY * 0.5, haloR);
        grad.addColorStop(0, 'rgba(255, 245, 178, 0.72)');
        grad.addColorStop(0.55, 'rgba(255, 206, 68, 0.34)');
        grad.addColorStop(1, 'rgba(255, 184, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -56 + offsetY * 0.5, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 224, 96, ${0.5 + 0.3 * pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, -4, 46 + 6 * pulse, 13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        const hop = Math.abs(Math.sin(f.stateTime * 7.2));
        offsetY = -hop * 20;
        rot = Math.sin(f.stateTime * 7.2) * 0.09;
        scaleX *= 1 - hop * 0.05 + (1 - hop) * 0.06;
        scaleY *= 1 + hop * 0.08 - (1 - hop) * 0.06;
      }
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
      const ratio = clamp(f.miniThrowCooldown / Math.max(0.1, f.stats.miniThrowCdMax), 0, 1);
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
    const isGiantBuff = f.swingHeavyGiant || (f.item === 'giant_pillow' && f.itemCharges > 0);
    const skin: PillowSkinId = f.pillowSkin ?? 'cloud';

    if (f.state === 'guard' || f.state === 'parry') {
      // Raised cozy embroidered cushion shield with 2-hit durability cracks & pips
      const isCracked = f.guardHitsLeft <= 1;
      const crackJitter =
        f.guardCrackFlash > 0 ? Math.sin(f.guardCrackFlash * 72) * 3.2 : 0;
      const gx = f.facing * 32 + crackJitter;
      const gy = -56;
      ctx.save();
      ctx.translate(gx, gy);
      if (f.state === 'parry' || f.parryFlash > 0) {
        ctx.strokeStyle = '#ffe159';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.guardCrackFlash > 0) {
        ctx.strokeStyle = `rgba(255, 168, 66, ${clamp(f.guardCrackFlash * 2.2, 0, 0.9)})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 31 + (0.48 - f.guardCrackFlash) * 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isCracked ? '#fff0d6' : '#e8f7ff';
      ctx.strokeStyle = isCracked ? '#ff9436' : '#6db8e6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-16, -24, 32, 48, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡️', 0, 1);

      // Visible fracture cracks when shield has absorbed 1 heavy hit (1/2 left)
      if (isCracked) {
        ctx.strokeStyle = '#9c3a0e';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-12, -16);
        ctx.lineTo(-3, -6);
        ctx.lineTo(-7, 2);
        ctx.lineTo(4, 12);
        ctx.lineTo(11, 18);
        ctx.moveTo(11, -13);
        ctx.lineTo(2, -3);
        ctx.lineTo(8, 5);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 214, 128, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-11, -15);
        ctx.lineTo(-2, -5);
        ctx.lineTo(-6, 3);
        ctx.lineTo(5, 13);
        ctx.stroke();
      }

      // 2-hit durability pips above the shield (full: 2 cyan pips; cracked: 1 amber + 1 hollow)
      for (let pip = 0; pip < GUARD_MAX_HEAVY_HITS; pip++) {
        const pxPip = (pip - 0.5) * 12;
        const pyPip = -32;
        const intact = pip < f.guardHitsLeft;
        ctx.save();
        ctx.translate(pxPip, pyPip);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = intact ? (isCracked ? '#ff9f43' : '#7ae3ff') : 'rgba(28, 22, 20, 0.55)';
        ctx.strokeStyle = intact ? '#ffffff' : 'rgba(255, 180, 120, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-3.5, -3.5, 7, 7);
        ctx.strokeRect(-3.5, -3.5, 7, 7);
        ctx.restore();
      }

      ctx.restore();
      return;
    }

    // Calculate pillow swing transform
    let px = f.facing * 26;
    let py = -48;
    let pRot = f.facing * 0.2;
    let pw = isGiantBuff ? 76 : 40;
    let ph = isGiantBuff ? 48 : 26;
    let isActiveSwing = false;

    if (f.state === 'light') {
      const step: PillowComboStep = f.swingHeavyGiant ? 1 : f.lightComboStep;
      const { startup, active, total } = getLightFrameData(
        step,
        f.swingHeavyGiant,
        f.stats.lightFrameScale
      );
      if (f.stateTime < startup) {
        const t = f.stateTime / startup;
        if (step === 3) {
          px = -f.facing * (18 + t * 18);
          py = -62 - t * 14;
          pRot = -f.facing * (0.95 + t * 0.55);
        } else if (step === 2) {
          px = -f.facing * (12 + t * 14);
          py = -46 - t * 12;
          pRot = -f.facing * (0.65 + t * 0.35);
        } else {
          px = -f.facing * (8 + t * 12);
          py = -60 - t * 8;
          pRot = -f.facing * (0.45 + t * 0.35);
        }
      } else if (f.stateTime <= startup + active) {
        isActiveSwing = true;
        const t = (f.stateTime - startup) / active;
        if (step === 3) {
          // Step 3: Wide whirlwind spin sweep with bold skin-colored arc!
          const sweepAng = -1.35 + t * 2.55;
          const rad = 84;
          px = f.facing * Math.cos(sweepAng) * rad;
          py = -54 + Math.sin(sweepAng) * 32;
          pRot = f.facing * (sweepAng * 0.75 + 0.35);
          this.drawSwingArc(ctx, f.facing, 94, 'whirlwind', skin);
        } else if (step === 2) {
          // Step 2: Wider horizontal sweep
          px = f.facing * 72;
          py = -50 + Math.sin(t * Math.PI) * 8;
          pRot = f.facing * (-0.12 + t * 0.56);
          this.drawSwingArc(ctx, f.facing, 76, 'horizontal', skin);
        } else {
          px = f.facing * (f.swingHeavyGiant ? 82 : 60);
          py = -56 + t * 10;
          pRot = f.facing * (0.05 + t * 0.32);
          this.drawSwingArc(ctx, f.facing, f.swingHeavyGiant ? 94 : 62, 'horizontal', skin);
        }
      } else {
        const t = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        px = f.facing * ((step === 3 ? 56 : 44) - t * (step === 3 ? 30 : 18));
        py = -38 - t * 10;
        pRot = f.facing * ((step === 3 ? 0.85 : 0.62) - t * (step === 3 ? 0.65 : 0.42));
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
        isActiveSwing = true;
        const t = (f.stateTime - startup) / active;
        px = f.facing * (f.swingHeavyGiant ? 94 : 76);
        py = -50 + t * 12;
        pRot = f.facing * (0.2 + t * 0.35);
        this.drawSwingArc(ctx, f.facing, f.swingHeavyGiant ? 106 : 82, 'horizontal', skin);
      } else {
        const t = clamp((f.stateTime - startup - active) / Math.max(0.01, total - startup - active), 0, 1);
        px = f.facing * (54 - t * 28);
        py = -26 - t * 22;
        pRot = f.facing * (0.9 - t * 0.7);
      }
    } else if (f.state === 'air_slam') {
      if (f.stateTime < AIR_SLAM_STARTUP) {
        const t = f.stateTime / AIR_SLAM_STARTUP;
        px = -f.facing * (4 + t * 6);
        py = -84 - t * 18;
        pRot = -f.facing * (1.1 + t * 0.35);
      } else if (!f.airSlamLanded) {
        isActiveSwing = true;
        px = f.facing * (f.swingHeavyGiant ? 52 : 38);
        py = -28;
        pRot = f.facing * 0.92;
        this.drawSwingArc(ctx, f.facing, f.swingHeavyGiant ? 92 : 76, 'overhead', skin);
      } else {
        const t = clamp(f.airSlamRecoverTimer / AIR_SLAM_WHIFF_RECOVER, 0, 1);
        px = f.facing * (34 + t * 14);
        py = -16 - (1 - t) * 28;
        pRot = f.facing * (0.2 + t * 0.65);
      }
    } else if (f.state === 'uppercut') {
      if (f.stateTime < UPPERCUT_STARTUP) {
        const t = f.stateTime / UPPERCUT_STARTUP;
        px = f.facing * (20 - t * 12);
        py = -24 + t * 10;
        pRot = f.facing * (0.9 + t * 0.35);
      } else if (f.stateTime <= UPPERCUT_STARTUP + UPPERCUT_ACTIVE) {
        isActiveSwing = true;
        const t = (f.stateTime - UPPERCUT_STARTUP) / UPPERCUT_ACTIVE;
        // Wide upward semicircle sweep from low-front up over the head!
        const arcAng = 0.65 - t * 2.15; // sweeps upward & overhead
        const rad = f.swingHeavyGiant ? 86 : 68;
        px = f.facing * Math.cos(arcAng) * rad;
        py = -56 + Math.sin(arcAng) * rad;
        pRot = f.facing * (arcAng - 0.35);
        this.drawSwingArc(ctx, f.facing, f.swingHeavyGiant ? 98 : 80, 'uppercut', skin);
      } else {
        const t = clamp(
          (f.stateTime - UPPERCUT_STARTUP - UPPERCUT_ACTIVE) /
            Math.max(0.01, UPPERCUT_TOTAL - UPPERCUT_STARTUP - UPPERCUT_ACTIVE),
          0,
          1
        );
        px = f.facing * (14 + t * 12);
        py = -108 + t * 60;
        pRot = f.facing * (-1.1 + t * 1.3);
      }
    } else if (f.state === 'special') {
      if (f.stateTime < SPECIAL_STARTUP) {
        const t = f.stateTime / SPECIAL_STARTUP;
        px = -f.facing * (18 + t * 12);
        py = -66 - t * 12;
        pRot = -f.facing * (0.7 + t * 0.5);
      } else if (f.stateTime <= SPECIAL_STARTUP + SPECIAL_ACTIVE) {
        isActiveSwing = true;
        px = f.facing * 72;
        py = -52;
        pRot = f.facing * 0.12;
        this.drawSwingArc(ctx, f.facing, 96, 'horizontal', skin);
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
    } else if (f.state === 'win') {
      const waveFreq = this.roundWinnerPerfect ? 13.5 : 9.8;
      const wave = Math.sin(f.stateTime * waveFreq);
      px = f.facing * (14 + wave * 12);
      py = -88 - Math.abs(wave) * (this.roundWinnerPerfect ? 18 : 10);
      pRot = wave * 0.68;
    } else if (f.state === 'ko') {
      px = f.facing * 26;
      py = -10;
      pRot = f.facing * 0.42;
    } else if (f.state === 'mini_throw') {
      if (f.stateTime < MINI_THROW_STARTUP) {
        // Pull cute small throw pillow behind shoulder during 0.18s wind-up
        const t = f.stateTime / MINI_THROW_STARTUP;
        const mpx = -f.facing * (12 + t * 14);
        const mpy = -60 - t * 8;
        ctx.save();
        ctx.translate(mpx, mpy);
        ctx.rotate(-f.facing * (0.4 + t * 0.45));
        this.drawSkinnedPillow(ctx, skin, 30, 20, false, true, f.slot);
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

    // Cyber Neon skin: subtle glowing afterimage silhouettes during active melee swings
    if (skin === 'cyber' && isActiveSwing) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.translate(px - f.facing * 14, py + 4);
      ctx.rotate(pRot - f.facing * 0.18);
      ctx.fillStyle = '#ff38c7';
      ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pRot);
    this.drawSkinnedPillow(ctx, skin, pw, ph, isGiantBuff, false, f.slot);
    ctx.restore();
  }

  /**
   * Procedurally draws all 5 pixel-style pillow skins on Canvas (melee, giant, mini throw, cannon).
   * Note: visual baguette elongation does NOT alter combat hitboxes or damage.
   */
  private drawSkinnedPillow(
    ctx: CanvasRenderingContext2D,
    skin: PillowSkinId,
    pw: number,
    ph: number,
    isGiant: boolean,
    isMini: boolean,
    ownerSlot: PartySlot
  ): void {
    const pxUnit = isMini ? 2 : isGiant ? 4 : 3;

    if (skin === 'baguette') {
      // 5. 整活法棍（毛绒长枕）: golden bread-textured long plush pillow (hitbox unchanged!)
      const bw = Math.round(pw * 1.46);
      const bh = Math.round(ph * 0.78);
      const r = bh * 0.48;
      ctx.fillStyle = isGiant ? '#f4b856' : '#e8a84e';
      ctx.strokeStyle = isGiant ? '#a85a14' : '#8f4c14';
      ctx.lineWidth = isGiant ? 3.5 : 2.4;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, r);
      ctx.fill();
      ctx.stroke();

      // Bright toasted top crust highlight strip
      ctx.fillStyle = '#f8d486';
      ctx.fillRect(-bw * 0.34, -bh * 0.34, bw * 0.68, Math.max(2, pxUnit));

      // Diagonal pixel bread score slashes
      const slashCount = isMini ? 3 : 4;
      ctx.fillStyle = '#b56920';
      for (let i = 0; i < slashCount; i++) {
        const sx = -bw * 0.32 + (i / (slashCount - 1)) * (bw * 0.64);
        ctx.save();
        ctx.translate(sx, 0);
        ctx.rotate(-0.52);
        ctx.fillRect(-pxUnit * 0.6, -bh * 0.32, pxUnit * 1.2, bh * 0.62);
        ctx.fillStyle = '#ffe5a3';
        ctx.fillRect(-pxUnit * 0.2, -bh * 0.22, pxUnit * 0.65, bh * 0.42);
        ctx.restore();
        ctx.fillStyle = '#b56920';
      }

      // Tiny toasted sesame pixel dots
      ctx.fillStyle = '#fff1cc';
      ctx.fillRect(-bw * 0.18, bh * 0.14, pxUnit * 0.7, pxUnit * 0.7);
      ctx.fillRect(bw * 0.14, -bh * 0.2, pxUnit * 0.7, pxUnit * 0.7);
      ctx.fillRect(bw * 0.28, bh * 0.1, pxUnit * 0.7, pxUnit * 0.7);
      return;
    }

    if (skin === 'batik') {
      // 2. 爪哇蜡染（Batik）: deep espresso brown base + gilded wavy border + batik diamond motif
      ctx.fillStyle = '#3d2417';
      ctx.strokeStyle = isGiant ? '#ffe078' : '#e6b84c';
      ctx.lineWidth = isGiant ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, ph * 0.28);
      ctx.fill();
      ctx.stroke();

      // Gilded wavy / stepped pixel trim along top & bottom edges
      ctx.fillStyle = '#f5c95c';
      const step = Math.max(4, Math.round(pw / 7));
      for (let x = -pw * 0.38; x <= pw * 0.36; x += step) {
        const zig = Math.round(x / step) % 2 === 0 ? 0 : pxUnit * 0.7;
        ctx.fillRect(x, -ph * 0.36 + zig, pxUnit * 1.2, pxUnit * 0.8);
        ctx.fillRect(x, ph * 0.28 - zig, pxUnit * 1.2, pxUnit * 0.8);
      }

      // Center gilded batik diamond & jasmine dot
      ctx.fillStyle = '#d99b38';
      ctx.beginPath();
      ctx.moveTo(0, -ph * 0.24);
      ctx.lineTo(pw * 0.16, 0);
      ctx.lineTo(0, ph * 0.24);
      ctx.lineTo(-pw * 0.16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff9de';
      ctx.fillRect(-pxUnit * 0.6, -pxUnit * 0.6, pxUnit * 1.2, pxUnit * 1.2);

      // Gold corner tassels
      ctx.fillStyle = '#ffd966';
      const cr = isMini ? 2.8 : 3.8;
      ctx.fillRect(-pw * 0.5 - cr * 0.4, -ph * 0.46, cr, cr);
      ctx.fillRect(pw * 0.5 - cr * 0.6, -ph * 0.46, cr, cr);
      ctx.fillRect(-pw * 0.5 - cr * 0.4, ph * 0.46 - cr, cr, cr);
      ctx.fillRect(pw * 0.5 - cr * 0.6, ph * 0.46 - cr, cr, cr);
      return;
    }

    if (skin === 'porcelain') {
      // 3. 青花瓷韵: porcelain white base + cobalt-blue floral pattern border
      ctx.fillStyle = '#f5fbff';
      ctx.strokeStyle = isGiant ? '#184b94' : '#1e5aa8';
      ctx.lineWidth = isGiant ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, ph * 0.32);
      ctx.fill();
      ctx.stroke();

      // Inner blue-and-white pixel scroll frame
      ctx.strokeStyle = '#4da3e8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-pw * 0.38, -ph * 0.34, pw * 0.76, ph * 0.68);

      // Cobalt floral motif in center + side petals
      ctx.fillStyle = '#1e5aa8';
      ctx.fillRect(-pxUnit * 0.7, -pxUnit * 0.7, pxUnit * 1.4, pxUnit * 1.4);
      ctx.fillStyle = '#4da3e8';
      ctx.fillRect(-pxUnit * 2.1, -pxUnit * 0.5, pxUnit * 1.1, pxUnit);
      ctx.fillRect(pxUnit, -pxUnit * 0.5, pxUnit * 1.1, pxUnit);
      ctx.fillRect(-pxUnit * 0.5, -pxUnit * 1.9, pxUnit, pxUnit * 1.1);
      ctx.fillRect(-pxUnit * 0.5, pxUnit * 0.8, pxUnit, pxUnit * 1.1);

      // Cobalt corner beads
      ctx.fillStyle = '#1e5aa8';
      const cr = isMini ? 2.8 : 3.6;
      ctx.beginPath();
      ctx.arc(-pw * 0.47, -ph * 0.41, cr, 0, Math.PI * 2);
      ctx.arc(pw * 0.47, -ph * 0.41, cr, 0, Math.PI * 2);
      ctx.arc(-pw * 0.47, ph * 0.41, cr, 0, Math.PI * 2);
      ctx.arc(pw * 0.47, ph * 0.41, cr, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (skin === 'cyber') {
      // 4. 赛博霓虹: deep purple base + fluorescent cyan/pink double outline + glowing pixel core
      ctx.fillStyle = '#1f1238';
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = isGiant ? 3.8 : 2.6;
      ctx.beginPath();
      ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, ph * 0.22);
      ctx.fill();
      ctx.stroke();

      // Inner neon pink pixel border & energy bar
      ctx.strokeStyle = '#ff38c7';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-pw * 0.37, -ph * 0.33, pw * 0.74, ph * 0.66);

      // Glowing cyber pixel chevron / scanline core
      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(-pw * 0.24, -pxUnit * 0.45, pw * 0.48, pxUnit * 0.9);
      ctx.fillStyle = '#ff38c7';
      ctx.fillRect(-pxUnit * 0.6, -ph * 0.22, pxUnit * 1.2, ph * 0.44);

      // Neon pixel corner nodes
      const cr = isMini ? 3 : 4;
      ctx.fillStyle = '#ff38c7';
      ctx.fillRect(-pw * 0.5 - 1, -ph * 0.46, cr, cr);
      ctx.fillRect(pw * 0.5 - cr + 1, ph * 0.46 - cr, cr, cr);
      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(pw * 0.5 - cr + 1, -ph * 0.46, cr, cr);
      ctx.fillRect(-pw * 0.5 - 1, ph * 0.46 - cr, cr, cr);
      return;
    }

    // 1. 云朵经典 (default): creamy white fluffy pillow + warm corner tassels
    const baseFill = isGiant ? '#fffef6' : ownerSlot === 'host' ? '#fff7eb' : '#ffeef5';
    const trimFill = isGiant ? '#f5a94c' : ownerSlot === 'host' ? '#f3b778' : '#e69cc0';
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = isGiant ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, ph * 0.44);
    ctx.fill();
    ctx.stroke();

    // Cute corner tassels
    ctx.fillStyle = isGiant ? '#ffbe55' : trimFill;
    const cr = isMini ? 3 : 4;
    ctx.beginPath();
    ctx.arc(-pw * 0.48, -ph * 0.42, cr, 0, Math.PI * 2);
    ctx.arc(pw * 0.48, -ph * 0.42, cr, 0, Math.PI * 2);
    ctx.arc(-pw * 0.48, ph * 0.42, cr, 0, Math.PI * 2);
    ctx.arc(pw * 0.48, ph * 0.42, cr, 0, Math.PI * 2);
    ctx.fill();

    if (isMini) {
      ctx.strokeStyle = trimFill;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.stroke();
    }
  }

  /**
   * Renders a lush multi-layered curved smear arc themed to the fighter's pillow skin
   * (supports horizontal swings, overhead air-slam cleaves, and upward anti-air uppercuts).
   */
  private drawSwingArc(
    ctx: CanvasRenderingContext2D,
    facing: 1 | -1,
    radius: number,
    style: 'horizontal' | 'overhead' | 'uppercut' | 'whirlwind',
    skin: PillowSkinId
  ): void {
    const meta = PILLOW_SKIN_META[skin] ?? PILLOW_SKIN_META.cloud;
    ctx.save();
    // Mirror horizontally cleanly around center when facing left
    ctx.scale(facing, 1);

    const cx = style === 'overhead' ? 4 : style === 'uppercut' ? 6 : style === 'whirlwind' ? 2 : 8;
    const cy = style === 'overhead' ? -64 : style === 'uppercut' ? -58 : -52;
    const startAng =
      style === 'overhead'
        ? -Math.PI * 0.72
        : style === 'uppercut'
          ? -Math.PI * 0.86
          : style === 'whirlwind'
            ? -1.55
            : -1.05;
    const endAng =
      style === 'overhead'
        ? 0.58
        : style === 'uppercut'
          ? 0.42
          : style === 'whirlwind'
            ? 0.96
            : 0.52;

    const outerGlow = meta.arcOuter;
    const midBand = meta.arcMid;
    const coreRibbon = meta.arcCore;

    // 1. Soft outer atmospheric glow band
    ctx.strokeStyle = outerGlow;
    ctx.lineWidth = style === 'whirlwind' ? 30 : style === 'uppercut' ? 25 : 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.96, startAng, endAng);
    ctx.stroke();

    // 2. Tapered crescent smear silhouette
    ctx.fillStyle = midBand;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAng, endAng, false);
    ctx.arc(cx - 12, cy + 4, radius * (style === 'whirlwind' ? 0.66 : 0.72), endAng, startAng, true);
    ctx.closePath();
    ctx.fill();

    // 3. Crisp leading edge highlight
    ctx.strokeStyle = coreRibbon;
    ctx.lineWidth = style === 'whirlwind' ? 6.5 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.98, startAng + 0.14, endAng);
    ctx.stroke();

    // 4. Secondary motion speed streak (extra whirlwind ribbon on step 3 finisher)
    ctx.strokeStyle = style === 'whirlwind' ? midBand : outerGlow;
    ctx.lineWidth = style === 'whirlwind' ? 4 : 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.78, startAng + 0.22, endAng - 0.08);
    ctx.stroke();

    if (style === 'whirlwind') {
      ctx.strokeStyle = coreRibbon;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx - 4, cy + 2, radius * 1.07, startAng + 0.35, endAng + 0.04);
      ctx.stroke();
    }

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
        const pSkin: PillowSkinId = p.pillowSkin ?? 'cloud';
        const skinMeta = PILLOW_SKIN_META[pSkin];
        // Skin-themed motion speed streaks behind the flying mini throw pillow
        const dir = p.vx >= 0 ? 1 : -1;
        ctx.strokeStyle = p.reflected ? 'rgba(255, 228, 110, 0.78)' : skinMeta.arcMid;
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

        ctx.rotate(p.spin);
        this.drawSkinnedPillow(ctx, pSkin, 32, 22, false, true, p.owner);
      } else if (p.kind === 'tornado') {
        // Compact Pixel Feather Tornado themed to caster's pillowSkin!
        const pSkin: PillowSkinId = p.pillowSkin ?? 'cloud';
        const skinMeta = PILLOW_SKIN_META[pSkin];
        for (let i = 0; i < 5; i++) {
          const yOff = (i - 2) * 14;
          const w = 15 + (4 - i) * 7;
          const wobble = Math.sin(this.elapsedSec * 16 + i) * 6;
          ctx.strokeStyle =
            skinMeta.particleColors[i % skinMeta.particleColors.length] ?? 'rgba(255,248,235,0.88)';
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.ellipse(wobble, yOff, w, 7, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Orbiting pixel feather squares
        for (let j = 0; j < 3; j++) {
          const ang = p.spin + (j * Math.PI * 2) / 3;
          const fx = Math.cos(ang) * 26;
          const fy = Math.sin(ang * 1.3) * 22;
          ctx.fillStyle = skinMeta.accentColors[j % skinMeta.accentColors.length];
          ctx.fillRect(fx - 3.5, fy - 3.5, 7, 7);
        }
      } else {
        // Giant Pillow Cannonball!
        const pSkin: PillowSkinId = p.pillowSkin ?? 'cloud';
        const g = ctx.createRadialGradient(0, 0, 12, 0, 0, 62);
        g.addColorStop(0, 'rgba(255,244,185,0.9)');
        g.addColorStop(1, 'rgba(255,195,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 62, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(p.spin * 0.45);
        this.drawSkinnedPillow(ctx, pSkin, 84, 56, true, false, p.owner);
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
      } else if (p.kind === 'petal') {
        // Jasmine petal (Batik)
        ctx.fillStyle = p.color;
        ctx.strokeStyle = 'rgba(210, 168, 72, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.72, p.size * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'gold_flake') {
        // Gilded diamond gold flake (Batik)
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.58);
        ctx.lineTo(p.size * 0.45, 0);
        ctx.lineTo(0, p.size * 0.58);
        ctx.lineTo(-p.size * 0.45, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'porcelain') {
        // Blue-and-white porcelain petal/ink droplet
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#184b94';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-p.size * 0.55, -p.size * 0.35, p.size * 1.1, p.size * 0.7, 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'pixel_sq') {
        // Cyber Neon glowing pixel square
        const s = Math.max(4, Math.round(p.size * 0.92));
        ctx.fillStyle = p.color;
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-s * 0.5, -s * 0.5, s, s);
      } else if (p.kind === 'crumb') {
        // Baguette toasted bread crumb
        const s = Math.max(3.5, p.size * 0.75);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#8a4a12';
        ctx.lineWidth = 0.9;
        ctx.fillRect(-s * 0.5, -s * 0.4, s, s * 0.8);
        ctx.strokeRect(-s * 0.5, -s * 0.4, s, s * 0.8);
      } else if (p.kind === 'confetti') {
        const rw = p.size * 1.15;
        const rh = Math.max(3, p.size * 0.46 * (0.45 + 0.55 * Math.abs(Math.cos(p.swayPhase * 1.8))));
        ctx.fillStyle = p.color;
        ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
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
      } else if (p.kind === 'shockwave') {
        // Ground-hugging expanding shockwave ellipse for Air Slam!
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, 7 * alpha);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = Math.max(1, 2.5 * alpha);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.74, p.size * 0.17, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'afterimage') {
        // Cyber Neon pillow afterimage silhouette
        const w = p.w ?? 42;
        const h = p.h ?? 24;
        ctx.globalAlpha = alpha * 0.45;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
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

  private drawUltEffects(ctx: CanvasRenderingContext2D): void {
    // 1. Pillow Nova expanding ground-hugging shockwaves
    for (const w of this.novaWaves) {
      const meta = PILLOW_SKIN_META[w.pillowSkin] ?? PILLOW_SKIN_META.cloud;
      const alpha = clamp(1 - w.radius / w.maxRadius, 0.15, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = meta.shockwaveColor;
      ctx.lineWidth = 9 * alpha + 2;
      ctx.beginPath();
      ctx.ellipse(w.x, GROUND_Y - 6, w.radius, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = meta.arcCore;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(w.x, GROUND_Y - 12, w.radius * 0.92, 15, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Meteor Pillows red warning circles + falling skinned pillows
    for (const m of this.meteorStrikes) {
      if (m.delay > 0) continue;
      if (!m.impacted) {
        const p = clamp(m.warnAge / m.warnDur, 0, 1);
        const pulse = 0.72 + 0.28 * Math.sin(this.elapsedSec * 32);
        ctx.save();
        // Ground red warning circle
        ctx.fillStyle = `rgba(255, 82, 82, ${0.14 + p * 0.24})`;
        ctx.strokeStyle = `rgba(255, 68, 68, ${0.75 * pulse + 0.2})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(m.x, GROUND_Y - 2, METEOR_RADIUS, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Inner closing ring
        ctx.strokeStyle = 'rgba(255, 220, 140, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(m.x, GROUND_Y - 2, METEOR_RADIUS * (1 - p * 0.75), 14 * (1 - p * 0.75), 0, 0, Math.PI * 2);
        ctx.stroke();

        // Falling pillow descending from sky
        const fallY = -40 + p * p * (GROUND_Y + 12);
        ctx.translate(m.x, fallY);
        ctx.rotate(p * 4.5);
        this.drawSkinnedPillow(ctx, m.pillowSkin, 42, 28, false, false, m.owner);
        ctx.restore();
      } else {
        const alpha = clamp(1 - m.fadeAge / 0.25, 0, 1);
        const meta = PILLOW_SKIN_META[m.pillowSkin] ?? PILLOW_SKIN_META.cloud;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = meta.shockwaveColor;
        ctx.lineWidth = 5 * alpha;
        ctx.beginPath();
        ctx.ellipse(m.x, GROUND_Y - 2, METEOR_RADIUS * (0.9 + m.fadeAge * 2.2), 14, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawBlindVeil(ctx: CanvasRenderingContext2D): void {
    const local = this.getLocalFighter();
    if (!local || local.blindTimer <= 0) return;
    const t = clamp(local.blindTimer / FEATHER_VEIL_BLIND_DUR, 0, 1);
    const alpha = Math.min(1, t * 1.5);
    ctx.save();
    // Playful soft translucent pastel haze (light obstruction, never pitch black!)
    ctx.fillStyle = `rgba(255, 236, 248, ${0.42 * alpha})`;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Swirling colorful feathers across the viewport
    const colors = ['#ff8cc6', '#ffd95e', '#7ee4ff', '#a8f0a5', '#d5a6ff', '#fff7e8'];
    for (let i = 0; i < 24; i++) {
      const fx = ((i * 113 + this.elapsedSec * (95 + (i % 4) * 35)) % (ARENA_W + 80)) - 40;
      const fy = ((i * 79 + this.elapsedSec * (55 + (i % 3) * 28)) % (ARENA_H + 60)) - 30;
      ctx.save();
      ctx.globalAlpha = 0.72 * alpha;
      ctx.translate(fx, fy);
      ctx.rotate(this.elapsedSec * 3.5 + i);
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.ellipse(0, 0, 26 + (i % 3) * 8, 11 + (i % 2) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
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
