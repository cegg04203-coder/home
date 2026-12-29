export interface WyrQuestion {
  id: string;
  categoryZh: string;
  categoryId: string;
  promptZh: string;
  promptId: string;
  aZh: string;
  aId: string;
  aIcon: string;
  bZh: string;
  bId: string;
  bIcon: string;
}

export const WYR_QUESTIONS: WyrQuestion[] = [
  {
    id: 'wyr_01',
    categoryZh: '旅行',
    categoryId: 'Wisata',
    promptZh: '下一次长假，你更想怎么度过？',
    promptId: 'Liburan panjang berikutnya, lebih pilih mana?',
    aZh: '去巴厘岛晒太阳',
    aId: 'Berjemur di pantai Bali',
    aIcon: '🏝️',
    bZh: '去东北看大雪',
    bId: 'Lihat salju tebal di utara',
    bIcon: '❄️',
  },
  {
    id: 'wyr_02',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '如果一辈子只能选一样主食？',
    promptId: 'Kalau seumur hidup cuma boleh pilih satu?',
    aZh: '一辈子只吃炒饭',
    aId: 'Makan nasi goreng selamanya',
    aIcon: '🍛',
    bZh: '一辈子只吃火锅',
    bId: 'Makan hotpot selamanya',
    bIcon: '🍲',
  },
  {
    id: 'wyr_03',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '醒来突然拥有一种超能力，你选？',
    promptId: 'Kalau tiba-tiba punya kekuatan super, pilih mana?',
    aZh: '随时隐身能力',
    aId: 'Bisa menghilang kapan saja',
    aIcon: '🫥',
    bZh: '能听见读心术',
    bId: 'Bisa membaca pikiran',
    bIcon: '🧠',
  },
  {
    id: 'wyr_04',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '深夜十一点突然饿了，点哪份夜宵？',
    promptId: 'Lapar jam 11 malam, pesan cemilan yang mana?',
    aZh: '炭烤沙爹配花生酱',
    aId: 'Sate bakar bumbu kacang',
    aIcon: '🍢',
    bZh: '热腾腾鲜虾馄饨面',
    bId: 'Mie pangsit kuah hangat',
    bIcon: '🍜',
  },
  {
    id: 'wyr_05',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '周末午后的理想打开方式是？',
    promptId: 'Cara ideal menghabiskan sore akhir pekan?',
    aZh: '窝在沙发追剧吃零食',
    aId: 'Rebahan di sofa nonton film',
    aIcon: '🛋️',
    bZh: '去街头巷尾探店散步',
    bId: 'Jalan-jalan cari kafe baru',
    bIcon: '🚶',
  },
  {
    id: 'wyr_06',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '如果小屋里再添一位毛茸茸成员？',
    promptId: 'Kalau menambah satu peliharaan baru di vila?',
    aZh: '粘人爱撒娇的小狗',
    aId: 'Anak anjing yang manja',
    aIcon: '🐶',
    bZh: '高冷但软乎乎的小猫',
    bId: 'Kucing lucu yang kalem',
    bIcon: '🐱',
  },
  {
    id: 'wyr_07',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '冰饮续命时间，你会拿哪一杯？',
    promptId: 'Waktunya minuman dingin, pilih gelas mana?',
    aZh: '冰美式 / 焦糖拿铁',
    aId: 'Es kopi susu gula aren',
    aIcon: '🧋',
    bZh: '清爽现榨芒果冰沙',
    bId: 'Jus mangga segar dingin',
    bIcon: '🥭',
  },
  {
    id: 'wyr_08',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '时空机只能按一次按钮，你去哪边？',
    promptId: 'Mesin waktu cuma bisa dipakai sekali, ke mana?',
    aZh: '回到十年前的夏天',
    aId: 'Kembali ke 10 tahun lalu',
    aIcon: '⏪',
    bZh: '穿越去一百年后的未来',
    bId: 'Pergi ke 100 tahun ke depan',
    bIcon: '🚀',
  },
  {
    id: 'wyr_09',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '你更偏爱哪一种天气氛围？',
    promptId: 'Suasana cuaca mana yang paling bikin nyaman?',
    aZh: '晴空微风的暖阳天',
    aId: 'Cerah berangin hangat',
    aIcon: '☀️',
    bZh: '听雨喝茶的淅沥雨夜',
    bId: 'Malam hujan rintik sambil ngeteh',
    bIcon: '🌧️',
  },
  {
    id: 'wyr_10',
    categoryZh: '旅行',
    categoryId: 'Wisata',
    promptZh: '退休后想把理想小屋建在哪里？',
    promptId: 'Rumah impian masa depan mau dibangun di mana?',
    aZh: '推窗见海的悬崖海景房',
    aId: 'Vila pinggir tebing menghadap laut',
    aIcon: '🌊',
    bZh: '鸟语花香的森林木屋',
    bId: 'Rumah kayu di tengah hutan sejuk',
    bIcon: '🌲',
  },
  {
    id: 'wyr_11',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '面对「水果之王」榴莲，你的态度是？',
    promptId: 'Bagaimana sikapmu soal buah durian?',
    aZh: '超级爱！越香越过瘾',
    aId: 'Suka banget! Makin wangi makin mantap',
    aIcon: '🍈',
    bZh: '敬谢不敏，我选草莓芒果',
    bId: 'Skip deh, pilih stroberi aja',
    bIcon: '🍓',
  },
  {
    id: 'wyr_12',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '生物钟灵魂拷问：你是哪一派？',
    promptId: 'Jam tidurmu termasuk tim yang mana?',
    aZh: '早睡早起看日出派',
    aId: 'Tim bangun pagi lihat matahari',
    aIcon: '🌅',
    bZh: '越夜越精神的猫头鹰派',
    bId: 'Tim begadang burung hantu',
    bIcon: '🦉',
  },
  {
    id: 'wyr_13',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '吃重口味料理时，你更倾向哪种？',
    promptId: 'Saat makan hidangan berbumbu kuat, pilih mana?',
    aZh: '无辣不欢 · 越辣越爽',
    aId: 'Wajib pedas sambal mantap',
    aIcon: '🌶️',
    bZh: '温柔鲜甜 · 微微微辣',
    bId: 'Gurih manis · tidak pedas',
    bIcon: '🍯',
  },
  {
    id: 'wyr_14',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '如果可以瞬间精通一项隐藏技能？',
    promptId: 'Kalau bisa langsung jago satu keahlian instan?',
    aZh: '通晓全世界所有语言',
    aId: 'Bisa semua bahasa di dunia',
    aIcon: '🗣️',
    bZh: '精通所有乐器随时弹唱',
    bId: 'Mahir semua alat musik',
    bIcon: '🎸',
  },
  {
    id: 'wyr_15',
    categoryZh: '旅行',
    categoryId: 'Wisata',
    promptZh: '出门旅行做攻略，你通常是？',
    promptId: 'Gaya liburanmu biasanya seperti apa?',
    aZh: '事无巨细的 P 人随性逛',
    aId: 'Santai spontan ikut kata hati',
    aIcon: '🎒',
    bZh: '精确到分钟的 J 人行程表',
    bId: 'Terencana rapi pakai itinerary',
    bIcon: '🗺️',
  },
  {
    id: 'wyr_16',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '如果一整天只能二选一消遣？',
    promptId: 'Seharian penuh cuma boleh pilih satu hiburan?',
    aZh: '通宵双人联机打游戏',
    aId: 'Main game mabar seharian',
    aIcon: '🎮',
    bZh: '听音乐看一整天好电影',
    bId: 'Maraton film & dengar musik',
    bIcon: '🎬',
  },
  {
    id: 'wyr_17',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '早餐桌上出现这两份，你先动哪份？',
    promptId: 'Di meja sarapan ada dua menu ini, makan mana dulu?',
    aZh: '热豆浆配酥脆油条小笼包',
    aId: 'Bubur ayam hangat & kerupuk',
    aIcon: '🥟',
    bZh: '牛角包煎蛋配热拿铁',
    bId: 'Croissant telur & kopi hangat',
    bIcon: '🥐',
  },
  {
    id: 'wyr_18',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '天降惊喜二选一，你马上签收哪份？',
    promptId: 'Hadiah kejutan jatuh dari langit, ambil mana?',
    aZh: '免费环游世界终身机票',
    aId: 'Tiket pesawat gratis keliling dunia',
    aIcon: '✈️',
    bZh: '永不长胖的绝对吃货体质',
    bId: 'Makan sepuasnya tanpa naik berat badan',
    bIcon: '🍰',
  },
  {
    id: 'wyr_19',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '收到礼物时，哪种更让你心动？',
    promptId: 'Saat menerima hadiah, mana yang lebih bikin senang?',
    aZh: '提前商量好的实用心愿单',
    aId: 'Barang impian yang fungsional',
    aIcon: '🎁',
    bZh: '完全保密的手写信与小惊喜',
    bId: 'Kejutan rahasia & surat tulisan tangan',
    bIcon: '💌',
  },
  {
    id: 'wyr_20',
    categoryZh: '旅行',
    categoryId: 'Wisata',
    promptZh: '傍晚的约会散步路线，走哪一条？',
    promptId: 'Jalan sore bareng, pilih rute yang mana?',
    aZh: '烟火气满满的夜市小吃街',
    aId: 'Pasar malam ramai penuh jajanan',
    aIcon: '🏮',
    bZh: '安静吹风的湖畔星空栈道',
    bId: 'Dermaga danau tenang lihat bintang',
    bIcon: '🌌',
  },
  {
    id: 'wyr_21',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '如果你能和自然界一种声音对话？',
    promptId: 'Kalau bisa ngobrol dengan salah satu di alam?',
    aZh: '听懂所有小动物的心里话',
    aId: 'Mengerti ucapan semua hewan',
    aIcon: '🐾',
    bZh: '听见古老大树的百年回忆',
    bId: 'Mendengar cerita pohon-pohon tua',
    bIcon: '🌳',
  },
  {
    id: 'wyr_22',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '甜品胃启动！今天下午茶切哪一块？',
    promptId: 'Waktunya dessert sore! Pilih kue yang mana?',
    aZh: '浓郁丝滑的黑巧提拉米苏',
    aId: 'Tiramisu cokelat lembut',
    aIcon: '🍫',
    bZh: '酸甜清新的草莓奶油蛋糕',
    bId: 'Kue krim stroberi segar',
    bIcon: '🍰',
  },
  {
    id: 'wyr_23',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '在别墅 4F 运动放松，你先去哪边？',
    promptId: 'Di lantai 4 vila, mau ke area mana dulu?',
    aZh: '去健身房撸铁挥汗',
    aId: 'Olahraga di gym sampai berkeringat',
    aIcon: '🏋️',
    bZh: '直接跳进悬挑泳池漂浮',
    bId: 'Langsung berenang santai di kolam',
    bIcon: '🏊',
  },
  {
    id: 'wyr_24',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '只能保留一项现代科技一周，留哪个？',
    promptId: 'Cuma boleh simpan satu teknologi selama seminggu?',
    aZh: '空调（冬暖夏凉）',
    aId: 'AC biar selalu sejuk nyaman',
    aIcon: '❄️',
    bZh: '高速 Wi-Fi 不断网',
    bId: 'Wi-Fi kencang tanpa putus',
    bIcon: '📶',
  },
  {
    id: 'wyr_25',
    categoryZh: '旅行',
    categoryId: 'Wisata',
    promptZh: '露营过夜时，你更偏爱哪种体验？',
    promptId: 'Kalau berkemah semalam, pilih pengalaman mana?',
    aZh: '野趣满满的帐篷篝火烤红薯',
    aId: 'Tenda & api unggun di alam bebas',
    aIcon: '⛺',
    bZh: '带独立卫浴的星空玻璃房',
    bId: 'Glamping kaca mewah lihat bintang',
    bIcon: '✨',
  },
  {
    id: 'wyr_26',
    categoryZh: '日常',
    categoryId: 'Harian',
    promptZh: '拍照留念时，你更喜欢哪种风格？',
    promptId: 'Saat foto kenangan, lebih suka gaya mana?',
    aZh: '复古暖调的拍立得胶片感',
    aId: 'Foto polaroid hangat bergaya retro',
    aIcon: '📷',
    bZh: '随手抓拍的自然大笑瞬间',
    bId: 'Foto candid tertawa alami',
    bIcon: '😄',
  },
  {
    id: 'wyr_27',
    categoryZh: '美食',
    categoryId: 'Kuliner',
    promptZh: '周末亲自下厨，你想联手做哪一桌？',
    promptId: 'Masak bareng akhir pekan, bikin menu apa?',
    aZh: '印尼仁当牛肉 + 椰浆饭',
    aId: 'Rendang sapi + nasi uduk harum',
    aIcon: '🍛',
    bZh: '手工现包韭菜猪肉大饺子',
    bId: 'Pangsit / jiaozi buatan tangan',
    bIcon: '🥟',
  },
  {
    id: 'wyr_28',
    categoryZh: '脑洞',
    categoryId: 'Imajinasi',
    promptZh: '拥有一扇任意门，每天只能往返一次，通向？',
    promptId: 'Punya Pintu Ke Mana Saja sekali sehari, mau ke?',
    aZh: '直达伙伴家楼下随时见面',
    aId: 'Langsung ke depan rumah partner',
    aIcon: '🚪',
    bZh: '直达世界任意美食街吃一顿',
    bId: 'Langsung ke surga kuliner dunia',
    bIcon: '🍜',
  },
];

export type WyrStyleId = 'random' | 'imagination' | 'food' | 'lifestyle' | 'travel';

export interface WyrStyleMeta {
  id: WyrStyleId;
  icon: string;
  labelZh: string;
  labelId: string;
  hint: string;
  localCategoryZh?: string;
}

export const WYR_STYLES: readonly WyrStyleMeta[] = [
  {
    id: 'random',
    icon: '🎲',
    labelZh: '随机综合',
    labelId: 'Acak',
    hint: '融合脑洞、美食、生活与旅行的多元趣味题',
  },
  {
    id: 'imagination',
    icon: '🧠',
    labelZh: '日常脑洞',
    labelId: 'Imajinasi',
    hint: '超能力、奇思妙想、反差假设等轻松脑洞题',
    localCategoryZh: '脑洞',
  },
  {
    id: 'food',
    icon: '🍜',
    labelZh: '美食偏好',
    labelId: 'Kuliner',
    hint: '夜宵、甜品、饮品、火锅烧烤与中印美食选择',
    localCategoryZh: '美食',
  },
  {
    id: 'lifestyle',
    icon: '🏡',
    labelZh: '生活习惯',
    labelId: 'Harian',
    hint: '作息、周末宅家、养宠、约会仪式感与小习惯',
    localCategoryZh: '日常',
  },
  {
    id: 'travel',
    icon: '✈️',
    labelZh: '旅游冒险',
    labelId: 'Wisata',
    hint: '海岛、雪山、露营、夜市与说走就走的旅行偏好',
    localCategoryZh: '旅行',
  },
];

export function pickWyrQuestionIds(count = 5): string[] {
  const pool = [...WYR_QUESTIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length)).map((q) => q.id);
}

export function pickLocalWyrQuestions(
  count = 5,
  styleId: WyrStyleId = 'random',
  excludePrompts?: Set<string>
): WyrQuestion[] {
  const shuffle = <T>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const styleMeta = WYR_STYLES.find((s) => s.id === styleId);
  const notSeen = (q: WyrQuestion) => !excludePrompts || !excludePrompts.has(q.promptZh);

  const preferred = styleMeta?.localCategoryZh
    ? shuffle(WYR_QUESTIONS.filter((q) => q.categoryZh === styleMeta.localCategoryZh && notSeen(q)))
    : [];
  const restFresh = shuffle(
    WYR_QUESTIONS.filter((q) => !preferred.includes(q) && notSeen(q))
  );
  const fallbackPool = shuffle(
    WYR_QUESTIONS.filter((q) => !preferred.includes(q) && !restFresh.includes(q))
  );
  return [...preferred, ...restFresh, ...fallbackPool].slice(0, Math.min(count, WYR_QUESTIONS.length));
}

export function getWyrQuestionById(id: string): WyrQuestion {
  return WYR_QUESTIONS.find((q) => q.id === id) ?? WYR_QUESTIONS[0];
}

export interface WyrHistoryEntry {
  promptZh: string;
  aZh?: string;
  bZh?: string;
}

const WYR_HISTORY_STORAGE_KEY = 'villia_wyr_recent_history_v1';
const WYR_HISTORY_MAX = 60;

export function getBuiltInWyrEntries(): WyrHistoryEntry[] {
  return WYR_QUESTIONS.map((q) => ({
    promptZh: q.promptZh,
    aZh: q.aZh,
    bZh: q.bZh,
  }));
}

export function loadWyrRecentHistory(): WyrHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(WYR_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: WyrHistoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<WyrHistoryEntry>;
      const promptZh = typeof obj.promptZh === 'string' ? obj.promptZh.trim() : '';
      if (!promptZh) continue;
      out.push({
        promptZh,
        aZh: typeof obj.aZh === 'string' ? obj.aZh.trim() : undefined,
        bZh: typeof obj.bZh === 'string' ? obj.bZh.trim() : undefined,
      });
    }
    return out.slice(-WYR_HISTORY_MAX);
  } catch {
    return [];
  }
}

export function saveWyrRecentHistory(entries: WyrHistoryEntry[]): void {
  try {
    const deduped: WyrHistoryEntry[] = [];
    const seen = new Set<string>();
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      const key = e.promptZh.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.unshift({
        promptZh: e.promptZh.trim(),
        aZh: e.aZh?.trim() || undefined,
        bZh: e.bZh?.trim() || undefined,
      });
      if (deduped.length >= WYR_HISTORY_MAX) break;
    }
    window.localStorage.setItem(WYR_HISTORY_STORAGE_KEY, JSON.stringify(deduped));
  } catch {
    // ignore storage errors
  }
}

function normalizeWyrText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .replace(/(如果|你更|你会|哪一个|二选一|只能|的话|还是|更想|更喜欢|选哪个|怎么选|你会选|更倾向|哪种)/g, '');
}

function getBigrams(str: string): Set<string> {
  const out = new Set<string>();
  if (str.length < 2) {
    if (str.length === 1) out.add(str);
    return out;
  }
  for (let i = 0; i < str.length - 1; i++) {
    out.add(str.slice(i, i + 2));
  }
  return out;
}

function bigramDice(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ba = getBigrams(a);
  const bb = getBigrams(b);
  if (ba.size === 0 || bb.size === 0) return 0;
  let inter = 0;
  for (const g of ba) {
    if (bb.has(g)) inter++;
  }
  return (2 * inter) / (ba.size + bb.size);
}

function isTextCollision(a: string, b: string, diceThreshold: number): boolean {
  const na = normalizeWyrText(a);
  const nb = normalizeWyrText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na))) {
    return true;
  }
  return bigramDice(na, nb) >= diceThreshold;
}

/**
 * Local deduplication check combining exact match, normalized containment,
 * and bigram Dice similarity across both prompts and option pairs.
 */
export function isWyrDuplicateOrSimilar(
  candidate: WyrHistoryEntry,
  excluded: WyrHistoryEntry[]
): boolean {
  const candPromptRaw = candidate.promptZh.trim().toLowerCase();
  const candA = candidate.aZh ?? '';
  const candB = candidate.bZh ?? '';
  const candOptsCombined = `${candA}${candB}`;

  for (const ex of excluded) {
    const exPromptRaw = ex.promptZh.trim().toLowerCase();
    if (candPromptRaw && exPromptRaw && candPromptRaw === exPromptRaw) return true;
    if (isTextCollision(candidate.promptZh, ex.promptZh, 0.48)) return true;

    const exA = ex.aZh ?? '';
    const exB = ex.bZh ?? '';
    if (candA && candB && exA && exB) {
      if (isTextCollision(candOptsCombined, `${exA}${exB}`, 0.42)) return true;
      const sameOrder =
        isTextCollision(candA, exA, 0.54) && isTextCollision(candB, exB, 0.54);
      const swapOrder =
        isTextCollision(candA, exB, 0.54) && isTextCollision(candB, exA, 0.54);
      if (sameOrder || swapOrder) return true;
    }
  }
  return false;
}
