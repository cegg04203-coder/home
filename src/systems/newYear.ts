export type NewYearMode = 'auto' | 'on' | 'off';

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
}

export interface BeijingDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
}

export interface BeijingCountdown {
  targetYear: number;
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

/** Strict UTC+8 (China Standard Time / Beijing Time) breakdown independent of device timezone */
export function getBeijingDateParts(nowMs: number = Date.now()): BeijingDateParts {
  const shifted = new Date(nowMs + BEIJING_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

/** Auto-activates every year during Dec 31 – Jan 3 (Beijing Time, UTC+8) */
export function isNewYearAutoDate(nowMs: number = Date.now()): boolean {
  const p = getBeijingDateParts(nowMs);
  return (p.month === 12 && p.day === 31) || (p.month === 1 && p.day >= 1 && p.day <= 3);
}

export function isNewYearActive(mode: NewYearMode, nowMs: number = Date.now()): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return isNewYearAutoDate(nowMs);
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Compute countdown strictly in Beijing Time (UTC+8).
 * When `simTargetMs` is set (e.g. 10-second preview test), counts down to `simTargetMs`
 * without mutating real system time.
 */
export function getBeijingCountdown(
  nowMs: number = Date.now(),
  simTargetMs: number | null = null
): BeijingCountdown {
  const p = getBeijingDateParts(nowMs);
  const isHolidayWindow = isNewYearAutoDate(nowMs);

  let targetYear: number;
  let remainMs: number;
  const isSimulating = simTargetMs !== null;

  if (simTargetMs !== null) {
    targetYear = Math.max(2027, p.month === 12 ? p.year + 1 : p.year);
    remainMs = Math.max(0, simTargetMs - nowMs);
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

export function loadNewYearMode(): NewYearMode {
  try {
    const raw = localStorage.getItem(NY_MODE_KEY);
    if (raw === 'on' || raw === 'off' || raw === 'auto') return raw;
  } catch {
    // ignore
  }
  return 'auto';
}

export function saveNewYearMode(mode: NewYearMode): void {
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

export const NEW_YEAR_FORTUNES: NewYearFortune[] = [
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

export function drawRandomFortune(excludeId?: string): NewYearFortune {
  const pool = excludeId ? NEW_YEAR_FORTUNES.filter((f) => f.id !== excludeId) : NEW_YEAR_FORTUNES;
  return pool[Math.floor(Math.random() * pool.length)] ?? NEW_YEAR_FORTUNES[0];
}
