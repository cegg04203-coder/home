import type { FloorId } from './types';

export type AppLang = 'zh' | 'id' | 'bi';

const LANG_STORAGE_KEY = 'villa_150_lang';

let currentLang: AppLang = loadStoredLang();

function loadStoredLang(): AppLang {
  try {
    const raw = localStorage.getItem(LANG_STORAGE_KEY);
    if (raw === 'id' || raw === 'bi' || raw === 'zh') return raw;
  } catch {
    // ignore storage errors
  }
  return 'zh';
}

export function getAppLang(): AppLang {
  return currentLang;
}

export function applyLangBodyClass(lang: AppLang = currentLang): void {
  if (typeof document === 'undefined') return;
  document.body.dataset.lang = lang;
  document.body.classList.toggle('lang-id', lang === 'id');
  document.body.classList.toggle('lang-bi', lang === 'bi');
}

export function setAppLang(lang: AppLang): void {
  currentLang = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  applyLangBodyClass(lang);
}

/**
 * Pick localized text:
 * - 'zh': Chinese
 * - 'id': Bahasa Indonesia
 * - 'bi': Chinese + Indonesian bilingual
 */
export function tx(zh: string, id: string, sep = ' · '): string {
  if (currentLang === 'zh') return zh;
  if (currentLang === 'id') return id;
  return `${zh}${sep}${id}`;
}

export function formatFloorName(floor: FloorId): string {
  const map: Record<string | number, [string, string]> = {
    b1: ['B1 地下室', 'B1 Basemen'],
    1: ['1F 客厅', '1F Ruang Tamu'],
    2: ['2F 主卧画廊', '2F Kamar & Galeri'],
    3: ['3F 阁楼露台', '3F Loteng & Teras'],
    4: ['4F 露台泳池', '4F Kolam & Kamar Mandi'],
    yard: ['庭院花房', 'Taman & Kaca'],
    lake: ['湖畔林地', 'Danau & Hutan'],
  };
  const [zh, id] = map[floor] ?? map[1];
  return tx(zh, id, ' / ');
}

export const FISH_NAME_ID: Record<string, { name: string; desc: string }> = {
  crucian: { name: 'Ikan Mas Perak', desc: 'Penghuni setia tepi danau yang meniup gelembung kecil.' },
  minnow: { name: 'Ikan Wader Sungai', desc: 'Berenang lincah seperti kilatan perak di bawah dermaga.' },
  shrimp: { name: 'Udang Kristal', desc: 'Udang kecil bening dengan kumis panjang yang lucu.' },
  loach: { name: 'Ikan Lele Kecil', desc: 'Licin dan lincah, lebih aktif saat hujan turun.' },
  perch: { name: 'Ikan Kakap Danau', desc: 'Siripnya bergaris cantik, tenaganya lumayan kuat!' },
  catfish: { name: 'Ikan Patin Kumis', desc: 'Suka bersembunyi santai di bawah bayangan dermaga.' },
  puffer: { name: 'Ikan Buntal Lucu', desc: 'Langsung menggembung bulat menggemaskan saat tertangkap!' },
  goldfish: { name: 'Ikan Koki Merah', desc: 'Sirip ekornya berkibar indah seperti senja di danau.' },
  koi: { name: 'Ikan Koi Keberuntungan', desc: 'Sisiknya berkilau jingga keemasan, pembawa hoki!' },
  rainbow_trout: { name: 'Ikan Trout Pelangi', desc: 'Berkilau warna pelangi lembut di air dalam yang sejuk.' },
  cherry_salmon: { name: 'Salmon Sakura', desc: 'Berkilau merah muda, paling sering menyambar saat senja.' },
  lantern_fish: { name: 'Ikan Lentera', desc: 'Kepalanya bercahaya lembut bagai lentera kecil di malam hari.' },
  moon_jelly: { name: 'Ubur-ubur Bulan', desc: 'Mengapung lembut di tengah danau malam dengan sinar rembulan.' },
  golden_arowana: { name: 'Arwana Emas', desc: 'Penguasa danau legendaris bersisik emas berkilauan!' },
  frost_sturgeon: { name: 'Sturgeon Salju', desc: 'Ikan purba air dalam yang muncul di malam bersalju.' },
  starlight_koi: { name: 'Raja Koi Bintang', desc: 'Koi legendaris yang memantulkan cahaya galaksi malam!' },
};

export const PIG_DREAM_LINES_ID: string[] = [
  'Zzz… bermimpi menemukan truffle hitam raksasa di taman 🍄💤',
  'Mmm… kue stroberi krimnya manis sekali 🍰💤',
  'Zzz… kucing oranye jangan tarik selimutku ya… 🧡💤',
  'Oink… ikan-ikan di dermaga melambai padaku 🐟💤',
  'Huhu… hari ini bermain lumpur seru sekali 🫧💤',
  'Zzz… ada banyak kotak hadiah wortel di bawah pohon Natal 🥕🎄',
  'Zzz… apakah awan lembut rasanya seperti marshmallow… ☁️💤',
  'Oink… aku detektif babi dengan penciuman terbaik di vila 👃💤',
  'Mmm… ubi panggangnya hangat dan harum sekali 🍠💤',
  'Zzz… ingin terus tinggal bersama di vila kayu hangat ini… 💕💤',
];

export const HUD_TEXT = {
  follow: () => tx('跟随', 'Ikuti'),
  following: () => tx('跟随中', 'Mengikuti'),
  wardrobe: () => tx('衣帽间', 'Busana'),
  scenicOn: () => tx('纯享', 'Pemandangan'),
  scenicOff: () => tx('恢复HUD', 'Tampilkan HUD'),
  interact: () => tx('交互', 'Interaksi'),
  chat: () => tx('聊天', 'Obrolan'),
  emote: () => tx('表情', 'Emote'),
  roomModalTitle: () => tx('联机房间与小屋存档', 'Ruang & Simpanan Vila'),
  bathrobeOn: () => tx('已换上白色浴袍，暖呼呼的～', 'Sudah memakai jubah mandi putih yang hangat~'),
  bathrobeOff: () => tx('已脱下浴袍，换回原本穿搭', 'Sudah melepas jubah mandi dan kembali ke pakaian semula'),
  poolEnter: () => tx('噗通～走进温润清澈的泳池啦！', 'Byur~ Masuk ke kolam atap yang jernih!'),
  poolExit: () => tx('已从泳池上岸，记得披条毛巾哦', 'Sudah naik dari kolam, jangan lupa handuk ya'),
  tubSoak: () => tx('泡进桧木热水池，浑身都放松下来了 🫧', 'Berendam di bak hinoki hangat, rileks sekali 🫧'),
  juiceSip: () => tx('喝了一口冰镇果饮，酸甜清爽 🍹', 'Menyeruput jus dingin yang segar 🍹'),
  loungerRest: () => tx('躺在露台躺椅吹着微风喝果汁，好治愈～', 'Bersantai di kursi malas teras sambil minum jus~'),
};
