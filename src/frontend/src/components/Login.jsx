import React, { useState, useEffect } from 'react'
import { useApp } from '../context/AppContext'
import { t } from '../i18n'
import { LogIn, Train, Users, Moon, Sun, Clock as ClockIcon } from 'lucide-react'

const LANGUAGES = ['CZ', 'SK', 'PL', 'DE', 'HU', 'EN']

export default function Login() {
  const { persistSession, lang, changeLang, theme, changeTheme } = useApp()
  const [mode, setMode] = useState('dispatcher') // 'dispatcher' | 'admin' | 'roster'
  const [stations, setStations] = useState([])
  const [stationId, setStationId] = useState('')
  const [password, setPassword] = useState('')
  const [adminUser, setAdminUser] = useState('admin')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch('/api/stations')
      .then(r => r.json())
      .then(d => setStations(d.stations || []))
      .catch(() => {})
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const body = mode === 'admin'
        ? { role: 'admin', password }
        : mode === 'roster'
          ? { role: 'roster', password }
          : { role: 'dispatcher', stationId, password }
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error === 'No layout imported' ? t(lang, 'login_error_no_layout') : t(lang, 'login_error_invalid'))
      } else {
        persistSession({ token: data.token, role: data.role, stationId: data.stationId, stationName: data.stationName })
      }
    } catch {
      setError(t(lang, 'login_error_invalid'))
    } finally {
      setLoading(false)
    }
  }

  const activeTab = 'bg-gray-600 text-white'
  const inactiveTab = 'bg-gray-900 text-gray-400 hover:text-gray-200'

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <img src="/images/moduly-brno-logo.png" alt="Moduly Brno" className="h-20 object-contain mb-4" />
          <h1 className="text-2xl font-bold text-gray-100">Dopravní deník</h1>
        </div>

        {/* Language selector + theme toggle */}
        <div className="flex justify-center items-center gap-2 mb-5">
          <div className="flex gap-1">
            {LANGUAGES.map(lc => (
              <button
                key={lc}
                onClick={() => changeLang(lc)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${lang === lc ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
              >
                {lc}
              </button>
            ))}
          </div>
          <div className="w-px h-5 bg-gray-700 mx-1" />
          <button
            onClick={() => changeTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-1.5 rounded bg-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-700 transition-colors"
            title={theme === 'dark' ? t(lang, 'theme_light') : t(lang, 'theme_dark')}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Mode toggle */}
        <div className="flex rounded-lg overflow-hidden border border-gray-700 mb-6">
          <button
            className={`flex-1 py-2 px-1 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${mode === 'dispatcher' ? activeTab : inactiveTab}`}
            onClick={() => {
              const s = stations.find(st => st.id === stationId)
              setMode('dispatcher')
              setError('')
              setPassword(s?.hasCustomPassword ? '' : stationId)
            }}
          >
            <Train className="inline w-4 h-4 mr-1" />
            {t(lang, 'login_select_station')}
          </button>
          <button
            className={`flex-1 py-2 px-1 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${mode === 'roster' ? activeTab : inactiveTab}`}
            onClick={() => { setMode('roster'); setError(''); setPassword('') }}
          >
            <Users className="inline w-4 h-4 mr-1" />
            {t(lang, 'roster_nav')}
          </button>
          <button
            className={`flex-1 py-2 px-1 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${mode === 'admin' ? activeTab : inactiveTab}`}
            onClick={() => { setMode('admin'); setError(''); setPassword('') }}
          >
            {t(lang, 'login_admin')}
          </button>
          <a
            href="/clock"
            target="_blank"
            rel="noopener noreferrer"
            className={`flex-1 py-2 px-1 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap text-center ${inactiveTab}`}
          >
            <ClockIcon className="inline w-4 h-4 mr-1" />
            {t(lang, 'login_clock_link')}
          </a>
        </div>

        <form onSubmit={handleSubmit} className="bg-gray-900 rounded-xl p-6 space-y-4 border border-gray-800">
          {mode === 'dispatcher' ? (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{t(lang, 'login_select_station')}</label>
                {stations.length === 0 ? (
                  <p className="text-sm text-gray-400 py-2">{t(lang, 'login_error_no_layout')}</p>
                ) : (
                  <select
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 focus:outline-none focus:border-gray-400"
                    value={stationId}
                    onChange={e => {
                      setStationId(e.target.value)
                      const s = stations.find(st => st.id === e.target.value)
                      setPassword(s?.hasCustomPassword ? '' : (e.target.value))
                    }}
                    required
                  >
                    <option value="">— {t(lang, 'login_select_station')} —</option>
                    {stations.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{t(lang, 'login_password')}</label>
                <input
                  type="password"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 focus:outline-none focus:border-gray-400"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={stations.find(s => s.id === stationId)?.name?.toLowerCase().replace(/[^a-z]/g, '') || '···'}
                  required
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{t(lang, 'login_username')}</label>
                <input
                  type="text"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 focus:outline-none focus:border-gray-400"
                  value={mode === 'admin' ? adminUser : t(lang, 'roster_nav')}
                  readOnly
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{t(lang, 'login_password')}</label>
                <input
                  type="password"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 focus:outline-none focus:border-gray-400"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {error && (
            <p className="text-gray-400 text-sm bg-gray-800 rounded-lg px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading || (mode === 'dispatcher' && stations.length === 0)}
            className="w-full bg-blue-700 hover:bg-blue-600 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            {loading ? t(lang, 'loading') : t(lang, 'login_btn')}
          </button>
        </form>
      </div>
      <p className="mt-8 text-xs text-gray-600">v26-12-11</p>
    </div>
  )
}
