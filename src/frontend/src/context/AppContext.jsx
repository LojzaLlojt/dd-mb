import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { io } from 'socket.io-client'

const AppContext = createContext(null)

const ROLE_KEYS = { dispatcher: 'mb_dd_session_dispatcher', admin: 'mb_dd_session_admin', roster: 'mb_dd_session_roster' }
const sessionKey = (role) => ROLE_KEYS[role] || 'mb_dd_session_dispatcher'

// Mirrors the backend's per-role idle-session timeout (server.js sessionTimeoutMs) so the
// client can proactively log out exactly when the server-side session would expire, instead
// of only discovering it reactively the next time an action happens to fail with 401.
const ROLE_TIMEOUT_MS = {
  admin: 15 * 60 * 1000,        // 15 min
  roster: 24 * 60 * 60 * 1000,  // 24 h
  dispatcher: 24 * 60 * 60 * 1000, // 24 h
  // clockadmin has no practical timeout (100 years) — never scheduled below.
}

export function AppProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      // Try role-specific keys first, fall back to legacy key
      for (const key of Object.values(ROLE_KEYS)) {
        const s = JSON.parse(localStorage.getItem(key))
        if (s) return s
      }
      const legacy = JSON.parse(localStorage.getItem('mb_dd_session'))
      if (legacy) {
        // Migrate legacy session to role-specific key
        const key = sessionKey(legacy.role)
        localStorage.setItem(key, JSON.stringify(legacy))
        localStorage.removeItem('mb_dd_session')
        return legacy
      }
      return null
    } catch { return null }
  })
  const [lang, setLang] = useState(() => localStorage.getItem('mb_dd_lang') || 'CZ')
  const [theme, setTheme] = useState(() => localStorage.getItem('mb_dd_theme') || 'dark')
  const [layout, setLayout] = useState(null)
  const [trainStates, setTrainStates] = useState({}) // { trainId: { stationId, status, lastStation, track, ... } }
  const [routeBlocks, setRouteBlocks] = useState({}) // { stationId: { left: {...}, right: {...} } }
  const [localLog, setLocalLog] = useState([])
  const [globalLog, setGlobalLog] = useState([])
  const [messages, setMessages] = useState([])
  const [shortcutMap, setShortcutMap] = useState({})
  const [defaultAlertSound, setDefaultAlertSound] = useState('Default Alert1.mp3')
  const [clock, setClock] = useState({ initialMinutes: 0, accelerator: 1, running: false, realStartMs: null, pausedAtMinutes: 0, serverNowMs: Date.now() })
  const [connected, setConnected] = useState(false)
  const socketRef = useRef(null)

  const sessionRef = useRef(session)
  useEffect(() => { sessionRef.current = session }, [session])

  const persistSession = (s) => {
    if (s) {
      localStorage.setItem(sessionKey(s.role), JSON.stringify(s))
    } else {
      // Only clear the current role's session key
      const currentRole = sessionRef.current?.role
      if (currentRole) localStorage.removeItem(sessionKey(currentRole))
      else Object.values(ROLE_KEYS).forEach(k => localStorage.removeItem(k))
    }
    setSession(s)
  }

  // Proactive idle-timeout auto-logout — mirrors the server's idle-session expiry (e.g. 15
  // min for admin) instead of waiting for the next user action to fail with a reactive 401.
  const idleLogoutTimerRef = useRef(null)
  const scheduleIdleLogout = useCallback((role) => {
    if (idleLogoutTimerRef.current) clearTimeout(idleLogoutTimerRef.current)
    const timeoutMs = ROLE_TIMEOUT_MS[role]
    if (!timeoutMs) return // unknown/unlimited role (e.g. clockadmin) — nothing to schedule
    idleLogoutTimerRef.current = setTimeout(() => persistSession(null), timeoutMs)
  }, []) // eslint-disable-line

  // (Re)start the countdown whenever the session itself changes (login/logout).
  useEffect(() => {
    if (session?.role) scheduleIdleLogout(session.role)
    else if (idleLogoutTimerRef.current) clearTimeout(idleLogoutTimerRef.current)
    return () => { if (idleLogoutTimerRef.current) clearTimeout(idleLogoutTimerRef.current) }
  }, [session?.token, session?.role]) // eslint-disable-line

  // Global fetch interceptor — any 401 from the API logs out the current session; any
  // successful authenticated request (matching the current session's token) resets the
  // idle-logout countdown, mirroring the server's "refresh timeout on any activity".
  useEffect(() => {
    const origFetch = window.fetch
    window.fetch = async (...args) => {
      const res = await origFetch(...args)
      if (res.status === 401 && sessionRef.current) {
        // Check this 401 is from our own API (not some third-party)
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || ''
        if (!url || url.startsWith('/') || url.includes(window.location.host)) {
          persistSession(null)
        }
      } else if (res.ok && sessionRef.current?.token) {
        const opts = args[1] || {}
        const headers = opts.headers || {}
        const authVal = headers.Authorization || headers.authorization || headers['x-auth-token'] || headers['X-Auth-Token']
        if (authVal && String(authVal).includes(sessionRef.current.token)) {
          scheduleIdleLogout(sessionRef.current.role)
        }
      }
      return res
    }
    return () => { window.fetch = origFetch }
  }, []) // eslint-disable-line

  // On mount, verify cached session is still valid on the server
  useEffect(() => {
    if (!session?.token) return
    fetch('/api/state', { headers: { Authorization: `Bearer ${session.token}` } })
      .then(r => { if (r.status === 401) persistSession(null) })
      .catch(() => {}) // network error — don't log out, server may be starting
  }, []) // eslint-disable-line

  const changeLang = (l) => {
    setLang(l)
    localStorage.setItem('mb_dd_lang', l)
  }

  const changeTheme = (t) => {
    setTheme(t)
    localStorage.setItem('mb_dd_theme', t)
  }

  // Socket connection
  useEffect(() => {
    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] })
    socketRef.current = socket

    socket.on('connect', () => {
      setConnected(true)
      // Re-join station/role rooms on every (re)connect — a fresh underlying
      // connection (e.g. after an idle tab, network blip, or server restart)
      // gets a new socket id with no room membership, so without this the
      // server's room-targeted emits (incoming offers, station alerts,
      // messages) would silently stop reaching this client even though
      // broadcast-to-all events keep working.
      if (sessionRef.current) {
        socket.emit('client:join', { token: sessionRef.current.token, stationId: sessionRef.current.stationId })
      }
    })
    socket.on('disconnect', () => setConnected(false))

    socket.on('layout:full', (data) => {
      setLayout(data.layout)
      setTrainStates(data.trainStates || {})
      setRouteBlocks(data.routeBlocks || {})
      setGlobalLog(data.globalLog || [])
      setMessages(data.messages || [])
      setShortcutMap(data.shortcutMap || {})
      if (data.defaultAlertSound) setDefaultAlertSound(data.defaultAlertSound)
      if (data.clock) setClock({ ...data.clock, clientReceivedMs: Date.now() })
      // If server has no active trains (fresh layout after reset), clear stale collapsed/expanded
      // state from localStorage so reconnecting dispatchers don't see ghost-collapsed rows.
      if (!data.trainStates || Object.keys(data.trainStates).length === 0) {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith('mb_dd_collapsed_') || key.startsWith('mb_dd_expanded_')) {
            localStorage.removeItem(key)
          }
        }
        window.dispatchEvent(new CustomEvent('mb:layoutReset'))
      }
    })

    socket.on('layout:cleared', () => {
      setLayout(null)
      setTrainStates({})
      setRouteBlocks({})
      setLocalLog([])
      setGlobalLog([])
      setMessages([])
      setShortcutMap({})
    })

    socket.on('train:updated', ({ trainId, trainState }) => {
      setTrainStates(prev => {
        if (trainState === null) {
          const next = { ...prev }
          delete next[trainId]
          return next
        }
        return { ...prev, [trainId]: trainState }
      })
    })

    socket.on('train:deleted', ({ trainKey }) => {
      setTrainStates(prev => {
        const next = { ...prev }
        delete next[trainKey]
        return next
      })
    })

    socket.on('route:updated', ({ stationId, blocks }) => {
      setRouteBlocks(prev => ({ ...prev, [stationId]: blocks }))
    })

    socket.on('log:entry', (entry) => {
      setGlobalLog(prev => [entry, ...prev].slice(0, 500))
      if (session && entry.stationId === session.stationId) {
        setLocalLog(prev => [entry, ...prev].slice(0, 200))
      }
    })

    socket.on('layout:stationUpdated', ({ stationId, station }) => {
      setLayout(prev => {
        if (!prev) return prev
        return { ...prev, stations: { ...prev.stations, [stationId]: station } }
      })
    })

    socket.on('layout:infoBoxesUpdated', ({ infoBoxes }) => {
      setLayout(prev => prev ? { ...prev, infoBoxes } : prev)
    })

    socket.on('session:invalidated', () => {
      // Server fires this when dispatcher sessions are force-invalidated (e.g. layout reset).
      // Only log out if the current role is dispatcher (admins/rosters are unaffected).
      if (sessionRef.current?.role === 'dispatcher') {
        persistSession(null)
      }
    })

    socket.on('layout:reset', (data) => {
      if (data.layout) setLayout(data.layout)
      setTrainStates(data.trainStates || {})
      setRouteBlocks(data.routeBlocks || {})
      setLocalLog([])
      setGlobalLog([])
      setMessages(data.messages || [])
      // Clear all per-station collapsed/expanded localStorage keys so even
      // dispatchers who are not currently logged in get fresh state on next login
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('mb_dd_collapsed_') || key.startsWith('mb_dd_expanded_')) {
          localStorage.removeItem(key)
        }
      }
      // Signal mounted Dashboard components to reset their in-memory state too
      window.dispatchEvent(new CustomEvent('mb:layoutReset'))
    })

    socket.on('shortcutMap:updated', ({ shortcutMap }) => {
      setShortcutMap(shortcutMap || {})
    })

    socket.on('defaultAlertSound:updated', ({ defaultAlertSound }) => {
      if (defaultAlertSound) setDefaultAlertSound(defaultAlertSound)
    })

    socket.on('clock:updated', (clockData) => {
      setClock({ ...clockData, clientReceivedMs: Date.now() })
    })

    socket.on('message:received', (msg) => {
      setMessages(prev => {
        if (prev.find(m => m.id === msg.id)) return prev
        return [...prev, msg]
      })
    })

    return () => socket.disconnect()
  }, []) // eslint-disable-line

  // When session changes, join the station room and request full state
  useEffect(() => {
    if (socketRef.current && session) {
      socketRef.current.emit('client:join', { token: session.token, stationId: session.stationId })
    }
  }, [session?.token])

  // When layout arrives after join, build local log from global
  useEffect(() => {
    if (layout && session?.stationId) {
      setLocalLog(globalLog.filter(e => e.stationId === session.stationId))
    }
  }, [layout?.id]) // eslint-disable-line

  const emit = useCallback((event, data) => {
    socketRef.current?.emit(event, { ...data, token: session?.token })
  }, [session?.token])

  return (
    <AppContext.Provider value={{
      session, persistSession,
      lang, changeLang,
      theme, changeTheme,
      layout, setLayout,
      trainStates, routeBlocks,
      localLog, globalLog,
      messages,
      shortcutMap,
      defaultAlertSound,
      clock,
      connected,
      socket: socketRef,
      emit,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  return useContext(AppContext)
}
