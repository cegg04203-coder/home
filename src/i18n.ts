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
    0: ['B1 红砖酒窖', 'B1 Ruang Bawah Tanah'],
    b1: ['B1 红砖酒窖', 'B1 Ruang Bawah Tanah'],
    1: ['1F 客厅', '1F Ruang Tamu'],
    2: ['2F 森系主卧书房', '2F Kamar & Ruang Baca'],
    3: ['3F 星空艺术阁楼', '3F Loteng Seni Bintang'],
    4: ['4F 健身房与阳台泳池', '4F Gym & Kolam Balkon'],
    yard: ['庭院花房', 'Taman & Kaca'],
    lake: ['湖畔林地', 'Danau & Hutan'],
    road: ['竞速大道', 'Jalan Pantai'],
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
  betta_cupang: { name: 'Ikan Cupang', desc: 'Ikan hias sirip indah yang sangat populer di Nusantara.' },
  clownfish_badut: { name: 'Ikan Badut', desc: 'Ikan kecil bergaris oranye putih yang ceria dan lincah.' },
  datz_tiger: { name: 'Ikan Datz', desc: 'Ikan harimau emas bergaris hitam khas Kalimantan & Sumatra!' },
  blue_angel: { name: 'Ikan Angel Biru', desc: 'Ikan tropis biru keemasan yang anggun dan gesit.' },
  lionfish_lepu: { name: 'Ikan Lepu Ayam', desc: 'Ikan bersirip kipas megah dengan tarikan yang kuat!' },
  grouper_kerapu: { name: 'Ikan Kerapu', desc: 'Ikan karang tangguh kebanggaan perairan Nusantara.' },
  super_red_arowana: { name: 'Arwana Super Red', desc: 'Arwana merah legendaris dari Sungai Kapuas, Kalimantan Barat!' },
  bali_mola: { name: 'Ikan Mola-mola', desc: 'Ikan matahari raksasa ikonik perairan Nusa Penida, Bali!' },
  arapaima: { name: 'Arapaima', desc: 'Ikan air tawar raksasa purba dengan tenaga luar biasa!' },
  blacktip_shark: { name: 'Hiu Karang', desc: 'Hiu sirip hitam gesit yang menguji ketangkasan memancingmu!' },
  yellowfin_tuna: { name: 'Tuna Sirip Kuning', desc: 'Perenang super cepat bersirip kuning emas dari perairan dalam!' },
};

export const PIG_DREAM_LINES_ID: string[] = [
  'Zzz… bermimpi menemukan truffle hitam raksasa di taman 🍄💤',
  'Mmm… kue stroberi krimnya manis sekali 🍰💤',
  'Zzz… kucing oranye jangan tarik selimutku ya… 🧡💤',
  'Oink… ikan-ikan di dermaga melambai padaku 🐟💤',
  'Huhu… hari ini bermain lumpur seru sekali 🫧💤',
  'Zzz… bermimpi menemukan kebun wortel raksasa di taman 🥕🌿',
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
  poolEnter: () => tx('噗通～走进悬挑玻璃阳台泳池啦！', 'Byur~ Masuk ke kolam balkon gantung yang jernih!'),
  poolExit: () => tx('已从悬挑泳池上岸，擦擦水珠吧', 'Sudah naik dari kolam balkon, jangan lupa handuk ya'),
  tubSoak: () => tx('泡进桧木热水池，浑身都放松下来了 🫧', 'Berendam di bak hinoki hangat, rileks sekali 🫧'),
  juiceSip: () => tx('喝了一口冰镇能量果饮，酸甜清爽 🍹', 'Menyeruput jus dingin segar 🍹'),
  loungerRest: () => tx('躺在悬挑阳台躺椅吹着高空微风，好治愈～', 'Bersantai di kursi malas balkon sambil menikmati angin~'),
  gymSquat: () => tx('🏋️ 深蹲 +1 · 力量拉满！', '🏋️ Squat +1 · Tenaga penuh!'),
  gymDumbbell: () => tx('💪 哑铃弯举 · 组间休息', '💪 Angkat dumbbell · Istirahat set'),
  gymPullup: () => tx('💪 引体向上 +1！核心稳稳的', '💪 Pull-up +1! Kuat sekali'),
  gymTreadmill: () => tx('🏃 跑步机冲刺 · 燃脂挥汗中！', '🏃 Lari di treadmill · Bakar kalori!'),
  gymKettlebell: () => tx('🔥 壶铃摆荡 +10 · 全身燃起来！', '🔥 Kettlebell swing +10 · Semangat!'),
  gymYoga: () => tx('🧘 瑜伽垫拉伸放松 · 深呼吸～', '🧘 Peregangan di matras yoga · Tarik napas~'),
  gymHydrate: () => tx('💧 喝口运动水壶补水，毛巾擦擦汗～', '💧 Minum air & lap keringat dengan handuk~'),
  gymEquipSquat: () => tx('黑色深蹲架', 'Rak Squat Hitam'),
  gymEquipDumbbell: () => tx('双层哑铃架', 'Rak Dumbbell 2 Tingkat'),
  gymEquipPullup: () => tx('引体向上单杠', 'Palang Pull-up'),
  gymEquipTreadmill: () => tx('智能跑步机', 'Treadmill Pintar'),
  gymEquipKettlebell: () => tx('铸铁壶铃区', 'Area Kettlebell'),
  gymEquipYoga: () => tx('瑜伽垫', 'Matras Yoga'),
  gymEquipCabinet: () => tx('运动水壶与毛巾边柜', 'Meja Botol & Handuk Gym'),
  gymMemoryBtn: () => tx('健身记忆卡片', 'Kartu Memori Gym'),
  gymThemeLabel: () => tx('💪 健身房', '💪 Gym'),
  hideSeekBtn: () => tx('捉迷藏', 'Petak Umpet'),
  gamesHubBtn: () => tx('小游戏', 'Mini Game'),
  gameRoomBtn: () => tx('游戏室', 'Ruang Game'),
  sateYardBtn: () => tx('烤沙爹战', 'Bakar Sate'),
  roadBtn: () => tx('竞速大道', 'Jalan Pantai'),
  scooterRaceBtn: () => tx('小摩托冲刺', 'Balap Motor'),
  scooterPaintBtn: () => tx('更换涂装', 'Ganti Warna'),
  pillowDuelBtn: () => tx('枕头大乱斗', 'Perang Bantal'),
  viewToggle2D3D: (is3d: boolean) => (is3d ? tx('3D · 切2D', '3D · Ke 2D') : tx('2D / 3D', '2D / 3D')),
  cam3dSandbox: () => tx('俯视沙盘', 'Diorama'),
  cam3dFollow: () => tx('跟随视角', 'Ikuti'),
  cam3dCollapsed: () => tx('视角', 'Kamera'),
};

export const PARTY_TEXT = {
  hubTitle: () => tx('🎮 双人联机小游戏大厅', '🎮 Pusat Mini Game 1v1'),
  hubDesc: () => tx('选择一款小游戏立即开局，支持 1v1 联机同步与单人热身！', 'Pilih mini game untuk mabar 1v1 online atau latihan solo!'),
  catBoard: () => tx('♟️ 棋牌对弈', '♟️ Permainan Papan'),
  catWord: () => tx('💬 默契与文字', '💬 Kompak & Kata'),
  catAction: () => tx('⚔️ 动作与派对', '⚔️ Aksi & Pesta'),
  catStory: () => tx('🕯️ 剧情解密', '🕯️ Misteri Cerita'),
  playAgain: () => tx('🔄 再来一局', '🔄 Main Lagi'),
  exitGame: () => tx('退出返回别墅', 'Keluar ke Vila'),
  onlineTag: (partner: string) => tx(`🟢 1v1 联机中 · 对手：${partner}`, `🟢 Online 1v1 · Lawan: ${partner}`),
  reconnectingTag: () => tx('🟠 网络重连中… 已保留对局进度', '🟠 Menyambung ulang… Progres aman'),
  soloTag: () => tx('🏡 单人练习模式（联机后自动 1v1）', '🏡 Mode Solo (Otomatis 1v1 saat mabar)'),
  startMatch: () => tx('🚀 开始对局', '🚀 Mulai Main'),
  waitingPartner: () => tx('⏳ 等待伙伴操作…', '⏳ Menunggu partner…'),
  yourTurn: () => tx('✨ 轮到你行动！', '✨ Giliranmu!'),
  youWin: () => tx('🏆 恭喜你获胜！', '🏆 Selamat, Kamu Menang!'),
  partnerWin: (name: string) => tx(`🎉 ${name} 获胜啦！`, `🎉 ${name} Menang!`),
  drawTitle: () => tx('🤝 势均力敌 · 平局！', '🤝 Seri! Sama Kuat!'),

  // 1. Snakes & Ladders
  snakesTitle: () => tx('🎲 经典蛇梯棋', '🎲 Ular Tangga'),
  snakesSub: () => tx('掷骰攀梯躲小蛇，率先登顶获胜！', 'Lempar dadu, naik tangga & hindari ular!'),
  snakesRoll: () => tx('🎲 掷骰子', '🎲 Lempar Dadu'),
  snakesRolling: () => tx('🎲 骰子滚动中…', '🎲 Mengocok dadu…'),
  snakesBoard6: () => tx('6×6 紧凑盘（1~36）', '6×6 Ringkas (1~36)'),
  snakesBoard8: () => tx('8×8 进阶盘（1~64）', '8×8 Klasik (1~64)'),
  snakesLadderHit: (from: number, to: number) => tx(`🪜 踩到木梯！从 ${from} 攀升至 ${to}！`, `🪜 Naik tangga dari ${from} ke ${to}!`),
  snakesSnakeHit: (from: number, to: number) => tx(`🐍 踩到小蛇！从 ${from} 滑落至 ${to}～`, `🐍 Kena ular! Meluncur dari ${from} ke ${to}~`),

  // 2. Gobblet Tic-Tac-Toe
  gobbletTitle: () => tx('⭕ 套娃井字棋', '⭕ Gobblet Tic-Tac-Toe'),
  gobbletSub: () => tx('大棋子可吞噬中小棋子，率先三连即胜！', 'Bidak besar bisa menelan yang kecil, 3 beruntun menang!'),
  gobbletRule: () => tx('点击己方备用棋子或场上露出的最外层棋子，再点目标格子落子/吞噬', 'Pilih bidakmu (cadangan atau teratas di papan), lalu ketuk kotak tujuan'),
  gobbletLarge: () => tx('大', 'B'),
  gobbletMid: () => tx('中', 'S'),
  gobbletSmall: () => tx('小', 'K'),

  // 3. Would You Rather
  wyrTitle: () => tx('⚡ 默契二选一', '⚡ Pilih Mana (Would You Rather)'),
  wyrSub: () => tx('双盲锁定选择，5 题测出你们的灵魂默契度！', 'Pilih diam-diam A/B, 5 soal uji kekompakan kalian!'),
  wyrLockedSelf: () => tx('✅ 你已锁定选择，等待伙伴…', '✅ Pilihanmu terkunci, menunggu partner…'),
  wyrPartnerDone: () => tx('✅ 对方已选择', '✅ Partner sudah memilih'),
  wyrPartnerThinking: () => tx('🤔 对方思考中…', '🤔 Partner berpikir…'),
  wyrMatchYes: () => tx('💘 灵魂同频！选的一模一样！', '💘 Kompak banget! Pilihan sama persis!'),
  wyrMatchNo: () => tx('😆 哈哈各有所爱！互补也很甜～', '😆 Beda pilihan! Saling melengkapi~'),
  wyrNextQ: () => tx('下一题 →', 'Soal Berikutnya →'),
  wyrViewResult: () => tx('✨ 查看默契度报告', '✨ Lihat Skor Kekompakan'),
  wyrScoreLabel: () => tx('本局灵魂默契度', 'Tingkat Kekompakan'),

  // 4. Courtyard Sate Grill Rhythm
  sateTitle: () => tx('🔥 庭院烤沙爹节奏战', '🔥 Bakar Sate Ritme'),
  sateSub: () => tx('30 秒限时翻串刷花生酱！金黄完美 +2，烤糊 -1', '30 detik! Angkat saat kuning keemasan +2, gosong -1'),
  sateStageRaw: () => tx('生肉', 'Mentah'),
  sateStageWarm: () => tx('微熟', 'Setengah'),
  sateStageGolden: () => tx('✨ 金黄完美!', '✨ Sempurna!'),
  sateStageBurnt: () => tx('💀 烤糊啦', '💀 Gosong'),
  sateStartBtn: () => tx('🔥 开火烤沙爹（30s）', '🔥 Mulai Bakar Sate (30d)'),

  // 5. Word Chain (Sambung Kata)
  wcTitle: () => tx('🔤 尾字接龙', '🔤 Sambung Kata'),
  wcSub: () => tx('12 秒限时接龙，禁止重复，先扣完 3 颗心落败！', '12 detik per giliran, dilarang ulang kata, 3 nyawa!'),
  wcModeZh: () => tx('🇨🇳 中文末字接龙', '🇨🇳 Mode Mandarin'),
  wcModeId: () => tx('🇮🇩 印尼语末字母接龙', '🇮🇩 Mode Bahasa Indonesia'),
  wcNeedStartZh: (ch: string) => tx(`请以「${ch}」开头接龙`, `Mulai dengan huruf "${ch}"`),
  wcNeedStartId: (ch: string) => tx(`请以字母「${ch.toUpperCase()}」开头接龙`, `Mulai dengan huruf "${ch.toUpperCase()}"`),
  wcPlaceholderZh: () => tx('输入 2~8 字中文词…', 'Ketik kata Mandarin…'),
  wcPlaceholderId: () => tx('输入印尼语单词…', 'Ketik kata Bahasa Indonesia…'),
  wcSubmit: () => tx('接龙!', 'Kirim!'),
  wcDupErr: () => tx('⚠️ 这个词本局已经用过啦！', '⚠️ Kata ini sudah dipakai!'),
  wcWrongStart: (ch: string) => tx(`❌ 必须以「${ch}」开头！`, `❌ Harus diawali "${ch}"!`),
  wcTimeout: (name: string) => tx(`⏰ ${name} 超时未接龙，扣除 1 颗心！`, `⏰ ${name} kehabisan waktu, -1 ❤️!`),

  // Tabletop shared
  exitTabletop: () => tx('↩ 退出牌桌', '↩ Keluar Meja'),
  partnerThinking: () => tx('💭 思考中…', '💭 Berpikir…'),
  loungeReady: () => tx('就座对弈中', 'Siap Bermain'),
  loungeLocked: () => tx('✅ 已锁定', '✅ Terkunci'),
  loungeThemeEmerald: () => tx('墨绿绒布', 'Beludru Zamrud'),
  loungeThemeMidnight: () => tx('午夜深蓝', 'Biru Malam'),
  loungeThemeBurgundy: () => tx('暗酒红', 'Merah Anggur'),
  loungeAvatarTip: () => tx('点击上传对手头像（本地生效）', 'Ketuk untuk pasang foto lawan'),
  memTabletopTitle: () => tx('🃏 面对面翻牌记忆', '🃏 Kartu Memori Tatap Muka'),
  memNewGame: () => tx('洗牌开新局', 'Acak Baru'),
  memPracticePartner: () => tx('练习伙伴', 'Partner Latihan'),

  // 6. Bomb Grid (3x3 Blind Minefield)
  bombTitle: () => tx('💣 九宫格盲埋雷', '💣 Tebak Bom'),
  bombSub: () => tx('双盲秘密埋下 3 颗雷，轮流翻牌避开炸弹！', 'Tanam 3 bom diam-diam, buka kartu bergantian!'),
  bombPhasePlant: () => tx('🕵️ 阶段一：暗中埋雷', '🕵️ Fase 1: Tanam Bom'),
  bombPhaseFlip: () => tx('🃏 阶段二：轮流翻牌博弈', '🃏 Fase 2: Buka Kartu'),
  bombPhaseEnd: () => tx('🏁 对局结算', '🏁 Hasil Akhir'),
  bombConfirmBtn: () => tx('✅ 确认布置', '✅ Siap'),
  bombConfirmedBtn: () => tx('⏳ 已就绪 · 等对方…', '⏳ Siap · Menunggu…'),
  bombPickHint: (count: number) =>
    tx(`请秘密点击 3 张牌埋下炸弹（已埋 ${count}/3 · 对方不可见）`, `Pilih 3 kartu untuk bom rahasia (${count}/3 · Tersembunyi)`),
  bombModeOppOnly: () => tx('🛡️ 仅踩对方雷扣血', '🛡️ Hanya Bom Lawan'),
  bombModeAllHurt: () => tx('💥 无差别：自雷也扣血', '💥 Semua Bom Meledak'),
  bombOwnSafeToast: () => tx('😅 呼～这是你自己埋的雷，安全避开！', '😅 Hampir! Itu bommu sendiri, aman!'),
  bombHitBoom: (name: string) => tx(`💥 轰！${name} 踩到炸弹，扣除 1 颗心！`, `💥 BOOM! ${name} kena bom, -1 ❤️!`),
  bombSafePick: (name: string) => tx(`✨ ${name} 翻到安全好物！`, `✨ ${name} buka kartu aman!`),
  bombSmirk: () => tx('😏 嘿嘿，踩中啦！', '😏 Hehe, kena deh!'),
  bombShock: () => tx('😱 糟了！踩雷了！', '😱 Waduh! Kena bom!'),
  bombNice: () => tx('😊 好险好险～', '😊 Aman banget~'),

  // 7. Jalan Pantai & Scooter Dash
  roadZoneTitle: () => tx('🛵 椰林海滨大道与车库', '🛵 Jalan Pantai & Garasi'),
  roadZoneShort: () => tx('🛵 竞速大道', '🛵 Jalan Pantai'),
  scooterTitle: () => tx('🛵 小摩托冲刺', '🛵 Balap Motor'),
  scooterSub: () => tx('500m 椰林海滨 3 车道避障冲刺，吃沙爹攒氮气！', 'Balapan 500m di Jalan Pantai, kumpulkan Sate untuk Nitro!'),
  scooterNitroBtn: () => tx('⚡ 氮气冲刺', '⚡ Nitro'),
  scooterNitroCharging: (pct: number) => tx(`⚡ 氮气 ${pct}%`, `⚡ Nitro ${pct}%`),
  scooterStartSolo: () => tx('🏁 单人冲刺出发', '🏁 Mulai Solo'),
  scooterStart1v1: () => tx('🏁 发起 1v1 竞速', '🏁 Mulai Balap 1v1'),
  scooterBackRoad: () => tx('↩ 返回大道', '↩ Kembali ke Jalan Pantai'),
  scooterHintControls: () => tx('←/→ 或点击/滑动左右半屏换道 · 空格/按钮释放氮气', '←/→ atau ketuk/geser kiri-kanan · Spasi/Tombol untuk Nitro'),
  scooterLiveryTitle: () => tx('🎨 车库小摩托涂装', '🎨 Warna Skuter Garasi'),
  scooterLiveryCream: () => tx('奶油白', 'Putih Krim'),
  scooterLiveryMint: () => tx('薄荷绿', 'Hijau Mint'),
  scooterLiveryRed: () => tx('复古红', 'Merah Retro'),
  scooterLiveryYellow: () => tx('活力黄', 'Kuning Cerah'),
  scooterLiveryBlue: () => tx('海风蓝', 'Biru Pantai'),

  // 8. Energy Clash (蓄力对波 / Adu Energi)
  ecTitle: () => tx('⚡ 蓄力对波', '⚡ Adu Energi'),
  ecSub: () => tx('双盲心理博弈！蓄力攒能、防御格挡、重击破防！', 'Duel psikologi buta! Isi energi, tahan, atau jurus kuat!'),
  ecRound: (n: number) => tx(`第 ${n} 回合`, `Ronde ${n}`),
  ecActCharge: () => tx('蓄力', 'Isi Energi'),
  ecActDefend: () => tx('防御', 'Tahan'),
  ecActLight: () => tx('轻击', 'Serang'),
  ecActHeavy: () => tx('重击', 'Jurus Kuat'),
  ecActChargeSub: () => tx('+1⚡ 无耗', '+1⚡ Gratis'),
  ecActDefendSub: () => tx('挡轻击', 'Tahan Serang'),
  ecActLightSub: () => tx('-1⚡ · 1伤', '-1⚡ · 1 Dmg'),
  ecActHeavySub: () => tx('-2⚡ · 破防', '-2⚡ · Tembus'),
  ecReadyTag: () => tx('✅ 已就绪', '✅ Siap'),
  ecThinkingTag: () => tx('🤔 选择中…', '🤔 Memilih…'),
  ecPickPrompt: () => tx('秘密选择一个招式（对方不可见）', 'Pilih jurus rahasia (tersembunyi dari lawan)'),
  ecWaitOppPrompt: () => tx('✅ 你已锁定招式，等待对方就绪…', '✅ Jurus terkunci, menunggu lawan siap…'),
  ecRevealingPrompt: () => tx('⚡ 双方就绪！正在对波揭晓…', '⚡ Semua siap! Mengungkap jurus…'),
  ecResPeaceCharge: () => tx('✨ 和平蓄力！能量暗暗上涨', '✨ Damai! Energi bertambah'),
  ecResPeaceDefend: () => tx('🛡️ 双方谨慎防守，相安无事', '🛡️ Sama-sama bertahan, aman'),
  ecResBlock: (blocker: string) => tx(`🛡️ 完美格挡！${blocker} 弹开了轻击！`, `🛡️ Tangkisan sempurna! ${blocker} menahan serangan!`),
  ecResClash: () => tx('⚡ 轰！招式对撞抵消，火花四溅！', '⚡ DUAR! Bentrokan energi saling meniadakan!'),
  ecResInterrupt: (victim: string) => tx(`✊ 打断蓄力！${victim} 受击 -1❤️`, `✊ Gagal isi energi! ${victim} terkena -1❤️`),
  ecResGuardBreak: (victim: string) => tx(`💥 破防暴击！${victim} 防线击碎 -1❤️`, `💥 Pertahanan jebol! ${victim} terkena -1❤️`),
  ecResOverwhelm: (victim: string) => tx(`💥 重击压制！${victim} 被震退 -1❤️`, `💥 Jurus kuat mendominasi! ${victim} -1❤️`),
  ecBubbleCharge: () => tx('⚡ 嘿嘿攒能量', '⚡ Hehe isi energi'),
  ecBubbleBlock: () => tx('🛡️ 早就防着你了', '🛡️ Sudah kutahan!'),
  ecBubbleHeavy: () => tx('💥 吃我一击！', '💥 Rasakan jurusku!'),
  ecBubbleBroken: () => tx('😵 哎呀被破防', '😵 Aduh jebol!'),
  ecBubbleHit: () => tx('😵 哎哟被打断了', '😵 Aduh kena pukul!'),
  ecBubbleClash: () => tx('⚡ 对波好爽！', '⚡ Bentrokan seru!'),
  ecBubbleLight: () => tx('✊ 看招！', '✊ Terima ini!'),
  ecBubbleReady: () => tx('✅ 我选好了！', '✅ Aku sudah siap!'),
  ecBubbleThink: () => tx('🤔 猜猜我出什么…', '🤔 Tebak jurusku…'),
  ecNeedEnergy: (need: number) => tx(`需要至少 ${need} 点能量才能释放哦！`, `Butuh minimal ${need} energi untuk jurus ini!`),

  // 9. Pillow Duel (枕头大乱斗 / Perang Bantal)
  pdTitle: () => tx('🥊 枕头大乱斗', '🥊 Perang Bantal'),
  pdSub: () => tx('温馨横屏 1v1 软绵绵对决！轻击三连、重击破防、极限闪避、自选必杀！', 'Duel bantal 1v1 lanskap! Kombo 3x, Kuat tembus, Hindar, & 6 Jurus Spesial!'),
  pdLight: () => tx('轻击', 'Ringan'),
  pdHeavy: () => tx('重击', 'Kuat'),
  pdGuard: () => tx('防御', 'Tahan'),
  pdSpecial: () => tx('必杀', 'Spesial'),
  pdJump: () => tx('跳', 'Lompat'),
  pdThrowSlipper: () => tx('丢拖鞋', 'Lempar'),
  pdThrowMini: () => tx('投掷', 'Lempar'),
  pdThrowRule: () => tx('防+轻 丢小抱枕', 'Tahan+Ringan Lempar'),
  pdVitality: () => tx('活力值', 'Vitalitas'),
  pdEnergy: () => tx('气槽', 'Energi'),
  pdReturnVilla: () => tx('↩ 返回别墅', '↩ Kembali ke Vila'),
  pdRotateLandscape: () => tx('🔄 旋转横屏', '🔄 Putar Lanskap'),
  pdRestorePortrait: () => tx('🔄 还原方向', '🔄 Normal'),
  pdLandscapeTip: () => tx('📱 横握手机或点「旋转横屏」体验更佳', '📱 Putar HP mendatar atau ketuk Putar Lanskap'),
  pdStageLiving: () => tx('🏠 1F 暖木客厅', '🏠 1F Ruang Tamu'),
  pdStageTerrace: () => tx('🌅 4F 夕阳露台', '🌅 4F Balkon Senja'),
  pdStageBeach: () => tx('🌴 椰林海滨', '🌴 Jalan Pantai'),
  pdStartOnline: () => tx('🥊 开始 1v1 枕头大战', '🥊 Mulai Duel 1v1'),
  pdStartAi: () => tx('🤖 单人 AI 陪练', '🤖 Latihan AI Solo'),
  pdNetP2p: (ms: number | null) =>
    tx(`🟢 P2P 丝滑推荐${ms !== null ? ` (${ms}ms)` : ''}`, `🟢 P2P Lancar${ms !== null ? ` (${ms}ms)` : ''}`),
  pdNetCf: (ms: number | null) =>
    tx(`🟡 CF 专属房${ms !== null ? ` (${ms}ms)` : ''}`, `🟡 CF Relay${ms !== null ? ` (${ms}ms)` : ''}`),
  pdNetMqtt: (ms: number | null) =>
    tx(`🟡 MQTT 延迟略高${ms !== null ? ` (${ms}ms)` : ''}`, `🟡 MQTT Agak Latensi${ms !== null ? ` (${ms}ms)` : ''}`),
  pdNetSolo: () => tx('🏡 单人 AI 陪练就绪', '🏡 Mode Latihan AI Siap'),
  pdRoundLabel: (n: number) => tx(`第 ${n} 局 · 三局两胜`, `Ronde ${n} · BO3`),
  pdFightGo: () => tx('开打！POOF!', 'MULAI! POOF!'),
  pdParryPop: () => tx('✨ 完美弹反!', '✨ TANGKIS!'),
  pdGuardBreakPop: () => tx('💥 破防!', '💥 JEBOL!'),
  pdAirSlamPop: () => tx('⬇️ 泰山压顶破防!', '⬇️ HANTAM ATAS!'),
  pdUppercutPop: () => tx('⬆️ 升龙甩枕!', '⬆️ BANTAL NAGA!'),
  pdAntiAirPop: () => tx('⚡ 防空反制!', '⚡ ANTI-UDARA!'),
  pdAirSlamRule: () => tx('空中+重击 泰山压顶', 'Udara+Kuat Hantam'),
  pdUppercutRule: () => tx('↑+重击 升龙防空', '↑+Kuat Anti-Udara'),
  pdSkinLabel: () => tx('枕头皮肤', 'Kulit Bantal'),
  pdSkinCloud: () => tx('云朵经典', 'Awan Klasik'),
  pdSkinBatik: () => tx('爪哇蜡染', 'Batik Jawa'),
  pdSkinPorcelain: () => tx('青花瓷韵', 'Porselen Biru'),
  pdSkinCyber: () => tx('赛博霓虹', 'Neon Siber'),
  pdSkinBaguette: () => tx('整活法棍', 'Roti Baguette'),
  pdSurrenderBubble: () => tx('😵 投降啦！', '😵 Menyerah!'),
  pdItemGiant: () => tx('☁️ 超级大抱枕 (×2破防)', '☁️ Bantal Raksasa (×2)'),
  pdItemSlipper: () => tx('🩴 毛绒拖鞋 (可弹反)', '🩴 Sandal Empuk'),
  pdSpecialTornado: () => tx('🌪️ 羽毛龙卷风！', '🌪️ Tornado Bulu!'),
  pdSpecialCannon: () => tx('☁️ 巨型抱枕炮！', '☁️ Meriam Bantal!'),
  pdUltLabel: () => tx('必杀技选择（18s 冷却）', 'Pilih Jurus Spesial (CD 18d)'),
  pdUltNovaName: () => tx('巨型枕芯爆破', 'Ledakan Bantal'),
  pdUltNovaTag: () => tx('范围', 'Area'),
  pdUltMeteorName: () => tx('陨石连环抱枕', 'Hujan Bantal'),
  pdUltMeteorTag: () => tx('远程', 'Jarak Jauh'),
  pdUltPhantomName: () => tx('幽灵闪现背拍', 'Bayangan Kilat'),
  pdUltPhantomTag: () => tx('突进', 'Serbu'),
  pdUltTornadoName: () => tx('羽毛龙卷风', 'Tornado Bulu'),
  pdUltTornadoTag: () => tx('控场', 'Kontrol'),
  pdUltSpringName: () => tx('弹簧枕盾', 'Perisai Pegas'),
  pdUltSpringTag: () => tx('反制', 'Balas'),
  pdUltVeilName: () => tx('彩羽遮目', 'Tirai Bulu'),
  pdUltVeilTag: () => tx('干扰/续航', 'Ganggu/Pulih'),
  pdGuardExhaustPop: () => tx('💨 盾竭!', '💨 PERISAI HABIS!'),
  pdSpringBouncePop: () => tx('🌀 弹开!', '🌀 MANTUL!'),
  pdVeilHealPop: (hp: number) => tx(`✨ +${hp} 活力`, `✨ +${hp} HP`),
  pdRoundWin: (name: string) => tx(`🌟 ${name} 拿下本局！`, `🌟 ${name} Menang Ronde Ini!`),
  pdRoundDraw: () => tx('🤝 本局平手！', '🤝 Ronde Seri!'),
  pdMatchWinYou: () => tx('🏆 枕头大战冠军！软绵绵全胜！', '🏆 Juara Perang Bantal!'),
  pdMatchWinOther: (name: string) => tx(`🎉 ${name} 赢得枕头大战冠军！`, `🎉 ${name} Juara Perang Bantal!`),
  pdControlsHint: () => tx('键盘：A/D移动(双击滑步) · W/↑跳 · J轻击 · K重击(空中K下砸 / ↑+K升龙) · L防御(L+J/I投掷) · U必杀', 'Keyboard: A/D gerak · W/↑ lompat · J ringan · K kuat (Udara+K hantam / ↑+K anti-udara) · L tahan (L+J/I lempar) · U spesial'),
};

export const HS_TEXT = {
  // General & Modes
  title: () => tx('🙈 别墅捉迷藏', '🙈 Petak Umpet Vila'),
  modeClassic: () => tx('🙈 经典藏身', '🙈 Mode Klasik'),
  modePropHunt: () => tx('🪑 家具伪装（Prop Hunt）', '🪑 Samaran Perabot (Prop Hunt)'),
  badgeClassic: () => tx('🙈 捉迷藏', '🙈 Petak Umpet'),
  badgePropHunt: () => tx('🪑 家具伪装', '🪑 Prop Hunt'),
  phaseHidingProp: () => tx('伪装准备', 'Siap Menyamar'),
  phaseHidingClassic: () => tx('闭眼躲藏', 'Tutup Mata'),
  phaseSeeking: () => tx('搜寻中', 'Mencari'),
  roleHider: () => tx('🤫 躲藏方', '🤫 Sembunyi'),
  roleSeeker: () => tx('🔍 寻找方', '🔍 Pencari'),
  blackoutTag: () => tx('🕯️ 停电', '🕯️ Gelap'),

  // Prop Sizes & Courage Bonus
  sizeSmall: () => tx('小件', 'Kecil'),
  sizeLarge: () => tx('大件·2×分', 'Besar·2×'),
  courageBadge: () => tx('🦁 胆量徽章 · 双倍积分 (2×)', '🦁 Lencana Berani · Skor 2×'),
  pickerTitle: () => tx('🪑 选择伪装家具', '🪑 Pilih Perabot Samaran'),
  pickerSub: () => tx('选大件获胜享双倍积分 & 胆量徽章', 'Menang dengan perabot besar = Skor 2× & Lencana'),

  // Hider Buttons
  btnPickProp: () => tx('🪑 变身家具', '🪑 Jadi Perabot'),
  btnChangeProp: () => tx('🪑 换家具', '🪑 Ganti'),
  btnFlipProp: () => tx('🔄 翻转朝向', '🔄 Balik Arah'),
  btnLockProp: () => tx('🔒 锁定伪装', '🔒 Kunci'),
  btnUnlockProp: () => tx('🔓 解锁', '🔓 Buka'),
  btnStartSeek: () => tx('✅ 开始搜寻', '✅ Mulai'),
  btnReadyHide: () => tx('✅ 藏好了', '✅ Siap'),
  btnUnhide: () => tx('↩️ 换地方', '↩️ Pindah'),
  btnSpectate: () => tx('👁️ 自由观战', '👁️ Pantau'),
  btnExitSpectate: () => tx('↩ 退出观战', '↩ Tutup Pantau'),
  btnReturnPos: () => tx('↩ 回到位置', '↩ Kembali'),
  btnTauntFull: () => tx('🎵 发出小动静', '🎵 Buat Suara'),
  btnTauntCompact: () => tx('🎵 吹口哨', '🎵 Siul'),
  btnTauntCd: (sec: number) => tx(`🎵 冷却 ${sec}s`, `🎵 ${sec}d`),
  btnReDisguise: (used: boolean) =>
    used ? tx('🎭 换皮（已用）', '🎭 Ganti (Habis)') : tx('🎭 跨房换皮（1 次）', '🎭 Ganti Wujud (1×)'),
  btnNoise: (left: number) =>
    left > 0 ? tx(`🔔 诱饵（剩 ${left}）`, `🔔 Umpan (${left})`) : tx('🔔 诱饵（已用）', '🔔 Umpan (0)'),
  btnRelocate: (used: boolean) =>
    used ? tx('🏃 转移（已用）', '🏃 Pindah (Habis)') : tx('🏃 悄然转移（1 次）', '🏃 Pindah (1×)'),

  // Seeker Buttons & Tools
  btnRadar: (used: boolean) =>
    used ? tx('🔍 探测（已用）', '🔍 Sensor (Habis)') : tx('🔍 区域探测（1 次）', '🔍 Sensor Lantai (1×)'),
  radarDetectedTitle: () => tx('📡 感应器提示', '📡 Sensor Lantai'),
  radarDetectedBody: () => tx('当前楼层有伪装反应！', 'Ada sinyal penyamaran di lantai ini!'),
  radarQuietBody: () => tx('当前楼层很安静', 'Lantai ini terasa tenang'),
  alreadyVerified: () => tx('✅ 该家具已验真，无需重复敲击！', '✅ Perabot ini sudah dicek asli!'),

  // Fever Time
  feverHiderBadge: () => tx('🔥 终局 20s', '🔥 20d Akhir'),
  feverSeekerBadge: () => tx('🔥 加速 +15%', '🔥 +15% Cepat'),
  feverHiderToast: () =>
    tx(
      '🔥 最后 20 秒 Fever Time！寻找方移速 +15%，稳住别露馅！',
      '🔥 20 detik terakhir! Pencari +15% lebih cepat, tetap tenang!'
    ),
  feverSeekerToast: (blackout: boolean) =>
    blackout
      ? tx(
          '🔥 最后 20 秒 Fever Time！移速 +15% · 手电筒扩大，压哨抓人！',
          '🔥 20 detik terakhir! Kecepatan +15% & senter melebar!'
        )
      : tx(
          '🔥 最后 20 秒 Fever Time！移速 +15%，全力冲刺抓人！',
          '🔥 20 detik terakhir! Kecepatan +15%, kejar sekarang!'
        ),

  // Prop Hunt Toasts
  snappedLockToast: () =>
    tx(
      '🔒 已轻吸附地砖中心并锁定伪装！可点「👁️ 自由观战」偷看动向',
      '🔒 Terkunci rapi di tengah ubin! Klik "Pantau" untuk mengintip'
    ),
  flippedToast: (flip: boolean) =>
    flip
      ? tx('🔄 已翻转伪装朝向（镜像）', '🔄 Arah perabot dibalik (cermin)')
      : tx('🔄 已翻转伪装朝向（正向）', '🔄 Arah perabot kembali normal'),
  reDisguiseStartToast: () =>
    tx(
      '🎭 跨房二次换皮已启动！15 秒内可移动换房并重选家具，完成后点「🔒 锁定伪装」',
      '🎭 Ganti wujud aktif! 15 detik untuk pindah ruangan, pilih perabot baru & kunci'
    ),
  reDisguiseAutoLockToast: () =>
    tx('⏰ 换皮时间到，已自动吸附地砖中心并重新锁定！', '⏰ Waktu ganti wujud habis, terkunci otomatis di ubin!'),
  tauntCdToast: (sec: number) => tx(`⏳ 小动静冷却中，还需 ${sec}s`, `⏳ Tunggu ${sec}d lagi untuk bersuara`),
  tauntLocal: (sound: 'oink' | 'sneeze' | 'dumbbell' | 'whistle' | 'knock') => {
    if (sound === 'oink') return tx('🐷 你轻轻哼了一声小猪叫！（12s 冷却）', '🐷 Kamu mengeluarkan suara babi kecil! (12d)');
    if (sound === 'sneeze') return tx('🤧 你忍不住打了个小喷嚏「阿嚏！」（12s 冷却）', '🤧 Kamu bersin pelan "Hatsyi!" (12d)');
    if (sound === 'dumbbell') return tx('🏋️ 你轻碰了一下哑铃发出清脆声响！（12s 冷却）', '🏋️ Dentingan dumbbell terdengar pelan! (12d)');
    if (sound === 'whistle') return tx('🎵 你吹了一声轻快的小口哨！（12s 冷却）', '🎵 Kamu bersiul pelan menggoda pencari! (12d)');
    return tx('🪵 你轻轻敲了两下木头！（12s 冷却）', '🪵 Kamu mengetuk kayu pelan! (12d)');
  },
  tauntSeekerTitle: (sound: 'oink' | 'sneeze' | 'dumbbell' | 'whistle' | 'knock') => {
    if (sound === 'oink') return tx('🐷 哼哼～', '🐷 Oink~');
    if (sound === 'sneeze') return tx('🤧 阿嚏！', '🤧 Hatsyi!');
    if (sound === 'dumbbell') return tx('🏋️ 叮当…', '🏋️ Kling…');
    if (sound === 'whistle') return tx('🎵 嘘——咻！', '🎵 Fiuu~!');
    return tx('🪵 笃笃…', '🪵 Tok tok…');
  },
  tauntSeekerDesc: (sound: 'oink' | 'sneeze' | 'dumbbell' | 'whistle' | 'knock', sameFloor: boolean) => {
    if (sound === 'oink') {
      return sameFloor
        ? tx('附近传来轻巧的小猪哼哼，好像就在这一层！', 'Terdengar suara oink di lantai ini!')
        : tx('隐约传来一声小猪哼哼，听起来隔着楼层…', 'Terdengar suara oink samar dari lantai lain…');
    }
    if (sound === 'sneeze') {
      return sameFloor
        ? tx('谁忍不住打了个小喷嚏！就在这层附近！', 'Seseorang bersin pelan di lantai ini!')
        : tx('远处飘来一声小小的喷嚏，不在同一层…', 'Terdengar bersin kecil dari kejauhan…');
    }
    if (sound === 'dumbbell') {
      return sameFloor
        ? tx('附近传来一声清脆的哑铃轻碰，好像就在本层！', 'Terdengar denting dumbbell di lantai ini!')
        : tx('远处隐约传来金属轻碰声，似乎在别的楼层…', 'Terdengar denting logam dari lantai lain…');
    }
    if (sound === 'whistle') {
      return sameFloor
        ? tx('附近有人吹了声挑衅口哨，快看看哪件家具闪了一下！', 'Ada siulan di lantai ini! Perhatikan kilauan perabot!')
        : tx('远处飘来一声轻快的口哨声，飘忽不定…', 'Terdengar siulan ringan dari lantai lain…');
    }
    return sameFloor
      ? tx('附近传来两声轻微敲击，好像就在这层！', 'Terdengar ketukan pelan di lantai ini!')
      : tx('远处传来两声轻轻的敲击声…', 'Terdengar ketukan pelan dari kejauhan…');
  },
};
