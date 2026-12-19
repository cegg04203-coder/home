export interface BilingualWordCard {
  zh: string;
  id: string;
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
 * 42 curated Chinese-Indonesian similar word pairs for "Who's the Word" (双人谁是词王).
 * Every pair is closely related so descriptions require clever subtlety without giving it away.
 */
export const BILINGUAL_WORD_PAIRS: BilingualWordPair[] = [
  // === 美食 (food) ===
  { id: 'food_nasi_mie', category: 'food', a: { zh: '炒饭', id: 'Nasi Goreng' }, b: { zh: '炒面', id: 'Mie Goreng' } },
  { id: 'food_kopi_teh', category: 'food', a: { zh: '咖啡', id: 'Kopi' }, b: { zh: '茶', id: 'Teh' } },
  { id: 'food_bakso_soto', category: 'food', a: { zh: '肉丸汤', id: 'Bakso' }, b: { zh: '索多汤', id: 'Soto' } },
  { id: 'food_sate_rendang', category: 'food', a: { zh: '沙爹烤串', id: 'Sate' }, b: { zh: '仁当炖肉', id: 'Rendang' } },
  { id: 'food_roti_kue', category: 'food', a: { zh: '面包', id: 'Roti' }, b: { zh: '蛋糕', id: 'Kue' } },
  { id: 'food_pizza_burger', category: 'food', a: { zh: '披萨', id: 'Pizza' }, b: { zh: '汉堡', id: 'Burger' } },
  { id: 'food_susu_cokelat', category: 'food', a: { zh: '牛奶', id: 'Susu' }, b: { zh: '热可可', id: 'Cokelat Panas' } },

  // === 水果 (fruit) ===
  { id: 'fruit_durian_mangga', category: 'fruit', a: { zh: '榴莲', id: 'Durian' }, b: { zh: '芒果', id: 'Mangga' } },
  { id: 'fruit_pisang_nanas', category: 'fruit', a: { zh: '香蕉', id: 'Pisang' }, b: { zh: '菠萝', id: 'Nanas' } },
  { id: 'fruit_semangka_melon', category: 'fruit', a: { zh: '西瓜', id: 'Semangka' }, b: { zh: '哈密瓜', id: 'Melon' } },
  { id: 'fruit_apel_jeruk', category: 'fruit', a: { zh: '苹果', id: 'Apel' }, b: { zh: '橙子', id: 'Jeruk' } },
  { id: 'fruit_stroberi_anggur', category: 'fruit', a: { zh: '草莓', id: 'Stroberi' }, b: { zh: '葡萄', id: 'Anggur' } },
  { id: 'fruit_kelapa_alpukat', category: 'fruit', a: { zh: '椰子', id: 'Kelapa' }, b: { zh: '牛油果', id: 'Alpukat' } },

  // === 动物 (animal) ===
  { id: 'animal_kucing_anjing', category: 'animal', a: { zh: '猫咪', id: 'Kucing' }, b: { zh: '小狗', id: 'Anjing' } },
  { id: 'animal_kelinci_hamster', category: 'animal', a: { zh: '兔子', id: 'Kelinci' }, b: { zh: '仓鼠', id: 'Hamster' } },
  { id: 'animal_burung_kupu', category: 'animal', a: { zh: '小鸟', id: 'Burung' }, b: { zh: '蝴蝶', id: 'Kupu-kupu' } },
  { id: 'animal_ikan_penyu', category: 'animal', a: { zh: '金鱼', id: 'Ikan Mas' }, b: { zh: '海龟', id: 'Penyu' } },
  { id: 'animal_bebek_ayam', category: 'animal', a: { zh: '鸭子', id: 'Bebek' }, b: { zh: '小鸡', id: 'Ayam' } },
  { id: 'animal_gajah_jerapah', category: 'animal', a: { zh: '大象', id: 'Gajah' }, b: { zh: '长颈鹿', id: 'Jerapah' } },

  // === 家居 (furniture) ===
  { id: 'furn_sofa_kasur', category: 'furniture', a: { zh: '沙发', id: 'Sofa' }, b: { zh: '大床', id: 'Kasur' } },
  { id: 'furn_bantal_selimut', category: 'furniture', a: { zh: '枕头', id: 'Bantal' }, b: { zh: '被子', id: 'Selimut' } },
  { id: 'furn_meja_kursi', category: 'furniture', a: { zh: '餐桌', id: 'Meja Makan' }, b: { zh: '椅子', id: 'Kursi' } },
  { id: 'furn_lampu_lilin', category: 'furniture', a: { zh: '台灯', id: 'Lampu Meja' }, b: { zh: '蜡烛', id: 'Lilin' } },
  { id: 'furn_cermin_jendela', category: 'furniture', a: { zh: '镜子', id: 'Cermin' }, b: { zh: '窗户', id: 'Jendela' } },
  { id: 'furn_pintu_lemari', category: 'furniture', a: { zh: '房门', id: 'Pintu' }, b: { zh: '衣柜', id: 'Lemari' } },

  // === 乐器 (music) ===
  { id: 'music_gitar_piano', category: 'music', a: { zh: '吉他', id: 'Gitar' }, b: { zh: '钢琴', id: 'Piano' } },
  { id: 'music_biola_ukulele', category: 'music', a: { zh: '小提琴', id: 'Biola' }, b: { zh: '尤克里里', id: 'Ukulele' } },
  { id: 'music_drum_tamborin', category: 'music', a: { zh: '架子鼓', id: 'Drum' }, b: { zh: '铃鼓', id: 'Tamborin' } },
  { id: 'music_angklung_suling', category: 'music', a: { zh: '竹筒琴', id: 'Angklung' }, b: { zh: '笛子', id: 'Suling' } },

  // === 天气 (weather) ===
  { id: 'weather_hujan_salju', category: 'weather', a: { zh: '下雨', id: 'Hujan' }, b: { zh: '下雪', id: 'Salju' } },
  { id: 'weather_matahari_bulan', category: 'weather', a: { zh: '太阳', id: 'Matahari' }, b: { zh: '月亮', id: 'Bulan' } },
  { id: 'weather_pelangi_awan', category: 'weather', a: { zh: '彩虹', id: 'Pelangi' }, b: { zh: '云朵', id: 'Awan' } },
  { id: 'weather_angin_petir', category: 'weather', a: { zh: '微风', id: 'Angin' }, b: { zh: '闪电', id: 'Petir' } },

  // === 户外风景 (outdoor) ===
  { id: 'outdoor_pantai_danau', category: 'outdoor', a: { zh: '海滩', id: 'Pantai' }, b: { zh: '湖泊', id: 'Danau' } },
  { id: 'outdoor_gunung_hutan', category: 'outdoor', a: { zh: '高山', id: 'Gunung' }, b: { zh: '森林', id: 'Hutan' } },
  { id: 'outdoor_taman_kebun', category: 'outdoor', a: { zh: '公园', id: 'Taman' }, b: { zh: '花园', id: 'Kebun' } },
  { id: 'outdoor_tenda_vila', category: 'outdoor', a: { zh: '帐篷', id: 'Tenda' }, b: { zh: '别墅', id: 'Vila' } },

  // === 印尼特色日常 (daily_id) ===
  { id: 'id_motor_sepeda', category: 'daily_id', a: { zh: '摩托车', id: 'Motor' }, b: { zh: '自行车', id: 'Sepeda' } },
  { id: 'id_payung_topi', category: 'daily_id', a: { zh: '雨伞', id: 'Payung' }, b: { zh: '帽子', id: 'Topi' } },
  { id: 'id_sandal_sepatu', category: 'daily_id', a: { zh: '拖鞋', id: 'Sandal' }, b: { zh: '球鞋', id: 'Sepatu' } },
  { id: 'id_sambal_kecap', category: 'daily_id', a: { zh: '辣酱', id: 'Sambal' }, b: { zh: '甜酱油', id: 'Kecap Manis' } },
  { id: 'id_batik_kaos', category: 'daily_id', a: { zh: '蜡染衫', id: 'Batik' }, b: { zh: 'T恤衫', id: 'Kaos' } },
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

/**
 * Filter / mask forbidden exact secret words (Chinese or Indonesian) from a player's description.
 * Returns { filtered, masked }.
 */
export function filterDescriptionText(
  rawText: string,
  secretCard: BilingualWordCard
): { filtered: string; masked: boolean } {
  let out = rawText.trim();
  let masked = false;

  const terms = new Set<string>();
  const zh = secretCard.zh.trim();
  const id = secretCard.id.trim();
  if (zh) terms.add(zh);
  if (id) {
    terms.add(id);
    // Also check individual Indonesian words >= 3 chars (e.g. "Nasi" / "Goreng" stays fair if full phrase blocked; block >= 4 char core nouns)
    const parts = id.split(/\s+/).filter((p) => p.length >= 4);
    if (parts.length === 1) terms.add(parts[0]);
  }

  for (const term of terms) {
    if (!term) continue;
    const re = new RegExp(escapeRegex(term), 'gi');
    if (re.test(out)) {
      masked = true;
      out = out.replace(re, '🔒[已隐藏]');
    }
  }

  return { filtered: out, masked };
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
