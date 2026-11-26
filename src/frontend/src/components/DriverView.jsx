import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { t, translations } from '../i18n'
import { resolveNeighborId } from '../utils'
import { resolveNextNeighborId as resolveNextNeighborIdShared, resolvePrevNeighborId as resolvePrevNeighborIdShared, ringableNeighbors, computeActiveNeighborTargets, canAddMoreTrains as canAddMoreTrainsShared } from '../utils/simplifiedDriverSlots'
import { timeToMinutes } from '../utils/trainSort'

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

export default function DriverView() {
  const {
    session,
    persistSession,
    layout,
    trainStates,
    clock,
    emit,
    lang,
    changeLang,
    theme,
    changeTheme,
    shortcutMap,
    socket,
  } = useApp()
  const stationId = session?.stationId
  const [showMenu, setShowMenu] = useState(false)
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(null) // trainKey pending confirmation, or null
  const [removeAuthPassword, setRemoveAuthPassword] = useState('')
  const [removeAuthError, setRemoveAuthError] = useState(false)
  const [showAddExtra, setShowAddExtra] = useState(false)
  const [extraTrainId, setExtraTrainId] = useState('')
  const [currentTime, setCurrentTime] = useState('--:--')
  const clockRef = useRef(clock)
  const justAddedRef = useRef(null)
  const extraInputRef = useRef(null)

  useEffect(() => { clockRef.current = clock }, [clock])

  useEffect(() => {
    const tick = () => setCurrentTime(minutesToHHMM(getModelMinutes(clockRef.current)))
    tick()
    const id = setInterval(tick, 5000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (showAddExtra) setTimeout(() => extraInputRef.current?.focus(), 50)
    else setExtraTrainId('')
  }, [showAddExtra])

  const stationData = layout?.stations?.[stationId]
  const l = lang || 'CZ'
  const languages = Object.keys(translations)

  // Multiple simultaneous display languages (e.g. "CZ / EN"), selectable via the burger menu.
  const [selectedLangs, setSelectedLangs] = useState(() => {
    try {
      const raw = localStorage.getItem('mb_dd_driver_langs')
      const arr = raw ? JSON.parse(raw).filter(lc => translations[lc]) : null
      if (arr && arr.length) return arr
    } catch { /* ignore malformed storage */ }
    return [l]
  })

  useEffect(() => {
    localStorage.setItem('mb_dd_driver_langs', JSON.stringify(selectedLangs))
  }, [selectedLangs])

  const toggleLang = useCallback((lc) => {
    setSelectedLangs(prev => {
      const has = prev.includes(lc)
      if (has && prev.length === 1) return prev // keep at least one language selected
      const next = has ? prev.filter(x => x !== lc) : [...prev, lc]
      changeLang(next[0])
      return next
    })
  }, [changeLang])

  // Combine translations from all selected languages, separated by " / ", de-duplicating identical strings.
  const tm = useCallback((key, vars) => {
    const parts = selectedLangs.map(lc => t(lc, key, vars))
    const uniq = parts.filter((p, idx) => parts.indexOf(p) === idx)
    return uniq.join(' / ')
  }, [selectedLangs])

  // Show train driver (from Rosters/circulations assignment) and/or next station, in brackets
  // next to the train ID in the train button grid — each toggled independently from the burger
  // menu, persisted locally.
  const [showAssignments, setShowAssignments] = useState(() => localStorage.getItem('mb_dd_driver_showAssignments') === 'true')
  const [showNextStation, setShowNextStation] = useState(() => localStorage.getItem('mb_dd_driver_showNextStation') === 'true')
  // Show train info (notes/freight) on the basic-view upcoming-trains buttons — enabled by default.
  const [showTrainInfo, setShowTrainInfo] = useState(() => localStorage.getItem('mb_dd_driver_showTrainInfo') !== 'false')

  // Font size — scales the whole main content area (train buttons/cards), persisted locally.
  const FONT_SCALES = [['0.8', 'S'], ['1', 'M'], ['1.2', 'L'], ['1.4', 'XL']]
  const [fontScale, setFontScale] = useState(() => localStorage.getItem('mb_dd_driver_fontScale') || '1')
  const [assignmentMap, setAssignmentMap] = useState({}) // trainId → person name(s)

  const buildAssignmentMap = useCallback((circulations) => {
    const map = {} // trainId → Set of persons
    for (const circ of (circulations || [])) {
      if (circ.person) {
        for (const tr of (circ.trains || [])) {
          if (tr.label) {
            if (!map[tr.label]) map[tr.label] = new Set()
            map[tr.label].add(circ.person)
          }
        }
      }
    }
    const resolved = {}
    for (const [trainId, persons] of Object.entries(map)) {
      resolved[trainId] = [...persons].join(', ')
    }
    setAssignmentMap(resolved)
  }, [])

  useEffect(() => {
    if (!session?.token) return
    fetch('/api/circulations', { headers: { Authorization: `Bearer ${session.token}` } })
      .then(r => r.ok ? r.json() : { circulations: [] })
      .then(d => buildAssignmentMap(d.circulations || []))
      .catch(() => {})
  }, [session?.token, buildAssignmentMap])

  useEffect(() => {
    const sock = socket?.current
    if (!sock) return
    const handler = ({ circulations }) => buildAssignmentMap(circulations)
    sock.on('assignments:updated', handler)
    return () => sock.off('assignments:updated', handler)
  }, [socket, buildAssignmentMap])

  useEffect(() => {
    const sock = socket?.current
    if (!sock) return
    const errorHandler = ({ trainKey }) => {
      if (trainKey === showRemoveConfirm) setRemoveAuthError(true)
    }
    const closeModal = ({ trainKey, trainId }) => {
      if ((trainKey ?? trainId) === showRemoveConfirm) {
        setShowRemoveConfirm(null)
        setRemoveAuthPassword('')
        setRemoveAuthError(false)
      }
    }
    sock.on('train:removeError', errorHandler)
    sock.on('train:deleted', closeModal)
    sock.on('train:updated', closeModal)
    return () => {
      sock.off('train:removeError', errorHandler)
      sock.off('train:deleted', closeModal)
      sock.off('train:updated', closeModal)
    }
  }, [socket, showRemoveConfirm])

  // Multiple simultaneous trains can be active at this station when its section to a neighbor
  // uses multiple parallel block tracks (slots) — each slot may carry an independent train.
  const myEntries = Object.entries(trainStates || {})
    .filter(([, ts]) => ts.stationId === stationId && ts.active && !ts.done)
    .sort(([a], [b]) => a.localeCompare(b))

  const incomingEntries = Object.entries(trainStates || {})
    .filter(([, ts]) => ts.acceptedBy === stationId && (ts.status === 'accepted' || ts.status === 'departed') && ts.stationId !== stationId)
    .sort(([a], [b]) => a.localeCompare(b))

  // Backward-compatible single-train references, used by the idle/upcoming screen and menu
  const myTs = myEntries.length === 1 ? myEntries[0][1] : null
  const incomingKey = incomingEntries.length ? incomingEntries[0][0] : null
  const hasAnyActive = myEntries.length > 0 || incomingEntries.length > 0

  const upcomingTrainsAll = (stationData?.trains || []).filter(tr => {
    if (tr.prevStation) return false
    if (tr.isExtra) return false
    const ts = trainStates?.[tr.id]
    if (!ts) return true
    if (ts.active) return false
    if (ts.done) return false
    return true
  })
  const UPCOMING_PAGE_SIZE = 6
  const [upcomingPage, setUpcomingPage] = useState(0)
  const totalUpcomingPages = Math.max(1, Math.ceil(upcomingTrainsAll.length / UPCOMING_PAGE_SIZE))
  useEffect(() => { setUpcomingPage(0) }, [stationId])
  useEffect(() => {
    if (upcomingPage >= totalUpcomingPages) setUpcomingPage(Math.max(0, totalUpcomingPages - 1))
  }, [totalUpcomingPages, upcomingPage])
  const upcomingTrains = upcomingTrainsAll.slice(
    upcomingPage * UPCOMING_PAGE_SIZE,
    (upcomingPage + 1) * UPCOMING_PAGE_SIZE
  )
  const hasMoreUpcoming = (upcomingPage + 1) * UPCOMING_PAGE_SIZE < upcomingTrainsAll.length
  const hasPrevUpcoming = upcomingPage > 0

  // Trains whose circulation was ended by the driver — either prematurely mid-route (inactive,
  // not done) or properly closed out at the terminus via "End circulation" (inactive, done) —
  // don't reappear in the "upcoming trains" list at a non-origin station, since they can't be
  // re-added there. Surface them in a dedicated collapsible panel, sorted by scheduled arrival.
  const [showEndedEarly, setShowEndedEarly] = useState(false)
  const [selectedEndedEarly, setSelectedEndedEarly] = useState(null) // trainKey, or null
  const endedEarlyTrains = useMemo(() => {
    return (stationData?.trains || [])
      .filter(tr => {
        if (!tr.prevStation || tr.isExtra) return false
        const ts = trainStates?.[tr.id]
        return !!ts && ts.stationId === stationId && !ts.active
      })
      // Most recently ended (by model time) first. Fall back to scheduled arrival time for
      // legacy trainStates saved before endedAtMinutes was introduced.
      .sort((a, b) => {
        const endA = trainStates?.[a.id]?.endedAtMinutes ?? timeToMinutes(a.arrTime)
        const endB = trainStates?.[b.id]?.endedAtMinutes ?? timeToMinutes(b.arrTime)
        return endB - endA
      })
  }, [stationData, trainStates, stationId])

  useEffect(() => {
    if (selectedEndedEarly && !endedEarlyTrains.some(tr => tr.id === selectedEndedEarly)) {
      setSelectedEndedEarly(null)
    }
  }, [endedEarlyTrains, selectedEndedEarly])

  // Neighbors for extra train destination picker — resolve abbreviations to real station IDs/names
  const allNeighbors = useMemo(() => {
    const abbrevs = [...(stationData?.left || []), ...(stationData?.right || [])]
    return abbrevs
      .map(abbrev => {
        const id = resolveNeighborId(abbrev, layout?.stations || {}, shortcutMap || {})
        if (!id) return null
        const name = layout?.stations?.[id]?.name || id
        return { id, name }
      })
      .filter(Boolean)
      .filter((nb, idx, arr) => arr.findIndex(x => x.id === nb.id) === idx) // deduplicate
  }, [stationData, layout, shortcutMap])

  const infoBoxes = layout?.infoBoxes || {}

  const resolveNextNeighborId = useCallback((trainInfo) => resolveNextNeighborIdShared(trainInfo, layout?.stations), [layout])
  const resolvePrevNeighborId = useCallback((trainInfo) => resolvePrevNeighborIdShared(trainInfo, layout?.stations), [layout])

  // Resolves a train's next-station display name (falls back to the raw nextStation text if the
  // station can't be resolved in the layout, e.g. an abbreviation for a station outside this layout).
  const nextStationName = useCallback((trainInfo) => {
    if (!trainInfo?.nextStation) return null
    const id = resolveNextNeighborId(trainInfo)
    return (id && layout?.stations?.[id]?.name) || trainInfo.nextStation
  }, [layout, resolveNextNeighborId])

  // Builds the "(driver, next station)" bracket suffix shown next to a train's ID. Each part is
  // independently toggled: driver comes from the Rosters/circulations assignment (assignmentMap),
  // next station comes from the train's own timetable data.
  const assignmentSuffix = useCallback((trainInfo) => {
    if (!trainInfo || (!showAssignments && !showNextStation)) return null
    const parts = []
    if (showAssignments) {
      parts.push(assignmentMap[trainInfo.trainId] || tm('roster_unassigned'))
    }
    if (showNextStation) {
      const dest = nextStationName(trainInfo)
      if (dest) parts.push(dest)
    }
    return parts.length ? parts.join(', ') : null
  }, [showAssignments, showNextStation, assignmentMap, nextStationName, tm])

  // Multi-block sections: if the neighbor a train is heading to has more than one parallel block
  // slot configured, another train can be added and offered in parallel as long as a slot is free.
  const stationBlockSlots = stationData?.blockSlots || {}
  const activeNeighborTargets = computeActiveNeighborTargets(myEntries, stationData?.trains, layout?.stations)
  const canAddMoreTrains = canAddMoreTrainsShared(stationBlockSlots, allNeighbors.map(nb => nb.id), activeNeighborTargets)
  const showIdlePanel = !hasAnyActive || (canAddMoreTrains && upcomingTrainsAll.length > 0)

  function parseFreightItems(freightIds) {
    if (!freightIds) return []
    return freightIds.split(',').map(raw => {
      const item = raw.trim()
      if (!item) return null
      let id = item
      if (item.startsWith('->')) id = item.slice(2).trim()
      else if (item.endsWith('->')) id = item.slice(0, -2).trim()
      return id && infoBoxes[id] ? { id, text: infoBoxes[id] } : null
    }).filter(Boolean)
  }

  // Build all the derived per-train data needed to render a single "active train" card
  function buildMyCard(trainKey, ts) {
    const trainInfo = stationData?.trains?.find(tr => tr.id === trainKey) || null
    const isExtraWithoutDest = !!(ts?.isExtra && !trainInfo?.nextStation)
    const isTerminus = trainInfo ? (!trainInfo.nextStation && !isExtraWithoutDest) : true
    // Origin station: train started here (no prevStation) — "added by mistake" can be undone
    // instantly without a password, since no other station has taken the train yet
    const isOrigin = !!(trainInfo && !trainInfo.prevStation) || !!ts?.isExtra
    const nextNeighborId = resolveNextNeighborId(trainInfo)
    const prevNeighborId = resolvePrevNeighborId(trainInfo)
    const notes = trainInfo?.notes || null
    const freightItems = parseFreightItems(trainInfo?.freightIds)
    return { trainKey, ts, trainInfo, isExtraWithoutDest, isTerminus, isOrigin, nextNeighborId, prevNeighborId, notes, freightItems }
  }

  // Build all the derived per-train data needed to render a single "incoming train" card
  function buildIncomingCard(trainKey) {
    const trainInfo = Object.values(layout?.stations || {}).flatMap(s => s.trains || []).find(tn => tn.id === trainKey) || null
    const stationTrainInfo = stationData?.trains?.find(tr => tr.id === trainKey) || null
    const notes = stationTrainInfo?.notes || trainInfo?.notes || null
    const freightItems = parseFreightItems(stationTrainInfo?.freightIds || trainInfo?.freightIds)
    return { trainKey, trainInfo: stationTrainInfo || trainInfo, notes, freightItems }
  }

  useEffect(() => {
    const key = justAddedRef.current
    if (!key) return
    const ts = trainStates?.[key]
    if (ts && ts.stationId === stationId && ts.active && !ts.done && ts.status === 'arrived') {
      emit('train:offer', { stationId, trainKey: key })
      justAddedRef.current = null
    } else if (!ts || !ts.active || ts.done) {
      justAddedRef.current = null // train removed/finished before an offer could be made — clear stale ref
    }
  }, [emit, trainStates, stationId])

  const handleAddTrainClick = useCallback((trainId) => {
    justAddedRef.current = trainId
    emit('train:add', { stationId, trainKey: trainId })
  }, [emit, stationId])

  function handleAddExtra(e) {
    e.preventDefault()
    const id = extraTrainId.trim()
    if (!id) return
    emit('train:addExtra', { stationId, trainData: { trainId: id } })
    setShowAddExtra(false)
  }

  function offerExtraTo(trainKey, neighborId) {
    emit('train:offer', { stationId, trainKey, destStationId: neighborId })
  }

  const bgClass = !hasAnyActive
    // No train assigned to this station's track(s) at all — keep the normal/neutral page
    // background instead of a green tint (previously shared with the "all arrived" state,
    // which made light theme show a green page even when nothing was happening).
    ? 'bg-gray-950'
    : myEntries.some(([, ts]) => ts.status === 'departed')
      ? 'bg-red-950'
      : myEntries.length === 0 && incomingEntries.length > 0
        ? 'bg-red-950'
        // "Arrived, not yet offered" (right after arrival confirmation, or after retracting an
        // offer) is a neutral waiting state — same page background as "no train at all",
        // not green. Green is reserved for "accepted by the adjacent station" below.
        : myEntries.length > 0 && myEntries.every(([, ts]) => ts.status === 'arrived') && incomingEntries.length === 0
          ? 'bg-gray-950'
          // Accepted by the adjacent station — its own distinct green shade, independent of theme.
          : myEntries.some(([, ts]) => ts.status === 'accepted')
            ? 'bg-driverview-accepted'
            : 'bg-yellow-950'

  return (
    <div className={`min-h-screen flex flex-col ${bgClass} transition-colors duration-500`} data-testid="driver-view">
      <header className="relative flex items-center justify-between px-4 py-3 bg-gray-900 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <img src="/images/moduly-brno-logo.png" alt="Moduly Brno" className="h-8 object-contain flex-shrink-0" />
          <span className="font-bold text-gray-100 text-lg">{stationData?.name || stationId}</span>
        </div>
        <span className={`absolute left-1/2 -translate-x-1/2 text-2xl font-mono font-bold ${clock?.running ? 'text-green-400' : 'text-red-400'}`}>{currentTime}</span>
        <div className="flex items-center">
          <button
            onClick={() => setShowMenu(v => !v)}
            className="p-2 rounded-lg hover:bg-gray-800 text-gray-400 text-xl"
            data-testid="driver-menu-btn"
            aria-label="Menu"
          >
            ☰
          </button>
        </div>
      </header>

      {showMenu && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-end" onClick={() => setShowMenu(false)}>
          <div className="bg-gray-900 border border-gray-700 rounded-bl-xl p-4 mt-14 min-w-56 space-y-3" onClick={e => e.stopPropagation()}>
            <div>
              <p className="text-xs text-gray-500 mb-1">{tm('header_menu_language')}</p>
              <div className="flex flex-wrap gap-1">
                {languages.map(lc => (
                  <button
                    key={lc}
                    onClick={() => toggleLang(lc)}
                    className={`px-3 py-1 rounded text-sm font-medium ${selectedLangs.includes(lc) ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                    data-testid={`driver-menu-lang-${lc}`}
                  >{lc}</button>
                ))}
              </div>
              <p className="text-[11px] text-gray-500 mt-1">{selectedLangs.join(' / ')}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">{tm('header_menu_theme')}</p>
              <div className="flex gap-1">
                {['dark', 'light'].map(th => (
                  <button
                    key={th}
                    onClick={() => { changeTheme(th); setShowMenu(false) }}
                    className={`px-3 py-1 rounded text-sm ${theme === th ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                  >{tm(th === 'dark' ? 'theme_dark' : 'theme_light')}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">{tm('header_menu_font_size')}</p>
              <div className="grid grid-cols-4 gap-1">
                {FONT_SCALES.map(([scale, label]) => (
                  <button
                    key={scale}
                    onClick={() => { setFontScale(scale); localStorage.setItem('mb_dd_driver_fontScale', scale) }}
                    className={`py-1 rounded text-sm font-semibold transition-colors ${fontScale === scale ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                    data-testid={`driver-menu-fontsize-${label}`}
                  >{label}</button>
                ))}
              </div>
            </div>
            {/* Show driver / next station in brackets on the train buttons — independent toggles */}
            <div className="px-0 py-0 space-y-1">
              <button
                onClick={() => {
                  const next = !showAssignments
                  setShowAssignments(next)
                  localStorage.setItem('mb_dd_driver_showAssignments', String(next))
                }}
                className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                data-testid="driver-menu-show-assignments"
              >
                <span className="flex-1 text-left text-xs">{tm('menu_show_assignments')}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${showAssignments ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                  {showAssignments ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => {
                  const next = !showNextStation
                  setShowNextStation(next)
                  localStorage.setItem('mb_dd_driver_showNextStation', String(next))
                }}
                className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                data-testid="driver-menu-show-next-station"
              >
                <span className="flex-1 text-left text-xs">{tm('menu_show_next_station')}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${showNextStation ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                  {showNextStation ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => {
                  const next = !showTrainInfo
                  setShowTrainInfo(next)
                  localStorage.setItem('mb_dd_driver_showTrainInfo', String(next))
                }}
                className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                data-testid="driver-menu-show-train-info"
              >
                <span className="flex-1 text-left text-xs">{tm('menu_show_train_info')}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${showTrainInfo ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                  {showTrainInfo ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
            {/* Add extra train — only when block is free */}
            {!hasAnyActive && (
              <button
                onClick={() => { setShowMenu(false); setShowAddExtra(true) }}
                className="w-full text-left px-3 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-100 text-sm font-semibold"
                data-testid="driver-menu-add-extra"
              >{tm('extra_train_title')}</button>
            )}
            <button
              onClick={() => persistSession(null)}
              className="w-full text-left px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm"
            >{tm('header_menu_logoff')}</button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col items-center justify-center p-6 gap-6" style={{ zoom: fontScale }}>
        {hasAnyActive && (
          <div className={`w-full ${(incomingEntries.length + myEntries.length) > 1 ? 'max-w-5xl grid grid-cols-1 sm:grid-cols-2 gap-6 items-start' : 'max-w-sm flex flex-col gap-4'}`}>
            {incomingEntries.map(([trainKey]) => {
              const { trainInfo, notes, freightItems } = buildIncomingCard(trainKey)
              return (
                <div key={`incoming-${trainKey}`} className="w-full flex flex-col gap-4" data-testid="driver-incoming">
                  <p className="text-center text-red-300 text-lg font-semibold">{tm('driver_incoming_train')}</p>
                  <button
                    onClick={() => emit('train:arrivalConfirmed', { stationId, trainKey })}
                    className="w-full min-h-32 rounded-2xl bg-red-700 hover:bg-red-600 text-white text-3xl font-bold shadow-lg transition-colors"
                    data-testid={`driver-accept-incoming-${trainKey}`}
                  >
                    {`${tm('action_confirm_arrival')}: ${trainInfo?.trainId || trainKey}`}
                  </button>
                  {(notes || freightItems.length > 0) && (
                    <div className="bg-yellow-900/40 border border-yellow-700/50 rounded-xl p-3 space-y-1">
                      {notes && <p className="text-yellow-200 text-sm">{notes}</p>}
                      {freightItems.map(item => (
                        <p key={item.id} className="text-yellow-200 text-sm"><span className="font-semibold">{item.id}:</span> {item.text}</p>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}

            {myEntries.map(([trainKey, ts]) => {
              const { trainInfo, isExtraWithoutDest, isTerminus, isOrigin, nextNeighborId, prevNeighborId, notes, freightItems } = buildMyCard(trainKey, ts)
              return (
                <div key={`active-${trainKey}`} className="w-full flex flex-col gap-4" data-testid="driver-active">
                  <div className={`w-full rounded-2xl p-6 text-center shadow-lg ${
                    ts.status === 'departed' ? 'bg-red-800' :
                      ts.status === 'arrived' ? 'bg-green-800' :
                        'bg-yellow-800'
                  }`}>
                    <p className="text-white text-4xl font-bold">{trainInfo?.trainId || ts.trainId || trainKey}</p>
                    {assignmentSuffix(trainInfo) && (
                      <p className="text-white/70 text-sm" data-testid={`driver-active-assignments-${trainKey}`}>({assignmentSuffix(trainInfo)})</p>
                    )}
                    <p className="text-white/70 text-sm mt-2">{
                      ts.status === 'arrived' ? tm('driver_status_arrived') :
                        ts.status === 'offered' ? tm('driver_status_offered') :
                          ts.status === 'accepted' ? tm('driver_status_accepted') :
                            ts.status === 'departed' ? tm('driver_status_departed') : ts.status
                    }</p>
                    {ts.status === 'arrived' && ts.rejectionReason && (() => {
                      const byName = ts.rejectedBy
                        ? (layout?.stations?.[ts.rejectedBy]?.name || ts.rejectedBy)
                        : null
                      return (
                        <p className="text-white/70 text-xs mt-1">
                          {tm('rejection_title')}: {ts.rejectionReason}{byName ? ` (${byName})` : ''}
                        </p>
                      )
                    })()}
                  </div>

                  {(notes || freightItems.length > 0) && (
                    <div className="bg-yellow-900/40 border border-yellow-700/50 rounded-xl p-3 space-y-1" data-testid="driver-train-info">
                      {notes && <p className="text-yellow-200 text-sm">{notes}</p>}
                      {freightItems.map(item => (
                        <p key={item.id} className="text-yellow-200 text-sm"><span className="font-semibold">{item.id}:</span> {item.text}</p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-3">
                    {/* Regular (non-extra) offer button */}
                    {ts.status === 'arrived' && !isTerminus && !isExtraWithoutDest && (
                      <button
                        onClick={() => emit('train:offer', { stationId, trainKey })}
                        className="w-full min-h-16 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xl font-semibold shadow-md transition-colors"
                        data-testid={`driver-offer-btn-${trainKey}`}
                      >{tm('driver_offer_to_next')}</button>
                    )}

                    {/* Extra train without fixed destination: neighbor picker */}
                    {ts.status === 'arrived' && isExtraWithoutDest && allNeighbors.length > 0 && (
                      <>
                        {allNeighbors.map(({ id, name }) => (
                          <button
                            key={id}
                            onClick={() => offerExtraTo(trainKey, id)}
                            className="w-full min-h-16 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xl font-semibold shadow-md transition-colors"
                            data-testid={`driver-offer-extra-btn-${trainKey}-${id}`}
                          >{tm('driver_offer_to_station', { station: name })}</button>
                        ))}
                      </>
                    )}

                    {ts.status === 'offered' && nextNeighborId && (
                      <button
                        onClick={() => emit('station:alert', { stationId, targetStationId: nextNeighborId })}
                        className="w-full min-h-16 rounded-xl bg-amber-700 hover:bg-amber-600 text-white text-xl font-semibold shadow-md transition-colors"
                        data-testid={`driver-ring-btn-${trainKey}`}
                      >{tm('driver_ring_next')}</button>
                    )}

                    {/* End station: train stays here, so offer neighbor-ring buttons instead of an offer/ring flow.
                        Exclude the neighbor the train just arrived from — it already knows the train is here. */}
                    {ts.status === 'arrived' && isTerminus && ringableNeighbors(allNeighbors, prevNeighborId).length > 0 && (
                      <>
                        {ringableNeighbors(allNeighbors, prevNeighborId).map(({ id, name }) => (
                          <button
                            key={id}
                            onClick={() => emit('station:alert', { stationId, targetStationId: id })}
                            className="w-full min-h-16 rounded-xl bg-amber-700 hover:bg-amber-600 text-white text-xl font-semibold shadow-md transition-colors"
                            data-testid={`driver-ring-btn-${trainKey}-${id}`}
                          >{tm('driver_ring_station', { station: name })}</button>
                        ))}
                      </>
                    )}

                    {ts.status === 'offered' && (
                      <button
                        onClick={() => emit('train:cancelAccept', { stationId, trainKey })}
                        className="w-full min-h-16 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-xl font-semibold shadow-md transition-colors"
                        data-testid={`driver-retract-btn-${trainKey}`}
                      >{tm('driver_retract_offer')}</button>
                    )}

                    {ts.status === 'accepted' && (
                      <>
                        <button
                          onClick={() => emit('train:cancelAccept', { stationId, trainKey })}
                          className="w-full min-h-16 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-xl font-semibold shadow-md transition-colors"
                          data-testid={`driver-retract-btn-${trainKey}`}
                        >{tm('driver_retract_offer')}</button>
                        <button
                          onClick={() => emit('train:departureConfirmed', { stationId, trainKey, autoAssign: false })}
                          className="w-full min-h-16 rounded-xl bg-green-700 hover:bg-green-600 text-white text-xl font-semibold shadow-md transition-colors"
                          data-testid={`driver-depart-btn-${trainKey}`}
                        >{tm('driver_confirm_departure')}</button>
                      </>
                    )}

                    {ts.status === 'departed' && (
                      <p className="text-center text-red-300 text-base">{tm('driver_train_departed')}</p>
                    )}

                    {(ts.status === 'arrived' || ts.status === 'offered') && (
                      <button
                        onClick={() => {
                          if (isTerminus) {
                            // "Automatic train assignment" defaults to disabled here (no burger-menu
                            // toggle exposed in this view — that's a dispatcher-only setting).
                            emit('train:remove', { stationId, trainKey, permanent: true, autoAssign: false })
                          } else if (isOrigin) {
                            // Standard procedure: retract any pending offer to the neighbor first so its
                            // route block/incoming indicator clears, then remove the train from the layout.
                            if (ts.status === 'offered') {
                              emit('train:cancelAccept', { stationId, trainKey })
                            }
                            emit('train:remove', { stationId, trainKey, permanent: false })
                          } else {
                            setShowRemoveConfirm(trainKey)
                          }
                        }}
                        className="w-full min-h-14 rounded-xl bg-red-900/60 hover:bg-red-800 text-red-300 text-lg font-medium shadow-md transition-colors"
                        data-testid={`driver-remove-btn-${trainKey}`}
                      >{isTerminus ? tm('driver_remove_from_layout') : isOrigin ? tm('driver_back') : tm('driver_remove_train')}</button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showIdlePanel && (
          <div className="w-full max-w-lg flex flex-col gap-4" data-testid="driver-idle">
            {upcomingTrains.length > 0 ? (
              <>
                <p className="text-center text-green-300 text-lg font-semibold">
                  {hasAnyActive ? tm('driver_add_another_train') : tm('driver_upcoming_trains')}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {upcomingTrains.map(tr => {
                    const suffix = assignmentSuffix(tr)
                    const notes = tr.notes || null
                    const freightItems = parseFreightItems(tr.freightIds)
                    return (
                      <button
                        key={tr.id}
                        onClick={() => handleAddTrainClick(tr.id)}
                        className="min-h-24 rounded-2xl bg-green-800 hover:bg-green-700 text-white text-2xl font-bold shadow-md transition-colors flex flex-col items-center justify-center gap-1"
                        data-testid={`driver-train-btn-${tr.id}`}
                      >
                        <span>{tr.trainId}</span>
                        {showTrainInfo && (notes || freightItems.length > 0) && (
                          <span className="text-xs font-normal opacity-80 text-yellow-200 text-center" data-testid={`driver-train-btn-info-${tr.id}`}>
                            {[notes, ...freightItems.map(item => `${item.id}: ${item.text}`)].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {tr.depTime && <span className="text-base font-normal opacity-80">({tr.depTime})</span>}
                        {suffix && <span className="text-xs font-normal opacity-80" data-testid={`driver-train-btn-assignments-${tr.id}`}>({suffix})</span>}
                      </button>
                    )
                  })}
                </div>
                {(hasPrevUpcoming || hasMoreUpcoming) && (
                  <div className="flex gap-2">
                    {hasPrevUpcoming && (
                      <button
                        onClick={() => setUpcomingPage(0)}
                        className="flex-1 min-h-12 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-base font-semibold shadow-md transition-colors"
                        data-testid="driver-upcoming-to-start"
                      >{tm('driver_to_start')}</button>
                    )}
                    {hasPrevUpcoming && (
                      <button
                        onClick={() => setUpcomingPage(p => Math.max(0, p - 1))}
                        className="flex-1 min-h-12 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-base font-semibold shadow-md transition-colors"
                        data-testid="driver-upcoming-back"
                      >{tm('driver_back')}</button>
                    )}
                    {hasMoreUpcoming && (
                      <button
                        onClick={() => setUpcomingPage(p => p + 1)}
                        className="flex-1 min-h-12 rounded-xl bg-blue-800 hover:bg-blue-700 text-white text-base font-semibold shadow-md transition-colors"
                        data-testid="driver-upcoming-more"
                      >{tm('driver_load_more')}</button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="text-center text-green-400 text-base">{tm('driver_no_upcoming')}</p>
            )}
          </div>
        )}
      </main>

      {/* ── Ended-early circulations panel — collapsible, right edge of screen ── */}
      <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-stretch" data-testid="driver-ended-early-panel">
        <button
          onClick={() => setShowEndedEarly(v => !v)}
          className="w-7 min-h-20 rounded-l-lg bg-gray-800 hover:bg-gray-700 text-gray-300 flex items-center justify-center text-lg shadow-lg"
          aria-label={tm('driver_ended_early_title')}
          data-testid="driver-ended-early-toggle"
        >
          {showEndedEarly ? '▶' : '◀'}
        </button>
        {showEndedEarly && (
          <div className="w-64 max-h-[75vh] overflow-y-auto bg-gray-900 border border-gray-700 border-r-0 rounded-l-xl shadow-2xl p-3 space-y-2">
            <p className="text-xs text-gray-500 uppercase tracking-wider">{tm('driver_ended_early_title')}</p>
            {endedEarlyTrains.length === 0 && (
              <p className="text-sm text-gray-500">{tm('driver_ended_early_none')}</p>
            )}
            {endedEarlyTrains.map(tr => {
              const isSelected = selectedEndedEarly === tr.id
              const ts = trainStates?.[tr.id]
              const notes = tr.notes || null
              const freightItems = parseFreightItems(tr.freightIds)
              return (
                <div key={tr.id} className="space-y-1">
                  <button
                    onClick={() => setSelectedEndedEarly(isSelected ? null : tr.id)}
                    className={`w-full text-left px-2 py-1.5 rounded text-sm flex items-center justify-between gap-2 ${
                      isSelected ? 'bg-blue-700 text-white' : 'bg-gray-800 hover:bg-gray-700 text-gray-200'
                    }`}
                    data-testid={`driver-ended-early-item-${tr.id}`}
                  >
                    <span className="font-semibold">{tr.trainId}</span>
                    {tr.arrTime && <span className="text-xs opacity-80">{tr.arrTime}</span>}
                  </button>
                  {isSelected && (
                    <div className="px-2 py-2 rounded bg-gray-800 border border-gray-700 text-xs text-gray-300 space-y-1" data-testid={`driver-ended-early-info-${tr.id}`}>
                      {tr.arrTime && <p><span className="text-gray-500">{tm('driver_ended_early_arrival')}:</span> {tr.arrTime}</p>}
                      {ts?.lastStation && (
                        <p><span className="text-gray-500">{tm('driver_ended_early_last_station')}:</span> {layout?.stations?.[ts.lastStation]?.name || ts.lastStation}</p>
                      )}
                      {notes && <p className="text-yellow-200">{notes}</p>}
                      {freightItems.map(item => (
                        <p key={item.id} className="text-yellow-200"><span className="font-semibold">{item.id}:</span> {item.text}</p>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {showRemoveConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
            <p className="text-gray-100 text-sm font-semibold">{tm('action_remove_auth_title')}</p>
            <div>
              <label className="block text-xs text-gray-500 mb-1">{tm('action_remove_auth_label')}</label>
              <input
                type="password"
                autoFocus
                className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
                value={removeAuthPassword}
                onChange={e => { setRemoveAuthPassword(e.target.value); setRemoveAuthError(false) }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    emit('train:remove', { stationId, trainKey: showRemoveConfirm, permanent: false, removalPassword: removeAuthPassword })
                  }
                }}
                data-testid="driver-remove-auth-password"
              />
              {removeAuthError && <p className="text-red-400 text-xs mt-1">{tm('action_remove_auth_error')}</p>}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setShowRemoveConfirm(null); setRemoveAuthPassword(''); setRemoveAuthError(false) }}
                className="flex-1 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-medium"
              >{tm('cancel_btn')}</button>
              <button
                onClick={() => {
                  emit('train:remove', { stationId, trainKey: showRemoveConfirm, permanent: false, removalPassword: removeAuthPassword })
                }}
                className="flex-1 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-sm font-semibold"
                data-testid="driver-remove-confirm-btn"
              >{tm('confirm_btn')}</button>
            </div>
          </div>
        </div>
      )}

      {showAddExtra && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
            <h3 className="font-bold text-emerald-400 text-lg">{tm('extra_train_title')}</h3>
            <form onSubmit={handleAddExtra} className="space-y-4">
              <div>
                <label className="block text-xs text-gray-400 mb-1">{tm('extra_train_id')}</label>
                <input
                  ref={extraInputRef}
                  className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-3 text-2xl font-bold text-gray-100 focus:outline-none focus:border-emerald-500 text-center tracking-widest"
                  value={extraTrainId}
                  onChange={e => setExtraTrainId(e.target.value)}
                  placeholder={tm('extra_train_id')}
                  data-testid="driver-extra-train-input"
                  required
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setShowAddExtra(false)} className="flex-1 py-3 rounded-lg bg-gray-800 text-gray-300 text-sm">{tm('cancel_btn')}</button>
                <button type="submit" className="flex-1 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-semibold" data-testid="driver-extra-train-submit">{tm('extra_train_add')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
