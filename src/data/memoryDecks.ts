import type { MemoryThemeId } from '../types';

export interface MemoryCardDesign {
  key: string;
  icon: string;
  name: string;
  /** Optional Bahasa Indonesia label for bilingual decks (e.g., Gym Theme) */
  nameId?: string;
  accent: string;
  /** Optional crisp 32x32 SVG illustration for unmistakable high-contrast silhouettes */
  svg?: string;
}

export interface MemoryDeckTheme {
  id: MemoryThemeId;
  label: string;
  badge: string;
  backBg: string;
  /** When true, card faces render bilingual labels beneath the icon */
  showBilingualLabel?: boolean;
  cards: MemoryCardDesign[];
}

const s = (body: string) =>
  `<svg viewBox="0 0 32 32" class="mem-svg-icon" aria-hidden="true">${body}</svg>`;

/**
 * Curated pure-icon memory decks (including Chinese & Indonesian cultural 10-pair decks).
 */
export const MEMORY_DECKS: Record<string, MemoryDeckTheme> = {
  chinese_culture: {
    id: 'chinese_culture',
    label: '🏮 中国文化主题',
    badge: '中华文化',
    backBg: 'linear-gradient(135deg, #9c2b2b, #5e1717)',
    cards: [
      {
        key: 'cn_dumpling',
        icon: '🥟',
        name: '饺子',
        accent: '#e0a96d',
        svg: s(
          `<path d="M5 20c0-7 5-12 11-12s11 5 11 12c0 3-4.5 5-11 5S5 23 5 20z" fill="#fff3d6" stroke="#3a241b" stroke-width="1.8"/>
           <path d="M7 16c2-3 4-4 6-3M13 13c2-2 4-2 6 0M19 13c2-1 4 0 6 3" fill="none" stroke="#c9965b" stroke-width="1.5" stroke-linecap="round"/>
           <path d="M8 21c3 1.5 13 1.5 16 0" fill="none" stroke="#d9b17c" stroke-width="1.4" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'cn_lantern',
        icon: '🏮',
        name: '灯笼',
        accent: '#d93838',
        svg: s(
          `<line x1="16" y1="3" x2="16" y2="7" stroke="#c9963b" stroke-width="2"/>
           <rect x="12" y="6.5" width="8" height="2.6" rx="1" fill="#f0c14b" stroke="#3a241b" stroke-width="1.2"/>
           <ellipse cx="16" cy="16" rx="9.5" ry="7.5" fill="#e03a3a" stroke="#3a241b" stroke-width="1.8"/>
           <ellipse cx="16" cy="16" rx="4.5" ry="7.2" fill="none" stroke="#f5c65c" stroke-width="1.3"/>
           <rect x="12" y="23" width="8" height="2.4" rx="1" fill="#f0c14b" stroke="#3a241b" stroke-width="1.2"/>
           <line x1="16" y1="25.5" x2="16" y2="29.5" stroke="#d93838" stroke-width="2" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'cn_fan',
        icon: '🪭',
        name: '折扇',
        accent: '#c95c48',
        svg: s(
          `<path d="M16 25L4 12a16 16 0 0 1 24 0L16 25z" fill="#f7e3c0" stroke="#3a241b" stroke-width="1.7" stroke-linejoin="round"/>
           <path d="M16 25L8 9.5M16 25L12 8M16 25V7.5M16 25L20 8M16 25L24 9.5" stroke="#b57644" stroke-width="1.2"/>
           <path d="M7 13a11 11 0 0 1 18 0" fill="none" stroke="#d94e4e" stroke-width="2.2" stroke-linecap="round"/>
           <circle cx="16" cy="25" r="2.2" fill="#7d4a26" stroke="#3a241b" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'cn_panda',
        icon: '🐼',
        name: '熊猫',
        accent: '#4a5568',
        svg: s(
          `<circle cx="8.5" cy="9.5" r="3.6" fill="#2d2d34"/><circle cx="23.5" cy="9.5" r="3.6" fill="#2d2d34"/>
           <ellipse cx="16" cy="18" rx="10" ry="8.5" fill="#ffffff" stroke="#2d2d34" stroke-width="1.8"/>
           <ellipse cx="11.5" cy="17.5" rx="3" ry="3.8" transform="rotate(-18 11.5 17.5)" fill="#2d2d34"/>
           <ellipse cx="20.5" cy="17.5" rx="3" ry="3.8" transform="rotate(18 20.5 17.5)" fill="#2d2d34"/>
           <circle cx="12" cy="16.8" r="1.1" fill="#fff"/><circle cx="20" cy="16.8" r="1.1" fill="#fff"/>
           <ellipse cx="16" cy="21" rx="2" ry="1.3" fill="#2d2d34"/>`
        ),
      },
      {
        key: 'cn_tea',
        icon: '🫖',
        name: '功夫茶具',
        accent: '#8c5236',
        svg: s(
          `<ellipse cx="15" cy="19" rx="8.5" ry="6.5" fill="#9e4c32" stroke="#3a241b" stroke-width="1.7"/>
           <path d="M6.5 18L3 14.5" stroke="#9e4c32" stroke-width="3.2" stroke-linecap="round"/>
           <path d="M23 16h3.2a2.5 2.5 0 0 1 0 5H23" fill="none" stroke="#3a241b" stroke-width="2"/>
           <ellipse cx="15" cy="13" rx="5.5" ry="2" fill="#ba6245" stroke="#3a241b" stroke-width="1.4"/>
           <circle cx="15" cy="10.2" r="1.8" fill="#ba6245" stroke="#3a241b" stroke-width="1.2"/>
           <rect x="21" y="23" width="6.5" height="4.2" rx="1.5" fill="#e8d8be" stroke="#3a241b" stroke-width="1.3"/>`
        ),
      },
      {
        key: 'cn_qipao',
        icon: '👗',
        name: '旗袍',
        accent: '#c93b52',
        svg: s(
          `<path d="M12 6h8l4 5-3 3-1 13H12l-1-13-3-3 4-5z" fill="#d43f56" stroke="#3a241b" stroke-width="1.7" stroke-linejoin="round"/>
           <path d="M13 6.5h6v2.5h-6z" fill="#b32b40" stroke="#3a241b" stroke-width="1.2"/>
           <path d="M16 9c2 1 4 2.5 4.5 5" fill="none" stroke="#f7d16c" stroke-width="1.6" stroke-linecap="round"/>
           <circle cx="18.2" cy="11" r="1" fill="#f7d16c"/><circle cx="19.5" cy="13.5" r="1" fill="#f7d16c"/>`
        ),
      },
      {
        key: 'cn_brush',
        icon: '🖌️',
        name: '毛笔',
        accent: '#5c4b3c',
        svg: s(
          `<line x1="25" y1="6" x2="12" y2="19" stroke="#b8844c" stroke-width="3.6" stroke-linecap="round"/>
           <line x1="25" y1="6" x2="12" y2="19" stroke="#3a241b" stroke-width="1" stroke-linecap="round"/>
           <path d="M12.5 18.5c-2.5 1-5.5 3.5-6.5 7.5 4-1 6.5-4 7.5-6.5z" fill="#2b2830" stroke="#17151a" stroke-width="1.3"/>
           <circle cx="24" cy="24" r="3" fill="#2b2830" opacity="0.22"/>`
        ),
      },
      {
        key: 'cn_pipa',
        icon: '🪕',
        name: '琵琶',
        accent: '#c77f3c',
        svg: s(
          `<line x1="22" y1="5" x2="15" y2="14" stroke="#6e4124" stroke-width="3" stroke-linecap="round"/>
           <path d="M16 12c4.5 2 6.5 7.5 3 12s-9.5 4-11.5 0 2-10 8.5-12z" fill="#d9944e" stroke="#3a241b" stroke-width="1.7"/>
           <line x1="20" y1="7" x2="10.5" y2="23.5" stroke="#fff3d6" stroke-width="1.1"/>
           <circle cx="13.5" cy="20" r="1.5" fill="#6e4124"/>`
        ),
      },
      {
        key: 'cn_mooncake',
        icon: '🥮',
        name: '月饼',
        accent: '#d48d38',
        svg: s(
          `<circle cx="16" cy="16" r="10.5" fill="#d98c36" stroke="#3a241b" stroke-width="1.8"/>
           <circle cx="16" cy="16" r="7.5" fill="none" stroke="#f7cf78" stroke-width="1.5" stroke-dasharray="2.5 1.5"/>
           <path d="M12 16h8M16 12v8M13.2 13.2l5.6 5.6M18.8 13.2l-5.6 5.6" stroke="#8c4f18" stroke-width="1.4" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'cn_porcelain',
        icon: '🏺',
        name: '青花瓷',
        accent: '#3b6db3',
        svg: s(
          `<path d="M12 6h8l-1.5 4c4 2.5 5 8 2.5 13.5L19 27h-6l-2-3.5C8.5 18 9.5 12.5 13.5 10L12 6z" fill="#f7fbff" stroke="#223b66" stroke-width="1.7" stroke-linejoin="round"/>
           <path d="M10.5 16c2.5-1.5 8.5-1.5 11 0M11 20.5c2.5 1.5 7.5 1.5 10 0" fill="none" stroke="#2d5ea8" stroke-width="1.8"/>
           <circle cx="16" cy="18" r="2.2" fill="#2d5ea8"/>`
        ),
      },
      {
        key: 'cn_knot',
        icon: '🪢',
        name: '中国结',
        accent: '#d63636',
        svg: s(
          `<circle cx="16" cy="6.5" r="2.5" fill="none" stroke="#d93232" stroke-width="1.8"/>
           <rect x="11" y="9" width="10" height="10" rx="2" transform="rotate(45 16 14)" fill="#e03636" stroke="#6b1616" stroke-width="1.5"/>
           <path d="M12.5 14h7M16 10.5v7" stroke="#f7cc5c" stroke-width="1.4" stroke-linecap="round"/>
           <circle cx="16" cy="21.5" r="1.8" fill="#f2bf49" stroke="#6b1616" stroke-width="1"/>
           <path d="M14.2 23.5L13 29M16 23.5V29.5M17.8 23.5L19 29" stroke="#d93232" stroke-width="1.7" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'cn_bamboo',
        icon: '🎋',
        name: '翠竹',
        accent: '#4a9456',
        svg: s(
          `<rect x="10.5" y="5" width="4.2" height="22" rx="1.6" fill="#5ca85e" stroke="#234726" stroke-width="1.5"/>
           <rect x="17.5" y="8" width="4" height="19" rx="1.5" fill="#4c9650" stroke="#234726" stroke-width="1.5"/>
           <line x1="10" y1="12" x2="15.2" y2="12" stroke="#234726" stroke-width="1.5"/>
           <line x1="10" y1="19.5" x2="15.2" y2="19.5" stroke="#234726" stroke-width="1.5"/>
           <line x1="17" y1="16" x2="22" y2="16" stroke="#234726" stroke-width="1.5"/>
           <path d="M10.5 11C6 9 4.5 11.5 6 14c2.5.2 4-1 4.5-3zM21.5 11c4.5-2 6 .5 4.5 3-2.5.2-4-1-4.5-3z" fill="#76c46e" stroke="#234726" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'cn_tanghulu',
        icon: '🍡',
        name: '冰糖葫芦',
        accent: '#d94545',
        svg: s(
          `<line x1="7" y1="26" x2="25" y2="7" stroke="#c79558" stroke-width="2.4" stroke-linecap="round"/>
           <circle cx="22" cy="10" r="4.2" fill="#e0363e" stroke="#5e161b" stroke-width="1.4"/>
           <circle cx="16.5" cy="15.5" r="4.2" fill="#d62d36" stroke="#5e161b" stroke-width="1.4"/>
           <circle cx="11" cy="21" r="4.2" fill="#e0363e" stroke="#5e161b" stroke-width="1.4"/>
           <circle cx="20.7" cy="8.7" r="1.2" fill="#ffe8e8"/><circle cx="15.2" cy="14.2" r="1.2" fill="#ffe8e8"/><circle cx="9.7" cy="19.7" r="1.2" fill="#ffe8e8"/>`
        ),
      },
      {
        key: 'cn_lion',
        icon: '🦁',
        name: '醒狮头',
        accent: '#e05338',
        svg: s(
          `<ellipse cx="16" cy="17" rx="10" ry="8.5" fill="#e03c32" stroke="#4d1410" stroke-width="1.7"/>
           <path d="M8 12c2-4 14-4 16 0" fill="#f7cf54" stroke="#4d1410" stroke-width="1.4"/>
           <circle cx="12" cy="16" r="2.6" fill="#ffffff" stroke="#4d1410" stroke-width="1.3"/>
           <circle cx="20" cy="16" r="2.6" fill="#ffffff" stroke="#4d1410" stroke-width="1.3"/>
           <circle cx="12.3" cy="16" r="1.1" fill="#231c1a"/><circle cx="19.7" cy="16" r="1.1" fill="#231c1a"/>
           <ellipse cx="16" cy="20.5" rx="3.4" ry="2.2" fill="#f7cf54" stroke="#4d1410" stroke-width="1.2"/>
           <circle cx="16" cy="10.5" r="2.2" fill="#f7cf54" stroke="#4d1410" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'cn_jade',
        icon: '🟢',
        name: '玉佩',
        accent: '#4da389',
        svg: s(
          `<line x1="16" y1="3.5" x2="16" y2="8" stroke="#c93636" stroke-width="2" stroke-linecap="round"/>
           <circle cx="16" cy="15.5" r="8.5" fill="#78c9ad" stroke="#245c4b" stroke-width="1.8"/>
           <circle cx="16" cy="15.5" r="3" fill="#fffdf6" stroke="#245c4b" stroke-width="1.5"/>
           <path d="M11.5 11.5a6.5 6.5 0 0 1 9 0" fill="none" stroke="#c2f5e2" stroke-width="1.4" stroke-linecap="round"/>
           <path d="M15 24l-1 5M17 24l1 5" stroke="#c93636" stroke-width="1.7" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'cn_zongzi',
        icon: '🍙',
        name: '粽子',
        accent: '#548c4d',
        svg: s(
          `<path d="M16 6L26 23a3 3 0 0 1-2.6 4.5H8.6A3 3 0 0 1 6 23L16 6z" fill="#5d9c52" stroke="#22421d" stroke-width="1.8" stroke-linejoin="round"/>
           <path d="M11.5 14l9 6M9.5 18.5l13 2.5" stroke="#f2dfb8" stroke-width="1.7" stroke-linecap="round"/>
           <path d="M16 6l2 18" stroke="#3c6e35" stroke-width="1.3" opacity="0.6"/>`
        ),
      },
      {
        key: 'cn_crane',
        icon: '🦢',
        name: '丹顶鹤',
        accent: '#cf4848',
        svg: s(
          `<path d="M8 23c4-1 10-1 15-4-2-4-7-5-11-3-2 1-3.5 3.5-4 7z" fill="#ffffff" stroke="#2b303a" stroke-width="1.6" stroke-linejoin="round"/>
           <path d="M19 16c0-5 2-8.5 5-8.5" fill="none" stroke="#2b303a" stroke-width="2.4" stroke-linecap="round"/>
           <circle cx="23.5" cy="7.5" r="2.6" fill="#ffffff" stroke="#2b303a" stroke-width="1.3"/>
           <circle cx="23.2" cy="6.2" r="1.2" fill="#e03a3a"/>
           <path d="M26 7.5l3 1" stroke="#d99438" stroke-width="1.6" stroke-linecap="round"/>
           <path d="M8 23l-3-1.5 2-2.5" fill="#2b303a"/>
           <line x1="15" y1="22" x2="14" y2="28" stroke="#2b303a" stroke-width="1.6" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'cn_pavilion',
        icon: '🏯',
        name: '飞檐亭台',
        accent: '#b83c34',
        svg: s(
          `<path d="M4 15c4-1 8-4.5 12-9 4 4.5 8 8 12 9H4z" fill="#c93b34" stroke="#421512" stroke-width="1.6" stroke-linejoin="round"/>
           <rect x="7" y="15" width="18" height="2.4" fill="#f0c154" stroke="#421512" stroke-width="1.1"/>
           <line x1="10" y1="17.5" x2="10" y2="25" stroke="#a62b26" stroke-width="2.4"/>
           <line x1="22" y1="17.5" x2="22" y2="25" stroke="#a62b26" stroke-width="2.4"/>
           <rect x="6" y="25" width="20" height="3" rx="1" fill="#d9cab4" stroke="#421512" stroke-width="1.3"/>`
        ),
      },
    ],
  },

  indonesian_culture: {
    id: 'indonesian_culture',
    label: '🌺 印尼文化主题',
    badge: '千岛风情',
    backBg: 'linear-gradient(135deg, #8c4b23, #4d260f)',
    cards: [
      {
        key: 'id_rendang',
        icon: '🍛',
        name: '仁当',
        accent: '#8f3f1d',
        svg: s(
          `<ellipse cx="16" cy="21" rx="11.5" ry="6" fill="#f2e6d0" stroke="#3a241b" stroke-width="1.7"/>
           <ellipse cx="16" cy="18.5" rx="9" ry="4.8" fill="#7a3418"/>
           <rect x="9.5" y="14" width="5.5" height="4.5" rx="1.6" fill="#59220e" stroke="#3a241b" stroke-width="1.1"/>
           <rect x="16" y="13.5" width="6" height="4.8" rx="1.6" fill="#6b2b12" stroke="#3a241b" stroke-width="1.1"/>
           <path d="M12 11c0-2 2-3 4-2M17 10.5c0-1.8 1.5-2.5 3-1.5" fill="none" stroke="#4f8c46" stroke-width="1.8" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'id_batik',
        icon: '🧵',
        name: '蜡染布纹',
        accent: '#9c5a2b',
        svg: s(
          `<rect x="5" y="5" width="22" height="22" rx="3" fill="#4a2e1d" stroke="#29180e" stroke-width="1.8"/>
           <path d="M5 16L16 5l11 11-11 11L5 16z" fill="#c98944" stroke="#f7dfa8" stroke-width="1.4"/>
           <circle cx="16" cy="16" r="4.2" fill="#3a241b" stroke="#f7dfa8" stroke-width="1.3"/>
           <circle cx="16" cy="16" r="1.5" fill="#f7dfa8"/>
           <circle cx="9.5" cy="9.5" r="1.4" fill="#f7dfa8"/><circle cx="22.5" cy="9.5" r="1.4" fill="#f7dfa8"/>
           <circle cx="9.5" cy="22.5" r="1.4" fill="#f7dfa8"/><circle cx="22.5" cy="22.5" r="1.4" fill="#f7dfa8"/>`
        ),
      },
      {
        key: 'id_angklung',
        icon: '🎋',
        name: '安格隆',
        accent: '#b88c44',
        svg: s(
          `<rect x="7" y="23" width="18" height="3.2" rx="1.2" fill="#8c5c2b" stroke="#3a241b" stroke-width="1.4"/>
           <line x1="9" y1="23" x2="9" y2="7" stroke="#b88442" stroke-width="2.2"/>
           <line x1="23" y1="23" x2="23" y2="9" stroke="#b88442" stroke-width="2.2"/>
           <rect x="12" y="8" width="3.5" height="15" rx="1" fill="#e6be70" stroke="#3a241b" stroke-width="1.3"/>
           <rect x="17" y="11" width="3.5" height="12" rx="1" fill="#d9ad5b" stroke="#3a241b" stroke-width="1.3"/>
           <line x1="8" y1="13" x2="24" y2="13" stroke="#7d4a22" stroke-width="1.6"/>`
        ),
      },
      {
        key: 'id_komodo',
        icon: '🦎',
        name: '科莫多龙',
        accent: '#5d7349',
        svg: s(
          `<path d="M5 21c4-5 11-7 17-5 3 1 5 3 5 5-4 1-7-1-11 0-4 1-7 3-11 0z" fill="#687d52" stroke="#2a3620" stroke-width="1.6"/>
           <ellipse cx="22" cy="14.5" rx="4.5" ry="3.2" fill="#778f5f" stroke="#2a3620" stroke-width="1.5"/>
           <circle cx="23.5" cy="13.8" r="1" fill="#1a2114"/>
           <path d="M26.5 15.5l2.5-.8M26.5 15.5l2.5 1" stroke="#d94e4e" stroke-width="1.3" stroke-linecap="round"/>
           <line x1="12" y1="20" x2="10" y2="25" stroke="#4d5e3c" stroke-width="2.2" stroke-linecap="round"/>
           <line x1="19" y1="20" x2="20" y2="25" stroke="#4d5e3c" stroke-width="2.2" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'id_satay',
        icon: '🍢',
        name: '沙爹',
        accent: '#c46c31',
        svg: s(
          `<line x1="7" y1="26" x2="23" y2="6" stroke="#d9b478" stroke-width="2" stroke-linecap="round"/>
           <line x1="12" y1="27" x2="27" y2="10" stroke="#d9b478" stroke-width="2" stroke-linecap="round"/>
           <rect x="11" y="14" width="5.5" height="4.5" rx="1.6" transform="rotate(-48 13.7 16.2)" fill="#9c481c" stroke="#3a241b" stroke-width="1.2"/>
           <rect x="15.5" y="9" width="5.5" height="4.5" rx="1.6" transform="rotate(-48 18.2 11.2)" fill="#b85925" stroke="#3a241b" stroke-width="1.2"/>
           <rect x="16.5" y="17.5" width="5.5" height="4.5" rx="1.6" transform="rotate(-48 19.2 19.7)" fill="#9c481c" stroke="#3a241b" stroke-width="1.2"/>
           <rect x="20.5" y="13" width="5.5" height="4.5" rx="1.6" transform="rotate(-48 23.2 15.2)" fill="#b85925" stroke="#3a241b" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'id_gamelan',
        icon: '🥁',
        name: '甘美兰',
        accent: '#d99e32',
        svg: s(
          `<polygon points="5,17 27,17 24,25 8,25" fill="#8f2e24" stroke="#3a241b" stroke-width="1.7" stroke-linejoin="round"/>
           <rect x="6" y="14" width="20" height="3.2" rx="1" fill="#e6b245" stroke="#3a241b" stroke-width="1.3"/>
           <circle cx="11.5" cy="12" r="3" fill="#f5c956" stroke="#3a241b" stroke-width="1.3"/>
           <circle cx="20.5" cy="12" r="3" fill="#f5c956" stroke="#3a241b" stroke-width="1.3"/>
           <line x1="16" y1="6" x2="24" y2="11" stroke="#6b3e1e" stroke-width="2" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'id_wayang',
        icon: '🎭',
        name: '皮影戏',
        accent: '#c99334',
        svg: s(
          `<path d="M16 5c4 1 6 4 5 8-1 2 1 4 2 7l-7 3-7-3c1-3 3-5 2-7-1-4 1-7 5-8z" fill="#e0aa3e" stroke="#3a241b" stroke-width="1.7"/>
           <path d="M12 10l4-4 4 4" fill="none" stroke="#8c2d23" stroke-width="1.6"/>
           <circle cx="14" cy="13.5" r="1.1" fill="#3a241b"/><circle cx="18" cy="13.5" r="1.1" fill="#3a241b"/>
           <line x1="16" y1="23" x2="16" y2="29" stroke="#5c381c" stroke-width="2.2" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'id_borobudur',
        icon: '🛕',
        name: '婆罗浮屠',
        accent: '#78726a',
        svg: s(
          `<rect x="5" y="23" width="22" height="4" rx="1" fill="#7d776e" stroke="#2e2b27" stroke-width="1.4"/>
           <rect x="8" y="19" width="16" height="4" rx="1" fill="#918a80" stroke="#2e2b27" stroke-width="1.4"/>
           <path d="M11 19c0-4.5 2-7.5 5-8.5 3 1 5 4 5 8.5z" fill="#a8a094" stroke="#2e2b27" stroke-width="1.6"/>
           <line x1="16" y1="5.5" x2="16" y2="10.5" stroke="#2e2b27" stroke-width="2" stroke-linecap="round"/>
           <circle cx="10" cy="17.5" r="1.6" fill="#a8a094" stroke="#2e2b27" stroke-width="1.1"/>
           <circle cx="22" cy="17.5" r="1.6" fill="#a8a094" stroke="#2e2b27" stroke-width="1.1"/>`
        ),
      },
      {
        key: 'id_durian',
        icon: '🍈',
        name: '榴莲',
        accent: '#7b9c3e',
        svg: s(
          `<ellipse cx="16" cy="17.5" rx="9.5" ry="10" fill="#7da33c" stroke="#2d4214" stroke-width="1.8"/>
           <path d="M16 7.5V4.5" stroke="#5c4221" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M9 12l2 2-2 2M23 12l-2 2 2 2M12 19l2-2 2 2 2-2 2 2" fill="none" stroke="#425c1c" stroke-width="1.4" stroke-linecap="round"/>
           <ellipse cx="16" cy="18" rx="4.2" ry="5.5" fill="#ffe678" stroke="#c99e2c" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'id_hibiscus',
        icon: '🌺',
        name: '热带扶桑',
        accent: '#e04868',
        svg: s(
          `<circle cx="16" cy="10" r="5" fill="#eb4b6c" stroke="#5e1928" stroke-width="1.4"/>
           <circle cx="10.5" cy="15.5" r="5" fill="#e03d5f" stroke="#5e1928" stroke-width="1.4"/>
           <circle cx="21.5" cy="15.5" r="5" fill="#eb4b6c" stroke="#5e1928" stroke-width="1.4"/>
           <circle cx="12.5" cy="21.5" r="5" fill="#d93658" stroke="#5e1928" stroke-width="1.4"/>
           <circle cx="19.5" cy="21.5" r="5" fill="#e03d5f" stroke="#5e1928" stroke-width="1.4"/>
           <circle cx="16" cy="16.5" r="2.6" fill="#ffdf5e"/>
           <line x1="16" y1="16.5" x2="21" y2="11" stroke="#fff3a8" stroke-width="1.8" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'id_nasi_goreng',
        icon: '🍳',
        name: '印尼炒饭',
        accent: '#d97a34',
        svg: s(
          `<ellipse cx="16" cy="21" rx="11.5" ry="6" fill="#f7efe2" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="15" cy="18.5" rx="8.5" ry="4.5" fill="#c76e30" stroke="#5e2d10" stroke-width="1.2"/>
           <path d="M11 14c0-3 3-4.5 6-4.5s5 1.8 5 4.2c0 2.5-2.5 3.8-5.5 3.8S11 16.5 11 14z" fill="#ffffff" stroke="#c9b89e" stroke-width="1.2"/>
           <circle cx="16.5" cy="13.5" r="2.4" fill="#ffb830"/>
           <circle cx="23.5" cy="18.5" r="2.4" fill="#f2d399" stroke="#a67c3c" stroke-width="1"/>`
        ),
      },
      {
        key: 'id_coconut',
        icon: '🥥',
        name: '冰镇椰子',
        accent: '#4f9c54',
        svg: s(
          `<circle cx="16" cy="18.5" r="9.2" fill="#5da652" stroke="#22451d" stroke-width="1.7"/>
           <ellipse cx="16" cy="11.5" rx="5.5" ry="2.4" fill="#fffaf0" stroke="#22451d" stroke-width="1.4"/>
           <path d="M17.5 11.5L22 4.5l3.5.5" fill="none" stroke="#eb5a6e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
           <path d="M10.5 17c1.5 3.5 4.5 6 8.5 6.5" fill="none" stroke="#8ad47d" stroke-width="1.5" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'id_garuda',
        icon: '🦅',
        name: '金翅神鸟',
        accent: '#d99e2b',
        svg: s(
          `<path d="M16 9l3.5 4 8.5-2-4.5 6 2.5 3.5-6.5-1.5L16 26l-3.5-7L6 20.5 8.5 17 4 11l8.5 2L16 9z" fill="#e6b03c" stroke="#5c380c" stroke-width="1.5" stroke-linejoin="round"/>
           <circle cx="16" cy="13.5" r="2.4" fill="#fff0a6" stroke="#5c380c" stroke-width="1.2"/>
           <path d="M16 6l2 3h-4z" fill="#d9483b"/>`
        ),
      },
      {
        key: 'id_keris',
        icon: '🗡️',
        name: '马来短剑',
        accent: '#7a6f85',
        svg: s(
          `<path d="M23 7c-2 2.5-1 4.5-3.5 6.5s-1 4.5-3.5 6.5-2.5 3.5-6 6c1.5-3.5 2-5.5 4.5-7.5s1-4.5 3.5-6.5S20.5 9 23 7z" fill="#b8c2cf" stroke="#2d3340" stroke-width="1.5" stroke-linejoin="round"/>
           <path d="M20.5 6.5l5 5-2 1.8-5-5z" fill="#c98c3e" stroke="#472a0e" stroke-width="1.3"/>
           <circle cx="24.5" cy="7.5" r="2.3" fill="#7d4a22" stroke="#3a200e" stroke-width="1.3"/>`
        ),
      },
      {
        key: 'id_rafflesia',
        icon: '🏵️',
        name: '大王花',
        accent: '#c94338',
        svg: s(
          `<circle cx="16" cy="9.5" r="4.8" fill="#c93e36" stroke="#4f1512" stroke-width="1.4"/>
           <circle cx="10" cy="14.5" r="4.8" fill="#bd362e" stroke="#4f1512" stroke-width="1.4"/>
           <circle cx="22" cy="14.5" r="4.8" fill="#c93e36" stroke="#4f1512" stroke-width="1.4"/>
           <circle cx="12" cy="21" r="4.8" fill="#b33029" stroke="#4f1512" stroke-width="1.4"/>
           <circle cx="20" cy="21" r="4.8" fill="#bd362e" stroke="#4f1512" stroke-width="1.4"/>
           <circle cx="16" cy="16" r="4" fill="#591814" stroke="#f2c48d" stroke-width="1.4"/>
           <circle cx="16" cy="9" r="1" fill="#ffd9b3"/><circle cx="10" cy="14.5" r="1" fill="#ffd9b3"/><circle cx="22" cy="14.5" r="1" fill="#ffd9b3"/>`
        ),
      },
      {
        key: 'id_bali_gate',
        icon: '⛩️',
        name: '巴厘善恶门',
        accent: '#9c6848',
        svg: s(
          `<polygon points="6,26 13.5,26 13.5,7 10,11 8,17" fill="#a86d49" stroke="#3b2214" stroke-width="1.5" stroke-linejoin="round"/>
           <polygon points="26,26 18.5,26 18.5,7 22,11 24,17" fill="#a86d49" stroke="#3b2214" stroke-width="1.5" stroke-linejoin="round"/>
           <line x1="8" y1="19" x2="13.5" y2="19" stroke="#5e361e" stroke-width="1.3"/>
           <line x1="18.5" y1="19" x2="24" y2="19" stroke="#5e361e" stroke-width="1.3"/>
           <rect x="4" y="25.5" width="24" height="2.8" rx="1" fill="#7d5236" stroke="#3b2214" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'id_kopi',
        icon: '☕',
        name: '爪哇咖啡',
        accent: '#6e4226',
        svg: s(
          `<path d="M21 15h3a2.4 2.4 0 0 1 0 4.8h-3" fill="none" stroke="#3a241b" stroke-width="2"/>
           <rect x="8" y="13" width="13.5" height="12" rx="3" fill="#fff5e6" stroke="#3a241b" stroke-width="1.7"/>
           <ellipse cx="14.7" cy="13.2" rx="6.5" ry="2.2" fill="#4f2b16" stroke="#3a241b" stroke-width="1.3"/>
           <path d="M12 9c0-1.5 1.5-2 1.5-3.5M16.5 9.5c0-1.5 1.5-2 1.5-3.5" fill="none" stroke="#b89878" stroke-width="1.5" stroke-linecap="round"/>
           <ellipse cx="14.7" cy="26.2" rx="9.5" ry="2" fill="#d9c3a3" stroke="#3a241b" stroke-width="1.3"/>`
        ),
      },
      {
        key: 'id_becak',
        icon: '🚲',
        name: '印尼三轮车',
        accent: '#3b8ca8',
        svg: s(
          `<path d="M6 12h11l2 9H7z" fill="#3e95b5" stroke="#1c3b47" stroke-width="1.6" stroke-linejoin="round"/>
           <path d="M6 12c2-4 8-5 11-2" fill="#e65c4f" stroke="#4d1a15" stroke-width="1.4"/>
           <circle cx="10" cy="23.5" r="4" fill="none" stroke="#2c343d" stroke-width="2"/>
           <circle cx="22.5" cy="23.5" r="4" fill="none" stroke="#2c343d" stroke-width="2"/>
           <path d="M18 16l4.5 7.5M17 14h5.5" stroke="#2c343d" stroke-width="1.8" stroke-linecap="round"/>`
        ),
      },
    ],
  },

  bakery: {
    id: 'bakery',
    label: '🍰 暖木烘焙与下午茶',
    badge: '下午茶',
    backBg: 'linear-gradient(135deg, #8a4b5a, #522934)',
    cards: [
      { key: 'strawberry_cake', icon: '🍰', name: '草莓奶油蛋糕', accent: '#e06773' },
      { key: 'croissant', icon: '🥐', name: '牛角包', accent: '#d49046' },
      { key: 'matcha_latte', icon: '🍵', name: '抹茶拿铁', accent: '#5e9658' },
      {
        key: 'pink_macaron',
        icon: '🩷',
        name: '粉色马卡龙',
        accent: '#e07a9b',
        svg: s(
          `<ellipse cx="16" cy="11" rx="10" ry="5" fill="#f7a1bd" stroke="#3a241b" stroke-width="1.6"/>
           <rect x="6" y="14" width="20" height="4" rx="2" fill="#fff5e6" stroke="#3a241b" stroke-width="1.5"/>
           <ellipse cx="16" cy="21" rx="10" ry="5" fill="#eb88a8" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="13" cy="10" rx="4" ry="1.3" fill="#ffd2e2"/>`
        ),
      },
      { key: 'caramel_pudding', icon: '🍮', name: '焦糖布丁', accent: '#d9a145' },
      {
        key: 'cinnamon_roll',
        icon: '🌀',
        name: '肉桂卷',
        accent: '#b8743c',
        svg: s(
          `<ellipse cx="16" cy="17" rx="11" ry="8" fill="#d99452" stroke="#3a241b" stroke-width="1.8"/>
           <path d="M16 17c-2 0-3-1.5-2-3s4-1.5 5 0c1.5 2-1 5-4 5s-6-2.5-5.5-5.5c.6-3.2 4.5-4.5 7.5-3" fill="none" stroke="#6b3a1e" stroke-width="2" stroke-linecap="round"/>
           <path d="M10 11c2-1.5 5-1.8 8-1 2 .5 3.5 1.8 4 3" fill="none" stroke="#fff7e8" stroke-width="2.2" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'marshmallow_cocoa',
        icon: '☕',
        name: '棉花糖热可可',
        accent: '#8a4c32',
        svg: s(
          `<path d="M22 14h3.5a2.5 2.5 0 0 1 0 5H22" fill="none" stroke="#3a241b" stroke-width="2.2"/>
           <rect x="7" y="12" width="15" height="14" rx="3" fill="#c94a44" stroke="#3a241b" stroke-width="1.8"/>
           <ellipse cx="14.5" cy="12" rx="7.5" ry="2.6" fill="#5e321c" stroke="#3a241b" stroke-width="1.5"/>
           <rect x="9.5" y="8" width="4" height="4" rx="1" fill="#fffaf0" stroke="#3a241b" stroke-width="1.2"/>
           <rect x="15" y="7.5" width="4" height="4" rx="1" fill="#fffaf0" stroke="#3a241b" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'egg_tart',
        icon: '🥧',
        name: '葡式蛋挞',
        accent: '#e09e3e',
        svg: s(
          `<polygon points="5,15 27,15 24,25 8,25" fill="#d99248" stroke="#3a241b" stroke-width="1.8" stroke-linejoin="round"/>
           <ellipse cx="16" cy="15" rx="11" ry="4.5" fill="#f2b85e" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="15" rx="8" ry="3" fill="#ffd95e"/>
           <ellipse cx="14" cy="14.5" rx="2.5" ry="1.1" fill="#7d421e"/>
           <circle cx="19.5" cy="15.5" r="1.2" fill="#8f4c22"/>`
        ),
      },
      { key: 'waffle', icon: '🧇', name: '格子华夫饼', accent: '#cf8e42' },
      {
        key: 'blueberry_pie',
        icon: '🫐',
        name: '蓝莓派',
        accent: '#5768a8',
        svg: s(
          `<ellipse cx="16" cy="21" rx="12" ry="6" fill="#d99a52" stroke="#3a241b" stroke-width="1.8"/>
           <ellipse cx="16" cy="17" rx="10.5" ry="5.5" fill="#5768b5" stroke="#3a241b" stroke-width="1.6"/>
           <path d="M8 15l16 4M8 19l16-4M12 12l8 10M20 12l-8 10" stroke="#f0be78" stroke-width="2" stroke-linecap="round"/>
           <circle cx="16" cy="17" r="2" fill="#3a4a94"/>`
        ),
      },
      {
        key: 'jam_toast',
        icon: '🍞',
        name: '果酱吐司',
        accent: '#d96352',
        svg: s(
          `<path d="M7 12c0-3.5 3.5-5.5 9-5.5s9 2 9 5.5c0 1.8-.8 2.8-1.5 3.4V25a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9.6C7.8 14.8 7 13.8 7 12z" fill="#f5deb3" stroke="#9c5d2c" stroke-width="2"/>
           <rect x="10.5" y="13.5" width="11" height="10" rx="3" fill="#e04f4f" stroke="#7d2323" stroke-width="1.3"/>
           <circle cx="14" cy="16.5" r="1.4" fill="#ff9e9e"/>`
        ),
      },
      { key: 'donut', icon: '🍩', name: '糖霜甜甜圈', accent: '#d96f8e' },
      { key: 'cookie', icon: '🍪', name: '曲奇饼干', accent: '#b37542' },
      {
        key: 'peach_oolong',
        icon: '🍑',
        name: '蜜桃乌龙',
        accent: '#e88774',
        svg: s(
          `<rect x="9" y="10" width="14" height="17" rx="3" fill="#ffd9c4" stroke="#3a241b" stroke-width="1.8"/>
           <rect x="10.5" y="14" width="11" height="11.5" rx="1.5" fill="#f29972"/>
           <line x1="18" y1="4" x2="15" y2="14" stroke="#d94e67" stroke-width="2.2" stroke-linecap="round"/>
           <circle cx="16" cy="20" r="3.2" fill="#ff6b7a" stroke="#3a241b" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'tiramisu',
        icon: '🍫',
        name: '提拉米苏',
        accent: '#7a492e',
        svg: s(
          `<rect x="6" y="12" width="20" height="14" rx="2" fill="#faeed4" stroke="#3a241b" stroke-width="1.8"/>
           <rect x="6" y="17" width="20" height="3.5" fill="#6e3c23"/>
           <rect x="6" y="22.5" width="20" height="3.5" fill="#6e3c23"/>
           <rect x="6" y="10" width="20" height="3.5" rx="1.5" fill="#592e18" stroke="#3a241b" stroke-width="1.4"/>
           <circle cx="16" cy="8" r="2.2" fill="#4f9454" stroke="#3a241b" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'souffle',
        icon: '🥞',
        name: '舒芙蕾',
        accent: '#e8b954',
        svg: s(
          `<ellipse cx="16" cy="24" rx="11" ry="3.5" fill="#fffaf0" stroke="#3a241b" stroke-width="1.6"/>
           <rect x="8" y="15" width="16" height="9" rx="5" fill="#f7ce68" stroke="#3a241b" stroke-width="1.6"/>
           <rect x="9" y="9" width="14" height="8" rx="4.5" fill="#ffe18c" stroke="#3a241b" stroke-width="1.6"/>
           <rect x="13" y="7" width="6" height="3" rx="1" fill="#fff4c4" stroke="#3a241b" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'apple_pie',
        icon: '🍎',
        name: '苹果派',
        accent: '#cc683b',
        svg: s(
          `<polygon points="5,22 25,11 26,23" fill="#f2be6b" stroke="#3a241b" stroke-width="1.8" stroke-linejoin="round"/>
           <polygon points="7,22 24,14 25,22" fill="#d9603b"/>
           <path d="M5 17l20-6v4l-20 7z" fill="#e6a24c" stroke="#3a241b" stroke-width="1.5"/>`
        ),
      },
      {
        key: 'canele',
        icon: '🍮',
        name: '可露丽',
        accent: '#783e21',
        svg: s(
          `<path d="M10 10c0-2 2.5-3 6-3s6 1 6 3l2 14c0 2-3.5 3-8 3s-8-1-8-3z" fill="#70361b" stroke="#3a241b" stroke-width="1.8"/>
           <line x1="13" y1="9" x2="12" y2="25" stroke="#4a200d" stroke-width="1.5"/>
           <line x1="16" y1="8" x2="16" y2="26" stroke="#4a200d" stroke-width="1.5"/>
           <line x1="19" y1="9" x2="20" y2="25" stroke="#4a200d" stroke-width="1.5"/>
           <ellipse cx="16" cy="9" rx="4" ry="1.4" fill="#c97d42"/>`
        ),
      },
      {
        key: 'lemon_tart',
        icon: '🍋',
        name: '柠檬挞',
        accent: '#e0c138',
        svg: s(
          `<circle cx="16" cy="17" r="10.5" fill="#e0a44f" stroke="#3a241b" stroke-width="1.8"/>
           <circle cx="16" cy="17" r="8" fill="#ffe45e" stroke="#a68117" stroke-width="1.2"/>
           <path d="M16 11l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#fffdf0"/>`
        ),
      },
      {
        key: 'sugar_jar',
        icon: '🧂',
        name: '方糖罐',
        accent: '#78a5c4',
        svg: s(
          `<rect x="8" y="11" width="16" height="16" rx="3" fill="#d9eef7" stroke="#3a241b" stroke-width="1.8"/>
           <rect x="9" y="7" width="14" height="4" rx="1.5" fill="#b87d4b" stroke="#3a241b" stroke-width="1.6"/>
           <rect x="11" y="18" width="5" height="5" fill="#ffffff" stroke="#85a6b8" stroke-width="1.1"/>
           <rect x="16" y="16" width="5" height="5" fill="#ffffff" stroke="#85a6b8" stroke-width="1.1"/>
           <rect x="13" y="21" width="5" height="4.5" fill="#ffffff" stroke="#85a6b8" stroke-width="1.1"/>`
        ),
      },
    ],
  },

  pets: {
    id: 'pets',
    label: '🐱 萌宠与治愈小动物',
    badge: '毛茸茸',
    backBg: 'linear-gradient(135deg, #8c5a37, #57341d)',
    cards: [
      {
        key: 'orange_cat',
        icon: '🐱',
        name: '橘猫',
        accent: '#e58e49',
        svg: s(
          `<polygon points="7,13 9,5 14,10" fill="#eb8c3b" stroke="#3a241b" stroke-width="1.6"/>
           <polygon points="25,13 23,5 18,10" fill="#eb8c3b" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="18" rx="10" ry="8.5" fill="#f5a251" stroke="#3a241b" stroke-width="1.8"/>
           <path d="M14 11v3M16 10.5v4M18 11v3" stroke="#b85a1c" stroke-width="1.5" stroke-linecap="round"/>
           <circle cx="12.5" cy="17.5" r="1.4" fill="#3a241b"/><circle cx="19.5" cy="17.5" r="1.4" fill="#3a241b"/>
           <polygon points="15,20 17,20 16,21.5" fill="#e06565"/>`
        ),
      },
      {
        key: 'calico_cat',
        icon: '🐈',
        name: '三花猫',
        accent: '#d97a4a',
        svg: s(
          `<polygon points="7,13 9,5 14,10" fill="#eb8a3d" stroke="#3a241b" stroke-width="1.6"/>
           <polygon points="25,13 23,5 18,10" fill="#3a2e2b" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="18" rx="10" ry="8.5" fill="#fffaf0" stroke="#3a241b" stroke-width="1.8"/>
           <path d="M7 14c3-2 6 0 6 4-3 1-5 0-6-4z" fill="#eb8a3d"/>
           <path d="M25 14c-3-2-6 0-6 4 3 1 5 0 6-4z" fill="#453835"/>
           <circle cx="12.5" cy="17.5" r="1.4" fill="#3a241b"/><circle cx="19.5" cy="17.5" r="1.4" fill="#3a241b"/>
           <polygon points="15,20 17,20 16,21.5" fill="#e87989"/>`
        ),
      },
      {
        key: 'black_cat',
        icon: '🐈‍⬛',
        name: '黑猫',
        accent: '#4a4754',
        svg: s(
          `<polygon points="7,13 9,5 14,10" fill="#2e2c36" stroke="#1a181f" stroke-width="1.6"/>
           <polygon points="25,13 23,5 18,10" fill="#2e2c36" stroke="#1a181f" stroke-width="1.6"/>
           <ellipse cx="16" cy="18" rx="10" ry="8.5" fill="#322f3b" stroke="#17151c" stroke-width="1.8"/>
           <circle cx="12" cy="17.5" r="2.2" fill="#ffe169"/><circle cx="20" cy="17.5" r="2.2" fill="#ffe169"/>
           <circle cx="12" cy="17.5" r="1" fill="#17151c"/><circle cx="20" cy="17.5" r="1" fill="#17151c"/>
           <polygon points="15,20.5 17,20.5 16,22" fill="#e88999"/>`
        ),
      },
      {
        key: 'shiba_inu',
        icon: '🐕',
        name: '柴犬',
        accent: '#d98f45',
        svg: s(
          `<polygon points="6,13 8,5 14,10" fill="#d9893d" stroke="#3a241b" stroke-width="1.6"/>
           <polygon points="26,13 24,5 18,10" fill="#d9893d" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="18" rx="10" ry="8.5" fill="#e3974b" stroke="#3a241b" stroke-width="1.8"/>
           <ellipse cx="16" cy="21" rx="8" ry="5.5" fill="#fff7e8"/>
           <circle cx="12.5" cy="15.5" r="1.3" fill="#fff7e8"/><circle cx="19.5" cy="15.5" r="1.3" fill="#fff7e8"/>
           <circle cx="12.5" cy="17.5" r="1.4" fill="#3a241b"/><circle cx="19.5" cy="17.5" r="1.4" fill="#3a241b"/>
           <ellipse cx="16" cy="20" rx="2" ry="1.4" fill="#3a241b"/>`
        ),
      },
      {
        key: 'corgi',
        icon: '🐶',
        name: '柯基',
        accent: '#e08d42',
        svg: s(
          `<ellipse cx="9" cy="10" rx="3.2" ry="6" transform="rotate(-14 9 10)" fill="#e38f44" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="23" cy="10" rx="3.2" ry="6" transform="rotate(14 23 10)" fill="#e38f44" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="18.5" rx="9.5" ry="8" fill="#eb9b50" stroke="#3a241b" stroke-width="1.8"/>
           <path d="M14 11h4l-1 10h-2z" fill="#fffaf0"/>
           <ellipse cx="16" cy="22" rx="7" ry="4.5" fill="#fffaf0"/>
           <circle cx="12.5" cy="17.5" r="1.4" fill="#3a241b"/><circle cx="19.5" cy="17.5" r="1.4" fill="#3a241b"/>
           <ellipse cx="16" cy="20.5" rx="2" ry="1.4" fill="#3a241b"/>`
        ),
      },
      { key: 'lop_rabbit', icon: '🐰', name: '垂耳兔', accent: '#e0899f' },
      { key: 'hedgehog', icon: '🦔', name: '小刺猬', accent: '#997252' },
      { key: 'hamster', icon: '🐹', name: '仓鼠', accent: '#d99c5b' },
      {
        key: 'capybara',
        icon: '🤎',
        name: '水豚',
        accent: '#8f6342',
        svg: s(
          `<ellipse cx="16" cy="18" rx="11" ry="8" fill="#a6744c" stroke="#3a241b" stroke-width="1.8"/>
           <circle cx="10" cy="10" r="2.2" fill="#8f6342" stroke="#3a241b" stroke-width="1.4"/>
           <circle cx="22" cy="10" r="2.2" fill="#8f6342" stroke="#3a241b" stroke-width="1.4"/>
           <circle cx="16" cy="8.5" r="3" fill="#ff9e3d" stroke="#3a241b" stroke-width="1.2"/>
           <line x1="10.5" y1="16.5" x2="13.5" y2="16.5" stroke="#3a241b" stroke-width="1.8" stroke-linecap="round"/>
           <line x1="18.5" y1="16.5" x2="21.5" y2="16.5" stroke="#3a241b" stroke-width="1.8" stroke-linecap="round"/>
           <ellipse cx="16" cy="20.5" rx="3" ry="1.8" fill="#5e3c24"/>`
        ),
      },
      { key: 'penguin', icon: '🐧', name: '小企鹅', accent: '#56789c' },
      { key: 'owl', icon: '🦉', name: '猫头鹰', accent: '#8c6646' },
      { key: 'fox', icon: '🦊', name: '小狐狸', accent: '#de6f35' },
      {
        key: 'red_panda',
        icon: '🐼',
        name: '小熊猫',
        accent: '#c45638',
        svg: s(
          `<circle cx="9" cy="10" r="3.5" fill="#fff5e6" stroke="#3a241b" stroke-width="1.5"/>
           <circle cx="23" cy="10" r="3.5" fill="#fff5e6" stroke="#3a241b" stroke-width="1.5"/>
           <ellipse cx="16" cy="18" rx="10" ry="8.5" fill="#d15f38" stroke="#3a241b" stroke-width="1.8"/>
           <ellipse cx="12" cy="18" rx="2.8" ry="3.4" fill="#632b19"/><ellipse cx="20" cy="18" rx="2.8" ry="3.4" fill="#632b19"/>
           <circle cx="12" cy="17.5" r="1.2" fill="#fff"/><circle cx="20" cy="17.5" r="1.2" fill="#fff"/>
           <ellipse cx="16" cy="21" rx="4.5" ry="3" fill="#fff5e6"/>
           <circle cx="16" cy="20" r="1.4" fill="#3a241b"/>`
        ),
      },
      { key: 'sika_deer', icon: '🦌', name: '梅花鹿', accent: '#b87644' },
      { key: 'seal', icon: '🦭', name: '小海豹', accent: '#8ca0b3' },
      { key: 'squirrel', icon: '🐿️', name: '松鼠', accent: '#b86839' },
      { key: 'duckling', icon: '🐥', name: '小黄鸭', accent: '#ebbf38' },
      { key: 'alpaca', icon: '🦙', name: '羊驼', accent: '#d9c5a0' },
      { key: 'sloth', icon: '🦥', name: '树懒', accent: '#8a735c' },
      { key: 'puffer', icon: '🐡', name: '小刺豚', accent: '#db9c4b' },
    ],
  },

  botanical: {
    id: 'botanical',
    label: '🌿 玻璃花房与森系植物',
    badge: '花房绿植',
    backBg: 'linear-gradient(135deg, #3c6943, #234228)',
    cards: [
      { key: 'sunflower', icon: '🌻', name: '向日葵', accent: '#e0a938' },
      { key: 'red_tulip', icon: '🌷', name: '红郁金香', accent: '#de5b74' },
      {
        key: 'lavender',
        icon: '🪻',
        name: '薰衣草',
        accent: '#8a67b8',
        svg: s(
          `<line x1="16" y1="28" x2="16" y2="10" stroke="#4f824e" stroke-width="2.2" stroke-linecap="round"/>
           <circle cx="16" cy="7" r="2.4" fill="#9a72cf" stroke="#3a241b" stroke-width="1"/>
           <circle cx="13.5" cy="11" r="2.4" fill="#8b62c2" stroke="#3a241b" stroke-width="1"/><circle cx="18.5" cy="11" r="2.4" fill="#a884db" stroke="#3a241b" stroke-width="1"/>
           <circle cx="13.5" cy="15.5" r="2.4" fill="#7c54b5" stroke="#3a241b" stroke-width="1"/><circle cx="18.5" cy="15.5" r="2.4" fill="#9a72cf" stroke="#3a241b" stroke-width="1"/>
           <path d="M16 25l-5-4M16 25l5-4" stroke="#5b9659" stroke-width="2" stroke-linecap="round"/>`
        ),
      },
      { key: 'succulent', icon: '🪴', name: '多肉盆栽', accent: '#5d9661' },
      { key: 'clover', icon: '🍀', name: '四叶草', accent: '#4d9954' },
      {
        key: 'lily_valley',
        icon: '🤍',
        name: '铃兰',
        accent: '#7aa885',
        svg: s(
          `<path d="M10 26C10 14 14 7 23 7" fill="none" stroke="#4b8751" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M10 26c-4-4-4-11 0-14 2 4 2 10 0 14z" fill="#5da364" stroke="#3a241b" stroke-width="1.2"/>
           <path d="M15 11a3 3 0 0 1 6 0l1 3h-8z" fill="#ffffff" stroke="#3a241b" stroke-width="1.3"/>
           <path d="M12 18a3 3 0 0 1 6 0l1 3h-8z" fill="#ffffff" stroke="#3a241b" stroke-width="1.3"/>`
        ),
      },
      { key: 'mushroom', icon: '🍄', name: '红白波点蘑菇', accent: '#d64b45' },
      { key: 'maple_leaf', icon: '🍁', name: '红枫叶', accent: '#cc5838' },
      { key: 'acorn', icon: '🌰', name: '橡果', accent: '#996438' },
      { key: 'sakura', icon: '🌸', name: '樱花枝', accent: '#e396ad' },
      {
        key: 'flowering_cactus',
        icon: '🌵',
        name: '开花仙人掌',
        accent: '#599658',
        svg: s(
          `<rect x="12" y="10" width="8" height="17" rx="4" fill="#599957" stroke="#3a241b" stroke-width="1.7"/>
           <path d="M12 19H8.5a2 2 0 0 1-2-2v-3" fill="none" stroke="#599957" stroke-width="3.5" stroke-linecap="round"/>
           <path d="M20 17h3.5a2 2 0 0 0 2-2v-3" fill="none" stroke="#599957" stroke-width="3.5" stroke-linecap="round"/>
           <circle cx="16" cy="7.5" r="3.2" fill="#f56982" stroke="#3a241b" stroke-width="1.3"/>
           <circle cx="16" cy="7.5" r="1.2" fill="#ffe169"/>`
        ),
      },
      {
        key: 'ginkgo',
        icon: '💛',
        name: '金黄银杏叶',
        accent: '#e3b338',
        svg: s(
          `<path d="M16 27V18" stroke="#8c6723" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M16 19L6 13c1.5-5 6-7 9-5l1 3 1-3c3-2 7.5 0 9 5L16 19z" fill="#f5c842" stroke="#3a241b" stroke-width="1.7" stroke-linejoin="round"/>`
        ),
      },
      {
        key: 'dandelion',
        icon: '🌼',
        name: '蒲公英',
        accent: '#8cb3c7',
        svg: s(
          `<line x1="16" y1="28" x2="16" y2="15" stroke="#56874e" stroke-width="2" stroke-linecap="round"/>
           <circle cx="16" cy="12" r="7.5" fill="#f7fcff" stroke="#7da3b8" stroke-width="1.4" stroke-dasharray="2 1.5"/>
           <circle cx="16" cy="12" r="2.2" fill="#b89863"/>
           <circle cx="25" cy="7" r="1.5" fill="#ffffff" stroke="#7da3b8" stroke-width="1"/>`
        ),
      },
      {
        key: 'hydrangea',
        icon: '💠',
        name: '绣球花',
        accent: '#6f99d9',
        svg: s(
          `<circle cx="16" cy="11" r="4" fill="#82b0f2" stroke="#3a241b" stroke-width="1.3"/>
           <circle cx="11" cy="16" r="4" fill="#6b99e3" stroke="#3a241b" stroke-width="1.3"/>
           <circle cx="21" cy="16" r="4" fill="#95bdfa" stroke="#3a241b" stroke-width="1.3"/>
           <circle cx="16" cy="20" r="4" fill="#7aa6eb" stroke="#3a241b" stroke-width="1.3"/>
           <path d="M9 24l7 3 7-3" fill="none" stroke="#4f8751" stroke-width="2.4" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'monstera',
        icon: '🌿',
        name: '龟背竹',
        accent: '#3e7d4b',
        svg: s(
          `<path d="M16 28V16" stroke="#3a6b41" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M16 5c6 0 10 4.5 10 10 0 4.5-4 8-10 8s-10-3.5-10-8C6 9.5 10 5 16 5z" fill="#468f53" stroke="#3a241b" stroke-width="1.7"/>
           <path d="M7 12h5M25 12h-5M8 17h4M24 17h-4" stroke="#f7ecd6" stroke-width="2" stroke-linecap="round"/>`
        ),
      },
      { key: 'strawberry_plant', icon: '🍓', name: '草莓苗', accent: '#db4f5b' },
      { key: 'pinecone', icon: '🌲', name: '松果', accent: '#6d5034' },
      {
        key: 'bluebell',
        icon: '🔔',
        name: '蓝风铃',
        accent: '#5984cc',
        svg: s(
          `<path d="M11 27V11c0-3.5 3-5 6.5-5S22 8 22 10" fill="none" stroke="#4a824e" stroke-width="2" stroke-linecap="round"/>
           <path d="M19 11h5l1 5c-2.5 1.5-4.5 1.5-7 0z" fill="#6396e6" stroke="#3a241b" stroke-width="1.4"/>
           <path d="M15 17h5l1 5c-2.5 1.5-4.5 1.5-7 0z" fill="#7aa8f0" stroke="#3a241b" stroke-width="1.4"/>`
        ),
      },
      { key: 'daisy', icon: '🌼', name: '雏菊', accent: '#e3ba42' },
      {
        key: 'flytrap',
        icon: '🪷',
        name: '捕蝇草',
        accent: '#639e52',
        svg: s(
          `<rect x="11" y="20" width="10" height="7" rx="1.5" fill="#c46b45" stroke="#3a241b" stroke-width="1.6"/>
           <path d="M16 20V14" stroke="#53944c" stroke-width="2.2"/>
           <path d="M8 11c2-4 14-4 16 0-3 4-13 4-16 0z" fill="#65ab55" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="11.5" rx="5.5" ry="2" fill="#d94e5d"/>`
        ),
      },
    ],
  },

  villa: {
    id: 'villa',
    label: '🛋️ 暖木别墅日常好物',
    badge: '暖木生活',
    backBg: 'linear-gradient(135deg, #6e3d28, #462417)',
    cards: [
      { key: 'radio', icon: '📻', name: '复古收音机', accent: '#b47a44' },
      {
        key: 'mushroom_lamp',
        icon: '💡',
        name: '暖光蘑菇台灯',
        accent: '#e08d45',
        svg: s(
          `<path d="M6 15c0-5.5 4.5-9 10-9s10 3.5 10 9z" fill="#f5b349" stroke="#3a241b" stroke-width="1.8"/>
           <rect x="12.5" y="15" width="7" height="10" fill="#fff4d4" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="16" cy="25.5" rx="7" ry="2.2" fill="#d9943d" stroke="#3a241b" stroke-width="1.5"/>`
        ),
      },
      { key: 'vinyl', icon: '💿', name: '黑胶唱片', accent: '#525b66' },
      { key: 'yarn', icon: '🧶', name: '毛线球', accent: '#d65e68' },
      { key: 'candle', icon: '🕯️', name: '香薰蜡烛', accent: '#e09e48' },
      { key: 'polaroid', icon: '📷', name: '拍立得相机', accent: '#6b7d8c' },
      {
        key: 'coffee_kettle',
        icon: '🫖',
        name: '手冲咖啡壶',
        accent: '#99603a',
        svg: s(
          `<polygon points="10,12 22,12 24,25 8,25" fill="#b87340" stroke="#3a241b" stroke-width="1.8" stroke-linejoin="round"/>
           <path d="M10 15L4 12" stroke="#3a241b" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M22 14h3.5a2 2 0 0 1 0 5H23" fill="none" stroke="#3a241b" stroke-width="2"/>
           <ellipse cx="16" cy="11.5" rx="6" ry="2" fill="#d9985b" stroke="#3a241b" stroke-width="1.5"/>
           <circle cx="16" cy="8.5" r="1.8" fill="#3a241b"/>`
        ),
      },
      {
        key: 'plaid_pillow',
        icon: '🛋️',
        name: '格纹抱枕',
        accent: '#c45a4d',
        svg: s(
          `<rect x="6" y="7" width="20" height="18" rx="4" fill="#d96452" stroke="#3a241b" stroke-width="1.8"/>
           <line x1="12" y1="8" x2="12" y2="24" stroke="#fae5c3" stroke-width="2"/>
           <line x1="20" y1="8" x2="20" y2="24" stroke="#fae5c3" stroke-width="2"/>
           <line x1="7" y1="13" x2="25" y2="13" stroke="#fae5c3" stroke-width="2"/>
           <line x1="7" y1="19" x2="25" y2="19" stroke="#fae5c3" stroke-width="2"/>`
        ),
      },
      { key: 'diary', icon: '📔', name: '皮面日记本', accent: '#b8683c' },
      { key: 'alarm_clock', icon: '⏰', name: '复古小闹钟', accent: '#cf4e4e' },
      { key: 'fireplace_flame', icon: '🔥', name: '壁炉火苗', accent: '#e06d3d' },
      { key: 'telescope', icon: '🔭', name: '黄铜望远镜', accent: '#c99c45' },
      { key: 'tea_cup', icon: '☕', name: '陶瓷茶杯', accent: '#8f5e3e' },
      { key: 'night_lamp', icon: '🏮', name: '小夜灯', accent: '#e3963e' },
      { key: 'quill', icon: '🪶', name: '羽毛笔', accent: '#6c7c9e' },
      {
        key: 'gramophone',
        icon: '🎺',
        name: '留声机',
        accent: '#c48f3d',
        svg: s(
          `<rect x="7" y="19" width="18" height="7" rx="1.5" fill="#7d4a28" stroke="#3a241b" stroke-width="1.7"/>
           <path d="M18 19v-5l6-7h-2l-7 4v8" fill="#e0ad48" stroke="#3a241b" stroke-width="1.4"/>
           <ellipse cx="22" cy="9" rx="5" ry="3.5" transform="rotate(-30 22 9)" fill="#f5cc6c" stroke="#3a241b" stroke-width="1.6"/>`
        ),
      },
      {
        key: 'wool_slippers',
        icon: '🩴',
        name: '羊毛拖鞋',
        accent: '#c48f6a',
        svg: s(
          `<ellipse cx="11" cy="17" rx="4.2" ry="8" fill="#e8cfb2" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="11" cy="14" rx="3.8" ry="4" fill="#d4896a" stroke="#3a241b" stroke-width="1.4"/>
           <ellipse cx="21" cy="18" rx="4.2" ry="8" fill="#e8cfb2" stroke="#3a241b" stroke-width="1.6"/>
           <ellipse cx="21" cy="15" rx="3.8" ry="4" fill="#d4896a" stroke="#3a241b" stroke-width="1.4"/>`
        ),
      },
      { key: 'hourglass', icon: '⏳', name: '沙漏', accent: '#c79748' },
      { key: 'mini_plant', icon: '🌱', name: '小盆栽', accent: '#5e965d' },
      {
        key: 'music_box',
        icon: '🎵',
        name: '音乐盒',
        accent: '#b8764a',
        svg: s(
          `<rect x="7" y="14" width="18" height="12" rx="2" fill="#a86438" stroke="#3a241b" stroke-width="1.8"/>
           <polygon points="7,14 23,6 25,9 9,14" fill="#cf8a52" stroke="#3a241b" stroke-width="1.6"/>
           <path d="M16 12V7l4-1v4" fill="none" stroke="#e0b248" stroke-width="1.8" stroke-linecap="round"/>`
        ),
      },
    ],
  },

  camping: {
    id: 'camping',
    label: '🌌 星空露营与森林探险',
    badge: '星空露营',
    backBg: 'linear-gradient(135deg, #2b3f66, #1a2642)',
    cards: [
      { key: 'tent', icon: '⛺', name: '三角露营帐篷', accent: '#e08944' },
      { key: 'campfire', icon: '🔥', name: '野外篝火', accent: '#db643b' },
      { key: 'crescent', icon: '🌙', name: '弯月', accent: '#e0bc4a' },
      { key: 'saturn', icon: '🪐', name: '土星光环', accent: '#b8885c' },
      { key: 'compass', icon: '🧭', name: '黄铜指南针', accent: '#c99944' },
      { key: 'lantern', icon: '🏮', name: '复古煤油灯', accent: '#e08f3d' },
      { key: 'balloon', icon: '🎈', name: '彩色热气球', accent: '#e05f58' },
      { key: 'meteor', icon: '🌠', name: '流星', accent: '#6ea8d6' },
      { key: 'cedar', icon: '🌲', name: '雪松', accent: '#447553' },
      { key: 'canoe', icon: '🛶', name: '独木舟', accent: '#99643d' },
      {
        key: 'firefly_jar',
        icon: '✨',
        name: '萤火虫玻璃瓶',
        accent: '#e0bf4c',
        svg: s(
          `<rect x="9" y="10" width="14" height="17" rx="3" fill="#2c3e5e" stroke="#3a241b" stroke-width="1.8"/>
           <rect x="10.5" y="6.5" width="11" height="3.5" rx="1" fill="#b87e4b" stroke="#3a241b" stroke-width="1.5"/>
           <circle cx="13" cy="17" r="2" fill="#fff282"/><circle cx="19" cy="14" r="1.6" fill="#ffe169"/>
           <circle cx="17" cy="22" r="2.1" fill="#fff282"/><circle cx="12" cy="23" r="1.2" fill="#ffe169"/>`
        ),
      },
      { key: 'picnic_basket', icon: '🧺', name: '野餐篮', accent: '#b87f48' },
      { key: 'backpack', icon: '🎒', name: '登山背包', accent: '#c9524b' },
      { key: 'flashlight', icon: '🔦', name: '手电筒', accent: '#6f849c' },
      { key: 'guitar', icon: '🎸', name: '吉他', accent: '#c46f3d' },
      {
        key: 'marshmallow_stick',
        icon: '🍡',
        name: '棉花糖木棍',
        accent: '#d99852',
        svg: s(
          `<line x1="6" y1="26" x2="24" y2="8" stroke="#8c582e" stroke-width="2.4" stroke-linecap="round"/>
           <rect x="16.5" y="8" width="7" height="7" rx="2" transform="rotate(-45 20 11.5)" fill="#fff8eb" stroke="#3a241b" stroke-width="1.6"/>
           <rect x="13" y="11.5" width="6" height="6" rx="1.5" transform="rotate(-45 16 14.5)" fill="#f7cfa0" stroke="#3a241b" stroke-width="1.5"/>`
        ),
      },
      { key: 'north_star', icon: '⭐', name: '北极星', accent: '#e6be4c' },
      { key: 'mountain', icon: '🏔️', name: '山峰', accent: '#6d8ba8' },
      {
        key: 'wood_signpost',
        icon: '🪧',
        name: '木头路牌',
        accent: '#99643a',
        svg: s(
          `<rect x="14.5" y="7" width="3" height="21" fill="#7d4a26" stroke="#3a241b" stroke-width="1.5"/>
           <polygon points="7,9 23,9 26,12.5 23,16 7,16" fill="#c4874d" stroke="#3a241b" stroke-width="1.6" stroke-linejoin="round"/>
           <polygon points="25,18 9,18 6,21 9,24 25,24" fill="#b3763e" stroke="#3a241b" stroke-width="1.6" stroke-linejoin="round"/>`
        ),
      },
      {
        key: 'meteor_shower',
        icon: '🌌',
        name: '流星雨',
        accent: '#597ac4',
        svg: s(
          `<rect x="5" y="6" width="22" height="20" rx="4" fill="#1d2b4f" stroke="#3a241b" stroke-width="1.6"/>
           <line x1="8" y1="15" x2="15" y2="9" stroke="#ffe57f" stroke-width="2" stroke-linecap="round"/>
           <line x1="14" y1="22" x2="23" y2="13" stroke="#9cd8ff" stroke-width="2" stroke-linecap="round"/>
           <circle cx="15" cy="9" r="1.6" fill="#fff"/><circle cx="23" cy="13" r="1.8" fill="#fff"/>
           <circle cx="10" cy="21" r="1.1" fill="#ffe57f"/>`
        ),
      },
    ],
  },

  gym: {
    id: 'gym',
    label: '💪 健身房（Gym Theme）',
    badge: '4F 运动',
    backBg: 'linear-gradient(135deg, #2d3b4e, #1a2433)',
    cards: [
      {
        key: 'gym_barbell',
        icon: '🏋️',
        name: '杠铃',
        nameId: 'Barbel',
        accent: '#4a6b8a',
        svg: s(
          `<rect x="3" y="14.5" width="26" height="3" rx="1.2" fill="#9fb0c2" stroke="#222c38" stroke-width="1.3"/>
           <rect x="4" y="9" width="4" height="14" rx="1.4" fill="#3b495c" stroke="#1b222c" stroke-width="1.4"/>
           <rect x="8.5" y="11" width="3" height="10" rx="1" fill="#e06d44" stroke="#1b222c" stroke-width="1.2"/>
           <rect x="24" y="9" width="4" height="14" rx="1.4" fill="#3b495c" stroke="#1b222c" stroke-width="1.4"/>
           <rect x="20.5" y="11" width="3" height="10" rx="1" fill="#e06d44" stroke="#1b222c" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'gym_dumbbell',
        icon: '💪',
        name: '哑铃',
        nameId: 'Dumbbell',
        accent: '#54687d',
        svg: s(
          `<rect x="10" y="14" width="12" height="4" rx="1.5" fill="#b7c4d1" stroke="#222c38" stroke-width="1.3"/>
           <rect x="5" y="9.5" width="5.5" height="13" rx="2" fill="#394657" stroke="#1b222c" stroke-width="1.5"/>
           <rect x="21.5" y="9.5" width="5.5" height="13" rx="2" fill="#394657" stroke="#1b222c" stroke-width="1.5"/>
           <line x1="7.5" y1="12" x2="7.5" y2="20" stroke="#70859c" stroke-width="1.4" stroke-linecap="round"/>
           <line x1="24.5" y1="12" x2="24.5" y2="20" stroke="#70859c" stroke-width="1.4" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_yoga_mat',
        icon: '🧘',
        name: '瑜伽垫',
        nameId: 'Matras Yoga',
        accent: '#5a9b82',
        svg: s(
          `<path d="M7 22l12-12a3.5 3.5 0 0 1 5 5L12 27a3.5 3.5 0 0 1-5-5z" fill="#63b597" stroke="#24473b" stroke-width="1.6"/>
           <ellipse cx="9.8" cy="24.2" rx="3.2" ry="3.2" fill="#9de0c7" stroke="#24473b" stroke-width="1.5"/>
           <circle cx="9.8" cy="24.2" r="1.2" fill="#3d7a64"/>
           <line x1="14" y1="15" x2="19" y2="20" stroke="#2d5949" stroke-width="1.5" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_shaker',
        icon: '🥤',
        name: '摇摇杯',
        nameId: 'Shaker Protein',
        accent: '#e07a52',
        svg: s(
          `<polygon points="10,11 22,11 20.5,27 11.5,27" fill="#eef6fc" stroke="#2c3a4a" stroke-width="1.6" stroke-linejoin="round"/>
           <polygon points="11,17 21,17 20,26 12,26" fill="#f5a16c"/>
           <rect x="9" y="8" width="14" height="3.5" rx="1.5" fill="#e06642" stroke="#2c3a4a" stroke-width="1.5"/>
           <rect x="13" y="5" width="6" height="3" rx="1" fill="#394657" stroke="#1e2733" stroke-width="1.3"/>
           <line x1="13" y1="14" x2="16" y2="14" stroke="#6c8096" stroke-width="1.2"/>
           <line x1="13" y1="20" x2="16" y2="20" stroke="#6c8096" stroke-width="1.2"/>`
        ),
      },
      {
        key: 'gym_treadmill',
        icon: '🏃',
        name: '跑步机',
        nameId: 'Treadmill',
        accent: '#3e84a8',
        svg: s(
          `<polygon points="5,23 26,20 27,24 5,26.5" fill="#3a4759" stroke="#1a222d" stroke-width="1.5" stroke-linejoin="round"/>
           <line x1="22" y1="20.5" x2="25" y2="9" stroke="#53657d" stroke-width="2.4" stroke-linecap="round"/>
           <rect x="19" y="6.5" width="8.5" height="4.5" rx="1.4" transform="rotate(-12 23 9)" fill="#4cb5d6" stroke="#1a222d" stroke-width="1.4"/>
           <circle cx="8" cy="25.5" r="1.8" fill="#9fb0c2" stroke="#1a222d" stroke-width="1"/>
           <circle cx="24" cy="23.5" r="1.8" fill="#9fb0c2" stroke="#1a222d" stroke-width="1"/>`
        ),
      },
      {
        key: 'gym_kettlebell',
        icon: '🔔',
        name: '壶铃',
        nameId: 'Kettlebell',
        accent: '#c95c48',
        svg: s(
          `<path d="M11 13V10a5 5 0 0 1 10 0v3" fill="none" stroke="#2f3947" stroke-width="2.8" stroke-linecap="round"/>
           <circle cx="16" cy="20" r="8.2" fill="#d95d48" stroke="#2b1e1b" stroke-width="1.7"/>
           <ellipse cx="13.5" cy="17.5" rx="2.2" ry="1.4" transform="rotate(-25 13.5 17.5)" fill="#f59a87"/>
           <rect x="12" y="25.5" width="8" height="2.4" rx="1" fill="#8f3628"/>`
        ),
      },
      {
        key: 'gym_jump_rope',
        icon: '🪢',
        name: '跳绳',
        nameId: 'Tali Skipping',
        accent: '#d99838',
        svg: s(
          `<path d="M9 12c0 12 14 12 14 0" fill="none" stroke="#f0a83c" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M9 21c0-6 14-6 14 0" fill="none" stroke="#f0a83c" stroke-width="1.8" stroke-dasharray="2.5 2" stroke-linecap="round"/>
           <rect x="7" y="6" width="4" height="8" rx="1.6" fill="#4f7ea8" stroke="#1f3142" stroke-width="1.4"/>
           <rect x="21" y="6" width="4" height="8" rx="1.6" fill="#4f7ea8" stroke="#1f3142" stroke-width="1.4"/>`
        ),
      },
      {
        key: 'gym_stopwatch',
        icon: '⏱️',
        name: '计时器',
        nameId: 'Stopwatch',
        accent: '#5678b5',
        svg: s(
          `<rect x="13.5" y="4.5" width="5" height="2.8" rx="1" fill="#d96b43" stroke="#222c38" stroke-width="1.3"/>
           <line x1="22.5" y1="8.5" x2="25" y2="6" stroke="#222c38" stroke-width="2" stroke-linecap="round"/>
           <circle cx="16" cy="18" r="9.5" fill="#f7fbff" stroke="#314663" stroke-width="2"/>
           <line x1="16" y1="18" x2="16" y2="12" stroke="#d9534f" stroke-width="2" stroke-linecap="round"/>
           <line x1="16" y1="18" x2="20.5" y2="19.5" stroke="#314663" stroke-width="1.8" stroke-linecap="round"/>
           <circle cx="16" cy="18" r="1.5" fill="#314663"/>`
        ),
      },
      {
        key: 'gym_water_bottle',
        icon: '💧',
        name: '水壶',
        nameId: 'Botol Minum',
        accent: '#4da3c4',
        svg: s(
          `<rect x="10.5" y="10" width="11" height="17" rx="3.2" fill="#7ecce8" stroke="#234859" stroke-width="1.7"/>
           <rect x="12" y="15.5" width="8" height="9.5" rx="1.6" fill="#46a6cc"/>
           <rect x="12.5" y="6.5" width="7" height="3.5" rx="1.2" fill="#2d5f78" stroke="#1c3b4a" stroke-width="1.4"/>
           <rect x="14.5" y="4" width="3" height="2.6" rx="0.8" fill="#f0b64d"/>
           <line x1="13" y1="13" x2="13" y2="23" stroke="#d9f4ff" stroke-width="1.4" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_swim_goggles',
        icon: '🥽',
        name: '泳镜',
        nameId: 'Kacamata Renang',
        accent: '#3b9eb5',
        svg: s(
          `<path d="M4 16h3M25 16h3" stroke="#274759" stroke-width="2.4" stroke-linecap="round"/>
           <rect x="6.5" y="11.5" width="8.5" height="9" rx="4" fill="#5fd0e8" stroke="#223b4a" stroke-width="1.8"/>
           <rect x="17" y="11.5" width="8.5" height="9" rx="4" fill="#5fd0e8" stroke="#223b4a" stroke-width="1.8"/>
           <path d="M15 15.5h2" stroke="#223b4a" stroke-width="2.2"/>
           <line x1="8.8" y1="14.2" x2="11.8" y2="14.2" stroke="#e3fbff" stroke-width="1.5" stroke-linecap="round"/>
           <line x1="19.3" y1="14.2" x2="22.3" y2="14.2" stroke="#e3fbff" stroke-width="1.5" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_boxing',
        icon: '🥊',
        name: '拳击手套',
        nameId: 'Sarung Tinju',
        accent: '#d94545',
        svg: s(
          `<rect x="7" y="8" width="16" height="14" rx="6.5" fill="#e04343" stroke="#4d1414" stroke-width="1.7"/>
           <path d="M21 13h3.5a2.5 2.5 0 0 1 0 5H21" fill="#c93636" stroke="#4d1414" stroke-width="1.5"/>
           <rect x="9.5" y="21.5" width="11" height="5" rx="1.6" fill="#fff5e6" stroke="#4d1414" stroke-width="1.5"/>
           <path d="M10.5 12h6" stroke="#ff9c9c" stroke-width="1.8" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_pullup',
        icon: '🤸',
        name: '单杠引体',
        nameId: 'Pull-up Bar',
        accent: '#486582',
        svg: s(
          `<line x1="5" y1="9" x2="27" y2="9" stroke="#2c3a4a" stroke-width="3" stroke-linecap="round"/>
           <line x1="8" y1="9" x2="8" y2="27" stroke="#5c7187" stroke-width="2.4" stroke-linecap="round"/>
           <line x1="24" y1="9" x2="24" y2="27" stroke="#5c7187" stroke-width="2.4" stroke-linecap="round"/>
           <rect x="10.5" y="7.4" width="4" height="3.2" rx="1" fill="#e06d44"/>
           <rect x="17.5" y="7.4" width="4" height="3.2" rx="1" fill="#e06d44"/>
           <circle cx="16" cy="17" r="3.2" fill="#f2c49b" stroke="#2c3a4a" stroke-width="1.4"/>`
        ),
      },
      {
        key: 'gym_bike',
        icon: '🚴',
        name: '动感单车',
        nameId: 'Sepeda Statis',
        accent: '#e0863a',
        svg: s(
          `<circle cx="22" cy="21" r="5.5" fill="#d9e4ee" stroke="#253240" stroke-width="2"/>
           <circle cx="22" cy="21" r="2" fill="#e07438"/>
           <path d="M7 25h19M11 25l4-10h6l1 6M11 13h5M21 15l3-6h3" fill="none" stroke="#2b394a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
        ),
      },
      {
        key: 'gym_roller',
        icon: '🧻',
        name: '泡沫轴',
        nameId: 'Foam Roller',
        accent: '#7862b8',
        svg: s(
          `<rect x="5" y="10.5" width="22" height="11" rx="5.5" fill="#8b72cf" stroke="#2e2252" stroke-width="1.7"/>
           <ellipse cx="22.5" cy="16" rx="3.2" ry="5.2" fill="#b4a0eb" stroke="#2e2252" stroke-width="1.5"/>
           <ellipse cx="22.5" cy="16" rx="1.2" ry="2.2" fill="#463578"/>
           <line x1="9" y1="13.5" x2="17" y2="13.5" stroke="#c8baf5" stroke-width="1.6" stroke-linecap="round"/>
           <line x1="9" y1="18" x2="17" y2="18" stroke="#6851a8" stroke-width="1.6" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_band',
        icon: '➰',
        name: '弹力带',
        nameId: 'Resistance Band',
        accent: '#e0668c',
        svg: s(
          `<ellipse cx="16" cy="16" rx="10.5" ry="6" transform="rotate(-24 16 16)" fill="none" stroke="#eb638e" stroke-width="4"/>
           <ellipse cx="16" cy="16" rx="10.5" ry="6" transform="rotate(-24 16 16)" fill="none" stroke="#5e1d32" stroke-width="1.2"/>
           <path d="M9 19c4 2.5 10 2.5 14-1" fill="none" stroke="#ffb3ca" stroke-width="1.4" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_plate',
        icon: '💿',
        name: '杠铃片',
        nameId: 'Pelat Beban',
        accent: '#465466',
        svg: s(
          `<circle cx="16" cy="16" r="10.5" fill="#3b4757" stroke="#181f29" stroke-width="1.8"/>
           <circle cx="16" cy="16" r="7" fill="none" stroke="#e06d44" stroke-width="2.2" stroke-dasharray="6 3"/>
           <circle cx="16" cy="16" r="3.2" fill="#e6edf5" stroke="#181f29" stroke-width="1.5"/>`
        ),
      },
      {
        key: 'gym_sneaker',
        icon: '👟',
        name: '运动跑鞋',
        nameId: 'Sepatu Lari',
        accent: '#4298cc',
        svg: s(
          `<path d="M5 20.5c0-3 2-5.5 4.5-6.5L13 10l4 4c3 1 7.5 1.5 9.5 4.5.8 1.2.5 3.5-1.5 3.5H6.5A1.5 1.5 0 0 1 5 20.5z" fill="#4aa8de" stroke="#1c3b52" stroke-width="1.7" stroke-linejoin="round"/>
           <rect x="5" y="21.5" width="22" height="3.2" rx="1.4" fill="#ffffff" stroke="#1c3b52" stroke-width="1.4"/>
           <path d="M12 16l5 2" stroke="#ffe169" stroke-width="2" stroke-linecap="round"/>`
        ),
      },
      {
        key: 'gym_towel',
        icon: '🧣',
        name: '运动毛巾',
        nameId: 'Handuk Gym',
        accent: '#59a88d',
        svg: s(
          `<rect x="8" y="6" width="16" height="20" rx="2.5" fill="#6cc2a3" stroke="#234d3e" stroke-width="1.7"/>
           <line x1="8.5" y1="21" x2="23.5" y2="21" stroke="#ffffff" stroke-width="2.2"/>
           <line x1="8.5" y1="11" x2="23.5" y2="11" stroke="#47997c" stroke-width="1.8"/>
           <path d="M10 26v2.5M14 26v2.5M18 26v2.5M22 26v2.5" stroke="#234d3e" stroke-width="1.4" stroke-linecap="round"/>`
        ),
      },
    ],
  },
};

// Backward-compatible aliases for any legacy snapshots
MEMORY_DECKS.desserts = MEMORY_DECKS.bakery;
MEMORY_DECKS.nature = MEMORY_DECKS.camping;

const SVG_BY_PAIR_KEY = new Map<string, string>();
const NAME_ID_BY_PAIR_KEY = new Map<string, string>();
for (const deck of Object.values(MEMORY_DECKS)) {
  for (const card of deck.cards) {
    if (card.svg) SVG_BY_PAIR_KEY.set(card.key, card.svg);
    if (card.nameId) NAME_ID_BY_PAIR_KEY.set(card.key, card.nameId);
  }
}

export function getMemoryCardNameId(pairKey: string): string | undefined {
  return NAME_ID_BY_PAIR_KEY.get(pairKey);
}

export function renderMemoryCardIconHtml(pairKey: string, fallbackIcon: string): string {
  const customSvg = SVG_BY_PAIR_KEY.get(pairKey);
  if (customSvg) return customSvg;
  return fallbackIcon;
}
