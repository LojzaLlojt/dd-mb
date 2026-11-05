import React, { useEffect, useState, useRef, useCallback } from 'react'
import { io } from 'socket.io-client'
import { t } from '../i18n'
import { Train, Wifi, WifiOff } from 'lucide-react'

function getStationIdFromPath() {
  const m = window.location.pathname.match(/^\/departures\/([^/]+)/)
  return m ? decodeURIComponent(m[1]) : ''
}

function getLangFromQuery() {
  const params = new URLSearchParams(window.location.search)
  return (params.get('lang') || 'EN').toUpperCase()
}

// Mirrors the model-clock helpers in Dashboard.jsx — duplicated here because this is a
// standalone, unauthenticated page (opened via window.open) that doesn't use AppContext.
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

// Live, public departure board for a single station — opened in a new window from the
// dispatcher's burger menu. Fetches /api/departures/:stationId (no auth required, same
// "public monitor" pattern as /api/clock and the timetable viewer) and refreshes on relevant
// socket.io broadcasts, with a periodic poll as a safety net.
export default function DepartureBoard() {
  const stationId = getStationIdFromPath()
  const lang = getLangFromQuery()
  const [stationName, setStationName] = useState('')
  const [rows, setRows] = useState([])
  const [notFound, setNotFound] = useState(false)
  const [connected, setConnected] = useState(false)
  const [clock, setClock] = useState(null)
  const [clockStr, setClockStr] = useState('--:--')

  const fetchBoard = useCallback(() => {
    fetch(`/api/departures/${encodeURIComponent(stationId)}`)
      .then(r => (r.status === 404 ? null : r.json()))
      .then(data => {
        if (!data) { setNotFound(true); return }
        setNotFound(false)
        setStationName(data.stationName || '')
        setRows(data.rows || [])
      })
      .catch(() => {})
  }, [stationId])

  const fetchClock = useCallback(() => {
    fetch('/api/clock')
      .then(r => r.json())
      .then(data => setClock({ ...data, clientReceivedMs: Date.now() }))
      .catch(() => {})
  }, [])

  useEffect(() => {
    document.title = stationName
      ? `${stationName} — ${t(lang, 'header_menu_departure_board')}`
      : t(lang, 'header_menu_departure_board')
  }, [stationName, lang])

  useEffect(() => {
    fetchBoard()
    fetchClock()
    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] })
    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))
    socket.on('train:updated', fetchBoard)
    socket.on('layout:stationUpdated', (data) => { if (data?.stationId === stationId) fetchBoard() })
    socket.on('layout:full', fetchBoard)
    socket.on('clock:updated', fetchClock)

    // Safety-net poll in case a broadcast is missed (e.g. brief disconnect)
    const pollId = setInterval(fetchBoard, 20000)
    return () => {
      socket.disconnect()
      clearInterval(pollId)
    }
  }, [fetchBoard, fetchClock, stationId])

  useEffect(() => {
    const id = setInterval(() => setClockStr(minutesToHHMM(getModelMinutes(clock))), 1000)
    return () => clearInterval(id)
  }, [clock])

  if (notFound) {
    return (
      <div className="min-h-screen bg-gray-950 text-gray-100 flex items-center justify-center">
        <div className="text-center">
          <Train className="w-12 h-12 mx-auto mb-4 text-gray-600" />
          <p className="text-gray-400">{t(lang, 'departure_board_station_not_found')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-800 bg-gray-900 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Train className="w-6 h-6 text-blue-500 flex-shrink-0" />
          <h1 className="text-xl font-bold tracking-wide truncate">
            {t(lang, 'departure_board_title', { station: stationName })}
          </h1>
        </div>
        <div className="flex items-center gap-4 flex-shrink-0">
          <span className="text-2xl font-bold font-mono tabular-nums text-blue-400">{clockStr}</span>
          {connected
            ? <Wifi className="w-4 h-4 text-green-500" />
            : <WifiOff className="w-4 h-4 text-red-500 animate-pulse" />}
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4">
        <table className="w-full border-collapse text-lg">
          <thead>
            <tr className="text-left text-gray-400 text-sm uppercase tracking-wider border-b border-gray-800">
              <th className="px-3 py-2">{t(lang, 'departure_board_col_train')}</th>
              <th className="px-3 py-2">{t(lang, 'departure_board_col_end_station')}</th>
              <th className="px-3 py-2">{t(lang, 'departure_board_col_direction')}</th>
              <th className="px-3 py-2">{t(lang, 'departure_board_col_actually_in')}</th>
              <th className="px-3 py-2 text-right">{t(lang, 'departure_board_col_departure')}</th>
              <th className="px-3 py-2 text-right">{t(lang, 'departure_board_col_track')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="text-center text-gray-600 py-10">{t(lang, 'departure_board_empty')}</td></tr>
            )}
            {rows.map((row, idx) => (
              <tr
                key={`${row.trainId}-${idx}`}
                className={`border-b border-gray-800/60 ${row.inStation ? 'bg-blue-950/50' : ''}`}
              >
                <td className="px-3 py-3 font-mono text-blue-400 font-semibold">{row.trainId}</td>
                <td className="px-3 py-3 font-extrabold text-xl">{row.endStation}</td>
                <td className="px-3 py-3 text-gray-300">{row.direction || '—'}</td>
                <td className="px-3 py-3 font-normal text-gray-300">{row.actuallyIn || '—'}</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">{row.depTime || '—'}</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-gray-200">{row.track || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
