require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true })
const express = require('express')
const http = require('http')
const { Server } = require('socket.io')
const cors = require('cors')
const path = require('path')
const fs = require('fs')
const { v4: uuidv4 } = require('uuid')
const multer = require('multer')
const AdmZip = require('adm-zip')

// ─── Configuration ───────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'
const ROSTER_PASSWORD = process.env.ROSTER_PASSWORD || 'rosters'
const CLOCK_ADMIN_PASSWORD = process.env.CLOCK_ADMIN_PASSWORD || 'clock123'
const STATE_FILE = process.env.STATE_FILE || path.join(__dirname, 'layout_state.json')
const DIST_DIR = path.join(__dirname, '../../dist')
const IMAGES_DIR = path.join(__dirname, '../../images')
const SOUNDS_DIR = path.join(__dirname, '../../sounds')
const TIMETABLES_DIR = path.join(__dirname, '../../timetables')
const DEFAULT_ALERT_SOUND = 'Default Alert1.mp3'
const ADMIN_TIMEOUT_MS = 15 * 60 * 1000   // 15 min
const DISPATCHER_TIMEOUT_MS = 24 * 60 * 60 * 1000 // 24 h
// Clock-admin sessions (delegated, password-only access to the model clock — see the public
// /clock view) are intentionally never idle-timed-out: effectively a 100-year timeout.
const CLOCK_ADMIN_TIMEOUT_MS = 100 * 365 * 24 * 60 * 60 * 1000

if (!fs.existsSync(SOUNDS_DIR)) fs.mkdirSync(SOUNDS_DIR, { recursive: true })
if (!fs.existsSync(TIMETABLES_DIR)) fs.mkdirSync(TIMETABLES_DIR, { recursive: true })

// ─── In-Memory State ──────────────────────────────────────────────────────────
/**
 * layout: { id, stations: { [stationId]: { name, left, right, phone, phoneFontSize, trains: [ trainSchema ] } }, infoBoxes: { [freightId]: string } }
 * trainStates: { [trainId]: { stationId, status, lastStation, track, offeredTo, offeredFrom, ... } }
 * routeBlocks: { [stationId]: { left: { trainId, status } | null, right: { trainId, status } | null } }
 * globalLog: [ { id, ts, stationId, trainId, from, to, status } ]
 * sessions: { [token]: { role, stationId, expiresAt } }
 */
let state = {
  layout: null,
  originalLayout: null, // for reset
  trainStates: {},
  routeBlocks: {},
  globalLog: [],
  messages: [], // instant messaging
  sessions: {},
  stationConfig: {}, // persists left/right/phone/phoneFontSize across imports and resets
  shortcutMap: {}, // manual overrides: { "Hod": "snhodonin", "KAR": "snkarvina" }
  clock: {
    initialMinutes: 0,   // model time when clock was last started/reset (minutes from midnight)
    accelerator: 1,       // speed multiplier (1x … 4x in 0.5 steps)
    running: false,       // is the clock currently ticking?
    realStartMs: null,   // real timestamp (Date.now()) when clock was last started/resumed
    pausedAtMinutes: 0,  // model minutes captured at last pause
  },
  // "Automatic day switch at midnight": when enabled, and the model clock continuously ticks
  // through 00:00 (not a manual time set), the layout is reset and rosters are switched to the
  // next day (with a stats snapshot saved), same as the admin's manual "Reset layout" and
  // "Switch day" actions combined. Admin-portal-configurable, defaults to off.
  autoMidnightReset: false,
  timekeeper: {
    mode: 'off',               // 'off' | 'client' | 'server'
    protocol: 'mrclock',       // 'cafebahn' | 'mrclock'
    address: '239.50.50.20',   // multicast group address
    port: 2000,                // UDP port
    interval: 10000,           // broadcast interval ms (server mode)
  },
  // Rosters: working timetable assignments to people
  // circulations: [ { id, name, trains: [ { label, hourStart, hourEnd } ] } ]
  circulations: [],
  // next-day pre-assignments: { circulationId: personName }
  nextDayAssignments: {},
  // history of past day statistics
  rosterHistory: [],
  // rosters: [ { id, person, notes, circulationIds: [string] } ]
  rosters: [],
  defaultAlertSound: 'Default Alert1.mp3',
  rosterPassword: '',   // empty = use env ROSTER_PASSWORD fallback
  adminPassword: '',    // empty = use env ADMIN_PASSWORD fallback
  removalPassword: '',  // empty = fall back to effective adminPassword
  clockAdminPassword: '', // empty = use env CLOCK_ADMIN_PASSWORD fallback — delegated clock-only admin access (see /clock view)
  // "Automatic train assignment" feature: when a circulation is permanently ended at its
  // terminus and its notes reference a follow-on train (same loco/consist), the follow-on
  // train's track is pre-assigned to match. Keyed by stationId -> array of
  // { trainId, depTime, track }, consumed (and removed) the next time a matching train is added.
  pendingAutoAssignments: {},
}

// ─── Persistence ──────────────────────────────────────────────────────────────
function saveState() {
  try {
    const toSave = {
      layout: state.layout,
      originalLayout: state.originalLayout,
      trainStates: state.trainStates,
      routeBlocks: state.routeBlocks,
      globalLog: state.globalLog.slice(0, 1000),
      messages: state.messages.slice(0, 5000),
      stationConfig: state.stationConfig,
      shortcutMap: state.shortcutMap,
      clock: state.clock,
      autoMidnightReset: state.autoMidnightReset,
      timekeeper: state.timekeeper,
      circulations: state.circulations,
      nextDayAssignments: state.nextDayAssignments,
      rosterHistory: state.rosterHistory.slice(-30),
      rosters: state.rosters,
      defaultAlertSound: state.defaultAlertSound,
      rosterPassword: state.rosterPassword,
      adminPassword: state.adminPassword,
      removalPassword: state.removalPassword,
      clockAdminPassword: state.clockAdminPassword,
      pendingAutoAssignments: state.pendingAutoAssignments,
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(toSave, null, 2))
  } catch (e) {
    console.error('Failed to save state:', e.message)
  }
}

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
      state.layout = data.layout || null
      state.originalLayout = data.originalLayout || null
      state.trainStates = data.trainStates || {}
      state.globalLog = data.globalLog || []
      state.messages = data.messages || []

      // Migrate old routeBlocks: {left,right} shape → per-neighbor, null/object → array
      // Also strip stale 'arrived' entries (trains now cleared from block on arrival)
      const rb = data.routeBlocks || {}
      for (const [sid, val] of Object.entries(rb)) {
        if (val && (val.left !== undefined || val.right !== undefined)) {
          rb[sid] = {}
        } else if (val && typeof val === 'object') {
          for (const [nid, entry] of Object.entries(val)) {
            if (!Array.isArray(entry)) {
              rb[sid][nid] = entry ? [entry] : []
            }
            // Remove any entries with status 'arrived' — trains are now cleared on arrival
            rb[sid][nid] = (rb[sid][nid] || []).filter(e => e.status !== 'arrived')
          }
        }
      }
      state.routeBlocks = rb

      // Migrate old station left/right null → empty arrays
      if (state.layout && state.layout.stations) {
        for (const st of Object.values(state.layout.stations)) {
          if (!Array.isArray(st.left)) st.left = st.left ? [st.left] : []
          if (!Array.isArray(st.right)) st.right = st.right ? [st.right] : []
          if (st.alertSound === undefined) st.alertSound = ''
        }
      }
      state.stationConfig = data.stationConfig || {}
      state.shortcutMap = data.shortcutMap || {}

      // Migration: ensure blockNeighborId fields are set for states saved before this field existed.
      // blockKey is the slot key (e.g. 'velkepavlovice' or 'velkepavlovice_1'); strip slot suffix to get neighborId.
      for (const ts of Object.values(state.trainStates)) {
        if (ts.blockKey && !ts.blockNeighborId) ts.blockNeighborId = ts.blockKey.replace(/_\d+$/, '')
        if (ts.fwdBlockKey && !ts.fwdBlockNeighborId) ts.fwdBlockNeighborId = ts.fwdBlockKey.replace(/_\d+$/, '')
        if (ts.fwd2BlockKey && !ts.fwd2BlockNeighborId) ts.fwd2BlockNeighborId = ts.fwd2BlockKey.replace(/_\d+$/, '')
      }

      if (data.clock) {
        state.clock = { ...state.clock, ...data.clock }
        // On server restart: if clock was running, re-anchor realStartMs to now
        // so elapsed time starts fresh (we don't know how long the server was down)
        if (state.clock.running) {
          state.clock.initialMinutes = state.clock.pausedAtMinutes ?? state.clock.initialMinutes
          state.clock.realStartMs = Date.now()
        }
      }
      if (data.timekeeper) {
        state.timekeeper = { ...state.timekeeper, ...data.timekeeper }
      }
      if (Array.isArray(data.circulations)) state.circulations = data.circulations
      if (data.nextDayAssignments && typeof data.nextDayAssignments === 'object' && !Array.isArray(data.nextDayAssignments)) state.nextDayAssignments = data.nextDayAssignments
      if (Array.isArray(data.rosterHistory)) state.rosterHistory = data.rosterHistory.slice(-30)
      if (Array.isArray(data.rosters)) state.rosters = data.rosters
      if (typeof data.defaultAlertSound === 'string' && data.defaultAlertSound) state.defaultAlertSound = data.defaultAlertSound
      if (typeof data.rosterPassword === 'string') state.rosterPassword = data.rosterPassword
      if (typeof data.adminPassword === 'string') state.adminPassword = data.adminPassword
      if (typeof data.removalPassword === 'string') state.removalPassword = data.removalPassword
      if (typeof data.clockAdminPassword === 'string') state.clockAdminPassword = data.clockAdminPassword
      if (data.pendingAutoAssignments && typeof data.pendingAutoAssignments === 'object' && !Array.isArray(data.pendingAutoAssignments)) state.pendingAutoAssignments = data.pendingAutoAssignments
      if (typeof data.autoMidnightReset === 'boolean') state.autoMidnightReset = data.autoMidnightReset
      console.log('State loaded from disk.')
    }
  } catch (e) {
    console.error('Failed to load state:', e.message)
  }
}

// ─── Session helpers ──────────────────────────────────────────────────────────
function sessionTimeoutMs(role) {
  if (role === 'admin') return ADMIN_TIMEOUT_MS
  if (role === 'clockadmin') return CLOCK_ADMIN_TIMEOUT_MS
  return DISPATCHER_TIMEOUT_MS
}

function createSession(role, stationId) {
  const token = uuidv4()
  state.sessions[token] = { role, stationId, expiresAt: Date.now() + sessionTimeoutMs(role) }
  return token
}

function getSession(token) {
  const s = state.sessions[token]
  if (!s) return null
  if (Date.now() > s.expiresAt) { delete state.sessions[token]; return null }
  // Refresh timeout on any activity (idle timeout for both roles)
  const timeoutMs = sessionTimeoutMs(s.role)
  s.expiresAt = Date.now() + timeoutMs
  return s
}

function invalidateAllDispatchers(io) {
  for (const [token, sess] of Object.entries(state.sessions)) {
    if (sess.role === 'dispatcher') {
      delete state.sessions[token]
    }
  }
  // Only notify dispatcher rooms, not admin
  io.to('role:dispatcher').emit('session:invalidated')
}

// ─── Model clock helpers ───────────────────────────────────────────────────────

/** Returns current model time in minutes from midnight. */
function getCurrentModelMinutes() {
  const c = state.clock
  if (!c.running || c.realStartMs === null) {
    return c.pausedAtMinutes ?? c.initialMinutes
  }
  const realElapsedMs = Date.now() - c.realStartMs
  const modelElapsedMinutes = (realElapsedMs / 60000) * c.accelerator
  const total = (c.initialMinutes + modelElapsedMinutes) % (24 * 60)
  return total < 0 ? total + 24 * 60 : total
}

// ─── Automatic midnight day switch ─────────────────────────────────────────────
// See state.autoMidnightReset / performAutomaticMidnightReset. Tracks the last polled model
// time so a continuous forward tick through 00:00 can be distinguished from an explicit manual
// time set (which immediately re-syncs this baseline via syncMidnightResetBaseline()).
let lastModelMinutesForMidnightCheck = null

function syncMidnightResetBaseline() {
  lastModelMinutesForMidnightCheck = getCurrentModelMinutes()
}

function checkAutoMidnightReset(io) {
  if (!state.autoMidnightReset || !state.clock.running) {
    lastModelMinutesForMidnightCheck = null
    return
  }
  const current = getCurrentModelMinutes()
  if (lastModelMinutesForMidnightCheck === null) {
    lastModelMinutesForMidnightCheck = current
    return
  }
  // A continuous tick through midnight shows up as the sampled value dropping by nearly a full
  // day (e.g. 23:59 → 00:01); anything smaller is a backward time change within the same day,
  // not a midnight crossing.
  if (current < lastModelMinutesForMidnightCheck && (lastModelMinutesForMidnightCheck - current) > (24 * 60 - 10)) {
    performAutomaticMidnightReset(io)
  }
  lastModelMinutesForMidnightCheck = current
}

/** Format model minutes as HH:MM string. Always truncates (floors) the seconds component
 *  to "00" rather than rounding, so the displayed minute only advances once the full
 *  model-minute has elapsed — matching minutesToHHMM() on the frontend. */
function formatModelTime(minutes) {
  const total = Math.floor(((minutes % (24 * 60)) + 24 * 60) % (24 * 60))
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}


function broadcastClock(io) {
  const c = state.clock
  io.emit('clock:updated', {
    initialMinutes: c.initialMinutes,
    accelerator: c.accelerator,
    running: c.running,
    realStartMs: c.realStartMs,
    pausedAtMinutes: c.pausedAtMinutes,
    serverNowMs: Date.now(),
  })
}

// ─── TimeKeeper / MRclock UDP multicast ───────────────────────────────────────
const dgram = require('dgram')

let tkClientSocket = null   // UDP socket in client (listener) mode
let tkServerSocket = null   // UDP socket in server (broadcaster) mode
let tkServerTimer = null    // setInterval for broadcasting

/** Parse a Cafebahn binary packet — returns { running, millis, factor } or null */
function parseCafebahn(buf) {
  try {
    if (buf.length < 19) return null
    const version = buf.readInt16BE(0)
    if (version !== 1) return null
    const hi = buf.readUInt32BE(2)
    const lo = buf.readUInt32BE(6)
    const millis = hi * 0x100000000 + lo
    const factor = buf.readDoubleBE(10)
    const running = buf[18] !== 0
    return { millis, factor, running }
  } catch { return null }
}

/** Parse an MRclock text packet — returns { running, clock, speed } or null */
function parseMRclock(buf) {
  try {
    const text = buf.toString('utf8')
    if (!text.startsWith('fastclock')) return null
    const fields = {}
    for (const line of text.split(/\r?\n/)) {
      const eq = line.indexOf('=')
      if (eq > 0) fields[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
    }
    const running = fields.active === 'yes' || fields.active === '1'
    const clock = fields.clock || null   // HH:MM:SS
    const speed = parseFloat(fields.speed) || 1
    return { running, clock, speed }
  } catch { return null }
}

/** Apply received model time to state.clock and broadcast to clients */
function applyExternalTime(io, running, minutesFromMidnight, factor) {
  const c = state.clock
  if (running) {
    c.initialMinutes = minutesFromMidnight
    c.pausedAtMinutes = minutesFromMidnight
    c.accelerator = Math.round(factor * 2) / 2 || 1  // round to nearest 0.5
    c.running = true
    c.realStartMs = Date.now()
  } else {
    c.pausedAtMinutes = minutesFromMidnight
    c.initialMinutes = minutesFromMidnight
    c.running = false
    c.realStartMs = null
  }
  broadcastClock(io)
}

/** Build a Cafebahn binary packet from current state */
function buildCafebahn() {
  const mins = getCurrentModelMinutes()
  const millis = BigInt(Math.round(mins * 60000))
  const factor = state.clock.accelerator
  const running = state.clock.running
  const buf = Buffer.alloc(19)
  buf.writeInt16BE(1, 0)
  const hi = Number(millis >> 32n)
  const lo = Number(millis & 0xFFFFFFFFn)
  buf.writeUInt32BE(hi, 2)
  buf.writeUInt32BE(lo, 6)
  buf.writeDoubleBE(factor, 10)
  buf[18] = running ? 1 : 0
  return buf
}

/** Build an MRclock text packet from current state */
function buildMRclock() {
  const mins = getCurrentModelMinutes()
  const h = Math.floor(mins / 60) % 24
  const m = Math.floor(mins) % 60
  const s = 0
  const clock = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
  const speed = String(Math.round(state.clock.accelerator)).padStart(2, '0')
  const active = state.clock.running ? 'yes' : 'no'
  const lines = [
    'fastclock',
    'version=2',
    'name=DD-MB',
    `active=${active}`,
    `speed=${speed}`,
    `clock=${clock}`,
    '',
  ]
  return Buffer.from(lines.join('\r\n'), 'utf8')
}

function stopTKClient() {
  if (tkClientSocket) {
    try { tkClientSocket.close() } catch {}
    tkClientSocket = null
  }
}

function stopTKServer() {
  if (tkServerTimer) { clearInterval(tkServerTimer); tkServerTimer = null }
  if (tkServerSocket) {
    try { tkServerSocket.close() } catch {}
    tkServerSocket = null
  }
}

function startTKClient(io) {
  stopTKClient()
  const { protocol, address, port } = state.timekeeper
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true })
  tkClientSocket = sock
  sock.on('error', e => console.error('TK client error:', e.message))
  sock.on('message', (buf) => {
    if (protocol === 'cafebahn') {
      const d = parseCafebahn(buf)
      if (!d) return
      const mins = (d.millis / 60000) % (24 * 60)
      applyExternalTime(io, d.running, mins, d.factor)
    } else {
      const d = parseMRclock(buf)
      if (!d || !d.clock) return
      const parts = d.clock.split(':').map(Number)
      const mins = parts[0] * 60 + parts[1] + (parts[2] || 0) / 60
      applyExternalTime(io, d.running, mins, d.speed)
    }
  })
  sock.bind(port, () => {
    try {
      sock.setMulticastLoopback(true)
      sock.addMembership(address)
    } catch (e) {
      console.error('TK client addMembership failed:', e.message)
    }
    console.log(`TimeKeeper client listening on ${address}:${port} [${protocol}]`)
  })
}

function startTKServer(io) {
  stopTKServer()
  const { protocol, address, port, interval } = state.timekeeper
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true })
  tkServerSocket = sock
  sock.on('error', e => console.error('TK send error:', e.message))
  sock.bind(() => {
    try {
      sock.setMulticastTTL(4)
      sock.setMulticastLoopback(true)
    } catch {}
    console.log(`TimeKeeper server broadcasting to ${address}:${port} [${protocol}] every ${interval}ms`)
    // Start timer only after socket is bound and multicast options set
    tkServerTimer = setInterval(() => {
      const buf = protocol === 'cafebahn' ? buildCafebahn() : buildMRclock()
      sock.send(buf, 0, buf.length, port, address, e => {
        if (e) console.error('TK send error:', e.message)
      })
    }, interval || 10000)
  })
}

function applyTimekeeperMode(io) {
  stopTKClient()
  stopTKServer()
  const { mode } = state.timekeeper
  if (mode === 'client') startTKClient(io)
  else if (mode === 'server') startTKServer(io)
}


// ─── Timetable parser ─────────────────────────────────────────────────────────
function normalizeStationId(name) {
  return name.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/á/g, 'a').replace(/č/g, 'c').replace(/ď/g, 'd').replace(/é/g, 'e')
    .replace(/ě/g, 'e').replace(/í/g, 'i').replace(/ň/g, 'n').replace(/ó/g, 'o')
    .replace(/ř/g, 'r').replace(/š/g, 's').replace(/ť/g, 't').replace(/ú/g, 'u')
    .replace(/ů/g, 'u').replace(/ý/g, 'y').replace(/ž/g, 'z')
    .replace(/[^a-z0-9]/g, '')
}

/**
 * Resolve a neighbor abbreviation (e.g. "Kob", "Hod", "KAR") to a real station ID
 * using: manual shortcutMap → exact → prefix → contains matching against loaded station IDs.
 */
function resolveNeighborId(neighborName, stations) {
  if (!neighborName) return null
  // Manual override takes priority
  if (state.shortcutMap[neighborName]) return state.shortcutMap[neighborName]
  const norm = normalizeStationId(neighborName)
  if (!norm) return null
  if (state.shortcutMap[norm]) return state.shortcutMap[norm]
  if (stations[norm]) return norm                        // exact match
  for (const id of Object.keys(stations)) {
    if (id.startsWith(norm)) return id                  // prefix match
  }
  for (const id of Object.keys(stations)) {
    if (id.includes(norm)) return id                    // contains match
  }
  return norm // fallback — use normalized abbrev (neighbor station may not be in layout)
}

function isHiddenStation(stationId) {
  return !!(state.layout?.stations[stationId]?.hiddenStation)
}

function isSimplifiedStation(stationId) {
  return !!(state.layout?.stations[stationId]?.hiddenSimplified)
}

/**
 * Derives which block slot (0-indexed) a train occupies at a simplified station, for a section
 * with `slotCount` parallel block tracks. Slot is encoded in `ts.track` ("1".."N") whenever the
 * section has more than one slot (see the `slotCount > 1` assignment in the offer handler); for
 * single-slot sections every train is treated as slot 0 regardless of `ts.track` (which may hold
 * a dispatcher-assigned custom track number instead).
 */
// Parses a "HH:MM"/"HH.MM"/"HH,MM" train time string into minutes-since-midnight for sorting.
// Mirrors src/frontend/src/utils/trainSort.js timeToMinutes() — kept separate since the backend
// is CommonJS and the frontend util is an ES module.
function timeToMinutes(t) {
  if (!t) return 9999
  const str = String(t).trim()
  const sep = str.includes(':') ? ':' : (str.includes('.') ? '.' : ',')
  const parts = str.split(sep)
  const h = parseInt(parts[0] || '0', 10)
  const m = parseInt((parts[1] || '00').padStart(2, '0'), 10)
  return h * 60 + m
}

// Used by the public departure board: resolves a raw station reference (abbreviation or ID) to
// its full display name, but ONLY if it genuinely matches a station in the loaded layout —
// unlike resolveNeighborId(), this returns null on no match instead of falling back to the
// normalized raw text, so free-text values (e.g. an end-station name imported from a timetable
// that isn't itself a dispatch station) can be told apart from real station abbreviations/IDs
// and displayed as-is by the caller.
function resolveStationNameIfKnown(raw, stations) {
  if (!raw) return null
  const id = resolveNeighborId(raw, stations)
  return (id && stations[id]) ? stations[id].name : null
}

// Used by the public departure board (below): a train is considered gone from a specific
// station's board only once it's globally done, or has actually departed FROM that exact
// station. `ts.lastStation` is set to the departing station at the moment of real departure
// (see the `train:depart`/terminus handler, which sets `ts.lastStation = stationId` right when
// `status` becomes 'departed'/'done') — so this stays true for the whole time a train is merely
// sitting/active at an earlier station on its route and hasn't been offered onward yet (e.g. a
// train activated at a neighboring station must keep showing on this station's board until it
// actually leaves this station, not merely because it's "arrived" somewhere else already).
function isTrainDoneForStation(ts, stationId) {
  if (!ts) return false
  if (ts.done || ts.status === 'done') return true
  if (ts.lastStation === stationId) return true
  return false
}

function tsBlockSlot(ts, slotCount) {
  if (!slotCount || slotCount <= 1) return 0
  const n = parseInt(ts?.track, 10)
  return (Number.isFinite(n) && n >= 1 && n <= slotCount) ? n - 1 : 0
}

/**
 * Returns the sitting (not-in-transit) train occupying a specific block slot at a simplified
 * station, if any. A "sitting" train is one that is at the station but NOT yet committed to the
 * outgoing block (i.e. status is 'arrived' or 'offered' with no accepted response yet).
 * These trains can be bumped to make room for an incoming offer on the SAME slot; trains sitting
 * in other slots (parallel block tracks) are left untouched.
 */
function getSimplifiedSittingTrain(stationId, slot, slotCount, excludeTrainKey) {
  return Object.entries(state.trainStates).find(([key, ts]) =>
    key !== excludeTrainKey &&
    ts.active && !ts.done &&
    ts.stationId === stationId &&
    tsBlockSlot(ts, slotCount) === slot &&
    (ts.status === 'arrived' || ts.status === 'offered')
  ) || null
}

/**
 * Returns true if a specific block slot at a simplified station is TRULY in transit (physically
 * occupied), i.e. a train is accepted/departed outbound OR already en route inbound on that slot.
 * A sitting train (arrived/offered) does NOT count as "in transit". Other slots (parallel block
 * tracks) are independent and do not affect this check.
 */
function isSimplifiedBlockInTransit(stationId, slot, slotCount, excludeTrainKey) {
  return Object.entries(state.trainStates).some(([key, ts]) =>
    key !== excludeTrainKey &&
    ts.active && !ts.done &&
    tsBlockSlot(ts, slotCount) === slot && (
      // Outbound: train at this station already accepted or departed — block physically occupied
      (ts.stationId === stationId && (ts.status === 'accepted' || ts.status === 'departed')) ||
      // Inbound: a train from another station is already accepted/en-route to here
      (ts.acceptedBy === stationId && ts.stationId !== stationId)
    )
  )
}

/** Compute route block key for a given neighbor and slot index (0 = default/single) */
function getBlockKey(neighborId, slot) {
  return (slot > 0) ? `${neighborId}|${slot}` : neighborId
}

// Auto-expire a train that entered a hidden station: after N minutes, simulate arrival then mark done
function scheduleHiddenExpire(io, trainKey, delayMs = 3 * 60 * 1000) {
  setTimeout(() => {
    const ts = state.trainStates[trainKey]
    if (!ts || ts.done) return
    const departedFrom = ts.lastStation          // station that confirmed departure toward hidden
    const hiddenStationId = ts.blockNeighborId || ts.acceptedBy // the hidden destination station

    // Simulate arrival at the hidden station before marking done.
    // This ensures "Currently at" shows the hidden station (not the departure station)
    // and the inbound route block is cleared using the correct slot key.
    ts.stationId = hiddenStationId || ts.stationId
    ts.lastStation = departedFrom

    ts.status = 'done'
    ts.done = true
    ts.active = false

    // Clear route block using stored blockKey (handles multi-slot); fall back to unkeyed clear
    const bKey = ts.blockKey
    const bNeighbor = ts.blockNeighborId
    if (bKey && bNeighbor) {
      clearRouteBlockKeyed(departedFrom, bNeighbor, bKey, ts.trainId)
    } else if (departedFrom && hiddenStationId) {
      clearRouteBlock(departedFrom, hiddenStationId, ts.trainId)
    }
    ts.blockKey = null
    ts.blockNeighborId = null

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    addLogEntry(io, { stationId: departedFrom || ts.stationId, trainId: ts.trainId, from: departedFrom, to: hiddenStationId, status: 'done' })
  }, delayMs)
}

function normalizeTrainKey(trainId) {
  return trainId.replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/, '')
}

// Parses the "next train" (same physical consist/locomotive) referenced in a train's free-text
// `notes` field, used by the "Automatic train assignment" feature. Notes are translated and may
// contain several labeled parts (loco info, wagon/consist info, ...) but every part that refers
// to a follow-on train uses the same shape: "<label> <connector word> <nextTrainId> (<depTime>)
// [, ...]" — e.g. "HV: HV_PN6 na Pn 42001 (0:41), Souprava: PN_MIX2 na Pn 42001 (0:41)" (Czech
// "na" ≈ English "to" ≈ other languages' equivalent). The connector word itself is NOT matched —
// it varies by language and we'd otherwise need to maintain a translation list — instead we
// recognize the train ID itself by its shape (a short letter class code + a number, e.g. "Pn
// 42001", "R 503", "TP1") sitting directly in front of the "(<depTime>)" parenthetical.
function parseNextTrainFromNotes(notes) {
  if (!notes) return null
  const match = /(\p{L}{1,6}\s?\d+)\s*\(([^)]+)\)/u.exec(notes)
  if (!match) return null
  const trainId = match[1].trim()
  const depTime = match[2].trim()
  if (!trainId || !depTime) return null
  return { trainId, depTime }
}

// Normalizes "H:MM"/"HH:MM" time strings (e.g. "0:41" vs "00:41") for comparison purposes only.
function normalizeTimeStr(value) {
  return (value || '').trim().split(':').map(part => String(parseInt(part, 10) || 0)).join(':')
}

// Normalizes a display train ID for comparison (case/whitespace-insensitive) — notes reference
// the train by its human-readable trainId text (e.g. "Pn 42001"), not the internal layout key.
function normalizeTrainIdText(value) {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase()
}

// Looks up (and consumes) a pending "Automatic train assignment" entry for this train being
// added at this station — see parseNextTrainFromNotes / train:remove. Returns the track to use,
// or null if there's no matching pending assignment.
function consumePendingAutoAssignment(stationId, train) {
  const pending = state.pendingAutoAssignments[stationId]
  if (!pending || pending.length === 0) return null
  const trainId = normalizeTrainIdText(train.trainId)
  const depTime = normalizeTimeStr(train.depTime)
  const idx = pending.findIndex(p => p.trainId === trainId && p.depTime === depTime)
  if (idx === -1) return null
  const [entry] = pending.splice(idx, 1)
  if (pending.length === 0) delete state.pendingAutoAssignments[stationId]
  return entry.track
}

// Records a pending "Automatic train assignment" entry for a train that has just permanently
// ended its circulation at its own terminus (whether via train:remove or the terminus
// "end circulation" path of train:departureConfirmed) — see parseNextTrainFromNotes /
// consumePendingAutoAssignment. If its notes reference a follow-on train (same loco/consist),
// that train's track is pre-assigned to match this one's actual track, ready for the moment
// it's added at this same station.
function recordPendingAutoAssignment(io, stationId, layoutTrain, ts) {
  const nextTrain = parseNextTrainFromNotes(layoutTrain?.notes)
  if (!nextTrain) return
  const track = ts.track || layoutTrain?.platform || ''
  if (!track) return
  const trainId = normalizeTrainIdText(nextTrain.trainId)
  const depTime = normalizeTimeStr(nextTrain.depTime)

  // If the follow-on train is already present in this station's layout (the normal case — same
  // station, fresh origin leg) and not already active elsewhere, add it to the layout immediately
  // with the inherited track, rather than merely queuing the assignment for a later manual add.
  const station = state.layout?.stations[stationId]
  const candidate = station?.trains.find(t =>
    normalizeTrainIdText(t.trainId) === trainId &&
    normalizeTimeStr(t.depTime) === depTime &&
    !state.trainStates[t.id]?.active)
  if (candidate) {
    addTrainToStation(io, stationId, candidate.id, { autoTrack: track })
    return
  }

  // Fallback: train not found/available yet at this moment — queue it so a later manual
  // "Add" (or a subsequent train:add once it becomes available) still picks up the track.
  state.pendingAutoAssignments[stationId] = state.pendingAutoAssignments[stationId] || []
  state.pendingAutoAssignments[stationId].push({ trainId, depTime, track })
}

// Adds a train to a station's active layout — shared by the manual train:add action and the
// "Automatic train assignment" auto-add path (see recordPendingAutoAssignment). `autoTrack`, when
// given, overrides the usual pending-assignment/default-platform track resolution.
function addTrainToStation(io, stationId, trainKey, { autoTrack } = {}) {
  const station = state.layout?.stations[stationId]
  if (!station) return false
  const train = station.trains.find(t => t.id === trainKey)
  if (!train) return false
  // Prevent double-add
  if (state.trainStates[trainKey]?.active) return false

  // If train's origin is a hidden station, create it as an incoming offer from that station
  const prevStationId = resolveNeighborId(train.prevStation, state.layout.stations)
  if (prevStationId && isHiddenStation(prevStationId)) {
    const trainState = {
      trainKey,
      trainId: train.trainId,
      stationId: prevStationId,   // owned by hidden origin
      status: 'offered',
      lastStation: prevStationId,
      track: autoTrack || train.platform,
      offeredTo: stationId,
      offeredFrom: prevStationId,
      acceptedBy: null,
      active: true,
      done: false,
    }
    state.trainStates[trainKey] = trainState
    // Set route block between hidden station and target station.
    // Key from A's perspective = stationId (accepting station); store block metadata on ts
    // so accept and arrival handlers can find the right keys without recomputing.
    trainState.blockKey = stationId
    trainState.blockNeighborId = stationId
    updateRouteBlock(prevStationId, stationId, { trainId: train.trainId, status: 'offered', fromStationId: prevStationId })
    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState })
    io.to(`station:${stationId}`).emit('train:incomingOffer', {
      trainKey,
      trainId: train.trainId,
      fromStation: prevStationId,
      fromName: state.layout.stations[prevStationId]?.name || prevStationId,
    })
    addLogEntry(io, { stationId: prevStationId, trainId: train.trainId, from: prevStationId, to: stationId, status: 'offered' })
    return true
  }

  const trainState = {
    trainKey,
    trainId: train.trainId,
    stationId,
    status: 'arrived', // always arrived when added — dispatcher can offer forward
    // Only set lastStation when the train genuinely came from a previous station. Falling back
    // to `stationId` here (the station it's just been added TO) would make
    // isTrainDoneForStation() immediately treat it as "done"/departed from this very station —
    // hiding it from both the departure board and the Dashboard's own controls right after add.
    lastStation: train.prevStation || null,
    track: autoTrack || consumePendingAutoAssignment(stationId, train) || train.platform,
    offeredTo: null,
    offeredFrom: null,
    acceptedBy: null,
    active: true,
    done: false,
  }
  state.trainStates[trainKey] = trainState
  saveState()
  io.emit('train:updated', { trainId: trainKey, trainState })
  addLogEntry(io, {
    stationId,
    trainId: train.trainId,
    from: resolveNeighborId(train.prevStation, state.layout.stations) || stationId,
    to: resolveNeighborId(train.nextStation, state.layout.stations) || '',
    status: 'arrived',
  })
  return true
}

// Each station's `trains` array is keyed by normalizeTrainKey(trainId) globally across the whole
// layout (see normalizeTrainKey usage above) — two rows for the same train number at the same
// station (e.g. two separate runs of "R 503" through Mutěnice at different times) collapse onto
// the same id, so only one of them is ever reachable via `station.trains.find(t => t.id === key)`
// and `trainStates[key]` can only track one of them at a time. This silently breaks dispatch
// (wrong arrival/departure time, wrong neighbor, offers routed to the wrong run) instead of
// failing loudly, so reject such layouts at import time instead.
//
// Checks every station (not just the first offending one) so a single import attempt reports
// all duplicate train IDs in the whole layout at once.
function validateLayoutTrains(layout) {
  const duplicateIds = new Set() // normalized id -> dedup across stations, keep raw trainId for display
  const idToTrainId = new Map()
  for (const station of Object.values(layout.stations || {})) {
    const seen = new Set()
    for (const tr of station.trains || []) {
      if (seen.has(tr.id)) {
        duplicateIds.add(tr.id)
        idToTrainId.set(tr.id, tr.trainId)
      }
      seen.add(tr.id)
    }
  }
  if (duplicateIds.size > 0) {
    const names = [...duplicateIds].map(id => idToTrainId.get(id))
    const err = new Error(`Duplicate trains: ${names.join(', ')}`)
    err.isLayoutValidationError = true // expected/user-facing — logged without a stack trace
    throw err
  }
  return layout
}

function sanitizeSoundFilename(filename) {
  const translit = {
    ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss',
    Ä: 'Ae', Ö: 'Oe', Ü: 'Ue',
  }
  const ext = path.extname(filename)
  const base = path.basename(filename, ext)
  const sanitizePart = (value, allowDot = false) => value
    .replace(/[ÄÖÜäöüß]/g, ch => translit[ch] || ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-')
    .replace(allowDot ? /[^a-zA-Z0-9.-]/g : /[^a-zA-Z0-9-]/g, '')

  const safeBase = sanitizePart(base)
  const safeExt = sanitizePart(ext, true)
  return `${safeBase}${safeExt}`
}

function parseTimetableFile(filename, content) {
  const stationName = filename.replace(/\.txt$/i, '')
  const trains = []
  const neighborSet = new Set()
  const lines = content.split('\n')
  for (const raw of lines) {
    const line = raw.replace(/\r$/, '')
    if (!line.trim()) continue
    const cols = line.split('\t')
    const arrTime = (cols[0] || '').trim()
    const depTime = (cols[1] || '').trim()
    const trainId = (cols[2] || '').trim()
    if (!trainId) continue
    const platform = (cols[5] || '').trim()
    const prevStation = (cols[6] || '').trim()
    const nextStation = (cols[7] || '').trim()
    const freightIds = (cols[8] || '').trim()
    const locoId = (cols[9] || '').trim()

    if (prevStation) neighborSet.add(prevStation)
    if (nextStation) neighborSet.add(nextStation)

    trains.push({
      id: normalizeTrainKey(trainId), // global key — same train ID across all stations
      trainId,
      arrTime,
      depTime,
      platform,
      prevStation,
      nextStation,
      freightIds,
      locoId,
    })
  }
  const neighbors = [...neighborSet].sort()
  return { stationName, trains, neighbors }
}

function buildLayoutFromCsvZip(zipBuffer) {
  const zip = new AdmZip(zipBuffer)
  const entries = zip.getEntries()
  const stations = {}
  const normalizeCsvField = value => (value || '').trim()

  for (const entry of entries) {
    if (entry.isDirectory) continue
    const filename = path.basename(entry.entryName)
    if (!filename.toLowerCase().endsWith('.csv')) continue

    const content = entry.getData().toString('utf8').replace(/^\uFEFF/, '')
    const lines = content.split('\n').map(line => line.replace(/\r$/, ''))
    const stationName = normalizeCsvField((lines[0] || '').replace(/^\uFEFF/, ''))
    if (!stationName) continue

    const trains = []
    const neighborSet = new Set()
    const platformSet = new Set()

    for (const rawLine of lines.slice(2)) {
      if (!rawLine.trim()) continue
      const cols = rawLine.split(';')
      const trainId = normalizeCsvField(cols[0])
      if (!trainId) continue

      const prevStation = normalizeCsvField(cols[1])
      const arrTime = normalizeCsvField(cols[2])
      const platform = normalizeCsvField(cols[3])
      const depTime = normalizeCsvField(cols[4])
      const nextStation = normalizeCsvField(cols[5])
      const endStation = normalizeCsvField(cols[6])
      const rawNotes = normalizeCsvField(cols.slice(7).join(';'))
      // Strip all [...] blocks; if nothing meaningful remains, discard
      const notes = rawNotes.replace(/\[[^\]]*\]/g, '').replace(/^[\s,;]+|[\s,;]+$/g, '').replace(/,\s*,/g, ',').trim()

      if (prevStation) neighborSet.add(prevStation)
      if (nextStation) neighborSet.add(nextStation)
      if (platform) platformSet.add(platform)

      trains.push({
        id: normalizeTrainKey(trainId),
        trainId,
        arrTime,
        depTime,
        platform,
        prevStation,
        nextStation,
        endStation,
        freightIds: '',
        locoId: '',
        notes,
      })
    }

    const id = normalizeStationId(stationName)
    stations[id] = {
      id,
      name: stationName,
      left: [...neighborSet].sort(),
      right: [],
      phone: '',
      phoneFontSize: 'text-base',
      alertSound: '',
      tracks: [...platformSet].sort().join(';'),
      trains,
    }
  }

  return validateLayoutTrains({ id: uuidv4(), stations, infoBoxes: {} })
}

function buildLayoutFromZip(zipBuffer) {
  const zip = new AdmZip(zipBuffer)
  const entries = zip.getEntries()
  const hasCsvEntries = entries.some(entry => !entry.isDirectory && path.basename(entry.entryName).toLowerCase().endsWith('.csv'))
  if (hasCsvEntries) return buildLayoutFromCsvZip(zipBuffer)

  const stations = {}
  for (const entry of entries) {
    if (entry.isDirectory) continue
    const filename = path.basename(entry.entryName)
    if (!filename.toLowerCase().endsWith('.txt')) continue
    const content = entry.getData().toString('utf8')
    const { stationName, trains, neighbors } = parseTimetableFile(filename, content)
    const id = normalizeStationId(stationName)
    stations[id] = {
      id,
      name: stationName,
      left: neighbors,  // all detected neighbors start on left; admin can move to right
      right: [],
      phone: '',
      phoneFontSize: 'text-base',
      alertSound: '',
      trains,
    }
  }
  return validateLayoutTrains({ id: uuidv4(), stations, infoBoxes: {} })
}

function buildInitialRouteBlocks(layout) {
  const blocks = {}
  for (const [id, station] of Object.entries(layout.stations)) {
    blocks[id] = {}
    for (const nb of [...(station.left || []), ...(station.right || [])]) {
      const nbId = resolveNeighborId(nb, layout.stations)
      if (!nbId) continue
      const slotCount = (station.blockSlots || {})[nbId] || 1
      for (let s = 0; s < slotCount; s++) {
        const key = getBlockKey(nbId, s)
        blocks[id][key] = []
      }
    }
  }
  return blocks
}

// Apply persisted station config (left/right/phone/phoneFontSize/alertSound) on top of a fresh layout
function applyStationConfig(layout) {
  for (const st of Object.values(layout.stations || {})) {
    if (st.alertSound === undefined) st.alertSound = ''
  }
  for (const [sid, cfg] of Object.entries(state.stationConfig)) {
    if (!layout.stations[sid]) continue
    const st = layout.stations[sid]
    if (cfg.left !== undefined) st.left = cfg.left
    if (cfg.right !== undefined) st.right = cfg.right
    if (cfg.phone !== undefined) st.phone = cfg.phone
    if (cfg.phoneFontSize !== undefined) st.phoneFontSize = cfg.phoneFontSize
    if (cfg.alertSound !== undefined) st.alertSound = cfg.alertSound
    if (cfg.tracks !== undefined) st.tracks = cfg.tracks
    if (cfg.hiddenStation !== undefined) st.hiddenStation = cfg.hiddenStation
    if (cfg.hiddenTimeout !== undefined) st.hiddenTimeout = cfg.hiddenTimeout
    if (cfg.hiddenSimplified !== undefined) st.hiddenSimplified = cfg.hiddenSimplified
    if (cfg.blockSlots !== undefined) st.blockSlots = cfg.blockSlots
    if (cfg.defaultBlockSlot !== undefined) st.defaultBlockSlot = cfg.defaultBlockSlot
  }
}

// ─── Log helper ───────────────────────────────────────────────────────────────
function addLogEntry(io, { stationId, trainId, from, to, status }) {
  const entry = {
    id: uuidv4(),
    ts: formatModelTime(getCurrentModelMinutes()),
    stationId,
    trainId,
    from: from || '',
    to: to || '',
    status,
  }
  state.globalLog.unshift(entry)
  if (state.globalLog.length > 1000) state.globalLog.length = 1000
  io.emit('log:entry', entry)
  return entry
}

function buildTimetableViewerHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>MB-DD Timetable</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #ffffff; color: #111827; font-family: system-ui, sans-serif; height: 100vh; display: flex; flex-direction: column; }
:root { --now-line-color: #7c3aed; --station-hl-color: #16a34a; }
#toolbar { background: #f3f4f6; border-bottom: 1px solid #d1d5db; padding: 8px 12px; display: flex; align-items: center; gap: 10px; flex-shrink: 0; flex-wrap: wrap; }
#toolbar label { font-size: 13px; color: #6b7280; }
#file-select { background: #ffffff; color: #111827; border: 1px solid #d1d5db; border-radius: 6px; padding: 4px 8px; font-size: 13px; cursor: pointer; }
#highlight-badge { background: #fef08a; color: #78350f; border: 1px solid #fbbf24; border-radius: 4px; padding: 2px 8px; font-size: 12px; font-weight: 600; display: none; }
#clear-btn { background: #ffffff; color: #6b7280; border: 1px solid #d1d5db; border-radius: 6px; padding: 4px 8px; font-size: 12px; cursor: pointer; }
#clear-btn:hover { background: #f3f4f6; color: #374151; }
#now-btn { background: #ffffff; color: #6b7280; border: 1px solid #d1d5db; border-radius: 6px; padding: 4px 8px; font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 4px; }
#now-btn:hover { background: #f3f4f6; color: #374151; }
#now-btn.active { background: #7c3aed; color: #ffffff; border-color: #7c3aed; }
#now-btn.active:hover { background: #6d28d9; border-color: #6d28d9; }
#settings-btn { background: #ffffff; color: #6b7280; border: 1px solid #d1d5db; border-radius: 6px; padding: 4px 8px; font-size: 12px; cursor: pointer; }
#settings-btn:hover { background: #f3f4f6; color: #374151; }
#settings-btn.open { background: #e0e7ff; color: #3730a3; border-color: #a5b4fc; }
#settings-panel { display: none; width: 100%; background: #f9fafb; border-top: 1px solid #e5e7eb; padding: 8px 12px; flex-shrink: 0; gap: 16px; flex-wrap: wrap; align-items: center; }
#settings-panel.open { display: flex; }
.settings-group { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #374151; }
.settings-group input[type="color"] { width: 28px; height: 24px; border: 1px solid #d1d5db; border-radius: 4px; padding: 1px; cursor: pointer; background: none; }
.settings-group .reset-btn { background: none; border: none; cursor: pointer; color: #9ca3af; font-size: 14px; line-height: 1; padding: 1px 3px; border-radius: 3px; }
.settings-group .reset-btn:hover { color: #374151; background: #e5e7eb; }
.settings-group .sep { width: 1px; height: 16px; background: #d1d5db; margin: 0 4px; }
.settings-group label.toggle { display: flex; align-items: center; gap: 4px; cursor: pointer; color: #6b7280; }
.settings-group label.toggle input { cursor: pointer; accent-color: #16a34a; }
#svg-container { flex: 1; overflow: auto; padding: 16px; background: #ffffff; }
#svg-container svg { height: auto; display: block; }
#scale-slider { width: 120px; accent-color: #4b5563; cursor: pointer; }
#scale-label { font-size: 12px; color: #6b7280; min-width: 38px; }
.mb-hl, .mb-hl * { stroke: #4ade80 !important; stroke-width: 3px !important; }
.mb-hl text, .mb-hl tspan, .mb-hl text *, .mb-hl tspan *, text.mb-hl, tspan.mb-hl { fill: #16a34a !important; font-weight: bold !important; stroke: none !important; }
line.mb-hl { stroke: #4ade80 !important; stroke-width: 3px !important; }
.mb-station-hl { stroke: var(--station-hl-color) !important; stroke-width: 2.5px !important; stroke-dasharray: none !important; }
text.mb-station-name { fill: var(--station-hl-color) !important; font-weight: bold !important; }
line#mb-now-line { stroke: var(--now-line-color) !important; }
#no-file { color: #9ca3af; text-align: center; margin-top: 60px; font-size: 14px; }
#model-clock { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; color: #7c3aed; background: #f3e8ff; border: 1px solid #c4b5fd; border-radius: 6px; padding: 3px 10px; letter-spacing: 0.05em; display: none; }
</style>
</head>
<body>
<div id="toolbar">
  <label for="file-select">Timetable:</label>
  <select id="file-select"><option value=""></option></select>
  <label for="scale-slider">Zoom:</label>
  <input id="scale-slider" type="range" min="50" max="800" value="100" step="10">
  <span id="scale-label">100%</span>
  <span id="highlight-badge"></span>
  <button id="clear-btn" style="display:none">Clear highlight</button>
  <button id="now-btn" title="Show / hide time marker on timetable">Time Marker</button>
  <button id="settings-btn" title="Colour settings">⚙ Colours</button>
  <span id="model-clock" title="Current model time"></span>
</div>
<div id="settings-panel">
  <div class="settings-group">
    <span>Time Marker:</span>
    <input type="color" id="marker-color-pick" title="Time marker colour">
    <button class="reset-btn" id="marker-reset" title="Reset to default">↺</button>
  </div>
  <div class="settings-group sep"></div>
  <div class="settings-group">
    <label class="toggle"><input type="checkbox" id="station-enabled" checked> Station highlight</label>
    <input type="color" id="station-color-pick" title="Station highlight colour">
    <button class="reset-btn" id="station-reset" title="Reset to default">↺</button>
  </div>
</div>
<div id="svg-container"><p id="no-file"></p></div>
<script>
const params = new URLSearchParams(location.search);
const initFile    = params.get('file') || '';
const initHL      = params.get('highlight') || '';
const initStation = params.get('station') || '';
const uiLang      = (params.get('lang') || 'EN').toUpperCase();

// ── Translations ────────────────────────────────────────────────────────────────
const TT_I18N = {
  CZ: {
    lbl_timetable: 'Jízdní řád:',
    lbl_loading: '-- Načítání --',
    lbl_zoom: 'Zoom:',
    btn_clear_highlight: 'Zrušit zvýraznění',
    btn_time_marker: 'Časová značka',
    title_time_marker: 'Zobrazit / skrýt časovou značku v jízdním řádu',
    btn_colours: '⚙ Barvy',
    title_colours: 'Nastavení barev',
    title_model_clock: 'Aktuální modelový čas',
    lbl_time_marker_color: 'Časová značka:',
    title_color_reset: 'Obnovit výchozí',
    lbl_station_highlight: 'Zvýraznění stanice',
    title_station_color: 'Barva zvýraznění stanice',
    msg_select_timetable: 'Vyberte jízdní řád výše.',
    msg_no_timetables: 'Žádné jízdní řády nebyly nahrány',
    msg_error_loading: 'Chyba při načítání seznamu',
  },
  SK: {
    lbl_timetable: 'Cestovný poriadok:',
    lbl_loading: '-- Načítavanie --',
    lbl_zoom: 'Zoom:',
    btn_clear_highlight: 'Zrušiť zvýraznenie',
    btn_time_marker: 'Časová značka',
    title_time_marker: 'Zobraziť / skryť časovú značku v cestovnom poriadku',
    btn_colours: '⚙ Farby',
    title_colours: 'Nastavenie farieb',
    title_model_clock: 'Aktuálny modelový čas',
    lbl_time_marker_color: 'Časová značka:',
    title_color_reset: 'Obnoviť predvolené',
    lbl_station_highlight: 'Zvýraznenie stanice',
    title_station_color: 'Farba zvýraznenia stanice',
    msg_select_timetable: 'Vyberte cestovný poriadok vyššie.',
    msg_no_timetables: 'Neboli nahrané žiadne cestovné poriadky',
    msg_error_loading: 'Chyba pri načítaní zoznamu',
  },
  PL: {
    lbl_timetable: 'Rozkład jazdy:',
    lbl_loading: '-- Wczytywanie --',
    lbl_zoom: 'Zoom:',
    btn_clear_highlight: 'Wyczyść zaznaczenie',
    btn_time_marker: 'Znacznik czasu',
    title_time_marker: 'Pokaż / ukryj znacznik czasu na rozkładzie',
    btn_colours: '⚙ Kolory',
    title_colours: 'Ustawienia kolorów',
    title_model_clock: 'Aktualny czas modelu',
    lbl_time_marker_color: 'Znacznik czasu:',
    title_color_reset: 'Przywróć domyślne',
    lbl_station_highlight: 'Podświetlenie stacji',
    title_station_color: 'Kolor podświetlenia stacji',
    msg_select_timetable: 'Wybierz rozkład jazdy powyżej.',
    msg_no_timetables: 'Nie przesłano żadnych rozkładów jazdy',
    msg_error_loading: 'Błąd ładowania listy',
  },
  DE: {
    lbl_timetable: 'Fahrplan:',
    lbl_loading: '-- Laden --',
    lbl_zoom: 'Zoom:',
    btn_clear_highlight: 'Markierung löschen',
    btn_time_marker: 'Zeitmarker',
    title_time_marker: 'Zeitmarker im Fahrplan anzeigen / ausblenden',
    btn_colours: '⚙ Farben',
    title_colours: 'Farbeinstellungen',
    title_model_clock: 'Aktuelle Modellzeit',
    lbl_time_marker_color: 'Zeitmarker:',
    title_color_reset: 'Standard wiederherstellen',
    lbl_station_highlight: 'Bahnhofsmarkierung',
    title_station_color: 'Farbe der Bahnhofsmarkierung',
    msg_select_timetable: 'Wählen Sie oben einen Fahrplan aus.',
    msg_no_timetables: 'Keine Fahrpläne hochgeladen',
    msg_error_loading: 'Fehler beim Laden der Liste',
  },
  HU: {
    lbl_timetable: 'Menetrend:',
    lbl_loading: '-- Betöltés --',
    lbl_zoom: 'Zoom:',
    btn_clear_highlight: 'Kiemelés törlése',
    btn_time_marker: 'Időjelző',
    title_time_marker: 'Időjelző megjelenítése / elrejtése a menetrendben',
    btn_colours: '⚙ Színek',
    title_colours: 'Színbeállítások',
    title_model_clock: 'Aktuális modell-idő',
    lbl_time_marker_color: 'Időjelző:',
    title_color_reset: 'Alapértelmezett visszaállítása',
    lbl_station_highlight: 'Állomás kiemelése',
    title_station_color: 'Állomáskiemelés színe',
    msg_select_timetable: 'Válasszon menetrendet fent.',
    msg_no_timetables: 'Nem töltöttek fel menetrendeket',
    msg_error_loading: 'Hiba a lista betöltésekor',
  },
  EN: {
    lbl_timetable: 'Timetable:',
    lbl_loading: '-- Loading --',
    lbl_zoom: 'Zoom:',
    btn_clear_highlight: 'Clear highlight',
    btn_time_marker: 'Time Marker',
    title_time_marker: 'Show / hide time marker on timetable',
    btn_colours: '⚙ Colours',
    title_colours: 'Colour settings',
    title_model_clock: 'Current model time',
    lbl_time_marker_color: 'Time Marker:',
    title_color_reset: 'Reset to default',
    lbl_station_highlight: 'Station highlight',
    title_station_color: 'Station highlight colour',
    msg_select_timetable: 'Select a timetable above.',
    msg_no_timetables: 'No timetables uploaded',
    msg_error_loading: 'Error loading list',
  },
};
const i18n = TT_I18N[uiLang] || TT_I18N.EN;

// Apply translations to static HTML elements
document.querySelector('label[for="file-select"]').textContent = i18n.lbl_timetable;
document.querySelector('label[for="scale-slider"]').textContent = i18n.lbl_zoom;
document.getElementById('clear-btn').textContent = i18n.btn_clear_highlight;
document.getElementById('now-btn').textContent = i18n.btn_time_marker;
document.getElementById('now-btn').title = i18n.title_time_marker;
document.getElementById('settings-btn').textContent = i18n.btn_colours;
document.getElementById('settings-btn').title = i18n.title_colours;
document.getElementById('model-clock').title = i18n.title_model_clock;
document.querySelector('#settings-panel .settings-group span').textContent = i18n.lbl_time_marker_color;
document.getElementById('marker-reset').title = i18n.title_color_reset;
document.getElementById('marker-color-pick').title = i18n.lbl_time_marker_color.replace(':', '');
document.querySelector('label.toggle').childNodes[1].textContent = ' ' + i18n.lbl_station_highlight;
document.getElementById('station-color-pick').title = i18n.title_station_color;
document.getElementById('station-reset').title = i18n.title_color_reset;
document.getElementById('no-file').textContent = i18n.msg_select_timetable;
document.querySelector('#file-select option').textContent = i18n.lbl_loading;

let currentFile    = '';
let currentStation = '';
let currentHL   = '';
let stationEnabled = true;
const fileSelect  = document.getElementById('file-select');
const badge       = document.getElementById('highlight-badge');
const clearBtn    = document.getElementById('clear-btn');
const container   = document.getElementById('svg-container');
const scaleSlider = document.getElementById('scale-slider');
const scaleLabel  = document.getElementById('scale-label');

// ── Colour settings ────────────────────────────────────────────────────────────
const DEFAULT_MARKER_COLOR  = '#7c3aed';
const DEFAULT_STATION_COLOR = '#16a34a';
const LS_MARKER  = 'mb_tt_marker_color';
const LS_STATION = 'mb_tt_station_color';
const LS_STATION_ON = 'mb_tt_station_enabled';

const markerColorPick  = document.getElementById('marker-color-pick');
const markerResetBtn   = document.getElementById('marker-reset');
const stationColorPick = document.getElementById('station-color-pick');
const stationResetBtn  = document.getElementById('station-reset');
const stationEnabledCb = document.getElementById('station-enabled');
const settingsBtn      = document.getElementById('settings-btn');
const settingsPanel    = document.getElementById('settings-panel');

function setCssVar(name, value) {
  document.documentElement.style.setProperty(name, value);
}

function applyMarkerColor(color) {
  setCssVar('--now-line-color', color);
  markerColorPick.value = color;
  markerResetBtn.style.visibility = color === DEFAULT_MARKER_COLOR ? 'hidden' : 'visible';
}

function applyStationColor(color) {
  setCssVar('--station-hl-color', color);
  stationColorPick.value = color;
  stationResetBtn.style.visibility = color === DEFAULT_STATION_COLOR ? 'hidden' : 'visible';
}

function applyStationEnabled(enabled) {
  stationEnabled = enabled;
  stationEnabledCb.checked = enabled;
  stationColorPick.disabled = !enabled;
  stationResetBtn.disabled  = !enabled;
  if (enabled) {
    if (currentStation) applyStationHighlight(currentStation);
  } else {
    clearStationHighlight();
  }
}

function initColourSettings() {
  const mc = localStorage.getItem(LS_MARKER)  || DEFAULT_MARKER_COLOR;
  const sc = localStorage.getItem(LS_STATION) || DEFAULT_STATION_COLOR;
  const se = localStorage.getItem(LS_STATION_ON) !== 'false';
  applyMarkerColor(mc);
  applyStationColor(sc);
  applyStationEnabled(se);
}

markerColorPick.addEventListener('input', e => {
  const c = e.target.value;
  applyMarkerColor(c);
  localStorage.setItem(LS_MARKER, c);
});
markerResetBtn.addEventListener('click', () => {
  applyMarkerColor(DEFAULT_MARKER_COLOR);
  localStorage.removeItem(LS_MARKER);
});
stationColorPick.addEventListener('input', e => {
  const c = e.target.value;
  applyStationColor(c);
  localStorage.setItem(LS_STATION, c);
});
stationResetBtn.addEventListener('click', () => {
  applyStationColor(DEFAULT_STATION_COLOR);
  localStorage.removeItem(LS_STATION);
});
stationEnabledCb.addEventListener('change', e => {
  const on = e.target.checked;
  applyStationEnabled(on);
  localStorage.setItem(LS_STATION_ON, on ? 'true' : 'false');
});
settingsBtn.addEventListener('click', () => {
  const open = settingsPanel.classList.toggle('open');
  settingsBtn.classList.toggle('open', open);
});

scaleSlider.addEventListener('input', () => { scaleLabel.textContent = scaleSlider.value + '%'; applyScale(); });

async function loadFileList() {
  try {
    const r = await fetch('/api/timetables');
    const data = await r.json();
    const files = data.files || [];
    fileSelect.innerHTML = files.length
      ? files.map(f => '<option value="'+escHtml(f)+'">'+escHtml(f)+'</option>').join('')
      : '<option value="">'+escHtml(i18n.msg_no_timetables)+'</option>';
    if (initFile && files.includes(initFile)) {
      fileSelect.value = initFile;
    }
    if (!fileSelect.value && files.length) fileSelect.value = files[0];
    if (fileSelect.value) loadSVG(fileSelect.value);
  } catch(e) {
    fileSelect.innerHTML = '<option value="">'+escHtml(i18n.msg_error_loading)+'</option>';
  }
}

function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

async function loadSVG(filename) {
  if (!filename) { currentFile = ''; container.innerHTML = '<p id="no-file">'+escHtml(i18n.msg_select_timetable)+'</p>'; return; }
  currentFile = filename;
  document.title = 'MB-DD - ' + filename;
  try {
    const r = await fetch('/timetables/' + encodeURIComponent(filename));
    const text = await r.text();
    container.innerHTML = text;
    applyScale();
    if (currentHL) applyHighlight(currentHL);
    if (currentStation) applyStationHighlight(currentStation);
    startClockDisplay(); // show model clock + redraw now-line if active
  } catch(e) {
    container.innerHTML = '<p id="no-file">Failed to load timetable.</p>';
  }
}

function applyScale() {
  const svg = container.querySelector('svg');
  if (!svg) return;
  // Build viewBox from original attributes once
  if (!svg.getAttribute('viewBox')) {
    const w = parseFloat(svg.getAttribute('width'))  || 2000;
    const h = parseFloat(svg.getAttribute('height')) || 2000;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('preserveAspectRatio', 'none');
  }
  svg.removeAttribute('width');
  svg.removeAttribute('height');

  // Zoom controls proportional scale (base width = zoom% of container width)
  // X-axis is always stretched 2x (width doubled, height unchanged from proportional zoom)
  const vb = svg.getAttribute('viewBox').split(' ').map(Number);
  const aspect = vb[3] / vb[2]; // height/width ratio of original
  const containerW = container.clientWidth - 32; // subtract padding

  const zoom  = parseInt(scaleSlider.value) / 100;
  const baseW = containerW * zoom;
  const baseH = baseW * aspect; // height based on original aspect

  svg.style.width   = baseW + 'px'; // proportional width
  svg.style.height  = baseH + 'px';
  svg.style.display = 'block';
}

function applyHighlight(trainId) {
  clearHighlight();
  currentHL = trainId || '';
  if (!currentHL) return;
  badge.textContent = currentHL;
  badge.style.display = '';
  clearBtn.style.display = '';

  const svg = container.querySelector('svg');
  if (!svg) return;

  // Find <text> elements whose trimmed content exactly matches the train ID.
  // These texts are inside label groups that have transform="matrix(...)" (rotated labels).
  const matchingTexts = [];
  svg.querySelectorAll('text').forEach(el => {
    if (el.textContent.trim() === currentHL) matchingTexts.push(el);
  });
  if (matchingTexts.length === 0) return;

  // SVG structure per train occurrence (Batik-generated, siblings under common parent <g>):
  //   [A] <g stroke="COLOR">          <- prev sibling: <line> for THIS train + (maybe) <text> times for PREV train
  //   [B] <g transform="matrix(...)" stroke="COLOR">  <- label group: <text>TRAIN_ID</text>
  //   [C] <g>                         <- next sibling: <text> times for THIS train + <line> for NEXT train
  //
  // Correct highlight: label group [B], only <line> elements from [A], only <text> elements from [C]
  const highlighted = new Set();
  matchingTexts.forEach(el => {
    const labelGroup = el.closest('g[transform]');
    if (!labelGroup) return;
    const parent = labelGroup.parentElement;
    if (!parent) return;

    // Highlight the label group itself
    if (!highlighted.has(labelGroup)) { highlighted.add(labelGroup); labelGroup.classList.add('mb-hl'); }

    const siblings = Array.from(parent.children);
    const idx = siblings.indexOf(labelGroup);

    // Prev sibling [A]: highlight only <line> elements (not <text> which belong to the prev train)
    if (idx > 0) {
      const prev = siblings[idx - 1];
      if (prev && prev.tagName === 'g') {
        prev.querySelectorAll('line').forEach(ln => { if (!highlighted.has(ln)) { highlighted.add(ln); ln.classList.add('mb-hl'); } });
      }
    }

    // Next sibling [C]: highlight only <text> elements (not <line> which belongs to the next train)
    if (idx + 1 < siblings.length) {
      const next = siblings[idx + 1];
      if (next && next.tagName === 'g' && !next.getAttribute('transform')) {
        next.querySelectorAll('text').forEach(t => { if (!highlighted.has(t)) { highlighted.add(t); t.classList.add('mb-hl'); } });
      }
    }
  });
}

function clearHighlight() {
  container.querySelectorAll('.mb-hl').forEach(el => el.classList.remove('mb-hl'));
  currentHL = '';
  badge.style.display = 'none';
  clearBtn.style.display = 'none';
}

// ── Station row highlight ──────────────────────────────────────────────────────

/**
 * Highlight the station row matching stationName (case-insensitive, partial match).
 * Finds the <text> element at x≈13 whose content matches, then locates the nearest
 * horizontal line (y1===y2, spanning the full SVG width) and highlights both.
 */
function applyStationHighlight(stationName) {
  clearStationHighlight();
  currentStation = stationName || '';
  if (!currentStation || !stationEnabled) return;

  const svg = container.querySelector('svg');
  if (!svg) return;

  const nameLower = currentStation.toLowerCase();

  // Find station label texts at left edge (x < 50)
  let matchText = null;
  svg.querySelectorAll('text').forEach(el => {
    if (matchText) return;
    const x = parseFloat(el.getAttribute('x') || '999');
    if (x > 50) return;
    if (el.textContent.trim().toLowerCase() === nameLower) matchText = el;
  });
  // Fallback: partial match
  if (!matchText) {
    svg.querySelectorAll('text').forEach(el => {
      if (matchText) return;
      const x = parseFloat(el.getAttribute('x') || '999');
      if (x > 50) return;
      if (el.textContent.trim().toLowerCase().includes(nameLower) ||
          nameLower.includes(el.textContent.trim().toLowerCase())) matchText = el;
    });
  }
  if (!matchText) return;

  // Highlight the station name text
  matchText.classList.add('mb-station-name');

  // Station Y position
  const textY = parseFloat(matchText.getAttribute('y') || '0');

  // Find the nearest horizontal line (y1≈y2, spanning the full chart width)
  let bestLine = null;
  let bestDiff = Infinity;
  svg.querySelectorAll('line').forEach(ln => {
    const y1 = parseFloat(ln.getAttribute('y1') || '0');
    const y2 = parseFloat(ln.getAttribute('y2') || '0');
    if (Math.abs(y1 - y2) > 1) return; // not horizontal
    const x1 = parseFloat(ln.getAttribute('x1') || '0');
    const x2 = parseFloat(ln.getAttribute('x2') || '0');
    if (x2 - x1 < 100) return; // skip short lines
    const diff = Math.abs(y1 - textY);
    if (diff < bestDiff) { bestDiff = diff; bestLine = ln; }
  });

  if (bestLine && bestDiff < 20) bestLine.classList.add('mb-station-hl');
}

function clearStationHighlight() {
  container.querySelectorAll('.mb-station-hl').forEach(el => el.classList.remove('mb-station-hl'));
  container.querySelectorAll('.mb-station-name').forEach(el => el.classList.remove('mb-station-name'));
}

// ── Model clock & current-time marker ─────────────────────────────────────────
const nowBtn      = document.getElementById('now-btn');
const modelClock  = document.getElementById('model-clock');
let showNow       = false;
let tickTimer     = null;   // 1-second local interpolation tick
let syncTimer     = null;   // 30-second server re-sync
// Cached clock snapshot from /api/clock
let clockSnap     = null;

/**
 * Analyse the loaded SVG's time grid and return { x0, pxPerMin, yTop, yBot }.
 * x0       = SVG-unit x-coordinate for 00:00
 * pxPerMin = SVG units per minute
 * yTop/yBot = vertical extents of grid lines
 * Returns null when no SVG or grid cannot be detected.
 */
function parseGridInfo() {
  const svg = container.querySelector('svg');
  if (!svg) return null;

  // Scan all <g> elements with yellow stroke and collect their vertical lines
  const YELLOW = 'rgb(255,200,0)';
  const groups = { hour: [], half: [], tenMin: [] };
  const allSwSolid = [];

  svg.querySelectorAll('g').forEach(g => {
    const stroke = g.getAttribute('stroke');
    if (!stroke || !stroke.includes('255,200,0')) return;

    const swStr  = g.getAttribute('stroke-width');
    const dash   = (g.getAttribute('stroke-dasharray') || '').trim();
    const sw     = parseFloat(swStr || '0');
    if (!sw) return;

    const vlines = [];
    g.childNodes.forEach(ch => {
      if (ch.tagName !== 'line') return;
      const x1 = parseFloat(ch.getAttribute('x1'));
      const x2 = parseFloat(ch.getAttribute('x2'));
      const y1 = parseFloat(ch.getAttribute('y1'));
      const y2 = parseFloat(ch.getAttribute('y2'));
      if (Math.abs(x1 - x2) > 0.5 && Math.abs(y1 - y2) > 10) return;
      if (Math.abs(x1 - x2) > 0.5) return; // not vertical
      if (Math.abs(y1 - y2) <= 10) return;  // too short
      vlines.push({ x: x1, yTop: Math.min(y1, y2), yBot: Math.max(y1, y2) });
    });
    if (vlines.length === 0) return;

    if (dash && dash !== 'none') {
      // dashed = half-hour lines
      vlines.forEach(v => groups.half.push(v));
    } else {
      allSwSolid.push({ sw, vlines });
    }
  });

  // Among solid (non-dashed) yellow groups, the LARGEST stroke-width = hour lines
  // the SMALLEST = 10-minute lines (take ALL groups at the extreme sw, not just first)
  if (allSwSolid.length === 0) return null;
  allSwSolid.sort((a, b) => b.sw - a.sw);
  const maxSw = allSwSolid[0].sw;
  const minSw = allSwSolid[allSwSolid.length - 1].sw;
  allSwSolid.forEach(g => {
    if (g.sw === maxSw) g.vlines.forEach(v => groups.hour.push(v));
    else if (g.sw === minSw) g.vlines.forEach(v => groups.tenMin.push(v));
  });

  const hourLines = groups.hour.sort((a, b) => a.x - b.x);
  if (hourLines.length < 2) return null;

  const x0   = hourLines[0].x;
  const xEnd = hourLines[hourLines.length - 1].x;
  const nIntervals = hourLines.length - 1; // should be 24 for a full-day timetable

  // Compute pxPerMin using full span for accuracy
  const pxPerMin = (xEnd - x0) / (nIntervals * 60);

  const allV = [...groups.hour, ...groups.half, ...groups.tenMin];
  const yTop = allV.length ? Math.min(...allV.map(l => l.yTop)) : 0;
  const yBot = allV.length ? Math.max(...allV.map(l => l.yBot)) : 800;

  return { x0, pxPerMin, yTop, yBot };
}

/**
 * Compute current model minutes from a clock snapshot, interpolating locally.
 * Mirrors getModelMinutes() in Dashboard.jsx.
 */
function modelMinutesFromSnap(snap) {
  if (!snap) return null;
  if (!snap.running || snap.realStartMs === null) {
    return snap.pausedAtMinutes ?? snap.initialMinutes ?? 0;
  }
  const fetchedAt       = snap._fetchedAt || Date.now();
  const serverElapsedMs = Math.max(0, snap.serverNowMs - snap.realStartMs);
  const localElapsedMs  = Math.max(0, Date.now() - fetchedAt);
  const totalElapsedMs  = serverElapsedMs + localElapsedMs;
  const modelElapsedMin = (totalElapsedMs / 60000) * snap.accelerator;
  return ((snap.initialMinutes + modelElapsedMin) % (24 * 60) + 24 * 60) % (24 * 60);
}

function minsToHHMM(m) {
  const hh = String(Math.floor(m / 60) % 24).padStart(2, '0');
  const mm = String(Math.floor(m % 60)).padStart(2, '0');
  return hh + ':' + mm;
}

async function fetchClockSnap() {
  try {
    const r = await fetch('/api/clock');
    if (!r.ok) return;
    const data = await r.json();
    data._fetchedAt = Date.now();
    clockSnap = data;
  } catch(e) { /* keep previous snap on network error */ }
}

/** Single tick: update the model-clock display + move the now-line if active. */
function tick() {
  const totalM = modelMinutesFromSnap(clockSnap);
  const usedM  = (totalM !== null)
    ? totalM
    : (() => { const n = new Date(); return n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60; })();

  // Always update the model-clock display
  modelClock.textContent = minsToHHMM(usedM);

  if (!showNow) return;

  const svg  = container.querySelector('svg');
  const info = svg ? parseGridInfo() : null;
  if (!info) return;

  const x = info.x0 + usedM * info.pxPerMin;

  let line = svg.getElementById('mb-now-line');
  if (!line) {
    const NS = 'http://www.w3.org/2000/svg';
    line = document.createElementNS(NS, 'line');
    line.setAttribute('id', 'mb-now-line');
    line.setAttribute('stroke', '#7c3aed');
    line.setAttribute('stroke-opacity', '0.85');
    line.setAttribute('stroke-width', '4');
    line.setAttribute('stroke-linecap', 'round');
    svg.appendChild(line);
  }
  line.setAttribute('x1', x);
  line.setAttribute('x2', x);
  line.setAttribute('y1', info.yTop - 6);
  line.setAttribute('y2', info.yBot + 6);
}

async function syncAndTick() {
  await fetchClockSnap();
  tick();
}

function startClockDisplay() {
  if (tickTimer) return; // already running
  syncAndTick();         // immediate fetch + draw
  tickTimer  = setInterval(tick, 1_000);       // local tick every second
  syncTimer  = setInterval(syncAndTick, 30_000); // re-sync server every 30 s
  modelClock.style.display = 'inline';
}

function stopClockDisplay() {
  clearInterval(tickTimer);
  clearInterval(syncTimer);
  tickTimer = null;
  syncTimer = null;
  modelClock.style.display = 'none';
}

function removeNowLine() {
  const svg = container.querySelector('svg');
  if (svg) { const l = svg.getElementById('mb-now-line'); if (l) l.remove(); }
}

function toggleNow() {
  showNow = !showNow;
  if (showNow) {
    nowBtn.classList.add('active');
    tick(); // draw immediately with current snap
  } else {
    nowBtn.classList.remove('active');
    removeNowLine();
  }
}

nowBtn.addEventListener('click', toggleNow);

fileSelect.addEventListener('change', () => loadSVG(fileSelect.value));
clearBtn.addEventListener('click', clearHighlight);

window.addEventListener('message', e => {
  if (!e.data) return;
  if (e.data.type === 'mb_highlight') {
    if (e.data.trainId !== undefined) applyHighlight(e.data.trainId);
    if (e.data.file && e.data.file !== currentFile) {
      fileSelect.value = e.data.file;
      loadSVG(e.data.file).then(() => applyHighlight(e.data.trainId));
    }
  }
  if (e.data.type === 'mb_station') {
    applyStationHighlight(e.data.stationName || '');
  }
});

if (initHL) currentHL = initHL;
if (initStation) currentStation = initStation;
initColourSettings();
loadFileList();
</script>
</body>
</html>`
}

// ─── Express setup ────────────────────────────────────────────────────────────
const app = express()
app.use(cors({ origin: true, credentials: true }))
app.use(express.json())

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } })
const soundUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('audio/')) {
      return cb(new Error('Only audio files are allowed'))
    }
    cb(null, true)
  },
})
const timetableUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = file.originalname.toLowerCase().endsWith('.svg') || file.mimetype === 'image/svg+xml'
    cb(null, ok)
  },
})

// Serve static assets
app.use('/images', express.static(IMAGES_DIR))
app.use('/sounds', express.static(SOUNDS_DIR))
app.use('/timetables', express.static(TIMETABLES_DIR))

// ─── Auth middleware ──────────────────────────────────────────────────────────
// `role` may be a single role string (e.g. 'admin'), an array of acceptable roles
// (e.g. ['admin', 'clockadmin']), or omitted/undefined to just require any valid session.
function requireAuth(role) {
  const allowedRoles = Array.isArray(role) ? role : (role ? [role] : null)
  return (req, res, next) => {
    const authHeader = req.headers.authorization || ''
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    const token = req.headers['x-auth-token'] || bearerToken || req.query.token
    const sess = getSession(token)
    if (!sess) return res.status(401).json({ error: 'Unauthorized' })
    if (allowedRoles && !allowedRoles.includes(sess.role)) return res.status(403).json({ error: 'Forbidden' })
    req.session = sess
    req.token = token
    next()
  }
}

// ─── REST API ─────────────────────────────────────────────────────────────────
const api = express.Router()

// Login
api.post('/login', (req, res) => {
  const { role, stationId, password } = req.body
  if (role === 'admin') {
    const effectiveAdminPw = state.adminPassword || ADMIN_PASSWORD
    if (password !== effectiveAdminPw) return res.status(401).json({ error: 'Invalid credentials' })
    const token = createSession('admin', null)
    return res.json({ token, role: 'admin', stationId: null })
  }
  if (role === 'roster') {
    const effectiveRosterPw = state.rosterPassword || ROSTER_PASSWORD
    if (password !== effectiveRosterPw) return res.status(401).json({ error: 'Invalid credentials' })
    const token = createSession('roster', null)
    return res.json({ token, role: 'roster', stationId: null })
  }
  if (role === 'clockadmin') {
    const effectiveClockAdminPw = state.clockAdminPassword || CLOCK_ADMIN_PASSWORD
    if (password !== effectiveClockAdminPw) return res.status(401).json({ error: 'Invalid credentials' })
    const token = createSession('clockadmin', null)
    return res.json({ token, role: 'clockadmin', stationId: null })
  }
  // Dispatcher
  if (!state.layout) return res.status(400).json({ error: 'No layout imported' })
  const station = state.layout.stations[stationId]
  if (!station) return res.status(404).json({ error: 'Station not found' })
  const customPw = state.stationConfig[stationId]?.password
  const expectedPw = customPw || normalizeStationId(station.name)
  if (password !== expectedPw) return res.status(401).json({ error: 'Invalid credentials' })
  const token = createSession('dispatcher', stationId)
  return res.json({ token, role: 'dispatcher', stationId, stationName: station.name })
})

api.get('/timetables', (req, res) => {
  const files = fs.readdirSync(TIMETABLES_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.svg'))
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b))
  res.json({ files })
})

// Get station list for login dropdown
api.get('/stations', (req, res) => {
  if (!state.layout) return res.json({ stations: [] })
  const stations = Object.entries(state.layout.stations).map(([id, s]) => ({
    id,
    name: s.name,
    hasCustomPassword: !!(state.stationConfig[id]?.password),
  }))
  return res.json({ stations: stations.sort((a, b) => a.name.localeCompare(b.name)) })
})

// Get full state for authenticated client
api.get('/state', requireAuth(), (req, res) => {
  res.json({
    layout: state.layout,
    trainStates: state.trainStates,
    routeBlocks: state.routeBlocks,
    globalLog: state.globalLog.slice(0, 500),
    messages: state.messages,
  })
})

// Public: model clock snapshot (used by timetable-viewer popup — no session required)
api.get('/clock', (req, res) => {
  const c = state.clock
  res.json({
    initialMinutes:  c.initialMinutes,
    accelerator:     c.accelerator,
    running:         c.running,
    realStartMs:     c.realStartMs,
    pausedAtMinutes: c.pausedAtMinutes,
    serverNowMs:     Date.now(),
  })
})

// Public: departure board rows for a station (used by the departure-board popup window —
// no session required, same public-monitor pattern as /api/clock and the timetable viewer).
api.get('/departures/:stationId', (req, res) => {
  const { stationId } = req.params
  const station = state.layout?.stations?.[stationId]
  if (!station) return res.status(404).json({ error: 'Station not found' })

  const rows = (station.trains || [])
    .map(train => {
      if (!train.nextStation) return null // train terminates here — not a departure from this station
      const ts = state.trainStates[train.id]
      if (isTrainDoneForStation(ts, stationId)) return null
      // Stays "in station" (sorted first, track shown) for the whole time it's physically present
      // here — including while offered/accepted to the next station — not only while 'arrived'.
      // It only leaves this state once it actually departs, at which point the done-check above
      // already excludes it from the board entirely (ts.lastStation is set to stationId at the
      // exact moment of departure), so no explicit 'departed' exclusion is needed here.
      const inStation = !!(ts?.active && ts?.stationId === stationId && !ts?.done)
      const nextId = resolveNeighborId(train.nextStation, state.layout.stations)
      const directionName = (nextId && state.layout.stations[nextId]?.name) || train.nextStation || ''
      const endStationName = resolveStationNameIfKnown(train.endStation, state.layout.stations) || train.endStation || directionName || station.name
      // "Actually in" — the station the train is currently physically located at, same value as
      // the dispatcher view's "col_last" column (ts.stationId). Blank ("-") until the train has
      // actually been added/activated in the layout, and also blank once it has been removed
      // from the layout again (ts.active is reset to false on removal, even though ts.stationId
      // may still linger with a stale value) — no fallback to the scheduled prevStation.
      const actuallyIn = (ts?.active && ts?.stationId && resolveStationNameIfKnown(ts.stationId, state.layout.stations)) || ''
      return {
        trainId: train.trainId,
        endStation: endStationName,
        direction: directionName,
        actuallyIn,
        depTime: train.depTime || train.arrTime || '',
        track: inStation ? (ts?.track || train.platform || '') : '',
        inStation,
        sortMin: timeToMinutes(train.depTime || train.arrTime),
      }
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.inStation !== b.inStation) return a.inStation ? -1 : 1
      return a.sortMin - b.sortMin
    })
    .map(({ sortMin, ...row }) => row) // sortMin is internal only

  res.json({ stationId, stationName: station.name, rows })
})

// Admin: Import ZIP
api.post('/admin/import', requireAuth('admin'), upload.single('zipfile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' })
  try {
    const layout = buildLayoutFromZip(req.file.buffer)
    if (Object.keys(layout.stations).length === 0) {
      return res.status(400).json({ error: 'ZIP contains no valid station files' })
    }
    // Preserve manually-added info boxes across reimports
    layout.infoBoxes = state.layout?.infoBoxes || {}
    state.stationConfig = {}  // clear stale config — fresh layout gets fresh config
    applyStationConfig(layout)
    state.layout = layout
    state.originalLayout = JSON.parse(JSON.stringify(layout))
    state.trainStates = {}
    state.routeBlocks = buildInitialRouteBlocks(layout)
    state.globalLog = []
    state.messages = []
    saveState()
    invalidateAllDispatchers(req.io)
    req.io.emit('layout:full', { layout: state.layout, trainStates: state.trainStates, routeBlocks: state.routeBlocks, globalLog: [], messages: [], shortcutMap: state.shortcutMap, defaultAlertSound: state.defaultAlertSound })
    res.json({ ok: true, stationCount: Object.keys(layout.stations).length })
  } catch (e) {
    if (e.isLayoutValidationError) {
      console.error('Import error:', e.message)
      return res.status(400).json({ error: e.message })
    }
    console.error('Import error:', e)
    res.status(500).json({ error: e.message })
  }
})

// Admin: Delete layout
api.delete('/admin/layout', requireAuth('admin'), (req, res) => {
  state.layout = null
  state.originalLayout = null
  state.trainStates = {}
  state.routeBlocks = {}
  state.globalLog = []
  state.messages = []
  state.stationConfig = {}
  state.shortcutMap = {}
  saveState()
  invalidateAllDispatchers(req.io)
  req.io.emit('layout:cleared')
  res.json({ ok: true })
})

// Admin: Reset layout
api.post('/admin/reset', requireAuth('admin'), (req, res) => {
  if (!state.originalLayout) return res.status(400).json({ error: 'No original layout to reset to' })
  state.layout = JSON.parse(JSON.stringify(state.originalLayout))
  applyStationConfig(state.layout)
  state.trainStates = {}
  state.routeBlocks = buildInitialRouteBlocks(state.layout)
  state.globalLog = []
  state.messages = []
  // Reset model clock to 00:00 and stop it
  state.clock.initialMinutes = 0
  state.clock.pausedAtMinutes = 0
  state.clock.running = false
  state.clock.realStartMs = null
  syncMidnightResetBaseline()
  saveState()
  req.io.emit('layout:reset', { layout: state.layout, trainStates: state.trainStates, routeBlocks: state.routeBlocks, messages: [] })
  broadcastClock(req.io)
  res.json({ ok: true })
})

// "Automatic day switch at midnight" — see state.autoMidnightReset / checkAutoMidnightReset.
// Resets the layout to its original/imported state (same as the manual "Reset layout" action)
// but, unlike that manual action, leaves the model clock untouched (still running, continuing
// forward past 00:00) since this fires mid-flow rather than as an explicit operator reset.
function performAutomaticMidnightReset(io) {
  if (state.originalLayout) {
    state.layout = JSON.parse(JSON.stringify(state.originalLayout))
    applyStationConfig(state.layout)
    state.trainStates = {}
    state.routeBlocks = buildInitialRouteBlocks(state.layout)
    state.globalLog = []
    state.messages = []
    state.pendingAutoAssignments = {}
  }
  switchRosterDay()
  saveState()
  io.emit('layout:reset', { layout: state.layout, trainStates: state.trainStates, routeBlocks: state.routeBlocks, messages: [] })
  io.emit('assignments:updated', { circulations: state.circulations })
  io.emit('nextDay:updated', { assignments: {} })
  console.log('Automatic midnight day switch: layout reset and rosters switched.')
}

api.post('/admin/timetables', requireAuth('admin'), timetableUpload.single('svgfile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No SVG file uploaded' })
  const filename = req.file.originalname.replace(/[^a-zA-Z0-9._\-\u00C0-\u024F ]/g, '_')
  fs.writeFileSync(path.join(TIMETABLES_DIR, filename), req.file.buffer)
  res.json({ filename })
})

api.delete('/admin/timetables/:filename', requireAuth('admin'), (req, res) => {
  const filename = path.basename(decodeURIComponent(req.params.filename))
  const target = path.join(TIMETABLES_DIR, filename)
  if (!fs.existsSync(target)) return res.status(404).json({ error: 'Not found' })
  fs.unlinkSync(target)
  res.json({ ok: true })
})

api.get('/admin/sounds', requireAuth('admin'), (req, res) => {
  const sounds = fs.readdirSync(SOUNDS_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b))
  res.json({ sounds })
})

// Public: list available sounds (for dispatcher sound picker)
api.get('/sounds-list', (req, res) => {
  const sounds = fs.readdirSync(SOUNDS_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b))
  res.json({ sounds })
})

api.post('/admin/sounds', requireAuth('admin'), (req, res) => {
  soundUpload.single('soundfile')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message })
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' })
    const filename = sanitizeSoundFilename(req.file.originalname)
    if (!filename || !path.extname(filename) || !path.basename(filename, path.extname(filename))) {
      return res.status(400).json({ error: 'Invalid filename' })
    }
    if (filename === DEFAULT_ALERT_SOUND) {
      return res.status(400).json({ error: 'Filename is reserved' })
    }
    fs.writeFileSync(path.join(SOUNDS_DIR, filename), req.file.buffer)
    res.json({ ok: true, filename })
  })
})

api.delete('/admin/sounds/:filename', requireAuth('admin'), (req, res) => {
  const filename = decodeURIComponent(req.params.filename)
  if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return res.status(400).json({ error: 'Invalid filename' })
  }
  if (filename === DEFAULT_ALERT_SOUND) {
    return res.status(400).json({ error: 'Default sound cannot be deleted' })
  }
  const target = path.join(SOUNDS_DIR, filename)
  if (!fs.existsSync(target)) return res.status(404).json({ error: 'Sound not found' })
  fs.unlinkSync(target)
  res.json({ ok: true })
})

// Admin: Set default alert sound
api.patch('/admin/default-alert-sound', requireAuth('admin'), (req, res) => {
  const { sound } = req.body
  if (typeof sound !== 'string' || !sound) return res.status(400).json({ error: 'Invalid sound filename' })
  state.defaultAlertSound = sound
  saveState()
  req.io.emit('defaultAlertSound:updated', { defaultAlertSound: state.defaultAlertSound })
  res.json({ ok: true, defaultAlertSound: state.defaultAlertSound })
})

// Admin: Set roster password (empty string = revert to env ROSTER_PASSWORD)
api.patch('/admin/roster-password', requireAuth('admin'), (req, res) => {
  const { password } = req.body
  state.rosterPassword = typeof password === 'string' ? password.trim() : ''
  saveState()
  res.json({ ok: true })
})

// Admin: Set admin password (empty string = revert to env ADMIN_PASSWORD)
api.patch('/admin/admin-password', requireAuth('admin'), (req, res) => {
  const { password } = req.body
  state.adminPassword = typeof password === 'string' ? password.trim() : ''
  saveState()
  res.json({ ok: true })
})

// Admin: Set train removal password (empty string = fall back to effective admin password)
api.patch('/admin/removal-password', requireAuth('admin'), (req, res) => {
  const { password } = req.body
  state.removalPassword = typeof password === 'string' ? password.trim() : ''
  saveState()
  res.json({ ok: true })
})

// Admin: Set clock-admin password — grants delegated, password-only access to the model
// clock controls (time/accelerator/start/pause) via the public /clock view, without sharing
// the global admin password. Empty string = revert to env CLOCK_ADMIN_PASSWORD fallback.
api.patch('/admin/clock-admin-password', requireAuth('admin'), (req, res) => {
  const { password } = req.body
  state.clockAdminPassword = typeof password === 'string' ? password.trim() : ''
  saveState()
  res.json({ ok: true })
})

// Admin: Get current password settings
api.get('/admin/passwords', requireAuth('admin'), (req, res) => {
  const stations = {}
  for (const id of Object.keys(state.layout?.stations || {})) {
    stations[id] = !!(state.stationConfig[id]?.password)
  }
  res.json({
    rosterPassword: state.rosterPassword,
    adminPassword: state.adminPassword,
    removalPassword: state.removalPassword,
    clockAdminPassword: state.clockAdminPassword,
    stations,
  })
})

// Admin: Update station properties (left/right neighbors as arrays, phone, phoneFontSize, hiddenStation)
api.patch('/admin/station/:stationId', requireAuth('admin'), (req, res) => {
  const { stationId } = req.params
  if (!state.layout?.stations[stationId]) return res.status(404).json({ error: 'Station not found' })
  const st = state.layout.stations[stationId]
  if (req.body.left !== undefined) st.left = Array.isArray(req.body.left) ? req.body.left : [req.body.left].filter(Boolean)
  if (req.body.right !== undefined) st.right = Array.isArray(req.body.right) ? req.body.right : [req.body.right].filter(Boolean)
  if (req.body.phone !== undefined) st.phone = req.body.phone
  if (req.body.phoneFontSize !== undefined) st.phoneFontSize = req.body.phoneFontSize
  if (req.body.alertSound !== undefined) st.alertSound = typeof req.body.alertSound === 'string' ? req.body.alertSound : ''
  if (req.body.tracks !== undefined) st.tracks = typeof req.body.tracks === 'string' ? req.body.tracks : ''
  if (req.body.password !== undefined) {
    // empty string = clear custom password (revert to default)
    const pw = typeof req.body.password === 'string' ? req.body.password.trim() : ''
    if (!state.stationConfig[stationId]) state.stationConfig[stationId] = {}
    if (pw) state.stationConfig[stationId].password = pw
    else delete state.stationConfig[stationId].password
  }
  if (req.body.hiddenStation !== undefined) st.hiddenStation = !!req.body.hiddenStation
  if (req.body.hiddenTimeout !== undefined) st.hiddenTimeout = Math.max(1, parseInt(req.body.hiddenTimeout) || 3)
  if (req.body.hiddenSimplified !== undefined) st.hiddenSimplified = !!req.body.hiddenSimplified
  if (req.body.blockSlots !== undefined) st.blockSlots = { ...(st.blockSlots || {}), ...req.body.blockSlots } // merge, not replace
  if (req.body.defaultBlockSlot !== undefined) st.defaultBlockSlot = { ...(st.defaultBlockSlot || {}), ...req.body.defaultBlockSlot } // merge, not replace
  // Persist customizations so they survive import/reset
  if (!state.stationConfig[stationId]) state.stationConfig[stationId] = {}
  const cfg = state.stationConfig[stationId]
  if (req.body.left !== undefined) cfg.left = st.left
  if (req.body.right !== undefined) cfg.right = st.right
  if (req.body.phone !== undefined) cfg.phone = st.phone
  if (req.body.phoneFontSize !== undefined) cfg.phoneFontSize = st.phoneFontSize
  if (req.body.alertSound !== undefined) cfg.alertSound = st.alertSound
  if (req.body.tracks !== undefined) cfg.tracks = st.tracks
  if (req.body.hiddenStation !== undefined) cfg.hiddenStation = st.hiddenStation
  if (req.body.hiddenTimeout !== undefined) cfg.hiddenTimeout = st.hiddenTimeout
  if (req.body.hiddenSimplified !== undefined) cfg.hiddenSimplified = st.hiddenSimplified
  if (req.body.blockSlots !== undefined) cfg.blockSlots = st.blockSlots
  if (req.body.defaultBlockSlot !== undefined) cfg.defaultBlockSlot = st.defaultBlockSlot

  // Sync block count to the other side: if Kobier sets 2 blocks to Grzybowo, Grzybowo gets 2 blocks to Kobier
  if (req.body.blockSlots !== undefined) {
    for (const [neighborId, count] of Object.entries(req.body.blockSlots)) {
      const nbSt = state.layout.stations[neighborId]
      if (!nbSt) continue
      nbSt.blockSlots = { ...(nbSt.blockSlots || {}), [stationId]: count }
      if (!state.stationConfig[neighborId]) state.stationConfig[neighborId] = {}
      state.stationConfig[neighborId].blockSlots = nbSt.blockSlots
      // Ensure route block slots exist on the neighbor side too
      if (!state.routeBlocks[neighborId]) state.routeBlocks[neighborId] = {}
      for (let s = 0; s < count; s++) {
        const key = getBlockKey(stationId, s)
        if (!Array.isArray(state.routeBlocks[neighborId][key])) state.routeBlocks[neighborId][key] = []
      }
      req.io.emit('layout:stationUpdated', { stationId: neighborId, station: nbSt })
      req.io.emit('route:updated', { stationId: neighborId, blocks: state.routeBlocks[neighborId] })
    }
  }

  // Rebuild route blocks for this station (handle added neighbors and slot changes)
  const allNeighbors = [...(st.left || []), ...(st.right || [])]
  if (!state.routeBlocks[stationId]) state.routeBlocks[stationId] = {}
  for (const nb of allNeighbors) {
    const nbId = resolveNeighborId(nb, state.layout.stations)
    if (!nbId) continue
    const slotCount = (st.blockSlots || {})[nbId] || 1
    for (let s = 0; s < slotCount; s++) {
      const key = getBlockKey(nbId, s)
      if (state.routeBlocks[stationId][key] === undefined) {
        state.routeBlocks[stationId][key] = []
      }
    }
  }
  saveState()
  req.io.emit('layout:stationUpdated', { stationId, station: st })
  req.io.emit('route:updated', { stationId, blocks: state.routeBlocks[stationId] })
  res.json({ ok: true, station: st })
})

// Admin: Get shortcut map
api.get('/admin/shortcut-map', requireAuth('admin'), (req, res) => {
  res.json({ shortcutMap: state.shortcutMap })
})

// Admin: Update a single shortcut mapping
api.patch('/admin/shortcut-map', requireAuth('admin'), (req, res) => {
  const { shortcut, stationId } = req.body
  if (!shortcut) return res.status(400).json({ error: 'shortcut required' })
  if (stationId) {
    state.shortcutMap[shortcut] = stationId
  } else {
    delete state.shortcutMap[shortcut]
  }
  saveState()
  req.io.emit('shortcutMap:updated', { shortcutMap: state.shortcutMap })
  res.json({ ok: true })
})


// Admin: Delete a station (only if it has no neighbor blocks defined)
api.delete('/admin/station/:stationId', requireAuth('admin'), (req, res) => {
  const { stationId } = req.params
  if (!state.layout?.stations[stationId]) return res.status(404).json({ error: 'Station not found' })
  const st = state.layout.stations[stationId]
  const hasNeighbors = (st.left || []).length > 0 || (st.right || []).length > 0
  if (hasNeighbors) return res.status(400).json({ error: 'Station has blocks defined. Remove all blocks first.' })
  // Remove from layout
  delete state.layout.stations[stationId]
  delete state.stationConfig[stationId]
  delete state.routeBlocks[stationId]
  // Remove any train states belonging to this station
  for (const [key, ts] of Object.entries(state.trainStates)) {
    if (ts.stationId === stationId) delete state.trainStates[key]
  }
  saveState()
  req.io.emit('layout:full', { layout: state.layout, trainStates: state.trainStates, routeBlocks: state.routeBlocks, shortcutMap: state.shortcutMap, defaultAlertSound: state.defaultAlertSound })
  res.json({ ok: true })
})

api.get('/admin/station-config', requireAuth('admin'), (req, res) => {
  const config = {}
  if (!state.layout) return res.status(400).json({ error: 'No layout' })
  for (const [sid, st] of Object.entries(state.layout.stations)) {
    config[sid] = {
      _name: st.name,
      alertSound: st.alertSound || '',
      ...(state.stationConfig[sid] || {}),
    }
  }
  res.setHeader('Content-Disposition', 'attachment; filename="station-config.json"')
  res.setHeader('Content-Type', 'application/json')
  res.json(config)
})

api.get('/admin/station-config/:stationId', requireAuth('admin'), (req, res) => {
  const { stationId } = req.params
  if (!state.layout?.stations[stationId]) return res.status(404).json({ error: 'Station not found' })
  const st = state.layout.stations[stationId]
  const config = { _name: st.name, alertSound: st.alertSound || '', ...(state.stationConfig[stationId] || {}) }
  const safeName = st.name.replace(/[^a-zA-Z0-9-_]/g, '_')
  res.setHeader('Content-Disposition', `attachment; filename="station-config-${safeName}.json"`)
  res.setHeader('Content-Type', 'application/json')
  res.json(config)
})

// Admin: Import station config
api.post('/admin/station-config', requireAuth('admin'), (req, res) => {
  if (!state.layout) return res.status(400).json({ error: 'No layout' })
  const incoming = req.body // { stationId: { ... } } or { _name, ...fields } for single
  let applied = 0

  // Detect single-station format: has _name at root level
  const entries = incoming._name !== undefined
    ? [[null, incoming]] // single station — match by name
    : Object.entries(incoming)

  for (const [sid, cfg] of entries) {
    let targetId = sid
    // Try matching by ID first, then by _name
    if (!state.layout.stations[targetId]) {
      targetId = Object.keys(state.layout.stations).find(
        id => state.layout.stations[id].name === cfg._name
      )
    }
    if (!targetId) continue

    const st = state.layout.stations[targetId]
    if (!state.stationConfig[targetId]) state.stationConfig[targetId] = {}
    const config = state.stationConfig[targetId]

    const fields = ['left', 'right', 'phone', 'phoneFontSize', 'alertSound', 'tracks', 'hiddenStation', 'hiddenTimeout', 'hiddenSimplified', 'blockSlots', 'defaultBlockSlot']
    for (const field of fields) {
      if (cfg[field] !== undefined) {
        if (field === 'blockSlots') {
          st.blockSlots = { ...(st.blockSlots || {}), ...cfg[field] }
          config.blockSlots = st.blockSlots
        } else if (field === 'defaultBlockSlot') {
          st.defaultBlockSlot = { ...(st.defaultBlockSlot || {}), ...cfg[field] }
          config.defaultBlockSlot = st.defaultBlockSlot
        } else {
          st[field] = cfg[field]
          config[field] = cfg[field]
        }
      }
    }
    req.io.emit('layout:stationUpdated', { stationId: targetId, station: st })
    applied++
  }
  saveState()
  res.json({ ok: true, applied })
})

// Admin: Manage info boxes
api.put('/admin/infoboxes', requireAuth('admin'), (req, res) => {
  if (!state.layout) return res.status(400).json({ error: 'No layout' })
  state.layout.infoBoxes = req.body.infoBoxes || {}
  saveState()
  req.io.emit('layout:infoBoxesUpdated', { infoBoxes: state.layout.infoBoxes })
  res.json({ ok: true })
})

// Admin: Advance session time — expire done trains, auto-add mid-route trains
api.post('/admin/advance-time', requireAuth('admin'), (req, res) => {
  if (!state.layout) return res.status(400).json({ error: 'No layout' })
  const { time } = req.body // "HH:MM"
  if (!time || !/^\d{1,2}:\d{2}$/.test(time)) return res.status(400).json({ error: 'Invalid time format, use HH:MM' })

  const [hStr, mStr] = time.split(':')
  const sessionMinutes = parseInt(hStr, 10) * 60 + parseInt(mStr, 10)

  // Parse a timetable time string ("H.MM" or "HH.MM") to minutes
  function parseTime(t) {
    if (!t) return null
    const str = String(t).replace(',', '.')
    const parts = str.split('.')
    const h = parseInt(parts[0] || '0', 10)
    const m = parseInt((parts[1] || '00').padStart(2, '0'), 10)
    return h * 60 + m
  }

  const doneCount = []
  const stations = state.layout.stations

  // Only look at terminus entries (train.nextStation is null/empty) — one per trainKey
  for (const [stationId, station] of Object.entries(stations)) {
    for (const train of (station.trains || [])) {
      if (train.nextStation) continue // skip mid-route entries
      const trainKey = train.id
      const ts = state.trainStates[trainKey]
      if (ts?.done) continue

      // Terminus: use arrival time (train arrives and stays)
      const arrMin = parseTime(train.arrTime)
      const depMin = parseTime(train.depTime)
      const terminusMin = arrMin ?? depMin
      if (terminusMin === null || terminusMin > sessionMinutes) continue

      const doneTs = ts
        ? { ...ts, status: 'done', done: true, active: false }
        : {
            trainKey,
            trainId: train.trainId,
            stationId,
            status: 'done',
            done: true,
            active: false,
            lastStation: stationId,
            track: train.platform,
            offeredTo: null,
            offeredFrom: null,
          }
      state.trainStates[trainKey] = doneTs
      req.io.emit('train:updated', { trainId: trainKey, trainState: doneTs })
      doneCount.push(train.trainId)
    }
  }

  saveState()
  req.io.emit('layout:full', {
    layout: state.layout,
    trainStates: state.trainStates,
    routeBlocks: state.routeBlocks,
    globalLog: state.globalLog.slice(0, 500),
    messages: state.messages,
    shortcutMap: state.shortcutMap,
    clock: { ...state.clock, serverNowMs: Date.now() },
    defaultAlertSound: state.defaultAlertSound,
  })

  res.json({ ok: true, done: doneCount })
})

// Admin: Model clock — GET current state
api.get('/admin/clock', requireAuth(['admin', 'clockadmin']), (req, res) => {
  res.json({ ...state.clock, serverNowMs: Date.now() })
})

// Admin: Model clock — set initial time and/or accelerator, start clock
api.post('/admin/clock', requireAuth(['admin', 'clockadmin']), (req, res) => {
  const { time, accelerator } = req.body
  if (time !== undefined) {
    if (!/^\d{1,2}:\d{2}$/.test(time)) return res.status(400).json({ error: 'Use HH:MM format' })
    const [h, m] = time.split(':').map(Number)
    const minutes = h * 60 + m
    state.clock.initialMinutes = minutes
    state.clock.pausedAtMinutes = minutes
  }
  if (accelerator !== undefined) {
    const a = parseFloat(accelerator)
    if (isNaN(a) || a < 0.5 || a > 10) return res.status(400).json({ error: 'Accelerator must be 0.5–10' })
    state.clock.accelerator = a
  }
  // Re-anchor the clock so new settings take effect immediately
  if (state.clock.running) {
    state.clock.realStartMs = Date.now()
    state.clock.initialMinutes = state.clock.pausedAtMinutes
  }
  // Explicit manual time set must never be mistaken for a continuous tick through midnight —
  // re-sync the "automatic day switch" baseline to this new value immediately.
  if (time !== undefined) syncMidnightResetBaseline()
  saveState()
  broadcastClock(req.io)
  res.json({ ok: true })
})

// Admin: Model clock — start/resume
api.post('/admin/clock/start', requireAuth(['admin', 'clockadmin']), (req, res) => {
  if (state.clock.running) return res.json({ ok: true })
  state.clock.initialMinutes = state.clock.pausedAtMinutes ?? state.clock.initialMinutes
  state.clock.realStartMs = Date.now()
  state.clock.running = true
  saveState()
  broadcastClock(req.io)
  res.json({ ok: true })
})

// Admin: Model clock — pause
api.post('/admin/clock/pause', requireAuth(['admin', 'clockadmin']), (req, res) => {
  if (!state.clock.running) return res.json({ ok: true })
  state.clock.pausedAtMinutes = getCurrentModelMinutes()
  state.clock.running = false
  state.clock.realStartMs = null
  saveState()
  broadcastClock(req.io)
  res.json({ ok: true })
})

// Admin: "Automatic day switch at midnight" — GET current setting
api.get('/admin/midnight-reset', requireAuth('admin'), (req, res) => {
  res.json({ enabled: state.autoMidnightReset })
})

// Admin: "Automatic day switch at midnight" — enable/disable
api.patch('/admin/midnight-reset', requireAuth('admin'), (req, res) => {
  const { enabled } = req.body
  state.autoMidnightReset = !!enabled
  // Start from a clean baseline whenever the toggle changes, so turning it on doesn't
  // immediately fire off a stale/unrelated comparison.
  syncMidnightResetBaseline()
  saveState()
  res.json({ ok: true, enabled: state.autoMidnightReset })
})

api.get('/admin/timekeeper', requireAuth(['admin', 'clockadmin']), (req, res) => {
  res.json({ ...state.timekeeper })
})

api.post('/admin/timekeeper', requireAuth(['admin', 'clockadmin']), (req, res) => {
  const { mode, protocol, address, port, interval } = req.body
  if (mode !== undefined) state.timekeeper.mode = mode
  if (protocol !== undefined) state.timekeeper.protocol = protocol
  if (address !== undefined) state.timekeeper.address = address
  if (port !== undefined) state.timekeeper.port = parseInt(port, 10)
  if (interval !== undefined) state.timekeeper.interval = parseInt(interval, 10)
  saveState()
  applyTimekeeperMode(req.io)
  res.json({ ok: true, timekeeper: state.timekeeper })
})

// ─── SVG circulation parser ───────────────────────────────────────────────────
function parseCirculationsSvg(svgBuffer) {
  const svgText = svgBuffer.toString('utf8')

  // Extract <text ...> elements — SVG may span multiple lines, attrs may be in any order
  // Capture full <text ...>content</text> blocks
  const textBlockRe = /<text\b([\s\S]*?)>([\s\S]*?)<\/text\s*>/g
  const texts = []
  let m
  while ((m = textBlockRe.exec(svgText)) !== null) {
    const attrStr = m[1]
    const inner = m[2].replace(/<[^>]+>/g, '').trim()  // strip any tspan tags
    const xM = attrStr.match(/\bx="([^"]+)"/)
    const yM = attrStr.match(/\by="([^"]+)"/)
    if (!xM || !yM || !inner) continue
    texts.push({ x: parseFloat(xM[1]), y: parseFloat(yM[1]), content: inner })
  }

  // Column grid: hour labels at y≈22 (tolerance ±5), digits only
  const hourTexts = texts
    .filter(t => Math.abs(t.y - 22) <= 5 && /^\d{1,2}$/.test(t.content))
    .sort((a, b) => a.x - b.x)
  let COL_X_START = 127
  let COL_WIDTH = 90
  if (hourTexts.length >= 2) {
    COL_X_START = hourTexts[0].x + 3   // text x is ~3px left of column line
    const spacings = []
    for (let i = 1; i < Math.min(hourTexts.length, 5); i++) {
      spacings.push(hourTexts[i].x - hourTexts[i - 1].x)
    }
    COL_WIDTH = spacings.reduce((s, v) => s + v, 0) / spacings.length
  }

  function xToHour(x) { return (x - COL_X_START) / COL_WIDTH }

  // Row labels: texts at x≈10 (tolerance ±5), non-digit
  const rowLabels = texts
    .filter(t => t.x <= 15 && !/^\d{1,2}$/.test(t.content))
    .sort((a, b) => a.y - b.y)

  // Extract yellow rect elements — may span multiple lines
  const rectRe = /<rect\b([\s\S]*?)(?:\/?>)/g
  const yellowRects = []
  while ((m = rectRe.exec(svgText)) !== null) {
    const a = m[1]
    const fillM = a.match(/\bfill="([^"]+)"/)
    if (!fillM || fillM[1] !== 'yellow') continue
    const ga = (name) => parseFloat(a.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1] ?? 0)
    yellowRects.push({ x: ga('x'), y: ga('y'), w: ga('width'), h: ga('height') })
  }

  // Train label texts: x > 15, not hour row
  const trainTexts = texts.filter(t => t.x > 15 && Math.abs(t.y - 22) > 5)

  // Build circulations: assign each yellow rect to its nearest row label.
  // Rect y position is ~5px above the row label y (rect.y ≈ row.y - 5).
  // Using nearest-row avoids the old ±20 tolerance which spanned into adjacent rows.
  const circulations = []
  for (const row of rowLabels) {
    const trains = []
    for (const rect of yellowRects) {
      // Find which row this rect belongs to (nearest row by |rect.y - (rowY - 5)|)
      const nearestRow = rowLabels.reduce((best, r) => {
        const d = Math.abs(rect.y - (r.y - 5))
        return d < Math.abs(rect.y - (best.y - 5)) ? r : best
      })
      if (nearestRow !== row) continue
      const inner = trainTexts.filter(t =>
        t.x >= rect.x - 2 && t.x <= rect.x + rect.w + 2 &&
        t.y >= rect.y - 5 && t.y <= rect.y + rect.h + 5
      )
      const hourStart = Math.round(xToHour(rect.x) * 100) / 100
      const hourEnd = Math.round(xToHour(rect.x + rect.w) * 100) / 100
      if (inner.length > 0) {
        for (const tt of inner) trains.push({ label: tt.content, hourStart, hourEnd })
      } else {
        trains.push({ label: '', hourStart, hourEnd })
      }
    }
    circulations.push({ id: uuidv4(), name: row.content, trains })
  }

  return circulations
}

// ─── JSON circulation parser ───────────────────────────────────────────────────
// Expected shape: { "<RosterID>": { "Trains": "<train ID>;<train ID>;..." }, ... }
function parseCirculationsJson(jsonBuffer) {
  let data
  try {
    data = JSON.parse(jsonBuffer.toString('utf8'))
  } catch {
    throw new Error('Invalid JSON file')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON file must be an object keyed by roster ID')
  }

  const circulations = []
  for (const [name, info] of Object.entries(data)) {
    // Tolerate a trailing colon in the key ("Trains:") as well as the plain "Trains" key.
    const trainsStr = (info && (info.Trains ?? info['Trains:'])) || ''
    const trains = String(trainsStr)
      .split(';')
      .map(s => s.trim())
      .filter(Boolean)
      .map(label => ({ label, hourStart: null, hourEnd: null }))
    circulations.push({ id: uuidv4(), name, trains })
  }
  return circulations
}

// ─── Circulation import ───────────────────────────────────────────────────────
const circulationUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } })

api.post('/admin/import-circulations', requireAuth('admin'), circulationUpload.single('svgfile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' })
  try {
    const circulations = parseCirculationsSvg(req.file.buffer)
    state.circulations = circulations
    saveState()
    res.json({ ok: true, count: circulations.length, circulations })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

api.post('/admin/import-circulations-json', requireAuth('admin'), circulationUpload.single('jsonfile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' })
  try {
    const circulations = parseCirculationsJson(req.file.buffer)
    state.circulations = circulations
    saveState()
    res.json({ ok: true, count: circulations.length, circulations })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

api.get('/circulations/next-day', requireAuth(), (req, res) => {
  res.json({ assignments: state.nextDayAssignments })
})

// Builds a per-person stats snapshot for the current roster day, pushes it onto rosterHistory,
// and switches all circulations' assigned person over to their next-day pre-assignment.
// Shared by the manual /circulations/switch-day endpoint and the automatic midnight day switch.
function switchRosterDay() {
  const statsByPerson = new Map()

  for (const circulation of state.circulations) {
    const person = typeof circulation.person === 'string' ? circulation.person.trim() : ''
    if (!person) continue

    if (!statsByPerson.has(person)) {
      statsByPerson.set(person, { person, count: 0, trains: new Set() })
    }

    const stat = statsByPerson.get(person)
    stat.count += 1
    for (const train of circulation.trains || []) {
      if (train?.label) stat.trains.add(train.label)
    }
  }

  const snapshot = {
    date: new Date().toISOString(),
    stats: Array.from(statsByPerson.values())
      .map(({ person, count, trains }) => ({ person, count, trains: Array.from(trains) }))
      .sort((a, b) => a.person.localeCompare(b.person)),
  }

  state.rosterHistory.push(snapshot)
  state.rosterHistory = state.rosterHistory.slice(-30)
  state.circulations.forEach(circulation => {
    const nextPerson = state.nextDayAssignments[circulation.id]
    circulation.person = typeof nextPerson === 'string' ? nextPerson.trim() : ''
  })
  state.nextDayAssignments = {}
  return snapshot
}

api.post('/circulations/switch-day', requireAuth(), (req, res) => {
  const snapshot = switchRosterDay()
  saveState()
  req.io.emit('assignments:updated', { circulations: state.circulations })
  req.io.emit('nextDay:updated', { assignments: {} })
  res.json({ ok: true, snapshot })
})

api.post('/circulations/reset-next-day', requireAuth(), (req, res) => {
  state.nextDayAssignments = {}
  saveState()
  req.io.emit('nextDay:updated', { assignments: {} })
  res.json({ ok: true })
})

api.get('/circulations/history', requireAuth(), (req, res) => {
  res.json({ history: state.rosterHistory })
})

api.delete('/circulations/history', requireAuth(), (req, res) => {
  state.rosterHistory = []
  saveState()
  res.json({ ok: true })
})

api.get('/circulations', requireAuth(), (req, res) => {
  res.json({ circulations: state.circulations })
})

api.put('/circulations/:id/next-day', requireAuth(), (req, res) => {
  const circulation = state.circulations.find(c => c.id === req.params.id)
  if (!circulation) return res.status(404).json({ error: 'Not found' })

  const person = typeof req.body?.person === 'string' ? req.body.person.trim() : ''
  if (person) state.nextDayAssignments[req.params.id] = person
  else delete state.nextDayAssignments[req.params.id]

  saveState()
  req.io.emit('nextDay:updated', { assignments: state.nextDayAssignments })
  res.json({ ok: true })
})

api.delete('/circulations/:id/next-day', requireAuth(), (req, res) => {
  delete state.nextDayAssignments[req.params.id]
  saveState()
  req.io.emit('nextDay:updated', { assignments: state.nextDayAssignments })
  res.json({ ok: true })
})

api.put('/circulations/:id', requireAuth(), (req, res) => {
  const c = state.circulations.find(c => c.id === req.params.id)
  if (!c) return res.status(404).json({ error: 'Not found' })
  const { person } = req.body
  c.person = typeof person === 'string' ? person.trim() : ''
  saveState()
  req.io.emit('assignments:updated', { circulations: state.circulations })
  res.json({ ok: true, circulation: c })
})

api.post('/circulations/reset-assignments', requireAuth(), (req, res) => {
  state.circulations.forEach(c => { c.person = '' })
  saveState()
  req.io.emit('assignments:updated', { circulations: state.circulations })
  res.json({ ok: true })
})

api.delete('/admin/circulations', requireAuth('admin'), (req, res) => {
  state.circulations = []
  saveState()
  req.io.emit('assignments:updated', { circulations: [] })
  res.json({ ok: true })
})

// ─── Roster CRUD ──────────────────────────────────────────────────────────────
api.get('/rosters', requireAuth(), (req, res) => {
  res.json({ rosters: state.rosters })
})

api.post('/rosters', requireAuth(), (req, res) => {
  const { person, notes, circulationIds } = req.body
  if (!person || typeof person !== 'string' || !person.trim()) {
    return res.status(400).json({ error: 'person required' })
  }
  const roster = {
    id: uuidv4(),
    person: person.trim(),
    notes: (notes || '').trim(),
    circulationIds: Array.isArray(circulationIds) ? circulationIds : [],
  }
  state.rosters.push(roster)
  saveState()
  res.json({ ok: true, roster })
})

api.put('/rosters/:id', requireAuth(), (req, res) => {
  const idx = state.rosters.findIndex(r => r.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Not found' })
  const { person, notes, circulationIds } = req.body
  const r = state.rosters[idx]
  if (person !== undefined) r.person = person.trim()
  if (notes !== undefined) r.notes = notes.trim()
  if (Array.isArray(circulationIds)) r.circulationIds = circulationIds
  saveState()
  res.json({ ok: true, roster: r })
})

api.delete('/rosters/:id', requireAuth(), (req, res) => {
  const idx = state.rosters.findIndex(r => r.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Not found' })
  state.rosters.splice(idx, 1)
  saveState()
  res.json({ ok: true })
})

app.use('/api', (req, res, next) => { req.io = server._io; next() }, api)

// ─── HTTP + Socket.io ─────────────────────────────────────────────────────────
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: '*' } })
server._io = io

// ─── Socket.io event handlers ─────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id)
  let socketSession = null

  socket.on('client:join', ({ token, stationId }) => {
    const sess = getSession(token)
    if (!sess) { socket.emit('session:invalidated'); return }
    socketSession = sess
    if (stationId) socket.join(`station:${stationId}`)
    socket.join('global')
    socket.join(`role:${sess.role}`) // join role room for targeted broadcasts
    // Send full state
    socket.emit('layout:full', {
      layout: state.layout,
      trainStates: state.trainStates,
      routeBlocks: state.routeBlocks,
      globalLog: state.globalLog.slice(0, 500),
      messages: state.messages,
      shortcutMap: state.shortcutMap,
      clock: { ...state.clock, serverNowMs: Date.now() },
      defaultAlertSound: state.defaultAlertSound,
    })
  })

  // ── Train workflow ──────────────────────────────────────────────────────────

  socket.on('train:add', ({ token, stationId, trainKey }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    addTrainToStation(io, stationId, trainKey)
  })

  socket.on('train:offer', ({ token, stationId, trainKey, destStationId, blockSlot }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts) return

    // Normal offer: train arrived and active at this station
    const isNormal = ts.stationId === stationId && ts.status === 'arrived' && ts.active
    // Pass-through or en-route: this station is the direct next hop (acceptedBy) and hasn't yet
    // forwarded to another station (no outbound offered/accepted block for this train).
    // Exclude the origin station AND the inbound neighbor (ts.offeredFrom = who last offered to us).
    // The inbound symmetric block (e.g. C→B accepted because B offered to C) must not be
    // mistaken for a forward block that C originated.
    // Also exclude all multi-slot variants (e.g. 'stata|1') of the inbound station.
    const alreadyForwarded = Object.entries(state.routeBlocks[stationId] || {}).some(
      ([key, entries]) =>
        key !== ts.stationId && !key.startsWith(`${ts.stationId}|`) &&
        key !== ts.offeredFrom && !key.startsWith(`${ts.offeredFrom}|`) &&
        Array.isArray(entries) && entries.some(e => e.trainId === ts.trainId &&
          (e.status === 'accepted' || e.status === 'offered'))
    )
    const isPassThrough = (ts.status === 'accepted' || ts.status === 'departed') &&
      ts.acceptedBy === stationId && !alreadyForwarded
    // Downstream pass-through: this station accepted earlier in the chain but is no longer the immediate
    // acceptedBy (a closer intermediate has since been promoted). Valid when the fwd2 slot is free
    // (an intermediate arrived, clearing that slot) and this station still has an inbound accepted block.
    // After upstream arrivals, ts.stationId shifts to the arrived station, so the block is no longer
    // keyed by ts.stationId — also check ts.fwdBlockKey and ts.blockKey (promoted block chain keys).
    const isDownstreamPassThrough = !isNormal && !isPassThrough &&
      (ts.status === 'accepted' || ts.status === 'departed') &&
      ts.stationId !== stationId &&
      ts.acceptedBy !== stationId &&   // not the direct next hop — isPassThrough covers that
      !ts.fwd2BlockKey &&
      Object.entries(state.routeBlocks[stationId] || {}).some(([key, entries]) =>
        (key === ts.stationId || key.startsWith(`${ts.stationId}|`) ||
         key === ts.fwdBlockKey || key === ts.blockKey) &&
        Array.isArray(entries) && entries.some(e => e.trainId === ts.trainId && e.status === 'accepted')
      )

    if (!isNormal && !isPassThrough && !isDownstreamPassThrough) return

    const station = state.layout?.stations[stationId]
    const train = station?.trains.find(t => t.id === trainKey)

    // For extra trains with no fixed next station, allow caller to specify destination
    if (!train?.nextStation && destStationId) {
      train.nextStation = destStationId
      io.emit('layout:stationUpdated', { stationId, station })
    }

    if (!train?.nextStation) return

    const nextId = resolveNeighborId(train.nextStation, state.layout.stations)

    // Determine block key for this offer (multi-slot support)
    const slotCount = (state.layout.stations[stationId]?.blockSlots || {})[nextId] || 1
    // When the caller doesn't specify a slot (only happens from the simplified driver view, which
    // has no slot picker), fall back to the admin-configured default slot for this neighbor, else
    // slot 0. This config is only meaningful — and only exposed in the admin panel — for stations
    // using the simplified driver view; regular stations always send an explicit blockSlot.
    const configuredDefaultSlot = isSimplifiedStation(stationId)
      ? ((state.layout.stations[stationId]?.defaultBlockSlot || {})[nextId] || 0)
      : 0
    const fallbackSlot = (configuredDefaultSlot >= 0 && configuredDefaultSlot < slotCount) ? configuredDefaultSlot : 0
    const slot = (blockSlot !== undefined && blockSlot >= 0 && blockSlot < slotCount) ? blockSlot : fallbackSlot
    const blockKey = getBlockKey(nextId, slot)

    ts.status = 'offered'
    ts.offeredTo = nextId
    ts.offeredFrom = stationId
    ts.acceptedBy = null  // clear — hasn't accepted yet
    ts.rejectionReason = null
    ts.rejectedBy = null
    // Sync the track number to match the chosen slot only when the section has multiple slots
    // (multi-track blocks). For single-slot sections the dispatcher may have set a custom track
    // number — preserve it instead of resetting to "1".
    if (slotCount > 1) ts.track = String(slot + 1)

    if (isPassThrough || isDownstreamPassThrough) {
      // Pass-through: train is still traveling on the inbound block (e.g. Tc1→Boreczek).
      // Store the forward block separately so the inbound block key is preserved.
      // For multi-hop chains (A→B→C→D), don't overwrite the first forward block (B→C);
      // store the second-level forward block (C→D) in fwd2BlockKey instead.
      if (!ts.fwdBlockKey) {
        ts.fwdBlockKey = blockKey
        ts.fwdBlockNeighborId = nextId
      } else {
        ts.fwd2BlockKey = blockKey
        ts.fwd2BlockNeighborId = nextId
      }
    } else {
      // Normal offer from origin: this IS the active inbound block.
      ts.blockKey = blockKey
      ts.blockNeighborId = nextId
      ts.fwdBlockKey = null
      ts.fwdBlockNeighborId = null
    }

    updateRouteBlockKeyed(stationId, nextId, blockKey, { trainId: train.trainId, status: 'offered', fromStationId: stationId })

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })

    // If next station is simplified driver view: handle based on block occupancy
    if (isSimplifiedStation(nextId)) {
      if (isSimplifiedBlockInTransit(nextId, slot, slotCount, trainKey)) {
        // Block physically in transit — hard reject
        ts.status = 'arrived'
        ts.offeredTo = null
        ts.offeredFrom = null
        ts.rejectionReason = 'other'
        ts.rejectedBy = nextId
        const bKey2 = ts.fwd2BlockKey || ts.fwdBlockKey || ts.blockKey || blockKey
        const bNeighbor2 = ts.fwd2BlockNeighborId || ts.fwdBlockNeighborId || ts.blockNeighborId || nextId
        clearRouteBlockKeyed(stationId, bNeighbor2, bKey2, train.trainId)
        ts.blockKey = null
        ts.blockNeighborId = null
        saveState()
        io.emit('train:updated', { trainId: trainKey, trainState: ts })
        io.to(`station:${stationId}`).emit('train:rejected', { trainKey, reason: 'other', byStation: nextId })
        addLogEntry(io, { stationId, trainId: train.trainId, from: stationId, to: nextId, status: 'rejected' })
        return
      }

      // Block is free (or only a sitting train is there in the same slot). Bump any sitting train first.
      const sittingEntry = getSimplifiedSittingTrain(nextId, slot, slotCount, trainKey)
      if (sittingEntry) {
        const [sittingKey, sittingTs] = sittingEntry
        // Determine if sitting train is a terminus at this simplified station
        const simplifiedStation = state.layout?.stations[nextId]
        const sittingTrainInfo = simplifiedStation?.trains?.find(t => t.id === sittingKey)
        const sittingIsTerminus = !sittingTrainInfo?.nextStation
        // Clear its route blocks
        clearRouteBlock(nextId, null, sittingTs.trainId)
        clearTrainFromAllBlocks(sittingTs.trainId)
        if (sittingIsTerminus) {
          sittingTs.status = 'done'
          sittingTs.done = true
          sittingTs.active = false
        } else {
          sittingTs.status = 'arrived'
          sittingTs.done = false
          sittingTs.active = false
        }
        sittingTs.acceptedBy = null
        sittingTs.offeredFrom = null
        sittingTs.offeredTo = null
        if (!sittingIsTerminus) {
          sittingTs.stationId = nextId
          sittingTs.lastStation = nextId
        }
        io.emit('train:updated', { trainId: sittingKey, trainState: sittingTs })
        addLogEntry(io, { stationId: nextId, trainId: sittingTs.trainId, from: nextId, to: '', status: sittingIsTerminus ? 'done' : 'retracted' })
      }

      // Auto-accept incoming train
      ts.status = 'accepted'
      ts.acceptedBy = nextId
      ts.offeredTo = null
      ts.offeredFrom = stationId
      updateRouteBlockKeyed(stationId, nextId, blockKey, { trainId: train.trainId, status: 'accepted', fromStationId: stationId })

      // For extra trains: inject a copy into the simplified station's trains so it appears in the driver view
      if (ts.isExtra) {
        const simplifiedSt = state.layout?.stations[nextId]
        if (simplifiedSt && !simplifiedSt.trains?.find(t => t.id === trainKey)) {
          simplifiedSt.trains = simplifiedSt.trains || []
          simplifiedSt.trains.push({ ...train, prevStation: stationId, nextStation: '' })
          io.emit('layout:stationUpdated', { stationId: nextId, station: simplifiedSt })
        }
      }

      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      io.to(`station:${nextId}`).emit('train:incomingOffer', { trainKey, trainId: train.trainId, fromStation: stationId, fromName: station.name })
      addLogEntry(io, { stationId, trainId: train.trainId, from: stationId, to: nextId, status: 'offered' })
      return
    } else if (isHiddenStation(nextId)) {
      // Auto-hidden station: auto-accept (existing behavior)
      ts.status = 'accepted'
      ts.acceptedBy = nextId
      ts.offeredTo = null
      ts.offeredFrom = stationId
      updateRouteBlockKeyed(stationId, nextId, blockKey, { trainId: train.trainId, status: 'accepted', fromStationId: stationId })
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      addLogEntry(io, { stationId, trainId: train.trainId, from: stationId, to: nextId, status: 'offered' })
      return
    }

    io.to(`station:${nextId}`).emit('train:incomingOffer', { trainKey, trainId: train.trainId, fromStation: stationId, fromName: station.name })

    // For extra trains: inject a copy into the destination station's trains so it appears in their timetable
    if (ts.isExtra) {
      const destStation = state.layout?.stations[nextId]
      if (destStation && !destStation.trains?.find(t => t.id === trainKey)) {
        destStation.trains = destStation.trains || []
        destStation.trains.push({ ...train, prevStation: stationId, nextStation: '' })
        io.emit('layout:stationUpdated', { stationId: nextId, station: destStation })
      }
    }

    addLogEntry(io, { stationId, trainId: train.trainId, from: stationId, to: nextId, status: 'offered' })
  })

  socket.on('train:accept', ({ token, stationId, trainKey }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    // Allow accepting when status is 'offered' (normal) or 'departed' (origin already departed,
    // but intermediate's forward offer to us is still valid — ts.offeredTo indicates valid offer)
    if (!ts) return
    const acceptableOffer = ts.status === 'offered' ||
      (ts.status === 'departed' && ts.offeredTo === stationId)
    if (!acceptableOffer) return
    const fromId = ts.stationId
    const passThroughFrom = ts.offeredFrom // Bartice in pass-through scenario
    const station = state.layout?.stations[fromId]
    const train = station?.trains.find(t => t.id === trainKey)

    // If origin is an AUTO-hidden station: treat as "departed from hidden station" — dispatcher confirms arrival manually.
    // Only applies for the FIRST accept (B accepting directly from hidden A). When a downstream station
    // (C) accepts B's pass-through offer, passThroughFrom=B ≠ fromId=A, so the normal path is used.
    if (isHiddenStation(fromId) && !isSimplifiedStation(fromId) && (!passThroughFrom || passThroughFrom === fromId)) {
      ts.status = 'departed'
      ts.offeredTo = null
      ts.offeredFrom = null
      ts.acceptedBy = stationId
      // Block key from A's perspective is the accepting station ID (how updateRouteBlock stored it).
      // If ts.blockKey was pre-set (e.g. multi-slot), use it; otherwise use stationId as key.
      const bKey = ts.blockKey || stationId
      ts.blockKey = bKey
      ts.blockNeighborId = stationId
      updateRouteBlockKeyed(fromId, stationId, bKey, { trainId: ts.trainId, status: 'departed', fromStationId: fromId })
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      // Notify the accepting station so its incoming-offer notification clears
      io.to(`station:${stationId}`).emit('train:accepted', { trainKey, byStation: stationId })
      addLogEntry(io, { stationId, trainId: ts.trainId, from: fromId, to: stationId, status: 'accepted' })
      return
    }

    // If the origin has already departed (B→C forward offer accepted after A→B departure),
    // preserve the 'departed' status so B's arrival logic still works correctly
    const alreadyDeparted = ts.status === 'departed'
    ts.status = alreadyDeparted ? 'departed' : 'accepted'
    ts.offeredTo = null
    ts.acceptedBy = stationId
    // Use the most recently offered forward block (fwd2 > fwd > direct inbound)
    const activeBlockKey = ts.fwd2BlockKey || ts.fwdBlockKey || ts.blockKey || resolveNeighborId(train?.nextStation, state.layout.stations)
    const activeNeighborId = ts.fwd2BlockNeighborId || ts.fwdBlockNeighborId || ts.blockNeighborId || resolveNeighborId(train?.nextStation, state.layout.stations)
    updateRouteBlockKeyed(passThroughFrom || fromId, activeNeighborId, activeBlockKey, { trainId: train?.trainId, status: 'accepted', fromStationId: passThroughFrom || fromId })

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    io.to(`station:${fromId}`).emit('train:accepted', { trainKey, byStation: stationId })
    // Also notify the accepting station itself so its incoming-offer notification clears
    io.to(`station:${stationId}`).emit('train:accepted', { trainKey, byStation: stationId })
    addLogEntry(io, { stationId, trainId: ts.trainId, from: passThroughFrom || fromId, to: stationId, status: 'accepted' })
  })

  socket.on('train:reject', ({ token, stationId, trainKey, reason }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts || ts.status !== 'offered') return
    const fromId = ts.stationId          // origin (Bartice)
    const passThroughFrom = ts.offeredFrom // intermediate that forwarded (Kobyli), or origin itself

    ts.offeredTo = null
    ts.rejectionReason = reason || null
    ts.rejectedBy = stationId

    // Use the most recently offered forward block (fwd2 if set, else fwd, else direct)
    const bKey = ts.fwd2BlockKey || ts.fwdBlockKey || ts.blockKey || ts.blockNeighborId || null
    const bNeighbor = ts.fwd2BlockNeighborId || ts.fwdBlockNeighborId || ts.blockNeighborId || null

    if (passThroughFrom && passThroughFrom !== fromId) {
      // Pass-through rejection: the most-forward block (fwd2 or fwd) is rejected.
      // Clear that block, restore A→B inbound block to 'accepted'.
      if (bKey && bNeighbor) clearRouteBlockKeyed(passThroughFrom, bNeighbor, bKey, ts.trainId)
      else clearRouteBlock(passThroughFrom, stationId, ts.trainId)
      // Restore the A→B inbound block to accepted
      if (ts.blockKey) updateRouteBlockKeyed(fromId, ts.blockNeighborId, ts.blockKey, { trainId: ts.trainId, status: 'accepted', fromStationId: fromId })
      else updateRouteBlock(fromId, passThroughFrom, { trainId: ts.trainId, status: 'accepted', fromStationId: fromId })
      ts.status = 'accepted'
      ts.acceptedBy = passThroughFrom
      ts.offeredFrom = null
      // Clear only the most recently used forward level
      if (ts.fwd2BlockKey) {
        ts.fwd2BlockKey = null
        ts.fwd2BlockNeighborId = null
      } else {
        ts.fwdBlockKey = null
        ts.fwdBlockNeighborId = null
      }
      // For extra trains: remove from rejecting station and reset passThroughFrom's nextStation
      if (ts.isExtra) {
        const rejectStation = state.layout?.stations[stationId]
        if (rejectStation) {
          rejectStation.trains = (rejectStation.trains || []).filter(t => t.id !== trainKey)
          io.emit('layout:stationUpdated', { stationId, station: rejectStation })
        }
        const midStation = state.layout?.stations[passThroughFrom]
        const midTrain = midStation?.trains.find(t => t.id === trainKey)
        if (midTrain) {
          midTrain.nextStation = ''
          io.emit('layout:stationUpdated', { stationId: passThroughFrom, station: midStation })
        }
      }
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      // Notify the intermediate (Kobyli) so its UI updates
      io.to(`station:${passThroughFrom}`).emit('train:rejected', { trainKey, reason, byStation: stationId })
    } else if (isHiddenStation(fromId)) {
      // Rejection of a hidden-station origin offer: fully remove the train state so it can be re-added later
      if (bKey && bNeighbor) clearRouteBlockKeyed(fromId, bNeighbor, bKey, ts.trainId)
      else clearRouteBlock(fromId, stationId, ts.trainId)
      delete state.trainStates[trainKey]
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: null })
      // Notify the rejecting station so its incoming-offer notification clears
      io.to(`station:${stationId}`).emit('train:rejected', { trainKey, reason, byStation: stationId })
    } else {
      // Direct rejection: Kobyli rejects Bartice's direct offer.
      const fromStation = state.layout?.stations[fromId]
      const rejTrain = fromStation?.trains.find(t => t.id === trainKey)
      if (bKey && bNeighbor) clearRouteBlockKeyed(fromId, bNeighbor, bKey, ts.trainId)
      else clearRouteBlock(fromId, rejTrain?.nextStation, ts.trainId)
      ts.status = 'arrived'
      ts.offeredFrom = null
      ts.blockKey = null
      ts.blockNeighborId = null
      // For extra trains: remove from rejecting station and reset origin's nextStation
      if (ts.isExtra) {
        const rejectStation = state.layout?.stations[stationId]
        if (rejectStation) {
          rejectStation.trains = (rejectStation.trains || []).filter(t => t.id !== trainKey)
          io.emit('layout:stationUpdated', { stationId, station: rejectStation })
        }
        if (rejTrain) {
          rejTrain.nextStation = ''
          io.emit('layout:stationUpdated', { stationId: fromId, station: fromStation })
        }
      }
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      io.to(`station:${fromId}`).emit('train:rejected', { trainKey, reason, byStation: stationId })
    }

    addLogEntry(io, { stationId, trainId: ts.trainId, from: passThroughFrom || fromId, to: stationId, status: 'rejected' })
  })

  socket.on('train:arrivalConfirmed', ({ token, stationId, trainKey }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts || (ts.status !== 'departed' && ts.status !== 'accepted' &&
        !(ts.status === 'offered' && ts.offeredFrom === stationId && ts.stationId !== stationId))) return
    // Only the direct next physical hop can confirm arrival.
    // blockNeighborId is set to the first physical hop at offer time and never overwritten by
    // subsequent pass-through offers — it is correct for both departed and non-departed cases.
    // Fall back to offeredFrom/acceptedBy for legacy states that predate blockNeighborId.
    const directNextHop = ts.blockNeighborId
      || (ts.offeredFrom && ts.offeredFrom !== ts.stationId ? ts.offeredFrom : ts.acceptedBy)
    if (directNextHop !== stationId) return

    const prevStationId = ts.stationId
    // Check if this station is a pass-through intermediate (it already accepted a forward offer).
    // Look at routeBlocks to find any accepted FORWARD block from this station for this train.
    // Exclude the inbound (symmetric) entry from prevStationId — the origin may not have departed
    // yet, so its block could still be 'accepted', and we must not confuse it for a forward block.
    // Also exclude slot-keyed variants of prevStationId (e.g. 'sta|1' when prevStationId='sta').
    const fwdAcceptedEntry = Object.entries(state.routeBlocks[stationId] || {})
      .find(([key, entries]) =>
        key !== prevStationId && !key.startsWith(`${prevStationId}|`) &&
        Array.isArray(entries) && entries.some(e => e.trainId === ts.trainId && e.status === 'accepted'))
    // fwdAcceptedEntry[0] is a block KEY (e.g. 'stc|1' for slot 1), not the station ID.
    // Strip the slot suffix to get the actual neighbor station ID.
    const passThroughAcceptedBy = fwdAcceptedEntry ? fwdAcceptedEntry[0].split('|')[0] : null

    ts.stationId = stationId
    ts.lastStation = prevStationId
    ts.offeredFrom = null
    ts.active = true // now active at the new station
    // Track is local to each station, predefined by that station's own layout/timetable setup
    // (train.platform), and must never leak in from the previous station — ts.track may still
    // hold A's custom track number or a multi-slot block-slot encoding ("1".."N"), neither of
    // which means anything at B. If B pre-selected a track while the train was en route (see
    // train:updateArrivalTrack), apply that; otherwise reset to B's own predefined platform.
    if (ts.nextTrack) {
      ts.track = ts.nextTrack
      ts.nextTrack = null
    } else {
      const destTrain = state.layout?.stations?.[stationId]?.trains?.find(t => t.id === trainKey)
      ts.track = destTrain?.platform || ''
    }

    if (passThroughAcceptedBy) {
      // Next station already accepted — stay in 'accepted' so departure can proceed directly
      ts.status = 'accepted'
      ts.acceptedBy = passThroughAcceptedBy
    } else if (ts.offeredTo) {
      // Offer to next station still pending (Cejc hasn't responded) — stay in 'offered' state
      // so Cejc can still accept/reject, and VP cannot depart prematurely
      ts.status = 'offered'
      ts.offeredFrom = stationId  // update origin of offer to the now-arrived station
    } else {
      ts.status = 'arrived'
      ts.acceptedBy = null
    }

    // Train arrived — remove it from the inbound block between prev and current station
    const arrBlockKey = ts.blockKey || prevStationId
    const arrNeighbor = ts.blockNeighborId || stationId
    clearRouteBlockKeyed(prevStationId, arrNeighbor, arrBlockKey, ts.trainId)
    // Promote forward block chain: blockKey ← fwdBlockKey ← fwd2BlockKey
    ts.blockKey = ts.fwdBlockKey || null
    ts.blockNeighborId = ts.fwdBlockNeighborId || null
    ts.fwdBlockKey = ts.fwd2BlockKey || null
    ts.fwdBlockNeighborId = ts.fwd2BlockNeighborId || null
    ts.fwd2BlockKey = null
    ts.fwd2BlockNeighborId = null

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    io.to(`station:${prevStationId}`).emit('train:arrivedAtNext', { trainKey, atStation: stationId })
    addLogEntry(io, { stationId, trainId: ts.trainId, from: prevStationId, to: stationId, status: 'arrived' })
  })

  socket.on('train:departureConfirmed', ({ token, stationId, trainKey, autoAssign }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts || ts.stationId !== stationId) return

    const station = state.layout?.stations[stationId]
    const train = station?.trains.find(t => t.id === trainKey)
    const isTerminus = !train?.nextStation

    // Terminus: depart from 'arrived'. En-route: depart after adjacent station accepted
    // (even if that station has since made a pass-through offer — offeredFrom will be set to that station)
    if (isTerminus && ts.status !== 'arrived') return
    if (!isTerminus) {
      const adjacentAccepted = ts.status === 'accepted' ||
        (ts.status === 'offered' && ts.acceptedBy && ts.acceptedBy !== stationId) ||
        // Pass-through: B accepted and re-offered (offeredFrom=B ≠ A, acceptedBy was cleared)
        (ts.status === 'offered' && ts.offeredFrom && ts.offeredFrom !== stationId)
      if (!adjacentAccepted) return

      // Guard: if the outbound block already shows 'departed' for this train, this departure was
      // already processed (corrupted state where ts.status reverted but block was not cleared).
      // Silently reject to prevent double-processing and re-broadcasting stale state.
      const depNeighborId = ts.blockNeighborId || resolveNeighborId(train.nextStation, state.layout.stations)
      const alreadyDeparted = (state.routeBlocks[stationId]?.[depNeighborId] || [])
        .some(e => e.trainId === train.trainId && e.status === 'departed')
      if (alreadyDeparted) return
    }

    if (isTerminus) {
      // "Automatic train assignment" — ending a terminus train's circulation this way (rather
      // than via train:remove) is the normal dispatcher/"End circulation" flow; apply the same
      // follow-on-train track pre-assignment here.
      if (autoAssign && !ts.isExtra) {
        recordPendingAutoAssignment(io, stationId, train, ts)
      }
      ts.status = 'done'
      ts.done = true
      ts.active = false
      clearRouteBlock(stationId, null, train?.trainId) // terminus: remove this train from all blocks
      ts.blockKey = null; ts.blockNeighborId = null
      ts.fwdBlockKey = null; ts.fwdBlockNeighborId = null
    } else {
      ts.status = 'departed'
      const nextId = resolveNeighborId(train.nextStation, state.layout.stations)
      // Use stored blockKey for departure (already set from offer); update ts so arrival can detect physical next hop
      const depBlockKey = ts.blockKey || nextId
      const depNeighborId = ts.blockNeighborId || nextId
      ts.blockKey = depBlockKey
      ts.blockNeighborId = depNeighborId
      updateRouteBlockKeyed(stationId, depNeighborId, depBlockKey, { trainId: train.trainId, status: 'departed', fromStationId: stationId })
      // If departed toward a hidden station, start the configurable auto-expire timer
      if (isHiddenStation(nextId) && !isSimplifiedStation(nextId)) {
        const minutes = state.layout.stations[nextId]?.hiddenTimeout ?? 3
        scheduleHiddenExpire(io, trainKey, minutes * 60 * 1000)
      }
    }
    // Remove this train from the "arrived from" block — inbound section is now free for this train
    ts.lastStation = stationId

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    addLogEntry(io, { stationId, trainId: ts.trainId, from: stationId, to: resolveNeighborId(train?.nextStation, state.layout.stations) || '', status: 'departed' })
  })

  // Cancel acceptance — the accepting station OR the origin station undoes the accept
  socket.on('train:cancelAccept', ({ token, stationId, trainKey }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts) return

    const isAccepted = ts.status === 'accepted' && ts.acceptedBy === stationId
    const isPassThrough = ts.status === 'offered' && ts.offeredFrom === stationId
    // Origin station recalling: train is here, was offered and accepted by next station
    const isOriginRecall = ts.stationId === stationId && ts.status === 'accepted'
    // Origin station withdrawing unaccepted offer (offered but not yet accepted)
    const isOriginWithdraw = ts.stationId === stationId && ts.status === 'offered' && !ts.offeredFrom
    // Intermediate pass-through station: Bartice offered to Kobyli and Kobyli already accepted
    const isPassThroughIntermediary = ts.status === 'accepted' && ts.offeredFrom === stationId && ts.stationId !== stationId
    // C cancelling after it accepted a forwarded pass-through offer (A→B→C, C withdraws)
    // ts.offeredFrom = B, ts.stationId = A, ts.acceptedBy = C
    const isForwardAcceptCancel = isAccepted && !!ts.offeredFrom && ts.offeredFrom !== ts.stationId && ts.stationId !== stationId && !isOriginRecall

    if (!isAccepted && !isPassThrough && !isOriginRecall && !isOriginWithdraw && !isPassThroughIntermediary) return

    const fromId = ts.stationId // the original offering station (A)
    const acceptedById = ts.acceptedBy // the station that accepted (Kobyli)

    // ── Special case: C cancels after accepting a forwarded offer (A→B→C, C withdraws) ──
    // Must clear the B→C forward block and restore A→B to 'accepted' state.
    if (isForwardAcceptCancel) {
      const intermediaryId = ts.offeredFrom // B
      // Clear the B→C block
      const fwdKey = ts.fwdBlockKey
      const fwdNeighborId = ts.fwdBlockNeighborId
      if (fwdKey && fwdNeighborId) {
        clearRouteBlockKeyed(intermediaryId, fwdNeighborId, fwdKey, ts.trainId)
      } else {
        clearRouteBlock(intermediaryId, stationId, ts.trainId)
      }
      // Restore A→B block to 'accepted'
      if (ts.blockKey && ts.blockNeighborId) {
        updateRouteBlockKeyed(fromId, ts.blockNeighborId, ts.blockKey,
          { trainId: ts.trainId, status: 'accepted', fromStationId: fromId })
      }
      // Restore train state to B's custody
      ts.status = 'accepted'
      ts.acceptedBy = intermediaryId
      ts.offeredFrom = null
      ts.offeredTo = null
      ts.nextTrack = null // C's pre-selected arrival track no longer applies — B is now the acceptor
      ts.fwdBlockKey = null
      ts.fwdBlockNeighborId = null
      ts.fwd2BlockKey = null
      ts.fwd2BlockNeighborId = null
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      io.to(`station:${intermediaryId}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
      addLogEntry(io, { stationId, trainId: ts.trainId, from: intermediaryId, to: stationId, status: 'retracted' })
      return
    }
    // ─────────────────────────────────────────────────────────────────────────────
    // (ts.stationId = A ≠ stationId = B)
    // Must restore to 'accepted' state at B and preserve the A→B inbound block.
    if (isPassThrough && ts.stationId !== stationId) {
      const forwardId = ts.offeredTo
      // Clear only the forward (B→C) block, NOT the inbound (A→B) block
      const fwdKey = ts.fwdBlockKey || ts.blockKey
      const fwdNeighborId = ts.fwdBlockNeighborId || ts.blockNeighborId
      if (forwardId) {
        if (fwdKey && fwdNeighborId && fwdNeighborId !== fromId) {
          clearRouteBlockKeyed(stationId, fwdNeighborId, fwdKey, ts.trainId)
        } else {
          clearRouteBlock(stationId, forwardId, ts.trainId)
        }
        io.to(`station:${forwardId}`).emit('train:rejected', { trainKey, reason: 'cancelled', byStation: stationId })
      }
      // Restore inbound (A→B) block to 'accepted' status
      const inboundKey = ts.blockKey
      const inboundNeighborId = ts.blockNeighborId
      if (inboundKey && inboundNeighborId) {
        updateRouteBlockKeyed(fromId, inboundNeighborId, inboundKey,
          { trainId: ts.trainId, status: 'accepted', fromStationId: fromId })
      }
      // Restore to 'accepted' at B (train still in A→B transit)
      ts.status = 'accepted'
      ts.acceptedBy = stationId
      ts.offeredTo = null
      ts.offeredFrom = null
      ts.fwdBlockKey = null
      ts.fwdBlockNeighborId = null
      ts.fwd2BlockKey = null
      ts.fwd2BlockNeighborId = null
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      addLogEntry(io, { stationId, trainId: ts.trainId, from: fromId, to: stationId, status: 'retracted' })
      return
    }
    // ─────────────────────────────────────────────────────────────────────────────

    if (isPassThrough) {
      // Origin or post-arrival station retracting own offer (ts.stationId === stationId)
      const forwardId = ts.offeredTo
      if (forwardId) {
        clearRouteBlock(stationId, null, ts.trainId)
        io.to(`station:${forwardId}`).emit('train:rejected', { trainKey, reason: 'cancelled', byStation: stationId })
      }
    }

    if (isOriginWithdraw) {
      // Origin withdraws unaccepted offer — notify the offered-to station and clear block
      const offeredToId = ts.offeredTo || ts.blockNeighborId
      const bKey = ts.blockKey || offeredToId
      if (bKey && offeredToId) clearRouteBlockKeyed(stationId, offeredToId, bKey, ts.trainId)
      else clearRouteBlock(stationId, null, ts.trainId)
      if (offeredToId) {
        io.to(`station:${offeredToId}`).emit('train:rejected', { trainKey, reason: 'cancelled', byStation: stationId })
      }
    }

    if (isPassThroughIntermediary) {
      // B recalls: notify C (forward acceptor) and clear B→C block
      const fwdKey = ts.fwdBlockKey || ts.blockNeighborId
      const fwdNeighborId = ts.fwdBlockNeighborId || acceptedById
      if (fwdKey && fwdNeighborId) {
        clearRouteBlockKeyed(stationId, fwdNeighborId, fwdKey, ts.trainId)
      } else {
        clearRouteBlock(stationId, acceptedById, ts.trainId)
      }
      if (acceptedById) {
        io.to(`station:${acceptedById}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
      }
      // Restore A→B block to 'accepted' (train remains in A→B transit)
      if (ts.blockKey && ts.blockNeighborId) {
        updateRouteBlockKeyed(fromId, ts.blockNeighborId, ts.blockKey,
          { trainId: ts.trainId, status: 'accepted', fromStationId: fromId })
      }
      // Return train to B's custody
      ts.status = 'accepted'
      ts.acceptedBy = stationId
      ts.offeredFrom = null
      ts.offeredTo = null
      ts.nextTrack = null // C's pre-selected arrival track no longer applies — B is now the acceptor
      ts.fwdBlockKey = null
      ts.fwdBlockNeighborId = null
      ts.fwd2BlockKey = null
      ts.fwd2BlockNeighborId = null
      saveState()
      io.emit('train:updated', { trainId: trainKey, trainState: ts })
      io.to(`station:${fromId}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
      addLogEntry(io, { stationId, trainId: ts.trainId, from: stationId, to: acceptedById, status: 'retracted' })
      return
    }

    // Restore train to arrived state at original station
    ts.status = 'arrived'
    ts.acceptedBy = null
    ts.offeredFrom = null
    ts.offeredTo = null
    ts.blockKey = null
    ts.blockNeighborId = null
    ts.fwdBlockKey = null
    ts.fwdBlockNeighborId = null
    ts.fwd2BlockKey = null
    ts.fwd2BlockNeighborId = null
    ts.nextTrack = null // the cancelling station's pre-selected arrival track no longer applies

    // Clear route block between origin and accepting station (non-intermediary cases)
    if (isOriginRecall) {
      clearRouteBlock(stationId, null, ts.trainId)
      if (acceptedById) {
        io.to(`station:${acceptedById}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
      }
    } else if (!isPassThroughIntermediary) {
      clearRouteBlock(fromId, stationId, ts.trainId)
      io.to(`station:${fromId}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
    } else {
      // Notify origin (A) that the whole chain was cancelled
      io.to(`station:${fromId}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
    }

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    addLogEntry(io, { stationId, trainId: ts.trainId, from: fromId, to: acceptedById || stationId, status: 'retracted' })
  })

  socket.on('train:retract', ({ token, stationId, trainKey }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    // Can retract if departed but next station hasn't confirmed arrival
    if (!ts || ts.stationId !== stationId || ts.status !== 'departed') return

    const acceptedById = ts.acceptedBy

    // Clear the departed route block so the block is freed
    const depBlockKey = ts.blockKey || ts.blockNeighborId
    if (depBlockKey && ts.blockNeighborId) clearRouteBlockKeyed(stationId, ts.blockNeighborId, depBlockKey, ts.trainId)
    else clearRouteBlock(stationId, null, ts.trainId)

    ts.status = 'arrived'
    ts.lastStation = stationId
    // Clear the acceptor's inbound/block bookkeeping — otherwise the accepting station's UI keeps
    // showing the train as "incoming" (accepted-inbound row colour) even though it never arrives,
    // since that indicator is driven purely by these fields, not by ts.status.
    ts.acceptedBy = null
    ts.offeredFrom = null
    ts.offeredTo = null
    ts.blockKey = null
    ts.blockNeighborId = null
    ts.fwdBlockKey = null
    ts.fwdBlockNeighborId = null
    ts.fwd2BlockKey = null
    ts.fwd2BlockNeighborId = null
    ts.nextTrack = null // the accepting station's pre-selected arrival track no longer applies

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    if (acceptedById) {
      io.to(`station:${acceptedById}`).emit('train:accepted_cancelled', { trainKey, byStation: stationId })
    }
    addLogEntry(io, { stationId, trainId: ts.trainId, from: stationId, to: '', status: 'retracted' })
  })

  socket.on('train:remove', ({ token, stationId, trainKey, permanent, removalPassword, autoAssign }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts) return

    // Mid-route removal requires credentials (extra trains, terminus, and origin-station
    // removals are exempt — origin removal covers "added by mistake" before the train has
    // left its starting station, so no other station is affected yet)
    const layoutStation = state.layout?.stations[stationId]
    const layoutTrain = layoutStation?.trains?.find(t => t.id === trainKey)
    const isTerminus = !layoutTrain?.nextStation
    const isOrigin = !layoutTrain?.prevStation
    if (!ts.isExtra && !isTerminus && !isOrigin) {
      const effectiveRemovalPw = state.removalPassword ||
        state.adminPassword || ADMIN_PASSWORD
      if (!removalPassword || removalPassword !== effectiveRemovalPw) {
        socket.emit('train:removeError', { trainKey, error: 'invalid_credentials' })
        return
      }
    }

    // "Automatic train assignment" — only valid for a train permanently ending its circulation
    // at its own terminus (not mid-route removals/resets).
    if (permanent && autoAssign && isTerminus && !ts.isExtra) {
      recordPendingAutoAssignment(io, stationId, layoutTrain, ts)
    }

    // Clear any route blocks for this train — origin station's blocks
    clearRouteBlock(stationId, null, ts.trainId)
    // Also clear forward blocks from all other stations (fwdBlockKey, fwd2BlockKey may span
    // intermediate stations that are not the removing station)
    clearTrainFromAllBlocks(ts.trainId)

    // Extra trains are completely deleted from the layout (allows re-adding with same name)
    if (ts.isExtra) {
      const trainId = ts.trainId
      delete state.trainStates[trainKey]
      // Remove from all station train arrays
      for (const sid of Object.keys(state.layout?.stations || {})) {
        const st = state.layout.stations[sid]
        const before = st.trains?.length || 0
        st.trains = (st.trains || []).filter(t => t.id !== trainKey)
        if (st.trains.length !== before) {
          io.emit('layout:stationUpdated', { stationId: sid, station: st })
        }
      }
      saveState()
      io.emit('train:deleted', { trainKey })
      addLogEntry(io, { stationId, trainId, from: stationId, to: '', status: 'done' })
      return
    }

    if (permanent) {
      // Permanently end the train's service
      ts.status = 'done'
      ts.done = true
      ts.active = false
      ts.acceptedBy = null
      ts.offeredFrom = null
      ts.offeredTo = null
      ts.endedAtMinutes = getCurrentModelMinutes()
    } else {
      // Reset state — train can be re-added at any station (failsafe)
      ts.status = 'arrived'
      ts.done = false
      ts.active = false
      ts.acceptedBy = null
      ts.offeredFrom = null
      ts.offeredTo = null
      ts.stationId = stationId
      ts.lastStation = stationId
      ts.endedAtMinutes = getCurrentModelMinutes()
    }

    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
    addLogEntry(io, { stationId, trainId: ts.trainId, from: stationId, to: '', status: permanent ? 'done' : 'retracted' })
  })

  socket.on('train:updateTrack', ({ token, stationId, trainKey, track }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts) return
    // Track is local to the station the train is physically/actively at right now — never let a
    // station that doesn't currently hold the train (e.g. the destination before arrival, or an
    // unrelated station) overwrite what another station is displaying as the live track.
    if (ts.stationId !== stationId || !ts.active) return
    ts.track = track
    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
  })

  // Lets a station that has accepted an incoming train pre-select the track it will arrive on,
  // while it is still en route. Stored separately from ts.track (the train's CURRENT track,
  // still owned/displayed by the departing station until arrival) so the two stations' inputs
  // never collide; applied to ts.track automatically the moment arrival is confirmed.
  socket.on('train:updateArrivalTrack', ({ token, stationId, trainKey, track }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const ts = state.trainStates[trainKey]
    if (!ts) return
    const isAcceptedInbound = ts.acceptedBy === stationId && ts.stationId !== stationId &&
      (ts.status === 'accepted' || ts.status === 'departed')
    if (!isAcceptedInbound) return
    ts.nextTrack = track
    saveState()
    io.emit('train:updated', { trainId: trainKey, trainState: ts })
  })

  // Extra train (ad-hoc)
  socket.on('train:addExtra', ({ token, stationId, trainData }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const station = state.layout?.stations[stationId]
    if (!station) return
    const trainId = (trainData.trainId || '').trim()
    if (!trainId) return
    const trainKey = `${normalizeTrainKey(trainId)}_extra_${stationId}`
    // Prevent duplicate extra trains with same name at this station
    if (state.trainStates[trainKey]) return
    const extraTrain = {
      id: trainKey,
      trainId,
      arrTime: '',
      depTime: '',
      platform: '',
      prevStation: '',
      nextStation: '',
      freightIds: '',
      locoId: '',
      isExtra: true,
    }
    station.trains.push(extraTrain)
    const trainState = {
      trainKey,
      trainId,
      stationId,
      status: 'arrived',
      lastStation: stationId,
      track: '',
      active: true,
      done: false,
      isExtra: true,
    }
    state.trainStates[trainKey] = trainState
    saveState()
    io.emit('layout:stationUpdated', { stationId, station })
    io.emit('train:updated', { trainId: trainKey, trainState })
  })

  socket.on('message:send', ({ token, fromStation, toStation, text }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== fromStation) return
    if (!text || typeof text !== 'string' || !text.trim()) return
    const fromStationData = state.layout?.stations[fromStation]
    if (!fromStationData) return

    const isAll = toStation === '__all__'

    const msg = {
      id: uuidv4(),
      fromStation,
      fromName: fromStationData.name || fromStation,
      toStation,
      toName: isAll ? null : (state.layout?.stations[toStation]?.name || toStation),
      broadcast: isAll,
      text: text.trim(),
      timestamp: Date.now(),
    }
    state.messages.push(msg)
    if (state.messages.length > 5000) state.messages.shift()
    saveState()

    if (isAll) {
      // Deliver to all stations (global room)
      io.emit('message:received', msg)
    } else {
      io.to(`station:${toStation}`).emit('message:received', msg)
      io.to(`station:${fromStation}`).emit('message:received', msg)
    }
  })

  socket.on('station:alert', ({ token, stationId, targetStationId }) => {
    const sess = getSession(token)
    if (!sess || sess.stationId !== stationId) return
    const fromStation = state.layout?.stations[stationId]
    io.to(`station:${targetStationId}`).emit('station:alertReceived', {
      fromStation: stationId,
      fromName: fromStation?.name || stationId,
    })
  })

  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id)
  })
})

// ─── Route block helpers ──────────────────────────────────────────────────────
// Blocks are arrays: routeBlocks[stationId][blockKey] = [{trainId, status}, ...]
// blockKey = neighborId (slot 0) or neighborId|N (slot N)

function _emitBlock(stationId) {
  io.emit('route:updated', { stationId, blocks: state.routeBlocks[stationId] })
}

function _ensureBlock(stationId, key) {
  if (!state.routeBlocks[stationId]) state.routeBlocks[stationId] = {}
  if (!Array.isArray(state.routeBlocks[stationId][key])) state.routeBlocks[stationId][key] = []
}

// Update with explicit blockKey (multi-slot aware)
function updateRouteBlockKeyed(stationId, neighborId, blockKey, value) {
  if (!state.layout) return
  function upsert(sid, key, val) {
    _ensureBlock(sid, key)
    const arr = state.routeBlocks[sid][key]
    const idx = arr.findIndex(e => e.trainId === val.trainId)
    if (idx >= 0) arr[idx] = val; else arr.push(val)
    _emitBlock(sid)
  }
  upsert(stationId, blockKey, value)
  // Symmetric: neighbor uses the same slot so trains on track N show track N at both ends
  const slot = blockKey.includes('|') ? parseInt(blockKey.split('|')[1]) : 0
  const neighborKey = getBlockKey(stationId, slot)
  if (state.routeBlocks[neighborId] !== undefined) upsert(neighborId, neighborKey, value)
}

// Clear with explicit blockKey
function clearRouteBlockKeyed(stationId, neighborId, blockKey, trainId) {
  if (!state.layout) return
  function remove(sid, key) {
    if (!state.routeBlocks[sid]?.[key]) return
    state.routeBlocks[sid][key] = trainId
      ? state.routeBlocks[sid][key].filter(e => e.trainId !== trainId)
      : []
    _emitBlock(sid)
  }
  remove(stationId, blockKey)
  // Symmetric: neighbor uses the same slot so track N is freed at both ends
  const slot = blockKey.includes('|') ? parseInt(blockKey.split('|')[1]) : 0
  const neighborKey = getBlockKey(stationId, slot)
  if (neighborId && state.routeBlocks[neighborId] !== undefined) remove(neighborId, neighborKey)
}

// Push or update a train entry in the queue
function updateRouteBlock(stationId, neighborName, value) {
  if (!state.layout) return
  const neighborId = resolveNeighborId(neighborName, state.layout.stations)
  if (!neighborId) return

  function upsert(sid, nid, val) {
    _ensureBlock(sid, nid)
    const arr = state.routeBlocks[sid][nid]
    const idx = arr.findIndex(e => e.trainId === val.trainId)
    if (idx >= 0) arr[idx] = val; else arr.push(val)
    _emitBlock(sid)
  }

  upsert(stationId, neighborId, value)
  if (state.routeBlocks[neighborId] !== undefined) upsert(neighborId, stationId, value)
}

// Remove a specific train from a block queue (or wipe all if no trainId)
// Remove a train from every route block across all stations (used on remove/retract)
function clearTrainFromAllBlocks(trainId) {
  if (!state.layout || !trainId) return
  for (const [sid, blocks] of Object.entries(state.routeBlocks)) {
    let changed = false
    for (const [nid, entries] of Object.entries(blocks)) {
      if (!Array.isArray(entries)) continue
      const filtered = entries.filter(e => e.trainId !== trainId)
      if (filtered.length !== entries.length) {
        state.routeBlocks[sid][nid] = filtered
        changed = true
      }
    }
    if (changed) _emitBlock(sid)
  }
}

function clearRouteBlock(stationId, neighborName, trainId) {
  if (!state.layout) return

  function remove(sid, nid) {
    if (!state.routeBlocks[sid]?.[nid]) return
    if (trainId) {
      state.routeBlocks[sid][nid] = state.routeBlocks[sid][nid].filter(e => e.trainId !== trainId)
    } else {
      state.routeBlocks[sid][nid] = []
    }
    _emitBlock(sid)
  }

  const neighborId = neighborName ? resolveNeighborId(neighborName, state.layout.stations) : null

  if (neighborId) {
    remove(stationId, neighborId)
    if (state.routeBlocks[neighborId] !== undefined) remove(neighborId, stationId)
  } else {
    // Clear all blocks for this station
    if (state.routeBlocks[stationId]) {
      for (const k of Object.keys(state.routeBlocks[stationId])) {
        remove(stationId, k)
        if (state.routeBlocks[k]) remove(k, stationId)
      }
    }
  }
}

app.get('/timetable-viewer', (req, res) => {
  res.send(buildTimetableViewerHtml())
})

// ─── Serve frontend in production ─────────────────────────────────────────────
if (fs.existsSync(DIST_DIR)) {
  // Serve assets with caching, but not index.html (handled separately with no-cache)
  app.use(express.static(DIST_DIR, { index: false }))
  app.get('/{*path}', (req, res) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/socket.io')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
      res.setHeader('Pragma', 'no-cache')
      res.setHeader('Expires', '0')
      res.sendFile(path.join(DIST_DIR, 'index.html'))
    }
  })
}

// ─── Start ────────────────────────────────────────────────────────────────────
if (require.main === module) {
  loadState()
  server.listen(PORT, () => {
    console.log(`DD-MB server running on http://localhost:${PORT}`)
    console.log(`Admin password: ${ADMIN_PASSWORD}`)
    applyTimekeeperMode(io)
  })
  // Poll for a continuous model-clock tick through midnight (see state.autoMidnightReset).
  // Only started for the real running server — tests call checkAutoMidnightReset() directly.
  setInterval(() => checkAutoMidnightReset(io), 2000).unref()
} else {
  // Exported for testing — caller calls server.listen() and loadState() manually
  module.exports = { server, state, loadState, buildInitialRouteBlocks, applyStationConfig,
    buildLayoutFromZip,
    // TimeKeeper protocol helpers — exported for unit testing
    parseMRclock, parseCafebahn, buildMRclock, buildCafebahn, applyExternalTime,
    getTKClientSocket: () => tkClientSocket, getTKServerSocket: () => tkServerSocket,
    formatModelTime, getCurrentModelMinutes,
    // Automatic midnight day switch — exported for unit testing (avoids waiting on the real poll interval)
    checkAutoMidnightReset, performAutomaticMidnightReset, switchRosterDay, syncMidnightResetBaseline,
  }
}
