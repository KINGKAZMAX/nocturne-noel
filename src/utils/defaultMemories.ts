import cabinImg from '../assets/postcard_cabin.jpg';
import trainImg from '../assets/postcard_train.jpg';
import windowImg from '../assets/postcard_window.jpg';
import bridgeImg from '../assets/postcard_bridge.jpg';
import { MemoryPhoto } from '../types';

export const DEFAULT_MEMORIES: MemoryPhoto[] = [
  {
    id: 'mem-cabin',
    titleZh: '极光下的雪屋',
    titleEn: 'Cabin Under the Aurora',
    date: '2026 · 12 · 24',
    captionZh: '松林深处亮起暖灯的小木屋，抬头便是漫天翡翠色的极光。愿你的冬夜也像这扇窗一样安心温暖。',
    captionEn: 'A tiny cabin glowing softly beneath emerald northern lights — may your winter feel this warm and safe.',
    src: cabinImg,
  },
  {
    id: 'mem-train',
    titleZh: '午夜星辰列车',
    titleEn: 'Midnight Starlight Train',
    date: '2026 · 12 · 25',
    captionZh: '穿过雪桥与山谷的红色蒸汽列车，载着一整年收集的好运与礼物，正准时驶向你的站台。',
    captionEn: 'A crimson steam train crossing snowy arches, carrying every wish straight to your doorstep.',
    src: trainImg,
  },
  {
    id: 'mem-window',
    titleZh: '窗边热可可',
    titleEn: 'Window Cocoa & Candle',
    date: '2026 · 12 · 25',
    captionZh: '窗外雪花悄悄落满街角，窗内热可可冒着棉花糖香气。慢下来享受属于今晚的松弛时光。',
    captionEn: 'Snow falls silently outside while warm cocoa and candlelight soften the evening.',
    src: windowImg,
  },
  {
    id: 'mem-bridge',
    titleZh: '暮色圣诞市集',
    titleEn: 'Rose-Gold Market Bridge',
    date: '2026 · 12 · 26',
    captionZh: '粉金色暮霭洒在冰河石桥上，灯串与肉桂甜酒把寒冷变成了一首浪漫的冬日小诗。',
    captionEn: 'Rose-gold twilight glowing over frosted stone arches and twinkling market stalls.',
    src: bridgeImg,
  },
];
