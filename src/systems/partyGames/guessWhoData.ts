import { tx } from '../../i18n';

export type GwGender = 'male' | 'female';
export type GwHairColor = 'black' | 'blonde' | 'brown' | 'white_bald';
export type GwHatStyle = 'none' | 'cap' | 'beanie' | 'beret' | 'straw';
export type GwBeardStyle = 'none' | 'mustache' | 'goatee' | 'full';
export type GwHairStyle = 'short' | 'spiky' | 'curly' | 'bob' | 'long' | 'pigtails' | 'bun' | 'bald';

export interface GuessWhoCharacter {
  id: string;
  nameZh: string;
  nameId: string;
  gender: GwGender;
  hairColor: GwHairColor;
  hairStyle: GwHairStyle;
  glasses: boolean;
  hat: boolean;
  hatStyle: GwHatStyle;
  hatColor: string;
  earrings: boolean;
  beard: boolean;
  beardStyle: GwBeardStyle;
  bigSmile: boolean;
  skin: string;
  shirt: string;
  bg: string;
}

export type GwTraitKey =
  | 'male'
  | 'female'
  | 'hair_black'
  | 'hair_blonde'
  | 'hair_brown'
  | 'hair_white_bald'
  | 'glasses'
  | 'hat'
  | 'beard'
  | 'earrings'
  | 'big_smile';

export interface GwQuickQuestion {
  key: GwTraitKey;
  icon: string;
  label: () => string;
  test: (c: GuessWhoCharacter) => boolean;
}

export const GUESS_WHO_CHARACTERS: readonly GuessWhoCharacter[] = [
  // === 12 Male Characters ===
  {
    id: 'amin',
    nameZh: '阿明',
    nameId: 'Amin',
    gender: 'male',
    hairColor: 'black',
    hairStyle: 'short',
    glasses: false,
    hat: true,
    hatStyle: 'cap',
    hatColor: '#d9534f',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f2c29b',
    shirt: '#4a7fb5',
    bg: '#34495e',
  },
  {
    id: 'budi',
    nameZh: '布迪',
    nameId: 'Budi',
    gender: 'male',
    hairColor: 'black',
    hairStyle: 'spiky',
    glasses: true,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: true,
    beardStyle: 'mustache',
    bigSmile: false,
    skin: '#dfa67b',
    shirt: '#5c8a58',
    bg: '#2c3e35',
  },
  {
    id: 'chen',
    nameZh: '阿陈',
    nameId: 'Chen',
    gender: 'male',
    hairColor: 'black',
    hairStyle: 'short',
    glasses: true,
    hat: true,
    hatStyle: 'beanie',
    hatColor: '#e08e45',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f5cba7',
    shirt: '#6d5488',
    bg: '#382a45',
  },
  {
    id: 'leo',
    nameZh: '里奥',
    nameId: 'Leo',
    gender: 'male',
    hairColor: 'blonde',
    hairStyle: 'curly',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: true,
    beardStyle: 'full',
    bigSmile: true,
    skin: '#f7d2b4',
    shirt: '#b54d4d',
    bg: '#472c2c',
  },
  {
    id: 'milo',
    nameZh: '麦洛',
    nameId: 'Milo',
    gender: 'male',
    hairColor: 'blonde',
    hairStyle: 'short',
    glasses: true,
    hat: true,
    hatStyle: 'cap',
    hatColor: '#3b82b8',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#f3c7a2',
    shirt: '#3f7d6e',
    bg: '#26423c',
  },
  {
    id: 'sam',
    nameZh: '山姆',
    nameId: 'Sam',
    gender: 'male',
    hairColor: 'blonde',
    hairStyle: 'spiky',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f0bf97',
    shirt: '#c77e3a',
    bg: '#4a3522',
  },
  {
    id: 'rafi',
    nameZh: '拉菲',
    nameId: 'Rafi',
    gender: 'male',
    hairColor: 'brown',
    hairStyle: 'short',
    glasses: false,
    hat: true,
    hatStyle: 'straw',
    hatColor: '#e5c16c',
    earrings: false,
    beard: true,
    beardStyle: 'goatee',
    bigSmile: true,
    skin: '#d99e72',
    shirt: '#3f8a96',
    bg: '#244147',
  },
  {
    id: 'dika',
    nameZh: '迪卡',
    nameId: 'Dika',
    gender: 'male',
    hairColor: 'brown',
    hairStyle: 'curly',
    glasses: true,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#e5b188',
    shirt: '#8f5a4a',
    bg: '#422c26',
  },
  {
    id: 'hugo',
    nameZh: '雨果',
    nameId: 'Hugo',
    gender: 'male',
    hairColor: 'brown',
    hairStyle: 'spiky',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: true,
    beard: true,
    beardStyle: 'full',
    bigSmile: false,
    skin: '#ecc09b',
    shirt: '#536c94',
    bg: '#29354a',
  },
  {
    id: 'bai',
    nameZh: '老白',
    nameId: 'Pak Bai',
    gender: 'male',
    hairColor: 'white_bald',
    hairStyle: 'short',
    glasses: true,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: true,
    beardStyle: 'full',
    bigSmile: true,
    skin: '#efc19c',
    shirt: '#7a5238',
    bg: '#3d2a1f',
  },
  {
    id: 'omar',
    nameZh: '奥马',
    nameId: 'Omar',
    gender: 'male',
    hairColor: 'white_bald',
    hairStyle: 'bald',
    glasses: false,
    hat: true,
    hatStyle: 'beanie',
    hatColor: '#489978',
    earrings: false,
    beard: true,
    beardStyle: 'mustache',
    bigSmile: false,
    skin: '#d4986a',
    shirt: '#9e623f',
    bg: '#422a1d',
  },
  {
    id: 'ken',
    nameZh: '阿健',
    nameId: 'Ken',
    gender: 'male',
    hairColor: 'white_bald',
    hairStyle: 'bald',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: true,
    beard: true,
    beardStyle: 'goatee',
    bigSmile: true,
    skin: '#e0a97e',
    shirt: '#4d6b8a',
    bg: '#263647',
  },

  // === 12 Female Characters ===
  {
    id: 'lin',
    nameZh: '林琳',
    nameId: 'Lin',
    gender: 'female',
    hairColor: 'black',
    hairStyle: 'bob',
    glasses: false,
    hat: true,
    hatStyle: 'beret',
    hatColor: '#c94c65',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f8d7be',
    shirt: '#d97896',
    bg: '#4a2936',
  },
  {
    id: 'ayu',
    nameZh: '阿瑜',
    nameId: 'Ayu',
    gender: 'female',
    hairColor: 'black',
    hairStyle: 'long',
    glasses: true,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#e3ac82',
    shirt: '#4d8c80',
    bg: '#25423d',
  },
  {
    id: 'mei',
    nameZh: '小梅',
    nameId: 'Mei',
    gender: 'female',
    hairColor: 'black',
    hairStyle: 'pigtails',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#f5cfb2',
    shirt: '#c76054',
    bg: '#472521',
  },
  {
    id: 'nana',
    nameZh: '娜娜',
    nameId: 'Nana',
    gender: 'female',
    hairColor: 'blonde',
    hairStyle: 'long',
    glasses: false,
    hat: true,
    hatStyle: 'straw',
    hatColor: '#f0cf75',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f9d8be',
    shirt: '#5899c7',
    bg: '#263f52',
  },
  {
    id: 'chloe',
    nameZh: '可洛',
    nameId: 'Chloe',
    gender: 'female',
    hairColor: 'blonde',
    hairStyle: 'bun',
    glasses: true,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f7d2b2',
    shirt: '#8a62a8',
    bg: '#392847',
  },
  {
    id: 'sari',
    nameZh: '莎莉',
    nameId: 'Sari',
    gender: 'female',
    hairColor: 'blonde',
    hairStyle: 'bob',
    glasses: true,
    hat: true,
    hatStyle: 'beret',
    hatColor: '#5287c7',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#efc09b',
    shirt: '#d18845',
    bg: '#47301b',
  },
  {
    id: 'putri',
    nameZh: '普蒂',
    nameId: 'Putri',
    gender: 'female',
    hairColor: 'brown',
    hairStyle: 'long',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#dfa67c',
    shirt: '#c95f86',
    bg: '#472432',
  },
  {
    id: 'hana',
    nameZh: '花花',
    nameId: 'Hana',
    gender: 'female',
    hairColor: 'brown',
    hairStyle: 'bob',
    glasses: true,
    hat: true,
    hatStyle: 'beanie',
    hatColor: '#d96c87',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#f5ccb0',
    shirt: '#5a946a',
    bg: '#263d2d',
  },
  {
    id: 'tina',
    nameZh: '蒂娜',
    nameId: 'Tina',
    gender: 'female',
    hairColor: 'brown',
    hairStyle: 'pigtails',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#edc09c',
    shirt: '#bf8541',
    bg: '#422f1a',
  },
  {
    id: 'yuna',
    nameZh: '悠娜',
    nameId: 'Yuna',
    gender: 'female',
    hairColor: 'white_bald',
    hairStyle: 'long',
    glasses: false,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#f8d9c2',
    shirt: '#6972b0',
    bg: '#2c304a',
  },
  {
    id: 'nini',
    nameZh: '妮妮',
    nameId: 'Nini',
    gender: 'female',
    hairColor: 'white_bald',
    hairStyle: 'bun',
    glasses: true,
    hat: false,
    hatStyle: 'none',
    hatColor: '',
    earrings: false,
    beard: false,
    beardStyle: 'none',
    bigSmile: false,
    skin: '#f2c7a5',
    shirt: '#a85a6f',
    bg: '#42232c',
  },
  {
    id: 'lulu',
    nameZh: '露露',
    nameId: 'Lulu',
    gender: 'female',
    hairColor: 'white_bald',
    hairStyle: 'bob',
    glasses: false,
    hat: true,
    hatStyle: 'beret',
    hatColor: '#7c5cbf',
    earrings: true,
    beard: false,
    beardStyle: 'none',
    bigSmile: true,
    skin: '#f7d5bc',
    shirt: '#4c9994',
    bg: '#22403e',
  },
];

export const GUESS_WHO_BY_ID: Record<string, GuessWhoCharacter> = Object.fromEntries(
  GUESS_WHO_CHARACTERS.map((c) => [c.id, c])
);

export const GUESS_WHO_QUICK_QUESTIONS: readonly GwQuickQuestion[] = [
  {
    key: 'male',
    icon: '👦',
    label: () => tx('是男生吗？', 'Laki-laki?'),
    test: (c) => c.gender === 'male',
  },
  {
    key: 'female',
    icon: '👧',
    label: () => tx('是女生吗？', 'Perempuan?'),
    test: (c) => c.gender === 'female',
  },
  {
    key: 'hair_black',
    icon: '🖤',
    label: () => tx('黑头发吗？', 'Rambut hitam?'),
    test: (c) => c.hairColor === 'black',
  },
  {
    key: 'hair_blonde',
    icon: '💛',
    label: () => tx('黄头发吗？', 'Rambut pirang?'),
    test: (c) => c.hairColor === 'blonde',
  },
  {
    key: 'hair_brown',
    icon: '🤎',
    label: () => tx('棕头发吗？', 'Rambut cokelat?'),
    test: (c) => c.hairColor === 'brown',
  },
  {
    key: 'hair_white_bald',
    icon: '🤍',
    label: () => tx('白发或光头吗？', 'Putih / botak?'),
    test: (c) => c.hairColor === 'white_bald',
  },
  {
    key: 'glasses',
    icon: '👓',
    label: () => tx('戴眼镜吗？', 'Pakai kacamata?'),
    test: (c) => c.glasses,
  },
  {
    key: 'hat',
    icon: '🧢',
    label: () => tx('戴帽子吗？', 'Pakai topi?'),
    test: (c) => c.hat,
  },
  {
    key: 'beard',
    icon: '🧔',
    label: () => tx('有胡子吗？', 'Punya kumis/jenggot?'),
    test: (c) => c.beard,
  },
  {
    key: 'earrings',
    icon: '✨',
    label: () => tx('戴耳环吗？', 'Pakai anting?'),
    test: (c) => c.earrings,
  },
  {
    key: 'big_smile',
    icon: '😄',
    label: () => tx('笑容明显吗？', 'Senyum lebar?'),
    test: (c) => c.bigSmile,
  },
];

export function getGwCharName(c: GuessWhoCharacter): string {
  return tx(c.nameZh, c.nameId);
}

export function getGwCharTraitBadges(c: GuessWhoCharacter): string[] {
  const out: string[] = [];
  out.push(c.gender === 'male' ? tx('男', 'Pria') : tx('女', 'Wanita'));
  if (c.hairStyle === 'bald') {
    out.push(tx('光头', 'Botak'));
  } else if (c.hairColor === 'black') {
    out.push(tx('黑发', 'Hitam'));
  } else if (c.hairColor === 'blonde') {
    out.push(tx('黄发', 'Pirang'));
  } else if (c.hairColor === 'brown') {
    out.push(tx('棕发', 'Cokelat'));
  } else {
    out.push(tx('白发', 'Putih'));
  }
  if (c.glasses) out.push(tx('眼镜', 'Kacamata'));
  if (c.hat) out.push(tx('帽子', 'Topi'));
  if (c.beard) out.push(tx('胡子', 'Kumis'));
  if (c.earrings) out.push(tx('耳环', 'Anting'));
  if (c.bigSmile) out.push(tx('大笑', 'Senyum'));
  return out;
}

/**
 * Matches free-text Chinese/Indonesian question strings to a trait for solo AI answers.
 */
export function inferTraitFromFreeText(raw: string): GwTraitKey | null {
  const s = raw.toLowerCase();
  if (/(男|先生|哥|弟|叔|爷|laki|pria|cowok|male|boy|man)/.test(s)) return 'male';
  if (/(女|小姐|姐|妹|婆|perempuan|wanita|cewek|female|girl|woman)/.test(s)) return 'female';
  if (/(黑发|黑头|rambut hitam|hitam)/.test(s)) return 'hair_black';
  if (/(黄发|金发|黄头|pirang|kuning|blonde)/.test(s)) return 'hair_blonde';
  if (/(棕发|褐发|咖啡|棕头|cokelat|coklat|brown)/.test(s)) return 'hair_brown';
  if (/(白发|银发|光头|秃|putih|botak|white|bald)/.test(s)) return 'hair_white_bald';
  if (/(眼镜|墨镜|kacamata|glasses)/.test(s)) return 'glasses';
  if (/(帽|头饰|贝雷|草帽|topi|hat|cap)/.test(s)) return 'hat';
  if (/(胡子|胡须|络腮|kumis|jenggot|beard|mustache)/.test(s)) return 'beard';
  if (/(耳环|耳钉|耳坠|anting|earring)/.test(s)) return 'earrings';
  if (/(笑|露齿|开心|大笑|senyum|smile)/.test(s)) return 'big_smile';
  return null;
}

function hairPalette(hc: GwHairColor): { main: string; hi: string; dark: string } {
  switch (hc) {
    case 'black':
      return { main: '#242029', hi: '#413b4d', dark: '#120f17' };
    case 'blonde':
      return { main: '#f2c84b', hi: '#ffe785', dark: '#c29225' };
    case 'brown':
      return { main: '#7a492c', hi: '#a36842', dark: '#4d2b18' };
    case 'white_bald':
      return { main: '#e6ebf2', hi: '#ffffff', dark: '#b5bfcc' };
  }
}

/**
 * Generates a crisp 16×16 procedural pixel-art SVG avatar for each character.
 * Every trait (hair color/bald, glasses, hat, earrings, beard, smile) is unmistakably drawn!
 */
export function renderGuessWhoAvatarSvg(c: GuessWhoCharacter): string {
  const hp = hairPalette(c.hairColor);
  const rects: string[] = [];
  const px = (x: number, y: number, w: number, h: number, fill: string) => {
    rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);
  };

  // Warm backdrop
  px(0, 0, 16, 16, c.bg);
  // Subtle pixel frame highlight
  px(0, 0, 16, 1, 'rgba(255,240,200,0.14)');
  px(0, 15, 16, 1, 'rgba(0,0,0,0.28)');

  // Back hair layer (for long / bob / pigtails)
  if (c.hairStyle === 'long') {
    px(2, 4, 12, 11, hp.dark);
    px(3, 4, 10, 10, hp.main);
  } else if (c.hairStyle === 'bob') {
    px(3, 4, 10, 8, hp.main);
    px(2, 6, 1, 5, hp.dark);
    px(13, 6, 1, 5, hp.dark);
  } else if (c.hairStyle === 'pigtails') {
    px(1, 6, 2, 7, hp.main);
    px(13, 6, 2, 7, hp.main);
    px(2, 6, 1, 1, '#ff7a90');
    px(13, 6, 1, 1, '#ff7a90');
  } else if (c.hairStyle === 'bun') {
    px(6, 1, 4, 3, hp.main);
    px(7, 1, 2, 1, hp.hi);
  }

  // Shoulders & shirt
  px(3, 13, 10, 3, c.shirt);
  px(6, 12, 4, 2, c.skin); // neck
  px(5, 13, 6, 1, 'rgba(255,255,255,0.22)'); // collar accent

  // Ears
  px(3, 7, 1, 3, c.skin);
  px(12, 7, 1, 3, c.skin);

  // Face oval
  px(4, 4, 8, 8, c.skin);
  px(5, 12, 6, 1, c.skin);

  // Rosy cheeks (subtler on male, brighter on female)
  const cheek = c.gender === 'female' ? 'rgba(242,118,132,0.42)' : 'rgba(218,120,104,0.22)';
  px(4, 9, 1, 1, cheek);
  px(11, 9, 1, 1, cheek);

  // Top & side hair (skipped for bald)
  if (c.hairStyle === 'bald') {
    // Shiny bald highlight!
    px(6, 4, 2, 1, 'rgba(255,255,255,0.52)');
    px(5, 5, 1, 1, 'rgba(255,255,255,0.34)');
  } else if (c.hairStyle === 'spiky') {
    px(4, 2, 8, 3, hp.main);
    px(5, 1, 2, 1, hp.main);
    px(9, 1, 2, 1, hp.main);
    px(6, 2, 3, 1, hp.hi);
    px(4, 5, 1, 2, hp.main);
    px(11, 5, 1, 2, hp.main);
  } else if (c.hairStyle === 'curly') {
    px(3, 2, 10, 3, hp.main);
    px(3, 4, 2, 3, hp.main);
    px(11, 4, 2, 3, hp.main);
    px(5, 2, 2, 1, hp.hi);
    px(9, 2, 2, 1, hp.hi);
  } else if (c.hairStyle === 'short') {
    px(4, 3, 8, 2, hp.main);
    px(5, 3, 4, 1, hp.hi);
    px(4, 5, 1, 2, hp.main);
    px(11, 5, 1, 2, hp.main);
  } else {
    // Female bangs (bob / long / pigtails / bun)
    px(4, 3, 8, 2, hp.main);
    px(4, 5, 2, 1, hp.main);
    px(10, 5, 2, 1, hp.main);
    px(6, 3, 4, 1, hp.hi);
  }

  // Eyes & eyebrows
  const browColor = c.hairStyle === 'bald' ? '#634d3e' : hp.dark;
  px(5, 6, 2, 1, browColor);
  px(9, 6, 2, 1, browColor);
  px(5, 7, 2, 2, '#1d1824');
  px(9, 7, 2, 2, '#1d1824');
  // Eye sparkle
  px(5, 7, 1, 1, '#ffffff');
  px(9, 7, 1, 1, '#ffffff');
  // Subtle eyelashes for female
  if (c.gender === 'female') {
    px(4, 7, 1, 1, '#2b202e');
    px(11, 7, 1, 1, '#2b202e');
  }

  // Glasses (distinct bold frame + pale cyan lens glint!)
  if (c.glasses) {
    const frame = '#1e1924';
    px(4, 6, 4, 1, frame);
    px(8, 6, 4, 1, frame);
    px(4, 9, 4, 1, frame);
    px(8, 9, 4, 1, frame);
    px(4, 7, 1, 2, frame);
    px(7, 7, 2, 1, frame);
    px(11, 7, 1, 2, frame);
    px(5, 7, 2, 2, 'rgba(130,224,255,0.28)');
    px(9, 7, 2, 2, 'rgba(130,224,255,0.28)');
  }

  // Beard / Mustache (drawn clearly in hair/dark brown tone)
  if (c.beard) {
    const bCol = c.hairStyle === 'bald' ? '#4a372a' : hp.dark;
    const bMid = c.hairStyle === 'bald' ? '#664c3b' : hp.main;
    if (c.beardStyle === 'mustache') {
      px(5, 9, 6, 1, bCol);
      px(4, 10, 2, 1, bCol);
      px(10, 10, 2, 1, bCol);
    } else if (c.beardStyle === 'goatee') {
      px(6, 11, 4, 2, bCol);
      px(7, 12, 2, 1, bMid);
    } else if (c.beardStyle === 'full') {
      px(4, 9, 1, 3, bCol);
      px(11, 9, 1, 3, bCol);
      px(5, 11, 6, 2, bCol);
      px(6, 12, 4, 1, bMid);
      px(5, 9, 6, 1, bCol);
    }
  }

  // Mouth: Big bright white-teeth smile vs calm small mouth
  if (c.bigSmile) {
    px(6, 10, 4, 2, '#9e323c');
    px(6, 10, 4, 1, '#fffdf5'); // bright pixel teeth!
  } else {
    px(7, 10, 2, 1, '#8c4d45');
  }

  // Earrings (bright golden/diamond studs clearly visible at earlobes)
  if (c.earrings) {
    px(2, 9, 2, 2, '#ffd859');
    px(12, 9, 2, 2, '#ffd859');
    px(2, 9, 1, 1, '#fff9d6');
    px(12, 9, 1, 1, '#fff9d6');
  }

  // Hat (drawn on top of hair, super unmistakable!)
  if (c.hat) {
    if (c.hatStyle === 'cap') {
      px(3, 1, 10, 3, c.hatColor);
      px(3, 3, 12, 1, '#241c24'); // visor brim
      px(6, 1, 4, 1, 'rgba(255,255,255,0.3)');
    } else if (c.hatStyle === 'beanie') {
      px(6, 0, 4, 1, '#fff5d6'); // pom-pom
      px(3, 1, 10, 3, c.hatColor);
      px(3, 3, 10, 1, 'rgba(0,0,0,0.25)'); // ribbed cuff
    } else if (c.hatStyle === 'beret') {
      px(7, 0, 2, 1, c.hatColor);
      px(2, 1, 11, 3, c.hatColor);
      px(3, 3, 10, 1, 'rgba(0,0,0,0.22)');
    } else if (c.hatStyle === 'straw') {
      px(4, 1, 8, 2, c.hatColor);
      px(1, 3, 14, 1, c.hatColor); // wide sun brim
      px(4, 2, 8, 1, '#d9534f'); // red ribbon band
    }
  }

  return `<svg class="gw-pixel-svg" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`;
}
