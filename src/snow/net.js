import { joinRoom } from 'trystero'
import { APP_ID } from './constants'

/**
 * Dual-transport serverless multiplayer engine for static hosting (GitHub Pages):
 * 1. BroadcastChannel: 0ms instant sync across browser tabs on the same device
 * 2. Trystero WebRTC P2P (Nostr signaling relays): real cross-device online multiplayer, zero backend server!
 */
export function createSnowNet({ roomName, localId, onPeerState, onPeerLeave, onEvent, onStatus }) {
  const peers = new Map() // id -> { transport, ts }
  let bc = null
  let room = null
  let stateSlot = null
  let evtAction = null
  let closed = false
  let lastBroadcast = 0
  let rtcCount = 0

  const reportStatus = () => {
    if (closed) return
    const now = Date.now()
    for (const [id, info] of peers) {
      if (now - info.ts > 6500) {
        peers.delete(id)
        onPeerLeave?.(id)
      }
    }
    const mode = rtcCount > 0 ? 'webrtc' : (bc ? 'local-ready' : 'solo')
    onStatus?.({ count: peers.size + 1, rtcCount, mode, roomName })
  }

  const handleIncomingState = (id, state, transport) => {
    if (!id || id === localId || !state || closed) return
    peers.set(id, { transport, ts: Date.now() })
    onPeerState?.(id, state)
  }

  const handleIncomingEvent = (evt) => {
    if (!evt || evt.senderId === localId || closed) return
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

    room.onPeerJoin?.(() => {
      rtcCount = Object.keys(room.getPeers?.() || {}).length
      reportStatus()
    })
    room.onPeerLeave?.(() => {
      rtcCount = Object.keys(room.getPeers?.() || {}).length
      reportStatus()
    })
    room.onError?.(() => {
      // Fail gracefully without crashing solo play / BroadcastChannel sync
    })
  } catch {
    room = null
  }

  const pruneTimer = window.setInterval(reportStatus, 2000)
  reportStatus()

  return {
    sendState(state, force = false) {
      if (closed) return
      const now = performance.now()
      if (!force && now - lastBroadcast < 55) return
      lastBroadcast = now
      const full = { ...state, id: localId }
      try { bc?.postMessage({ kind: 'state', senderId: localId, state: full }) } catch {}
      try { stateSlot?.set(full)?.catch?.(() => {}) } catch {}
    },
    sendEvent(evt) {
      if (closed) return
      const payload = { ...evt, senderId: localId, ts: Date.now() }
      try { bc?.postMessage({ kind: 'evt', senderId: localId, evt: payload }) } catch {}
      try { evtAction?.send(payload)?.catch?.(() => {}) } catch {}
    },
    destroy() {
      if (closed) return
      closed = true
      window.clearInterval(pruneTimer)
      try { bc?.postMessage({ kind: 'leave', senderId: localId }) } catch {}
      try { bc?.close() } catch {}
      try { stateSlot?.clear?.()?.catch?.() } catch {}
      try { room?.leave?.()?.catch?.() } catch {}
    },
  }
}
