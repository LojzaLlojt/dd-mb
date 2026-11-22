import React, { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { t } from '../i18n'
import { resolveNeighborId } from '../utils'
import {
  Upload, Trash2, RefreshCw, Save, LogOut, Plus, Minus, ChevronDown, ChevronUp, Clock, Download, ExternalLink, Play, Pause, Radio, FileText, Moon, Sun
} from 'lucide-react'

const FONT_SIZES = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl']
const DEFAULT_SOUND = 'Default Alert1.mp3'
const ACCEL_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]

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

// ─── Model Clock Section ──────────────────────────────────────────────────────
function ClockSection({ authHeader, lang: l }) {
  const { clock } = useApp()
  const [initTime, setInitTime] = useState('00:00')
  const [accel, setAccel] = useState(1)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [displayTime, setDisplayTime] = useState('00:00')
  const [autoMidnightReset, setAutoMidnightReset] = useState(false)

  useEffect(() => {
    fetch('/api/admin/midnight-reset', { headers: authHeader() })
      .then(r => r.json()).then(d => setAutoMidnightReset(!!d.enabled)).catch(() => {})
  }, [])

  async function handleToggleMidnightReset() {
    const next = !autoMidnightReset
    setAutoMidnightReset(next)
    try {
      await fetch('/api/admin/midnight-reset', {
        method: 'PATCH',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      })
    } catch { setAutoMidnightReset(!next) }
  }

  // Sync form fields when clock state arrives
  useEffect(() => {
    if (clock) {
      const mins = clock.pausedAtMinutes ?? clock.initialMinutes ?? 0
      setInitTime(minutesToHHMM(mins))
      setAccel(clock.accelerator ?? 1)
    }
  }, [clock?.initialMinutes, clock?.pausedAtMinutes, clock?.accelerator])

  // Live display ticker
  useEffect(() => {
    function tick() { setDisplayTime(minutesToHHMM(getModelMinutes(clock))) }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [clock])

  async function handleApply() {
    setBusy(true); setMsg(null)
    try {
      const r = await fetch('/api/admin/clock', {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ time: initTime, accelerator: accel }),
      })
      const d = await r.json()
      setMsg(r.ok ? { ok: true } : { ok: false, error: d.error })
    } catch (e) { setMsg({ ok: false, error: e.message }) }
    finally { setBusy(false) }
    setTimeout(() => setMsg(null), 3000)
  }

  async function handleStartPause() {
    setBusy(true)
    const endpoint = clock?.running ? '/api/admin/clock/pause' : '/api/admin/clock/start'
    try {
      await fetch(endpoint, { method: 'POST', headers: authHeader() })
    } catch {}
    setBusy(false)
  }

  return (
    <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
      <h2 className="font-semibold text-gray-200 flex items-center gap-2">
        <Clock className="w-4 h-4 text-gray-400" />
        {t(l, 'admin_clock_title')}
      </h2>

      {/* Current model time display */}
      <div className="flex items-center gap-3">
        <span className={`font-mono text-2xl font-bold tracking-widest ${clock?.running ? 'text-green-400' : 'text-gray-400'}`}>
          {displayTime}
        </span>
        <span className={`text-xs px-2 py-0.5 rounded-full ${clock?.running ? 'bg-green-900 text-green-300' : 'bg-gray-700 text-gray-400'}`}>
          {clock?.running ? t(l, 'admin_clock_running') : t(l, 'admin_clock_paused')}
        </span>
      </div>

      {/* Settings row */}
      <div className="flex gap-2 items-end flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">{t(l, 'admin_clock_initial_time')}</label>
          <input
            type="text"
            value={initTime}
            onChange={e => {
              const v = e.target.value.replace(/[^0-9:]/g, '')
              setInitTime(v)
            }}
            onBlur={e => {
              // Normalise to HH:MM on blur
              const match = e.target.value.match(/^(\d{1,2}):(\d{2})$/)
              if (match) {
                const h = Math.min(23, parseInt(match[1], 10))
                const m = Math.min(59, parseInt(match[2], 10))
                setInitTime(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`)
              }
            }}
            placeholder="HH:MM"
            maxLength={5}
            className="bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-gray-400 font-mono w-24"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">{t(l, 'admin_clock_accelerator')}</label>
          <select
            value={accel}
            onChange={e => setAccel(parseFloat(e.target.value))}
            className="bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-gray-400"
          >
            {ACCEL_OPTIONS.map(v => (
              <option key={v} value={v}>{v}×</option>
            ))}
          </select>
        </div>
        <button
          onClick={handleApply}
          disabled={busy}
          className="btn-touch px-4 py-2 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm rounded-lg font-semibold self-end"
        >
          {busy ? '…' : t(l, 'admin_clock_apply')}
        </button>
      </div>

      {/* Start / Pause button */}
      <button
        onClick={handleStartPause}
        disabled={busy}
        className={`btn-touch flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold disabled:bg-gray-700 ${
          clock?.running
            ? 'bg-yellow-700 hover:bg-yellow-600 text-white'
            : 'bg-green-700 hover:bg-green-600 text-white'
        }`}
      >
        {clock?.running
          ? <><Pause className="w-4 h-4" />{t(l, 'admin_clock_pause')}</>
          : <><Play className="w-4 h-4" />{t(l, 'admin_clock_start')}</>
        }
      </button>

      {msg && (
        <p className={`text-xs ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>
          {msg.ok ? '✓' : `Error: ${msg.error}`}
        </p>
      )}

      {/* Automatic day switch at midnight — admin-only, default off */}
      <div className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2">
        <div>
          <p className="text-sm text-gray-200 font-medium">{t(l, 'admin_auto_midnight_reset')}</p>
          <p className="text-xs text-gray-500 mt-0.5">{t(l, 'admin_auto_midnight_reset_desc')}</p>
        </div>
        <button
          onClick={handleToggleMidnightReset}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${autoMidnightReset ? 'bg-blue-600' : 'bg-gray-600'}`}
        >
          <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition duration-200 ${autoMidnightReset ? 'translate-x-5' : 'translate-x-0'}`} />
        </button>
      </div>
    </section>
  )
}

// ─── TimeKeeper Section ───────────────────────────────────────────────────────
function TimekeeperSection({ authHeader, lang: l }) {
  const [cfg, setCfg] = useState({ mode: 'off', protocol: 'mrclock', address: '239.50.50.20', port: 2000, interval: 10000 })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    fetch('/api/admin/timekeeper', { headers: authHeader() })
      .then(r => r.json()).then(d => setCfg(d)).catch(() => {})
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
    <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
      <h2 className="font-semibold text-gray-200 flex items-center gap-2">
        <Radio className="w-4 h-4 text-gray-400" />
        {t(l, 'admin_tk_title')}
        <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${statusColor}`}>{statusLabel}</span>
      </h2>

      <div className="grid grid-cols-2 gap-3">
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
    </section>
  )
}

// ─── Time Advance Section ─────────────────────────────────────────────────────
function TimeAdvanceSection({ authHeader, lang: l }) {
  const [time, setTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  async function handleAdvance() {
    if (!time) return
    setBusy(true)
    setResult(null)
    try {
      const res = await fetch('/api/admin/advance-time', {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ time }),
      })
      const data = await res.json()
      if (res.ok) {
        setResult({ ok: true, done: data.done || [] })
      } else {
        setResult({ ok: false, error: data.error })
      }
    } catch (e) {
      setResult({ ok: false, error: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
      <h2 className="font-semibold text-gray-200 flex items-center gap-2">
        <Clock className="w-4 h-4 text-gray-400" />
        {t(l, 'admin_time_title') || 'Čas relace / expiry vlaků'}
      </h2>
      <p className="text-xs text-gray-500">
        {t(l, 'admin_time_desc') || 'Nastavte čas relace. Vlaky, které dosáhly cílové stanice a jejichž čas odjezdu uplynul, budou označeny jako dokončené. Ostatní vlaky budou automaticky přidány do oběhu.'}
      </p>
      <div className="flex gap-2 items-center flex-wrap">
        <input
          type="text"
          value={time}
          onChange={e => setTime(e.target.value.replace(/[^0-9:]/g, ''))}
          onBlur={e => {
            const match = e.target.value.match(/^(\d{1,2}):(\d{2})$/)
            if (match) {
              const h = Math.min(23, parseInt(match[1], 10))
              const m = Math.min(59, parseInt(match[2], 10))
              setTime(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`)
            }
          }}
          placeholder="HH:MM"
          maxLength={5}
          className="bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-gray-400 font-mono w-24"
        />
        <button
          onClick={handleAdvance}
          disabled={!time || busy}
          className="btn-touch px-4 py-2 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm rounded-lg font-semibold"
        >
          {busy ? '…' : (t(l, 'admin_time_btn') || 'Aplikovat')}
        </button>
      </div>
      {result && (
        <div className={`text-sm space-y-1 rounded-lg p-3 ${result.ok ? 'bg-gray-800' : 'bg-red-950 border border-red-800'}`}>
          {!result.ok && <p className="text-red-400">✗ {result.error}</p>}
          {result.ok && result.done.length === 0 && (
            <p className="text-gray-500">{t(l, 'admin_time_no_change')}</p>
          )}
          {result.ok && result.done.length > 0 && (
            <div>
              <p className="text-gray-400 font-medium">{t(l, 'admin_time_done')}:</p>
              {result.done.map(id => <p key={id} className="text-gray-300 pl-2">✓ {id}</p>)}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

// ─── Circulations Import Section ──────────────────────────────────────────────
function CirculationsSection({ authHeader, lang: l }) {
  const [count, setCount] = useState(null)
  const [busy, setBusy] = useState(false)
  const [busyJson, setBusyJson] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [msg, setMsg] = useState(null)
  const inputRef = useRef(null)
  const jsonInputRef = useRef(null)

  useEffect(() => {
    fetch('/api/circulations', { headers: authHeader() })
      .then(r => r.json())
      .then(d => setCount(d.circulations?.length ?? 0))
      .catch(() => {})
  }, [])

  async function handleImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true); setMsg(null)
    const fd = new FormData()
    fd.append('svgfile', file)
    try {
      const res = await fetch('/api/admin/import-circulations', {
        method: 'POST',
        headers: authHeader(),
        body: fd,
      })
      const data = await res.json()
      if (res.ok) { setCount(data.count); setMsg({ ok: true, count: data.count }) }
      else setMsg({ ok: false, error: data.error })
    } catch (e) { setMsg({ ok: false, error: e.message }) }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = '' }
  }

  async function handleImportJson(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusyJson(true); setMsg(null)
    const fd = new FormData()
    fd.append('jsonfile', file)
    try {
      const res = await fetch('/api/admin/import-circulations-json', {
        method: 'POST',
        headers: authHeader(),
        body: fd,
      })
      const data = await res.json()
      if (res.ok) { setCount(data.count); setMsg({ ok: true, count: data.count }) }
      else setMsg({ ok: false, error: data.error })
    } catch (e) { setMsg({ ok: false, error: e.message }) }
    finally { setBusyJson(false); if (jsonInputRef.current) jsonInputRef.current.value = '' }
  }

  async function handleDelete() {
    if (!window.confirm(t(l, 'admin_circulations_delete') + '?')) return
    setDeleting(true); setMsg(null)
    try {
      const res = await fetch('/api/admin/circulations', {
        method: 'DELETE',
        headers: authHeader(),
      })
      const data = await res.json()
      if (res.ok) { setCount(0); setMsg({ ok: true, count: 0 }) }
      else setMsg({ ok: false, error: data.error })
    } catch (e) { setMsg({ ok: false, error: e.message }) }
    finally { setDeleting(false) }
  }

  const inputCls = 'hidden'
  return (
    <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
      <h2 className="font-semibold text-gray-200 flex items-center gap-2">
        <FileText className="w-4 h-4 text-gray-400" />
        {t(l, 'admin_circulations_title')}
        {count !== null && (
          <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-gray-700 text-gray-400">
            {count > 0 ? `${count} ${t(l, 'admin_circulations_imported')}` : t(l, 'admin_circulations_none')}
          </span>
        )}
      </h2>
      <p className="text-xs text-gray-500">
        Import <code className="text-gray-400">circulations.svg</code> to populate working timetables for the Rosters portal, or import a JSON file with the same roster/train data.
      </p>
      <input ref={inputRef} type="file" accept=".svg" className={inputCls} onChange={handleImport} />
      <input ref={jsonInputRef} type="file" accept=".json" className={inputCls} onChange={handleImportJson} />
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => inputRef.current?.click()}
          disabled={busy || busyJson || deleting}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white text-sm"
        >
          <Upload className="w-4 h-4" />
          {busy ? '…' : t(l, 'admin_circulations_import')}
        </button>
        <button
          onClick={() => jsonInputRef.current?.click()}
          disabled={busy || busyJson || deleting}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white text-sm"
        >
          <Upload className="w-4 h-4" />
          {busyJson ? '…' : t(l, 'admin_circulations_import_json')}
        </button>
        {count > 0 && (
          <button
            onClick={handleDelete}
            disabled={busy || busyJson || deleting}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-900/60 hover:bg-red-800 disabled:opacity-50 text-red-400 text-sm"
          >
            <Trash2 className="w-4 h-4" />
            {deleting ? '…' : t(l, 'admin_circulations_delete')}
          </button>
        )}
      </div>
      {msg && (
        <p className={`text-xs ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>
          {msg.ok
            ? (msg.count > 0 ? `✓ ${msg.count} ${t(l, 'admin_circulations_imported')}` : `✓ ${t(l, 'admin_circulations_none')}`)
            : `Error: ${msg.error}`}
        </p>
      )}
    </section>
  )
}

export default function AdminPanel() {
  const { session, persistSession, lang, changeLang, layout, shortcutMap, theme, changeTheme, defaultAlertSound } = useApp()
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const [soundUploading, setSoundUploading] = useState(false)
  const [soundMsg, setSoundMsg] = useState('')
  const [defaultAlertMsg, setDefaultAlertMsg] = useState('')
  const [sounds, setSounds] = useState([])
  const [timetables, setTimetables] = useState([])
  const [timetableUploading, setTimetableUploading] = useState(false)
  const [timetableMsg, setTimetableMsg] = useState('')
  const [confirmAction, setConfirmAction] = useState(null) // 'delete' | 'reset'
  const [expandedStation, setExpandedStation] = useState(null)
  const [soundLibraryOpen, setSoundLibraryOpen] = useState(false)
  const [timetableLibOpen, setTimetableLibOpen] = useState(false)
  const [configImportMsg, setConfigImportMsg] = useState('')
  const [addNeighborState] = useState({})
  const [rosterPasswordInput, setRosterPasswordInput] = useState('')
  const [rosterPasswordMsg, setRosterPasswordMsg] = useState('')
  const [adminPasswordInput, setAdminPasswordInput] = useState('')
  const [adminPasswordMsg, setAdminPasswordMsg] = useState('')
  const [removalPasswordInput, setRemovalPasswordInput] = useState('')
  const [removalPasswordMsg, setRemovalPasswordMsg] = useState('')
  const [clockAdminPasswordInput, setClockAdminPasswordInput] = useState('')
  const [clockAdminPasswordMsg, setClockAdminPasswordMsg] = useState('')
  const [stationPasswordMap, setStationPasswordMap] = useState({}) // { stationId: hasCustomPassword }
  const [stationPasswordInputs, setStationPasswordInputs] = useState({}) // { stationId: value }
  const [stationPasswordMsgs, setStationPasswordMsgs] = useState({}) // { stationId: msg }
  const fileRef = useRef()
  const soundFileRef = useRef()
  const timetableFileRef = useRef()
  const configImportRef = useRef()

  function authHeader() {
    return session?.token ? { Authorization: `Bearer ${session.token}` } : {}
  }

  async function exportAllConfig() {
    const res = await fetch('/api/admin/station-config', { headers: authHeader() })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'station-config.json'; a.click()
    URL.revokeObjectURL(url)
  }

  async function exportStationConfig(stationId) {
    const res = await fetch(`/api/admin/station-config/${stationId}`, { headers: authHeader() })
    if (!res.ok) return
    const blob = await res.blob()
    const cd = res.headers.get('Content-Disposition') || ''
    const filename = cd.match(/filename="([^"]+)"/)?.[1] || `station-config-${stationId}.json`
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }

  async function handleConfigImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setConfigImportMsg('')
    try {
      const text = await file.text()
      const json = JSON.parse(text)
      const res = await fetch('/api/admin/station-config', {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      })
      const data = await res.json()
      setConfigImportMsg(res.ok ? `✓ Applied to ${data.applied} station(s)` : `Error: ${data.error}`)
    } catch (err) {
      setConfigImportMsg(`Error: ${err.message}`)
    }
    e.target.value = ''
    setTimeout(() => setConfigImportMsg(''), 4000)
  }

  async function loadSounds() {
    try {
      const res = await fetch('/api/admin/sounds', { headers: authHeader() })
      const data = await res.json()
      if (res.ok) setSounds(Array.isArray(data.sounds) ? data.sounds : [])
    } catch {}
  }

  async function loadPasswords() {
    try {
      const res = await fetch('/api/admin/passwords', { headers: authHeader() })
      if (!res.ok) return
      const data = await res.json()
      setRosterPasswordInput(data.rosterPassword || '')
      setAdminPasswordInput(data.adminPassword || '')
      setRemovalPasswordInput(data.removalPassword || '')
      setClockAdminPasswordInput(data.clockAdminPassword || '')
      setStationPasswordMap(data.stations || {})
    } catch {}
  }

  async function loadTimetables() {
    try {
      const res = await fetch('/api/timetables')
      if (res.ok) {
        const data = await res.json()
        setTimetables(data.files || [])
      }
    } catch {}
  }

  useEffect(() => {
    if (session?.token) {
      loadSounds()
      loadTimetables()
      loadPasswords()
    }
  }, [session?.token])

  // ── ZIP Import ──────────────────────────────────────────────────────────────
  async function handleImport(e) {
    e.preventDefault()
    const file = fileRef.current?.files?.[0]
    if (!file) return
    setUploading(true)
    setUploadMsg('')
    try {
      const fd = new FormData()
      fd.append('zipfile', file)
      const res = await fetch('/api/admin/import', { method: 'POST', headers: authHeader(), body: fd })
      const data = await res.json()
      if (res.ok) setUploadMsg(`✓ Imported ${data.stationCount} stations`)
      else setUploadMsg(`✗ ${data.error}`)
    } catch (e) {
      setUploadMsg(`✗ ${e.message}`)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  // ── Delete layout ───────────────────────────────────────────────────────────
  async function handleDelete() {
    const res = await fetch('/api/admin/layout', { method: 'DELETE', headers: authHeader() })
    if (res.ok) setConfirmAction(null)
  }

  // ── Reset layout ────────────────────────────────────────────────────────────
  async function handleReset() {
    const res = await fetch('/api/admin/reset', { method: 'POST', headers: authHeader() })
    if (res.ok) setConfirmAction(null)
  }

  async function handleSoundUpload(e) {
    e.preventDefault()
    const file = soundFileRef.current?.files?.[0]
    if (!file) return
    setSoundUploading(true)
    setSoundMsg('')
    try {
      const fd = new FormData()
      fd.append('soundfile', file)
      const res = await fetch('/api/admin/sounds', { method: 'POST', headers: authHeader(), body: fd })
      const data = await res.json()
      if (res.ok) {
        setSoundMsg(`✓ ${data.filename}`)
        await loadSounds()
      } else {
        setSoundMsg(`✗ ${data.error}`)
      }
    } catch (e) {
      setSoundMsg(`✗ ${e.message}`)
    } finally {
      setSoundUploading(false)
      if (soundFileRef.current) soundFileRef.current.value = ''
    }
  }

  async function deleteSound(filename) {
    if (!window.confirm(t(lang, 'admin_sounds_delete_confirm'))) return
    const res = await fetch(`/api/admin/sounds/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      headers: authHeader(),
    })
    const data = await res.json()
    if (res.ok) {
      setSoundMsg('✓ Deleted')
      await loadSounds()
    } else {
      setSoundMsg(`✗ ${data.error}`)
    }
  }

  function playSound(filename) {
    try {
      new Audio(`/sounds/${encodeURIComponent(filename)}`).play().catch(() => {})
    } catch {}
  }

  async function handleTimetableUpload(e) {
    e.preventDefault()
    const file = timetableFileRef.current?.files?.[0]
    if (!file) return
    setTimetableUploading(true)
    setTimetableMsg('')
    try {
      const fd = new FormData()
      fd.append('svgfile', file)
      const res = await fetch('/api/admin/timetables', { method: 'POST', headers: authHeader(), body: fd })
      const data = await res.json()
      if (res.ok) {
        setTimetableMsg('OK: ' + data.filename)
        await loadTimetables()
      } else setTimetableMsg('Error: ' + data.error)
    } catch (err) {
      setTimetableMsg('Error: ' + err.message)
    } finally {
      setTimetableUploading(false)
      if (timetableFileRef.current) timetableFileRef.current.value = ''
    }
  }

  async function deleteTimetable(filename) {
    if (!window.confirm(t(lang, 'admin_timetable_delete_confirm', { name: filename }))) return
    const res = await fetch('/api/admin/timetables/' + encodeURIComponent(filename), { method: 'DELETE', headers: authHeader() })
    if (res.ok) {
      setTimetableMsg(t(lang, 'admin_timetable_deleted'))
      await loadTimetables()
    }
  }

  // ── Station edit ─────────────────────────────────────────────────────────────
  async function setStationAlertSound(stationId, alertSound) {
    await patchStation(stationId, { alertSound })
  }

  async function saveRosterPassword() {
    setRosterPasswordMsg('')
    const res = await fetch('/api/admin/roster-password', {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: rosterPasswordInput }),
    })
    setRosterPasswordMsg(res.ok ? '✓' : '✗')
    setTimeout(() => setRosterPasswordMsg(''), 2000)
  }

  async function saveAdminPassword() {
    setAdminPasswordMsg('')
    const res = await fetch('/api/admin/admin-password', {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: adminPasswordInput }),
    })
    setAdminPasswordMsg(res.ok ? '✓' : '✗')
    setTimeout(() => setAdminPasswordMsg(''), 2000)
  }

  async function saveRemovalPassword() {
    setRemovalPasswordMsg('')
    const res = await fetch('/api/admin/removal-password', {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: removalPasswordInput }),
    })
    setRemovalPasswordMsg(res.ok ? '✓' : '✗')
    setTimeout(() => setRemovalPasswordMsg(''), 2000)
  }

  async function saveClockAdminPassword() {
    setClockAdminPasswordMsg('')
    const res = await fetch('/api/admin/clock-admin-password', {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: clockAdminPasswordInput }),
    })
    setClockAdminPasswordMsg(res.ok ? '✓' : '✗')
    setTimeout(() => setClockAdminPasswordMsg(''), 2000)
  }

  async function saveStationPassword(stationId) {
    const pw = stationPasswordInputs[stationId] ?? ''
    const res = await fetch(`/api/admin/station/${stationId}`, {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    })
    const msg = res.ok ? '✓' : '✗'
    setStationPasswordMsgs(prev => ({ ...prev, [stationId]: msg }))
    if (res.ok) setStationPasswordMap(prev => ({ ...prev, [stationId]: !!pw }))
    setTimeout(() => setStationPasswordMsgs(prev => { const n = { ...prev }; delete n[stationId]; return n }), 2000)
  }

  async function setDefaultAlert(sound) {
    setDefaultAlertMsg('')
    const res = await fetch('/api/admin/default-alert-sound', {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ sound }),
    })
    if (res.ok) setDefaultAlertMsg('✓')
    else setDefaultAlertMsg('✗')
    setTimeout(() => setDefaultAlertMsg(''), 2000)
  }

  async function patchStation(stationId, patch) {
    await fetch(`/api/admin/station/${stationId}`, {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
  }

  async function updateShortcut(shortcut, stationId) {
    await fetch('/api/admin/shortcut-map', {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ shortcut, stationId: stationId || null }),
    })
  }

  // ── Info boxes ───────────────────────────────────────────────────────────────
  const stations = layout ? Object.entries(layout.stations).map(([id, st]) => ({ ...st, id })).sort((a, b) => a.name.localeCompare(b.name)) : []
  const librarySounds = [DEFAULT_SOUND, ...sounds.filter(sound => sound !== DEFAULT_SOUND)]
  const customSounds = sounds.filter(sound => sound !== DEFAULT_SOUND)

  return (
    <div className="min-h-screen bg-gray-950 p-4">
      <div className="max-w-2xl mx-auto space-y-4">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/images/moduly-brno-logo.png" alt="" className="h-10 object-contain" />
            <h1 className="text-xl font-bold text-gray-100">{t(lang, "admin_title")}</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded overflow-hidden border border-gray-700">
              {['CZ', 'SK', 'PL', 'DE', 'HU', 'EN'].map(lc => (
                <button key={lc} onClick={() => changeLang(lc)}
                  className={`px-2 py-1 text-xs font-semibold ${lang === lc ? 'bg-gray-600 text-white' : 'bg-gray-900 text-gray-400'}`}>{lc}</button>
              ))}
            </div>
            <button
              onClick={() => changeTheme(theme === 'dark' ? 'light' : 'dark')}
              className="btn-touch w-9 h-9 text-gray-400 hover:text-gray-200"
              title={theme === 'dark' ? t(lang, 'theme_light') : t(lang, 'theme_dark')}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button onClick={() => persistSession(null)} className="btn-touch w-9 h-9 text-gray-400 hover:text-gray-200" title={t(lang, "admin_logout")}>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── Import ZIP ─────────────────────────────────────────────────────── */}
        <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
          <h2 className="font-semibold text-gray-200 flex items-center gap-2"><Upload className="w-4 h-4 text-gray-400" />{t(lang, "admin_import_zip")}</h2>
          <p className="text-xs text-gray-500">{t(lang, "admin_import_warning")}</p>
          <form onSubmit={handleImport} className="flex gap-2 flex-wrap">
            <input ref={fileRef} type="file" accept=".zip" required className="flex-1 text-sm text-gray-400 file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-gray-700 file:text-gray-200 file:text-sm file:cursor-pointer hover:file:bg-gray-600" />
            <button type="submit" disabled={uploading} className="btn-touch px-4 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm font-semibold rounded-lg">
              {uploading ? '…' : t(lang, 'admin_import_btn')}
            </button>
          </form>
          {uploadMsg && <p className={`text-sm ${uploadMsg.startsWith('✓') ? 'text-gray-300' : 'text-gray-400'}`}>{uploadMsg}</p>}
        </section>

        {/* ── Sound library ───────────────────────────────────────────────────── */}
        <section className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 text-left"
            onClick={() => setSoundLibraryOpen(o => !o)}
          >
            <h2 className="font-semibold text-gray-200">{t(lang, 'admin_sounds_title')}</h2>
            {soundLibraryOpen ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
          </button>
          {soundLibraryOpen && (
            <div className="px-4 pb-4 space-y-3">
              <form onSubmit={handleSoundUpload} className="flex gap-2 flex-wrap">
                <input ref={soundFileRef} type="file" accept="audio/*" className="flex-1 text-sm text-gray-400 file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-gray-700 file:text-gray-200 file:text-sm file:cursor-pointer hover:file:bg-gray-600" />
                <button type="submit" disabled={soundUploading} className="btn-touch px-4 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm font-semibold rounded-lg">
                  {soundUploading ? '…' : t(lang, 'admin_sounds_upload_btn')}
                </button>
              </form>
              {soundMsg && <p className={`text-sm ${soundMsg.startsWith('✓') ? 'text-gray-300' : 'text-gray-400'}`}>{soundMsg}</p>}
              <div className="flex items-center gap-2 mt-1">
                <label className="text-xs text-gray-400 whitespace-nowrap">{t(lang, 'admin_sounds_default_alert')}:</label>
                <select
                  className="flex-1 bg-gray-800 text-gray-200 text-sm rounded px-2 py-1 border border-gray-700"
                  value={defaultAlertSound}
                  onChange={e => setDefaultAlert(e.target.value)}
                >
                  {librarySounds.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
                <button onClick={() => playSound(defaultAlertSound)} className="btn-touch w-8 h-8 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 flex items-center justify-center" title={t(lang, 'action_play')}>
                  <span className="text-sm font-semibold">▶</span>
                </button>
                {defaultAlertMsg && <span className={`text-sm ${defaultAlertMsg.startsWith('✓') ? 'text-green-400' : 'text-red-400'}`}>{defaultAlertMsg}</span>}
              </div>
              <div className="space-y-2">
                {librarySounds.map(filename => {
                  const isDefault = filename === DEFAULT_SOUND
                  return (
                    <div key={filename} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-950/50 px-3 py-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-sm text-gray-200 font-mono truncate">{filename}</span>
                        {isDefault && <span className="text-[10px] uppercase tracking-wide text-gray-500">{t(lang, 'admin_sounds_default')}</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => playSound(filename)} className="btn-touch w-8 h-8 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 flex items-center justify-center" title={t(lang, 'action_play')}>
                          <span className="text-sm font-semibold">▶</span>
                        </button>
                        {!isDefault && (
                          <button onClick={() => deleteSound(filename)} className="btn-touch w-8 h-8 rounded-lg bg-red-800 hover:bg-red-700 text-white flex items-center justify-center" title={t(lang, 'delete')}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </section>

        {/* -- Timetables -- */}
        <section className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 text-left"
            onClick={() => setTimetableLibOpen(o => !o)}
          >
            <h2 className="font-semibold text-gray-200">{t(lang, 'admin_timetables_title')}</h2>
            {timetableLibOpen ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
          </button>
          {timetableLibOpen && (
            <div className="px-4 pb-4 space-y-3">
              <form onSubmit={handleTimetableUpload} className="flex gap-2 flex-wrap">
                <input ref={timetableFileRef} type="file" accept=".svg,image/svg+xml" className="flex-1 text-sm text-gray-400 file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-gray-700 file:text-gray-200 file:text-sm file:cursor-pointer hover:file:bg-gray-600" />
                <button type="submit" disabled={timetableUploading} className="btn-touch px-4 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 text-white text-sm font-semibold rounded-lg">
                  {timetableUploading ? '...' : t(lang, 'admin_timetables_upload')}
                </button>
              </form>
              {timetableMsg && <p className={`text-sm ${timetableMsg.startsWith('OK') ? 'text-gray-300' : 'text-gray-400'}`}>{timetableMsg}</p>}
              <div className="space-y-2">
                {timetables.length === 0 && <p className="text-xs text-gray-600">{t(lang, 'admin_timetables_empty')}</p>}
                {timetables.map(filename => (
                  <div key={filename} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-950/50 px-3 py-2">
                    <span className="text-sm text-gray-200 font-mono truncate">{filename}</span>
                    <div className="flex items-center gap-2">
                      <button onClick={() => window.open('/timetable-viewer?file=' + encodeURIComponent(filename), '_blank')} className="btn-touch w-8 h-8 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 flex items-center justify-center" title={t(lang, 'action_open')}>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteTimetable(filename)} className="btn-touch w-8 h-8 rounded-lg bg-red-800 hover:bg-red-700 text-white flex items-center justify-center" title={t(lang, 'delete')}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ── Layout controls ────────────────────────────────────────────────── */}
        <section className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => setConfirmAction('reset')}
              disabled={!layout}
              className="btn-touch px-3 py-2 bg-amber-700 hover:bg-amber-600 text-white text-sm rounded-lg flex items-center gap-2 disabled:opacity-40"
            >
              <RefreshCw className="w-4 h-4" />
              {t(lang, 'admin_reset_layout')}
            </button>
            <button
              onClick={() => setConfirmAction('delete')}
              disabled={!layout}
              className="btn-touch px-3 py-2 bg-red-800 hover:bg-red-700 text-white text-sm rounded-lg flex items-center gap-2 disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
              {t(lang, 'admin_delete_layout')}
            </button>
          </div>
        </section>

        {/* ── Session time / train expiry ────────────────────────────────────── */}
        {layout && (
          <TimeAdvanceSection authHeader={authHeader} lang={lang} />
        )}

        {/* ── Model clock ────────────────────────────────────────────────────── */}
        <ClockSection authHeader={authHeader} lang={lang} />

        {/* ── TimeKeeper synchronization ─────────────────────────────────────── */}
        <TimekeeperSection authHeader={authHeader} lang={lang} />

        {/* ── Circulations SVG import ────────────────────────────────────────── */}
        <CirculationsSection authHeader={authHeader} lang={lang} />

        {/* ── Station config export / import ─────────────────────────────────── */}
        {layout && (
          <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
            <h2 className="font-semibold text-gray-200">{t(lang, 'admin_config_export_title')}</h2>
            <div className="flex flex-wrap gap-2 items-center">
              <button
                onClick={exportAllConfig}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm"
              >
                <Download className="w-4 h-4" />
                {t(lang, 'admin_config_export_all')}
              </button>
              <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm cursor-pointer">
                <Upload className="w-4 h-4" />
                {t(lang, 'admin_config_import')}
                <input ref={configImportRef} type="file" accept=".json" className="hidden" onChange={handleConfigImport} />
              </label>
              {configImportMsg && <span className="text-xs text-emerald-400">{configImportMsg}</span>}
            </div>
            <p className="text-xs text-gray-600">{t(lang, 'admin_config_export_hint')}</p>
          </section>
        )}

        {/* ── Station configuration ──────────────────────────────────────────── */}
        {layout && (
          <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
            <h2 className="font-semibold text-gray-200">{t(lang, 'admin_stations_title')}</h2>
            {stations.length === 0 && <p className="text-gray-500 text-sm">{t(lang, 'admin_no_layout')}</p>}
            {stations.map(st => {
              const isExpanded = expandedStation === st.id
              // For L/R: use server data directly (updated via socket after each toggle save)
              const currentLeft = st.left || []
              const currentRight = st.right || []
              // Stable alphabetical order — never changes when toggling left/right
              const allNeighbors = [...new Set([...currentLeft, ...currentRight])].sort()

              async function moveNeighbor(nb, to) {
                const newLeft = to === 'left'
                  ? [...currentLeft.filter(x => x !== nb), nb]
                  : currentLeft.filter(x => x !== nb)
                const newRight = to === 'right'
                  ? [...currentRight.filter(x => x !== nb), nb]
                  : currentRight.filter(x => x !== nb)
                await fetch(`/api/admin/station/${st.id}`, {
                  method: 'PATCH',
                  headers: { ...authHeader(), 'Content-Type': 'application/json' },
                  body: JSON.stringify({ left: newLeft, right: newRight }),
                })
              }

              async function removeNeighbor(nb) {
                const newLeft = currentLeft.filter(x => x !== nb)
                const newRight = currentRight.filter(x => x !== nb)
                await fetch(`/api/admin/station/${st.id}`, {
                  method: 'PATCH',
                  headers: { ...authHeader(), 'Content-Type': 'application/json' },
                  body: JSON.stringify({ left: newLeft, right: newRight }),
                })
              }

              return (
                <div key={st.id} className="border border-gray-800 rounded-lg overflow-hidden">
                  <button
                    className="w-full flex items-center justify-between px-4 py-3 bg-gray-800/50 hover:bg-gray-800 text-left"
                    onClick={() => setExpandedStation(isExpanded ? null : st.id)}
                  >
                    <span className="font-medium text-gray-200">{st.name}</span>
                    <span className="text-xs text-gray-500 mr-2">
                      {currentLeft.length} L / {currentRight.length} R
                    </span>
                    <button
                      onClick={e => { e.stopPropagation(); exportStationConfig(st.id) }}
                      className="mr-2 p-1 rounded hover:bg-gray-700 text-gray-500 hover:text-gray-300"
                      title={t(lang, 'admin_config_export_station')}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async e => {
                        e.stopPropagation()
                        if (!window.confirm(t(lang, 'admin_station_delete_confirm', { name: st.name }))) return
                        const res = await fetch(`/api/admin/station/${st.id}`, { method: 'DELETE', headers: authHeader() })
                        if (!res.ok) { const d = await res.json(); alert(d.error || 'Error') }
                      }}
                      disabled={allNeighbors.length > 0}
                      className="mr-2 p-1 rounded hover:bg-gray-700 text-red-500 hover:text-red-400 disabled:opacity-25 disabled:cursor-not-allowed"
                      title={allNeighbors.length > 0 ? t(lang, 'admin_station_delete_blocked') : t(lang, 'admin_station_delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-500 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-500 flex-shrink-0" />}
                  </button>
                  {isExpanded && (
                    <div className="px-4 py-3 space-y-4 bg-gray-900">

                      {/* Neighbor assignment — auto-saves on toggle */}
                      <div>
                        <label className="block text-xs text-gray-500 uppercase tracking-wider mb-2">{t(lang, 'route_panel_title')}</label>
                        <div className="space-y-2">
                          {allNeighbors.map(nb => {
                            const side = currentLeft.includes(nb) ? 'left' : 'right'
                            const resolvedId = resolveNeighborId(nb, layout.stations, shortcutMap)
                            const resolvedName = layout?.stations[resolvedId]?.name
                            const isUnresolved = !resolvedName
                            const slotCount = (st.blockSlots || {})[resolvedId] || 1
                            const setSlotCount = async (count) => {
                              if (!resolvedId || count < 1) return
                              await fetch(`/api/admin/station/${st.id}`, {
                                method: 'PATCH',
                                headers: { ...authHeader(), 'Content-Type': 'application/json' },
                                body: JSON.stringify({ blockSlots: { [resolvedId]: count } }),
                              })
                            }
                            const defaultSlot = (st.defaultBlockSlot || {})[resolvedId] || 0
                            const setDefaultSlot = async (slot) => {
                              if (!resolvedId) return
                              await fetch(`/api/admin/station/${st.id}`, {
                                method: 'PATCH',
                                headers: { ...authHeader(), 'Content-Type': 'application/json' },
                                body: JSON.stringify({ defaultBlockSlot: { [resolvedId]: slot } }),
                              })
                            }

                            return (
                              <div key={nb} className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <div className="flex-shrink-0 min-w-0">
                                    <span className="text-xs font-mono text-gray-400 bg-gray-800 rounded px-1.5 py-0.5">{nb}</span>
                                    {resolvedName
                                      ? <span className="ml-1.5 text-sm text-gray-200">{resolvedName}</span>
                                      : <span className="ml-1.5 text-xs text-amber-400">⚠ unresolved</span>
                                    }
                                  </div>
                                  {/* Block slot count +/- */}
                                  {resolvedId && (
                                    <div className="flex items-center gap-1 ml-auto">
                                      <span className="text-xs text-gray-500">{t(lang, 'admin_blocks_label')}</span>
                                      <button
                                        onClick={() => setSlotCount(slotCount - 1)}
                                        disabled={slotCount <= 1}
                                        className="w-6 h-6 flex items-center justify-center rounded bg-gray-800 hover:bg-gray-700 text-gray-400 disabled:opacity-30"
                                      ><Minus className="w-3 h-3" /></button>
                                      <span className="text-sm font-mono w-5 text-center text-gray-200">{slotCount}</span>
                                      <button
                                        onClick={() => setSlotCount(slotCount + 1)}
                                        className="w-6 h-6 flex items-center justify-center rounded bg-gray-800 hover:bg-gray-700 text-gray-400"
                                      ><Plus className="w-3 h-3" /></button>
                                    </div>
                                  )}
                                  {/* Default block slot used when offering without an explicit slot picker — only relevant
                                      for stations using the simplified driver view (no slot-picker UI there) */}
                                  {resolvedId && slotCount > 1 && st.hiddenSimplified && (
                                    <div className="flex items-center gap-1">
                                      <span className="text-xs text-gray-500">{t(lang, 'admin_default_block_label')}</span>
                                      <select
                                        value={defaultSlot}
                                        onChange={e => setDefaultSlot(parseInt(e.target.value, 10))}
                                        className="bg-gray-800 border border-gray-700 rounded px-1.5 py-1 text-xs text-gray-200 focus:outline-none focus:border-gray-400"
                                      >
                                        {Array.from({ length: slotCount }, (_, i) => (
                                          <option key={i} value={i}>{i + 1}</option>
                                        ))}
                                      </select>
                                    </div>
                                  )}
                                  <div className="flex rounded-lg overflow-hidden border border-gray-700">
                                    <button
                                      onClick={() => moveNeighbor(nb, 'left')}
                                      className={`px-3 py-1.5 text-xs font-semibold transition-colors ${side === 'left' ? 'bg-gray-600 text-white' : 'bg-gray-900 text-gray-500 hover:text-gray-300'}`}
                                    >← L</button>
                                    <button
                                      onClick={() => moveNeighbor(nb, 'right')}
                                      className={`px-3 py-1.5 text-xs font-semibold transition-colors ${side === 'right' ? 'bg-gray-600 text-white' : 'bg-gray-900 text-gray-500 hover:text-gray-300'}`}
                                    >R →</button>
                                  </div>
                                  <button
                                    onClick={() => removeNeighbor(nb)}
                                    title={t(lang, 'admin_remove_neighbor')}
                                    className="flex-shrink-0 p-1.5 rounded bg-red-900/40 hover:bg-red-800/60 text-red-400"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                {/* Shortcut mapping override */}
                                <div className="flex items-center gap-2 pl-1">
                                  <span className="text-xs text-gray-500">{t(lang, 'admin_shortcut_maps_to')}</span>
                                  <select
                                    value={shortcutMap[nb] || ''}
                                    onChange={e => updateShortcut(nb, e.target.value || null)}
                                    className={`flex-1 bg-gray-800 border rounded px-2 py-1 text-sm focus:outline-none focus:border-gray-400 ${isUnresolved ? 'border-amber-600 text-amber-300' : 'border-gray-700 text-gray-300'}`}
                                  >
                                    <option value="">{resolvedName ? `auto: ${resolvedName}` : t(lang, 'admin_add_neighbor_select')}</option>
                                    {Object.entries(layout.stations)
                                      .sort((a, b) => a[1].name.localeCompare(b[1].name))
                                      .map(([sid, stn]) => (
                                        <option key={sid} value={sid}>{stn.name}</option>
                                      ))
                                    }
                                  </select>
                                </div>
                              </div>
                            )
                          })}
                          {allNeighbors.length === 0 && <p className="text-gray-600 text-xs">{t(lang, 'admin_no_neighbors_detected')}</p>}
                        </div>
                      </div>

                      {/* Dispatcher Password */}
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_station_password')}</label>
                        <div className="flex gap-2 items-center">
                          <input
                            type="password"
                            className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                            placeholder={stationPasswordMap[st.id] ? t(lang, 'admin_password_custom_set') : t(lang, 'admin_password_default')}
                            value={stationPasswordInputs[st.id] ?? ''}
                            onChange={e => setStationPasswordInputs(prev => ({ ...prev, [st.id]: e.target.value }))}
                          />
                          <button
                            onClick={() => saveStationPassword(st.id)}
                            className="btn-touch px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-lg"
                          >
                            {t(lang, 'admin_password_save')}
                          </button>
                          {stationPasswordMsgs[st.id] && (
                            <span className={`text-sm ${stationPasswordMsgs[st.id] === '✓' ? 'text-green-400' : 'text-red-400'}`}>{stationPasswordMsgs[st.id]}</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-600 mt-1">{t(lang, 'admin_station_password_hint')}</p>
                      </div>

                      {/* Tracks */}
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_station_tracks')}</label>
                        <input
                          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                          defaultValue={st.tracks || ''}
                          placeholder=""
                          key={`tracks-${st.id}`}
                          onBlur={e => patchStation(st.id, { tracks: e.target.value })}
                        />
                        <p className="text-xs text-gray-600 mt-1">{t(lang, 'admin_station_tracks_hint')}</p>
                      </div>

                      {/* Phone */}
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_station_phone')}</label>
                        <input
                          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                          defaultValue={st.phone || ''}
                          placeholder=""
                          onBlur={e => patchStation(st.id, { phone: e.target.value })}
                        />
                      </div>

                      {/* Phone font size */}
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_phone_size')}</label>
                        <div className="flex gap-1 flex-wrap">
                          {FONT_SIZES.map(fs => (
                            <button
                              key={fs}
                              onClick={() => patchStation(st.id, { phoneFontSize: fs })}
                              className={`px-2 py-1 rounded text-xs border transition-colors ${(st.phoneFontSize || 'text-base') === fs ? 'border-gray-400 bg-gray-700 text-white' : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-500'}`}
                            >
                              {fs.replace('text-', '')}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_station_alert_sound')}</label>
                        <select
                          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                          value={st.alertSound || ''}
                          onChange={e => setStationAlertSound(st.id, e.target.value)}
                        >
                          <option value="">{t(lang, 'admin_sounds_default')}</option>
                          {customSounds.map(sound => (
                            <option key={sound} value={sound}>{sound}</option>
                          ))}
                        </select>
                      </div>

                      {/* Hidden station toggle */}
                      <div className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2">
                        <div>
                          <p className="text-sm text-gray-200 font-medium">{t(lang, 'admin_hidden_station')}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{t(lang, 'admin_hidden_station_desc')}</p>
                        </div>
                        <button
                          onClick={() => patchStation(st.id, { hiddenStation: !st.hiddenStation })}
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${st.hiddenStation ? 'bg-amber-600' : 'bg-gray-600'}`}
                        >
                          <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition duration-200 ${st.hiddenStation ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      </div>

                      {/* Hidden station timeout */}
                      {!!st.hiddenStation && (
                        <div>
                          <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_hidden_timeout')}</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              max="120"
                              className="w-24 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                              defaultValue={st.hiddenTimeout ?? 3}
                              key={st.id}
                              onBlur={e => patchStation(st.id, { hiddenTimeout: Math.max(1, parseInt(e.target.value) || 3) })}
                            />
                            <span className="text-xs text-gray-500">{t(lang, 'admin_hidden_timeout_unit')}</span>
                          </div>
                        </div>
                      )}

                      {/* Simplified view toggle — independent of automatic */}
                      <div className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2">
                        <div>
                          <p className="text-sm text-gray-200 font-medium">{t(lang, 'admin_simplified_view')}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{t(lang, 'admin_simplified_view_desc')}</p>
                        </div>
                        <button
                          onClick={() => patchStation(st.id, { hiddenSimplified: !st.hiddenSimplified })}
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${st.hiddenSimplified ? 'bg-blue-600' : 'bg-gray-600'}`}
                        >
                          <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition duration-200 ${st.hiddenSimplified ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        )}

        {/* ── Info Boxes removed — load/unload shown directly in dispatcher info modal ── */}

        {/* ── Passwords ──────────────────────────────────────────────────────── */}
        <section className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-4">
          <h2 className="font-semibold text-gray-200">{t(lang, 'admin_passwords_title')}</h2>

          {/* Admin password */}
          <div>
            <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_admin_password')}</label>
            <div className="flex gap-2 items-center">
              <input
                type="password"
                className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                placeholder={t(lang, 'admin_admin_password_placeholder')}
                value={adminPasswordInput}
                onChange={e => setAdminPasswordInput(e.target.value)}
              />
              <button
                onClick={saveAdminPassword}
                className="btn-touch px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-lg"
              >
                {t(lang, 'admin_password_save')}
              </button>
              {adminPasswordMsg && <span className={`text-sm ${adminPasswordMsg === '✓' ? 'text-green-400' : 'text-red-400'}`}>{adminPasswordMsg}</span>}
            </div>
            <p className="text-xs text-gray-600 mt-1">{t(lang, 'admin_admin_password_hint')}</p>
          </div>

          {/* Roster password */}
          <div>
            <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_roster_password')}</label>
            <div className="flex gap-2 items-center">
              <input
                type="password"
                className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                placeholder={t(lang, 'admin_roster_password_placeholder')}
                value={rosterPasswordInput}
                onChange={e => setRosterPasswordInput(e.target.value)}
              />
              <button
                onClick={saveRosterPassword}
                className="btn-touch px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-lg"
              >
                {t(lang, 'admin_password_save')}
              </button>
              {rosterPasswordMsg && <span className={`text-sm ${rosterPasswordMsg === '✓' ? 'text-green-400' : 'text-red-400'}`}>{rosterPasswordMsg}</span>}
            </div>
            <p className="text-xs text-gray-600 mt-1">{t(lang, 'admin_roster_password_hint')}</p>
          </div>

          {/* Train removal password */}
          <div>
            <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_removal_password')}</label>
            <div className="flex gap-2 items-center">
              <input
                type="password"
                className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                placeholder={t(lang, 'admin_removal_password_placeholder')}
                value={removalPasswordInput}
                onChange={e => setRemovalPasswordInput(e.target.value)}
              />
              <button
                onClick={saveRemovalPassword}
                className="btn-touch px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-lg"
              >
                {t(lang, 'admin_password_save')}
              </button>
              {removalPasswordMsg && <span className={`text-sm ${removalPasswordMsg === '✓' ? 'text-green-400' : 'text-red-400'}`}>{removalPasswordMsg}</span>}
            </div>
            <p className="text-xs text-gray-600 mt-1">{t(lang, 'admin_removal_password_hint')}</p>
          </div>

          {/* Clock admin password (delegated access to public /clock view controls) */}
          <div>
            <label className="block text-xs text-gray-500 mb-1">{t(lang, 'admin_clock_admin_password')}</label>
            <div className="flex gap-2 items-center">
              <input
                type="password"
                className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                placeholder={t(lang, 'admin_clock_admin_password_placeholder')}
                value={clockAdminPasswordInput}
                onChange={e => setClockAdminPasswordInput(e.target.value)}
              />
              <button
                onClick={saveClockAdminPassword}
                className="btn-touch px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-lg"
              >
                {t(lang, 'admin_password_save')}
              </button>
              {clockAdminPasswordMsg && <span className={`text-sm ${clockAdminPasswordMsg === '✓' ? 'text-green-400' : 'text-red-400'}`}>{clockAdminPasswordMsg}</span>}
            </div>
            <p className="text-xs text-gray-600 mt-1">{t(lang, 'admin_clock_admin_password_hint')}</p>
          </div>
        </section>

        {!layout && (
          <div className="text-center text-gray-500 py-8">{t(lang, 'admin_no_layout')}</div>
        )}
      </div>

      {/* ── Confirm modals ──────────────────────────────────────────────────── */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
            <p className="text-gray-100 text-sm">
              {confirmAction === 'delete' ? t(lang, 'admin_delete_confirm') : t(lang, 'admin_reset_confirm')}
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmAction(null)} className="flex-1 py-2 rounded-lg bg-gray-800 text-gray-300 text-sm">{t(lang, 'cancel_btn')}</button>
              <button
                onClick={confirmAction === 'delete' ? handleDelete : handleReset}
                className={`flex-1 py-2 rounded-lg text-white text-sm font-semibold ${confirmAction === 'delete' ? 'bg-red-800 hover:bg-red-700' : 'bg-amber-700 hover:bg-amber-600'}`}
              >
                {t(lang, 'confirm_btn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
