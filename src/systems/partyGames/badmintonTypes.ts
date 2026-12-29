import { tx } from '../../i18n';
import type { CharacterId, CostumeId, OutfitParts } from '../../types';
import type {
  BadmintonCourtId,
  BadmintonRacketSkinId,
  BadmintonScoreLimit,
  BadmintonShotType,
  PartySlot,
} from './types';

export const BADMINTON_RACKET_STORAGE_KEY = 'villia_badminton_racket_v1';
export const BADMINTON_HIDE_TUTORIAL_KEY = 'villia_badminton_hide_tutorial_v1';
export const BADMINTON_SOUND_MUTED_KEY = 'villia_badminton_muted_v1';

export const BADMINTON_COURT_IDS: readonly BadmintonCourtId[] = [
  'courtyard',
  'seaside',
  'nighthall',
];

export const BADMINTON_RACKET_IDS: readonly BadmintonRacketSkinId[] = [
  'wood',
  'mint',
  'sunset',
  'cyan_night',
  'sakura',
];

export const BADMINTON_SCORE_LIMITS: readonly BadmintonScoreLimit[] = [7, 11];

/** Real 3D court dimensions in meters — strictly decoupled from canvas rendering */
export const COURT_HALF_LEN = 6.7; // Total court length 13.4m (x in [-6.7, +6.7])
export const COURT_HALF_WID = 2.59; // Singles court width 5.18m (y in [-2.59, +2.59])
export const SHORT_SERVICE_X = 1.98; // Short service line from net
export const LONG_SERVICE_X = 5.94; // Doubles long service line (visual realism)
export const NET_HEIGHT = 1.54; // Center net height (m)
export const NET_POST_Y = 2.86; // Net post outside singles sideline
export const NET_BOTTOM_Z = 0.76; // Bottom tape of net mesh

// Walkable apron around the court lines
export const WALK_MIN_X = 0.42; // Closest distance player can stand to net
export const WALK_MAX_X = 8.15; // Back run-off behind baseline
export const WALK_MAX_Y = 3.55; // Side run-off outside sidelines

// Front / Mid / Rear tactical court zones (distance from net |x|)
export const ZONE_FRONT_MAX_X = 2.35;
export const ZONE_MID_MAX_X = 4.55;

export interface BadmintonCourtMeta {
  id: BadmintonCourtId;
  icon: string;
  name: () => string;
  shortName: () => string;
  desc: () => string;
}

export const BADMINTON_COURTS: Record<BadmintonCourtId, BadmintonCourtMeta> = {
  courtyard: {
    id: 'courtyard',
    icon: '🏡',
    name: () => tx('暖木庭院', 'Teras Kayu'),
    shortName: () => tx('暖木庭院', 'Teras'),
    desc: () => tx('暖琥珀斜阳 · 原木围栏 · 经典防滑绿胶', 'Senja hangat · Pagar kayu · Karpet hijau'),
  },
  seaside: {
    id: 'seaside',
    icon: '🌊',
    name: () => tx('海风露台', 'Dek Pantai'),
    shortName: () => tx('海风露台', 'Pantai'),
    desc: () => tx('明快海景蓝天 · 米白木甲板 · 海蓝地胶', 'Langit laut cerah · Dek putih · Lapangan biru'),
  },
  nighthall: {
    id: 'nighthall',
    icon: '🏮',
    name: () => tx('夜光球馆', 'GOR Malam'),
    shortName: () => tx('夜光球馆', 'Malam'),
    desc: () => tx('深蓝木屋夜景 · 暖金吊灯光晕 · 经典木地板', 'Kabinet kayu malam · Lampu hangat · Lantai klasik'),
  },
};

export interface BadmintonRacketSkinMeta {
  id: BadmintonRacketSkinId;
  name: () => string;
  shortName: () => string;
  desc: () => string;
  frameColor: string;
  frameAccent: string;
  tJointColor: string;
  shaftColor: string;
  gripColor: string;
  stringColor: string;
  arcOuter: string;
  arcCore: string;
  swatchBg: string;
}

export const BADMINTON_RACKETS: Record<BadmintonRacketSkinId, BadmintonRacketSkinMeta> = {
  wood: {
    id: 'wood',
    name: () => tx('原木经典拍', 'Kayu Klasik'),
    shortName: () => tx('原木经典', 'Kayu'),
    desc: () => tx('温润原木拍柄 + 哑光白拍框', 'Gagang kayu hangat + bingkai putih matte'),
    frameColor: '#f3ede0',
    frameAccent: '#d9ccb4',
    tJointColor: '#9c683d',
    shaftColor: '#8d5b34',
    gripColor: '#b57b4a',
    stringColor: 'rgba(246, 240, 226, 0.72)',
    arcOuter: 'rgba(248, 232, 198, 0.44)',
    arcCore: 'rgba(255, 250, 238, 0.88)',
    swatchBg: 'linear-gradient(135deg, #f3ede0 52%, #b57b4a 52%)',
  },
  mint: {
    id: 'mint',
    name: () => tx('薄荷清新拍', 'Mint Segar'),
    shortName: () => tx('薄荷清新', 'Mint'),
    desc: () => tx('浅薄荷绿拍框 + 奶白手胶', 'Bingkai mint lembut + grip putih susu'),
    frameColor: '#7ed8b7',
    frameAccent: '#4fb591',
    tJointColor: '#e8e2d3',
    shaftColor: '#5ea88d',
    gripColor: '#f7f2e6',
    stringColor: 'rgba(232, 252, 244, 0.74)',
    arcOuter: 'rgba(136, 228, 194, 0.46)',
    arcCore: 'rgba(232, 255, 246, 0.9)',
    swatchBg: 'linear-gradient(135deg, #7ed8b7 55%, #f7f2e6 55%)',
  },
  sunset: {
    id: 'sunset',
    name: () => tx('落日橘焰拍', 'Senja Oranye'),
    shortName: () => tx('落日橘焰', 'Senja'),
    desc: () => tx('暖橘红渐变拍框 + 深灰握柄', 'Gradasi oranye senja + grip abu gelap'),
    frameColor: '#ee7b4c',
    frameAccent: '#d44b3e',
    tJointColor: '#f2b163',
    shaftColor: '#484d57',
    gripColor: '#363a42',
    stringColor: 'rgba(255, 232, 212, 0.74)',
    arcOuter: 'rgba(245, 142, 86, 0.46)',
    arcCore: 'rgba(255, 232, 196, 0.9)',
    swatchBg: 'linear-gradient(135deg, #f0954d 0%, #d94c3d 56%, #363a42 56%)',
  },
  cyan_night: {
    id: 'cyan_night',
    name: () => tx('夜光青锋拍', 'Sian Malam'),
    shortName: () => tx('夜光青锋', 'Sian'),
    desc: () => tx('深空黑碳纤纹 + 荧光青细边', 'Karbon hitam + aksen sian neon'),
    frameColor: '#252b38',
    frameAccent: '#5cf0e6',
    tJointColor: '#46cfc7',
    shaftColor: '#1f2530',
    gripColor: '#2d3544',
    stringColor: 'rgba(162, 250, 244, 0.78)',
    arcOuter: 'rgba(92, 240, 230, 0.48)',
    arcCore: 'rgba(218, 255, 252, 0.94)',
    swatchBg: 'linear-gradient(135deg, #252b38 45%, #5cf0e6 55%, #1e2430 68%)',
  },
  sakura: {
    id: 'sakura',
    name: () => tx('樱粉复古拍', 'Sakura Retro'),
    shortName: () => tx('樱粉复古', 'Sakura'),
    desc: () => tx('柔和樱花粉拍框 + 暖金 T 头', 'Bingkai pink sakura + sambungan emas'),
    frameColor: '#f2a4ba',
    frameAccent: '#d97896',
    tJointColor: '#e6ba5e',
    shaftColor: '#c78b9c',
    gripColor: '#f4e8dc',
    stringColor: 'rgba(255, 240, 245, 0.75)',
    arcOuter: 'rgba(246, 174, 196, 0.46)',
    arcCore: 'rgba(255, 240, 246, 0.92)',
    swatchBg: 'linear-gradient(135deg, #f2a4ba 50%, #e6ba5e 50%, #e6ba5e 68%, #f4e8dc 68%)',
  },
};

export function isValidBadmintonCourt(v: unknown): v is BadmintonCourtId {
  return typeof v === 'string' && (BADMINTON_COURT_IDS as readonly string[]).includes(v);
}

export function isValidBadmintonRacket(v: unknown): v is BadmintonRacketSkinId {
  return typeof v === 'string' && (BADMINTON_RACKET_IDS as readonly string[]).includes(v);
}

export function isValidScoreLimit(v: unknown): v is BadmintonScoreLimit {
  return v === 7 || v === 11;
}

export function loadSavedRacketSkin(): BadmintonRacketSkinId {
  try {
    const raw = window.localStorage.getItem(BADMINTON_RACKET_STORAGE_KEY);
    if (isValidBadmintonRacket(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'wood';
}

export function saveRacketSkin(skin: BadmintonRacketSkinId): void {
  try {
    window.localStorage.setItem(BADMINTON_RACKET_STORAGE_KEY, skin);
  } catch {
    // ignore storage errors
  }
}

export function loadHideTutorialPref(): boolean {
  try {
    return window.localStorage.getItem(BADMINTON_HIDE_TUTORIAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHideTutorialPref(hide: boolean): void {
  try {
    window.localStorage.setItem(BADMINTON_HIDE_TUTORIAL_KEY, hide ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function loadBadmintonMutedPref(): boolean {
  try {
    return window.localStorage.getItem(BADMINTON_SOUND_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveBadmintonMutedPref(muted: boolean): void {
  try {
    window.localStorage.setItem(BADMINTON_SOUND_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getShotDisplayLabel(shot: BadmintonShotType): string {
  switch (shot) {
    case 'serve_short':
      return tx('网前发球', 'Servis Pendek');
    case 'serve_high':
      return tx('高远发球', 'Servis Tinggi');
    case 'serve_flick':
      return tx('偷后场发球', 'Flick Serve');
    case 'net_drop':
      return tx('搓球放网', 'Netting');
    case 'lift':
      return tx('网前挑球', 'Lob Depan');
    case 'drive':
      return tx('中场平抽', 'Drive');
    case 'soft_block':
      return tx('软挡过渡', 'Blok Halus');
    case 'clear':
      return tx('高远压底线', 'Clear');
    case 'drop':
      return tx('后场吊球', 'Dropshot');
    case 'smash':
      return tx('重杀', 'Smash');
    case 'jump_smash':
      return tx('起跳扣杀', 'Jump Smash');
    case 'jump_slice':
      return tx('假动作劈吊', 'Tipuan Slice');
    case 'attack_clear':
      return tx('起跳平高球', 'Attack Clear');
  }
}

export interface BadmintonPlayer3D {
  slot: PartySlot;
  name: string;
  character: CharacterId;
  costume: CostumeId;
  parts?: OutfitParts;
  racketSkin: BadmintonRacketSkinId;
  /** Real 3D logical coordinates (meters) */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Smooth remote interpolation target */
  targetX: number;
  targetY: number;
  targetZ: number;
  facing: 1 | -1; // Host faces +1 (right), Guest faces -1 (left)
  stamina: number; // 0..100
  walkCycle: number;
  /** Active swing animation state */
  swingTimer: number;
  swingDuration: number;
  swingKind: 'light' | 'far' | 'smash' | 'jump_smash' | 'jump_slice' | null;
  swingSweet: boolean;
  /** Lunge recovery when making a far reach save */
  lungeTimer: number;
  lungeDirX: number;
  lungeDirY: number;
  /** Brief jump squash/stretch */
  landSquash: number;
  /** Last remote packet seq */
  lastRemoteSeq: number;
}

export interface ShuttleTrailPoint3D {
  x: number;
  y: number;
  z: number;
  age: number;
  sweet: boolean;
  smash: boolean;
}

export interface BadmintonShuttle3D {
  /** Real 3D logical coordinates (meters) */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Shuttle state */
  inPlay: boolean;
  waitingServe: boolean;
  serverSlot: PartySlot;
  lastHitter: PartySlot | null;
  lastShot: BadmintonShotType | null;
  lastSweet: boolean;
  hitSeq: number;
  /** Prevents double-colliding with net on same pass */
  netTouchedThisFlight: boolean;
  /** Cached predicted landing point for crisp ground indicator */
  predX: number;
  predY: number;
  predInBounds: boolean;
  predTimeLeft: number;
  /** Streamline trail */
  trail: ShuttleTrailPoint3D[];
}

export interface NetRippleState {
  amp: number; // 0..1
  phase: number;
  impactY: number; // -2.8..+2.8
  impactDir: 1 | -1;
}

export interface BadmintonSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  color: string;
}

export interface BadmintonPopup {
  x: number;
  y: number;
  z: number;
  text: string;
  subText?: string;
  color: string;
  stroke: string;
  age: number;
  maxAge: number;
  scale: number;
}
