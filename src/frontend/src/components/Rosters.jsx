import React, { useState, useEffect, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { t } from '../i18n'
import { Users, LogOut, Check, Menu, X, Moon, Sun, RotateCcw } from 'lucide-react'

function authHeader(token) {
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ─── Burger menu ──────────────────────────────────────────────────────────────
function BurgerMenu({ lang, changeLang, theme, changeTheme, onLogout, onReset }) {
  const [open, setOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const close = () => { setOpen(false); setConfirmReset(false) }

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
            className="absolute right-3 top-14 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-52 py-2"
            onClick={e => e.stopPropagation()}
          >
            {/* Language */}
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

            {/* Theme */}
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

            {/* Reset assignments */}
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
                    onClick={() => { onReset(); close() }}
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

            {/* Logoff */}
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

// ─── Single roster row ────────────────────────────────────────────────────────
function RosterRow({ lang, circulation, usedNames, onSaved }) {
  const [value, setValue] = useState(circulation.person || '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [dropPos, setDropPos] = useState({ top: 0, left: 0, width: 0 })
  const inputRef = useRef(null)
  const { session } = useApp()

  // Sync when parent resets all
  useEffect(() => { setValue(circulation.person || '') }, [circulation.person])

  const suggestions = value.trim()
    ? usedNames.filter(n => n.toLowerCase().includes(value.toLowerCase()) && n !== value)
    : usedNames.filter(n => n !== value)

  const openSuggestions = () => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect()
      setDropPos({ top: rect.bottom + 4, left: rect.left, width: rect.width })
    }
    setShowSuggestions(true)
  }

  const apply = async (name) => {
    const person = (name ?? value).trim()
    setSaving(true)
    try {
      const res = await fetch(`/api/circulations/${circulation.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader(session?.token) },
        body: JSON.stringify({ person }),
      })
      if (res.ok) {
        setValue(person)
        setSaved(true)
        setTimeout(() => setSaved(false), 1500)
        onSaved(circulation.id, person)
      }
    } finally {
      setSaving(false)
      setShowSuggestions(false)
    }
  }

  const trainLabel = circulation.trains
    .filter(tr => tr.label)
    .map(tr => tr.label)
    .join(', ') || '—'

  return (
    <tr className="border-b border-gray-800 hover:bg-gray-800/40">
      <td className="px-3 py-2 font-mono text-sm text-gray-200 whitespace-nowrap">
        {circulation.name}
      </td>
      <td className="px-3 py-2 text-xs text-gray-400 max-w-xs">
        {trainLabel}
      </td>
      <td className="px-3 py-2 relative">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={e => { setValue(e.target.value); openSuggestions() }}
          onFocus={openSuggestions}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
          onKeyDown={e => { if (e.key === 'Enter') apply() }}
          placeholder={t(lang, 'roster_assign_placeholder')}
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 min-w-[160px]"
        />
        {showSuggestions && suggestions.length > 0 && (
          <ul
            style={{ position: 'fixed', top: dropPos.top, left: dropPos.left, minWidth: dropPos.width, zIndex: 9999 }}
            className="bg-gray-800 border border-gray-700 rounded shadow-lg text-sm max-h-40 overflow-y-auto"
          >
            {suggestions.map(n => (
              <li
                key={n}
                onMouseDown={() => apply(n)}
                className="px-3 py-1.5 cursor-pointer hover:bg-gray-700 text-gray-200"
              >
                {n}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        <button
          onClick={() => apply()}
          disabled={saving}
          className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
            saved
              ? 'bg-green-700 text-white'
              : 'bg-blue-700 hover:bg-blue-600 text-white disabled:opacity-50'
          }`}
        >
          {saved ? <Check className="w-3.5 h-3.5 inline" /> : saving ? '…' : t(lang, 'roster_apply')}
        </button>
      </td>
    </tr>
  )
}

// ─── Main Rosters view ────────────────────────────────────────────────────────
export default function Rosters() {
  const { session, lang, changeLang, theme, changeTheme, persistSession } = useApp()
  const l = lang

  const [circulations, setCirculations] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme || 'dark')
    document.title = `${t(l, 'roster_title')} — DD-MB`
    return () => { document.title = 'DD-MB' }
  }, [theme, l])

  useEffect(() => {
    fetch('/api/circulations', { headers: authHeader(session?.token) })
      .then(r => r.json())
      .then(d => { setCirculations(d.circulations || []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const handleSaved = (id, person) => {
    setCirculations(prev => prev.map(c => c.id === id ? { ...c, person } : c))
  }

  const handleReset = async () => {
    await fetch('/api/circulations/reset-assignments', {
      method: 'POST',
      headers: authHeader(session?.token),
    })
    setCirculations(prev => prev.map(c => ({ ...c, person: '' })))
  }

  const usedNames = [...new Set(circulations.map(c => c.person).filter(Boolean))].sort()

  const filtered = (search.trim()
    ? circulations.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        (c.person || '').toLowerCase().includes(search.toLowerCase()) ||
        c.trains.some(tr => tr.label.toLowerCase().includes(search.toLowerCase()))
      )
    : circulations
  ).slice().sort((a, b) => a.name.localeCompare(b.name))

  return (
    <div className="min-h-screen bg-gray-950 text-gray-200">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800 px-4 py-2 flex items-center gap-3">
        <Users className="w-5 h-5 text-blue-400 shrink-0" />
        <h1 className="font-bold text-lg text-gray-100">{t(l, 'roster_title')}</h1>
        {!loading && circulations.length > 0 && (
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
            {circulations.length} circ.
          </span>
        )}
        <div className="flex-1" />
        <BurgerMenu
          lang={l}
          changeLang={changeLang}
          theme={theme}
          changeTheme={changeTheme}
          onLogout={() => persistSession(null)}
          onReset={handleReset}
        />
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6">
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
            <div className="mb-4">
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t(l, 'roster_search_placeholder')}
                className="w-full max-w-sm bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-gray-500"
              />
            </div>
            <div className="overflow-x-auto rounded-xl border border-gray-800">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-900 text-left text-xs text-gray-500 uppercase tracking-wide">
                    <th className="px-3 py-2">{t(l, 'roster_col_roster')}</th>
                    <th className="px-3 py-2">{t(l, 'roster_col_trains')}</th>
                    <th className="px-3 py-2">{t(l, 'roster_col_person')}</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(c => (
                    <RosterRow
                      key={c.id}
                      lang={l}
                      circulation={c}
                      usedNames={usedNames}
                      onSaved={handleSaved}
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
    </div>
  )
}
