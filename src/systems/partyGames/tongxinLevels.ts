export type TongxinBgTheme = 'pixel_villa' | 'borobudur';
export type TongxinPlayerId = 'p1' | 'p2';
export type TongxinAiMode = 'smart' | 'anchor' | 'follow';
export type TongxinAiPhase =
  | 'escort'
  | 'anchor_support'
  | 'rescue_pull'
  | 'follow_jump'
  | 'shoulder_wait'
  | 'plate_hold'
  | 'relay_hold'
  | 'seesaw_ready'
  | 'orb_string';

export interface TxVec2 {
  x: number;
  y: number;
}

export type TxPlatformKind = 'main' | 'step' | 'pillar' | 'altar' | 'wood' | 'bridge';

export interface TxPlatform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: TxPlatformKind;
  mossSeed: number;
  /** If true, platform is only solid while linked bridge/switch condition is active */
  gateId?: string;
}

export interface TxFragileTile {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  state: 'solid' | 'shaking' | 'broken';
  timer: number; // shaking countdown (0.8s) or respawn countdown (3.0s)
  shakePhase: number;
}

export interface TxPressurePlate {
  id: string;
  x: number;
  y: number; // ground surface y
  w: number;
  color: 'amber' | 'jade' | 'gold';
  /** Gate/bridge group this plate feeds into */
  gateId: string;
  pressed: boolean;
  pressAnim: number; // 0..1
}

export interface TxGate {
  id: string;
  /** 'any' = 1 plate or switch opens; 'all' = all linked plates & switches must be active */
  mode: 'any' | 'all';
  /** If true, stays permanently open once activated (nice for switches/dual locks) */
  latch?: boolean;
  open: boolean;
  openAnim: number; // 0..1
  /** Linked visual bridge platform bounds */
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'bridge' | 'door';
  color: 'amber' | 'jade' | 'gold';
  /** Optional description for subtle conduit line */
  requiredPlateIds: string[];
  requiredSwitchIds: string[];
}

export interface TxSeesaw {
  id: string;
  pivotX: number;
  pivotY: number;
  halfLen: number;
  thickness: number;
  angle: number; // radians, + tilts right side down
  angVel: number;
  maxAngle: number;
  launchCooldown: number;
}

export interface TxAirSwitch {
  id: string;
  x: number;
  y: number;
  r: number;
  color: 'amber' | 'jade' | 'gold';
  activated: boolean;
  hitFlash: number;
  /** Optional gate or exit lamp linked to this switch */
  gateId?: string;
  exitLamp?: 'amber' | 'jade';
}

export interface TxStar {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  collectAnim: number;
  bobPhase: number;
}

export interface TxOrbSpawner {
  id: string;
  x: number;
  y: number;
  interval: number;
  cooldown: number;
  kind: 'stone' | 'firefly';
  /** Hint color matching the switch it helps hit */
  color: 'amber' | 'jade' | 'gold';
}

export interface TxUpdraft {
  id: string;
  /** Left X of the updraft column */
  x: number;
  /** Top Y of the updraft column */
  y: number;
  /** Column width */
  w: number;
  /** Column height (bottom = y + h) */
  h: number;
  /** Upward lift acceleration in px/s^2 when active */
  strength: number;
  /** Intermittent on/off cycle period in seconds (0 or omitted = always on) */
  cyclePeriod?: number;
  /** Fraction of cycle spent active (0..1, default 0.72) */
  activeRatio?: number;
  /** Phase offset in seconds */
  phaseOffset?: number;
  /** Runtime state */
  active: boolean;
  /** Smoothed intensity 0..1 */
  intensity: number;
}

export interface TxRelayPad {
  id: string;
  x: number;
  y: number; // ground surface y
  w: number;
  side: 'left' | 'right';
  pressed: boolean;
  pressAnim: number; // 0..1
}

export interface TxRelayDoor {
  id: string;
  /** Closed door bounds */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Upward travel distance when open */
  liftHeight: number;
  /** Grace delay (seconds) after all pads released before closing */
  graceDelay: number;
  color: 'amber' | 'jade' | 'gold';
  pads: [TxRelayPad, TxRelayPad];
  /** Runtime state */
  open: boolean;
  openAnim: number; // 0..1 (0 = closed, 1 = lifted open)
  graceTimer: number;
  anyPressed: boolean;
}

export interface TxStele {
  x: number;
  y: number;
  radius: number;
  w: number;
  h: number;
  /** If true, level requires both dual-color lamps (amber & jade) to be lit via airborne switches before clearing */
  requiresLamps?: boolean;
}

export interface TxLevelDef {
  index: number; // 0..3
  id: string;
  titleZh: string;
  titleId: string;
  subtitleZh: string;
  subtitleId: string;
  hintZh: string;
  hintId: string;
  width: number;
  height: number;
  mistY: number;
  killY: number;
  spawnP1: TxVec2;
  spawnP2: TxVec2;
  platforms: TxPlatform[];
  fragileTiles: Array<Pick<TxFragileTile, 'id' | 'x' | 'y' | 'w' | 'h'>>;
  plates: Array<Pick<TxPressurePlate, 'id' | 'x' | 'y' | 'w' | 'color' | 'gateId'>>;
  gates: Array<Omit<TxGate, 'open' | 'openAnim'>>;
  seesaws: Array<Pick<TxSeesaw, 'id' | 'pivotX' | 'pivotY' | 'halfLen' | 'thickness' | 'maxAngle'>>;
  switches: Array<Pick<TxAirSwitch, 'id' | 'x' | 'y' | 'r' | 'color' | 'gateId' | 'exitLamp'>>;
  stars: Array<{ id: string; x: number; y: number }>;
  orbSpawners: TxOrbSpawner[];
  updrafts: Array<Omit<TxUpdraft, 'active' | 'intensity'>>;
  relayDoors: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    liftHeight: number;
    graceDelay?: number;
    color: 'amber' | 'jade' | 'gold';
    pads: [
      Pick<TxRelayPad, 'id' | 'x' | 'y' | 'w' | 'side'>,
      Pick<TxRelayPad, 'id' | 'x' | 'y' | 'w' | 'side'>
    ];
  }>;
  stele: TxStele;
  /** Optional hint zone telling AI to crouch for shoulder boost */
  shoulderHintZones?: Array<{ standX: number; standY: number; targetX: number; targetY: number }>;
}

export const TX_WORLD_W = 1280;
export const TX_WORLD_H = 720;

export const TX_ROPE_FREE_LENGTH = 185;
export const TX_ROPE_TENSION_START = 245;
export const TX_ROPE_MAX_STRETCH = 390;
export const TX_ROPE_SEGMENTS = 18;

export const TONGXIN_LEVELS: TxLevelDef[] = [
  // =========================================================================
  // Level 1: 晨雾藤阶 — Basic rope swing + pull rescue + morning updraft kite
  // =========================================================================
  {
    index: 0,
    id: 'mist-vines',
    titleZh: '第 1 关 · 晨雾藤阶',
    titleId: 'Lv 1 · Tangga Kabut',
    subtitleZh: '荡绳互救 · 晨雾风洞放风筝',
    subtitleId: 'Ayun tali & angin kabut layang-layang',
    hintZh: '长按「锚定」化身支点，队友进金色晨雾风洞可像风筝般悬停拿高星！',
    hintId: 'Tahan Jangkar, teman di angin kabut melayang bak layang-layang!',
    width: TX_WORLD_W,
    height: TX_WORLD_H,
    mistY: 575,
    killY: 705,
    spawnP1: { x: 165, y: 492 },
    spawnP2: { x: 265, y: 492 },
    stele: {
      x: 1132,
      y: 446,
      radius: 80,
      w: 58,
      h: 136,
    },
    orbSpawners: [
      { id: 'l1-orb-1', x: 520, y: 74, interval: 6.0, cooldown: 3.5, kind: 'firefly', color: 'gold' },
    ],
    updrafts: [
      { id: 'l1-upd-1', x: 422, y: 168, w: 132, h: 492, strength: 1780 },
      { id: 'l1-upd-2', x: 720, y: 215, w: 124, h: 445, strength: 1720, cyclePeriod: 5.5, activeRatio: 0.72, phaseOffset: 0 },
    ],
    relayDoors: [],
    platforms: [
      { id: 'l1-step', x: 12, y: 446, w: 120, h: 290, kind: 'step', mossSeed: 11 },
      { id: 'l1-main', x: 0, y: 492, w: 386, h: 260, kind: 'main', mossSeed: 23 },
      { id: 'l1-pillar', x: 592, y: 522, w: 96, h: 240, kind: 'pillar', mossSeed: 37 },
      { id: 'l1-altar', x: 878, y: 446, w: 416, h: 300, kind: 'altar', mossSeed: 53 },
    ],
    fragileTiles: [],
    plates: [],
    gates: [],
    seesaws: [],
    switches: [],
    stars: [
      { id: 'l1-s1', x: 492, y: 278 },
      { id: 'l1-s2', x: 640, y: 430 },
      { id: 'l1-s3', x: 960, y: 360 },
    ],
  },

  // =========================================================================
  // Level 2: 潮汐栈道 — Shoulder boost + dual pressure plates + relay door
  // =========================================================================
  {
    index: 1,
    id: 'tidal-boardwalk',
    titleZh: '第 2 关 · 潮汐栈道',
    titleId: 'Lv 2 · Jembatan Pasang',
    subtitleZh: '踩肩双板 · 交替石门接力',
    subtitleId: 'Injak bahu, pelat ganda & pintu estafet',
    hintZh: '踩肩高跳与双人压力板开桥；门前踏板松开后有 2s 宽容延迟，快接力穿门！',
    hintId: 'Injak dua pelat buka jembatan; pintu batu memberi jeda 2 detik!',
    width: TX_WORLD_W,
    height: TX_WORLD_H,
    mistY: 592,
    killY: 710,
    spawnP1: { x: 112, y: 516 },
    spawnP2: { x: 196, y: 516 },
    stele: {
      x: 1212,
      y: 386,
      radius: 68,
      w: 58,
      h: 136,
    },
    orbSpawners: [],
    updrafts: [],
    relayDoors: [
      {
        id: 'l2-rd-1',
        x: 1056,
        y: 274,
        w: 22,
        h: 112,
        liftHeight: 84,
        graceDelay: 2.0,
        color: 'jade',
        pads: [
          { id: 'l2-rd-1-l', x: 978, y: 386, w: 50, side: 'left' },
          { id: 'l2-rd-1-r', x: 1094, y: 386, w: 50, side: 'right' },
        ],
      },
    ],
    platforms: [
      // Start lower boardwalk
      { id: 'l2-start', x: 0, y: 516, w: 332, h: 240, kind: 'wood', mossSeed: 19 },
      // High cliff reachable via shoulder boost (516 - 344 = 172px > single jump 125px!)
      { id: 'l2-high', x: 296, y: 344, w: 236, h: 48, kind: 'wood', mossSeed: 31 },
      // Lower under-pass deck where partner waits & hits lower plate
      { id: 'l2-low-mid', x: 386, y: 526, w: 244, h: 230, kind: 'main', mossSeed: 41 },
      // Small mid step island after bridge
      { id: 'l2-island', x: 650, y: 458, w: 120, h: 290, kind: 'pillar', mossSeed: 61 },
      // Right altar across dual-plate bridge
      { id: 'l2-altar', x: 966, y: 386, w: 324, h: 350, kind: 'altar', mossSeed: 73 },
    ],
    fragileTiles: [],
    plates: [
      { id: 'l2-plate-a', x: 432, y: 344, w: 68, color: 'amber', gateId: 'l2-bridge-1' },
      { id: 'l2-plate-b', x: 522, y: 526, w: 68, color: 'jade', gateId: 'l2-bridge-1' },
    ],
    gates: [
      {
        id: 'l2-bridge-1',
        mode: 'all',
        latch: true,
        x: 770,
        y: 422,
        w: 196,
        h: 22,
        kind: 'bridge',
        color: 'gold',
        requiredPlateIds: ['l2-plate-a', 'l2-plate-b'],
        requiredSwitchIds: [],
      },
    ],
    seesaws: [],
    switches: [],
    stars: [
      { id: 'l2-s1', x: 264, y: 274 },
      { id: 'l2-s2', x: 500, y: 266 },
      { id: 'l2-s3', x: 868, y: 340 },
    ],
    shoulderHintZones: [
      { standX: 256, standY: 516, targetX: 340, targetY: 344 },
    ],
  },

  // =========================================================================
  // Level 3: 悬空回廊 — Seesaw launch + fragile tiles + updrafts + rope orb switch
  // =========================================================================
  {
    index: 2,
    id: 'sky-corridor',
    titleZh: '第 3 关 · 悬空回廊',
    titleId: 'Lv 3 · Koridor Langit',
    subtitleZh: '跷跷板 · 晨雾风洞 · 弹球开桥',
    subtitleId: 'Jungkat-jungkit · angin kabut · bola',
    hintZh: '跷跷板弹飞队友；深渊间歇晨雾风洞可放风筝拿高星，拉紧绳索弹球开桥！',
    hintId: 'Manfaatkan angin kabut menuju bintang tinggi, pantulkan bola ke sakelar!',
    width: TX_WORLD_W,
    height: TX_WORLD_H,
    mistY: 598,
    killY: 712,
    spawnP1: { x: 64, y: 356 },
    spawnP2: { x: 344, y: 472 },
    stele: {
      x: 1152,
      y: 356,
      radius: 78,
      w: 58,
      h: 136,
    },
    orbSpawners: [
      { id: 'l3-orb-1', x: 752, y: 82, interval: 4.0, cooldown: 1.6, kind: 'stone', color: 'gold' },
    ],
    updrafts: [
      { id: 'l3-upd-1', x: 890, y: 152, w: 122, h: 518, strength: 1780, cyclePeriod: 5.0, activeRatio: 0.72, phaseOffset: 0 },
      { id: 'l3-upd-2', x: 576, y: 196, w: 74, h: 470, strength: 1700, cyclePeriod: 5.8, activeRatio: 0.68, phaseOffset: 2.0 },
    ],
    relayDoors: [],
    platforms: [
      // Left elevated diving ledge to slam the seesaw
      { id: 'l3-dive', x: 0, y: 356, w: 126, h: 164, kind: 'step', mossSeed: 7 },
      // Easy climb step to reach the diving ledge (clear of seesaw left end at 166)
      { id: 'l3-dive-step', x: 126, y: 440, w: 32, h: 80, kind: 'step', mossSeed: 11 },
      // Lower left floor holding seesaw pivot
      { id: 'l3-left-base', x: 0, y: 520, w: 420, h: 240, kind: 'main', mossSeed: 17 },
      // High launch landing after seesaw
      { id: 'l3-mid-high', x: 432, y: 356, w: 152, h: 42, kind: 'pillar', mossSeed: 29 },
      // Mid courtyard under orb spawner for taut-rope deflection
      { id: 'l3-orb-deck', x: 640, y: 516, w: 238, h: 240, kind: 'main', mossSeed: 43 },
      // Right elevated goal sanctuary
      { id: 'l3-altar', x: 1024, y: 356, w: 264, h: 380, kind: 'altar', mossSeed: 59 },
    ],
    fragileTiles: [
      { id: 'l3-ft-1', x: 588, y: 416, w: 68, h: 20 },
      { id: 'l3-ft-2', x: 696, y: 416, w: 68, h: 20 },
      { id: 'l3-ft-3', x: 804, y: 416, w: 68, h: 20 },
    ],
    plates: [],
    gates: [
      {
        id: 'l3-final-bridge',
        mode: 'any',
        latch: true,
        x: 878,
        y: 384,
        w: 146,
        h: 22,
        kind: 'bridge',
        color: 'gold',
        requiredPlateIds: [],
        requiredSwitchIds: ['l3-sw-1'],
      },
    ],
    seesaws: [
      { id: 'l3-ss-1', pivotX: 274, pivotY: 486, halfLen: 108, thickness: 14, maxAngle: 0.36 },
    ],
    switches: [
      { id: 'l3-sw-1', x: 752, y: 208, r: 24, color: 'gold', gateId: 'l3-final-bridge' },
    ],
    stars: [
      { id: 'l3-s1', x: 356, y: 228 },
      { id: 'l3-s2', x: 730, y: 354 },
      { id: 'l3-s3', x: 951, y: 234 },
    ],
  },

  // =========================================================================
  // Level 4: 舍利星台 — Finale: fragile + seesaw + plate + dual lamps + relay door
  // =========================================================================
  {
    index: 3,
    id: 'stupa-star-terrace',
    titleZh: '第 4 关 · 舍利星台',
    titleId: 'Lv 4 · Altar Bintang',
    subtitleZh: '综合机关 · 弹球双灯 · 交替石门',
    subtitleId: 'Aksi lengkap, 2 lentera & pintu estafet!',
    hintZh: '弹球点亮双色灯，最后踩住石鼓接力穿过交替石门即可通关！',
    hintId: 'Nyalakan 2 lentera lalu lewati pintu batu estafet bersama!',
    width: TX_WORLD_W,
    height: TX_WORLD_H,
    mistY: 602,
    killY: 716,
    spawnP1: { x: 80, y: 512 },
    spawnP2: { x: 162, y: 512 },
    stele: {
      x: 1218,
      y: 356,
      radius: 70,
      w: 60,
      h: 140,
      requiresLamps: true,
    },
    orbSpawners: [
      { id: 'l4-orb-amber', x: 706, y: 74, interval: 3.8, cooldown: 1.4, kind: 'firefly', color: 'amber' },
      { id: 'l4-orb-jade', x: 866, y: 74, interval: 4.3, cooldown: 2.8, kind: 'stone', color: 'jade' },
    ],
    updrafts: [],
    relayDoors: [
      {
        id: 'l4-rd-1',
        x: 1086,
        y: 244,
        w: 22,
        h: 112,
        liftHeight: 84,
        graceDelay: 2.0,
        color: 'gold',
        pads: [
          { id: 'l4-rd-1-l', x: 1028, y: 356, w: 46, side: 'left' },
          { id: 'l4-rd-1-r', x: 1120, y: 356, w: 46, side: 'right' },
        ],
      },
    ],
    platforms: [
      { id: 'l4-start', x: 0, y: 512, w: 230, h: 240, kind: 'main', mossSeed: 13 },
      { id: 'l4-mid-base', x: 404, y: 512, w: 180, h: 240, kind: 'pillar', mossSeed: 27 },
      // Wide central star terrace under both orb spawners
      { id: 'l4-arena', x: 606, y: 492, w: 368, h: 260, kind: 'wood', mossSeed: 47 },
      // Upper left plate ledge reached via shoulder boost on mid base
      { id: 'l4-high-left', x: 422, y: 344, w: 152, h: 36, kind: 'step', mossSeed: 63 },
      // Final sacred stupa terrace
      { id: 'l4-altar', x: 1022, y: 356, w: 268, h: 380, kind: 'altar', mossSeed: 89 },
    ],
    fragileTiles: [
      { id: 'l4-ft-1', x: 242, y: 474, w: 66, h: 18 },
      { id: 'l4-ft-2', x: 326, y: 452, w: 66, h: 18 },
    ],
    plates: [
      { id: 'l4-plate-1', x: 468, y: 344, w: 62, color: 'gold', gateId: 'l4-bridge-exit' },
    ],
    gates: [
      {
        id: 'l4-bridge-exit',
        mode: 'any',
        latch: true,
        x: 928,
        y: 396,
        w: 98,
        h: 22,
        kind: 'bridge',
        color: 'gold',
        requiredPlateIds: ['l4-plate-1'],
        requiredSwitchIds: ['l4-sw-amber', 'l4-sw-jade'],
      },
    ],
    seesaws: [
      { id: 'l4-ss-1', pivotX: 786, pivotY: 458, halfLen: 112, thickness: 14, maxAngle: 0.34 },
    ],
    switches: [
      { id: 'l4-sw-amber', x: 696, y: 192, r: 24, color: 'amber', exitLamp: 'amber' },
      { id: 'l4-sw-jade', x: 876, y: 192, r: 24, color: 'jade', exitLamp: 'jade' },
    ],
    stars: [
      { id: 'l4-s1', x: 316, y: 376 },
      { id: 'l4-s2', x: 498, y: 274 },
      { id: 'l4-s3', x: 786, y: 168 },
    ],
    shoulderHintZones: [
      { standX: 498, standY: 512, targetX: 498, targetY: 344 },
    ],
  },
];
