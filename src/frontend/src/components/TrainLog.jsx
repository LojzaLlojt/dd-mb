import React, { useState, useMemo } from 'react'
import { t } from '../i18n'
import { Search } from 'lucide-react'

const STATUS_COLORS = {
  offered: 'text-amber-400',
  enroute: 'text-sky-400',
  arrived: 'text-emerald-400',
  accepted: 'text-emerald-400',
  departed: 'text-sky-400',
  rejected: 'text-rose-400',
  done: 'text-gray-500',
  retracted: 'text-blue-400',
}

function fmtTs(ts) {
  if (!ts) return '—'
  // New format: model time stored as "HH:MM"
  if (/^\d{2}:\d{2}$/.test(ts)) return ts
  // Legacy: ISO wall-clock timestamp
  const d = new Date(ts)
  return d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
}

export default function TrainLog({ entries, lang, stations = {} }) {
  const [filter, setFilter] = useState('')

  function stationName(id) {
    if (!id) return '—'
    return stations[id]?.name || id
  }

  const filtered = useMemo(() => {
    if (!filter.trim()) return entries
    const q = filter.toLowerCase()
    return entries.filter(e => e.trainId?.toLowerCase().includes(q))
  }, [entries, filter])

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 flex flex-col h-full">
      {/* Filter */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-800 flex-shrink-0">
        <Search className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
        <input
          className="flex-1 bg-transparent text-xs text-gray-200 placeholder-gray-600 focus:outline-none"
          placeholder={t(lang, 'log_filter_placeholder')}
          value={filter}
          onChange={e => setFilter(e.target.value)}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-gray-900">
            <tr className="border-b border-gray-800">
              <th className="px-2 py-1.5 text-gray-500 text-left whitespace-nowrap">{t(lang, 'log_col_time')}</th>
              <th className="px-2 py-1.5 text-gray-500 text-left">{t(lang, 'log_col_train')}</th>
              <th className="px-2 py-1.5 text-gray-500 text-left">{t(lang, 'log_col_from')}</th>
              <th className="px-2 py-1.5 text-gray-500 text-left">{t(lang, 'log_col_to')}</th>
              <th className="px-2 py-1.5 text-gray-500 text-left">{t(lang, 'log_col_status')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="text-center text-gray-700 py-4">—</td></tr>
            )}
            {filtered.map(e => (
              <tr key={e.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                <td className="px-2 py-1 font-mono text-gray-500 whitespace-nowrap">{fmtTs(e.ts)}</td>
                <td className="px-2 py-1 font-semibold text-gray-200">{e.trainId}</td>
                <td className="px-2 py-1 text-gray-400">{stationName(e.from)}</td>
                <td className="px-2 py-1 text-gray-400">{stationName(e.to)}</td>
                <td className={`px-2 py-1 font-medium ${STATUS_COLORS[e.status] || 'text-gray-400'}`}>
                  {t(lang, `log_status_${e.status}`) || e.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
