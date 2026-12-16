export type VerseCategory = 'love' | 'peace' | 'faith';

export interface VerseKeywordTip {
  word: string;
  meaning: string;
}

export interface BilingualBookmark {
  id: string;
  category: VerseCategory;
  refZh: string;
  refId: string;
  textZh: string;
  textId: string;
  keywords: [VerseKeywordTip, VerseKeywordTip];
}

export const VERSE_CATEGORY_META: Record<
  VerseCategory,
  { icon: string; titleZh: string; titleId: string }
> = {
  love: {
    icon: '❤️',
    titleZh: '爱与陪伴',
    titleId: 'Kasih & Kebersamaan',
  },
  peace: {
    icon: '🌿',
    titleZh: '平安与安慰',
    titleId: 'Damai & Penghiburan',
  },
  faith: {
    icon: '✨',
    titleZh: '信心与力量',
    titleId: 'Iman & Kekuatan',
  },
};

export const BILINGUAL_BOOKMARKS: BilingualBookmark[] = [
  // === ❤️ 爱与陪伴 (Kasih & Kebersamaan) ===
  {
    id: 'love_1cor_13_4',
    category: 'love',
    refZh: '哥林多前书 13:4-7',
    refId: '1 Korintus 13:4-7',
    textZh: '爱是恒久忍耐，又有恩慈；爱是不嫉妒；爱是不自夸，不张狂，凡事包容，凡事相信，凡事盼望，凡事忍耐。',
    textId: 'Kasih itu sabar; kasih itu murah hati; ia tidak cemburu. Ia menutupi segala sesuatu, percaya segala sesuatu, mengharapkan segala sesuatu, sabar menanggung segala sesuatu.',
    keywords: [
      { word: 'Kasih', meaning: '爱 / 仁爱' },
      { word: 'Sabar', meaning: '忍耐 / 耐心' },
    ],
  },
  {
    id: 'love_1john_4_18',
    category: 'love',
    refZh: '约翰一书 4:18-19',
    refId: '1 Yohanes 4:18-19',
    textZh: '爱里没有惧怕；爱既完全，就把惧怕除去。我们爱，因为神先爱我们。',
    textId: 'Di dalam kasih tidak ada ketakutan: kasih yang sempurna melenyapkan ketakutan. Kita mengasihi, karena Allah lebih dahulu mengasihi kita.',
    keywords: [
      { word: 'Sempurna', meaning: '完全 / 完美' },
      { word: 'Ketakutan', meaning: '惧怕 / 恐惧' },
    ],
  },
  {
    id: 'love_eccl_4_9',
    category: 'love',
    refZh: '传道书 4:9-10',
    refId: 'Pengkhotbah 4:9-10',
    textZh: '两个人总比一个人好，因为二人劳碌同得美好的果效。若是跌倒，这人可以扶起他的同伴。',
    textId: 'Berdua lebih baik dari pada seorang diri, karena mereka menerima upah yang baik dalam jerih payah mereka. Karena kalau mereka jatuh, yang seorang mengangkat temannya.',
    keywords: [
      { word: 'Berdua', meaning: '两个人 / 成双' },
      { word: 'Teman', meaning: '同伴 / 朋友' },
    ],
  },
  {
    id: 'love_john_15_12',
    category: 'love',
    refZh: '约翰福音 15:12',
    refId: 'Yohanes 15:12',
    textZh: '你们要彼此相爱，像我爱你们一样，这就是我的命令。',
    textId: 'Inilah perintah-Ku, yaitu supaya kamu saling mengasihi, seperti Aku telah mengasihi kamu.',
    keywords: [
      { word: 'Saling', meaning: '彼此 / 互相' },
      { word: 'Mengasihi', meaning: '相爱 / 疼爱' },
    ],
  },
  {
    id: 'love_1pet_4_8',
    category: 'love',
    refZh: '彼得前书 4:8',
    refId: '1 Petrus 4:8',
    textZh: '最要紧的是彼此切实相爱，因为爱能遮掩许多的罪。',
    textId: 'Tetapi yang terutama: kasihilah sungguh-sungguh seorang akan yang lain, sebab kasih menutupi banyak sekali dosa.',
    keywords: [
      { word: 'Terutama', meaning: '最要紧的 / 首要' },
      { word: 'Sungguh-sungguh', meaning: '切实 / 真诚地' },
    ],
  },
  {
    id: 'love_col_3_14',
    category: 'love',
    refZh: '歌罗西书 3:14',
    refId: 'Kolose 3:14',
    textZh: '在这一切之外，要存着爱心，爱心就是联络全德的。',
    textId: 'Dan di atas semuanya itu: kenakanlah kasih, sebagai pengikat yang mempersatukan dan menyempurnakan.',
    keywords: [
      { word: 'Pengikat', meaning: '纽带 / 联络' },
      { word: 'Mempersatukan', meaning: '使合一 / 团结' },
    ],
  },
  {
    id: 'love_1john_4_7',
    category: 'love',
    refZh: '约翰一书 4:7',
    refId: '1 Yohanes 4:7',
    textZh: '亲爱的弟兄啊，我们应当彼此相爱，因为爱是从神来的。',
    textId: 'Saudara-saudaraku yang kekasih, marilah kita saling mengasihi, sebab kasih itu berasal dari Allah.',
    keywords: [
      { word: 'Kekasih', meaning: '亲爱的 / 心爱的' },
      { word: 'Berasal', meaning: '来自 / 源于' },
    ],
  },

  // === 🌿 平安与安慰 (Damai & Penghiburan) ===
  {
    id: 'peace_psalm_23_1',
    category: 'peace',
    refZh: '诗篇 23:1-3',
    refId: 'Mazmur 23:1-3',
    textZh: '耶和华是我的牧者，我必不至缺乏。他使我躺卧在青草地上，领我在可安歇的水边。',
    textId: 'TUHAN adalah gembalaku, takkan kekurangan aku. Ia membaringkan aku di padang yang berumput hijau, Ia membimbing aku ke air yang tenang.',
    keywords: [
      { word: 'Gembala', meaning: '牧者 / 守护者' },
      { word: 'Tenang', meaning: '安歇 / 平静' },
    ],
  },
  {
    id: 'peace_matt_11_28',
    category: 'peace',
    refZh: '马太福音 11:28',
    refId: 'Matius 11:28',
    textZh: '凡劳苦担重担的人可以到我这里来，我就使你们得安息。',
    textId: 'Marilah kepada-Ku, semua yang letih lesu dan berbeban berat, Aku akan memberi kelegaan kepadamu.',
    keywords: [
      { word: 'Letih lesu', meaning: '劳苦疲惫' },
      { word: 'Kelegaan', meaning: '安息 / 舒缓' },
    ],
  },
  {
    id: 'peace_john_14_27',
    category: 'peace',
    refZh: '约翰福音 14:27',
    refId: 'Yohanes 14:27',
    textZh: '我留下平安给你们；我将我的平安赐给你们。你们心里不要忧愁，也不要胆怯。',
    textId: 'Damai sejahtera Kutinggalkan bagimu. Damai sejahtera-Ku Kuberikan kepadamu. Janganlah gelisah dan gentar hatimu.',
    keywords: [
      { word: 'Damai sejahtera', meaning: '平安 / 祥和' },
      { word: 'Gelisah', meaning: '忧愁 / 不安' },
    ],
  },
  {
    id: 'peace_phil_4_6',
    category: 'peace',
    refZh: '腓立比书 4:6-7',
    refId: 'Filipi 4:6-7',
    textZh: '应当一无挂虑，只要凡事借着祷告、祈求和感谢，将你们所要的告诉神。神所赐出人意外的平安，必保守你们的心怀意念。',
    textId: 'Janganlah hendaknya kamu kuatir tentang apapun juga, tetapi nyatakanlah dalam segala hal keinginanmu kepada Allah dalam doa dan permohonan dengan ucapan syukur.',
    keywords: [
      { word: 'Kuatir', meaning: '挂虑 / 担心' },
      { word: 'Syukur', meaning: '感谢 / 感恩' },
    ],
  },
  {
    id: 'peace_psalm_46_1',
    category: 'peace',
    refZh: '诗篇 46:1',
    refId: 'Mazmur 46:1',
    textZh: '神是我们的避难所，是我们的力量，是我们在患难中随时的帮助。',
    textId: 'Allah itu bagi kita tempat perlindungan dan kekuatan, sebagai penolong dalam kesesakan sangat terbukti.',
    keywords: [
      { word: 'Perlindungan', meaning: '避难所 / 庇护' },
      { word: 'Penolong', meaning: '帮助者' },
    ],
  },
  {
    id: 'peace_psalm_121_7',
    category: 'peace',
    refZh: '诗篇 121:7-8',
    refId: 'Mazmur 121:7-8',
    textZh: '你出你入，耶和华要保护你，从今时直到永远。',
    textId: 'TUHAN akan menjaga keluar masukmu, dari sekarang sampai selama-lamanya.',
    keywords: [
      { word: 'Menjaga', meaning: '保护 / 看顾' },
      { word: 'Selama-lamanya', meaning: '直到永远' },
    ],
  },
  {
    id: 'peace_2cor_1_3',
    category: 'peace',
    refZh: '哥林多后书 1:3-4',
    refId: '2 Korintus 1:3-4',
    textZh: '我们在一切患难中，他就安慰我们，叫我们能用神所赐的安慰去安慰那遭各样患难的人。',
    textId: 'Yang menghibur kami dalam segala penderitaan kami, sehingga kami sanggup menghibur mereka, yang berada dalam bermacam-macam penderitaan.',
    keywords: [
      { word: 'Menghibur', meaning: '安慰 / 抚慰' },
      { word: 'Sanggup', meaning: '能够 / 有力' },
    ],
  },

  // === ✨ 信心与力量 (Iman & Kekuatan) ===
  {
    id: 'faith_prov_3_5',
    category: 'faith',
    refZh: '箴言 3:5-6',
    refId: 'Amsal 3:5-6',
    textZh: '你要专心仰赖耶和华，不可倚靠自己的聪明，在你一切所行的事上都要认定他，他必指引你的路。',
    textId: 'Percayalah kepada TUHAN dengan segenap hatimu, dan janganlah bersandar kepada pengertianmu sendiri. Akuilah Dia dalam segala lakumu, maka Ia akan meluruskan jalanmu.',
    keywords: [
      { word: 'Percayalah', meaning: '信靠 / 仰赖' },
      { word: 'Jalan', meaning: '道路 / 方向' },
    ],
  },
  {
    id: 'faith_phil_4_13',
    category: 'faith',
    refZh: '腓立比书 4:13',
    refId: 'Filipi 4:13',
    textZh: '我靠着那加给我力量的，凡事都能做。',
    textId: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.',
    keywords: [
      { word: 'Perkara', meaning: '事情 / 万事' },
      { word: 'Kekuatan', meaning: '力量 / 能力' },
    ],
  },
  {
    id: 'faith_isa_40_31',
    category: 'faith',
    refZh: '以赛亚书 40:31',
    refId: 'Yesaya 40:31',
    textZh: '但那等候耶和华的，必从新得力。他们必如鹰展翅上腾；他们奔跑却不困倦，行走却不疲乏。',
    textId: 'Tetapi orang-orang yang menanti-nantikan TUHAN mendapat kekuatan baru: mereka seumpama rajawali yang naik terbang dengan kekuatan sayapnya.',
    keywords: [
      { word: 'Baru', meaning: '新的 / 重新' },
      { word: 'Rajawali', meaning: '鹰 / 雄鹰' },
    ],
  },
  {
    id: 'faith_rom_8_28',
    category: 'faith',
    refZh: '罗马书 8:28',
    refId: 'Roma 8:28',
    textZh: '我们晓得万事都互相效力，叫爱神的人得益处，就是按他旨意被召的人。',
    textId: 'Kita tahu sekarang, bahwa Allah turut bekerja dalam segala sesuatu untuk mendatangkan kebaikan bagi mereka yang mengasihi Dia.',
    keywords: [
      { word: 'Bekerja', meaning: '做工 / 效力' },
      { word: 'Kebaikan', meaning: '益处 / 美善' },
    ],
  },
  {
    id: 'faith_josh_1_9',
    category: 'faith',
    refZh: '约书亚记 1:9',
    refId: 'Yosua 1:9',
    textZh: '你当刚强壮胆！不要惧怕，也不要惊惶；因为你无论往哪里去，耶和华你的神必与你同在。',
    textId: 'Kuatkan dan teguhkanlah hatimu! Janganlah kecut dan tawar hati, sebab TUHAN, Allahmu, menyertai engkau, ke manapun engkau pergi.',
    keywords: [
      { word: 'Teguh', meaning: '坚定 / 壮胆' },
      { word: 'Menyertai', meaning: '同在 / 陪伴' },
    ],
  },
  {
    id: 'faith_psalm_27_1',
    category: 'faith',
    refZh: '诗篇 27:1',
    refId: 'Mazmur 27:1',
    textZh: '耶和华是我的亮光，是我的拯救，我还怕谁呢？耶和华是我性命的保障，我还惧谁呢？',
    textId: 'TUHAN adalah terangku dan keselamatanku, kepada siapakah aku harus takut? TUHAN adalah benteng hidupku, terhadap siapakah aku harus gemetar?',
    keywords: [
      { word: 'Terang', meaning: '亮光 / 光明' },
      { word: 'Keselamatan', meaning: '拯救 / 平安' },
    ],
  },
  {
    id: 'faith_2cor_5_7',
    category: 'faith',
    refZh: '哥林多后书 5:7',
    refId: '2 Korintus 5:7',
    textZh: '因我们行事为人是凭着信心，不是凭着眼见。',
    textId: 'Sebab hidup kami ini adalah hidup karena percaya, bukan karena melihat.',
    keywords: [
      { word: 'Hidup', meaning: '生活 / 生命' },
      { word: 'Melihat', meaning: '看见 / 眼见' },
    ],
  },
];

export function getBookmarkById(id: string): BilingualBookmark {
  return BILINGUAL_BOOKMARKS.find((b) => b.id === id) ?? BILINGUAL_BOOKMARKS[0];
}
