import type { MastermindState, TurtleSoupState, TurtleSoupVerdict } from '../types';

export interface TurtleSoupPuzzle {
  id: string;
  title: string;
  genre: '温馨治愈' | '日常脑洞' | '轻悬疑反转';
  difficulty: '⭐' | '⭐⭐' | '⭐⭐⭐';
  surface: string;
  truth: string;
  hints: [string, string, string];
  yesKeywords: string[];
  nearKeywords: string[];
  noKeywords: string[];
}

export const TURTLE_SOUP_PUZZLES: TurtleSoupPuzzle[] = [
  {
    id: 'ts_01',
    title: '凌晨三点的热牛奶',
    genre: '温馨治愈',
    difficulty: '⭐',
    surface: '女孩每天晚上睡前都会在厨房桌上放一杯热牛奶，第二天醒来杯子总是空的，但屋里除了她没有任何人。直到某天她忘了放牛奶，半夜却被一阵急促的敲门声惊醒。',
    truth: '女孩独居，但阳台连着隔壁独居老奶奶家的小猫通道。每晚老奶奶都会隔着纱窗顺手把自家猫喝完牛奶后舔干净的杯子拿去洗净放回，并悄悄放一颗糖。那天没放牛奶，老奶奶以为女孩生病了，急忙半夜来敲门关心她。',
    hints: [
      '喝掉牛奶的并不是人类，也不是什么可怕的东西。',
      '敲门的人住在她非常近的地方，平时很关心她的生活规律。',
      '牛奶其实是给一只常来串门的小猫喝的，邻居把这当成女孩平安的信号。',
    ],
    yesKeywords: ['猫', '宠物', '邻居', '奶奶', '老人', '动物', '关心', '生病', '平安', '信号', '喝'],
    nearKeywords: ['邻居担心', '小猫喝', '老奶奶', '以为她生病', '独居老人'],
    noKeywords: ['鬼', '小偷', '凶手', '毒', '梦游', '分身', '外星'],
  },
  {
    id: 'ts_02',
    title: '雨天的两把伞',
    genre: '温馨治愈',
    difficulty: '⭐',
    surface: '男孩明明只带了一把伞出门，傍晚淋着小雨回到家，手里却拿着两把完全陌生的伞，还笑得很开心。',
    truth: '男孩是社区失物招领处的志愿者，路上看到一位老爷爷没带伞，就把自己的伞送给了对方；随后他顺路去咖啡馆帮店主取回两把客人遗落、准备登记进失物招领箱的旧伞，怕弄湿干脆夹在怀里淋着小雨走回家。',
    hints: [
      '男孩把自己原本的那把伞给了别人。',
      '那两把陌生雨伞并不是他偷的或买的，而是要帮人保管的。',
      '他在帮咖啡馆或失物招领处把客人遗落的伞带回去登记。',
    ],
    yesKeywords: ['送', '借', '别人', '失物', '招领', '遗落', '咖啡', '帮忙', '归还', '老人'],
    nearKeywords: ['失物招领', '把伞借给', '客人遗落', '送给别人'],
    noKeywords: ['偷', '抢', '分手', '吵架', '鬼'],
  },
  {
    id: 'ts_03',
    title: '永远慢五分钟的挂钟',
    genre: '温馨治愈',
    difficulty: '⭐⭐',
    surface: '客厅墙上的老挂钟明明走得很准，男主人却每个月都故意把它调慢五分钟。女主人发现后不但没生气，反而偷偷亲了他一下。',
    truth: '女主人每天早上出门坐早班公交车前总会看一眼客厅挂钟，但其实她以为挂钟快了十分钟，所以总提前出门；男主人心疼她睡不够，又不想直接戳破让她着急，于是每月悄悄调慢几分钟，等她发现男主人的小心思后感动不已。',
    hints: [
      '调慢时钟和女主人每天早上的作息习惯有关。',
      '男主人这么做纯粹是出于体贴，而不是为了恶作剧。',
      '男主人想让爱早起赶车的女主人多睡几分钟。',
    ],
    yesKeywords: ['睡觉', '早起', '赶车', '上班', '体贴', '多睡', '时间', '习惯', '心疼', '温柔'],
    nearKeywords: ['多睡', '早起', '心疼她', '迟到'],
    noKeywords: ['出轨', '杀人', '不在场', '炸弹', '坏了'],
  },
  {
    id: 'ts_04',
    title: '停在七楼的电梯',
    genre: '日常脑洞',
    difficulty: '⭐',
    surface: '阿明住在十二楼。晴天时他总是坐电梯到七楼，再自己走楼梯上十二楼；但只要下雨天，他就能直接坐电梯到十二楼。为什么？',
    truth: '阿明是个个子很小的小朋友（或身材娇小），平时伸手最高只能按到七楼的电梯按钮；只有下雨天手里拿着雨伞时，他才能用伞尖戳到十二楼的按钮！',
    hints: [
      '这和电梯故障、七楼住着谁都没有关系。',
      '注意下雨天阿明身上多带了什么常见物品。',
      '阿明的身高不够高，平时够不到十二楼的按钮。',
    ],
    yesKeywords: ['矮', '身高', '小孩', '小朋友', '按钮', '够不着', '够不到', '雨伞', '伞', '戳'],
    nearKeywords: ['雨伞按', '够不到按钮', '个子矮', '小孩'],
    noKeywords: ['锻炼', '减肥', '鬼', '邻居', '电梯坏'],
  },
  {
    id: 'ts_05',
    title: '咖啡馆里的空杯子',
    genre: '日常脑洞',
    difficulty: '⭐⭐',
    surface: '一位客人走进咖啡馆点了一杯热美式，喝了一口后突然脸色大变，把杯子里的东西倒进纸巾里看了一眼，立刻掏出双倍小费冲出门外。',
    truth: '客人是一名正在准备求婚的男生，之前把定制求婚钻戒藏在口袋里却不小心掉进刚端来的咖啡杯中。他咬到硬物吓了一跳，倒出来发现居然是自己差点弄丢的戒指，喜出望外赶紧留了双倍小费冲去见女友。',
    hints: [
      '咖啡本身并没有变质或下毒，只是里面掉进了客人自己的重要物品。',
      '这件物品体积很小、质地坚硬，而且非常贵重。',
      '他正赶着去见一个非常重要的人，打算求婚。',
    ],
    yesKeywords: ['戒指', '求婚', '掉进', '硬物', '贵重', '东西', '女友', '寻找', '失而复得'],
    nearKeywords: ['戒指掉进', '求婚戒指', '钻戒'],
    noKeywords: ['蟑螂', '虫子', '毒', '难喝', '过期'],
  },
  {
    id: 'ts_06',
    title: '沙漠里的半根火柴',
    genre: '轻悬疑反转',
    difficulty: '⭐⭐',
    surface: '探险队在沙漠中央发现一名男子躺在沙地上，周围没有任何脚印，他身上什么装备也没带，手里却紧紧攥着半根折断的火柴。',
    truth: '男子和同伴乘坐的热气球在沙漠上空发生漏气即将坠落，即使丢光所有行李与衣物仍超重，只能靠抽火柴决定谁跳下去减轻重量。他不幸抽中了那根被折断的短火柴。',
    hints: [
      '周围没有脚印，说明他是从正上方落下来的。',
      '他原本并不是一个人，而是和同伴乘坐某种交通工具。',
      '半根火柴是用来“抽签”决定命运的。',
    ],
    yesKeywords: ['天上', '空中', '掉下', '热气球', '抽签', '超重', '跳', '同伴', '飞行', '短'],
    nearKeywords: ['热气球', '抽签', '从天上掉'],
    noKeywords: ['渴死', '点燃', '纵火', '谋杀', '迷路'],
  },
  {
    id: 'ts_07',
    title: '只点了一碗海龟汤的船长',
    genre: '轻悬疑反转',
    difficulty: '⭐⭐⭐',
    surface: '一名曾经遭遇海难幸存的船长走进海边餐厅，点了一碗真正的海龟汤。他只尝了一口，便突然痛哭流涕。',
    truth: '当年海难漂流在荒岛上时，同伴为了让他活下去，骗他说锅里熬的是“海龟汤”，其实根本没有海龟，而是同伴用最后一点干粮和牺牲自己换来的食物（经典版本中为同伴的肉或心爱的宠物）。船长如今尝到真正的海龟汤味道完全不同，瞬间明白了当年的真相。',
    hints: [
      '餐厅里的海龟汤本身没有任何问题，味道很正宗。',
      '船长以前在海难时，也“喝过”别人给他的“海龟汤”。',
      '尝过真正的海龟汤后，他意识到当年喝的根本不是海龟。',
    ],
    yesKeywords: ['以前', '海难', '味道', '不一样', '不同', '骗', '同伴', '不是海龟', '真相', '荒岛'],
    nearKeywords: ['味道不一样', '当年不是海龟', '同伴骗'],
    noKeywords: ['太咸', '难吃', '毒', '海龟是他养的', '老板是凶手'],
  },
  {
    id: 'ts_08',
    title: '关灯后的欢呼声',
    genre: '温馨治愈',
    difficulty: '⭐',
    surface: '男子推开家门发现屋里一片漆黑，他顺手打开电灯开关的瞬间，角落里突然冲出一群人齐声大喊，男子却笑得合不拢嘴，马上又把灯关掉了。',
    truth: '今天是男子的生日，朋友们躲在客厅准备了惊喜派对和插满蜡烛的生日蛋糕。他进门开灯看见惊喜后开心极了，为了让生日蛋糕上的烛光更有氛围、方便许愿吹蜡烛，便笑着又把灯关上。',
    hints: [
      '冲出来的人都是他非常亲近的朋友或家人。',
      '今天是一个一年只有一次的特殊日子。',
      '把灯重新关掉是为了让某种发光的小东西更好看。',
    ],
    yesKeywords: ['生日', '惊喜', '派对', '蜡烛', '蛋糕', '朋友', '许愿', '吹蜡烛', '庆祝'],
    nearKeywords: ['生日惊喜', '吹蜡烛', '生日蛋糕'],
    noKeywords: ['鬼', '小偷', '绑架', '停电', '捉迷藏'],
  },
  {
    id: 'ts_09',
    title: '照相馆里的闭眼合照',
    genre: '日常脑洞',
    difficulty: '⭐⭐',
    surface: '摄影师帮一对双胞胎姐妹拍完照，冲印出来后发现照片上两人都闭着眼睛，但姐妹俩看到照片后不但没要求重拍，还夸摄影师技术真好。',
    truth: '这是一张在复古影楼拍的“午睡/晚安主题”艺术照（或两人在拍睡美人童话风写真），闭着眼睛安详微笑正是她们专门要求的构图效果。',
    hints: [
      '闭上眼睛并不是抓拍失误或眨眼。',
      '姐妹俩事前就和摄影师沟通好了拍摄风格。',
      '她们拍的是睡觉、晚安或睡美人主题的创意写真。',
    ],
    yesKeywords: ['主题', '故意', '睡觉', '午睡', '写真', '要求', '设计', '童话', '装睡', '摆拍'],
    nearKeywords: ['睡觉主题', '故意闭眼', '睡美人', '晚安写真'],
    noKeywords: ['盲人', '死了', '灵异', '闪光灯太亮'],
  },
  {
    id: 'ts_10',
    title: '书房里的湿脚印',
    genre: '轻悬疑反转',
    difficulty: '⭐⭐',
    surface: '深冬大雪夜，侦探走进一间门窗紧锁的温暖书房，发现地毯中央有一滩水渍，旁边却没有任何杯子或漏水痕迹，侦探立刻笑道：“原来凶手是自己跑掉的。”',
    truth: '根本没有真正的谋杀案——那是屋主的小孙子偷偷在院子里堆了一个迷你雪人抱进书房想送给爷爷当惊喜，结果书房壁炉太暖和，小雪人融化成了一滩水，只剩下两颗扣子眼睛。',
    hints: [
      '这并不是一起凶杀案，侦探只是在开玩笑。',
      '那滩水原本是固态的，因为书房很暖和才变成了水。',
      '它来自窗外的大雪，是家里小朋友抱进来的。',
    ],
    yesKeywords: ['雪', '雪人', '冰', '融化', '化了', '暖和', '孩子', '玩笑', '不是凶杀'],
    nearKeywords: ['雪人融化', '小雪人', '冰块化了'],
    noKeywords: ['血', '毒', '密室杀人', '水管漏水', '屋顶漏雨'],
  },
  {
    id: 'ts_11',
    title: '总是买两份的拉面',
    genre: '温馨治愈',
    difficulty: '⭐⭐',
    surface: '深夜面馆里，一位独身大叔每天都点两碗热腾腾的拉面，自己吃完一碗后，看着对面那碗原封不动的拉面坐十分钟就结账离开。老板一直以为他在思念故人，直到某天真相让老板笑出声。',
    truth: '大叔是隔壁写字楼的夜班保安，他和刚下班的儿子（或夜班搭档）刚好错开十分钟交班，但店里深夜点两碗送卤蛋，大叔怕面坨了故意先吃自己的，等他一走，下一分钟换班的搭档就会准时进来吃掉那碗刚泡得正入味的面。',
    hints: [
      '大叔并没有失去亲人，故事其实很轻松温暖。',
      '那第二碗面并没有被浪费倒掉。',
      '在大叔离开后不久，会有另一个熟人紧接着来吃。',
    ],
    yesKeywords: ['别人吃', '朋友', '家人', '儿子', '搭档', '换班', '交班', '没浪费', '后面来', '优惠'],
    nearKeywords: ['换班', '交班', '后面来吃', '搭档来吃'],
    noKeywords: ['去世', '鬼', '妻子死了', '大胃王', '浪费'],
  },
  {
    id: 'ts_12',
    title: '音乐盒停转的那一刻',
    genre: '轻悬疑反转',
    difficulty: '⭐⭐⭐',
    surface: '马戏团的杂技演员小雅蒙着眼睛走钢丝，一直全神贯注。突然场边的音乐盒因为发条松了提前停转，小雅立刻惨叫一声摔了下来。',
    truth: '小雅练习蒙眼走钢丝时，一直靠音乐盒旋律的时长来判断自己有没有走到终点平台。音乐盒提前停转，让她误以为自己已经走到钢丝尽头，于是安心地迈步转向地面，结果一脚踏空。',
    hints: [
      '音乐盒停转本身并没有发出吓人的噪音，也没有人剪断钢丝。',
      '因为蒙着眼睛，小雅需要借助声音判断某个关键信息。',
      '她用音乐结束的时间来判断自己是否已经走到了钢丝终点。',
    ],
    yesKeywords: ['终点', '时间', '判断', '以为到了', '踏空', '距离', '蒙眼', '音乐结束', '节奏'],
    nearKeywords: ['以为走到终点', '音乐停了以为到了', '靠音乐判断距离'],
    noKeywords: ['钢丝断', '吓到', '推下去', '恐高', '地震'],
  },
];

export function getTurtleSoupPuzzle(idx: number): TurtleSoupPuzzle {
  const safe = ((idx % TURTLE_SOUP_PUZZLES.length) + TURTLE_SOUP_PUZZLES.length) % TURTLE_SOUP_PUZZLES.length;
  return TURTLE_SOUP_PUZZLES[safe];
}

export function createInitialTurtleSoup(puzzleIdx = 0, round = 1): TurtleSoupState {
  const p = getTurtleSoupPuzzle(puzzleIdx);
  return {
    puzzleId: p.id,
    puzzleIdx: ((puzzleIdx % TURTLE_SOUP_PUZZLES.length) + TURTLE_SOUP_PUZZLES.length) % TURTLE_SOUP_PUZZLES.length,
    hintsRevealed: 0,
    truthRevealed: false,
    qaList: [],
    round,
  };
}

/**
 * Local keyword-based Turtle Soup referee fallback (runs offline or when AI times out).
 */
export function judgeTurtleSoupLocally(
  puzzle: TurtleSoupPuzzle,
  rawQuestion: string
): { verdict: TurtleSoupVerdict; reply: string; fromAi: boolean } {
  const q = rawQuestion.trim().toLowerCase();
  if (!q) {
    return { verdict: 'irrelevant', reply: '请提出一个可以用“是/不是”回答的推理问题哦～', fromAi: false };
  }

  for (const kw of puzzle.nearKeywords) {
    if (q.includes(kw.toLowerCase())) {
      return {
        verdict: 'close',
        reply: '🎉 你已经踩到核心反转点啦！再顺着这个思路拼完整就能揭晓汤底～',
        fromAi: false,
      };
    }
  }

  let yesHits = 0;
  for (const kw of puzzle.yesKeywords) {
    if (q.includes(kw.toLowerCase())) yesHits++;
  }
  if (yesHits >= 2) {
    return {
      verdict: 'close',
      reply: '🎉 非常接近真相了！你提到的关键词正是解开谜题的重要拼图！',
      fromAi: false,
    };
  }
  if (yesHits === 1) {
    return {
      verdict: 'yes',
      reply: '✅ 是的！这个方向是对的，试着再往深一层追问看看～',
      fromAi: false,
    };
  }

  for (const kw of puzzle.noKeywords) {
    if (q.includes(kw.toLowerCase())) {
      return {
        verdict: 'no',
        reply: '❌ 不是哦，这方面是误导方向，换个角度想想看吧～',
        fromAi: false,
      };
    }
  }

  // Light character overlap against truth text
  const truth = puzzle.truth;
  let overlap = 0;
  for (const ch of q) {
    if (/[\u4e00-\u9fa5]/.test(ch) && truth.includes(ch)) overlap++;
  }
  if (overlap >= 4) {
    return {
      verdict: 'yes',
      reply: '✅ 是的，有一点关联！可以继续细化你的猜测。',
      fromAi: false,
    };
  }
  return {
    verdict: 'irrelevant',
    reply: '⚪ 这条线索关系不大，或者对推理主线没有直接影响，换个问题试试～',
    fromAi: false,
  };
}

// === 2F Study: 4-Color Mastermind (1A2B Logic Deduction) ===
export interface MastermindColorDef {
  id: number;
  name: string;
  short: string;
  hex: string;
  border: string;
}

export const MASTERMIND_COLORS: MastermindColorDef[] = [
  { id: 0, name: '莓果红', short: '红', hex: '#d94d4d', border: '#8f2626' },
  { id: 1, name: '琥珀橘', short: '橘', hex: '#eb8c3b', border: '#9c5218' },
  { id: 2, name: '暖阳黄', short: '黄', hex: '#f0ca4d', border: '#9e7d19' },
  { id: 3, name: '森林绿', short: '绿', hex: '#549c64', border: '#2e633a' },
  { id: 4, name: '晴空蓝', short: '蓝', hex: '#4f8fd4', border: '#29578c' },
  { id: 5, name: '薰衣草紫', short: '紫', hex: '#966cc9', border: '#5c3a87' },
];

export function generateRandomMastermindCode(): number[] {
  const pool = [0, 1, 2, 3, 4, 5];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 4);
}

/**
 * Classic 4-color Mastermind / 1A2B evaluation:
 * - exact (🟢): right color in the right slot
 * - misplaced (🟡): right color in a different slot
 */
export function evaluateMastermindGuess(
  secret: number[],
  guess: number[]
): { exact: number; misplaced: number } {
  let exact = 0;
  const sRem: number[] = [];
  const gRem: number[] = [];
  for (let i = 0; i < 4; i++) {
    if (secret[i] === guess[i]) {
      exact++;
    } else {
      sRem.push(secret[i]);
      gRem.push(guess[i]);
    }
  }
  let misplaced = 0;
  for (const g of gRem) {
    const idx = sRem.indexOf(g);
    if (idx !== -1) {
      misplaced++;
      sRem.splice(idx, 1);
    }
  }
  return { exact, misplaced };
}

export function createInitialMastermind(
  mode: 'coop' | 'versus' | 'race' = 'coop',
  setterRole: 'host' | 'guest' = 'host',
  setterName = '小屋密码箱',
  round = 1
): MastermindState {
  if (mode === 'versus') {
    return {
      mode: 'versus',
      phase: 'setting_secret',
      setterRole,
      setterName,
      secret: [],
      maxAttempts: 8,
      guesses: [],
      round,
    };
  }
  if (mode === 'race') {
    return {
      mode: 'race',
      phase: 'playing',
      setterRole: 'host',
      setterName: '双人计时竞速锁',
      secret: generateRandomMastermindCode(),
      maxAttempts: 8,
      guesses: [],
      round,
      startedAt: Date.now(),
      raceProgress: {
        host: { finished: false, won: false, steps: 0, elapsedMs: 0, guesses: [] },
        guest: { finished: false, won: false, steps: 0, elapsedMs: 0, guesses: [] },
      },
    };
  }
  return {
    mode: 'coop',
    phase: 'playing',
    setterRole: 'host',
    setterName: '书房随机密码锁',
    secret: generateRandomMastermindCode(),
    maxAttempts: 8,
    guesses: [],
    round,
  };
}
