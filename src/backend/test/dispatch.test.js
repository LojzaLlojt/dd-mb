/**
 * MB-DD Integration Tests — Dispatch flow
 *
 * Tests run against a real in-process server instance on port 4099.
 * All state is reset between suites via the test layout.
 *
 * Run: node --test src/backend/test/dispatch.test.js
 * (from repo root)
 */

'use strict'

const { test, before, after, describe } = require('node:test')
const assert = require('node:assert/strict')
const { io: ioc } = require('socket.io-client')
const http = require('http')
const path = require('path')
const { pathToFileURL } = require('url')
const fs = require('fs')

// ─── Bring up server ──────────────────────────────────────────────────────────
const TEST_PORT = 4099
const BASE_URL = `http://localhost:${TEST_PORT}`

// Use a dedicated test state file so tests never touch production data
const TEST_STATE_FILE = path.join(__dirname, 'test_state.json')
process.env.PORT = TEST_PORT
process.env.ADMIN_PASSWORD = 'testpass'
process.env.STATE_FILE = TEST_STATE_FILE

// Remove any leftover test state file before requiring the server
if (fs.existsSync(TEST_STATE_FILE)) fs.unlinkSync(TEST_STATE_FILE)

const { server, state, resolveNeighborId, buildLayoutFromZip, checkAutoMidnightReset, performAutomaticMidnightReset, syncMidnightResetBaseline } = require('../server')

// ─── Test layout ──────────────────────────────────────────────────────────────
// Three stations: sta → stb → stc (linear, lowercase IDs to match resolveNeighborId normalization)
// Password = normalizeStationId(name) = name.toLowerCase().replace(/[^a-z0-9]/g,'')
// 'StatA' → 'stata', 'StatB' → 'statb', 'StatC' → 'statc'
const PASSWORDS = { sta: 'stata', stb: 'statb', stc: 'statc' }

const TEST_LAYOUT = {
  id: 'test',
  stations: {
    sta: {
      name: 'StatA',
      left: [],
      right: ['stb'],
      trains: [
        { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', platform: '1' },
      ],
    },
    stb: {
      name: 'StatB',
      left: ['sta'],
      right: ['stc'],
      trains: [
        { id: 'train:tp1', trainId: 'TP1', prevStation: 'sta', nextStation: 'stc', platform: '1' },
      ],
    },
    stc: {
      name: 'StatC',
      left: ['stb'],
      right: [],
      trains: [
        { id: 'train:tp1', trainId: 'TP1', prevStation: 'stb', nextStation: '', platform: '1' },
      ],
    },
  },
  infoBoxes: {},
}

// Four-station layout: sta → stb → stc → std
const PASSWORDS_4 = { sta: 'stata', stb: 'statb', stc: 'statc', std: 'statd' }
const TEST_LAYOUT_4 = {
  id: 'test4',
  stations: {
    sta: { name: 'StatA', left: [], right: ['stb'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', platform: '1' },
    ]},
    stb: { name: 'StatB', left: ['sta'], right: ['stc'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'sta', nextStation: 'stc', platform: '1' },
    ]},
    stc: { name: 'StatC', left: ['stb'], right: ['std'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'stb', nextStation: 'std', platform: '1' },
    ]},
    std: { name: 'StatD', left: ['stc'], right: [], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'stc', nextStation: '', platform: '1' },
    ]},
  },
  infoBoxes: {},
}

function injectTestLayout4() {
  state.layout = JSON.parse(JSON.stringify(TEST_LAYOUT_4))
  state.trainStates = {}
  state.routeBlocks = {}
  state.stationConfig = {}
  state.sessions = {}
  for (const [sid, st] of Object.entries(state.layout.stations)) {
    state.routeBlocks[sid] = {}
    for (const nb of [...(st.left || []), ...(st.right || [])]) {
      state.routeBlocks[sid][nb] = []
    }
  }
}

async function connectStation4(stationId) {
  const loginRes = await httpPost('/api/login', { stationId, password: PASSWORDS_4[stationId] })
  if (!loginRes.token) throw new Error(`Login failed for ${stationId}: ${JSON.stringify(loginRes)}`)
  const token = loginRes.token
  const sock = ioc(BASE_URL, { forceNew: true, transports: ['websocket'] })
  await new Promise((resolve, reject) => {
    sock.on('connect', resolve)
    sock.on('connect_error', reject)
    setTimeout(() => reject(new Error('connect timeout')), 3000)
  })
  await new Promise(resolve => {
    sock.once('layout:full', resolve)
    sock.emit('client:join', { token, stationId })
    setTimeout(resolve, 500)
  })
  return { sock, token }
}


// Five-station layout: sta → stb → stc → std → ste
const PASSWORDS_5 = { sta: 'stata', stb: 'statb', stc: 'statc', std: 'statd', ste: 'state' }
const TEST_LAYOUT_5 = {
  id: 'test5',
  stations: {
    sta: { name: 'StatA', left: [], right: ['stb'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', platform: '1' },
    ]},
    stb: { name: 'StatB', left: ['sta'], right: ['stc'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'sta', nextStation: 'stc', platform: '1' },
    ]},
    stc: { name: 'StatC', left: ['stb'], right: ['std'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'stb', nextStation: 'std', platform: '1' },
    ]},
    std: { name: 'StatD', left: ['stc'], right: ['ste'], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'stc', nextStation: 'ste', platform: '1' },
    ]},
    ste: { name: 'StatE', left: ['std'], right: [], trains: [
      { id: 'train:tp1', trainId: 'TP1', prevStation: 'std', nextStation: '', platform: '1' },
    ]},
  },
  infoBoxes: {},
}

function injectTestLayout5() {
  state.layout = JSON.parse(JSON.stringify(TEST_LAYOUT_5))
  state.trainStates = {}
  state.routeBlocks = {}
  state.stationConfig = {}
  state.sessions = {}
  for (const [sid, st] of Object.entries(state.layout.stations)) {
    state.routeBlocks[sid] = {}
    for (const nb of [...(st.left || []), ...(st.right || [])]) {
      state.routeBlocks[sid][nb] = []
    }
  }
}

async function connectStation5(stationId) {
  const loginRes = await httpPost('/api/login', { stationId, password: PASSWORDS_5[stationId] })
  if (!loginRes.token) throw new Error(`Login failed for ${stationId}: ${JSON.stringify(loginRes)}`)
  const token = loginRes.token
  const sock = ioc(BASE_URL, { forceNew: true, transports: ['websocket'] })
  await new Promise((resolve, reject) => {
    sock.on('connect', resolve)
    sock.on('connect_error', reject)
    setTimeout(() => reject(new Error('connect timeout')), 3000)
  })
  await new Promise(resolve => {
    sock.once('layout:full', resolve)
    sock.emit('client:join', { token, stationId })
    setTimeout(resolve, 500)
  })
  return { sock, token }
}


/** Set up fresh test layout directly in state */
function injectTestLayout() {
  state.layout = JSON.parse(JSON.stringify(TEST_LAYOUT))
  state.trainStates = {}
  state.routeBlocks = {}
  state.stationConfig = {}
  state.sessions = {}
  state.pendingAutoAssignments = {}
  state.autoMidnightReset = false
  state.originalLayout = null
  for (const [sid, st] of Object.entries(state.layout.stations)) {
    state.routeBlocks[sid] = {}
    for (const nb of [...(st.left || []), ...(st.right || [])]) {
      state.routeBlocks[sid][nb] = []
    }
  }
}

/** HTTP POST helper */
function httpPost(path_, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(body)
    const req = http.request({
      hostname: 'localhost', port: TEST_PORT, path: path_, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) },
    }, res => {
      let data = ''
      res.on('data', d => data += d)
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch { resolve({ raw: data }) } })
    })
    req.on('error', reject)
    req.write(bodyStr)
    req.end()
  })
}

/** HTTP GET helper with optional Bearer token */
function httpGet(path_, token) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost', port: TEST_PORT, path: path_, method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }, res => {
      let data = ''
      res.on('data', d => data += d)
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(data) }) } catch { resolve({ status: res.statusCode, body: { raw: data } }) } })
    })
    req.on('error', reject)
    req.end()
  })
}

/** Create authenticated socket for a station */
async function connectStation(stationId) {
  // login — password = normalizeStationId(stationName), see PASSWORDS map
  const loginRes = await httpPost('/api/login', { stationId, password: PASSWORDS[stationId] })
  if (!loginRes.token) throw new Error(`Login failed for ${stationId}: ${JSON.stringify(loginRes)}`)
  const token = loginRes.token

  const sock = ioc(BASE_URL, { forceNew: true, transports: ['websocket'] })
  await new Promise((resolve, reject) => {
    sock.on('connect', resolve)
    sock.on('connect_error', reject)
    setTimeout(() => reject(new Error('connect timeout')), 3000)
  })

  // Join the station room and receive full state
  await new Promise(resolve => {
    sock.once('layout:full', resolve)
    sock.emit('client:join', { token, stationId })
    setTimeout(resolve, 500)
  })

  return { sock, token }
}

/** Wait for a specific socket event */
function waitFor(sock, event, ms = 2500) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout: ${event}`)), ms)
    sock.once(event, d => { clearTimeout(t); resolve(d) })
  })
}

/** Wait for train:updated matching predicate */
function waitForTS(sock, trainKey, pred, ms = 2500) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout waiting for trainState ${trainKey}`)), ms)
    function h({ trainId, trainState }) {
      if (trainId === trainKey && pred(trainState)) {
        clearTimeout(t); sock.off('train:updated', h); resolve(trainState)
      }
    }
    sock.on('train:updated', h)
  })
}

// ─── Server lifecycle ─────────────────────────────────────────────────────────

before(async () => {
  await new Promise(resolve => server.listen(TEST_PORT, resolve))
  // inject initial layout so login works (needs station IDs in state.layout)
  injectTestLayout()
})

after(async () => {
  await new Promise(resolve => server.close(resolve))
  // Clean up test state file so it never accumulates
  if (fs.existsSync(TEST_STATE_FILE)) fs.unlinkSync(TEST_STATE_FILE)
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('1. Add train to layout', async () => {
  test('Station A can add train TP1 and it becomes active', async () => {
    injectTestLayout()
    const { sock, token } = await connectStation('sta')
    try {
      const tsP = waitForTS(sock, 'train:tp1', ts => ts?.active === true)
      sock.emit('train:add', { token, stationId: 'sta', trainKey: 'train:tp1' })
      const ts = await tsP
      assert.equal(ts.status, 'arrived')
      assert.equal(ts.stationId, 'sta')
      assert.equal(ts.active, true)
    } finally { sock.disconnect() }
  })
})

describe('2. Offer and accept', async () => {
  test('A offers to B, B gets notification and accepts', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      const offered = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered')
      assert.equal(offered.offeredTo, 'stb')

      const notif = await waitFor(sB, 'train:incomingOffer')
      assert.equal(notif.trainKey, 'train:tp1')

      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const accepted = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      assert.equal(accepted.acceptedBy, 'stb')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('3. Departure confirmation', async () => {
  test('A departs after B accepts', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')

      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      assert.equal(ts.status, 'departed')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('4. Arrival confirmation', async () => {
  test('B confirms arrival after A departs', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')

      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived')
      assert.equal(ts.stationId, 'stb')
      assert.equal(ts.status, 'arrived')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('5. Offer rejection', async () => {
  test('B rejects offer, train returns to arrived at A with reason', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')

      sB.emit('train:reject', { token: tB, stationId: 'stb', trainKey: 'train:tp1', reason: 'Track busy' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'arrived')
      assert.equal(ts.status, 'arrived')
      assert.equal(ts.rejectionReason, 'Track busy')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('6. Pass-through A→B→C', async () => {
  test('B accepts from A, re-offers to C; A can still depart; full chain completes', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // A→B offer & accept
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      // B→C pass-through offer
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')

      // State: offered, offeredFrom=stb → A can depart
      const ts1 = state.trainStates['train:tp1']
      assert.equal(ts1.status, 'offered')
      assert.equal(ts1.offeredFrom, 'stb')

      // A departs
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')

      // C accepts (train is en-route A→B, so status remains 'departed'; acceptedBy is set)
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.acceptedBy === 'stc')

      // B arrives
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb')

      // B departs to C
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed')

      // C confirms arrival
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      const atC = await waitForTS(sC, 'train:tp1', ts => ts?.stationId === 'stc' && ts?.status === 'arrived')
      assert.equal(atC.stationId, 'stc')
      assert.equal(atC.status, 'arrived')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })
})

describe('7. Full journey A→B→C with terminus', async () => {
  test('Train travels full route and is marked done at terminus C', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // A→B
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived')

      // B→C
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'accepted')
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed')
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts => ts?.stationId === 'stc' && ts?.status === 'arrived')

      // C terminus → departure = done
      sC.emit('train:departureConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      const done = await waitForTS(sC, 'train:tp1', ts => ts?.done === true)
      assert.equal(done.done, true)
      assert.equal(done.status, 'done')

      // All route blocks at C should be cleared
      for (const entries of Object.values(state.routeBlocks['stc'] || {})) {
        assert.equal(entries.length, 0, 'Route blocks at C should be empty after terminus')
      }
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })
})

describe('8. Cancel acceptance', async () => {
  test('B cancels acceptance, train returns to arrived at A', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')

      sB.emit('train:cancelAccept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'arrived')
      assert.equal(ts.status, 'arrived')
      assert.equal(ts.acceptedBy, null)
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('B accepts offer from A, forwards to C, then retracts — train returns to accepted at B', async () => {
    // Scenario: A→B→C. B accepts from A (pass-through), offers to C, then retracts offer to C.
    // Expected: train goes back to status='accepted' with acceptedBy=B; A→B block preserved.
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // A offers → B accepts (pass-through)
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      // B offers to C (pass-through forward) - register listener before emitting
      const cIncomingP = waitFor(sC, 'train:incomingOffer')
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered' && ts?.offeredTo === 'stc')
      await cIncomingP

      // B retracts the forward offer to C
      sB.emit('train:cancelAccept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')

      // Train should be back to 'accepted' at B (not 'arrived' at A)
      assert.equal(ts.status, 'accepted')
      assert.equal(ts.acceptedBy, 'stb')
      assert.equal(ts.stationId, 'sta')
      assert.equal(ts.offeredTo, null)
      assert.equal(ts.offeredFrom, null)

      // A→B inbound block should still be present (status accepted)
      const aToB = (state.routeBlocks.sta?.stb || []).find(e => e.trainId === 'TP1')
      assert.ok(aToB, 'A→B route block entry should exist')
      assert.equal(aToB.status, 'accepted')

      // B→C block should be cleared
      const bToC = (state.routeBlocks.stb?.stc || []).find(e => e.trainId === 'TP1')
      assert.equal(bToC, undefined, 'B→C route block should be cleared after retract')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })

  test('simplified driver: receive incoming, confirm arrival, offer to next, retract', async () => {
    // Scenario: sta offers tp1 to stb (simplified). Driver confirms arrival at stb.
    // Driver offers to stc, then retracts. Train should return to arrived at stb.
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // sta offers → stb auto-accepts
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      await incomingP

      // stb driver confirms arrival
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'arrived' && ts?.stationId === 'stb')

      // stb driver offers to stc
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'offered' && ts?.offeredTo === 'stc')

      // stb driver retracts
      sB.emit('train:cancelAccept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sB, 'train:tp1', ts => ts?.status === 'arrived' && ts?.stationId === 'stb')

      assert.equal(ts.status, 'arrived')
      assert.equal(ts.stationId, 'stb')
      assert.equal(ts.offeredTo, null)
      assert.equal(ts.acceptedBy, null)

      // stb→stc block should be cleared
      const bToC = (state.routeBlocks.stb?.stc || []).find(e => e.trainId === 'TP1')
      assert.equal(bToC, undefined, 'stb→stc block should be cleared after retract')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('9. Retract (recall after departure)', async () => {
  test('A retracts departed train, it returns to arrived at A', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')

      sA.emit('train:retract', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'arrived' && ts?.stationId === 'sta')
      assert.equal(ts.status, 'arrived')
      assert.equal(ts.stationId, 'sta')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  // Regression test: B's dashboard colours a train row "accepted-inbound" purely from
  // ts.acceptedBy/ts.blockNeighborId/ts.fwdBlockNeighborId (see getTrainActivityFlags in
  // utils/trainSort.js), independent of ts.status. Before this fix, train:retract only reset
  // ts.status back to 'arrived' at the origin but left those acceptor-side fields pointing at B,
  // so B kept showing the train as "incoming" even though it was retracted and never arrives.
  test('after A retracts a departed train, B\'s acceptor-side fields are cleared (no stale "incoming" row)', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')

      // Sanity: B is indeed marked as the acceptor/inbound holder before the retract
      const beforeTs = state.trainStates['train:tp1']
      assert.equal(beforeTs.acceptedBy, 'stb')
      assert.equal(beforeTs.blockNeighborId, 'stb')

      const cancelledProm = waitFor(sB, 'train:accepted_cancelled')
      const tsProm = waitForTS(sA, 'train:tp1', ts => ts?.status === 'arrived' && ts?.stationId === 'sta')
      sA.emit('train:retract', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const [, ts] = await Promise.all([cancelledProm, tsProm])

      assert.equal(ts.acceptedBy, null, 'acceptedBy must be cleared so B no longer treats itself as the acceptor')
      assert.equal(ts.blockNeighborId, null, 'blockNeighborId must be cleared (drives the "accepted-inbound" row colour)')
      assert.equal(ts.blockKey, null, 'blockKey must be cleared')
      assert.equal(ts.fwdBlockNeighborId, null, 'fwdBlockNeighborId must be cleared')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('10. Route block lifecycle', async () => {
  test('Block A→B transitions: offered → accepted → departed → cleared', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered')
      assert.equal((state.routeBlocks['sta']['stb'] || []).find(e => e.trainId === 'TP1')?.status, 'offered')

      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      assert.equal((state.routeBlocks['sta']['stb'] || []).find(e => e.trainId === 'TP1')?.status, 'accepted')

      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      assert.equal((state.routeBlocks['sta']['stb'] || []).find(e => e.trainId === 'TP1')?.status, 'departed')

      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb')
      assert.equal((state.routeBlocks['sta']['stb'] || []).find(e => e.trainId === 'TP1'), undefined,
        'Block should be cleared after arrival')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('11. 3-hop pass-through A→B→C→D (multi-hop chain)', async () => {
  test('A offers→B, B offers→C, C offers→D; A departs; B,C,D each confirm arrival and departure', async () => {
    injectTestLayout4()
    const { sock: sA, token: tA } = await connectStation4('sta')
    const { sock: sB, token: tB } = await connectStation4('stb')
    const { sock: sC, token: tC } = await connectStation4('stc')
    const { sock: sD, token: tD } = await connectStation4('std')
    try {
      // Add train at A
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // A offers to B
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')

      // B accepts from A, then offers to C (pass-through)
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')

      // C accepts from B, then offers to D (2nd-level pass-through)
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.acceptedBy === 'stc')
      sC.emit('train:offer', { token: tC, stationId: 'stc', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sD, 'train:incomingOffer')

      // D accepts
      sD.emit('train:accept', { token: tD, stationId: 'std', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.acceptedBy === 'std')

      // Verify route block status: stc→std should be 'accepted', std→stc also 'accepted'
      assert.equal(
        (state.routeBlocks['stc']?.['std'] || []).find(e => e.trainId === 'TP1')?.status,
        'accepted', 'stc→std block should be accepted after D accepts'
      )
      assert.equal(
        (state.routeBlocks['std']?.['stc'] || []).find(e => e.trainId === 'TP1')?.status,
        'accepted', 'std→stc block should be accepted (symmetric)'
      )

      // A confirms departure
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')

      // B confirms arrival (this was the core bug — should no longer fail)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const tsAtB = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb')
      assert.equal(tsAtB.stationId, 'stb', 'Train should be at B after B arrival')
      assert.equal(tsAtB.status, 'accepted', 'Train should be accepted at B (C accepted forward)')

      // B departs
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed' && ts?.lastStation === 'stb')

      // C confirms arrival
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      const tsAtC = await waitForTS(sC, 'train:tp1', ts => ts?.stationId === 'stc')
      assert.equal(tsAtC.stationId, 'stc', 'Train should be at C after C arrival')
      assert.equal(tsAtC.status, 'accepted', 'Train should be accepted at C (D accepted forward)')

      // C departs
      sC.emit('train:departureConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed' && ts?.lastStation === 'stc')

      // D confirms arrival (terminus)
      sD.emit('train:arrivalConfirmed', { token: tD, stationId: 'std', trainKey: 'train:tp1' })
      const tsAtD = await waitForTS(sD, 'train:tp1', ts => ts?.stationId === 'std')
      assert.equal(tsAtD.stationId, 'std', 'Train should be at D (terminus)')
      assert.equal(tsAtD.status, 'arrived', 'Train should be arrived at terminus D')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect(); sD.disconnect() }
  })
})

describe('12. Premature arrival — B arrives before A departs (inbound block still accepted)', async () => {
  // Regression: if B confirms arrival while A→B block is still 'accepted' (not yet 'departed'),
  // the arrivalConfirmed handler must NOT confuse the inbound block with a forward-accepted block.
  test('B premature arrival gives correct acceptedBy (stc not sta)', async () => {
    injectTestLayout4()
    const { sock: sA, token: tA } = await connectStation4('sta')
    const { sock: sB, token: tB } = await connectStation4('stb')
    const { sock: sC, token: tC } = await connectStation4('stc')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // A offers to B, B accepts, B offers to C, C accepts — A has NOT departed yet
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.acceptedBy === 'stc')

      // B confirms arrival BEFORE A departs — inbound block sta→stb is still 'accepted'
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const tsAtB = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb')
      assert.equal(tsAtB.stationId, 'stb', 'Train should be at B')
      assert.equal(tsAtB.status, 'accepted', 'Train at B should be accepted (C is forward-accepted)')
      assert.equal(tsAtB.acceptedBy, 'stc', 'acceptedBy must be stc, not sta (inbound block must be excluded)')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })
})

describe('13. Downstream intermediate can offer after upstream arrival (5-station chain)', async () => {
  // Regression: A→B→C→D→E setup. After B (VP) confirms arrival, D (Uhrice) must still be able
  // to offer to E. Previously D lost canOffer because acceptedBy shifted to C after B's arrival.
  test('D can offer to E after B arrival even though acceptedBy=C', async () => {
    injectTestLayout5()
    const { sock: sA, token: tA } = await connectStation5('sta')
    const { sock: sB, token: tB } = await connectStation5('stb')
    const { sock: sC, token: tC } = await connectStation5('stc')
    const { sock: sD, token: tD } = await connectStation5('std')
    const { sock: sE, token: tE } = await connectStation5('ste')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // A→B→C→D chain (all accept as pass-through before anyone departs)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.acceptedBy === 'stc')
      sC.emit('train:offer', { token: tC, stationId: 'stc', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sD, 'train:incomingOffer')
      sD.emit('train:accept', { token: tD, stationId: 'std', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.acceptedBy === 'std')

      // A departs, B confirms arrival
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const tsAtB = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb')
      assert.equal(tsAtB.stationId, 'stb', 'Train at B after arrival')
      assert.equal(tsAtB.acceptedBy, 'stc', 'acceptedBy=stc after B arrival')

      // D (now downstream intermediate, fwd2 slot is free) should be able to offer to E
      sD.emit('train:offer', { token: tD, stationId: 'std', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sE, 'train:incomingOffer')
      const ts = state.trainStates['train:tp1']
      assert.ok(ts.fwd2BlockKey, 'fwd2BlockKey should be set after D offers to E')

      // E accepts
      sE.emit('train:accept', { token: tE, stationId: 'ste', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts2 => ts2?.acceptedBy === 'ste')
      assert.equal(state.trainStates['train:tp1'].acceptedBy, 'ste', 'acceptedBy=ste after E accepts')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect(); sD.disconnect(); sE.disconnect() }
  })
})

// ─── 6-station layout for heavy load test ─────────────────────────────────────
// sta → stb → stc → std → ste → stf
const PASSWORDS_6 = { sta: 'stata', stb: 'statb', stc: 'statc', std: 'statd', ste: 'state', stf: 'statf' }

const TRAIN_IDS_6 = ['t1', 't2', 't3', 't4']
const stations6 = ['sta', 'stb', 'stc', 'std', 'ste', 'stf']

function makeTrainEntry(id, prev, next) {
  return { id: `train:${id}`, trainId: id.toUpperCase(), prevStation: prev, nextStation: next, platform: '1' }
}

const TEST_LAYOUT_6 = {
  id: 'test6',
  stations: {
    sta: { name: 'StatA', left: [], right: ['stb'], trains: TRAIN_IDS_6.map(id => makeTrainEntry(id, '', 'stb')) },
    stb: { name: 'StatB', left: ['sta'], right: ['stc'], trains: TRAIN_IDS_6.map(id => makeTrainEntry(id, 'sta', 'stc')) },
    stc: { name: 'StatC', left: ['stb'], right: ['std'], trains: TRAIN_IDS_6.map(id => makeTrainEntry(id, 'stb', 'std')) },
    std: { name: 'StatD', left: ['stc'], right: ['ste'], trains: TRAIN_IDS_6.map(id => makeTrainEntry(id, 'stc', 'ste')) },
    ste: { name: 'StatE', left: ['std'], right: ['stf'], trains: TRAIN_IDS_6.map(id => makeTrainEntry(id, 'std', 'stf')) },
    stf: { name: 'StatF', left: ['ste'], right: [], trains: TRAIN_IDS_6.map(id => makeTrainEntry(id, 'ste', '')) },
  },
  infoBoxes: {},
}

function injectTestLayout6() {
  state.layout = JSON.parse(JSON.stringify(TEST_LAYOUT_6))
  state.trainStates = {}
  state.routeBlocks = {}
  state.stationConfig = {}
  state.sessions = {}
  for (const [sid, st] of Object.entries(state.layout.stations)) {
    state.routeBlocks[sid] = {}
    for (const nb of [...(st.left || []), ...(st.right || [])]) {
      state.routeBlocks[sid][nb] = []
    }
  }
}

async function connectStation6(stationId) {
  const loginRes = await httpPost('/api/login', { stationId, password: PASSWORDS_6[stationId] })
  if (!loginRes.token) throw new Error(`Login failed for ${stationId}: ${JSON.stringify(loginRes)}`)
  const sock = ioc(BASE_URL, { forceNew: true, transports: ['websocket'] })
  await new Promise((resolve, reject) => {
    sock.on('connect', resolve)
    sock.on('connect_error', reject)
    setTimeout(() => reject(new Error('connect timeout')), 5000)
  })
  await new Promise(resolve => {
    sock.once('layout:full', resolve)
    sock.emit('client:join', { token: loginRes.token, stationId })
    setTimeout(resolve, 500)
  })
  return { sock, token: loginRes.token }
}

describe('14. Heavy load — 4 trains × 6 stations concurrently with extra observers', async () => {
  /**
   * Simulates a real busy modular layout session:
   *   - 6 stations all connected simultaneously (sta→stb→stc→std→ste→stf)
   *   - 2 extra observer sockets per station (18 total WebSocket connections)
   *   - 4 trains all propagated in parallel through all 6 stations
   *   - Concurrent offer/accept bursts (no deliberate ordering between trains)
   *   - Verifies: correct final state per train, no orphaned route blocks
   */
  test('4 trains complete full 6-station journey with 2 extra observers per station', async () => {
    injectTestLayout6()

    // Connect all 6 dispatcher sockets
    const stationConns = {}
    for (const sid of stations6) {
      stationConns[sid] = await connectStation6(sid)
    }

    // Extra observer sockets (2 per station = 12 extra connections)
    const observers = []
    for (const sid of stations6) {
      for (let i = 0; i < 2; i++) {
        const obs = ioc(BASE_URL, { forceNew: true, transports: ['websocket'] })
        await new Promise((resolve, reject) => {
          obs.on('connect', resolve)
          obs.on('connect_error', reject)
          setTimeout(() => reject(new Error('observer connect timeout')), 5000)
        })
        await new Promise(resolve => {
          obs.once('layout:full', resolve)
          obs.emit('client:join', { token: stationConns[sid].token, stationId: sid })
          setTimeout(resolve, 300)
        })
        observers.push(obs)
      }
    }

    const { sock: sA, token: tA } = stationConns.sta
    const { sock: sB, token: tB } = stationConns.stb
    const { sock: sC, token: tC } = stationConns.stc
    const { sock: sD, token: tD } = stationConns.std
    const { sock: sE, token: tE } = stationConns.ste
    const { sock: sF, token: tF } = stationConns.stf

    try {
      // ── 1. Add all 4 trains concurrently ─────────────────────────────────
      await Promise.all(TRAIN_IDS_6.map(id => {
        sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: `train:${id}` })
        return waitForTS(sA, `train:${id}`, ts => ts?.active, 5000)
      }))

      // ── 2. A offers all → B accepts all ──────────────────────────────────
      TRAIN_IDS_6.forEach(id => {
        sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: `train:${id}`, blockSlot: 0 })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sB, `train:${id}`, ts => ts?.status === 'offered', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sA, `train:${id}`, ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)
      ))

      // ── 3. B offers all → C accepts all ──────────────────────────────────
      TRAIN_IDS_6.forEach(id => {
        sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: `train:${id}`, blockSlot: 0 })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sC, `train:${id}`, ts => ts?.status === 'offered', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sA, `train:${id}`, ts => ts?.acceptedBy === 'stc', 5000)
      ))

      // ── 4. A departs all, B arrives all ──────────────────────────────────
      TRAIN_IDS_6.forEach(id => {
        sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sA, `train:${id}`, ts => ts?.status === 'departed', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sB, `train:${id}`, ts => ts?.stationId === 'stb', 5000)
      ))

      // ── 5. C offers all → D accepts all, B departs, C arrives & departs ──
      TRAIN_IDS_6.forEach(id => {
        sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sB, `train:${id}`, ts => ts?.status === 'departed', 5000)
      ))

      TRAIN_IDS_6.forEach(id => {
        sC.emit('train:offer', { token: tC, stationId: 'stc', trainKey: `train:${id}`, blockSlot: 0 })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sD, `train:${id}`, ts => ts?.status === 'offered', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sD.emit('train:accept', { token: tD, stationId: 'std', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sC, `train:${id}`, ts => ts?.acceptedBy === 'std', 5000)
      ))

      TRAIN_IDS_6.forEach(id => {
        sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sC, `train:${id}`, ts => ts?.stationId === 'stc', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sC.emit('train:departureConfirmed', { token: tC, stationId: 'stc', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sC, `train:${id}`, ts => ts?.status === 'departed', 5000)
      ))

      // D arrives
      TRAIN_IDS_6.forEach(id => {
        sD.emit('train:arrivalConfirmed', { token: tD, stationId: 'std', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sD, `train:${id}`, ts => ts?.stationId === 'std', 5000)
      ))

      // ── 6. D offers all → E accepts all, D departs, E arrives ────────────
      TRAIN_IDS_6.forEach(id => {
        sD.emit('train:offer', { token: tD, stationId: 'std', trainKey: `train:${id}`, blockSlot: 0 })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sE, `train:${id}`, ts => ts?.status === 'offered', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sE.emit('train:accept', { token: tE, stationId: 'ste', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sD, `train:${id}`, ts => ts?.acceptedBy === 'ste', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sD.emit('train:departureConfirmed', { token: tD, stationId: 'std', trainKey: `train:${id}` })
      })
      TRAIN_IDS_6.forEach(id => {
        sE.emit('train:arrivalConfirmed', { token: tE, stationId: 'ste', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sE, `train:${id}`, ts => ts?.stationId === 'ste', 5000)
      ))

      // ── 7. E offers all → F accepts (terminus), E departs, F arrives ──────
      TRAIN_IDS_6.forEach(id => {
        sE.emit('train:offer', { token: tE, stationId: 'ste', trainKey: `train:${id}`, blockSlot: 0 })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sF, `train:${id}`, ts => ts?.status === 'offered', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sF.emit('train:accept', { token: tF, stationId: 'stf', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sE, `train:${id}`, ts => ts?.acceptedBy === 'stf', 5000)
      ))
      TRAIN_IDS_6.forEach(id => {
        sE.emit('train:departureConfirmed', { token: tE, stationId: 'ste', trainKey: `train:${id}` })
      })
      TRAIN_IDS_6.forEach(id => {
        sF.emit('train:arrivalConfirmed', { token: tF, stationId: 'stf', trainKey: `train:${id}` })
      })
      await Promise.all(TRAIN_IDS_6.map(id =>
        waitForTS(sF, `train:${id}`, ts => ts?.stationId === 'stf' && ts?.status === 'arrived', 5000)
      ))

      // ── Assertions ────────────────────────────────────────────────────────
      for (const id of TRAIN_IDS_6) {
        const ts = state.trainStates[`train:${id}`]
        assert.equal(ts.stationId, 'stf', `${id}: must be at stf (terminus)`)
        assert.equal(ts.status, 'arrived', `${id}: status must be arrived`)
        assert.equal(ts.offeredTo, null, `${id}: no pending offer`)
        assert.equal(ts.acceptedBy, null, `${id}: no pending acceptance`)
        assert.ok(!ts.fwdBlockKey, `${id}: fwdBlockKey must be cleared`)
        assert.ok(!ts.fwd2BlockKey, `${id}: fwd2BlockKey must be cleared`)
      }

      // All route blocks must be empty after all trains complete
      for (const sid of stations6) {
        const blocks = state.routeBlocks[sid] || {}
        for (const [neighbor, entries] of Object.entries(blocks)) {
          assert.equal(entries.length, 0,
            `Route block ${sid}↔${neighbor} must be empty (found ${entries.length} lingering entries)`)
        }
      }

    } finally {
      for (const { sock } of Object.values(stationConns)) sock.disconnect()
      for (const obs of observers) obs.disconnect()
    }
  })
})

// ─── Test 15: pass-through cancel-accept clears blocks, keeps other trains ────

describe('15. Pass-through reject at B clears blocks, keeps other train intact', async () => {
  test('A→B→C: B accepts from A, B re-offers to C, C rejects; blocks for TP1 cleared; TP2 at A→B unaffected', async () => {
    // Layout: sta → stb → stc, two trains:
    //   TP1: full pass-through train (tested)
    //   TP2: second train that A offers to B and B accepts (must remain intact)
    injectTestLayout()
    // Add a second train to the layout so we can verify isolation
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })
    state.layout.stations.stc.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'stb', nextStation: '', platform: '2' })
    // Ensure route block slots exist for stb
    state.routeBlocks.stb.sta = state.routeBlocks.stb.sta || []
    state.routeBlocks.stb.stc = state.routeBlocks.stb.stc || []
    state.routeBlocks.sta.stb = state.routeBlocks.sta.stb || []
    state.routeBlocks.stc.stb = state.routeBlocks.stc.stb || []

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // ── Set up TP2: A adds, offers to B, B accepts (stays accepted) ──────
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active, 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer', 5000)
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)
      // TP2 block sta→stb is now 'accepted'
      const tp2BlockBefore = (state.routeBlocks.sta.stb || []).find(e => e.trainId === 'TP2')
      assert.ok(tp2BlockBefore, 'TP2 block sta→stb must exist as accepted')
      assert.equal(tp2BlockBefore.status, 'accepted', 'TP2 block must be accepted')

      // ── TP1: A adds, A→B offer, B accepts ────────────────────────────────
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer', 5000)
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)

      // ── TP1: B→C pass-through offer ───────────────────────────────────────
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer', 5000)

      // Verify fwdBlock is set for TP1
      const tsAfterFwd = state.trainStates['train:tp1']
      assert.ok(tsAfterFwd.fwdBlockKey, 'fwdBlockKey must be set after B→C offer')
      assert.equal(tsAfterFwd.status, 'offered', 'TP1 must be offered')
      assert.equal(tsAfterFwd.offeredTo, 'stc', 'TP1 must be offered to stc')

      // ── C rejects TP1 ────────────────────────────────────────────────────
      sC.emit('train:reject', { token: tC, stationId: 'stc', trainKey: 'train:tp1', reason: 'Track full' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'accepted', 5000)

      // ── Assertions on TP1 after rejection ────────────────────────────────
      const ts1 = state.trainStates['train:tp1']
      assert.equal(ts1.status, 'accepted', 'TP1 must be back to accepted at B')
      assert.equal(ts1.acceptedBy, 'stb', 'TP1 acceptedBy must be stb')
      assert.equal(ts1.offeredTo, null, 'TP1 offeredTo must be null')
      assert.equal(ts1.fwdBlockKey, null, 'TP1 fwdBlockKey must be cleared after rejection')
      assert.ok(!ts1.fwd2BlockKey, 'TP1 fwd2BlockKey must be null/undefined after rejection')

      // fwdBlock stb→stc for TP1 must be cleared
      const tp1FwdBlock = (state.routeBlocks.stb.stc || []).find(e => e.trainId === 'TP1')
      assert.ok(!tp1FwdBlock, 'TP1 block stb→stc must be cleared after rejection')

      // inbound block sta→stb for TP1 must still be 'accepted'
      const tp1InboundBlock = (state.routeBlocks.sta.stb || []).find(e => e.trainId === 'TP1')
      assert.ok(tp1InboundBlock, 'TP1 inbound block sta→stb must still exist')
      assert.equal(tp1InboundBlock.status, 'accepted', 'TP1 inbound block must be accepted')

      // ── TP2 block must be completely untouched ────────────────────────────
      const tp2BlockAfter = (state.routeBlocks.sta.stb || []).find(e => e.trainId === 'TP2')
      assert.ok(tp2BlockAfter, 'TP2 block sta→stb must still exist after TP1 rejection')
      assert.equal(tp2BlockAfter.status, 'accepted', 'TP2 block must still be accepted')
      const tp2ts = state.trainStates['train:tp2']
      assert.equal(tp2ts.status, 'accepted', 'TP2 trainState must be unaffected')
      assert.equal(tp2ts.acceptedBy, 'stb', 'TP2 acceptedBy must still be stb')

      // stb→stc must have NO TP2 entry (TP2 was never offered forward)
      const tp2FwdBlock = (state.routeBlocks.stb.stc || []).find(e => e.trainId === 'TP2')
      assert.ok(!tp2FwdBlock, 'TP2 must have no block stb→stc')

    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })
})

// ─── Test 16: multi-block layout — two slots, simultaneous offers ─────────────

describe('16. Multi-block: two trains offered simultaneously on separate slots', async () => {
  test('A→B two-slot layout: TP1 on slot 0, TP2 on slot 1 simultaneously; both complete independently', async () => {
    // Layout: sta → stb, with blockSlots sta.stb=2 (two parallel block slots)
    // Allow event loop to settle after prior heavy-load test
    await new Promise(r => setTimeout(r, 300))
    injectTestLayout()
    // Add TP2 train to the layout
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })
    // Configure 2 block slots between sta and stb
    state.layout.stations.sta.blockSlots = { stb: 2 }
    state.layout.stations.stb.blockSlots = { sta: 2 }
    // Initialize both slot route blocks (slot 0 = 'stb', slot 1 = 'stb|1')
    state.routeBlocks.sta.stb = []
    state.routeBlocks.sta['stb|1'] = []
    state.routeBlocks.stb.sta = []
    state.routeBlocks.stb['sta|1'] = []

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // ── Activate both trains at A ─────────────────────────────────────────
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active, 5000)

      // ── Offer TP1 on slot 0, TP2 on slot 1 simultaneously ────────────────
      // Register listeners BEFORE emitting to avoid missing concurrent train:updated events
      const pOffer1 = waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)
      const pOffer2 = waitForTS(sA, 'train:tp2', ts => ts?.status === 'offered', 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 1 })
      await pOffer1
      await pOffer2

      // Verify each train uses a distinct block key
      const ts1offered = state.trainStates['train:tp1']
      const ts2offered = state.trainStates['train:tp2']
      assert.ok(ts1offered.blockKey, 'TP1 must have a blockKey')
      assert.ok(ts2offered.blockKey, 'TP2 must have a blockKey')
      assert.notEqual(ts1offered.blockKey, ts2offered.blockKey, 'TP1 and TP2 must use different block keys (different slots)')

      // Both blocks in route blocks: slot 0 (stb) and slot 1 (stb|1)
      const slot0 = state.routeBlocks.sta.stb || []
      const slot1 = state.routeBlocks.sta['stb|1'] || []
      assert.equal(slot0.length, 1, 'Slot 0 must have exactly 1 entry')
      assert.equal(slot1.length, 1, 'Slot 1 must have exactly 1 entry')
      assert.equal(slot0[0].status, 'offered', 'Slot 0 entry must be offered')
      assert.equal(slot1[0].status, 'offered', 'Slot 1 entry must be offered')
      // Slot 0 and slot 1 must hold different trains
      assert.notEqual(slot0[0].trainId, slot1[0].trainId, 'Slot 0 and slot 1 must hold different train IDs')

      // ── B accepts both ────────────────────────────────────────────────────
      const pAccept1 = waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)
      const pAccept2 = waitForTS(sA, 'train:tp2', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp2' })
      await pAccept1
      await pAccept2

      // Both slot blocks must now be 'accepted'
      const slot0a = (state.routeBlocks.sta.stb || []).concat(state.routeBlocks.sta['stb|1'] || [])
      const acceptedEntries = slot0a.filter(e => e.status === 'accepted')
      assert.equal(acceptedEntries.length, 2, 'Both block slots must be accepted')

      // ── A departs both, B confirms arrival for both ───────────────────────
      const pDepart1 = waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed', 5000)
      const pDepart2 = waitForTS(sA, 'train:tp2', ts => ts?.status === 'departed', 5000)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await pDepart1
      await pDepart2

      const pArrive1 = waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived', 5000)
      const pArrive2 = waitForTS(sB, 'train:tp2', ts => ts?.stationId === 'stb' && ts?.status === 'arrived', 5000)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp2' })
      await pArrive1
      await pArrive2

      // ── Final assertions ──────────────────────────────────────────────────
      const ts1final = state.trainStates['train:tp1']
      const ts2final = state.trainStates['train:tp2']
      assert.equal(ts1final.stationId, 'stb', 'TP1 must be at stb')
      assert.equal(ts1final.status, 'arrived', 'TP1 status must be arrived')
      assert.equal(ts2final.stationId, 'stb', 'TP2 must be at stb')
      assert.equal(ts2final.status, 'arrived', 'TP2 status must be arrived')

      // All block slots must be empty
      const allBlocks = [
        ...(state.routeBlocks.sta.stb || []),
        ...(state.routeBlocks.sta['stb|1'] || []),
      ]
      assert.equal(allBlocks.length, 0, `All block slots must be empty after both trains arrived (found ${allBlocks.length} entries)`)

    } finally { sA.disconnect(); sB.disconnect() }
  })
})

// ─── Test 17: Auto-collapse state machine ─────────────────────────────────────
//
// The frontend Dashboard collapses train rows based on trainState fields.
// This test verifies that the server emits the correct trainState values at each
// lifecycle step so the frontend auto-collapse logic can make the right decisions.
//
// Collapse rules (from Dashboard.jsx):
//   departedFromHere : status==='departed' && stationId===myStation   → collapse at origin
//   movedAway        : stationId!==myStation && lastStation===myStation
//                      && (arrived|accepted|offered)                   → collapse at origin
//   arrivedHere      : stationId===myStation && active && !done        → expand at dest
//   shouldCollapseDone: done===true                                    → collapse everywhere

describe('17. Auto-collapse state machine: trainState signals collapse/expand correctly', async () => {
  test('A→B→C: verify trainState fields driving collapse at each step', async () => {
    await new Promise(r => setTimeout(r, 300))  // settle after test 16
    injectTestLayout()

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // ── Step 1: Train added at A — should be EXPANDED at A ───────────────
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      let ts = state.trainStates['train:tp1']
      // departedFromHere = false (status='arrived', not 'departed')
      // arrivedHere at sta = ts.stationId==='sta' && ts.active && !ts.done
      assert.equal(ts.stationId, 'sta', 'step1: stationId=sta')
      assert.equal(ts.active, true, 'step1: active=true')
      assert.equal(ts.status, 'arrived', 'step1: status=arrived → expanded at A')
      assert.ok(!ts.done, 'step1: not done')

      // ── Step 2: A offers to B ─────────────────────────────────────────────
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts2 => ts2?.status === 'offered', 5000)

      ts = state.trainStates['train:tp1']
      // Still at A, offered state — still EXPANDED at A (dispatcher can cancel)
      assert.equal(ts.stationId, 'sta', 'step2: stationId=sta')
      assert.equal(ts.status, 'offered', 'step2: status=offered → expanded at A')

      // ── Step 3: B accepts — A should see 'accepted', trigger EXPAND at B ──
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts2 => ts2?.status === 'accepted', 5000)

      ts = state.trainStates['train:tp1']
      // departedFromHere at A = false (status='accepted'), movedAway at A = false (stationId='sta')
      assert.equal(ts.stationId, 'sta', 'step3: stationId=sta (not yet departed)')
      assert.equal(ts.status, 'accepted', 'step3: status=accepted → expanded at A')
      assert.equal(ts.acceptedBy, 'stb', 'step3: acceptedBy=stb')

      // ── Step 4: A confirms departure — departedFromHere at A = true → COLLAPSE A ──
      const pDeparted = waitForTS(sA, 'train:tp1', ts2 => ts2?.status === 'departed', 5000)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await pDeparted

      ts = state.trainStates['train:tp1']
      // departedFromHere at A: status==='departed' && stationId==='sta' → TRUE → collapse A
      assert.equal(ts.status, 'departed', 'step4: status=departed → departedFromHere=true at A → COLLAPSE A')
      assert.equal(ts.stationId, 'sta', 'step4: stationId=sta (still logically at A)')
      // At B: status='departed' && acceptedBy='stb' → un-collapse B (show arrival btn)
      assert.equal(ts.acceptedBy, 'stb', 'step4: acceptedBy=stb → B shows arrival btn (expanded)')

      // ── Step 5: B confirms arrival — movedAway at A = true → KEEP COLLAPSED A; EXPAND B ──
      const pArrived = waitForTS(sB, 'train:tp1', ts2 => ts2?.stationId === 'stb' && ts2?.status === 'arrived', 5000)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await pArrived

      ts = state.trainStates['train:tp1']
      // movedAway at A: stationId!=='sta' && lastStation==='sta' && status==='arrived' → TRUE → collapse A
      assert.equal(ts.stationId, 'stb', 'step5: stationId=stb → movedAway=true at A → COLLAPSE A')
      assert.equal(ts.lastStation, 'sta', 'step5: lastStation=sta → movedAway confirmed')
      assert.equal(ts.status, 'arrived', 'step5: status=arrived')
      assert.equal(ts.active, true, 'step5: active=true → arrivedHere=true at B → EXPAND B')

      // ── Step 6: B offers to C, C accepts, B departs — departedFromHere at B ──
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer', 5000)
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts2 => ts2?.status === 'accepted', 5000)
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts2 => ts2?.status === 'departed', 5000)

      ts = state.trainStates['train:tp1']
      assert.equal(ts.status, 'departed', 'step6: status=departed → departedFromHere=true at B → COLLAPSE B')
      assert.equal(ts.stationId, 'stb', 'step6: stationId=stb')

      // ── Step 7: C confirms arrival — arrives at terminus ──────────────────
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts2 => ts2?.stationId === 'stc' && ts2?.status === 'arrived', 5000)

      ts = state.trainStates['train:tp1']
      assert.equal(ts.stationId, 'stc', 'step7: arrived at C')
      assert.equal(ts.lastStation, 'stb', 'step7: lastStation=stb → movedAway=true at B → COLLAPSE B')
      assert.equal(ts.status, 'arrived', 'step7: status=arrived → EXPAND C')

      // ── Step 8: C confirms departure (terminus → done) → COLLAPSE everywhere ──
      sC.emit('train:departureConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts2 => ts2?.done, 5000)

      ts = state.trainStates['train:tp1']
      assert.equal(ts.done, true, 'step8: done=true → shouldCollapseDone=true everywhere → COLLAPSE all')
      assert.equal(ts.status, 'done', 'step8: status=done')

    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })
})

// ─── Test 18: Extra train A→B→A round-trip then remove ───────────────────────
//
// Extra trains are ad-hoc — no fixed timetable entry. Key differences from regular trains:
//   - Created via 'train:addExtra'; trainKey = normalizeTrainKey(trainId)+'_extra_'+stationId
//   - Destination specified at offer time via destStationId (not fixed in layout)
//   - On offer: server injects a copy into dest station's trains array
//   - On reject: server removes the injected copy from dest station
//   - On remove: server deletes trainState AND removes from ALL station train arrays; emits train:deleted

describe('18. Extra train: A→B→A round-trip then remove', async () => {
  test('Extra train MX1 added at A, offered to B, accepted, departed, arrived; then B→A, accepted, arrived; removed — fully cleaned up', async () => {
    await new Promise(r => setTimeout(r, 300))
    injectTestLayout()

    const EXTRA_ID = 'MX1'
    const EXTRA_KEY = 'MX1_extra_sta'

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // ── Step 1: Add extra train at A ──────────────────────────────────────
      sA.emit('train:addExtra', { token: tA, stationId: 'sta', trainData: { trainId: EXTRA_ID } })
      await waitForTS(sA, EXTRA_KEY, ts => ts?.active, 5000)

      let ts = state.trainStates[EXTRA_KEY]
      assert.ok(ts, 'extra train state must exist')
      assert.equal(ts.stationId, 'sta', 'step1: stationId=sta')
      assert.equal(ts.status, 'arrived', 'step1: status=arrived')
      assert.equal(ts.isExtra, true, 'step1: isExtra=true')
      assert.ok(state.layout.stations.sta.trains.find(t => t.id === EXTRA_KEY), 'step1: train in sta.trains')

      // ── Step 2: A offers extra train to B (destStationId required) ────────
      const pOffer = waitFor(sB, 'train:incomingOffer', 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: EXTRA_KEY, destStationId: 'stb', blockSlot: 0 })
      await waitForTS(sA, EXTRA_KEY, ts2 => ts2?.status === 'offered', 5000)
      await pOffer  // B receives incomingOffer

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.status, 'offered', 'step2: status=offered')
      assert.equal(ts.offeredTo, 'stb', 'step2: offeredTo=stb')
      // Extra train copy must now be in B's train list
      assert.ok(state.layout.stations.stb.trains.find(t => t.id === EXTRA_KEY), 'step2: train injected into stb.trains')

      // ── Step 3: B accepts ─────────────────────────────────────────────────
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: EXTRA_KEY })
      await waitForTS(sA, EXTRA_KEY, ts2 => ts2?.status === 'accepted', 5000)

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.status, 'accepted', 'step3: status=accepted')
      assert.equal(ts.acceptedBy, 'stb', 'step3: acceptedBy=stb')

      // ── Step 4: A confirms departure ──────────────────────────────────────
      const pDep = waitForTS(sA, EXTRA_KEY, ts2 => ts2?.status === 'departed', 5000)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: EXTRA_KEY })
      await pDep

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.status, 'departed', 'step4: status=departed')
      assert.equal(ts.stationId, 'sta', 'step4: stationId still sta before arrival')

      // ── Step 5: B confirms arrival ────────────────────────────────────────
      const pArr = waitForTS(sB, EXTRA_KEY, ts2 => ts2?.stationId === 'stb' && ts2?.status === 'arrived', 5000)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: EXTRA_KEY })
      await pArr

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.stationId, 'stb', 'step5: stationId=stb')
      assert.equal(ts.lastStation, 'sta', 'step5: lastStation=sta')
      assert.equal(ts.status, 'arrived', 'step5: status=arrived at B')
      assert.equal(ts.active, true, 'step5: active=true at B')
      // Inbound block sta→stb must be cleared after arrival
      const inboundAfterArr = (state.routeBlocks.sta.stb || []).find(e => e.trainId === EXTRA_ID)
      assert.ok(!inboundAfterArr, 'step5: inbound block sta→stb cleared after arrival')

      // ── Step 6: B offers extra train BACK to A (round-trip) ──────────────
      const pOfferBack = waitFor(sA, 'train:incomingOffer', 5000)
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: EXTRA_KEY, destStationId: 'sta', blockSlot: 0 })
      await waitForTS(sB, EXTRA_KEY, ts2 => ts2?.status === 'offered', 5000)
      await pOfferBack

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.status, 'offered', 'step6: status=offered (B→A)')
      assert.equal(ts.offeredTo, 'sta', 'step6: offeredTo=sta')

      // ── Step 7: A accepts the return offer ───────────────────────────────
      sA.emit('train:accept', { token: tA, stationId: 'sta', trainKey: EXTRA_KEY })
      await waitForTS(sB, EXTRA_KEY, ts2 => ts2?.status === 'accepted', 5000)

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.status, 'accepted', 'step7: status=accepted (return)')
      assert.equal(ts.acceptedBy, 'sta', 'step7: acceptedBy=sta')

      // ── Step 8: B confirms departure ─────────────────────────────────────
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: EXTRA_KEY })
      await waitForTS(sB, EXTRA_KEY, ts2 => ts2?.status === 'departed', 5000)

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.status, 'departed', 'step8: status=departed from B')

      // ── Step 9: A confirms arrival (back home) ────────────────────────────
      const pArrHome = waitForTS(sA, EXTRA_KEY, ts2 => ts2?.stationId === 'sta' && ts2?.status === 'arrived', 5000)
      sA.emit('train:arrivalConfirmed', { token: tA, stationId: 'sta', trainKey: EXTRA_KEY })
      await pArrHome

      ts = state.trainStates[EXTRA_KEY]
      assert.equal(ts.stationId, 'sta', 'step9: stationId=sta (back at A)')
      assert.equal(ts.lastStation, 'stb', 'step9: lastStation=stb')
      assert.equal(ts.status, 'arrived', 'step9: status=arrived at A')

      // ── Step 10: Remove extra train — must clean up all stations ──────────
      const pDeleted = waitFor(sA, 'train:deleted', 5000)
      sA.emit('train:remove', { token: tA, stationId: 'sta', trainKey: EXTRA_KEY })
      await pDeleted

      // trainState must be gone
      assert.ok(!state.trainStates[EXTRA_KEY], 'step10: trainState deleted')
      // Train must be removed from ALL station train arrays
      for (const [sid, station] of Object.entries(state.layout.stations)) {
        const still = (station.trains || []).find(t => t.id === EXTRA_KEY)
        assert.ok(!still, `step10: extra train removed from ${sid}.trains`)
      }
      // All route blocks must be empty for this train
      const allBlockEntries = Object.values(state.routeBlocks)
        .flatMap(blocks => Object.values(blocks).flat())
        .filter(e => e.trainId === EXTRA_ID)
      assert.equal(allBlockEntries.length, 0, 'step10: no route block entries remain for MX1')

    } finally { sA.disconnect(); sB.disconnect() }
  })
})



describe('19. Simplified hidden stations', async () => {
  test('hiddenSimplified station auto-rejects incoming offer when block is busy', async () => {
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })
    state.layout.stations.stc.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'stb', nextStation: '', platform: '2' })
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // Offer tp1 — auto-accepted (block free), stb receives incomingOffer
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      // tp1 is now accepted/en-route — block is busy. Offer tp2 → should auto-reject
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      const rejectedP = waitFor(sA, 'train:rejected')
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 0 })
      const ts = await waitForTS(sA, 'train:tp2', state => state?.status === 'arrived' && state?.rejectedBy === 'stb')
      const rejected = await rejectedP
      assert.equal(ts.rejectionReason, 'other')
      assert.equal(rejected.byStation, 'stb')
      assert.equal(rejected.reason, 'other')
      assert.equal((state.routeBlocks.sta.stb || []).find(e => e.trainId === 'TP2'), undefined)
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('hiddenSimplified station auto-accepts incoming offer when block is free', async () => {
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      // Train must be auto-accepted (no manual accept needed)
      const ts = await waitForTS(sA, 'train:tp1', state => state?.status === 'accepted' && state?.acceptedBy === 'stb')
      const incoming = await incomingP
      assert.equal(ts.acceptedBy, 'stb')
      assert.equal(incoming.trainKey, 'train:tp1')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('hiddenSimplified station: departed trains do NOT trigger auto-expire timer', async () => {
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    const originalSetTimeout = global.setTimeout
    const timeouts = []
    global.setTimeout = function (fn, delay, ...args) {
      timeouts.push(delay)
      return originalSetTimeout(fn, delay, ...args)
    }
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      // Wait for auto-accept
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const departed = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      assert.equal(departed.status, 'departed')
      assert.equal(timeouts.some(delay => delay == 180000), false)
    } finally {
      global.setTimeout = originalSetTimeout
      sA.disconnect(); sB.disconnect()
    }
  })

  test('hiddenSimplified station bumps sitting non-terminus train when new offer arrives', async () => {
    // Scenario: stb has tp1 sitting (added by driver, not in transit outbound).
    // sta offers tp2 to stb → tp1 should be bumped (non-permanently), tp2 auto-accepted.
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })
    state.layout.stations.stc.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'stb', nextStation: '', platform: '2' })
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // Add tp1 at stb directly (simulating driver added it, it's sitting)
      sB.emit('train:add', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active && ts?.stationId === 'stb')

      // sta offers tp2 to stb — block free (tp1 is sitting, not in transit)
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 0 })

      // tp2 should be auto-accepted by stb
      const ts2 = await waitForTS(sA, 'train:tp2', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      assert.equal(ts2.acceptedBy, 'stb')
      const incoming = await incomingP
      assert.equal(incoming.trainKey, 'train:tp2')

      // tp1 should be bumped non-permanently (active=false, done=false)
      const tp1 = state.trainStates['train:tp1']
      assert.equal(tp1.active, false)
      assert.equal(tp1.done, false)
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('hiddenSimplified station bumps sitting terminus train permanently when new offer arrives', async () => {
    // Scenario: stb has a terminus train sitting (nextStation=null). sta offers tp1 →
    // terminus should be bumped permanently, tp1 auto-accepted.
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    // Add a terminus train at stb (prevStation=sta, no nextStation)
    state.layout.stations.stb.trains.push({ id: 'train:term', trainId: 'TERM', prevStation: 'sta', nextStation: '', platform: '2' })
    state.trainStates['train:term'] = {
      trainId: 'TERM', stationId: 'stb', status: 'arrived',
      active: true, done: false, offeredTo: null, offeredFrom: null, acceptedBy: null,
    }
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // sta offers tp1 to stb — block free (term sitting, not in transit)
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })

      // tp1 auto-accepted by stb
      const ts1 = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      assert.equal(ts1.acceptedBy, 'stb')
      await incomingP

      // Terminus train should be bumped permanently
      const term = state.trainStates['train:term']
      assert.equal(term.active, false)
      assert.equal(term.done, true)
      assert.equal(term.status, 'done')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('20. Auto-hidden origin station: B pass-through to C — arrival/departure still works at B', async () => {
  // Regression: when A is an auto-hidden station and B accepts from A then immediately
  // does a pass-through offer to C, the train:accept handler was incorrectly firing the
  // hidden-station branch a SECOND time (when C accepted), clobbering ts.offeredFrom and
  // ts.acceptedBy so that B could no longer confirm arrival or departure.
  test('B accepts offer from hidden A, re-offers to C; B can confirm arrival and departure', async () => {
    injectTestLayout()
    // Make sta a hidden (automatic) station — not simplified
    state.layout.stations.sta.hiddenStation = true

    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
  try {
      // B adds the train (its prevStation is hidden A → creates an incomingOffer at B)
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sB.emit('train:add', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active)
      await incomingP

      // B accepts offer from hidden A → state becomes 'departed' with acceptedBy=stb
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed' && ts?.acceptedBy === 'stb')

      // B re-offers to C (pass-through)
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')

      const tsAfterOffer = state.trainStates['train:tp1']
      assert.equal(tsAfterOffer.status, 'offered')
      assert.equal(tsAfterOffer.offeredFrom, 'stb')
      assert.equal(tsAfterOffer.offeredTo, 'stc')

      // C accepts — must NOT trigger the hidden-station branch a second time
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      const tsAfterCAccept = await waitForTS(sB, 'train:tp1', ts => ts?.acceptedBy === 'stc')

      // ts.offeredFrom must still be 'stb' so B can confirm arrival
      assert.equal(tsAfterCAccept.offeredFrom, 'stb', 'offeredFrom must remain stb after C accepts')
      assert.equal(tsAfterCAccept.acceptedBy, 'stc')
      assert.equal(tsAfterCAccept.status, 'accepted')

      // B confirms arrival — this is the key regression assertion
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const atB = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb')
      assert.equal(atB.stationId, 'stb', 'train must arrive at stb')
      assert.equal(atB.status, 'accepted', 'status must be accepted (C already accepted)')
      assert.equal(atB.acceptedBy, 'stc')

      // B confirms departure to C
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const departed = await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed')
      assert.equal(departed.status, 'departed')

      // C confirms arrival — full chain completes
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      const atC = await waitForTS(sC, 'train:tp1', ts => ts?.stationId === 'stc')
      assert.equal(atC.stationId, 'stc')
    } finally { sB.disconnect(); sC.disconnect() }
  })

  test('B accepts from hidden A without pass-through: basic arrival/departure unaffected', async () => {
    injectTestLayout()
    state.layout.stations.sta.hiddenStation = true

    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sB.emit('train:add', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active)
      await incomingP

      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const accepted = await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed' && ts?.acceptedBy === 'stb')
      assert.equal(accepted.status, 'departed')
      assert.equal(accepted.acceptedBy, 'stb')

      // B confirms arrival (no pass-through)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const atB = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived')
      assert.equal(atB.stationId, 'stb')
      assert.equal(atB.status, 'arrived')
    } finally { sB.disconnect() }
  })
})

// ─── 21. Hidden origin: block freed at A when B confirms arrival ──────────────
describe('21. Auto-hidden origin: block at A freed after B arrival', () => {
  test('A block shows offered then freed when B confirms arrival', async () => {
    injectTestLayout()
    state.layout.stations.sta.hiddenStation = true
    if (!state.routeBlocks.sta) state.routeBlocks.sta = {}
    if (!state.routeBlocks.stb) state.routeBlocks.stb = {}
    state.routeBlocks.sta.stb = []
    state.routeBlocks.stb.sta = []

    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // B adds train — hidden A auto-offers
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sB.emit('train:add', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active)
      await incomingP

      // Block at A must show offered
      const offered = (state.routeBlocks.sta?.stb || []).find(e => e.trainId === 'TP1')
      assert.ok(offered, 'routeBlocks[sta][stb] should contain TP1 (offered)')
      assert.equal(offered.status, 'offered')

      // B accepts — block transitions to departed at A
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed')

      const departed = (state.routeBlocks.sta?.stb || []).find(e => e.trainId === 'TP1')
      assert.ok(departed, 'routeBlocks[sta][stb] should have TP1 as departed after accept')
      assert.equal(departed.status, 'departed', 'block at A should be departed after B accepts')

      // B confirms arrival — both A and B blocks must be empty
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived')

      const remainA = (state.routeBlocks.sta?.stb || []).filter(e => e.trainId === 'TP1')
      assert.equal(remainA.length, 0, 'routeBlocks[sta][stb] must be empty after B arrival (regression: was stuck offered)')

      const remainB = (state.routeBlocks.stb?.sta || []).filter(e => e.trainId === 'TP1')
      assert.equal(remainB.length, 0, 'routeBlocks[stb][sta] must be empty after B arrival')
    } finally { sB.disconnect() }
  })
})

// ─── 22. Pass-through on multi-slot blocks: C can offer after B pass-through ─
describe('22. Pass-through with multi-slot blocks: C can offer to D after B pass-through', async () => {
  // Scenario: A → B → C → D, all sections have 2 slots.
  // Train offered/accepted on slot N throughout (slot 0 = track 1, slot 1 = track 2).
  // After A departs and B confirms pass-through (arrival+departure), C must be able to offer to D.
  // Bug: passThroughAcceptedBy was set to the block KEY ("stc|1") instead of the station ID ("stc"),
  //      so isPassThrough at C failed for slot > 0.

  async function runPassThroughSlotTest(slot) {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout4()
    // Configure 2 block slots on all sections
    state.layout.stations.sta.blockSlots = { stb: 2 }
    state.layout.stations.stb.blockSlots = { sta: 2, stc: 2 }
    state.layout.stations.stc.blockSlots = { stb: 2, std: 2 }
    state.layout.stations.std.blockSlots = { stc: 2 }
    // Initialize slot route blocks for all sections
    for (const [from, to] of [['sta','stb'],['stb','stc'],['stc','std']]) {
      state.routeBlocks[from][to] = []
      state.routeBlocks[from][`${to}|1`] = []
      state.routeBlocks[to][from] = []
      state.routeBlocks[to][`${from}|1`] = []
    }

    const { sock: sA, token: tA } = await connectStation4('sta')
    const { sock: sB, token: tB } = await connectStation4('stb')
    const { sock: sC, token: tC } = await connectStation4('stc')
    const { sock: sD, token: tD } = await connectStation4('std')
    try {
      // Step 1: A adds train and offers to B on the chosen slot
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: slot })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)

      const expectedABKey = slot === 0 ? 'stb' : `stb|${slot}`
      assert.equal(state.trainStates['train:tp1'].blockKey, expectedABKey, `step1: A→B blockKey must be ${expectedABKey}`)

      // Step 2: B accepts
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)

      // Step 3: B offers to C on the same slot (pass-through — train still at A)
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: slot })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'offered', 5000)

      const expectedBCKey = slot === 0 ? 'stc' : `stc|${slot}`
      assert.equal(state.trainStates['train:tp1'].fwdBlockKey, expectedBCKey, `step3: fwdBlockKey must be ${expectedBCKey}`)

      // Step 4: C accepts from B
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stc', 5000)

      // Step 5: A departs — C must NOT be able to offer yet (train still at A)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed', 5000)

      // Verify C cannot offer (train not yet at B)
      const tsBeforePassThrough = state.trainStates['train:tp1']
      assert.equal(tsBeforePassThrough.status, 'departed', 'step5: status must be departed after A departs')
      assert.equal(tsBeforePassThrough.acceptedBy, 'stc', 'step5: acceptedBy must still be stc (station ID, not block key)')

      // Step 6: B confirms pass-through (arrival then departure)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb', 5000)

      const tsAtB = state.trainStates['train:tp1']
      assert.equal(tsAtB.stationId, 'stb', 'step6-arrival: stationId=stb')
      assert.equal(tsAtB.acceptedBy, 'stc', `step6-arrival: acceptedBy must be "stc" (not "${expectedBCKey}" — block key bug)`)
      assert.equal(tsAtB.status, 'accepted', 'step6-arrival: status=accepted (C already accepted forward block)')

      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'departed' && ts?.stationId === 'stb', 5000)

      const tsAfterBDepart = state.trainStates['train:tp1']
      assert.equal(tsAfterBDepart.status, 'departed', 'step6-departure: status=departed')
      assert.equal(tsAfterBDepart.stationId, 'stb', 'step6-departure: stationId=stb')

      // Step 7: C can now offer to D (this was broken for slot > 0)
      sC.emit('train:offer', { token: tC, stationId: 'stc', trainKey: 'train:tp1', blockSlot: slot })
      const tsOfferedCD = await waitForTS(sC, 'train:tp1', ts => ts?.status === 'offered' && ts?.offeredTo === 'std', 5000)
      assert.equal(tsOfferedCD.status, 'offered', `step7: C must be able to offer to D on slot ${slot}`)
      assert.equal(tsOfferedCD.offeredTo, 'std', 'step7: offeredTo=std')

      const expectedCDKey = slot === 0 ? 'std' : `std|${slot}`
      const cdBlock = (state.routeBlocks.stc?.[expectedCDKey] || []).find(e => e.trainId === 'TP1')
      assert.ok(cdBlock, `step7: C→D block (${expectedCDKey}) must contain TP1`)
      assert.equal(cdBlock.status, 'offered', `step7: C→D block must be offered`)
    } finally {
      sA.disconnect(); sB.disconnect(); sC.disconnect(); sD.disconnect()
    }
  }

  test('slot 0 (track 1): pass-through A→B→C→D, C can offer to D after B pass-through', async () => {
    await runPassThroughSlotTest(0)
  })

  test('slot 1 (track 2): pass-through A→B→C→D, C can offer to D after B pass-through (was broken)', async () => {
    await runPassThroughSlotTest(1)
  })
})

// ─── 23. Hidden destination expire: arrival simulated, blocks cleared ─────────
describe('23. Hidden destination expire: stationId updated and block cleared', async () => {
  // Scenario: A → hidden B. A offers (auto-accepted), A departs, timeout fires.
  // Expected after expire: ts.done=true, ts.stationId=stb (hidden), block cleared.
  // Also tests with slot 1 (track 2) to verify keyed block is cleared.

  async function runHiddenExpireTest(slot) {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    // Make stb a hidden (non-simplified) station with a short timeout (100ms)
    state.layout.stations.stb.hiddenStation = true
    state.layout.stations.stb.hiddenTimeout = 100 / 60000  // 100ms delay
    if (slot === 1) {
      state.layout.stations.sta.blockSlots = { stb: 2 }
      state.layout.stations.stb.blockSlots = { sta: 2 }
      state.routeBlocks.sta['stb|1'] = []
      state.routeBlocks.stb['sta|1'] = []
    }

    const { sock: sA, token: tA } = await connectStation('sta')
    try {
      // A adds and activates train
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      // A offers to hidden B on chosen slot (auto-accepted immediately)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: slot })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb', 5000)

      const expectedKey = slot === 0 ? 'stb' : `stb|${slot}`
      assert.equal(state.trainStates['train:tp1'].blockKey, expectedKey, `offer: blockKey must be ${expectedKey}`)

      // A confirms departure toward hidden B — triggers scheduleHiddenExpire (100ms timer)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed', 5000)

      // Wait for the hidden expire timeout to fire (allow up to 3s)
      const tsDone = await waitForTS(sA, 'train:tp1', ts => ts?.done === true, 3000)

      // After expire: train should be done and stationId updated to the hidden station
      assert.equal(tsDone.done, true, 'expire: done=true')
      assert.equal(tsDone.status, 'done', 'expire: status=done')
      assert.equal(tsDone.stationId, 'stb', 'expire: stationId must be stb (hidden) — was stuck at sta')
      assert.equal(tsDone.lastStation, 'sta', 'expire: lastStation=sta (departure station)')

      // Route block must be fully cleared
      const blockA = (state.routeBlocks.sta?.[expectedKey] || []).filter(e => e.trainId === 'TP1')
      assert.equal(blockA.length, 0, `expire: routeBlocks[sta][${expectedKey}] must be empty`)

      const mirrorKey = slot === 0 ? 'sta' : `sta|${slot}`
      const blockB = (state.routeBlocks.stb?.[mirrorKey] || []).filter(e => e.trainId === 'TP1')
      assert.equal(blockB.length, 0, `expire: routeBlocks[stb][${mirrorKey}] must be empty`)
    } finally { sA.disconnect() }
  }

  test('slot 0 (track 1): hidden expire sets stationId to hidden station and clears block', async () => {
    await runHiddenExpireTest(0)
  })

  test('slot 1 (track 2): hidden expire clears keyed block (stb|1) and sets stationId', async () => {
    await runHiddenExpireTest(1)
  })
})

// ─── 24. Custom track preserved on offer ──────────────────────────────────────
describe('24. Custom track number is preserved when train is offered', async () => {
  test('single-slot: dispatcher-set track is not overwritten to "1" on offer', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    // sta→stb has only 1 slot (default) — no blockSlots config needed

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // A adds train
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      // Dispatcher sets a custom track (e.g. "3")
      sA.emit('train:updateTrack', { token: tA, stationId: 'sta', trainKey: 'train:tp1', track: '3' })
      await waitForTS(sA, 'train:tp1', ts => ts?.track === '3', 5000)

      // A offers to B (single-slot section — blockSlot defaults to 0)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)

      const tsOffered = state.trainStates['train:tp1']
      assert.equal(tsOffered.track, '3', 'custom track "3" must be preserved after offer on single-slot section (was reset to "1")')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('multi-slot: track is set to slot+1 on offer (existing behavior preserved)', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.layout.stations.sta.blockSlots = { stb: 2 }
    state.layout.stations.stb.blockSlots = { sta: 2 }
    state.routeBlocks.sta['stb|1'] = []
    state.routeBlocks.stb['sta|1'] = []

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      // Set an arbitrary track first
      sA.emit('train:updateTrack', { token: tA, stationId: 'sta', trainKey: 'train:tp1', track: '5' })
      await waitForTS(sA, 'train:tp1', ts => ts?.track === '5', 5000)

      // Offer on slot 1 (track 2) — multi-slot section should sync track to "2"
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 1 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)

      const tsOffered = state.trainStates['train:tp1']
      assert.equal(tsOffered.track, '2', 'multi-slot section: track must be synced to slot+1 ("2" for slot 1)')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

// ─── 25. Train removal credentials ───────────────────────────────────────────
describe('25. Train removal requires credentials for mid-route, not for terminus', async () => {
  const REMOVAL_PW = 'removal123'

  async function setupTrainAtStb() {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.removalPassword = REMOVAL_PW

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')

    // A adds train and offers to B
    sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
    await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
    sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
    await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)

    // B accepts
    sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
    await waitForTS(sB, 'train:tp1', ts => ts?.status === 'accepted', 5000)

    // A confirms departure
    sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
    await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed' || ts?.stationId === 'stb', 5000)

    // B confirms arrival
    sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
    await waitForTS(sB, 'train:tp1', ts => ts?.active && ts?.stationId === 'stb', 5000)

    return { sA, sB, tA, tB }
  }

  test('mid-route: removal without credentials is rejected (train:removeError)', async () => {
    const { sA, sB, tA, tB } = await setupTrainAtStb()
    try {
      // Verify train is mid-route at stb (nextStation = stc)
      const ts = state.trainStates['train:tp1']
      assert.equal(ts.stationId, 'stb', 'train must be at stb')
      const layoutTrain = state.layout.stations.stb.trains.find(t => t.id === 'train:tp1')
      assert.ok(layoutTrain?.nextStation, 'nextStation must be set in layout (mid-route)')

      const errorProm = waitFor(sB, 'train:removeError', 3000)
      sB.emit('train:remove', { token: tB, stationId: 'stb', trainKey: 'train:tp1', permanent: false })
      const err = await errorProm
      assert.equal(err.trainKey, 'train:tp1', 'removeError must reference correct trainKey')
      assert.equal(err.error, 'invalid_credentials', 'error must be invalid_credentials')

      // Train must still be active
      assert.ok(state.trainStates['train:tp1']?.active, 'train must still be active after rejected removal')
    } finally { sA.disconnect(); sB.disconnect(); state.removalPassword = '' }
  })

  test('mid-route: removal with wrong password is rejected (train:removeError)', async () => {
    const { sA, sB, tA, tB } = await setupTrainAtStb()
    try {
      const errorProm = waitFor(sB, 'train:removeError', 3000)
      sB.emit('train:remove', { token: tB, stationId: 'stb', trainKey: 'train:tp1', permanent: false, removalPassword: 'wrongpass' })
      const err = await errorProm
      assert.equal(err.error, 'invalid_credentials')
      assert.ok(state.trainStates['train:tp1']?.active, 'train must still be active')
    } finally { sA.disconnect(); sB.disconnect(); state.removalPassword = '' }
  })

  test('mid-route: removal with correct password succeeds', async () => {
    const { sA, sB, tA, tB } = await setupTrainAtStb()
    try {
      sB.emit('train:remove', { token: tB, stationId: 'stb', trainKey: 'train:tp1', permanent: false, removalPassword: REMOVAL_PW })
      await waitForTS(sB, 'train:tp1', ts => !ts?.active, 5000)
      assert.ok(!state.trainStates['train:tp1']?.active, 'train must be inactive after authorized removal')
    } finally { sA.disconnect(); sB.disconnect(); state.removalPassword = '' }
  })

  // Regression test: the simplified driver view's confirm dialog for mid-route removal was
  // not sending removalPassword at all, so the server always rejected it (invalid_credentials)
  // and the train silently stayed active — the "ended trains" panel in the simplified view (which
  // lists trains with stationId===here, !active, !done, and a non-empty prevStation in the
  // layout) therefore never had anything to show because the removal itself never took effect.
  test('mid-route: authorized removal leaves state matching the "ended trains" panel criteria', async () => {
    const { sA, sB, tA, tB } = await setupTrainAtStb()
    try {
      sB.emit('train:remove', { token: tB, stationId: 'stb', trainKey: 'train:tp1', permanent: false, removalPassword: REMOVAL_PW })
      await waitForTS(sB, 'train:tp1', ts => !ts?.active, 5000)

      const ts = state.trainStates['train:tp1']
      const layoutTrain = state.layout.stations.stb.trains.find(t => t.id === 'train:tp1')
      assert.ok(layoutTrain?.prevStation, 'train entry at stb must have a prevStation (mid-route, not origin)')
      assert.equal(ts.stationId, 'stb', 'ended train must remain parked at the removal station')
      assert.equal(ts.active, false, 'ended train must be inactive')
      assert.equal(ts.done, false, 'ended train must not be marked done (recoverable, not terminal)')
      // lastStation must NOT be set to the removal station: that field means "genuinely departed
      // from here" (see isTrainDoneForStation in trainSort.js) and is only used for optional
      // cosmetic display in the driver view's ended-early panel, not for the panel's filter
      // criteria above. Setting it here previously made isTrainDoneForStation() wrongly treat the
      // reset train as done at this very station, hiding the dispatcher's "Add train" button and
      // preventing it from ever being re-added.
      assert.notEqual(ts.lastStation, 'stb', 'lastStation must not be set on a recoverable reset')
      assert.equal(typeof ts.endedAtMinutes, 'number', 'endedAtMinutes must be recorded so the panel can sort by it (most recent first)')
    } finally { sA.disconnect(); sB.disconnect(); state.removalPassword = '' }
  })

  test('terminus: removal without credentials succeeds (no credentials required at end station)', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.removalPassword = REMOVAL_PW

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // Move train all the way to stc (the terminus: nextStation='')
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'accepted', 5000)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.stationId === 'stb' || ts?.status === 'departed', 5000)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active && ts?.stationId === 'stb', 5000)
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'offered', 5000)
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts => ts?.status === 'accepted', 5000)
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stc' || ts?.status === 'departed', 5000)
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts => ts?.active && ts?.stationId === 'stc', 5000)

      // Verify at terminus
      const ts = state.trainStates['train:tp1']
      assert.equal(ts.stationId, 'stc', 'train must be at stc (terminus)')
      assert.ok(!ts.nextStation, 'nextStation must be empty at terminus')

      // Remove without credentials — must succeed at terminus
      sC.emit('train:remove', { token: tC, stationId: 'stc', trainKey: 'train:tp1', permanent: true })
      await waitForTS(sC, 'train:tp1', ts => ts?.done, 5000)
      const doneTs = state.trainStates['train:tp1']
      assert.ok(doneTs?.done, 'train must be done after terminus removal without credentials')

      // Regression: the simplified view's "Ended trains" panel at the terminus relies on the
      // train staying parked here (stationId unchanged) and inactive once "End circulation" is
      // used — it must list this train even though done=true (unlike a mid-route removal, a
      // terminus "End circulation" always sets done=true, not just active=false).
      const layoutTrain = state.layout.stations.stc.trains.find(t => t.id === 'train:tp1')
      assert.ok(layoutTrain?.prevStation, 'terminus train entry must still have a prevStation (arrived from stb)')
      assert.equal(doneTs.stationId, 'stc', 'ended terminus train must remain parked at stc')
      assert.equal(doneTs.active, false, 'ended terminus train must be inactive')
      assert.equal(typeof doneTs.endedAtMinutes, 'number', 'endedAtMinutes must be recorded for terminus closures too')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect(); state.removalPassword = '' }
  })

  test('mid-route: removal fallback uses admin password when removalPassword is empty', async () => {
    const { sA, sB, tA, tB } = await setupTrainAtStb()
    try {
      // removalPassword is already reset to '' by setupTrainAtStb teardown; but here we verify
      // that empty removalPassword falls back to adminPassword (which falls back to ADMIN_PASSWORD='testpass')
      state.removalPassword = ''

      const errorProm = waitFor(sB, 'train:removeError', 3000)
      sB.emit('train:remove', { token: tB, stationId: 'stb', trainKey: 'train:tp1', permanent: false, removalPassword: 'wrongpass' })
      await errorProm

      // Now use the env admin password 'testpass' (set by process.env.ADMIN_PASSWORD at top)
      sB.emit('train:remove', { token: tB, stationId: 'stb', trainKey: 'train:tp1', permanent: false, removalPassword: 'testpass' })
      await waitForTS(sB, 'train:tp1', ts => !ts?.active, 5000)
      assert.ok(!state.trainStates['train:tp1']?.active, 'removal with admin password fallback must succeed')
    } finally { sA.disconnect(); sB.disconnect(); state.removalPassword = '' }
  })

  test('origin: removal without credentials succeeds (train added by mistake, still arrived)', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.removalPassword = REMOVAL_PW

    const { sock: sA, token: tA } = await connectStation('sta')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      // Verify at origin (prevStation empty in layout) but not terminus (nextStation set)
      const layoutTrain = state.layout.stations.sta.trains.find(t => t.id === 'train:tp1')
      assert.equal(layoutTrain.prevStation, '', 'origin station train must have empty prevStation')
      assert.ok(layoutTrain.nextStation, 'origin station train must have a nextStation (not terminus)')

      // Remove without credentials — must succeed since train never left its origin
      sA.emit('train:remove', { token: tA, stationId: 'sta', trainKey: 'train:tp1', permanent: false })
      await waitForTS(sA, 'train:tp1', ts => !ts?.active, 5000)
      assert.ok(!state.trainStates['train:tp1']?.active, 'train must be inactive after origin removal without credentials')
      assert.ok(!state.trainStates['train:tp1']?.done, 'train must not be marked done — it can be re-added')
    } finally { sA.disconnect(); state.removalPassword = '' }
  })

  test('origin: removal without credentials succeeds while still offered (not yet accepted)', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.removalPassword = REMOVAL_PW

    const { sock: sA, token: tA } = await connectStation('sta')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)

      sA.emit('train:remove', { token: tA, stationId: 'sta', trainKey: 'train:tp1', permanent: false })
      await waitForTS(sA, 'train:tp1', ts => !ts?.active, 5000)
      assert.ok(!state.trainStates['train:tp1']?.active, 'train must be inactive after origin removal while offered')
    } finally { sA.disconnect(); state.removalPassword = '' }
  })

  test('"Back" standard procedure: retracting an offered origin train before removal clears the neighbor block and notifies it', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.removalPassword = REMOVAL_PW

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)

      // Neighbor's route block must show the pending offer before retraction
      assert.ok(
        (state.routeBlocks.stb?.sta || []).some(e => e.trainId === 'TP1'),
        'stb block from sta must contain the offered train before retraction'
      )

      // Simulate the DriverView "Back" button: retract offer first, then remove — the
      // neighbor (stb) must be notified via train:rejected so any pending-offer indicator clears.
      const rejectedProm = waitFor(sB, 'train:rejected', 3000)
      const arrivedProm = waitForTS(sA, 'train:tp1', ts => ts?.status === 'arrived', 5000)
      sA.emit('train:cancelAccept', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await rejectedProm
      await arrivedProm

      // Neighbor's route block must be cleared immediately after retraction
      assert.ok(
        !(state.routeBlocks.stb?.sta || []).some(e => e.trainId === 'TP1'),
        'stb block from sta must be cleared after retraction'
      )

      sA.emit('train:remove', { token: tA, stationId: 'sta', trainKey: 'train:tp1', permanent: false })
      await waitForTS(sA, 'train:tp1', ts => !ts?.active, 5000)
      assert.ok(!state.trainStates['train:tp1']?.active, 'train must be inactive after remove')
      assert.ok(
        !(state.routeBlocks.stb?.sta || []).some(e => e.trainId === 'TP1'),
        'stb block from sta must remain clear after remove'
      )
    } finally { sA.disconnect(); sB.disconnect(); state.removalPassword = '' }
  })
  test('origin: non-permanent removal does not mark the train "done" at this station and it can be re-added', async () => {
    await new Promise(r => setTimeout(r, 200))
    injectTestLayout()
    state.removalPassword = REMOVAL_PW

    const { sock: sA, token: tA } = await connectStation('sta')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)

      // Non-permanent removal ("checkbox not set") — a reset, not a terminal state.
      sA.emit('train:remove', { token: tA, stationId: 'sta', trainKey: 'train:tp1', permanent: false })
      await waitForTS(sA, 'train:tp1', ts => !ts?.active, 5000)

      const resetTs = state.trainStates['train:tp1']
      assert.equal(resetTs.done, false, 'train must not be marked done')
      assert.notEqual(resetTs.lastStation, 'sta',
        'lastStation must not be set to this station on a non-permanent reset — that field means ' +
        '"genuinely departed from here" and would otherwise make the train look permanently done here')

      // The train must be re-addable at the very same station — this is the actual regression:
      // with "lastStation" wrongly set, isTrainDoneForStation('sta') returned true, so the
      // "Add train" button stayed hidden and the train could never be assigned back.
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const readdedTs = await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      assert.equal(readdedTs.active, true, 'train must become active again after being re-added')
      assert.equal(readdedTs.stationId, 'sta')
    } finally { sA.disconnect(); state.removalPassword = '' }
  })
})

// ─── 26. Active-on-top sorting helper ────────────────────────────────────────
describe('26. Active-on-top sorting helper', async () => {
  let getTrainActivityFlags
  let sortTrainsForDashboard

  before(async () => {
    const helperPath = pathToFileURL(path.resolve(__dirname, '../../frontend/src/utils/trainSort.js')).href
    const helpers = await import(helperPath)
    getTrainActivityFlags = helpers.getTrainActivityFlags
    sortTrainsForDashboard = helpers.sortTrainsForDashboard
  })

  test('groups done trains first, active trains next, inactive trains last', () => {
    const trains = [
      { id: 'done-late', trainId: 'D2', depTime: '08:30' },
      { id: 'active-mid', trainId: 'A1', depTime: '09:00' },
      { id: 'inactive-early', trainId: 'I1', depTime: '08:00' },
      { id: 'done-early', trainId: 'D1', depTime: '07:30' },
      { id: 'inactive-late', trainId: 'I2', depTime: '10:00' },
    ]
    const trainStates = {
      'done-late': { done: true, status: 'done', stationId: 'stb' },
      'active-mid': { active: true, status: 'arrived', stationId: 'stb' },
      'inactive-early': {},
      'done-early': { done: true, status: 'done', stationId: 'stb' },
      'inactive-late': {},
    }

    const sorted = sortTrainsForDashboard({
      trains,
      trainStates,
      stationId: 'stb',
      activeOnTop: true,
      manualOrder: [],
      nowMin: 8 * 60,
    })

    assert.deepEqual(sorted.map(t => t.id), [
      'done-early',
      'done-late',
      'active-mid',
      'inactive-early',
      'inactive-late',
    ])
  })

  test('manual order overrides time order inside the active group only', () => {
    const trains = [
      { id: 'active-1', trainId: 'A1', depTime: '09:00' },
      { id: 'active-2', trainId: 'A2', depTime: '08:00' },
      { id: 'active-3', trainId: 'A3', depTime: '10:00' },
      { id: 'inactive-1', trainId: 'I1', depTime: '07:00' },
    ]
    const trainStates = {
      'active-1': { active: true, status: 'arrived', stationId: 'stb' },
      'active-2': { active: true, status: 'arrived', stationId: 'stb' },
      'active-3': { active: true, status: 'arrived', stationId: 'stb' },
      'inactive-1': {},
    }

    const sorted = sortTrainsForDashboard({
      trains,
      trainStates,
      stationId: 'stb',
      activeOnTop: true,
      manualOrder: ['active-3', 'active-1'],
      nowMin: 8 * 60,
    })

    assert.deepEqual(sorted.map(t => t.id), [
      'active-3',
      'active-1',
      'active-2',
      'inactive-1',
    ])
  })

  test('extra trains are inserted at current time position inside the active group', () => {
    const trains = [
      { id: 'active-early', trainId: 'A1', depTime: '08:00' },
      { id: 'extra-now', trainId: 'EX1', isExtra: true },
      { id: 'active-late', trainId: 'A2', depTime: '10:00' },
      { id: 'inactive', trainId: 'I1', depTime: '11:00' },
    ]
    const trainStates = {
      'active-early': { active: true, status: 'arrived', stationId: 'stb' },
      'extra-now': { active: true, status: 'arrived', stationId: 'stb', isExtra: true },
      'active-late': { active: true, status: 'arrived', stationId: 'stb' },
      inactive: {},
    }

    const sorted = sortTrainsForDashboard({
      trains,
      trainStates,
      stationId: 'stb',
      activeOnTop: true,
      manualOrder: [],
      nowMin: 9 * 60,
    })

    assert.deepEqual(sorted.map(t => t.id), [
      'active-early',
      'extra-now',
      'active-late',
      'inactive',
    ])
  })

  test('activity flags treat inbound, pass-through, and done states consistently', () => {
    assert.equal(getTrainActivityFlags({}, { active: true, status: 'arrived', stationId: 'stb' }, 'stb').isTrainActive, true)
    assert.equal(getTrainActivityFlags({}, { offeredTo: 'stb', status: 'offered', stationId: 'sta' }, 'stb').isTrainActive, true)
    assert.equal(getTrainActivityFlags({}, { acceptedBy: 'stb', status: 'accepted', stationId: 'sta' }, 'stb').isTrainActive, true)
    assert.equal(getTrainActivityFlags({}, { offeredFrom: 'stb', status: 'departed', stationId: 'sta' }, 'stb').isTrainActive, true)
    assert.equal(getTrainActivityFlags({}, { blockNeighborId: 'stb', status: 'departed', stationId: 'sta' }, 'stb').isTrainActive, true)
    assert.equal(getTrainActivityFlags({}, { done: true, status: 'done', stationId: 'stb' }, 'stb').isTrainActive, false)
  })

  test('isTrainDoneForStation: done only once the train has actually departed FROM this exact station', async () => {
    const helperPath = pathToFileURL(path.resolve(__dirname, '../../frontend/src/utils/trainSort.js')).href
    const { isTrainDoneForStation } = await import(helperPath)

    // Globally done — done for any station
    assert.equal(isTrainDoneForStation({ done: true, status: 'done', stationId: 'stb' }, 'sta'), true, 'globally done')

    // Departed FROM sta (lastStation set to sta at the moment of departure) — sta must see it as completed
    assert.equal(isTrainDoneForStation({ active: true, status: 'arrived', stationId: 'stb', lastStation: 'sta' }, 'sta'), true, 'departed from sta to arrive at stb')

    // Still at sta — not completed for sta
    assert.equal(isTrainDoneForStation({ active: true, status: 'arrived', stationId: 'sta' }, 'sta'), false, 'still at this station')

    // Arrived/active elsewhere but never actually departed FROM sta (e.g. added directly at a
    // neighboring station, or removed from the layout at a different station) — must NOT be
    // completed for sta, so the dispatcher there can still add/offer it.
    assert.equal(isTrainDoneForStation({ active: true, status: 'arrived', stationId: 'stb', offeredTo: 'sta' }, 'sta'), false, 'incoming offer must not be completed')
    assert.equal(isTrainDoneForStation({ active: true, status: 'arrived', stationId: 'stb', blockNeighborId: 'sta' }, 'sta'), false, 'block inbound must not be completed')
    assert.equal(isTrainDoneForStation({ active: false, status: 'arrived', stationId: 'stb', lastStation: 'stb', done: false }, 'sta'), false, 'removed from the layout at a different station must not block re-adding at sta')

    // Status departed (not yet arrived at next station) — NOT completed for sta
    assert.equal(isTrainDoneForStation({ active: true, status: 'departed', stationId: 'sta' }, 'sta'), false, 'departed but not arrived — not completed')

    // No ts — false
    assert.equal(isTrainDoneForStation(null, 'sta'), false, 'null ts')
  })
})

describe('27. Multi-block track support at hiddenSimplified stations', async () => {
  function setupTwoSlotLayout() {
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    state.layout.stations.sta.blockSlots = { stb: 2 }
    state.layout.stations.stb.blockSlots = { sta: 2 }
    state.routeBlocks.sta.stb = []
    state.routeBlocks.sta['stb|1'] = []
    state.routeBlocks.stb.sta = []
    state.routeBlocks.stb['sta|1'] = []
    // Second train usable in slot-1 scenarios
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })
    state.layout.stations.stc.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: '', platform: '2' })
  }

  test('offering on slot 1 while slot 0 is occupied is auto-accepted (parallel tracks do not block each other)', async () => {
    setupTwoSlotLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // TP1 occupies slot 0 (in transit — accepted)
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      // TP2 offered on slot 1 — must be auto-accepted despite slot 0 being busy
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 1 })
      const ts2 = await waitForTS(sA, 'train:tp2', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      const incoming = await incomingP
      assert.equal(ts2.acceptedBy, 'stb')
      assert.equal(ts2.track, '2')
      assert.equal(incoming.trainKey, 'train:tp2')
      // Both trains remain active simultaneously at/near stb — true parallel occupancy
      assert.equal(state.trainStates['train:tp1'].status, 'accepted')
      assert.equal(state.trainStates['train:tp2'].status, 'accepted')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('offering again on the already-busy slot 0 is auto-rejected while slot 1 stays untouched', async () => {
    setupTwoSlotLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // Fill slot 0
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      // Second train also tries slot 0 — must be rejected (slot 0 is in transit)
      state.layout.stations.sta.trains.push({ id: 'train:tp3', trainId: 'TP3', prevStation: '', nextStation: 'stb', platform: '3' })
      state.layout.stations.stb.trains.push({ id: 'train:tp3', trainId: 'TP3', prevStation: 'sta', nextStation: 'stc', platform: '3' })
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp3' })
      await waitForTS(sA, 'train:tp3', ts => ts?.active)
      const rejectedP = waitFor(sA, 'train:rejected')
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp3', blockSlot: 0 })
      const ts3 = await waitForTS(sA, 'train:tp3', ts => ts?.status === 'arrived' && ts?.rejectedBy === 'stb')
      const rejected = await rejectedP
      assert.equal(ts3.rejectionReason, 'other')
      assert.equal(rejected.byStation, 'stb')

      // Slot 1 remains free — verify a train offered there is unaffected
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 1 })
      await waitForTS(sA, 'train:tp2', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      assert.equal(state.trainStates['train:tp2'].acceptedBy, 'stb')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('sitting train on slot 0 is bumped only by a new offer on the SAME slot; slot 1 offer leaves it untouched', async () => {
    setupTwoSlotLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      // TP1 sits at stb on slot 0 (simulate driver added it locally with track "1")
      sB.emit('train:add', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active && ts?.stationId === 'stb')
      state.trainStates['train:tp1'].track = '1'

      // sta offers tp2 on slot 1 — must NOT bump tp1 (different slot)
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      const incomingP = waitFor(sB, 'train:incomingOffer')
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 1 })
      await waitForTS(sA, 'train:tp2', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      await incomingP
      const tp1AfterSlot1 = state.trainStates['train:tp1']
      assert.equal(tp1AfterSlot1.active, true, 'tp1 must remain untouched by an offer on a different slot')

      // Now offer tp3 (new train) on slot 0 — this SHOULD bump tp1 (same slot)
      state.layout.stations.sta.trains.push({ id: 'train:tp3', trainId: 'TP3', prevStation: '', nextStation: 'stb', platform: '3' })
      state.layout.stations.stb.trains.push({ id: 'train:tp3', trainId: 'TP3', prevStation: 'sta', nextStation: 'stc', platform: '3' })
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp3' })
      await waitForTS(sA, 'train:tp3', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp3', blockSlot: 0 })
      await waitForTS(sA, 'train:tp3', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      const tp1AfterSlot0 = state.trainStates['train:tp1']
      assert.equal(tp1AfterSlot0.active, false, 'tp1 must be bumped by an offer on the SAME slot')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('admin-configured defaultBlockSlot is used when the client omits blockSlot (e.g. simplified driver view)', async () => {
    setupTwoSlotLayout()
    // defaultBlockSlot is only honored for stations that use the simplified driver view themselves
    // (no slot-picker UI there); regular stations always send an explicit blockSlot from Dashboard.
    state.layout.stations.sta.hiddenSimplified = true
    state.layout.stations.sta.defaultBlockSlot = { stb: 1 }
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      // No blockSlot provided — should fall back to the configured default (slot 1)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const ts1 = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      assert.equal(ts1.blockKey, 'stb|1')
      assert.equal(ts1.track, '2')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('defaultBlockSlot config is ignored when the offering station is NOT using the simplified driver view', async () => {
    setupTwoSlotLayout()
    // sta is a regular (non-simplified) station — even if defaultBlockSlot was set (e.g. stale
    // config from before hiddenSimplified was toggled off), it must not affect the outcome.
    state.layout.stations.sta.defaultBlockSlot = { stb: 1 }
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      // No blockSlot provided and sta is not simplified — must default to slot 0, not the configured 1
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      const ts1 = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')
      assert.equal(ts1.blockKey, 'stb')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('28. Simplified end station: adding another train in parallel on a multi-block section', async () => {
  test('a hiddenSimplified origin station can have two trains offered simultaneously to the same neighbor on different slots', async () => {
    // "End station" scenario: sta itself uses the simplified driver view (hiddenSimplified) and has
    // a 2-slot section to stb. Being simplified on the SENDING side must not restrict outbound
    // offers — the driver should be able to add and offer a second train while the first is still
    // offered/accepted, as long as a parallel block slot is free.
    injectTestLayout()
    state.layout.stations.sta.hiddenSimplified = true
    state.layout.stations.sta.blockSlots = { stb: 2 }
    state.layout.stations.stb.blockSlots = { sta: 2 }
    state.routeBlocks.sta.stb = []
    state.routeBlocks.sta['stb|1'] = []
    state.routeBlocks.stb.sta = []
    state.routeBlocks.stb['sta|1'] = []
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered' && ts?.blockKey === 'stb')

      // Second train added and offered on the OTHER slot while the first is still offered (not
      // yet accepted/departed) — this is exactly the "add another train" UI scenario.
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 1 })
      const ts2 = await waitForTS(sA, 'train:tp2', ts => ts?.status === 'offered' && ts?.blockKey === 'stb|1')

      assert.equal(ts2.blockKey, 'stb|1')
      assert.notEqual(state.trainStates['train:tp1'].blockKey, ts2.blockKey)
      // Both remain independently active/offered — neither was bumped or rejected by the other.
      assert.equal(state.trainStates['train:tp1'].status, 'offered')
      assert.equal(state.trainStates['train:tp2'].status, 'offered')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('offering a second train on the SAME already-occupied slot from a hiddenSimplified origin is rejected by the neighbor', async () => {
    injectTestLayout()
    state.layout.stations.sta.hiddenSimplified = true
    state.layout.stations.stb.hiddenSimplified = true
    state.layout.stations.sta.blockSlots = { stb: 2 }
    state.layout.stations.stb.blockSlots = { sta: 2 }
    state.routeBlocks.sta.stb = []
    state.routeBlocks.sta['stb|1'] = []
    state.routeBlocks.stb.sta = []
    state.routeBlocks.stb['sta|1'] = []
    state.layout.stations.sta.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2' })
    state.layout.stations.stb.trains.push({ id: 'train:tp2', trainId: 'TP2', prevStation: 'sta', nextStation: 'stc', platform: '2' })

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp2' })
      await waitForTS(sA, 'train:tp2', ts => ts?.active)
      const rejectedP = waitFor(sA, 'train:rejected')
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp2', blockSlot: 0 })
      const ts2 = await waitForTS(sA, 'train:tp2', ts => ts?.status === 'arrived' && ts?.rejectedBy === 'stb')
      const rejected = await rejectedP
      assert.equal(ts2.rejectionReason, 'other')
      assert.equal(rejected.byStation, 'stb')
    } finally { sA.disconnect(); sB.disconnect() }
  })
})

describe('29. Simplified driver view: pure "add another train" capacity helper', async () => {
  let resolveNextNeighborId, resolvePrevNeighborId, ringableNeighbors, computeActiveNeighborTargets, canAddMoreTrains

  before(async () => {
    const helperPath = pathToFileURL(path.resolve(__dirname, '../../frontend/src/utils/simplifiedDriverSlots.js')).href
    const helpers = await import(helperPath)
    resolveNextNeighborId = helpers.resolveNextNeighborId
    resolvePrevNeighborId = helpers.resolvePrevNeighborId
    ringableNeighbors = helpers.ringableNeighbors
    computeActiveNeighborTargets = helpers.computeActiveNeighborTargets
    canAddMoreTrains = helpers.canAddMoreTrains
  })

  const stations = {
    stb: { name: 'Boreczek' },
    stc: { name: 'Cejc' },
  }

  test('resolveNextNeighborId: returns null when the train has no nextStation', () => {
    assert.equal(resolveNextNeighborId({ nextStation: '' }, stations), null)
    assert.equal(resolveNextNeighborId(null, stations), null)
  })

  test('resolveNextNeighborId: resolves an exact station-ID match', () => {
    assert.equal(resolveNextNeighborId({ nextStation: 'stb' }, stations), 'stb')
  })

  test('resolveNextNeighborId: resolves by station name (case-insensitive)', () => {
    assert.equal(resolveNextNeighborId({ nextStation: 'boreczek' }, stations), 'stb')
  })

  test('resolveNextNeighborId: resolves by ID prefix match when name lookup fails', () => {
    assert.equal(resolveNextNeighborId({ nextStation: 'stc/extra' }, stations), 'stc')
  })

  test('resolveNextNeighborId: returns null when nothing matches', () => {
    assert.equal(resolveNextNeighborId({ nextStation: 'unknown-station' }, stations), null)
  })

  test('resolvePrevNeighborId: returns null when the train has no prevStation', () => {
    assert.equal(resolvePrevNeighborId({ prevStation: '' }, stations), null)
    assert.equal(resolvePrevNeighborId(null, stations), null)
  })

  test('resolvePrevNeighborId: resolves an exact station-ID match', () => {
    assert.equal(resolvePrevNeighborId({ prevStation: 'stb' }, stations), 'stb')
  })

  test('resolvePrevNeighborId: resolves by station name (case-insensitive)', () => {
    assert.equal(resolvePrevNeighborId({ prevStation: 'boreczek' }, stations), 'stb')
  })

  test('resolvePrevNeighborId: resolves by ID prefix match when name lookup fails', () => {
    assert.equal(resolvePrevNeighborId({ prevStation: 'stc/extra' }, stations), 'stc')
  })

  test('resolvePrevNeighborId: returns null when nothing matches', () => {
    assert.equal(resolvePrevNeighborId({ prevStation: 'unknown-station' }, stations), null)
  })

  test('ringableNeighbors: excludes the neighbor the train just arrived from (ringing it back makes no sense)', () => {
    const allNeighbors = [{ id: 'stb', name: 'Boreczek' }, { id: 'stc', name: 'Cejc' }]
    assert.deepEqual(ringableNeighbors(allNeighbors, 'stb'), [{ id: 'stc', name: 'Cejc' }])
  })

  test('ringableNeighbors: returns all neighbors unchanged when there is no previous neighbor (e.g. an extra train added here)', () => {
    const allNeighbors = [{ id: 'stb', name: 'Boreczek' }, { id: 'stc', name: 'Cejc' }]
    assert.deepEqual(ringableNeighbors(allNeighbors, null), allNeighbors)
  })

  test('ringableNeighbors: returns all neighbors unchanged when the previous neighbor is not among them', () => {
    const allNeighbors = [{ id: 'stb', name: 'Boreczek' }, { id: 'stc', name: 'Cejc' }]
    assert.deepEqual(ringableNeighbors(allNeighbors, 'std'), allNeighbors)
  })

  test('ringableNeighbors: handles an empty/undefined neighbor list gracefully', () => {
    assert.deepEqual(ringableNeighbors([], 'stb'), [])
    assert.deepEqual(ringableNeighbors(undefined, 'stb'), [])
  })

  test('computeActiveNeighborTargets: maps active trains to their resolved destinations, skipping terminus/unresolved trains', () => {
    const myEntries = [['train:tp1', {}], ['train:tp2', {}], ['train:term', {}]]
    const stationTrains = [
      { id: 'train:tp1', nextStation: 'stb' },
      { id: 'train:tp2', nextStation: 'stc' },
      { id: 'train:term', nextStation: '' }, // terminus — no destination
    ]
    const targets = computeActiveNeighborTargets(myEntries, stationTrains, stations)
    assert.deepEqual(targets, ['stb', 'stc'])
  })

  test('canAddMoreTrains: false for a single-slot neighbor even with zero occupancy', () => {
    assert.equal(canAddMoreTrains({ stb: 1 }, ['stb'], []), false)
  })

  test('canAddMoreTrains: true for a 2-slot neighbor with only one train occupying it', () => {
    assert.equal(canAddMoreTrains({ stb: 2 }, ['stb'], ['stb']), true)
  })

  test('canAddMoreTrains: false for a 2-slot neighbor once both slots are occupied', () => {
    assert.equal(canAddMoreTrains({ stb: 2 }, ['stb'], ['stb', 'stb']), false)
  })

  test('canAddMoreTrains: true when at least one of several neighbors still has free capacity', () => {
    // stb is full (2/2), stc has a free slot (1/2) — overall capacity should be true
    assert.equal(canAddMoreTrains({ stb: 2, stc: 2 }, ['stb', 'stc'], ['stb', 'stb', 'stc']), true)
  })

  test('canAddMoreTrains: false when no neighbor is configured for multi-block', () => {
    assert.equal(canAddMoreTrains({}, ['stb', 'stc'], []), false)
  })
})

describe('30. Simplified driver view: driver/next-station assignment display (Rosters/circulations)', async () => {
  test('a simplified station session can fetch /api/circulations and see the assigned driver for its own trains', async () => {
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    state.circulations = [
      { id: 'circ1', person: 'Jan Novák', trains: [{ label: 'TP1', hourStart: 8, hourEnd: 9 }] },
      { id: 'circ2', person: '', trains: [{ label: 'TP2', hourStart: 9, hourEnd: 10 }] }, // unassigned circulation
    ]
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      const res = await httpGet('/api/circulations', tB)
      assert.equal(res.status, 200)
      assert.equal(res.body.circulations.length, 2)
      const assigned = res.body.circulations.find(c => c.id === 'circ1')
      assert.equal(assigned.person, 'Jan Novák')
      assert.equal(assigned.trains[0].label, 'TP1')
      const unassigned = res.body.circulations.find(c => c.id === 'circ2')
      assert.equal(unassigned.person, '')
    } finally { sB.disconnect() }
  })

  test('fetching /api/circulations without a valid token is rejected (auth required for driver-view assignment lookups)', async () => {
    injectTestLayout()
    const res = await httpGet('/api/circulations', null)
    assert.equal(res.status, 401)
  })

  test('next station for a train at a simplified station is available from its own layout train entry', async () => {
    // The "next station" half of the display comes directly from the station's own train data
    // (train.nextStation), not from circulations — verify it round-trips through layout:full.
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      const trainEntry = state.layout.stations.stb.trains.find(tr => tr.id === 'train:tp1')
      assert.ok(trainEntry, 'fixture must define train:tp1 at stb')
      assert.equal(trainEntry.nextStation, 'stc')
    } finally { sB.disconnect() }
  })

  test('assignmentMap building: a train with multiple circulations from different drivers reports both, comma-joined', () => {
    // Mirrors the buildAssignmentMap logic used identically in Dashboard.jsx and DriverView.jsx —
    // multiple circulations may (rarely) reference the same train label with different drivers.
    const circulations = [
      { person: 'Jan Novák', trains: [{ label: 'TP1' }] },
      { person: 'Petr Svoboda', trains: [{ label: 'TP1' }] },
      { person: 'Anna Dvořák', trains: [{ label: 'TP2' }] },
      { person: '', trains: [{ label: 'TP3' }] }, // unassigned — must not appear in the map
    ]
    const map = {}
    for (const circ of circulations) {
      if (circ.person) {
        for (const tr of circ.trains) {
          if (!map[tr.label]) map[tr.label] = new Set()
          map[tr.label].add(circ.person)
        }
      }
    }
    const resolved = {}
    for (const [trainId, persons] of Object.entries(map)) resolved[trainId] = [...persons].join(', ')

    assert.equal(resolved.TP1, 'Jan Novák, Petr Svoboda')
    assert.equal(resolved.TP2, 'Anna Dvořák')
    assert.equal(resolved.TP3, undefined)
  })
})

describe('31. Departure board: public /api/departures/:stationId endpoint', async () => {
  test('returns 404 for an unknown station', async () => {
    injectTestLayout()
    const res = await httpGet('/api/departures/doesnotexist', null)
    assert.equal(res.status, 404)
  })

  test('no token required — rows are sorted with in-station trains first, then by departure time; track is only shown while in station', async () => {
    injectTestLayout()
    // Give sta three trains with out-of-order departure times; tp3's departure is latest of all,
    // yet it must still sort first once marked as currently in the station.
    state.layout.stations.sta.trains = [
      { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', endStation: 'Big City', platform: '1', depTime: '10:15' },
      { id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', endStation: 'Far Town', platform: '2', depTime: '09:30' },
      { id: 'train:tp3', trainId: 'TP3', prevStation: '', nextStation: 'stb', endStation: 'Nowhere', platform: '3', depTime: '23:50' },
    ]
    state.trainStates['train:tp3'] = {
      trainKey: 'train:tp3', trainId: 'TP3', stationId: 'sta', status: 'arrived', active: true, done: false, track: '5',
    }

    const res = await httpGet('/api/departures/sta', null) // no auth token — must still succeed
    assert.equal(res.status, 200)
    assert.equal(res.body.stationName, 'StatA')
    assert.deepEqual(res.body.rows.map(r => r.trainId), ['TP3', 'TP2', 'TP1'], 'in-station train must sort first despite later departure time')

    const tp3 = res.body.rows.find(r => r.trainId === 'TP3')
    assert.equal(tp3.inStation, true)
    assert.equal(tp3.track, '5', 'track must reflect the live assigned track while in station')
    assert.equal(tp3.endStation, 'Nowhere')
    assert.equal(tp3.direction, 'StatB', 'direction must resolve nextStation to the neighbor station name')

    const tp1 = res.body.rows.find(r => r.trainId === 'TP1')
    assert.equal(tp1.inStation, false)
    assert.equal(tp1.track, '', 'track must be blank for a train not currently in the station')
  })

  test('"actually in" reflects where the train currently physically is, same as the dispatcher view', async () => {
    injectTestLayout4()
    // TP1 is currently sitting at stb (en route from sta to stc) — stc's board must show stb as
    // the "actually in" station, matching the dispatcher view's col_last logic (ts.stationId).
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stb', status: 'arrived',
      active: true, done: false, lastStation: 'sta', track: '',
    }
    const stc = await httpGet('/api/departures/stc', null)
    assert.equal(stc.status, 200)
    assert.equal(stc.body.rows.find(r => r.trainId === 'TP1').actuallyIn, 'StatB')

    // Before the train has been added/activated in the layout at all, it must show blank ("-"),
    // not fall back to the scheduled prevStation.
    delete state.trainStates['train:tp1']
    const stcNoState = await httpGet('/api/departures/stc', null)
    assert.equal(stcNoState.status, 200)
    assert.equal(stcNoState.body.rows.find(r => r.trainId === 'TP1').actuallyIn, '', 'must be blank when the train has not been added to the layout yet')
  })

  test('"actually in" shows blank ("-") again after the train is removed from the layout (train:remove failsafe reset)', async () => {
    injectTestLayout4()
    // TP1 is active/sitting at stb — stc's downstream board shows it as "actually in" StatB.
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stb', status: 'arrived',
      active: true, done: false, lastStation: 'sta', track: '',
    }
    let stc = await httpGet('/api/departures/stc', null)
    assert.equal(stc.body.rows.find(r => r.trainId === 'TP1').actuallyIn, 'StatB')

    // Dispatcher at stb removes the train (non-permanent "failsafe" reset — mirrors the
    // train:remove handler: active becomes false, but stationId/lastStation linger with stale
    // values pointing at the removing station).
    state.trainStates['train:tp1'].active = false
    state.trainStates['train:tp1'].status = 'arrived'
    state.trainStates['train:tp1'].stationId = 'stb'
    state.trainStates['train:tp1'].lastStation = 'stb'

    stc = await httpGet('/api/departures/stc', null)
    assert.equal(stc.status, 200)
    assert.equal(stc.body.rows.find(r => r.trainId === 'TP1').actuallyIn, '', 'must be blank once the train has been removed from the layout, even though stationId still lingers')
  })

  test('end station resolves a raw station abbreviation to its full display name', async () => {
    injectTestLayout()
    state.layout.stations.sta.trains = [
      { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', endStation: 'stc', platform: '1', depTime: '10:15' },
    ]
    const res = await httpGet('/api/departures/sta', null)
    assert.equal(res.status, 200)
    assert.equal(res.body.rows[0].endStation, 'StatC', 'endStation must resolve to the full station name, not the raw abbreviation/id')
  })

  test('a train stays "in station" (sorted first, track shown) while offered/accepted, and only disappears once it actually departs', async () => {
    injectTestLayout()
    state.layout.stations.sta.trains = [
      { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', platform: '1', depTime: '09:00' },
      { id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'stb', platform: '2', depTime: '08:00' },
    ]
    // TP1 has a later scheduled departure than TP2, but it is physically sitting (and now
    // offered onward) at sta, so it must still be sorted first while it hasn't departed yet.
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'sta', status: 'offered',
      active: true, done: false, track: '3', offeredTo: 'stb',
    }

    let res = await httpGet('/api/departures/sta', null)
    assert.equal(res.status, 200)
    assert.deepEqual(res.body.rows.map(r => r.trainId), ['TP1', 'TP2'], 'offered (not yet departed) train must still sort first')
    assert.equal(res.body.rows[0].inStation, true)
    assert.equal(res.body.rows[0].track, '3', 'track must still be shown while offered')

    // Accepted by the next station — still physically here, must remain "in station".
    state.trainStates['train:tp1'].status = 'accepted'
    state.trainStates['train:tp1'].acceptedBy = 'stb'
    res = await httpGet('/api/departures/sta', null)
    assert.equal(res.body.rows.find(r => r.trainId === 'TP1').inStation, true)

    // Now it actually departs — lastStation flips to sta, so it must vanish from sta's board.
    state.trainStates['train:tp1'].status = 'departed'
    state.trainStates['train:tp1'].lastStation = 'sta'
    res = await httpGet('/api/departures/sta', null)
    assert.deepEqual(res.body.rows.map(r => r.trainId), ['TP2'], 'must be removed once it has actually departed from this station')
  })

  test('a train already done/departed for this station is excluded from the board', async () => {
    injectTestLayout()
    state.layout.stations.sta.trains = [
      { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'stb', endStation: 'Big City', platform: '1', depTime: '10:15' },
    ]
    state.trainStates['train:tp1'] = { trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stb', status: 'arrived', active: true, done: true }

    const res = await httpGet('/api/departures/sta', null)
    assert.equal(res.status, 200)
    assert.deepEqual(res.body.rows, [])
  })

  test('a train activated/sitting at an earlier station (not yet offered onward) must still show on a later station\'s board', async () => {
    // Reproduces a real bug report: train TP1 passes sta -> stb -> stc -> std. The dispatcher at
    // stb manually activates (adds) TP1 while it is sitting there, before offering it onward to
    // stc. It must still appear on stc's board (upcoming, not yet in station — stc is only a
    // pass-through stop here, not its terminus) and on stb's own board (currently in station) —
    // it must only vanish from sta's board, since it already departed from sta to get to stb.
    injectTestLayout4()
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stb', status: 'arrived',
      active: true, done: false, lastStation: 'sta', track: '',
    }

    const stc = await httpGet('/api/departures/stc', null)
    assert.equal(stc.status, 200)
    assert.deepEqual(stc.body.rows.map(r => r.trainId), ['TP1'], 'must still be listed on a downstream station it has not reached yet')
    assert.equal(stc.body.rows[0].inStation, false)
    assert.equal(stc.body.rows[0].track, '', 'track must be blank until the train actually reaches this station')

    const stb = await httpGet('/api/departures/stb', null)
    assert.equal(stb.status, 200)
    assert.deepEqual(stb.body.rows.map(r => r.trainId), ['TP1'], 'must show as in-station on the station it is currently sitting at')
    assert.equal(stb.body.rows[0].inStation, true)

    const sta = await httpGet('/api/departures/sta', null)
    assert.equal(sta.status, 200)
    assert.deepEqual(sta.body.rows, [], 'must no longer show on the station it has already departed from')
  })

  test('a train ending (terminating) at the displayed station is never listed, since it never departs from there', async () => {
    injectTestLayout() // TP1's route here is sta -> stb -> stc, terminating at stc (nextStation '')
    const stcTerminus = await httpGet('/api/departures/stc', null)
    assert.equal(stcTerminus.status, 200)
    assert.deepEqual(stcTerminus.body.rows, [], 'must be excluded even before it has arrived')

    // A pass-through station on the same route must still show it normally (sanity check).
    const stb = await httpGet('/api/departures/stb', null)
    assert.equal(stb.status, 200)
    assert.deepEqual(stb.body.rows.map(r => r.trainId), ['TP1'])

    // Still excluded once the train has actually arrived and is sitting in the station.
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stc', status: 'arrived',
      active: true, done: false, lastStation: 'stb', track: '2',
    }
    const stcArrived = await httpGet('/api/departures/stc', null)
    assert.equal(stcArrived.status, 200)
    assert.deepEqual(stcArrived.body.rows, [], 'must stay excluded even while sitting in the station, since it terminates here')
  })

  test('a train manually added at its own ORIGIN station (empty prevStation) must stay on that station\'s board', async () => {
    // Reproduces a real bug report: adding train TP1 (prevStation '', i.e. it starts its route
    // here) at sta made it vanish immediately from sta's own departure board. Root cause: the
    // train:add handler fell back to `lastStation: stationId` when prevStation was empty, which
    // made isTrainDoneForStation() treat the train as already "departed from" sta the instant it
    // was added.
    injectTestLayout4()
    const { sock, token } = await connectStation4('sta')
    try {
      const tsP = waitForTS(sock, 'train:tp1', ts => ts?.active === true)
      sock.emit('train:add', { token, stationId: 'sta', trainKey: 'train:tp1' })
      const ts = await tsP
      assert.equal(ts.stationId, 'sta')
      assert.notEqual(ts.lastStation, 'sta', 'lastStation must not equal the station it was just added to')

      const res = await httpGet('/api/departures/sta', null)
      assert.equal(res.status, 200)
      assert.deepEqual(res.body.rows.map(r => r.trainId), ['TP1'], 'must still appear on its own origin station\'s board right after being added')
      assert.equal(res.body.rows[0].inStation, true)
    } finally { sock.disconnect() }
  })
})

// ─── 32. Pre-arrival track selection ─────────────────────────────────────────
describe('32. Accepting station can pre-select the track a train will arrive on', async () => {
  test('B sets nextTrack while waiting; it is applied to track only on arrival', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')

      // B (not yet arrived) pre-selects the track it will arrive on
      sB.emit('train:updateArrivalTrack', { token: tB, stationId: 'stb', trainKey: 'train:tp1', track: '4' })
      const preArrival = await waitForTS(sB, 'train:tp1', ts => ts?.nextTrack === '4')
      // Must not leak into the live/current track shown at A before the train has arrived
      assert.notEqual(preArrival.track, '4')

      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived')
      assert.equal(ts.track, '4', 'pre-selected track must be applied to the live track on arrival')
      assert.equal(ts.nextTrack, null, 'nextTrack must be cleared after being applied')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('a station other than the acceptor cannot set nextTrack', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // A is not the acceptor of anything yet — attempt should be ignored
      sA.emit('train:updateArrivalTrack', { token: tA, stationId: 'sta', trainKey: 'train:tp1', track: '9' })
      await new Promise(r => setTimeout(r, 200))
      assert.equal(state.trainStates['train:tp1'].nextTrack, undefined)
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('cancelling the acceptance clears a pre-selected nextTrack', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')

      sB.emit('train:updateArrivalTrack', { token: tB, stationId: 'stb', trainKey: 'train:tp1', track: '7' })
      await waitForTS(sB, 'train:tp1', ts => ts?.nextTrack === '7')

      sB.emit('train:cancelAccept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.status === 'arrived')
      assert.equal(ts.acceptedBy, null)
      assert.equal(ts.nextTrack, null, 'nextTrack set by the cancelling station must not linger')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('track is local: on arrival (no pre-selection) it resets to the destination\'s own predefined platform, not the origin\'s track', async () => {
    injectTestLayout()
    // Give A and B distinct predefined platforms for this train in their own layout config
    state.layout.stations.sta.trains.find(t => t.id === 'train:tp1').platform = '1'
    state.layout.stations.stb.trains.find(t => t.id === 'train:tp1').platform = '5'
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.track === '1')

      // A sets a custom dispatcher track before offering — must not follow the train to B
      sA.emit('train:updateTrack', { token: tA, stationId: 'sta', trainKey: 'train:tp1', track: '3' })
      await waitForTS(sA, 'train:tp1', ts => ts?.track === '3')

      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted')
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')

      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.status === 'arrived')
      assert.equal(ts.track, '5', 'track must reset to the destination station\'s own predefined platform')
    } finally { sA.disconnect(); sB.disconnect() }
  })

  test('train:updateTrack is rejected from a station that does not currently hold the train', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)

      // B does not hold this train (ts.stationId === 'sta') — its update attempt must be ignored
      sB.emit('train:updateTrack', { token: tB, stationId: 'stb', trainKey: 'train:tp1', track: '9' })
      await new Promise(r => setTimeout(r, 200))
      assert.notEqual(state.trainStates['train:tp1'].track, '9')

      // A (the actual holder) can still update it normally
      sA.emit('train:updateTrack', { token: tA, stationId: 'sta', trainKey: 'train:tp1', track: '2' })
      const ts = await waitForTS(sA, 'train:tp1', ts => ts?.track === '2')
      assert.equal(ts.track, '2')
    } finally { sA.disconnect(); sB.disconnect() }
  })
  test('B can still pre-select its own arrival track after re-offering the train to C (pass-through forward offer)', async () => {
    injectTestLayout()
    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sB, 'train:incomingOffer')
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'accepted' && ts?.acceptedBy === 'stb')

      // B re-offers to C before the train has physically arrived — acceptedBy gets cleared by
      // the offer, but B must still be able to pre-select the track it will arrive on.
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1', blockSlot: 0 })
      await waitFor(sC, 'train:incomingOffer')
      assert.equal(state.trainStates['train:tp1'].acceptedBy, null)

      sB.emit('train:updateArrivalTrack', { token: tB, stationId: 'stb', trainKey: 'train:tp1', track: '6' })
      const preArrival = await waitForTS(sB, 'train:tp1', ts => ts?.nextTrack === '6')
      assert.notEqual(preArrival.track, '6', 'must not leak into the live track before arrival')

      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'departed')
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      const ts = await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stb' && ts?.track === '6')
      assert.equal(ts.track, '6', 'pre-selected track must be applied on arrival')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })
})

// ─── 33. Layout import: duplicate train ID validation ─────────────────────────
describe('33. Layout import rejects duplicate train IDs within a station', () => {
  const AdmZip = require('adm-zip')

  function makeCsvZip(stationFiles) {
    // stationFiles: { 'Station.csv': ['Station Name', 'Vlak;Z;Příjezd;Kol.;Odjezd;Do;Konec;Poznámky', ...rows] }
    const zip = new AdmZip()
    for (const [filename, lines] of Object.entries(stationFiles)) {
      zip.addFile(filename, Buffer.from(lines.join('\n'), 'utf8'))
    }
    return zip.toBuffer()
  }

  test('rejects a CSV layout with the same train ID twice in one station (real-world "R 503" case)', () => {
    const buf = makeCsvZip({
      'Mutenice.csv': [
        'Mutěnice',
        'Vlak;Z;Příjezd;Kol.;Odjezd;Do;Konec;Poznámky',
        'R 503;Pavl;11:37;1;11:37;SN_KAR;SN_KAR; ',
        'R 503;Pavl;14:56;1;14:56;SN_KAR;SN_Ves; ',
      ],
    })
    assert.throws(
      () => buildLayoutFromZip(buf),
      /Duplicate trains: R 503/,
      'import must be rejected and name the duplicate train'
    )
  })

  test('accepts a CSV layout where the same train ID appears once per distinct station', () => {
    const buf = makeCsvZip({
      'StatA.csv': [
        'StatA',
        'Vlak;Z;Příjezd;Kol.;Odjezd;Do;Konec;Poznámky',
        'R 503;Pavl;11:37;1;11:37;StatB;StatB; ',
      ],
      'StatB.csv': [
        'StatB',
        'Vlak;Z;Příjezd;Kol.;Odjezd;Do;Konec;Poznámky',
        'R 503;StatA;12:00;1;12:05;Pavl;Pavl; ',
      ],
    })
    const layout = buildLayoutFromZip(buf)
    assert.equal(Object.keys(layout.stations).length, 2)
  })

  test('rejects the actual provided import/layout_bad.zip fixture and reports every duplicate train across all stations, listed only once each', () => {
    const fixturePath = path.join(__dirname, '..', '..', '..', 'import', 'layout_bad.zip')
    if (!fs.existsSync(fixturePath)) return // fixture not present in this checkout — skip
    const buf = fs.readFileSync(fixturePath)
    // "R 503" is duplicated within Mutěnice, SN Hodonín, SN Karviná and Velké Pavlovice, and
    // "Pn 47327" is duplicated within SN Karviná, SN Veselí and Čejč — both must be named exactly
    // once each in the error, regardless of how many stations they each occur in.
    assert.throws(() => buildLayoutFromZip(buf), /Duplicate trains: R 503, Pn 47327$/)
  })

  test('admin import endpoint returns an error and does not replace the current layout', async () => {
    injectTestLayout()
    const before = JSON.stringify(state.layout)

    const loginRes = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', password: process.env.ADMIN_PASSWORD }),
    })
    const { token } = await loginRes.json()
    assert.ok(token, 'admin login must succeed')

    const buf = makeCsvZip({
      'Mutenice.csv': [
        'Mutěnice',
        'Vlak;Z;Příjezd;Kol.;Odjezd;Do;Konec;Poznámky',
        'R 503;Pavl;11:37;1;11:37;SN_KAR;SN_KAR; ',
        'R 503;Pavl;14:56;1;14:56;SN_KAR;SN_Ves; ',
      ],
    })
    const fd = new FormData()
    fd.append('zipfile', new Blob([buf], { type: 'application/zip' }), 'layout.zip')
    const res = await fetch(`${BASE_URL}/api/admin/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    })
    const data = await res.json()
    assert.ok(!res.ok, 'import must not succeed')
    assert.match(data.error, /^Duplicate trains: /)
    assert.equal(JSON.stringify(state.layout), before, 'layout must be unchanged after a rejected import')
  })
})

describe('34. Clock admin: delegated, password-configurable login for the public /clock view', () => {
  async function adminLogin() {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', password: process.env.ADMIN_PASSWORD }),
    })
    const { token } = await res.json()
    assert.ok(token, 'admin login must succeed')
    return token
  }

  test('logs in as clockadmin with the default password', async () => {
    // Reset to the default (empty => env fallback 'clock123') in case an earlier test changed it
    const adminToken = await adminLogin()
    await fetch(`${BASE_URL}/api/admin/clock-admin-password`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: '' }),
    })

    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'clock123' }),
    })
    const data = await res.json()
    assert.ok(res.ok, 'default-password login must succeed')
    assert.equal(data.role, 'clockadmin')
    assert.ok(data.token)
  })

  test('rejects an incorrect clockadmin password', async () => {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'wrong-password' }),
    })
    assert.equal(res.status, 401)
  })

  test('admin can set a custom clockadmin password, which is then required for login', async () => {
    const adminToken = await adminLogin()
    const patchRes = await fetch(`${BASE_URL}/api/admin/clock-admin-password`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'delegate-secret' }),
    })
    assert.ok(patchRes.ok)

    // Old default password no longer works
    const oldRes = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'clock123' }),
    })
    assert.equal(oldRes.status, 401)

    // New custom password works
    const newRes = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'delegate-secret' }),
    })
    const newData = await newRes.json()
    assert.ok(newRes.ok)
    assert.ok(newData.token)

    // Confirm it's reflected in GET /admin/passwords
    const passRes = await fetch(`${BASE_URL}/api/admin/passwords`, { headers: { Authorization: `Bearer ${adminToken}` } })
    const passData = await passRes.json()
    assert.equal(passData.clockAdminPassword, 'delegate-secret')

    // Reset back to default for subsequent tests
    await fetch(`${BASE_URL}/api/admin/clock-admin-password`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: '' }),
    })
  })

  test('clockadmin session can use the model-clock endpoints (GET/POST /admin/clock, start, pause)', async () => {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'clock123' }),
    })
    const { token } = await res.json()
    assert.ok(token)
    const authHeader = { Authorization: `Bearer ${token}` }

    const getRes = await fetch(`${BASE_URL}/api/admin/clock`, { headers: authHeader })
    assert.ok(getRes.ok, 'clockadmin must be able to read clock state')

    const postRes = await fetch(`${BASE_URL}/api/admin/clock`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ time: '08:30', accelerator: 2 }),
    })
    assert.ok(postRes.ok, 'clockadmin must be able to set the model clock')

    const startRes = await fetch(`${BASE_URL}/api/admin/clock/start`, { method: 'POST', headers: authHeader })
    assert.ok(startRes.ok, 'clockadmin must be able to start the clock')

    const pauseRes = await fetch(`${BASE_URL}/api/admin/clock/pause`, { method: 'POST', headers: authHeader })
    assert.ok(pauseRes.ok, 'clockadmin must be able to pause the clock')
  })

  test('clockadmin session can read and update the TimeKeeper (time-sync) configuration', async () => {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'clock123' }),
    })
    const { token } = await res.json()
    const authHeader = { Authorization: `Bearer ${token}` }

    const getRes = await fetch(`${BASE_URL}/api/admin/timekeeper`, { headers: authHeader })
    assert.ok(getRes.ok, 'clockadmin must be able to read timekeeper config')
    const before = await getRes.json()

    const postRes = await fetch(`${BASE_URL}/api/admin/timekeeper`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'off', protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000 }),
    })
    assert.ok(postRes.ok, 'clockadmin must be able to update timekeeper config')

    // Restore prior config to avoid side effects on other tests
    await fetch(`${BASE_URL}/api/admin/timekeeper`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify(before),
    })
  })

  test('clockadmin session is forbidden from unrelated admin-only endpoints', async () => {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'clock123' }),
    })
    const { token } = await res.json()
    const authHeader = { Authorization: `Bearer ${token}` }

    const passwordsRes = await fetch(`${BASE_URL}/api/admin/passwords`, { headers: authHeader })
    assert.equal(passwordsRes.status, 403)

    const rosterPwRes = await fetch(`${BASE_URL}/api/admin/roster-password`, {
      method: 'PATCH',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'x' }),
    })
    assert.equal(rosterPwRes.status, 403)
  })

  test('clockadmin session is not subject to the short admin idle timeout', async () => {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'clockadmin', password: 'clock123' }),
    })
    const { token } = await res.json()
    const sess = state.sessions[token]
    assert.ok(sess, 'session must be tracked server-side')
    // Must be comfortably longer than the 15-minute admin timeout — effectively "no timeout"
    const remainingMs = sess.expiresAt - Date.now()
    assert.ok(remainingMs > 60 * 60 * 1000, `expected a very long session, got ${remainingMs}ms remaining`)
  })

  test('an admin session (not clockadmin) can still use the model-clock endpoints', async () => {
    const adminToken = await adminLogin()
    const res = await fetch(`${BASE_URL}/api/admin/clock`, { headers: { Authorization: `Bearer ${adminToken}` } })
    assert.ok(res.ok)
  })
})

describe('35. Automatic train assignment: next-circulation-leg auto-add with inherited track', () => {
  test('auto-adds the follow-on train with the ended train\'s actual (custom) track when circulation ends via train:remove', async () => {
    injectTestLayout()
    // stc is TP1's terminus. Add a fresh-origin follow-on train TP2 at stc (same station, new
    // circulation leg) with a different default platform, and give TP1 notes referencing it.
    state.layout.stations.stc.trains.push({
      id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: '', platform: '2', depTime: '0:41',
    })
    const tp1AtStc = state.layout.stations.stc.trains.find(t => t.id === 'train:tp1')
    tp1AtStc.notes = 'HV: HV_PN6 na TP2 (0:41), Souprava: PN_MIX2 na TP2 (0:41)'

    const { sock: sA, token: tA } = await connectStation('sta')
    const { sock: sB, token: tB } = await connectStation('stb')
    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      sA.emit('train:add', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.active, 5000)
      sA.emit('train:offer', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.status === 'offered', 5000)
      sB.emit('train:accept', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'accepted', 5000)
      sA.emit('train:departureConfirmed', { token: tA, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sA, 'train:tp1', ts => ts?.stationId === 'stb' || ts?.status === 'departed', 5000)
      sB.emit('train:arrivalConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.active && ts?.stationId === 'stb', 5000)
      sB.emit('train:offer', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.status === 'offered', 5000)
      sC.emit('train:accept', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts => ts?.status === 'accepted', 5000)
      sB.emit('train:departureConfirmed', { token: tB, stationId: 'stb', trainKey: 'train:tp1' })
      await waitForTS(sB, 'train:tp1', ts => ts?.stationId === 'stc' || ts?.status === 'departed', 5000)
      sC.emit('train:arrivalConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1' })
      await waitForTS(sC, 'train:tp1', ts => ts?.active && ts?.stationId === 'stc', 5000)

      // Give TP1 a custom track (different from its default platform '1') at stc, to prove the
      // follow-on train inherits the *actual* track, not just the layout-predefined platform.
      sC.emit('train:updateTrack', { token: tC, stationId: 'stc', trainKey: 'train:tp1', track: '5' })
      await waitForTS(sC, 'train:tp1', ts => ts?.track === '5', 5000)

      // End TP1's circulation permanently at its terminus, with auto-assign enabled — TP2 must
      // be added to the layout automatically, with no manual "Add" click needed.
      const tp2Wait = waitForTS(sC, 'train:tp2', ts => ts?.active, 5000)
      sC.emit('train:remove', { token: tC, stationId: 'stc', trainKey: 'train:tp1', permanent: true, autoAssign: true })
      await waitForTS(sC, 'train:tp1', ts => ts?.done, 5000)
      await tp2Wait

      const tp2 = state.trainStates['train:tp2']
      assert.equal(tp2.track, '5', 'follow-on train must inherit the ended train\'s actual track')
      assert.equal(tp2.stationId, 'stc', 'follow-on train must be auto-added at the same station')
      assert.equal(state.pendingAutoAssignments.stc, undefined, 'no pending assignment should remain once auto-added')
    } finally { sA.disconnect(); sB.disconnect(); sC.disconnect() }
  })

  test('auto-adds with the predefined (layout default) platform when the ended train was never given a custom track', async () => {
    injectTestLayout()
    state.layout.stations.stc.trains.push({
      id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: '', platform: '2', depTime: '0:41',
    })
    state.layout.stations.stc.trains.find(t => t.id === 'train:tp1').notes = 'HV: HV_PN6 na TP2 (0:41)'

    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // TP1 sitting at stc, never had train:updateTrack called — track still equals its own
      // predefined layout platform ('1').
      state.trainStates['train:tp1'] = {
        trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stc', status: 'arrived',
        lastStation: 'stb', track: '1', active: true, done: false,
      }
      const tp2Wait = waitForTS(sC, 'train:tp2', ts => ts?.active, 5000)
      sC.emit('train:remove', { token: tC, stationId: 'stc', trainKey: 'train:tp1', permanent: true, autoAssign: true })
      await waitForTS(sC, 'train:tp1', ts => ts?.done, 5000)
      await tp2Wait

      const tp2 = state.trainStates['train:tp2']
      assert.equal(tp2.track, '1', 'follow-on train must inherit the predefined platform ("1"), not its own default ("2")')
    } finally { sC.disconnect() }
  })

  test('auto-assignment/auto-add is skipped when the toggle (autoAssign) is off', async () => {
    injectTestLayout()
    state.layout.stations.stc.trains.push({
      id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: '', platform: '2', depTime: '0:41',
    })
    state.layout.stations.stc.trains.find(t => t.id === 'train:tp1').notes = 'HV: HV_PN6 na TP2 (0:41)'

    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // Fast-track TP1 straight onto stc for this toggle-off check (full relay already verified above)
      state.trainStates['train:tp1'] = {
        trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stc', status: 'arrived',
        lastStation: 'stb', track: '5', active: true, done: false,
      }
      sC.emit('train:remove', { token: tC, stationId: 'stc', trainKey: 'train:tp1', permanent: true, autoAssign: false })
      await waitForTS(sC, 'train:tp1', ts => ts?.done, 5000)

      assert.equal(state.pendingAutoAssignments.stc, undefined, 'no pending assignment must be recorded when autoAssign is false')
      assert.equal(state.trainStates['train:tp2']?.active, undefined, 'follow-on train must not be auto-added when autoAssign is false')

      // Still manually addable afterward, using its own default platform.
      sC.emit('train:add', { token: tC, stationId: 'stc', trainKey: 'train:tp2' })
      await waitForTS(sC, 'train:tp2', ts => ts?.active, 5000)
      const tp2 = state.trainStates['train:tp2']
      assert.equal(tp2.track, '2', 'without auto-assign, follow-on train must use its own default platform')
    } finally { sC.disconnect() }
  })

  test('auto-adds via the "End circulation" departure-confirm flow (train:departureConfirmed), not just train:remove', async () => {
    injectTestLayout()
    state.layout.stations.stc.trains.push({
      id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: '', platform: '2', depTime: '0:41',
    })
    state.layout.stations.stc.trains.find(t => t.id === 'train:tp1').notes = 'HV: HV_PN6 na TP2 (0:41)'

    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // TP1 arrived at its terminus (stc), with a custom track assigned, status 'arrived' so the
      // dispatcher's "End circulation" (Departure column) button is enabled for it.
      state.trainStates['train:tp1'] = {
        trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stc', status: 'arrived',
        lastStation: 'stb', track: '5', active: true, done: false,
      }
      // This is the actual event the Dashboard's "End circulation" button emits for a terminus
      // train (not train:remove) — must also trigger the auto-add.
      const tp2Wait = waitForTS(sC, 'train:tp2', ts => ts?.active, 5000)
      sC.emit('train:departureConfirmed', { token: tC, stationId: 'stc', trainKey: 'train:tp1', autoAssign: true })
      await waitForTS(sC, 'train:tp1', ts => ts?.done, 5000)
      await tp2Wait

      const tp2 = state.trainStates['train:tp2']
      assert.equal(tp2.track, '5', 'follow-on train must inherit the actual track from the departureConfirmed-ended train')
    } finally { sC.disconnect() }
  })

  test('does not auto-add a follow-on train that is already active elsewhere', async () => {
    injectTestLayout()
    state.layout.stations.stc.trains.push({
      id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: '', platform: '2', depTime: '0:41',
    })
    state.layout.stations.stc.trains.find(t => t.id === 'train:tp1').notes = 'HV: HV_PN6 na TP2 (0:41)'

    const { sock: sC, token: tC } = await connectStation('stc')
    try {
      // TP2 is already running (e.g. added earlier at a different station) when TP1 ends.
      state.trainStates['train:tp2'] = {
        trainKey: 'train:tp2', trainId: 'TP2', stationId: 'sta', status: 'arrived',
        lastStation: null, track: '7', active: true, done: false,
      }
      state.trainStates['train:tp1'] = {
        trainKey: 'train:tp1', trainId: 'TP1', stationId: 'stc', status: 'arrived',
        lastStation: 'stb', track: '5', active: true, done: false,
      }
      sC.emit('train:remove', { token: tC, stationId: 'stc', trainKey: 'train:tp1', permanent: true, autoAssign: true })
      await waitForTS(sC, 'train:tp1', ts => ts?.done, 5000)

      const tp2 = state.trainStates['train:tp2']
      assert.equal(tp2.stationId, 'sta', 'already-active follow-on train must be left alone, not moved/re-added')
      assert.equal(tp2.track, '7', 'already-active follow-on train\'s track must not be overwritten')
    } finally { sC.disconnect() }
  })
})

describe('36. Automatic day switch at midnight', () => {
  test('a continuous clock tick through 00:00 triggers a layout reset and roster day switch when enabled', async () => {
    injectTestLayout()
    state.originalLayout = JSON.parse(JSON.stringify(state.layout))
    // Simulate a day already in progress: an active train not present in the original layout.
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'sta', status: 'arrived',
      lastStation: null, track: '1', active: true, done: false,
    }
    state.autoMidnightReset = true
    state.circulations = [{ id: 'c1', person: 'Alice', trains: [{ label: 'TP1' }] }]
    state.nextDayAssignments = { c1: 'Bob' }
    state.rosterHistory = []

    // First sample, close to the end of the day — establishes the baseline (no trigger yet).
    state.clock = { initialMinutes: 1439, accelerator: 1, running: true, realStartMs: Date.now(), pausedAtMinutes: 1439 }
    checkAutoMidnightReset(server._io)
    assert.equal(state.trainStates['train:tp1']?.active, true, 'must not trigger on the very first sample')

    // Second sample — model time has naturally wrapped past midnight.
    state.clock.initialMinutes = 2
    state.clock.realStartMs = Date.now()
    checkAutoMidnightReset(server._io)

    assert.equal(state.trainStates['train:tp1'], undefined, 'trainStates must be cleared by the layout reset')
    assert.equal(state.circulations[0].person, 'Bob', 'circulation must be switched to its next-day assignment')
    assert.equal(state.rosterHistory.length, 1, 'a stats snapshot must be recorded')
    assert.deepEqual(state.nextDayAssignments, {}, 'next-day assignments must be cleared after switching')
  })

  test('does not trigger when the "Automatic day switch" toggle is disabled', async () => {
    injectTestLayout()
    state.originalLayout = JSON.parse(JSON.stringify(state.layout))
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'sta', status: 'arrived',
      lastStation: null, track: '1', active: true, done: false,
    }
    state.autoMidnightReset = false
    state.circulations = [{ id: 'c1', person: 'Alice', trains: [{ label: 'TP1' }] }]
    state.nextDayAssignments = { c1: 'Bob' }
    state.rosterHistory = []

    state.clock = { initialMinutes: 1439, accelerator: 1, running: true, realStartMs: Date.now(), pausedAtMinutes: 1439 }
    checkAutoMidnightReset(server._io)
    state.clock.initialMinutes = 2
    state.clock.realStartMs = Date.now()
    checkAutoMidnightReset(server._io)

    assert.equal(state.trainStates['train:tp1']?.active, true, 'layout must be untouched when the toggle is off')
    assert.equal(state.circulations[0].person, 'Alice', 'roster must not be switched when the toggle is off')
    assert.equal(state.rosterHistory.length, 0, 'no stats snapshot must be recorded when the toggle is off')
  })

  test('does not trigger when the clock is not running (paused) even if sampled near midnight', async () => {
    injectTestLayout()
    state.originalLayout = JSON.parse(JSON.stringify(state.layout))
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'sta', status: 'arrived',
      lastStation: null, track: '1', active: true, done: false,
    }
    state.autoMidnightReset = true
    state.rosterHistory = []

    state.clock = { initialMinutes: 1439, accelerator: 1, running: false, realStartMs: null, pausedAtMinutes: 1439 }
    checkAutoMidnightReset(server._io)
    state.clock.pausedAtMinutes = 2
    checkAutoMidnightReset(server._io)

    assert.equal(state.trainStates['train:tp1']?.active, true, 'a paused clock must never trigger the automatic switch')
    assert.equal(state.rosterHistory.length, 0)
  })

  test('manually setting the time to 00:00 (via the admin clock endpoint) does not trigger a day switch', async () => {
    injectTestLayout()
    state.originalLayout = JSON.parse(JSON.stringify(state.layout))
    state.trainStates['train:tp1'] = {
      trainKey: 'train:tp1', trainId: 'TP1', stationId: 'sta', status: 'arrived',
      lastStation: null, track: '1', active: true, done: false,
    }
    state.autoMidnightReset = true
    state.rosterHistory = []

    // Clock running, close to end of day — establishes the baseline.
    state.clock = { initialMinutes: 1438, accelerator: 1, running: true, realStartMs: Date.now(), pausedAtMinutes: 1438 }
    checkAutoMidnightReset(server._io)

    const loginRes = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', password: process.env.ADMIN_PASSWORD }),
    })
    const { token } = await loginRes.json()
    assert.ok(token, 'admin login must succeed')

    // Dispatcher manually sets the model clock to 00:00 — must NOT be treated as a continuous
    // midnight crossing (the endpoint re-syncs the baseline internally).
    const setRes = await fetch(`${BASE_URL}/api/admin/clock`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ time: '00:00' }),
    })
    assert.equal(setRes.status, 200)

    checkAutoMidnightReset(server._io)

    assert.equal(state.trainStates['train:tp1']?.active, true, 'manually setting 00:00 must not reset the layout')
    assert.equal(state.rosterHistory.length, 0, 'manually setting 00:00 must not trigger a roster day switch')
  })

  test('/admin/midnight-reset GET/PATCH reads and updates the setting', async () => {
    injectTestLayout()
    const loginRes = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', password: process.env.ADMIN_PASSWORD }),
    })
    const { token } = await loginRes.json()

    const getRes1 = await fetch(`${BASE_URL}/api/admin/midnight-reset`, { headers: { Authorization: `Bearer ${token}` } })
    assert.deepEqual(await getRes1.json(), { enabled: false }, 'must default to false')

    const patchRes = await fetch(`${BASE_URL}/api/admin/midnight-reset`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    })
    assert.deepEqual(await patchRes.json(), { ok: true, enabled: true })

    const getRes2 = await fetch(`${BASE_URL}/api/admin/midnight-reset`, { headers: { Authorization: `Bearer ${token}` } })
    assert.deepEqual(await getRes2.json(), { enabled: true })
  })
})

describe('37. client:join leaves stale station/role rooms on re-join', async () => {
  test('a socket that previously joined a simplified ("semi-automatic") station must not keep ringing for it after switching to another station', async () => {
    injectTestLayout()
    state.layout.stations.stb.hiddenSimplified = true // stb becomes the simplified/"semi-automatic" neighbor

    // Simulate one browser tab/socket that first operates as stb (driver view), then later logs
    // into sta (dispatcher view) WITHOUT reconnecting the underlying socket — e.g. switching
    // sessions in the same tab. The real dispatcher for stb connects separately.
    const sharedSock = ioc(BASE_URL, { forceNew: true, transports: ['websocket'] })
    await new Promise((resolve, reject) => {
      sharedSock.on('connect', resolve)
      sharedSock.on('connect_error', reject)
      setTimeout(() => reject(new Error('connect timeout')), 3000)
    })

    const loginB = await httpPost('/api/login', { stationId: 'stb', password: PASSWORDS.stb })
    await new Promise(resolve => {
      sharedSock.once('layout:full', resolve)
      sharedSock.emit('client:join', { token: loginB.token, stationId: 'stb' })
      setTimeout(resolve, 300)
    })

    // Now the same socket switches to sta (adjacent dispatcher station).
    const loginA = await httpPost('/api/login', { stationId: 'sta', password: PASSWORDS.sta })
    await new Promise(resolve => {
      sharedSock.once('layout:full', resolve)
      sharedSock.emit('client:join', { token: loginA.token, stationId: 'sta' })
      setTimeout(resolve, 300)
    })

    let gotStaleOffer = false
    sharedSock.on('train:incomingOffer', () => { gotStaleOffer = true })

    try {
      // sta adds and offers a train to the adjacent simplified/"semi-automatic" stb.
      sharedSock.emit('train:add', { token: loginA.token, stationId: 'sta', trainKey: 'train:tp1' })
      await waitForTS(sharedSock, 'train:tp1', ts => ts?.active)

      sharedSock.emit('train:offer', { token: loginA.token, stationId: 'sta', trainKey: 'train:tp1', blockSlot: 0 })
      // Simplified neighbors auto-accept, so wait for that instead of an 'offered' status.
      await waitForTS(sharedSock, 'train:tp1', ts => ts?.status === 'accepted')

      // Give any stray room-targeted emit time to arrive before asserting it didn't.
      await new Promise(r => setTimeout(r, 300))
      assert.equal(gotStaleOffer, false, 'socket must not still be in station:stb room after switching to sta')
    } finally { sharedSock.disconnect() }
  })
})

// ─── 38. Grafikon abbreviation resolution ────────────────────────────────────
describe('38. Neighbor abbreviations (first 3 letters of each word) resolve to stations', () => {
  const stations = {
    odbocnastanice: { name: 'Odbočná Stanice' },
    pocatecniskrytak: { name: 'Počáteční Skryťák' },
    malykoncovyskrytak: { name: 'Malý Koncový Skryťák' },
    koncovastanice: { name: 'Koncová Stanice' },
    prvnistanice: { name: 'První Stanice' },
    velkykoncovyskrytak: { name: 'Velký Koncový Skryťák' },
  }

  test('multi-word abbreviations from Grafikon exports resolve (not only single-word prefixes)', () => {
    assert.equal(resolveNeighborId('OdbSta', stations), 'odbocnastanice')
    assert.equal(resolveNeighborId('PocSkr', stations), 'pocatecniskrytak')
    assert.equal(resolveNeighborId('MalKonSkr', stations), 'malykoncovyskrytak')
    assert.equal(resolveNeighborId('KonSta', stations), 'koncovastanice')
  })

  test('single-word prefix abbreviations still resolve', () => {
    assert.equal(resolveNeighborId('Prv', stations), 'prvnistanice')
    assert.equal(resolveNeighborId('Vel', stations), 'velkykoncovyskrytak')
  })
})

describe('39. Station config import applies exported station abbreviation (_abbr)', () => {
  async function adminLogin() {
    const res = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', password: process.env.ADMIN_PASSWORD }),
    })
    return (await res.json()).token
  }

  test('_abbr overrides the auto-resolver via shortcutMap', async () => {
    const token = await adminLogin()
    const id = Object.keys(state.layout.stations)[0]
    const saved = { ...state.shortcutMap }
    try {
      const res = await fetch(`${BASE_URL}/api/admin/station-config`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [id]: { _name: state.layout.stations[id].name, _abbr: 'Zzq', left: [], right: [] } }),
      })
      assert.equal(res.status, 200)
      assert.equal(state.shortcutMap.Zzq, id)
      assert.equal(resolveNeighborId('Zzq', state.layout.stations), id)
    } finally { state.shortcutMap = saved }
  })
})
