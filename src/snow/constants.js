export const WORLD_RADIUS = 58
export const SNOW_TRAIL_SIZE = 768
export const MAX_SNOWMEN = 38
export const MAX_SNOWMAN_STACK = 7
export const DEFAULT_SNOWMAN_DECOS = ['top-hat', 'scarf-red', 'carrot', 'twigs']

export const SNOWMAN_DECOS = [
  // Hats (mutually exclusive within slot)
  { id: 'top-hat', label: '礼帽', emoji: '🎩', slot: 'hat' },
  { id: 'santa-hat', label: '圣诞帽', emoji: '🎅', slot: 'hat' },
  { id: 'bucket', label: '水桶', emoji: '🪣', slot: 'hat' },
  { id: 'crown', label: '皇冠', emoji: '👑', slot: 'hat' },
  { id: 'antlers', label: '鹿角', emoji: '🦌', slot: 'hat' },
  // Neck (mutually exclusive within slot)
  { id: 'scarf-red', label: '红围巾', emoji: '🧣', slot: 'neck', color: '#e0535f' },
  { id: 'scarf-mint', label: '薄荷巾', emoji: '🌿', slot: 'neck', color: '#19c8b9' },
  { id: 'scarf-gold', label: '金围巾', emoji: '✨', slot: 'neck', color: '#f7cd67' },
  { id: 'bow', label: '蝴蝶结', emoji: '🎀', slot: 'neck', color: '#f48fb1' },
  // Face / Arms / Extra
  { id: 'carrot', label: '胡萝卜', emoji: '🥕', slot: 'nose' },
  { id: 'shades', label: '墨镜', emoji: '🕶️', slot: 'eyes' },
  { id: 'twigs', label: '树枝手', emoji: '🌿', slot: 'arm' },
  { id: 'broom', label: '扫把', emoji: '🧹', slot: 'arm' },
  { id: 'lights', label: '彩灯串', emoji: '💡', slot: 'extra' },
]
export const AI_COUNT = 12
export const NPC_MIN_COUNT = 8
export const NPC_MAX_COUNT = 14
export const MAX_HP = 100
export const DEFAULT_ROOM = 'snow-plaza-public'
export const APP_ID = 'kingkazmax-nocturne-snowfight-v1'
export const TRAIN_RADIUS = 7.4

export const CHAR_OPTIONS = [
  {
    id: 'girl-a',
    file: 'character-female-a.glb',
    label: '小红帽',
    color: '#d64550',
    skill: { id: 'dash', label: '冲刺雪影', emoji: '💨', color: '#f2786d', cd: 5.5 },
  },
  {
    id: 'girl-b',
    file: 'character-female-b.glb',
    label: '松针铃',
    color: '#2b8a72',
    skill: { id: 'heal', label: '暖心可可', emoji: '🍵', color: '#5cc5a4', cd: 8.5 },
  },
  {
    id: 'girl-c',
    file: 'character-female-c.glb',
    label: '莓果糖',
    color: '#d86e9a',
    skill: { id: 'nova', label: '冰霜新星', emoji: '❄️', color: '#e68bb8', cd: 6.5 },
  },
  {
    id: 'girl-d',
    file: 'character-female-d.glb',
    label: '极光星',
    color: '#7d62c4',
    skill: { id: 'star-rain', label: '极光星雨', emoji: '🌠', color: '#9a7ee6', cd: 5.5 },
  },
  {
    id: 'boy-a',
    file: 'character-male-a.glb',
    label: '冰蓝鹿',
    color: '#3c78c8',
    skill: { id: 'shield', label: '冰晶护盾', emoji: '🛡️', color: '#6cb2f2', cd: 9.0 },
  },
  {
    id: 'boy-b',
    file: 'character-male-b.glb',
    label: '姜饼仔',
    color: '#e09a38',
    skill: { id: 'giant-ball', label: '巨球暴投', emoji: '⛄', color: '#ebb04d', cd: 5.0 },
  },
  {
    id: 'boy-c',
    file: 'character-male-c.glb',
    label: '雪霜骑',
    color: '#549fb8',
    skill: { id: 'blink', label: '雪雾瞬移', emoji: '🌫️', color: '#6ec0d6', cd: 6.0 },
  },
  {
    id: 'boy-d',
    file: 'character-male-d.glb',
    label: '可可熊',
    color: '#8a5d47',
    skill: { id: 'slam', label: '震地重锤', emoji: '💥', color: '#b57b5c', cd: 7.0 },
  },
]

export const COAT_PALETTES = [
  { coat: '#d64550', scarf: '#f7d47c', hat: '#b62f3b', skin: '#ffe0c8', trim: '#fff7ef' },
  { coat: '#2b8a72', scarf: '#f4c86d', hat: '#1d6654', skin: '#ffdfc6', trim: '#f8fafc' },
  { coat: '#3c78c8', scarf: '#ff8a9e', hat: '#27579a', skin: '#ffe4cf', trim: '#ffffff' },
  { coat: '#e09a38', scarf: '#48a6b5', hat: '#c07a21', skin: '#f8d2b4', trim: '#fff8ec' },
  { coat: '#d86e9a', scarf: '#fff0c4', hat: '#b34b77', skin: '#ffe6d4', trim: '#ffffff' },
  { coat: '#7d62c4', scarf: '#ffd185', hat: '#5f479e', skin: '#f4cfb3', trim: '#fffaf5' },
  { coat: '#549fb8', scarf: '#ef6c6c', hat: '#377d96', skin: '#ffe1c9', trim: '#f9fbff' },
  { coat: '#8a5d47', scarf: '#9ae2cf', hat: '#6b4532', skin: '#f7d3b6', trim: '#fff6ee' },
]

export const AI_NAMES = [
  '小雪球', '棉花糖', '姜饼人', '麋鹿咩', '热可可',
  '糯米团', '松果儿', '冰糖葫芦', '北极熊', '雪花酥',
  '铃铛仔', '暖手宝', '冬瓜糖', '奶酪雪', '松子酥',
  '栗子糕', '围巾猫', '小雪貂', '毛线球', '霜糖橘',
]

export const RANDOM_PLAYER_NAMES = [
  '雪地骑士', '堆雪大师', '神投小鹿', '圣诞精灵', '滑雪团子', '极光旅人', '丢雪球王', '糖霜饼干',
]

export const EMOTES = [
  { id: 'laugh', label: '哈哈', emoji: '😆' },
  { id: 'snowman', label: '堆雪人', emoji: '⛄' },
  { id: 'fight', label: '接招', emoji: '❄️' },
  { id: 'merry', label: '圣诞', emoji: '🎄' },
  { id: 'fire', label: '厉害', emoji: '🔥' },
  { id: 'love', label: '喜欢', emoji: '❤️' },
]

export const POWERUP_TYPES = [
  { id: 'triple', label: '三连雪球', emoji: '❄️', color: '#6fd3ff', duration: 9 },
  { id: 'mega', label: '巨无霸球', emoji: '⛄', color: '#ff9d5c', duration: 8 },
  { id: 'speed', label: '极速冰鞋', emoji: '⚡', color: '#7ff0b8', duration: 10 },
  { id: 'rapid', label: '雪球连发', emoji: '🔥', color: '#ff6f8e', duration: 7 },
]

export const WEAPON_TYPES = [
  { id: 'candy-hammer', label: '糖杖锤', emoji: '🍭', prop: 'candy-cane-red', color: '#f06c75', ammo: 6, damage: 42, range: 3.4, kind: 'melee' },
  { id: 'ice-blaster', label: '冰晶弩', emoji: '🏹', prop: 'snowflake-a', color: '#6ed2ff', ammo: 12, damage: 20, range: 26, kind: 'spread' },
  { id: 'snow-cannon', label: '烟花炮', emoji: '💣', prop: 'present-b-round', color: '#ffae52', ammo: 5, damage: 44, range: 28, kind: 'cannon' },
  { id: 'gift-bomb', label: '礼盒弹', emoji: '🎁', prop: 'present-a-cube', color: '#f584b4', ammo: 4, damage: 48, range: 22, kind: 'bomb' },
]

// 6 Nordic cabins ringing r ≈ 34.8–36.5m, all facing plaza center (0, 0)
export const CABIN_SPOTS = [
  { x: -19.5, z: -29.5, rot: Math.round(Math.atan2(19.5, 29.5) * 100) / 100, roof: '#8f2c36', wall: '#d8c3a5' },
  { x: 20.0, z: -29.0, rot: Math.round(Math.atan2(-20.0, 29.0) * 100) / 100, roof: '#255c4d', wall: '#e2d1b8' },
  { x: 36.0, z: -3.5, rot: Math.round(Math.atan2(-36.0, 3.5) * 100) / 100, roof: '#6d3f75', wall: '#e6d8c3' },
  { x: 22.5, z: 27.5, rot: Math.round(Math.atan2(-22.5, -27.5) * 100) / 100, roof: '#3b4e73', wall: '#e0d5c5' },
  { x: -22.0, z: 27.0, rot: Math.round(Math.atan2(22.0, -27.0) * 100) / 100, roof: '#a14d36', wall: '#d5bea0' },
  { x: -36.2, z: -5.0, rot: Math.round(Math.atan2(36.2, 5.0) * 100) / 100, roof: '#4b6b43', wall: '#dfd0ba' },
]

// 12 snow bunkers across inner tactical ring (r ≈ 15.1–16.1m) & outer ring (r ≈ 27.6–28.3m),
// all facing center and keeping the (0, 12.8) -> (0, 0) welcome sightline wide open
export const BUNKER_SPOTS = [
  // Inner ring
  { x: -8.0, z: -13.6, rot: Math.round(Math.atan2(8.0, 13.6) * 100) / 100, r: 1.55 },
  { x: 7.6, z: -13.8, rot: Math.round(Math.atan2(-7.6, 13.8) * 100) / 100, r: 1.55 },
  { x: 15.2, z: 5.4, rot: Math.round(Math.atan2(-15.2, -5.4) * 100) / 100, r: 1.55 },
  { x: 6.2, z: 14.2, rot: Math.round(Math.atan2(-6.2, -14.2) * 100) / 100, r: 1.55 },
  { x: -6.2, z: 14.4, rot: Math.round(Math.atan2(6.2, -14.4) * 100) / 100, r: 1.55 },
  { x: -14.8, z: -2.2, rot: Math.round(Math.atan2(14.8, 2.2) * 100) / 100, r: 1.55 },
  // Outer ring
  { x: 0.2, z: -28.0, rot: Math.round(Math.atan2(-0.2, 28.0) * 100) / 100, r: 1.55 },
  { x: 18.5, z: -20.5, rot: Math.round(Math.atan2(-18.5, 20.5) * 100) / 100, r: 1.55 },
  { x: 27.2, z: 6.2, rot: Math.round(Math.atan2(-27.2, -6.2) * 100) / 100, r: 1.55 },
  { x: 10.5, z: 26.2, rot: Math.round(Math.atan2(-10.5, -26.2) * 100) / 100, r: 1.55 },
  { x: -11.0, z: 26.0, rot: Math.round(Math.atan2(11.0, -26.0) * 100) / 100, r: 1.55 },
  { x: -25.8, z: -11.5, rot: Math.round(Math.atan2(25.8, 11.5) * 100) / 100, r: 1.55 },
]

// 9 snow mounds scattered in open lanes away from cabins, ponds, bunkers, lamps & rocks
export const SNOW_MOUND_SPOTS = [
  { x: 0.2, z: -18.8, r: 1.55 },
  { x: -13.4, z: -11.6, r: 1.55 },
  { x: 13.8, z: 12.6, r: 1.55 },
  { x: -11.8, z: 13.8, r: 1.55 },
  { x: 0.0, z: 24.5, r: 1.55 },
  { x: 27.5, z: -2.0, r: 1.55 },
  { x: -29.5, z: 13.5, r: 1.55 },
  { x: -11.0, z: -29.8, r: 1.55 },
  { x: 12.2, z: -29.2, r: 1.55 },
]

// 8 snowy boulder clusters (rocks-small.glb cover)
export const ROCK_SPOTS = [
  { x: 21.0, z: 14.2, r: 1.25 },
  { x: -22.2, z: 16.5, r: 1.25 },
  { x: -21.2, z: -18.5, r: 1.25 },
  { x: 26.2, z: -20.8, r: 1.25 },
  { x: 31.2, z: 13.5, r: 1.25 },
  { x: -31.8, z: -14.8, r: 1.25 },
  { x: 17.8, z: -14.8, r: 1.25 },
  { x: -32.2, z: 4.2, r: 1.25 },
]

// 4 preset asymmetric top-hat snowmen (left-front, right-front, north, outer east)
export const SEED_SNOWMEN = [
  { id: 'seed-sm-1', x: -10.8, z: 7.6, scale: 1.04, rot: 0.56 },
  { id: 'seed-sm-2', x: 10.2, z: 3.6, scale: 0.92, rot: -0.72 },
  { id: 'seed-sm-3', x: -0.2, z: -13.2, scale: 1.15, rot: 0.14 },
  { id: 'seed-sm-4', x: 25.8, z: -13.2, scale: 1.08, rot: -1.15 },
]

// 2 sparkling frozen skating ponds
export const ICE_PONDS = [
  { x: 14.8, z: -4.2, rx: 6.2, rz: 4.5 }, // East main pond
  { x: -21.5, z: 3.5, rx: 5.4, rz: 4.0 }, // West glide rink
]

export const ICE_POND = ICE_PONDS[0]

export const TREE_COLLIDER = { x: 0, z: 0, r: 2.3 }

// 10 lamp posts: 6 inner ring (r = 10.2m) + 4 outer village lanterns (r ≈ 23.9–24.9m)
export const LAMP_SPOTS = [
  { x: 7.58, z: 6.83 },
  { x: -5.41, z: 8.65 },
  { x: -9.9, z: 2.47 },
  { x: -9.01, z: -4.79 },
  { x: -6.0, z: -8.25 },
  { x: 6.56, z: -7.81 },
  { x: -14.2, z: -19.2 },
  { x: 14.4, z: 19.6 },
  { x: -15.5, z: 18.8 },
  { x: 23.6, z: -7.8 },
]

export function clampToArena(x, z, pad = 1.4) {
  const maxR = WORLD_RADIUS - pad
  const d = Math.hypot(x, z)
  if (d > maxR) {
    const s = maxR / d
    return { x: x * s, z: z * s }
  }
  return { x, z }
}

function pushCircle(nx, nz, cx, cz, minDist, factor = 1.0) {
  const dx = nx - cx
  const dz = nz - cz
  const d = Math.hypot(dx, dz)
  if (d < minDist) {
    if (d > 0.0001) {
      const push = (minDist - d) * factor
      return [nx + (dx / d) * push, nz + (dz / d) * push]
    }
    return [cx, cz + minDist * factor]
  }
  return [nx, nz]
}

export function resolveObstacles(x, z, radius = 0.55) {
  let nx = x
  let nz = z

  // Central Christmas tree (firm collider)
  ;[nx, nz] = pushCircle(nx, nz, TREE_COLLIDER.x, TREE_COLLIDER.z, TREE_COLLIDER.r + radius, 1.0)

  // Cabins (firm collider covering walls, snow skirt & porch steps)
  for (const c of CABIN_SPOTS) {
    ;[nx, nz] = pushCircle(nx, nz, c.x, c.z, 3.6 + radius, 1.0)
  }

  // Snow bunkers (soft push-out so characters never sink half-way in)
  for (const b of BUNKER_SPOTS) {
    ;[nx, nz] = pushCircle(nx, nz, b.x, b.z, (b.r ?? 1.55) + radius, 0.82)
  }

  // Snow mounds (soft push-out)
  for (const m of SNOW_MOUND_SPOTS) {
    ;[nx, nz] = pushCircle(nx, nz, m.x, m.z, (m.r ?? 1.55) + radius, 0.82)
  }

  // Snowy boulder clusters (soft push-out)
  for (const rk of ROCK_SPOTS) {
    ;[nx, nz] = pushCircle(nx, nz, rk.x, rk.z, (rk.r ?? 1.25) + radius, 0.85)
  }

  // Preset top-hat snowmen (soft push-out)
  for (const s of SEED_SNOWMEN) {
    ;[nx, nz] = pushCircle(nx, nz, s.x, s.z, 0.92 * (s.scale ?? 1) + radius, 0.82)
  }

  return clampToArena(nx, nz, radius + 0.8)
}

export function isOnPond(x, z) {
  for (const pond of ICE_PONDS) {
    const dx = (x - pond.x) / pond.rx
    const dz = (z - pond.z) / pond.rz
    if (dx * dx + dz * dz < 1.0) return true
  }
  return false
}

export function makeRoomFromUrl() {
  const h = window.location.hash || ''
  const m = h.match(/room=([A-Za-z0-9\-_]{2,28})/)
  return m ? m[1] : DEFAULT_ROOM
}
