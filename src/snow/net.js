import { joinRoom } from 'trystero'
import { APP_ID } from './constants'

const HEARTBEAT_MS = 1800
const PRUNE_MS = 2000
const PEER_STALE_MS = 7000
const STATE_THROTTLE_MS = 50
const EVENT_RETRY_DELAYS = [260, 650]
const WS_PING_MS = 15000
const WS_RECONNECT_BASE_MS = 1200
const WS_RECONNECT_MAX_MS = 10000

const ICE_SERVERS = [
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

const TRANSPORT_PRIORITY = { bc: 1, rtc: 2, ws: 3 }

function resolveWsEndpoint() {
  if (typeof window === 'undefined') return null
  try {
    const search = new URLSearchParams(window.location.search)
    const queryWs = search.get('ws')
    if (queryWs && /^wss?:\/\//i.test(queryWs)) return queryWs
  } catch {}
  try {
    const envWs = import.meta?.env?.VITE_WS_URL
    if (envWs && /^wss?:\/\//i.test(envWs)) return envWs
  } catch {}
  const host = window.location.hostname || ''
  const port = window.location.port || ''
  // Skip auto-probing same-origin /ws on purely static hosts or Vite dev server
  if (
    !host
    || /\.github\.io$/i.test(host)
    || /\.pages\.dev$/i.test(host)
    || /\.netlify\.app$/i.test(host)
    || /\.vercel\.app$/i.test(host)
    || port === '5173'
    || port === '4173'
  ) {
    return null
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/ws`
}

/**
 * 3-Layer Hybrid Multiplayer Engine:
 * 0. Cloud WebSocket Room Relay (/ws, ?ws=, VITE_WS_URL) — instant low-latency cross-device sync (domestic + mobile friendly)
 * 1. BroadcastChannel — 0ms instant sync across browser tabs on the same device
 * 2. Trystero WebRTC P2P (Nostr signaling + domestic/global STUN) — zero-server cross-device fallback on GitHub Pages
 */
export function createSnowNet({
  roomName,
  localId,
  onPeerState,
  onPeerLeave,
  onEvent,
  onStatus,
  onPeerJoinSync,
}) {
  const peers = new Map() // id -> { transport, ts }
  const retryTimers = new Set()
  const wsEndpoint = resolveWsEndpoint()

  let bc = null
  let room = null
  let stateSlot = null
  let evtAction = null
  let ws = null
  let wsOpen = false
  let wsAttempts = 0
  let wsReconnectTimer = null
  let wsPingTimer = null
  let closed = false
  let lastBroadcastMs = 0
  let lastState = null
  let rtcCount = 0
  let wsRoomCount = 0
  let hiddenAt = 0

  const getLiveRtcCount = () => {
    try {
      return Object.keys(room?.getPeers?.() || {}).length
    } catch {
      return rtcCount
    }
  }

  const reportStatus = () => {
    if (closed) return
    const now = Date.now()
    for (const [id, info] of peers) {
      if (now - info.ts > PEER_STALE_MS) {
        peers.delete(id)
        onPeerLeave?.(id)
      }
    }
    rtcCount = getLiveRtcCount()
    const count = Math.max(peers.size + 1, wsOpen ? wsRoomCount : 1)
    const mode = wsOpen
      ? 'ws'
      : rtcCount > 0
      ? 'webrtc'
      : bc
      ? 'local-ready'
      : 'solo'
    onStatus?.({
      count,
      rtcCount,
      wsOpen,
      wsEndpoint: wsEndpoint || '',
      mode,
      roomName,
    })
  }

  const sendWsJson = (obj) => {
    if (!ws || !wsOpen || ws.readyState !== 1) return false
    try {
      ws.send(JSON.stringify(obj))
      return true
    } catch {
      return false
    }
  }

  const broadcastStateRaw = (full) => {
    if (closed || !full) return
    lastBroadcastMs = Date.now()
    if (wsOpen) sendWsJson({ kind: 'state', state: full })
    try { bc?.postMessage({ kind: 'state', senderId: localId, state: full }) } catch {}
    try { stateSlot?.set(full)?.catch?.(() => {}) } catch {}
  }

  const sendEventWithRetry = (payload, attempt = 0) => {
    if (closed || !evtAction) return
    try {
      const p = evtAction.send(payload)
      p?.catch?.(() => {
        if (closed || attempt >= EVENT_RETRY_DELAYS.length) return
        if (getLiveRtcCount() === 0) return
        const timer = setTimeout(() => {
          retryTimers.delete(timer)
          sendEventWithRetry(payload, attempt + 1)
        }, EVENT_RETRY_DELAYS[attempt])
        retryTimers.add(timer)
      })
    } catch {
      if (closed || attempt >= EVENT_RETRY_DELAYS.length) return
      if (getLiveRtcCount() === 0) return
      const timer = setTimeout(() => {
        retryTimers.delete(timer)
        sendEventWithRetry(payload, attempt + 1)
      }, EVENT_RETRY_DELAYS[attempt])
      retryTimers.add(timer)
    }
  }

  const emitEvent = (evt) => {
    if (closed) return
    const payload = { ...evt, senderId: localId, ts: Date.now() }
    if (wsOpen) sendWsJson({ kind: 'evt', evt: payload })
    try { bc?.postMessage({ kind: 'evt', senderId: localId, evt: payload }) } catch {}
    sendEventWithRetry(payload, 0)
  }

  const handleIncomingState = (id, state, transport) => {
    if (!id || id === localId || !state || closed) return
    const prev = peers.get(id)
    const isNew = !prev
    if (!prev || (TRANSPORT_PRIORITY[transport] || 0) >= (TRANSPORT_PRIORITY[prev.transport] || 0) || Date.now() - prev.ts > 450) {
      peers.set(id, { transport, ts: Date.now() })
    } else {
      prev.ts = Date.now()
    }
    onPeerState?.(id, state)
    if (isNew) reportStatus()
  }

  const handleIncomingEvent = (evt) => {
    if (!evt || evt.senderId === localId || closed) return
    if (evt.type === 'req-sync') {
      if (lastState) broadcastStateRaw(lastState)
      onPeerJoinSync?.(evt.senderId)
    }
    onEvent?.(evt)
  }

  const handlePeerGone = (id) => {
    if (!id || id === localId || closed) return
    if (peers.delete(id)) {
      onPeerLeave?.(id)
      reportStatus()
    }
  }

  // --- Layer 0: Optional Cloud WebSocket Room Relay ---
  const clearWsTimers = () => {
    if (wsPingTimer) { clearInterval(wsPingTimer); wsPingTimer = null }
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null }
  }

  const scheduleWsReconnect = () => {
    if (closed || !wsEndpoint || wsReconnectTimer) return
    const delay = Math.min(WS_RECONNECT_BASE_MS * Math.pow(1.6, wsAttempts), WS_RECONNECT_MAX_MS)
    wsAttempts += 1
    wsReconnectTimer = setTimeout(() => {
      wsReconnectTimer = null
      connectWs()
    }, delay)
  }

  const connectWs = () => {
    if (closed || !wsEndpoint || typeof WebSocket === 'undefined') return
    try {
      const sep = wsEndpoint.includes('?') ? '&' : '?'
      const url = `${wsEndpoint}${sep}room=${encodeURIComponent(roomName)}&id=${encodeURIComponent(localId)}`
      const socket = new WebSocket(url)
      ws = socket

      socket.onopen = () => {
        if (closed || ws !== socket) return
        wsOpen = true
        wsAttempts = 0
        if (lastState) sendWsJson({ kind: 'state', state: lastState })
        if (wsPingTimer) clearInterval(wsPingTimer)
        wsPingTimer = setInterval(() => {
          if (wsOpen) sendWsJson({ kind: 'ping', ts: Date.now() })
        }, WS_PING_MS)
        reportStatus()
      }

      socket.onmessage = (event) => {
        if (closed || ws !== socket) return
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }
        if (!msg || typeof msg !== 'object') return
        if (msg.kind === 'welcome') {
          if (typeof msg.count === 'number') wsRoomCount = msg.count
          if (Array.isArray(msg.peers)) {
            for (const p of msg.peers) {
              if (p?.senderId && p?.state) handleIncomingState(p.senderId, p.state, 'ws')
            }
          }
          if (Array.isArray(msg.snowmen) && msg.snowmen.length > 0) {
            onEvent?.({ type: 'sync-snowmen', list: msg.snowmen, senderId: 'server' })
          }
          reportStatus()
        } else if (msg.kind === 'presence' || msg.kind === 'pong') {
          if (typeof msg.count === 'number') wsRoomCount = msg.count
          reportStatus()
        } else if (msg.kind === 'state') {
          handleIncomingState(msg.senderId, msg.state, 'ws')
        } else if (msg.kind === 'evt') {
          handleIncomingEvent(msg.evt)
        } else if (msg.kind === 'leave') {
          if (typeof msg.count === 'number') wsRoomCount = msg.count
          handlePeerGone(msg.senderId)
        }
      }

      socket.onclose = () => {
        if (ws !== socket) return
        wsOpen = false
        wsRoomCount = 0
        if (wsPingTimer) { clearInterval(wsPingTimer); wsPingTimer = null }
        if (!closed) {
          reportStatus()
          scheduleWsReconnect()
        }
      }

      socket.onerror = () => {
        // onclose will handle cleanup and reconnect quietly
      }
    } catch {
      wsOpen = false
      scheduleWsReconnect()
    }
  }

  connectWs()

  // --- Layer 1: Instant Same-Browser Multi-Tab Sync ---
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(`nocturne-snow-${roomName}`)
      bc.onmessage = (e) => {
        const msg = e.data
        if (!msg || closed) return
        if (msg.kind === 'state') {
          handleIncomingState(msg.senderId, msg.state, 'bc')
        } else if (msg.kind === 'evt') {
          handleIncomingEvent(msg.evt)
        } else if (msg.kind === 'leave' && msg.senderId && msg.senderId !== localId) {
          handlePeerGone(msg.senderId)
        }
      }
      bc.postMessage({
        kind: 'evt',
        senderId: localId,
        evt: { type: 'req-sync', senderId: localId, ts: Date.now() },
      })
    }
  } catch {
    bc = null
  }

  // --- Layer 2: Cross-Device Serverless WebRTC via Trystero ---
  try {
    room = joinRoom(
      {
        appId: APP_ID,
        identity: 'none',
        rtcConfig: { iceServers: ICE_SERVERS },
        relayConfig: { redundancy: 7, warnOnRelayFailure: false },
      },
      roomName,
    )
    stateSlot = room.makeUserState('p', null)
    evtAction = room.makeAction('evt')

    stateSlot.onChange((val, ctx) => {
      if (!ctx || ctx.self) return
      const id = val?.id || ctx.userId
      if (ctx.removed || !val) {
        handlePeerGone(id)
        return
      }
      handleIncomingState(id, val, 'rtc')
    })

    evtAction.onMessage((data) => {
      handleIncomingEvent(data)
    })

    room.onPeerJoin?.((ctx) => {
      rtcCount = getLiveRtcCount()
      if (lastState) broadcastStateRaw(lastState)
      sendEventWithRetry({ type: 'req-sync', senderId: localId, ts: Date.now() }, 0)
      onPeerJoinSync?.(ctx?.peerId || ctx?.userId || null)
      reportStatus()
    })
    room.onPeerLeave?.(() => {
      rtcCount = getLiveRtcCount()
      reportStatus()
    })
    room.onError?.(() => {
      // Fail gracefully without crashing solo play / WS / BroadcastChannel sync
    })
  } catch {
    room = null
  }

  const handleVisibilityChange = () => {
    if (closed || typeof document === 'undefined') return
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }
    if (document.visibilityState === 'visible') {
      const sleptMs = hiddenAt > 0 ? Date.now() - hiddenAt : 0
      hiddenAt = 0
      if (wsEndpoint && !wsOpen) connectWs()
      if (lastState) broadcastStateRaw(lastState)
      if (sleptMs > 2500 || peers.size === 0) {
        emitEvent({ type: 'req-sync' })
      }
      reportStatus()
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  const scheduleInterval = typeof window !== 'undefined' ? window.setInterval.bind(window) : setInterval
  const clearScheduledInterval = typeof window !== 'undefined' ? window.clearInterval.bind(window) : clearInterval

  const heartbeatTimer = scheduleInterval(() => {
    if (closed || !lastState) return
    if (Date.now() - lastBroadcastMs >= HEARTBEAT_MS) {
      broadcastStateRaw(lastState)
    }
  }, HEARTBEAT_MS)

  const pruneTimer = scheduleInterval(reportStatus, PRUNE_MS)
  reportStatus()

  return {
    roomName,
    getPeerCount() {
      return peers.size
    },
    sendState(state, force = false) {
      if (closed) return
      const full = { ...state, id: localId }
      lastState = full
      const now = Date.now()
      if (!force && now - lastBroadcastMs < STATE_THROTTLE_MS) return
      broadcastStateRaw(full)
    },
    sendEvent(evt) {
      emitEvent(evt)
    },
    destroy() {
      if (closed) return
      closed = true
      clearWsTimers()
      clearScheduledInterval(pruneTimer)
      clearScheduledInterval(heartbeatTimer)
      for (const timer of retryTimers) clearTimeout(timer)
      retryTimers.clear()
      if (typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
      try { ws?.close() } catch {}
      ws = null
      wsOpen = false
      try { bc?.postMessage({ kind: 'leave', senderId: localId }) } catch {}
      try { bc?.close() } catch {}
      try { stateSlot?.clear?.()?.catch?.() } catch {}
      try { room?.leave?.()?.catch?.() } catch {}
    },
  }
}
