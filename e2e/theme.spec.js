/**
 * Theme switching and row colour customisation tests.
 *
 * Covers:
 *   - Login screen dark/light toggle
 *   - Dispatcher burger menu theme toggle
 *   - Row colour pickers (in-station, incoming) with live CSS variable preview
 *   - Reset-to-default behaviour
 *   - Theme persistence across page reloads
 */

const { test, expect } = require('@playwright/test')
const { loginAsStation, resetLayout } = require('./helpers')

const STATA = { id: 'stata', pw: 'stata' }

test.beforeEach(async ({ request }) => {
  await resetLayout(request)
})

// ─── Helper: open the burger menu ────────────────────────────────────────────
async function openBurgerMenu(page) {
  await page.locator('header button[title]').last().click()
  // Wait for the menu panel to appear
  await page.waitForSelector('text=Row colours', { timeout: 3000 }).catch(() => {
    // fallback: click the ≡ Menu button by position
    page.locator('header button').last().click()
  })
}

// ─── Helper: get a CSS custom property value from :root ──────────────────────
async function getCSSVar(page, name) {
  return page.evaluate((n) =>
    getComputedStyle(document.documentElement).getPropertyValue(n).trim()
  , name)
}

// ─── Helper: set <input type="color"> value and fire React change event ───────
async function setColorInput(locator, hex) {
  await locator.evaluate((el, val) => {
    // Use the native setter so React detects the change
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    nativeSetter.call(el, val)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, hex)
}

// ─── Login screen theme toggle ────────────────────────────────────────────────
test.describe('Login screen theme', () => {
  test('default theme is dark', async ({ page }) => {
    await page.goto('/')
    const theme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'))
    expect(theme).toBe('dark')
  })

  test('theme toggle on login screen switches to light', async ({ page }) => {
    // Set EN language so title attributes are predictable
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('mb_dd_lang', 'EN'))
    await page.reload()
    // Find the theme toggle button — it's after the language divider, has title "Light"
    const themeBtn = page.locator('button[title="Light"]')
    await themeBtn.click()
    const theme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'))
    expect(theme).toBe('light')
    // Cleanup
    await page.evaluate(() => localStorage.removeItem('mb_dd_lang'))
  })

  test('theme persists after page reload', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('mb_dd_lang', 'EN'))
    await page.reload()
    // Switch to light via the toggle
    const themeBtn = page.locator('button[title="Light"]')
    await themeBtn.click()
    await page.reload()
    const theme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'))
    expect(theme).toBe('light')
    // Cleanup: restore dark
    await page.evaluate(() => {
      localStorage.setItem('mb_dd_theme', 'dark')
      localStorage.removeItem('mb_dd_lang')
    })
  })
})

// ─── Dispatcher burger menu theme toggle ──────────────────────────────────────
test.describe('Dispatcher burger menu theme', () => {
  test('dark theme button in burger menu applies dark theme', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    // Open burger menu
    await page.locator('header button').last().click()
    await page.locator('text=Dark').first().click()
    const theme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'))
    expect(theme).toBe('dark')
  })

  test('light theme button in burger menu applies light theme', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await page.locator('text=Light').first().click()
    const theme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme'))
    expect(theme).toBe('light')
    // Cleanup
    await page.evaluate(() => localStorage.setItem('mb_dd_theme', 'dark'))
  })
})

// ─── Row colour customisation ─────────────────────────────────────────────────
test.describe('Row colour customisation', () => {
  test('colour pickers are visible in burger menu', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await expect(page.locator('text=Row colours')).toBeVisible()
    await expect(page.locator('text=In station')).toBeVisible()
    await expect(page.locator('text=Incoming')).toBeVisible()
    const pickers = page.locator('input[type="color"]')
    await expect(pickers).toHaveCount(2)
  })

  test('in-station colour picker updates CSS variable live', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await page.locator('text=Row colours').waitFor()

    const pickers = page.locator('input[type="color"]')
    await setColorInput(pickers.first(), '#ff0000')

    const cssVar = await getCSSVar(page, '--row-in-station-bg')
    expect(cssVar).toMatch(/255,\s*0,\s*0/)  // rgb(255,0,0) or rgba(255,0,0,...)
  })

  test('incoming colour picker updates CSS variable live', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await page.locator('text=Row colours').waitFor()

    const pickers = page.locator('input[type="color"]')
    await setColorInput(pickers.nth(1), '#0000ff')

    const cssVar = await getCSSVar(page, '--row-offered-in-bg')
    expect(cssVar).toMatch(/0,\s*0,\s*255/)  // rgb(0,0,255) or rgba(0,0,255,...)
  })

  test('reset button appears after changing colour', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await page.locator('text=Row colours').waitFor()

    // Initially no reset buttons should be visible (using defaults)
    const resetBtns = page.locator('button', { hasText: '↺' })
    const initialCount = await resetBtns.count()

    // Change in-station colour
    const pickers = page.locator('input[type="color"]')
    await setColorInput(pickers.first(), '#123456')

    // Reset button should now appear
    await expect(page.locator('button', { hasText: '↺' })).toHaveCount(initialCount + 1)
  })

  test('reset button restores default colour and CSS variable', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await page.locator('text=Row colours').waitFor()

    // Change colour
    const pickers = page.locator('input[type="color"]')
    await setColorInput(pickers.first(), '#abcdef')

    // Click reset
    await page.locator('button', { hasText: '↺' }).first().click()

    // CSS var should be back to dark default (orange-900 = 124,45,18)
    const cssVar = await getCSSVar(page, '--row-in-station-bg')
    expect(cssVar).toMatch(/124,\s*45,\s*18/)
  })

  test('colour is persisted in localStorage per theme', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    await page.locator('header button').last().click()
    await page.locator('text=Row colours').waitFor()

    const pickers = page.locator('input[type="color"]')
    await setColorInput(pickers.first(), '#aabbcc')

    const stored = await page.evaluate(() =>
      localStorage.getItem('dispatcher_color_instation_dark'))
    expect(stored).toBe('#aabbcc')

    // Cleanup
    await page.evaluate(() => localStorage.removeItem('dispatcher_color_instation_dark'))
  })

  test('light theme uses light default colours in pickers', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)

    // Open burger menu and switch to light theme — theme toggle does NOT close the menu
    await page.locator('header button').last().click()
    await page.locator('text=Light').first().click()
    // Menu is still open — wait for Row colours section to be visible
    await page.locator('text=Row colours').waitFor()

    // In light theme, in-station default = #ffedd5 — wait for React re-render to propagate
    const instationPicker = page.locator('input[type="color"]').first()
    await expect(instationPicker).toHaveValue(/#ffedd5/i, { timeout: 3000 })

    // Cleanup
    await page.evaluate(() => localStorage.setItem('mb_dd_theme', 'dark'))
  })
})
