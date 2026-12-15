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
      { key: 'cake', icon: '🍰', name: '姜饼树桩', accent: '#b86245' },
      { key: 'santa', icon: '🎅', name: '圣诞小红帽', accent: '#c94343' },
      { key: 'bell', icon: '🔔', name: '金色铃铛', accent: '#d9a441' },
      { key: 'gift', icon: '🎁', name: '丝带礼盒', accent: '#c4524a' },
      { key: 'sock', icon: '🧦', name: '壁炉长袜', accent: '#a84448' },
      { key: 'candy', icon: '🍬', name: '红白拐杖糖', accent: '#d9616a' },
      { key: 'snow', icon: '❄️', name: '冬夜飘雪', accent: '#6ca4c9' },
      { key: 'snowman', icon: '⛄', name: '围巾雪人', accent: '#789cb5' },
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
      { key: 'peach', icon: '🍑', name: '水蜜桃茶', accent: '#e89378' },
      { key: 'cherry', icon: '🍒', name: '红樱桃派', accent: '#c23f52' },
      { key: 'tea', icon: '🍵', name: '抹茶热饮', accent: '#6c9c64' },
      { key: 'pancake', icon: '🥞', name: '蜂蜜松饼', accent: '#cc883d' },
      { key: 'cookie', icon: '🍪', name: '曲奇饼干', accent: '#a87043' },
      { key: 'icecream', icon: '🍨', name: '香草圣代', accent: '#8ca8c7' },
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
      { key: 'sunflower', icon: '🌻', name: '向日葵花', accent: '#e0a938' },
      { key: 'leaf', icon: '🌿', name: '龟背竹叶', accent: '#5c8f62' },
      { key: 'pine', icon: '🌲', name: '雪林松树', accent: '#457355' },
      { key: 'rainbow', icon: '🌈', name: '雨后彩虹', accent: '#d97a66' },
      { key: 'shell', icon: '🐚', name: '海风贝壳', accent: '#c99375' },
      { key: 'cloud', icon: '☁️', name: '软绵云朵', accent: '#7fa8c4' },
      { key: 'mountain', icon: '🏔️', name: '雪山晨曦', accent: '#6d8ba8' },
    ],
  },
};
