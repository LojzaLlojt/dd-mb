// Shared helpers used across frontend components

/**
 * Normalize a station name to a comparable ID string.
 * Must match the backend normalizeStationId function exactly.
 */
export function normalizeStationId(name) {
  return name.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/á/g, 'a').replace(/č/g, 'c').replace(/ď/g, 'd').replace(/é/g, 'e')
    .replace(/ě/g, 'e').replace(/í/g, 'i').replace(/ň/g, 'n').replace(/ó/g, 'o')
    .replace(/ř/g, 'r').replace(/š/g, 's').replace(/ť/g, 't').replace(/ú/g, 'u')
    .replace(/ů/g, 'u').replace(/ý/g, 'y').replace(/ž/g, 'z')
    .replace(/[^a-z0-9]/g, '')
}

/**
 * Grafikon-style abbreviation of a station name: the first 3 letters of every word, e.g.
 * "Odbočná Stanice" -> "odbsta", "Malý Koncový Skryťák" -> "malkonskr".
 */
export function stationAbbrev(name) {
  return String(name || '').split(/\s+/).filter(Boolean)
    .map(w => normalizeStationId(w).slice(0, 3)).join('')
}

/**
 * Resolve a neighbor abbreviation (e.g. "Kob", "Hod", "KAR") to a real station ID
 * using: manual shortcutMap → exact → per-word abbreviation → prefix → contains matching against the loaded stations object.
 */
export function resolveNeighborId(abbrev, stations, shortcutMap = {}) {
  if (!abbrev || !stations) return null
  // Manual override takes priority
  if (shortcutMap[abbrev]) return shortcutMap[abbrev]
  const norm = normalizeStationId(abbrev)
  if (!norm) return null
  if (shortcutMap[norm]) return shortcutMap[norm]
  if (stations[norm]) return norm
  for (const id of Object.keys(stations)) {
    if (stationAbbrev(stations[id]?.name) === norm) return id   // per-word abbreviation match
  }
  for (const id of Object.keys(stations)) {
    if (id.startsWith(norm)) return id                  // prefix match
  }
  for (const id of Object.keys(stations)) {
    if (id.includes(norm)) return id                    // contains match
  }
  return norm
}
