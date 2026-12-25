export const WORLD_RADIUS = 38
export const SNOW_TRAIL_SIZE = 512
export const MAX_SNOWMEN = 28
export const AI_COUNT = 10
export const DEFAULT_ROOM = 'snow-plaza-public'
export const APP_ID = 'kingkazmax-nocturne-snowfight-v1'
export const TRAIN_RADIUS = 5.4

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

export const CABIN_SPOTS = [
  { x: -16, z: -15, rot: 0.72, roof: '#8f2c36', wall: '#d8c3a5' },
  { x: 16, z: -14, rot: -0.78, roof: '#255c4d', wall: '#e2d1b8' },
  { x: -19, z: 12, rot: 2.2, roof: '#a14d36', wall: '#d5bea0' },
  { x: 18, z: 13, rot: -2.18, roof: '#3b4e73', wall: '#e0d5c5' },
]

export const BUNKER_SPOTS = [
  { x: -5.6, z: -11.4, rot: 0.46, r: 1.15 },
  { x: 6.2, z: -13.6, rot: -0.43, r: 1.15 },
  { x: 14.2, z: 4.4, rot: -1.87, r: 1.15 },
  { x: 4.8, z: 11.8, rot: -2.76, r: 1.15 },
  { x: -6.8, z: 11.2, rot: 2.6, r: 1.15 },
  { x: -13.8, z: -3.6, rot: 1.32, r: 1.15 },
]

export const SNOW_MOUND_SPOTS = [
  { x: -6.5, z: -4.5, r: 2.2 },
  { x: 6.8, z: -3.2, r: 2.1 },
  { x: -7.2, z: 6.4, r: 2.4 },
  { x: 7.4, z: 5.8, r: 2.2 },
  { x: 0.5, z: -10.5, r: 2.5 },
  { x: -12.5, z: 1.5, r: 2.3 },
  { x: 12.2, z: 0.8, r: 2.3 },
]

export const ICE_POND = { x: 10.5, z: -6.5, rx: 5.4, rz: 4.0 }

export const TREE_COLLIDER = { x: 0, z: 0, r: 2.3 }

export const LAMP_SPOTS = [
  { x: -5.2, z: 0 }, { x: 5.2, z: 0 },
  { x: 0, z: -5.5 }, { x: 0, z: 5.5 },
  { x: -11, z: -9 }, { x: 11, z: -11 },
  { x: -12, z: 9 }, { x: 12, z: 9 },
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

export function resolveObstacles(x, z, radius = 0.55) {
  let nx = x
  let nz = z
  // Central Christmas tree
  const tx = nx - TREE_COLLIDER.x
  const tz = nz - TREE_COLLIDER.z
  const td = Math.hypot(tx, tz)
  const tr = TREE_COLLIDER.r + radius
  if (td < tr && td > 0.0001) {
    nx = TREE_COLLIDER.x + (tx / td) * tr
    nz = TREE_COLLIDER.z + (tz / td) * tr
  }
  // Cabins (approximate circle collider)
  for (const c of CABIN_SPOTS) {
    const dx = nx - c.x
    const dz = nz - c.z
    const d = Math.hypot(dx, dz)
    const cr = 3.1 + radius
    if (d < cr && d > 0.0001) {
      nx = c.x + (dx / d) * cr
      nz = c.z + (dz / d) * cr
    }
  }
  // Snow bunkers (soft small-radius cover blocker)
  for (const b of BUNKER_SPOTS) {
    const dx = nx - b.x
    const dz = nz - b.z
    const d = Math.hypot(dx, dz)
    const br = (b.r ?? 1.15) + radius
    if (d < br && d > 0.0001) {
      const push = (br - d) * 0.72
      nx += (dx / d) * push
      nz += (dz / d) * push
    }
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
