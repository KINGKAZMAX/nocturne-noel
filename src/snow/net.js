import { joinRoom } from 'trystero'
import { APP_ID } from './constants'

const HEARTBEAT_MS = 1800
const PRUNE_MS = 2000
const PEER_STALE_MS = 6500
const STATE_THROTTLE_MS = 55
const EVENT_RETRY_DELAYS = [260, 650]

/**
 * Dual-transport serverless multiplayer engine for static hosting (GitHub Pages):
 * 1. BroadcastChannel: 0ms instant sync across browser tabs on the same device
 * 2. Trystero WebRTC P2P (Nostr signaling relays): real cross-device online multiplayer, zero backend server!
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
  let bc = null
  let room = null
  let stateSlot = null
  let evtAction = null
  let closed = false
  let lastBroadcastMs = 0
  let lastState = null
  let rtcCount = 0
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
    const mode = rtcCount > 0 ? 'webrtc' : (bc ? 'local-ready' : 'solo')
    onStatus?.({ count: peers.size + 1, rtcCount, mode, roomName })
  }

  const broadcastStateRaw = (full) => {
    if (closed || !full) return
    lastBroadcastMs = Date.now()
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
    try { bc?.postMessage({ kind: 'evt', senderId: localId, evt: payload }) } catch {}
    sendEventWithRetry(payload, 0)
  }

  const handleIncomingState = (id, state, transport) => {
    if (!id || id === localId || !state || closed) return
    const isNew = !peers.has(id)
    peers.set(id, { transport, ts: Date.now() })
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
          peers.delete(msg.senderId)
          onPeerLeave?.(msg.senderId)
          reportStatus()
        }
      }
      // Ask any already-open tabs for immediate snowmen/state sync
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
    room = joinRoom({ appId: APP_ID, identity: 'none' }, roomName)
    stateSlot = room.makeUserState('p', null)
    evtAction = room.makeAction('evt')

    stateSlot.onChange((val, ctx) => {
      if (!ctx || ctx.self) return
      const id = val?.id || ctx.userId
      if (ctx.removed || !val) {
        peers.delete(id)
        onPeerLeave?.(id)
        reportStatus()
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
      // Fail gracefully without crashing solo play / BroadcastChannel sync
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
      clearScheduledInterval(pruneTimer)
      clearScheduledInterval(heartbeatTimer)
      for (const timer of retryTimers) clearTimeout(timer)
      retryTimers.clear()
      if (typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
      try { bc?.postMessage({ kind: 'leave', senderId: localId }) } catch {}
      try { bc?.close() } catch {}
      try { stateSlot?.clear?.()?.catch?.() } catch {}
      try { room?.leave?.()?.catch?.() } catch {}
    },
  }
}
