export type LanternRole = 'cn' | 'id';
export type LanternAct = 1 | 2 | 3 | 4; // 4 = golden morning ending
export type LanternPuppetId = 'gunungan' | 'male' | 'female';
export type LanternKeepsakeId = 'watch' | 'tea' | 'batik' | 'jasmine' | 'wayang';
export type LanternDirectionId = 'east' | 'south' | 'west' | 'north' | 'center';
export type LanternIconDialId = 'tea' | 'lantern' | 'bamboo' | 'jasmine';
export type LanternBookshelfChar = '东' | '南' | '西' | '北' | '守' | '思' | '离' | '忘' | '明' | '暗' | '夜' | '霜';

export const LANTERN_ASSETS = {
  roomCnRain: './assets/lantern-mansion/room-cn-rain.jpg',
  roomIdRain: './assets/lantern-mansion/room-id-rain.jpg',
  endingMorning: './assets/lantern-mansion/ending-morning.jpg',
  cardLin: './assets/lantern-mansion/card-lin.png',
  cardRatri: './assets/lantern-mansion/card-ratri.png',
} as const;

export const ACT1_SOLUTION = {
  /** Chinese parlor abacus target (3 rods: left/mid/right = 5-2-7, commemorating May 27) */
  abacus: [5, 2, 7] as const,
  /** Javanese teakwood box dials: hour 6 (酉正 18:00 Sore), minute 9 (IX = 45m), icon lantern (灯) */
  dialHour: 6,
  dialMinuteNine: 9,
  dialIcon: 'lantern' as LanternIconDialId,
};

export const ACT2_SOLUTION = {
  /** Traditional opening order: Gunungan (山偶/生命树) → Male (男偶) → Female (女偶) */
  puppetOrder: ['gunungan', 'male', 'female'] as readonly LanternPuppetId[],
  /** Chinese bookshelf 3-character directional lock merged from shadow + wall ink */
  bookshelfCode: ['东', '守', '明'] as const,
};

export interface KeepsakeDef {
  id: LanternKeepsakeId;
  owner: LanternRole;
  icon: string;
  nameZh: string;
  nameId: string;
  elementZh: string;
  colorZh: string;
  direction: LanternDirectionId;
  directionZh: string;
  directionId: string;
  pasaran: string;
  poemZh: string;
  poemId: string;
}

export const LANTERN_KEEPSAKES: Record<LanternKeepsakeId, KeepsakeDef> = {
  jasmine: {
    id: 'jasmine',
    owner: 'id',
    icon: '🌼',
    nameZh: '白茉莉',
    nameId: 'Melati Putih',
    elementZh: '木',
    colorZh: '青',
    direction: 'east',
    directionZh: '东',
    directionId: 'Timur',
    pasaran: 'Legi',
    poemZh: '晨露生青枝，清香最甘甜。',
    poemId: 'Mekar di embun fajar, harum manis timur.',
  },
  wayang: {
    id: 'wayang',
    owner: 'id',
    icon: '🎭',
    nameZh: '定制皮影',
    nameId: 'Wayang Khusus',
    elementZh: '火',
    colorZh: '赤',
    direction: 'south',
    directionZh: '南',
    directionId: 'Selatan',
    pasaran: 'Pahing',
    poemZh: '借灯映红影，炽热不曾熄。',
    poemId: 'Hidup di cahaya hangat lentera selatan.',
  },
  watch: {
    id: 'watch',
    owner: 'cn',
    icon: '⏱️',
    nameZh: '旧怀表',
    nameId: 'Jam Saku Tua',
    elementZh: '金',
    colorZh: '白',
    direction: 'west',
    directionZh: '西',
    directionId: 'Barat',
    pasaran: 'Pon',
    poemZh: '铜壳铸白金，暮色停鸣音。',
    poemId: 'Logam kuningan penanda senja barat.',
  },
  tea: {
    id: 'tea',
    owner: 'cn',
    icon: '🍵',
    nameZh: '岩茶饼',
    nameId: 'Kue Teh Batu',
    elementZh: '水',
    colorZh: '黑',
    direction: 'north',
    directionZh: '北',
    directionId: 'Utara',
    pasaran: 'Wage',
    poemZh: '沸水入幽盏，墨香伴雨寒。',
    poemId: 'Diseduh air malam hujan di sisi utara.',
  },
  batik: {
    id: 'batik',
    owner: 'id',
    icon: '🧣',
    nameZh: '蜡染布',
    nameId: 'Kain Batik',
    elementZh: '土',
    colorZh: '黄',
    direction: 'center',
    directionZh: '中',
    directionId: 'Tengah',
    pasaran: 'Kliwon',
    poemZh: '黄蜡染坤土，稳承四方心。',
    poemId: 'Lilin tanah yang merangkai empat arah.',
  },
};

export interface AltarSlotDef {
  direction: LanternDirectionId;
  correctKeepsake: LanternKeepsakeId;
  cnLabel: string;
  cnSub: string;
  cnColorHex: string;
  pasaran: string;
  idDir: string;
  idMean: string;
  gridPos: 'east' | 'south' | 'west' | 'north' | 'center';
}

/**
 * Five Elements / Directions (五行五方) paired with Javanese Kiblat Papat Lima Pancer (Pasaran).
 */
export const ALTAR_SLOTS: AltarSlotDef[] = [
  {
    direction: 'north',
    correctKeepsake: 'tea',
    cnLabel: '北 · 黑水',
    cnSub: '玄武 · 润夜',
    cnColorHex: '#3b5878',
    pasaran: 'Wage',
    idDir: 'Utara',
    idMean: 'Hening malam & air hujan',
    gridPos: 'north',
  },
  {
    direction: 'west',
    correctKeepsake: 'watch',
    cnLabel: '西 · 白金',
    cnSub: '白虎 · 暮音',
    cnColorHex: '#d9d3c4',
    pasaran: 'Pon',
    idDir: 'Barat',
    idMean: 'Senja & gema kuningan',
    gridPos: 'west',
  },
  {
    direction: 'center',
    correctKeepsake: 'batik',
    cnLabel: '中 · 黄土',
    cnSub: '中宫 · 聚心',
    cnColorHex: '#d1a447',
    pasaran: 'Kliwon',
    idDir: 'Tengah',
    idMean: 'Pusat pertemuan hati',
    gridPos: 'center',
  },
  {
    direction: 'east',
    correctKeepsake: 'jasmine',
    cnLabel: '东 · 青木',
    cnSub: '青龙 · 晨生',
    cnColorHex: '#4f8f7c',
    pasaran: 'Legi',
    idDir: 'Timur',
    idMean: 'Fajar manis & bunga mekar',
    gridPos: 'east',
  },
  {
    direction: 'south',
    correctKeepsake: 'wayang',
    cnLabel: '南 · 赤火',
    cnSub: '朱雀 · 明灯',
    cnColorHex: '#c45b43',
    pasaran: 'Pahing',
    idDir: 'Selatan',
    idMean: 'Nyala hangat & semangat',
    gridPos: 'south',
  },
];

export const ACT1_PANTUN = {
  titleZh: '泛黄印尼语情诗笺 · Pantun Cinta',
  titleId: 'Kertas Pantun Cinta yang Menguning',
  lines: [
    'Burung pipit hinggap di papan,',
    'Daun melati jatuh di kolam.',
    'Jari satu tangan jadi harapan,',
    'Sepasang lampu di ujung malam.',
  ],
  marginNote: 'Catatan kecil: Hitung pula hari dalam sepekan — di situlah cangkir tehmu mulai dingin.',
  /** Literal vocabulary hints only — never reveals raw digits */
  glossary: [
    { term: 'papan / melati', zh: '木板 / 茉莉花（前两句为起兴押韵）', id: 'Sampiran alam berirama a-b' },
    { term: 'jari satu tangan', zh: '一只手的手指数', id: 'Banyaknya jari pada satu tangan' },
    { term: 'sepasang', zh: '一对、一双（成双成对）', id: 'Dua benda yang berpasangan' },
    { term: 'sepekan', zh: '一个星期（古意也指一集市周期）', id: 'Satu minggu penuh dalam kalender' },
  ],
};

export const ACT1_XUAN_PAPER = {
  titleZh: '宣纸墨笺 · 拆字与十二时辰',
  titleId: 'Kertas Xuan · Teka-teki Aksara & Waktu',
  riddles: [
    {
      labelZh: '外环 · 时辰',
      verseZh: '「酒去三点水，鸡归日落正。」',
      hintZh: '提示：日暮西沉、斟茶点灯之时（对应十二地支中的某时辰，取其正点）。',
    },
    {
      labelZh: '内环 · 拆字',
      verseZh: '「旭字移去白昼（日），独留半边数。」',
      hintZh: '提示：把“旭”拆开去掉“日”，剩下的汉字即对应表盘刻度（×5 分钟）。',
    },
    {
      labelZh: '中枢 · 符印',
      verseZh: '「左燃烛『火』，右立长『丁』，雨夜所守之物。」',
      hintZh: '提示：合为一字，提醒对面将暗盒中央印记拨至该物件。',
    },
  ],
};

export const ICON_DIAL_OPTIONS: Array<{ id: LanternIconDialId; icon: string; zh: string; idLabel: string }> = [
  { id: 'tea', icon: '🍵', zh: '茶盏', idLabel: 'Teh' },
  { id: 'lantern', icon: '🏮', zh: '油灯', idLabel: 'Lentera' },
  { id: 'bamboo', icon: '🎋', zh: '翠竹', idLabel: 'Bambu' },
  { id: 'jasmine', icon: '🌼', zh: '茉莉', idLabel: 'Melati' },
];

export const PUPPET_DEFS: Record<
  LanternPuppetId,
  { id: LanternPuppetId; nameZh: string; nameId: string; roleNoteZh: string; roleNoteId: string; shortTag: string }
> = {
  gunungan: {
    id: 'gunungan',
    nameZh: 'Gunungan 开场山偶',
    nameId: 'Gunungan (Kayon)',
    roleNoteZh: '生命之树与群山，传统皮影开场必先立于幕前',
    roleNoteId: 'Pohon kehidupan pembuka layar sebelum lakon dimulai',
    shortTag: '山偶',
  },
  male: {
    id: 'male',
    nameZh: '男偶 · 持灯旅人',
    nameId: 'Wayang Pria · Pengelana',
    roleNoteZh: '自远海携茶而来，袖口垂着怀表链影',
    roleNoteId: 'Membawa teh dari seberang dengan jam saku kuningan',
    shortTag: '男偶',
  },
  female: {
    id: 'female',
    nameZh: '女偶 · 簪花佳人',
    nameId: 'Wayang Wanita · Penanti',
    roleNoteZh: '发间插着白茉莉，守候在雨夜廊灯下',
    roleNoteId: 'Melati di sanggulnya, menanti di veranda berhujan',
    shortTag: '女偶',
  },
};

export const BOOKSHELF_CHAR_OPTIONS: LanternBookshelfChar[][] = [
  ['东', '南', '西', '北'],
  ['守', '思', '离', '忘'],
  ['明', '暗', '夜', '霜'],
];

export const CHARACTER_CARDS = {
  lin: {
    image: LANTERN_ASSETS.cardLin,
    nameZh: '林砚秋',
    nameId: 'Lin Yanqiu',
    epithetZh: '南洋茶商 · 守钟人',
    epithetId: 'Pedagang Teh · Penjaga Jam',
    originZh: '福建武夷山 → 1927 旅居爪哇',
    originId: 'Wuyi, Fujian → Jawa, 1927',
    keepsakesZh: '铜壳旧怀表 · 武夷岩茶饼',
    keepsakesId: 'Jam Saku Kuningan · Kue Teh Batu',
    promiseZh: '“待雨季尽时，我为你煮一壶不再变凉的岩茶，听你讲完那出尚未演完的皮影。”',
    promiseId: '“Saat musim hujan usai, kuseduhkan teh hangat yang takkan dingin sambil menyimak akhir kisah wayangmu.”',
    noteZh: '总在酉时一刻前为正堂添油，怕回廊那头的人走入雨雾时看不见光。',
    noteId: 'Selalu menambah minyak lentera sebelum senja, agar cahaya menuntun langkah dari balik hujan.',
  },
  ratri: {
    image: LANTERN_ASSETS.cardRatri,
    nameZh: '拉蒂',
    nameId: 'Ratri Kusumaningrum',
    epithetZh: '皮影画师 · 守灯人',
    epithetId: 'Pengrajin Wayang · Penjaga Lentera',
    originZh: '中爪哇梭罗（Solo）· 1927',
    originId: 'Surakarta (Solo), Jawa Tengah · 1927',
    keepsakesZh: '手工蜡染布 · 白茉莉 · 定制皮影',
    keepsakesId: 'Kain Batik · Melati Putih · Wayang Khusus',
    promiseZh: '“我会一直把铜油灯往前推亮半寸，等你从雨雾里带着怀表的滴答声走回来。”',
    promiseId: '“Akan kudorong lentera setengah inci lebih terang, menantimu pulang bersama detak jam saku itu.”',
    noteZh: '在无人知晓的深夜，悄悄刻下两枚不会分离的皮影偶，藏在白幕布后。',
    noteId: 'Diam-diam mengukir sepasang wayang yang tak terpisahkan, disimpan rapi di balik kelir putih.',
  },
};

export const ARCHIVE_RETROSPECTIVE = [
  {
    actLabelZh: '第一幕 · 停摆的雨夜',
    actLabelId: 'Babak I · Malam Hujan yang Terhenti',
    codeBadge: '5-2-7 × 18:45 (酉时 · 灯)',
    storyZh:
      '印尼语情诗里的“一掌（5）· 成双（2）· 一周（7）”，其实是他们初遇的日期——五月二十七日；而宣纸上拆出的“酉正四十五分（18:45）与灯字”，正是那夜两人约定互相点亮守夜灯的时刻。钟摆停下，并非遗忘，而是不愿错过重逢。',
    storyId:
      'Teka-teki dalam pantun cinta—satu tangan (5), sepasang (2), sepekan (7)—menyimpan tanggal pertemuan pertama mereka: 27 Mei. Sementara aksara di kertas Xuan (pukul 18:45 & lentera) adalah waktu janji untuk menyalakan lampu setiap hujan turun.',
  },
  {
    actLabelZh: '第二幕 · 幕后的第三只手',
    actLabelId: 'Babak II · Tangan Ketiga di Balik Kelir',
    codeBadge: 'Gunungan → 男偶 → 女偶 · 「东 · 守 · 明」',
    storyZh:
      '拉蒂按皮影传统先立起生命树山偶，再迎旅人与佳人相逢。油灯映出的影子与墙上残墨拼合成“东 · 守 · 明”——无论身在东方故里还是雨夜旧宅，总有一双温柔的手在幕后替你把灯推亮半寸。',
    storyId:
      'Mengikuti tradisi Wayang, Gunungan membuka layar sebelum dua tokoh bertemu. Bayangannya menyatu dengan tinta dinding membentuk “Timur · Menjaga · Fajar”—melambangkan tangan lembut yang selalu mendorong lentera setengah inci lebih terang.',
  },
  {
    actLabelZh: '第三幕 · 百年守灯人',
    actLabelId: 'Babak III · Penjaga Lentera Seratus Tahun',
    codeBadge: '五行五方 × Kiblat Papat Lima Pancer',
    storyZh:
      '东青木·Legi（白茉莉）、南赤火·Pahing（定制皮影）、西白金·Pon（旧怀表）、北黑水·Wage（岩茶饼）、中黄土·Kliwon（蜡染布）。中华五行与爪哇五日历在中央机关台合流——两个文化背景截然不同的人，早已把彼此写进了同一个黎明。',
    storyId:
      'Lima unsur Tionghoa berpadu dengan Kiblat Papat Lima Pancer Jawa di meja tengah: Melati (Timur/Legi), Wayang (Selatan/Pahing), Jam Saku (Barat/Pon), Teh (Utara/Wage), dan Batik (Tengah/Kliwon). Dua budaya berjumpa dalam satu fajar keemasan.',
  },
];

export const DIARY_FRAGMENT = {
  titleZh: '合写日记残页 · 1927 年雨季',
  titleId: 'Halaman Buku Harian Bersama · 1927',
  cnLine: '「若百年后雨仍未停，请替我们把怀表上弦，将油灯再往前推半寸。」',
  idLine: '“Jika seratus tahun lagi hujan masih turun, tolong putar kembali jam saku ini dan dorong lentera setengah inci ke depan.”',
  signZh: '—— 砚秋 & Ratri 合笔于白幕布后',
  signId: '— Ditulis bersama di balik kelir putih',
};

export function escapeLanternHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCompletionDate(ts: number): { zh: string; id: string } {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return {
    zh: `${y} 年 ${m} 月 ${day} 日`,
    id: `${day}/${m}/${y}`,
  };
}
