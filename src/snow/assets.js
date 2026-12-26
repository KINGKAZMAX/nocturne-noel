import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'
import { makeLabelTexture } from './meshes'

const BASE = import.meta.env.BASE_URL

export const CHAR_FILES = [
  'character-female-a.glb',
  'character-female-b.glb',
  'character-female-c.glb',
  'character-female-d.glb',
  'character-male-a.glb',
  'character-male-b.glb',
  'character-male-c.glb',
  'character-male-d.glb',
]

export const HOLIDAY_FILES = [
  'tree-decorated-snow.glb',
  'tree-snow-a.glb',
  'tree-snow-b.glb',
  'tree-snow-c.glb',
  'snowman-hat.glb',
  'reindeer.glb',
  'sled.glb',
  'snow-bunker.glb',
  'snow-pile.glb',
  'present-a-cube.glb',
  'present-a-rectangle.glb',
  'present-b-cube.glb',
  'present-b-round.glb',
  'candy-cane-red.glb',
  'candy-cane-green.glb',
  'lantern.glb',
  'bench.glb',
  'cabin-fence.glb',
  'gingerbread-man.glb',
  'nutcracker.glb',
  'train-locomotive.glb',
  'train-tender.glb',
  'train-wagon-logs.glb',
  'cabin-wall.glb',
  'cabin-wall-wreath.glb',
  'cabin-doorway.glb',
  'cabin-window-large.glb',
  'cabin-roof-snow.glb',
  'trainset-rail-detailed-bend.glb',
  'cabin-corner.glb',
  'cabin-roof-snow-corner.glb',
  'wreath-decorated.glb',
  'snowflake-a.glb',
  'cabin-overhang-doorway.glb',
  'rocks-small.glb',
]

const CHARACTER_ANIM_NAMES = [
  'idle',
  'walk',
  'sprint',
  'jump',
  'fall',
  'crouch',
  'sit',
  'interact-right',
  'attack-melee-right',
  'holding-both',
  'emote-yes',
  'emote-no',
  'die',
]

const DEFAULT_CHAR_HEIGHT = 1.75
const DEFAULT_SNOWMAN_HEIGHT = 2.45
const DEFAULT_TRAIN_LOCO_HEIGHT = 1.5
const DEFAULT_TRAIN_GAP = 0.24

/** Recommended world heights relative to a 1.75-unit character (for reference). */
export const DEFAULT_PROP_HEIGHTS = {
  'tree-decorated-snow': 9.2,
  'tree-snow-a': 4.8,
  'tree-snow-b': 5.2,
  'tree-snow-c': 4.6,
  'snowman-hat': DEFAULT_SNOWMAN_HEIGHT,
  reindeer: 1.85,
  sled: 0.78,
  'snow-bunker': 0.72,
  'snow-pile': 0.6,
  'present-a-cube': 0.62,
  'present-a-rectangle': 0.56,
  'present-b-cube': 0.58,
  'present-b-round': 0.58,
  'candy-cane-red': 1.6,
  'candy-cane-green': 1.6,
  lantern: 3.8,
  bench: 1.05,
  'cabin-fence': 0.95,
  'gingerbread-man': 0.85,
  nutcracker: 1.95,
  'train-locomotive': DEFAULT_TRAIN_LOCO_HEIGHT,
  'train-tender': 0.64,
  'train-wagon-logs': 0.76,
  'cabin-wall': 2.8,
  'cabin-wall-wreath': 2.8,
  'cabin-doorway': 2.8,
  'cabin-window-large': 2.8,
  'cabin-roof-snow': 4.1,
  'trainset-rail-detailed-bend': 0.14,
  'cabin-corner': 2.8,
  'cabin-roof-snow-corner': 4.1,
  'wreath-decorated': 1.0,
  'snowflake-a': 0.95,
  'cabin-overhang-doorway': 2.8,
  'rocks-small': 1.15,
}

// 1x1 transparent PNG used to short-circuit duplicate GLB colormap.png fetches
const PLACEHOLDER_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

const WEAPON_VISUAL_PRESETS = {
  'candy-cane-red': { targetHeight: 1.05, pos: [0, -0.14, 0.04], rot: [0.52, Math.PI * 0.5, -0.26] },
  'snowflake-a': { targetHeight: 0.58, pos: [0, -0.24, 0.06], rot: [0.22, 0.35, 0.1] },
  'present-b-round': { targetHeight: 0.55, pos: [0, -0.22, 0.08], rot: [0.1, 0.25, 0] },
  'present-a-cube': { targetHeight: 0.52, pos: [0, -0.22, 0.08], rot: [0.12, 0.32, 0] },
}

function traceRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5))
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
}

function drawHpBar(canvas, hp, maxHp) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  const ratio = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 0))
  const pad = 5
  const pw = w - pad * 2
  const ph = h - pad * 2 - 2
  const pr = ph * 0.5

  // Soft warm drop shadow under pill
  ctx.save()
  ctx.shadowColor = 'rgba(58, 46, 36, 0.34)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 2
  traceRoundRect(ctx, pad, pad, pw, ph, pr)
  ctx.fillStyle = '#fffaf0'
  ctx.fill()
  ctx.restore()

  // Crisp cream rim
  traceRoundRect(ctx, pad, pad, pw, ph, pr)
  ctx.strokeStyle = 'rgba(218, 202, 178, 0.92)'
  ctx.lineWidth = 2
  ctx.stroke()

  // Recessed pill track
  const inset = 4
  const ix = pad + inset
  const iy = pad + inset
  const iw = pw - inset * 2
  const ih = ph - inset * 2
  const ir = ih * 0.5
  traceRoundRect(ctx, ix, iy, iw, ih, ir)
  ctx.fillStyle = 'rgba(116, 98, 82, 0.22)'
  ctx.fill()

  // Smooth health fill clipped cleanly to the rounded track
  if (hp > 0 && ratio > 0) {
    const fillColor = ratio > 0.55 ? '#5cc5a4' : ratio > 0.28 ? '#f8d262' : '#f2786d'
    const fw = Math.min(iw, Math.max(8, iw * ratio))
    ctx.save()
    traceRoundRect(ctx, ix, iy, iw, ih, ir)
    ctx.clip()
    traceRoundRect(ctx, ix, iy, fw, ih, ir)
    ctx.fillStyle = fillColor
    ctx.fill()
    // Subtle glossy ACNH highlight across top edge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)'
    ctx.fillRect(ix, iy, fw, ih * 0.4)
    ctx.restore()
  }
}

/**
 * Create a soft feathered circular snowflake CanvasTexture (no hard square pixels). */
export function createSoftSnowTexture(size = 64) {
  const dim = Math.max(16, Math.round(Number(size) || 64))
  const canvas = document.createElement('canvas')
  canvas.width = dim
  canvas.height = dim
  const ctx = canvas.getContext('2d')
  const half = dim / 2
  ctx.clearRect(0, 0, dim, dim)
  const g = ctx.createRadialGradient(half, half, 0, half, half, half)
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)')
  g.addColorStop(0.28, 'rgba(248, 252, 255, 0.92)')
  g.addColorStop(0.58, 'rgba(224, 240, 255, 0.45)')
  g.addColorStop(0.82, 'rgba(205, 228, 255, 0.12)')
  g.addColorStop(1.0, 'rgba(205, 228, 255, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, dim, dim)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** Create a soft warm golden glow CanvasTexture for lanterns, windows, and tree topper. */
export function createWarmGlowTexture(size = 128) {
  const dim = Math.max(16, Math.round(Number(size) || 128))
  const canvas = document.createElement('canvas')
  canvas.width = dim
  canvas.height = dim
  const ctx = canvas.getContext('2d')
  const half = dim / 2
  ctx.clearRect(0, 0, dim, dim)
  const g = ctx.createRadialGradient(half, half, 0, half, half, half)
  g.addColorStop(0.0, 'rgba(255, 252, 230, 1.0)')
  g.addColorStop(0.18, 'rgba(255, 228, 150, 0.88)')
  g.addColorStop(0.42, 'rgba(255, 196, 92, 0.42)')
  g.addColorStop(0.72, 'rgba(255, 168, 60, 0.12)')
  g.addColorStop(1.0, 'rgba(255, 150, 40, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, dim, dim)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

function stripExt(name) {
  return String(name || '').replace(/\.glb$/i, '')
}

function configureColormapTexture(tex) {
  if (!tex) return null
  tex.flipY = false
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.NearestFilter
  tex.minFilter = T.NearestMipmapNearestFilter
  tex.needsUpdate = true
  return tex
}

function isColormapMaterial(mat) {
  if (!mat || !mat.map) return true
  if (mat.name === 'colormap') return true
  return /colormap/i.test(mat.map.name || '')
}

function applyModelSettings(
  root,
  fallbackTexture,
  { sharedMat = null, isSnow = false, disposeReplaced = false } = {}
) {
  if (!root) return
  const replaced = disposeReplaced ? new Set() : null

  root.traverse((obj) => {
    if (!obj.isMesh) return
    obj.castShadow = true
    obj.receiveShadow = true

    if (isSnow && obj.geometry?.attributes?.position) {
      obj.geometry.computeVertexNormals()
    }

    if (Array.isArray(obj.material)) {
      let changed = false
      const nextMats = obj.material.map((mat) => {
        if (sharedMat && mat !== sharedMat && isColormapMaterial(mat)) {
          changed = true
          if (replaced && mat) replaced.add(mat)
          return sharedMat
        }
        if (mat?.map) {
          mat.map.colorSpace = T.SRGBColorSpace
          mat.map.flipY = false
        } else if (fallbackTexture && mat) {
          mat.map = fallbackTexture
          mat.needsUpdate = true
        }
        return mat
      })
      if (changed) obj.material = nextMats
      return
    }

    const mat = obj.material
    if (sharedMat) {
      if (mat === sharedMat) return
      if (isColormapMaterial(mat)) {
        if (replaced && mat) replaced.add(mat)
        obj.material = sharedMat
        return
      }
    }
    if (!mat) {
      if (sharedMat) obj.material = sharedMat
      return
    }
    if (mat.map) {
      mat.map.colorSpace = T.SRGBColorSpace
      mat.map.flipY = false
    } else if (fallbackTexture) {
      mat.map = fallbackTexture
      mat.needsUpdate = true
    }
  })

  if (replaced) {
    for (const oldMat of replaced) {
      if (oldMat !== sharedMat) oldMat.dispose()
    }
  }
}

function measureObject(obj) {
  obj.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(obj)
  const size = new T.Vector3()
  const center = new T.Vector3()
  if (box.isEmpty()) {
    size.set(1, 1, 1)
    center.set(0, 0.5, 0)
    return { box, size, center }
  }
  box.getSize(size)
  box.getCenter(center)
  return { box, size, center }
}

/**
 * Parallel-load all Kenney Mini-Characters and Holiday Kit GLB assets plus fallback colormaps.
 * Reports loading progress from 0 to 100 via `onProgress`.
 */
export async function loadSnowAssets(onProgress) {
  T.Cache.enabled = true

  // Intercept GLB-internal colormap.png references so each colormap is fetched once total
  const gltfManager = new T.LoadingManager()
  gltfManager.setURLModifier((url) => {
    if (/colormap\.png(?:[?#].*)?$/i.test(url)) return PLACEHOLDER_PNG
    return url
  })

  const gltfLoader = new GLTFLoader(gltfManager)
  const texLoader = new T.TextureLoader()

  const total = CHAR_FILES.length + HOLIDAY_FILES.length + 2
  let done = 0
  const report = () => {
    if (typeof onProgress === 'function') {
      onProgress(Math.min(100, Math.round((done / total) * 100)))
    }
  }
  onProgress?.(0)

  const loadTexture = (url) =>
    texLoader
      .loadAsync(url)
      .then((tex) => configureColormapTexture(tex))
      .catch((err) => {
        console.warn(`[snow/assets] Failed to load texture ${url}:`, err)
        return null
      })
      .finally(() => {
        done += 1
        report()
      })

  const loadGlb = (url) =>
    gltfLoader
      .loadAsync(url)
      .catch((err) => {
        console.warn(`[snow/assets] Failed to load model ${url}:`, err)
        return null
      })
      .finally(() => {
        done += 1
        report()
      })

  const charTexPromise = loadTexture(`${BASE}models/chars/Textures/colormap.png`)
  const holidayTexPromise = loadTexture(`${BASE}models/holiday/Textures/colormap.png`)

  const charPromises = CHAR_FILES.map((file) => loadGlb(`${BASE}models/chars/${file}`))
  const propPromises = HOLIDAY_FILES.map((file) => loadGlb(`${BASE}models/holiday/${file}`))

  const [charTex, holidayTex, charGltfs, propGltfs] = await Promise.all([
    charTexPromise,
    holidayTexPromise,
    Promise.all(charPromises),
    Promise.all(propPromises),
  ])

  const charMat = new T.MeshStandardMaterial({
    map: charTex,
    roughness: 0.72,
    metalness: 0.05,
    side: T.DoubleSide,
  })
  const holidayMat = new T.MeshStandardMaterial({
    map: holidayTex,
    roughness: 0.86,
    metalness: 0.04,
    side: T.DoubleSide,
  })
  const snowMat = new T.MeshStandardMaterial({
    map: holidayTex,
    roughness: 0.94,
    metalness: 0.02,
    emissive: '#dbeafe',
    emissiveIntensity: 0.08,
    side: T.DoubleSide,
  })

  const chars = charGltfs.map((gltf, i) => {
    if (!gltf?.scene) return null
    applyModelSettings(gltf.scene, charTex, { sharedMat: charMat, disposeReplaced: true })
    const { size } = measureObject(gltf.scene)
    return {
      key: stripExt(CHAR_FILES[i]),
      scene: gltf.scene,
      animations: gltf.animations || [],
      rawSize: size,
    }
  })

  const props = {}
  HOLIDAY_FILES.forEach((file, i) => {
    const gltf = propGltfs[i]
    if (!gltf?.scene) return
    const key = stripExt(file)
    const isSnow = key.includes('snow-')
    applyModelSettings(gltf.scene, holidayTex, {
      sharedMat: isSnow ? snowMat : holidayMat,
      isSnow,
      disposeReplaced: true,
    })
    // gingerbread-man natively spans width along X (~0.339) vs thickness along Z (~0.080),
    // with icing/face details protruding toward +Z (max.z ~0.054 vs min.z ~-0.026).
    const { size } = measureObject(gltf.scene)
    props[key] = {
      key,
      scene: gltf.scene,
      animations: gltf.animations || [],
      rawSize: size,
    }
  })

  onProgress?.(100)

  return {
    chars,
    props,
    textures: {
      chars: charTex,
      holiday: holidayTex,
    },
    materials: {
      chars: charMat,
      holiday: holidayMat,
      snow: snowMat,
    },
    charFiles: [...CHAR_FILES],
    propKeys: Object.keys(props),
  }
}

/**
 * Clone a cached Holiday Kit prop, scale uniformly (by `targetHeight` when provided, else `scale`),
 * and align its Box3 bottom strictly to `y = 0`.
 */
export function instantiateProp(assets, key, { scale = 1, targetHeight = null } = {}) {
  const root = new T.Group()
  const cleanKey = stripExt(key)
  const entry = assets?.props?.[cleanKey]
  if (!entry?.scene) {
    console.warn(`[snow/assets] Unknown prop key "${key}"`)
    return root
  }

  root.name = cleanKey
  const model = entry.scene.clone(true)
  const sharedMat = cleanKey.includes('snow-')
    ? assets?.materials?.snow ?? assets?.materials?.holiday ?? null
    : assets?.materials?.holiday ?? null
  applyModelSettings(model, assets?.textures?.holiday ?? null, { sharedMat })

  const raw = measureObject(model)
  const rawHeight = raw.size.y > 1e-5 ? raw.size.y : 1
  const s = targetHeight != null && targetHeight > 0 ? targetHeight / rawHeight : scale
  model.scale.setScalar(s)

  const scaled = measureObject(model)
  model.position.y -= scaled.box.min.y
  root.add(model)

  return root
}

/**
 * Instantiate an animated Kenney Mini-Character with shadow disc, optional self ring,
 * floating nickname/emote sprite, and right-hand charging snowball preview mesh.
 */
export function createKenneyCharacter(assets, charIdx, name = '', { isSelf = false, isReal = false } = {}) {
  const root = new T.Group()
  const list = Array.isArray(assets?.chars) ? assets.chars : []
  const count = list.length || 1
  const safeIdx = ((Math.floor(Number(charIdx) || 0) % count) + count) % count
  const entry = list[safeIdx] || list.find(Boolean) || null

  let model = new T.Group()
  let charScale = 1
  let rawSize = new T.Vector3(0.77, 0.72, 0.42)
  let mixer = null
  const actions = {}
  let currentAction = null
  let currentAnimName = ''
  let currentAnimLoop = true
  let disposed = false

  const bodyPivot = new T.Group()
  root.add(bodyPivot)

  if (entry?.scene) {
    model = SkeletonUtils.clone(entry.scene)
    applyModelSettings(model, assets?.textures?.chars ?? null, {
      sharedMat: assets?.materials?.chars ?? null,
    })

    const raw = measureObject(model)
    rawSize = raw.size.clone()
    const rawHeight = raw.size.y > 1e-5 ? raw.size.y : 1
    charScale = DEFAULT_CHAR_HEIGHT / rawHeight
    model.scale.setScalar(charScale)

    const scaled = measureObject(model)
    model.position.y -= scaled.box.min.y
    bodyPivot.add(model)

    mixer = new T.AnimationMixer(model)
    const clipMap = new Map((entry.animations || []).map((clip) => [clip.name, clip]))
    for (const animName of CHARACTER_ANIM_NAMES) {
      const clip = clipMap.get(animName)
      if (clip) {
        actions[animName] = mixer.clipAction(clip)
      }
    }
  } else {
    console.warn(`[snow/assets] Missing character model for index ${charIdx}`)
    mixer = new T.AnimationMixer(model)
    bodyPivot.add(model)
  }

  // Soft ground contact shadow disc
  const shadowGeo = new T.CircleGeometry(0.58, 22)
  const shadowMat = new T.MeshBasicMaterial({
    color: '#5c7ca0',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  })
  const shadow = new T.Mesh(shadowGeo, shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.025
  root.add(shadow)

  // Golden underfoot highlight ring for the local player
  let selfRing = null
  if (isSelf) {
    const ringGeo = new T.RingGeometry(0.68, 0.82, 32)
    const ringMat = new T.MeshBasicMaterial({
      color: '#ffd978',
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    })
    selfRing = new T.Mesh(ringGeo, ringMat)
    selfRing.rotation.x = -Math.PI / 2
    selfRing.position.y = 0.04
    root.add(selfRing)
  }

  // Held charging snowball preview; hidden by default and only shown while actively charging
  const armRight = model.getObjectByName('arm-right')
  const handReach = Math.min(0.36, Math.max(0.22, rawSize.x * 0.34))
  const ballGeo = new T.SphereGeometry(0.18 / (armRight ? charScale : 1), 14, 12)
  const ballMat = new T.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.0,
    emissive: '#e0f2fe',
    emissiveIntensity: 0.45,
  })
  const chargeBall = new T.Mesh(ballGeo, ballMat)
  chargeBall.castShadow = false
  chargeBall.visible = false
  if (armRight) {
    // Kenney character right arm extends along local -X from shoulder pivot
    chargeBall.position.set(-handReach, -0.01, 0.02)
    armRight.add(chargeBall)
  } else {
    chargeBall.position.set(-0.42, 0.98, 0.36)
    root.add(chargeBall)
  }

  // Right-hand equipped weapon anchor scaled back into world units when mounted on scaled armRight
  const weaponAnchor = new T.Group()
  weaponAnchor.name = 'weapon-anchor'
  if (armRight) {
    weaponAnchor.position.set(-handReach, -0.01, 0.04)
    weaponAnchor.scale.setScalar(1 / charScale)
    armRight.add(weaponAnchor)
  } else {
    weaponAnchor.position.set(-0.44, 0.96, 0.38)
    bodyPivot.add(weaponAnchor)
  }
  let currentWeaponKey = ''

  // Overhead floating name / emote bubble sprite
  let labelName = name
  const initialTex = new T.CanvasTexture(makeLabelTexture(labelName, { isSelf, isReal }))
  initialTex.colorSpace = T.SRGBColorSpace
  initialTex.minFilter = T.LinearFilter
  initialTex.magFilter = T.LinearFilter
  const labelMat = new T.SpriteMaterial({
    map: initialTex,
    transparent: true,
    depthTest: false,
  })
  const labelSprite = new T.Sprite(labelMat)
  labelSprite.scale.set(2.8, 1.05, 1)
  labelSprite.position.y = 2.48
  root.add(labelSprite)

  // Compact ACNH floating Snow-HP bar directly below labelSprite (hidden when full HP)
  const hpCanvas = document.createElement('canvas')
  hpCanvas.width = 256
  hpCanvas.height = 40
  let lastHpInt = 100
  let lastMaxHpInt = 100
  drawHpBar(hpCanvas, lastHpInt, lastMaxHpInt)
  const hpTex = new T.CanvasTexture(hpCanvas)
  hpTex.colorSpace = T.SRGBColorSpace
  hpTex.minFilter = T.LinearFilter
  hpTex.magFilter = T.LinearFilter
  const hpMat = new T.SpriteMaterial({
    map: hpTex,
    transparent: true,
    depthTest: false,
  })
  const hpBar = new T.Sprite(hpMat)
  hpBar.name = 'hp-bar'
  hpBar.position.y = 2.02
  hpBar.scale.set(1.55, 0.24, 1)
  hpBar.visible = false
  root.add(hpBar)

  // Translucent ice-crystal shield sphere (hidden by default)
  const shieldGeo = new T.SphereGeometry(1.18, 20, 14)
  const shieldMat = new T.MeshStandardMaterial({
    color: '#8ee6ff',
    emissive: '#5cc5a4',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const shieldMesh = new T.Mesh(shieldGeo, shieldMat)
  shieldMesh.name = 'ice-shield'
  shieldMesh.position.y = 0.96
  shieldMesh.visible = false
  root.add(shieldMesh)

  // Orbiting golden dizzy stars shown when knocked down / stunned
  const dizzyGroup = new T.Group()
  dizzyGroup.position.y = 1.65
  dizzyGroup.visible = false
  const dizzyStarGeo = new T.OctahedronGeometry(0.115, 0)
  const dizzyStarMat = new T.MeshBasicMaterial({ color: '#ffe169' })
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2
    const star = new T.Mesh(dizzyStarGeo, dizzyStarMat)
    star.position.set(Math.cos(ang) * 0.56, 0, Math.sin(ang) * 0.56)
    dizzyGroup.add(star)
  }
  root.add(dizzyGroup)

  const playAnim = (animName, { loop = true, speed = 1, fade = 0.18 } = {}) => {
    if (disposed || !mixer) return
    const targetName = actions[animName] ? animName : actions.idle ? 'idle' : ''
    if (!targetName) return
    const nextAction = actions[targetName]
    const isRepeat = loop === true || loop === T.LoopRepeat

    if (currentAction === nextAction && currentAnimName === targetName && isRepeat && currentAnimLoop && nextAction.isRunning()) {
      nextAction.setEffectiveTimeScale(speed)
      return
    }

    nextAction.reset()
    nextAction.enabled = true
    nextAction.setEffectiveWeight(1)
    nextAction.setEffectiveTimeScale(speed)

    if (loop === false || loop === T.LoopOnce) {
      nextAction.setLoop(T.LoopOnce, 1)
      nextAction.clampWhenFinished = true
    } else if (typeof loop === 'number') {
      nextAction.setLoop(loop, Infinity)
      nextAction.clampWhenFinished = false
    } else {
      nextAction.setLoop(T.LoopRepeat, Infinity)
      nextAction.clampWhenFinished = false
    }

    if (currentAction && currentAction !== nextAction && fade > 0) {
      nextAction.crossFadeFrom(currentAction, fade, false)
    } else if (currentAction && currentAction !== nextAction) {
      currentAction.stop()
    }

    nextAction.play()
    currentAction = nextAction
    currentAnimName = targetName
    currentAnimLoop = isRepeat
  }

  const update = (dt) => {
    if (disposed || !mixer) return
    const safeDt = Math.max(0, Number(dt) || 0)
    if (safeDt > 0) mixer.update(safeDt)
  }

  const setLabel = (newName, emote = '') => {
    if (disposed) return
    if (newName !== undefined && newName !== null) labelName = newName
    const canvas = makeLabelTexture(labelName, { isSelf, isReal, emote })
    const nextTex = new T.CanvasTexture(canvas)
    nextTex.colorSpace = T.SRGBColorSpace
    nextTex.minFilter = T.LinearFilter
    nextTex.magFilter = T.LinearFilter
    labelMat.map?.dispose()
    labelMat.map = nextTex
    labelMat.needsUpdate = true
  }

  const setHp = (hp, maxHp = 100, { forceShow = false } = {}) => {
    if (disposed) return
    const rawMax = Number(maxHp)
    const safeMax = Math.max(1, Number.isFinite(rawMax) && rawMax > 0 ? Math.round(rawMax) : 100)
    const rawHp = Number(hp)
    const hpNum = Number.isFinite(rawHp) ? rawHp : safeMax
    const safeHp = Math.max(0, Math.min(safeMax, Math.round(hpNum)))
    hpBar.visible = hpNum < safeMax || Boolean(forceShow)
    if (safeHp === lastHpInt && safeMax === lastMaxHpInt) return
    lastHpInt = safeHp
    lastMaxHpInt = safeMax
    drawHpBar(hpCanvas, safeHp, safeMax)
    hpTex.needsUpdate = true
  }

  const setWeaponVisual = (weaponType) => {
    if (disposed) return
    if (!weaponType) {
      if (!currentWeaponKey && weaponAnchor.children.length === 0) return
      weaponAnchor.clear()
      currentWeaponKey = ''
      return
    }
    const propKey = stripExt(weaponType.prop || '')
    const nextKey = `${propKey}|${weaponType.id || ''}|${weaponType.color || ''}`
    if (nextKey === currentWeaponKey) return
    weaponAnchor.clear()
    currentWeaponKey = nextKey
    if (!propKey) return

    const preset = WEAPON_VISUAL_PRESETS[propKey] || {
      targetHeight: 0.55,
      pos: [0, -0.2, 0.06],
      rot: [0.15, 0.25, 0],
    }
    const propObj = instantiateProp(assets, propKey, { targetHeight: preset.targetHeight })
    propObj.position.set(preset.pos[0], preset.pos[1], preset.pos[2])
    propObj.rotation.set(preset.rot[0], preset.rot[1], preset.rot[2])
    weaponAnchor.add(propObj)
  }

  const dispose = () => {
    if (disposed) return
    disposed = true
    if (mixer) {
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
    }
    labelMat.map?.dispose()
    labelMat.dispose()
    hpMat.map?.dispose()
    hpMat.dispose()
    shieldGeo.dispose()
    shieldMat.dispose()
    weaponAnchor.clear()
    weaponAnchor.parent?.remove(weaponAnchor)
    currentWeaponKey = ''
    shadowGeo.dispose()
    shadowMat.dispose()
    if (selfRing) {
      selfRing.geometry.dispose()
      selfRing.material.dispose()
    }
    ballGeo.dispose()
    ballMat.dispose()
    dizzyStarGeo.dispose()
    dizzyStarMat.dispose()
  }

  // Start in idle immediately to avoid a bind-pose flash
  playAnim('idle', { loop: true, speed: 1, fade: 0 })

  return {
    root,
    bodyPivot,
    dizzyGroup,
    labelSprite,
    hpBar,
    shieldMesh,
    weaponAnchor,
    mixer,
    playAnim,
    update,
    setLabel,
    setHp,
    setWeaponVisual,
    chargeBall,
    dispose,
  }
}

/**
 * Create a ground-aligned Kenney top-hat snowman with spring-wobble `tiltGroup`.
 */
export function createKenneySnowman(assets, { x = 0, z = 0, scale = 1, rot = 0 } = {}) {
  const root = new T.Group()
  root.position.set(x, 0, z)
  root.rotation.y = rot

  const tiltGroup = new T.Group()
  root.add(tiltGroup)

  const shadow = new T.Mesh(
    new T.CircleGeometry(1.12 * scale, 22),
    new T.MeshBasicMaterial({
      color: '#5e7da2',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.025
  root.add(shadow)

  const snowman = instantiateProp(assets, 'snowman-hat', {
    targetHeight: DEFAULT_SNOWMAN_HEIGHT * scale,
  })
  const measured = measureObject(snowman)
  snowman.position.x -= measured.center.x
  snowman.position.z -= measured.center.z
  tiltGroup.add(snowman)

  return { root, tiltGroup, wobble: 0 }
}

/**
 * Assemble the 3-car Kenney holiday train (locomotive + tender + log wagon) sharing one uniform scale
 * anchored to locomotive height 1.5, oriented forward along +Z, and aligned flush on y = 0.
 */
export function createHolidayTrain(assets) {
  const locoEntry = assets?.props?.['train-locomotive']
  const locoRawHeight = locoEntry?.rawSize?.y > 1e-5 ? locoEntry.rawSize.y : 0.42827
  const trainScale = DEFAULT_TRAIN_LOCO_HEIGHT / locoRawHeight

  const buildCar = (key, name) => {
    const car = new T.Group()
    car.name = name
    const entry = assets?.props?.[key]
    if (!entry?.scene) {
      console.warn(`[snow/assets] Missing train car "${key}"`)
      car.userData = { length: 1, width: 0.7, height: 1, couplingOffset: 0 }
      return car
    }

    const model = entry.scene.clone(true)
    applyModelSettings(model, assets?.textures?.holiday ?? null, {
      sharedMat: assets?.materials?.holiday ?? null,
    })
    model.scale.setScalar(trainScale)
    // Kenney train models face +X natively; rotate -PI/2 around Y so front faces +Z
    model.rotation.y = -Math.PI / 2

    const bounds = measureObject(model)
    model.position.x -= bounds.center.x
    model.position.z -= bounds.center.z
    model.position.y -= bounds.box.min.y
    car.add(model)

    car.userData = {
      length: bounds.size.z,
      width: bounds.size.x,
      height: bounds.size.y,
      couplingOffset: 0,
    }
    return car
  }

  const loco = buildCar('train-locomotive', 'train-loco')
  const tender = buildCar('train-tender', 'train-tender')
  const wagon = buildCar('train-wagon-logs', 'train-wagon')

  const tenderOffset = -(loco.userData.length * 0.5 + DEFAULT_TRAIN_GAP + tender.userData.length * 0.5)
  const wagonOffset = tenderOffset - (tender.userData.length * 0.5 + DEFAULT_TRAIN_GAP + wagon.userData.length * 0.5)

  loco.userData.couplingOffset = 0
  tender.userData.couplingOffset = tenderOffset
  wagon.userData.couplingOffset = wagonOffset

  loco.position.z = 0
  tender.position.z = tenderOffset
  wagon.position.z = wagonOffset

  return { loco, tender, wagon }
}
