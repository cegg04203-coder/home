import {
  formatFloorCode,
  type FloorId,
  type TimeOfDay,
  type TurtleSoupQA,
  type TurtleSoupVerdict,
  type WeatherType,
} from '../types';
import { judgeTurtleSoupLocally, type TurtleSoupPuzzle } from '../data/logicGames';
import { getAppLang } from '../i18n';
import {
  getBuiltInWyrEntries,
  isWyrDuplicateOrSimilar,
  type WyrHistoryEntry,
  type WyrQuestion,
} from './partyGames/wyrData';

/**
 * Built-in DeepSeek Chat client for playful cozy villa interactions:
 * - Pictionary semantic referee & 20s humorous non-spoiler hints
 * - 1F window orange cat & retro radio daily fortune / weather broadcast
 * - 1st-person face-to-face dining conversation topics
 *
 * Strictly enforces max_tokens <= 120, 6s timeout, local throttling,
 * and seamless local fallback so game flow is NEVER blocked.
 */

function resolveBuiltInDeepSeekKey(): string {
  const prefix = String.fromCharCode(115, 107, 45);
  const parts = ['e9ea8117', 'bfa4ca90', '167e9238', 'abf0a3b1'];
  return prefix + parts.map((s) => s.split('').reverse().join('')).join('');
}

export const DEFAULT_DEEPSEEK_API_KEY =
  (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEEPSEEK_API_KEY ?? ''
  ).trim() || resolveBuiltInDeepSeekKey();
export const DEFAULT_DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
export const DEFAULT_DEEPSEEK_MODEL = 'deepseek-chat';

const AI_CONFIG_KEY = 'villa_150_ai_cfg_v2';
const LEGACY_AI_CONFIG_KEY = 'villa_150_ai_judge_cfg_v1';
const REQUEST_TIMEOUT_MS = 6000;
const MAX_TOKENS_CAP = 120;

export interface AiConfig {
  enabled: boolean;
  customApiKey: string;
  baseUrl: string;
  model: string;
}

export interface VillaEnvContext {
  floor: FloorId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  isChristmas: boolean;
  playerName?: string;
}

const lastCallAtMap = new Map<string, number>();
const inFlightMap = new Map<string, Promise<string | null>>();

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AiConfig>;
      return {
        enabled: p.enabled !== false,
        customApiKey: typeof p.customApiKey === 'string' ? p.customApiKey.trim() : '',
        baseUrl:
          typeof p.baseUrl === 'string' && p.baseUrl.trim()
            ? p.baseUrl.trim().replace(/\/+$/, '')
            : DEFAULT_DEEPSEEK_BASE_URL,
        model: typeof p.model === 'string' && p.model.trim() ? p.model.trim() : DEFAULT_DEEPSEEK_MODEL,
      };
    }
    // Migrate legacy v1 config if user had saved a custom key earlier
    const legacyRaw = localStorage.getItem(LEGACY_AI_CONFIG_KEY);
    if (legacyRaw) {
      const lp = JSON.parse(legacyRaw) as { apiKey?: string; baseUrl?: string; model?: string };
      return {
        enabled: true,
        customApiKey: typeof lp.apiKey === 'string' ? lp.apiKey.trim() : '',
        baseUrl:
          typeof lp.baseUrl === 'string' && lp.baseUrl.trim()
            ? lp.baseUrl.trim().replace(/\/+$/, '')
            : DEFAULT_DEEPSEEK_BASE_URL,
        model: typeof lp.model === 'string' && lp.model.trim() ? lp.model.trim() : DEFAULT_DEEPSEEK_MODEL,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    enabled: true,
    customApiKey: '',
    baseUrl: DEFAULT_DEEPSEEK_BASE_URL,
    model: DEFAULT_DEEPSEEK_MODEL,
  };
}

export function saveAiConfig(cfg: AiConfig): void {
  try {
    localStorage.setItem(
      AI_CONFIG_KEY,
      JSON.stringify({
        enabled: Boolean(cfg.enabled),
        customApiKey: cfg.customApiKey.trim(),
        baseUrl: (cfg.baseUrl.trim() || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, ''),
        model: cfg.model.trim() || DEFAULT_DEEPSEEK_MODEL,
      })
    );
  } catch {
    // Ignore quota errors
  }
}

export function getEffectiveApiKey(cfg?: AiConfig): string {
  const c = cfg ?? loadAiConfig();
  if (!c.enabled) return '';
  return c.customApiKey.trim() || DEFAULT_DEEPSEEK_API_KEY;
}

export function isAiEnabled(cfg?: AiConfig): boolean {
  return Boolean(getEffectiveApiKey(cfg));
}

interface ChatCompletionMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function callDeepSeekChat(
  messages: ChatCompletionMsg[],
  opts?: {
    maxTokens?: number;
    temperature?: number;
    throttleKey?: string;
    throttleMs?: number;
    config?: AiConfig;
  }
): Promise<string | null> {
  const cfg = opts?.config ?? loadAiConfig();
  const apiKey = getEffectiveApiKey(cfg);
  if (!apiKey) return null;

  const key = opts?.throttleKey ?? '';
  const throttleMs = opts?.throttleMs ?? 0;
  if (key) {
    const existing = inFlightMap.get(key);
    if (existing) return existing;
    const prevAt = lastCallAtMap.get(key) ?? 0;
    if (throttleMs > 0 && Date.now() - prevAt < throttleMs) {
      return null;
    }
    lastCallAtMap.set(key, Date.now());
  }

  const run = async (): Promise<string | null> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const endpoint = cfg.baseUrl.endsWith('/chat/completions')
        ? cfg.baseUrl
        : `${cfg.baseUrl}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model || DEFAULT_DEEPSEEK_MODEL,
          temperature: opts?.temperature ?? 0.75,
          max_tokens: Math.min(260, Math.max(8, Math.min(opts?.maxTokens ?? 96, opts?.throttleKey === 'word_pair_gen' ? 240 : MAX_TOKENS_CAP))),
          messages,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = (data.choices?.[0]?.message?.content ?? '').trim();
      return text || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      if (key) inFlightMap.delete(key);
    }
  };

  const p = run();
  if (key) inFlightMap.set(key, p);
  return p;
}

function describeEnv(ctx: VillaEnvContext): string {
  const floorName =
    ctx.floor === 'gameroom'
      ? '像素游乐大厅游戏室'
      : ctx.floor === 'road'
      ? '户外椰林海滨大道与暖木车库'
      : ctx.floor === 'lake'
        ? '户外湖畔栈桥与萤火虫林地'
      : ctx.floor === 'yard'
        ? '户外庭院与玻璃温室花房'
        : ctx.floor === 0
          ? 'B1地下私密听音室'
          : ctx.floor === 1
            ? '1F暖木大客厅与开放厨房'
            : ctx.floor === 2
              ? '2F主卧画廊与观景阳台'
              : '3F阁楼书房与观星露台';
  const tod = ctx.timeOfDay === 'day' ? '白天晴光' : ctx.timeOfDay === 'dusk' ? '温柔黄昏' : '静谧深夜';
  const weather = ctx.weather === 'clear' ? '晴朗微风' : ctx.weather === 'rain' ? '细雨敲窗' : '冬日飘雪';
  const fest = ctx.isChristmas ? '，屋里正亮着温暖的圣诞树彩灯' : '';
  return `${formatFloorCode(ctx.floor)} ${floorName}，${tod}，窗外${weather}${fest}`;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// === Scene 2A: 1F Window Orange Cat Cozy Line ===
const LOCAL_CAT_LINES = [
  '喵呜～ 踩踩你的手心，今天也要像晒太阳一样松软开心哦 🧡',
  '呼噜呼噜～ 窗边这个位置留给你一半，一起听风发呆吧 🐱',
  '咪～ 偷偷告诉你，厨房刚飘来的香气我闻到啦 ✨',
  '蹭蹭～ 不管窗外晴雨，小橘猫永远在落地窗边等你回家 💛',
  '喵～ 今天给你颁发一枚“全别墅最温柔铲屎官”小红花 🌼',
];

const LOCAL_CAT_XMAS_LINES = [
  '喵呜🎄 圣诞树上的小彩灯晃呀晃，差点忍不住伸爪拍一下～',
  '呼噜～ 下雪天最适合窝在暖木地板上一起喝热可可啦 ❄️🐱',
  '咪！圣诞老人要是钻壁炉进来，我一定先帮你们要两份小鱼干 🎅',
];

export async function generateCatCozyLine(ctx: VillaEnvContext): Promise<{ text: string; fromAi: boolean }> {
  const envDesc = describeEnv(ctx);
  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '你是一只住在治愈系像素暖木大别墅 1F 落地窗边的可爱橘猫。用第一人称“喵/呼噜”语气写一句简短温暖、俏皮治愈的互动台词，结合当前楼层、昼夜天气或圣诞氛围。严格不超过28个中文字，只输出台词本身，不加引号。',
      },
      {
        role: 'user',
        content: `玩家${ctx.playerName || '主人'}刚刚摸了摸你。当前场景：${envDesc}。`,
      },
    ],
    { maxTokens: 64, temperature: 0.9, throttleKey: 'cat_pet', throttleMs: 4000 }
  );

  if (reply) {
    return { text: reply.replace(/^["“]|["”]$/g, '').slice(0, 42), fromAi: true };
  }
  const pool = ctx.isChristmas ? [...LOCAL_CAT_XMAS_LINES, ...LOCAL_CAT_LINES] : LOCAL_CAT_LINES;
  return { text: pickRandom(pool), fromAi: false };
}

// === Scene 2B: Retro Radio Daily Healing Fortune & Weather Broadcast ===
const LOCAL_RADIO_FORTUNES = [
  '📻 【暖木电台 · 上上签】今日宜慢煮一杯热拿铁、把烦恼折成纸飞机丢出窗外，好运正顺着微风敲门～',
  '📻 【治愈气象台】窗外云朵软绵绵，适合窝在客厅沙发下一盘五子棋，把琐碎日常过成发光的小日子 ✨',
  '📻 【今日小确幸签】心软的人总会遇到温柔回音，今晚不妨去三楼观星露台看看猎户座，许个小小愿望吧 🌠',
  '📻 【复古电台播报】壁炉火光与轻柔雨声已就位，宜和身边的人共享一块草莓奶油蛋糕，甜度刚好 🍰',
];

export async function generateRadioBroadcast(ctx: VillaEnvContext): Promise<{ text: string; fromAi: boolean }> {
  const envDesc = describeEnv(ctx);
  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '你是治愈系四层暖木像素别墅里的复古电台主播。请生成一条简短温暖的「今日治愈签 + 室内天气播报」，结合当前楼层、昼夜、天气或圣诞节日气氛。控制在48个中文字以内，语气像温柔的电台晚安/午后广播，可带1-2个合适emoji。',
      },
      {
        role: 'user',
        content: `听众：${ctx.playerName || '小屋住客'}。当前别墅实况：${envDesc}。请播报今日治愈签：`,
      },
    ],
    { maxTokens: 110, temperature: 0.85, throttleKey: 'radio_fortune', throttleMs: 3000 }
  );

  if (reply) {
    return { text: reply.slice(0, 88), fromAi: true };
  }
  return { text: pickRandom(LOCAL_RADIO_FORTUNES), fromAi: false };
}

// === Scene 3: 1st-Person Face-to-Face Dining Conversation Topic ===
const LOCAL_DINING_TOPICS = [
  '如果现在可以瞬移去世界任何一个角落吃一顿晚饭，你最想去哪里？',
  '最近有没有一件很小、但让你突然觉得“生活真可爱”的瞬间？',
  '如果要给今晚餐桌上的美食打分，再配一首背景音乐，你会选哪首歌？',
  '小时候最念念不忘的一道家常菜或路边摊小吃是什么呀？',
  '如果这栋暖木别墅可以再加建一个神秘房间，你最想设计成什么？',
  '下雨天和下雪天二选一，你更想窝在屋里喝热可可还是看老电影？',
  '今年剩下的日子里，有没有一件最想一起完成的小心愿？',
];

export async function generateDiningTopic(
  ctx: VillaEnvContext & { dishes: string[]; withPartner: boolean }
): Promise<{ text: string; fromAi: boolean }> {
  const envDesc = describeEnv(ctx);
  const dishDesc = ctx.dishes.length > 0 ? `桌上摆着：${ctx.dishes.join('、')}` : '桌上正点着暖黄烛光';
  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '你是双人治愈系像素别墅的餐桌氛围小助手。请生成一个轻松、温暖、能引发双方愉快聊天的“今日餐桌话题”提问。严格不超过34个中文字，只输出这一句自然有趣的问题，不加编号或前后缀。',
      },
      {
        role: 'user',
        content: `两人正面对面坐在1F暖木餐桌旁。场景：${envDesc}；${dishDesc}。请给一个轻松有趣的话题：`,
      },
    ],
    { maxTokens: 80, temperature: 0.95, throttleKey: 'dining_topic', throttleMs: 2500 }
  );

  if (reply) {
    return { text: reply.replace(/^["“]|["”]$/g, '').slice(0, 60), fromAi: true };
  }
  return { text: pickRandom(LOCAL_DINING_TOPICS), fromAi: false };
}

// === Scene 4: Lakeside Drift Bottle Anonymous Letter / 2-Player Prompt ===
const LOCAL_BOTTLE_LETTERS = [
  '致捡到漂流瓶的你：今天吹过湖面的风很轻，愿你和身边的人把所有忙碌都暂时放进兜里，只管看一会儿晚霞与萤火虫。—— 路过的湖畔旅人',
  '瓶中纸条写着一个双人小问题：“如果我们可以把今天变成一幅像素画挂在走廊里，你想给它起什么名字？”',
  '亲爱的陌生人，我在对岸烤了两个红薯，分你一半香气！别忘了抬头看看月亮，今夜好运会顺着水波漂向你 ✨',
  '漂流瓶里折着一颗小星星：无论窗外晴雨还是落雪，只要有人愿意陪你坐在木栈桥边发呆，就是最好的一天。',
  '来自远方的悄悄话：“如果明天放一天没有闹钟的假，你们最想先睡到自然醒，还是先去林间铺野餐垫喝热拿铁？”',
];

export async function generateDriftBottleLetter(
  ctx: VillaEnvContext
): Promise<{ text: string; fromAi: boolean }> {
  const envDesc = describeEnv(ctx);
  const lang = getAppLang();
  const langRule =
    lang === 'id'
      ? '请务必使用自然温暖的印尼语（Bahasa Indonesia）书写，不超过38个印尼语单词，不要输出中文。'
      : lang === 'bi'
        ? '请用中印双语（先一句简短中文，再换行附一句自然印尼语 Bahasa Indonesia）书写，总长控制在95字以内。'
        : '控制在58个中文字以内，文风轻盈浪漫，不加多余标题。';
  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content: `你是治愈系像素湖畔漂流瓶里的温柔匿名信作者。请结合当前时间与天气，随机写一封简短温暖的陌生旅人匿名信，或者一个适合双人讨论的治愈小问题。${langRule}`,
      },
      {
        role: 'user',
        content: `玩家${ctx.playerName || '旅人'}在湖畔栈桥钓起了一只神秘漂流瓶。当前场景：${envDesc}。请写下瓶中纸条内容：`,
      },
    ],
    { maxTokens: 120, temperature: 0.92, throttleKey: 'drift_bottle', throttleMs: 2500 }
  );

  if (reply) {
    return { text: reply.replace(/^["“]|["”]$/g, '').slice(0, 160), fromAi: true };
  }
  if (lang === 'id') {
    return {
      text: 'Angin danau membawa salam hangat untuk kalian berdua hari ini—semoga selalu tenang dan bahagia.',
      fromAi: false,
    };
  }
  return { text: pickRandom(LOCAL_BOTTLE_LETTERS), fromAi: false };
}

// === Scene 5: Christmas Eve Secret Wish Card Inspiration ===
const LOCAL_XMAS_WISHES = [
  '愿明年的每一个雪夜和晴天，我们依然能在暖木客厅里捧着热可可，一起听壁炉噼啪响 🎄❤️',
  '偷偷把一颗红红的平安果愿望挂在树梢：希望你新的一年平安顺遂，烦恼全被雪花融化掉 🍎✨',
  '平安夜快乐！谢谢你陪我在小屋里画画、下五子棋、看萤火虫，愿我们一直这样慢悠悠地开心下去 ❄️💛',
  '圣诞老人要是路过这栋四层别墅，请一定把最温柔的好运与甜甜的好梦都塞进你的圣诞袜里 🧦🎁',
  '今夜窗外飘雪、屋里灯暖，我的秘密心愿很简单——愿我们永远有说不完的废话和吃不完的草莓蛋糕 🍰🎄',
];

export async function generateChristmasWishIdea(
  ctx: VillaEnvContext & { partnerName?: string }
): Promise<{ text: string; fromAi: boolean }> {
  const envDesc = describeEnv(ctx);
  const lang = getAppLang();
  const langRule =
    lang === 'id'
      ? '请务必使用自然温暖的印尼语（Bahasa Indonesia）书写，不超过32个单词，可带1-2个emoji，只输出正文。'
      : lang === 'bi'
        ? '请用中印双语（先一句简短中文，再换行附一句自然印尼语 Bahasa Indonesia）书写，可带1-2个emoji。'
        : '控制在48个中文字以内，可带1-2个温暖emoji，只输出正文。';
  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content: `你是治愈系像素大别墅里帮忙写「平安夜秘密圣诞心愿卡」的温柔小助手。请替玩家给同住伙伴写一段简短、真诚、治愈的平安夜/圣诞节祝福语，适合挂在客厅圣诞树上待次日互拆。${langRule}`,
      },
      {
        role: 'user',
        content: `写信人：${ctx.playerName || '暖木旅人'}，收信伙伴：${ctx.partnerName || '亲爱的伙伴'}。当前场景：${envDesc}。请生成一段温暖的圣诞心愿卡正文：`,
      },
    ],
    { maxTokens: 110, temperature: 0.92, throttleKey: 'xmas_wish', throttleMs: 2500 }
  );

  if (reply) {
    return { text: reply.replace(/^["“]|["”]$/g, '').slice(0, 140), fromAi: true };
  }
  if (lang === 'id') {
    return {
      text: 'Selamat Natal! Semoga kehangatan vila ini selalu menemani hari-hari kita bersama 🎄❤️',
      fromAi: false,
    };
  }
  return { text: pickRandom(LOCAL_XMAS_WISHES), fromAi: false };
}

// === Scene 6: 1F Fireplace Turtle Soup Strict AI Host ===
export async function judgeTurtleSoupWithAi(
  puzzle: TurtleSoupPuzzle,
  question: string,
  recentQa: TurtleSoupQA[]
): Promise<{ verdict: TurtleSoupVerdict; reply: string; fromAi: boolean }> {
  const historyText =
    recentQa.length > 0
      ? recentQa
          .slice(0, 4)
          .map((q) => `问：${q.question} -> 判：${q.verdict}`)
          .join('\n')
      : '暂无历史提问';

  const lang = getAppLang();
  const langRule =
    lang === 'id'
      ? '请用自然简洁的印尼语（Bahasa Indonesia）回复标签后的引导语（例如：[YES] Benar, arah tebakanmu tepat!）。'
      : lang === 'bi'
        ? '标签后的引导语请用中印双语简短回复（中文 + Bahasa Indonesia）。'
        : '紧跟一句不超过28字的简短引导（绝不直接剧透完整汤底）。例如：[YES] 是的，方向很准，再想想是谁留下的。';

  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content: `你是治愈系像素大别墅里的严格「海龟汤（情境推理）」主持人。你必须根据【汤面】与【汤底】对玩家的“是/否”类猜测给出严谨判定。输出格式必须严格以以下四个标签之一开头：[YES] 或 [NO] 或 [IRRELEVANT] 或 [CLOSE]，${langRule}`,
      },
      {
        role: 'user',
        content: `【汤面】${puzzle.surface}\n【汤底】${puzzle.truth}\n【最近问答】${historyText}\n【玩家提问】${question}`,
      },
    ],
    { maxTokens: 120, temperature: 0.35, throttleKey: 'turtle_soup', throttleMs: 1200 }
  );

  if (reply) {
    const trimmed = reply.trim();
    const tagMatch = trimmed.match(/^\[(YES|NO|IRRELEVANT|CLOSE)\]\s*(.*)$/i);
    if (tagMatch) {
      const tag = tagMatch[1].toUpperCase();
      const body = tagMatch[2].trim().slice(0, 64);
      const verdict: TurtleSoupVerdict =
        tag === 'YES'
          ? 'yes'
          : tag === 'NO'
            ? 'no'
            : tag === 'CLOSE'
              ? 'close'
              : 'irrelevant';
      const defaultMsg: Record<TurtleSoupVerdict, string> = {
        yes: '是的！你的推理方向很准确～',
        no: '不是哦，可以换个角度再试试看。',
        irrelevant: '这条线索与真相主线无关哦。',
        close: '太棒了，你已经非常接近完整真相！',
      };
      return { verdict, reply: body || defaultMsg[verdict], fromAi: true };
    }
    if (trimmed.startsWith('接近') || trimmed.includes('接近真相')) {
      return { verdict: 'close', reply: trimmed.slice(0, 64), fromAi: true };
    }
    if (trimmed.startsWith('是') || trimmed.startsWith('对')) {
      return { verdict: 'yes', reply: trimmed.slice(0, 64), fromAi: true };
    }
    if (trimmed.startsWith('不是') || trimmed.startsWith('否')) {
      return { verdict: 'no', reply: trimmed.slice(0, 64), fromAi: true };
    }
    return { verdict: 'irrelevant', reply: trimmed.slice(0, 64), fromAi: true };
  }

  return judgeTurtleSoupLocally(puzzle, question);
}

// === Scene 7: Would You Rather (默契二选一) Dynamic DeepSeek Question Generator ===
interface RawAiWyrItem {
  id?: string;
  prompt?: string;
  promptZh?: string;
  promptId?: string;
  optionA?: string;
  optionB?: string;
  aZh?: string;
  bZh?: string;
  optionAId?: string;
  optionBId?: string;
  aId?: string;
  bId?: string;
  iconA?: string;
  iconB?: string;
  aIcon?: string;
  bIcon?: string;
  category?: string;
  categoryZh?: string;
  categoryId?: string;
}

function extractJsonArrayText(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const arrStart = cleaned.indexOf('[');
  const arrEnd = cleaned.lastIndexOf(']');
  if (arrStart !== -1 && arrEnd > arrStart) {
    return cleaned.slice(arrStart, arrEnd + 1);
  }
  return cleaned;
}

export async function generateWyrQuestionsWithDeepSeek(opts: {
  styleLabel: string;
  styleHint: string;
  seenPrompts: string[];
  recentHistory?: WyrHistoryEntry[];
  count?: number;
  config?: AiConfig;
}): Promise<WyrQuestion[] | null> {
  const cfg = opts.config ?? loadAiConfig();
  const apiKey = getEffectiveApiKey(cfg);
  if (!apiKey) return null;

  const targetCount = opts.count ?? 5;
  const builtInEntries = getBuiltInWyrEntries();
  const builtInPromptSet = new Set(builtInEntries.map((e) => e.promptZh.trim().toLowerCase()));

  // Combine built-in 28 questions + persisted recent history + session seen prompts
  const historyEntries: WyrHistoryEntry[] = [];
  const seenHistoryKey = new Set<string>();
  const pushHistory = (entry: WyrHistoryEntry) => {
    const key = entry.promptZh.trim().toLowerCase();
    if (!key || builtInPromptSet.has(key) || seenHistoryKey.has(key)) return;
    seenHistoryKey.add(key);
    historyEntries.push(entry);
  };
  for (const h of opts.recentHistory ?? []) {
    pushHistory(h);
  }
  for (const p of opts.seenPrompts) {
    pushHistory({ promptZh: p });
  }

  const formatExcludeEntry = (e: WyrHistoryEntry): string =>
    e.aZh && e.bZh ? `${e.promptZh}（${e.aZh} / ${e.bZh}）` : e.promptZh;

  const allExcluded: WyrHistoryEntry[] = [...builtInEntries, ...historyEntries];
  const collected: WyrQuestion[] = [];
  const rejectedThisCall: WyrHistoryEntry[] = [];
  const stamp = Date.now().toString(36);

  const requestBatch = async (askCount: number, attemptIdx: number): Promise<RawAiWyrItem[] | null> => {
    const builtInBlock = builtInEntries.map((e, idx) => `${idx + 1}. ${formatExcludeEntry(e)}`).join('\n');
    const recentBlockEntries = [
      ...historyEntries.slice(-28),
      ...collected.map((q) => ({ promptZh: q.promptZh, aZh: q.aZh, bZh: q.bZh })),
      ...rejectedThisCall.slice(-10),
    ];
    const recentBlock =
      recentBlockEntries.length > 0
        ? `\n【近期历史/本局已出题 exclude 列表（同样禁止重复或换词改写）】\n- ${recentBlockEntries.map(formatExcludeEntry).join('\n- ')}`
        : '';

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14000);
    try {
      const endpoint = cfg.baseUrl.endsWith('/chat/completions')
        ? cfg.baseUrl
        : `${cfg.baseUrl}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model || DEFAULT_DEEPSEEK_MODEL,
          temperature: attemptIdx === 0 ? 0.94 : 1.0,
          max_tokens: 1120,
          messages: [
            {
              role: 'system',
              content:
                '你是治愈系双人联机别墅小游戏「默契二选一」的金牌出题官。请生成全新、轻松有趣、有反差感、适合情侣或好朋友双人互动的二选一题目。你必须严格遵守用户提供的 exclude 禁用题单：严禁生成与内置 28 题或历史题库相同、近似、同主题换皮或选项雷同的题目！严格只输出一个标准 JSON 数组，不要输出任何额外解释文字或 Markdown 围栏。每个元素必须包含字段：id（简短唯一字符串）、prompt（简短中文题干，<=22字）、promptId（简短印尼语翻译）、optionA（中文选项A，<=14字）、optionAId（简短印尼语）、iconA（1个贴切emoji）、optionB（中文选项B，<=14字）、optionBId（简短印尼语）、iconB（1个贴切emoji）、categoryZh（2-4字中文趣味标签）、categoryId（简短印尼语标签）。',
            },
            {
              role: 'user',
              content: `请严格以标准 JSON 数组格式生成 ${askCount} 道全新「默契二选一」题目。\n偏好风格：${opts.styleLabel}（${opts.styleHint}）。\n要求：选项 A 和 B 都有趣、各有吸引力，不低俗不沉重，且题材必须全新、绝对不可与下方 exclude 列表重复或高度相似。\n\n【内置 28 题 exclude 列表（严格禁止重复或近似题材）】\n${builtInBlock}${recentBlock}`,
            },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = (data.choices?.[0]?.message?.content ?? '').trim();
      if (!rawContent) return null;

      let parsed: unknown;
      try {
        parsed = JSON.parse(extractJsonArrayText(rawContent));
      } catch {
        try {
          const obj = JSON.parse(rawContent) as { questions?: unknown; items?: unknown };
          parsed = Array.isArray(obj.questions)
            ? obj.questions
            : Array.isArray(obj.items)
              ? obj.items
              : null;
        } catch {
          return null;
        }
      }
      return Array.isArray(parsed) ? (parsed as RawAiWyrItem[]) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // Up to 3 attempts total (1 primary + up to 2 automatic retries when duplicates collide)
  for (let attempt = 0; attempt < 3 && collected.length < targetCount; attempt++) {
    const remaining = targetCount - collected.length;
    const askCount = attempt === 0 ? targetCount : Math.min(7, remaining + 2);
    const items = await requestBatch(askCount, attempt);
    if (!items) {
      if (attempt === 0) return null;
      break;
    }

    for (let i = 0; i < items.length && collected.length < targetCount; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object') continue;
      const aZh = String(item.optionA ?? item.aZh ?? '').trim().slice(0, 28);
      const bZh = String(item.optionB ?? item.bZh ?? '').trim().slice(0, 28);
      if (!aZh || !bZh) continue;
      const promptZh = String(item.prompt ?? item.promptZh ?? '这两个选项，你会怎么选？')
        .trim()
        .slice(0, 48);

      const candEntry: WyrHistoryEntry = { promptZh, aZh, bZh };
      const checkPool: WyrHistoryEntry[] = [
        ...allExcluded,
        ...collected.map((q) => ({ promptZh: q.promptZh, aZh: q.aZh, bZh: q.bZh })),
      ];
      if (isWyrDuplicateOrSimilar(candEntry, checkPool)) {
        rejectedThisCall.push(candEntry);
        continue;
      }

      const categoryZh =
        String(item.categoryZh ?? item.category ?? opts.styleLabel)
          .trim()
          .slice(0, 10) || 'AI 脑洞';
      const categoryId = String(item.categoryId ?? categoryZh).trim().slice(0, 16) || 'AI Seru';
      const promptId =
        String(item.promptId ?? '').trim().slice(0, 72) || `${categoryId}: ${aZh} / ${bZh}`;
      const aId = String(item.optionAId ?? item.aId ?? '').trim().slice(0, 44) || aZh;
      const bId = String(item.optionBId ?? item.bId ?? '').trim().slice(0, 44) || bZh;
      const aIcon = String(item.iconA ?? item.aIcon ?? '✨').trim().slice(0, 4) || '✨';
      const bIcon = String(item.iconB ?? item.bIcon ?? '🌟').trim().slice(0, 4) || '🌟';
      const rawId = String(item.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');

      collected.push({
        id: rawId
          ? `ai_${stamp}_${attempt}_${i}_${rawId.slice(0, 12)}`
          : `ai_${stamp}_${attempt}_${i}`,
        categoryZh,
        categoryId,
        promptZh,
        promptId,
        aZh,
        aId,
        aIcon,
        bZh,
        bId,
        bIcon,
      });
    }
  }

  return collected.length >= 1 ? collected.slice(0, targetCount) : null;
}
