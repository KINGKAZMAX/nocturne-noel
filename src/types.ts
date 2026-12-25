export type ActStage = 'envelope' | 'game' | 'tree';
export type ThemeId = 'aurora' | 'sakura' | 'velvet' | 'ice';
export type EnvelopeStyleId = 'cotton' | 'crimson' | 'emerald';
export type TreeMorphMode = 'tree' | 'scatter' | 'heart';
export type OrnamentKind = 'bauble' | 'star' | 'heart' | 'bell';
export type Locale = 'zh' | 'en';
export type MelodyId = 'silent-night' | 'jingle-bells' | 'we-wish';

export interface WishOrnament {
  id: string;
  author: string;
  wish: string;
  kind: OrnamentKind;
  color: string;
  /** normalized height [0.16, 0.88] on tree */
  yNorm: number;
  /** angle in radians around tree */
  angle: number;
  createdAt: number;
}

export interface MemoryPhoto {
  id: string;
  titleZh: string;
  titleEn: string;
  date: string;
  captionZh: string;
  captionEn: string;
  src: string;
  isCustom?: boolean;
}

export interface CardConfig {
  to: string;
  from: string;
  headline: string;
  message: string;
  ps: string;
  date: string;
  theme: ThemeId;
  envelope: EnvelopeStyleId;
  enableGame: boolean;
  locale: Locale;
  ornaments: WishOrnament[];
}

export interface ThemePreset {
  id: ThemeId;
  nameZh: string;
  nameEn: string;
  tagZh: string;
  tagEn: string;
  swatch: [string, string, string];
  skyTop: string;
  skyBottom: string;
  auroraA: string;
  auroraB: string;
  auroraC: string;
  particlePrimary: string;
  particleSecondary: string;
  particleCore: string;
  garlandColor: string;
  starColor: string;
  baubleColors: string[];
  giftColors: string[];
  ribbonColor: string;
  accentCss: string;
}

export const THEME_PRESETS: Record<ThemeId, ThemePreset> = {
  aurora: {
    id: 'aurora',
    nameZh: '极光松夜',
    nameEn: 'Aurora Pine',
    tagZh: '翡翠极光 × 香槟金',
    tagEn: 'Emerald Aurora × Gold',
    swatch: ['#15a37e', '#1e4240', '#f3cf7a'],
    skyTop: '#050b16',
    skyBottom: '#0c2029',
    auroraA: '#1be6b0',
    auroraB: '#2f9df5',
    auroraC: '#9b6bff',
    particlePrimary: '#36c98e',
    particleSecondary: '#f7d989',
    particleCore: '#fff6d8',
    garlandColor: '#ffe3a3',
    starColor: '#fff2bf',
    baubleColors: ['#d93b48', '#f0c467', '#fff4dc', '#2a8f7a', '#d48b3b'],
    giftColors: ['#9d2534', '#1d5c4c', '#e6c687', '#c23f4d'],
    ribbonColor: '#f6d992',
    accentCss: '#f3cf7a',
  },
  sakura: {
    id: 'sakura',
    nameZh: '樱粉星河',
    nameEn: 'Sakura Galaxy',
    tagZh: '玫瑰香槟 × 珍珠粉',
    tagEn: 'Rose Gold × Pearl Pink',
    swatch: ['#f29db8', '#422238', '#ffe0b8'],
    skyTop: '#0e0714',
    skyBottom: '#2b1630',
    auroraA: '#f88db8',
    auroraB: '#b978ff',
    auroraC: '#ffd1a9',
    particlePrimary: '#f69cbb',
    particleSecondary: '#ffe4c4',
    particleCore: '#fff7fb',
    garlandColor: '#ffdfd0',
    starColor: '#fff0d8',
    baubleColors: ['#f298b8', '#f5cba0', '#fff0f5', '#c880d8', '#e06088'],
    giftColors: ['#d86e92', '#f0d8dc', '#b876a8', '#e5b88d'],
    ribbonColor: '#fff1d6',
    accentCss: '#f7b2c9',
  },
  velvet: {
    id: 'velvet',
    nameZh: '鎏金丝绒',
    nameEn: 'Velvet Gold',
    tagZh: '丝绒绯红 × 琥珀金',
    tagEn: 'Velvet Crimson × Amber',
    swatch: ['#f0bd5e', '#3a1418', '#b82a3a'],
    skyTop: '#0e0607',
    skyBottom: '#261112',
    auroraA: '#e69f3b',
    auroraB: '#c8423f',
    auroraC: '#f7d589',
    particlePrimary: '#eab85a',
    particleSecondary: '#d94d43',
    particleCore: '#fff4d4',
    garlandColor: '#ffe099',
    starColor: '#ffeeb0',
    baubleColors: ['#b82332', '#f4c55f', '#f5ead3', '#8c1722', '#de8a38'],
    giftColors: ['#7f1822', '#c89b44', '#a82834', '#f2e4c9'],
    ribbonColor: '#f5d07a',
    accentCss: '#f0bd5e',
  },
  ice: {
    id: 'ice',
    nameZh: '冰晶雪境',
    nameEn: 'Frost Silver',
    tagZh: '午夜银河 × 冰雾银蓝',
    tagEn: 'Midnight Silver × Ice',
    swatch: ['#9ad7ff', '#101f36', '#f2f7ff'],
    skyTop: '#040710',
    skyBottom: '#0c1a30',
    auroraA: '#7cd4ff',
    auroraB: '#a6c1ff',
    auroraC: '#e8f5ff',
    particlePrimary: '#a9dcff',
    particleSecondary: '#eef6ff',
    particleCore: '#ffffff',
    garlandColor: '#e4f3ff',
    starColor: '#ffffff',
    baubleColors: ['#d6ecff', '#d4b378', '#8ab8f2', '#e8a898', '#ffffff'],
    giftColors: ['#294c7a', '#d6e6f7', '#5a7ea8', '#ebe2d4'],
    ribbonColor: '#e6f4ff',
    accentCss: '#a9dcff',
  },
};

export interface EnvelopePreset {
  id: EnvelopeStyleId;
  nameZh: string;
  nameEn: string;
  isDark: boolean;
  stageBg: string;
  envelopeClass: string;
  flapTint: string;
  waxBg: string;
  waxRim: string;
  textColor: string;
  accentHex: string;
}

export const ENVELOPE_PRESETS: Record<EnvelopeStyleId, EnvelopePreset> = {
  cotton: {
    id: 'cotton',
    nameZh: '暖棉红蜡',
    nameEn: 'Cotton & Red Wax',
    isDark: false,
    stageBg: 'radial-gradient(circle at 50% 35%, #fdfaf3 0%, #f1e9dc 62%, #e4d9c8 100%)',
    envelopeClass: 'paper-grain',
    flapTint: '#efe6d8',
    waxBg: 'radial-gradient(circle at 35% 32%, #c93b44 0%, #981d25 56%, #681016 100%)',
    waxRim: '#e0676c',
    textColor: '#3a2b20',
    accentHex: '#9d2530',
  },
  crimson: {
    id: 'crimson',
    nameZh: '绯红金印',
    nameEn: 'Crimson & Gold Wax',
    isDark: true,
    stageBg: 'radial-gradient(circle at 50% 42%, #3a1715 0%, #1c0b0b 65%, #0c0405 100%)',
    envelopeClass: 'paper-velvet-crimson',
    flapTint: '#681620',
    waxBg: 'radial-gradient(circle at 34% 30%, #ffe6a4 0%, #d29c42 54%, #8d5e19 100%)',
    waxRim: '#fff0c2',
    textColor: '#f7ece0',
    accentHex: '#e8c16b',
  },
  emerald: {
    id: 'emerald',
    nameZh: '墨绿鎏金',
    nameEn: 'Emerald & Foil',
    isDark: true,
    stageBg: 'radial-gradient(circle at 50% 40%, #17352e 0%, #0b1b18 65%, #050c0b 100%)',
    envelopeClass: 'paper-emerald-gold',
    flapTint: '#11332a',
    waxBg: 'radial-gradient(circle at 34% 30%, #ffe8b0 0%, #cfa049 55%, #8a621c 100%)',
    waxRim: '#ffefc7',
    textColor: '#f5efe2',
    accentHex: '#e6c373',
  },
};

export const ORNAMENT_COLOR_PALETTE = [
  '#e04556',
  '#f4c563',
  '#64d8b5',
  '#f7a6c2',
  '#8fcaff',
  '#ffffff',
];

export const DEFAULT_WISH_ORNAMENTS: WishOrnament[] = [
  {
    id: 'seed-1',
    author: '北极邮差',
    wish: '愿你今年所有的期盼，都在初雪落下时如约而至。',
    kind: 'star',
    color: '#f4c563',
    yNorm: 0.72,
    angle: 0.5,
    createdAt: 1735100000000,
  },
  {
    id: 'seed-2',
    author: '星光雪人',
    wish: '天冷记得喝杯热可可，你值得被这世间所有温柔包围。',
    kind: 'bauble',
    color: '#e04556',
    yNorm: 0.48,
    angle: 2.35,
    createdAt: 1735100001000,
  },
  {
    id: 'seed-3',
    author: '小鹿鲁道夫',
    wish: '平安喜乐，岁岁常安，明年我们还要一起看更大的雪！',
    kind: 'bell',
    color: '#64d8b5',
    yNorm: 0.34,
    angle: 4.15,
    createdAt: 1735100002000,
  },
  {
    id: 'seed-4',
    author: '极光旅人',
    wish: 'May every quiet winter night bring you warmth and wonder.',
    kind: 'heart',
    color: '#f7a6c2',
    yNorm: 0.6,
    angle: 5.55,
    createdAt: 1735100003000,
  },
];

export const DEFAULT_CARD_CONFIG: CardConfig = {
  to: '亲爱的你',
  from: '星夜寄信人',
  headline: '圣诞快乐 · 愿星光落在你身旁',
  message:
    '又是一年落雪时节。\n希望这封带着松香与极光的信，穿过寒夜来到你掌心。\n\n愿你三冬暖，春不寒；所行皆坦途，所遇皆温柔。\n今晚抬头看看星空，每一颗亮起的星子，都在替我说圣诞快乐。',
  ps: 'P.S. 点亮圣诞树后，按住画面试试星海绽放，也可以挂上你的新年心愿。',
  date: '2026 · 12 · 25',
  theme: 'aurora',
  envelope: 'cotton',
  enableGame: true,
  locale: 'zh',
  ornaments: DEFAULT_WISH_ORNAMENTS,
};
