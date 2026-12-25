import * as T from 'three'
import { SNOW_TRAIL_SIZE, WORLD_RADIUS } from './constants'

/** Creates a crisp floating label sprite for player name /真人 badge / emote bubble */
export function makeLabelTexture(text, { isSelf = false, isReal = false, emote = '' } = {}) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 96
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, 256, 96)

  if (emote) {
    ctx.fillStyle = 'rgba(255, 252, 245, 0.96)'
    ctx.beginPath()
    ctx.roundRect(42, 4, 172, 42, 21)
    ctx.fill()
    ctx.strokeStyle = 'rgba(232, 178, 86, 0.85)'
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.font = 'bold 21px "PingFang SC", "Noto Serif SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#243042'
    ctx.fillText(emote, 128, 32)
  }

  // Name pill
  ctx.font = '600 20px "PingFang SC", Inter, sans-serif'
  const label = isSelf ? `★ ${text}` : isReal ? `● ${text}` : text
  const tw = Math.min(220, ctx.measureText(label).width + 32)
  const px = 128 - tw / 2
  const py = 54
  ctx.fillStyle = isSelf
    ? 'rgba(214, 69, 80, 0.92)'
    : isReal
    ? 'rgba(25, 135, 108, 0.92)'
    : 'rgba(18, 28, 44, 0.7)'
  ctx.beginPath()
  ctx.roundRect(px, py, tw, 34, 17)
  ctx.fill()
  if (isSelf || isReal) {
    ctx.strokeStyle = 'rgba(255, 232, 168, 0.85)'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.fillText(label, 128, py + 24)
  return c
}

/** Procedural soft radial texture for footprints & trails */
export function makeTrailBrushCanvas() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30)
  g.addColorStop(0, 'rgba(128, 164, 206, 0.34)')
  g.addColorStop(0.55, 'rgba(148, 182, 218, 0.16)')
  g.addColorStop(1, 'rgba(148, 182, 218, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return c
}

export function createSnowTrailController() {
  const canvas = document.createElement('canvas')
  canvas.width = SNOW_TRAIL_SIZE
  canvas.height = SNOW_TRAIL_SIZE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f2f7fd'
  ctx.fillRect(0, 0, SNOW_TRAIL_SIZE, SNOW_TRAIL_SIZE)

  // Subtle sparkling powdery snow grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * SNOW_TRAIL_SIZE
    const y = Math.random() * SNOW_TRAIL_SIZE
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(202,222,244,0.22)'
    ctx.fillRect(x, y, 2, 2)
  }

  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const brush = makeTrailBrushCanvas()
  let lastFade = 0

  return {
    texture,
    stamp(worldX, worldZ, radius = 0.52, strength = 0.55) {
      const span = WORLD_RADIUS * 2.15
      const u = (worldX / span + 0.5) * SNOW_TRAIL_SIZE
      const v = (worldZ / span + 0.5) * SNOW_TRAIL_SIZE
      const px = (radius / span) * SNOW_TRAIL_SIZE * 2.2
      ctx.save()
      ctx.globalAlpha = strength
      ctx.drawImage(brush, u - px / 2, v - px / 2, px, px)
      ctx.restore()
      texture.needsUpdate = true
    },
    tickFade(now) {
      // Fresh snowfall gently covers very old footprints!
      if (now - lastFade < 1200) return
      lastFade = now
      ctx.fillStyle = 'rgba(242, 247, 253, 0.032)'
      ctx.fillRect(0, 0, SNOW_TRAIL_SIZE, SNOW_TRAIL_SIZE)
      texture.needsUpdate = true
    },
  }
}

/** Builds an adorable bundled-up chibi winter character */
export function buildCharacterMesh(palette, name, { isSelf = false, isReal = false } = {}) {
  const root = new T.Group()
  const bodyPivot = new T.Group()
  root.add(bodyPivot)

  const coatMat = new T.MeshStandardMaterial({ color: palette.coat, roughness: 0.72, metalness: 0.04 })
  const trimMat = new T.MeshStandardMaterial({ color: palette.trim, roughness: 0.9 })
  const scarfMat = new T.MeshStandardMaterial({ color: palette.scarf, roughness: 0.78 })
  const hatMat = new T.MeshStandardMaterial({ color: palette.hat, roughness: 0.8 })
  const skinMat = new T.MeshStandardMaterial({ color: palette.skin, roughness: 0.65 })
  const darkMat = new T.MeshStandardMaterial({ color: '#1b2230', roughness: 0.45 })
  const blushMat = new T.MeshBasicMaterial({ color: '#ff8da1', transparent: true, opacity: 0.68 })

  // Ground contact shadow
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.62, 20),
    new T.MeshBasicMaterial({ color: '#5c7ca0', transparent: true, opacity: 0.28, depthWrite: false })
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.025
  root.add(shadow)

  // Puffer coat torso (tapered cozy capsule)
  const torso = new T.Mesh(new T.CylinderGeometry(0.32, 0.46, 0.78, 16), coatMat)
  torso.position.y = 0.64
  torso.castShadow = true
  bodyPivot.add(torso)

  // Fluffy hem trim
  const hem = new T.Mesh(new T.TorusGeometry(0.44, 0.075, 10, 22), trimMat)
  hem.rotation.x = Math.PI / 2
  hem.position.y = 0.29
  bodyPivot.add(hem)

  // Head
  const head = new T.Mesh(new T.SphereGeometry(0.34, 18, 16), skinMat)
  head.position.y = 1.24
  head.castShadow = true
  bodyPivot.add(head)

  // Cute glossy eyes & rosy cheeks
  const eyeGeo = new T.SphereGeometry(0.044, 10, 10)
  const eyeL = new T.Mesh(eyeGeo, darkMat)
  eyeL.position.set(-0.11, 1.26, 0.3)
  const eyeR = new T.Mesh(eyeGeo, darkMat)
  eyeR.position.set(0.11, 1.26, 0.3)
  const cheekGeo = new T.CircleGeometry(0.055, 10)
  const cheekL = new T.Mesh(cheekGeo, blushMat)
  cheekL.position.set(-0.18, 1.18, 0.285)
  cheekL.rotation.y = -0.35
  const cheekR = new T.Mesh(cheekGeo, blushMat)
  cheekR.position.set(0.18, 1.18, 0.285)
  cheekR.rotation.y = 0.35
  bodyPivot.add(eyeL, eyeR, cheekL, cheekR)

  // Knit Beanie + Pom-pom!
  const beanie = new T.Mesh(new T.SphereGeometry(0.355, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat)
  beanie.position.y = 1.29
  const brim = new T.Mesh(new T.TorusGeometry(0.33, 0.08, 10, 22), trimMat)
  brim.rotation.x = Math.PI / 2
  brim.position.y = 1.36
  const pom = new T.Mesh(new T.SphereGeometry(0.11, 12, 10), trimMat)
  pom.position.set(0, 1.66, -0.05)
  bodyPivot.add(beanie, brim, pom)

  // Cozy Scarf + fluttering tail
  const scarfRing = new T.Mesh(new T.TorusGeometry(0.31, 0.08, 10, 22), scarfMat)
  scarfRing.rotation.x = Math.PI / 2
  scarfRing.position.y = 0.99
  const scarfTail = new T.Mesh(new T.BoxGeometry(0.14, 0.4, 0.06), scarfMat)
  scarfTail.position.set(0.18, 0.84, -0.34)
  scarfTail.rotation.x = 0.35
  bodyPivot.add(scarfRing, scarfTail)

  // Arms & Mittens
  const armL = new T.Group()
  armL.position.set(-0.42, 0.86, 0)
  const armLMesh = new T.Mesh(new T.CapsuleGeometry(0.09, 0.28, 6, 10), coatMat)
  armLMesh.position.y = -0.16
  const mittenL = new T.Mesh(new T.SphereGeometry(0.105, 10, 10), scarfMat)
  mittenL.position.y = -0.34
  armL.add(armLMesh, mittenL)
  armL.rotation.z = 0.28

  const armR = new T.Group()
  armR.position.set(0.42, 0.86, 0)
  const armRMesh = new T.Mesh(new T.CapsuleGeometry(0.09, 0.28, 6, 10), coatMat)
  armRMesh.position.y = -0.16
  const mittenR = new T.Mesh(new T.SphereGeometry(0.105, 10, 10), scarfMat)
  mittenR.position.y = -0.34
  armR.add(armRMesh, mittenR)
  armR.rotation.z = -0.28
  bodyPivot.add(armL, armR)

  // Little Boots
  const legL = new T.Mesh(new T.CapsuleGeometry(0.105, 0.18, 6, 10), darkMat)
  legL.position.set(-0.17, 0.16, 0)
  const legR = new T.Mesh(new T.CapsuleGeometry(0.105, 0.18, 6, 10), darkMat)
  legR.position.set(0.17, 0.16, 0)
  bodyPivot.add(legL, legR)

  // Held charging snowball preview inside right hand!
  const chargeBall = new T.Mesh(
    new T.SphereGeometry(0.18, 12, 12),
    new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, emissive: '#cde6ff', emissiveIntensity: 0.22 })
  )
  chargeBall.position.set(0.46, 0.98, 0.36)
  chargeBall.visible = false
  bodyPivot.add(chargeBall)

  // Floating Label Sprite
  const labelCanvas = makeLabelTexture(name, { isSelf, isReal })
  const labelTex = new T.CanvasTexture(labelCanvas)
  labelTex.colorSpace = T.SRGBColorSpace
  const labelSprite = new T.Sprite(
    new T.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false })
  )
  labelSprite.scale.set(2.4, 0.9, 1)
  labelSprite.position.y = 2.38
  root.add(labelSprite)

  // Optional player glowing selection ring beneath feet
  if (isSelf) {
    const ring = new T.Mesh(
      new T.RingGeometry(0.68, 0.8, 32),
      new T.MeshBasicMaterial({ color: '#ffd978', side: T.DoubleSide, transparent: true, opacity: 0.82 })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04
    root.add(ring)
  }

  return {
    root,
    bodyPivot,
    armL,
    armR,
    legL,
    legR,
    scarfTail,
    chargeBall,
    labelSprite,
    setLabel(newName, emote = '') {
      const next = makeLabelTexture(newName, { isSelf, isReal, emote })
      labelSprite.material.map?.dispose()
      const tex = new T.CanvasTexture(next)
      tex.colorSpace = T.SRGBColorSpace
      labelSprite.material.map = tex
      labelSprite.material.needsUpdate = true
    },
  }
}

/** Builds a charming multi-stage snowman (complete with carrot nose, scarf, twig arms & top hat!) */
export function buildSnowmanMesh({ x, z, rBase = 0.88, rMid = 0.62, rHead = 0.44, scarfColor = '#d64550', hatColor = '#1f2937' }) {
  const root = new T.Group()
  root.position.set(x, 0, z)
  const tiltGroup = new T.Group()
  root.add(tiltGroup)

  const snowMat = new T.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.86, metalness: 0.02 })
  const coalMat = new T.MeshStandardMaterial({ color: '#1b2029', roughness: 0.7 })
  const carrotMat = new T.MeshStandardMaterial({ color: '#ee6f24', roughness: 0.65 })
  const scarfMat = new T.MeshStandardMaterial({ color: scarfColor, roughness: 0.75 })
  const woodMat = new T.MeshStandardMaterial({ color: '#5b3b24', roughness: 0.9 })
  const hatMat = new T.MeshStandardMaterial({ color: hatColor, roughness: 0.6 })

  // Shadow
  const sh = new T.Mesh(
    new T.CircleGeometry(rBase * 1.25, 22),
    new T.MeshBasicMaterial({ color: '#5e7da2', transparent: true, opacity: 0.3, depthWrite: false })
  )
  sh.rotation.x = -Math.PI / 2
  sh.position.y = 0.025
  root.add(sh)

  // 3 stacked snowballs
  const baseY = rBase * 0.82
  const baseBall = new T.Mesh(new T.SphereGeometry(rBase, 20, 18), snowMat)
  baseBall.position.y = baseY
  baseBall.castShadow = true
  baseBall.receiveShadow = true
  tiltGroup.add(baseBall)

  const midY = baseY + rBase * 0.82 + rMid * 0.66
  const midBall = new T.Mesh(new T.SphereGeometry(rMid, 18, 16), snowMat)
  midBall.position.y = midY
  midBall.castShadow = true
  tiltGroup.add(midBall)

  // Coal buttons
  for (let i = -1; i <= 1; i++) {
    const btn = new T.Mesh(new T.SphereGeometry(0.065, 8, 8), coalMat)
    btn.position.set(0, midY + i * 0.19, rMid * 0.92)
    tiltGroup.add(btn)
  }

  // Twig arms
  const armGeo = new T.CylinderGeometry(0.032, 0.045, 0.95, 6)
  const armL = new T.Mesh(armGeo, woodMat)
  armL.position.set(-rMid - 0.34, midY + 0.12, 0)
  armL.rotation.z = 1.05
  const armR = new T.Mesh(armGeo, woodMat)
  armR.position.set(rMid + 0.34, midY + 0.12, 0)
  armR.rotation.z = -1.05
  tiltGroup.add(armL, armR)

  // Scarf
  const scarf = new T.Mesh(new T.TorusGeometry(rMid * 0.72, 0.095, 10, 22), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = midY + rMid * 0.82
  const tail = new T.Mesh(new T.BoxGeometry(0.16, 0.45, 0.07), scarfMat)
  tail.position.set(rMid * 0.45, midY + rMid * 0.46, rMid * 0.48)
  tail.rotation.z = -0.2
  tiltGroup.add(scarf, tail)

  const headY = midY + rMid * 0.85 + rHead * 0.72
  const head = new T.Mesh(new T.SphereGeometry(rHead, 18, 16), snowMat)
  head.position.y = headY
  head.castShadow = true
  tiltGroup.add(head)

  // Carrot nose & coal eyes
  const nose = new T.Mesh(new T.ConeGeometry(0.075, 0.42, 10), carrotMat)
  nose.rotation.x = Math.PI / 2
  nose.position.set(0, headY - 0.01, rHead + 0.14)
  const eyeL = new T.Mesh(new T.SphereGeometry(0.052, 8, 8), coalMat)
  eyeL.position.set(-0.14, headY + 0.1, rHead * 0.88)
  const eyeR = new T.Mesh(new T.SphereGeometry(0.052, 8, 8), coalMat)
  eyeR.position.set(0.14, headY + 0.1, rHead * 0.88)
  tiltGroup.add(nose, eyeL, eyeR)

  // Top hat with crimson band
  const brim = new T.Mesh(new T.CylinderGeometry(rHead * 0.92, rHead * 0.92, 0.06, 18), hatMat)
  brim.position.y = headY + rHead * 0.82
  const crown = new T.Mesh(new T.CylinderGeometry(rHead * 0.56, rHead * 0.62, 0.48, 18), hatMat)
  crown.position.y = headY + rHead * 0.82 + 0.24
  const band = new T.Mesh(new T.CylinderGeometry(rHead * 0.605, rHead * 0.615, 0.09, 18), scarfMat)
  band.position.y = headY + rHead * 0.82 + 0.08
  tiltGroup.add(brim, crown, band)

  return { root, tiltGroup, wobble: 0 }
}

/** Cozy glowing Nordic cottage with snow-capped roof, wreath door & warm amber windows */
export function buildCabinMesh({ x, z, rot, roof, wall }) {
  const g = new T.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rot

  const wallMat = new T.MeshStandardMaterial({ color: wall, roughness: 0.85 })
  const roofMat = new T.MeshStandardMaterial({ color: roof, roughness: 0.72 })
  const snowMat = new T.MeshStandardMaterial({ color: '#f4f9ff', roughness: 0.9 })
  const winMat = new T.MeshStandardMaterial({
    color: '#ffe399',
    emissive: '#ffb84d',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  })
  const woodMat = new T.MeshStandardMaterial({ color: '#5c3420', roughness: 0.85 })

  const body = new T.Mesh(new T.BoxGeometry(4.8, 3.1, 4.0), wallMat)
  body.position.y = 1.55
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)

  // Pitched roof + fluffy snow cap
  const roofCone = new T.Mesh(new T.ConeGeometry(4.1, 2.5, 4), roofMat)
  roofCone.rotation.y = Math.PI / 4
  roofCone.scale.set(1.1, 1, 0.94)
  roofCone.position.y = 4.25
  roofCone.castShadow = true
  g.add(roofCone)

  const snowCap = new T.Mesh(new T.ConeGeometry(4.2, 1.05, 4), snowMat)
  snowCap.rotation.y = Math.PI / 4
  snowCap.scale.set(1.11, 1, 0.95)
  snowCap.position.y = 5.05
  g.add(snowCap)

  // Chimney
  const chim = new T.Mesh(new T.BoxGeometry(0.75, 1.7, 0.75), new T.MeshStandardMaterial({ color: '#6b4238', roughness: 0.9 }))
  chim.position.set(1.2, 4.4, -0.8)
  g.add(chim)

  // Door + Wreath
  const door = new T.Mesh(new T.BoxGeometry(1.05, 1.75, 0.14), woodMat)
  door.position.set(0, 0.88, 2.02)
  const wreath = new T.Mesh(
    new T.TorusGeometry(0.28, 0.08, 8, 16),
    new T.MeshStandardMaterial({ color: '#21704f', roughness: 0.8 })
  )
  wreath.position.set(0, 1.25, 2.13)
  g.add(door, wreath)

  // Glowing front & side windows
  const winGeo = new T.BoxGeometry(0.95, 0.95, 0.12)
  const wL = new T.Mesh(winGeo, winMat)
  wL.position.set(-1.45, 1.65, 2.02)
  const wR = new T.Mesh(winGeo, winMat)
  wR.position.set(1.45, 1.65, 2.02)
  const wSide = new T.Mesh(new T.BoxGeometry(0.12, 0.95, 1.2), winMat)
  wSide.position.set(2.42, 1.65, 0)
  g.add(wL, wR, wSide)

  // Warm doorstep pool light
  const pool = new T.PointLight('#ffd07f', 8, 11, 1.7)
  pool.position.set(0, 2.1, 3.2)
  g.add(pool)
  return g
}

/** Lush tiered Christmas tree centerpiece for the village plaza */
export function buildPlazaChristmasTree() {
  const g = new T.Group()
  const trunk = new T.Mesh(
    new T.CylinderGeometry(0.38, 0.55, 1.8, 12),
    new T.MeshStandardMaterial({ color: '#593722', roughness: 0.92 })
  )
  trunk.position.y = 0.9
  g.add(trunk)

  const greenMat = new T.MeshStandardMaterial({ color: '#1b5f46', roughness: 0.82 })
  const snowMat = new T.MeshStandardMaterial({ color: '#f2f8ff', roughness: 0.9 })
  const tiers = [
    { r: 3.1, h: 2.6, y: 2.4 },
    { r: 2.45, h: 2.4, y: 4.1 },
    { r: 1.85, h: 2.2, y: 5.7 },
    { r: 1.25, h: 1.9, y: 7.1 },
    { r: 0.72, h: 1.5, y: 8.3 },
  ]
  tiers.forEach((tr) => {
    const cone = new T.Mesh(new T.ConeGeometry(tr.r, tr.h, 12), greenMat)
    cone.position.y = tr.y
    cone.castShadow = true
    g.add(cone)
    const rim = new T.Mesh(new T.TorusGeometry(tr.r * 0.84, 0.14, 8, 22), snowMat)
    rim.rotation.x = Math.PI / 2
    rim.position.y = tr.y - tr.h * 0.36
    g.add(rim)
  })

  // Twinkling fairy light bulbs & baubles spiraling up!
  const colors = ['#ffe18a', '#ff6472', '#82e4ff', '#ffd068', '#ffffff']
  const bulbGeo = new T.SphereGeometry(0.14, 10, 10)
  for (let i = 0; i < 48; i++) {
    const t = i / 47
    const y = 1.6 + t * 6.9
    const r = 3.05 * (1 - t * 0.84) + 0.08
    const ang = t * Math.PI * 2 * 4.5
    const col = colors[i % colors.length]
    const b = new T.Mesh(
      bulbGeo,
      new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, roughness: 0.2 })
    )
    b.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r)
    g.add(b)
  }

  // Golden star topper
  const star = new T.Mesh(
    new T.OctahedronGeometry(0.58, 0),
    new T.MeshStandardMaterial({ color: '#ffe594', emissive: '#ffcf5c', emissiveIntensity: 2.0, metalness: 0.7, roughness: 0.2 })
  )
  star.position.y = 9.45
  g.add(star)

  // Warm plaza glow pool
  const glow = new T.PointLight('#ffd98a', 26, 22, 1.5)
  glow.position.set(0, 4.2, 0)
  g.add(glow)

  // Ring of colorful wrapped gifts at base
  const giftCols = ['#c83846', '#217558', '#e6b74e', '#4c7cc4', '#d86e92']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const d = 2.05 + (i % 2) * 0.65
    const s = 0.55 + (i % 3) * 0.16
    const box = new T.Mesh(
      new T.BoxGeometry(s, s * 0.82, s),
      new T.MeshStandardMaterial({ color: giftCols[i % giftCols.length], roughness: 0.45 })
    )
    box.position.set(Math.cos(a) * d, s * 0.41, Math.sin(a) * d)
    box.rotation.y = i * 0.7
    box.castShadow = true
    g.add(box)
  }

  return { group: g, star }
}

/** Simple charming snowy pine tree for perimeter forest */
export function buildPineMesh(scale = 1) {
  const g = new T.Group()
  const trunk = new T.Mesh(
    new T.CylinderGeometry(0.18, 0.24, 1.1, 7),
    new T.MeshStandardMaterial({ color: '#5b3c25', roughness: 0.9 })
  )
  trunk.position.y = 0.55
  const mat = new T.MeshStandardMaterial({ color: '#1f5e4b', roughness: 0.85 })
  const snow = new T.MeshStandardMaterial({ color: '#f1f7ff', roughness: 0.9 })
  const c1 = new T.Mesh(new T.ConeGeometry(1.45, 2.2, 8), mat)
  c1.position.y = 1.9
  c1.castShadow = true
  const c2 = new T.Mesh(new T.ConeGeometry(1.05, 1.9, 8), mat)
  c2.position.y = 3.2
  const cap = new T.Mesh(new T.ConeGeometry(0.62, 0.9, 8), snow)
  cap.position.y = 4.1
  g.add(trunk, c1, c2, cap)
  g.scale.setScalar(scale)
  return g
}

/** Warm wooden winter lamp post */
export function buildLampMesh(x, z) {
  const g = new T.Group()
  g.position.set(x, 0, z)
  const pole = new T.Mesh(
    new T.CylinderGeometry(0.08, 0.11, 3.6, 8),
    new T.MeshStandardMaterial({ color: '#2b3342', metalness: 0.4, roughness: 0.6 })
  )
  pole.position.y = 1.8
  const lantern = new T.Mesh(
    new T.SphereGeometry(0.28, 12, 10),
    new T.MeshStandardMaterial({ color: '#fff3cc', emissive: '#ffca6b', emissiveIntensity: 1.9 })
  )
  lantern.position.y = 3.65
  const cap = new T.Mesh(
    new T.ConeGeometry(0.36, 0.25, 8),
    new T.MeshStandardMaterial({ color: '#2b3342', roughness: 0.6 })
  )
  cap.position.y = 3.92
  g.add(pole, lantern, cap)
  return g
}
