import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { t, translations } from '../i18n'
import { resolveNeighborId } from '../utils'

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
  } = useApp()
  const stationId = session?.stationId
  const [showMenu, setShowMenu] = useState(false)
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false)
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

  const myTrainEntry = Object.entries(trainStates || {}).find(([, ts]) =>
    ts.stationId === stationId && ts.active && !ts.done
  )
  const myTrainKey = myTrainEntry?.[0]
  const myTs = myTrainEntry?.[1]
  const myTrainInfo = myTrainKey ? stationData?.trains?.find(tr => tr.id === myTrainKey) : null

  const incomingEntry = Object.entries(trainStates || {}).find(([, ts]) =>
    ts.acceptedBy === stationId && (ts.status === 'accepted' || ts.status === 'departed') && ts.stationId !== stationId
  )
  const incomingKey = incomingEntry?.[0]
  const incomingTrainInfo = incomingKey
    ? Object.values(layout?.stations || {}).flatMap(s => s.trains || []).find(tn => tn.id === incomingKey)
    : null

  const upcomingTrains = (stationData?.trains || []).filter(tr => {
    if (tr.prevStation) return false
    if (tr.isExtra) return false
    const ts = trainStates?.[tr.id]
    if (!ts) return true
    if (ts.active) return false
    if (ts.done) return false
    return true
  }).slice(0, 6)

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

  const nextNeighborId = useMemo(() => {
    if (!myTrainInfo?.nextStation) return null
    if (layout?.stations?.[myTrainInfo.nextStation]) return myTrainInfo.nextStation
    return Object.keys(layout?.stations || {}).find(id => {
      const s = layout.stations[id]
      return s.name?.toLowerCase() === myTrainInfo.nextStation.toLowerCase() ||
        id.toLowerCase().startsWith(myTrainInfo.nextStation.toLowerCase().split('/')[0])
    }) || null
  }, [layout, myTrainInfo])

  const infoBoxes = layout?.infoBoxes || {}
  // Extra trains with no nextStation: offer-to-neighbor picker instead of fixed offer button
  const isExtraWithoutDest = !!(myTs?.isExtra && !myTrainInfo?.nextStation)
  const isTerminus = myTrainInfo ? (!myTrainInfo.nextStation && !isExtraWithoutDest) : true

  const myTrainNotes = myTrainInfo?.notes || null
  const myTrainFreightItems = useMemo(() => {
    if (!myTrainInfo?.freightIds) return []
    return myTrainInfo.freightIds.split(',').map(raw => {
      const item = raw.trim()
      if (!item) return null
      let id = item
      if (item.startsWith('->')) id = item.slice(2).trim()
      else if (item.endsWith('->')) id = item.slice(0, -2).trim()
      return id && infoBoxes[id] ? { id, text: infoBoxes[id] } : null
    }).filter(Boolean)
  }, [myTrainInfo?.freightIds, infoBoxes]) // eslint-disable-line

  // Info for incoming train at this station (the simplified station's own entry for the train)
  const incomingStationTrainInfo = incomingKey ? stationData?.trains?.find(tr => tr.id === incomingKey) : null
  const incomingNotes = incomingStationTrainInfo?.notes || incomingTrainInfo?.notes || null
  const incomingFreightItems = useMemo(() => {
    const info = incomingStationTrainInfo || incomingTrainInfo
    if (!info?.freightIds) return []
    return info.freightIds.split(',').map(raw => {
      const item = raw.trim()
      if (!item) return null
      let id = item
      if (item.startsWith('->')) id = item.slice(2).trim()
      else if (item.endsWith('->')) id = item.slice(0, -2).trim()
      return id && infoBoxes[id] ? { id, text: infoBoxes[id] } : null
    }).filter(Boolean)
  }, [incomingStationTrainInfo, incomingTrainInfo, infoBoxes]) // eslint-disable-line

  useEffect(() => {
    if (!myTs || myTs.status !== 'arrived') {
      if (myTrainKey !== justAddedRef.current) justAddedRef.current = null
      return
    }
    if (justAddedRef.current === myTrainKey) {
      emit('train:offer', { stationId, trainKey: myTrainKey, blockSlot: 0 })
      justAddedRef.current = null
    }
  }, [emit, myTrainKey, myTs, stationId])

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

  function offerExtraTo(neighborId) {
    emit('train:offer', { stationId, trainKey: myTrainKey, destStationId: neighborId, blockSlot: 0 })
  }

  const bgClass = !myTs && !incomingKey
    ? 'bg-green-950'
    : incomingKey && !myTs
      ? 'bg-red-950'
      : myTs?.status === 'departed'
        ? 'bg-red-950'
        : myTs?.status === 'arrived'
          ? 'bg-green-950'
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
              <p className="text-xs text-gray-500 mb-1">{t(l, 'header_menu_language')}</p>
              <div className="flex flex-wrap gap-1">
                {languages.map(lc => (
                  <button
                    key={lc}
                    onClick={() => { changeLang(lc); setShowMenu(false) }}
                    className={`px-3 py-1 rounded text-sm font-medium ${l === lc ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                  >{lc}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">{t(l, 'header_menu_theme')}</p>
              <div className="flex gap-1">
                {['dark', 'light'].map(th => (
                  <button
                    key={th}
                    onClick={() => { changeTheme(th); setShowMenu(false) }}
                    className={`px-3 py-1 rounded text-sm ${theme === th ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                  >{t(l, th === 'dark' ? 'theme_dark' : 'theme_light')}</button>
                ))}
              </div>
            </div>
            {/* Add extra train — only when block is free */}
            {!myTs && !incomingKey && (
              <button
                onClick={() => { setShowMenu(false); setShowAddExtra(true) }}
                className="w-full text-left px-3 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-100 text-sm font-semibold"
                data-testid="driver-menu-add-extra"
              >{t(l, 'extra_train_title')}</button>
            )}
            <button
              onClick={() => persistSession(null)}
              className="w-full text-left px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm"
            >{t(l, 'header_menu_logoff')}</button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col items-center justify-center p-6 gap-6">
        {incomingKey && !myTs && (
          <div className="w-full max-w-sm flex flex-col gap-4" data-testid="driver-incoming">
            <p className="text-center text-red-300 text-lg font-semibold">{t(l, 'driver_incoming_train')}</p>
            <button
              onClick={() => emit('train:arrivalConfirmed', { stationId, trainKey: incomingKey })}
              className="w-full min-h-32 rounded-2xl bg-red-700 hover:bg-red-600 text-white text-3xl font-bold shadow-lg transition-colors"
              data-testid="driver-accept-incoming"
            >
              {`${t(l, 'action_confirm_arrival')}: ${incomingTrainInfo?.trainId || incomingKey}`}
            </button>
            {(incomingNotes || incomingFreightItems.length > 0) && (
              <div className="bg-yellow-900/40 border border-yellow-700/50 rounded-xl p-3 space-y-1">
                {incomingNotes && <p className="text-yellow-200 text-sm">{incomingNotes}</p>}
                {incomingFreightItems.map(item => (
                  <p key={item.id} className="text-yellow-200 text-sm"><span className="font-semibold">{item.id}:</span> {item.text}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {myTs && (
          <div className="w-full max-w-sm flex flex-col gap-4" data-testid="driver-active">
            <div className={`w-full rounded-2xl p-6 text-center shadow-lg ${
              myTs.status === 'departed' ? 'bg-red-800' :
                myTs.status === 'arrived' ? 'bg-green-800' :
                  'bg-yellow-800'
            }`}>
              <p className="text-white text-4xl font-bold">{myTrainInfo?.trainId || myTs.trainId || myTrainKey}</p>
              <p className="text-white/70 text-sm mt-2">{
                myTs.status === 'arrived' ? t(l, 'driver_status_arrived') :
                  myTs.status === 'offered' ? t(l, 'driver_status_offered') :
                    myTs.status === 'accepted' ? t(l, 'driver_status_accepted') :
                      myTs.status === 'departed' ? t(l, 'driver_status_departed') : myTs.status
              }</p>
              {myTs.status === 'arrived' && myTs.rejectionReason && (() => {
                const byName = myTs.rejectedBy
                  ? (layout?.stations?.[myTs.rejectedBy]?.name || myTs.rejectedBy)
                  : null
                return (
                  <p className="text-white/70 text-xs mt-1">
                    {t(l, 'rejection_title')}: {myTs.rejectionReason}{byName ? ` (${byName})` : ''}
                  </p>
                )
              })()}
            </div>

            {(myTrainNotes || myTrainFreightItems.length > 0) && (
              <div className="bg-yellow-900/40 border border-yellow-700/50 rounded-xl p-3 space-y-1" data-testid="driver-train-info">
                {myTrainNotes && <p className="text-yellow-200 text-sm">{myTrainNotes}</p>}
                {myTrainFreightItems.map(item => (
                  <p key={item.id} className="text-yellow-200 text-sm"><span className="font-semibold">{item.id}:</span> {item.text}</p>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3">
              {/* Regular (non-extra) offer button */}
              {myTs.status === 'arrived' && !isTerminus && !isExtraWithoutDest && (
                <button
                  onClick={() => emit('train:offer', { stationId, trainKey: myTrainKey, blockSlot: 0 })}
                  className="w-full min-h-16 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xl font-semibold shadow-md transition-colors"
                  data-testid="driver-offer-btn"
                >{t(l, 'driver_offer_to_next')}</button>
              )}

              {/* Extra train without fixed destination: neighbor picker */}
              {myTs.status === 'arrived' && isExtraWithoutDest && allNeighbors.length > 0 && (
                <>
                  {allNeighbors.map(({ id, name }) => (
                    <button
                      key={id}
                      onClick={() => offerExtraTo(id)}
                      className="w-full min-h-16 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xl font-semibold shadow-md transition-colors"
                      data-testid={`driver-offer-extra-btn-${id}`}
                    >{t(l, 'driver_offer_to_station', { station: name })}</button>
                  ))}
                </>
              )}

              {myTs.status === 'offered' && nextNeighborId && (
                <button
                  onClick={() => emit('station:alert', { stationId, targetStationId: nextNeighborId })}
                  className="w-full min-h-16 rounded-xl bg-amber-700 hover:bg-amber-600 text-white text-xl font-semibold shadow-md transition-colors"
                  data-testid="driver-ring-btn"
                >{t(l, 'driver_ring_next')}</button>
              )}

              {myTs.status === 'offered' && (
                <button
                  onClick={() => emit('train:cancelAccept', { stationId, trainKey: myTrainKey })}
                  className="w-full min-h-16 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-xl font-semibold shadow-md transition-colors"
                  data-testid="driver-retract-btn"
                >{t(l, 'driver_retract_offer')}</button>
              )}

              {myTs.status === 'accepted' && (
                <>
                  <button
                    onClick={() => emit('train:cancelAccept', { stationId, trainKey: myTrainKey })}
                    className="w-full min-h-16 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-xl font-semibold shadow-md transition-colors"
                    data-testid="driver-retract-btn"
                  >{t(l, 'driver_retract_offer')}</button>
                  <button
                    onClick={() => emit('train:departureConfirmed', { stationId, trainKey: myTrainKey })}
                    className="w-full min-h-16 rounded-xl bg-green-700 hover:bg-green-600 text-white text-xl font-semibold shadow-md transition-colors"
                    data-testid="driver-depart-btn"
                  >{t(l, 'driver_confirm_departure')}</button>
                </>
              )}

              {myTs.status === 'departed' && (
                <p className="text-center text-red-300 text-base">{t(l, 'driver_train_departed')}</p>
              )}

              {(myTs.status === 'arrived' || myTs.status === 'offered') && (
                <button
                  onClick={() => {
                    if (isTerminus || myTs?.isExtra) {
                      emit('train:remove', { stationId, trainKey: myTrainKey, permanent: true })
                    } else {
                      setShowRemoveConfirm(true)
                    }
                  }}
                  className="w-full min-h-14 rounded-xl bg-red-900/60 hover:bg-red-800 text-red-300 text-lg font-medium shadow-md transition-colors"
                  data-testid="driver-remove-btn"
                >{t(l, 'driver_remove_from_layout')}</button>
              )}
            </div>
          </div>
        )}

        {!myTs && !incomingKey && (
          <div className="w-full max-w-lg flex flex-col gap-4" data-testid="driver-idle">
            {upcomingTrains.length > 0 ? (
              <>
                <p className="text-center text-green-300 text-lg font-semibold">{t(l, 'driver_upcoming_trains')}</p>
                <div className="grid grid-cols-2 gap-3">
                  {upcomingTrains.map(tr => (
                    <button
                      key={tr.id}
                      onClick={() => handleAddTrainClick(tr.id)}
                      className="min-h-24 rounded-2xl bg-green-800 hover:bg-green-700 text-white text-2xl font-bold shadow-md transition-colors flex flex-col items-center justify-center gap-1"
                      data-testid={`driver-train-btn-${tr.id}`}
                    >
                      <span>{tr.trainId}</span>
                      {tr.depTime && <span className="text-base font-normal opacity-80">({tr.depTime})</span>}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-center text-green-400 text-base">{t(l, 'driver_no_upcoming')}</p>
            )}
          </div>
        )}
      </main>

      {showRemoveConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
            <p className="text-gray-100 text-sm">{t(l, 'driver_remove_confirm')}</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowRemoveConfirm(false)}
                className="flex-1 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-medium"
              >{t(l, 'cancel_btn')}</button>
              <button
                onClick={() => {
                  emit('train:remove', { stationId, trainKey: myTrainKey, permanent: false })
                  setShowRemoveConfirm(false)
                }}
                className="flex-1 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-sm font-semibold"
                data-testid="driver-remove-confirm-btn"
              >{t(l, 'confirm_btn')}</button>
            </div>
          </div>
        </div>
      )}

      {showAddExtra && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
            <h3 className="font-bold text-emerald-400 text-lg">{t(l, 'extra_train_title')}</h3>
            <form onSubmit={handleAddExtra} className="space-y-4">
              <div>
                <label className="block text-xs text-gray-400 mb-1">{t(l, 'extra_train_id')}</label>
                <input
                  ref={extraInputRef}
                  className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-3 text-2xl font-bold text-gray-100 focus:outline-none focus:border-emerald-500 text-center tracking-widest"
                  value={extraTrainId}
                  onChange={e => setExtraTrainId(e.target.value)}
                  placeholder={t(l, 'extra_train_id')}
                  data-testid="driver-extra-train-input"
                  required
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setShowAddExtra(false)} className="flex-1 py-3 rounded-lg bg-gray-800 text-gray-300 text-sm">{t(l, 'cancel_btn')}</button>
                <button type="submit" className="flex-1 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-semibold" data-testid="driver-extra-train-submit">{t(l, 'extra_train_add')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
