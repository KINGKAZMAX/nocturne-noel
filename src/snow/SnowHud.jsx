import React, { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  ArrowUp,
  Check,
  ChevronUp,
  Copy,
  Heart,
  Music,
  Share2,
  Snowflake,
  Target,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { EMOTES } from './constants'

const EXTRA_PURE_EMOTES = [
  { id: 'fire', label: '加油', emoji: '🔥' },
  { id: 'heart', label: '喜欢', emoji: '❤️' },
]

function isBuildStepToast(msg) {
  return /(滚大雪球|堆雪人|放下底座|底座完成|中段雪球|叠上去|最后一步.*雪人|召唤可爱大雪人)/.test(msg || '')
}

function formatPopupCoord(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return `${val}px`
  if (typeof val === 'string' && val.trim()) return val
  return '50%'
}

function formatPowerupRem(rem) {
  if (!Number.isFinite(rem)) return ''
  const clamped = Math.max(0, rem)
  return clamped < 10 ? `${clamped.toFixed(1)}s` : `${Math.ceil(clamped)}s`
}

function formatSkillCd(rem) {
  if (!Number.isFinite(rem) || rem <= 0) return ''
  return rem < 10 ? rem.toFixed(1) : String(Math.ceil(rem))
}

function sanitizeRoomName(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9\-_]/g, '')
    .slice(0, 28)
}

function getInviteUrl(room) {
  if (typeof window === 'undefined') return ''
  const url = new URL(window.location.href)
  const keepWs = url.searchParams.get('ws')
  url.search = ''
  if (keepWs && /^wss?:\/\//i.test(keepWs)) url.searchParams.set('ws', keepWs)
  url.hash = `room=${encodeURIComponent(room)}`
  return url.toString()
}

function makePrivateRoomCode() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  let out = 'snow-'
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

function clampRadarPoint(dx, dz, scale, maxR = 41) {
  const sx = dx * scale
  const sy = dz * scale
  const dist = Math.hypot(sx, sy)
  if (dist > maxR && dist > 0.0001) {
    const k = maxR / dist
    return { x: 50 + sx * k, y: 50 + sy * k }
  }
  return { x: 50 + sx, y: 50 + sy }
}

function getRadarEntityClass(kind) {
  if (kind === 'peer' || kind === 'real' || kind === 'friend' || kind === 'player') return 'is-peer'
  if (kind === 'ai' || kind === 'enemy' || kind === 'rival' || kind === 'hostile' || kind === 'boss') return 'is-ai'
  return 'is-npc'
}

export function SnowHud({
  profile,
  charOptions = [],
  onUpdateProfile,
  onlineInfo,
  aiCount = 12,
  snowmanCount = 0,
  score = 0,
  combo = 0,
  leaderboard = [],
  myRank,
  dayMode = 'night',
  onToggleDayMode,
  activePowerup = null,
  feverTime = false,
  floatingPopups = [],
  muted = false,
  onToggleMute,
  musicPlaying = false,
  onToggleMusic,
  buildStep = 0,
  chargePct = 0,
  toast = '',
  loadingPct = 100,
  roomName = 'snow-plaza-public',
  onSwitchRoom,
  onBuild,
  onCancelBuild,
  onJump,
  onThrowBtn,
  onThrowStart,
  onThrowEnd,
  onEmote,
  onJoyStart,
  onJoyMove,
  onJoyEnd,
  knobRef,
  hp = 100,
  maxHp = 100,
  koTimer = 0,
  skill = null,
  onSkill,
  weapon = null,
  radarData = null,
  stackCount = 0,
  maxStack = 7,
  activeDecos = [],
  decoOptions = [],
  onToggleDeco,
  onFinishSnowman,
  disguised = false,
  onToggleDisguise,
}) {
  const [modal, setModal] = useState(null) // null | 'profile' | 'invite'
  const [lbOpen, setLbOpen] = useState(false)
  const [decoOpen, setDecoOpen] = useState(false)
  const [draftName, setDraftName] = useState(profile?.name || '')
  const [roomInput, setRoomInput] = useState(roomName)
  const [roomError, setRoomError] = useState('')
  const [qrUrl, setQrUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [scorePopKey, setScorePopKey] = useState(0)
  const [showLoader, setShowLoader] = useState(() => (loadingPct ?? 100) < 100)
  const prevScoreRef = useRef(score)
  const composingRef = useRef(false)
  const copyTimerRef = useRef(null)
  const lastThrowTouchRef = useRef(0)
  const lastJumpTouchRef = useRef(0)
  const lastSkillTouchRef = useRef(0)
  const lastDisguiseTouchRef = useRef(0)
  const [throwPressed, setThrowPressed] = useState(false)

  const clampedLoad = Math.max(0, Math.min(100, Math.round(loadingPct ?? 100)))
  const clampedCharge = Math.max(0, Math.min(100, Math.round(chargePct ?? 0)))
  const safeMaxHp = Number.isFinite(maxHp) && maxHp > 0 ? maxHp : 100
  const clampedHp = Math.max(0, Math.min(safeMaxHp, Number.isFinite(hp) ? hp : safeMaxHp))
  const hpPct = Math.round((clampedHp / safeMaxHp) * 100)
  const hpTone = hpPct > 60 ? 'is-high' : hpPct > 30 ? 'is-mid' : 'is-low'
  const safeKoTimer = Number.isFinite(koTimer) ? Math.max(0, koTimer) : 0
  const safeMaxStack = Number.isFinite(maxStack) && maxStack > 0 ? Math.round(maxStack) : 7
  const rawStack = Number.isFinite(stackCount) && stackCount > 0 ? Math.round(stackCount) : 0
  const effectiveStack = Math.max(0, Math.min(safeMaxStack, rawStack > 0 ? rawStack : (buildStep > 0 ? Math.min(buildStep, safeMaxStack) : 0)))
  const isBuilding = buildStep > 0
  const isMaxStack = isBuilding && effectiveStack >= safeMaxStack
  const safeActiveDecos = useMemo(() => (Array.isArray(activeDecos) ? activeDecos : []), [activeDecos])
  const activeDecoSet = useMemo(() => new Set(safeActiveDecos), [safeActiveDecos])
  const safeDecoOptions = useMemo(() => (Array.isArray(decoOptions) ? decoOptions : []), [decoOptions])
  const pureEmotes = useMemo(() => {
    const seen = new Set()
    const list = []
    for (const em of [...(Array.isArray(EMOTES) ? EMOTES : []), ...EXTRA_PURE_EMOTES]) {
      if (!em?.emoji || seen.has(em.emoji)) continue
      seen.add(em.emoji)
      list.push(em)
    }
    return list
  }, [])

  const skillRem = skill && Number.isFinite(skill.rem) ? Math.max(0, skill.rem) : 0
  const skillCd = skill && Number.isFinite(skill.cd) && skill.cd > 0 ? skill.cd : 1
  const skillReady = Boolean(skill) && skillRem <= 0.01
  const skillSweepDeg = skillReady ? 0 : Math.min(360, (skillRem / skillCd) * 360)
  const skillCdText = skillReady ? '' : formatSkillCd(skillRem)

  const hasWeapon = Boolean(weapon && (weapon.id || weapon.emoji || weapon.label))
  const weaponAmmo = hasWeapon && Number.isFinite(weapon.ammo) ? Math.max(0, Math.round(weapon.ammo)) : null
  const weaponLowAmmo = weaponAmmo !== null && weaponAmmo <= 1

  const activeCharIdx = profile?.charIdx ?? profile?.paletteIdx ?? 0
  const activeChar = charOptions[activeCharIdx] || charOptions[0] || null
  const isDay = dayMode === 'day'
  const onlineCount = onlineInfo?.count ?? 1
  const rtcCount = onlineInfo?.rtcCount ?? 0
  const onlineMode = onlineInfo?.mode || 'local-ready'
  const activeRoom = roomName || onlineInfo?.roomName || 'snow-plaza-public'

  useEffect(() => {
    if (modal === 'profile') setDraftName(profile?.name || '')
  }, [modal, profile?.name])

  useEffect(() => {
    setRoomInput(activeRoom)
    setRoomError('')
  }, [activeRoom, modal])

  useEffect(() => {
    if (score > prevScoreRef.current) setScorePopKey((k) => k + 1)
    prevScoreRef.current = score
  }, [score])

  useEffect(() => {
    if (clampedLoad < 100) {
      setShowLoader(true)
      return undefined
    }
    const timer = window.setTimeout(() => setShowLoader(false), 540)
    return () => window.clearTimeout(timer)
  }, [clampedLoad])

  useEffect(() => {
    if (!isBuilding && decoOpen) setDecoOpen(false)
  }, [isBuilding, decoOpen])

  useEffect(() => {
    if (!modal) return undefined
    const onKeyDown = (e) => { if (e.key === 'Escape') setModal(null) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modal])

  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
  }, [])

  useEffect(() => {
    if (modal !== 'invite') return undefined
    let cancelled = false
    QRCode.toDataURL(getInviteUrl(activeRoom), {
      width: 300,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#59462f', light: '#fbf7e7' },
    })
      .then((dataUrl) => { if (!cancelled) setQrUrl(dataUrl) })
      .catch(() => { if (!cancelled) setQrUrl('') })
    return () => { cancelled = true }
  }, [modal, activeRoom])

  const onlineStatusDot = onlineMode === 'ws'
    ? 'is-ws'
    : onlineMode === 'webrtc' || rtcCount > 0
    ? 'is-rtc'
    : onlineMode === 'solo'
    ? 'is-solo'
    : ''
  const onlineModeLabel = onlineMode === 'ws'
    ? `云端直连 · ${onlineCount} 人在线`
    : onlineMode === 'webrtc' || rtcCount > 0
    ? `P2P 跨端 · ${onlineCount} 人在线`
    : `同机/等待好友 · ${onlineCount} 人`

  const boardList = useMemo(() => (Array.isArray(leaderboard) ? leaderboard : []), [leaderboard])
  const topBoard = useMemo(() => boardList.slice(0, 5), [boardList])
  const selfIdx = useMemo(() => boardList.findIndex((e) => e?.isSelf), [boardList])
  const resolvedMyRank = useMemo(() => {
    if (Number.isFinite(myRank) && myRank > 0) return Math.round(myRank)
    if (selfIdx >= 0) return selfIdx + 1
    return null
  }, [myRank, selfIdx])
  const selfRankScore = selfIdx >= 0 ? (boardList[selfIdx]?.score ?? score) : score
  const rankBadgeText = resolvedMyRank ? `#${resolvedMyRank}` : '#—'
  const isRollingBuild = isBuilding && !isMaxStack
  const buildTipText = isMaxStack
    ? `满层 ${effectiveStack}/${safeMaxStack} · 点击完成`
    : `叠雪球 ${effectiveStack}/${safeMaxStack} · 按 B 叠加`
  const visibleToast = toast && !(isBuilding && isBuildStepToast(toast)) ? toast : ''
  const powerupRemText = activePowerup ? formatPowerupRem(activePowerup.rem) : ''
  const safePopups = useMemo(() => (Array.isArray(floatingPopups) ? floatingPopups : []), [floatingPopups])
  const hasBannerContent = Boolean(disguised || feverTime || activePowerup || combo >= 2 || isBuilding || visibleToast)

  const radarModel = useMemo(() => {
    if (!radarData || !radarData.self) return null
    const selfX = Number.isFinite(radarData.self.x) ? radarData.self.x : 0
    const selfZ = Number.isFinite(radarData.self.z) ? radarData.self.z : 0
    const selfRot = Number.isFinite(radarData.self.rot) ? radarData.self.rot : Math.PI
    const radius = Number.isFinite(radarData.radius) && radarData.radius > 0 ? radarData.radius : 58
    const scale = 44 / radius
    // rot = atan2(dirX, dirZ) in Three.js world; SVG up (0,-1) rotates clockwise by 180 - deg(rot)
    const arrowDeg = 180 - (selfRot * 180) / Math.PI

    const ponds = Array.isArray(radarData.ponds)
      ? radarData.ponds.map((p, i) => ({
          key: `p-${i}`,
          cx: 50 + ((Number(p?.x) || 0) - selfX) * scale,
          cy: 50 + ((Number(p?.z) || 0) - selfZ) * scale,
          rx: Math.max(2, (Number(p?.rx) || 4) * scale),
          ry: Math.max(2, (Number(p?.rz) || 3) * scale),
        }))
      : []

    const weapons = Array.isArray(radarData.weapons)
      ? radarData.weapons.map((w, i) => {
          const pt = clampRadarPoint((Number(w?.x) || 0) - selfX, (Number(w?.z) || 0) - selfZ, scale, 40)
          return { key: `w-${i}`, x: pt.x, y: pt.y, color: w?.color || '#f8d262' }
        })
      : []

    const entities = Array.isArray(radarData.entities)
      ? radarData.entities.map((en, i) => {
          const pt = clampRadarPoint((Number(en?.x) || 0) - selfX, (Number(en?.z) || 0) - selfZ, scale, 41)
          return { key: `e-${i}`, x: pt.x, y: pt.y, cls: getRadarEntityClass(en?.kind) }
        })
      : []

    return { arrowDeg, ponds, weapons, entities }
  }, [radarData])

  const commitName = (raw) => {
    const cleaned = raw.trim().slice(0, 12)
    onUpdateProfile?.({ name: cleaned || '雪友' })
  }

  const handleNameChange = (e) => {
    const val = e.target.value.slice(0, 12)
    setDraftName(val)
    if (!composingRef.current && val.trim()) {
      onUpdateProfile?.({ name: val.trim() })
    }
  }

  const handleSwitchRoomSubmit = (e) => {
    e?.preventDefault()
    const clean = sanitizeRoomName(roomInput)
    if (clean.length < 2) {
      setRoomError('2–28 位字母、数字、- 或 _')
      return
    }
    setRoomError('')
    setRoomInput(clean)
    onSwitchRoom?.(clean)
  }

  const handleCopyInvite = async () => {
    const url = getInviteUrl(activeRoom)
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = url
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try { document.execCommand('copy') } catch {}
      document.body.removeChild(ta)
    }
    setCopied(true)
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800)
  }

  const handleThrowTouchStart = (e) => {
    e.preventDefault()
    lastThrowTouchRef.current = Date.now()
    setThrowPressed(true)
    if (onThrowStart) onThrowStart(e)
    else onThrowBtn?.()
  }

  const handleThrowTouchEnd = (e) => {
    e.preventDefault()
    lastThrowTouchRef.current = Date.now()
    setThrowPressed(false)
    if (onThrowEnd) onThrowEnd(e)
  }

  const handleThrowClick = () => {
    if (Date.now() - lastThrowTouchRef.current < 450) return
    onThrowBtn?.()
  }

  const handleJumpTouchStart = (e) => {
    e.preventDefault()
    lastJumpTouchRef.current = Date.now()
    onJump?.()
  }

  const handleJumpClick = () => {
    if (Date.now() - lastJumpTouchRef.current < 450) return
    onJump?.()
  }

  const handleSkillTouchStart = (e) => {
    e.preventDefault()
    lastSkillTouchRef.current = Date.now()
    onSkill?.()
  }

  const handleSkillClick = () => {
    if (Date.now() - lastSkillTouchRef.current < 450) return
    onSkill?.()
  }

  const handleDisguiseTouchStart = (e) => {
    e.preventDefault()
    lastDisguiseTouchRef.current = Date.now()
    onToggleDisguise?.()
  }

  const handleDisguiseClick = () => {
    if (Date.now() - lastDisguiseTouchRef.current < 450) return
    onToggleDisguise?.()
  }

  const handleFinishSnowman = () => {
    setDecoOpen(false)
    if (onFinishSnowman) onFinishSnowman()
    else onBuild?.()
  }

  const handleCancelBuild = () => {
    setDecoOpen(false)
    onCancelBuild?.()
  }

  const stopInputKeys = (e) => e.stopPropagation()

  return (
    <>
      {/* 3D Floating Score Popups */}
      {safePopups.length > 0 && (
        <div className="snow-popups-layer" aria-hidden="true">
          {safePopups.map((popup, idx) => {
            const text = String(popup?.text ?? '')
            const isCrit = /(击飞|击倒|暴击|多米诺|撞飞|[x×][2-9]|!|！)/.test(text)
            return (
              <span
                key={popup?.id ?? `${text}-${idx}`}
                className={`snow-float-popup snow-num ${isCrit ? 'is-crit' : ''}`}
                style={{
                  left: formatPopupCoord(popup?.x),
                  top: formatPopupCoord(popup?.y),
                  '--popup-color': popup?.color || '#ffd95e',
                }}
              >
                {text}
              </span>
            )
          })}
        </div>
      )}

      {/* Ultra-Minimal Top Bar (ACNH Cream Bubbles) */}
      <header className="snow-hud-top" data-day-mode={isDay ? 'day' : 'night'}>
        <div
          className="acnh-bubble acnh-stats"
          aria-label={`在线 ${onlineCount} 人，AI ${aiCount} 位，雪人 ${snowmanCount} 个，得分 ${score}，生命 ${Math.ceil(clampedHp)}/${safeMaxHp}`}
        >
          <span className="acnh-stat" title={`${onlineModeLabel} · AI ${aiCount} 位`}>
            <span className={`acnh-dot ${onlineStatusDot}`} aria-hidden="true" />
            <Users className="acnh-users-icon" size={13} strokeWidth={2.6} aria-hidden="true" />
            <span className="snow-num">{onlineCount}</span>
          </span>
          <span className="acnh-sep" aria-hidden="true" />
          <span className="acnh-stat" title={`雪人 ${snowmanCount} 个`}>
            <span className="acnh-emoji" aria-hidden="true">⛄</span>
            <span className="snow-num">{snowmanCount}</span>
          </span>
          <span className="acnh-sep" aria-hidden="true" />
          <span
            key={scorePopKey}
            className={`acnh-stat is-score ${scorePopKey > 0 ? 'is-pop' : ''}`}
            title={`得分 ${score}`}
          >
            <Target size={13} strokeWidth={2.6} aria-hidden="true" />
            <span className="snow-num">{score}</span>
          </span>
          <span className="acnh-sep" aria-hidden="true" />
          <span className={`acnh-hp ${hpTone}`} title={`生命 ${Math.ceil(clampedHp)} / ${safeMaxHp}`}>
            <Heart className="acnh-hp-icon" size={12} strokeWidth={2.6} fill="currentColor" aria-hidden="true" />
            <span className="acnh-hp-track" aria-hidden="true">
              <span className={`acnh-hp-fill ${hpTone}`} style={{ width: `${hpPct}%` }} />
            </span>
            <span className="acnh-hp-num snow-num">{Math.ceil(clampedHp)}</span>
          </span>
        </div>

        <div className="acnh-top-icons">
          <button
            type="button"
            className="acnh-circle"
            aria-label={isDay ? '切换暖夜' : '切换雪晨'}
            aria-pressed={isDay}
            title={isDay ? '暖夜 (V)' : '雪晨 (V)'}
            onClick={() => onToggleDayMode?.()}
          >
            <span aria-hidden="true">{isDay ? '☀️' : '🌙'}</span>
          </button>

          <button
            type="button"
            className="acnh-circle"
            aria-label="换装与昵称"
            title={profile?.name || '换装'}
            onClick={() => setModal('profile')}
          >
            {activeChar?.color ? (
              <span
                className="acnh-avatar-dot"
                style={{ background: activeChar.color }}
                aria-hidden="true"
              />
            ) : (
              <User size={15} strokeWidth={2.5} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="acnh-circle is-gold"
            aria-label="邀好友联机"
            title="邀好友"
            onClick={() => setModal('invite')}
          >
            <Share2 size={14} strokeWidth={2.6} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`acnh-circle ${musicPlaying ? 'is-mint' : ''}`}
            aria-label={musicPlaying ? '暂停音乐' : '播放音乐'}
            aria-pressed={Boolean(musicPlaying)}
            title="背景音乐"
            onClick={onToggleMusic}
          >
            <Music size={14} strokeWidth={2.6} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`acnh-circle ${muted ? 'is-muted' : ''}`}
            aria-label={muted ? '开启音效' : '静音音效'}
            aria-pressed={Boolean(muted)}
            title="音效"
            onClick={onToggleMute}
          >
            {muted ? <VolumeX size={14} strokeWidth={2.6} aria-hidden="true" /> : <Volume2 size={14} strokeWidth={2.6} aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Tiny ACNH Cream Radar Compass */}
      {radarModel && (
        <div className="acnh-radar" aria-hidden="true">
          <svg viewBox="0 0 100 100" className="acnh-radar-svg">
            <defs>
              <clipPath id="acnh-radar-clip">
                <circle cx="50" cy="50" r="46" />
              </clipPath>
            </defs>
            <g clipPath="url(#acnh-radar-clip)">
              <circle cx="50" cy="50" r="24" className="acnh-radar-ring" />
              <line x1="50" y1="6" x2="50" y2="14" className="acnh-radar-tick" />
              <line x1="50" y1="86" x2="50" y2="94" className="acnh-radar-tick" />
              <line x1="6" y1="50" x2="14" y2="50" className="acnh-radar-tick" />
              <line x1="86" y1="50" x2="94" y2="50" className="acnh-radar-tick" />

              {radarModel.ponds.map((p) => (
                <ellipse
                  key={p.key}
                  cx={p.cx}
                  cy={p.cy}
                  rx={p.rx}
                  ry={p.ry}
                  className="acnh-radar-pond"
                />
              ))}

              {radarModel.weapons.map((w) => (
                <polygon
                  key={w.key}
                  points={`${w.x},${w.y - 4.4} ${w.x + 4.4},${w.y} ${w.x},${w.y + 4.4} ${w.x - 4.4},${w.y}`}
                  fill={w.color}
                  className="acnh-radar-weapon"
                />
              ))}

              {radarModel.entities.map((en) => (
                <circle
                  key={en.key}
                  cx={en.x}
                  cy={en.y}
                  r={en.cls === 'is-peer' ? 3.8 : 3.2}
                  className={`acnh-radar-dot ${en.cls}`}
                />
              ))}

              <g transform={`translate(50 50) rotate(${radarModel.arrowDeg})`}>
                <polygon points="0,-7.6 5.2,6 0,2.8 -5.2,6" className="acnh-radar-self" />
              </g>
            </g>
          </svg>
        </div>
      )}

      {/* Tiny Collapsed Rank Pill (ACNH Cream Card on Expand) */}
      <aside className="snow-lb-wrap" aria-label="排行榜">
        {!lbOpen ? (
          <button
            type="button"
            className="acnh-bubble acnh-rank-pill"
            aria-label={resolvedMyRank ? `展开排行榜，第 ${resolvedMyRank} 名` : '展开排行榜'}
            aria-expanded={false}
            onClick={() => setLbOpen(true)}
          >
            <span aria-hidden="true">🏆</span>
            <span className="snow-num">{rankBadgeText}</span>
          </button>
        ) : (
          <div className="acnh-card acnh-lb-card">
            <div className="acnh-lb-head">
              <span className="acnh-lb-title">
                <Trophy size={13} strokeWidth={2.6} aria-hidden="true" />
                <span>排行</span>
              </span>
              <button
                type="button"
                className="acnh-mini-close"
                aria-label="收起排行榜"
                aria-expanded={true}
                onClick={() => setLbOpen(false)}
              >
                <ChevronUp size={14} strokeWidth={2.8} aria-hidden="true" />
              </button>
            </div>

            {topBoard.length > 0 ? (
              <ol className="acnh-lb-list">
                {topBoard.map((entry, idx) => {
                  const rank = idx + 1
                  return (
                    <li
                      key={entry.id ?? `${entry.name}-${idx}`}
                      className={`acnh-lb-row ${entry.isSelf ? 'is-self' : ''}`}
                    >
                      <span className={`acnh-rank-num snow-num ${rank <= 3 ? `r-${rank}` : ''}`}>{rank}</span>
                      <span className="acnh-lb-name">{entry.name || '雪友'}</span>
                      <span className="acnh-lb-score snow-num">{entry.score ?? 0}</span>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <div className="acnh-lb-empty">快来扔球吧</div>
            )}

            <div className="acnh-lb-me">
              <span>我 · <strong className="snow-num">{rankBadgeText}</strong></span>
              <span className="snow-num">{selfRankScore}</span>
            </div>
          </div>
        )}
      </aside>

      {/* Center Minimal Floating Banners */}
      {hasBannerContent && (
        <div className="snow-banner-stack" aria-live="polite">
          {disguised && (
            <div className="acnh-bubble acnh-stealth-badge" role="status">
              <span aria-hidden="true">☃️</span>
              <span>伪装中 · 攻击偷袭</span>
            </div>
          )}

          {feverTime && (
            <div className="acnh-bubble acnh-fever" role="status">
              ✨ 狂热 ×2
            </div>
          )}

          {activePowerup && (
            <div
              className="acnh-bubble acnh-powerup"
              role="status"
              style={{ '--pu-color': activePowerup.color || '#19c8b9' }}
            >
              <span className="acnh-pu-dot" aria-hidden="true" />
              <span aria-hidden="true">{activePowerup.emoji}</span>
              <span>{activePowerup.label}</span>
              {powerupRemText && <span className="acnh-pu-time snow-num">{powerupRemText}</span>}
            </div>
          )}

          {combo >= 2 && (
            <div key={`combo-${combo}`} className={`acnh-bubble acnh-combo ${combo >= 4 ? 'is-super' : ''}`} role="status">
              🔥 ×{combo}
            </div>
          )}

          {isBuilding && (
            <div className={`acnh-bubble acnh-build-tip ${isMaxStack ? 'is-full' : ''}`} role="status">
              <span className="acnh-pips" aria-hidden="true">
                {Array.from({ length: Math.min(safeMaxStack, 7) }, (_, i) => {
                  const step = i + 1
                  return (
                    <span
                      key={step}
                      className={`acnh-pip ${step < effectiveStack ? 'done' : step === effectiveStack ? 'current' : ''}`}
                    />
                  )
                })}
              </span>
              <span>{buildTipText}</span>
            </div>
          )}

          {visibleToast && (
            <div key={visibleToast} className="acnh-bubble acnh-toast" role="status">
              {visibleToast}
            </div>
          )}
        </div>
      )}

      {/* KO Respawn Bubble (No Dark Blackout!) */}
      {safeKoTimer > 0 && (
        <div className="snow-ko-wrap" role="status" aria-live="assertive">
          <div className="acnh-ko-bubble">
            <span className="acnh-ko-emoji" aria-hidden="true">💫</span>
            <span className="acnh-ko-sec snow-num">{Math.ceil(safeKoTimer)}s</span>
            <span>后复活</span>
          </div>
        </div>
      )}

      {/* Multi-Stack Snowman Builder Dock & Polka-Dot Decoration Tray */}
      {isBuilding && (
        <div className="snow-build-dock-wrap" aria-label="雪人堆叠与装饰工具栏">
          {decoOpen && (
            <div className="acnh-deco-tray" role="region" aria-label="雪人装饰">
              <div className="acnh-deco-head">
                <span className="acnh-ribbon is-mint is-compact">
                  <span aria-hidden="true">🎨</span>
                  <span>雪人装饰</span>
                  {safeActiveDecos.length > 0 && (
                    <span className="acnh-ribbon-count snow-num">{safeActiveDecos.length}</span>
                  )}
                </span>
                <button
                  type="button"
                  className="acnh-mini-close"
                  aria-label="收起装饰托盘"
                  onClick={() => setDecoOpen(false)}
                >
                  <X size={13} strokeWidth={2.8} aria-hidden="true" />
                </button>
              </div>

              {safeDecoOptions.length > 0 ? (
                <div className="acnh-deco-grid" role="group" aria-label="装饰配件">
                  {safeDecoOptions.map((deco, idx) => {
                    const id = deco?.id ?? String(idx)
                    const label = deco?.label || deco?.name || id
                    const selected = activeDecoSet.has(id)
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`acnh-deco-chip ${selected ? 'is-selected' : ''}`}
                        aria-pressed={selected}
                        title={label}
                        onClick={() => onToggleDeco?.(id)}
                      >
                        <span className="acnh-deco-emoji" aria-hidden="true">{deco?.emoji || '✨'}</span>
                        <span className="acnh-deco-label">{label}</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="acnh-deco-empty">暂无装饰配件</div>
              )}
            </div>
          )}

          <div className="acnh-bubble acnh-build-dock">
            <span className={`acnh-stack-badge snow-num ${isMaxStack ? 'is-max' : ''}`}>
              <span aria-hidden="true">⛄</span>
              <span>{effectiveStack}/{safeMaxStack}</span>
            </span>

            <button
              type="button"
              className={`acnh-dock-btn is-stack ${isMaxStack ? 'is-max' : ''}`}
              disabled={isMaxStack}
              aria-label={isMaxStack ? '雪球已满层' : '再叠一颗雪球'}
              onClick={onBuild}
            >
              <span>{isMaxStack ? '已满层' : '+ 叠雪球'}</span>
            </button>

            <button
              type="button"
              className={`acnh-dock-btn is-deco ${decoOpen ? 'is-open' : ''}`}
              aria-expanded={decoOpen}
              aria-label={decoOpen ? '收起装饰' : '打开雪人装饰'}
              onClick={() => setDecoOpen((o) => !o)}
            >
              <span aria-hidden="true">🎨</span>
              <span>装饰</span>
              {safeActiveDecos.length > 0 && (
                <span className="acnh-dock-dot snow-num" aria-hidden="true">{safeActiveDecos.length}</span>
              )}
            </button>

            <button
              type="button"
              className="acnh-dock-btn is-finish"
              aria-label="完成雪人"
              onClick={handleFinishSnowman}
            >
              <span aria-hidden="true">✅</span>
              <span>完成</span>
            </button>

            <button
              type="button"
              className="acnh-dock-cancel"
              aria-label="取消堆雪人"
              onClick={handleCancelBuild}
            >
              <X size={14} strokeWidth={3} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Snowball Charge Gauge */}
      {clampedCharge > 0 && (
        <div
          className={`snow-charge-wrap ${isBuilding ? 'has-build-dock' : ''} ${isBuilding && decoOpen ? 'has-deco-tray' : ''}`}
          aria-label={`蓄力 ${clampedCharge}%`}
        >
          <div className={`acnh-charge-bar ${clampedCharge >= 45 ? 'is-hot' : ''}`}>
            <div className="acnh-charge-fill" style={{ width: `${clampedCharge}%` }} />
          </div>
        </div>
      )}

      {/* Minimal Bottom HUD */}
      <div className="snow-hud-bottom">
        {/* Desktop Tiny Keycap Chip */}
        <div className="acnh-bubble acnh-keys" aria-label="WASD 移动，Space 跳跃，左键蓄力扔球，F 技能，B 堆雪人，G 伪装，V 换天色">
          <kbd>WASD</kbd>
          <kbd>Space</kbd>
          <kbd>左键</kbd>
          <kbd>F</kbd>
          <kbd>B</kbd>
          <kbd className={disguised ? 'is-active' : ''}>G</kbd>
          <kbd>V</kbd>
        </div>

        {/* Mobile/Tablet Plush Cream Virtual Thumbstick */}
        <div
          className="snow-joystick"
          role="application"
          aria-label="移动摇杆"
          onTouchStart={onJoyStart}
          onTouchMove={onJoyMove}
          onTouchEnd={onJoyEnd}
          onTouchCancel={onJoyEnd}
        >
          <span className="snow-joy-ring" aria-hidden="true" />
          <div ref={knobRef} className="snow-joystick-knob" />
        </div>

        {/* Pure-Emoji Chat Bar (emoji2emoji) + Ergonomic Arcade Action Cluster */}
        <div className="snow-bottom-right">
          <div className="acnh-emotes" role="group" aria-label="表情">
            {pureEmotes.map((em) => (
              <button
                key={em.id ?? em.emoji}
                type="button"
                className="acnh-emoji-btn"
                title={em.label || em.emoji}
                aria-label={`发送表情 ${em.emoji}`}
                onClick={() => onEmote?.(em.emoji)}
              >
                <span aria-hidden="true">{em.emoji}</span>
              </button>
            ))}
          </div>

          <div className="snow-game-btns">
            <button
              type="button"
              className={`acnh-disguise-btn ${disguised ? 'is-disguised' : ''}`}
              title={disguised ? '解除雪人伪装 (G)' : '雪人伪装 (G)'}
              aria-label={disguised ? '解除雪人伪装' : '伪装成雪人'}
              aria-pressed={Boolean(disguised)}
              onTouchStart={handleDisguiseTouchStart}
              onClick={handleDisguiseClick}
            >
              <span className="acnh-disguise-emoji" aria-hidden="true">{disguised ? '☃️' : '🎭'}</span>
            </button>

            {skill && (
              <button
                type="button"
                className={`acnh-skill-btn ${skillReady ? 'is-ready' : 'is-cd'}`}
                style={{ '--skill-color': skill.color || '#f7cd67' }}
                title={`${skill.label || '技能'} (F)`}
                aria-label={skillReady ? `释放技能：${skill.label || '技能'}` : `${skill.label || '技能'} 冷却 ${skillCdText} 秒`}
                aria-disabled={!skillReady}
                onTouchStart={handleSkillTouchStart}
                onClick={handleSkillClick}
              >
                <span className="acnh-skill-emoji" aria-hidden="true">{skill.emoji || '✨'}</span>
                {!skillReady && (
                  <>
                    <span
                      className="acnh-skill-sweep"
                      style={{
                        background: `conic-gradient(rgba(74, 58, 38, 0.56) ${skillSweepDeg}deg, transparent ${skillSweepDeg}deg)`,
                      }}
                      aria-hidden="true"
                    />
                    <span className="acnh-skill-cd snow-num" aria-hidden="true">{skillCdText}</span>
                  </>
                )}
              </button>
            )}

            <div className="acnh-build-group">
              <button
                type="button"
                className={`acnh-pill-btn is-build ${isBuilding ? 'is-active' : ''} ${isRollingBuild ? 'is-rolling' : ''}`}
                aria-label={isBuilding ? `堆雪人 ${effectiveStack}/${safeMaxStack}` : '堆雪人'}
                onClick={onBuild}
              >
                <span aria-hidden="true">⛄</span>
                <span>{isBuilding ? `${effectiveStack}/${safeMaxStack}` : '堆雪人'}</span>
              </button>
            </div>

            <button
              type="button"
              className="acnh-pill-btn is-jump"
              aria-label="跳跃"
              onTouchStart={handleJumpTouchStart}
              onClick={handleJumpClick}
            >
              <ArrowUp size={20} strokeWidth={3} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`acnh-pill-btn is-throw ${hasWeapon ? 'has-weapon' : ''} ${throwPressed || clampedCharge > 0 ? 'is-charging' : ''}`}
              style={hasWeapon ? { '--wpn-color': weapon.color || '#f2786d' } : undefined}
              aria-label={
                hasWeapon
                  ? `${weapon.label || '武器'}${weaponAmmo !== null ? `，剩余 ${weaponAmmo}` : ''}`
                  : '扔雪球'
              }
              onTouchStart={handleThrowTouchStart}
              onTouchEnd={handleThrowTouchEnd}
              onTouchCancel={handleThrowTouchEnd}
              onClick={handleThrowClick}
            >
              {hasWeapon ? (
                <>
                  <span className="acnh-throw-wpn-emoji" aria-hidden="true">{weapon.emoji || '❄️'}</span>
                  <span className="acnh-throw-label">{weapon.label || '发射'}</span>
                  {weaponAmmo !== null && (
                    <span className={`acnh-ammo-badge snow-num ${weaponLowAmmo ? 'is-low' : ''}`} aria-hidden="true">
                      {weaponAmmo}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Snowflake className="acnh-throw-icon" size={18} strokeWidth={2.6} aria-hidden="true" />
                  <span className="acnh-throw-label">扔雪球</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ACNH Cream Dialogue Modal: Profile */}
      {modal === 'profile' && (
        <div className="snow-modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="acnh-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="acnh-profile-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="acnh-modal-head">
              <h3 id="acnh-profile-title" className="acnh-ribbon is-sunshine">
                <span aria-hidden="true">🎀</span>
                <span>换装</span>
              </h3>
              <button type="button" className="acnh-close" aria-label="关闭" onClick={() => setModal(null)}>
                <X size={16} strokeWidth={2.8} aria-hidden="true" />
              </button>
            </div>

            <input
              id="snow-nickname-input"
              className="acnh-input"
              maxLength={12}
              value={draftName}
              placeholder="输入昵称"
              aria-label="雪场昵称"
              onKeyDown={stopInputKeys}
              onCompositionStart={() => { composingRef.current = true }}
              onCompositionEnd={(e) => {
                composingRef.current = false
                const val = e.currentTarget.value.slice(0, 12)
                setDraftName(val)
                if (val.trim()) onUpdateProfile?.({ name: val.trim() })
              }}
              onChange={handleNameChange}
              onBlur={() => commitName(draftName)}
            />

            {charOptions.length > 0 && (
              <div className="acnh-char-grid" role="radiogroup" aria-label="角色">
                {charOptions.map((char, idx) => {
                  const selected = activeCharIdx === idx
                  const charSkill = char?.skill || null
                  return (
                    <button
                      key={char.id ?? idx}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={charSkill?.label ? `${char.label}，技能：${charSkill.label}` : char.label}
                      className={`acnh-char-card ${selected ? 'active' : ''}`}
                      onClick={() => onUpdateProfile?.({ charIdx: idx })}
                    >
                      <span className="acnh-char-dot" style={{ background: char.color || '#f07468' }} aria-hidden="true">
                        <span>{char.label ? char.label.slice(0, 1) : '☃'}</span>
                        {selected && (
                          <span className="acnh-char-check"><Check size={10} strokeWidth={3.4} /></span>
                        )}
                      </span>
                      <span className="acnh-char-meta">
                        <span className="acnh-char-label">{char.label}</span>
                        {charSkill && (charSkill.emoji || charSkill.label) && (
                          <span
                            className="acnh-char-skill"
                            style={{ '--char-skill-color': charSkill.color || char.color || '#5cc5a4' }}
                          >
                            {charSkill.emoji && <span aria-hidden="true">{charSkill.emoji}</span>}
                            <span>{charSkill.label}</span>
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            <button
              type="button"
              className="acnh-pill-btn is-mint-cta"
              onClick={() => { commitName(draftName); setModal(null) }}
            >
              完成
            </button>
          </div>
        </div>
      )}

      {/* ACNH Cream Dialogue Modal: Invite */}
      {modal === 'invite' && (
        <div className="snow-modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="acnh-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="acnh-invite-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="acnh-modal-head">
              <h3 id="acnh-invite-title" className="acnh-ribbon is-pink">
                <span aria-hidden="true">💌</span>
                <span>邀好友</span>
              </h3>
              <button type="button" className="acnh-close" aria-label="关闭" onClick={() => setModal(null)}>
                <X size={16} strokeWidth={2.8} aria-hidden="true" />
              </button>
            </div>

            <div className="acnh-net-badge" role="status">
              <span className={`acnh-dot ${onlineStatusDot}`} aria-hidden="true" />
              <span>{onlineModeLabel}</span>
            </div>

            <div className="acnh-room-presets">
              <button
                type="button"
                className={`acnh-preset-chip ${activeRoom === 'snow-plaza-public' ? 'is-active' : ''}`}
                onClick={() => {
                  setRoomInput('snow-plaza-public')
                  setRoomError('')
                  onSwitchRoom?.('snow-plaza-public')
                }}
              >
                🎄 公开大厅
              </button>
              <button
                type="button"
                className="acnh-preset-chip"
                onClick={() => {
                  const code = makePrivateRoomCode()
                  setRoomInput(code)
                  setRoomError('')
                  onSwitchRoom?.(code)
                }}
              >
                🎲 新建私房
              </button>
            </div>

            <form className="acnh-room-row" onSubmit={handleSwitchRoomSubmit}>
              <input
                id="snow-room-input"
                className="acnh-input"
                maxLength={28}
                value={roomInput}
                placeholder="房间号"
                aria-label="房间号"
                onKeyDown={stopInputKeys}
                onChange={(e) => {
                  setRoomInput(e.target.value)
                  if (roomError) setRoomError('')
                }}
              />
              <button type="submit" className="acnh-pill-btn is-mini-btn">进入</button>
            </form>
            {roomError && <span className="acnh-err">{roomError}</span>}

            <div className="acnh-qr-box">
              <div className="acnh-qr-frame">
                {qrUrl ? (
                  <img src={qrUrl} width={152} height={152} alt={`房间 ${activeRoom} 二维码`} />
                ) : (
                  <Snowflake size={28} color="#19c8b9" aria-hidden="true" />
                )}
              </div>
              <span className="acnh-qr-room">#{activeRoom}</span>
            </div>

            <button
              type="button"
              className="acnh-pill-btn is-gold-cta"
              onClick={handleCopyInvite}
            >
              {copied ? <Check size={16} strokeWidth={2.8} aria-hidden="true" /> : <Copy size={15} strokeWidth={2.6} aria-hidden="true" />}
              <span>{copied ? '已复制' : '复制链接'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Cozy Island Loading Overlay */}
      {showLoader && (
        <div
          className={`snow-loading-overlay ${clampedLoad >= 100 ? 'is-done' : ''}`}
          role="progressbar"
          aria-label="加载中"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedLoad}
        >
          <div className="acnh-loading-card">
            <div className="acnh-loading-icon" aria-hidden="true">
              <Snowflake size={26} strokeWidth={2.5} />
            </div>
            <h2 className="acnh-loading-title">雪村准备中…</h2>
            <div className="acnh-loading-track">
              <div className="acnh-loading-fill" style={{ width: `${clampedLoad}%` }} />
            </div>
            <span className="acnh-loading-pct snow-num">{clampedLoad}%</span>
          </div>
        </div>
      )}
    </>
  )
}
