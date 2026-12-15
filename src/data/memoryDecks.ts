export interface MemoryCardDesign {
  key: string;
  icon: string;
  name: string;
  accent: string;
}

export type MemoryThemeId = 'villa' | 'christmas' | 'desserts' | 'nature';

export interface MemoryDeckTheme {
  id: MemoryThemeId;
  label: string;
  badge: string;
  backBg: string;
  cards: MemoryCardDesign[];
}

/**
 * Each theme holds 22 distinct, crisp cross-platform icons so even 6x6 (18 pairs)
 * draws a fresh rich random subset on every shuffle!
 */
export const MEMORY_DECKS: Record<MemoryThemeId, MemoryDeckTheme> = {
  villa: {
    id: 'villa',
    label: '🏠 别墅日常',
    badge: '暖木生活',
    backBg: 'linear-gradient(135deg, #6e3d28, #462417)',
    cards: [
      { key: 'cat', icon: '🐱', name: '窗边橘猫', accent: '#e58e49' },
      { key: 'fire', icon: '🔥', name: '暖木壁炉', accent: '#d96543' },
      { key: 'latte', icon: '☕', name: '手冲拿铁', accent: '#99603a' },
      { key: 'radio', icon: '📻', name: '复古收音机', accent: '#b47a44' },
      { key: 'fridge', icon: '🧊', name: '便签冰箱', accent: '#6b98a8' },
      { key: 'bed', icon: '🛏️', name: '双人暖床', accent: '#75966f' },
      { key: 'scope', icon: '🔭', name: '观星望远镜', accent: '#c99c45' },
      { key: 'chair', icon: '🛋️', name: '藤编躺椅', accent: '#b88456' },
      { key: 'vase', icon: '🏺', name: '时光珍藏', accent: '#8e6248' },
      { key: 'lamp', icon: '💡', name: '暖黄壁灯', accent: '#e4b34e' },
      { key: 'books', icon: '📚', name: '阁楼书架', accent: '#7c5d85' },
      { key: 'palette', icon: '🎨', name: '自由画板', accent: '#d66d75' },
      { key: 'frame', icon: '🖼️', name: '走廊画框', accent: '#a87c4f' },
      { key: 'piano', icon: '🎹', name: '木质琴键', accent: '#524b47' },
      { key: 'clock', icon: '🕰️', name: '复古座钟', accent: '#b5843f' },
      { key: 'tulip', icon: '🌷', name: '窗台郁金香', accent: '#df6b88' },
      { key: 'candle', icon: '🕯️', name: '香薰蜡烛', accent: '#e09e48' },
      { key: 'dining', icon: '🍽️', name: '暖木餐桌', accent: '#876348' },
      { key: 'guitar', icon: '🎸', name: '民谣吉他', accent: '#c46f3d' },
      { key: 'key', icon: '🔑', name: '别墅铜钥匙', accent: '#cfa044' },
      { key: 'headphone', icon: '🎧', name: '地下室耳机', accent: '#566d8c' },
      { key: 'vinyl', icon: '💿', name: '暖木黑胶', accent: '#6e7c85' },
    ],
  },
  christmas: {
    id: 'christmas',
    label: '🎄 圣诞冬日',
    badge: '节日限定',
    backBg: 'linear-gradient(135deg, #7e282d, #47161a)',
    cards: [
      { key: 'tree', icon: '🎄', name: '暖光圣诞树', accent: '#3e7351' },
      { key: 'cocoa', icon: '🍫', name: '肉桂热可可', accent: '#8f4c36' },
      { key: 'cake', icon: '🍰', name: '圣诞蛋糕', accent: '#b86245' },
      { key: 'santa', icon: '🎅', name: '圣诞老人', accent: '#c94343' },
      { key: 'bell', icon: '🔔', name: '金色铃铛', accent: '#d9a441' },
      { key: 'gift', icon: '🎁', name: '丝带礼盒', accent: '#c4524a' },
      { key: 'sock', icon: '🧦', name: '壁炉长袜', accent: '#a84448' },
      { key: 'candy', icon: '🍬', name: '圣诞糖果', accent: '#d9616a' },
      { key: 'snow', icon: '❄️', name: '冬夜飘雪', accent: '#6ca4c9' },
      { key: 'snowman', icon: '⛄', name: '围巾雪人', accent: '#789cb5' },
      { key: 'star', icon: '⭐', name: '树顶金星', accent: '#e6b84c' },
      { key: 'candle', icon: '🕯️', name: '冬夜烛光', accent: '#df9942' },
      { key: 'wine', icon: '🍷', name: '热红酒', accent: '#992d3b' },
      { key: 'cookie', icon: '🍪', name: '姜饼饼干', accent: '#b07442' },
      { key: 'deer', icon: '🦌', name: '雪夜驯鹿', accent: '#96613e' },
      { key: 'scarf', icon: '🧣', name: '红格围巾', accent: '#c44545' },
      { key: 'gloves', icon: '🧤', name: '保暖手套', accent: '#4f7a65' },
      { key: 'ribbon', icon: '🎀', name: '红丝带结', accent: '#d6536d' },
      { key: 'hearth', icon: '🔥', name: '暖冬壁炉', accent: '#db683b' },
      { key: 'pie', icon: '🥧', name: '肉桂苹果派', accent: '#bd7c44' },
      { key: 'carol', icon: '🎶', name: '圣诞颂歌', accent: '#6c7bb5' },
      { key: 'spark', icon: '✨', name: '初雪星光', accent: '#dfb54c' },
    ],
  },
  desserts: {
    id: 'desserts',
    label: '🍰 甜品果蔬',
    badge: '下午茶',
    backBg: 'linear-gradient(135deg, #8a4b5a, #522934)',
    cards: [
      { key: 'shortcake', icon: '🍰', name: '草莓蛋糕', accent: '#e06773' },
      { key: 'croissant', icon: '🥐', name: '黄油可颂', accent: '#d49046' },
      { key: 'pudding', icon: '🍮', name: '焦糖布丁', accent: '#d9a145' },
      { key: 'strawberry', icon: '🍓', name: '鲜甜草莓', accent: '#d64e5b' },
      { key: 'peach', icon: '🍑', name: '水蜜桃', accent: '#e89378' },
      { key: 'cherry', icon: '🍒', name: '红樱桃', accent: '#c23f52' },
      { key: 'tea', icon: '🍵', name: '抹茶热饮', accent: '#6c9c64' },
      { key: 'pancake', icon: '🥞', name: '蜂蜜松饼', accent: '#cc883d' },
      { key: 'cookie', icon: '🍪', name: '曲奇饼干', accent: '#a87043' },
      { key: 'icecream', icon: '🍨', name: '香草圣代', accent: '#8ca8c7' },
      { key: 'donut', icon: '🍩', name: '糖霜甜甜圈', accent: '#cf6f8e' },
      { key: 'choco', icon: '🍫', name: '醇香黑巧', accent: '#754632' },
      { key: 'grape', icon: '🍇', name: '紫提子', accent: '#7c5ca6' },
      { key: 'orange', icon: '🍊', name: '蜂蜜甜橙', accent: '#e68a39' },
      { key: 'melon', icon: '🍉', name: '冰镇西瓜', accent: '#d95763' },
      { key: 'pineapple', icon: '🍍', name: '黄金凤梨', accent: '#d6a438' },
      { key: 'kiwi', icon: '🥝', name: '翠绿奇异果', accent: '#6b9e4f' },
      { key: 'lemon', icon: '🍋', name: '清新柠檬', accent: '#dbbf3b' },
      { key: 'honey', icon: '🍯', name: '槐花蜂蜜', accent: '#d99834' },
      { key: 'dango', icon: '🍡', name: '三色团子', accent: '#d4829c' },
      { key: 'pretzel', icon: '🥨', name: '海盐碱水结', accent: '#ad6d3b' },
      { key: 'apple', icon: '🍎', name: '红富士苹果', accent: '#cf4848' },
    ],
  },
  nature: {
    id: 'nature',
    label: '🌌 星空自然',
    badge: '治愈自然',
    backBg: 'linear-gradient(135deg, #2b3f66, #1a2642)',
    cards: [
      { key: 'star', icon: '🌟', name: '猎户之星', accent: '#e6b84c' },
      { key: 'meteor', icon: '🌠', name: '许愿流星', accent: '#6ea8d6' },
      { key: 'moon', icon: '🌙', name: '弯弯新月', accent: '#d6b458' },
      { key: 'sunflower', icon: '🌻', name: '向日葵', accent: '#e0a938' },
      { key: 'leaf', icon: '🌿', name: '森林绿叶', accent: '#5c8f62' },
      { key: 'pine', icon: '🌲', name: '雪林松树', accent: '#457355' },
      { key: 'rainbow', icon: '🌈', name: '雨后彩虹', accent: '#d97a66' },
      { key: 'shell', icon: '🐚', name: '海风贝壳', accent: '#c99375' },
      { key: 'cloud', icon: '☁️', name: '软绵云朵', accent: '#7fa8c4' },
      { key: 'mountain', icon: '🏔️', name: '雪山晨曦', accent: '#6d8ba8' },
      { key: 'sakura', icon: '🌸', name: '春风樱花', accent: '#e396ad' },
      { key: 'maple', icon: '🍁', name: '秋日红枫', accent: '#cc5c3b' },
      { key: 'clover', icon: '🍀', name: '四叶草', accent: '#55995d' },
      { key: 'butterfly', icon: '🦋', name: '蓝翼蝴蝶', accent: '#5c9ad4' },
      { key: 'bee', icon: '🐝', name: '小蜜蜂', accent: '#d9a938' },
      { key: 'mushroom', icon: '🍄', name: '林间蘑菇', accent: '#cf534e' },
      { key: 'wave', icon: '🌊', name: '蔚蓝海浪', accent: '#4a8ec2' },
      { key: 'sun', icon: '☀️', name: '午后暖阳', accent: '#e8a838' },
      { key: 'hibiscus', icon: '🌺', name: '扶桑花', accent: '#db5c7b' },
      { key: 'cactus', icon: '🌵', name: '小仙人掌', accent: '#5e965b' },
      { key: 'bird', icon: '🐦', name: '青鸟', accent: '#5d8eb8' },
      { key: 'gem', icon: '💎', name: '星辰水晶', accent: '#6ab6db' },
    ],
  },
};
