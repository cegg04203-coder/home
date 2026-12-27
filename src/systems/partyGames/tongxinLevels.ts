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
  // Level 1: 晨雾藤阶 — Basic rope swing + pull rescue across chasm
  // =========================================================================
  {
    index: 0,
    id: 'mist-vines',
    titleZh: '第 1 关 · 晨雾藤阶',
    titleId: 'Lv 1 · Tangga Kabut',
    subtitleZh: '基础荡绳 · 互拉过深渊',
    subtitleId: 'Ayun tali & tarik penyelamatan',
    hintZh: '长按「锚定」化身支点，队友可借绳索摆荡或被拉起！',
    hintId: 'Tahan Jangkar jadi poros, tarik teman melewati jurang!',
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
      { id: 'l1-s1', x: 492, y: 392 },
      { id: 'l1-s2', x: 640, y: 430 },
      { id: 'l1-s3', x: 960, y: 360 },
    ],
  },

  // =========================================================================
  // Level 2: 潮汐栈道 — Shoulder boost + dual pressure plates raising bridge
  // =========================================================================
  {
    index: 1,
    id: 'tidal-boardwalk',
    titleZh: '第 2 关 · 潮汐栈道',
    titleId: 'Lv 2 · Jembatan Pasang',
    subtitleZh: '踩肩垫脚 · 双人压力板开桥',
    subtitleId: 'Injak bahu & pelat tekan ganda',
    hintZh: '一人锚定蹲下，另一人跳上头顶触发弹性高跳；双人同压石板升起潮汐桥！',
    hintId: 'Satu berjangkar, satu lompat di kepala; injak dua pelat buka jembatan!',
    width: TX_WORLD_W,
    height: TX_WORLD_H,
    mistY: 592,
    killY: 710,
    spawnP1: { x: 112, y: 516 },
    spawnP2: { x: 196, y: 516 },
    stele: {
      x: 1152,
      y: 386,
      radius: 78,
      w: 58,
      h: 136,
    },
    orbSpawners: [],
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
  // Level 3: 悬空回廊 — Seesaw launch + fragile tiles + rope orb switch
  // =========================================================================
  {
    index: 2,
    id: 'sky-corridor',
    titleZh: '第 3 关 · 悬空回廊',
    titleId: 'Lv 3 · Koridor Langit',
    subtitleZh: '跷跷板弹射 · 脆弱石砖 · 弹球开桥',
    subtitleId: 'Jungkat-jungkit · batu rapuh · bola',
    hintZh: '从高处落向跷跷板一端弹飞队友；拉紧绳索把落石弹向空中开关！',
    hintId: 'Lompat ke jungkat-jungkit untuk lempar teman; pantulkan bola ke sakelar!',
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
      { id: 'l3-s3', x: 944, y: 300 },
    ],
  },

  // =========================================================================
  // Level 4: 舍利星台 — Finale: fragile + seesaw + plate + dual-color lamps
  // =========================================================================
  {
    index: 3,
    id: 'stupa-star-terrace',
    titleZh: '第 4 关 · 舍利星台',
    titleId: 'Lv 4 · Altar Bintang',
    subtitleZh: '综合机关 · 弹球点亮双色终点灯',
    subtitleId: 'Aksi lengkap & nyalakan 2 lentera!',
    hintZh: '配合穿过脆弱石砖与跷跷板，拉紧绳索弹飞光球点亮琥珀与翡翠双色灯即可通关！',
    hintId: 'Lewati batu rapuh, lalu pantulkan bola untuk menyalakan lentera Emas & Giok!',
    width: TX_WORLD_W,
    height: TX_WORLD_H,
    mistY: 602,
    killY: 716,
    spawnP1: { x: 80, y: 512 },
    spawnP2: { x: 162, y: 512 },
    stele: {
      x: 1138,
      y: 356,
      radius: 82,
      w: 62,
      h: 142,
      requiresLamps: true,
    },
    orbSpawners: [
      { id: 'l4-orb-amber', x: 706, y: 74, interval: 3.8, cooldown: 1.4, kind: 'firefly', color: 'amber' },
      { id: 'l4-orb-jade', x: 866, y: 74, interval: 4.3, cooldown: 2.8, kind: 'stone', color: 'jade' },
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
