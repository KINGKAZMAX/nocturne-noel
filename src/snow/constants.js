export const WORLD_RADIUS = 38
export const SNOW_TRAIL_SIZE = 512
export const MAX_SNOWMEN = 28
export const AI_COUNT = 10
export const DEFAULT_ROOM = 'snow-plaza-public'
export const APP_ID = 'kingkazmax-nocturne-snowfight-v1'
export const TRAIN_RADIUS = 7.4

export const CHAR_OPTIONS = [
  { id: 'girl-a', file: 'character-female-a.glb', label: '小红帽', color: '#d64550' },
  { id: 'girl-b', file: 'character-female-b.glb', label: '松针铃', color: '#2b8a72' },
  { id: 'girl-c', file: 'character-female-c.glb', label: '莓果糖', color: '#d86e9a' },
  { id: 'girl-d', file: 'character-female-d.glb', label: '极光星', color: '#7d62c4' },
  { id: 'boy-a', file: 'character-male-a.glb', label: '冰蓝鹿', color: '#3c78c8' },
  { id: 'boy-b', file: 'character-male-b.glb', label: '姜饼仔', color: '#e09a38' },
  { id: 'boy-c', file: 'character-male-c.glb', label: '雪霜骑', color: '#549fb8' },
  { id: 'boy-d', file: 'character-male-d.glb', label: '可可熊', color: '#8a5d47' },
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
  '小雪球', '棉花糖', '姜饼人', '麋鹿咩', '热可可', '糯米团', '松果儿', '冰糖葫芦',
  '北极熊', '雪花酥', '铃铛仔', '暖手宝',
]

export const RANDOM_PLAYER_NAMES = [
  '雪地骑士', '堆雪大师', '神投小鹿', '圣诞精灵', '滑雪团子', '极光旅人', '丢雪球王', '糖霜饼干',
]

export const EMOTES = [
  { id: 'laugh', label: '哈哈', emoji: '😆' },
  { id: 'snowman', label: '堆雪人', emoji: '⛄' },
  { id: 'fight', label: '接招！', emoji: '❄️' },
  { id: 'merry', label: '圣诞快乐', emoji: '🎄' },
]

export const POWERUP_TYPES = [
  { id: 'triple', label: '三连雪球', emoji: '❄️', color: '#6fd3ff', duration: 9 },
  { id: 'mega', label: '巨无霸球', emoji: '⛄', color: '#ff9d5c', duration: 8 },
  { id: 'speed', label: '极速冰鞋', emoji: '⚡', color: '#7ff0b8', duration: 10 },
  { id: 'rapid', label: '雪球连发', emoji: '🔥', color: '#ff6f8e', duration: 7 },
]

// 4 Nordic cabins at outer corners (r ≈ 24.9–25.6m), all facing plaza center (0, 0)
export const CABIN_SPOTS = [
  { x: -17.6, z: -17.8, rot: Math.round(Math.atan2(17.6, 17.8) * 100) / 100, roof: '#8f2c36', wall: '#d8c3a5' },
  { x: 18.2, z: -17.8, rot: Math.round(Math.atan2(-18.2, 17.8) * 100) / 100, roof: '#255c4d', wall: '#e2d1b8' },
  { x: -19.2, z: 17.0, rot: Math.round(Math.atan2(19.2, -17.0) * 100) / 100, roof: '#a14d36', wall: '#d5bea0' },
  { x: 18.4, z: 16.8, rot: Math.round(Math.atan2(-18.4, -16.8) * 100) / 100, roof: '#3b4e73', wall: '#e0d5c5' },
]

// 6 snow bunkers (r ≈ 14.9–15.8m), facing center, leaving (0, 12.8) -> (0, 0) sightline wide open
export const BUNKER_SPOTS = [
  { x: -7.8, z: -13.6, rot: Math.round(Math.atan2(7.8, 13.6) * 100) / 100, r: 1.55 },
  { x: 7.4, z: -13.8, rot: Math.round(Math.atan2(-7.4, 13.8) * 100) / 100, r: 1.55 },
  { x: 14.8, z: 5.4, rot: Math.round(Math.atan2(-14.8, -5.4) * 100) / 100, r: 1.55 },
  { x: 5.8, z: 13.8, rot: Math.round(Math.atan2(-5.8, -13.8) * 100) / 100, r: 1.55 },
  { x: -6.0, z: 14.2, rot: Math.round(Math.atan2(6.0, -14.2) * 100) / 100, r: 1.55 },
  { x: -14.8, z: -2.2, rot: Math.round(Math.atan2(14.8, 2.2) * 100) / 100, r: 1.55 },
]

// 5 snow mounds (r ≈ 16.4–17.6m) in open clearings away from pond, lamps, bunkers & snowmen
export const SNOW_MOUND_SPOTS = [
  { x: 0.4, z: -17.6, r: 1.55 },
  { x: -15.4, z: 5.6, r: 1.55 },
  { x: -13.8, z: -10.0, r: 1.55 },
  { x: 12.2, z: 12.2, r: 1.55 },
  { x: -12.2, z: 12.6, r: 1.55 },
]

// 3 asymmetric preset top-hat snowmen (clear of train track, bunkers, mounds, pond, sled & lamps)
export const SEED_SNOWMEN = [
  { id: 'seed-sm-1', x: -10.6, z: 7.4, scale: 1.04, rot: 0.56 },
  { id: 'seed-sm-2', x: 10.0, z: 3.7, scale: 0.92, rot: -0.72 },
  { id: 'seed-sm-3', x: -0.2, z: -12.2, scale: 1.15, rot: 0.14 },
]

export const ICE_POND = { x: 13.8, z: -3.5, rx: 5.8, rz: 4.2 }

export const TREE_COLLIDER = { x: 0, z: 0, r: 2.3 }

// 6 outer ring lamp posts (r = 10.2m), keeping spawn sightline (0, 12.8) -> (0, 0) & ice pond clear
export const LAMP_SPOTS = [
  { x: 7.58, z: 6.83 },
  { x: -5.41, z: 8.65 },
  { x: -9.9, z: 2.47 },
  { x: -9.01, z: -4.79 },
  { x: -6.0, z: -8.25 },
  { x: 6.56, z: -7.81 },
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
    ;[nx, nz] = pushCircle(nx, nz, c.x, c.z, 3.5 + radius, 1.0)
  }

  // Snow bunkers (soft push-out so characters never sink half-way in)
  for (const b of BUNKER_SPOTS) {
    ;[nx, nz] = pushCircle(nx, nz, b.x, b.z, (b.r ?? 1.55) + radius, 0.82)
  }

  // Snow mounds (soft push-out)
  for (const m of SNOW_MOUND_SPOTS) {
    ;[nx, nz] = pushCircle(nx, nz, m.x, m.z, (m.r ?? 1.55) + radius, 0.82)
  }

  // Preset top-hat snowmen (soft push-out)
  for (const s of SEED_SNOWMEN) {
    ;[nx, nz] = pushCircle(nx, nz, s.x, s.z, 0.92 * (s.scale ?? 1) + radius, 0.82)
  }

  return clampToArena(nx, nz, radius + 0.8)
}

export function isOnPond(x, z) {
  const dx = (x - ICE_POND.x) / ICE_POND.rx
  const dz = (z - ICE_POND.z) / ICE_POND.rz
  return dx * dx + dz * dz < 1.0
}

export function makeRoomFromUrl() {
  const h = window.location.hash || ''
  const m = h.match(/room=([A-Za-z0-9\-_]{2,28})/)
  return m ? m[1] : DEFAULT_ROOM
}
