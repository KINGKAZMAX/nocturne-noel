import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const DIST_DIR = path.resolve(process.env.DIST_DIR || path.join(ROOT_DIR, 'dist'))
const HOST = process.env.HOST || '0.0.0.0'
const PORT = Number(process.env.PORT || 8080)

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const MAX_PAYLOAD_BYTES = 64 * 1024
const MAX_PLAYERS_PER_ROOM = 40
const MAX_SNOWMEN_PER_ROOM = 60
const HEARTBEAT_MS = 20_000
const STALE_CLIENT_MS = 50_000

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.data': 'application/octet-stream',
  '.binarypb': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
}

/**
 * rooms: Map<roomName, {
 *   clients: Map<clientId, { id, socket, state, lastSeen, isAlive }>,
 *   snowmen: Map<snowmanId, snowmanData>,
 * }>
 */
const rooms = new Map()

function sanitizeRoom(raw) {
  const cleaned = String(raw || '').trim().replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 28)
  return cleaned.length >= 2 ? cleaned : 'snow-plaza-public'
}

function sanitizeId(raw) {
  const cleaned = String(raw || '').trim().replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 40)
  return cleaned || `p_${crypto.randomBytes(6).toString('hex')}`
}

function getOrCreateRoom(name) {
  let room = rooms.get(name)
  if (!room) {
    room = { clients: new Map(), snowmen: new Map() }
    rooms.set(name, room)
  }
  return room
}

function encodeWsFrame(payload, opcode = 0x1) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8')
  const len = buf.length
  let header
  if (len < 126) {
    header = Buffer.allocUnsafe(2)
    header[0] = 0x80 | opcode
    header[1] = len
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.allocUnsafe(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([header, buf])
}

function sendJson(socket, obj) {
  if (!socket || socket.destroyed || !socket.writable) return false
  try {
    socket.write(encodeWsFrame(JSON.stringify(obj), 0x1))
    return true
  } catch {
    return false
  }
}

function broadcastRoom(room, obj, excludeId = null) {
  if (!room) return
  const frame = encodeWsFrame(JSON.stringify(obj), 0x1)
  for (const [id, client] of room.clients) {
    if (id === excludeId) continue
    if (!client.socket || client.socket.destroyed || !client.socket.writable) continue
    try {
      client.socket.write(frame)
    } catch {
      // cleanup happens on socket error/close
    }
  }
}

function broadcastPresence(roomName, room) {
  if (!room) return
  broadcastRoom(room, { kind: 'presence', room: roomName, count: room.clients.size })
}

function handleRoomEvent(room, senderId, evt) {
  if (!evt || typeof evt !== 'object') return
  const type = String(evt.type || '')
  if (type === 'snowman' && evt.data && evt.data.id) {
    const id = String(evt.data.id)
    if (!id.startsWith('seed-sm-')) {
      if (room.snowmen.size >= MAX_SNOWMEN_PER_ROOM) {
        const oldestKey = room.snowmen.keys().next().value
        if (oldestKey) room.snowmen.delete(oldestKey)
      }
      room.snowmen.set(id, { ...evt.data, ownerId: evt.data.ownerId || senderId })
    }
  } else if (type === 'sm-repair' && evt.id && room.snowmen.has(evt.id)) {
    const cur = room.snowmen.get(evt.id)
    if (typeof evt.hp === 'number') cur.hp = evt.hp
  } else if (type === 'sm-damage' && evt.id && room.snowmen.has(evt.id)) {
    const cur = room.snowmen.get(evt.id)
    if (typeof evt.hp === 'number') cur.hp = Math.max(0, evt.hp)
  } else if (type === 'sm-destroy' && evt.id) {
    room.snowmen.delete(String(evt.id))
  } else if (type === 'sync-snowmen' && Array.isArray(evt.list)) {
    for (const s of evt.list) {
      if (!s || !s.id || String(s.id).startsWith('seed-sm-')) continue
      if (!room.snowmen.has(s.id) && room.snowmen.size < MAX_SNOWMEN_PER_ROOM) {
        room.snowmen.set(s.id, s)
      }
    }
    return // server already sends authoritative snowman snapshots in welcome
  }
  broadcastRoom(room, { kind: 'evt', senderId, evt: { ...evt, senderId } }, senderId)
}

function removeClient(roomName, clientId) {
  const room = rooms.get(roomName)
  if (!room) return
  const client = room.clients.get(clientId)
  if (!client) return
  room.clients.delete(clientId)
  try { client.socket.destroy() } catch {}
  if (room.clients.size === 0) {
    rooms.delete(roomName)
    return
  }
  broadcastRoom(room, { kind: 'leave', senderId: clientId, count: room.clients.size })
}

function attachWsDecoder(socket, onMessage, onPong, onClose) {
  let buffer = Buffer.alloc(0)
  let fragChunks = []
  let fragOpcode = 0
  let closed = false

  const closeOnce = () => {
    if (closed) return
    closed = true
    onClose?.()
  }

  socket.on('data', (chunk) => {
    if (closed) return
    buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk])

    while (buffer.length >= 2) {
      const b0 = buffer[0]
      const b1 = buffer[1]
      const fin = (b0 & 0x80) !== 0
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let payloadLen = b1 & 0x7f
      let offset = 2

      if (payloadLen === 126) {
        if (buffer.length < 4) return
        payloadLen = buffer.readUInt16BE(2)
        offset = 4
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return
        const bigLen = buffer.readBigUInt64BE(2)
        if (bigLen > BigInt(MAX_PAYLOAD_BYTES)) {
          socket.end(encodeWsFrame(Buffer.alloc(0), 0x8))
          closeOnce()
          return
        }
        payloadLen = Number(bigLen)
        offset = 10
      }

      if (payloadLen > MAX_PAYLOAD_BYTES) {
        socket.end(encodeWsFrame(Buffer.alloc(0), 0x8))
        closeOnce()
        return
      }

      const maskLen = masked ? 4 : 0
      if (buffer.length < offset + maskLen + payloadLen) return

      const mask = masked ? buffer.subarray(offset, offset + 4) : null
      offset += maskLen
      const raw = buffer.subarray(offset, offset + payloadLen)
      buffer = buffer.subarray(offset + payloadLen)

      const data = Buffer.from(raw)
      if (mask) {
        for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3]
      }

      if (opcode === 0x8) {
        try { socket.end(encodeWsFrame(Buffer.alloc(0), 0x8)) } catch {}
        closeOnce()
        return
      }
      if (opcode === 0x9) {
        try { socket.write(encodeWsFrame(data, 0xA)) } catch {}
        continue
      }
      if (opcode === 0xA) {
        onPong?.()
        continue
      }

      if (opcode === 0x0) {
        fragChunks.push(data)
        const total = fragChunks.reduce((sum, c) => sum + c.length, 0)
        if (total > MAX_PAYLOAD_BYTES) {
          socket.end(encodeWsFrame(Buffer.alloc(0), 0x8))
          closeOnce()
          return
        }
        if (fin && fragOpcode === 0x1) {
          const text = Buffer.concat(fragChunks).toString('utf8')
          fragChunks = []
          fragOpcode = 0
          onMessage?.(text)
        }
      } else if (opcode === 0x1) {
        if (fin) {
          onMessage?.(data.toString('utf8'))
        } else {
          fragOpcode = opcode
          fragChunks = [data]
        }
      }
    }
  })

  socket.on('close', closeOnce)
  socket.on('end', closeOnce)
  socket.on('error', closeOnce)
}

function serveStatic(req, res, pathname) {
  let reqPath = '/'
  try {
    reqPath = decodeURIComponent(pathname || '/')
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Bad Request')
    return
  }

  if (reqPath === '/') reqPath = '/index.html'
  const candidate = path.resolve(DIST_DIR, `.${reqPath}`)
  if (!candidate.startsWith(DIST_DIR + path.sep) && candidate !== DIST_DIR) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Forbidden')
    return
  }

  let filePath = candidate
  let stat = null
  try {
    stat = fs.statSync(filePath)
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html')
      stat = fs.statSync(filePath)
    }
  } catch {
    // SPA fallback only for extensionless routes
    if (!path.extname(reqPath)) {
      filePath = path.join(DIST_DIR, 'index.html')
      try {
        stat = fs.statSync(filePath)
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('dist/ not found. Run npm run build first.')
        return
      }
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }
  }

  const ext = path.extname(filePath).toLowerCase()
  const contentType = MIME_TYPES[ext] || 'application/octet-stream'
  const isImmutable = reqPath.startsWith('/assets/') || reqPath.startsWith('/models/') || reqPath.startsWith('/fonts/')
  const cacheControl = ext === '.html'
    ? 'no-cache, max-age=0'
    : isImmutable
    ? 'public, max-age=604800'
    : 'public, max-age=3600'

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  })

  if (req.method === 'HEAD') {
    res.end()
    return
  }

  const stream = fs.createReadStream(filePath)
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500)
    res.end()
  })
  stream.pipe(res)
}

const server = http.createServer((req, res) => {
  const hostHeader = req.headers.host || 'localhost'
  const url = new URL(req.url || '/', `http://${hostHeader}`)

  if (url.pathname === '/healthz') {
    let totalPlayers = 0
    for (const r of rooms.values()) totalPlayers += r.clients.size
    const body = JSON.stringify({
      ok: true,
      name: 'Snowball Battle',
      rooms: rooms.size,
      players: totalPlayers,
      uptimeSec: Math.floor(process.uptime()),
    })
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    })
    res.end(body)
    return
  }

  if (url.pathname === '/api/rooms') {
    const list = []
    for (const [name, room] of rooms) {
      list.push({ name, count: room.clients.size, snowmen: room.snowmen.size })
    }
    list.sort((a, b) => b.count - a.count)
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    })
    res.end(JSON.stringify({ rooms: list }))
    return
  }

  serveStatic(req, res, url.pathname)
})

server.on('upgrade', (req, socket) => {
  const hostHeader = req.headers.host || 'localhost'
  let url
  try {
    url = new URL(req.url || '/', `http://${hostHeader}`)
  } catch {
    socket.destroy()
    return
  }

  if (url.pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
    socket.destroy()
    return
  }

  const key = req.headers['sec-websocket-key']
  const upgrade = String(req.headers.upgrade || '').toLowerCase()
  if (!key || upgrade !== 'websocket') {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
    socket.destroy()
    return
  }

  const roomName = sanitizeRoom(url.searchParams.get('room'))
  const clientId = sanitizeId(url.searchParams.get('id'))
  const room = getOrCreateRoom(roomName)

  if (!room.clients.has(clientId) && room.clients.size >= MAX_PLAYERS_PER_ROOM) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n')
    socket.destroy()
    return
  }

  const accept = crypto.createHash('sha1').update(`${key}${WS_GUID}`).digest('base64')
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n'),
  )
  socket.setNoDelay(true)

  // Replace stale socket if same clientId reconnected
  const existing = room.clients.get(clientId)
  if (existing && existing.socket !== socket) {
    try { existing.socket.destroy() } catch {}
  }

  const client = { id: clientId, socket, state: null, lastSeen: Date.now(), isAlive: true }
  room.clients.set(clientId, client)

  const peersSnapshot = []
  for (const [id, peer] of room.clients) {
    if (id === clientId || !peer.state) continue
    peersSnapshot.push({ senderId: id, state: peer.state })
  }

  sendJson(socket, {
    kind: 'welcome',
    room: roomName,
    id: clientId,
    count: room.clients.size,
    peers: peersSnapshot,
    snowmen: Array.from(room.snowmen.values()),
  })
  broadcastPresence(roomName, room)

  attachWsDecoder(
    socket,
    (text) => {
      client.lastSeen = Date.now()
      client.isAlive = true
      let msg
      try {
        msg = JSON.parse(text)
      } catch {
        return
      }
      if (!msg || typeof msg !== 'object') return
      if (msg.kind === 'ping') {
        sendJson(socket, { kind: 'pong', ts: msg.ts || Date.now(), count: room.clients.size })
      } else if (msg.kind === 'state' && msg.state && typeof msg.state === 'object') {
        client.state = { ...msg.state, id: clientId }
        broadcastRoom(room, { kind: 'state', senderId: clientId, state: client.state }, clientId)
      } else if (msg.kind === 'evt' && msg.evt) {
        handleRoomEvent(room, clientId, msg.evt)
      }
    },
    () => {
      client.lastSeen = Date.now()
      client.isAlive = true
    },
    () => {
      if (room.clients.get(clientId)?.socket === socket) {
        removeClient(roomName, clientId)
      }
    },
  )
})

const heartbeat = setInterval(() => {
  const now = Date.now()
  const pingFrame = encodeWsFrame(Buffer.alloc(0), 0x9)
  for (const [roomName, room] of rooms) {
    for (const [clientId, client] of room.clients) {
      if (!client.isAlive || now - client.lastSeen > STALE_CLIENT_MS) {
        removeClient(roomName, clientId)
        continue
      }
      client.isAlive = false
      try {
        client.socket.write(pingFrame)
      } catch {
        removeClient(roomName, clientId)
      }
    }
  }
}, HEARTBEAT_MS)
heartbeat.unref?.()

const shutdown = () => {
  clearInterval(heartbeat)
  for (const room of rooms.values()) {
    for (const client of room.clients.values()) {
      try { client.socket.end(encodeWsFrame(Buffer.alloc(0), 0x8)) } catch {}
    }
  }
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 2000).unref?.()
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

server.listen(PORT, HOST, () => {
  console.log(`[Snowball Battle] listening on http://${HOST}:${PORT} (dist: ${DIST_DIR})`)
})
