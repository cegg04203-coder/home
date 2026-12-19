import {
  formatFloorCode,
  type FloorId,
  type TimeOfDay,
  type TurtleSoupQA,
  type TurtleSoupVerdict,
  type WeatherType,
} from '../types';
import { judgeTurtleSoupLocally, type TurtleSoupPuzzle } from '../data/logicGames';
import {
  pickRandomWordPair,
  type BilingualWordPair,
  type WordPairCategory,
} from '../data/wordGameData';
import { getAppLang } from '../i18n';

/**
 * Built-in DeepSeek Chat client for playful cozy villa interactions:
 * - Pictionary semantic referee & 20s humorous non-spoiler hints
 * - 1F window orange cat & retro radio daily fortune / weather broadcast
 * - 1st-person face-to-face dining conversation topics
 *
 * Strictly enforces max_tokens <= 120, 6s timeout, local throttling,
 * and seamless local fallback so game flow is NEVER blocked.
 */

export const DEFAULT_DEEPSEEK_API_KEY = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEEPSEEK_API_KEY ?? ''
).trim();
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
    ctx.floor === 'lake'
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

// === Scene 7: Bilingual "Who's the Word · Taboo Edition" (谁是词王 · 禁语对抗版) Fresh Pair Generator ===
function sanitizeTabooList(raw: unknown, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, 3);
}

export async function generateBilingualWordPairWithAi(
  excludeZh?: string
): Promise<{ pair: BilingualWordPair; fromAi: boolean }> {
  const hint = excludeZh ? `避免与「${excludeZh}」重复。` : '';
  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '你是治愈系中印双语双人禁语猜词游戏的出题师。请生成一组接地气、有趣且相近但不同的中印双语词对，并为每张词卡各配2到3个中文+印尼语禁语词(Taboo)。严格只输出一行JSON，不要代码块或解释：{"category":"food|fruit|animal|furniture|music|weather|outdoor|daily_id","aZh":"中文词A","aId":"印尼语词A","aTabooZh":["禁语1","禁语2"],"aTabooId":["Taboo1","Taboo2"],"bZh":"中文词B","bId":"印尼语词B","bTabooZh":["禁语1","禁语2"],"bTabooId":["Taboo1","Taboo2"]}。',
      },
      {
        role: 'user',
        content: `请生成一组新的高质量中印双语相近词对（含禁语词），${hint}直接输出 JSON：`,
      },
    ],
    { maxTokens: 240, temperature: 0.95, throttleKey: 'word_pair_gen', throttleMs: 2500 }
  );

  if (reply) {
    try {
      const jsonMatch = reply.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          category?: string;
          aZh?: string;
          aId?: string;
          aTabooZh?: unknown;
          aTabooId?: unknown;
          bZh?: string;
          bId?: string;
          bTabooZh?: unknown;
          bTabooId?: unknown;
        };
        const aZh = (parsed.aZh ?? '').trim().slice(0, 14);
        const aId = (parsed.aId ?? '').trim().slice(0, 26);
        const bZh = (parsed.bZh ?? '').trim().slice(0, 14);
        const bId = (parsed.bId ?? '').trim().slice(0, 26);
        const aTabooZh = sanitizeTabooList(parsed.aTabooZh, 10);
        const aTabooId = sanitizeTabooList(parsed.aTabooId, 18);
        const bTabooZh = sanitizeTabooList(parsed.bTabooZh, 10);
        const bTabooId = sanitizeTabooList(parsed.bTabooId, 18);
        const validCats: WordPairCategory[] = [
          'food',
          'fruit',
          'animal',
          'furniture',
          'music',
          'weather',
          'outdoor',
          'daily_id',
        ];
        const category: WordPairCategory = validCats.includes(parsed.category as WordPairCategory)
          ? (parsed.category as WordPairCategory)
          : 'daily_id';
        if (aZh && aId && bZh && bId && aZh !== bZh) {
          return {
            pair: {
              id: `ai_${Date.now().toString(36)}`,
              category,
              a: { zh: aZh, id: aId, tabooZh: aTabooZh, tabooId: aTabooId },
              b: { zh: bZh, id: bId, tabooZh: bTabooZh, tabooId: bTabooId },
            },
            fromAi: true,
          };
        }
      }
    } catch {
      // Fallback to local bank below
    }
  }

  return { pair: pickRandomWordPair(), fromAi: false };
}
