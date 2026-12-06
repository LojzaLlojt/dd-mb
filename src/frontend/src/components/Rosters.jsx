import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { t } from '../i18n'
import { Users, LogOut, Check, Menu, X, Moon, Sun, RotateCcw, CalendarDays, ArrowRightLeft, BarChart3, Trash2, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'

function authHeader(token) {
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function formatHistoryDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}


function BurgerMenu({
  lang,
  changeLang,
  theme,
  changeTheme,
  onLogout,
  onReset,
  onSwitchDay,
  onResetNextDay,
  onShowStats,
}) {
  const [open, setOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmSwitchDay, setConfirmSwitchDay] = useState(false)
  const [confirmResetNextDay, setConfirmResetNextDay] = useState(false)

  const close = () => {
    setOpen(false)
    setConfirmReset(false)
    setConfirmSwitchDay(false)
    setConfirmResetNextDay(false)
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="btn-touch w-10 h-10 text-gray-400 hover:text-gray-100 flex items-center justify-center"
      >
        {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {open && (
        <div className="fixed inset-0 z-40" onClick={close}>
          <div
            className="absolute right-3 top-14 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-64 py-2"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-2">
              <span className="text-xs text-gray-500 uppercase tracking-wider">
                {t(lang, 'header_menu_language')}
              </span>
              <div className="flex gap-1 mt-2 flex-wrap">
                {['CZ', 'SK', 'PL', 'DE', 'HU', 'EN'].map(lc => (
                  <button
                    key={lc}
                    onClick={() => changeLang(lc)}
                    className={`flex-1 py-1.5 rounded text-sm font-semibold transition-colors ${lang === lc ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                  >
                    {lc}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-800 my-1" />

            <div className="px-4 py-2">
              <span className="text-xs text-gray-500 uppercase tracking-wider">
                {t(lang, 'header_menu_theme')}
              </span>
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => changeTheme('dark')}
                  className={`flex-1 py-1.5 rounded text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${theme === 'dark' ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  {t(lang, 'theme_dark')}
                </button>
                <button
                  onClick={() => changeTheme('light')}
                  className={`flex-1 py-1.5 rounded text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${theme === 'light' ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  {t(lang, 'theme_light')}
                </button>
              </div>
            </div>

            <div className="border-t border-gray-800 my-1" />

            {!confirmSwitchDay ? (
              <button
                onClick={() => setConfirmSwitchDay(true)}
                className="w-full text-left px-4 py-3 text-sm text-blue-400 hover:bg-gray-800 flex items-center gap-3"
              >
                <ArrowRightLeft className="w-4 h-4" />
                {t(lang, 'roster_switch_day')}
              </button>
            ) : (
              <div className="px-4 py-2 space-y-2">
                <p className="text-xs text-blue-400">{t(lang, 'roster_switch_day_confirm')}</p>
                <div className="flex gap-2">
                  <button
                    onClick={async () => { await onSwitchDay(); close() }}
                    className="flex-1 py-1.5 rounded text-xs bg-blue-700 hover:bg-blue-600 text-white font-semibold"
                  >
                    {t(lang, 'roster_switch_day_btn')}
                  </button>
                  <button
                    onClick={() => setConfirmSwitchDay(false)}
                    className="flex-1 py-1.5 rounded text-xs bg-gray-700 hover:bg-gray-600 text-gray-300"
                  >
                    {t(lang, 'roster_cancel')}
                  </button>
                </div>
              </div>
            )}

            {!confirmResetNextDay ? (
              <button
                onClick={() => setConfirmResetNextDay(true)}
                className="w-full text-left px-4 py-3 text-sm text-sky-400 hover:bg-gray-800 flex items-center gap-3"
              >
                <CalendarDays className="w-4 h-4" />
                {t(lang, 'roster_reset_next_day')}
              </button>
            ) : (
              <div className="px-4 py-2 space-y-2">
                <p className="text-xs text-sky-400">{t(lang, 'roster_reset_next_day_confirm')}</p>
                <div className="flex gap-2">
                  <button
                    onClick={async () => { await onResetNextDay(); close() }}
                    className="flex-1 py-1.5 rounded text-xs bg-sky-700 hover:bg-sky-600 text-white font-semibold"
                  >
                    {t(lang, 'roster_reset_btn')}
                  </button>
                  <button
                    onClick={() => setConfirmResetNextDay(false)}
                    className="flex-1 py-1.5 rounded text-xs bg-gray-700 hover:bg-gray-600 text-gray-300"
                  >
                    {t(lang, 'roster_cancel')}
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={async () => { await onShowStats(); close() }}
              className="w-full text-left px-4 py-3 text-sm text-emerald-400 hover:bg-gray-800 flex items-center gap-3"
            >
              <BarChart3 className="w-4 h-4" />
              {t(lang, 'roster_stats_title')}
            </button>

            <div className="border-t border-gray-800 my-1" />

            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="w-full text-left px-4 py-3 text-sm text-amber-400 hover:bg-gray-800 flex items-center gap-3"
              >
                <RotateCcw className="w-4 h-4" />
                {t(lang, 'roster_reset_assignments')}
              </button>
            ) : (
              <div className="px-4 py-2 space-y-2">
                <p className="text-xs text-amber-400">{t(lang, 'roster_reset_confirm')}</p>
                <div className="flex gap-2">
                  <button
                    onClick={async () => { await onReset(); close() }}
                    className="flex-1 py-1.5 rounded text-xs bg-red-800 hover:bg-red-700 text-white font-semibold"
                  >
                    {t(lang, 'roster_reset_btn')}
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 py-1.5 rounded text-xs bg-gray-700 hover:bg-gray-600 text-gray-300"
                  >
                    {t(lang, 'roster_cancel')}
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-gray-800 my-1" />

            <button
              onClick={() => { onLogout(); close() }}
              className="w-full text-left px-4 py-3 text-sm text-gray-400 hover:bg-gray-800 flex items-center gap-3"
            >
              <LogOut className="w-4 h-4" />
              {t(lang, 'header_menu_logoff')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function SortIcon({ col, sortCol, sortDir }) {
  if (sortCol !== col) return <ChevronsUpDown className="w-3 h-3 text-gray-600 inline ml-1" />
  return sortDir === 'asc'
    ? <ChevronUp className="w-3 h-3 text-blue-400 inline ml-1" />
    : <ChevronDown className="w-3 h-3 text-blue-400 inline ml-1" />
}

function SortableHeader({ lang, sortCol, sortDir, onSort }) {
  const th = (col, label) => (
    <th
      className={`px-4 py-2 cursor-pointer select-none hover:text-gray-300 ${sortCol === col ? 'text-blue-400' : ''}`}
      onClick={() => onSort(col)}
    >
      {label}<SortIcon col={col} sortCol={sortCol} sortDir={sortDir} />
    </th>
  )
  return (
    <tr className="bg-gray-950/60 text-left text-xs uppercase tracking-wide text-gray-500">
      {th('person', t(lang, 'roster_stats_person'))}
      {th('count', t(lang, 'roster_stats_count'))}
      {th('trains', t(lang, 'roster_stats_trains'))}
    </tr>
  )
}

function StatsRow({ stat }) {
  const trains = stat.trains || []
  const typeCounts = {}
  for (const label of trains) {
    const type = label.split(' ')[0] || label
    typeCounts[type] = (typeCounts[type] || 0) + 1
  }
  const typeStr = Object.entries(typeCounts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, n]) => `${type}: ${n}`)
    .join(', ')
  return (
    <tr className="border-t border-gray-800">
      <td className="px-4 py-2 text-gray-200">{stat.person}</td>
      <td className="px-4 py-2 text-gray-300">{stat.count}</td>
      <td className="px-4 py-2 text-gray-400">
        {trains.length === 0 ? '—' : (
          <span>
            <span className="text-gray-200 font-medium">{trains.length}</span>
            {typeStr && <span className="ml-1 text-gray-500">({typeStr})</span>}
          </span>
        )}
      </td>
    </tr>
  )
}

function StatsModal({ lang, history, onClose, onResetHistory }) {
  const entries = useMemo(() => [...history].reverse(), [history])
  const [confirmReset, setConfirmReset] = useState(false)
  const [sortCol, setSortCol] = useState('person')
  const [sortDir, setSortDir] = useState('asc')

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir(col === 'person' ? 'asc' : 'desc') }
  }

  const sortStats = (rows) => {
    return [...rows].sort((a, b) => {
      let cmp = 0
      if (sortCol === 'person') cmp = a.person.localeCompare(b.person)
      else if (sortCol === 'count') cmp = a.count - b.count
      else if (sortCol === 'trains') cmp = (a.trains || []).length - (b.trains || []).length
      return sortDir === 'asc' ? cmp : -cmp
    })
  }

  const overallStats = useMemo(() => {
    const byPerson = new Map()
    for (const entry of history) {
      for (const stat of entry.stats || []) {
        if (!stat.person) continue
        if (!byPerson.has(stat.person)) byPerson.set(stat.person, { count: 0, trains: [] })
        const agg = byPerson.get(stat.person)
        agg.count += stat.count || 0
        agg.trains.push(...(stat.trains || []))
      }
    }
    return Array.from(byPerson.entries())
      .map(([person, agg]) => ({ person, count: agg.count, trains: agg.trains }))
  }, [history])

  return (
    <div className="fixed inset-0 z-50 bg-black/70 p-4" onClick={onClose}>
      <div
        className="mx-auto h-full max-w-6xl bg-gray-950 border border-gray-800 rounded-2xl shadow-2xl flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold text-gray-100">{t(lang, 'roster_stats_title')}</h2>
          <div className="flex items-center gap-3">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-red-900/40 text-red-400 hover:bg-red-900/70 border border-red-800/60 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t(lang, 'roster_stats_reset')}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-red-400">{t(lang, 'roster_stats_reset_confirm')}</span>
                <button
                  onClick={async () => { await onResetHistory(); setConfirmReset(false) }}
                  className="px-3 py-1.5 text-xs rounded-lg bg-red-700 hover:bg-red-600 text-white font-semibold"
                >
                  {t(lang, 'roster_reset_btn')}
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-300"
                >
                  {t(lang, 'roster_cancel')}
                </button>
              </div>
            )}
            <button onClick={onClose} className="text-gray-400 hover:text-gray-200">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {entries.length === 0 ? (
            <p className="text-sm text-gray-500">{t(lang, 'roster_stats_empty')}</p>
          ) : (
            <>
              {/* Overall summary */}
              <section className="rounded-2xl border border-blue-800/60 bg-blue-950/20 overflow-hidden">
                <div className="px-4 py-3 border-b border-blue-800/40">
                  <span className="text-xs uppercase tracking-wide text-blue-400 font-semibold">{t(lang, 'roster_stats_overall')}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <SortableHeader lang={lang} sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    </thead>
                    <tbody>
                      {sortStats(overallStats).map(stat => <StatsRow key={stat.person} stat={stat} />)}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Per-day entries */}
              {entries.map((entry, idx) => (
                <section key={`${entry.date}-${idx}`} className="rounded-2xl border border-gray-800 bg-gray-900/70 overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-800 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs uppercase tracking-wide text-gray-500">{t(lang, 'roster_stats_date')}</span>
                    <span className="text-sm font-medium text-gray-200">{formatHistoryDate(entry.date)}</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <SortableHeader lang={lang} sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      </thead>
                      <tbody>
                        {sortStats(entry.stats || []).map(stat => <StatsRow key={stat.person} stat={stat} />)}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function AssignmentInput({ value, onChange, usedNames, onEnter, onSelectSuggestion, onBlurSave, placeholder, nextDay = false }) {
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [dropPos, setDropPos] = useState({ top: 0, left: 0, width: 0 })
  const inputRef = useRef(null)
  const suggestionSelectedRef = useRef(false)

  const suggestions = useMemo(() => {
    const query = value.trim().toLowerCase()
    const filtered = query
      ? usedNames.filter(name => name.toLowerCase().includes(query) && name !== value)
      : usedNames.filter(name => name !== value)
    return filtered.slice(0, 10)
  }, [usedNames, value])

  const openSuggestions = () => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect()
      setDropPos({ top: rect.bottom + 4, left: rect.left, width: rect.width })
    }
    setShowSuggestions(true)
  }

  const selectSuggestion = (name) => {
    suggestionSelectedRef.current = true
    onChange(name)
    setShowSuggestions(false)
    onSelectSuggestion?.(name)
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={e => { onChange(e.target.value); openSuggestions() }}
        onFocus={openSuggestions}
        onBlur={e => {
          const currentVal = e.target.value
          setTimeout(() => {
            setShowSuggestions(false)
            suggestionSelectedRef.current = false
          }, 150)
          if (!suggestionSelectedRef.current) {
            onBlurSave?.(currentVal)
          }
        }}
        onKeyDown={e => { if (e.key === 'Enter') { onEnter(); e.target.blur() } }}
        placeholder={placeholder}
        className={`w-full rounded px-2 py-1 text-sm text-gray-200 placeholder-gray-500 focus:outline-none min-w-[160px] ${nextDay ? 'bg-blue-950/20 border border-blue-700 focus:border-blue-500' : 'bg-gray-800 border border-gray-700 focus:border-blue-500'}`}
      />
      {showSuggestions && suggestions.length > 0 && (
        <ul
          style={{ position: 'fixed', top: dropPos.top, left: dropPos.left, minWidth: dropPos.width, zIndex: 9999 }}
          className="bg-gray-800 border border-gray-700 rounded shadow-lg text-sm max-h-40 overflow-y-auto"
        >
          {suggestions.map(name => (
            <li
              key={name}
              onMouseDown={() => selectSuggestion(name)}
              className="px-3 py-1.5 cursor-pointer hover:bg-gray-700 text-gray-200"
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SaveButton({ saving, saved, onClick, title, nextDay = false }) {
  return (
    <button
      onClick={onClick}
      disabled={saving}
      title={title}
      className={`w-9 h-9 rounded flex items-center justify-center transition-colors disabled:opacity-50 ${saved ? 'bg-green-700 text-white' : nextDay ? 'bg-blue-700 hover:bg-blue-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-white'}`}
    >
      {saving ? '…' : <Check className="w-4 h-4" />}
    </button>
  )
}

function RosterRow({ lang, session, circulation, nextPerson, usedNames, onSaved, onNextDaySaved }) {
  const [todayValue, setTodayValue] = useState(circulation.person || '')
  const [nextValue, setNextValue] = useState(nextPerson || '')
  const [todaySaving, setTodaySaving] = useState(false)
  const [todaySaved, setTodaySaved] = useState(false)
  const [nextSaving, setNextSaving] = useState(false)
  const [nextSaved, setNextSaved] = useState(false)

  useEffect(() => { setTodayValue(circulation.person || '') }, [circulation.person])
  useEffect(() => { setNextValue(nextPerson || '') }, [nextPerson])

  const flashSaved = (setter) => {
    setter(true)
    setTimeout(() => setter(false), 1500)
  }

  const saveToday = async (nextPerson = todayValue) => {
    const person = nextPerson.trim()
    setTodaySaving(true)
    try {
      const res = await fetch(`/api/circulations/${circulation.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader(session?.token) },
        body: JSON.stringify({ person }),
      })
      if (!res.ok) return
      setTodayValue(person)
      flashSaved(setTodaySaved)
      onSaved(circulation.id, person)
    } finally {
      setTodaySaving(false)
    }
  }

  const saveNextDay = async (nextPerson = nextValue) => {
    const person = nextPerson.trim()
    setNextSaving(true)
    try {
      const res = await fetch(`/api/circulations/${circulation.id}/next-day`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader(session?.token) },
        body: JSON.stringify({ person }),
      })
      if (!res.ok) return
      setNextValue(person)
      flashSaved(setNextSaved)
      onNextDaySaved(circulation.id, person)
    } finally {
      setNextSaving(false)
    }
  }

  const trainLabel = circulation.trains
    .filter(train => train.label)
    .map(train => train.label)
    .join(', ') || '—'

  return (
    <tr className="border-b border-gray-800 hover:bg-gray-800/40">
      <td className="px-3 py-2 font-mono text-sm text-gray-200 whitespace-nowrap">{circulation.name}</td>
      <td className="px-3 py-2 text-xs text-gray-400 max-w-xs">{trainLabel}</td>
      <td className="px-3 py-2">
        <AssignmentInput
          value={todayValue}
          onChange={setTodayValue}
          usedNames={usedNames}
          onEnter={saveToday}
          onSelectSuggestion={saveToday}
          onBlurSave={saveToday}
          placeholder={t(lang, 'roster_assign_placeholder')}
        />
      </td>
      <td className="px-3 py-2">
        <AssignmentInput
          value={nextValue}
          onChange={setNextValue}
          usedNames={usedNames}
          onEnter={saveNextDay}
          onSelectSuggestion={saveNextDay}
          onBlurSave={saveNextDay}
          placeholder={t(lang, 'roster_assign_placeholder')}
          nextDay
        />
      </td>
    </tr>
  )
}

export default function Rosters() {
  const { session, lang, changeLang, theme, changeTheme, persistSession, socket, connected } = useApp()
  const l = lang

  const [circulations, setCirculations] = useState([])
  const [nextDayAssignments, setNextDayAssignments] = useState({})
  const [history, setHistory] = useState([])
  const [showStats, setShowStats] = useState(false)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme || 'dark')
    document.title = `${t(l, 'roster_title')} — DD-MB`
    return () => { document.title = 'DD-MB' }
  }, [theme, l])

  const loadHistory = async () => {
    const res = await fetch('/api/circulations/history', { headers: authHeader(session?.token) })
    if (!res.ok) return
    const data = await res.json()
    setHistory(data.history || [])
  }

  useEffect(() => {
    if (!session?.token) return

    let alive = true
    const loadData = async () => {
      setLoading(true)
      try {
        const [circulationsRes, nextDayRes, historyRes] = await Promise.all([
          fetch('/api/circulations', { headers: authHeader(session?.token) }),
          fetch('/api/circulations/next-day', { headers: authHeader(session?.token) }),
          fetch('/api/circulations/history', { headers: authHeader(session?.token) }),
        ])

        const [circulationsData, nextDayData, historyData] = await Promise.all([
          circulationsRes.ok ? circulationsRes.json() : { circulations: [] },
          nextDayRes.ok ? nextDayRes.json() : { assignments: {} },
          historyRes.ok ? historyRes.json() : { history: [] },
        ])

        if (!alive) return
        setCirculations(circulationsData.circulations || [])
        setNextDayAssignments(nextDayData.assignments || {})
        setHistory(historyData.history || [])
      } finally {
        if (alive) setLoading(false)
      }
    }

    loadData()
    return () => { alive = false }
  }, [session?.token])

  useEffect(() => {
    if (!connected || !socket.current) return undefined

    const handleAssignmentsUpdated = ({ circulations: nextCirculations }) => {
      setCirculations(nextCirculations || [])
    }
    const handleNextDayUpdated = ({ assignments }) => {
      setNextDayAssignments(assignments || {})
    }

    socket.current.on('assignments:updated', handleAssignmentsUpdated)
    socket.current.on('nextDay:updated', handleNextDayUpdated)

    return () => {
      socket.current?.off('assignments:updated', handleAssignmentsUpdated)
      socket.current?.off('nextDay:updated', handleNextDayUpdated)
    }
  }, [connected, socket])

  const handleSaved = (id, person) => {
    setCirculations(prev => prev.map(circulation => (
      circulation.id === id ? { ...circulation, person } : circulation
    )))
  }

  const handleNextDaySaved = (id, person) => {
    setNextDayAssignments(prev => {
      const next = { ...prev }
      if (person) next[id] = person
      else delete next[id]
      return next
    })
  }

  const handleReset = async () => {
    const res = await fetch('/api/circulations/reset-assignments', {
      method: 'POST',
      headers: authHeader(session?.token),
    })
    if (!res.ok) return
    setCirculations(prev => prev.map(circulation => ({ ...circulation, person: '' })))
  }

  const handleResetNextDay = async () => {
    const res = await fetch('/api/circulations/reset-next-day', {
      method: 'POST',
      headers: authHeader(session?.token),
    })
    if (!res.ok) return
    setNextDayAssignments({})
  }

  const handleSwitchDay = async () => {
    const res = await fetch('/api/circulations/switch-day', {
      method: 'POST',
      headers: authHeader(session?.token),
    })
    if (!res.ok) return false

    const data = await res.json()
    setCirculations(prev => prev.map(circulation => ({
      ...circulation,
      person: (nextDayAssignments[circulation.id] || '').trim(),
    })))
    setNextDayAssignments({})
    if (data.snapshot) {
      setHistory(prev => [...prev, data.snapshot].slice(-30))
    }
    return true
  }

  const confirmSwitchDay = async () => {
    if (!window.confirm(t(l, 'roster_switch_day_confirm'))) return
    await handleSwitchDay()
  }

  const handleShowStats = async () => {
    await loadHistory()
    setShowStats(true)
  }

  const handleResetHistory = async () => {
    await fetch('/api/circulations/history', {
      method: 'DELETE',
      headers: authHeader(session?.token),
    })
    setHistory([])
  }

  const usedNames = useMemo(() => (
    [...new Set([
      ...circulations.map(circulation => (circulation.person || '').trim()),
      ...Object.values(nextDayAssignments).map(value => (value || '').trim()),
      ...history.flatMap(entry => (entry.stats || []).map(stat => (stat.person || '').trim())),
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b))
  ), [circulations, nextDayAssignments, history])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    const items = query
      ? circulations.filter(circulation => (
          circulation.name.toLowerCase().includes(query) ||
          (circulation.person || '').toLowerCase().includes(query) ||
          (nextDayAssignments[circulation.id] || '').toLowerCase().includes(query) ||
          circulation.trains.some(train => train.label.toLowerCase().includes(query))
        ))
      : circulations
    return items.slice().sort((a, b) => a.name.localeCompare(b.name))
  }, [circulations, nextDayAssignments, search])

  return (
    <div className="min-h-screen bg-gray-950 text-gray-200">
      <header className="bg-gray-900 border-b border-gray-800 px-4 py-2 flex items-center gap-3">
        <Users className="w-5 h-5 text-blue-400 shrink-0" />
        <h1 className="font-bold text-lg text-gray-100">{t(l, 'roster_title')}</h1>
        {!loading && circulations.length > 0 && (
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
            {circulations.length} {t(l, 'roster_circulations_count_short')}
          </span>
        )}
        <div className="flex-1" />
        <button
          onClick={confirmSwitchDay}
          className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold"
        >
          <ArrowRightLeft className="w-4 h-4" />
          {t(l, 'roster_switch_day_btn')}
        </button>
        <BurgerMenu
          lang={l}
          changeLang={changeLang}
          theme={theme}
          changeTheme={changeTheme}
          onLogout={() => persistSession(null)}
          onReset={handleReset}
          onSwitchDay={handleSwitchDay}
          onResetNextDay={handleResetNextDay}
          onShowStats={handleShowStats}
        />
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {loading ? (
          <p className="text-gray-500 text-sm">{t(l, 'roster_loading')}</p>
        ) : circulations.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-lg">{t(l, 'roster_no_import')}</p>
            <p className="text-sm mt-1 text-gray-600">{t(l, 'roster_no_import_hint')}</p>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t(l, 'roster_search_placeholder')}
                className="w-full max-w-sm bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-gray-500"
              />
              <button
                onClick={handleShowStats}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-700 bg-gray-900 hover:bg-gray-800 text-sm text-gray-200"
              >
                <BarChart3 className="w-4 h-4 text-emerald-400" />
                {t(l, 'roster_stats_title')}
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-gray-800">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-900 text-left text-xs text-gray-500 uppercase tracking-wide">
                    <th className="px-3 py-2">{t(l, 'roster_col_roster')}</th>
                    <th className="px-3 py-2">{t(l, 'roster_col_trains')}</th>
                    <th className="px-3 py-2">{t(l, 'roster_col_person')}</th>
                    <th className="px-3 py-2">{t(l, 'roster_col_next_day')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(circulation => (
                    <RosterRow
                      key={circulation.id}
                      lang={l}
                      session={session}
                      circulation={circulation}
                      nextPerson={nextDayAssignments[circulation.id] || ''}
                      usedNames={usedNames}
                      onSaved={handleSaved}
                      onNextDaySaved={handleNextDaySaved}
                    />
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <p className="text-center text-gray-500 text-sm py-8">{t(l, 'roster_no_results').replace('{q}', search)}</p>
              )}
            </div>
          </>
        )}
      </div>

      {showStats && <StatsModal lang={l} history={history} onClose={() => setShowStats(false)} onResetHistory={handleResetHistory} />}
    </div>
  )
}
