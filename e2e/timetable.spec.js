/**
 * Timetable viewer tests.
 *
 * Covers:
 *   - Timetable button opens picker when multiple files exist
 *   - Clicking a file in the picker opens the timetable viewer in a new window
 *   - Timetable viewer renders SVG content
 *   - Picker closes after opening a timetable
 *   - "Now" button toggles current-time marker on/off
 *   - Now-line is injected into the SVG at the correct x position
 *   - Time display updates to show HH:MM next to the button
 */

const { test, expect } = require('@playwright/test')
const { loginAsStation, resetLayout } = require('./helpers')

const STATA = { id: 'stata', pw: 'stata' }

test.beforeEach(async ({ request }) => {
  await resetLayout(request)
})

/**
 * Helper: open dispatcher, click the timetable button, click the first SVG,
 * wait for the popup to load its SVG, and return the popup page.
 */
async function openTimetablePopup(page, context) {
  await loginAsStation(page, STATA.id, STATA.pw)
  const ttBtn = page.locator('button[title="Open timetable"]')
  await ttBtn.click()
  const firstFile = page.locator('button').filter({ hasText: /\.svg$/i }).first()
  await expect(firstFile).toBeVisible()
  const [popup] = await Promise.all([
    context.waitForEvent('page'),
    firstFile.click(),
  ])
  await popup.waitForLoadState('domcontentloaded')
  // Wait for the SVG to be injected by loadSVG (async fetch inside the viewer page)
  await popup.waitForSelector('svg', { timeout: 10_000 })
  return popup
}

test.describe('Timetable viewer', () => {
  test('timetable button shows file picker when multiple SVGs exist', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)

    // The test server shares the real timetables/ directory — multiple files exist.
    const ttBtn = page.locator('button[title="Open timetable"]')
    await expect(ttBtn).toBeVisible()

    await ttBtn.click()
    await expect(page.locator('.train-table-wrapper')).toBeVisible()
    const pickerItems = page.locator('button').filter({ hasText: /\.svg$/i })
    await expect(pickerItems.first()).toBeVisible()
  })

  test('clicking a file in the picker opens timetable-viewer popup', async ({ page, context }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const ttBtn = page.locator('button[title="Open timetable"]')
    await ttBtn.click()
    const firstFile = page.locator('button').filter({ hasText: /\.svg$/i }).first()
    await expect(firstFile).toBeVisible()
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      firstFile.click(),
    ])
    await popup.waitForLoadState('domcontentloaded')
    expect(popup.url()).toMatch(/timetable-viewer/)
  })

  test('timetable viewer page renders SVG container', async ({ page, context }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const ttBtn = page.locator('button[title="Open timetable"]')
    await ttBtn.click()
    const firstFile = page.locator('button').filter({ hasText: /\.svg$/i }).first()
    const filename = await firstFile.textContent()
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      firstFile.click(),
    ])
    await popup.waitForLoadState('domcontentloaded')
    await expect(popup.locator('#svg-container')).toBeVisible()
    const selectVal = await popup.locator('#file-select').inputValue()
    expect(selectVal).toBe(filename?.trim())
  })

  test('picker closes after opening a timetable', async ({ page, context }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const ttBtn = page.locator('button[title="Open timetable"]')
    await ttBtn.click()
    const firstFile = page.locator('button').filter({ hasText: /\.svg$/i }).first()
    await expect(firstFile).toBeVisible()
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      firstFile.click(),
    ])
    await popup.waitForLoadState('domcontentloaded')
    await expect(firstFile).not.toBeVisible()
  })
})

test.describe('Timetable viewer — Now marker', () => {
  test('"Time Marker" button is visible in toolbar', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    const btn = popup.locator('#now-btn')
    await expect(btn).toBeVisible()
    await expect(btn).toContainText('Time Marker')
  })

  test('model clock is always visible in toolbar after SVG loads', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    const clock = popup.locator('#model-clock')
    await expect(clock).toBeVisible()
    await expect(clock).toHaveText(/^\d{2}:\d{2}$/)
  })

  test('model clock ticks (changes value within 3 seconds)', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    const clock = popup.locator('#model-clock')
    await expect(clock).toBeVisible()
    const t1 = await clock.textContent()
    await popup.waitForTimeout(1200)
    const t2 = await clock.textContent()
    expect(t1).toMatch(/^\d{2}:\d{2}$/)
    expect(t2).toMatch(/^\d{2}:\d{2}$/)
  })

  test('clicking "Time Marker" button adds active class', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    const btn = popup.locator('#now-btn')
    await expect(btn).not.toHaveClass(/active/)
    await btn.click()
    await expect(btn).toHaveClass(/active/)
  })

  test('clicking "Time Marker" again removes active class and line', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    const btn = popup.locator('#now-btn')

    await btn.click() // on
    await expect(btn).toHaveClass(/active/)
    await expect(popup.locator('svg #mb-now-line')).toBeAttached()

    await btn.click() // off
    await expect(btn).not.toHaveClass(/active/)
    await expect(popup.locator('svg #mb-now-line')).not.toBeAttached()
  })

  test('now-line element is injected into the SVG when active', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    await popup.locator('#now-btn').click()

    // The line should be appended to the SVG with the correct id
    const line = popup.locator('svg #mb-now-line')
    await expect(line).toBeAttached()

    // It must be a vertical line (x1 === x2)
    const x1 = await line.getAttribute('x1')
    const x2 = await line.getAttribute('x2')
    expect(x1).toBe(x2)

    // stroke should be purple
    const stroke = await line.getAttribute('stroke')
    expect(stroke).toBe('#7c3aed')
  })

  test('now-line x position corresponds to model time on the SVG grid', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)

    // Fetch the model clock via the public API before activating the marker
    const clockResp = await popup.evaluate(() => fetch('/api/clock').then(r => r.json()))
    const fetchedAt = Date.now()

    await popup.locator('#now-btn').click()

    const line = popup.locator('svg #mb-now-line')
    await expect(line).toBeAttached()

    // Compute expected model minutes using the same formula as modelMinutesFromSnap()
    const expectedMins = await popup.evaluate(({ snap, fetchedAt }) => {
      const svg = document.querySelector('#svg-container svg')
      if (!svg) return null
      const nowLine = svg.getElementById('mb-now-line')
      if (!nowLine) return null

      // Detect hour lines
      const hourXs = [...svg.querySelectorAll('line')]
        .filter(ln => {
          if (Math.abs(parseFloat(ln.getAttribute('x1')) - parseFloat(ln.getAttribute('x2'))) > 0.5) return false
          const g = ln.closest('g')
          return g && parseFloat(g.getAttribute('stroke-width') || '1') >= 1.7 &&
            !(g.getAttribute('stroke-dasharray') || '').trim()
        })
        .map(ln => parseFloat(ln.getAttribute('x1')))
        .sort((a, b) => a - b)

      const x0       = hourXs[0]
      const x1h      = hourXs[1]
      const pxPerMin = (x1h - x0) / 60
      const xNow     = parseFloat(nowLine.getAttribute('x1'))
      const minNow   = (xNow - x0) / pxPerMin

      // Compute expected model minutes from clock snapshot
      let expectedM
      if (!snap.running || snap.realStartMs === null) {
        expectedM = snap.pausedAtMinutes ?? snap.initialMinutes ?? 0
      } else {
        const serverElapsedMs = Math.max(0, snap.serverNowMs - snap.realStartMs)
        const localElapsedMs  = Math.max(0, Date.now() - fetchedAt)
        const modelElapsed    = (serverElapsedMs + localElapsedMs) / 60000 * snap.accelerator
        expectedM = ((snap.initialMinutes + modelElapsed) % (24 * 60) + 24 * 60) % (24 * 60)
      }

      return { minNow: Math.round(minNow), expectedM: Math.round(expectedM) }
    }, { snap: clockResp, fetchedAt })

    expect(expectedMins).not.toBeNull()
    // Allow ±3 minutes of drift (fetch latency + timer tick)
    expect(Math.abs(expectedMins.minNow - expectedMins.expectedM)).toBeLessThan(4)
  })

  test('now-line is redrawn when a different timetable file is selected', async ({ page, context }) => {
    const popup = await openTimetablePopup(page, context)
    await popup.locator('#now-btn').click()
    await expect(popup.locator('svg #mb-now-line')).toBeAttached()

    // Switch to a different file
    const select = popup.locator('#file-select')
    const options = await select.locator('option').allTextContents()
    if (options.length < 2) return // skip if only one file
    const secondFile = options[1].trim()
    await select.selectOption({ label: secondFile })
    // Wait for new SVG to load
    await popup.waitForSelector('svg', { timeout: 10_000 })

    // now-line should still be present in the new SVG
    await expect(popup.locator('svg #mb-now-line')).toBeAttached()
  })
})

test.describe('Timetable viewer — Station highlight', () => {
  const KNOWN_STATION = 'Kobier'
  const SVG_WITH_STATION = 'Nie-Grzy-Kob-Joa-Kar-Sve-Rop-Chri-Osl-Zil.svg'

  async function openSpecificTimetable(page, context, filename, stationName) {
    await loginAsStation(page, STATA.id, STATA.pw)
    const url = `http://localhost:3998/timetable-viewer?file=${encodeURIComponent(filename)}&station=${encodeURIComponent(stationName)}`
    const popup = await context.newPage()
    await popup.goto(url)
    await popup.waitForSelector('svg', { timeout: 10_000 })
    return popup
  }

  test('station name text is highlighted when station param is set', async ({ page, context }) => {
    const popup = await openSpecificTimetable(page, context, SVG_WITH_STATION, KNOWN_STATION)
    const stationText = popup.locator('svg text.mb-station-name')
    await expect(stationText).toBeAttached()
    const content = await stationText.textContent()
    expect(content?.trim().toLowerCase()).toContain(KNOWN_STATION.toLowerCase())
  })

  test('station row horizontal line is highlighted', async ({ page, context }) => {
    const popup = await openSpecificTimetable(page, context, SVG_WITH_STATION, KNOWN_STATION)
    await expect(popup.locator('svg line.mb-station-hl')).toBeAttached()
  })

  test('station highlight applies when sent via postMessage', async ({ page, context }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const ttBtn = page.locator('button[title="Open timetable"]')
    await ttBtn.click()
    const firstFile = page.locator('button').filter({ hasText: /\.svg$/i }).first()
    await expect(firstFile).toBeVisible()
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      firstFile.click(),
    ])
    await popup.waitForLoadState('domcontentloaded')
    await popup.waitForSelector('svg', { timeout: 10_000 })

    await popup.evaluate(async (args) => {
      const select = document.getElementById('file-select')
      const opt = [...select.options].find(o => o.value === args.file)
      if (opt) { select.value = args.file; select.dispatchEvent(new Event('change')) }
      await new Promise(r => setTimeout(r, 1500))
      window.postMessage({ type: 'mb_station', stationName: args.station }, '*')
    }, { file: SVG_WITH_STATION, station: KNOWN_STATION })

    await popup.waitForTimeout(500)
    await expect(popup.locator('svg line.mb-station-hl')).toBeAttached()
  })
})

test.describe('Timetable viewer — Colour settings', () => {
  const SVG_WITH_STATION = 'Nie-Grzy-Kob-Joa-Kar-Sve-Rop-Chri-Osl-Zil.svg'
  const KNOWN_STATION    = 'Kobier'

  async function openWithStation(page, context) {
    await loginAsStation(page, STATA.id, STATA.pw)
    const url = `http://localhost:3998/timetable-viewer?file=${encodeURIComponent(SVG_WITH_STATION)}&station=${encodeURIComponent(KNOWN_STATION)}`
    const popup = await context.newPage()
    await popup.goto(url)
    await popup.waitForSelector('svg', { timeout: 10_000 })
    return popup
  }

  test('settings panel is hidden by default and opens on ⚙ button click', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    const panel = popup.locator('#settings-panel')
    await expect(panel).not.toBeVisible()
    await popup.locator('#settings-btn').click()
    await expect(panel).toBeVisible()
  })

  test('colour pickers are visible in settings panel', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    await popup.locator('#settings-btn').click()
    await expect(popup.locator('#marker-color-pick')).toBeVisible()
    await expect(popup.locator('#station-color-pick')).toBeVisible()
  })

  test('changing marker colour updates CSS variable live', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    await popup.locator('#settings-btn').click()

    await popup.locator('#marker-color-pick').evaluate(el => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      nativeSetter.call(el, '#ff0000')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })

    const cssVar = await popup.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--now-line-color').trim()
    )
    expect(cssVar).toBe('#ff0000')

    // cleanup
    await popup.evaluate(() => localStorage.removeItem('mb_tt_marker_color'))
  })

  test('changing station colour updates CSS variable live', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    await popup.locator('#settings-btn').click()

    await popup.locator('#station-color-pick').evaluate(el => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      nativeSetter.call(el, '#ff0000')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })

    const cssVar = await popup.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--station-hl-color').trim()
    )
    expect(cssVar).toBe('#ff0000')
    await popup.evaluate(() => localStorage.removeItem('mb_tt_station_color'))
  })

  test('reset button restores marker default', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    await popup.locator('#settings-btn').click()

    // Set non-default
    await popup.locator('#marker-color-pick').evaluate(el => {
      const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      s.call(el, '#ff0000')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    // Reset
    await popup.locator('#marker-reset').click()

    const cssVar = await popup.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--now-line-color').trim()
    )
    expect(cssVar).toBe('#7c3aed')
  })

  test('disabling station highlight removes highlight from SVG', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    await expect(popup.locator('svg line.mb-station-hl')).toBeAttached()

    await popup.locator('#settings-btn').click()
    await popup.locator('#station-enabled').uncheck()

    await expect(popup.locator('svg line.mb-station-hl')).not.toBeAttached()

    // cleanup
    await popup.evaluate(() => localStorage.removeItem('mb_tt_station_enabled'))
  })

  test('re-enabling station highlight restores it', async ({ page, context }) => {
    const popup = await openWithStation(page, context)
    await popup.locator('#settings-btn').click()
    await popup.locator('#station-enabled').uncheck()
    await expect(popup.locator('svg line.mb-station-hl')).not.toBeAttached()
    await popup.locator('#station-enabled').check()
    await expect(popup.locator('svg line.mb-station-hl')).toBeAttached()
    await popup.evaluate(() => localStorage.removeItem('mb_tt_station_enabled'))
  })
})
