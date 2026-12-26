import React, { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import {
  AI_COUNT, AI_NAMES, BUNKER_SPOTS, CABIN_SPOTS, CHAR_OPTIONS, DEFAULT_ROOM,
  DEFAULT_SNOWMAN_DECOS, EMOTES, ICE_PONDS, LAMP_SPOTS, MAX_HP, MAX_SNOWMEN,
  MAX_SNOWMAN_STACK, NPC_MAX_COUNT, NPC_MIN_COUNT, POWERUP_TYPES,
  RANDOM_PLAYER_NAMES, ROCK_SPOTS, SEED_SNOWMEN, SNOWMAN_DECOS, SNOW_MOUND_SPOTS,
  TRAIN_RADIUS, WEAPON_TYPES, WORLD_RADIUS,
  isOnPond, makeRoomFromUrl, resolveObstacles,
} from './constants'
import { snowAudio } from './audio'
import { createSnowNet } from './net'
import {
  buildCabinMesh, buildCustomSnowman, buildRailroadRing, buildSnowmanPreview,
  buildSparklingIcePond, createFluffySnowMaterial, createRealisticSnowMaps,
  createSnowTrailController,
} from './meshes'
import {
  createHolidayTrain, createKenneyCharacter, createKenneySnowman,
  createSoftSnowTexture, createWarmGlowTexture, instantiateProp, loadSnowAssets,
} from './assets'
import { SnowHud } from './SnowHud'
import './snow.css'

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const FESTIVE_DEFAULT_CHARS = [0, 1, 2, 3, 5] // skip police default on first load (still selectable!)
const MAX_GROUND_WEAPONS = 7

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
  { k: 'bench', x: -24.8, z: -3.6, r: 0.5, h: 1.08, colR: 0.75 },
  { k: 'bench', x: 25.0, z: 10.2, r: -2.4, h: 1.08, colR: 0.75 },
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

function getCharSkill(charIdx) {
  const safe = ((Math.floor(Number(charIdx) || 0) % CHAR_OPTIONS.length) + CHAR_OPTIONS.length) % CHAR_OPTIONS.length
  return CHAR_OPTIONS[safe]?.skill || CHAR_OPTIONS[0].skill
}

export function SnowArena() {
  const mountRef = useRef(null)
  const localIdRef = useRef(makeId('me'))
  const bgmRef = useRef(null)

  const [profile, setProfile] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('snow-profile-v4') || 'null')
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
  const [hp, setHp] = useState(MAX_HP)
  const [koTimer, setKoTimer] = useState(0)
  const [skillHud, setSkillHud] = useState(() => ({ ...getCharSkill(profile.charIdx), rem: 0 }))
  const [weaponHud, setWeaponHud] = useState(null)
  const [radarData, setRadarData] = useState(null)
  const [aiCountState, setAiCountState] = useState(AI_COUNT)
  const [leaderboard, setLeaderboard] = useState([])
  const [myRank, setMyRank] = useState(1)
  const [snowmanCount, setSnowmanCount] = useState(SEED_SNOWMEN.length)
  const [onlineInfo, setOnlineInfo] = useState({ count: 1, rtcCount: 0, mode: 'local-ready', roomName })
  const [muted, setMuted] = useState(false)
  const [musicPlaying, setMusicPlaying] = useState(false)
  const [buildStep, setBuildStep] = useState(0)
  const [stackCount, setStackCount] = useState(0)
  const [activeDecos, setActiveDecos] = useState(() => [...DEFAULT_SNOWMAN_DECOS])
  const [disguised, setDisguised] = useState(false)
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
  const activeDecosRef = useRef(activeDecos)
  profileRef.current = profile
  dayModeRef.current = dayMode
  activeDecosRef.current = activeDecos

  const showToast = (msg, dur = 2400) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), dur)
  }

  const handleToggleDayMode = () => {
    setDayMode((prev) => {
      const next = prev === 'night' ? 'day' : 'night'
      showToast(next === 'night' ? '🌙 暖夜极光雪村' : '☀️ 晴朗冬日雪晨')
      return next
    })
  }

  useEffect(() => {
    try { localStorage.setItem('snow-profile-v4', JSON.stringify(profile)) } catch {}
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
    showToast(`已进入：#${clean}`)
  }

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
    scene.fog = new T.FogExp2('#1d2e50', 0.0064)

    const isMobileInit = container.clientWidth < 760
    const camera = new T.PerspectiveCamera(50, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 260)
    const startX = 0
    const startZ = 12.8
    const initDist = isMobileInit ? 21.5 : 19.6
    const initH = isMobileInit ? 12.4 : 10.6
    camera.position.set(startX, initH, startZ + initDist)
    camera.lookAt(startX, 2.5, startZ - 3.0)

    const softSnowTex = createSoftSnowTexture(64)
    const warmGlowTex = createWarmGlowTexture(128)

    // --- Dual-Theme Sky Dome ---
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
          vec3 nHori = vec3(0.42, 0.34, 0.50);
          vec3 nMid  = vec3(0.11, 0.21, 0.42);
          vec3 nTop  = vec3(0.04, 0.08, 0.20);
          vec3 nightCol = mix(nHori, nMid, smoothstep(0.0, 0.24, h));
          nightCol = mix(nightCol, nTop, smoothstep(0.20, 0.85, h));

          float w1 = sin(dir.x * 5.2 + dir.z * 3.1 + uTime * 0.34) * 0.06;
          float w2 = cos(dir.x * 3.7 - dir.z * 4.4 + uTime * 0.22) * 0.04;
          float band1 = exp(-abs(h - (0.34 + w1)) * 13.0);
          float band2 = exp(-abs(h - (0.46 + w2)) * 18.0);
          float shim = 0.55 + 0.45 * sin(dir.x * 11.0 + uTime * 0.65);
          nightCol += vec3(0.18, 0.96, 0.72) * band1 * shim * 0.42;
          nightCol += vec3(0.96, 0.78, 0.38) * band2 * (0.5 + 0.5 * cos(dir.z * 8.0 + uTime * 0.45)) * 0.22;

          vec3 dHori = vec3(0.88, 0.94, 1.0);
          vec3 dMid  = vec3(0.52, 0.75, 0.96);
          vec3 dTop  = vec3(0.26, 0.53, 0.86);
          vec3 dayCol = mix(dHori, dMid, smoothstep(0.0, 0.30, h));
          dayCol = mix(dayCol, dTop, smoothstep(0.26, 0.92, h));

          vec3 col = mix(nightCol, dayCol, uDay);
          float feverBand = exp(-abs(h - 0.16) * 6.5);
          col += vec3(1.0, 0.78, 0.28) * feverBand * uFever * 0.28;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    const skyGeo = new T.SphereGeometry(176, 32, 20)
    scene.add(new T.Mesh(skyGeo, skyMat))

    // Night Starfield
    const starCount = 480
    const starPos = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      const theta = rand(0, Math.PI * 2)
      const phi = rand(0.1, Math.PI * 0.44)
      const r = rand(125, 160)
      starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r
      starPos[i * 3 + 1] = Math.sin(phi) * r
      starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r
    }
    const starGeo = new T.BufferGeometry()
    starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3))
    const starMat = new T.PointsMaterial({
      map: softSnowTex, color: '#fff9e6', size: 1.5, transparent: true, opacity: 0.92,
      depthWrite: false, blending: T.AdditiveBlending,
    })
    scene.add(new T.Points(starGeo, starMat))

    // Full Moon + Halo
    const moon = new T.Mesh(
      new T.CircleGeometry(5.8, 32),
      new T.MeshBasicMaterial({ color: '#fff7de', fog: false })
    )
    moon.position.set(-38, 44, -112)
    moon.lookAt(0, 0, 0)
    scene.add(moon)

    const moonHaloMat = new T.SpriteMaterial({
      map: warmGlowTex, color: '#ffe8b8', transparent: true, opacity: 0.65,
      depthWrite: false, blending: T.AdditiveBlending, fog: false,
    })
    const moonHalo = new T.Sprite(moonHaloMat)
    moonHalo.position.copy(moon.position)
    moonHalo.scale.set(28, 28, 1)
    scene.add(moonHalo)

    // Lighting
    const hemiLight = new T.HemisphereLight('#a8ccff', '#3a4e76', 0.96)
    scene.add(hemiLight)
    const sun = new T.DirectionalLight('#d8eaff', 1.04)
    sun.position.set(28, 42, 24)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 4
    sun.shadow.camera.far = 148
    const sd = 52
    sun.shadow.camera.left = -sd
    sun.shadow.camera.right = sd
    sun.shadow.camera.top = sd
    sun.shadow.camera.bottom = -sd
    scene.add(sun)

    const warmFill = new T.DirectionalLight('#ffd29e', 0.34)
    warmFill.position.set(-22, 14, 30)
    scene.add(warmFill)

    // Ground & Trails with REALISTIC snow bump ripples + crystalline ice sparkle roughness!
    const trail = createSnowTrailController()
    const snowMaps = createRealisticSnowMaps(512)
    const groundSpan = WORLD_RADIUS * 2.15
    const ground = new T.Mesh(
      new T.PlaneGeometry(groundSpan, groundSpan),
      new T.MeshStandardMaterial({
        map: trail.texture,
        bumpMap: snowMaps.bumpMap,
        bumpScale: 0.09,
        roughnessMap: snowMaps.roughnessMap,
        roughness: 1.0,
        metalness: 0.05,
        color: '#ffffff',
      })
    )
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    // Healing sanctuary ring subtly glowing around the central Christmas tree!
    const healRing = new T.Mesh(
      new T.RingGeometry(4.35, 4.75, 48),
      new T.MeshBasicMaterial({ color: '#7ee6c2', side: T.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false })
    )
    healRing.rotation.x = -Math.PI / 2
    healRing.position.y = 0.03
    scene.add(healRing)

    // Dual Sparkling Frozen Ice Ponds (East + West!)
    ICE_PONDS.forEach((p) => {
      const pondGroup = buildSparklingIcePond(p.rx, p.rz)
      pondGroup.position.set(p.x, 0, p.z)
      scene.add(pondGroup)
    })

    // Railroad Ring at TRAIN_RADIUS = 7.4
    scene.add(buildRailroadRing(TRAIN_RADIUS))

    // Bold Parabolic Aim Reticle & Arc Dots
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

    // Distant Snowy Mountain Ring (pushed out beyond WORLD_RADIUS = 58!)
    const peakMat = new T.MeshStandardMaterial({ color: '#d4e5f7', roughness: 0.96 })
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2
      const r = 100 + (i % 3) * 10
      const h = 24 + (i % 4) * 9
      const peak = new T.Mesh(new T.ConeGeometry(22 + (i % 3) * 5, h, 6), peakMat)
      peak.position.set(Math.cos(a) * r, h * 0.44 - 2, Math.sin(a) * r)
      peak.rotation.y = a
      scene.add(peak)
    }

    // 6 Upgraded Nordic Cabins with Chimney Smoke!
    const chimneyPositions = []
    CABIN_SPOTS.forEach((spot) => {
      scene.add(buildCabinMesh(spot))
      const sinR = Math.sin(spot.rot)
      const cosR = Math.cos(spot.rot)
      chimneyPositions.push({
        x: spot.x + 1.42 * cosR - 0.78 * sinR,
        y: 5.5,
        z: spot.z - 1.42 * sinR - 0.78 * cosR,
      })
    })

    // Soft Round Snowfall across larger village
    const snowCount = 1150
    const snowPos = new Float32Array(snowCount * 3)
    const snowSpeed = new Float32Array(snowCount)
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = rand(-64, 64)
      snowPos[i * 3 + 1] = rand(0, 34)
      snowPos[i * 3 + 2] = rand(-64, 64)
      snowSpeed[i] = rand(1.4, 3.0)
    }
    const snowGeo = new T.BufferGeometry()
    snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3))
    const snowMat = new T.PointsMaterial({
      map: softSnowTex, color: '#ffffff', size: 0.58, transparent: true, opacity: 0.9,
      depthWrite: false, alphaTest: 0.01,
    })
    scene.add(new T.Points(snowGeo, snowMat))

    // Lighting / VFX Pools
    const lanternHalos = []
    const lanternLights = []
    const fairyBulbs = []
    const forestTrees = [] // { obj, x, z, meshes: [], faded: false }
    let fadedTreeMat = null
    let treeGlowLight = null
    let treeStarHalo = null
    let trainLampLight = null
    let trainLampSprite = null

    const projectiles = []
    const bursts = []
    const shockwaves = []
    const shockGeo = new T.RingGeometry(0.32, 0.56, 24)
    const ballGeo = new T.SphereGeometry(1, 12, 10)
    const ballMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, emissive: '#dff2ff', emissiveIntensity: 0.25 })
    const megaBallMat = new T.MeshStandardMaterial({ color: '#fff6e0', roughness: 0.65, emissive: '#ffae47', emissiveIntensity: 0.5 })
    const rapidBallMat = new T.MeshStandardMaterial({ color: '#ffe8ee', roughness: 0.72, emissive: '#ff5f84', emissiveIntensity: 0.45 })
    const tripleBallMat = new T.MeshStandardMaterial({ color: '#e6f9ff', roughness: 0.72, emissive: '#6ad2ff', emissiveIntensity: 0.45 })
    const cannonBallMat = new T.MeshStandardMaterial({ color: '#3b4252', roughness: 0.4, metalness: 0.6, emissive: '#ff963c', emissiveIntensity: 0.45 })
    const bombBallMat = new T.MeshStandardMaterial({ color: '#ff8ec2', roughness: 0.45, emissive: '#ff4f94', emissiveIntensity: 0.4 })
    const puffGeo = new T.SphereGeometry(0.12, 6, 6)
    const puffMats = {
      snow: new T.MeshBasicMaterial({ color: '#f8fcff' }),
      gold: new T.MeshBasicMaterial({ color: '#ffd966' }),
      ice: new T.MeshBasicMaterial({ color: '#8ee6ff' }),
      pink: new T.MeshBasicMaterial({ color: '#ff8da8' }),
      smoke: new T.MeshBasicMaterial({ color: '#eef4ff', transparent: true, opacity: 0.58 }),
      mint: new T.MeshBasicMaterial({ color: '#7fffc4' }),
      purple: new T.MeshBasicMaterial({ color: '#c49eff' }),
    }

    const spawnBurst = (x, y, z, count = 12, power = 4.6, tone = 'snow', scaleMul = 1) => {
      if (bursts.length > 340) return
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

    const spawnShockwave = (x, y, z, color = '#e6f7ff', maxScale = 2.6, flat = false) => {
      const mat = new T.MeshBasicMaterial({
        color, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false,
      })
      const ring = new T.Mesh(shockGeo, mat)
      ring.position.set(x, y, z)
      if (flat) ring.rotation.x = -Math.PI / 2
      else ring.lookAt(camera.position)
      scene.add(ring)
      shockwaves.push({ mesh: ring, mat, age: 0, dur: 0.36, maxScale, flat })
    }

    const spawnImpactCone = (x, y, z, dirX, dirZ, count = 16, power = 7.2, tone = 'snow') => {
      if (bursts.length > 340) return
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

    const spawnFirework = (x, y, z) => {
      const tone = pick(['gold', 'ice', 'pink', 'mint', 'purple'])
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

    const spawnProjectile = ({
      ownerId, isLocal, x, y, z, vx, vy, vz, radius = 0.22, mega = false, style = 'normal',
      damage = 0, kind = 'snow', aoe = 0, bouncesLeft = 0, fuse = 0, pierce = false,
    }) => {
      const mat = kind === 'cannon' ? cannonBallMat
        : kind === 'bomb' ? bombBallMat
        : mega ? megaBallMat
        : style === 'rapid' ? rapidBallMat
        : style === 'triple' || kind === 'spread' ? tripleBallMat
        : ballMat
      const mesh = new T.Mesh(ballGeo, mat)
      mesh.scale.setScalar(radius)
      mesh.position.set(x, y, z)
      mesh.castShadow = true
      scene.add(mesh)
      projectiles.push({
        ownerId, isLocal, x, y, z, vx, vy, vz, radius, mega, style,
        damage: damage || (mega ? 36 : 18), kind, aoe, bouncesLeft, fuse, pierce,
        hitIds: new Set(), mesh, life: fuse > 0 ? fuse + 0.5 : 3.1, trailTick: 0,
      })
    }

    const popupsRaw = []
    const projVec = new T.Vector3()
    let lastPopupSync = 0
    const spawnPopup = (wx, wy, wz, text, color = '#ffe57f') => {
      popupsRaw.push({ id: makeId('pop'), wx, wy, wz, text, color, age: 0, dur: 1.18 })
      if (popupsRaw.length > 12) popupsRaw.shift()
    }

    const triggerHitFlash = (color = 'rgba(180,232,255,0.42)') => {
      const el = hitFlashRef.current
      if (!el) return
      el.style.background = `radial-gradient(circle, transparent 42%, ${color} 100%)`
      el.style.opacity = '1'
      hitFlashAlpha = 1.0
    }

    const initActor = (ent) => {
      ent.vx = ent.vx ?? 0
      ent.vy = ent.vy ?? 0
      ent.vz = ent.vz ?? 0
      ent.hp = ent.hp ?? MAX_HP
      ent.shieldTimer = 0
      ent.dashTimer = 0
      ent.dashDirX = 0
      ent.dashDirZ = 0
      ent.speedBuffTimer = 0
      ent.skillCd = 0
      ent.koTimer = 0
      ent.weapon = null // { type, ammo }
      ent.knockState = 'none'
      ent.knockTimer = 0
      ent.stumbleTimer = 0
      ent.squash = 1.0
      ent.squashVel = 0
      ent.tiltX = 0
      ent.tiltZ = 0
      ent.skidTick = 0
      ent.dizzyAngle = 0
      ent.trainCooldown = 0
      ent.steamrollCooldown = 0
      ent.disguised = false
      ent.disguiseMesh = null
      ent.disguiseDecosKey = ''
      ent.dominoOwner = null
      ent.dominoHitSet = null
      ent.healSparkTick = 0
      return ent
    }

    // Dynamic State
    let assets = null
    let train = null
    let localPlayer = null
    let aiKids = []
    const remotePlayers = new Map()
    const snowmen = new Map()
    const groundWeapons = [] // { id, type, x, z, group, ringMat, phase }
    const powerups = []
    const rollingBoulders = [] // Launched giant rolling snowball weapons!

    let localScore = 0
    let localCombo = 0
    let lastHitAt = 0
    let hitstopTimer = 0
    let hitFlashAlpha = 0
    let shakeIntensity = 0
    let fovPunch = 0
    let zoomFactor = 1.0
    let powerupState = null
    let lastPowerupHudSync = 0
    let lastSkillHudSync = 0
    let lastRadarSync = 0
    let lastKoHud = 0
    let feverEndAt = 0
    let nextFeverAt = 34
    let nextDropAt = 6.0
    let nextWeaponSpawnAt = 0.8
    let nextNpcCheckAt = 13.0
    let lastFireworkAt = 0
    let lastBuildActionAt = 0
    let npcCounter = 0

    // Sky Mystery Gift Geometry
    const chuteGeo = new T.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)
    const beaconGeo = new T.RingGeometry(0.75, 1.15, 24)
    const ropeGeo = new T.BufferGeometry().setFromPoints([
      new T.Vector3(-0.7, 1.9, 0), new T.Vector3(0, 0.55, 0),
      new T.Vector3(0.7, 1.9, 0), new T.Vector3(0, 0.55, 0),
    ])
    const ropeMat = new T.LineBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.72 })

    // Multi-Stack Custom Snowman Builder State (1..7 stacked balls + 14 live decos!)
    const buildState = {
      step: 0, radius: 0.48, base: null, balls: [], livePreview: null,
    }
    const rollingMat = createFluffySnowMaterial()
    const rollingBall = new T.Mesh(new T.IcosahedronGeometry(1, 2), rollingMat)
    rollingBall.castShadow = true
    rollingBall.visible = false
    scene.add(rollingBall)

    const createSnowmanHpSprite = (hpVal, maxHpVal, isMine) => {
      const c = document.createElement('canvas')
      c.width = 256; c.height = 42
      const ctx = c.getContext('2d')
      const tex = new T.CanvasTexture(c)
      tex.colorSpace = T.SRGBColorSpace
      const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
      const sp = new T.Sprite(mat)
      sp.scale.set(1.85, 0.3, 1)
      sp.visible = false
      const draw = (v, m, mine) => {
        ctx.clearRect(0, 0, 256, 42)
        ctx.fillStyle = 'rgba(250,246,230,0.95)'
        ctx.beginPath(); ctx.roundRect(4, 4, 248, 34, 17); ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3; ctx.stroke()
        const pct = Math.max(0, Math.min(1, v / Math.max(1, m)))
        ctx.fillStyle = '#e5dac0'
        ctx.beginPath(); ctx.roundRect(12, 11, 232, 20, 10); ctx.fill()
        if (pct > 0) {
          ctx.fillStyle = mine ? (pct > 0.35 ? '#19c8b9' : '#f7cd67') : '#ef6d66'
          ctx.beginPath(); ctx.roundRect(12, 11, Math.max(14, 232 * pct), 20, 10); ctx.fill()
        }
        tex.needsUpdate = true
      }
      draw(hpVal, maxHpVal, isMine)
      return { sp, mat, tex, draw, lastInt: Math.round(hpVal) }
    }

    const toggleDisguiseOnActor = (actor, on, decos = activeDecosRef.current, { isLocal = false, silent = false } = {}) => {
      if (!actor) return
      const next = Boolean(on) && actor.koTimer <= 0
      actor.disguised = next
      if (actor.disguiseMesh) {
        actor.char.root.remove(actor.disguiseMesh.root)
        actor.disguiseMesh = null
      }
      if (next) {
        const sm = buildCustomSnowman({
          balls: [0.76, 0.54, 0.38], decos, scale: 0.94, rot: 0, ghost: false,
        })
        actor.char.root.add(sm.root)
        actor.disguiseMesh = sm
        actor.disguiseDecosKey = decos.join(',')
        if (actor.char.bodyPivot) actor.char.bodyPivot.visible = false
        if (actor.char.labelSprite) actor.char.labelSprite.visible = isLocal ? false : false
        if (actor.char.hpBar) actor.char.hpBar.visible = false
      } else {
        if (actor.char.bodyPivot) actor.char.bodyPivot.visible = true
        if (actor.char.labelSprite) actor.char.labelSprite.visible = true
      }
      if (!silent) {
        spawnBurst(actor.x, 0.9, actor.z, 18, 4.8, 'snow')
        spawnShockwave(actor.x, 0.25, actor.z, '#e8f7ff', 2.4, true)
        snowAudio.playDisguise(next)
      }
      if (isLocal) {
        setDisguised(next)
        if (!silent) {
          snowAudio.playAnimalese(next ? '躲好啦!' : '被发现', next ? 1.2 : 0.95)
          showToast(next ? '☃️ 已伪装成雪人！靠近偷袭暴击' : '解除雪人伪装')
        }
      }
    }

    const setWeaponOnActor = (actor, weaponType, syncHud = false) => {
      actor.weapon = weaponType ? { type: weaponType, ammo: weaponType.ammo } : null
      actor.char?.setWeaponVisual?.(weaponType || null)
      if (syncHud && actor === localPlayer) {
        setWeaponHud(weaponType ? {
          id: weaponType.id, label: weaponType.label, emoji: weaponType.emoji,
          color: weaponType.color, ammo: weaponType.ammo, maxAmmo: weaponType.ammo,
        } : null)
      }
    }

    const syncLocalWeaponHud = () => {
      if (!localPlayer) return
      const w = localPlayer.weapon
      setWeaponHud(w ? {
        id: w.type.id, label: w.type.label, emoji: w.type.emoji,
        color: w.type.color, ammo: w.ammo, maxAmmo: w.type.ammo,
      } : null)
    }

    const spawnGroundWeapon = (forcedSpot = null, forcedType = null) => {
      if (!assets || groundWeapons.length >= MAX_GROUND_WEAPONS) return
      const type = forcedType || pick(WEAPON_TYPES)
      let wx = forcedSpot?.x ?? 0
      let wz = forcedSpot?.z ?? 16
      if (!forcedSpot) {
        for (let attempt = 0; attempt < 22; attempt++) {
          const a = rand(0, Math.PI * 2)
          const d = rand(10.5, 32.0)
          const cx = Math.cos(a) * d
          const cz = Math.sin(a) * d
          if (isOnPond(cx, cz)) continue
          const res = resolveWithProps(cx, cz, 1.0)
          if (Math.hypot(res.x - cx, res.z - cz) < 0.2) { wx = cx; wz = cz; break }
        }
      }
      const group = new T.Group()
      group.position.set(wx, 0, wz)

      const propMesh = instantiateProp(assets, type.prop, { targetHeight: 0.92 })
      if (type.id === 'candy-hammer') propMesh.rotation.z = -0.35
      propMesh.position.y = 0.45
      group.add(propMesh)

      const halo = new T.Sprite(new T.SpriteMaterial({
        map: warmGlowTex, color: type.color, transparent: true, opacity: 0.85,
        depthWrite: false, blending: T.AdditiveBlending,
      }))
      halo.scale.set(2.4, 2.4, 1)
      halo.position.y = 0.72
      group.add(halo)

      const ringMat = new T.MeshBasicMaterial({
        color: type.color, side: T.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false,
      })
      const ring = new T.Mesh(beaconGeo, ringMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.05
      group.add(ring)

      scene.add(group)
      groundWeapons.push({ id: makeId('wp'), type, x: wx, z: wz, group, propMesh, ring, ringMat, haloMat: halo.material, phase: rand(0, 6.28) })
    }

    const spawnPowerupDrop = () => {
      if (!assets || powerups.length >= 3) return
      const type = pick(POWERUP_TYPES)
      let dx = 0; let dz = 11
      for (let attempt = 0; attempt < 20; attempt++) {
        const a = rand(0, Math.PI * 2)
        const d = rand(10.0, 28.0)
        const cx = Math.cos(a) * d
        const cz = Math.sin(a) * d
        if (isOnPond(cx, cz)) continue
        const res = resolveWithProps(cx, cz, 0.85)
        if (Math.hypot(res.x - cx, res.z - cz) < 0.18) { dx = cx; dz = cz; break }
      }
      const box = new T.Group()
      box.add(instantiateProp(assets, pick(['present-a-cube', 'present-b-cube', 'present-b-round']), { targetHeight: 0.88 }))
      const haloMat = new T.SpriteMaterial({
        map: warmGlowTex, color: type.color, transparent: true, opacity: 0.88,
        depthWrite: false, blending: T.AdditiveBlending,
      })
      const halo = new T.Sprite(haloMat)
      halo.scale.set(2.8, 2.8, 1); halo.position.y = 0.55
      box.add(halo)
      const chute = new T.Mesh(chuteGeo, new T.MeshStandardMaterial({
        color: type.color, roughness: 0.55, side: T.DoubleSide, transparent: true, opacity: 0.9,
      }))
      chute.position.y = 1.9
      const ropes = new T.LineSegments(ropeGeo, ropeMat)
      box.add(chute, ropes)
      const beaconMat = new T.MeshBasicMaterial({
        color: type.color, side: T.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false,
      })
      const beacon = new T.Mesh(beaconGeo, beaconMat)
      beacon.rotation.x = -Math.PI / 2; beacon.position.set(dx, 0.05, dz)
      scene.add(beacon)
      box.position.set(dx, 14.0, dz)
      scene.add(box)
      powerups.push({
        id: makeId('pu'), type, x: dx, y: 14.0, z: dz, landed: false,
        box, chute, ropes, beacon, beaconMat, haloMat, life: 26,
      })
      showToast(`🎁 ${type.emoji} ${type.label} 空降`)
    }

    const addSnowman = (data) => {
      if (!assets || snowmen.has(data.id)) return
      if (snowmen.size >= MAX_SNOWMEN) {
        const firstKey = snowmen.keys().next().value
        const old = snowmen.get(firstKey)
        if (old) {
          scene.remove(old.obj.root)
          if (old.hpUi) { old.hpUi.tex.dispose(); old.hpUi.mat.dispose() }
        }
        snowmen.delete(firstKey)
      }
      const isSeed = String(data.id).startsWith('seed-sm-')
      const balls = Array.isArray(data.balls) && data.balls.length > 0 ? data.balls : [0.82, 0.58, 0.42]
      const decos = Array.isArray(data.decos) ? data.decos : DEFAULT_SNOWMAN_DECOS
      const obj = isSeed
        ? createKenneySnowman(assets, { x: data.x, z: data.z, scale: data.scale ?? 1, rot: data.rot ?? rand(-0.6, 0.6) })
        : buildCustomSnowman({ balls, decos, scale: data.scale ?? 1, rot: data.rot ?? rand(-0.6, 0.6), ghost: false })
      if (isSeed) { obj.ballCount = 3; obj.topY = 2.45 * (data.scale ?? 1) }
      obj.wobbleVel = 0; obj.wobbleAngle = 0; obj.hitDirX = 1; obj.hitDirZ = 0

      const ownerId = data.ownerId || (isSeed ? 'village' : localIdRef.current)
      const isMine = ownerId === localIdRef.current
      const maxHp = isSeed ? 180 : 80 + balls.length * 35
      const hpVal = typeof data.hp === 'number' ? data.hp : maxHp
      const hpUi = createSnowmanHpSprite(hpVal, maxHp, isMine)
      hpUi.sp.position.set(0, (obj.topY || 2.5) + 0.42, 0)
      obj.root.add(hpUi.sp)

      scene.add(obj.root)
      snowmen.set(data.id, {
        data: { ...data, ownerId, balls, decos },
        obj,
        ownerId,
        isMine,
        isSeed,
        hp: hpVal,
        maxHp,
        hpUi,
        nextShot: rand(1.6, 3.2),
        healSparkTick: 0,
      })
      setSnowmanCount(snowmen.size)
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
      const idx = list.findIndex((e) => e.isSelf)
      setMyRank(idx >= 0 ? idx + 1 : 1)
      setLeaderboard(list)
    }

    const spawnOneNpc = (announce = false) => {
      if (!assets) return null
      const idx = npcCounter++
      const ang = rand(0, Math.PI * 2)
      const dist = announce ? rand(42, 48) : rand(12.5, 29.0)
      const safe = resolveWithProps(Math.cos(ang) * dist, Math.sin(ang) * dist, 0.7)
      const charIdx = idx % CHAR_OPTIONS.length
      const name = AI_NAMES[idx % AI_NAMES.length]
      const ent = initActor({
        id: `ai-${idx}`, name, charIdx, score: 0,
        x: safe.x, z: safe.z, y: 0, rot: rand(0, Math.PI * 2),
        targetX: rand(-26, 26), targetZ: rand(-26, 26),
        nextThink: rand(0.6, 2.8), nextThrow: rand(1.6, 4.4), nextSkill: rand(5.0, 12.0),
        hitTimer: 0, spinTimer: 0, stepDist: 0, emoteTimer: 0,
        char: createKenneyCharacter(assets, charIdx, name, { isSelf: false, isReal: false }),
      })
      ent.char.root.position.set(ent.x, 0, ent.z)
      scene.add(ent.char.root)
      aiKids.push(ent)
      setAiCountState(aiKids.length)
      if (announce) showToast(`❄️ ${name} 加入雪村`)
      rebuildLeaderboard()
      return ent
    }

    const applyKnockback = (tgt, dirX, dirZ, strength, liftY, {
      isMega = false, isDomino = false, isTrain = false, isSteamroll = false,
      ownerId = null, isLocalShooter = false, sync = false, dmg = 0, weaponKind = '',
    } = {}) => {
      if (!tgt || tgt.koTimer > 0) return false
      const dLen = Math.hypot(dirX, dirZ) || 1
      const ux = dirX / dLen
      const uz = dirZ / dLen

      // Ice-Crystal Shield blocks damage & reflects knockback!
      if (tgt.shieldTimer > 0) {
        spawnShockwave(tgt.x, tgt.y + 1.0, tgt.z, '#8ee6ff', 2.4, false)
        spawnBurst(tgt.x, tgt.y + 1.0, tgt.z, 12, 5.0, 'ice')
        snowAudio.playBounce()
        spawnPopup(tgt.x, tgt.y + 2.2, tgt.z, '🛡️ 格挡!', '#8ee6ff')
        return false
      }

      if (dmg > 0) {
        if (tgt.disguised) toggleDisguiseOnActor(tgt, false, activeDecosRef.current, { isLocal: tgt === localPlayer, silent: false })
        tgt.hp = Math.max(0, tgt.hp - dmg)
        tgt.char?.setHp?.(tgt.hp, MAX_HP)
        if (tgt === localPlayer) setHp(Math.round(tgt.hp))
      }

      const fullKnockdown = isMega || isDomino || isTrain || isSteamroll || tgt.stumbleTimer > 0 || tgt.knockState !== 'none' || tgt.hp <= 0
      tgt.stumbleTimer = 2.4
      tgt.vx = ux * strength
      tgt.vz = uz * strength
      tgt.vy = Math.max(tgt.vy || 0, liftY)
      tgt.y = Math.max(tgt.y, 0.05)
      tgt.rot = Math.atan2(-ux, -uz)
      tgt.squash = fullKnockdown ? 0.65 : 0.78
      tgt.squashVel = 0
      tgt.dominoOwner = isLocalShooter ? localIdRef.current : ownerId
      tgt.dominoHitSet = new Set([tgt.id])

      if (tgt === localPlayer && charging) {
        charging = false
        localPlayer.char.chargeBall.visible = false
        setChargePct(0)
      }

      if (fullKnockdown) {
        tgt.knockState = 'airborne'
        tgt.knockTimer = isMega || isTrain || isSteamroll ? 1.55 : 1.05
        tgt.tiltX = -0.35
        tgt.char.playAnim('fall', { loop: true, speed: 1.5, fade: 0.06 })
        if (tgt.char.dizzyGroup) tgt.char.dizzyGroup.visible = true
      } else {
        tgt.knockState = 'sliding'
        tgt.knockTimer = 0.48
        tgt.tiltX = -0.45
        tgt.char.playAnim('emote-no', { loop: false, speed: 1.8, fade: 0.06 })
      }

      spawnImpactCone(tgt.x + ux * 0.25, tgt.y + 1.05, tgt.z + uz * 0.25, ux, uz, fullKnockdown ? 22 : 12, fullKnockdown ? 8.2 : 5.4, isMega || isSteamroll ? 'gold' : 'snow')
      spawnShockwave(tgt.x, tgt.y + 1.05, tgt.z, isSteamroll ? '#7be0c0' : isMega ? '#ffcf6b' : '#dcf4ff', fullKnockdown ? 3.2 : 1.9, false)

      if (isTrain) snowAudio.playTrainBump()
      else if (isSteamroll) snowAudio.playSteamroll()
      else if (weaponKind) snowAudio.playWeaponHit(weaponKind)
      else if (fullKnockdown) snowAudio.playKnockdown(isMega)
      else snowAudio.playHit(false, 1)

      if (isLocalShooter || (localPlayer && tgt.id === localPlayer.id)) {
        hitstopTimer = Math.max(hitstopTimer, fullKnockdown ? 0.05 : 0.026)
        shakeIntensity = Math.min(0.95, shakeIntensity + (isMega || isTrain || isSteamroll ? 0.62 : fullKnockdown ? 0.42 : 0.22))
        fovPunch = Math.max(fovPunch, isMega || isTrain || isSteamroll ? 2.8 : fullKnockdown ? 1.8 : 0.7)
        if (localPlayer && tgt.id === localPlayer.id) {
          triggerHitFlash(isTrain ? 'rgba(255,190,95,0.48)' : isMega || isSteamroll ? 'rgba(255,125,115,0.45)' : 'rgba(180,232,255,0.4)')
        }
      }

      // Trigger hilarious KO when HP hits 0!
      if (dmg > 0 && tgt.hp <= 0) {
        tgt.koTimer = 2.8
        tgt.char.root.visible = true
        spawnBurst(tgt.x, 1.2, tgt.z, 30, 7.6, 'gold')
        spawnFirework(tgt.x, 2.5, tgt.z)
        snowAudio.playKo()
        if (tgt === localPlayer) {
          setKoTimer(2.8)
          showToast('💫 雪条归零！即将复活')
        } else if (isLocalShooter) {
          const pts = (elapsed < feverEndAt ? 2 : 1) * 5
          localScore += pts
          setScore(localScore)
          rebuildLeaderboard()
          spawnPopup(tgt.x, 2.75, tgt.z, `KO +${pts}!`, '#ff998f')
        }
      }

      if (sync) {
        net.sendEvent({
          type: 'knock', targetId: tgt.id, dirX: ux, dirZ: uz, strength, liftY,
          isMega, isDomino, isTrain, isSteamroll, dmg, weaponKind,
        })
      }
      return true
    }

    const triggerAoE = (cx, cz, radius, dmg, strength, liftY, { ownerId, isLocal, tone = 'ice', color = '#8ee6ff', label = '' }) => {
      spawnShockwave(cx, 0.22, cz, color, radius * 1.45, true)
      spawnBurst(cx, 0.7, cz, 26, 7.2, tone)
      const allActors = [...(localPlayer ? [localPlayer] : []), ...remotePlayers.values(), ...aiKids]
      for (const tgt of allActors) {
        if (tgt.id === ownerId || tgt.koTimer > 0) continue
        const dx = tgt.x - cx
        const dz = tgt.z - cz
        const d = Math.hypot(dx, dz)
        if (d < radius) {
          const ux = d > 0.01 ? dx / d : rand(-1, 1)
          const uz = d > 0.01 ? dz / d : rand(-1, 1)
          const hit = applyKnockback(tgt, ux, uz, strength, liftY, {
            isMega: true, ownerId, isLocalShooter: isLocal, sync: isLocal, dmg,
          })
          if (hit && isLocal && tgt.hp > 0) {
            const pts = elapsed < feverEndAt ? 4 : 2
            localScore += pts
            setScore(localScore)
            rebuildLeaderboard()
            if (label) spawnPopup(tgt.x, 2.5, tgt.z, `${label} +${pts}`, color)
          }
        }
      }
    }

    const executeSkill = (actor, skillId, { isLocal = false, remote = false } = {}) => {
      if (!actor || actor.koTimer > 0) return
      const dirX = Math.sin(actor.rot)
      const dirZ = Math.cos(actor.rot)
      if (!remote) snowAudio.playSkill(skillId)

      if (skillId === 'dash') {
        actor.dashTimer = 0.42
        actor.dashDirX = dirX
        actor.dashDirZ = dirZ
        spawnBurst(actor.x, 0.6, actor.z, 14, 4.5, 'pink')
        if (isLocal) spawnPopup(actor.x, 2.2, actor.z, '💨 冲刺!', '#f2786d')
      } else if (skillId === 'heal') {
        actor.hp = Math.min(MAX_HP, actor.hp + 48)
        actor.speedBuffTimer = 3.0
        actor.char?.setHp?.(actor.hp, MAX_HP, { forceShow: true })
        if (isLocal) { setHp(Math.round(actor.hp)); spawnPopup(actor.x, 2.2, actor.z, '🍵 +48', '#5cc5a4') }
        spawnShockwave(actor.x, 0.2, actor.z, '#7be0c0', 3.4, true)
        spawnBurst(actor.x, 0.9, actor.z, 18, 4.0, 'mint')
      } else if (skillId === 'nova') {
        triggerAoE(actor.x, actor.z, 7.6, 30, 12.2, 5.2, {
          ownerId: actor.id, isLocal, tone: 'ice', color: '#8ee6ff', label: '❄️ 冰霜',
        })
      } else if (skillId === 'star-rain') {
        actor.char.playAnim('interact-right', { loop: false, speed: 1.8 })
        for (const angOff of [-0.42, -0.21, 0, 0.21, 0.42]) {
          const c = Math.cos(angOff); const s = Math.sin(angOff)
          const vx = (dirX * c - dirZ * s) * 24
          const vz = (dirX * s + dirZ * c) * 24
          spawnProjectile({
            ownerId: actor.id, isLocal, x: actor.x + dirX * 0.6, y: 1.25, z: actor.z + dirZ * 0.6,
            vx, vy: 3.4, vz, radius: 0.24, mega: false, style: 'triple', damage: 22, kind: 'spread',
          })
        }
        spawnBurst(actor.x, 1.3, actor.z, 16, 4.2, 'purple')
      } else if (skillId === 'shield') {
        actor.shieldTimer = 3.8
        if (actor.char?.shieldMesh) actor.char.shieldMesh.visible = true
        spawnShockwave(actor.x, 1.0, actor.z, '#8ee6ff', 2.4, false)
        if (isLocal) spawnPopup(actor.x, 2.2, actor.z, '🛡️ 护盾!', '#6cb2f2')
      } else if (skillId === 'giant-ball') {
        actor.char.playAnim('interact-right', { loop: false, speed: 1.5 })
        spawnProjectile({
          ownerId: actor.id, isLocal, x: actor.x + dirX * 0.85, y: 1.35, z: actor.z + dirZ * 0.85,
          vx: dirX * 20.5, vy: 4.2, vz: dirZ * 20.5, radius: 0.62, mega: true, damage: 45, kind: 'snow', pierce: true,
        })
        spawnBurst(actor.x, 1.1, actor.z, 16, 4.8, 'gold')
      } else if (skillId === 'blink') {
        triggerAoE(actor.x, actor.z, 5.2, 26, 9.6, 4.2, {
          ownerId: actor.id, isLocal, tone: 'ice', color: '#8ee6ff', label: '🌫️ 雪雾',
        })
        const dest = resolveWithProps(actor.x + dirX * 9.5, actor.z + dirZ * 9.5, 0.56)
        actor.x = dest.x; actor.z = dest.z
        actor.char.root.position.set(actor.x, actor.y, actor.z)
        spawnBurst(actor.x, 1.0, actor.z, 18, 4.6, 'ice')
      } else if (skillId === 'slam') {
        actor.vy = 6.2; actor.y = 0.08
        triggerAoE(actor.x, actor.z, 8.2, 36, 13.8, 6.8, {
          ownerId: actor.id, isLocal, tone: 'gold', color: '#f8d262', label: '💥 震地',
        })
        if (isLocal) { shakeIntensity = Math.max(shakeIntensity, 0.72); fovPunch = 2.6 }
      }

      if (isLocal && !remote) {
        net.sendEvent({ type: 'skill', skillId, x: actor.x, z: actor.z, rot: actor.rot })
      }
    }

    const triggerLocalSkill = () => {
      if (!localPlayer || localPlayer.koTimer > 0 || localPlayer.skillCd > 0) return
      const sk = getCharSkill(profileRef.current.charIdx)
      localPlayer.skillCd = sk.cd
      setSkillHud({ ...sk, rem: sk.cd })
      executeSkill(localPlayer, sk.id, { isLocal: true })
    }

    // --- Multiplayer Dual-Transport (Auto-Join Shared Plaza + Full State Sync!) ---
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
      onPeerJoinSync: () => {
        const built = []
        for (const sm of snowmen.values()) {
          if (!String(sm.data.id).startsWith('seed-sm-')) {
            built.push({ ...sm.data, hp: sm.hp })
          }
        }
        if (built.length > 0) net.sendEvent({ type: 'sync-snowmen', list: built })
      },
      onPeerState: (id, st) => {
        if (!assets) return
        let rp = remotePlayers.get(id)
        if (!rp) {
          rp = initActor({
            id, x: st.x ?? 0, z: st.z ?? 11, y: st.y ?? 0, rot: st.rot ?? 0,
            tx: st.x ?? 0, tz: st.z ?? 11, ty: st.y ?? 0, trot: st.rot ?? 0,
            name: st.name || '雪友', charIdx: st.charIdx ?? 0, score: st.score ?? 0,
            hitTimer: 0, spinTimer: 0, stepDist: 0, emoteTimer: 0,
            char: createKenneyCharacter(assets, st.charIdx ?? 0, st.name || '雪友', { isSelf: false, isReal: true }),
          })
          rp.char.root.position.set(rp.x, rp.y, rp.z)
          scene.add(rp.char.root)
          remotePlayers.set(id, rp)
          showToast(`❄️ ${rp.name} 加入了雪村！`)
          snowAudio.playAnimalese(`你好${rp.name}`, 1.15)
          rebuildLeaderboard()
        }
        rp.tx = st.x ?? rp.tx
        rp.tz = st.z ?? rp.tz
        rp.ty = st.y ?? 0
        rp.trot = st.rot ?? rp.trot
        rp.score = st.score ?? rp.score
        if (typeof st.disguised === 'boolean' && (st.disguised !== rp.disguised || (st.disguised && Array.isArray(st.decos) && st.decos.join(',') !== rp.disguiseDecosKey))) {
          toggleDisguiseOnActor(rp, st.disguised, Array.isArray(st.decos) ? st.decos : DEFAULT_SNOWMAN_DECOS, { isLocal: false, silent: true })
        }
        if (typeof st.hp === 'number') {
          rp.hp = st.hp
          rp.char.setHp(rp.hp, MAX_HP)
        }
        if (typeof st.weaponId === 'string' && st.weaponId !== (rp.weaponId || '')) {
          rp.weaponId = st.weaponId
          const wType = st.weaponId ? (WEAPON_TYPES.find((w) => w.id === st.weaponId) || null) : null
          rp.char.setWeaponVisual?.(wType)
        }
        if (st.name && st.name !== rp.name) { rp.name = st.name; rp.char.setLabel(rp.name) }
      },
      onEvent: (evt) => {
        if (evt.type === 'throw') {
          spawnProjectile({
            ownerId: evt.senderId, isLocal: false,
            x: evt.x, y: evt.y, z: evt.z, vx: evt.vx, vy: evt.vy, vz: evt.vz,
            radius: evt.radius || 0.22, mega: Boolean(evt.mega), style: evt.style || 'normal',
            damage: evt.damage || 18, kind: evt.kind || 'snow', aoe: evt.aoe || 0,
            bouncesLeft: evt.bouncesLeft || 0, fuse: evt.fuse || 0, pierce: Boolean(evt.pierce),
          })
          remotePlayers.get(evt.senderId)?.char.playAnim('interact-right', { loop: false, speed: 1.5 })
        } else if (evt.type === 'skill') {
          const rp = remotePlayers.get(evt.senderId)
          if (rp) {
            rp.rot = evt.rot ?? rp.rot
            executeSkill(rp, evt.skillId, { isLocal: false, remote: true })
          }
        } else if (evt.type === 'snowman' && evt.data) {
          addSnowman(evt.data)
          spawnBurst(evt.data.x, 1.6, evt.data.z, 22, 5.4, 'gold')
          snowAudio.playVictory()
        } else if (evt.type === 'sync-snowmen' && Array.isArray(evt.list)) {
          evt.list.forEach((s) => { if (s?.id && !snowmen.has(s.id)) addSnowman(s) })
        } else if (evt.type === 'knock') {
          const allTargets = [...aiKids, ...Array.from(remotePlayers.values()), ...(localPlayer ? [localPlayer] : [])]
          const tgt = allTargets.find((c) => c.id === evt.targetId)
          if (tgt) {
            applyKnockback(tgt, evt.dirX, evt.dirZ, evt.strength || 10, evt.liftY || 4.2, {
              isMega: Boolean(evt.isMega), isDomino: Boolean(evt.isDomino), isTrain: Boolean(evt.isTrain),
              isSteamroll: Boolean(evt.isSteamroll), ownerId: evt.senderId, sync: false,
              dmg: evt.dmg || 0, weaponKind: evt.weaponKind || '',
            })
          }
        } else if (evt.type === 'emote') {
          const rp = remotePlayers.get(evt.senderId)
          if (rp) {
            rp.char.setLabel(rp.name, evt.text)
            rp.char.playAnim('emote-yes', { loop: false, speed: 1.2 })
            rp.emoteTimer = 3.0
            snowAudio.playAnimalese(evt.text, 1.18)
          }
        } else if (evt.type === 'sm-repair' && snowmen.has(evt.id)) {
          const sm = snowmen.get(evt.id)
          sm.hp = Math.min(sm.maxHp, evt.hp ?? sm.hp + 28)
          sm.hpUi.draw(sm.hp, sm.maxHp, sm.isMine); sm.hpUi.sp.visible = sm.hp < sm.maxHp
          sm.obj.wobbleVel = (sm.obj.wobbleVel || 0) + 5.2
          spawnBurst(sm.data.x, 1.4, sm.data.z, 10, 3.6, 'mint')
        } else if (evt.type === 'sm-damage' && snowmen.has(evt.id)) {
          const sm = snowmen.get(evt.id)
          if (typeof evt.hp === 'number') sm.hp = Math.max(0, Math.min(sm.maxHp, evt.hp))
          sm.hpUi.draw(sm.hp, sm.maxHp, sm.isMine); sm.hpUi.sp.visible = sm.hp < sm.maxHp
          sm.obj.wobbleVel = (sm.obj.wobbleVel || 0) + 4.4
          spawnBurst(sm.data.x, 1.35, sm.data.z, 7, 3.2, 'snow')
        } else if (evt.type === 'sm-destroy' && snowmen.has(evt.id)) {
          const sm = snowmen.get(evt.id)
          spawnBurst(sm.data.x, 1.5, sm.data.z, 26, 6.2, 'snow')
          scene.remove(sm.obj.root); sm.hpUi.tex.dispose(); sm.hpUi.mat.dispose()
          snowmen.delete(evt.id); setSnowmanCount(snowmen.size)
        }
      },
    })

    // --- Input, Ballistics & Weapon Fire ---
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
      const dist = Math.max(2.6, Math.min(28, rawDist))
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

    const launchRollingBoulder = () => {
      if (!localPlayer || (buildState.step !== 1 && buildState.step !== 2)) return false
      const r = Math.max(0.65, buildState.radius)
      const dirX = Math.sin(localPlayer.rot)
      const dirZ = Math.cos(localPlayer.rot)
      const bx = localPlayer.x + dirX * (r + 1.0)
      const bz = localPlayer.z + dirZ * (r + 1.0)
      const mesh = new T.Mesh(new T.IcosahedronGeometry(r, 1), rollingMat)
      mesh.position.set(bx, r * 0.85, bz)
      mesh.castShadow = true
      scene.add(mesh)
      rollingBoulders.push({
        ownerId: localPlayer.id, isLocal: true, x: bx, z: bz, vx: dirX * 15.5, vz: dirZ * 15.5,
        r, mesh, life: 2.2, hitIds: new Set(),
      })
      clearBuildPreview()
      localPlayer.char.playAnim('interact-right', { loop: false, speed: 1.6 })
      snowAudio.playSteamroll()
      spawnPopup(bx, 1.9, bz, '⛄ 巨球滚滚!', '#7be0c0')
      return true
    }

    const fireFromActor = (actor, targetX, targetZ, charge = 0, isLocal = false) => {
      if (!actor || actor.koTimer > 0) return
      const dx = targetX - actor.x
      const dz = targetZ - actor.z
      const rawDist = Math.hypot(dx, dz)
      const dirX = rawDist > 0.01 ? dx / rawDist : Math.sin(actor.rot)
      const dirZ = rawDist > 0.01 ? dz / rawDist : Math.cos(actor.rot)
      actor.rot = Math.atan2(dirX, dirZ)

      // Check equipped collectible weapon first!
      const w = actor.weapon
      if (w && w.ammo > 0) {
        const wt = w.type
        w.ammo -= 1
        if (isLocal) syncLocalWeaponHud()
        actor.char.playAnim(wt.kind === 'melee' ? 'attack-melee-right' : 'interact-right', { loop: false, speed: 1.9 })

        if (wt.kind === 'melee') {
          snowAudio.playWeaponHit('melee')
          const cx = actor.x + dirX * 1.9
          const cz = actor.z + dirZ * 1.9
          spawnShockwave(cx, 0.85, cz, wt.color, 3.6, true)
          spawnImpactCone(cx, 0.9, cz, dirX, dirZ, 18, 7.6, 'pink')
          const targets = [...(localPlayer ? [localPlayer] : []), ...remotePlayers.values(), ...aiKids]
          for (const tgt of targets) {
            if (tgt.id === actor.id || tgt.koTimer > 0) continue
            const tx = tgt.x - actor.x; const tz = tgt.z - actor.z
            const dist = Math.hypot(tx, tz)
            if (dist < wt.range + 0.6) {
              const dot = (tx * dirX + tz * dirZ) / Math.max(0.01, dist)
              if (dot > 0.1 || dist < 1.5) {
                const hit = applyKnockback(tgt, dirX, dirZ, 14.5, 5.8, {
                  isMega: true, ownerId: actor.id, isLocalShooter: isLocal, sync: isLocal,
                  dmg: wt.damage, weaponKind: 'melee',
                })
                if (hit && isLocal && tgt.hp > 0) {
                  localScore += elapsed < feverEndAt ? 4 : 2
                  setScore(localScore); rebuildLeaderboard()
                  spawnPopup(tgt.x, 2.5, tgt.z, `🍭 重击 -${wt.damage}!`, '#ff998f')
                }
              }
            }
          }
        } else if (wt.kind === 'spread') {
          snowAudio.playWeaponHit('spread')
          for (const angOff of [-0.18, 0, 0.18]) {
            const c = Math.cos(angOff); const s = Math.sin(angOff)
            const vx = (dirX * c - dirZ * s) * 25
            const vz = (dirX * s + dirZ * c) * 25
            spawnProjectile({
              ownerId: actor.id, isLocal, x: actor.x + dirX * 0.6, y: 1.25, z: actor.z + dirZ * 0.6,
              vx, vy: 2.2, vz, radius: 0.22, mega: false, style: 'triple', damage: wt.damage, kind: 'spread',
            })
            if (isLocal) net.sendEvent({ type: 'throw', x: actor.x + dirX * 0.6, y: 1.25, z: actor.z + dirZ * 0.6, vx, vy: 2.2, vz, radius: 0.22, damage: wt.damage, kind: 'spread', style: 'triple' })
          }
        } else if (wt.kind === 'cannon') {
          snowAudio.playWeaponHit('cannon')
          const b = isLocal ? computeBallistics(targetX, targetZ, 0.7, true) : { startX0: actor.x + dirX * 0.6, startY0: 1.35, startZ0: actor.z + dirZ * 0.6, vx: dirX * 19, vy: 6.2, vz: dirZ * 19, radius: 0.42 }
          spawnProjectile({
            ownerId: actor.id, isLocal, x: b.startX0, y: b.startY0, z: b.startZ0,
            vx: b.vx, vy: b.vy, vz: b.vz, radius: 0.42, mega: true, damage: wt.damage, kind: 'cannon', aoe: 4.8,
          })
          if (isLocal) net.sendEvent({ type: 'throw', x: b.startX0, y: b.startY0, z: b.startZ0, vx: b.vx, vy: b.vy, vz: b.vz, radius: 0.42, mega: true, damage: wt.damage, kind: 'cannon', aoe: 4.8 })
        } else if (wt.kind === 'bomb') {
          snowAudio.playThrow(0.8)
          const b = isLocal ? computeBallistics(targetX, targetZ, 0.5, false) : { startX0: actor.x + dirX * 0.6, startY0: 1.3, startZ0: actor.z + dirZ * 0.6, vx: dirX * 15, vy: 6.8, vz: dirZ * 15 }
          spawnProjectile({
            ownerId: actor.id, isLocal, x: b.startX0, y: b.startY0, z: b.startZ0,
            vx: b.vx, vy: b.vy, vz: b.vz, radius: 0.36, mega: true, damage: wt.damage, kind: 'bomb', aoe: 5.4, bouncesLeft: 2, fuse: 1.0,
          })
          if (isLocal) net.sendEvent({ type: 'throw', x: b.startX0, y: b.startY0, z: b.startZ0, vx: b.vx, vy: b.vy, vz: b.vz, radius: 0.36, mega: true, damage: wt.damage, kind: 'bomb', aoe: 5.4, bouncesLeft: 2, fuse: 1.0 })
        }

        if (w.ammo <= 0) setWeaponOnActor(actor, null, isLocal)
        return
      }

      // Standard snowball throw (or powerup-enhanced!)
      const puId = isLocal ? (powerupState?.type?.id || '') : ''
      const forceMega = puId === 'mega'
      const style = puId === 'rapid' ? 'rapid' : puId === 'triple' ? 'triple' : forceMega ? 'mega' : 'normal'
      const b = computeBallistics(targetX, targetZ, charge, forceMega)
      const dmg = b.mega ? 36 : 18
      actor.char.playAnim('interact-right', { loop: false, speed: 1.75 })
      const angles = puId === 'triple' ? [-0.21, 0, 0.21] : [0]
      for (const angOff of angles) {
        const c = Math.cos(angOff); const s = Math.sin(angOff)
        const vx = b.vx * c - b.vz * s
        const vz = b.vx * s + b.vz * c
        spawnProjectile({
          ownerId: actor.id, isLocal, x: b.startX0, y: b.startY0, z: b.startZ0,
          vx, vy: b.vy, vz, radius: b.radius, mega: b.mega, style, damage: dmg, kind: 'snow',
        })
        if (isLocal) {
          net.sendEvent({ type: 'throw', x: b.startX0, y: b.startY0, z: b.startZ0, vx, vy: b.vy, vz, radius: b.radius, mega: b.mega, style, damage: dmg })
        }
      }
      if (isLocal) snowAudio.playThrow(forceMega ? 1 : charge)
    }

    const throwToward = (targetX, targetZ, charge = 0) => {
      if (!localPlayer || localPlayer.koTimer > 0) return
      if (localPlayer.disguised) {
        // Surprise AMBUSH attack from snowman disguise!
        toggleDisguiseOnActor(localPlayer, false, activeDecosRef.current, { isLocal: true, silent: true })
        snowAudio.playAmbush()
        snowAudio.playAnimalese('偷袭成功!', 1.25)
        spawnShockwave(localPlayer.x, 0.9, localPlayer.z, '#f7cd67', 3.4, true)
        spawnPopup(localPlayer.x, 2.35, localPlayer.z, '🎭 偷袭!', '#f7cd67')
        fireFromActor(localPlayer, targetX, targetZ, Math.max(0.75, charge), true)
        return
      }
      if (buildState.step === 1 && buildState.balls.length === 0) { launchRollingBoulder(); return }
      fireFromActor(localPlayer, targetX, targetZ, charge, true)
    }

    const autoThrowAtNearest = (charge = 0.3) => {
      if (!localPlayer || localPlayer.koTimer > 0) return
      if (!localPlayer.disguised && buildState.step === 1 && buildState.balls.length === 0) { launchRollingBoulder(); return }
      let best = null; let bestD = 999
      for (const c of [...aiKids, ...Array.from(remotePlayers.values())]) {
        if (c.koTimer > 0) continue
        const d = Math.hypot(c.x - localPlayer.x, c.z - localPlayer.z)
        if (d < bestD && d < 28) { bestD = d; best = c }
      }
      if (best) throwToward(best.x, best.z, charge)
      else throwToward(localPlayer.x + Math.sin(localPlayer.rot) * 10, localPlayer.z + Math.cos(localPlayer.rot) * 10, charge)
    }

    const refreshLivePreview = () => {
      if (buildState.livePreview) {
        scene.remove(buildState.livePreview.root)
        buildState.livePreview = null
      }
      if (!buildState.base || buildState.balls.length === 0) return
      const sm = buildCustomSnowman({
        balls: buildState.balls,
        decos: activeDecosRef.current,
        scale: 1.0,
        rot: Math.atan2(localPlayer.x - buildState.base.x, localPlayer.z - buildState.base.z),
        ghost: false,
      })
      sm.root.position.set(buildState.base.x, 0, buildState.base.z)
      scene.add(sm.root)
      buildState.livePreview = sm
    }

    const clearBuildPreview = () => {
      if (buildState.livePreview) { scene.remove(buildState.livePreview.root); buildState.livePreview = null }
      buildState.base = null
      buildState.balls = []
      rollingBall.visible = false
      buildState.step = 0
      setBuildStep(0)
      setStackCount(0)
    }

    const finishCustomSnowman = () => {
      if (!localPlayer || buildState.balls.length === 0 || !buildState.base) {
        clearBuildPreview()
        return
      }
      const ballsCopy = [...buildState.balls]
      const decosCopy = [...activeDecosRef.current]
      const data = {
        id: makeId('sm'),
        ownerId: localPlayer.id,
        x: buildState.base.x,
        z: buildState.base.z,
        balls: ballsCopy,
        decos: decosCopy,
        scale: 1.0,
        rot: Math.atan2(localPlayer.x - buildState.base.x, localPlayer.z - buildState.base.z),
      }
      clearBuildPreview()
      addSnowman(data)
      const bonus = (elapsed < feverEndAt ? 2 : 1) * (ballsCopy.length * 2 + decosCopy.length)
      localScore += bonus; setScore(localScore); rebuildLeaderboard()
      spawnPopup(data.x, 2.9, data.z, `⛄ ${ballsCopy.length}层雪人 +${bonus}!`, '#19c8b9')
      spawnFirework(data.x, 4.4, data.z)
      triggerAoE(data.x, data.z, 5.5, 25, 10.5, 4.8, {
        ownerId: localPlayer.id, isLocal: true, tone: 'ice', color: '#82d5bb', label: '⛄ 霜爆',
      })
      snowAudio.playStack(true); snowAudio.playVictory()
      snowAudio.playAnimalese('雪人堆好啦!', 1.22)
      net.sendEvent({ type: 'snowman', data })
      showToast(`⛄ ${ballsCopy.length} 层装饰雪人已部署！会攻击敌人并为你回血`)
    }

    const advanceBuildSnowman = () => {
      if (!localPlayer || localPlayer.koTimer > 0) return
      lastBuildActionAt = performance.now()
      if (buildState.step === 0) {
        buildState.step = 1
        buildState.balls = []
        buildState.radius = 0.56
        rollingBall.scale.setScalar(buildState.radius); rollingBall.visible = true
        setBuildStep(1); setStackCount(0)
        snowAudio.playStackBall(1)
        showToast('⛄ 滚雪球可碾压对手！按 B 放底座并继续叠高')
        return
      }
      if (buildState.balls.length >= MAX_SNOWMAN_STACK) {
        finishCustomSnowman()
        return
      }
      if (buildState.balls.length === 0) {
        const rBase = Math.max(0.76, Math.min(1.04, buildState.radius))
        const safe = resolveWithProps(localPlayer.x + Math.sin(localPlayer.rot) * (rBase + 1.1), localPlayer.z + Math.cos(localPlayer.rot) * (rBase + 1.1), rBase + 0.35)
        buildState.base = { x: safe.x, z: safe.z }
        buildState.balls = [rBase]
        const pdx = localPlayer.x - safe.x; const pdz = localPlayer.z - safe.z
        const pdist = Math.hypot(pdx, pdz)
        if (pdist < rBase + 0.95) {
          const ux = pdist > 0.01 ? pdx / pdist : -Math.sin(localPlayer.rot)
          const uz = pdist > 0.01 ? pdz / pdist : -Math.cos(localPlayer.rot)
          const pSafe = resolveWithProps(safe.x + ux * (rBase + 1.2), safe.z + uz * (rBase + 1.2), 0.55)
          localPlayer.x = pSafe.x; localPlayer.z = pSafe.z
        }
        buildState.radius = 0.44
        setStackCount(1)
        refreshLivePreview()
        spawnBurst(safe.x, rBase, safe.z, 12, 3.4)
        snowAudio.playStackBall(1)
      } else {
        const prevR = buildState.balls[buildState.balls.length - 1]
        const nextR = Math.max(0.3, Math.min(prevR * 0.92, Math.max(0.32, buildState.radius * 0.72)))
        buildState.balls.push(nextR)
        const cnt = buildState.balls.length
        buildState.radius = Math.max(0.36, nextR)
        setStackCount(cnt)
        refreshLivePreview()
        if (buildState.livePreview) buildState.livePreview.wobbleVel = 6.5
        spawnBurst(buildState.base.x, buildState.livePreview?.topY || 1.8, buildState.base.z, 12, 3.6, 'ice')
        snowAudio.playStackBall(cnt)
      }
    }

    const toggleDeco = (decoId) => {
      const def = SNOWMAN_DECOS.find((d) => d.id === decoId)
      if (!def) return
      snowAudio.playDeco()
      const cur = [...activeDecosRef.current]
      let next
      if (def.slot === 'hat' || def.slot === 'neck') {
        if (cur.includes(decoId)) next = cur.filter((id) => id !== decoId)
        else {
          const sameSlot = new Set(SNOWMAN_DECOS.filter((d) => d.slot === def.slot).map((d) => d.id))
          next = [...cur.filter((id) => !sameSlot.has(id)), decoId]
        }
      } else {
        next = cur.includes(decoId) ? cur.filter((id) => id !== decoId) : [...cur, decoId]
      }
      activeDecosRef.current = next
      setActiveDecos(next)
      if (buildState.livePreview) refreshLivePreview()
      if (localPlayer?.disguised) {
        toggleDisguiseOnActor(localPlayer, true, next, { isLocal: true, silent: true })
      }
    }

    const updateAim = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        pointerActive = true
        lastTargetX = hitPoint.x; lastTargetZ = hitPoint.z
        aimRing.position.set(hitPoint.x, 0.08, hitPoint.z)
        aimRing.visible = true
      }
    }

    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      const k = e.key.toLowerCase()
      keys.add(k)
      if (k === ' ' && localPlayer && localPlayer.y <= 0.02 && localPlayer.koTimer <= 0) {
        e.preventDefault()
        localPlayer.vy = 8.9
        localPlayer.char.playAnim('jump', { loop: false, speed: 1.25 })
        snowAudio.playJump()
      } else if (k === 'b') advanceBuildSnowman()
      else if (k === 'f') triggerLocalSkill()
      else if (k === 'g') apiRef.current?.toggleDisguise()
      else if (k === 'v') handleToggleDayMode()
      else if (['1', '2', '3', '4', '5', '6'].includes(k)) {
        const em = EMOTES[Number(k) - 1]
        if (em) apiRef.current?.sendEmote(em.emoji)
      }
    }
    const onKeyUp = (e) => keys.delete(e.key.toLowerCase())
    const dom = renderer.domElement
    const onPointerMove = (e) => {
      if (rightDrag) { camYaw -= (e.clientX - lastDragX) * 0.008; lastDragX = e.clientX }
      else updateAim(e.clientX, e.clientY)
    }
    const onPointerDown = (e) => {
      if (!localPlayer || localPlayer.koTimer > 0) return
      if (e.button === 2) { rightDrag = true; lastDragX = e.clientX; return }
      if (performance.now() - lastBuildActionAt < 180) return
      updateAim(e.clientX, e.clientY)
      charging = true; chargeStart = performance.now(); lastSentCharge = -1
      localPlayer.char.chargeBall.visible = true
    }
    const onPointerUp = (e) => {
      if (e.button === 2) { rightDrag = false; return }
      if (!charging || !localPlayer) return
      charging = false; localPlayer.char.chargeBall.visible = false
      const pct = Math.min(1, (performance.now() - chargeStart) / 650)
      setChargePct(0); lastSentCharge = -1
      updateAim(e.clientX, e.clientY)
      if (powerupState?.type?.id !== 'rapid' || pct < 0.18) {
        throwToward(lastTargetX, lastTargetZ, pct)
      }
    }
    const onWheel = (e) => { zoomFactor = Math.max(0.62, Math.min(1.48, zoomFactor + Math.sign(e.deltaY) * 0.08)) }
    const onContext = (e) => e.preventDefault()
    const onResize = () => {
      const w = container.clientWidth; const h = Math.max(1, container.clientHeight)
      camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h)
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
      finishSnowman: finishCustomSnowman,
      toggleDeco,
      toggleDisguise: () => {
        if (!localPlayer) return
        toggleDisguiseOnActor(localPlayer, !localPlayer.disguised, activeDecosRef.current, { isLocal: true })
      },
      cancelBuild: clearBuildPreview,
      skill: triggerLocalSkill,
      jump: () => {
        if (localPlayer && localPlayer.y <= 0.02 && localPlayer.koTimer <= 0) {
          localPlayer.vy = 8.9
          localPlayer.char.playAnim('jump', { loop: false, speed: 1.25 })
          snowAudio.playJump()
        }
      },
      throwBtn: () => autoThrowAtNearest(0.32),
      throwStart: () => {
        if (!localPlayer || localPlayer.koTimer > 0) return
        if (!localPlayer.disguised && buildState.step === 1 && buildState.balls.length === 0) { launchRollingBoulder(); return }
        charging = true; chargeStart = performance.now(); lastSentCharge = -1
        localPlayer.char.chargeBall.visible = true
      },
      throwEnd: () => {
        if (!charging || !localPlayer) return
        charging = false; localPlayer.char.chargeBall.visible = false
        const pct = Math.min(1, (performance.now() - chargeStart) / 650)
        setChargePct(0); lastSentCharge = -1
        autoThrowAtNearest(pct)
      },
      sendEmote: (text) => {
        if (!localPlayer) return
        snowAudio.playEmote()
        snowAudio.playAnimalese(text, 1.15)
        localPlayer.char.setLabel(profileRef.current.name, text)
        localPlayer.char.playAnim('emote-yes', { loop: false, speed: 1.2 })
        localPlayer.emoteTimer = 3.0
        net.sendEvent({ type: 'emote', text })
      },
      updateProfile: (p) => {
        if (!assets || !localPlayer) return
        const prevX = localPlayer.x; const prevZ = localPlayer.z; const prevRot = localPlayer.rot
        const prevWeapon = localPlayer.weapon
        const prevHp = localPlayer.hp
        scene.remove(localPlayer.char.root)
        localPlayer.char.dispose()
        localPlayer.char = createKenneyCharacter(assets, p.charIdx, p.name, { isSelf: true })
        localPlayer.char.root.position.set(prevX, localPlayer.y, prevZ)
        localPlayer.char.root.rotation.y = prevRot
        localPlayer.char.setHp(prevHp, MAX_HP)
        if (prevWeapon) localPlayer.char.setWeaponVisual(prevWeapon.type)
        scene.add(localPlayer.char.root)
        localPlayer.skillCd = 0
        setSkillHud({ ...getCharSkill(p.charIdx), rem: 0 })
        rebuildLeaderboard()
        net.sendState({
          x: localPlayer.x, z: localPlayer.z, y: localPlayer.y, rot: localPlayer.rot,
          name: p.name, charIdx: p.charIdx, score: localScore, hp: prevHp,
        }, true)
      },
    }

    // --- Load Cached Kenney CC0 3D Assets ---
    loadSnowAssets((pct) => {
      if (!disposed) setLoadingPct(Math.max(8, pct))
    }).then((loaded) => {
      if (disposed) return
      assets = loaded
      fadedTreeMat = new T.MeshStandardMaterial({
        map: assets.textures.holiday, roughness: 0.86, metalness: 0.04,
        transparent: true, opacity: 0.24, depthWrite: false, side: T.DoubleSide,
      })

      // Centerpiece Christmas Tree + Fairy Lights + Single Star Halo
      const treeH = 9.6
      scene.add(instantiateProp(assets, 'tree-decorated-snow', { targetHeight: treeH }))
      treeGlowLight = new T.PointLight('#ffd980', 42, 30, 1.4)
      treeGlowLight.position.set(0, 4.8, 0)
      scene.add(treeGlowLight)

      const bulbColors = ['#ffe28a', '#ff5f6f', '#72e6ff', '#ffd166', '#fffef5', '#7fffc4']
      const bulbGeo = new T.SphereGeometry(0.115, 8, 8)
      for (let i = 0; i < 52; i++) {
        const t = i / 51
        const y = 1.65 + t * (treeH - 2.65)
        const coneR = 2.48 * Math.pow(1 - t * 0.88, 0.94) + 0.14
        const a = t * Math.PI * 2 * 5.2
        const col = bulbColors[i % bulbColors.length]
        const mat = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.0, roughness: 0.15 })
        const b = new T.Mesh(bulbGeo, mat)
        b.position.set(Math.cos(a) * coneR, y, Math.sin(a) * coneR)
        scene.add(b)
        fairyBulbs.push({ mat, phase: i * 0.65 })
      }
      treeStarHalo = new T.Sprite(new T.SpriteMaterial({
        map: warmGlowTex, color: '#ffe294', transparent: true, opacity: 0.92,
        depthWrite: false, blending: T.AdditiveBlending,
      }))
      treeStarHalo.position.set(0, treeH - 0.35, 0)
      treeStarHalo.scale.set(4.4, 4.4, 1)
      scene.add(treeStarHalo)

      const giftKeys = ['present-a-cube', 'present-a-rectangle', 'present-b-cube', 'present-b-round']
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.14
        const d = 2.05 + (i % 2) * 0.72
        const g = instantiateProp(assets, giftKeys[i % giftKeys.length], { targetHeight: 0.64 + (i % 3) * 0.14 })
        g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.rotation.y = i * 0.85
        scene.add(g)
      }

      // 3-Car Holiday Train
      train = createHolidayTrain(assets)
      trainLampLight = new T.PointLight('#ffdf96', 14, 11, 1.55)
      trainLampLight.position.set(0, 0.95, 1.45)
      train.loco.add(trainLampLight)
      trainLampSprite = new T.Sprite(new T.SpriteMaterial({
        map: warmGlowTex, color: '#ffe4a2', transparent: true, opacity: 0.85,
        depthWrite: false, blending: T.AdditiveBlending,
      }))
      trainLampSprite.position.set(0, 0.88, (train.loco.userData?.length || 1.8) * 0.5 + 0.08)
      trainLampSprite.scale.set(1.9, 1.9, 1)
      train.loco.add(trainLampSprite)
      scene.add(train.loco, train.tender, train.wagon)

      // 12 Tactical Snow Forts, 9 Snow Mounds, 8 Snowy Rock Covers!
      BUNKER_SPOTS.forEach((b) => {
        const fort = instantiateProp(assets, 'snow-bunker', { targetHeight: 0.95 })
        fort.position.set(b.x, 0, b.z); fort.rotation.y = b.rot; scene.add(fort)
      })
      SNOW_MOUND_SPOTS.forEach((m, idx) => {
        const pile = instantiateProp(assets, 'snow-pile', { targetHeight: 0.72 + (idx % 2) * 0.22 })
        pile.position.set(m.x, 0, m.z); pile.rotation.y = idx * 1.1; scene.add(pile)
      })
      ROCK_SPOTS.forEach((rk, idx) => {
        const rock = instantiateProp(assets, 'rocks-small', { targetHeight: 1.12 + (idx % 3) * 0.22 })
        rock.position.set(rk.x, 0, rk.z); rock.rotation.y = idx * 1.7; scene.add(rock)
      })

      FESTIVE_PROPS.forEach(({ k, x, z, r, h }) => {
        const p = instantiateProp(assets, k, { targetHeight: h })
        p.position.set(x, 0, z); p.rotation.y = r; scene.add(p)
      })

      // 10 Glowing Lanterns across inner & outer village rings
      LAMP_SPOTS.forEach((l) => {
        const lamp = instantiateProp(assets, 'lantern', { targetHeight: 3.45 })
        lamp.position.set(l.x, 0, l.z); scene.add(lamp)
        const orb = new T.Mesh(new T.SphereGeometry(0.19, 10, 8), new T.MeshBasicMaterial({ color: '#fff1bc' }))
        orb.position.set(l.x, 3.06, l.z); scene.add(orb)
        const haloMat = new T.SpriteMaterial({
          map: warmGlowTex, color: '#ffd480', transparent: true, opacity: 0.85,
          depthWrite: false, blending: T.AdditiveBlending,
        })
        const halo = new T.Sprite(haloMat)
        halo.position.set(l.x, 3.06, l.z); halo.scale.set(3.2, 3.2, 1); scene.add(halo)
        lanternHalos.push(haloMat)
        const light = new T.PointLight('#ffbe64', 11.5, 14.5, 1.55)
        light.position.set(l.x, 3.0, l.z); scene.add(light)
        lanternLights.push(light)
      })

      // Perimeter Pine Forest Ring pushed to r = 60..70 with Line-of-Sight Fade!
      const pineKeys = ['tree-snow-a', 'tree-snow-b', 'tree-snow-c']
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * Math.PI * 2 + (i % 3) * 0.04
        const r = WORLD_RADIUS + 2.2 + (i % 4) * 2.8
        const tx = Math.cos(a) * r; const tz = Math.sin(a) * r
        const tree = instantiateProp(assets, pineKeys[i % 3], { targetHeight: 5.5 + (i % 5) * 1.4 })
        tree.position.set(tx, 0, tz); tree.rotation.y = i * 1.3; scene.add(tree)
        const meshes = []
        tree.traverse((obj) => { if (obj.isMesh) meshes.push({ mesh: obj, origMat: obj.material }) })
        forestTrees.push({ obj: tree, x: tx, z: tz, meshes, faded: false })
      }

      SEED_SNOWMEN.forEach((s) => addSnowman(s))

      // Spawn starter collectible weapons visibly around plaza so players spot them instantly!
      spawnGroundWeapon({ x: -4.2, z: 12.6 }, WEAPON_TYPES[0]) // 糖杖锤 near spawn left!
      spawnGroundWeapon({ x: 4.5, z: 12.2 }, WEAPON_TYPES[1])  // 冰晶弩 near spawn right!
      spawnGroundWeapon({ x: 10.6, z: -11.4 }, WEAPON_TYPES[2])
      spawnGroundWeapon({ x: -16.8, z: 8.6 }, WEAPON_TYPES[3])

      // Local Player
      localPlayer = initActor({
        id: localIdRef.current,
        x: startX, z: startZ, y: 0, rot: Math.PI,
        stepDist: 0, hitTimer: 0, spinTimer: 0, emoteTimer: 0,
        char: createKenneyCharacter(assets, profileRef.current.charIdx, profileRef.current.name, { isSelf: true }),
      })
      localPlayer.char.root.position.set(localPlayer.x, 0, localPlayer.z)
      localPlayer.char.root.rotation.y = localPlayer.rot
      scene.add(localPlayer.char.root)
      setSkillHud({ ...getCharSkill(profileRef.current.charIdx), rem: 0 })

      // 12 Autonomous Lively AI Winter Kids!
      for (let i = 0; i < AI_COUNT; i++) spawnOneNpc(false)

      rebuildLeaderboard()
      setLoadingPct(100)
    })

    // --- Main Loop ---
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

      if (hitFlashAlpha > 0.01 && hitFlashRef.current) {
        hitFlashAlpha = Math.max(0, hitFlashAlpha - rawDt * 3.8)
        hitFlashRef.current.style.opacity = String(hitFlashAlpha)
      }

      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - rawDt)
        if (shakeIntensity > 0.005) {
          camera.position.x += (Math.random() - 0.5) * shakeIntensity * 0.45
          camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.35
        }
        renderer.render(scene, camera)
        return
      }
      const dt = rawDt
      elapsed += dt
      skyMat.uniforms.uTime.value = elapsed

      const stepPhysicsVisuals = (ent, stepDt) => {
        if (ent.stumbleTimer > 0) ent.stumbleTimer = Math.max(0, ent.stumbleTimer - stepDt)
        if (ent.trainCooldown > 0) ent.trainCooldown = Math.max(0, ent.trainCooldown - stepDt)
        if (ent.steamrollCooldown > 0) ent.steamrollCooldown = Math.max(0, ent.steamrollCooldown - stepDt)
        if (ent.speedBuffTimer > 0) ent.speedBuffTimer = Math.max(0, ent.speedBuffTimer - stepDt)
        if (ent.skillCd > 0) ent.skillCd = Math.max(0, ent.skillCd - stepDt)
        if (ent.shieldTimer > 0) {
          ent.shieldTimer = Math.max(0, ent.shieldTimer - stepDt)
          if (ent.char.shieldMesh) {
            ent.char.shieldMesh.visible = true
            ent.char.shieldMesh.rotation.y += stepDt * 1.4
          }
          if (ent.shieldTimer <= 0 && ent.char.shieldMesh) ent.char.shieldMesh.visible = false
        }

        // KO respawn countdown
        if (ent.koTimer > 0) {
          ent.koTimer = Math.max(0, ent.koTimer - stepDt)
          if (ent === localPlayer && Math.ceil(ent.koTimer) !== lastKoHud) {
            lastKoHud = Math.ceil(ent.koTimer)
            setKoTimer(ent.koTimer)
          }
          if (ent.koTimer <= 0) {
            ent.hp = MAX_HP
            ent.shieldTimer = 2.4
            ent.knockState = 'none'
            ent.vx = 0; ent.vz = 0; ent.vy = 0; ent.y = 0
            ent.tiltX = 0; ent.tiltZ = 0
            const rx = ent === localPlayer ? 0 : rand(-24, 24)
            const rz = ent === localPlayer ? 12.8 : rand(-24, 24)
            const safe = resolveWithProps(rx, rz, 0.7)
            ent.x = safe.x; ent.z = safe.z
            ent.char.setHp(MAX_HP, MAX_HP)
            ent.char.root.position.set(ent.x, 0, ent.z)
            if (ent.char.shieldMesh) ent.char.shieldMesh.visible = true
            spawnBurst(ent.x, 0.9, ent.z, 18, 4.8, 'mint')
            if (ent === localPlayer) {
              setHp(MAX_HP); setKoTimer(0); lastKoHud = 0
              spawnPopup(ent.x, 2.2, ent.z, '✨ 满血复活!', '#7be0c0')
            }
          }
        }

        // Central Christmas Tree sanctuary gentle heal (+6 HP/s)
        if (ent.koTimer <= 0 && ent.hp < MAX_HP && Math.hypot(ent.x, ent.z) < 5.0) {
          ent.hp = Math.min(MAX_HP, ent.hp + 6 * stepDt)
          ent.char.setHp(ent.hp, MAX_HP)
          if (ent === localPlayer) setHp(Math.round(ent.hp))
          ent.healSparkTick += stepDt
          if (ent.healSparkTick > 0.45) {
            ent.healSparkTick = 0
            spawnBurst(ent.x, 1.1, ent.z, 2, 1.6, 'mint', 0.7)
          }
        }

        const acc = (1.0 - ent.squash) * 220 - ent.squashVel * 14
        ent.squashVel += acc * stepDt
        ent.squash = Math.max(0.55, Math.min(1.42, ent.squash + ent.squashVel * stepDt))
        const sy = ent.squash
        const sxz = 1 / Math.sqrt(Math.max(0.3, sy))
        ent.char.bodyPivot?.scale.set(sxz, sy, sxz)

        const showStars = ent.knockState === 'airborne' || ent.knockState === 'dizzy' || (ent.knockState === 'sliding' && ent.knockTimer > 0.35)
        if (ent.char.dizzyGroup) {
          ent.char.dizzyGroup.visible = showStars
          if (showStars) {
            ent.dizzyAngle += stepDt * 6.5
            ent.char.dizzyGroup.rotation.y = ent.dizzyAngle
            ent.char.dizzyGroup.position.y = ent.knockState === 'dizzy' || ent.knockState === 'sliding' ? 1.02 : 1.72
          }
        }
        if (ent.char.labelSprite) {
          const targetLabelY = ent.knockState === 'dizzy' || ent.knockState === 'sliding' ? 1.72 : 2.48
          ent.char.labelSprite.position.y += (targetLabelY - ent.char.labelSprite.position.y) * Math.min(1, stepDt * 12)
        }
        if (ent.char.hpBar) {
          const targetHpY = ent.knockState === 'dizzy' || ent.knockState === 'sliding' ? 1.32 : 2.02
          ent.char.hpBar.position.y += (targetHpY - ent.char.hpBar.position.y) * Math.min(1, stepDt * 12)
        }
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
          const nx = ent.x + ent.vx * stepDt; const nz = ent.z + ent.vz * stepDt
          const res = resolveWithProps(nx, nz, 0.56)
          if (Math.hypot(res.x - nx, res.z - nz) > 0.04) {
            ent.vx *= -0.42; ent.vz *= -0.42
            spawnBurst(res.x, ent.y + 0.65, res.z, 10, 3.8); snowAudio.playBounce()
          }
          ent.x = res.x; ent.z = res.z
          if (ent.y <= 0) {
            ent.y = 0; ent.vy = 0; ent.knockState = 'sliding'
            ent.squash = 0.62; ent.squashVel = 0; ent.tiltX = 0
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
          const damp = Math.exp(-(onIce ? 1.35 : 5.6) * stepDt)
          ent.vx *= damp; ent.vz *= damp
          const spd = Math.hypot(ent.vx, ent.vz)
          if (spd > 0.2) {
            const nx = ent.x + ent.vx * stepDt; const nz = ent.z + ent.vz * stepDt
            const res = resolveWithProps(nx, nz, 0.56)
            if (Math.hypot(res.x - nx, res.z - nz) > 0.04) {
              ent.vx *= -0.45; ent.vz *= -0.45
              spawnBurst(res.x, 0.35, res.z, 8, 3.4); snowAudio.playBounce()
            }
            ent.x = res.x; ent.z = res.z
            ent.skidTick += stepDt
            if (ent.skidTick > 0.045) {
              ent.skidTick = 0
              trail.stamp(ent.x, ent.z, 0.62, onIce ? 0.2 : 0.72)
              spawnBurst(ent.x, 0.16, ent.z, 2, 2.2, onIce ? 'ice' : 'snow', 0.9)
            }
          }
          ent.knockTimer -= stepDt
          if (spd < 0.75 && ent.knockTimer <= 0.6) {
            ent.knockState = 'dizzy'; ent.knockTimer = Math.max(0.35, ent.knockTimer)
            ent.char.playAnim('sit', { loop: true, speed: 1.0, fade: 0.18 })
          }
          if (ent.knockTimer <= 0) {
            ent.knockState = 'getup'; ent.knockTimer = 0.28; ent.vy = 2.8; ent.squash = 1.24
            ent.char.playAnim('emote-no', { loop: false, speed: 1.6, fade: 0.1 })
            spawnBurst(ent.x, 0.55, ent.z, 10, 3.2)
          }
        } else if (ent.knockState === 'dizzy') {
          ent.vx *= Math.exp(-8 * stepDt); ent.vz *= Math.exp(-8 * stepDt)
          ent.tiltZ = Math.sin(elapsed * 9) * 0.08
          ent.knockTimer -= stepDt
          if (ent.knockTimer <= 0) {
            ent.knockState = 'getup'; ent.knockTimer = 0.3; ent.vy = 3.2; ent.squash = 1.26
            ent.tiltZ = 0; ent.tiltX = 0
            ent.char.playAnim('emote-no', { loop: false, speed: 1.6, fade: 0.1 })
            spawnBurst(ent.x, 0.55, ent.z, 12, 3.6)
          }
        } else if (ent.knockState === 'getup') {
          ent.vy -= 20 * stepDt; ent.y = Math.max(0, ent.y + ent.vy * stepDt)
          ent.tiltX *= Math.exp(-12 * stepDt); ent.tiltZ *= Math.exp(-12 * stepDt)
          ent.knockTimer -= stepDt
          if (ent.knockTimer <= 0 && ent.y <= 0.02) {
            ent.y = 0; ent.vy = 0; ent.knockState = 'none'
            ent.dominoOwner = null; ent.dominoHitSet = null
          }
        }
        ent.char.root.position.set(ent.x, ent.y, ent.z)
        ent.char.root.rotation.y = ent.rot
        ent.char.update(stepDt)
        stepPhysicsVisuals(ent, stepDt)
        return true
      }

      // Smooth Day ↔ Night Transition
      const targetDay = dayModeRef.current === 'day' ? 1 : 0
      dayBlend += (targetDay - dayBlend) * Math.min(1, dt * 3.5)
      skyMat.uniforms.uDay.value = dayBlend
      scene.background.lerpColors(nightBg, dayBg, dayBlend)
      scene.fog.color.lerpColors(nightFog, dayFog, dayBlend)
      scene.fog.density = 0.0064 - dayBlend * 0.0016
      hemiLight.color.lerpColors(nightHemiSky, dayHemiSky, dayBlend)
      hemiLight.groundColor.lerpColors(nightHemiGnd, dayHemiGnd, dayBlend)
      hemiLight.intensity = 0.96 + dayBlend * 0.34
      sun.color.lerpColors(nightSun, daySun, dayBlend)
      sun.intensity = 1.04 + dayBlend * 0.66
      warmFill.intensity = 0.34 * (1 - dayBlend * 0.7)
      starMat.opacity = Math.max(0, (1 - dayBlend) * 0.92)
      moon.visible = dayBlend < 0.85
      moonHaloMat.opacity = (1 - dayBlend) * 0.62

      const nightFactor = 1 - dayBlend * 0.68
      for (const hm of lanternHalos) hm.opacity = 0.85 * nightFactor
      for (const ll of lanternLights) ll.intensity = 11.5 * nightFactor
      if (treeGlowLight) treeGlowLight.intensity = (42 + (elapsed < feverEndAt ? 14 : 0)) * nightFactor
      if (treeStarHalo) treeStarHalo.material.opacity = (0.85 + Math.sin(elapsed * 3.5) * 0.14) * (1 - dayBlend * 0.5)
      if (trainLampLight) trainLampLight.intensity = 14 * nightFactor
      if (trainLampSprite) trainLampSprite.material.opacity = 0.85 * nightFactor
      for (const fb of fairyBulbs) {
        fb.mat.emissiveIntensity = (1.5 + Math.sin(elapsed * 3.2 + fb.phase) * 0.95) * (0.65 + 0.55 * (1 - dayBlend))
      }

      // Dynamic NPC population self-balancing (npc自己加!)
      if (assets && elapsed >= nextNpcCheckAt) {
        nextNpcCheckAt = elapsed + rand(12, 18)
        if (aiKids.length < NPC_MAX_COUNT && (aiKids.length < NPC_MIN_COUNT || Math.random() < 0.75)) {
          spawnOneNpc(true)
        }
      }

      // Weapon spawning & auto-pickup!
      if (assets && elapsed >= nextWeaponSpawnAt) {
        nextWeaponSpawnAt = elapsed + 8.5
        spawnGroundWeapon()
      }
      for (let i = groundWeapons.length - 1; i >= 0; i--) {
        const gw = groundWeapons[i]
        gw.propMesh.position.y = 0.45 + Math.sin(elapsed * 3.2 + gw.phase) * 0.14
        gw.propMesh.rotation.y += dt * 1.4
        gw.ring.scale.setScalar(0.95 + Math.sin(elapsed * 4.5 + gw.phase) * 0.12)
        let taken = false
        const seekers = [...(localPlayer && localPlayer.koTimer <= 0 ? [localPlayer] : []), ...aiKids.filter((a) => a.koTimer <= 0 && !a.weapon)]
        for (const s of seekers) {
          if (Math.hypot(s.x - gw.x, s.z - gw.z) < 1.8) {
            taken = true
            setWeaponOnActor(s, gw.type, s === localPlayer)
            spawnBurst(gw.x, 0.75, gw.z, 14, 4.4, 'gold')
            if (s === localPlayer) {
              snowAudio.playPickup()
              spawnPopup(s.x, 2.2, s.z, `${gw.type.emoji} ${gw.type.label}!`, gw.type.color)
              showToast(`捡到武器「${gw.type.emoji} ${gw.type.label}」`)
            }
            break
          }
        }
        if (taken) {
          scene.remove(gw.group)
          gw.ringMat.dispose(); gw.haloMat.dispose()
          groundWeapons.splice(i, 1)
        }
      }

      // Golden Fever Cycle
      const isFever = elapsed < feverEndAt
      skyMat.uniforms.uFever.value += ((isFever ? 1 : 0) - skyMat.uniforms.uFever.value) * Math.min(1, dt * 3.0)
      if (!isFever && elapsed >= nextFeverAt) {
        feverEndAt = elapsed + 12; nextFeverAt = elapsed + 52
        setFeverTime(true); snowAudio.playVictory()
        showToast('✨ 狂热 ×2！12 秒双倍得分')
        spawnFirework(0, 12.2, 0)
      } else if (isFever && elapsed - lastFireworkAt > 1.8) {
        lastFireworkAt = elapsed
        spawnFirework(rand(-14, 14), rand(10.5, 15.0), rand(-12, 8))
      } else if (feverEndAt > 0 && elapsed >= feverEndAt) {
        feverEndAt = 0; setFeverTime(false)
      }
      snowMat.color.set(isFever ? '#fff2b0' : '#ffffff')

      // Mystery Gift Power-Ups
      if (assets && elapsed >= nextDropAt) { nextDropAt = elapsed + 12.5; spawnPowerupDrop() }
      for (let i = powerups.length - 1; i >= 0; i--) {
        const pu = powerups[i]
        pu.life -= dt
        if (!pu.landed) {
          pu.y = Math.max(0, pu.y - 2.6 * dt)
          pu.box.position.y = pu.y; pu.box.rotation.y += dt * 0.9
          if (pu.y <= 0.02) { pu.landed = true; pu.chute.visible = false; pu.ropes.visible = false; spawnBurst(pu.x, 0.4, pu.z, 10, 3.2, 'gold') }
        } else {
          pu.box.position.y = 0.14 + Math.sin(elapsed * 4 + i) * 0.12; pu.box.rotation.y += dt * 1.6
        }
        pu.beacon.scale.setScalar(0.95 + Math.sin(elapsed * 5 + i) * 0.12)
        let picked = false
        if (localPlayer && localPlayer.koTimer <= 0 && pu.y < 1.9 && Math.hypot(localPlayer.x - pu.x, localPlayer.z - pu.z) < 1.65) {
          picked = true
          powerupState = { type: pu.type, expiresAt: elapsed + pu.type.duration }
          setActivePowerup({ id: pu.type.id, label: pu.type.label, emoji: pu.type.emoji, color: pu.type.color, rem: pu.type.duration })
          spawnPopup(pu.x, 1.9, pu.z, `${pu.type.emoji} ${pu.type.label}!`, pu.type.color)
          spawnBurst(pu.x, 0.9, pu.z, 22, 5.2, 'gold')
          snowAudio.playVictory()
        }
        if (picked || pu.life <= 0) { scene.remove(pu.box, pu.beacon); pu.beaconMat.dispose(); pu.haloMat.dispose(); powerups.splice(i, 1) }
      }

      if (powerupState) {
        const rem = powerupState.expiresAt - elapsed
        if (rem <= 0) { powerupState = null; setActivePowerup(null) }
        else if (ts - lastPowerupHudSync > 100) {
          lastPowerupHudSync = ts
          setActivePowerup({ id: powerupState.type.id, label: powerupState.type.label, emoji: powerupState.type.emoji, color: powerupState.type.color, rem })
        }
      }

      // Sync skill cooldown to HUD (~10Hz)
      if (localPlayer && ts - lastSkillHudSync > 95) {
        lastSkillHudSync = ts
        const sk = getCharSkill(profileRef.current.charIdx)
        setSkillHud((prev) => (prev.id === sk.id && Math.abs((prev.rem || 0) - localPlayer.skillCd) < 0.05 ? prev : { ...sk, rem: localPlayer.skillCd }))
      }

      // Holiday Train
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
        if (steamTick > 0.24) { steamTick = 0; spawnBurst(train.loco.position.x, 1.56, train.loco.position.z, 1, 0.7, 'smoke', 1.0) }
      }

      chimneyTick += dt
      if (chimneyTick > 0.48) {
        chimneyTick = 0
        const ch = chimneyPositions[Math.floor(elapsed * 2) % chimneyPositions.length]
        if (ch) spawnBurst(ch.x, ch.y, ch.z, 1, 0.5, 'smoke', 1.15)
      }

      if (keys.has('q')) camYaw += 1.65 * dt
      if (keys.has('e')) camYaw -= 1.65 * dt

      if (charging && localPlayer && powerupState?.type?.id === 'rapid' && !localPlayer.weapon) {
        rapidCooldown -= dt
        if (rapidCooldown <= 0) { rapidCooldown = 0.14; throwToward(lastTargetX, lastTargetZ, 0.24) }
      } else rapidCooldown = 0

      // Local Player Movement + Dash + Rolling Snowball Steamroll!
      if (localPlayer) {
        const knockedOut = stepKnockbackMotion(localPlayer, dt, true)
        if (!knockedOut && localPlayer.koTimer <= 0) {
          if (localPlayer.dashTimer > 0) {
            localPlayer.dashTimer = Math.max(0, localPlayer.dashTimer - dt)
            const dashSpd = 24.0
            localPlayer.vx = localPlayer.dashDirX * dashSpd
            localPlayer.vz = localPlayer.dashDirZ * dashSpd
            const next = resolveWithProps(localPlayer.x + localPlayer.vx * dt, localPlayer.z + localPlayer.vz * dt, 0.56)
            localPlayer.x = next.x; localPlayer.z = next.z
            spawnBurst(localPlayer.x, 0.5, localPlayer.z, 2, 2.4, 'pink')
            for (const tgt of [...aiKids, ...remotePlayers.values()]) {
              if (tgt.koTimer > 0 || tgt.steamrollCooldown > 0) continue
              if (Math.hypot(tgt.x - localPlayer.x, tgt.z - localPlayer.z) < 1.35) {
                tgt.steamrollCooldown = 0.7
                applyKnockback(tgt, localPlayer.dashDirX, localPlayer.dashDirZ, 13.5, 5.5, {
                  isMega: true, isSteamroll: true, ownerId: localPlayer.id, isLocalShooter: true, sync: true, dmg: 32,
                })
                localScore += 2; setScore(localScore); rebuildLeaderboard()
                spawnPopup(tgt.x, 2.4, tgt.z, '💨 撞飞 +2!', '#f2786d')
              }
            }
          } else {
            let moveX = 0; let moveZ = 0
            if (keys.has('w') || keys.has('arrowup')) moveZ -= 1
            if (keys.has('s') || keys.has('arrowdown')) moveZ += 1
            if (keys.has('a') || keys.has('arrowleft')) moveX -= 1
            if (keys.has('d') || keys.has('arrowright')) moveX += 1
            if (joyRef.current.active) { moveX += joyRef.current.dx; moveZ += joyRef.current.dy }
            const len = Math.hypot(moveX, moveZ)
            const sprint = keys.has('shift')
            const onIce = isOnPond(localPlayer.x, localPlayer.z)
            const speedBoost = (powerupState?.type?.id === 'speed' ? 1.45 : 1.0) * (localPlayer.speedBuffTimer > 0 ? 1.28 : 1.0) * (localPlayer.disguised ? 0.68 : 1.0)
            const baseSpd = (sprint ? 11.6 : 8.0) * (onIce ? 1.36 : 1.0) * speedBoost

            let desiredVX = 0; let desiredVZ = 0
            if (len > 0.08) {
              const nx = moveX / Math.max(1, len); const nz = moveZ / Math.max(1, len)
              const cos = Math.cos(camYaw); const sin = Math.sin(camYaw)
              const wx = nx * cos + nz * sin; const wz = -nx * sin + nz * cos
              const mag = baseSpd * Math.min(1, len)
              desiredVX = wx * mag; desiredVZ = wz * mag
              const targetRot = Math.atan2(wx, wz)
              let rotDiff = ((targetRot - localPlayer.rot + Math.PI) % (Math.PI * 2)) - Math.PI
              if (rotDiff < -Math.PI) rotDiff += Math.PI * 2
              localPlayer.tiltZ = Math.max(-0.22, Math.min(0.22, -rotDiff * (onIce ? 0.36 : 0.16)))
              localPlayer.rot = lerpAngle(localPlayer.rot, targetRot, Math.min(1, dt * 14))
            } else localPlayer.tiltZ *= Math.exp(-10 * dt)

            const accel = onIce ? 3.2 : 18.0
            localPlayer.vx += (desiredVX - localPlayer.vx) * Math.min(1, dt * accel)
            localPlayer.vz += (desiredVZ - localPlayer.vz) * Math.min(1, dt * accel)
            const curSpeed = Math.hypot(localPlayer.vx, localPlayer.vz)
            localPlayer.tiltX = Math.min(0.18, (curSpeed / 12) * 0.16)
            if (curSpeed > 0.05) {
              const next = resolveWithProps(localPlayer.x + localPlayer.vx * dt, localPlayer.z + localPlayer.vz * dt, 0.56)
              localPlayer.stepDist += Math.hypot(next.x - localPlayer.x, next.z - localPlayer.z)
              localPlayer.x = next.x; localPlayer.z = next.z
              if (localPlayer.y <= 0.02 && localPlayer.stepDist > (onIce ? 0.42 : 0.55)) {
                localPlayer.stepDist = 0
                trail.stamp(localPlayer.x, localPlayer.z, onIce ? 0.18 : 0.46, onIce ? 0.12 : 0.56)
                snowAudio.playStep(sprint)
                if (powerupState?.type?.id === 'speed') spawnBurst(localPlayer.x, 0.18, localPlayer.z, 2, 2.2, pick(['gold', 'ice', 'mint', 'pink']))
                else if (onIce) spawnBurst(localPlayer.x, 0.12, localPlayer.z, 2, 1.8, 'ice', 0.75)
                else if (sprint) spawnBurst(localPlayer.x, 0.15, localPlayer.z, 2, 2.0)
              }
            }
          }

          const wasUp = localPlayer.y > 0.06
          localPlayer.vy -= 22 * dt; localPlayer.y += localPlayer.vy * dt
          if (localPlayer.y <= 0) {
            if (wasUp && localPlayer.vy < -3.5) {
              localPlayer.squash = 0.74; spawnBurst(localPlayer.x, 0.1, localPlayer.z, 8, 2.8); snowAudio.playBodyLand(false)
            }
            localPlayer.y = 0; localPlayer.vy = 0
          }
          localPlayer.char.root.position.set(localPlayer.x, localPlayer.y, localPlayer.z)
          localPlayer.char.root.rotation.y = localPlayer.rot

          const curSpd = Math.hypot(localPlayer.vx, localPlayer.vz)
          if (localPlayer.y > 0.08) localPlayer.char.playAnim(localPlayer.vy > -1 ? 'jump' : 'fall')
          else if (buildState.step > 0 && curSpd > 0.45) localPlayer.char.playAnim('holding-both', { speed: 1.25 })
          else if (curSpd > 0.45) localPlayer.char.playAnim(localPlayer.dashTimer > 0 || curSpd > 9.2 ? 'sprint' : 'walk', { speed: curSpd > 9.2 ? 1.28 : 1.0 })
          else localPlayer.char.playAnim('idle')
          localPlayer.char.update(dt)
          stepPhysicsVisuals(localPlayer, dt)
        } else if (localPlayer.koTimer > 0) {
          stepPhysicsVisuals(localPlayer, dt)
        }

        if (localPlayer.emoteTimer > 0) {
          localPlayer.emoteTimer -= dt
          if (localPlayer.emoteTimer <= 0) localPlayer.char.setLabel(profileRef.current.name, '')
        }

        if (charging) {
          const pct = Math.min(1, (performance.now() - chargeStart) / 650)
          const rounded = Math.round(pct * 100)
          if (Math.abs(rounded - lastSentCharge) >= 2 || rounded === 100) { lastSentCharge = rounded; setChargePct(rounded) }
          localPlayer.char.chargeBall.scale.setScalar(0.8 + pct * 1.45)
        }

        // Bold Dotted Parabolic Aim Arc
        if (pointerActive && buildState.step === 0 && localPlayer.koTimer <= 0) {
          const pct = charging ? Math.min(1, (performance.now() - chargeStart) / 650) : 0.25
          const b = computeBallistics(lastTargetX, lastTargetZ, pct, powerupState?.type?.id === 'mega')
          const col = localPlayer.weapon ? localPlayer.weapon.type.color : charging && pct > 0.45 ? '#ffbe4f' : '#ffd859'
          arcDotMat.color.set(col); aimRingMat.color.set(col)
          arcDotMat.opacity = charging ? 0.94 : 0.66; aimRingMat.opacity = charging ? 0.96 : 0.72
          for (let i = 0; i < ARC_DOT_COUNT; i++) {
            const t = ((i + 1) / (ARC_DOT_COUNT + 1)) * b.flightTime
            const d = arcDots[i]
            d.position.set(b.startX0 + b.vx * t, Math.max(0.12, b.startY0 + b.vy * t - 0.5 * 20 * t * t), b.startZ0 + b.vz * t)
            d.scale.setScalar(charging ? 1.05 + Math.sin(elapsed * 9 - i * 0.5) * 0.2 : 0.8)
            d.visible = true
          }
        } else for (const d of arcDots) d.visible = false

        // Rolling Giant Snowball STEAMROLL Attack!
        const curSpdRoll = Math.hypot(localPlayer.vx, localPlayer.vz)
        if (buildState.step === 1 && !localPlayer.disguised && localPlayer.koTimer <= 0) {
          const bx = localPlayer.x + Math.sin(localPlayer.rot) * (buildState.radius + 0.98)
          const bz = localPlayer.z + Math.cos(localPlayer.rot) * (buildState.radius + 0.98)
          if (curSpdRoll > 0.5) {
            const maxR = buildState.balls.length === 0 ? 1.04 : Math.max(0.55, buildState.balls[buildState.balls.length - 1] * 1.15)
            buildState.radius = Math.min(maxR, buildState.radius + curSpdRoll * dt * 0.072)
            rollingBall.rotation.x += curSpdRoll * dt * 1.5
            trail.stamp(bx, bz, buildState.radius * 1.15, 0.75)
            if (Math.random() < 0.3) spawnBurst(bx, 0.16, bz, 1, 1.8)
          }
          rollingBall.scale.setScalar(buildState.radius)
          rollingBall.position.set(bx, buildState.radius * 0.85, bz)
          rollingBall.visible = true

          // STEAMROLL anyone touching the rolling snowball!
          if (curSpdRoll > 1.2) {
            const dirX = Math.sin(localPlayer.rot); const dirZ = Math.cos(localPlayer.rot)
            for (const tgt of [...aiKids, ...remotePlayers.values()]) {
              if (tgt.koTimer > 0 || tgt.steamrollCooldown > 0) continue
              if (Math.hypot(tgt.x - bx, tgt.z - bz) < buildState.radius + 0.76) {
                tgt.steamrollCooldown = 0.85
                const hit = applyKnockback(tgt, dirX, dirZ, 14.5, 6.2, {
                  isMega: true, isSteamroll: true, ownerId: localPlayer.id, isLocalShooter: true, sync: true, dmg: 50,
                })
                if (hit && tgt.hp > 0) {
                  const pts = (elapsed < feverEndAt ? 2 : 1) * 3
                  localScore += pts; setScore(localScore); rebuildLeaderboard()
                  spawnPopup(tgt.x, 2.6, tgt.z, `碾压击飞 +${pts}!`, '#7be0c0')
                }
              }
            }
          }
        } else rollingBall.visible = false
        if (buildState.livePreview) {
          buildState.livePreview.wobbleAngle = buildState.livePreview.wobbleAngle || 0
          buildState.livePreview.wobbleVel = buildState.livePreview.wobbleVel || 0
          if (Math.abs(buildState.livePreview.wobbleAngle) > 0.002 || Math.abs(buildState.livePreview.wobbleVel) > 0.01) {
            buildState.livePreview.wobbleVel += (-95 * buildState.livePreview.wobbleAngle - 6.0 * buildState.livePreview.wobbleVel) * dt
            buildState.livePreview.wobbleAngle += buildState.livePreview.wobbleVel * dt
            buildState.livePreview.tiltGroup.rotation.z = buildState.livePreview.wobbleAngle
          }
        }
        if (localPlayer.disguised && localPlayer.disguiseMesh) {
          localPlayer.disguiseMesh.tiltGroup.rotation.z = curSpdRoll > 0.35 ? Math.sin(elapsed * 11) * 0.1 : 0
        }

        net.sendState({
          x: Math.round(localPlayer.x * 100) / 100, z: Math.round(localPlayer.z * 100) / 100,
          y: Math.round(localPlayer.y * 100) / 100, rot: Math.round(localPlayer.rot * 100) / 100,
          name: profileRef.current.name, charIdx: profileRef.current.charIdx,
          score: localScore, hp: Math.round(localPlayer.hp),
          disguised: Boolean(localPlayer.disguised),
          decos: activeDecosRef.current,
          weaponId: localPlayer.weapon?.type?.id || '',
        })

        // Smooth Follow Camera + Wheel Zoom + Shake + FOV Punch
        const baseDist = container.clientWidth < 760 ? 21.5 : 19.6
        const baseH = container.clientWidth < 760 ? 12.4 : 10.6
        const camDist = baseDist * zoomFactor
        const camH = baseH * (0.72 + zoomFactor * 0.28)
        camera.position.x += (localPlayer.x + Math.sin(camYaw) * camDist - camera.position.x) * Math.min(1, dt * 6)
        camera.position.z += (localPlayer.z + Math.cos(camYaw) * camDist - camera.position.z) * Math.min(1, dt * 6)
        camera.position.y += (camH - camera.position.y) * Math.min(1, dt * 6)
        if (shakeIntensity > 0.005) {
          shakeIntensity = Math.max(0, shakeIntensity - dt * 2.2)
          camera.position.x += (Math.random() - 0.5) * shakeIntensity * 0.75
          camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.55
        }
        if (fovPunch > 0.01) { fovPunch = Math.max(0, fovPunch - dt * 9.5); camera.fov = 50 - fovPunch; camera.updateProjectionMatrix() }
        else if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix() }
        camera.lookAt(localPlayer.x - Math.sin(camYaw) * 2.8, 2.45, localPlayer.z - Math.cos(camYaw) * 2.8)

        // Line-of-Sight Fade on Perimeter Forest Trees (permanently fixes tree blocking camera!)
        const segX = localPlayer.x - camera.position.x
        const segZ = localPlayer.z - camera.position.z
        const segLenSq = segX * segX + segZ * segZ || 1
        for (const ft of forestTrees) {
          const tProj = Math.max(0, Math.min(1, ((ft.x - camera.position.x) * segX + (ft.z - camera.position.z) * segZ) / segLenSq))
          const cx = camera.position.x + segX * tProj
          const cz = camera.position.z + segZ * tProj
          const shouldFade = tProj > 0.04 && tProj < 0.96 && Math.hypot(ft.x - cx, ft.z - cz) < 4.2
          if (shouldFade !== ft.faded && fadedTreeMat) {
            ft.faded = shouldFade
            for (const item of ft.meshes) item.mesh.material = shouldFade ? fadedTreeMat : item.origMat
          }
        }
      }

      // Launched Giant Rolling Snowball Boulders!
      for (let i = rollingBoulders.length - 1; i >= 0; i--) {
        const rb = rollingBoulders[i]
        rb.life -= dt
        rb.x += rb.vx * dt; rb.z += rb.vz * dt
        rb.mesh.position.set(rb.x, rb.r * 0.85, rb.z)
        rb.mesh.rotation.x += 12 * dt
        trail.stamp(rb.x, rb.z, rb.r * 1.15, 0.72)
        if (Math.random() < 0.45) spawnBurst(rb.x, 0.25, rb.z, 1, 2.2)
        for (const tgt of [...aiKids, ...remotePlayers.values()]) {
          if (tgt.id === rb.ownerId || tgt.koTimer > 0 || rb.hitIds.has(tgt.id)) continue
          if (Math.hypot(tgt.x - rb.x, tgt.z - rb.z) < rb.r + 0.85) {
            rb.hitIds.add(tgt.id)
            const len = Math.hypot(rb.vx, rb.vz) || 1
            const hit = applyKnockback(tgt, rb.vx / len, rb.vz / len, 15.2, 6.4, {
              isMega: true, isSteamroll: true, ownerId: rb.ownerId, isLocalShooter: rb.isLocal, sync: rb.isLocal, dmg: 52,
            })
            if (hit && rb.isLocal && tgt.hp > 0) {
              localScore += 3; setScore(localScore); rebuildLeaderboard()
              spawnPopup(tgt.x, 2.6, tgt.z, '⛄ 碾压 +3!', '#7be0c0')
            }
          }
        }
        const res = resolveWithProps(rb.x, rb.z, rb.r)
        if (rb.life <= 0 || Math.hypot(res.x - rb.x, res.z - rb.z) > 0.35) {
          spawnBurst(rb.x, rb.r, rb.z, 22, 6.0, 'snow')
          spawnShockwave(rb.x, 0.2, rb.z, '#e8f6ff', 3.0, true)
          scene.remove(rb.mesh); rb.mesh.geometry.dispose()
          rollingBoulders.splice(i, 1)
        }
      }

      // Remote Online Players
      for (const rp of remotePlayers.values()) {
        if (stepKnockbackMotion(rp, dt, false)) { rp.tx = rp.x; rp.tz = rp.z }
        else {
          const ddx = rp.tx - rp.x; const ddz = rp.tz - rp.z
          const spd = Math.hypot(ddx, ddz) / Math.max(0.016, dt)
          rp.x += ddx * Math.min(1, dt * 10); rp.z += ddz * Math.min(1, dt * 10)
          rp.y += (rp.ty - rp.y) * Math.min(1, dt * 10)
          rp.rot = lerpAngle(rp.rot, rp.trot, Math.min(1, dt * 10))
          rp.stepDist += Math.hypot(ddx, ddz)
          if (rp.stepDist > 0.55) { rp.stepDist = 0; trail.stamp(rp.x, rp.z, 0.42, 0.5) }
          rp.char.root.position.set(rp.x, rp.y, rp.z); rp.char.root.rotation.y = rp.rot
          rp.char.playAnim(spd > 0.45 ? (spd > 9 ? 'sprint' : 'walk') : 'idle')
          rp.char.update(dt); stepPhysicsVisuals(rp, dt)
        }
        if (rp.emoteTimer > 0) { rp.emoteTimer -= dt; if (rp.emoteTimer <= 0) rp.char.setLabel(rp.name, '') }
      }

      // Autonomous NPCs (Weapon Seekers + Skill Casters!)
      for (const ai of aiKids) {
        if (ai.koTimer > 0) { stepPhysicsVisuals(ai, dt); continue }
        if (!stepKnockbackMotion(ai, dt, false)) {
          ai.nextThink -= dt
          if (ai.nextThink <= 0) {
            ai.nextThink = rand(1.6, 3.6)
            // Seek nearby weapon if unarmed!
            let targetWp = null
            if (!ai.weapon) {
              for (const gw of groundWeapons) {
                if (Math.hypot(gw.x - ai.x, gw.z - ai.z) < 14) { targetWp = gw; break }
              }
            }
            if (targetWp) { ai.targetX = targetWp.x; ai.targetZ = targetWp.z }
            else {
              const cand = resolveWithProps(rand(-32, 32), rand(-32, 32), 0.7)
              ai.targetX = cand.x; ai.targetZ = cand.z
            }
          }
          const dx = ai.targetX - ai.x; const dz = ai.targetZ - ai.z
          const dist = Math.hypot(dx, dz)
          let aiSpd = 0
          if (dist > 1.2) {
            aiSpd = (isOnPond(ai.x, ai.z) ? 6.0 : 4.7) * (ai.speedBuffTimer > 0 ? 1.28 : 1.0)
            const next = resolveWithProps(ai.x + (dx / dist) * aiSpd * dt, ai.z + (dz / dist) * aiSpd * dt, 0.6)
            ai.x = next.x; ai.z = next.z
            ai.rot = lerpAngle(ai.rot, Math.atan2(dx, dz), Math.min(1, dt * 8))
            ai.tiltX = 0.08
            ai.stepDist += aiSpd * dt
            if (ai.stepDist > 0.72) { ai.stepDist = 0; trail.stamp(ai.x, ai.z, 0.4, 0.42) }
          } else ai.tiltX = 0
          ai.char.root.position.set(ai.x, ai.y, ai.z); ai.char.root.rotation.y = ai.rot
          ai.char.playAnim(aiSpd > 0.4 ? 'walk' : 'idle')
          ai.char.update(dt); stepPhysicsVisuals(ai, dt)

          // Autonomous NPC Skills!
          ai.nextSkill -= dt
          if (ai.nextSkill <= 0 && ai.skillCd <= 0 && localPlayer) {
            ai.nextSkill = rand(8.0, 15.0)
            const dLocal = Math.hypot(localPlayer.x - ai.x, localPlayer.z - ai.z)
            if (dLocal < 22) {
              const sk = getCharSkill(ai.charIdx)
              ai.skillCd = sk.cd + 2.5
              executeSkill(ai, sk.id, { isLocal: false, remote: true })
            }
          }

          ai.nextThrow -= dt
          if (ai.nextThrow <= 0 && localPlayer) {
            ai.nextThrow = rand(2.8, 5.8)
            // Disguised snowman players evade NPC targeting!
            const pool = [
              ...(localPlayer.koTimer <= 0 && !localPlayer.disguised ? [localPlayer] : []),
              ...aiKids.filter((k) => k.id !== ai.id && k.koTimer <= 0),
            ]
            const tgt = pool.length ? pick(pool) : null
            if (tgt) {
              const td = Math.hypot(tgt.x - ai.x, tgt.z - ai.z)
              if (td < 20 && td > 2.4) {
                fireFromActor(ai, tgt.x + rand(-0.6, 0.6), tgt.z + rand(-0.6, 0.6), 0.15, false)
                if (Math.random() < 0.2) { const em = pick(EMOTES); ai.char.setLabel(ai.name, em.emoji); ai.emoteTimer = 2.0 }
              }
            }
          }
        }
        if (ai.emoteTimer > 0) { ai.emoteTimer -= dt; if (ai.emoteTimer <= 0) ai.char.setLabel(ai.name, '') }
      }

      // Entity Separation + Domino Chain Bowling!
      const allActors = [...(localPlayer ? [localPlayer] : []), ...remotePlayers.values(), ...aiKids].filter((a) => a.koTimer <= 0)
      for (let i = 0; i < allActors.length; i++) {
        const a = allActors[i]
        for (let j = i + 1; j < allActors.length; j++) {
          const b = allActors[j]
          const dx = b.x - a.x; const dz = b.z - a.z
          const d = Math.hypot(dx, dz)
          if (d < 0.92 && d > 0.0001 && Math.abs(a.y - b.y) < 1.25) {
            const nx = dx / d; const nz = dz / d
            const spdA = Math.hypot(a.vx, a.vz); const spdB = Math.hypot(b.vx, b.vz)
            if ((a.knockState === 'airborne' || a.knockState === 'sliding') && spdA > 4.4 && b.knockState === 'none' && !a.dominoHitSet?.has(b.id)) {
              a.dominoHitSet?.add(b.id)
              const byMe = a.dominoOwner === localIdRef.current
              applyKnockback(b, nx, nz, Math.max(7.8, spdA * 0.8), 4.4, { isDomino: true, ownerId: a.dominoOwner, isLocalShooter: byMe, sync: byMe, dmg: 24 })
              if (byMe && b.hp > 0) {
                const pts = (elapsed < feverEndAt ? 2 : 1) * 2
                localScore += pts; setScore(localScore); rebuildLeaderboard()
                spawnPopup(b.x, b.y + 2.5, b.z, `多米诺 +${pts}!`, '#ffde59')
              }
            } else if ((b.knockState === 'airborne' || b.knockState === 'sliding') && spdB > 4.4 && a.knockState === 'none' && !b.dominoHitSet?.has(a.id)) {
              b.dominoHitSet?.add(a.id)
              const byMe = b.dominoOwner === localIdRef.current
              applyKnockback(a, -nx, -nz, Math.max(7.8, spdB * 0.8), 4.4, { isDomino: true, ownerId: b.dominoOwner, isLocalShooter: byMe, sync: byMe, dmg: 24 })
              if (byMe && a.hp > 0) {
                const pts = (elapsed < feverEndAt ? 2 : 1) * 2
                localScore += pts; setScore(localScore); rebuildLeaderboard()
                spawnPopup(a.x, a.y + 2.5, a.z, `多米诺 +${pts}!`, '#ffde59')
              }
            } else {
              const overlap = (0.92 - d) * 0.5
              const pa = resolveWithProps(a.x - nx * overlap, a.z - nz * overlap, 0.52)
              const pb = resolveWithProps(b.x + nx * overlap, b.z + nz * overlap, 0.52)
              a.x = pa.x; a.z = pa.z; b.x = pb.x; b.z = pb.z
            }
          }
        }
      }

      // Holiday Train Collision
      if (train) {
        const cars = [train.loco, train.tender, train.wagon]
        for (const actor of allActors) {
          if (actor.trainCooldown > 0 || actor.y > 1.35) continue
          for (const car of cars) {
            if (Math.hypot(actor.x - car.position.x, actor.z - car.position.z) < 1.24) {
              actor.trainCooldown = 1.6
              const outLen = Math.hypot(actor.x, actor.z) || 1
              applyKnockback(actor, actor.x / outLen, actor.z / outLen, 13.0, 6.0, {
                isMega: true, isTrain: true, sync: actor === localPlayer, dmg: 40,
              })
              if (actor === localPlayer) { spawnPopup(actor.x, 2.2, actor.z, '🚂 撞飞!', '#ffb35c'); showToast('🚂 被小火车撞飞啦') }
              break
            }
          }
        }
      }

      // Projectiles (Snowballs, Ice Spread, Cannon AoE, Bouncing Gift Bombs, Piercing Giant Balls!)
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i]
        p.life -= dt
        if (p.fuse > 0) p.fuse -= dt
        p.vy -= 20 * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        p.mesh.position.set(p.x, Math.max(0.15, p.y), p.z)
        if (p.kind === 'bomb') p.mesh.rotation.x += 8 * dt

        p.trailTick += dt
        if (p.trailTick > 0.044) {
          p.trailTick = 0
          const tone = p.kind === 'cannon' || p.mega ? 'gold' : p.kind === 'bomb' ? 'pink' : p.style === 'triple' ? 'ice' : 'snow'
          spawnBurst(p.x, Math.max(0.2, p.y), p.z, 1, 0.35, tone, p.mega ? 1.15 : 0.65)
        }

        let explode = false
        let removeProj = false
        if (p.y < 1.05) {
          for (const bk of BUNKER_SPOTS) {
            if (Math.hypot(p.x - bk.x, p.z - bk.z) < 1.48 + p.radius) { explode = true; removeProj = true; break }
          }
        }

        if (!removeProj) {
          for (const tgt of allActors) {
            if (tgt.id === p.ownerId || p.hitIds.has(tgt.id)) continue
            if (Math.hypot(p.x - tgt.x, p.z - tgt.z) < 0.85 + p.radius && p.y > tgt.y && p.y < tgt.y + 1.95) {
              p.hitIds.add(tgt.id)
              if (p.aoe > 0) { explode = true; removeProj = true; break }
              const kLen = Math.hypot(p.vx, p.vz) || 1
              const isKnock = p.mega || tgt.stumbleTimer > 0
              const hit = applyKnockback(tgt, p.vx / kLen, p.vz / kLen, p.mega ? 13.8 : 7.8, p.mega ? 5.9 : 3.2, {
                isMega: p.mega, ownerId: p.ownerId, isLocalShooter: p.isLocal, sync: p.isLocal,
                dmg: p.damage, weaponKind: p.kind === 'spread' ? 'spread' : '',
              })
              if (hit && p.isLocal && tgt.hp > 0) {
                const nowMs = performance.now()
                localCombo = nowMs - lastHitAt < 4500 ? localCombo + 1 : 1
                lastHitAt = nowMs
                const feverMul = elapsed < feverEndAt ? 2 : 1
                const pts = (p.mega ? 2 : 1) * feverMul
                localScore += pts; setScore(localScore); setCombo(localCombo)
                if (localCombo === 3) snowAudio.playVictory()
                rebuildLeaderboard()
                spawnPopup(tgt.x, tgt.y + 2.35, tgt.z, p.mega ? `暴击 +${pts}!` : isKnock ? `击倒 +${pts}!` : `+${pts}`, p.mega ? '#ffaa55' : '#ffde59')
              } else if (!p.isLocal) {
                const aiS = aiKids.find((k) => k.id === p.ownerId)
                if (aiS && Math.random() < 0.2) { aiS.score = (aiS.score || 0) + 1; rebuildLeaderboard() }
              }
              if (!p.pierce) { removeProj = true; break }
            }
          }
        }

        if (!removeProj) {
          for (const [smId, sm] of snowmen.entries()) {
            const { data, obj } = sm
            if (Math.hypot(p.x - data.x, p.z - data.z) < (data.scale ?? 1) * 0.95 + p.radius && p.y < (obj.topY || 2.8) + 0.4) {
              const kLen = Math.hypot(p.vx, p.vz) || 1
              obj.wobbleVel = (obj.wobbleVel || 0) + (p.mega ? 9.5 : 5.4)
              obj.hitDirX = p.vx / kLen; obj.hitDirZ = p.vz / kLen

              // ATTACKING YOUR OWN SNOWMAN REPAIRS / REPLENISHES ITS SNOW-HP!!
              if (sm.ownerId === p.ownerId || (sm.isSeed && p.isLocal)) {
                const healAmt = p.mega ? 52 : 28
                sm.hp = Math.min(sm.maxHp, sm.hp + healAmt)
                sm.hpUi.draw(sm.hp, sm.maxHp, sm.isMine)
                sm.hpUi.sp.visible = sm.hp < sm.maxHp
                spawnBurst(p.x, Math.max(1.0, p.y), p.z, 12, 3.8, 'mint')
                if (p.isLocal) {
                  snowAudio.playStackBall(3)
                  spawnPopup(data.x, (obj.topY || 2.6) + 0.45, data.z, `⛄ +${healAmt} 雪量`, '#19c8b9')
                  net.sendEvent({ type: 'sm-repair', id: smId, hp: sm.hp })
                }
              } else {
                // Enemy snowball damages snowman tower!
                const dmg = p.damage || (p.mega ? 36 : 18)
                sm.hp = Math.max(0, sm.hp - dmg)
                sm.hpUi.draw(sm.hp, sm.maxHp, sm.isMine)
                sm.hpUi.sp.visible = sm.hp < sm.maxHp
                spawnImpactCone(p.x, p.y, p.z, obj.hitDirX, obj.hitDirZ, 12, 5.4)
                if (sm.hp <= 0 && !sm.isSeed) {
                  spawnBurst(data.x, 1.8, data.z, 28, 6.8, 'snow')
                  spawnShockwave(data.x, 0.3, data.z, '#ef6d66', 3.4, true)
                  scene.remove(obj.root); sm.hpUi.tex.dispose(); sm.hpUi.mat.dispose()
                  snowmen.delete(smId); setSnowmanCount(snowmen.size)
                  if (p.isLocal) {
                    localScore += 4; setScore(localScore); rebuildLeaderboard()
                    spawnPopup(data.x, 2.4, data.z, '💥 摧毁雪人 +4!', '#ef6d66')
                    net.sendEvent({ type: 'sm-destroy', id: smId })
                  }
                } else if (p.isLocal) {
                  net.sendEvent({ type: 'sm-damage', id: smId, hp: sm.hp })
                }
              }
              if (p.aoe > 0) explode = true
              removeProj = true; break
            }
          }
        }

        if (p.y <= 0.14) {
          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1; p.y = 0.16; p.vy = Math.abs(p.vy) * 0.56
            p.vx *= 0.72; p.vz *= 0.72
            snowAudio.playBounce(); spawnBurst(p.x, 0.18, p.z, 5, 2.2)
          } else {
            if (p.aoe > 0) explode = true
            else { spawnBurst(p.x, 0.15, p.z, 6, 2.5); trail.stamp(p.x, p.z, p.radius * 1.4, 0.45) }
            removeProj = true
          }
        }
        if ((p.fuse !== 0 && p.fuse <= 0) || p.life <= 0) {
          if (p.aoe > 0) explode = true
          removeProj = true
        }

        if (explode && p.aoe > 0) {
          snowAudio.playWeaponHit(p.kind === 'bomb' ? 'bomb' : 'cannon')
          triggerAoE(p.x, p.z, p.aoe, p.damage, 13.8, 6.2, {
            ownerId: p.ownerId, isLocal: p.isLocal,
            tone: p.kind === 'bomb' ? 'pink' : 'gold', color: p.kind === 'bomb' ? '#f584b4' : '#ffae52',
            label: p.kind === 'bomb' ? '🎁 爆!' : '💣 轰!',
          })
          spawnFirework(p.x, Math.max(1.2, p.y), p.z)
        }
        if (removeProj) { scene.remove(p.mesh); projectiles.splice(i, 1) }
      }

      // Micro Radar Compass Update (~8Hz)
      if (localPlayer && ts - lastRadarSync > 125) {
        lastRadarSync = ts
        setRadarData({
          self: { x: localPlayer.x, z: localPlayer.z, rot: localPlayer.rot },
          entities: [
            ...Array.from(remotePlayers.values()).map((r) => ({ x: r.x, z: r.z, kind: 'peer' })),
            ...aiKids.filter((a) => a.koTimer <= 0).map((a) => ({ x: a.x, z: a.z, kind: 'npc' })),
          ],
          weapons: groundWeapons.map((w) => ({ x: w.x, z: w.z, color: w.type.color })),
          ponds: ICE_PONDS,
          radius: WORLD_RADIUS,
        })
      }

      // Floating Popups Projection (~30Hz)
      if (popupsRaw.length > 0 && ts - lastPopupSync > 32) {
        lastPopupSync = ts
        const w = container.clientWidth; const h = container.clientHeight
        const projected = []
        for (let i = popupsRaw.length - 1; i >= 0; i--) {
          const pop = popupsRaw[i]; pop.age += 0.032
          if (pop.age >= pop.dur) { popupsRaw.splice(i, 1); continue }
          projVec.set(pop.wx, pop.wy + pop.age * 1.85, pop.wz).project(camera)
          if (projVec.z >= -1 && projVec.z <= 1) {
            projected.push({ id: pop.id, x: (projVec.x * 0.5 + 0.5) * w, y: (-projVec.y * 0.5 + 0.5) * h, text: pop.text, color: pop.color })
          }
        }
        setFloatingPopups(projected)
      }

      // Living Snowman Turrets (auto-attack enemies!) & Friendly Heal Auras!
      for (const sm of snowmen.values()) {
        const { obj, data } = sm
        obj.wobbleAngle = obj.wobbleAngle || 0; obj.wobbleVel = obj.wobbleVel || 0
        if (Math.abs(obj.wobbleAngle) > 0.002 || Math.abs(obj.wobbleVel) > 0.01) {
          obj.wobbleVel += (-95 * obj.wobbleAngle - 6.2 * obj.wobbleVel) * dt
          obj.wobbleAngle += obj.wobbleVel * dt
          obj.tiltGroup.rotation.z = -obj.wobbleAngle * (obj.hitDirX ?? 1) * 0.95
          obj.tiltGroup.rotation.x = obj.wobbleAngle * (obj.hitDirZ ?? 0) * 0.95
        } else { obj.tiltGroup.rotation.z = 0; obj.tiltGroup.rotation.x = 0 }

        if (sm.isSeed) continue

        // Friendly Heal Aura for owner!
        if (sm.isMine && localPlayer && localPlayer.koTimer <= 0 && localPlayer.hp < MAX_HP) {
          if (Math.hypot(localPlayer.x - data.x, localPlayer.z - data.z) < 4.5) {
            const hasMintOrSanta = (data.decos || []).includes('scarf-mint') || (data.decos || []).includes('santa-hat')
            localPlayer.hp = Math.min(MAX_HP, localPlayer.hp + (hasMintOrSanta ? 12 : 8) * dt)
            localPlayer.char?.setHp?.(localPlayer.hp, MAX_HP)
            setHp(Math.round(localPlayer.hp))
            sm.healSparkTick += dt
            if (sm.healSparkTick > 0.5) {
              sm.healSparkTick = 0
              spawnBurst(localPlayer.x, 1.15, localPlayer.z, 2, 1.8, 'mint', 0.72)
            }
          }
        }

        // Auto-Attack Nearest Hostile NPC / Enemy!
        sm.nextShot -= dt
        if (sm.nextShot <= 0 && sm.hp > 0) {
          const hasBoost = (data.decos || []).includes('lights') || (data.decos || []).includes('crown')
          sm.nextShot = hasBoost ? 1.9 : 2.6
          const candidates = sm.isMine
            ? aiKids.filter((a) => a.koTimer <= 0)
            : [...(localPlayer && localPlayer.koTimer <= 0 && !localPlayer.disguised ? [localPlayer] : []), ...aiKids.filter((a) => a.koTimer <= 0)]
          let best = null; let bestD = 16.5
          for (const c of candidates) {
            const d = Math.hypot(c.x - data.x, c.z - data.z)
            if (d < bestD && d > 1.8) { bestD = d; best = c }
          }
          if (best) {
            const dx = best.x - data.x; const dz = best.z - data.z
            const ft = Math.max(0.38, bestD / 18)
            const sy = Math.min(3.2, (obj.topY || 2.2) * 0.72)
            const dmg = 16 + (obj.ballCount || 3) * 3
            obj.wobbleVel = 4.6; obj.hitDirX = dx / bestD; obj.hitDirZ = dz / bestD
            spawnProjectile({
              ownerId: sm.ownerId, isLocal: sm.isMine,
              x: data.x + (dx / bestD) * 0.75, y: sy, z: data.z + (dz / bestD) * 0.75,
              vx: dx / ft, vy: (0.85 - sy + 0.5 * 20 * ft * ft) / ft, vz: dz / ft,
              radius: 0.24, mega: (obj.ballCount || 3) >= 5, damage: dmg, kind: 'snow',
            })
            spawnBurst(data.x, sy, data.z, 4, 2.2, 'ice', 0.75)
          }
        }
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i]; sw.age += dt
        const t = Math.min(1, sw.age / sw.dur)
        sw.mesh.scale.setScalar(0.35 + (1 - Math.pow(1 - t, 3)) * sw.maxScale)
        if (!sw.flat) sw.mesh.lookAt(camera.position)
        sw.mat.opacity = (1 - t) * 0.88
        if (sw.age >= sw.dur) { scene.remove(sw.mesh); sw.mat.dispose(); shockwaves.splice(i, 1) }
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]; const ud = b.userData
        ud.life -= dt; ud.vy -= ud.gravity * dt
        b.position.x += ud.vx * dt; b.position.y += ud.vy * dt; b.position.z += ud.vz * dt
        b.scale.setScalar(Math.max(0.01, ud.life / ud.maxLife) * ud.scaleMul * 1.25)
        if (ud.life <= 0 || b.position.y < -0.1) { scene.remove(b); bursts.splice(i, 1) }
      }

      const sp = snowGeo.attributes.position.array
      for (let i = 0; i < snowCount; i++) {
        const idx = i * 3
        sp[idx + 1] -= snowSpeed[i] * dt
        sp[idx] += Math.sin(elapsed * 0.72 + i) * 0.014
        if (sp[idx + 1] < 0) { sp[idx + 1] = 34; sp[idx] = rand(-64, 64); sp[idx + 2] = rand(-64, 64) }
      }
      snowGeo.attributes.position.needsUpdate = true
      trail.tickFade(ts)
      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(frame)

    return () => {
      disposed = true; cancelAnimationFrame(rafId); net.destroy()
      window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('resize', onResize)
      dom.removeEventListener('pointermove', onPointerMove); dom.removeEventListener('pointerdown', onPointerDown)
      dom.removeEventListener('wheel', onWheel); window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('contextmenu', onContext)
      clearBuildPreview()
      softSnowTex.dispose(); warmGlowTex.dispose(); snowMaps.bumpMap.dispose(); snowMaps.roughnessMap.dispose()
      skyGeo.dispose(); skyMat.dispose()
      starGeo.dispose(); starMat.dispose(); moonHaloMat.dispose(); snowGeo.dispose(); snowMat.dispose()
      arcDotGeo.dispose(); arcDotMat.dispose(); aimRingMat.dispose(); chuteGeo.dispose()
      beaconGeo.dispose(); ropeGeo.dispose(); ropeMat.dispose(); ballGeo.dispose()
      ballMat.dispose(); shockGeo.dispose(); megaBallMat.dispose(); rapidBallMat.dispose()
      tripleBallMat.dispose(); cannonBallMat.dispose(); bombBallMat.dispose(); puffGeo.dispose()
      if (fadedTreeMat) fadedTreeMat.dispose()
      shockwaves.forEach((sw) => { scene.remove(sw.mesh); sw.mat.dispose() })
      rollingBoulders.forEach((rb) => { scene.remove(rb.mesh); rb.mesh.geometry.dispose() })
      Object.values(puffMats).forEach((m) => m.dispose())
      renderer.dispose(); trail.texture.dispose()
    }
  }, [roomName])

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
    joyRef.current.dx = cx / maxR; joyRef.current.dy = cy / maxR
    if (knobRef.current) knobRef.current.style.transform = `translate(calc(-50% + ${cx}px), calc(-50% + ${cy}px))`
  }
  const onJoyEnd = () => {
    joyRef.current.active = false; joyRef.current.dx = 0; joyRef.current.dy = 0
    if (knobRef.current) knobRef.current.style.transform = 'translate(-50%, -50%)'
  }

  return (
    <div className="snow-arena-root">
      <audio ref={bgmRef} src={`${import.meta.env.BASE_URL}audio/silent-night-music-box.mp3`} loop preload="none" />
      <div ref={mountRef} className="snow-arena-canvas" />
      <div
        ref={hitFlashRef}
        aria-hidden="true"
        style={{ position: 'fixed', inset: 0, pointerEvents: 'none', opacity: 0, zIndex: 18, transition: 'opacity 0.05s linear' }}
      />
      <SnowHud
        profile={profile}
        charOptions={CHAR_OPTIONS}
        onUpdateProfile={handleUpdateProfile}
        onlineInfo={onlineInfo}
        aiCount={aiCountState}
        snowmanCount={snowmanCount}
        score={score}
        combo={combo}
        hp={hp}
        maxHp={MAX_HP}
        koTimer={koTimer}
        skill={skillHud}
        onSkill={() => apiRef.current?.skill()}
        weapon={weaponHud}
        radarData={radarData}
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
        stackCount={stackCount}
        maxStack={MAX_SNOWMAN_STACK}
        activeDecos={activeDecos}
        decoOptions={SNOWMAN_DECOS}
        onToggleDeco={(id) => apiRef.current?.toggleDeco(id)}
        onFinishSnowman={() => apiRef.current?.finishSnowman()}
        disguised={disguised}
        onToggleDisguise={() => apiRef.current?.toggleDisguise()}
        chargePct={chargePct}
        toast={toast}
        loadingPct={loadingPct}
        roomName={roomName}
        onSwitchRoom={handleSwitchRoom}
        onBuild={() => apiRef.current?.build()}
        onCancelBuild={() => apiRef.current?.cancelBuild()}
        onJump={() => apiRef.current?.jump()}
        onThrowBtn={() => apiRef.current?.throwBtn()}
        onThrowStart={() => apiRef.current?.throwStart()}
        onThrowEnd={() => apiRef.current?.throwEnd()}
        onEmote={(txt) => apiRef.current?.sendEmote(txt)}
        onJoyStart={onJoyStart}
        onJoyMove={onJoyMove}
        onJoyEnd={onJoyEnd}
        knobRef={knobRef}
      />
    </div>
  )
}
