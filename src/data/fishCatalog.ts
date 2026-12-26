import type { TimeOfDay, WeatherType } from '../types';

export type FishRarity = 1 | 2 | 3;

export interface FishSpecies {
  id: string;
  icon: string;
  name: string;
  /** Bahasa Indonesia name */
  nameId?: string;
  rarity: FishRarity;
  minCm: number;
  maxCm: number;
  desc: string;
  conditionHint: string;
  weight: number;
  speed: number;
  zonePref?: 'shallow' | 'deep';
  timePref?: TimeOfDay[];
  weatherPref?: WeatherType[];
}

export const FISH_SPECIES: FishSpecies[] = [
  // ★ 普通 (6)
  {
    id: 'crucian',
    icon: '🐠',
    name: '银鳞小鲫鱼',
    rarity: 1,
    minCm: 12,
    maxCm: 25,
    desc: '圆滚滚的湖边常客，吐了一串晶莹小泡泡～',
    conditionHint: '全时段 · 近岸浅水常见',
    weight: 26,
    speed: 0.72,
    zonePref: 'shallow',
  },
  {
    id: 'minnow',
    icon: '🐟',
    name: '溪流小鲦鱼',
    rarity: 1,
    minCm: 8,
    maxCm: 16,
    desc: '成群游在木栈桥桩影下，游动时像一道银色闪电。',
    conditionHint: '全时段 · 近岸浅水常见',
    weight: 24,
    speed: 0.8,
    zonePref: 'shallow',
  },
  {
    id: 'shrimp',
    icon: '🦐',
    name: '晶莹河虾',
    rarity: 1,
    minCm: 6,
    maxCm: 13,
    desc: '半透明的小河虾，举着两根长须好奇地打量你。',
    conditionHint: '全时段 · 浅水草丛',
    weight: 20,
    speed: 0.65,
    zonePref: 'shallow',
  },
  {
    id: 'loach',
    icon: '🐍',
    name: '软萌泥鳅',
    rarity: 1,
    minCm: 11,
    maxCm: 22,
    desc: '滑溜溜的小家伙，一上岸就扭成波浪形。',
    conditionHint: '全时段 · 雨天更活跃',
    weight: 18,
    speed: 0.78,
    weatherPref: ['rain'],
  },
  {
    id: 'perch',
    icon: '🐟',
    name: '湖畔小鲈鱼',
    rarity: 1,
    minCm: 18,
    maxCm: 34,
    desc: '背鳍带着漂亮条纹，力气比想象中要大一点点。',
    conditionHint: '白天 / 黄昏常见',
    weight: 19,
    speed: 0.85,
    timePref: ['day', 'dusk'],
  },
  {
    id: 'catfish',
    icon: '🐟',
    name: '胡须小鲶鱼',
    rarity: 1,
    minCm: 22,
    maxCm: 42,
    desc: '慢悠悠躲在木栈桥阴影下的贪吃小家伙。',
    conditionHint: '黄昏 / 夜晚常见',
    weight: 18,
    speed: 0.82,
    timePref: ['dusk', 'night'],
  },

  // ★★ 稀有 (6)
  {
    id: 'puffer',
    icon: '🐡',
    name: '呆萌河豚',
    rarity: 2,
    minCm: 14,
    maxCm: 28,
    desc: '一拉上来就气鼓鼓地胀成小圆球，太可爱了！',
    conditionHint: '全时段 · 浅水/深水均有',
    weight: 12,
    speed: 0.92,
  },
  {
    id: 'goldfish',
    icon: '🐠',
    name: '红白琉金鱼',
    rarity: 2,
    minCm: 15,
    maxCm: 29,
    desc: '飘逸的尾鳍像湖面上落下的晚霞，格外讨喜。',
    conditionHint: '晴天 / 黄昏概率提升',
    weight: 11,
    speed: 0.9,
    timePref: ['day', 'dusk'],
  },
  {
    id: 'koi',
    icon: '🐟',
    name: '湖畔花锦鲤',
    rarity: 2,
    minCm: 30,
    maxCm: 58,
    desc: '鳞片在湖光里泛着暖橙金光，幸运值满满！',
    conditionHint: '雨天概率大幅提升',
    weight: 10,
    speed: 1.0,
    weatherPref: ['rain'],
  },
  {
    id: 'rainbow_trout',
    icon: '🐟',
    name: '彩虹鳟鱼',
    rarity: 2,
    minCm: 28,
    maxCm: 52,
    desc: '鱼身侧面闪耀着淡淡的粉紫虹彩，喜欢清凉深水。',
    conditionHint: '湖心深水 · 白天/黄昏',
    weight: 9,
    speed: 1.08,
    zonePref: 'deep',
    timePref: ['day', 'dusk'],
  },
  {
    id: 'cherry_salmon',
    icon: '🍣',
    name: '樱花鲑鱼',
    rarity: 2,
    minCm: 32,
    maxCm: 60,
    desc: '带着樱粉光泽的洄游鱼，黄昏时分最容易咬钩。',
    conditionHint: '黄昏 · 湖心深水',
    weight: 8,
    speed: 1.1,
    zonePref: 'deep',
    timePref: ['dusk'],
  },
  {
    id: 'lantern_fish',
    icon: '🏮',
    name: '灯笼小鱼',
    rarity: 2,
    minCm: 14,
    maxCm: 26,
    desc: '头顶微微发光的小鱼，像湖底漂浮的小提灯。',
    conditionHint: '夜晚概率大幅提升',
    weight: 9,
    speed: 0.98,
    timePref: ['night'],
  },

  // ★★★ 传说鱼王 (4)
  {
    id: 'moon_jelly',
    icon: '🪼',
    name: '月光水母',
    rarity: 3,
    minCm: 20,
    maxCm: 46,
    desc: '在深夜湖心缓缓律动的半透明水母，散发温柔月辉。',
    conditionHint: '夜晚 · 湖心深水限定',
    weight: 4,
    speed: 1.15,
    zonePref: 'deep',
    timePref: ['night'],
  },
  {
    id: 'golden_arowana',
    icon: '🐉',
    name: '黄金龙鱼',
    rarity: 3,
    minCm: 65,
    maxCm: 112,
    desc: '通体金鳞熠熠生辉的湖中霸主，上钩时水花四溅！',
    conditionHint: '湖心深水 · 传说级稀客',
    weight: 3.5,
    speed: 1.25,
    zonePref: 'deep',
  },
  {
    id: 'frost_sturgeon',
    icon: '❄️',
    name: '霜雪鲟鱼',
    rarity: 3,
    minCm: 70,
    maxCm: 126,
    desc: '只在微凉雪夜浮出深水区的古老大鱼，自带冰晶光泽。',
    conditionHint: '雪天 / 夜晚 · 湖心深水',
    weight: 3.5,
    speed: 1.28,
    zonePref: 'deep',
    weatherPref: ['snow'],
    timePref: ['night'],
  },
  {
    id: 'starlight_koi',
    icon: '✨',
    name: '星辉锦鲤王',
    nameId: 'Raja Koi Bintang',
    rarity: 3,
    minCm: 55,
    maxCm: 96,
    desc: '仿佛把整片湖畔星河都披在身上的传说锦鲤！',
    conditionHint: '晴朗夜晚 · 湖心深水传说',
    weight: 3,
    speed: 1.22,
    zonePref: 'deep',
    timePref: ['night'],
    weatherPref: ['clear'],
  },

  // === 🇮🇩 印尼特色与热带鱼种 (11) ===
  {
    id: 'betta_cupang',
    icon: '🐠',
    name: '斗鱼',
    nameId: 'Ikan Cupang',
    rarity: 1,
    minCm: 5,
    maxCm: 10,
    desc: '尾鳍如绸缎般华丽飘逸的印尼人气小斗鱼，色彩绚丽！',
    conditionHint: '全时段 · 近岸浅水常见',
    weight: 19,
    speed: 0.85,
    zonePref: 'shallow',
  },
  {
    id: 'clownfish_badut',
    icon: '🐠',
    name: '小丑鱼',
    nameId: 'Ikan Badut',
    rarity: 1,
    minCm: 7,
    maxCm: 14,
    desc: '橙白条纹相间的活泼小可爱，总喜欢在水草间钻来钻去。',
    conditionHint: '白天 / 黄昏 · 浅水活跃',
    weight: 18,
    speed: 0.88,
    zonePref: 'shallow',
    timePref: ['day', 'dusk'],
  },
  {
    id: 'datz_tiger',
    icon: '🐟',
    name: '印尼虎鱼',
    nameId: 'Ikan Datz',
    rarity: 2,
    minCm: 25,
    maxCm: 48,
    desc: '金黄鱼身配粗黑虎纹，印尼加里曼丹与苏门答腊极具代表性的观赏霸主！',
    conditionHint: '全时段 · 浅水/深水均有',
    weight: 10,
    speed: 1.15,
  },
  {
    id: 'blue_angel',
    icon: '🐠',
    name: '蓝面神仙鱼',
    nameId: 'Ikan Angel Biru',
    rarity: 2,
    minCm: 18,
    maxCm: 35,
    desc: '宝蓝与金黄交织的热带精灵，游姿优雅却十分敏捷。',
    conditionHint: '白天 / 晴天概率提升',
    weight: 10,
    speed: 1.12,
    timePref: ['day'],
    weatherPref: ['clear'],
  },
  {
    id: 'lionfish_lepu',
    icon: '🐡',
    name: '狮子鱼',
    nameId: 'Ikan Lepu Ayam',
    rarity: 2,
    minCm: 20,
    maxCm: 38,
    desc: '张开华丽羽状鳍条的热带王者，拉竿时极具爆发力！',
    conditionHint: '黄昏 / 夜晚 · 湖心深水',
    weight: 9,
    speed: 1.18,
    zonePref: 'deep',
    timePref: ['dusk', 'night'],
  },
  {
    id: 'grouper_kerapu',
    icon: '🐟',
    name: '石斑鱼',
    nameId: 'Ikan Kerapu',
    rarity: 2,
    minCm: 35,
    maxCm: 75,
    desc: '印尼海岛餐桌的顶级美味，沉稳厚重、拉力十足！',
    conditionHint: '全时段 · 湖心深水',
    weight: 9.5,
    speed: 1.16,
    zonePref: 'deep',
  },
  {
    id: 'super_red_arowana',
    icon: '🐉',
    name: '超级红龙鱼',
    nameId: 'Arwana Super Red',
    rarity: 3,
    minCm: 58,
    maxCm: 98,
    desc: '源自西加里曼丹卡普阿斯河的稀世赤红龙鱼，通体如烈焰流光！',
    conditionHint: '黄昏 / 夜晚 · 湖心深水传说',
    weight: 4,
    speed: 1.38,
    zonePref: 'deep',
  },
  {
    id: 'bali_mola',
    icon: '🐟',
    name: '巴厘翻车鱼',
    nameId: 'Ikan Mola-mola',
    rarity: 3,
    minCm: 120,
    maxCm: 240,
    desc: '巴厘岛努沙佩尼达海域的梦幻巨星，圆润呆萌却力量惊人！',
    conditionHint: '晴天 · 湖心深水传说',
    weight: 3.5,
    speed: 1.42,
    zonePref: 'deep',
    weatherPref: ['clear'],
  },
  {
    id: 'arapaima',
    icon: '🐊',
    name: '巨骨舌鱼',
    nameId: 'Arapaima',
    rarity: 3,
    minCm: 130,
    maxCm: 230,
    desc: '史前巨兽般的淡水巨无霸，甩尾瞬间激起漫天水花！',
    conditionHint: '雨天 / 黄昏 · 湖心深水传说',
    weight: 3.5,
    speed: 1.45,
    zonePref: 'deep',
  },
  {
    id: 'blacktip_shark',
    icon: '🦈',
    name: '黑鳍礁鲨',
    nameId: 'Hiu Karang',
    rarity: 3,
    minCm: 100,
    maxCm: 175,
    desc: '背鳍缀着酷炫黑尖的珊瑚礁巡游者，变速冲刺考验极限手感！',
    conditionHint: '夜晚 · 湖心深水传说',
    weight: 3.2,
    speed: 1.48,
    zonePref: 'deep',
    timePref: ['night', 'dusk'],
  },
  {
    id: 'yellowfin_tuna',
    icon: '🐟',
    name: '黄鳍金枪鱼',
    nameId: 'Tuna Sirip Kuning',
    rarity: 3,
    minCm: 95,
    maxCm: 180,
    desc: '流线型金色鱼鳍宛如水下鱼雷，游速极快的深海级传说渔获！',
    conditionHint: '全时段 · 湖心深水传说',
    weight: 3.2,
    speed: 1.5,
    zonePref: 'deep',
  },
];

export function formatFishRarity(rarity: FishRarity): string {
  return rarity === 3 ? '★★★ 传说' : rarity === 2 ? '★★ 稀有' : '★ 普通';
}

export function rollFishingCatch(
  zone: 'shallow' | 'deep',
  tod: TimeOfDay,
  weather: WeatherType,
  luckBoost: number
): { isBottle: true } | { isBottle: false; species: FishSpecies; sizeCm: number } {
  // Drift bottle chance (higher in deep water or night)
  const bottleChance = (zone === 'deep' ? 0.2 : 0.12) + (tod === 'night' ? 0.05 : 0);
  if (Math.random() < bottleChance) {
    return { isBottle: true };
  }

  const weighted = FISH_SPECIES.map((sp) => {
    let w = sp.weight;
    if (sp.zonePref && sp.zonePref === zone) w *= 1.65;
    else if (sp.zonePref === 'deep' && zone === 'shallow') w *= 0.25;

    if (sp.timePref) {
      if (sp.timePref.includes(tod)) w *= 1.85;
      else if (sp.rarity === 3) w *= 0.18;
      else w *= 0.65;
    }

    if (sp.weatherPref) {
      if (sp.weatherPref.includes(weather)) w *= 2.1;
      else w *= 0.7;
    }

    if (luckBoost > 0 && sp.rarity >= 2) {
      w *= 1 + luckBoost * (sp.rarity === 3 ? 0.85 : 0.45);
    }

    return { sp, w: Math.max(0.2, w) };
  });

  const totalW = weighted.reduce((acc, x) => acc + x.w, 0);
  let r = Math.random() * totalW;
  let chosen = weighted[0].sp;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) {
      chosen = item.sp;
      break;
    }
  }

  const rawCm = chosen.minCm + Math.random() * (chosen.maxCm - chosen.minCm);
  const sizeCm = Math.round(rawCm * 10) / 10;
  return { isBottle: false, species: chosen, sizeCm };
}
