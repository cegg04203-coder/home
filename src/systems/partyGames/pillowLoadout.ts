import { tx } from '../../i18n';
import type {
  PajamaArmorId,
  PillowLoadout,
  PillowMaterialId,
  PillowTrinketId,
} from './types';

export const PILLOW_LOADOUT_BUDGET = 10;
export const PILLOW_MAX_TRINKETS = 2;
const PILLOW_LOADOUT_STORAGE_KEY = 'villia_pillow_loadout_v1';

// Base constants matching Pillow Duel core balance
export const BASE_MAX_HP = 100;
export const BASE_MOVE_SPEED = 305;
export const BASE_JUMP_VY = -760;
export const BASE_HEAVY_CD = 3.5;
export const BASE_ULT_CD = 18.0;
export const BASE_MINI_THROW_CD = 4.0;
export const BASE_GUARD_MAX_SEC = 2.0;
export const BASE_GUARD_RECHARGE_RATE = 1.65;

export interface GearItemMeta<T extends string> {
  id: T;
  cost: number;
  icon: string;
  name: () => string;
  desc: () => string;
}

export const PILLOW_MATERIAL_IDS: readonly PillowMaterialId[] = [
  'cotton',
  'feather_fast',
  'memory_heavy',
  'buckwheat_hard',
];

export const PILLOW_MATERIALS: Record<PillowMaterialId, GearItemMeta<PillowMaterialId>> = {
  cotton: {
    id: 'cotton',
    cost: 0,
    icon: '☁️',
    name: () => tx('标准棉花枕', 'Bantal Kapas'),
    desc: () => tx('经典均衡手感，无特殊修正', 'Seimbang standar'),
  },
  feather_fast: {
    id: 'feather_fast',
    cost: 3,
    icon: '🪶',
    name: () => tx('羽绒快枕', 'Bantal Bulu Cepat'),
    desc: () => tx('轻击攻速+12%（前后摇缩短），击飞略降', 'Serangan ringan +12% cepat, knockback -10%'),
  },
  memory_heavy: {
    id: 'memory_heavy',
    cost: 4,
    icon: '🧱',
    name: () => tx('记忆棉重枕', 'Bantal Busa Berat'),
    desc: () => tx('重击/下砸/升龙伤害+18%·高削韧，移速-6%', 'Berat/Slam/Upper +18% dmg, gerak -6%'),
  },
  buckwheat_hard: {
    id: 'buckwheat_hard',
    cost: 3,
    icon: '🌾',
    name: () => tx('荞麦壳硬枕', 'Bantal Sekam Keras'),
    desc: () => tx('轻击3段终结技与重击破防/击退+20%', 'Kombo 3 & Berat tembus/dorong +20%'),
  },
};

export const PAJAMA_ARMOR_IDS: readonly PajamaArmorId[] = [
  'standard_pajama',
  'thick_robe',
  'silk_pajama',
  'plush_shoulder',
];

export const PAJAMA_ARMORS: Record<PajamaArmorId, GearItemMeta<PajamaArmorId>> = {
  standard_pajama: {
    id: 'standard_pajama',
    cost: 0,
    icon: '👕',
    name: () => tx('标准睡衣', 'Piyama Standar'),
    desc: () => tx('舒适日常款，无特殊修正', 'Nyaman standar'),
  },
  thick_robe: {
    id: 'thick_robe',
    cost: 4,
    icon: '🧥',
    name: () => tx('加厚棉袍', 'Jubah Kapas Tebal'),
    desc: () => tx('最大活力值+15%，移速-5%', 'HP Maks +15%, gerak -5%'),
  },
  silk_pajama: {
    id: 'silk_pajama',
    cost: 3,
    icon: '👘',
    name: () => tx('丝绸睡衣', 'Piyama Sutra'),
    desc: () => tx('移速+10%·极限闪避+30ms，最大活力-8%', 'Gerak +10% · Dodge +30ms, HP -8%'),
  },
  plush_shoulder: {
    id: 'plush_shoulder',
    cost: 3,
    icon: '🧸',
    name: () => tx('毛绒护肩', 'Bantalan Bahu'),
    desc: () => tx('持盾上限+0.6s，松盾回盾+20%', 'Perisai +0.6d, isi ulang +20%'),
  },
};

export const PILLOW_TRINKET_IDS: readonly PillowTrinketId[] = [
  'earplugs',
  'alarm_clock',
  'spare_mini',
  'silk_eyemask',
  'spring_slippers',
];

export const PILLOW_TRINKETS: Record<PillowTrinketId, GearItemMeta<PillowTrinketId>> = {
  earplugs: {
    id: 'earplugs',
    cost: 2,
    icon: '🎧',
    name: () => tx('静音耳塞', 'Penutup Telinga'),
    desc: () => tx('重击冷却-0.4s（3.5s→3.1s）', 'CD Berat -0.4d (3.1d)'),
  },
  alarm_clock: {
    id: 'alarm_clock',
    cost: 2,
    icon: '⏰',
    name: () => tx('发条闹钟', 'Jam Weker'),
    desc: () => tx('必杀冷却-2.5s（18s→15.5s）', 'CD Jurus -2.5d (15.5d)'),
  },
  spare_mini: {
    id: 'spare_mini',
    cost: 2,
    icon: '🛋️',
    name: () => tx('备用小抱枕', 'Bantal Cadangan'),
    desc: () => tx('小抱枕CD-0.8s且飞行速度+15%', 'CD Mini -0.8d & laju +15%'),
  },
  silk_eyemask: {
    id: 'silk_eyemask',
    cost: 3,
    icon: '😴',
    name: () => tx('丝滑眼罩', 'Penutup Mata Sutra'),
    desc: () => tx('完美弹反时额外回复6%活力值', 'Tangkis sempurna pulih +6% HP'),
  },
  spring_slippers: {
    id: 'spring_slippers',
    cost: 2,
    icon: '🩴',
    name: () => tx('弹簧拖鞋', 'Sandal Pegas'),
    desc: () => tx('跳跃高度+12%', 'Tinggi lompat +12%'),
  },
};

export const DEFAULT_PILLOW_LOADOUT: PillowLoadout = {
  material: 'cotton',
  armor: 'standard_pajama',
  trinkets: [],
};

export interface ComputedFighterStats {
  maxHp: number;
  moveSpeed: number;
  jumpVy: number;
  heavyCdMax: number;
  ultCdMax: number;
  miniThrowCdMax: number;
  miniThrowSpeedMul: number;
  shieldMaxDuration: number;
  guardRechargeRate: number;
  justDodgeBonusMs: number;
  lightFrameScale: number;
  lightKbScale: number;
  heavyDamageMul: number;
  heavyStunBonus: number;
  finisherHeavyKbMul: number;
  finisherGuardBreak: boolean;
  guardBreakBonusMul: number;
  parryHealRatio: number;
}

export function isValidMaterial(v: unknown): v is PillowMaterialId {
  return typeof v === 'string' && (PILLOW_MATERIAL_IDS as readonly string[]).includes(v);
}

export function isValidArmor(v: unknown): v is PajamaArmorId {
  return typeof v === 'string' && (PAJAMA_ARMOR_IDS as readonly string[]).includes(v);
}

export function isValidTrinket(v: unknown): v is PillowTrinketId {
  return typeof v === 'string' && (PILLOW_TRINKET_IDS as readonly string[]).includes(v);
}

export function getLoadoutCost(loadout: PillowLoadout): number {
  let total =
    (PILLOW_MATERIALS[loadout.material]?.cost ?? 0) +
    (PAJAMA_ARMORS[loadout.armor]?.cost ?? 0);
  for (const tid of loadout.trinkets) {
    total += PILLOW_TRINKETS[tid]?.cost ?? 0;
  }
  return total;
}

export function sanitizePillowLoadout(raw: unknown): PillowLoadout {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PILLOW_LOADOUT, trinkets: [] };
  }
  const obj = raw as Partial<PillowLoadout>;
  let material: PillowMaterialId = isValidMaterial(obj.material) ? obj.material : 'cotton';
  let armor: PajamaArmorId = isValidArmor(obj.armor) ? obj.armor : 'standard_pajama';
  const rawTrinkets = Array.isArray(obj.trinkets) ? obj.trinkets : [];
  const uniqueTrinkets: PillowTrinketId[] = [];
  for (const t of rawTrinkets) {
    if (isValidTrinket(t) && !uniqueTrinkets.includes(t) && uniqueTrinkets.length < PILLOW_MAX_TRINKETS) {
      uniqueTrinkets.push(t);
    }
  }

  // Enforce strict <= 10pt budget
  while (
    getLoadoutCost({ material, armor, trinkets: uniqueTrinkets }) > PILLOW_LOADOUT_BUDGET &&
    uniqueTrinkets.length > 0
  ) {
    uniqueTrinkets.pop();
  }
  if (getLoadoutCost({ material, armor, trinkets: uniqueTrinkets }) > PILLOW_LOADOUT_BUDGET) {
    armor = 'standard_pajama';
  }
  if (getLoadoutCost({ material, armor, trinkets: uniqueTrinkets }) > PILLOW_LOADOUT_BUDGET) {
    material = 'cotton';
  }
  return { material, armor, trinkets: uniqueTrinkets };
}

export function loadSavedPillowLoadout(): PillowLoadout {
  try {
    const raw = window.localStorage.getItem(PILLOW_LOADOUT_STORAGE_KEY);
    if (raw) {
      return sanitizePillowLoadout(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PILLOW_LOADOUT, trinkets: [] };
}

export function savePillowLoadout(loadout: PillowLoadout): void {
  try {
    window.localStorage.setItem(
      PILLOW_LOADOUT_STORAGE_KEY,
      JSON.stringify(sanitizePillowLoadout(loadout))
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Computes all battle stats once at match initialization so frame loops never iterate gear arrays.
 */
export function computeFighterStats(loadout: PillowLoadout): ComputedFighterStats {
  const safe = sanitizePillowLoadout(loadout);
  let hpMul = 1;
  let speedMul = 1;
  let jumpHeightMul = 1;
  let heavyCdMax = BASE_HEAVY_CD;
  let ultCdMax = BASE_ULT_CD;
  let miniThrowCdMax = BASE_MINI_THROW_CD;
  let miniThrowSpeedMul = 1;
  let shieldMaxDuration = BASE_GUARD_MAX_SEC;
  let guardRechargeRate = BASE_GUARD_RECHARGE_RATE;
  let justDodgeBonusMs = 0;
  let lightFrameScale = 1;
  let lightKbScale = 1;
  let heavyDamageMul = 1;
  let heavyStunBonus = 0;
  let finisherHeavyKbMul = 1;
  let finisherGuardBreak = false;
  let guardBreakBonusMul = 1;
  let parryHealRatio = 0;

  // Slot 1: Pillow Material
  if (safe.material === 'feather_fast') {
    lightFrameScale = 0.88;
    lightKbScale = 0.9;
  } else if (safe.material === 'memory_heavy') {
    heavyDamageMul = 1.18;
    heavyStunBonus = 0.08;
    guardBreakBonusMul = 1.08;
    speedMul *= 0.94;
  } else if (safe.material === 'buckwheat_hard') {
    finisherHeavyKbMul = 1.2;
    finisherGuardBreak = true;
    guardBreakBonusMul = 1.2;
  }

  // Slot 2: Pajama Armor
  if (safe.armor === 'thick_robe') {
    hpMul *= 1.15;
    speedMul *= 0.95;
  } else if (safe.armor === 'silk_pajama') {
    speedMul *= 1.1;
    justDodgeBonusMs = 30;
    hpMul *= 0.92;
  } else if (safe.armor === 'plush_shoulder') {
    shieldMaxDuration = BASE_GUARD_MAX_SEC + 0.6;
    guardRechargeRate = BASE_GUARD_RECHARGE_RATE * 1.2;
  }

  // Slot 3: Trinkets (up to 2)
  for (const tid of safe.trinkets) {
    if (tid === 'earplugs') {
      heavyCdMax = Math.max(1.5, BASE_HEAVY_CD - 0.4);
    } else if (tid === 'alarm_clock') {
      ultCdMax = Math.max(8.0, BASE_ULT_CD - 2.5);
    } else if (tid === 'spare_mini') {
      miniThrowCdMax = Math.max(1.5, BASE_MINI_THROW_CD - 0.8);
      miniThrowSpeedMul = 1.15;
    } else if (tid === 'silk_eyemask') {
      parryHealRatio = 0.06;
    } else if (tid === 'spring_slippers') {
      jumpHeightMul = 1.12;
    }
  }

  return {
    maxHp: Math.round(BASE_MAX_HP * hpMul),
    moveSpeed: Math.round(BASE_MOVE_SPEED * speedMul),
    // Jump height H = vy^2 / (2g), so scaling vy by sqrt(1.12) raises peak height by +12%
    jumpVy: Math.round(BASE_JUMP_VY * Math.sqrt(jumpHeightMul)),
    heavyCdMax,
    ultCdMax,
    miniThrowCdMax,
    miniThrowSpeedMul,
    shieldMaxDuration,
    guardRechargeRate,
    justDodgeBonusMs,
    lightFrameScale,
    lightKbScale,
    heavyDamageMul,
    heavyStunBonus,
    finisherHeavyKbMul,
    finisherGuardBreak,
    guardBreakBonusMul,
    parryHealRatio,
  };
}

/**
 * Generates a valid randomized loadout for Practice AI strictly within the 10-point budget.
 */
export function generateRandomAiLoadout(): PillowLoadout {
  const matPool = [...PILLOW_MATERIAL_IDS];
  const armPool = [...PAJAMA_ARMOR_IDS];
  const triPool = [...PILLOW_TRINKET_IDS];
  const shuffle = <T>(a: T[]): T[] => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // Pick a random material (75% chance of non-default)
  const nonDefaultMats = matPool.filter((m) => m !== 'cotton');
  const material: PillowMaterialId =
    Math.random() < 0.78
      ? nonDefaultMats[Math.floor(Math.random() * nonDefaultMats.length)]
      : 'cotton';
  let remaining = PILLOW_LOADOUT_BUDGET - PILLOW_MATERIALS[material].cost;

  // Pick a random armor that fits remaining budget
  const affordableArmors = armPool.filter((a) => PAJAMA_ARMORS[a].cost <= remaining);
  const nonDefaultArmors = affordableArmors.filter((a) => a !== 'standard_pajama');
  const armor: PajamaArmorId =
    nonDefaultArmors.length > 0 && Math.random() < 0.8
      ? nonDefaultArmors[Math.floor(Math.random() * nonDefaultArmors.length)]
      : 'standard_pajama';
  remaining -= PAJAMA_ARMORS[armor].cost;

  // Fill up to 2 trinkets within remaining budget
  const trinkets: PillowTrinketId[] = [];
  for (const tid of shuffle(triPool)) {
    if (trinkets.length >= PILLOW_MAX_TRINKETS) break;
    const cost = PILLOW_TRINKETS[tid].cost;
    if (cost <= remaining) {
      trinkets.push(tid);
      remaining -= cost;
    }
  }

  return sanitizePillowLoadout({ material, armor, trinkets });
}

export interface HudGearIcon {
  icon: string;
  label: string;
}

export function getLoadoutHudIcons(loadout: PillowLoadout): HudGearIcon[] {
  const safe = sanitizePillowLoadout(loadout);
  const icons: HudGearIcon[] = [];
  if (safe.material !== 'cotton') {
    const m = PILLOW_MATERIALS[safe.material];
    icons.push({ icon: m.icon, label: `${m.name()} · ${m.desc()}` });
  }
  if (safe.armor !== 'standard_pajama') {
    const a = PAJAMA_ARMORS[safe.armor];
    icons.push({ icon: a.icon, label: `${a.name()} · ${a.desc()}` });
  }
  for (const tid of safe.trinkets) {
    const t = PILLOW_TRINKETS[tid];
    icons.push({ icon: t.icon, label: `${t.name()} · ${t.desc()}` });
  }
  return icons;
}
