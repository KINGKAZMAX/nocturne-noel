import React, { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import {
  AI_COUNT, AI_NAMES, BUNKER_SPOTS, CABIN_SPOTS, CHAR_OPTIONS, DEFAULT_ROOM,
  EMOTES, ICE_POND, MAX_SNOWMEN, RANDOM_PLAYER_NAMES, SNOW_MOUND_SPOTS,
  TRAIN_RADIUS, WORLD_RADIUS, isOnPond, makeRoomFromUrl, resolveObstacles,
} from './constants'
import { snowAudio } from './audio'
import { createSnowNet } from './net'
import {
  buildCabinMesh, createSnowTrailController,
} from './meshes'
import {
  createHolidayTrain, createKenneyCharacter, createKenneySnowman,
  instantiateProp, loadSnowAssets,
} from './assets'
import { SnowHud } from './SnowHud'
import './snow.css'

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

function makeId(prefix = 'p') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

export function SnowArena({ onSwitchToTree }) {
  const mountRef = useRef(null)
  const localIdRef = useRef(makeId('me'))
  const bgmRef = useRef(null)

  const [profile, setProfile] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('snow-profile-v2') || 'null')
      if (saved?.name && Number.isInteger(saved.charIdx)) return saved
    } catch {}
    return {
      name: pick(RANDOM_PLAYER_NAMES),
      charIdx: Math.floor(Math.random() * CHAR_OPTIONS.length),
    }
  })

  const [roomName, setRoomName] = useState(makeRoomFromUrl)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [leaderboard, setLeaderboard] = useState([])
  const [snowmanCount, setSnowmanCount] = useState(3)
  const [onlineInfo, setOnlineInfo] = useState({ count: 1, rtcCount: 0, mode: 'local-ready', roomName })
  const [muted, setMuted] = useState(false)
  const [musicPlaying, setMusicPlaying] = useState(false)
  const [buildStep, setBuildStep] = useState(0)
  const [chargePct, setChargePct] = useState(0)
  const [toast, setToast] = useState('')
  const [loadingPct, setLoadingPct] = useState(8)

  const apiRef = useRef(null)
  const joyRef = useRef({ active: false, dx: 0, dy: 0, originX: 0, originY: 0 })
  const knobRef = useRef(null)
  const toastTimer = useRef(null)
  const profileRef = useRef(profile)
  profileRef.current = profile

  const showToast = (msg) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2300)
  }

  useEffect(() => {
    try { localStorage.setItem('snow-profile-v2', JSON.stringify(profile)) } catch {}
    apiRef.current?.updateProfile(profile)
  }, [profile])

  useEffect(() => {
    snowAudio.setMuted(muted)
  }, [muted])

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
    const clean = String(rawRoom || '').trim().replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 24) || DEFAULT_ROOM
    window.location.hash = `room=${clean}`
    setRoomName(clean)
    showToast(`已进入联机雪场：${clean}`)
  }

  // Main Three.js + Kenney CC0 GLB + Physics + Multiplayer Engine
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
    renderer.toneMappingExposure = 1.08
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new T.Scene()
    scene.background = new T.Color('#6f96c7')
    scene.fog = new T.Fog('#9cbbe0', 38, 96)

    const camera = new T.PerspectiveCamera(48, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 190)
    const startX = 0
    const startZ = 10.6
    const initDist = container.clientWidth < 760 ? 15.8 : 13.8
    const initH = container.clientWidth < 760 ? 9.8 : 8.2
    // Frame 0 starts elevated behind player — ZERO under-ground clip!
    camera.position.set(startX, initH, startZ + initDist)
    camera.lookAt(startX, 1.35, startZ)

    // --- Bright Cozy Nordic Twilight Sky Dome ---
    const skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y, 0.0, 1.0);
          vec3 col = mix(vec3(0.80, 0.88, 0.97), vec3(0.30, 0.48, 0.74), smoothstep(0.0, 0.36, h));
          col = mix(col, vec3(0.11, 0.20, 0.39), smoothstep(0.32, 0.92, h));
          float band = exp(-abs(h - (0.34 + sin(vPos.x * 0.04 + uTime * 0.28) * 0.045)) * 16.0);
          float shimmer = 0.5 + 0.5 * sin(vPos.x * 0.14 + uTime * 0.55);
          col += vec3(0.24, 0.90, 0.74) * band * shimmer * 0.28;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    scene.add(new T.Mesh(new T.SphereGeometry(120, 32, 20), skyMat))

    const moon = new T.Mesh(
      new T.CircleGeometry(4.4, 32),
      new T.MeshBasicMaterial({ color: '#fff8e2' })
    )
    moon.position.set(-28, 36, -76)
    moon.lookAt(0, 0, 0)
    scene.add(moon)

    // --- Crisp Bright Winter Lighting ---
    scene.add(new T.HemisphereLight('#e4f2ff', '#92aec9', 1.15))
    const sun = new T.DirectionalLight('#fff2da', 1.5)
    sun.position.set(22, 34, 18)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 4
    sun.shadow.camera.far = 96
    const sd = 34
    sun.shadow.camera.left = -sd
    sun.shadow.camera.right = sd
    sun.shadow.camera.top = sd
    sun.shadow.camera.bottom = -sd
    scene.add(sun)

    // --- Fluffy Snowy Field with Live Dynamic Footprints & Rolling Trails ---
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

    // Frozen Sparkling Ice Pond (+32% speed slide!)
    const pond = new T.Mesh(
      new T.CircleGeometry(1, 40),
      new T.MeshStandardMaterial({
        color: '#a8dcf6',
        roughness: 0.14,
        metalness: 0.35,
        emissive: '#4d93bd',
        emissiveIntensity: 0.2,
      })
    )
    pond.rotation.x = -Math.PI / 2
    pond.scale.set(ICE_POND.rx, ICE_POND.rz, 1)
    pond.position.set(ICE_POND.x, 0.02, ICE_POND.z)
    pond.receiveShadow = true
    scene.add(pond)

    // Aim Reticle Ring on Snow
    const aimRing = new T.Mesh(
      new T.RingGeometry(0.42, 0.56, 24),
      new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, transparent: true, opacity: 0.78 })
    )
    aimRing.rotation.x = -Math.PI / 2
    aimRing.position.y = 0.06
    aimRing.visible = false
    scene.add(aimRing)

    // Far gentle snowy peaks horizon
    const peakMat = new T.MeshStandardMaterial({ color: '#dae8f8', roughness: 0.95 })
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const r = 70 + (i % 3) * 6
      const h = 16 + (i % 4) * 7
      const peak = new T.Mesh(new T.ConeGeometry(16 + (i % 3) * 4, h, 6), peakMat)
      peak.position.set(Math.cos(a) * r, h * 0.45 - 2, Math.sin(a) * r)
      peak.rotation.y = a
      scene.add(peak)
    }

    // Warm Cozy Nordic Cabins around the outer village square
    CABIN_SPOTS.forEach((spot) => scene.add(buildCabinMesh(spot)))

    // Snowfall particles
    const snowCount = 780
    const snowPos = new Float32Array(snowCount * 3)
    const snowSpeed = new Float32Array(snowCount)
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = rand(-46, 46)
      snowPos[i * 3 + 1] = rand(0, 28)
      snowPos[i * 3 + 2] = rand(-46, 46)
      snowSpeed[i] = rand(1.5, 3.2)
    }
    const snowGeo = new T.BufferGeometry()
    snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3))
    const snowPoints = new T.Points(
      snowGeo,
      new T.PointsMaterial({ color: '#ffffff', size: 0.25, transparent: true, opacity: 0.85 })
    )
    scene.add(snowPoints)

    // Train circular track visual ring (centered at TRAIN_RADIUS = 5.4)
    const trackOuter = new T.Mesh(
      new T.RingGeometry(TRAIN_RADIUS - 0.36, TRAIN_RADIUS + 0.36, 64),
      new T.MeshStandardMaterial({ color: '#5c4b3c', roughness: 0.9, side: T.DoubleSide })
    )
    trackOuter.rotation.x = -Math.PI / 2
    trackOuter.position.y = 0.03
    scene.add(trackOuter)

    // Snowball splatter particles & projectiles
    const projectiles = []
    const bursts = []
    const ballGeo = new T.SphereGeometry(1, 12, 10)
    const ballMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, emissive: '#d8edff', emissiveIntensity: 0.16 })
    const puffGeo = new T.SphereGeometry(0.11, 6, 6)
    const puffMat = new T.MeshBasicMaterial({ color: '#f8fcff' })

    const spawnBurst = (x, y, z, count = 14, power = 4.6) => {
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(puffGeo, puffMat)
        m.position.set(x, y, z)
        const a = rand(0, Math.PI * 2)
        const spd = rand(1.1, power)
        m.userData = {
          vx: Math.cos(a) * spd,
          vy: rand(2.1, power * 1.1),
          vz: Math.sin(a) * spd,
          life: rand(0.38, 0.78),
        }
        scene.add(m)
        bursts.push(m)
      }
    }

    const spawnProjectile = ({ ownerId, isLocal, x, y, z, vx, vy, vz, radius = 0.22, mega = false }) => {
      const mesh = new T.Mesh(ballGeo, ballMat)
      mesh.scale.setScalar(radius)
      mesh.position.set(x, y, z)
      mesh.castShadow = true
      scene.add(mesh)
      projectiles.push({ ownerId, isLocal, x, y, z, vx, vy, vz, radius, mega, mesh, life: 2.8 })
    }

    // Dynamic state holders populated once Kenney GLBs finish loading
    let assets = null
    let train = null
    let localPlayer = null
    let aiKids = []
    const remotePlayers = new Map()
    const snowmen = new Map()
    let localScore = 0
    let localCombo = 0
    let lastHitAt = 0

    // Rolling Snowball Builder State
    const buildState = {
      step: 0,
      radius: 0.38,
      base: null,
      mid: null,
      placedMeshes: [],
    }
    const rollingMat = new T.MeshStandardMaterial({ color: '#fbfdff', roughness: 0.85 })
    const rollingBall = new T.Mesh(new T.SphereGeometry(1, 18, 16), rollingMat)
    rollingBall.castShadow = true
    rollingBall.visible = false
    scene.add(rollingBall)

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
      scene.add(obj.root)
      snowmen.set(data.id, { data, obj })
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
      setLeaderboard(list.slice(0, 5))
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
          rp = {
            id,
            x: st.x ?? 0, z: st.z ?? 9, y: st.y ?? 0, rot: st.rot ?? 0,
            tx: st.x ?? 0, tz: st.z ?? 9, ty: st.y ?? 0, trot: st.rot ?? 0,
            name: st.name || '雪友',
            charIdx: st.charIdx ?? 0,
            score: st.score ?? 0,
            hitTimer: 0, stepDist: 0, emoteTimer: 0,
            char: createKenneyCharacter(assets, st.charIdx ?? 0, st.name || '雪友', { isSelf: false, isReal: true }),
          }
          rp.char.root.position.set(rp.x, rp.y, rp.z)
          scene.add(rp.char.root)
          remotePlayers.set(id, rp)
          showToast(`❄️ ${rp.name} 加入了雪场！`)
          rebuildLeaderboard()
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
          })
          const rp = remotePlayers.get(evt.senderId)
          rp?.char.playAnim('interact-right', { loop: false, speed: 1.5 })
        } else if (evt.type === 'snowman' && evt.data) {
          addSnowman(evt.data)
          spawnBurst(evt.data.x, 1.5, evt.data.z, 22, 5.4)
          snowAudio.playVictory()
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

    // --- Input State ---
    const keys = new Set()
    const raycaster = new T.Raycaster()
    const pointer = new T.Vector2()
    const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0)
    const hitPoint = new T.Vector3()
    let camYaw = 0
    let charging = false
    let chargeStart = 0
    let rightDrag = false
    let lastDragX = 0
    let lastTargetX = 0
    let lastTargetZ = 0

    const throwToward = (targetX, targetZ, charge = 0) => {
      if (!localPlayer) return
      const dx = targetX - localPlayer.x
      const dz = targetZ - localPlayer.z
      const rawDist = Math.hypot(dx, dz)
      const dist = Math.max(2.5, Math.min(26, rawDist))
      const dirX = rawDist > 0.01 ? dx / rawDist : Math.sin(localPlayer.rot)
      const dirZ = rawDist > 0.01 ? dz / rawDist : Math.cos(localPlayer.rot)
      localPlayer.rot = Math.atan2(dirX, dirZ)

      const flightTime = Math.max(0.32, Math.min(0.84, dist / (16.5 + charge * 9)))
      const gravity = 20
      const startY = localPlayer.y + 1.25
      const vx = dirX * (dist / flightTime)
      const vz = dirZ * (dist / flightTime)
      const vy = (0.72 - startY + 0.5 * gravity * flightTime * flightTime) / flightTime
      const mega = charge > 0.62
      const radius = 0.2 + charge * 0.24

      localPlayer.char.playAnim('interact-right', { loop: false, speed: 1.65 })
      spawnProjectile({
        ownerId: localPlayer.id, isLocal: true,
        x: localPlayer.x + dirX * 0.55, y: startY, z: localPlayer.z + dirZ * 0.55,
        vx, vy, vz, radius, mega,
      })
      net.sendEvent({
        type: 'throw',
        x: localPlayer.x + dirX * 0.55, y: startY, z: localPlayer.z + dirZ * 0.55,
        vx, vy, vz, radius, mega,
      })
      snowAudio.playThrow(charge)
    }

    const autoThrowAtNearest = (charge = 0.26) => {
      if (!localPlayer) return
      let best = null
      let bestD = 999
      for (const c of [...aiKids, ...Array.from(remotePlayers.values())]) {
        const d = Math.hypot(c.x - localPlayer.x, c.z - localPlayer.z)
        if (d < bestD && d < 24) { bestD = d; best = c }
      }
      if (best) throwToward(best.x, best.z, charge)
      else throwToward(localPlayer.x + Math.sin(localPlayer.rot) * 10, localPlayer.z + Math.cos(localPlayer.rot) * 10, charge)
    }

    const clearBuildPreview = () => {
      buildState.placedMeshes.forEach((m) => scene.remove(m))
      buildState.placedMeshes = []
      rollingBall.visible = false
      buildState.step = 0
      setBuildStep(0)
    }

    const advanceBuildSnowman = () => {
      if (!localPlayer) return
      if (buildState.step === 0) {
        buildState.step = 1
        buildState.radius = 0.42
        rollingBall.scale.setScalar(buildState.radius)
        rollingBall.visible = true
        setBuildStep(1)
        snowAudio.playStack(false)
        showToast('向前跑动滚大雪球，再点「堆雪人」放下底座！')
      } else if (buildState.step === 1) {
        const rBase = Math.max(0.75, Math.min(1.05, buildState.radius))
        const px = localPlayer.x + Math.sin(localPlayer.rot) * (rBase + 0.95)
        const pz = localPlayer.z + Math.cos(localPlayer.rot) * (rBase + 0.95)
        buildState.base = { x: px, z: pz, r: rBase }
        const m = new T.Mesh(new T.SphereGeometry(rBase, 18, 16), rollingMat)
        m.position.set(px, rBase * 0.8, pz)
        m.castShadow = true
        scene.add(m)
        buildState.placedMeshes.push(m)
        buildState.step = 2
        buildState.radius = 0.34
        setBuildStep(2)
        snowAudio.playStack(false)
        spawnBurst(px, rBase, pz, 10, 3.0)
        showToast('底座完成！继续滚中段雪球再按 B 叠上去！')
      } else if (buildState.step === 2) {
        const rMid = Math.max(0.54, Math.min(0.75, buildState.radius))
        buildState.mid = { r: rMid }
        const b = buildState.base
        const m = new T.Mesh(new T.SphereGeometry(rMid, 16, 14), rollingMat)
        m.position.set(b.x, b.r * 1.62 + rMid * 0.65, b.z)
        m.castShadow = true
        scene.add(m)
        buildState.placedMeshes.push(m)
        buildState.step = 3
        buildState.radius = 0.28
        setBuildStep(3)
        snowAudio.playStack(false)
        spawnBurst(b.x, b.r * 1.62, b.z, 10, 3.0)
        showToast('最后一步！再点一次召唤可爱大雪人！')
      } else if (buildState.step === 3) {
        const b = buildState.base
        const data = {
          id: makeId('sm'),
          x: b.x,
          z: b.z,
          scale: Math.max(0.88, Math.min(1.22, b.r / 0.85)),
          rot: Math.atan2(localPlayer.x - b.x, localPlayer.z - b.z),
        }
        clearBuildPreview()
        addSnowman(data)
        spawnBurst(data.x, 1.9, data.z, 28, 5.8)
        snowAudio.playVictory()
        net.sendEvent({ type: 'snowman', data })
        showToast('⛄ 礼帽大雪人堆好啦！所有在线玩家都能看到它！')
      }
    }

    const updateAim = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        lastTargetX = hitPoint.x
        lastTargetZ = hitPoint.z
        aimRing.position.set(hitPoint.x, 0.06, hitPoint.z)
        aimRing.visible = true
      }
    }

    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      const k = e.key.toLowerCase()
      keys.add(k)
      if (k === ' ' && localPlayer && localPlayer.y <= 0.02) {
        e.preventDefault()
        localPlayer.vy = 8.6
        localPlayer.char.playAnim('jump', { loop: false, speed: 1.25 })
        snowAudio.playJump()
      } else if (k === 'b') {
        advanceBuildSnowman()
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
      updateAim(e.clientX, e.clientY)
      charging = true
      chargeStart = performance.now()
      localPlayer.char.chargeBall.visible = true
    }
    const onPointerUp = (e) => {
      if (e.button === 2) { rightDrag = false; return }
      if (!charging || !localPlayer) return
      charging = false
      localPlayer.char.chargeBall.visible = false
      const pct = Math.min(1, (performance.now() - chargeStart) / 650)
      setChargePct(0)
      updateAim(e.clientX, e.clientY)
      throwToward(lastTargetX, lastTargetZ, pct)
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
    window.addEventListener('pointerup', onPointerUp)
    dom.addEventListener('contextmenu', onContext)

    apiRef.current = {
      build: advanceBuildSnowman,
      cancelBuild: clearBuildPreview,
      jump: () => {
        if (localPlayer && localPlayer.y <= 0.02) {
          localPlayer.vy = 8.6
          localPlayer.char.playAnim('jump', { loop: false, speed: 1.25 })
          snowAudio.playJump()
        }
      },
      throwBtn: () => autoThrowAtNearest(0.28),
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

    // --- Load ALL Kenney CC0 3D Holiday & Character GLB Assets! ---
    loadSnowAssets((pct) => {
      if (!disposed) setLoadingPct(Math.max(8, pct))
    }).then((loaded) => {
      if (disposed) return
      assets = loaded

      // 1. Centerpiece Decorated Snowy Christmas Tree + real wrapped gifts!
      const plazaTree = instantiateProp(assets, 'tree-decorated-snow', { targetHeight: 9.2 })
      scene.add(plazaTree)
      const treeGlow = new T.PointLight('#ffe094', 28, 22, 1.45)
      treeGlow.position.set(0, 4.4, 0)
      scene.add(treeGlow)

      const giftKeys = ['present-a-cube', 'present-a-rectangle', 'present-b-cube', 'present-b-round']
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.12
        const d = 2.05 + (i % 2) * 0.72
        const g = instantiateProp(assets, giftKeys[i % giftKeys.length], { targetHeight: 0.65 + (i % 3) * 0.14 })
        g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d)
        g.rotation.y = i * 0.85
        scene.add(g)
      }

      // 2. Real 3-Car Kenney Holiday Train circling TRAIN_RADIUS = 5.4!
      train = createHolidayTrain(assets)
      scene.add(train.loco, train.tender, train.wagon)

      // 3. Real Snow Forts (snow-bunker.glb) & Snowball Piles (snow-pile.glb)!
      BUNKER_SPOTS.forEach((b) => {
        const fort = instantiateProp(assets, 'snow-bunker', { targetHeight: 0.92 })
        fort.position.set(b.x, 0, b.z)
        fort.rotation.y = b.rot
        scene.add(fort)
      })
      SNOW_MOUND_SPOTS.forEach((m, idx) => {
        const pile = instantiateProp(assets, 'snow-pile', { targetHeight: 0.7 + (idx % 2) * 0.25 })
        pile.position.set(m.x, 0, m.z)
        pile.rotation.y = idx * 1.1
        scene.add(pile)
      })

      // 4. Outer Festive Props: Reindeer, Sled, Gingerbread Men, Nutcracker, Candy Canes, Benches, Lanterns!
      const propsList = [
        { k: 'reindeer', x: -3.2, z: -7.8, r: 0.6, h: 1.9 },
        { k: 'reindeer', x: 3.6, z: -8.1, r: -0.5, h: 1.75 },
        { k: 'sled', x: 0.2, z: -8.6, r: 0.1, h: 0.95 },
        { k: 'nutcracker', x: -12.5, z: -11.5, r: 0.6, h: 2.0 },
        { k: 'nutcracker', x: 12.6, z: -10.8, r: -0.6, h: 2.0 },
        { k: 'gingerbread-man', x: -9.5, z: 7.4, r: 2.1, h: 1.05 },
        { k: 'gingerbread-man', x: 9.8, z: 8.1, r: -2.2, h: 1.05 },
        { k: 'candy-cane-red', x: -7.6, z: 0.8, r: 0.2, h: 1.85 },
        { k: 'candy-cane-green', x: 7.6, z: -0.8, r: -0.3, h: 1.85 },
        { k: 'bench', x: -8.4, z: -8.2, r: 0.78, h: 1.05 },
        { k: 'bench', x: 8.8, z: 11.2, r: -2.1, h: 1.05 },
      ]
      propsList.forEach(({ k, x, z, r, h }) => {
        const p = instantiateProp(assets, k, { targetHeight: h })
        p.position.set(x, 0, z)
        p.rotation.y = r
        scene.add(p)
      })

      // Outer Lamp Posts safely outside train track (r >= 7.8!)
      const safeLamps = [
        { x: -7.8, z: 0 }, { x: 7.8, z: 0 }, { x: 0, z: 7.8 }, { x: 0, z: -7.6 },
        { x: -12, z: -9.5 }, { x: 12.5, z: -12.5 }, { x: -12.5, z: 9.5 }, { x: 12.8, z: 9.5 },
      ]
      safeLamps.forEach((l) => {
        const lamp = instantiateProp(assets, 'lantern', { targetHeight: 3.4 })
        lamp.position.set(l.x, 0, l.z)
        scene.add(lamp)
        const orb = new T.Mesh(
          new T.SphereGeometry(0.18, 10, 8),
          new T.MeshBasicMaterial({ color: '#ffeaad' })
        )
        orb.position.set(l.x, 3.05, l.z)
        scene.add(orb)
      })

      // 5. Snowy Pine Forest Ring (tree-snow-a / b / c!)
      const pineKeys = ['tree-snow-a', 'tree-snow-b', 'tree-snow-c']
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2 + (i % 3) * 0.06
        const r = WORLD_RADIUS + 1.5 + (i % 4) * 3.0
        const tree = instantiateProp(assets, pineKeys[i % 3], { targetHeight: 4.8 + (i % 5) * 1.15 })
        tree.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
        tree.rotation.y = i * 1.3
        scene.add(tree)
      }

      // 6. Seed 3 adorable Kenney snowmen around the plaza!
      addSnowman({ id: 'seed-sm-1', x: -5.4, z: 6.2, scale: 1.05, rot: 0.45 })
      addSnowman({ id: 'seed-sm-2', x: 5.8, z: 5.8, scale: 0.96, rot: -0.45 })
      addSnowman({ id: 'seed-sm-3', x: -0.4, z: -11.4, scale: 1.15, rot: 0.08 })

      // 7. Spawn Local Player Character (real animated Kenney Mini-Character!)
      localPlayer = {
        id: localIdRef.current,
        x: startX, z: startZ, y: 0, vy: 0, rot: Math.PI,
        stepDist: 0, hitTimer: 0, emoteTimer: 0,
        char: createKenneyCharacter(assets, profileRef.current.charIdx, profileRef.current.name, { isSelf: true }),
      }
      localPlayer.char.root.position.set(localPlayer.x, 0, localPlayer.z)
      localPlayer.char.root.rotation.y = localPlayer.rot
      scene.add(localPlayer.char.root)

      // 8. Spawn 10 Lively Autonomous AI Winter Kids!
      aiKids = Array.from({ length: AI_COUNT }, (_, i) => {
        const ang = (i / AI_COUNT) * Math.PI * 2 + 0.3
        const dist = 8.4 + (i % 3) * 4.8
        const charIdx = (i + 1) % CHAR_OPTIONS.length
        const name = AI_NAMES[i % AI_NAMES.length]
        const ent = {
          id: `ai-${i}`, name, charIdx, score: 0,
          x: Math.cos(ang) * dist, z: Math.sin(ang) * dist, y: 0, rot: rand(0, Math.PI * 2),
          targetX: rand(-16, 16), targetZ: rand(-16, 16),
          nextThink: rand(0.6, 2.6), nextThrow: rand(1.4, 4.2),
          hitTimer: 0, stepDist: 0, emoteTimer: 0,
          char: createKenneyCharacter(assets, charIdx, name, { isSelf: false, isReal: false }),
        }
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

    const frame = (ts) => {
      rafId = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts
      elapsed += dt
      skyMat.uniforms.uTime.value = elapsed

      // Choo-choo Holiday Train circling TRAIN_RADIUS = 5.4!
      if (train) {
        const ang = elapsed * 0.42
        const placeCar = (car, offsetArc) => {
          const a = ang - offsetArc
          car.position.set(Math.cos(a) * TRAIN_RADIUS, 0, Math.sin(a) * TRAIN_RADIUS)
          // Tangent forward direction (+Z matches nose in assets.js!)
          car.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a))
        }
        placeCar(train.loco, 0)
        placeCar(train.tender, 0.37)
        placeCar(train.wagon, 0.74)
        steamTick += dt
        if (steamTick > 0.22) {
          steamTick = 0
          spawnBurst(train.loco.position.x, 1.55, train.loco.position.z, 1, 0.9)
        }
      }

      if (keys.has('q')) camYaw += 1.6 * dt
      if (keys.has('e')) camYaw -= 1.6 * dt

      if (localPlayer) {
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
        const baseSpd = (sprint ? 11.4 : 7.5) * (onIce ? 1.32 : 1.0)
        let curSpeed = 0

        if (len > 0.08) {
          const nx = moveX / Math.max(1, len)
          const nz = moveZ / Math.max(1, len)
          const cos = Math.cos(camYaw)
          const sin = Math.sin(camYaw)
          const wx = nx * cos + nz * sin
          const wz = -nx * sin + nz * cos
          curSpeed = baseSpd * Math.min(1, len)
          const next = resolveObstacles(localPlayer.x + wx * curSpeed * dt, localPlayer.z + wz * curSpeed * dt)
          const moved = Math.hypot(next.x - localPlayer.x, next.z - localPlayer.z)
          localPlayer.x = next.x
          localPlayer.z = next.z
          localPlayer.rot = Math.atan2(wx, wz)
          localPlayer.stepDist += moved

          if (localPlayer.y <= 0.02 && localPlayer.stepDist > 0.55) {
            localPlayer.stepDist = 0
            trail.stamp(localPlayer.x, localPlayer.z, onIce ? 0.2 : 0.45, onIce ? 0.14 : 0.58)
            snowAudio.playStep(sprint)
            if (sprint) spawnBurst(localPlayer.x, 0.15, localPlayer.z, 2, 2.0)
          }
        }

        localPlayer.vy -= 22 * dt
        localPlayer.y += localPlayer.vy * dt
        if (localPlayer.y < 0) { localPlayer.y = 0; localPlayer.vy = 0 }

        localPlayer.char.root.position.set(localPlayer.x, localPlayer.y, localPlayer.z)
        localPlayer.char.root.rotation.y = localPlayer.rot

        // Drive authentic Kenney skeletal animation clips!
        if (localPlayer.hitTimer > 0) {
          localPlayer.hitTimer = Math.max(0, localPlayer.hitTimer - dt)
        } else if (localPlayer.y > 0.08) {
          localPlayer.char.playAnim('jump')
        } else if (buildState.step > 0 && curSpeed > 0.4) {
          localPlayer.char.playAnim('holding-both', { speed: 1.2 })
        } else if (curSpeed > 0.4) {
          localPlayer.char.playAnim(sprint ? 'sprint' : 'walk', { speed: sprint ? 1.2 : 1.0 })
        } else {
          localPlayer.char.playAnim('idle')
        }
        localPlayer.char.update(dt)

        if (localPlayer.emoteTimer > 0) {
          localPlayer.emoteTimer -= dt
          if (localPlayer.emoteTimer <= 0) localPlayer.char.setLabel(profileRef.current.name, '')
        }

        if (charging) {
          const pct = Math.min(1, (performance.now() - chargeStart) / 650)
          setChargePct(pct * 100)
          localPlayer.char.chargeBall.scale.setScalar(0.8 + pct * 1.45)
        }

        if (buildState.step > 0) {
          const bx = localPlayer.x + Math.sin(localPlayer.rot) * (buildState.radius + 0.9)
          const bz = localPlayer.z + Math.cos(localPlayer.rot) * (buildState.radius + 0.9)
          if (curSpeed > 0.5) {
            const maxR = buildState.step === 1 ? 1.0 : buildState.step === 2 ? 0.74 : 0.5
            buildState.radius = Math.min(maxR, buildState.radius + curSpeed * dt * 0.06)
            rollingBall.rotation.x += curSpeed * dt * 1.4
            trail.stamp(bx, bz, buildState.radius * 1.1, 0.65)
          }
          rollingBall.scale.setScalar(buildState.radius)
          rollingBall.position.set(bx, buildState.radius * 0.85, bz)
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

        // Smooth Follow Camera
        const camDist = container.clientWidth < 760 ? 15.8 : 13.8
        const camH = container.clientWidth < 760 ? 9.8 : 8.2
        const desiredX = localPlayer.x + Math.sin(camYaw) * camDist
        const desiredZ = localPlayer.z + Math.cos(camYaw) * camDist
        camera.position.x += (desiredX - camera.position.x) * Math.min(1, dt * 6)
        camera.position.z += (desiredZ - camera.position.z) * Math.min(1, dt * 6)
        camera.position.y += (camH - camera.position.y) * Math.min(1, dt * 6)
        camera.lookAt(localPlayer.x, 1.35, localPlayer.z)
      }

      // Remote Online Players
      for (const rp of remotePlayers.values()) {
        const ddx = rp.tx - rp.x
        const ddz = rp.tz - rp.z
        const spd = Math.hypot(ddx, ddz) / Math.max(0.016, dt)
        rp.x += ddx * Math.min(1, dt * 10)
        rp.z += ddz * Math.min(1, dt * 10)
        rp.y += (rp.ty - rp.y) * Math.min(1, dt * 10)
        rp.rot += (rp.trot - rp.rot) * Math.min(1, dt * 10)
        rp.stepDist += Math.hypot(ddx, ddz)
        if (rp.stepDist > 0.55) {
          rp.stepDist = 0
          trail.stamp(rp.x, rp.z, 0.42, 0.5)
        }
        rp.char.root.position.set(rp.x, rp.y, rp.z)
        rp.char.root.rotation.y = rp.rot
        rp.char.playAnim(spd > 0.45 ? (spd > 9 ? 'sprint' : 'walk') : 'idle')
        rp.char.update(dt)
        if (rp.emoteTimer > 0) {
          rp.emoteTimer -= dt
          if (rp.emoteTimer <= 0) rp.char.setLabel(rp.name, '')
        }
      }

      // Autonomous AI Winter Kids
      for (const ai of aiKids) {
        ai.nextThink -= dt
        if (ai.nextThink <= 0) {
          ai.nextThink = rand(1.6, 3.8)
          ai.targetX = rand(-22, 22)
          ai.targetZ = rand(-22, 22)
        }
        const dx = ai.targetX - ai.x
        const dz = ai.targetZ - ai.z
        const dist = Math.hypot(dx, dz)
        let aiSpd = 0
        if (dist > 1.2) {
          aiSpd = 4.6
          const next = resolveObstacles(ai.x + (dx / dist) * aiSpd * dt, ai.z + (dz / dist) * aiSpd * dt)
          ai.x = next.x
          ai.z = next.z
          ai.rot = Math.atan2(dx, dz)
          ai.stepDist += aiSpd * dt
          if (ai.stepDist > 0.72) {
            ai.stepDist = 0
            trail.stamp(ai.x, ai.z, 0.4, 0.42)
          }
        }
        ai.char.root.position.set(ai.x, ai.y, ai.z)
        ai.char.root.rotation.y = ai.rot
        if (ai.hitTimer > 0) {
          ai.hitTimer = Math.max(0, ai.hitTimer - dt)
        } else {
          ai.char.playAnim(aiSpd > 0.4 ? 'walk' : 'idle')
        }
        ai.char.update(dt)

        ai.nextThrow -= dt
        if (ai.nextThrow <= 0 && localPlayer) {
          ai.nextThrow = rand(2.5, 5.4)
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
              vx: ux * (td / ft) + rand(-0.6, 0.6),
              vy: (0.7 - 1.2 + 0.5 * 20 * ft * ft) / ft,
              vz: uz * (td / ft) + rand(-0.6, 0.6),
              radius: 0.2, mega: false,
            })
            if (Math.random() < 0.22) {
              const em = pick(EMOTES)
              ai.char.setLabel(ai.name, em.emoji)
              ai.emoteTimer = 2.0
            }
          }
        }
        if (ai.emoteTimer > 0) {
          ai.emoteTimer -= dt
          if (ai.emoteTimer <= 0) ai.char.setLabel(ai.name, '')
        }
      }

      // Snowball Projectiles & Collision
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i]
        p.life -= dt
        p.vy -= 20 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        p.mesh.position.set(p.x, p.y, p.z)

        let hit = false
        const targets = [...aiKids, ...Array.from(remotePlayers.values()), ...(localPlayer ? [localPlayer] : [])]
        for (const tgt of targets) {
          if (tgt.id === p.ownerId) continue
          const dXZ = Math.hypot(p.x - tgt.x, p.z - tgt.z)
          if (dXZ < 0.72 + p.radius && p.y > tgt.y && p.y < tgt.y + 1.85) {
            hit = true
            tgt.hitTimer = 0.6
            tgt.char.playAnim('emote-yes', { loop: false, speed: 1.8 })
            spawnBurst(p.x, p.y, p.z, p.mega ? 24 : 12, p.mega ? 6.2 : 4.2)
            if (p.isLocal) {
              const nowMs = performance.now()
              localCombo = nowMs - lastHitAt < 4500 ? localCombo + 1 : 1
              lastHitAt = nowMs
              const pts = p.mega ? 2 : 1
              localScore += pts
              setScore(localScore)
              setCombo(localCombo)
              snowAudio.playHit(p.mega, localCombo)
              if (localCombo === 3) snowAudio.playVictory()
              rebuildLeaderboard()
              showToast(p.mega ? `💥 大雪球暴击 ${tgt.name || '雪友'}！+${pts}` : `❄️ 命中 ${tgt.name || '雪友'}！+${pts}`)
            } else {
              const aiShooter = aiKids.find((k) => k.id === p.ownerId)
              if (aiShooter) {
                aiShooter.score = (aiShooter.score || 0) + 1
                rebuildLeaderboard()
              }
              if (localPlayer && tgt.id === localPlayer.id) snowAudio.playHit(false, 1)
            }
            break
          }
        }

        if (!hit) {
          for (const { data, obj } of snowmen.values()) {
            if (Math.hypot(p.x - data.x, p.z - data.z) < (data.scale ?? 1) * 0.95 + p.radius && p.y < 2.8) {
              hit = true
              obj.wobble = 0.6
              spawnBurst(p.x, p.y, p.z, 12, 3.6)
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

      // Snowman wobble spring physics
      for (const { obj } of snowmen.values()) {
        if (obj.wobble > 0.01) {
          obj.wobble = Math.max(0, obj.wobble - dt * 1.4)
          obj.tiltGroup.rotation.z = Math.sin(elapsed * 26) * obj.wobble * 0.22
        } else {
          obj.tiltGroup.rotation.z = 0
        }
      }

      // Snow splatter bursts
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]
        b.userData.life -= dt
        b.userData.vy -= 12 * dt
        b.position.x += b.userData.vx * dt
        b.position.y += b.userData.vy * dt
        b.position.z += b.userData.vz * dt
        b.scale.setScalar(Math.max(0.01, b.userData.life * 1.35))
        if (b.userData.life <= 0 || b.position.y < 0) {
          scene.remove(b)
          bursts.splice(i, 1)
        }
      }

      // Falling snow
      const sp = snowGeo.attributes.position.array
      for (let i = 0; i < snowCount; i++) {
        const idx = i * 3
        sp[idx + 1] -= snowSpeed[i] * dt
        sp[idx] += Math.sin(elapsed * 0.7 + i) * 0.012
        if (sp[idx + 1] < 0) {
          sp[idx + 1] = 28
          sp[idx] = rand(-46, 46)
          sp[idx + 2] = rand(-46, 46)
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
      window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('contextmenu', onContext)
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
      <SnowHud
        viewMode="arena"
        onSwitchToTree={onSwitchToTree}
        profile={profile}
        charOptions={CHAR_OPTIONS}
        onUpdateProfile={handleUpdateProfile}
        onlineInfo={onlineInfo}
        aiCount={AI_COUNT}
        snowmanCount={snowmanCount}
        score={score}
        combo={combo}
        leaderboard={leaderboard}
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
