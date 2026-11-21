export function timeToMinutes(t) {
  if (!t) return 9999
  const str = String(t).trim()
  const sep = str.includes(':') ? ':' : (str.includes('.') ? '.' : ',')
  const parts = str.split(sep)
  const h = parseInt(parts[0] || '0', 10)
  const m = parseInt((parts[1] || '00').padStart(2, '0'), 10)
  return h * 60 + m
}

export function timeSort(a, b) {
  const aMin = timeToMinutes(a.depTime || a.arrTime)
  const bMin = timeToMinutes(b.depTime || b.arrTime)
  const aIsMidnight = aMin < 360
  const bIsMidnight = bMin < 360
  if (aIsMidnight !== bIsMidnight) return aIsMidnight ? -1 : 1
  return aMin - bMin
}

export function isTrainDone(ts) {
  return !!(ts?.done || ts?.status === 'done')
}

// A train is "completed" for a specific station once it is globally done, or has actually
// departed FROM that exact station. `ts.lastStation` is set to the departing station at the
// moment of real departure (see the backend's `train:depart`/terminus handler, which sets
// `ts.lastStation = stationId` right when `status` becomes 'departed'/'done') — so this stays
// false for the whole time a train is merely active/arrived elsewhere on its route (including
// after being removed from the layout at a *different* station) and hasn't actually left this
// one yet. Mirrors the (identically fixed) backend helper of the same name in server.js.
export function isTrainDoneForStation(ts, stationId) {
  if (!ts) return false
  if (ts.done || ts.status === 'done') return true
  if (ts.lastStation === stationId) return true
  return false
}

// A train has genuinely departed this station AND the next station has confirmed its arrival
// (status moved past the merely-'departed'/in-transit/retractable state) once `lastStation` is
// set to this station (only set on real departure — see isTrainDoneForStation above) and the
// status is no longer 'departed'. Used to draw a "departed trains delimiter" between settled
// trains and trains still pending at this station.
export function hasDepartedAndArrivedNext(ts, stationId) {
  if (!ts) return false
  if (ts.lastStation !== stationId) return false
  return ts.status !== 'departed'
}

export function getTrainActivityFlags(train, ts, stationId) {
  const isDone = isTrainDoneForStation(ts, stationId)
  const isActive = !!(ts?.active && ts?.stationId === stationId && !ts?.done)
  const isOfferedToMe = ts?.offeredTo === stationId &&
    (ts?.status === 'offered' || ts?.status === 'departed')
  const isPassThroughForwardOffer = ts?.offeredFrom === stationId && ts?.stationId !== stationId &&
    (ts?.status === 'offered' || ts?.status === 'accepted' || ts?.status === 'departed')
  const isAcceptedInbound = ts?.acceptedBy === stationId &&
    (ts?.status === 'accepted' || ts?.status === 'departed') &&
    ts?.stationId !== stationId
  const hasBlockInbound = ts?.blockNeighborId === stationId || ts?.fwdBlockNeighborId === stationId

  return {
    isDone,
    isActive,
    isOfferedToMe,
    isPassThroughForwardOffer,
    isAcceptedInbound,
    hasBlockInbound,
    isTrainActive: !isDone && (isActive || isOfferedToMe || isAcceptedInbound || isPassThroughForwardOffer || hasBlockInbound),
  }
}

export function isTrainActiveAtStation(train, ts, stationId) {
  return getTrainActivityFlags(train, ts, stationId).isTrainActive
}

export function getVisibleExtraTrains(trains, trainStates, stationId, incomingOffers = []) {
  return (trains || []).filter(t => {
    if (!t.isExtra) return false
    const ts = trainStates[t.id]
    if (!ts) return true
    const isHere = ts.stationId === stationId
    const isInbound = ts.blockNeighborId === stationId || ts.fwdBlockNeighborId === stationId || ts.acceptedBy === stationId
    const isOfferedToUs = incomingOffers.includes(t.id)
    if (!isHere && !isInbound && !isOfferedToUs) return false
    if (ts.done && ts.stationId !== stationId && ts.lastStation !== stationId) return false
    return true
  })
}

export function insertExtraTrainsAtCurrentTime(baseTrains, extraTrains, trainStates, nowMin, stationId) {
  if (!extraTrains.length) return [...baseTrains]
  const insertIdx = baseTrains.findIndex(t => {
    const ts = trainStates[t.id]
    if (isTrainDoneForStation(ts, stationId)) return false
    const tMin = timeToMinutes(t.depTime || t.arrTime)
    return tMin > nowMin
  })
  return insertIdx === -1
    ? [...baseTrains, ...extraTrains]
    : [...baseTrains.slice(0, insertIdx), ...extraTrains, ...baseTrains.slice(insertIdx)]
}

export function getActiveTrainKeys(trains, trainStates, stationId) {
  return (trains || [])
    .filter(train => isTrainActiveAtStation(train, trainStates[train.id], stationId) && !isTrainDoneForStation(trainStates[train.id], stationId))
    .map(train => train.id)
}

export function sortTrainsForDashboard({
  trains = [],
  trainStates = {},
  stationId,
  incomingOffers = [],
  activeOnTop = false,
  manualOrder = [],
  nowMin = 0,
  departedDelimiter = false,
}) {
  const regularTrains = trains.filter(t => !t.isExtra)
  const visibleExtraTrains = getVisibleExtraTrains(trains, trainStates, stationId, incomingOffers)

  if (!activeOnTop) {
    return insertExtraTrainsAtCurrentTime([...regularTrains].sort(timeSort), visibleExtraTrains, trainStates, nowMin, stationId)
  }

  const allVisibleTrains = [...regularTrains, ...visibleExtraTrains]
  // When the "departed trains delimiter" is enabled, split the done group in two so that trains
  // whose leg is fully finished or permanently removed (no delimiter marker — see
  // hasDepartedAndArrivedNext below) always sort above the ones that merely departed this
  // station and had their arrival confirmed at the next one (which do get the delimiter border).
  // Without this split, pure chronological sorting could place a delimiter-marked row above a
  // finished/removed one, which looks wrong ("done" should always read as more final).
  const doneGroup = departedDelimiter
    ? [
        ...allVisibleTrains
          .filter(train => isTrainDoneForStation(trainStates[train.id], stationId) && !hasDepartedAndArrivedNext(trainStates[train.id], stationId))
          .sort(timeSort),
        ...allVisibleTrains
          .filter(train => isTrainDoneForStation(trainStates[train.id], stationId) && hasDepartedAndArrivedNext(trainStates[train.id], stationId))
          .sort(timeSort),
      ]
    : allVisibleTrains
        .filter(train => isTrainDoneForStation(trainStates[train.id], stationId))
        .sort(timeSort)

  const activeRegular = regularTrains
    .filter(train => !isTrainDoneForStation(trainStates[train.id], stationId) && isTrainActiveAtStation(train, trainStates[train.id], stationId))
    .sort(timeSort)
  const inactiveRegular = regularTrains
    .filter(train => !isTrainDoneForStation(trainStates[train.id], stationId) && !isTrainActiveAtStation(train, trainStates[train.id], stationId))
    .sort(timeSort)
  const activeExtra = visibleExtraTrains
    .filter(train => !isTrainDoneForStation(trainStates[train.id], stationId) && isTrainActiveAtStation(train, trainStates[train.id], stationId))
  const inactiveExtra = visibleExtraTrains
    .filter(train => !isTrainDoneForStation(trainStates[train.id], stationId) && !isTrainActiveAtStation(train, trainStates[train.id], stationId))

  const activeBase = insertExtraTrainsAtCurrentTime(activeRegular, activeExtra, trainStates, nowMin, stationId)
  const manualSeen = new Set()
  const orderedActive = []
  for (const key of manualOrder) {
    if (manualSeen.has(key)) continue
    const train = activeBase.find(item => item.id === key)
    if (train) {
      orderedActive.push(train)
      manualSeen.add(key)
    }
  }
  const activeGroup = [
    ...orderedActive,
    ...activeBase.filter(train => !manualSeen.has(train.id)),
  ]

  const inactiveGroup = insertExtraTrainsAtCurrentTime(inactiveRegular, inactiveExtra, trainStates, nowMin, stationId)
  return [...doneGroup, ...activeGroup, ...inactiveGroup]
}
