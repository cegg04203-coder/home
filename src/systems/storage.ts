import type {
  BottleLetter,
  CalendarEvent,
  ChristmasMode,
  ChristmasWishCard,
  CostumeId,
  GardenPlotState,
  HeadAccessory,
  PersistedSave,
  PigAccessory,
  PigletState,
  SeedType,
  StickyNote,
  Painting,
  PolaroidPhoto,
} from '../types';

import { createDefaultPiglet } from '../data/pigletData';
import { createDefaultTreeConfig, sanitizeTreeConfig } from '../data/xmasTreeData';
import { getDefaultPartsForCostume, resolveOutfitParts } from '../engine/costumeBaker';

const VALID_SEEDS: SeedType[] = ['sunflower', 'tulip', 'lavender', 'holly'];

export function createDefaultGardenPlots(): GardenPlotState[] {
  return [
    { plotIndex: 0, seed: 'sunflower', stage: 2, waterCount: 2, plantedBy: '小屋管家', updatedAt: 0 },
    { plotIndex: 1, seed: null, stage: 0, waterCount: 0, plantedBy: '', updatedAt: 0 },
    { plotIndex: 2, seed: null, stage: 0, waterCount: 0, plantedBy: '', updatedAt: 0 },
    { plotIndex: 3, seed: null, stage: 0, waterCount: 0, plantedBy: '', updatedAt: 0 },
  ];
}

export function createDefaultBouquets(): Record<SeedType, number> {
  return { sunflower: 0, tulip: 0, lavender: 0, holly: 0 };
}

const STORAGE_KEY = 'villa_150_cozy_save_v1';
const VALID_COSTUMES: CostumeId[] = [
  'casual_hoodie',
  'knit_cardigan',
  'preppy_academy',
  'cozy_pajamas',
  'holiday_coat',
  'white_bathrobe',
  'batik_shirt',
  'neo_chinese',
  'gym_sport',
  'retro_college',
  'yellow_raincoat',
  'kigurumi_pajama',
  'island_resort',
  'detective_trench',
  'ny_red_sweater',
  'ny_gold_festive',
  'cny_red_padded_jacket',
  'cny_gold_vest',
];

export const DEFAULT_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'cal-villa-starter',
    dateKey: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`,
    title: '在暖木客厅喝杯手冲咖啡、看落地窗外的风景 ☕',
    author: '小屋管家',
    tag: 'date',
    createdAt: Date.now() - 3600_000,
  },
];

export const DEFAULT_NOTES: StickyNote[] = [
  {
    id: 'note-welcome-1',
    text: '欢迎入住暖木双层大别墅！记得去窗边摸摸橘猫，或是在茶几下盘五子棋～',
    author: '小屋管家',
    color: 'butter',
    createdAt: Date.now() - 3600_000,
  },
  {
    id: 'note-welcome-2',
    text: '晚上可以去二楼阳台并排坐着看雪，或者盖好被子一起休息 🌙',
    author: '小屋管家',
    color: 'mint',
    createdAt: Date.now() - 1800_000,
  },
];

function createSamplePainting(): Painting {
  // Cute 32x32 cozy sunset & hills starter pixel artwork for the 2F gallery
  const pixels = new Array<string>(32 * 32).fill('#fdf6e8');
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && x < 32 && y >= 0 && y < 32) pixels[y * 32 + x] = c;
  };
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (y < 10) set(x, y, '#f4b183');
      else if (y < 16) set(x, y, '#f8cfa0');
      else if (y < 20) set(x, y, '#fbe4be');
      else set(x, y, '#85a67c');
    }
  }
  // Sun
  for (let y = 8; y <= 17; y++) {
    for (let x = 11; x <= 20; x++) {
      const dx = x - 15.5;
      const dy = y - 12.5;
      if (dx * dx + dy * dy <= 20) set(x, y, '#fff1b5');
    }
  }
  // Rolling hills
  for (let x = 0; x < 32; x++) {
    const h1 = 20 + Math.round(Math.sin(x * 0.22) * 2.5);
    const h2 = 24 + Math.round(Math.cos(x * 0.18 + 1) * 2);
    for (let y = h1; y < 32; y++) set(x, y, '#7c9a71');
    for (let y = h2; y < 32; y++) set(x, y, '#587855');
  }
  // Tiny cozy cabin
  for (let y = 19; y <= 24; y++) {
    for (let x = 21; x <= 26; x++) set(x, y, '#e9c89b');
  }
  for (let i = 0; i < 4; i++) {
    for (let x = 20 + i; x <= 27 - i; x++) set(x, 19 - i, '#c96b4b');
  }
  set(23, 21, '#ffe48a');
  set(24, 21, '#ffe48a');
  set(23, 22, '#ffe48a');
  set(24, 22, '#ffe48a');

  return {
    id: 'paint-sunset-starter',
    title: '落日山丘小屋',
    author: '暖木画师',
    createdAt: Date.now() - 7200_000,
    pixels,
  };
}

export function getDefaultSave(): PersistedSave {
  return {
    version: 4,
    updatedAt: 0,
    nickname: '暖木旅人',
    outfit: 'milo',
    costume: 'casual_hoodie',
    outfitParts: getDefaultPartsForCostume('casual_hoodie'),
    festiveHat: false,
    headAccessory: 'none',
    unlockedChristmasGift: false,
    timeOfDay: 'day',
    autoTimeOfDay: true,
    christmasMode: 'auto',
    weather: 'clear',
    bedsideLamps: { left: true, right: true },
    notes: [...DEFAULT_NOTES],
    calendarEvents: [...DEFAULT_CALENDAR_EVENTS],
    paintings: [createSamplePainting()],
    polaroids: [],
    gardenPlots: createDefaultGardenPlots(),
    harvestedBouquets: createDefaultBouquets(),
    bottleLetters: [],
    fishCaught: {},
    fishRecords: {},
    wishCards: [],
    mastermindBestSteps: null,
    turtleSoupSolvedIds: [],
    piglet: createDefaultPiglet(),
    treeConfig: createDefaultTreeConfig(),
    favoriteBookmarks: [],
    scooterLivery: 'cream',
  };
}

export function loadPersistedSave(): PersistedSave {
  const fallback = getDefaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedSave>;
    return sanitizeSave(parsed, fallback);
  } catch {
    return fallback;
  }
}

export function sanitizeSave(
  parsed: Partial<PersistedSave>,
  fallback: PersistedSave = getDefaultSave()
): PersistedSave {
  const validNotes = Array.isArray(parsed.notes)
    ? parsed.notes
        .filter((n) => n && typeof n.text === 'string' && typeof n.id === 'string')
        .slice(0, 40)
        .map((n) => ({
          id: n.id,
          text: n.text.slice(0, 200),
          author: typeof n.author === 'string' ? n.author.slice(0, 24) : '访客',
          color: (['butter', 'blush', 'mint', 'lavender'].includes(n.color)
            ? n.color
            : 'butter') as StickyNote['color'],
          createdAt: typeof n.createdAt === 'number' ? n.createdAt : Date.now(),
        }))
    : fallback.notes;

  const validPaintings = Array.isArray(parsed.paintings)
    ? parsed.paintings
        .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.pixels) && p.pixels.length === 1024)
        .slice(0, 12)
        .map((p) => ({
          id: p.id,
          title: typeof p.title === 'string' ? p.title.slice(0, 24) : '未命名画作',
          author: typeof p.author === 'string' ? p.author.slice(0, 24) : '小画师',
          createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
          pixels: p.pixels.map((c) => (typeof c === 'string' ? c : '')),
        }))
    : fallback.paintings;

  const validPolaroids: PolaroidPhoto[] = Array.isArray(parsed.polaroids)
    ? parsed.polaroids
        .filter(
          (p) =>
            p &&
            typeof p.id === 'string' &&
            typeof p.imageDataUrl === 'string' &&
            p.imageDataUrl.startsWith('data:image/') &&
            p.imageDataUrl.length <= 64_000
        )
        .slice(0, 24)
        .map((p) => ({
          id: p.id.slice(0, 64),
          imageDataUrl: p.imageDataUrl,
          dateStr: typeof p.dateStr === 'string' ? p.dateStr.slice(0, 16) : '',
          location: typeof p.location === 'string' ? p.location.slice(0, 40) : '暖木别墅',
          author: typeof p.author === 'string' ? p.author.slice(0, 24) : '暖木旅人',
          note: typeof p.note === 'string' ? p.note.slice(0, 80) : '',
          createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
        }))
    : fallback.polaroids ?? [];

  const validCalendarEvents: CalendarEvent[] = Array.isArray(parsed.calendarEvents)
    ? parsed.calendarEvents
        .filter((e) => e && typeof e.id === 'string' && typeof e.dateKey === 'string' && typeof e.title === 'string')
        .slice(0, 80)
        .map((e) => ({
          id: e.id,
          dateKey: e.dateKey.slice(0, 10),
          title: e.title.slice(0, 80),
          author: typeof e.author === 'string' ? e.author.slice(0, 24) : '访客',
          tag: (['date', 'anniversary', 'holiday', 'note'].includes(e.tag) ? e.tag : 'date') as CalendarEvent['tag'],
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : Date.now(),
        }))
    : fallback.calendarEvents;

  const christmasMode: ChristmasMode =
    parsed.christmasMode === 'on' ||
    parsed.christmasMode === 'off' ||
    parsed.christmasMode === 'eve' ||
    parsed.christmasMode === 'day'
      ? parsed.christmasMode
      : 'auto';

  const defaultPlots = createDefaultGardenPlots();
  const validGardenPlots: GardenPlotState[] = [0, 1, 2, 3].map((idx) => {
    const raw = Array.isArray(parsed.gardenPlots)
      ? parsed.gardenPlots.find((p) => p && p.plotIndex === idx)
      : undefined;
    if (!raw) return fallback.gardenPlots?.[idx] ?? defaultPlots[idx];
    const seed = raw.seed && VALID_SEEDS.includes(raw.seed) ? raw.seed : null;
    const stageNum = typeof raw.stage === 'number' ? Math.max(0, Math.min(3, Math.floor(raw.stage))) : 0;
    return {
      plotIndex: idx,
      seed,
      stage: (seed ? stageNum : 0) as 0 | 1 | 2 | 3,
      waterCount: typeof raw.waterCount === 'number' ? Math.max(0, Math.floor(raw.waterCount)) : 0,
      plantedBy: typeof raw.plantedBy === 'string' ? raw.plantedBy.slice(0, 20) : '',
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
    };
  });

  const rawBq = parsed.harvestedBouquets as Partial<Record<SeedType, number>> | undefined;
  const validBouquets: Record<SeedType, number> = {
    sunflower: Math.max(0, Math.floor(Number(rawBq?.sunflower ?? fallback.harvestedBouquets?.sunflower ?? 0))),
    tulip: Math.max(0, Math.floor(Number(rawBq?.tulip ?? fallback.harvestedBouquets?.tulip ?? 0))),
    lavender: Math.max(0, Math.floor(Number(rawBq?.lavender ?? fallback.harvestedBouquets?.lavender ?? 0))),
    holly: Math.max(0, Math.floor(Number(rawBq?.holly ?? fallback.harvestedBouquets?.holly ?? 0))),
  };

  const validBottleLetters: BottleLetter[] = Array.isArray(parsed.bottleLetters)
    ? parsed.bottleLetters
        .filter((b) => b && typeof b.id === 'string' && typeof b.text === 'string')
        .slice(0, 40)
        .map((b) => ({
          id: b.id,
          text: b.text.slice(0, 180),
          foundBy: typeof b.foundBy === 'string' ? b.foundBy.slice(0, 20) : '旅人',
          fromAi: Boolean(b.fromAi),
          createdAt: typeof b.createdAt === 'number' ? b.createdAt : Date.now(),
        }))
    : fallback.bottleLetters ?? [];

  const validFishCaught: Record<string, number> = {};
  if (parsed.fishCaught && typeof parsed.fishCaught === 'object') {
    for (const [k, v] of Object.entries(parsed.fishCaught)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        validFishCaught[k.slice(0, 24)] = Math.floor(v);
      }
    }
  }

  const validFishRecords: Record<string, { count: number; maxCm: number }> = {};
  if (parsed.fishRecords && typeof parsed.fishRecords === 'object') {
    for (const [k, rec] of Object.entries(parsed.fishRecords)) {
      if (rec && typeof rec === 'object') {
        const count = typeof rec.count === 'number' && Number.isFinite(rec.count) && rec.count >= 0 ? Math.floor(rec.count) : 0;
        const maxCm = typeof rec.maxCm === 'number' && Number.isFinite(rec.maxCm) && rec.maxCm >= 0 ? Math.round(rec.maxCm * 10) / 10 : 0;
        if (count > 0 || maxCm > 0) {
          validFishRecords[k.slice(0, 24)] = { count, maxCm };
        }
      }
    }
  }
  for (const [k, cnt] of Object.entries(validFishCaught)) {
    if (cnt > 0 && !validFishRecords[k]) {
      validFishRecords[k] = { count: cnt, maxCm: 0 };
    }
  }

  const validWishCards: ChristmasWishCard[] = Array.isArray(parsed.wishCards)
    ? parsed.wishCards
        .filter((w) => w && typeof w.id === 'string' && typeof w.sealedText === 'string')
        .slice(0, 24)
        .map((w) => ({
          id: w.id,
          author: typeof w.author === 'string' ? w.author.slice(0, 24) : '暖木住客',
          sealedText: w.sealedText.slice(0, 400),
          createdAt: typeof w.createdAt === 'number' ? w.createdAt : Date.now(),
          openedBy: typeof w.openedBy === 'string' ? w.openedBy.slice(0, 24) : undefined,
          openedAt: typeof w.openedAt === 'number' ? w.openedAt : undefined,
        }))
    : fallback.wishCards ?? [];

  const unlockedChristmasGift = false;
  const headAccessory: HeadAccessory = 'none';
  const resolvedCostume: CostumeId =
    parsed.costume && VALID_COSTUMES.includes(parsed.costume)
      ? parsed.costume
      : fallback.costume;
  const resolvedOutfitParts = resolveOutfitParts(resolvedCostume, parsed.outfitParts);

  return {
    version: 8,
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : fallback.updatedAt ?? 0,
    nickname:
      typeof parsed.nickname === 'string' && parsed.nickname.trim()
        ? parsed.nickname.trim().slice(0, 16)
        : fallback.nickname,
    outfit: parsed.outfit === 'lin' ? 'lin' : 'milo',
    costume: resolvedCostume,
    outfitParts: resolvedOutfitParts,
    festiveHat: false,
    headAccessory,
    unlockedChristmasGift,
    timeOfDay: parsed.timeOfDay === 'dusk' || parsed.timeOfDay === 'night' ? parsed.timeOfDay : 'day',
    autoTimeOfDay: typeof parsed.autoTimeOfDay === 'boolean' ? parsed.autoTimeOfDay : true,
    christmasMode,
    weather: parsed.weather === 'rain' || parsed.weather === 'snow' ? parsed.weather : 'clear',
    bedsideLamps: {
      left: parsed.bedsideLamps?.left ?? true,
      right: parsed.bedsideLamps?.right ?? true,
    },
    notes: validNotes,
    calendarEvents: validCalendarEvents,
    paintings: validPaintings,
    polaroids: validPolaroids,
    gardenPlots: validGardenPlots,
    harvestedBouquets: validBouquets,
    bottleLetters: validBottleLetters,
    fishCaught: validFishCaught,
    fishRecords: validFishRecords,
    wishCards: validWishCards,
    mastermindBestSteps:
      typeof parsed.mastermindBestSteps === 'number' &&
      Number.isFinite(parsed.mastermindBestSteps) &&
      parsed.mastermindBestSteps >= 1 &&
      parsed.mastermindBestSteps <= 8
        ? Math.floor(parsed.mastermindBestSteps)
        : fallback.mastermindBestSteps ?? null,
    turtleSoupSolvedIds: Array.isArray(parsed.turtleSoupSolvedIds)
      ? parsed.turtleSoupSolvedIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(0, 30)
      : fallback.turtleSoupSolvedIds ?? [],
    piglet: (() => {
      const def = createDefaultPiglet();
      const raw = parsed.piglet as Partial<PigletState> | undefined;
      if (!raw || typeof raw !== 'object') return def;
      const validAcc: PigAccessory =
        raw.accessory === 'bowtie' || raw.accessory === 'xmas_scarf' || raw.accessory === 'flower'
          ? raw.accessory
          : 'none';
      const treasures: Record<string, number> = {};
      if (raw.treasures && typeof raw.treasures === 'object') {
        for (const [k, v] of Object.entries(raw.treasures)) {
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            treasures[k.slice(0, 24)] = Math.floor(v);
          }
        }
      }
      return {
        ...def,
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 14) : def.name,
        hunger: typeof raw.hunger === 'number' ? Math.max(0, Math.min(100, Math.round(raw.hunger))) : def.hunger,
        affection: typeof raw.affection === 'number' ? Math.max(0, Math.min(1000, Math.round(raw.affection))) : def.affection,
        dirty: Boolean(raw.dirty),
        isSleeping: Boolean(raw.isSleeping),
        hasBlanket: Boolean(raw.hasBlanket),
        sleepTarget: raw.sleepTarget === 'bedside' ? 'bedside' : 'pen',
        accessory: validAcc,
        treasures,
      };
    })(),
    treeConfig: sanitizeTreeConfig(parsed.treeConfig ?? fallback.treeConfig),
    favoriteBookmarks: Array.isArray(parsed.favoriteBookmarks)
      ? parsed.favoriteBookmarks.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 40)
      : fallback.favoriteBookmarks ?? [],
    scooterLivery:
      parsed.scooterLivery === 'cream' ||
      parsed.scooterLivery === 'mint' ||
      parsed.scooterLivery === 'retro_red' ||
      parsed.scooterLivery === 'vivid_yellow' ||
      parsed.scooterLivery === 'ocean_blue'
        ? parsed.scooterLivery
        : fallback.scooterLivery ?? 'cream',
  };
}

export function savePersistedState(data: PersistedSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('localStorage save failed:', err);
  }
}

export function exportSaveJson(data: PersistedSave): string {
  return JSON.stringify(data, null, 2);
}

export function importSaveJson(rawText: string): PersistedSave {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('存档格式无效');
  }
  return sanitizeSave(parsed as Partial<PersistedSave>);
}

const SAVE_CODE_PREFIX = 'VILLA150:';

export function encodeSaveCode(data: PersistedSave): string {
  const json = JSON.stringify({ ...data, updatedAt: data.updatedAt ?? Date.now() });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `${SAVE_CODE_PREFIX}${btoa(bin)}`;
}

export function decodeSaveCode(rawText: string): PersistedSave {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('存档码为空');
  }
  if (trimmed.startsWith('{')) {
    return importSaveJson(trimmed);
  }
  const b64 = trimmed.startsWith(SAVE_CODE_PREFIX)
    ? trimmed.slice(SAVE_CODE_PREFIX.length).trim()
    : trimmed;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  return importSaveJson(json);
}

export interface CloudSaveConfig {
  enabled: boolean;
  secretKey: string;
  lastSyncedAt: number;
}

const CLOUD_CFG_KEY = 'villa_150_cloud_save_cfg_v1';

export function loadCloudSaveConfig(): CloudSaveConfig {
  try {
    const raw = localStorage.getItem(CLOUD_CFG_KEY);
    if (!raw) return { enabled: false, secretKey: '', lastSyncedAt: 0 };
    const p = JSON.parse(raw) as Partial<CloudSaveConfig>;
    return {
      enabled: Boolean(p.enabled),
      secretKey: typeof p.secretKey === 'string' ? p.secretKey.trim().slice(0, 48) : '',
      lastSyncedAt: typeof p.lastSyncedAt === 'number' ? p.lastSyncedAt : 0,
    };
  } catch {
    return { enabled: false, secretKey: '', lastSyncedAt: 0 };
  }
}

export function saveCloudSaveConfig(cfg: CloudSaveConfig): void {
  try {
    localStorage.setItem(
      CLOUD_CFG_KEY,
      JSON.stringify({
        enabled: Boolean(cfg.enabled),
        secretKey: cfg.secretKey.trim().slice(0, 48),
        lastSyncedAt: cfg.lastSyncedAt || 0,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}
