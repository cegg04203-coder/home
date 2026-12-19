export interface BilingualWordCard {
  zh: string;
  id: string;
  tabooZh: string[];
  tabooId: string[];
}

export type WordPairCategory =
  | 'food'
  | 'fruit'
  | 'animal'
  | 'furniture'
  | 'music'
  | 'weather'
  | 'outdoor'
  | 'daily_id';

export interface BilingualWordPair {
  id: string;
  category: WordPairCategory;
  a: BilingualWordCard;
  b: BilingualWordCard;
}

export const WORD_CATEGORY_LABELS: Record<WordPairCategory, { zh: string; id: string; icon: string }> = {
  food: { zh: '美食', id: 'Makanan', icon: '🍽️' },
  fruit: { zh: '水果', id: 'Buah', icon: '🍉' },
  animal: { zh: '动物', id: 'Hewan', icon: '🐾' },
  furniture: { zh: '家居', id: 'Perabot', icon: '🛋️' },
  music: { zh: '乐器', id: 'Musik', icon: '🎵' },
  weather: { zh: '天气', id: 'Cuaca', icon: '🌦️' },
  outdoor: { zh: '户外风景', id: 'Alam', icon: '🌿' },
  daily_id: { zh: '印尼日常', id: 'Keseharian', icon: '🏝️' },
};

/**
 * 42 curated Chinese-Indonesian similar word pairs for "Who's the Word · Taboo Edition" (双人谁是词王 · 禁语对抗版).
 * Each card includes 2-3 Chinese + Indonesian taboo words to make minimal clues hilarious and strategic.
 */
export const BILINGUAL_WORD_PAIRS: BilingualWordPair[] = [
  // === 美食 (food) ===
  {
    id: 'food_nasi_mie',
    category: 'food',
    a: { zh: '炒饭', id: 'Nasi Goreng', tabooZh: ['米饭', '鸡蛋', '锅'], tabooId: ['Nasi', 'Telur', 'Wajan'] },
    b: { zh: '炒面', id: 'Mie Goreng', tabooZh: ['面条', '鸡蛋', '酱油'], tabooId: ['Mie', 'Telur', 'Kecap'] },
  },
  {
    id: 'food_kopi_teh',
    category: 'food',
    a: { zh: '咖啡', id: 'Kopi', tabooZh: ['苦', '提神', '咖啡豆'], tabooId: ['Pahit', 'Kafein', 'Hitam'] },
    b: { zh: '茶', id: 'Teh', tabooZh: ['茶叶', '泡', '绿茶'], tabooId: ['Daun', 'Seduh', 'Manis'] },
  },
  {
    id: 'food_bakso_soto',
    category: 'food',
    a: { zh: '肉丸汤', id: 'Bakso', tabooZh: ['丸子', '牛肉', '汤'], tabooId: ['Bola', 'Daging', 'Kuah'] },
    b: { zh: '索多汤', id: 'Soto', tabooZh: ['鸡肉', '黄姜', '汤'], tabooId: ['Ayam', 'Kunyit', 'Kuah'] },
  },
  {
    id: 'food_sate_rendang',
    category: 'food',
    a: { zh: '沙爹烤串', id: 'Sate', tabooZh: ['竹签', '花生酱', '烤'], tabooId: ['Tusuk', 'Bakar', 'Kacang'] },
    b: { zh: '仁当炖肉', id: 'Rendang', tabooZh: ['牛肉', '椰浆', '炖'], tabooId: ['Sapi', 'Santan', 'Pedas'] },
  },
  {
    id: 'food_roti_kue',
    category: 'food',
    a: { zh: '面包', id: 'Roti', tabooZh: ['吐司', '面粉', '早餐'], tabooId: ['Tawar', 'Tepung', 'Panggang'] },
    b: { zh: '蛋糕', id: 'Kue', tabooZh: ['奶油', '生日', '甜'], tabooId: ['Krim', 'Ulang tahun', 'Manis'] },
  },
  {
    id: 'food_pizza_burger',
    category: 'food',
    a: { zh: '披萨', id: 'Pizza', tabooZh: ['芝士', '三角形', '烤炉'], tabooId: ['Keju', 'Bulat', 'Panggang'] },
    b: { zh: '汉堡', id: 'Burger', tabooZh: ['肉饼', '生菜', '夹'], tabooId: ['Patty', 'Roti', 'Daging'] },
  },
  {
    id: 'food_susu_cokelat',
    category: 'food',
    a: { zh: '牛奶', id: 'Susu', tabooZh: ['白色', '奶牛', '补钙'], tabooId: ['Putih', 'Sapi', 'Minum'] },
    b: { zh: '热可可', id: 'Cokelat Panas', tabooZh: ['巧克力', '甜', '棉花糖'], tabooId: ['Cokelat', 'Manis', 'Hangat'] },
  },

  // === 水果 (fruit) ===
  {
    id: 'fruit_durian_mangga',
    category: 'fruit',
    a: { zh: '榴莲', id: 'Durian', tabooZh: ['刺', '臭', '果王'], tabooId: ['Duri', 'Bau', 'Raja'] },
    b: { zh: '芒果', id: 'Mangga', tabooZh: ['黄色', '甜', '大核'], tabooId: ['Kuning', 'Manis', 'Biji'] },
  },
  {
    id: 'fruit_pisang_nanas',
    category: 'fruit',
    a: { zh: '香蕉', id: 'Pisang', tabooZh: ['猴子', '剥皮', '弯'], tabooId: ['Monyet', 'Kuning', 'Kupas'] },
    b: { zh: '菠萝', id: 'Nanas', tabooZh: ['酸', '刺', '叶子'], tabooId: ['Asam', 'Duri', 'Daun'] },
  },
  {
    id: 'fruit_semangka_melon',
    category: 'fruit',
    a: { zh: '西瓜', id: 'Semangka', tabooZh: ['红色', '籽', '解暑'], tabooId: ['Merah', 'Biji', 'Air'] },
    b: { zh: '哈密瓜', id: 'Melon', tabooZh: ['网纹', '甜', '绿色'], tabooId: ['Hijau', 'Manis', 'Bulat'] },
  },
  {
    id: 'fruit_apel_jeruk',
    category: 'fruit',
    a: { zh: '苹果', id: 'Apel', tabooZh: ['红色', '脆', '白雪公主'], tabooId: ['Merah', 'Renyah', 'Manis'] },
    b: { zh: '橙子', id: 'Jeruk', tabooZh: ['橘色', '酸', '维生素C'], tabooId: ['Asam', 'Peras', 'Kulit'] },
  },
  {
    id: 'fruit_stroberi_anggur',
    category: 'fruit',
    a: { zh: '草莓', id: 'Stroberi', tabooZh: ['红色', '小籽', '酸甜'], tabooId: ['Merah', 'Kecil', 'Asam'] },
    b: { zh: '葡萄', id: 'Anggur', tabooZh: ['紫色', '一串', '红酒'], tabooId: ['Ungu', 'Bulat', 'Manis'] },
  },
  {
    id: 'fruit_kelapa_alpukat',
    category: 'fruit',
    a: { zh: '椰子', id: 'Kelapa', tabooZh: ['椰汁', '硬壳', '海边'], tabooId: ['Air', 'Pantai', 'Putih'] },
    b: { zh: '牛油果', id: 'Alpukat', tabooZh: ['绿色', '大核', '奶昔'], tabooId: ['Hijau', 'Jus', 'Biji'] },
  },

  // === 动物 (animal) ===
  {
    id: 'animal_kucing_anjing',
    category: 'animal',
    a: { zh: '猫咪', id: 'Kucing', tabooZh: ['喵', '鱼', '抓老鼠'], tabooId: ['Meong', 'Ikan', 'Tikus'] },
    b: { zh: '小狗', id: 'Anjing', tabooZh: ['汪', '骨头', '遛'], tabooId: ['Guk', 'Tulang', 'Setia'] },
  },
  {
    id: 'animal_kelinci_hamster',
    category: 'animal',
    a: { zh: '兔子', id: 'Kelinci', tabooZh: ['长耳朵', '胡萝卜', '跳'], tabooId: ['Telinga', 'Wortel', 'Lompat'] },
    b: { zh: '仓鼠', id: 'Hamster', tabooZh: ['腮帮子', '跑轮', '笼子'], tabooId: ['Kecil', 'Roda', 'Kandang'] },
  },
  {
    id: 'animal_burung_kupu',
    category: 'animal',
    a: { zh: '小鸟', id: 'Burung', tabooZh: ['翅膀', '唱歌', '鸟巢'], tabooId: ['Sayap', 'Terbang', 'Sarang'] },
    b: { zh: '蝴蝶', id: 'Kupu-kupu', tabooZh: ['花朵', '毛毛虫', '翅膀'], tabooId: ['Bunga', 'Sayap', 'Ulat'] },
  },
  {
    id: 'animal_ikan_penyu',
    category: 'animal',
    a: { zh: '金鱼', id: 'Ikan Mas', tabooZh: ['鱼缸', '鳞片', '尾巴'], tabooId: ['Air', 'Sirip', 'Akuarium'] },
    b: { zh: '海龟', id: 'Penyu', tabooZh: ['硬壳', '慢', '海洋'], tabooId: ['Tempurung', 'Laut', 'Lambat'] },
  },
  {
    id: 'animal_bebek_ayam',
    category: 'animal',
    a: { zh: '鸭子', id: 'Bebek', tabooZh: ['嘎嘎', '扁嘴', '游泳'], tabooId: ['Kwek', 'Renang', 'Danau'] },
    b: { zh: '小鸡', id: 'Ayam', tabooZh: ['咯咯', '鸡蛋', '早起'], tabooId: ['Telur', 'Pagi', 'Berkokok'] },
  },
  {
    id: 'animal_gajah_jerapah',
    category: 'animal',
    a: { zh: '大象', id: 'Gajah', tabooZh: ['长鼻子', '象牙', '大耳朵'], tabooId: ['Belalai', 'Besar', 'Telinga'] },
    b: { zh: '长颈鹿', id: 'Jerapah', tabooZh: ['长脖子', '斑点', '树叶'], tabooId: ['Leher', 'Tinggi', 'Daun'] },
  },

  // === 家居 (furniture) ===
  {
    id: 'furn_sofa_kasur',
    category: 'furniture',
    a: { zh: '沙发', id: 'Sofa', tabooZh: ['客厅', '电视', '坐'], tabooId: ['Duduk', 'Tamu', 'Empuk'] },
    b: { zh: '大床', id: 'Kasur', tabooZh: ['睡觉', '卧室', '被子'], tabooId: ['Tidur', 'Kamar', 'Bantal'] },
  },
  {
    id: 'furn_bantal_selimut',
    category: 'furniture',
    a: { zh: '枕头', id: 'Bantal', tabooZh: ['头', '睡觉', '软'], tabooId: ['Kepala', 'Tidur', 'Empuk'] },
    b: { zh: '被子', id: 'Selimut', tabooZh: ['盖', '保暖', '睡觉'], tabooId: ['Hangat', 'Dingin', 'Tidur'] },
  },
  {
    id: 'furn_meja_kursi',
    category: 'furniture',
    a: { zh: '餐桌', id: 'Meja Makan', tabooZh: ['吃饭', '摆盘', '四条腿'], tabooId: ['Makan', 'Piring', 'Kayu'] },
    b: { zh: '椅子', id: 'Kursi', tabooZh: ['坐', '靠背', '腿'], tabooId: ['Duduk', 'Sandaran', 'Kaki'] },
  },
  {
    id: 'furn_lampu_lilin',
    category: 'furniture',
    a: { zh: '台灯', id: 'Lampu Meja', tabooZh: ['电', '开关', '看书'], tabooId: ['Listrik', 'Terang', 'Saklar'] },
    b: { zh: '蜡烛', id: 'Lilin', tabooZh: ['火苗', '生日', '融化'], tabooId: ['Api', 'Leleh', 'Ulang tahun'] },
  },
  {
    id: 'furn_cermin_jendela',
    category: 'furniture',
    a: { zh: '镜子', id: 'Cermin', tabooZh: ['照', '自己', '玻璃'], tabooId: ['Wajah', 'Pantul', 'Kaca'] },
    b: { zh: '窗户', id: 'Jendela', tabooZh: ['玻璃', '通风', '外面'], tabooId: ['Kaca', 'Angin', 'Luar'] },
  },
  {
    id: 'furn_pintu_lemari',
    category: 'furniture',
    a: { zh: '房门', id: 'Pintu', tabooZh: ['锁', '进出', '敲'], tabooId: ['Kunci', 'Buka', 'Ketuk'] },
    b: { zh: '衣柜', id: 'Lemari', tabooZh: ['衣服', '收纳', '衣架'], tabooId: ['Baju', 'Simpan', 'Gantung'] },
  },

  // === 乐器 (music) ===
  {
    id: 'music_gitar_piano',
    category: 'music',
    a: { zh: '吉他', id: 'Gitar', tabooZh: ['六根弦', '弹唱', '拨片'], tabooId: ['Senar', 'Petik', 'Kayu'] },
    b: { zh: '钢琴', id: 'Piano', tabooZh: ['黑白键', '踏板', '乐谱'], tabooId: ['Tuts', 'Hitam', 'Putih'] },
  },
  {
    id: 'music_biola_ukulele',
    category: 'music',
    a: { zh: '小提琴', id: 'Biola', tabooZh: ['琴弓', '拉', '肩膀'], tabooId: ['Gesek', 'Senar', 'Bahu'] },
    b: { zh: '尤克里里', id: 'Ukulele', tabooZh: ['四根弦', '夏威夷', '小'], tabooId: ['Kecil', 'Senar', 'Hawaii'] },
  },
  {
    id: 'music_drum_tamborin',
    category: 'music',
    a: { zh: '架子鼓', id: 'Drum', tabooZh: ['鼓棒', '敲', '节奏'], tabooId: ['Stik', 'Pukul', 'Irama'] },
    b: { zh: '铃鼓', id: 'Tamborin', tabooZh: ['摇', '铃铛', '拍手'], tabooId: ['Goyang', 'Lonceng', 'Tepuk'] },
  },
  {
    id: 'music_angklung_suling',
    category: 'music',
    a: { zh: '竹筒琴', id: 'Angklung', tabooZh: ['竹子', '摇晃', '印尼'], tabooId: ['Bambu', 'Goyang', 'Sunda'] },
    b: { zh: '笛子', id: 'Suling', tabooZh: ['吹', '孔', '竹子'], tabooId: ['Tiup', 'Lubang', 'Bambu'] },
  },

  // === 天气 (weather) ===
  {
    id: 'weather_hujan_salju',
    category: 'weather',
    a: { zh: '下雨', id: 'Hujan', tabooZh: ['雨伞', '水滴', '湿'], tabooId: ['Payung', 'Air', 'Basah'] },
    b: { zh: '下雪', id: 'Salju', tabooZh: ['白色', '冷', '冬天'], tabooId: ['Putih', 'Dingin', 'Es'] },
  },
  {
    id: 'weather_matahari_bulan',
    category: 'weather',
    a: { zh: '太阳', id: 'Matahari', tabooZh: ['白天', '晒', '热'], tabooId: ['Siang', 'Panas', 'Cahaya'] },
    b: { zh: '月亮', id: 'Bulan', tabooZh: ['夜晚', '弯', '星星'], tabooId: ['Malam', 'Bintang', 'Putih'] },
  },
  {
    id: 'weather_pelangi_awan',
    category: 'weather',
    a: { zh: '彩虹', id: 'Pelangi', tabooZh: ['七色', '雨后', '天空'], tabooId: ['Warna', 'Langit', 'Hujan'] },
    b: { zh: '云朵', id: 'Awan', tabooZh: ['白色', '棉花', '飘'], tabooId: ['Putih', 'Langit', 'Kapas'] },
  },
  {
    id: 'weather_angin_petir',
    category: 'weather',
    a: { zh: '微风', id: 'Angin', tabooZh: ['吹', '凉快', '看不见'], tabooId: ['Tiup', 'Sejuk', 'Udara'] },
    b: { zh: '闪电', id: 'Petir', tabooZh: ['打雷', '电光', '吓人'], tabooId: ['Kilat', 'Suara', 'Langit'] },
  },

  // === 户外风景 (outdoor) ===
  {
    id: 'outdoor_pantai_danau',
    category: 'outdoor',
    a: { zh: '海滩', id: 'Pantai', tabooZh: ['海浪', '沙滩', '咸'], tabooId: ['Ombak', 'Pasir', 'Laut'] },
    b: { zh: '湖泊', id: 'Danau', tabooZh: ['淡水', '栈桥', '钓鱼'], tabooId: ['Air tawar', 'Tenang', 'Ikan'] },
  },
  {
    id: 'outdoor_gunung_hutan',
    category: 'outdoor',
    a: { zh: '高山', id: 'Gunung', tabooZh: ['爬', '顶峰', '高'], tabooId: ['Daki', 'Puncak', 'Tinggi'] },
    b: { zh: '森林', id: 'Hutan', tabooZh: ['大树', '动物', '绿色'], tabooId: ['Pohon', 'Hijau', 'Hewan'] },
  },
  {
    id: 'outdoor_taman_kebun',
    category: 'outdoor',
    a: { zh: '公园', id: 'Taman', tabooZh: ['散步', '长椅', '游乐'], tabooId: ['Jalan', 'Bangku', 'Main'] },
    b: { zh: '花园', id: 'Kebun', tabooZh: ['种花', '浇水', '泥土'], tabooId: ['Bunga', 'Tanam', 'Siram'] },
  },
  {
    id: 'outdoor_tenda_vila',
    category: 'outdoor',
    a: { zh: '帐篷', id: 'Tenda', tabooZh: ['露营', '搭', '睡袋'], tabooId: ['Kemah', 'Tidur', 'Alam'] },
    b: { zh: '别墅', id: 'Vila', tabooZh: ['房子', '度假', '泳池'], tabooId: ['Rumah', 'Liburan', 'Besar'] },
  },

  // === 印尼特色日常 (daily_id) ===
  {
    id: 'id_motor_sepeda',
    category: 'daily_id',
    a: { zh: '摩托车', id: 'Motor', tabooZh: ['头盔', '汽油', '骑'], tabooId: ['Helm', 'Bensin', 'Roda'] },
    b: { zh: '自行车', id: 'Sepeda', tabooZh: ['踏板', '踩', '链条'], tabooId: ['Kayuh', 'Pedal', 'Roda'] },
  },
  {
    id: 'id_payung_topi',
    category: 'daily_id',
    a: { zh: '雨伞', id: 'Payung', tabooZh: ['挡雨', '撑开', '湿'], tabooId: ['Hujan', 'Buka', 'Basah'] },
    b: { zh: '帽子', id: 'Topi', tabooZh: ['戴', '头', '遮阳'], tabooId: ['Kepala', 'Pakai', 'Panas'] },
  },
  {
    id: 'id_sandal_sepatu',
    category: 'daily_id',
    a: { zh: '拖鞋', id: 'Sandal', tabooZh: ['脚', '在家', '人字'], tabooId: ['Kaki', 'Rumah', 'Jepit'] },
    b: { zh: '球鞋', id: 'Sepatu', tabooZh: ['鞋带', '运动', '袜子'], tabooId: ['Tali', 'Lari', 'Kaos kaki'] },
  },
  {
    id: 'id_sambal_kecap',
    category: 'daily_id',
    a: { zh: '辣酱', id: 'Sambal', tabooZh: ['辣椒', '红色', '辣'], tabooId: ['Cabai', 'Pedas', 'Merah'] },
    b: { zh: '甜酱油', id: 'Kecap Manis', tabooZh: ['黑色', '甜', '调味'], tabooId: ['Hitam', 'Manis', 'Kedelai'] },
  },
  {
    id: 'id_batik_kaos',
    category: 'daily_id',
    a: { zh: '蜡染衫', id: 'Batik', tabooZh: ['花纹', '印尼', '传统'], tabooId: ['Motif', 'Tradisi', 'Jawa'] },
    b: { zh: 'T恤衫', id: 'Kaos', tabooZh: ['短袖', '棉', '休闲'], tabooId: ['Santai', 'Katun', 'Pendek'] },
  },
];

export function pickRandomWordPair(excludeId?: string): BilingualWordPair {
  const pool = excludeId
    ? BILINGUAL_WORD_PAIRS.filter((p) => p.id !== excludeId)
    : BILINGUAL_WORD_PAIRS;
  const list = pool.length > 0 ? pool : BILINGUAL_WORD_PAIRS;
  return list[Math.floor(Math.random() * list.length)];
}

export function pickRandomWordCard(): { card: BilingualWordCard; category: WordPairCategory } {
  const pair = pickRandomWordPair();
  return {
    card: Math.random() < 0.5 ? pair.a : pair.b,
    category: pair.category,
  };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ClueUnitStats {
  hanziCount: number;
  latinWordCount: number;
}

/**
 * Counts Chinese characters (Hanzi) and Latin/Indonesian words in a minimal clue.
 */
export function countClueUnits(rawText: string): ClueUnitStats {
  const clean = rawText.trim();
  const hanziMatches = clean.match(/[\u4e00-\u9fff]/g);
  const hanziCount = hanziMatches ? hanziMatches.length : 0;

  // Strip Hanzi & punctuation, then count Latin/alphanumeric words
  const nonHanzi = clean
    .replace(/[\u4e00-\u9fff]/g, ' ')
    .replace(/[^\p{L}\p{N}\-']/gu, ' ')
    .trim();
  const latinWordCount = nonHanzi ? nonHanzi.split(/\s+/).filter(Boolean).length : 0;

  return { hanziCount, latinWordCount };
}

export interface ClueValidationResult {
  ok: boolean;
  reason?: 'empty' | 'too_long_zh' | 'too_long_id' | 'secret_word' | 'taboo_word';
  hitWord?: string;
  hanziCount: number;
  latinWordCount: number;
}

export const MAX_CLUE_ZH_CHARS = 4;
export const MAX_CLUE_ID_WORDS = 2;

function matchesForbiddenTerm(text: string, term: string): boolean {
  const t = term.trim();
  if (!t) return false;
  const hasHanzi = /[\u4e00-\u9fff]/.test(t);
  if (hasHanzi) {
    return text.includes(t);
  }
  // For short Latin words (<= 4 chars), match word boundary so e.g. "es" doesn't false-block unrelated words
  if (t.length <= 4 && !t.includes(' ')) {
    const re = new RegExp(`(^|[^a-zA-Z0-9])${escapeRegex(t)}([^a-zA-Z0-9]|$)`, 'i');
    return re.test(text);
  }
  return new RegExp(escapeRegex(t), 'i').test(text);
}

/**
 * Strict frontend anti-spoiler validator for Taboo Adversarial Edition:
 * 1. Minimal clue length: Chinese <= 4 chars AND Indonesian <= 2 words
 * 2. Cannot contain the secret word (ZH or ID)
 * 3. Cannot contain any taboo word (tabooZh or tabooId)
 */
export function validateClueInput(rawText: string, secretCard: BilingualWordCard): ClueValidationResult {
  const clean = rawText.trim();
  const { hanziCount, latinWordCount } = countClueUnits(clean);

  if (!clean) {
    return { ok: false, reason: 'empty', hanziCount, latinWordCount };
  }

  if (hanziCount > MAX_CLUE_ZH_CHARS) {
    return { ok: false, reason: 'too_long_zh', hanziCount, latinWordCount };
  }
  if (latinWordCount > MAX_CLUE_ID_WORDS) {
    return { ok: false, reason: 'too_long_id', hanziCount, latinWordCount };
  }

  // Check secret word (ZH + ID)
  const secretTerms = [secretCard.zh, secretCard.id].filter(Boolean);
  for (const term of secretTerms) {
    if (matchesForbiddenTerm(clean, term)) {
      return { ok: false, reason: 'secret_word', hitWord: term, hanziCount, latinWordCount };
    }
  }

  // Check taboo words (ZH + ID)
  const tabooTerms = [...(secretCard.tabooZh ?? []), ...(secretCard.tabooId ?? [])].filter(Boolean);
  for (const term of tabooTerms) {
    if (matchesForbiddenTerm(clean, term)) {
      return { ok: false, reason: 'taboo_word', hitWord: term, hanziCount, latinWordCount };
    }
  }

  return { ok: true, hanziCount, latinWordCount };
}

/**
 * Case-insensitive bilingual guess matching for Mode B (你描述我猜).
 */
export function isWordGuessCorrect(guess: string, secretCard: BilingualWordCard): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\s\-_'".,!?，。！？·/\\]+/g, '')
      .trim();

  const g = norm(guess);
  if (!g) return false;
  const zh = norm(secretCard.zh);
  const id = norm(secretCard.id);

  if (g === zh || g === id) return true;
  if (zh.length >= 2 && (g.includes(zh) || (g.length >= 2 && zh === g))) return true;
  if (id.length >= 3 && g.includes(id)) return true;
  return false;
}
