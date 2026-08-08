/**
 * Login page UI tests.
 *
 * Covers: page title, station dropdown, error handling, successful logins.
 */

const { test, expect } = require('@playwright/test')
const { loginAsStation, loginAsAdmin } = require('./helpers')

test.describe('Login page', () => {
  test('shows DD-MB title', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/DD-MB/)
  })

  test('shows language selector buttons', async ({ page }) => {
    await page.goto('/')
    for (const lang of ['CZ', 'EN', 'SK', 'PL', 'DE', 'HU']) {
      // Use exact text match to avoid false matches with roster tab labels
      await expect(page.getByRole('button', { name: lang, exact: true }).first()).toBeVisible()
    }
  })

  test('station dropdown lists all test stations', async ({ page }) => {
    await page.goto('/')
    await page.locator('button', { hasText: 'EN' }).click()
    const sel = page.locator('select')
    // 4 stations + the placeholder option
    await expect(page.locator('select option')).toHaveCount(5)
    // <select> element's text content includes all option labels
    await expect(sel).toContainText('StatA')
    await expect(sel).toContainText('StatB')
    await expect(sel).toContainText('StatC')
    await expect(sel).toContainText('StatS')
  })

  test('wrong password shows error', async ({ page }) => {
    await page.goto('/')
    await page.locator('button', { hasText: 'EN' }).click()
    await page.locator('select').selectOption('stata')
    await page.locator('input[type="password"]').fill('wrongpassword')
    await page.locator('button[type="submit"]').click()
    await expect(page.locator('text=Invalid credentials')).toBeVisible()
  })

  test('correct dispatcher login goes to dashboard', async ({ page }) => {
    await loginAsStation(page, 'stata', 'stata')
    await expect(page.locator('.train-table-wrapper')).toBeVisible()
    await expect(page).toHaveTitle(/StatA/)
  })

  test('correct admin login goes to admin panel', async ({ page }) => {
    await loginAsAdmin(page)
    await expect(page.locator('text=Administration')).toBeVisible()
  })

  test('station select is populated when layout is loaded', async ({ page }) => {
    // The test env always has a layout — verify this by checking station count.
    await page.goto('/')
    // Wait for /api/stations to respond and options to render
    await page.waitForFunction(() => document.querySelectorAll('select option').length > 1)
    const count = await page.locator('select option').count()
    expect(count).toBeGreaterThan(1)
  })
})
