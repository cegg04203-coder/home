export type FestivalMode = 'auto' | 'normal' | 'new_year' | 'lunar_eve' | 'spring_festival';
/** Backward-compatible alias */
export type NewYearMode = FestivalMode;
export type ActiveFestival = 'normal' | 'new_year' | 'lunar_eve' | 'spring_festival';

export interface LunarFestivalYearConfig {
  year: number;
  /** Lunar New Year's Eve (除夕) YYYY-MM-DD in Beijing Time UTC+8 */
  eveDate: string;
  /** Spring Festival Day 1 (正月初一) YYYY-MM-DD in Beijing Time UTC+8 */
  springStart: string;
  /** Lantern Festival / Day 15 (正月十五) YYYY-MM-DD in Beijing Time UTC+8 */
  springEnd: string;
}

/**
 * Configurable Lunar New Year calendar table (Beijing Time UTC+8).
 * Easily extendable for future years without touching core logic.
 */
export const LUNAR_FESTIVAL_CONFIG: LunarFestivalYearConfig[] = [
  { year: 2026, eveDate: '2026-02-16', springStart: '2026-02-17', springEnd: '2026-03-03' },
  { year: 2027, eveDate: '2027-02-05', springStart: '2027-02-06', springEnd: '2027-02-20' },
  { year: 2028, eveDate: '2028-01-25', springStart: '2028-01-26', springEnd: '2028-02-09' },
  { year: 2029, eveDate: '2029-02-12', springStart: '2029-02-13', springEnd: '2029-02-27' },
  { year: 2030, eveDate: '2030-02-02', springStart: '2030-02-03', springEnd: '2030-02-17' },
];

export interface NewYearWish {
  id: string;
  text: string;
  author: string;
  likedBy: string[];
  createdAt: number;
}

export interface NewYearFortune {
  id: string;
  levelZh: string;
  levelId: string;
  icon: string;
  tagZh: string;
  tagId: string;
  textZh: string;
  textId: string;
  tipZh: string;
  tipId: string;
  /** Optional festival filter (if present, prioritized during matching festival) */
  festivals?: ActiveFestival[];
}

export interface AngpaoReward {
  id: string;
  icon: string;
  titleZh: string;
  titleId: string;
  blessingZh: string;
  blessingId: string;
  bonusZh: string;
  bonusId: string;
  buffKind: 'coins' | 'fishing_luck' | 'badminton' | 'piglet_luck';
}

export interface PendingAngpao {
  id: string;
  fromName: string;
  sentAt: number;
  reward: AngpaoReward;
}

export interface BeijingDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  dateKey: string; // YYYY-MM-DD
}

export interface BeijingCountdown {
  targetYear: number;
  kind: 'new_year' | 'spring_festival';
  isSimulating: boolean;
  remainMs: number;
  totalSec: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLastTen: boolean;
  isZero: boolean;
  isHolidayWindow: boolean;
  formattedHHMMSS: string;
  formattedDisplay: string;
}

const BEIJING_OFFSET_MS = 8 * 3600_000;
const NY_MODE_KEY = 'villa_150_ny_mode_v1';
const NY_WISHES_KEY = 'villa_150_ny_wishes_v1';

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/** Strict UTC+8 (China Standard Time / Beijing Time) breakdown independent of device timezone */
export function getBeijingDateParts(nowMs: number = Date.now()): BeijingDateParts {
  const shifted = new Date(nowMs + BEIJING_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  return {
    year,
    month,
    day,
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

/** Parse YYYY-MM-DD as Beijing 00:00:00 UTC timestamp in ms */
function beijingMidnightUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0) - BEIJING_OFFSET_MS;
}

/** Auto-detect active festival strictly by Beijing Time (UTC+8) */
export function getAutoFestival(nowMs: number = Date.now()): ActiveFestival {
  const p = getBeijingDateParts(nowMs);
  // 1. New Year: Dec 31 – Jan 3
  if ((p.month === 12 && p.day === 31) || (p.month === 1 && p.day >= 1 && p.day <= 3)) {
    return 'new_year';
  }
  // 2. Lunar New Year's Eve & Spring Festival (Day 1 – Day 15) from config table
  for (const cfg of LUNAR_FESTIVAL_CONFIG) {
    if (p.dateKey === cfg.eveDate) return 'lunar_eve';
    if (p.dateKey >= cfg.springStart && p.dateKey <= cfg.springEnd) return 'spring_festival';
  }
  return 'normal';
}

export function resolveActiveFestival(mode: FestivalMode, nowMs: number = Date.now()): ActiveFestival {
  if (mode === 'auto') return getAutoFestival(nowMs);
  return mode;
}

export function isFestivalDecorActive(festival: ActiveFestival): boolean {
  return festival !== 'normal';
}

export function isLunarFestival(festival: ActiveFestival): boolean {
  return festival === 'lunar_eve' || festival === 'spring_festival';
}

/** Auto-activates every year during Dec 31 – Jan 3 or Lunar Eve / Spring Festival (Beijing Time, UTC+8) */
export function isNewYearAutoDate(nowMs: number = Date.now()): boolean {
  return getAutoFestival(nowMs) !== 'normal';
}

export function isNewYearActive(mode: FestivalMode, nowMs: number = Date.now()): boolean {
  return resolveActiveFestival(mode, nowMs) !== 'normal';
}

/**
 * Compute countdown strictly in Beijing Time (UTC+8).
 * - In `lunar_eve` / `spring_festival`, counts down to Spring Festival midnight (正月初一 00:00 UTC+8).
 * - In `new_year` / default, counts down to Jan 1 00:00 UTC+8.
 * - When `simTargetMs` is set (e.g. 10-second preview test), counts down to `simTargetMs` without mutating real time.
 */
export function getBeijingCountdown(
  nowMs: number = Date.now(),
  simTargetMs: number | null = null,
  festival: ActiveFestival = 'new_year'
): BeijingCountdown {
  const p = getBeijingDateParts(nowMs);
  const isHolidayWindow = getAutoFestival(nowMs) !== 'normal';
  const isLunar = festival === 'lunar_eve' || festival === 'spring_festival';
  const kind: 'new_year' | 'spring_festival' = isLunar ? 'spring_festival' : 'new_year';

  let targetYear: number;
  let remainMs: number;
  const isSimulating = simTargetMs !== null;

  if (simTargetMs !== null) {
    targetYear = Math.max(2027, p.month === 12 ? p.year + 1 : p.year);
    remainMs = Math.max(0, simTargetMs - nowMs);
  } else if (isLunar) {
    // Find the upcoming Spring Festival Day 1 (00:00 UTC+8)
    let nextCfg = LUNAR_FESTIVAL_CONFIG.find((c) => beijingMidnightUtcMs(c.springStart) > nowMs);
    if (!nextCfg) nextCfg = LUNAR_FESTIVAL_CONFIG[LUNAR_FESTIVAL_CONFIG.length - 1];
    targetYear = nextCfg.year;
    remainMs = Math.max(0, beijingMidnightUtcMs(nextCfg.springStart) - nowMs);
  } else {
    targetYear = p.year + 1;
    const nextJan1UtcMs = Date.UTC(targetYear, 0, 1, 0, 0, 0) - BEIJING_OFFSET_MS;
    remainMs = Math.max(0, nextJan1UtcMs - nowMs);
  }

  const totalSec = Math.ceil(remainMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const formattedHHMMSS = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  const formattedDisplay = days > 0 ? `${days}d ${formattedHHMMSS}` : formattedHHMMSS;

  return {
    targetYear,
    kind,
    isSimulating,
    remainMs,
    totalSec,
    days,
    hours,
    minutes,
    seconds,
    isLastTen: totalSec > 0 && totalSec <= 10,
    isZero: remainMs <= 0,
    isHolidayWindow,
    formattedHHMMSS,
    formattedDisplay,
  };
}

export function loadNewYearMode(): FestivalMode {
  try {
    const raw = localStorage.getItem(NY_MODE_KEY);
    if (
      raw === 'auto' ||
      raw === 'normal' ||
      raw === 'new_year' ||
      raw === 'lunar_eve' ||
      raw === 'spring_festival'
    ) {
      return raw;
    }
    // Backward compatibility with previous v1 values
    if (raw === 'on') return 'new_year';
    if (raw === 'off') return 'normal';
  } catch {
    // ignore
  }
  return 'auto';
}

export function saveNewYearMode(mode: FestivalMode): void {
  try {
    localStorage.setItem(NY_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadNewYearWishes(): NewYearWish[] {
  try {
    const raw = localStorage.getItem(NY_WISHES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return sanitizeNewYearWishes(arr);
  } catch {
    return [];
  }
}

export function saveNewYearWishes(wishes: NewYearWish[]): void {
  try {
    localStorage.setItem(NY_WISHES_KEY, JSON.stringify(sanitizeNewYearWishes(wishes)));
  } catch {
    // ignore
  }
}

export function sanitizeNewYearWishes(raw: unknown): NewYearWish[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w) => w && typeof w === 'object' && typeof (w as NewYearWish).id === 'string' && typeof (w as NewYearWish).text === 'string')
    .slice(0, 30)
    .map((w) => {
      const item = w as Partial<NewYearWish>;
      const likedBy = Array.isArray(item.likedBy)
        ? Array.from(new Set(item.likedBy.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).map((n) => n.slice(0, 24)))).slice(0, 12)
        : [];
      return {
        id: String(item.id).slice(0, 48),
        text: String(item.text).trim().slice(0, 80),
        author: typeof item.author === 'string' && item.author.trim() ? item.author.trim().slice(0, 24) : '暖木旅人',
        likedBy,
        createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      };
    })
    .filter((w) => w.text.length > 0);
}

export function mergeNewYearWishes(local: NewYearWish[], incoming: NewYearWish[]): NewYearWish[] {
  const map = new Map<string, NewYearWish>();
  for (const w of sanitizeNewYearWishes(local)) {
    map.set(w.id, { ...w, likedBy: [...w.likedBy] });
  }
  for (const w of sanitizeNewYearWishes(incoming)) {
    const prev = map.get(w.id);
    if (!prev) {
      map.set(w.id, { ...w, likedBy: [...w.likedBy] });
    } else {
      const mergedLikes = Array.from(new Set([...prev.likedBy, ...w.likedBy]));
      map.set(w.id, {
        ...prev,
        likedBy: mergedLikes,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30);
}

export const ANGPAO_REWARDS: AngpaoReward[] = [
  {
    id: 'angpao_coins_888',
    icon: '🪙',
    titleZh: '恭喜发财 · 幸运金币 +888',
    titleId: 'Gong Xi Fa Cai · +888 Koin Hoki',
    blessingZh: '愿你 2027 财源滚滚、万事顺意，每天都有小确幸！',
    blessingId: 'Semoga rezeki mengalir lancar di 2027 & selalu bahagia setiap hari!',
    bonusZh: '获得虚构幸运金币 +888 🪙',
    bonusId: 'Bonus +888 Koin Keberuntungan 🪙',
    buffKind: 'coins',
  },
  {
    id: 'angpao_fishing_luck',
    icon: '🎣',
    titleZh: '年年有余 · 钓鱼好运 Buff',
    titleId: 'Hoki Memancing · Ikan Langka!',
    blessingZh: '金锦鲤已经锁定你的浮漂啦，下一竿好运翻倍！',
    blessingId: 'Koi emas sudah mengincar kailmu—lemparan berikutnya makin hoki!',
    bonusZh: '湖畔钓鱼好运值已提升 ✨',
    bonusId: 'Buff keberuntungan memancing aktif ✨',
    buffKind: 'fishing_luck',
  },
  {
    id: 'angpao_badminton',
    icon: '🏸',
    titleZh: '龙马精神 · 羽毛球手感 Buff',
    titleId: 'Semangat Baru · Buff Bulu Tangkis',
    blessingZh: '新的一年活力满满，网前扣杀与双人配合全都稳稳拿捏！',
    blessingId: 'Penuh energi di tahun baru, smash makin tajam & kompak bersama!',
    bonusZh: '获得「羽球必胜手感」祝福 🏸',
    bonusId: 'Bonus berkah «Tangan Hoki Bulu Tangkis» 🏸',
    buffKind: 'badminton',
  },
  {
    id: 'angpao_coins_666',
    icon: '🧧',
    titleZh: '六六大顺 · 幸运金币 +666',
    titleId: 'Serba Lancar · +666 Koin Hoki',
    blessingZh: '新春大吉，所愿皆所得，暖木小屋永远热闹温馨！',
    blessingId: 'Selamat Imlek! Semoga semua harapan terkabul di vila hangat kita!',
    bonusZh: '获得虚构幸运金币 +666 🪙',
    bonusId: 'Bonus +666 Koin Keberuntungan 🪙',
    buffKind: 'coins',
  },
  {
    id: 'angpao_piglet_luck',
    icon: '🐷',
    titleZh: '福猪送喜 · 寻宝好运 Buff',
    titleId: 'Babi Hoki · Buff Cari Harta',
    blessingZh: '穿新衣的小猪围着你转圈圈，把整年好运都拱到你面前！',
    blessingId: 'Babi kecil berbaju Imlek membawa keberuntungan sepanjang tahun untukmu!',
    bonusZh: '获得「小猪福星护体」祝福 🐷✨',
    bonusId: 'Bonus berkah «Babi Pembawa Hoki» 🐷✨',
    buffKind: 'piglet_luck',
  },
  {
    id: 'angpao_reunion',
    icon: '🥟',
    titleZh: '岁岁平安 · 团圆金币 +168',
    titleId: 'Damai & Sejahtera · +168 Koin',
    blessingZh: '热饺子配甜汤圆，愿新的一年平安喜乐、长长久久！',
    blessingId: 'Pangsit hangat & wedang ronde manis—semoga selalu sehat & rukun!',
    bonusZh: '获得团圆纪念金币 +168 🪙',
    bonusId: 'Bonus +168 Koin Kebersamaan 🪙',
    buffKind: 'coins',
  },
];

export function pickRandomAngpaoReward(): AngpaoReward {
  return ANGPAO_REWARDS[Math.floor(Math.random() * ANGPAO_REWARDS.length)] ?? ANGPAO_REWARDS[0];
}

export const NEW_YEAR_FORTUNES: NewYearFortune[] = [
  // === 新春 / 除夕专属上上签 ===
  {
    id: 'cny_supreme_koi',
    levelZh: '新春上上签',
    levelId: 'Hoki Tertinggi Imlek',
    icon: '🎏',
    tagZh: '年年有余',
    tagId: 'Memancing Imlek',
    textZh: '红灯笼照亮湖面！春节去栈桥甩竿，锦鲤与大鱼连连上钩，年年有余！',
    textId: 'Lampion menerangi danau! Memancing saat Imlek pasti panen koi & ikan besar!',
    tipZh: '宜：吃一口清蒸年年有余再去湖边垂钓',
    tipId: 'Tips: Nikmati ikan kukus dulu lalu memancing di danau',
    festivals: ['lunar_eve', 'spring_festival'],
  },
  {
    id: 'cny_badminton_ace',
    levelZh: '新春上上签',
    levelId: 'Hoki Tertinggi Imlek',
    icon: '🏸',
    tagZh: '新春羽球',
    tagId: 'Bulu Tangkis',
    textZh: '新春鸿运加持！今年打羽毛球步法轻盈、扣杀如虹，双人搭档默契无敌！',
    textId: 'Keberuntungan Imlek menyertai! Langkah ringan, smash tajam & duet tak terkalahkan!',
    tipZh: '宜：领完红包去游戏室来一局新春友谊赛',
    tipId: 'Tips: Setelah buka Angpao, main bulu tangkis bareng di Ruang Game',
    festivals: ['lunar_eve', 'spring_festival'],
  },
  {
    id: 'cny_angpao_rain',
    levelZh: '上上签',
    levelId: 'Sangat Hoki',
    icon: '🧧',
    tagZh: '红包福运',
    tagId: 'Angpao Hoki',
    textZh: '新春财神敲敲门！红包拆到手软，今年生活甜蜜富足、处处遇贵人！',
    textId: 'Dewi keberuntungan mengetuk pintu! Angpao melimpah & hidup penuh berkah tahun ini!',
    tipZh: '宜：给暖木小屋的伙伴发一个趣味像素红包',
    tipId: 'Tips: Kirim Angpao piksel lucu untuk partnermu',
    festivals: ['lunar_eve', 'spring_festival'],
  },
  {
    id: 'cny_reunion_feast',
    levelZh: '大吉',
    levelId: 'Hoki Keluarga',
    icon: '🥟',
    tagZh: '年夜饭运',
    tagId: 'Jamuan Imlek',
    textZh: '饺子招财、丸子团圆、汤圆甜蜜！一楼餐桌的烟火气会护佑你们一整年！',
    textId: 'Pangsit pembawa rezeki, bakso kebersamaan & ronde manis membawa berkah setahun penuh!',
    tipZh: '宜：去 1F 餐桌把年夜饭菜品都尝一口',
    tipId: 'Tips: Cicipi semua hidangan Imlek di meja makan 1F',
    festivals: ['lunar_eve', 'spring_festival'],
  },
  {
    id: 'cny_mandarin_luck',
    levelZh: '上吉',
    levelId: 'Hoki Jeruk',
    icon: '🍊',
    tagZh: '大吉大利',
    tagId: 'Jeruk Mandarin',
    textZh: '砂糖橘甜进心坎里！今年无论工作学习还是旅行计划，统统大吉大利！',
    textId: 'Manisnya jeruk mandarin membawa hoki—semua rencana kerja, belajar & liburan lancar!',
    tipZh: '宜：在客厅茶几吃一颗砂糖橘讨个好彩头',
    tipId: 'Tips: Makan jeruk mandarin di ruang tamu untuk hoki',
    festivals: ['lunar_eve', 'spring_festival'],
  },
  {
    id: 'cny_lion_piglet',
    levelZh: '上上签',
    levelId: 'Hoki Istimewa',
    icon: '🦁',
    tagZh: '醒狮报喜',
    tagId: 'Barongsai Kecil',
    textZh: '戴着新春小马甲的小猪替你摇来福气，今年烦恼退散、惊喜排着队上门！',
    textId: 'Babi kecil berompi Imlek mengusir resah dan membawa kejutan manis sepanjang tahun!',
    tipZh: '宜：去 1F 看看穿着红金小马甲的宠物小猪',
    tipId: 'Tips: Sapa babi kecil yang memakai baju Imlek di 1F',
    festivals: ['lunar_eve', 'spring_festival'],
  },

  // === 通用 / 元旦运势签 ===
  {
    id: 'fish_legend',
    levelZh: '大吉',
    levelId: 'Sangat Hoki',
    icon: '🎣',
    tagZh: '湖畔垂钓',
    tagId: 'Memancing',
    textZh: '今年去湖畔栈桥甩竿，稀有大鱼和金锦鲤都会主动来敲浮漂！',
    textId: 'Tahun ini mancing di dermaga danau, ikan langka & koi emas bakal langsung menyambar!',
    tipZh: '宜：傍晚去湖边钓鱼顺便看烟花',
    tipId: 'Tips: Mancing sore hari sambil lihat kembang api',
  },
  {
    id: 'badminton_smash',
    levelZh: '大吉',
    levelId: 'Sangat Hoki',
    icon: '🏸',
    tagZh: '羽毛球',
    tagId: 'Bulu Tangkis',
    textZh: '新的一年手感火热，反手救球稳如泰山，网前扣杀连拿赛点！',
    textId: 'Refleks makin tajam tahun ini, smash di depan net mulus dan menang beruntun!',
    tipZh: '宜：拉上伙伴去游戏室来一局热身',
    tipId: 'Tips: Ajak partner tanding santai di Ruang Game',
  },
  {
    id: 'sate_golden',
    levelZh: '上吉',
    levelId: 'Hoki Manis',
    icon: '🍢',
    tagZh: '美食运',
    tagId: 'Kuliner',
    textZh: '庭院烤沙爹串串金黄不糊，每一口都是香浓花生酱与好心情！',
    textId: 'Sate bakaranmu selalu matang keemasan sempurna, bumbu kacangnya bikin bahagia!',
    tipZh: '宜：去庭院烤沙爹配一杯热饮',
    tipId: 'Tips: Bakar sate di taman ditemani minuman hangat',
  },
  {
    id: 'pillow_champ',
    levelZh: '大吉',
    levelId: 'Sangat Hoki',
    icon: '🥊',
    tagZh: '派对运',
    tagId: 'Pesta',
    textZh: '枕头大乱斗极限弹反频频触发，软绵绵羽毛漫天飞舞还能稳赢！',
    textId: 'Tangkisan sempurna di Perang Bantal selalu keluar, bulu beterbangan dan tetap juara!',
    tipZh: '宜：和伙伴在客厅沙发旁来一局枕头大战',
    tipId: 'Tips: Main Perang Bantal bareng di ruang tamu',
  },
  {
    id: 'cozy_wealth',
    levelZh: '大吉',
    levelId: 'Sangat Hoki',
    icon: '🧧',
    tagZh: '生活运',
    tagId: 'Rezeki',
    textZh: '2027 钱包鼓鼓、烦恼清空，想吃的甜点和想去的旅行都能轻松安排！',
    textId: 'Dompet makin tebal di 2027, pikiran tenang, liburan & dessert impian terwujud semua!',
    tipZh: '宜：给自己泡一杯拿铁配草莓蛋糕',
    tipId: 'Tips: Seduh latte hangat & nikmati kue stroberi',
  },
  {
    id: 'cat_blessing',
    levelZh: '中吉',
    levelId: 'Hoki Hangat',
    icon: '🐱',
    tagZh: '治愈运',
    tagId: 'Hangat',
    textZh: '窗边小橘猫决定把一整年的软呼呼呼噜声和好运都分给你一半！',
    textId: 'Kucing oranye di jendela membagikan dengkuran hangat dan keberuntungan setahun penuh!',
    tipZh: '宜：去 1F 窗边摸一摸小橘猫',
    tipId: 'Tips: Elus kucing oranye di dekat jendela 1F',
  },
  {
    id: 'piglet_truffle',
    levelZh: '上吉',
    levelId: 'Hoki Unik',
    icon: '🐷',
    tagZh: '寻宝运',
    tagId: 'Harta Karun',
    textZh: '小猪出门嗅嗅就能拱出稀世黑松露，今年生活里处处藏着小惊喜！',
    textId: 'Babi kecil mudah menemukan truffle langka—kejutan kecil manis menanti sepanjang tahun!',
    tipZh: '宜：给小猪换个新配饰带它散步',
    tipId: 'Tips: Pakaikan aksesori baru untuk babi kecil',
  },
  {
    id: 'scooter_wind',
    levelZh: '中吉',
    levelId: 'Hoki Lancar',
    icon: '🛵',
    tagZh: '出行运',
    tagId: 'Perjalanan',
    textZh: '椰林海滨大道一路绿灯顺风，氮气满格，所有计划都能丝滑推进！',
    textId: 'Jalan Pantai selalu lancar tanpa hambatan, nitro penuh dan semua rencana mulus!',
    tipZh: '宜：去海滨大道兜兜风换个新涂装',
    tipId: 'Tips: Jalan-jalan di Jalan Pantai dengan skuter baru',
  },
  {
    id: 'sleep_sweet',
    levelZh: '中吉',
    levelId: 'Hoki Tenang',
    icon: '🌙',
    tagZh: '健康运',
    tagId: 'Kesehatan',
    textZh: '夜夜好眠不做噩梦，一觉醒来元气满满，皮肤和心情都亮晶晶！',
    textId: 'Tidur nyenyak setiap malam, bangun pagi segar bugar dengan hati yang selalu ceria!',
    tipZh: '宜：去 2F 盖好软被子或 4F 泡个桧木热水澡',
    tipId: 'Tips: Berendam air hangat di 4F atau istirahat di 2F',
  },
  {
    id: 'duo_sync',
    levelZh: '大吉',
    levelId: 'Sangat Hoki',
    icon: '💞',
    tagZh: '默契运',
    tagId: 'Kekompakan',
    textZh: '双人默契值直接拉满，不用开口就知道对方想喝什么、想玩什么！',
    textId: 'Kekompakan kalian 100%, tanpa bicara pun sudah tahu keinginan satu sama lain!',
    tipZh: '宜：和队友点一下「干杯」拍张拍立得',
    tipId: 'Tips: Klik Bersulang bersama & foto Polaroid',
  },
  {
    id: 'gym_energy',
    levelZh: '小吉',
    levelId: 'Hoki Bugar',
    icon: '💪',
    tagZh: '活力运',
    tagId: 'Energi',
    textZh: '今年体能蹭蹭涨，吃两块蛋糕也完全不长胖，轻盈又有活力！',
    textId: 'Stamina naik terus tahun ini, makan dua potong kue pun tetap bugar dan ringan!',
    tipZh: '宜：去 4F 健身房拉伸两分钟',
    tipId: 'Tips: Peregangan santai di gym 4F',
  },
  {
    id: 'star_wish',
    levelZh: '上吉',
    levelId: 'Hoki Bintang',
    icon: '🌠',
    tagZh: '心愿运',
    tagId: 'Harapan',
    textZh: '放进许愿瓶的小愿望正在悄悄排队实现，耐心等好消息敲门吧！',
    textId: 'Harapan di botol kaca diam-diam sedang terwujud, nantikan kabar baik segera datang!',
    tipZh: '宜：在客厅许愿瓶写下一句 2027 愿望',
    tipId: 'Tips: Tulis satu harapan 2027 di Botol Harapan',
  },
];

export function drawRandomFortune(excludeId?: string, festival: ActiveFestival = 'new_year'): NewYearFortune {
  const isLunar = isLunarFestival(festival);
  const preferred = isLunar
    ? NEW_YEAR_FORTUNES.filter((f) => f.festivals?.includes(festival) || !f.festivals)
    : NEW_YEAR_FORTUNES.filter((f) => !f.festivals);
  // In lunar festivals, give Spring Festival exclusive fortunes higher weight (70% chance)
  const lunarOnly = isLunar ? NEW_YEAR_FORTUNES.filter((f) => f.festivals?.includes(festival) && f.id !== excludeId) : [];
  if (isLunar && lunarOnly.length > 0 && Math.random() < 0.72) {
    return lunarOnly[Math.floor(Math.random() * lunarOnly.length)] ?? lunarOnly[0];
  }
  const pool = excludeId ? preferred.filter((f) => f.id !== excludeId) : preferred;
  return pool[Math.floor(Math.random() * pool.length)] ?? NEW_YEAR_FORTUNES[0];
}
