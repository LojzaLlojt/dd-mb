/**
 * Shared helpers for DD-MB Playwright tests.
 */

const E2E_PORT = 3998
const BASE_URL = `http://localhost:${E2E_PORT}`
const ADMIN_PW = 'e2etestpass'

/**
 * Set the UI language to EN and log in as a dispatcher station.
 * Waits until the train table wrapper is visible.
 */
async function loginAsStation(page, stationId, password) {
  await page.goto('/')
  await page.locator('button', { hasText: 'EN' }).click()
  await page.locator('select').selectOption(stationId)
  await page.locator('input[type="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.waitForSelector('.train-table-wrapper', { timeout: 8000 })
}

/**
 * Set the UI language to EN and log in as admin.
 * Waits until the admin panel heading is visible.
 */
async function loginAsAdmin(page) {
  await page.goto('/')
  await page.locator('button', { hasText: 'EN' }).click()
  await page.locator('button', { hasText: 'Administrator' }).click()
  await page.locator('input[type="password"]').fill(ADMIN_PW)
  await page.locator('button[type="submit"]').click()
  await page.waitForSelector('text=Administration', { timeout: 8000 })
}

/**
 * Obtain an admin bearer token directly via the REST API (no browser).
 * Useful for beforeEach hooks that reset server state.
 */
async function getAdminToken(request) {
  const res = await request.post(`${BASE_URL}/api/login`, {
    data: { role: 'admin', password: ADMIN_PW },
  })
  const body = await res.json()
  return body.token
}

/**
 * Reset the layout to original state (clears all train states).
 * Call this in beforeEach to keep tests independent.
 */
async function resetLayout(request) {
  const token = await getAdminToken(request)
  await request.post(`${BASE_URL}/api/admin/reset`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

/**
 * Locator for a train row by train key (e.g. 'train:tp1').
 * The colon in the ID requires an attribute selector.
 */
function trainRow(page, trainKey) {
  return page.locator(`[id="train-row-${trainKey}"]`)
}

module.exports = { loginAsStation, loginAsAdmin, getAdminToken, resetLayout, trainRow, BASE_URL }
