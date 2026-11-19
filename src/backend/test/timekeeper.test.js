/**
 * DD-MB Integration Tests — TimeKeeper time synchronisation
 *
 * Tests cover:
 *  1.  Admin API — GET config returns defaults
 *  2.  Admin API — POST updates config
 *  3.  parseMRclock — valid running packet
 *  4.  parseMRclock — paused packet
 *  5.  parseMRclock — rejects non-fastclock data
 *  6.  parseMRclock — handles missing fields gracefully
 *  7.  parseCafebahn — valid running packet
 *  8.  parseCafebahn — paused packet
 *  9.  parseCafebahn — rejects wrong version
 * 10.  parseCafebahn — rejects short buffer
 * 11.  buildMRclock — running clock format
 * 12.  buildMRclock — paused clock format
 * 13.  buildCafebahn — running packet parses back correctly
 * 14.  buildCafebahn — paused packet parses back correctly
 * 15.  applyExternalTime — running updates state.clock
 * 16.  applyExternalTime — paused updates state.clock
 * 16b. formatModelTime — truncates seconds to "00" instead of rounding
 * 17.  MRclock client → UDP loopback integration
 * 18.  Cafebahn client → UDP loopback integration
 * 19.  MRclock server → UDP loopback integration
 * 20.  Cafebahn server → UDP loopback integration
 * 21.  Mode off — client socket is null
 * 22.  Mode switch off→client→off stops socket
 * 23.  Persistence — timekeeper config saved and restored
 *
 * Run: node --test src/backend/test/timekeeper.test.js
 */

'use strict'

const { test, before, after, describe } = require('node:test')
const assert = require('node:assert/strict')
const dgram = require('dgram')
const http = require('http')
const path = require('path')
const fs = require('fs')

// ─── Server setup ─────────────────────────────────────────────────────────────
const TEST_PORT = 4098
const BASE_URL = `http://localhost:${TEST_PORT}`
const TEST_STATE_FILE = path.join(__dirname, 'test_tk_state.json')

process.env.PORT = TEST_PORT
process.env.ADMIN_PASSWORD = 'testpass'
process.env.STATE_FILE = TEST_STATE_FILE

if (fs.existsSync(TEST_STATE_FILE)) fs.unlinkSync(TEST_STATE_FILE)

const {
  server, state, loadState,
  parseMRclock, parseCafebahn, buildMRclock, buildCafebahn, applyExternalTime,
  getTKClientSocket, getTKServerSocket,
  formatModelTime,
} = require('../server')

// ─── Helpers ──────────────────────────────────────────────────────────────────

function apiRequest(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null
    const opts = {
      hostname: 'localhost', port: TEST_PORT, path: `/api${path}`, method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }
    const req = http.request(opts, res => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }) }
        catch { resolve({ status: res.statusCode, body: data }) }
      })
    })
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

let adminToken = null
async function getAdminToken() {
  if (adminToken) return adminToken
  const r = await apiRequest('POST', '/login', { role: 'admin', password: 'testpass' })
  adminToken = r.body.token
  return adminToken
}

/** Build a test MRclock buffer */
function mkMRclock({ running = true, clock = '10:30:00', speed = 2 } = {}) {
  return Buffer.from([
    'fastclock', 'version=2', 'name=TestKeeper',
    `active=${running ? 'yes' : 'no'}`,
    `speed=${String(Math.round(speed)).padStart(2, '0')}`,
    `clock=${clock}`, '',
  ].join('\r\n'), 'utf8')
}

/** Build a test Cafebahn buffer */
function mkCafebahn({ running = true, minutesFromMidnight = 630, factor = 2.0 } = {}) {
  const millis = BigInt(Math.round(minutesFromMidnight * 60000))
  const buf = Buffer.alloc(19)
  buf.writeInt16BE(1, 0)
  buf.writeUInt32BE(Number(millis >> 32n), 2)
  buf.writeUInt32BE(Number(millis & 0xFFFFFFFFn), 6)
  buf.writeDoubleBE(factor, 10)
  buf[18] = running ? 1 : 0
  return buf
}

/** Wait up to ms for state.clock predicate */
function waitForClock(pred, ms = 3000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + ms
    const iv = setInterval(() => {
      if (pred(state.clock)) { clearInterval(iv); resolve(state.clock) }
      else if (Date.now() > deadline) { clearInterval(iv); reject(new Error('waitForClock timeout')) }
    }, 30)
  })
}

/** Send a UDP packet to host:port */
function sendUDP(host, port, buf, loopback = false) {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4')
    if (loopback) { try { sock.setMulticastLoopback(true) } catch {} }
    sock.send(buf, 0, buf.length, port, host, (err) => {
      sock.close()
      if (err) reject(err); else resolve()
    })
  })
}

/** Reset timekeeper to off and restore defaults */
async function resetTK() {
  const tok = await getAdminToken()
  await apiRequest('POST', '/admin/timekeeper', {
    mode: 'off', protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000,
  }, tok)
  await new Promise(r => setTimeout(r, 150))
}

// ─── Server lifecycle ─────────────────────────────────────────────────────────
before(async () => { await new Promise(resolve => server.listen(TEST_PORT, resolve)) })

after(async () => {
  await resetTK()
  await new Promise(resolve => server.close(resolve))
  if (fs.existsSync(TEST_STATE_FILE)) fs.unlinkSync(TEST_STATE_FILE)
})

// ─────────────────────────────────────────────────────────────────────────────
// 1-2: Admin API
// ─────────────────────────────────────────────────────────────────────────────

describe('1. Admin API — GET returns default config', async () => {
  test('mode=off, has protocol/address/port/interval', async () => {
    const tok = await getAdminToken()
    const r = await apiRequest('GET', '/admin/timekeeper', null, tok)
    assert.equal(r.status, 200)
    assert.equal(r.body.mode, 'off')
    assert.ok(r.body.protocol)
    assert.ok(r.body.address)
    assert.ok(r.body.port)
    assert.ok(r.body.interval)
  })

  test('returns 401 without token', async () => {
    const r = await apiRequest('GET', '/admin/timekeeper', null, null)
    assert.equal(r.status, 401)
  })
})

describe('2. Admin API — POST updates config', async () => {
  test('can set protocol, address, port, interval', async () => {
    const tok = await getAdminToken()
    const r = await apiRequest('POST', '/admin/timekeeper', {
      mode: 'off', protocol: 'cafebahn', address: '239.251.185.199', port: 52447, interval: 5000,
    }, tok)
    assert.equal(r.status, 200)
    const cfg = r.body.timekeeper
    assert.equal(cfg.protocol, 'cafebahn')
    assert.equal(cfg.address, '239.251.185.199')
    assert.equal(cfg.port, 52447)
    assert.equal(cfg.interval, 5000)
    assert.equal(state.timekeeper.protocol, 'cafebahn')
    await apiRequest('POST', '/admin/timekeeper', { protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000 }, tok)
  })

  test('partial update only changes specified fields', async () => {
    const tok = await getAdminToken()
    await apiRequest('POST', '/admin/timekeeper', { protocol: 'cafebahn' }, tok)
    assert.equal(state.timekeeper.protocol, 'cafebahn')
    assert.equal(state.timekeeper.mode, 'off') // unchanged
    await apiRequest('POST', '/admin/timekeeper', { protocol: 'mrclock' }, tok)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 3-6: parseMRclock unit tests
// ─────────────────────────────────────────────────────────────────────────────

describe('3. parseMRclock — valid running packet', async () => {
  test('parses active=yes, clock, speed', () => {
    const buf = mkMRclock({ running: true, clock: '10:30:00', speed: 2 })
    const d = parseMRclock(buf)
    assert.ok(d, 'should return parsed object')
    assert.equal(d.running, true)
    assert.equal(d.clock, '10:30:00')
    assert.equal(d.speed, 2)
  })
})

describe('4. parseMRclock — paused packet', async () => {
  test('parses active=no as running=false', () => {
    const buf = mkMRclock({ running: false, clock: '08:00:00', speed: 1 })
    const d = parseMRclock(buf)
    assert.equal(d.running, false)
    assert.equal(d.clock, '08:00:00')
  })

  test('parses active=0 as running=false', () => {
    const text = 'fastclock\r\nactive=0\r\nclock=12:00:00\r\nspeed=01\r\n'
    const d = parseMRclock(Buffer.from(text))
    assert.equal(d.running, false)
  })
})

describe('5. parseMRclock — rejects non-fastclock data', async () => {
  test('returns null for garbage buffer', () => {
    const d = parseMRclock(Buffer.from('garbage data'))
    assert.equal(d, null)
  })

  test('returns null for empty buffer', () => {
    const d = parseMRclock(Buffer.from(''))
    assert.equal(d, null)
  })
})

describe('6. parseMRclock — handles missing fields', async () => {
  test('missing clock field returns null clock', () => {
    const buf = Buffer.from('fastclock\r\nactive=yes\r\nspeed=02\r\n')
    const d = parseMRclock(buf)
    assert.ok(d, 'should parse')
    assert.equal(d.clock, null)
  })

  test('missing speed defaults to 1', () => {
    const buf = Buffer.from('fastclock\r\nactive=yes\r\nclock=09:00:00\r\n')
    const d = parseMRclock(buf)
    assert.equal(d.speed, 1)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 7-10: parseCafebahn unit tests
// ─────────────────────────────────────────────────────────────────────────────

describe('7. parseCafebahn — valid running packet', async () => {
  test('parses millis, factor, running=true', () => {
    const buf = mkCafebahn({ running: true, minutesFromMidnight: 630, factor: 2.0 })
    const d = parseCafebahn(buf)
    assert.ok(d, 'should parse')
    assert.equal(d.running, true)
    assert.equal(d.factor, 2.0)
    const mins = d.millis / 60000
    assert.ok(Math.abs(mins - 630) < 0.01, `Expected ~630 mins, got ${mins}`)
  })
})

describe('8. parseCafebahn — paused packet', async () => {
  test('running byte=0 → running=false', () => {
    const buf = mkCafebahn({ running: false, minutesFromMidnight: 480, factor: 1.0 })
    const d = parseCafebahn(buf)
    assert.equal(d.running, false)
    const mins = d.millis / 60000
    assert.ok(Math.abs(mins - 480) < 0.01)
  })
})

describe('9. parseCafebahn — rejects wrong version', async () => {
  test('version≠1 returns null', () => {
    const buf = mkCafebahn({ running: true, minutesFromMidnight: 600, factor: 1.0 })
    buf.writeInt16BE(99, 0) // corrupt version
    const d = parseCafebahn(buf)
    assert.equal(d, null)
  })
})

describe('10. parseCafebahn — rejects short buffer', async () => {
  test('buffer < 15 bytes returns null', () => {
    const d = parseCafebahn(Buffer.alloc(10))
    assert.equal(d, null)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 11-14: buildMRclock / buildCafebahn
// ─────────────────────────────────────────────────────────────────────────────

describe('11. buildMRclock — running clock', async () => {
  test('produces fastclock packet with active=yes and correct HH:MM:SS', () => {
    state.clock.running = false
    state.clock.pausedAtMinutes = 750  // 12:30
    state.clock.accelerator = 2
    const buf = buildMRclock()
    const text = buf.toString('utf8')
    assert.ok(text.startsWith('fastclock'), 'starts with fastclock')
    assert.ok(text.includes('active=no'), 'active=no when paused')
    assert.ok(text.includes('clock=12:30:00'), `expected clock=12:30:00 in: ${text}`)
    assert.ok(text.includes('speed=02'), 'speed=02')
  })
})

describe('12. buildMRclock — paused clock', async () => {
  test('active=yes when running', () => {
    state.clock.running = true
    state.clock.initialMinutes = 480 // 08:00
    state.clock.pausedAtMinutes = 480
    state.clock.realStartMs = Date.now()
    state.clock.accelerator = 1
    const buf = buildMRclock()
    const text = buf.toString('utf8')
    assert.ok(text.includes('active=yes'))
  })
})

describe('13. buildCafebahn — round-trip running', async () => {
  test('built packet parses back to same time and running=true', () => {
    state.clock.running = true
    state.clock.initialMinutes = 630 // 10:30
    state.clock.pausedAtMinutes = 630
    state.clock.realStartMs = Date.now()
    state.clock.accelerator = 3
    const buf = buildCafebahn()
    const d = parseCafebahn(buf)
    assert.ok(d, 'should parse')
    assert.equal(d.running, true)
    assert.ok(Math.abs(d.millis / 60000 - 630) < 2, `Expected ~630 min, got ${d.millis / 60000}`)
    assert.equal(d.factor, 3)
  })
})

describe('14. buildCafebahn — round-trip paused', async () => {
  test('built packet parses back to running=false', () => {
    state.clock.running = false
    state.clock.pausedAtMinutes = 300
    state.clock.realStartMs = null
    state.clock.accelerator = 1
    const buf = buildCafebahn()
    const d = parseCafebahn(buf)
    assert.equal(d.running, false)
    assert.ok(Math.abs(d.millis / 60000 - 300) < 2)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 15-16: applyExternalTime
// ─────────────────────────────────────────────────────────────────────────────

describe('15. applyExternalTime — running', async () => {
  test('sets clock running=true, initialMinutes, accelerator', () => {
    const mockIO = { emit: () => {} }
    applyExternalTime(mockIO, true, 630, 2)
    assert.equal(state.clock.running, true)
    assert.ok(Math.abs(state.clock.initialMinutes - 630) < 1)
    assert.equal(state.clock.accelerator, 2)
    assert.ok(state.clock.realStartMs !== null)
  })
})

describe('16. applyExternalTime — paused', async () => {
  test('sets clock running=false, pausedAtMinutes', () => {
    const mockIO = { emit: () => {} }
    applyExternalTime(mockIO, false, 480, 1)
    assert.equal(state.clock.running, false)
    assert.ok(Math.abs(state.clock.pausedAtMinutes - 480) < 1)
    assert.equal(state.clock.realStartMs, null)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 16b: formatModelTime — always truncates seconds to "00" (floors, not rounds)
// ─────────────────────────────────────────────────────────────────────────────

describe('16b. formatModelTime — truncates seconds instead of rounding', async () => {
  test('does not round up to the next minute once seconds pass 30', () => {
    // 630.9 minutes = 10:30:54 — rounding would show 10:31, flooring must show 10:30
    assert.equal(formatModelTime(630.9), '10:30')
  })

  test('shows the exact minute when there is no fractional component', () => {
    assert.equal(formatModelTime(630), '10:30')
  })

  test('only advances to the next minute once a full model-minute has elapsed', () => {
    assert.equal(formatModelTime(630.0001), '10:30')
    assert.equal(formatModelTime(630.9999), '10:30')
    assert.equal(formatModelTime(631), '10:31')
  })

  test('wraps correctly past midnight with a fractional component', () => {
    assert.equal(formatModelTime(24 * 60 + 5.7), '00:05')
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 17-20: UDP loopback integration (localhost unicast via loopback)
// Strategy: server API puts TK in client mode listening on 127.0.0.1-compatible
// port, then test sends a unicast UDP to 127.0.0.1:PORT — the server's socket
// bound on 0.0.0.0:PORT will receive it without needing multicast routing.
// ─────────────────────────────────────────────────────────────────────────────

describe('17. MRclock client — UDP loopback receive', async () => {
  test('Received MRclock packet updates state.clock time and speed', async () => {
    const tok = await getAdminToken()
    const LPORT = 22001
    // Use a non-multicast address so bind succeeds on loopback
    // The server will bind on 0.0.0.0:LPORT; we send to 127.0.0.1:LPORT
    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'mrclock',
      address: '239.50.50.50',  // join attempt may fail silently — that's ok
      port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 300))

    state.clock.running = false
    state.clock.pausedAtMinutes = 0

    const pkt = mkMRclock({ running: true, clock: '10:30:00', speed: 2 })
    // Send unicast to 127.0.0.1 — received by the socket bound on 0.0.0.0
    await sendUDP('127.0.0.1', LPORT, pkt)

    const clk = await waitForClock(c => Math.abs((c.pausedAtMinutes ?? c.initialMinutes) - 630) < 5, 2000)
    assert.ok(Math.abs((clk.pausedAtMinutes ?? clk.initialMinutes) - 630) < 5,
      `Expected ~630 min (10:30), got ${clk.pausedAtMinutes}`)
    assert.equal(clk.running, true)
    assert.equal(clk.accelerator, 2)

    await resetTK()
  })

  test('Paused MRclock packet stops the clock', async () => {
    const tok = await getAdminToken()
    const LPORT = 22002
    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'mrclock', address: '239.50.50.51', port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 300))

    state.clock.running = true
    const pkt = mkMRclock({ running: false, clock: '08:00:00', speed: 1 })
    await sendUDP('127.0.0.1', LPORT, pkt)

    const clk = await waitForClock(c => c.running === false && Math.abs((c.pausedAtMinutes ?? c.initialMinutes) - 480) < 5, 2000)
    assert.equal(clk.running, false)
    assert.ok(Math.abs((clk.pausedAtMinutes ?? clk.initialMinutes) - 480) < 5)

    await resetTK()
  })

  test('Garbage packet does not change clock', async () => {
    const tok = await getAdminToken()
    const LPORT = 22003
    state.clock.pausedAtMinutes = 123
    state.clock.running = false

    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'mrclock', address: '239.50.50.52', port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 300))

    await sendUDP('127.0.0.1', LPORT, Buffer.from('not-a-fastclock-packet'))
    await new Promise(r => setTimeout(r, 300))

    const mins = state.clock.pausedAtMinutes ?? state.clock.initialMinutes
    assert.ok(Math.abs(mins - 123) < 5, `Clock should stay at 123, got ${mins}`)

    await resetTK()
  })
})

describe('18. Cafebahn client — UDP loopback receive', async () => {
  test('Received Cafebahn binary packet updates state.clock', async () => {
    const tok = await getAdminToken()
    const LPORT = 22004
    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'cafebahn', address: '239.50.50.53', port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 300))

    state.clock.running = false
    state.clock.pausedAtMinutes = 0

    const pkt = mkCafebahn({ running: true, minutesFromMidnight: 645, factor: 3.0 })
    await sendUDP('127.0.0.1', LPORT, pkt)

    const clk = await waitForClock(c => Math.abs((c.pausedAtMinutes ?? c.initialMinutes) - 645) < 5, 2000)
    assert.ok(Math.abs((clk.pausedAtMinutes ?? clk.initialMinutes) - 645) < 5,
      `Expected ~645 min (10:45), got ${clk.pausedAtMinutes}`)
    assert.equal(clk.accelerator, 3)

    await resetTK()
  })

  test('Cafebahn with running=false pauses the clock', async () => {
    const tok = await getAdminToken()
    const LPORT = 22005
    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'cafebahn', address: '239.50.50.54', port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 300))

    const pkt = mkCafebahn({ running: false, minutesFromMidnight: 720, factor: 1.0 })
    await sendUDP('127.0.0.1', LPORT, pkt)

    const clk = await waitForClock(c => c.running === false && Math.abs((c.pausedAtMinutes ?? c.initialMinutes) - 720) < 5, 2000)
    assert.equal(clk.running, false)

    await resetTK()
  })

  test('Cafebahn with bad version is ignored', async () => {
    const tok = await getAdminToken()
    const LPORT = 22006
    state.clock.pausedAtMinutes = 50
    state.clock.running = false

    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'cafebahn', address: '239.50.50.55', port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 300))

    const pkt = mkCafebahn({ running: true, minutesFromMidnight: 900 })
    pkt.writeInt16BE(42, 0) // bad version
    await sendUDP('127.0.0.1', LPORT, pkt)
    await new Promise(r => setTimeout(r, 300))

    const mins = state.clock.pausedAtMinutes ?? state.clock.initialMinutes
    assert.ok(Math.abs(mins - 50) < 5, `Clock should stay ~50, got ${mins}`)

    await resetTK()
  })
})

describe('19. MRclock server — UDP loopback broadcast', async () => {
  test('Server sends MRclock packet readable on loopback', async () => {
    const tok = await getAdminToken()
    const LPORT = 22010
    state.clock.running = false
    state.clock.pausedAtMinutes = 750  // 12:30
    state.clock.accelerator = 2

    const received = await new Promise((resolve, reject) => {
      const listener = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      const timer = setTimeout(() => { listener.close(); reject(new Error('Timeout: no MRclock packet')) }, 5000)
      listener.on('message', buf => { clearTimeout(timer); listener.close(); resolve(buf.toString('utf8')) })
      listener.bind(LPORT, '0.0.0.0', async () => {
        await apiRequest('POST', '/admin/timekeeper', {
          mode: 'server', protocol: 'mrclock', address: '127.0.0.1', port: LPORT, interval: 200,
        }, tok)
      })
    })

    assert.ok(received.startsWith('fastclock'), `Expected fastclock packet, got: ${received.slice(0, 40)}`)
    assert.ok(received.includes('clock=12:30:00'), `Expected 12:30:00 in packet: ${received}`)
    assert.ok(received.includes('active=no'), 'Should be paused')

    await resetTK()
  })

  test('Server packet reflects running=yes when clock is running', async () => {
    const tok = await getAdminToken()
    const LPORT = 22011
    state.clock.running = true
    state.clock.initialMinutes = 480
    state.clock.pausedAtMinutes = 480
    state.clock.realStartMs = Date.now()
    state.clock.accelerator = 1

    const received = await new Promise((resolve, reject) => {
      const listener = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      const timer = setTimeout(() => { listener.close(); reject(new Error('Timeout')) }, 5000)
      listener.on('message', buf => { clearTimeout(timer); listener.close(); resolve(buf.toString('utf8')) })
      listener.bind(LPORT, '0.0.0.0', async () => {
        await apiRequest('POST', '/admin/timekeeper', {
          mode: 'server', protocol: 'mrclock', address: '127.0.0.1', port: LPORT, interval: 200,
        }, tok)
      })
    })

    assert.ok(received.includes('active=yes'), `Expected active=yes in: ${received}`)
    await resetTK()
  })
})

describe('20. Cafebahn server — UDP loopback broadcast', async () => {
  test('Server sends parseable Cafebahn binary packet', async () => {
    const tok = await getAdminToken()
    const LPORT = 22012
    state.clock.running = false
    state.clock.pausedAtMinutes = 480  // 08:00
    state.clock.accelerator = 1

    const received = await new Promise((resolve, reject) => {
      const listener = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      const timer = setTimeout(() => { listener.close(); reject(new Error('Timeout')) }, 5000)
      listener.on('message', buf => { clearTimeout(timer); listener.close(); resolve(buf) })
      listener.bind(LPORT, '0.0.0.0', async () => {
        await apiRequest('POST', '/admin/timekeeper', {
          mode: 'server', protocol: 'cafebahn', address: '127.0.0.1', port: LPORT, interval: 200,
        }, tok)
      })
    })

    assert.ok(received.length >= 19, `Packet too short: ${received.length} bytes`)
    const d = parseCafebahn(received)
    assert.ok(d, 'Should parse as valid Cafebahn')
    assert.equal(d.running, false)
    assert.ok(Math.abs(d.millis / 60000 - 480) < 2, `Expected ~480 min, got ${d.millis / 60000}`)

    await resetTK()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 21-22: Mode switching
// ─────────────────────────────────────────────────────────────────────────────

describe('21. Mode off — no client socket', async () => {
  test('Client socket is null in off mode', async () => {
    const tok = await getAdminToken()
    await apiRequest('POST', '/admin/timekeeper', { mode: 'off' }, tok)
    await new Promise(r => setTimeout(r, 150))
    assert.equal(getTKClientSocket(), null)
    assert.equal(getTKServerSocket(), null)
  })
})

describe('22. Mode switch — off stops socket and ignores packets', async () => {
  test('After switching to off, subsequent UDP packets do not change clock', async () => {
    const tok = await getAdminToken()
    const LPORT = 22020

    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'client', protocol: 'mrclock', address: '239.50.50.60', port: LPORT,
    }, tok)
    await new Promise(r => setTimeout(r, 200))

    // Switch off
    await apiRequest('POST', '/admin/timekeeper', { mode: 'off' }, tok)
    await new Promise(r => setTimeout(r, 200))

    state.clock.pausedAtMinutes = 77
    state.clock.running = false

    // Try sending — should be ignored (socket closed)
    try {
      await sendUDP('127.0.0.1', LPORT, mkMRclock({ running: true, clock: '22:00:00', speed: 1 }))
    } catch { /* expected: nothing listening */ }
    await new Promise(r => setTimeout(r, 300))

    const mins = state.clock.pausedAtMinutes ?? state.clock.initialMinutes
    assert.ok(Math.abs(mins - 77) < 5, `Clock should stay at 77, got ${mins}`)
  })

  test('Switching server→client changes mode in state', async () => {
    const tok = await getAdminToken()
    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'server', protocol: 'mrclock', address: '239.50.50.61', port: 22021, interval: 60000,
    }, tok)
    assert.equal(state.timekeeper.mode, 'server')

    await apiRequest('POST', '/admin/timekeeper', { mode: 'client' }, tok)
    assert.equal(state.timekeeper.mode, 'client')
    await resetTK()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 23: Persistence
// ─────────────────────────────────────────────────────────────────────────────

describe('23. Persistence — config saved and restored', async () => {
  test('timekeeper config appears in saved state file', async () => {
    const tok = await getAdminToken()
    await apiRequest('POST', '/admin/timekeeper', {
      mode: 'off', protocol: 'cafebahn', address: '239.251.185.199', port: 52447, interval: 3000,
    }, tok)
    assert.ok(fs.existsSync(TEST_STATE_FILE))
    const saved = JSON.parse(fs.readFileSync(TEST_STATE_FILE, 'utf8'))
    assert.equal(saved.timekeeper.protocol, 'cafebahn')
    assert.equal(saved.timekeeper.port, 52447)
    assert.equal(saved.timekeeper.interval, 3000)
    // Restore
    await apiRequest('POST', '/admin/timekeeper', { protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000 }, tok)
  })

  test('loadState restores timekeeper config from disk', async () => {
    const customState = {
      timekeeper: { mode: 'off', protocol: 'cafebahn', address: '239.9.9.9', port: 9999, interval: 2500 },
      clock: { initialMinutes: 0, accelerator: 1, running: false, realStartMs: null, pausedAtMinutes: 0 },
    }
    fs.writeFileSync(TEST_STATE_FILE, JSON.stringify(customState))
    loadState()

    assert.equal(state.timekeeper.protocol, 'cafebahn')
    assert.equal(state.timekeeper.address, '239.9.9.9')
    assert.equal(state.timekeeper.port, 9999)
    assert.equal(state.timekeeper.interval, 2500)

    // Restore defaults
    state.timekeeper = { mode: 'off', protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000 }
  })
})
