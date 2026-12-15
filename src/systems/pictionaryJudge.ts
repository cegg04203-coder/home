import {
  callDeepSeekChat,
  getEffectiveApiKey,
  loadAiConfig,
  saveAiConfig,
  type AiConfig,
} from './deepseek';

/**
 * Smart fuzzy + synonym matcher + built-in DeepSeek AI semantic referee & humorous hint generator
 * for 32x32 Pixel Pictionary.
 */

export type AiJudgeConfig = AiConfig;

export function loadAiJudgeConfig(): AiJudgeConfig {
  return loadAiConfig();
}

export function saveAiJudgeConfig(cfg: AiJudgeConfig): void {
  saveAiConfig(cfg);
}

/** Curated synonym dictionary for built-in words + Christmas theme words */
export const WORD_SYNONYMS: Record<string, string[]> = {
  橘猫: ['猫', '小猫', '猫咪', '大橘', '橙猫', '橘子猫', '猫猫'],
  咖啡: ['拿铁', '美式', '热咖啡', '咖啡杯', '黑咖啡', '手冲咖啡', '摩卡'],
  草莓蛋糕: ['蛋糕', '奶油蛋糕', '小蛋糕', '草莓奶油蛋糕', '生日蛋糕', '甜点'],
  向日葵: ['太阳花', '葵花'],
  彩虹: ['七色彩虹', '虹'],
  月亮: ['弯月', '月牙', '明月', '新月'],
  雨伞: ['伞', '小伞', '阳伞'],
  热气球: ['气球', '飞艇'],
  壁炉: ['火炉', '暖炉', '壁炉火'],
  台灯: ['灯', '床头灯', '小台灯', '落地灯'],
  吉他: ['木吉他', '电吉他', '琴'],
  西瓜: ['大西瓜', '冰西瓜'],
  雪人: ['小雪人', '堆雪人'],
  小船: ['船', '帆船', '木船', '小舟'],
  书本: ['书', '书籍', '日记本', '笔记本', '课本'],
  爱心: ['心', '红心', '心形', '桃心'],
  云朵: ['云', '白云', '乌云'],
  松树: ['树', '大树', '常青树', '杉树'],
  蝴蝶: ['彩蝶', '小蝴蝶', '飞蛾'],
  冰淇淋: ['冰激凌', '雪糕', '甜筒', '冰淇凌'],
  照相机: ['相机', '拍立得', '单反'],
  收音机: ['电台', '音响', '录音机'],
  风筝: ['纸鸢'],
  荷包蛋: ['煎蛋', '太阳蛋', '鸡蛋', '蛋'],
  仙人掌: ['仙人球', '多肉', '盆栽'],
  企鹅: ['小企鹅'],
  蘑菇: ['小蘑菇', '香菇', '毒蘑菇'],
  星星: ['五角星', '星', '恒星', '小星星'],
  奶茶: ['珍珠奶茶', '波霸奶茶', '茶'],
  樱桃: ['车厘子', '小樱桃'],
  // Christmas theme words
  圣诞树: ['松树', '节日树', '装饰树'],
  圣诞老人: ['圣诞爷爷', '圣诞老公公', '老人'],
  姜饼人: ['姜饼', '小饼干人', '饼干人'],
  圣诞袜: ['袜子', '长袜', '红袜子', '壁炉袜'],
  驯鹿: ['麋鹿', '小鹿', '梅花鹿', '圣诞鹿', '鹿'],
  拐杖糖: ['圣诞糖', '棒棒糖', '糖果', '拐杖'],
  热可可: ['热巧克力', '可可', '巧克力奶', '热巧'],
  圣诞花环: ['花环', '松枝花环', '门环'],
  雪橇: ['雪车', '鹿车'],
  礼物盒: ['礼盒', '礼物', '圣诞礼物', '惊喜盒'],
  雪花: ['雪', '白雪', '飘雪', '雪片'],
  金铃铛: ['铃铛', '圣诞铃', '小铃铛', '铃'],
  冬青果: ['冬青', '槲寄生', '红果', '浆果'],
  圣诞帽: ['小红帽', '红帽子', '帽子'],
  壁炉火: ['壁炉', '炉火', '篝火', '火'],
  树桩蛋糕: ['树干蛋糕', '圣诞蛋糕', '木头蛋糕', '蛋糕卷'],
};

export function getSynonymsForWord(word: string): string[] {
  return WORD_SYNONYMS[word.trim()] ?? [];
}

/**
 * Strip punctuation, spaces, and conversational filler particles for resilient Chinese/English matching.
 */
export function normalizeGuessText(raw: string): string {
  let s = raw
    .trim()
    .toLowerCase()
    .replace(/[\s~～!！?？,，.。;；:：'"“”‘’()（）【】[\]<>《》\-—_+*=]/g, '');
  s = s.replace(/^(这是|那是|是不是|应该是|难道是|我猜是|猜是|一个|一只|一颗|一根|一杯|一块|一把|一棵)/, '');
  s = s.replace(/(吗|呢|呀|啊|吧|嘛|哦|噢|啦|对不对|对吗)$/, '');
  return s;
}

export function matchGuessLocally(guessRaw: string, targetRaw: string, extraSynonyms: string[] = []): boolean {
  const guess = normalizeGuessText(guessRaw);
  const target = normalizeGuessText(targetRaw);
  if (!guess || !target) return false;

  if (guess === target) return true;
  if (target.length >= 2 && guess.includes(target)) return true;

  const syns = [...getSynonymsForWord(targetRaw), ...extraSynonyms]
    .map(normalizeGuessText)
    .filter(Boolean);
  for (const syn of syns) {
    if (guess === syn) return true;
    if (syn.length >= 2 && guess.includes(syn)) return true;
  }

  if (target.length >= 3 && guess.length >= 2) {
    let matchedChars = 0;
    const gChars = new Set(guess.split(''));
    for (const ch of target) {
      if (gChars.has(ch)) matchedChars++;
    }
    if (matchedChars >= target.length - 1 && Math.abs(guess.length - target.length) <= 2) {
      return true;
    }
  }

  return false;
}

/**
 * Built-in DeepSeek semantic referee.
 * E.g. target="圣诞树", guess="杉树挂彩灯" -> YES!
 */
export async function judgeGuessWithAi(
  guess: string,
  targetWord: string,
  cfg?: AiJudgeConfig
): Promise<boolean> {
  const effectiveCfg = cfg ?? loadAiJudgeConfig();
  if (!getEffectiveApiKey(effectiveCfg)) return false;
  const cleanGuess = guess.trim();
  if (!cleanGuess || cleanGuess.length > 30) return false;

  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '你是“你画我猜”游戏的语义裁判。判断玩家的猜测词/描述是否与谜底词同义、近义、俗称或明确描绘了同一事物（例如谜底“圣诞树”猜“杉树挂彩灯”算对）。严格只输出 YES 或 NO。',
      },
      {
        role: 'user',
        content: `谜底：${targetWord}\n玩家猜测：${cleanGuess}\n是否判对？只输出 YES 或 NO。`,
      },
    ],
    {
      maxTokens: 12,
      temperature: 0,
      throttleKey: `pic_judge_${cleanGuess}`,
      throttleMs: 800,
      config: effectiveCfg,
    }
  );
  if (!reply) return false;
  return reply.toUpperCase().startsWith('YES');
}

/**
 * Built-in DeepSeek humorous non-spoiler clue generator (triggered at 20s remaining or manually).
 */
export async function generateAiHint(word: string, cfg?: AiJudgeConfig): Promise<string> {
  const fallback = `字数提示：共 ${word.length} 个字，首字为「${word[0]}」`;
  const effectiveCfg = cfg ?? loadAiJudgeConfig();
  if (!getEffectiveApiKey(effectiveCfg)) return fallback;

  const reply = await callDeepSeekChat(
    [
      {
        role: 'system',
        content:
          '你是“你画我猜”的幽默提示员。请用不超过22个中文字给出一句机智可爱、温柔幽默的联想提示，绝对不能包含谜底里的任何一个字，也不加引号。',
      },
      {
        role: 'user',
        content: `谜底词是「${word}」，请给一句幽默但不剧透的提示：`,
      },
    ],
    {
      maxTokens: 64,
      temperature: 0.85,
      throttleKey: `pic_hint_${word}`,
      throttleMs: 3500,
      config: effectiveCfg,
    }
  );

  if (!reply) return fallback;
  const cleaned = reply.replace(/^["“]|["”]$/g, '').slice(0, 44);
  // Safety check: if AI accidentally leaked the full target word, fall back cleanly!
  if (cleaned.includes(word)) return fallback;
  return `🤖 AI 提示：${cleaned}`;
}
