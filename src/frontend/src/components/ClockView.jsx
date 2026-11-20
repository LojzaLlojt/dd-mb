import React, { useEffect, useState, useCallback } from 'react'
import { io } from 'socket.io-client'
import { t } from '../i18n'
import { Moon, Sun, Wifi, WifiOff, Lock, Unlock, LogOut, Play, Pause, Radio, Save } from 'lucide-react'

const CLOCK_ADMIN_TOKEN_KEY = 'mb_dd_clockadmin_token'
const ACCEL_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]
const LANGUAGES = ['CZ', 'SK', 'PL', 'DE', 'HU', 'EN']

function getLangFromQuery() {
  const params = new URLSearchParams(window.location.search)
  const fromQuery = params.get('lang')
  if (fromQuery) return fromQuery.toUpperCase()
  return (localStorage.getItem('mb_dd_lang') || 'EN').toUpperCase()
}

// Mirrors the model-clock helpers in Dashboard.jsx / DepartureBoard.jsx — duplicated here
// because this is a standalone, unauthenticated page (opened directly via /clock) that
// doesn't use AppContext.
function getModelMinutes(clock) {
  if (!clock || !clock.running || !clock.realStartMs) {
    return clock?.pausedAtMinutes ?? clock?.initialMinutes ?? 0
  }
  const receivedMs = clock.clientReceivedMs ?? Date.now()
  const elapsedAtReceive = Math.max(0, receivedMs - clock.realStartMs) / 60000 * clock.accelerator
  const minutesAtReceive = clock.initialMinutes + elapsedAtReceive
  const elapsedSinceReceive = Math.max(0, Date.now() - receivedMs) / 60000 * clock.accelerator
  return (minutesAtReceive + elapsedSinceReceive) % (24 * 60)
}

function minutesToHHMM(mins) {
  const total = Math.floor(((mins % (24 * 60)) + 24 * 60) % (24 * 60))
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// External time-sync (TimeKeeper) controls — mirrors AdminPanel's TimekeeperSection, but
// using a bearer token passed in rather than useApp()'s authHeader.
function TimekeeperControl({ lang: l, authHeader }) {
  const [cfg, setCfg] = useState({ mode: 'off', protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000 })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    fetch('/api/admin/timekeeper', { headers: authHeader() })
      .then(r => r.json()).then(d => setCfg(d)).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSave() {
    setBusy(true); setMsg(null)
    try {
      const res = await fetch('/api/admin/timekeeper', {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      })
      const data = await res.json()
      if (res.ok) { setCfg(data.timekeeper); setMsg({ ok: true }) }
      else setMsg({ ok: false, error: data.error })
    } catch (e) { setMsg({ ok: false, error: e.message }) }
    finally { setBusy(false) }
  }

  const statusLabel = cfg.mode === 'client'
    ? t(l, 'admin_tk_status_client')
    : cfg.mode === 'server'
      ? t(l, 'admin_tk_status_server')
      : t(l, 'admin_tk_status_off')
  const statusColor = cfg.mode === 'off' ? 'bg-gray-700 text-gray-400' : 'bg-green-900 text-green-300'
  const inputCls = 'bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 focus:outline-none focus:border-gray-500'
  const labelCls = 'text-xs text-gray-500'

  return (
    <div className="space-y-2 pt-3 mt-3 border-t border-gray-700">
      <h3 className="font-semibold text-gray-200 flex items-center gap-2">
        <Radio className="w-4 h-4 text-gray-400" />
        {t(l, 'admin_tk_title')}
        <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${statusColor}`}>{statusLabel}</span>
      </h3>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <label className={labelCls}>{t(l, 'admin_tk_mode')}</label>
          <select value={cfg.mode} onChange={e => setCfg(p => ({ ...p, mode: e.target.value }))} className={inputCls}>
            <option value="off">{t(l, 'admin_tk_mode_off')}</option>
            <option value="client">{t(l, 'admin_tk_mode_client')}</option>
            <option value="server">{t(l, 'admin_tk_mode_server')}</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{t(l, 'admin_tk_protocol')}</label>
          <select value={cfg.protocol} onChange={e => {
            const proto = e.target.value
            const defaults = proto === 'cafebahn'
              ? { address: '239.251.185.199', port: 52447 }
              : { address: '239.50.50.20',    port: 2000  }
            setCfg(p => ({ ...p, protocol: proto, ...defaults }))
          }} className={inputCls}>
            <option value="mrclock">MRclock (text, port 2000)</option>
            <option value="cafebahn">Cafebahn (binary, port 52447)</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{t(l, 'admin_tk_address')}</label>
          <input type="text" value={cfg.address} onChange={e => setCfg(p => ({ ...p, address: e.target.value }))} className={inputCls} />
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{t(l, 'admin_tk_port')}</label>
          <input type="number" value={cfg.port} onChange={e => setCfg(p => ({ ...p, port: parseInt(e.target.value) || p.port }))} className={inputCls} />
        </div>

        {cfg.mode === 'server' && (
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t(l, 'admin_tk_interval')}</label>
            <input type="number" value={cfg.interval} step="1000" onChange={e => setCfg(p => ({ ...p, interval: parseInt(e.target.value) || p.interval }))} className={inputCls} />
          </div>
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={busy}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white text-sm"
      >
        <Save className="w-4 h-4" />
        {busy ? '…' : t(l, 'admin_tk_apply')}
      </button>

      {msg && (
        <p className={`text-xs ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>
          {msg.ok ? '✓' : `Error: ${msg.error}`}
        </p>
      )}
    </div>
  )
}

// Delegated "clock admin" login + controls — lets someone control the model clock
// (initial time / accelerator / start / pause) via a dedicated password, without sharing
// the global admin password. The session persists indefinitely in localStorage (no idle
// timeout, mirrored server-side by the 'clockadmin' session role).
function ClockAdminControl({ lang, clock }) {
  const [token, setToken] = useState(() => localStorage.getItem(CLOCK_ADMIN_TOKEN_KEY) || '')
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState(null)
  const [initTime, setInitTime] = useState('00:00')
  const [accel, setAccel] = useState(1)
  const [applyBusy, setApplyBusy] = useState(false)
  const [applyMsg, setApplyMsg] = useState(null)

  const authHeader = useCallback(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token])

  // Verify a stored token is still valid on mount (admin may have reset the password, etc.)
  useEffect(() => {
    if (!token) return
    fetch('/api/admin/clock', { headers: authHeader() })
      .then(r => { if (!r.ok) throw new Error('invalid') })
      .catch(() => { setToken(''); localStorage.removeItem(CLOCK_ADMIN_TOKEN_KEY) })
    // Only run once per token acquisition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // Sync form fields whenever fresh clock state arrives
  useEffect(() => {
    if (clock) {
      const mins = clock.pausedAtMinutes ?? clock.initialMinutes ?? 0
      setInitTime(minutesToHHMM(mins))
      setAccel(clock.accelerator ?? 1)
    }
  }, [clock?.initialMinutes, clock?.pausedAtMinutes, clock?.accelerator])

  async function handleLogin(e) {
    e.preventDefault()
    setLoginBusy(true); setLoginError(null)
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'clockadmin', password }),
      })
      const d = await r.json()
      if (!r.ok) { setLoginError(d.error || 'error'); return }
      setToken(d.token)
      localStorage.setItem(CLOCK_ADMIN_TOKEN_KEY, d.token)
      setPassword('')
    } catch (err) {
      setLoginError(err.message)
    } finally {
      setLoginBusy(false)
    }
  }

  function handleLogout() {
    setToken('')
    localStorage.removeItem(CLOCK_ADMIN_TOKEN_KEY)
    setOpen(false)
  }

  async function handleApply() {
    setApplyBusy(true); setApplyMsg(null)
    try {
      const r = await fetch('/api/admin/clock', {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ time: initTime, accelerator: accel }),
      })
      const d = await r.json()
      setApplyMsg(r.ok ? { ok: true } : { ok: false, error: d.error })
    } catch (err) { setApplyMsg({ ok: false, error: err.message }) }
    finally { setApplyBusy(false) }
    setTimeout(() => setApplyMsg(null), 3000)
  }

  async function handleStartPause() {
    setApplyBusy(true)
    const endpoint = clock?.running ? '/api/admin/clock/pause' : '/api/admin/clock/start'
    try {
      await fetch(endpoint, { method: 'POST', headers: authHeader() })
    } catch { /* ignore */ }
    setApplyBusy(false)
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        title={t(lang, 'clock_admin_login')}
        className={`p-2 rounded transition-colors ${token ? 'bg-green-800 text-green-200' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
      >
        {token ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-[85vh] overflow-y-auto bg-gray-900 border border-gray-700 rounded-lg shadow-xl p-4 text-sm z-10">
          {!token ? (
            <form onSubmit={handleLogin} className="space-y-2">
              <label className="block text-xs text-gray-400">{t(lang, 'clock_admin_login')}</label>
              <input
                type="password"
                autoFocus
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t(lang, 'login_password')}
                className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-gray-400"
              />
              {loginError && <p className="text-xs text-red-400">{t(lang, 'login_error_invalid')}</p>}
              <button
                type="submit"
                disabled={loginBusy || !password}
                className="btn-touch w-full px-3 py-1.5 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm rounded font-semibold"
              >
                {loginBusy ? '…' : t(lang, 'login_password')}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-200">{t(lang, 'admin_clock_title')}</h3>
                <button onClick={handleLogout} title={t(lang, 'header_menu_logoff')} className="text-gray-400 hover:text-gray-200">
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
              <div className="flex gap-2 items-end flex-wrap">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-gray-500">{t(lang, 'admin_clock_initial_time')}</label>
                  <input
                    type="text"
                    value={initTime}
                    onChange={e => setInitTime(e.target.value.replace(/[^0-9:]/g, ''))}
                    onBlur={e => {
                      const match = e.target.value.match(/^(\d{1,2}):(\d{2})$/)
                      if (match) {
                        const h = Math.min(23, parseInt(match[1], 10))
                        const m = Math.min(59, parseInt(match[2], 10))
                        setInitTime(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
                      }
                    }}
                    placeholder="HH:MM"
                    maxLength={5}
                    className="bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-gray-400 font-mono w-24"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-gray-500">{t(lang, 'admin_clock_accelerator')}</label>
                  <select
                    value={accel}
                    onChange={e => setAccel(parseFloat(e.target.value))}
                    className="bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-gray-400"
                  >
                    {ACCEL_OPTIONS.map(v => <option key={v} value={v}>{v}×</option>)}
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleApply}
                  disabled={applyBusy}
                  className="btn-touch flex-1 px-3 py-1.5 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm rounded font-semibold"
                >
                  {applyBusy ? '…' : t(lang, 'admin_clock_apply')}
                </button>
                <button
                  onClick={handleStartPause}
                  disabled={applyBusy}
                  className={`btn-touch flex-1 flex items-center justify-center gap-2 px-3 py-1.5 rounded text-sm font-semibold disabled:bg-gray-700 ${
                    clock?.running ? 'bg-yellow-700 hover:bg-yellow-600 text-white' : 'bg-green-700 hover:bg-green-600 text-white'
                  }`}
                >
                  {clock?.running
                    ? <><Pause className="w-4 h-4" />{t(lang, 'admin_clock_pause')}</>
                    : <><Play className="w-4 h-4" />{t(lang, 'admin_clock_start')}</>}
                </button>
              </div>
              {applyMsg && (
                <p className={`text-xs ${applyMsg.ok ? 'text-green-400' : 'text-red-400'}`}>
                  {applyMsg.ok ? '✓' : `Error: ${applyMsg.error}`}
                </p>
              )}
              <TimekeeperControl lang={lang} authHeader={authHeader} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Public, unauthenticated "Clock" view — a standalone page (like Dispatcher/Rosters/Admin but
// requiring no login) showing one big model-time clock, plus the current time speed and
// running/paused status. Supports Light/Dark theme like the rest of the app.
export default function ClockView() {
  const [lang, setLang] = useState(getLangFromQuery)
  const [theme, setTheme] = useState(() => localStorage.getItem('mb_dd_theme') || 'dark')
  const [clock, setClock] = useState(null)
  const [clockStr, setClockStr] = useState('--:--')
  const [connected, setConnected] = useState(false)
  const [showPausedLabel, setShowPausedLabel] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    document.title = t(lang, 'clock_view_title')
  }, [lang])

  function changeTheme(th) {
    setTheme(th)
    localStorage.setItem('mb_dd_theme', th)
  }

  function changeLang(lc) {
    setLang(lc)
    localStorage.setItem('mb_dd_lang', lc)
  }

  const fetchClock = useCallback(() => {
    fetch('/api/clock')
      .then(r => r.json())
      .then(data => setClock({ ...data, clientReceivedMs: Date.now() }))
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetchClock()
    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] })
    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))
    socket.on('clock:updated', fetchClock)

    // Safety-net poll in case a broadcast is missed (e.g. brief disconnect)
    const pollId = setInterval(fetchClock, 20000)
    return () => {
      socket.disconnect()
      clearInterval(pollId)
    }
  }, [fetchClock])

  useEffect(() => {
    function tick() { setClockStr(minutesToHHMM(getModelMinutes(clock))) }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [clock])

  // When the clock is paused, keep the display "live" by alternating between the
  // actual (frozen) time and a "PAUSED" label every ~3 seconds — same pattern as
  // the dispatcher header's centred clock.
  useEffect(() => {
    if (clock?.running) { setShowPausedLabel(false); return }
    const id = setInterval(() => setShowPausedLabel(v => !v), 3000)
    return () => clearInterval(id)
  }, [clock?.running])

  const isPausedLabel = !clock?.running && showPausedLabel
  const bigDisplay = isPausedLabel ? t(lang, 'admin_clock_paused').toUpperCase() : clockStr

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col items-center justify-center p-4 relative">
      {/* Language selector + clock-admin login/controls + Theme toggle — top-right corner */}
      <div className="absolute top-4 right-4 flex flex-wrap justify-end items-center gap-1 max-w-[70vw]">
        <div className="flex gap-1 mr-1">
          {LANGUAGES.map(lc => (
            <button
              key={lc}
              onClick={() => changeLang(lc)}
              className={`px-2 py-1.5 rounded text-xs font-semibold transition-colors ${lang === lc ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
            >
              {lc}
            </button>
          ))}
        </div>
        <ClockAdminControl lang={lang} clock={clock} />
        <button
          onClick={() => changeTheme('dark')}
          title={t(lang, 'theme_dark')}
          className={`p-2 rounded transition-colors ${theme === 'dark' ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
        >
          <Moon className="w-4 h-4" />
        </button>
        <button
          onClick={() => changeTheme('light')}
          title={t(lang, 'theme_light')}
          className={`p-2 rounded transition-colors ${theme === 'light' ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
        >
          <Sun className="w-4 h-4" />
        </button>
      </div>

      {/* Connection status — top-left corner */}
      <div className="absolute top-4 left-4">
        {connected
          ? <Wifi className="w-5 h-5 text-green-500" />
          : <WifiOff className="w-5 h-5 text-red-500 animate-pulse" />}
      </div>

      {/* Big clock, centred */}
      <div
        className={`font-mono font-bold tabular-nums text-center leading-none whitespace-nowrap max-w-[94vw] overflow-hidden ${isPausedLabel ? '' : 'tracking-wider'} ${clock?.running ? 'text-green-500' : ''}`}
        style={{ fontSize: `clamp(2rem, ${(85 / (bigDisplay.length * (isPausedLabel ? 0.62 : 0.78))).toFixed(1)}vw, 20rem)` }}
      >
        {bigDisplay}
      </div>

      {/* Speed / running-paused info */}
      <div className="mt-8 flex items-center gap-3 text-xl">
        <span className={`px-3 py-1 rounded-full font-semibold ${clock?.running ? 'bg-green-900 text-green-300' : 'bg-gray-700 text-gray-400'}`}>
          {clock?.running ? t(lang, 'admin_clock_running') : t(lang, 'admin_clock_paused')}
        </span>
        <span className="font-mono font-semibold text-gray-300">
          {t(lang, 'admin_clock_accelerator')}: {clock?.accelerator ?? 1}×
        </span>
      </div>
    </div>
  )
}
