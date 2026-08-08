// @ts-check
const { defineConfig } = require('@playwright/test')
const fs = require('fs')
const path = require('path')

const E2E_PORT = 3998
const E2E_ADMIN_PW = 'e2etestpass'
const E2E_STATE_FILE = path.resolve(__dirname, 'e2e_test_state.json')

// Three-station test layout written before the webServer boots so server loads it on startup.
// Passwords: normalizeStationId(name) → lowercase + strip non-alphanumeric
//   'StatA' → 'stata'  |  'StatB' → 'statb'  |  'StatC' → 'statc'  |  'StatS' → 'stats'
// tp1/tp2: stata→statb→statc (terminus) — used by all dispatch tests
// tp3: statc→stats (simplified hidden terminus) — used by driver simplified-station tests
const testLayout = {
  id: 'e2e-test',
  stations: {
    stata: {
      name: 'StatA', left: [], right: ['statb'],
      blockSlots: { statb: 2 },
      trains: [
        { id: 'train:tp1', trainId: 'TP1', prevStation: '', nextStation: 'statb', platform: '1' },
        { id: 'train:tp2', trainId: 'TP2', prevStation: '', nextStation: 'statb', platform: '2' },
      ],
    },
    statb: {
      name: 'StatB', left: ['stata'], right: ['statc'],
      blockSlots: { stata: 2 },
      trains: [
        { id: 'train:tp1', trainId: 'TP1', prevStation: 'stata', nextStation: 'statc', platform: '1' },
        { id: 'train:tp2', trainId: 'TP2', prevStation: 'stata', nextStation: 'statc', platform: '2' },
      ],
    },
    statc: {
      name: 'StatC', left: ['statb'], right: ['stats'],
      trains: [
        { id: 'train:tp1', trainId: 'TP1', prevStation: 'statb', nextStation: '', platform: '1' },
        { id: 'train:tp2', trainId: 'TP2', prevStation: 'statb', nextStation: '', platform: '2' },
        { id: 'train:tp3', trainId: 'TP3', prevStation: '', nextStation: 'stats', platform: '3' },
      ],
    },
    stats: {
      name: 'StatS', left: ['statc'], right: [],
      hiddenStation: true, hiddenSimplified: true,
      trains: [
        { id: 'train:tp3', trainId: 'TP3', prevStation: 'statc', nextStation: '', platform: '1' },
      ],
    },
  },
  infoBoxes: {},
}

fs.writeFileSync(
  E2E_STATE_FILE,
  JSON.stringify(
    {
      layout: testLayout,
      originalLayout: JSON.parse(JSON.stringify(testLayout)),
      trainStates: {},
      routeBlocks: {
        stata: { statb: [], 'statb|1': [] },
        statb: { stata: [], 'stata|1': [], statc: [] },
        statc: { statb: [], stats: [] },
        stats: { statc: [] },
      },
      globalLog: [],
      messages: [],
      stationConfig: {},
      shortcutMap: {},
      circulations: [
        {
          id: 'e2e-circ-tp1-0000-000000000001',
          name: 'test-circ-tp1',
          trains: [{ label: 'TP1', hourStart: 0, hourEnd: 2 }],
          person: '',
        },
      ],
      rosters: [],
    },
    null,
    2
  )
)

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  // Tests share a single backend instance; parallel resets cause race conditions.
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    headless: true,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  webServer: {
    // Skip rebuild if dist already exists to speed up subsequent runs.
    command: `sh -c '[ -d dist ] || npm --prefix src/frontend run build' && node src/backend/server.js`,
    url: `http://localhost:${E2E_PORT}`,
    timeout: 120_000,
    // Always restart so the server picks up the freshly-written state file.
    reuseExistingServer: false,
    env: {
      ...process.env,
      PORT: String(E2E_PORT),
      ADMIN_PASSWORD: E2E_ADMIN_PW,
      STATE_FILE: E2E_STATE_FILE,
    },
  },
})
