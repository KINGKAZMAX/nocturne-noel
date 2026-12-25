import React, { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  ArrowUp,
  Check,
  ChevronUp,
  Copy,
  Flame,
  Music,
  Share2,
  Snowflake,
  Sparkles,
  Target,
  TreePine,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { EMOTES } from './constants'

const BUILD_STEPS = [
  null,
  { tag: '1/3', label: '放下底座', tip: '移动滚大底部雪球，点击「放下底座」' },
  { tag: '2/3', label: '放下中球', tip: '滚出中层雪球，点击叠到雪球上' },
  { tag: '3/3', label: '完成雪人', tip: '放上雪人头，戴好围巾和帽子！' },
]

function sanitizeRoomName(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9\-_]/g, '')
    .slice(0, 28)
}

function getInviteUrl(room) {
  const base = typeof window !== 'undefined' ? window.location.href.split('#')[0] : ''
  return `${base}#room=${encodeURIComponent(room)}`
}

function getIsMobile() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(max-width: 780px)').matches
}

export function SnowHud({
  viewMode = 'snow',
  onSwitchToTree,
  profile,
  charOptions = [],
  onUpdateProfile,
  onlineInfo,
  aiCount = 0,
  snowmanCount = 0,
  score = 0,
  combo = 0,
  leaderboard = [],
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
  onEmote,
  onJoyStart,
  onJoyMove,
  onJoyEnd,
  knobRef,
}) {
  const [modal, setModal] = useState(null) // null | 'profile' | 'invite'
  const [lbOpen, setLbOpen] = useState(() => !getIsMobile())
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

  const clampedLoad = Math.max(0, Math.min(100, Math.round(loadingPct ?? 100)))
  const clampedCharge = Math.max(0, Math.min(100, Math.round(chargePct ?? 0)))
  const activeCharIdx = profile?.charIdx ?? profile?.paletteIdx ?? 0
  const activeChar = charOptions[activeCharIdx] || charOptions[0] || null
  const isTreeMode = viewMode === 'tree'
  const onlineCount = onlineInfo?.count ?? 1
  const rtcCount = onlineInfo?.rtcCount ?? 0
  const onlineMode = onlineInfo?.mode || 'local-ready'
  const activeRoom = roomName || onlineInfo?.roomName || 'snow-plaza-public'

  // Sync draft nickname & room input when modals open or props change
  useEffect(() => {
    if (modal === 'profile') setDraftName(profile?.name || '')
  }, [modal, profile?.name])

  useEffect(() => {
    setRoomInput(activeRoom)
    setRoomError('')
  }, [activeRoom, modal])

  // Pop score animation when score increments
  useEffect(() => {
    if (score > prevScoreRef.current) {
      setScorePopKey((k) => k + 1)
    }
    prevScoreRef.current = score
  }, [score])

  // Keep loading overlay mounted briefly for smooth fade-out when hitting 100%
  useEffect(() => {
    if (clampedLoad < 100) {
      setShowLoader(true)
      return undefined
    }
    const timer = window.setTimeout(() => setShowLoader(false), 620)
    return () => window.clearTimeout(timer)
  }, [clampedLoad])

  // Escape closes open modal
  useEffect(() => {
    if (!modal) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModal(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modal])

  // Clean up copy timer
  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
  }, [])

  // Generate crisp 160px #room=... QR code when invite modal opens
  useEffect(() => {
    if (modal !== 'invite') return undefined
    let cancelled = false
    const inviteUrl = getInviteUrl(activeRoom)
    QRCode.toDataURL(inviteUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#10243d', light: '#fffcf5' },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrUrl(dataUrl)
      })
      .catch(() => {
        if (!cancelled) setQrUrl('')
      })
    return () => {
      cancelled = true
    }
  }, [modal, activeRoom])

  const onlineStatusMeta = useMemo(() => {
    if (onlineMode === 'webrtc' || rtcCount > 0) {
      return {
        dotClass: '',
        shortLabel: '联机',
        detail: `WebRTC P2P 已直连 (${rtcCount || Math.max(1, onlineCount - 1)} 位跨端好友)`,
      }
    }
    if (onlineMode === 'solo') {
      return {
        dotClass: 'is-solo',
        shortLabel: '单人',
        detail: '当前单人游玩，分享链接即可邀请好友',
      }
    }
    return {
      dotClass: 'is-local',
      shortLabel: '在线',
      detail: '同设备多标签秒同步 · 跨端 P2P 待命中',
    }
  }, [onlineMode, rtcCount, onlineCount])

  const topBoard = useMemo(() => (Array.isArray(leaderboard) ? leaderboard.slice(0, 5) : []), [leaderboard])
  const buildInfo = BUILD_STEPS[buildStep] || null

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
      setRoomError('请输入 2–28 位字母、数字、- 或 _')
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
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000)
  }

  const stopInputKeys = (e) => {
    e.stopPropagation()
  }

  return (
    <>
      {/* Top Bar */}
      <header className="snow-hud-top">
        <div className="snow-pill mode-switch" role="tablist" aria-label="场景切换">
          <button
            type="button"
            role="tab"
            aria-selected={!isTreeMode}
            aria-label="切换到雪地大雪仗"
            className={!isTreeMode ? 'active' : ''}
          >
            <Snowflake size={14} strokeWidth={2.4} />
            <span>雪地大雪仗</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isTreeMode}
            aria-label="切换到极光圣诞树"
            className={`tree-tab ${isTreeMode ? 'active' : ''}`}
            onClick={onSwitchToTree}
          >
            <TreePine size={14} strokeWidth={2.3} />
            <span>极光圣诞树</span>
          </button>
        </div>

        <div className="snow-pill snow-stats-pill" aria-label="雪场实时状态">
          <span className="snow-stat-item" title={onlineStatusMeta.detail}>
            <span className={`snow-stats-dot ${onlineStatusMeta.dotClass}`} aria-hidden="true" />
            <Users size={13} strokeWidth={2.3} aria-hidden="true" />
            <span className="snow-stat-label">{onlineStatusMeta.shortLabel}</span>
            <span className="snow-num">{onlineCount}</span>
          </span>
          <span className="snow-stat-sep" aria-hidden="true" />
          <span className="snow-stat-item" title={`AI 小伙伴 ${aiCount} 位`}>
            <span aria-hidden="true">🤖</span>
            <span className="snow-stat-label">AI</span>
            <span className="snow-num">{aiCount}</span>
          </span>
          <span className="snow-stat-sep" aria-hidden="true" />
          <span className="snow-stat-item" title={`雪场雪人 ${snowmanCount} 个`}>
            <span aria-hidden="true">⛄</span>
            <span className="snow-num">{snowmanCount}</span>
          </span>
          <span className="snow-stat-sep" aria-hidden="true" />
          <span
            key={scorePopKey}
            className={`snow-stat-item is-score ${scorePopKey > 0 ? 'is-score-pop' : ''}`}
            title={`命中得分 ${score}`}
          >
            <Target size={13} strokeWidth={2.5} aria-hidden="true" />
            <span className="snow-stat-label">命中</span>
            <span className="snow-num">{score}</span>
          </span>
        </div>

        <div className="snow-actions-top">
          <button
            type="button"
            className="snow-pill snow-icon-btn"
            aria-label="打开换装与昵称设置"
            onClick={() => setModal('profile')}
          >
            {activeChar?.color ? (
              <span
                className="snow-profile-dot"
                style={{ background: activeChar.color }}
                aria-hidden="true"
              />
            ) : (
              <User size={15} strokeWidth={2.3} aria-hidden="true" />
            )}
            <span className="snow-profile-name lbl-hide">{profile?.name || '换装'}</span>
          </button>

          <button
            type="button"
            className="snow-pill snow-icon-btn accent"
            aria-label="邀请好友联机与房间二维码"
            onClick={() => setModal('invite')}
          >
            <Share2 size={14} strokeWidth={2.5} aria-hidden="true" />
            <span className="lbl-hide">邀好友</span>
          </button>

          <button
            type="button"
            className={`snow-pill snow-icon-btn is-square ${musicPlaying ? 'is-on' : ''}`}
            aria-label={musicPlaying ? '暂停圣诞背景音乐' : '播放圣诞背景音乐'}
            aria-pressed={Boolean(musicPlaying)}
            onClick={onToggleMusic}
          >
            <Music size={15} strokeWidth={2.3} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`snow-pill snow-icon-btn is-square ${muted ? 'is-muted' : ''}`}
            aria-label={muted ? '开启雪场音效' : '静音雪场音效'}
            aria-pressed={Boolean(muted)}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX size={15} strokeWidth={2.3} aria-hidden="true" /> : <Volume2 size={15} strokeWidth={2.3} aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Mini Leaderboard Card */}
      <aside className="snow-lb-wrap" aria-label="雪场排行榜">
        {!lbOpen ? (
          <button
            type="button"
            className="snow-pill snow-lb-toggle"
            aria-label="展开雪场排行榜"
            aria-expanded={false}
            onClick={() => setLbOpen(true)}
          >
            <Trophy size={13} strokeWidth={2.4} aria-hidden="true" />
            <span>排行</span>
          </button>
        ) : (
          <div className="snow-pill snow-lb-card">
            <div className="snow-lb-head">
              <span className="snow-lb-title">
                <Trophy size={13} strokeWidth={2.5} aria-hidden="true" />
                <span>雪场 Top 5</span>
              </span>
              <button
                type="button"
                className="snow-lb-collapse"
                aria-label="收起雪场排行榜"
                aria-expanded={true}
                onClick={() => setLbOpen(false)}
              >
                <ChevronUp size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>

            {topBoard.length > 0 ? (
              <ol className="snow-lb-list">
                {topBoard.map((entry, idx) => {
                  const rank = idx + 1
                  return (
                    <li
                      key={entry.id ?? `${entry.name}-${idx}`}
                      className={`snow-lb-row ${entry.isSelf ? 'is-self' : ''}`}
                    >
                      <span className={`snow-lb-rank snow-num ${rank <= 3 ? `r-${rank}` : ''}`}>
                        {rank}
                      </span>
                      <span className="snow-lb-name-wrap">
                        <span className="snow-lb-name">{entry.name || '雪友'}</span>
                        {entry.isSelf ? (
                          <span className="snow-lb-badge is-self-tag">我</span>
                        ) : entry.isReal ? (
                          <span className="snow-lb-badge is-real">真人</span>
                        ) : null}
                      </span>
                      <span className="snow-lb-score snow-num">{entry.score ?? 0}</span>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <div className="snow-lb-empty">雪仗即将开打！</div>
            )}
          </div>
        )}
      </aside>

      {/* Center Floating Banners: Combo · Build Step · Toast */}
      {(combo >= 2 || buildInfo || toast) && (
        <div className="snow-banner-stack" aria-live="polite">
          {combo >= 2 && (
            <div
              key={`combo-${combo}`}
              className={`snow-combo-banner ${combo >= 5 ? 'is-super' : ''}`}
              role="status"
            >
              {combo >= 5 ? <Sparkles size={15} strokeWidth={2.6} aria-hidden="true" /> : <Flame size={15} strokeWidth={2.6} aria-hidden="true" />}
              <span>{combo >= 5 ? '雪王暴走' : combo >= 3 ? '冰霜连击' : '连击'}</span>
              <span className="snow-combo-mult snow-num">×{combo}</span>
            </div>
          )}

          {buildInfo && (
            <div className="snow-pill snow-build-tip" role="status">
              <span className="snow-build-pips" aria-hidden="true">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`snow-build-pip ${step < buildStep ? 'done' : step === buildStep ? 'current' : ''}`}
                  />
                ))}
              </span>
              <span>{buildInfo.tag} · {buildInfo.tip}</span>
            </div>
          )}

          {toast && (
            <div key={toast} className="snow-pill snow-toast" role="status">
              {toast}
            </div>
          )}
        </div>
      )}

      {/* Snowball Charge Bar */}
      {clampedCharge > 0 && (
        <div className="snow-charge-wrap" aria-label={`雪球蓄力 ${clampedCharge}%`}>
          <span className={`snow-charge-label snow-num ${clampedCharge >= 95 ? 'is-max' : ''}`}>
            {clampedCharge >= 95 ? '✨ 满力暴投!' : `蓄力 ${clampedCharge}%`}
          </span>
          <div className={`snow-charge-bar ${clampedCharge >= 75 ? 'is-hot' : ''}`}>
            <div className="snow-charge-fill" style={{ width: `${clampedCharge}%` }} />
          </div>
        </div>
      )}

      {/* Bottom HUD Bar */}
      <div className="snow-hud-bottom">
        {/* Desktop Keyboard Hints */}
        <div className="snow-pill snow-key-hints" aria-label="键盘操作说明">
          <span className="snow-key-hint"><kbd className="snow-kbd">WASD</kbd>移动</span>
          <span className="snow-key-hint"><kbd className="snow-kbd">Space</kbd>跳跃</span>
          <span className="snow-key-hint"><kbd className="snow-kbd">长按左键</kbd>蓄力扔球</span>
          <span className="snow-key-hint"><kbd className="snow-kbd">E</kbd>堆雪人</span>
          <span className="snow-key-hint"><kbd className="snow-kbd">拖拽</kbd>视角</span>
        </div>

        {/* Mobile Virtual Thumbstick */}
        <div
          className="snow-joystick"
          role="application"
          aria-label="移动虚拟摇杆"
          onTouchStart={onJoyStart}
          onTouchMove={onJoyMove}
          onTouchEnd={onJoyEnd}
          onTouchCancel={onJoyEnd}
        >
          <span className="snow-joy-ring" aria-hidden="true" />
          <span className="snow-joy-dot n" aria-hidden="true" />
          <span className="snow-joy-dot s" aria-hidden="true" />
          <span className="snow-joy-dot w" aria-hidden="true" />
          <span className="snow-joy-dot e" aria-hidden="true" />
          <div ref={knobRef} className="snow-joystick-knob" />
        </div>

        {/* Emotes & Action Buttons */}
        <div className="snow-bottom-right">
          <div className="snow-pill snow-emotes" role="group" aria-label="快捷表情">
            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                title={em.label}
                aria-label={`发送表情：${em.label}`}
                onClick={() => onEmote?.(`${em.emoji} ${em.label}`)}
              >
                <span aria-hidden="true">{em.emoji}</span>
                <span className="snow-emote-text">{em.label}</span>
              </button>
            ))}
          </div>

          <div className="snow-game-btns">
            {buildStep > 0 && (
              <button
                type="button"
                className="snow-pill snow-cta-btn cancel-btn"
                aria-label="取消堆雪人"
                onClick={onCancelBuild}
              >
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
                <span>取消</span>
              </button>
            )}

            <button
              type="button"
              className={`snow-pill snow-cta-btn ${buildInfo ? 'build-active' : 'build-btn'}`}
              aria-label={buildInfo ? `堆雪人进度 ${buildInfo.tag}，点击${buildInfo.label}` : '开始堆雪人'}
              onClick={onBuild}
            >
              <span aria-hidden="true">⛄</span>
              {buildInfo ? (
                <>
                  <span className="snow-build-step-tag snow-num">{buildInfo.tag}</span>
                  <span>{buildInfo.label}</span>
                </>
              ) : (
                <span>堆雪人</span>
              )}
            </button>

            <button
              type="button"
              className="snow-pill snow-cta-btn jump-btn"
              aria-label="跳跃"
              onClick={onJump}
            >
              <ArrowUp size={18} strokeWidth={2.7} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="snow-pill snow-cta-btn throw-btn"
              aria-label="扔雪球"
              onClick={onThrowBtn}
            >
              <Snowflake size={16} strokeWidth={2.5} aria-hidden="true" />
              <span>扔雪球</span>
            </button>
          </div>
        </div>
      </div>

      {/* Wardrobe / Profile Modal */}
      {modal === 'profile' && (
        <div className="snow-modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="snow-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="snow-profile-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="snow-modal-head">
              <div className="snow-modal-title">
                <User size={18} strokeWidth={2.4} color="#f7cf73" aria-hidden="true" />
                <h3 id="snow-profile-title">换装与昵称</h3>
              </div>
              <button
                type="button"
                className="snow-close"
                aria-label="关闭换装弹窗"
                onClick={() => setModal(null)}
              >
                <X size={16} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>

            <div className="snow-field">
              <label htmlFor="snow-nickname-input" className="snow-field-label">你的雪场昵称</label>
              <input
                id="snow-nickname-input"
                className="snow-input"
                maxLength={12}
                value={draftName}
                placeholder="输入昵称（最多 12 字）"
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
            </div>

            {charOptions.length > 0 && (
              <div className="snow-field">
                <span className="snow-field-label">选择迷你角色（8 款冬日伙伴）</span>
                <div className="snow-char-grid" role="radiogroup" aria-label="选择迷你角色">
                  {charOptions.map((char, idx) => {
                    const selected = activeCharIdx === idx
                    return (
                      <button
                        key={char.id ?? idx}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={`选择角色 ${char.label}`}
                        className={`snow-char-card ${selected ? 'active' : ''}`}
                        onClick={() => onUpdateProfile?.({ charIdx: idx })}
                      >
                        <span
                          className="snow-char-avatar"
                          style={{ background: char.color || '#df4957' }}
                          aria-hidden="true"
                        >
                          <span style={{ fontSize: char.emoji ? 16 : 13.5, fontWeight: 900, color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.35)' }}>
                            {char.emoji || (char.label ? char.label.slice(0, 1) : '☃')}
                          </span>
                          {selected && (
                            <span className="snow-char-check">
                              <Check size={10} strokeWidth={3.2} />
                            </span>
                          )}
                        </span>
                        <span className="snow-char-label">{char.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              className="snow-pill snow-cta-btn accent-cta"
              aria-label="保存并返回雪场"
              onClick={() => {
                commitName(draftName)
                setModal(null)
              }}
            >
              回到雪场
            </button>
          </div>
        </div>
      )}

      {/* Room Invite & QR Modal */}
      {modal === 'invite' && (
        <div className="snow-modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="snow-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="snow-invite-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="snow-modal-head">
              <div className="snow-modal-title">
                <Share2 size={18} strokeWidth={2.4} color="#f7cf73" aria-hidden="true" />
                <h3 id="snow-invite-title">多人联机 · 邀请好友</h3>
              </div>
              <button
                type="button"
                className="snow-close"
                aria-label="关闭联机邀请弹窗"
                onClick={() => setModal(null)}
              >
                <X size={16} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>

            <div className="snow-room-status">
              <span className={`snow-stats-dot ${onlineStatusMeta.dotClass}`} aria-hidden="true" />
              <span>{onlineStatusMeta.detail}</span>
            </div>

            <p className="snow-invite-desc">
              无需注册或服务器：同设备开多个标签页<strong>秒级同步</strong>，跨手机/电脑通过 <strong>WebRTC P2P</strong> 自动直连。
            </p>

            <form className="snow-field" onSubmit={handleSwitchRoomSubmit}>
              <label htmlFor="snow-room-input" className="snow-field-label">切换房间号</label>
              <div className="snow-input-row">
                <input
                  id="snow-room-input"
                  className="snow-input"
                  maxLength={28}
                  value={roomInput}
                  placeholder="例如 xmas2026"
                  onKeyDown={stopInputKeys}
                  onChange={(e) => {
                    setRoomInput(e.target.value)
                    if (roomError) setRoomError('')
                  }}
                />
                <button
                  type="submit"
                  className="snow-pill snow-icon-btn"
                  style={{ width: 'auto', padding: '0 15px' }}
                  aria-label="切换到输入的房间号"
                >
                  切换
                </button>
              </div>
              {roomError && <span className="snow-input-hint">{roomError}</span>}
            </form>

            <div className="snow-qr-box">
              <div className="snow-qr-frame">
                {qrUrl ? (
                  <img
                    src={qrUrl}
                    width={160}
                    height={160}
                    alt={`房间 ${activeRoom} 的联机邀请二维码`}
                  />
                ) : (
                  <Snowflake size={28} color="#10243d" aria-hidden="true" />
                )}
              </div>
              <span className="snow-qr-room">#room={activeRoom}</span>
              <span className="snow-qr-hint">好友扫码即可进入同一片雪地打雪仗</span>
            </div>

            <button
              type="button"
              className="snow-pill snow-cta-btn accent-cta"
              aria-label={copied ? '已复制房间链接' : '复制联机房间链接'}
              onClick={handleCopyInvite}
            >
              {copied ? <Check size={16} strokeWidth={2.6} aria-hidden="true" /> : <Copy size={15} strokeWidth={2.4} aria-hidden="true" />}
              <span>{copied ? '已复制房间链接！' : '复制联机链接'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Asset Loading Progress Overlay */}
      {showLoader && (
        <div
          className={`snow-loading-overlay ${clampedLoad >= 100 ? 'is-done' : ''}`}
          role="progressbar"
          aria-label="雪场资源加载进度"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedLoad}
        >
          <div className="snow-loading-card">
            <div className="snow-loading-icon" aria-hidden="true">
              <Snowflake size={26} strokeWidth={2.4} />
            </div>
            <h2 className="snow-loading-title">正在布置冬日雪场…</h2>
            <p className="snow-loading-sub">小木屋、彩灯与雪球马上就绪</p>
            <div className="snow-loading-track">
              <div className="snow-loading-fill" style={{ width: `${clampedLoad}%` }} />
            </div>
            <span className="snow-loading-pct snow-num">{clampedLoad}%</span>
          </div>
        </div>
      )}
    </>
  )
}
