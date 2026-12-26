import React, { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import {
  AI_COUNT, AI_NAMES, BUNKER_SPOTS, CABIN_SPOTS, CHAR_OPTIONS, DEFAULT_ROOM,
  EMOTES, ICE_POND, LAMP_SPOTS, MAX_SNOWMEN, POWERUP_TYPES, RANDOM_PLAYER_NAMES,
  SEED_SNOWMEN, SNOW_MOUND_SPOTS, TRAIN_RADIUS, WORLD_RADIUS,
  isOnPond, makeRoomFromUrl, resolveObstacles,
} from './constants'
import { snowAudio } from './audio'
import { createSnowNet } from './net'
import {
  buildCabinMesh, buildRailroadRing, buildSnowmanPreview,
  buildSparklingIcePond, createSnowTrailController,
} from './meshes'
import {
  createHolidayTrain, createKenneyCharacter, createKenneySnowman,
  createSoftSnowTexture, createWarmGlowTexture, instantiateProp, loadSnowAssets,
} from './assets'
import { SnowHud } from './SnowHud'
import './snow.css'

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const FESTIVE_DEFAULT_CHARS = [0, 1, 2, 3, 5] // 小红帽, 松针铃, 莓果糖, 极光星, 姜饼仔 (skip police boy-a)

const FESTIVE_PROPS = [
  { k: 'sled', x: 0.0, z: -9.3, r: 0.08, h: 0.98, colR: 0.85 },
  { k: 'reindeer', x: -2.7, z: -9.5, r: 0.45, h: 1.88, colR: 0.72 },
  { k: 'reindeer', x: 2.8, z: -9.4, r: -0.45, h: 1.82, colR: 0.72 },
  { k: 'nutcracker', x: -3.2, z: 10.2, r: 0.15, h: 2.05, colR: 0.58 },
  { k: 'nutcracker', x: 3.2, z: 10.2, r: -0.15, h: 2.05, colR: 0.58 },
  { k: 'gingerbread-man', x: -7.5, z: 10.4, r: 0.34, h: 1.15, colR: 0.5 },
  { k: 'gingerbread-man', x: 8.6, z: 9.8, r: -0.34, h: 1.15, colR: 0.5 },
  { k: 'candy-cane-red', x: -4.1, z: 2.2, r: 0.18, h: 1.9, colR: 0.38 },
  { k: 'candy-cane-green', x: 4.1, z: 2.2, r: -0.18, h: 1.9, colR: 0.38 },
  { k: 'candy-cane-red', x: -4.2, z: -3.0, r: 0.25, h: 1.85, colR: 0.38 },
  { k: 'candy-cane-green', x: 4.2, z: -3.0, r: -0.25, h: 1.85, colR: 0.38 },
  { k: 'bench', x: -12.6, z: -6.4, r: 1.05, h: 1.08, colR: 0.75 },
  { k: 'bench', x: 11.4, z: 8.2, r: -2.18, h: 1.08, colR: 0.75 },
  { k: 'bench', x: 14.0, z: -10.5, r: 0.0, h: 1.08, colR: 0.75 },
]

function makeId(prefix = 'p') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

function resolveWithProps(x, z, radius = 0.55) {
  let { x: nx, z: nz } = resolveObstacles(x, z, radius)
  for (const p of FESTIVE_PROPS) {
    const dx = nx - p.x
    const dz = nz - p.z
    const d = Math.hypot(dx, dz)
    const minDist = p.colR + radius
    if (d < minDist) {
      if (d > 0.0001) {
        const push = (minDist - d) * 0.85
        nx += (dx / d) * push
        nz += (dz / d) * push
      } else {
        nz += minDist
      }
    }
  }
  return { x: nx, z: nz }
}

function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI
  if (diff < -Math.PI) diff += Math.PI * 2
  return current + diff * alpha
}

export function SnowArena() {
  const mountRef = useRef(null)
  const localIdRef = useRef(makeId('me'))
  const bgmRef = useRef(null)

  const [profile, setProfile] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('snow-profile-v3') || 'null')
      if (saved?.name && Number.isInteger(saved.charIdx)) return saved
    } catch {}
    return {
      name: pick(RANDOM_PLAYER_NAMES),
      charIdx: pick(FESTIVE_DEFAULT_CHARS),
    }
  })

  const [roomName, setRoomName] = useState(makeRoomFromUrl)
  const [dayMode, setDayMode] = useState('night')
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [leaderboard, setLeaderboard] = useState([])
  const [myRank, setMyRank] = useState(1)
  const [snowmanCount, setSnowmanCount] = useState(SEED_SNOWMEN.length)
  const [onlineInfo, setOnlineInfo] = useState({ count: 1, rtcCount: 0, mode: 'local-ready', roomName })
  const [muted, setMuted] = useState(false)
  const [musicPlaying, setMusicPlaying] = useState(false)
  const [buildStep, setBuildStep] = useState(0)
  const [chargePct, setChargePct] = useState(0)
  const [activePowerup, setActivePowerup] = useState(null)
  const [feverTime, setFeverTime] = useState(false)
  const [floatingPopups, setFloatingPopups] = useState([])
  const [toast, setToast] = useState('')
  const [loadingPct, setLoadingPct] = useState(8)

  const apiRef = useRef(null)
  const hitFlashRef = useRef(null)
  const joyRef = useRef({ active: false, dx: 0, dy: 0, originX: 0, originY: 0 })
  const knobRef = useRef(null)
  const toastTimer = useRef(null)
  const profileRef = useRef(profile)
  const dayModeRef = useRef(dayMode)
  profileRef.current = profile
  dayModeRef.current = dayMode

  const showToast = (msg, dur = 2400) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), dur)
  }

  const handleToggleDayMode = () => {
    setDayMode((prev) => {
      const next = prev === 'night' ? 'day' : 'night'
      showToast(next === 'night' ? '🌙 已切换至暖夜极光雪场' : '☀️ 已切换至晴朗雪晨')
      return next
    })
  }

  useEffect(() => {
    try { localStorage.setItem('snow-profile-v3', JSON.stringify(profile)) } catch {}
    apiRef.current?.updateProfile(profile)
  }, [profile])

  useEffect(() => {
    snowAudio.setMuted(muted)
  }, [muted])

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

  const handleToggleMusic = () => {
    const audio = bgmRef.current
    if (!audio) return
    if (audio.paused) {
      audio.volume = 0.28
      audio.play().then(() => setMusicPlaying(true)).catch(() => setMusicPlaying(false))
    } else {
      audio.pause()
      setMusicPlaying(false)
    }
  }

  const handleUpdateProfile = (patch) => {
    setProfile((prev) => ({ ...prev, ...patch }))
  }

  const handleSwitchRoom = (rawRoom) => {
    const clean = String(rawRoom || '').trim().replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 28) || DEFAULT_ROOM
    window.location.hash = `room=${clean}`
    setRoomName(clean)
    showToast(`已进入联机雪场：${clean}`)
  }

  // Main Three.js + Kenney CC0 GLB + Physics + Power-ups + Fever + Multiplayer Engine
  useEffect(() => {
    const container = mountRef.current
    if (!container) return
    let disposed = false

    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new T.Scene()
    scene.background = new T.Color('#132242')
    scene.fog = new T.FogExp2('#1d2e50', 0.0082)

    const isMobileInit = container.clientWidth < 760
    const camera = new T.PerspectiveCamera(50, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 210)
    const startX = 0
    const startZ = 12.8
    const initDist = isMobileInit ? 21.5 : 19.6
    const initH = isMobileInit ? 12.4 : 10.6
    // Elevated hero frame showing full Christmas tree star topper + train + village + player
    camera.position.set(startX, initH, startZ + initDist)
    camera.lookAt(startX, 2.5, startZ - 3.0)

    const softSnowTex = createSoftSnowTexture(64)
    const warmGlowTex = createWarmGlowTexture(128)

    // --- Rich Dual-Theme Sky Dome (Velvety Aurora Twilight ↔ Sunny Alpine Morning) ---
    const skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDay: { value: dayModeRef.current === 'day' ? 1 : 0 },
        uFever: { value: 0 },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDay;
        uniform float uFever;
        varying vec3 vPos;
        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y, 0.0, 1.0);
          // Cozy twilight aurora night: rose-violet horizon -> royal sapphire -> deep velvet zenith
          vec3 nHori = vec3(0.42, 0.34, 0.50);
          vec3 nMid  = vec3(0.11, 0.21, 0.42);
          vec3 nTop  = vec3(0.04, 0.08, 0.20);
          vec3 nightCol = mix(nHori, nMid, smoothstep(0.0, 0.24, h));
          nightCol = mix(nightCol, nTop, smoothstep(0.20, 0.85, h));

          // Undulating emerald-mint + champagne gold aurora curtains
          float w1 = sin(dir.x * 5.2 + dir.z * 3.1 + uTime * 0.34) * 0.06;
          float w2 = cos(dir.x * 3.7 - dir.z * 4.4 + uTime * 0.22) * 0.04;
          float band1 = exp(-abs(h - (0.34 + w1)) * 13.0);
          float band2 = exp(-abs(h - (0.46 + w2)) * 18.0);
          float shim = 0.55 + 0.45 * sin(dir.x * 11.0 + uTime * 0.65);
          vec3 auroraA = vec3(0.18, 0.96, 0.72) * band1 * shim * 0.42;
          vec3 auroraB = vec3(0.96, 0.78, 0.38) * band2 * (0.5 + 0.5 * cos(dir.z * 8.0 + uTime * 0.45)) * 0.22;
          nightCol += auroraA + auroraB;

          // Bright sunny winter morning
          vec3 dHori = vec3(0.88, 0.94, 1.0);
          vec3 dMid  = vec3(0.52, 0.75, 0.96);
          vec3 dTop  = vec3(0.26, 0.53, 0.86);
          vec3 dayCol = mix(dHori, dMid, smoothstep(0.0, 0.30, h));
          dayCol = mix(dayCol, dTop, smoothstep(0.26, 0.92, h));

          vec3 col = mix(nightCol, dayCol, uDay);
          // Golden shimmer wash during Fever mode
          float feverBand = exp(-abs(h - 0.16) * 6.5);
          col += vec3(1.0, 0.78, 0.28) * feverBand * uFever * 0.28;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    const skyGeo = new T.SphereGeometry(132, 32, 20)
    scene.add(new T.Mesh(skyGeo, skyMat))

    // Twinkling night starfield
    const starCount = 420
    const starPos = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      const theta = rand(0, Math.PI * 2)
      const phi = rand(0.1, Math.PI * 0.44)
      const r = rand(95, 120)
      starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r
      starPos[i * 3 + 1] = Math.sin(phi) * r
      starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r
    }
    const starGeo = new T.BufferGeometry()
    starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3))
    const starMat = new T.PointsMaterial({
      map: softSnowTex,
      color: '#fff9e6',
      size: 1.4,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    const stars = new T.Points(starGeo, starMat)
    scene.add(stars)

    // Luminous Full Moon + Soft Halo
    const moon = new T.Mesh(
      new T.CircleGeometry(4.6, 32),
      new T.MeshBasicMaterial({ color: '#fff7de', fog: false })
    )
    moon.position.set(-28, 34, -84)
    moon.lookAt(0, 0, 0)
    scene.add(moon)

    const moonHaloMat = new T.SpriteMaterial({
      map: warmGlowTex,
      color: '#ffe8b8',
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: T.AdditiveBlending,
      fog: false,
    })
    const moonHalo = new T.Sprite(moonHaloMat)
    moonHalo.position.copy(moon.position)
    moonHalo.scale.set(22, 22, 1)
    scene.add(moonHalo)

    // --- Balanced Moonlit-Night ↔ Crisp-Day Lighting ---
    const hemiLight = new T.HemisphereLight('#a8ccff', '#3a4e76', 0.96)
    scene.add(hemiLight)
    const sun = new T.DirectionalLight('#d8eaff', 1.02)
    sun.position.set(22, 34, 18)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 4
    sun.shadow.camera.far = 104
    const sd = 36
    sun.shadow.camera.left = -sd
    sun.shadow.camera.right = sd
    sun.shadow.camera.top = sd
    sun.shadow.camera.bottom = -sd
    scene.add(sun)

    const warmFill = new T.DirectionalLight('#ffd29e', 0.34)
    warmFill.position.set(-18, 12, 26)
    scene.add(warmFill)

    // --- Fluffy Snow Ground with Persistent Village Footpaths & Footprints ---
    const trail = createSnowTrailController()
    const groundSpan = WORLD_RADIUS * 2.15
    const ground = new T.Mesh(
      new T.PlaneGeometry(groundSpan, groundSpan),
      new T.MeshStandardMaterial({
        map: trail.texture,
        roughness: 0.9,
        metalness: 0.02,
        color: '#ffffff',
      })
    )
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    // Sparkling Frosted Ice Pond at (13.8, -3.5) with glacial cracks & snowbank edging!
    const pondGroup = buildSparklingIcePond(ICE_POND.rx, ICE_POND.rz)
    pondGroup.position.set(ICE_POND.x, 0, ICE_POND.z)
    scene.add(pondGroup)

    // Detailed Railway Ring at TRAIN_RADIUS = 7.4 (ballast + sleepers + twin metallic rails)
    scene.add(buildRailroadRing(TRAIN_RADIUS))

    // Aim Reticle Ring & Bold Dotted Parabolic Ballistic Arc!
    const aimRingMat = new T.MeshBasicMaterial({
      color: '#ffd859', side: T.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false,
    })
    const aimRing = new T.Mesh(new T.RingGeometry(0.5, 0.76, 32), aimRingMat)
    aimRing.rotation.x = -Math.PI / 2
    aimRing.position.y = 0.08
    aimRing.renderOrder = 21
    aimRing.visible = false
    scene.add(aimRing)

    const ARC_DOT_COUNT = 12
    const arcDotGeo = new T.SphereGeometry(0.18, 10, 10)
    const arcDotMat = new T.MeshBasicMaterial({
      color: '#ffd859', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false,
    })
    const arcDots = Array.from({ length: ARC_DOT_COUNT }, () => {
      const m = new T.Mesh(arcDotGeo, arcDotMat)
      m.renderOrder = 22
      m.visible = false
      scene.add(m)
      return m
    })

    // Far gentle snowy peaks horizon
    const peakMat = new T.MeshStandardMaterial({ color: '#d4e5f7', roughness: 0.96 })
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const r = 74 + (i % 3) * 6
      const h = 17 + (i % 4) * 7
      const peak = new T.Mesh(new T.ConeGeometry(16 + (i % 3) * 4, h, 6), peakMat)
      peak.position.set(Math.cos(a) * r, h * 0.44 - 2, Math.sin(a) * r)
      peak.rotation.y = a
      scene.add(peak)
    }

    // Upgraded Storybook Nordic Cabins with warm window pools & chimney smoke anchors!
    const chimneyPositions = []
    CABIN_SPOTS.forEach((spot) => {
      scene.add(buildCabinMesh(spot))
      const sinR = Math.sin(spot.rot)
      const cosR = Math.cos(spot.rot)
      // Chimney local offset in buildCabinMesh is (1.42, 5.4, -0.78)
      chimneyPositions.push({
        x: spot.x + 1.42 * cosR - 0.78 * sinR,
        y: 5.5,
        z: spot.z - 1.42 * sinR - 0.78 * cosR,
      })
    })

    // Soft Feathered Round Falling Snow Particles (NO hard white squares!)
    const snowCount = 860
    const snowPos = new Float32Array(snowCount * 3)
    const snowSpeed = new Float32Array(snowCount)
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = rand(-48, 48)
      snowPos[i * 3 + 1] = rand(0, 30)
      snowPos[i * 3 + 2] = rand(-48, 48)
      snowSpeed[i] = rand(1.4, 3.0)
    }
    const snowGeo = new T.BufferGeometry()
    snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3))
    const snowMat = new T.PointsMaterial({
      map: softSnowTex,
      color: '#ffffff',
      size: 0.56,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      alphaTest: 0.01,
    })
    const snowPoints = new T.Points(snowGeo, snowMat)
    scene.add(snowPoints)

    // Lighting helpers updated dynamically by day/night toggle & twinkling bulbs
    const lanternHalos = []
    const lanternLights = []
    const fairyBulbs = []
    let treeGlowLight = null
    let treeStarHalo = null
    let trainLampLight = null
    let trainLampSprite = null

    // Shared projectile & particle pools
    const projectiles = []
    const bursts = []
    const ballGeo = new T.SphereGeometry(1, 12, 10)
    const ballMat = new T.MeshStandardMaterial({
      color: '#ffffff', roughness: 0.8, emissive: '#dff2ff', emissiveIntensity: 0.25,
    })
    const megaBallMat = new T.MeshStandardMaterial({
      color: '#fff6e0', roughness: 0.65, emissive: '#ffae47', emissiveIntensity: 0.5,
    })
    const rapidBallMat = new T.MeshStandardMaterial({
      color: '#ffe8ee', roughness: 0.72, emissive: '#ff5f84', emissiveIntensity: 0.45,
    })
    const tripleBallMat = new T.MeshStandardMaterial({
      color: '#e6f9ff', roughness: 0.72, emissive: '#6ad2ff', emissiveIntensity: 0.45,
    })
    const puffGeo = new T.SphereGeometry(0.12, 6, 6)
    const puffMats = {
      snow: new T.MeshBasicMaterial({ color: '#f8fcff' }),
      gold: new T.MeshBasicMaterial({ color: '#ffd966' }),
      ice: new T.MeshBasicMaterial({ color: '#8ee6ff' }),
      pink: new T.MeshBasicMaterial({ color: '#ff8da8' }),
      smoke: new T.MeshBasicMaterial({ color: '#eef4ff', transparent: true, opacity: 0.58 }),
      mint: new T.MeshBasicMaterial({ color: '#7fffc4' }),
    }

    const spawnBurst = (x, y, z, count = 12, power = 4.6, tone = 'snow', scaleMul = 1) => {
      if (bursts.length > 260) return
      const mat = puffMats[tone] || puffMats.snow
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(puffGeo, mat)
        m.position.set(x, y, z)
        const a = rand(0, Math.PI * 2)
        const spd = rand(0.9, power)
        m.userData = {
          vx: Math.cos(a) * spd,
          vy: tone === 'smoke' ? rand(1.1, 2.0) : rand(2.0, power * 1.1),
          vz: Math.sin(a) * spd,
          life: tone === 'smoke' ? rand(1.1, 1.8) : rand(0.32, 0.72),
          maxLife: tone === 'smoke' ? 1.8 : 0.72,
          gravity: tone === 'smoke' ? -0.6 : 12,
          scaleMul: tone === 'smoke' ? scaleMul * 2.1 : scaleMul,
        }
        scene.add(m)
        bursts.push(m)
      }
    }

    const spawnFirework = (x, y, z) => {
      const palette = ['gold', 'ice', 'pink', 'mint']
      const tone = pick(palette)
      for (let i = 0; i < 24; i++) {
        const m = new T.Mesh(puffGeo, puffMats[tone])
        m.position.set(x, y, z)
        const theta = rand(0, Math.PI * 2)
        const phi = rand(-0.6, 0.9)
        const spd = rand(3.5, 7.8)
        m.userData = {
          vx: Math.cos(theta) * Math.cos(phi) * spd,
          vy: Math.sin(phi) * spd + 1.2,
          vz: Math.sin(theta) * Math.cos(phi) * spd,
          life: rand(0.65, 1.15),
          maxLife: 1.15,
          gravity: 5.2,
          scaleMul: 1.4,
        }
        scene.add(m)
        bursts.push(m)
      }
    }

    const spawnProjectile = ({ ownerId, isLocal, x, y, z, vx, vy, vz, radius = 0.22, mega = false, style = 'normal' }) => {
      const mat = mega ? megaBallMat : style === 'rapid' ? rapidBallMat : style === 'triple' ? tripleBallMat : ballMat
      const mesh = new T.Mesh(ballGeo, mat)
      mesh.scale.setScalar(radius)
      mesh.position.set(x, y, z)
      mesh.castShadow = true
      scene.add(mesh)
      projectiles.push({
        ownerId, isLocal, x, y, z, vx, vy, vz, radius, mega, style, mesh, life: 2.9, trailTick: 0,
      })
    }

    // Impact Shockwave Rings & Directional Snow Spray Cones
    const shockwaves = []
    const shockGeo = new T.RingGeometry(0.32, 0.56, 24)
    const spawnShockwave = (x, y, z, color = '#e6f7ff', maxScale = 2.6, flat = false) => {
      const mat = new T.MeshBasicMaterial({
        color, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false,
      })
      const ring = new T.Mesh(shockGeo, mat)
      ring.position.set(x, y, z)
      if (flat) ring.rotation.x = -Math.PI / 2
      else ring.lookAt(camera.position)
      scene.add(ring)
      shockwaves.push({ mesh: ring, mat, age: 0, dur: 0.34, maxScale, flat })
    }

    const spawnImpactCone = (x, y, z, dirX, dirZ, count = 16, power = 7.2, tone = 'snow') => {
      if (bursts.length > 300) return
      const mat = puffMats[tone] || puffMats.snow
      const baseAng = Math.atan2(dirZ, dirX)
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(puffGeo, mat)
        m.position.set(x, y, z)
        const spread = baseAng + rand(-0.68, 0.68)
        const spd = rand(power * 0.45, power)
        m.userData = {
          vx: Math.cos(spread) * spd,
          vy: rand(1.6, power * 0.72),
          vz: Math.sin(spread) * spd,
          life: rand(0.36, 0.78),
          maxLife: 0.78,
          gravity: 13.5,
          scaleMul: rand(0.85, 1.35),
        }
        scene.add(m)
        bursts.push(m)
      }
    }

    const initPhysics = (ent) => {
      ent.vx = ent.vx ?? 0
      ent.vy = ent.vy ?? 0
      ent.vz = ent.vz ?? 0
      ent.knockState = 'none' // 'none' | 'airborne' | 'sliding' | 'dizzy' | 'getup'
      ent.knockTimer = 0
      ent.stumbleTimer = 0
      ent.squash = 1.0
      ent.squashVel = 0
      ent.tiltX = 0
      ent.tiltZ = 0
      ent.skidTick = 0
      ent.wasAirborne = false
      ent.dizzyAngle = 0
      ent.trainCooldown = 0
      ent.dominoOwner = null
      ent.dominoHitSet = null
      return ent
    }

    const triggerHitFlash = (color = 'rgba(180,232,255,0.42)') => {
      const el = hitFlashRef.current
      if (!el) return
      el.style.background = `radial-gradient(circle, transparent 42%, ${color} 100%)`
      el.style.opacity = '1'
      hitFlashAlpha = 1.0
    }

    let hitstopTimer = 0
    let hitFlashAlpha = 0
    let fovPunch = 0

    // 3D-Projected Floating Popups (throttled state sync)
    const popupsRaw = []
    const projVec = new T.Vector3()
    let lastPopupSync = 0
    const spawnPopup = (wx, wy, wz, text, color = '#ffe57f') => {
      popupsRaw.push({
        id: makeId('pop'),
        wx, wy, wz,
        text, color,
        age: 0,
        dur: 1.15,
      })
      if (popupsRaw.length > 10) popupsRaw.shift()
    }

    // Sky Mystery Gift Power-Up Drops!
    const powerups = []
    const chuteGeo = new T.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)
    const beaconGeo = new T.RingGeometry(0.75, 1.12, 24)
    const ropeGeo = new T.BufferGeometry().setFromPoints([
      new T.Vector3(-0.7, 1.9, 0), new T.Vector3(0, 0.55, 0),
      new T.Vector3(0.7, 1.9, 0), new T.Vector3(0, 0.55, 0),
    ])
    const ropeMat = new T.LineBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.72 })

    let assets = null
    let train = null
    let localPlayer = null
    let aiKids = []
    const remotePlayers = new Map()
    const snowmen = new Map()
    const floatingSnowflakes = []
    let localScore = 0
    let localCombo = 0
    let lastHitAt = 0
    let shakeIntensity = 0
    let zoomFactor = 1.0
    let powerupState = null // { type, expiresAt }
    let lastPowerupHudSync = 0
    let feverEndAt = 0
    let nextFeverAt = 34 // First golden fever starts at 34s, then repeats every 50s!
    let nextDropAt = 4.5 // First mystery gift lands fast so players experience it right away!
    let lastFireworkAt = 0
    let lastBuildActionAt = 0

    // Rolling Snowball Builder State (with hat/scarf silhouette preview at step 3!)
    const buildState = {
      step: 0,
      radius: 0.42,
      base: null,
      mid: null,
      placedMeshes: [],
      previewGhost: null,
    }
    const rollingMat = new T.MeshStandardMaterial({ color: '#fbfdff', roughness: 0.88, emissive: '#d8eafe', emissiveIntensity: 0.08 })
    const rollingBall = new T.Mesh(new T.IcosahedronGeometry(1, 2), rollingMat)
    rollingBall.castShadow = true
    rollingBall.visible = false
    scene.add(rollingBall)

    const spawnPowerupDrop = () => {
      if (!assets || powerups.length >= 3) return
      const type = pick(POWERUP_TYPES)
      // Drop in open ring r=8.8..16.5 avoiding obstacles & pond
      let dx = 0
      let dz = 11
      for (let attempt = 0; attempt < 18; attempt++) {
        const a = rand(0, Math.PI * 2)
        const d = rand(9.0, 16.5)
        const cx = Math.cos(a) * d
        const cz = Math.sin(a) * d
        if (isOnPond(cx, cz)) continue
        const res = resolveWithProps(cx, cz, 0.85)
        if (Math.hypot(res.x - cx, res.z - cz) < 0.15) {
          dx = cx
          dz = cz
          break
        }
      }

      const giftKeys = ['present-a-cube', 'present-b-cube', 'present-b-round']
      const box = new T.Group()
      const gift = instantiateProp(assets, pick(giftKeys), { targetHeight: 0.88 })
      box.add(gift)
      const haloMat = new T.SpriteMaterial({
        map: warmGlowTex,
        color: type.color,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
      const halo = new T.Sprite(haloMat)
      halo.scale.set(2.8, 2.8, 1)
      halo.position.y = 0.55
      box.add(halo)

      const chuteMat = new T.MeshStandardMaterial({
        color: type.color, roughness: 0.55, side: T.DoubleSide, transparent: true, opacity: 0.9,
      })
      const chute = new T.Mesh(chuteGeo, chuteMat)
      chute.position.y = 1.9
      const ropes = new T.LineSegments(ropeGeo, ropeMat)
      box.add(chute, ropes)

      const beaconMat = new T.MeshBasicMaterial({
        color: type.color, side: T.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false,
      })
      const beacon = new T.Mesh(beaconGeo, beaconMat)
      beacon.rotation.x = -Math.PI / 2
      beacon.position.set(dx, 0.05, dz)
      scene.add(beacon)

      box.position.set(dx, 13.5, dz)
      scene.add(box)
      powerups.push({
        id: makeId('pu'),
        type, x: dx, y: 13.5, z: dz, landed: false,
        box, chute, ropes, beacon, beaconMat, haloMat, life: 24,
      })
      showToast(`🎁 神秘礼盒空降啦！快去拾取「${type.emoji} ${type.label}」`)
    }

    const addSnowman = (data) => {
      if (!assets || snowmen.has(data.id)) return
      if (snowmen.size >= MAX_SNOWMEN) {
        const firstKey = snowmen.keys().next().value
        const old = snowmen.get(firstKey)
        if (old) scene.remove(old.obj.root)
        snowmen.delete(firstKey)
      }
      const obj = createKenneySnowman(assets, {
        x: data.x,
        z: data.z,
        scale: data.scale ?? 1,
        rot: data.rot ?? rand(-0.6, 0.6),
      })
      obj.wobbleVel = 0
      obj.wobbleAngle = 0
      obj.hitDirX = 1
      obj.hitDirZ = 0
      scene.add(obj.root)
      snowmen.set(data.id, { data, obj })
      setSnowmanCount(snowmen.size)
    }

    const applyKnockback = (tgt, dirX, dirZ, strength, liftY, {
      isMega = false, isDomino = false, isTrain = false, ownerId = null, isLocalShooter = false, sync = false,
    } = {}) => {
      if (!tgt) return
      const dLen = Math.hypot(dirX, dirZ) || 1
      const ux = dirX / dLen
      const uz = dirZ / dLen

      // Escalate quick 2nd hit within 2.4s into a FULL launch knockdown!
      const fullKnockdown = isMega || isDomino || isTrain || tgt.stumbleTimer > 0 || tgt.knockState !== 'none'
      tgt.stumbleTimer = 2.4
      tgt.vx = ux * strength
      tgt.vz = uz * strength
      tgt.vy = Math.max(tgt.vy || 0, liftY)
      tgt.y = Math.max(tgt.y, 0.04)
      // Turn to face incoming impact so 'die' / backward pitch flips away dramatically!
      tgt.rot = Math.atan2(-ux, -uz)
      tgt.squash = fullKnockdown ? 0.68 : 0.78
      tgt.squashVel = 0
      tgt.wasAirborne = true
      tgt.dominoOwner = isLocalShooter ? localIdRef.current : ownerId
      tgt.dominoHitSet = new Set([tgt.id])

      if (fullKnockdown) {
        tgt.knockState = 'airborne'
        tgt.knockTimer = isMega || isTrain ? 1.5 : 1.05
        tgt.tiltX = -0.35
        tgt.char.playAnim('fall', { loop: true, speed: 1.5, fade: 0.06 })
        if (tgt.char.dizzyGroup) tgt.char.dizzyGroup.visible = true
      } else {
        tgt.knockState = 'sliding'
        tgt.knockTimer = 0.48
        tgt.tiltX = -0.45
        tgt.char.playAnim('emote-no', { loop: false, speed: 1.8, fade: 0.06 })
      }

      spawnImpactCone(tgt.x + ux * 0.25, tgt.y + 1.05, tgt.z + uz * 0.25, ux, uz, fullKnockdown ? 22 : 12, fullKnockdown ? 8.2 : 5.4, isMega ? 'gold' : 'snow')
      spawnShockwave(tgt.x, tgt.y + 1.05, tgt.z, isMega ? '#ffcf6b' : '#dcf4ff', fullKnockdown ? 3.0 : 1.9, false)

      if (isTrain) {
        snowAudio.playTrainBump()
      } else if (fullKnockdown) {
        snowAudio.playKnockdown(isMega)
      } else {
        snowAudio.playHit(false, 1)
      }

      // Hitstop + camera punch for juicy tactile feel!
      if (isLocalShooter || (localPlayer && tgt.id === localPlayer.id)) {
        hitstopTimer = Math.max(hitstopTimer, fullKnockdown ? 0.052 : 0.028)
        shakeIntensity = Math.min(0.95, shakeIntensity + (isMega || isTrain ? 0.62 : fullKnockdown ? 0.42 : 0.22))
        fovPunch = Math.max(fovPunch, isMega || isTrain ? 2.8 : fullKnockdown ? 1.8 : 0.7)
        if (localPlayer && tgt.id === localPlayer.id) {
          triggerHitFlash(isTrain ? 'rgba(255,190,95,0.48)' : isMega ? 'rgba(255,125,115,0.45)' : 'rgba(180,232,255,0.4)')
        }
      }

      if (sync) {
        net.sendEvent({
          type: 'knock',
          targetId: tgt.id,
          dirX: ux,
          dirZ: uz,
          strength,
          liftY,
          isMega,
          isDomino,
          isTrain,
        })
      }
    }

    const rebuildLeaderboard = () => {
      const list = []
      if (localPlayer) {
        list.push({ id: localPlayer.id, name: profileRef.current.name, score: localScore, isSelf: true, isReal: true })
      }
      for (const rp of remotePlayers.values()) {
        list.push({ id: rp.id, name: rp.name, score: rp.score || 0, isSelf: false, isReal: true })
      }
      for (const ai of aiKids) {
        list.push({ id: ai.id, name: ai.name, score: ai.score || 0, isSelf: false, isReal: false })
      }
      list.sort((a, b) => b.score - a.score)
      const rankIdx = list.findIndex((e) => e.isSelf)
      setMyRank(rankIdx >= 0 ? rankIdx + 1 : 1)
      setLeaderboard(list)
    }

    // --- Serverless Dual-Transport Multiplayer ---
    const net = createSnowNet({
      roomName,
      localId: localIdRef.current,
      onStatus: (info) => setOnlineInfo(info),
      onPeerLeave: (id) => {
        const rp = remotePlayers.get(id)
        if (rp) {
          scene.remove(rp.char.root)
          rp.char.dispose()
          remotePlayers.delete(id)
          rebuildLeaderboard()
        }
      },
      onPeerState: (id, st) => {
        if (!assets) return
        let rp = remotePlayers.get(id)
        if (!rp) {
          rp = initPhysics({
            id,
            x: st.x ?? 0, z: st.z ?? 11, y: st.y ?? 0, rot: st.rot ?? 0,
            tx: st.x ?? 0, tz: st.z ?? 11, ty: st.y ?? 0, trot: st.rot ?? 0,
            name: st.name || '雪友',
            charIdx: st.charIdx ?? 0,
            score: st.score ?? 0,
            hitTimer: 0, spinTimer: 0, stepDist: 0, emoteTimer: 0,
            char: createKenneyCharacter(assets, st.charIdx ?? 0, st.name || '雪友', { isSelf: false, isReal: true }),
          })
          rp.char.root.position.set(rp.x, rp.y, rp.z)
          scene.add(rp.char.root)
          remotePlayers.set(id, rp)
          showToast(`❄️ ${rp.name} 加入了雪场！`)
          rebuildLeaderboard()
          // Sync player-built snowmen to late-joining peer
          const built = []
          for (const { data } of snowmen.values()) {
            if (!String(data.id).startsWith('seed-sm-')) built.push(data)
          }
          if (built.length > 0) net.sendEvent({ type: 'sync-snowmen', list: built })
        }
        rp.tx = st.x ?? rp.tx
        rp.tz = st.z ?? rp.tz
        rp.ty = st.y ?? 0
        rp.trot = st.rot ?? rp.trot
        rp.score = st.score ?? rp.score
        if (st.name && st.name !== rp.name) {
          rp.name = st.name
          rp.char.setLabel(rp.name)
        }
      },
      onEvent: (evt) => {
        if (evt.type === 'throw') {
          spawnProjectile({
            ownerId: evt.senderId,
            isLocal: false,
            x: evt.x, y: evt.y, z: evt.z,
            vx: evt.vx, vy: evt.vy, vz: evt.vz,
            radius: evt.radius || 0.22,
            mega: Boolean(evt.mega),
            style: evt.style || 'normal',
          })
          const rp = remotePlayers.get(evt.senderId)
          rp?.char.playAnim('interact-right', { loop: false, speed: 1.5 })
        } else if (evt.type === 'snowman' && evt.data) {
          addSnowman(evt.data)
          spawnBurst(evt.data.x, 1.6, evt.data.z, 22, 5.4, 'gold')
          snowAudio.playVictory()
        } else if (evt.type === 'sync-snowmen' && Array.isArray(evt.list)) {
          evt.list.forEach((s) => { if (s?.id) addSnowman(s) })
        } else if (evt.type === 'knock') {
          const allTargets = [...aiKids, ...Array.from(remotePlayers.values()), ...(localPlayer ? [localPlayer] : [])]
          const tgt = allTargets.find((c) => c.id === evt.targetId)
          if (tgt) {
            applyKnockback(tgt, evt.dirX, evt.dirZ, evt.strength || 10, evt.liftY || 4.2, {
              isMega: Boolean(evt.isMega),
              isDomino: Boolean(evt.isDomino),
              isTrain: Boolean(evt.isTrain),
              ownerId: evt.senderId,
              sync: false,
            })
          }
        } else if (evt.type === 'emote') {
          const rp = remotePlayers.get(evt.senderId)
          if (rp) {
            rp.char.setLabel(rp.name, evt.text)
            rp.char.playAnim('emote-yes', { loop: false, speed: 1.2 })
            rp.emoteTimer = 3.0
          }
        }
      },
    })

    // --- Input & Ballistic Arc Helpers ---
    const keys = new Set()
    const raycaster = new T.Raycaster()
    const pointer = new T.Vector2()
    const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0)
    const hitPoint = new T.Vector3()
    let camYaw = 0
    let charging = false
    let chargeStart = 0
    let lastSentCharge = -1
    let rapidCooldown = 0
    let rightDrag = false
    let lastDragX = 0
    let pointerActive = false
    let lastTargetX = 0
    let lastTargetZ = 0

    const computeBallistics = (targetX, targetZ, charge = 0, forceMega = false) => {
      const dx = targetX - localPlayer.x
      const dz = targetZ - localPlayer.z
      const rawDist = Math.hypot(dx, dz)
      const dist = Math.max(2.6, Math.min(27, rawDist))
      const dirX = rawDist > 0.01 ? dx / rawDist : Math.sin(localPlayer.rot)
      const dirZ = rawDist > 0.01 ? dz / rawDist : Math.cos(localPlayer.rot)
      const flightTime = Math.max(0.32, Math.min(0.84, dist / (16.8 + charge * 9.5)))
      const gravity = 20
      const startX0 = localPlayer.x + dirX * 0.55
      const startY0 = localPlayer.y + 1.28
      const startZ0 = localPlayer.z + dirZ * 0.55
      const vx = dirX * (dist / flightTime)
      const vz = dirZ * (dist / flightTime)
      const vy = (0.7 - startY0 + 0.5 * gravity * flightTime * flightTime) / flightTime
      const mega = forceMega || charge > 0.45
      const radius = forceMega ? 0.5 : 0.2 + charge * 0.26
      return { startX0, startY0, startZ0, vx, vy, vz, dirX, dirZ, flightTime, mega, radius }
    }

    const throwToward = (targetX, targetZ, charge = 0) => {
      if (!localPlayer) return
      const puId = powerupState?.type?.id || ''
      const forceMega = puId === 'mega'
      const style = puId === 'rapid' ? 'rapid' : puId === 'triple' ? 'triple' : forceMega ? 'mega' : 'normal'
      const b = computeBallistics(targetX, targetZ, charge, forceMega)
      localPlayer.rot = Math.atan2(b.dirX, b.dirZ)
      localPlayer.char.playAnim('interact-right', { loop: false, speed: 1.75 })

      const angles = puId === 'triple' ? [-0.21, 0, 0.21] : [0]
      for (const angOff of angles) {
        const c = Math.cos(angOff)
        const s = Math.sin(angOff)
        const vx = b.vx * c - b.vz * s
        const vz = b.vx * s + b.vz * c
        spawnProjectile({
          ownerId: localPlayer.id, isLocal: true,
          x: b.startX0, y: b.startY0, z: b.startZ0,
          vx, vy: b.vy, vz, radius: b.radius, mega: b.mega, style,
        })
        net.sendEvent({
          type: 'throw',
          x: b.startX0, y: b.startY0, z: b.startZ0,
          vx, vy: b.vy, vz, radius: b.radius, mega: b.mega, style,
        })
      }
      snowAudio.playThrow(forceMega ? 1 : charge)
    }

    const autoThrowAtNearest = (charge = 0.3) => {
      if (!localPlayer) return
      let best = null
      let bestD = 999
      for (const c of [...aiKids, ...Array.from(remotePlayers.values())]) {
        const d = Math.hypot(c.x - localPlayer.x, c.z - localPlayer.z)
        if (d < bestD && d < 25) { bestD = d; best = c }
      }
      if (best) throwToward(best.x, best.z, charge)
      else throwToward(localPlayer.x + Math.sin(localPlayer.rot) * 10, localPlayer.z + Math.cos(localPlayer.rot) * 10, charge)
    }

    const clearBuildPreview = () => {
      buildState.placedMeshes.forEach((m) => scene.remove(m))
      buildState.placedMeshes = []
      if (buildState.previewGhost) {
        scene.remove(buildState.previewGhost)
        buildState.previewGhost = null
      }
      rollingBall.visible = false
      buildState.step = 0
      setBuildStep(0)
    }

    const advanceBuildSnowman = () => {
      if (!localPlayer) return
      lastBuildActionAt = performance.now()
      if (buildState.step === 0) {
        buildState.step = 1
        buildState.radius = 0.44
        rollingBall.scale.setScalar(buildState.radius)
        rollingBall.visible = true
        setBuildStep(1)
        snowAudio.playStack(false)
      } else if (buildState.step === 1) {
        const rBase = Math.max(0.76, Math.min(1.04, buildState.radius))
        const rawX = localPlayer.x + Math.sin(localPlayer.rot) * (rBase + 1.05)
        const rawZ = localPlayer.z + Math.cos(localPlayer.rot) * (rBase + 1.05)
        // Resolve placement spot strictly away from bunkers/mounds/tree/cabins!
        const safe = resolveWithProps(rawX, rawZ, rBase + 0.35)
        buildState.base = { x: safe.x, z: safe.z, r: rBase }
        // Gently push player behind boulder so they never clip inside it or a bunker
        const pdx = localPlayer.x - safe.x
        const pdz = localPlayer.z - safe.z
        const pdist = Math.hypot(pdx, pdz)
        if (pdist < rBase + 0.95) {
          const ux = pdist > 0.01 ? pdx / pdist : -Math.sin(localPlayer.rot)
          const uz = pdist > 0.01 ? pdz / pdist : -Math.cos(localPlayer.rot)
          const pSafe = resolveWithProps(safe.x + ux * (rBase + 1.15), safe.z + uz * (rBase + 1.15), 0.55)
          localPlayer.x = pSafe.x
          localPlayer.z = pSafe.z
        }
        const m = new T.Mesh(new T.IcosahedronGeometry(rBase, 1), rollingMat)
        m.position.set(safe.x, rBase * 0.8, safe.z)
        m.castShadow = true
        scene.add(m)
        buildState.placedMeshes.push(m)
        buildState.step = 2
        buildState.radius = 0.36
        setBuildStep(2)
        snowAudio.playStack(false)
        spawnBurst(safe.x, rBase, safe.z, 12, 3.2)
      } else if (buildState.step === 2) {
        const rMid = Math.max(0.54, Math.min(0.72, buildState.radius))
        buildState.mid = { r: rMid }
        const b = buildState.base
        // Replace stacked balls with full hat/scarf ghost preview so step 3/3 reads clearly!
        const m = new T.Mesh(new T.IcosahedronGeometry(rMid, 1), rollingMat)
        m.position.set(b.x, b.r * 1.56 + rMid * 0.62, b.z)
        m.castShadow = true
        scene.add(m)
        buildState.placedMeshes.push(m)

        const ghost = buildSnowmanPreview()
        ghost.position.set(b.x, 0, b.z)
        ghost.rotation.y = Math.atan2(localPlayer.x - b.x, localPlayer.z - b.z)
        const gs = Math.max(0.88, Math.min(1.22, b.r / 0.84))
        ghost.scale.setScalar(gs)
        scene.add(ghost)
        buildState.previewGhost = ghost

        buildState.step = 3
        buildState.radius = 0.32
        setBuildStep(3)
        snowAudio.playStack(false)
        spawnBurst(b.x, b.r * 1.62, b.z, 14, 3.4, 'ice')
      } else if (buildState.step === 3) {
        const b = buildState.base
        const data = {
          id: makeId('sm'),
          x: b.x,
          z: b.z,
          scale: Math.max(0.88, Math.min(1.22, b.r / 0.84)),
          rot: Math.atan2(localPlayer.x - b.x, localPlayer.z - b.z),
        }
        clearBuildPreview()
        addSnowman(data)
        const feverMul = elapsed < feverEndAt ? 2 : 1
        const bonus = 3 * feverMul
        localScore += bonus
        setScore(localScore)
        rebuildLeaderboard()
        spawnPopup(data.x, 2.75, data.z, `⛄ 雪人 +${bonus}!`, '#7ff0b8')
        spawnFirework(data.x, 4.2, data.z)
        snowAudio.playStack(true)
        snowAudio.playVictory()
        net.sendEvent({ type: 'snowman', data })
        showToast(`⛄ 礼帽大雪人完成！获得 +${bonus} 分！`)
      }
    }

    const updateAim = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        pointerActive = true
        lastTargetX = hitPoint.x
        lastTargetZ = hitPoint.z
        aimRing.position.set(hitPoint.x, 0.07, hitPoint.z)
        aimRing.visible = true
      }
    }

    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      const k = e.key.toLowerCase()
      keys.add(k)
      if (k === ' ' && localPlayer && localPlayer.y <= 0.02) {
        e.preventDefault()
        localPlayer.vy = 8.9
        localPlayer.char.playAnim('jump', { loop: false, speed: 1.25 })
        snowAudio.playJump()
      } else if (k === 'b') {
        advanceBuildSnowman()
      } else if (k === 'v') {
        handleToggleDayMode()
      } else if (['1', '2', '3', '4'].includes(k)) {
        const em = EMOTES[Number(k) - 1]
        if (em) apiRef.current?.sendEmote(`${em.emoji} ${em.label}`)
      }
    }
    const onKeyUp = (e) => keys.delete(e.key.toLowerCase())
    const dom = renderer.domElement
    const onPointerMove = (e) => {
      if (rightDrag) {
        camYaw -= (e.clientX - lastDragX) * 0.008
        lastDragX = e.clientX
      } else {
        updateAim(e.clientX, e.clientY)
      }
    }
    const onPointerDown = (e) => {
      if (!localPlayer) return
      if (e.button === 2) { rightDrag = true; lastDragX = e.clientX; return }
      // Prevent accidental throw right after clicking build HUD button
      if (performance.now() - lastBuildActionAt < 180) return
      updateAim(e.clientX, e.clientY)
      charging = true
      chargeStart = performance.now()
      lastSentCharge = -1
      localPlayer.char.chargeBall.visible = true
    }
    const onPointerUp = (e) => {
      if (e.button === 2) { rightDrag = false; return }
      if (!charging || !localPlayer) return
      charging = false
      localPlayer.char.chargeBall.visible = false
      const pct = Math.min(1, (performance.now() - chargeStart) / 650)
      setChargePct(0)
      lastSentCharge = -1
      updateAim(e.clientX, e.clientY)
      // In rapid mode, shots already stream continuously while held
      if (powerupState?.type?.id !== 'rapid' || pct < 0.18) {
        throwToward(lastTargetX, lastTargetZ, pct)
      }
    }
    const onWheel = (e) => {
      zoomFactor = Math.max(0.62, Math.min(1.42, zoomFactor + Math.sign(e.deltaY) * 0.08))
    }
    const onContext = (e) => e.preventDefault()
    const onResize = () => {
      const w = container.clientWidth
      const h = Math.max(1, container.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('resize', onResize)
    dom.addEventListener('pointermove', onPointerMove)
    dom.addEventListener('pointerdown', onPointerDown)
    dom.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('pointerup', onPointerUp)
    dom.addEventListener('contextmenu', onContext)

    apiRef.current = {
      build: advanceBuildSnowman,
      cancelBuild: clearBuildPreview,
      jump: () => {
        if (localPlayer && localPlayer.y <= 0.02) {
          localPlayer.vy = 8.9
          localPlayer.char.playAnim('jump', { loop: false, speed: 1.25 })
          snowAudio.playJump()
        }
      },
      throwBtn: () => autoThrowAtNearest(0.3),
      sendEmote: (text) => {
        if (!localPlayer) return
        snowAudio.playEmote()
        localPlayer.char.setLabel(profileRef.current.name, text)
        localPlayer.char.playAnim('emote-yes', { loop: false, speed: 1.2 })
        localPlayer.emoteTimer = 3.0
        net.sendEvent({ type: 'emote', text })
      },
      updateProfile: (p) => {
        if (!assets || !localPlayer) return
        const prevX = localPlayer.x
        const prevZ = localPlayer.z
        const prevRot = localPlayer.rot
        scene.remove(localPlayer.char.root)
        localPlayer.char.dispose()
        localPlayer.char = createKenneyCharacter(assets, p.charIdx, p.name, { isSelf: true })
        localPlayer.char.root.position.set(prevX, localPlayer.y, prevZ)
        localPlayer.char.root.rotation.y = prevRot
        scene.add(localPlayer.char.root)
        rebuildLeaderboard()
        net.sendState({
          x: localPlayer.x, z: localPlayer.z, y: localPlayer.y, rot: localPlayer.rot,
          name: p.name, charIdx: p.charIdx, score: localScore,
        }, true)
      },
    }

    // --- Load Cached Kenney CC0 3D Holiday & Character GLB Assets! ---
    loadSnowAssets((pct) => {
      if (!disposed) setLoadingPct(Math.max(8, pct))
    }).then((loaded) => {
      if (disposed) return
      assets = loaded

      // 1. Centerpiece Decorated Snowy Christmas Tree + Twinkling Spiraling Fairy Lights + Star Halo!
      const treeH = 9.6
      const plazaTree = instantiateProp(assets, 'tree-decorated-snow', { targetHeight: treeH })
      scene.add(plazaTree)
      treeGlowLight = new T.PointLight('#ffd980', 42, 28, 1.4)
      treeGlowLight.position.set(0, 4.8, 0)
      scene.add(treeGlowLight)

      // Spiral twinkling fairy light bulbs draped cleanly around tree silhouette
      const bulbColors = ['#ffe28a', '#ff5f6f', '#72e6ff', '#ffd166', '#fffef5', '#7fffc4']
      const bulbGeo = new T.SphereGeometry(0.115, 8, 8)
      const bulbCount = 52
      for (let i = 0; i < bulbCount; i++) {
        const t = i / (bulbCount - 1)
        const y = 1.65 + t * (treeH - 2.65)
        const coneR = 2.48 * Math.pow(1 - t * 0.88, 0.94) + 0.14
        const a = t * Math.PI * 2 * 5.2
        const col = bulbColors[i % bulbColors.length]
        const mat = new T.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 2.0,
          roughness: 0.15,
        })
        const b = new T.Mesh(bulbGeo, mat)
        b.position.set(Math.cos(a) * coneR, y, Math.sin(a) * coneR)
        scene.add(b)
        fairyBulbs.push({ mat, phase: i * 0.65 })
      }

      // Radiant Soft Additive Halo centered directly on the real Kenney tree star topper
      const starHaloMat = new T.SpriteMaterial({
        map: warmGlowTex,
        color: '#ffe294',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
      treeStarHalo = new T.Sprite(starHaloMat)
      treeStarHalo.position.set(0, treeH - 0.35, 0)
      treeStarHalo.scale.set(4.4, 4.4, 1)
      scene.add(treeStarHalo)

      // Ring of real Kenney wrapped presents snugly beneath tree canopy
      const giftKeys = ['present-a-cube', 'present-a-rectangle', 'present-b-cube', 'present-b-round']
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.14
        const d = 2.05 + (i % 2) * 0.72
        const g = instantiateProp(assets, giftKeys[i % giftKeys.length], { targetHeight: 0.64 + (i % 3) * 0.14 })
        g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d)
        g.rotation.y = i * 0.85
        scene.add(g)
      }

      // 2. Real 3-Car Kenney Holiday Train circling TRAIN_RADIUS = 7.4 with glowing golden headlamp!
      train = createHolidayTrain(assets)
      trainLampLight = new T.PointLight('#ffdf96', 14, 11, 1.55)
      trainLampLight.position.set(0, 0.95, 1.45)
      train.loco.add(trainLampLight)
      trainLampSprite = new T.Sprite(
        new T.SpriteMaterial({
          map: warmGlowTex,
          color: '#ffe4a2',
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      )
      trainLampSprite.position.set(0, 0.88, (train.loco.userData?.length || 1.8) * 0.5 + 0.08)
      trainLampSprite.scale.set(1.9, 1.9, 1)
      train.loco.add(trainLampSprite)
      scene.add(train.loco, train.tender, train.wagon)

      // 3. Real Snow Forts & Snowball Piles (matching constants.js collision radii!)
      BUNKER_SPOTS.forEach((b) => {
        const fort = instantiateProp(assets, 'snow-bunker', { targetHeight: 0.92 })
        fort.position.set(b.x, 0, b.z)
        fort.rotation.y = b.rot
        scene.add(fort)
      })
      SNOW_MOUND_SPOTS.forEach((m, idx) => {
        const pile = instantiateProp(assets, 'snow-pile', { targetHeight: 0.72 + (idx % 2) * 0.22 })
        pile.position.set(m.x, 0, m.z)
        pile.rotation.y = idx * 1.1
        scene.add(pile)
      })

      // 4. Non-overlapping Outer Festive Props (gingerbread facing camera, reindeer+sled behind tree!)
      FESTIVE_PROPS.forEach(({ k, x, z, r, h }) => {
        const p = instantiateProp(assets, k, { targetHeight: h })
        p.position.set(x, 0, z)
        p.rotation.y = r
        scene.add(p)
      })

      // 6 Outer Lamp Posts (LAMP_SPOTS) with warm golden glow halos & snow-pool PointLights!
      LAMP_SPOTS.forEach((l) => {
        const lamp = instantiateProp(assets, 'lantern', { targetHeight: 3.45 })
        lamp.position.set(l.x, 0, l.z)
        scene.add(lamp)

        const orb = new T.Mesh(
          new T.SphereGeometry(0.19, 10, 8),
          new T.MeshBasicMaterial({ color: '#fff1bc' })
        )
        orb.position.set(l.x, 3.06, l.z)
        scene.add(orb)

        const haloMat = new T.SpriteMaterial({
          map: warmGlowTex,
          color: '#ffd480',
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
        const halo = new T.Sprite(haloMat)
        halo.position.set(l.x, 3.06, l.z)
        halo.scale.set(3.2, 3.2, 1)
        scene.add(halo)
        lanternHalos.push(haloMat)

        const light = new T.PointLight('#ffbe64', 11.5, 13.5, 1.55)
        light.position.set(l.x, 3.0, l.z)
        scene.add(light)
        lanternLights.push(light)
      })

      // 5. Lush Snowy Pine Forest Perimeter
      const pineKeys = ['tree-snow-a', 'tree-snow-b', 'tree-snow-c']
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + (i % 3) * 0.05
        const r = WORLD_RADIUS + 1.2 + (i % 4) * 3.1
        const tree = instantiateProp(assets, pineKeys[i % 3], { targetHeight: 4.9 + (i % 5) * 1.25 })
        tree.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
        tree.rotation.y = i * 1.3
        scene.add(tree)
      }

      // 6. Preset Asymmetric Top-Hat Snowmen from constants.js
      SEED_SNOWMEN.forEach((s) => addSnowman(s))

      // 7. Spawn Local Player at (0, 12.8) facing straight at the Christmas Tree!
      localPlayer = initPhysics({
        id: localIdRef.current,
        x: startX, z: startZ, y: 0, vy: 0, vx: 0, vz: 0, rot: Math.PI,
        stepDist: 0, hitTimer: 0, spinTimer: 0, emoteTimer: 0,
        char: createKenneyCharacter(assets, profileRef.current.charIdx, profileRef.current.name, { isSelf: true }),
      })
      localPlayer.char.root.position.set(localPlayer.x, 0, localPlayer.z)
      localPlayer.char.root.rotation.y = localPlayer.rot
      scene.add(localPlayer.char.root)

      // 8. Spawn 10 Lively Autonomous AI Winter Kids safely outside obstacles
      aiKids = Array.from({ length: AI_COUNT }, (_, i) => {
        const ang = (i / AI_COUNT) * Math.PI * 2 + 0.35
        const dist = 11.2 + (i % 3) * 4.1
        const safe = resolveWithProps(Math.cos(ang) * dist, Math.sin(ang) * dist, 0.7)
        const charIdx = (i + 1) % CHAR_OPTIONS.length
        const name = AI_NAMES[i % AI_NAMES.length]
        const ent = initPhysics({
          id: `ai-${i}`, name, charIdx, score: 0,
          x: safe.x, z: safe.z, y: 0, rot: rand(0, Math.PI * 2),
          targetX: rand(-18, 18), targetZ: rand(-18, 18),
          nextThink: rand(0.6, 2.6), nextThrow: rand(1.8, 4.8),
          hitTimer: 0, spinTimer: 0, stepDist: 0, emoteTimer: 0,
          char: createKenneyCharacter(assets, charIdx, name, { isSelf: false, isReal: false }),
        })
        ent.char.root.position.set(ent.x, 0, ent.z)
        scene.add(ent.char.root)
        return ent
      })

      rebuildLeaderboard()
      setLoadingPct(100)
    })

    // --- Main Simulation Loop ---
    let rafId = 0
    let lastTs = performance.now()
    let elapsed = 0
    let steamTick = 0
    let chimneyTick = 0
    let dayBlend = dayModeRef.current === 'day' ? 1 : 0
    const nightBg = new T.Color('#132242')
    const dayBg = new T.Color('#b6d6f4')
    const nightFog = new T.Color('#1d2e50')
    const dayFog = new T.Color('#cce2f7')
    const nightHemiSky = new T.Color('#a8ccff')
    const dayHemiSky = new T.Color('#eef7ff')
    const nightHemiGnd = new T.Color('#3a4e76')
    const dayHemiGnd = new T.Color('#a2c1dc')
    const nightSun = new T.Color('#d8eaff')
    const daySun = new T.Color('#fff4de')

    const frame = (ts) => {
      rafId = requestAnimationFrame(frame)
      const rawDt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts

      // Fade screen impact vignette smoothly even during hitstop
      if (hitFlashAlpha > 0.01 && hitFlashRef.current) {
        hitFlashAlpha = Math.max(0, hitFlashAlpha - rawDt * 3.8)
        hitFlashRef.current.style.opacity = String(hitFlashAlpha)
      }

      // Impact hitstop freeze-frame (keeps camera shake buzzing for crisp punch!)
      let dt = rawDt
      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - rawDt)
        if (shakeIntensity > 0.005) {
          camera.position.x += (Math.random() - 0.5) * shakeIntensity * 0.45
          camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.35
        }
        renderer.render(scene, camera)
        return
      }
      elapsed += dt
      skyMat.uniforms.uTime.value = elapsed

      // Helper: damped squash-and-stretch + tilt/dizzy/slide/wall-bounce/get-up physics step
      const stepPhysicsVisuals = (ent, stepDt) => {
        if (ent.stumbleTimer > 0) ent.stumbleTimer = Math.max(0, ent.stumbleTimer - stepDt)
        if (ent.trainCooldown > 0) ent.trainCooldown = Math.max(0, ent.trainCooldown - stepDt)

        // Damped harmonic spring for volume-preserving squash & stretch
        const k = 220
        const damp = 14
        const acc = (1.0 - ent.squash) * k - ent.squashVel * damp
        ent.squashVel += acc * stepDt
        ent.squash = Math.max(0.55, Math.min(1.42, ent.squash + ent.squashVel * stepDt))
        const sy = ent.squash
        const sxz = 1 / Math.sqrt(Math.max(0.3, sy))
        ent.char.bodyPivot?.scale.set(sxz, sy, sxz)

        // Spin dizzy stars while knocked down / dizzy
        const showStars = ent.knockState === 'airborne' || ent.knockState === 'dizzy' || (ent.knockState === 'sliding' && ent.knockTimer > 0.35)
        if (ent.char.dizzyGroup) {
          ent.char.dizzyGroup.visible = showStars
          if (showStars) {
            ent.dizzyAngle += stepDt * 6.5
            ent.char.dizzyGroup.rotation.y = ent.dizzyAngle
            ent.char.dizzyGroup.position.y = ent.knockState === 'dizzy' || ent.knockState === 'sliding' ? 1.02 : 1.72
          }
        }
        // Keep overhead nameplate readable & track lower knocked-down height
        if (ent.char.labelSprite) {
          const targetLabelY = ent.knockState === 'dizzy' || ent.knockState === 'sliding' ? 1.72 : 2.48
          ent.char.labelSprite.position.y += (targetLabelY - ent.char.labelSprite.position.y) * Math.min(1, stepDt * 12)
        }

        // Smooth body pitch/roll angles
        if (ent.char.bodyPivot) {
          ent.char.bodyPivot.rotation.x += (ent.tiltX - ent.char.bodyPivot.rotation.x) * Math.min(1, stepDt * 12)
          ent.char.bodyPivot.rotation.z += (ent.tiltZ - ent.char.bodyPivot.rotation.z) * Math.min(1, stepDt * 12)
        }
      }

      const stepKnockbackMotion = (ent, stepDt, isLocal = false) => {
        if (ent.knockState === 'none') return false
        const onIce = isOnPond(ent.x, ent.z)
        if (ent.knockState === 'airborne') {
          ent.vy -= 22 * stepDt
          ent.y += ent.vy * stepDt
          ent.tiltX = Math.max(-1.45, ent.tiltX - stepDt * 4.5)
          const nx = ent.x + ent.vx * stepDt
          const nz = ent.z + ent.vz * stepDt
          const res = resolveWithProps(nx, nz, 0.56)
          // Wall bounce off cabin / bunker / tree!
          if (Math.hypot(res.x - nx, res.z - nz) > 0.04) {
            ent.vx *= -0.42
            ent.vz *= -0.42
            spawnBurst(res.x, ent.y + 0.65, res.z, 10, 3.8)
            snowAudio.playBounce()
          }
          ent.x = res.x
          ent.z = res.z
          if (ent.y <= 0) {
            ent.y = 0
            ent.vy = 0
            ent.knockState = 'sliding'
            ent.squash = 0.62
            ent.squashVel = 0
            ent.tiltX = 0
            ent.char.playAnim('die', { loop: false, speed: 2.0, fade: 0.06 })
            trail.stamp(ent.x, ent.z, 0.88, 0.85)
            spawnBurst(ent.x, 0.25, ent.z, 16, 5.2)
            spawnShockwave(ent.x, 0.08, ent.z, '#e8f6ff', 2.4, true)
            snowAudio.playBodyLand(true)
            if (isLocal || (localPlayer && Math.hypot(ent.x - localPlayer.x, ent.z - localPlayer.z) < 12)) {
              shakeIntensity = Math.min(0.85, shakeIntensity + 0.28)
            }
          }
        } else if (ent.knockState === 'sliding') {
          const friction = onIce ? 1.35 : 5.6
          const damp = Math.exp(-friction * stepDt)
          ent.vx *= damp
          ent.vz *= damp
          const spd = Math.hypot(ent.vx, ent.vz)
          if (spd > 0.2) {
            const nx = ent.x + ent.vx * stepDt
            const nz = ent.z + ent.vz * stepDt
            const res = resolveWithProps(nx, nz, 0.56)
            if (Math.hypot(res.x - nx, res.z - nz) > 0.04) {
              ent.vx *= -0.45
              ent.vz *= -0.45
              spawnBurst(res.x, 0.35, res.z, 8, 3.4)
              snowAudio.playBounce()
            }
            ent.x = res.x
            ent.z = res.z
            ent.skidTick += stepDt
            if (ent.skidTick > 0.045) {
              ent.skidTick = 0
              trail.stamp(ent.x, ent.z, 0.62, onIce ? 0.2 : 0.72)
              spawnBurst(ent.x, 0.16, ent.z, 2, 2.2, onIce ? 'ice' : 'snow', 0.9)
            }
          }
          ent.knockTimer -= stepDt
          if (spd < 0.75 && ent.knockTimer <= 0.6) {
            ent.knockState = 'dizzy'
            ent.knockTimer = Math.max(0.35, ent.knockTimer)
            ent.char.playAnim('sit', { loop: true, speed: 1.0, fade: 0.18 })
          }
          if (ent.knockTimer <= 0) {
            ent.knockState = 'getup'
            ent.knockTimer = 0.28
            ent.vy = 2.8
            ent.squash = 1.24
            ent.char.playAnim('emote-no', { loop: false, speed: 1.6, fade: 0.1 })
            spawnBurst(ent.x, 0.55, ent.z, 10, 3.2)
          }
        } else if (ent.knockState === 'dizzy') {
          ent.vx *= Math.exp(-8 * stepDt)
          ent.vz *= Math.exp(-8 * stepDt)
          ent.tiltZ = Math.sin(elapsed * 9) * 0.08
          ent.knockTimer -= stepDt
          if (ent.knockTimer <= 0) {
            ent.knockState = 'getup'
            ent.knockTimer = 0.3
            ent.vy = 3.2
            ent.squash = 1.26
            ent.tiltZ = 0
            ent.tiltX = 0
            ent.char.playAnim('emote-no', { loop: false, speed: 1.6, fade: 0.1 })
            spawnBurst(ent.x, 0.55, ent.z, 12, 3.6)
          }
        } else if (ent.knockState === 'getup') {
          ent.vy -= 20 * stepDt
          ent.y = Math.max(0, ent.y + ent.vy * stepDt)
          ent.tiltX *= Math.exp(-12 * stepDt)
          ent.tiltZ *= Math.exp(-12 * stepDt)
          ent.knockTimer -= stepDt
          if (ent.knockTimer <= 0 && ent.y <= 0.02) {
            ent.y = 0
            ent.vy = 0
            ent.knockState = 'none'
            ent.dominoOwner = null
            ent.dominoHitSet = null
          }
        }
        ent.char.root.position.set(ent.x, ent.y, ent.z)
        ent.char.root.rotation.y = ent.rot
        ent.char.update(stepDt)
        stepPhysicsVisuals(ent, stepDt)
        return true
      }

      // Smooth Day ↔ Night Atmospheric Transition
      const targetDay = dayModeRef.current === 'day' ? 1 : 0
      dayBlend += (targetDay - dayBlend) * Math.min(1, dt * 3.5)
      skyMat.uniforms.uDay.value = dayBlend
      scene.background.lerpColors(nightBg, dayBg, dayBlend)
      scene.fog.color.lerpColors(nightFog, dayFog, dayBlend)
      scene.fog.density = 0.0082 - dayBlend * 0.0018
      hemiLight.color.lerpColors(nightHemiSky, dayHemiSky, dayBlend)
      hemiLight.groundColor.lerpColors(nightHemiGnd, dayHemiGnd, dayBlend)
      hemiLight.intensity = 0.96 + dayBlend * 0.34
      sun.color.lerpColors(nightSun, daySun, dayBlend)
      sun.intensity = 1.02 + dayBlend * 0.68
      warmFill.intensity = 0.34 * (1 - dayBlend * 0.7)
      starMat.opacity = Math.max(0, (1 - dayBlend) * 0.92)
      moon.visible = dayBlend < 0.85
      moonHaloMat.opacity = (1 - dayBlend) * 0.62
      renderer.toneMappingExposure = 1.12 - dayBlend * 0.04

      const nightFactor = 1 - dayBlend * 0.68
      for (const hm of lanternHalos) hm.opacity = 0.85 * nightFactor
      for (const ll of lanternLights) ll.intensity = 11.5 * nightFactor
      if (treeGlowLight) treeGlowLight.intensity = (42 + (elapsed < feverEndAt ? 14 : 0)) * nightFactor
      if (treeStarHalo) treeStarHalo.material.opacity = (0.85 + Math.sin(elapsed * 3.5) * 0.14) * (1 - dayBlend * 0.5)
      if (trainLampLight) trainLampLight.intensity = 14 * nightFactor
      if (trainLampSprite) trainLampSprite.material.opacity = 0.85 * nightFactor

      // Twinkling spiraling Christmas tree lights
      for (const fb of fairyBulbs) {
        fb.mat.emissiveIntensity = (1.5 + Math.sin(elapsed * 3.2 + fb.phase) * 0.95) * (0.65 + 0.55 * (1 - dayBlend))
      }

      // Gently drifting crystal snowflakes
      for (const fs of floatingSnowflakes) {
        fs.obj.position.y = fs.baseY + Math.sin(elapsed * 1.2 + fs.phase) * 0.35
        fs.obj.rotation.y += dt * 0.6
      }

      // Golden Fever Mode Cycle!
      const isFever = elapsed < feverEndAt
      skyMat.uniforms.uFever.value += ((isFever ? 1 : 0) - skyMat.uniforms.uFever.value) * Math.min(1, dt * 3.0)
      if (!isFever && elapsed >= nextFeverAt) {
        feverEndAt = elapsed + 12
        nextFeverAt = elapsed + 52
        setFeverTime(true)
        snowAudio.playVictory()
        showToast('✨ 金星狂热时间开始！12 秒内全部得分 x2！', 3200)
        spawnFirework(0, 12.2, 0)
      } else if (isFever && elapsed - lastFireworkAt > 1.8) {
        lastFireworkAt = elapsed
        spawnFirework(rand(-10, 10), rand(10.5, 14.5), rand(-8, 6))
      } else if (feverEndAt > 0 && elapsed >= feverEndAt) {
        feverEndAt = 0
        setFeverTime(false)
      }
      snowMat.color.set(isFever ? '#fff2b0' : '#ffffff')

      // Sky Mystery Gift Power-Up Drops!
      if (assets && elapsed >= nextDropAt) {
        nextDropAt = elapsed + 11.5
        spawnPowerupDrop()
      }
      for (let i = powerups.length - 1; i >= 0; i--) {
        const pu = powerups[i]
        pu.life -= dt
        if (!pu.landed) {
          pu.y = Math.max(0, pu.y - 2.6 * dt)
          pu.box.position.y = pu.y
          pu.box.rotation.y += dt * 0.9
          if (pu.y <= 0.02) {
            pu.landed = true
            pu.chute.visible = false
            pu.ropes.visible = false
            spawnBurst(pu.x, 0.4, pu.z, 10, 3.2, 'gold')
          }
        } else {
          pu.box.position.y = 0.14 + Math.sin(elapsed * 4 + i) * 0.12
          pu.box.rotation.y += dt * 1.6
        }
        pu.beacon.scale.setScalar(0.95 + Math.sin(elapsed * 5 + i) * 0.12)
        pu.beaconMat.opacity = pu.life < 4 ? Math.abs(Math.sin(elapsed * 12)) * 0.7 : 0.62

        let picked = false
        if (localPlayer && pu.y < 1.9 && Math.hypot(localPlayer.x - pu.x, localPlayer.z - pu.z) < 1.55) {
          picked = true
          powerupState = { type: pu.type, expiresAt: elapsed + pu.type.duration }
          setActivePowerup({
            id: pu.type.id,
            label: pu.type.label,
            emoji: pu.type.emoji,
            color: pu.type.color,
            rem: pu.type.duration,
          })
          spawnPopup(pu.x, 1.9, pu.z, `${pu.type.emoji} ${pu.type.label}!`, pu.type.color)
          spawnBurst(pu.x, 0.9, pu.z, 22, 5.2, 'gold')
          snowAudio.playVictory()
          showToast(`🎁 获得道具「${pu.type.emoji} ${pu.type.label}」（${pu.type.duration}秒）`)
        }
        if (picked || pu.life <= 0) {
          scene.remove(pu.box, pu.beacon)
          pu.beaconMat.dispose()
          pu.haloMat.dispose()
          powerups.splice(i, 1)
        }
      }

      // Active Power-Up Countdown Sync (~10Hz while active)
      if (powerupState) {
        const rem = powerupState.expiresAt - elapsed
        if (rem <= 0) {
          powerupState = null
          setActivePowerup(null)
        } else if (ts - lastPowerupHudSync > 100) {
          lastPowerupHudSync = ts
          setActivePowerup({
            id: powerupState.type.id,
            label: powerupState.type.label,
            emoji: powerupState.type.emoji,
            color: powerupState.type.color,
            rem,
          })
        }
      }

      // Choo-choo Holiday Train circling TRAIN_RADIUS = 7.4 with exact coupling offsets!
      if (train) {
        const ang = elapsed * 0.34
        const placeCar = (car, offsetDist) => {
          const a = ang - offsetDist / TRAIN_RADIUS
          car.position.set(Math.cos(a) * TRAIN_RADIUS, 0, Math.sin(a) * TRAIN_RADIUS)
          car.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a))
        }
        placeCar(train.loco, 0)
        placeCar(train.tender, Math.abs(train.tender.userData?.couplingOffset || 2.1))
        placeCar(train.wagon, Math.abs(train.wagon.userData?.couplingOffset || 4.1))
        steamTick += dt
        if (steamTick > 0.24) {
          steamTick = 0
          spawnBurst(train.loco.position.x, 1.56, train.loco.position.z, 1, 0.7, 'smoke', 1.0)
        }
      }

      // Cozy rising cabin chimney smoke puffs
      chimneyTick += dt
      if (chimneyTick > 0.52) {
        chimneyTick = 0
        const ch = chimneyPositions[Math.floor(elapsed * 2) % chimneyPositions.length]
        if (ch) spawnBurst(ch.x, ch.y, ch.z, 1, 0.5, 'smoke', 1.15)
      }

      if (keys.has('q')) camYaw += 1.65 * dt
      if (keys.has('e')) camYaw -= 1.65 * dt

      // Rapid-fire power-up auto-stream while holding left-click
      if (charging && localPlayer && powerupState?.type?.id === 'rapid') {
        rapidCooldown -= dt
        if (rapidCooldown <= 0) {
          rapidCooldown = 0.14
          throwToward(lastTargetX, lastTargetZ, 0.24)
        }
      } else {
        rapidCooldown = 0
      }

      if (localPlayer) {
        const knockedOut = stepKnockbackMotion(localPlayer, dt, true)
        if (!knockedOut) {
          let moveX = 0
          let moveZ = 0
          if (keys.has('w') || keys.has('arrowup')) moveZ -= 1
          if (keys.has('s') || keys.has('arrowdown')) moveZ += 1
          if (keys.has('a') || keys.has('arrowleft')) moveX -= 1
          if (keys.has('d') || keys.has('arrowright')) moveX += 1
          if (joyRef.current.active) {
            moveX += joyRef.current.dx
            moveZ += joyRef.current.dy
          }
          const len = Math.hypot(moveX, moveZ)
          const sprint = keys.has('shift')
          const onIce = isOnPond(localPlayer.x, localPlayer.z)
          const speedBoost = powerupState?.type?.id === 'speed' ? 1.45 : 1.0
          const baseSpd = (sprint ? 11.6 : 7.8) * (onIce ? 1.36 : 1.0) * speedBoost

          let desiredVX = 0
          let desiredVZ = 0
          if (len > 0.08) {
            const nx = moveX / Math.max(1, len)
            const nz = moveZ / Math.max(1, len)
            const cos = Math.cos(camYaw)
            const sin = Math.sin(camYaw)
            const wx = nx * cos + nz * sin
            const wz = -nx * sin + nz * cos
            const mag = baseSpd * Math.min(1, len)
            desiredVX = wx * mag
            desiredVZ = wz * mag
            const targetRot = Math.atan2(wx, wz)
            let rotDiff = ((targetRot - localPlayer.rot + Math.PI) % (Math.PI * 2)) - Math.PI
            if (rotDiff < -Math.PI) rotDiff += Math.PI * 2
            localPlayer.tiltZ = Math.max(-0.22, Math.min(0.22, -rotDiff * (onIce ? 0.36 : 0.16)))
            localPlayer.rot = lerpAngle(localPlayer.rot, targetRot, Math.min(1, dt * 14))
          } else {
            localPlayer.tiltZ *= Math.exp(-10 * dt)
          }

          // Smooth glide drift momentum on the frozen ice pond!
          const accel = onIce ? 3.2 : 18.0
          localPlayer.vx += (desiredVX - localPlayer.vx) * Math.min(1, dt * accel)
          localPlayer.vz += (desiredVZ - localPlayer.vz) * Math.min(1, dt * accel)
          const curSpeed = Math.hypot(localPlayer.vx, localPlayer.vz)
          localPlayer.tiltX = Math.min(0.18, (curSpeed / 12) * 0.16)
          if (curSpeed > 0.05) {
            const next = resolveWithProps(localPlayer.x + localPlayer.vx * dt, localPlayer.z + localPlayer.vz * dt, 0.56)
            const moved = Math.hypot(next.x - localPlayer.x, next.z - localPlayer.z)
            localPlayer.x = next.x
            localPlayer.z = next.z
            localPlayer.stepDist += moved

            if (localPlayer.y <= 0.02 && localPlayer.stepDist > (onIce ? 0.42 : 0.55)) {
              localPlayer.stepDist = 0
              trail.stamp(localPlayer.x, localPlayer.z, onIce ? 0.18 : 0.46, onIce ? 0.12 : 0.56)
              snowAudio.playStep(sprint)
              if (powerupState?.type?.id === 'speed') {
                spawnBurst(localPlayer.x, 0.18, localPlayer.z, 2, 2.2, pick(['gold', 'ice', 'mint', 'pink']))
              } else if (onIce) {
                spawnBurst(localPlayer.x, 0.12, localPlayer.z, 2, 1.8, 'ice', 0.75)
              } else if (sprint) {
                spawnBurst(localPlayer.x, 0.15, localPlayer.z, 2, 2.0)
              }
            }
          }

          const wasUp = localPlayer.y > 0.06
          localPlayer.vy -= 22 * dt
          localPlayer.y += localPlayer.vy * dt
          if (localPlayer.y <= 0) {
            if (wasUp && localPlayer.vy < -3.5) {
              localPlayer.squash = 0.74
              spawnBurst(localPlayer.x, 0.1, localPlayer.z, 8, 2.8)
              snowAudio.playBodyLand(false)
            }
            localPlayer.y = 0
            localPlayer.vy = 0
          }

          localPlayer.char.root.position.set(localPlayer.x, localPlayer.y, localPlayer.z)
          localPlayer.char.root.rotation.y = localPlayer.rot

          // Authentic Kenney Skeletal Clips
          if (localPlayer.hitTimer > 0) {
            localPlayer.hitTimer = Math.max(0, localPlayer.hitTimer - dt)
          } else if (localPlayer.y > 0.08) {
            localPlayer.char.playAnim(localPlayer.vy > -1 ? 'jump' : 'fall')
          } else if (buildState.step > 0 && curSpeed > 0.45) {
            localPlayer.char.playAnim('holding-both', { speed: 1.2 })
          } else if (curSpeed > 0.45) {
            localPlayer.char.playAnim(sprint || speedBoost > 1 ? 'sprint' : 'walk', { speed: sprint || speedBoost > 1 ? 1.28 : 1.0 })
          } else {
            localPlayer.char.playAnim('idle')
          }
          localPlayer.char.update(dt)
          stepPhysicsVisuals(localPlayer, dt)
        }
        const curSpeed = Math.hypot(localPlayer.vx, localPlayer.vz)

        if (localPlayer.emoteTimer > 0) {
          localPlayer.emoteTimer -= dt
          if (localPlayer.emoteTimer <= 0) localPlayer.char.setLabel(profileRef.current.name, '')
        }

        if (charging) {
          const pct = Math.min(1, (performance.now() - chargeStart) / 650)
          const rounded = Math.round(pct * 100)
          if (Math.abs(rounded - lastSentCharge) >= 2 || rounded === 100) {
            lastSentCharge = rounded
            setChargePct(rounded)
          }
          localPlayer.char.chargeBall.scale.setScalar(0.8 + pct * 1.45)
        }

        // Update Bold Dotted Parabolic Aim Arc whenever cursor aims on snow!
        if (pointerActive && buildState.step === 0) {
          const pct = charging ? Math.min(1, (performance.now() - chargeStart) / 650) : 0.25
          const b = computeBallistics(lastTargetX, lastTargetZ, pct, powerupState?.type?.id === 'mega')
          const puId = powerupState?.type?.id || ''
          const dotColor = puId === 'mega' ? '#ff9848' : puId === 'triple' ? '#6ce0ff' : puId === 'rapid' ? '#ff7098' : charging && pct > 0.6 ? '#ffbe4f' : '#ffd859'
          arcDotMat.color.set(dotColor)
          arcDotMat.opacity = charging ? 0.94 : 0.66
          aimRingMat.color.set(dotColor)
          aimRingMat.opacity = charging ? 0.96 : 0.72
          for (let i = 0; i < ARC_DOT_COUNT; i++) {
            const frac = (i + 1) / (ARC_DOT_COUNT + 1)
            const t = frac * b.flightTime
            const ax = b.startX0 + b.vx * t
            const ay = b.startY0 + b.vy * t - 0.5 * 20 * t * t
            const az = b.startZ0 + b.vz * t
            const d = arcDots[i]
            d.position.set(ax, Math.max(0.12, ay), az)
            d.scale.setScalar(charging ? 1.05 + Math.sin(elapsed * 9 - i * 0.5) * 0.2 : 0.8)
            d.visible = true
          }
        } else {
          for (const d of arcDots) d.visible = false
        }

        if (buildState.step > 0 && buildState.step < 3) {
          const bx = localPlayer.x + Math.sin(localPlayer.rot) * (buildState.radius + 0.95)
          const bz = localPlayer.z + Math.cos(localPlayer.rot) * (buildState.radius + 0.95)
          if (curSpeed > 0.5) {
            const maxR = buildState.step === 1 ? 1.02 : 0.72
            buildState.radius = Math.min(maxR, buildState.radius + curSpeed * dt * 0.068)
            rollingBall.rotation.x += curSpeed * dt * 1.45
            trail.stamp(bx, bz, buildState.radius * 1.15, 0.7)
            if (Math.random() < 0.28) spawnBurst(bx, 0.16, bz, 1, 1.8)
          }
          rollingBall.scale.setScalar(buildState.radius)
          rollingBall.position.set(bx, buildState.radius * 0.85, bz)
          rollingBall.visible = true
        } else {
          rollingBall.visible = false
        }
        if (buildState.previewGhost) {
          buildState.previewGhost.position.y = Math.sin(elapsed * 3.8) * 0.06
        }

        net.sendState({
          x: Math.round(localPlayer.x * 100) / 100,
          z: Math.round(localPlayer.z * 100) / 100,
          y: Math.round(localPlayer.y * 100) / 100,
          rot: Math.round(localPlayer.rot * 100) / 100,
          name: profileRef.current.name,
          charIdx: profileRef.current.charIdx,
          score: localScore,
        })

        // Smooth Follow Camera with Wheel Zoom & Micro Screen Shake!
        const baseDist = container.clientWidth < 760 ? 21.5 : 19.6
        const baseH = container.clientWidth < 760 ? 12.4 : 10.6
        const camDist = baseDist * zoomFactor
        const camH = baseH * (0.72 + zoomFactor * 0.28)
        const desiredX = localPlayer.x + Math.sin(camYaw) * camDist
        const desiredZ = localPlayer.z + Math.cos(camYaw) * camDist
        camera.position.x += (desiredX - camera.position.x) * Math.min(1, dt * 6)
        camera.position.z += (desiredZ - camera.position.z) * Math.min(1, dt * 6)
        camera.position.y += (camH - camera.position.y) * Math.min(1, dt * 6)

        if (shakeIntensity > 0.005) {
          shakeIntensity = Math.max(0, shakeIntensity - dt * 2.2)
          camera.position.x += (Math.random() - 0.5) * shakeIntensity * 0.75
          camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.55
        }
        if (fovPunch > 0.01) {
          fovPunch = Math.max(0, fovPunch - dt * 9.5)
          camera.fov = 50 - fovPunch
          camera.updateProjectionMatrix()
        } else if (camera.fov !== 50) {
          camera.fov = 50
          camera.updateProjectionMatrix()
        }
        camera.lookAt(
          localPlayer.x - Math.sin(camYaw) * 2.8,
          2.45,
          localPlayer.z - Math.cos(camYaw) * 2.8
        )
      }

      // Remote Online Players (with local knockdown visuals!)
      for (const rp of remotePlayers.values()) {
        if (stepKnockbackMotion(rp, dt, false)) {
          rp.tx = rp.x
          rp.tz = rp.z
        } else {
          const ddx = rp.tx - rp.x
          const ddz = rp.tz - rp.z
          const spd = Math.hypot(ddx, ddz) / Math.max(0.016, dt)
          rp.x += ddx * Math.min(1, dt * 10)
          rp.z += ddz * Math.min(1, dt * 10)
          rp.y += (rp.ty - rp.y) * Math.min(1, dt * 10)
          rp.rot = lerpAngle(rp.rot, rp.trot, Math.min(1, dt * 10))
          rp.tiltX = Math.min(0.14, (spd / 12) * 0.14)
          rp.stepDist += Math.hypot(ddx, ddz)
          if (rp.stepDist > 0.55) {
            rp.stepDist = 0
            trail.stamp(rp.x, rp.z, 0.42, 0.5)
          }
          rp.char.root.position.set(rp.x, rp.y, rp.z)
          rp.char.root.rotation.y = rp.rot
          rp.char.playAnim(spd > 0.45 ? (spd > 9 ? 'sprint' : 'walk') : 'idle')
          rp.char.update(dt)
          stepPhysicsVisuals(rp, dt)
        }
        if (rp.emoteTimer > 0) {
          rp.emoteTimer -= dt
          if (rp.emoteTimer <= 0) rp.char.setLabel(rp.name, '')
        }
      }

      // Autonomous AI Winter Kids (full ragdoll-style physics when knocked down!)
      for (const ai of aiKids) {
        if (!stepKnockbackMotion(ai, dt, false)) {
          ai.nextThink -= dt
          if (ai.nextThink <= 0) {
            ai.nextThink = rand(1.6, 3.8)
            const cand = resolveWithProps(rand(-22, 22), rand(-22, 22), 0.7)
            ai.targetX = cand.x
            ai.targetZ = cand.z
          }
          const dx = ai.targetX - ai.x
          const dz = ai.targetZ - ai.z
          const dist = Math.hypot(dx, dz)
          let aiSpd = 0
          if (dist > 1.2) {
            aiSpd = isOnPond(ai.x, ai.z) ? 5.9 : 4.5
            const next = resolveWithProps(ai.x + (dx / dist) * aiSpd * dt, ai.z + (dz / dist) * aiSpd * dt, 0.6)
            ai.x = next.x
            ai.z = next.z
            ai.rot = lerpAngle(ai.rot, Math.atan2(dx, dz), Math.min(1, dt * 8))
            ai.tiltX = 0.08
            ai.stepDist += aiSpd * dt
            if (ai.stepDist > 0.72) {
              ai.stepDist = 0
              trail.stamp(ai.x, ai.z, 0.4, 0.42)
            }
          } else {
            ai.tiltX = 0
          }
          ai.char.root.position.set(ai.x, ai.y, ai.z)
          ai.char.root.rotation.y = ai.rot
          if (ai.hitTimer > 0) {
            ai.hitTimer = Math.max(0, ai.hitTimer - dt)
          } else {
            ai.char.playAnim(aiSpd > 0.4 ? 'walk' : 'idle')
          }
          ai.char.update(dt)
          stepPhysicsVisuals(ai, dt)

          ai.nextThrow -= dt
          if (ai.nextThrow <= 0 && localPlayer) {
            ai.nextThrow = rand(2.9, 6.2)
            const pool = [localPlayer, ...aiKids.filter((k) => k.id !== ai.id)]
            const tgt = pick(pool)
            const td = Math.hypot(tgt.x - ai.x, tgt.z - ai.z)
            if (td < 18 && td > 2.8) {
              const ft = Math.max(0.4, td / 15)
              const ux = (tgt.x - ai.x) / td
              const uz = (tgt.z - ai.z) / td
              ai.char.playAnim('interact-right', { loop: false, speed: 1.4 })
              spawnProjectile({
                ownerId: ai.id, isLocal: false,
                x: ai.x, y: 1.2, z: ai.z,
                vx: ux * (td / ft) + rand(-0.7, 0.7),
                vy: (0.7 - 1.2 + 0.5 * 20 * ft * ft) / ft,
                vz: uz * (td / ft) + rand(-0.7, 0.7),
                radius: 0.2, mega: false,
              })
              if (Math.random() < 0.22) {
                const em = pick(EMOTES)
                ai.char.setLabel(ai.name, em.emoji)
                ai.emoteTimer = 2.0
              }
            }
          }
        }
        if (ai.emoteTimer > 0) {
          ai.emoteTimer -= dt
          if (ai.emoteTimer <= 0) ai.char.setLabel(ai.name, '')
        }
      }

      // Entity-to-Entity Soft Separation + Domino Chain Bowling!
      const allActors = [...(localPlayer ? [localPlayer] : []), ...remotePlayers.values(), ...aiKids]
      for (let i = 0; i < allActors.length; i++) {
        const a = allActors[i]
        for (let j = i + 1; j < allActors.length; j++) {
          const b = allActors[j]
          const dx = b.x - a.x
          const dz = b.z - a.z
          const d = Math.hypot(dx, dz)
          if (d < 0.92 && d > 0.0001 && Math.abs(a.y - b.y) < 1.25) {
            const nx = dx / d
            const nz = dz / d
            const spdA = Math.hypot(a.vx, a.vz)
            const spdB = Math.hypot(b.vx, b.vz)

            // Domino knockdown when a flying/sliding player rams a standing player!
            if ((a.knockState === 'airborne' || a.knockState === 'sliding') && spdA > 4.4 && b.knockState === 'none' && !a.dominoHitSet?.has(b.id)) {
              a.dominoHitSet?.add(b.id)
              const byMe = a.dominoOwner === localIdRef.current
              applyKnockback(b, nx, nz, Math.max(7.8, spdA * 0.8), 4.4, {
                isMega: false, isDomino: true, ownerId: a.dominoOwner, isLocalShooter: byMe, sync: byMe,
              })
              if (byMe) {
                const pts = (elapsed < feverEndAt ? 2 : 1) * 2
                localScore += pts
                setScore(localScore)
                rebuildLeaderboard()
                spawnPopup(b.x, b.y + 2.5, b.z, `多米诺击倒 +${pts}!`, '#ffde59')
              }
            } else if ((b.knockState === 'airborne' || b.knockState === 'sliding') && spdB > 4.4 && a.knockState === 'none' && !b.dominoHitSet?.has(a.id)) {
              b.dominoHitSet?.add(a.id)
              const byMe = b.dominoOwner === localIdRef.current
              applyKnockback(a, -nx, -nz, Math.max(7.8, spdB * 0.8), 4.4, {
                isMega: false, isDomino: true, ownerId: b.dominoOwner, isLocalShooter: byMe, sync: byMe,
              })
              if (byMe) {
                const pts = (elapsed < feverEndAt ? 2 : 1) * 2
                localScore += pts
                setScore(localScore)
                rebuildLeaderboard()
                spawnPopup(a.x, a.y + 2.5, a.z, `多米诺击倒 +${pts}!`, '#ffde59')
              }
            } else {
              // Gentle elastic separation so characters never ghost inside each other
              const overlap = (0.92 - d) * 0.5
              const pa = resolveWithProps(a.x - nx * overlap, a.z - nz * overlap, 0.52)
              const pb = resolveWithProps(b.x + nx * overlap, b.z + nz * overlap, 0.52)
              a.x = pa.x; a.z = pa.z
              b.x = pb.x; b.z = pb.z
            }
          }
        }
      }

      // Holiday Train Physical Collision Knockback!
      if (train) {
        const cars = [train.loco, train.tender, train.wagon]
        for (const actor of allActors) {
          if (actor.trainCooldown > 0 || actor.y > 1.35) continue
          for (const car of cars) {
            const dx = actor.x - car.position.x
            const dz = actor.z - car.position.z
            const dist = Math.hypot(dx, dz)
            if (dist < 1.24) {
              actor.trainCooldown = 1.6
              const outLen = Math.hypot(actor.x, actor.z) || 1
              const ox = actor.x / outLen
              const oz = actor.z / outLen
              applyKnockback(actor, ox, oz, 12.8, 6.0, {
                isMega: true, isTrain: true, sync: actor === localPlayer,
              })
              if (actor === localPlayer) {
                spawnPopup(actor.x, 2.2, actor.z, '🚂 撞飞啦!', '#ffb35c')
                showToast('🚂 哎呀！被圣诞小火车撞飞啦！', 2000)
              }
              break
            }
          }
        }
      }

      // Snowball Projectiles, Flight Trails, Bunker Cover & Hit Juice!
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i]
        p.life -= dt
        p.vy -= 20 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        p.mesh.position.set(p.x, p.y, p.z)

        p.trailTick += dt
        if (p.trailTick > 0.042) {
          p.trailTick = 0
          const tone = p.mega ? 'gold' : p.style === 'rapid' ? 'pink' : p.style === 'triple' ? 'ice' : 'snow'
          spawnBurst(p.x, p.y, p.z, 1, 0.35, tone, p.mega ? 1.15 : 0.65)
        }

        let hit = false
        // Check bunker cover collision first (real tactical snow forts!)
        if (p.y < 1.05) {
          for (const bk of BUNKER_SPOTS) {
            if (Math.hypot(p.x - bk.x, p.z - bk.z) < 1.48 + p.radius) {
              hit = true
              spawnBurst(p.x, Math.max(0.45, p.y), p.z, 10, 3.4)
              break
            }
          }
        }

        if (!hit) {
          const targets = [...aiKids, ...Array.from(remotePlayers.values()), ...(localPlayer ? [localPlayer] : [])]
          for (const tgt of targets) {
            if (tgt.id === p.ownerId) continue
            const dXZ = Math.hypot(p.x - tgt.x, p.z - tgt.z)
            if (dXZ < 0.85 + p.radius && p.y > tgt.y && p.y < tgt.y + 1.95) {
              hit = true
              const kLen = Math.hypot(p.vx, p.vz) || 1
              const ux = p.vx / kLen
              const uz = p.vz / kLen
              const isKnock = p.mega || tgt.stumbleTimer > 0
              const strength = p.mega ? 13.8 : tgt.stumbleTimer > 0 ? 10.6 : 7.2
              const liftY = p.mega ? 5.9 : tgt.stumbleTimer > 0 ? 4.6 : 3.0

              applyKnockback(tgt, ux, uz, strength, liftY, {
                isMega: p.mega,
                isDomino: false,
                ownerId: p.ownerId,
                isLocalShooter: p.isLocal,
                sync: p.isLocal,
              })

              if (p.isLocal) {
                const nowMs = performance.now()
                localCombo = nowMs - lastHitAt < 4500 ? localCombo + 1 : 1
                lastHitAt = nowMs
                const feverMul = elapsed < feverEndAt ? 2 : 1
                const pts = (p.mega ? 2 : 1) * feverMul
                localScore += pts
                setScore(localScore)
                setCombo(localCombo)
                if (localCombo === 3) snowAudio.playVictory()
                rebuildLeaderboard()
                const popText = p.mega
                  ? `击飞暴击 +${pts}!`
                  : isKnock
                  ? `击倒 +${pts}!`
                  : localCombo >= 3
                  ? `连击 ×${localCombo} +${pts}`
                  : feverMul > 1
                  ? `狂热 +${pts}!`
                  : `+${pts}`
                spawnPopup(tgt.x, tgt.y + 2.35, tgt.z, popText, p.mega ? '#ffaa55' : isKnock ? '#ffde59' : feverMul > 1 ? '#ffe47a' : '#8ee6ff')
              } else {
                // Balanced AI scoring (~20% chance on hit so leaderboard stays fun & competitive!)
                const aiShooter = aiKids.find((k) => k.id === p.ownerId)
                if (aiShooter && Math.random() < 0.2) {
                  aiShooter.score = (aiShooter.score || 0) + 1
                  rebuildLeaderboard()
                }
              }
              break
            }
          }
        }

        if (!hit) {
          for (const { data, obj } of snowmen.values()) {
            if (Math.hypot(p.x - data.x, p.z - data.z) < (data.scale ?? 1) * 0.95 + p.radius && p.y < 2.8) {
              hit = true
              const kLen = Math.hypot(p.vx, p.vz) || 1
              obj.wobbleVel = (obj.wobbleVel || 0) + (p.mega ? 9.5 : 5.4)
              obj.hitDirX = p.vx / kLen
              obj.hitDirZ = p.vz / kLen
              spawnImpactCone(p.x, p.y, p.z, obj.hitDirX, obj.hitDirZ, p.mega ? 16 : 10, 5.2)
              spawnShockwave(p.x, p.y, p.z, '#e8f6ff', 1.8, false)
              snowAudio.playBodyLand(p.mega)
              break
            }
          }
        }

        if (hit || p.y <= 0.1 || p.life <= 0) {
          if (!hit && p.y <= 0.1) {
            spawnBurst(p.x, 0.15, p.z, 6, 2.5)
            trail.stamp(p.x, p.z, p.radius * 1.4, 0.45)
          }
          scene.remove(p.mesh)
          projectiles.splice(i, 1)
        }
      }

      // Project Floating 3D Score Popups into Screen Space (~30Hz only when active)
      if (popupsRaw.length > 0 && ts - lastPopupSync > 32) {
        lastPopupSync = ts
        const w = container.clientWidth
        const h = container.clientHeight
        const projected = []
        for (let i = popupsRaw.length - 1; i >= 0; i--) {
          const pop = popupsRaw[i]
          pop.age += 0.032
          if (pop.age >= pop.dur) {
            popupsRaw.splice(i, 1)
            continue
          }
          projVec.set(pop.wx, pop.wy + pop.age * 1.85, pop.wz).project(camera)
          if (projVec.z >= -1 && projVec.z <= 1) {
            projected.push({
              id: pop.id,
              x: (projVec.x * 0.5 + 0.5) * w,
              y: (-projVec.y * 0.5 + 0.5) * h,
              text: pop.text,
              color: pop.color,
            })
          }
        }
        setFloatingPopups(projected)
      }

      // Damped harmonic spring physics for snowmen wobble!
      for (const { obj } of snowmen.values()) {
        obj.wobbleAngle = obj.wobbleAngle || 0
        obj.wobbleVel = obj.wobbleVel || 0
        if (Math.abs(obj.wobbleAngle) > 0.002 || Math.abs(obj.wobbleVel) > 0.01) {
          const acc = -95 * obj.wobbleAngle - 6.2 * obj.wobbleVel
          obj.wobbleVel += acc * dt
          obj.wobbleAngle += obj.wobbleVel * dt
          obj.tiltGroup.rotation.z = -obj.wobbleAngle * (obj.hitDirX ?? 1) * 0.95
          obj.tiltGroup.rotation.x = obj.wobbleAngle * (obj.hitDirZ ?? 0) * 0.95
        } else {
          obj.tiltGroup.rotation.z = 0
          obj.tiltGroup.rotation.x = 0
        }
      }

      // Expanding impact shockwave rings
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i]
        sw.age += dt
        const t = Math.min(1, sw.age / sw.dur)
        const ease = 1 - Math.pow(1 - t, 3)
        sw.mesh.scale.setScalar(0.35 + ease * sw.maxScale)
        if (!sw.flat) sw.mesh.lookAt(camera.position)
        sw.mat.opacity = (1 - t) * 0.88
        if (sw.age >= sw.dur) {
          scene.remove(sw.mesh)
          sw.mat.dispose()
          shockwaves.splice(i, 1)
        }
      }

      // Burst / Smoke / Firework Particles
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]
        const ud = b.userData
        ud.life -= dt
        ud.vy -= ud.gravity * dt
        b.position.x += ud.vx * dt
        b.position.y += ud.vy * dt
        b.position.z += ud.vz * dt
        const ratio = Math.max(0.01, ud.life / ud.maxLife)
        b.scale.setScalar(ratio * ud.scaleMul * 1.25)
        if (ud.life <= 0 || b.position.y < -0.1) {
          scene.remove(b)
          bursts.splice(i, 1)
        }
      }

      // Soft Falling Snow
      const sp = snowGeo.attributes.position.array
      for (let i = 0; i < snowCount; i++) {
        const idx = i * 3
        sp[idx + 1] -= snowSpeed[i] * dt
        sp[idx] += Math.sin(elapsed * 0.72 + i) * 0.014
        if (sp[idx + 1] < 0) {
          sp[idx + 1] = 30
          sp[idx] = rand(-48, 48)
          sp[idx + 2] = rand(-48, 48)
        }
      }
      snowGeo.attributes.position.needsUpdate = true
      trail.tickFade(ts)

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(frame)

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      net.destroy()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('resize', onResize)
      dom.removeEventListener('pointermove', onPointerMove)
      dom.removeEventListener('pointerdown', onPointerDown)
      dom.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('contextmenu', onContext)
      clearBuildPreview()
      softSnowTex.dispose()
      warmGlowTex.dispose()
      skyGeo.dispose()
      skyMat.dispose()
      starGeo.dispose()
      starMat.dispose()
      moonHaloMat.dispose()
      snowGeo.dispose()
      snowMat.dispose()
      arcDotGeo.dispose()
      arcDotMat.dispose()
      aimRingMat.dispose()
      chuteGeo.dispose()
      beaconGeo.dispose()
      ropeGeo.dispose()
      ropeMat.dispose()
      ballGeo.dispose()
      ballMat.dispose()
      shockGeo.dispose()
      shockwaves.forEach((sw) => { scene.remove(sw.mesh); sw.mat.dispose() })
      megaBallMat.dispose()
      rapidBallMat.dispose()
      tripleBallMat.dispose()
      puffGeo.dispose()
      Object.values(puffMats).forEach((m) => m.dispose())
      renderer.dispose()
      trail.texture.dispose()
    }
  }, [roomName])

  // Virtual Joystick Touch Handlers
  const onJoyStart = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    joyRef.current = { active: true, dx: 0, dy: 0, originX: rect.left + rect.width / 2, originY: rect.top + rect.height / 2 }
  }
  const onJoyMove = (e) => {
    if (!joyRef.current.active) return
    const t = e.touches[0]
    const rawX = t.clientX - joyRef.current.originX
    const rawY = t.clientY - joyRef.current.originY
    const maxR = 34
    const d = Math.hypot(rawX, rawY)
    const cx = d > maxR ? (rawX / d) * maxR : rawX
    const cy = d > maxR ? (rawY / d) * maxR : rawY
    joyRef.current.dx = cx / maxR
    joyRef.current.dy = cy / maxR
    if (knobRef.current) knobRef.current.style.transform = `translate(calc(-50% + ${cx}px), calc(-50% + ${cy}px))`
  }
  const onJoyEnd = () => {
    joyRef.current.active = false
    joyRef.current.dx = 0
    joyRef.current.dy = 0
    if (knobRef.current) knobRef.current.style.transform = 'translate(-50%, -50%)'
  }

  return (
    <div className="snow-arena-root">
      <audio ref={bgmRef} src={`${import.meta.env.BASE_URL}audio/silent-night-music-box.mp3`} loop preload="none" />
      <div ref={mountRef} className="snow-arena-canvas" />
      <div
        ref={hitFlashRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          opacity: 0,
          zIndex: 18,
          transition: 'opacity 0.05s linear',
        }}
      />
      <SnowHud
        profile={profile}
        charOptions={CHAR_OPTIONS}
        onUpdateProfile={handleUpdateProfile}
        onlineInfo={onlineInfo}
        aiCount={AI_COUNT}
        snowmanCount={snowmanCount}
        score={score}
        combo={combo}
        leaderboard={leaderboard}
        myRank={myRank}
        dayMode={dayMode}
        onToggleDayMode={handleToggleDayMode}
        activePowerup={activePowerup}
        feverTime={feverTime}
        floatingPopups={floatingPopups}
        muted={muted}
        onToggleMute={() => setMuted((v) => !v)}
        musicPlaying={musicPlaying}
        onToggleMusic={handleToggleMusic}
        buildStep={buildStep}
        chargePct={chargePct}
        toast={toast}
        loadingPct={loadingPct}
        roomName={roomName}
        onSwitchRoom={handleSwitchRoom}
        onBuild={() => apiRef.current?.build()}
        onCancelBuild={() => apiRef.current?.cancelBuild()}
        onJump={() => apiRef.current?.jump()}
        onThrowBtn={() => apiRef.current?.throwBtn()}
        onEmote={(txt) => apiRef.current?.sendEmote(txt)}
        onJoyStart={onJoyStart}
        onJoyMove={onJoyMove}
        onJoyEnd={onJoyEnd}
        knobRef={knobRef}
      />
    </div>
  )
}
