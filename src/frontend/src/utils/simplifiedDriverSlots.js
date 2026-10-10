// Pure helpers for the simplified driver view's multi-block ("multi-slot") capacity logic.
// Extracted so the admission logic that decides whether the driver can add and offer another
// train in parallel (when a section has more than one block track configured) can be unit-tested
// without a frontend test framework/DOM.

/**
 * Resolves a train's next-station reference (name, abbreviation, or ID) to an actual station ID
 * present in the layout. Mirrors the resolution used for the "next station" ring/offer buttons.
 */
export function resolveNextNeighborId(trainInfo, stations) {
  if (!trainInfo?.nextStation) return null
  const layoutStations = stations || {}
  if (layoutStations[trainInfo.nextStation]) return trainInfo.nextStation
  return Object.keys(layoutStations).find(id => {
    const s = layoutStations[id]
    return s.name?.toLowerCase() === trainInfo.nextStation.toLowerCase() ||
      id.toLowerCase().startsWith(trainInfo.nextStation.toLowerCase().split('/')[0])
  }) || null
}

/**
 * Resolves a train's previous-station reference (name, abbreviation, or ID) to an actual station
 * ID present in the layout. Mirrors resolveNextNeighborId's resolution, applied to prevStation.
 */
export function resolvePrevNeighborId(trainInfo, stations) {
  if (!trainInfo?.prevStation) return null
  const layoutStations = stations || {}
  if (layoutStations[trainInfo.prevStation]) return trainInfo.prevStation
  return Object.keys(layoutStations).find(id => {
    const s = layoutStations[id]
    return s.name?.toLowerCase() === trainInfo.prevStation.toLowerCase() ||
      id.toLowerCase().startsWith(trainInfo.prevStation.toLowerCase().split('/')[0])
  }) || null
}

/**
 * At a simplified terminus station, a driver can "ring" any neighbor to request a path. The
 * neighbor the arrived train just came from already knows it arrived (it sent the train), so
 * ringing it back makes no sense — filter it out of the ring-able neighbor list.
 */
export function ringableNeighbors(allNeighbors, prevNeighborId) {
  if (!prevNeighborId) return allNeighbors || []
  return (allNeighbors || []).filter(nb => nb.id !== prevNeighborId)
}

/**
 * Given the trains currently active at a simplified station, returns the list of neighbor
 * station IDs they are each heading towards (one entry per active train with a resolvable
 * destination; unresolvable/terminus trains are omitted).
 */
export function computeActiveNeighborTargets(myEntries, stationTrains, stations) {
  return myEntries
    .map(([trainKey]) => {
      const trainInfo = (stationTrains || []).find(tr => tr.id === trainKey)
      return resolveNextNeighborId(trainInfo, stations)
    })
    .filter(Boolean)
}

/**
 * Returns true if at least one neighbor with a multi-block section (blockSlots > 1) still has a
 * free slot, i.e. fewer active trains are currently heading there than the configured slot count.
 * Single-slot neighbors never allow adding a parallel train this way (occupied slot must clear
 * the normal way first).
 */
export function canAddMoreTrains(blockSlots, neighborIds, activeNeighborTargets) {
  const slots = blockSlots || {}
  return (neighborIds || []).some(nbId => {
    const slotCount = slots[nbId] || 1
    if (slotCount <= 1) return false
    const occupied = (activeNeighborTargets || []).filter(id => id === nbId).length
    return occupied < slotCount
  })
}
