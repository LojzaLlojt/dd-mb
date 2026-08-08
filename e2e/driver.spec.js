const { test, expect } = require('@playwright/test')
const { loginAsAdmin, resetLayout, getAdminToken, trainRow } = require('./helpers')

const STATA = { id: 'stata', pw: 'stata' }
const STATB = { id: 'statb', pw: 'statb' }
const BASE_URL = 'http://localhost:3998'

// Helper: click "Offer train" and, if a slot picker appears, pick the given slot (1-based, default 1).
async function offerTrain(page, row, slot = 1) {
  await row.locator('button[title="Offer train"]').click()
  const slotBtn = page.getByRole('button', { name: new RegExp(`track ${slot}`, 'i') })
  const visible = await slotBtn.isVisible().catch(() => false)
  if (visible) await slotBtn.click()
}

async function patchStation(request, stationId, body) {
  const token = await getAdminToken(request)
  const res = await request.patch(`${BASE_URL}/api/admin/station/${stationId}`, {
    headers: { Authorization: `Bearer ${token}` },
    data: body,
  })
  expect(res.ok()).toBeTruthy()
}

async function loginStation(page, stationId, password) {
  await page.goto('/')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.locator('select').selectOption(stationId)
  await page.locator('input[type="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  // Wait for either normal dispatcher view or simplified driver view
  await page.waitForSelector('.train-table-wrapper, [data-testid="driver-view"]', { timeout: 8000 })
}

test.describe('Driver view', () => {
  test.beforeEach(async ({ request }) => {
    await resetLayout(request)
  })

  // Clean up station config after each test so hiddenSimplified doesn't leak into dispatch tests
  test.afterEach(async ({ request }) => {
    for (const sid of ['stata', 'statb', 'statc']) {
      await patchStation(request, sid, { hiddenStation: false, hiddenSimplified: false })
    }
  })

  test('admin can enable simplified view for a station', async ({ request, page }) => {
    await loginAsAdmin(page)
    // Station cards are div.border.border-gray-800.rounded-lg — collapsed by default
    const card = page.locator('div.border.border-gray-800.rounded-lg').filter({ hasText: 'StatA' }).first()
    await card.scrollIntoViewIfNeeded()
    // Expand the card by clicking its header button
    await card.locator('button').first().click()
    // Simplified view toggle is always visible (independent of hidden station toggle)
    await expect(card.getByText('Simplified view (driver)')).toBeVisible({ timeout: 5000 })
    // Click the simplified toggle and verify the PATCH request is sent
    const [patchResp] = await Promise.all([
      page.waitForResponse(resp =>
        resp.url().includes('/api/admin/station/stata') && resp.request().method() === 'PATCH',
        { timeout: 5000 }
      ),
      card.locator('button.relative.inline-flex').nth(1).click(),
    ])
    expect(patchResp.ok()).toBeTruthy()
    await expect(card.getByText('Touch-friendly view for train drivers. Trains from this station are offered manually.')).toBeVisible()
  })

  test('driver view is shown for simplified station (no automatic required)', async ({ request, page }) => {
    await patchStation(request, 'stata', { hiddenSimplified: true })
    await loginStation(page, STATA.id, STATA.pw)
    await expect(page.getByTestId('driver-view')).toBeVisible()
    await expect(page.getByTestId('driver-idle')).toBeVisible()
    await expect(page.getByTestId('driver-train-btn-train:tp1')).toBeVisible()
    await expect(page.getByTestId('driver-train-btn-train:tp2')).toBeVisible()
  })

  test('clicking a train button adds it and auto-offers; retract returns to arrived state', async ({ request, page }) => {
    await patchStation(request, 'stata', { hiddenSimplified: true })
    await loginStation(page, STATA.id, STATA.pw)
    await page.getByTestId('driver-train-btn-train:tp1').click()
    await expect(page.getByTestId('driver-active')).toBeVisible()
    await expect(page.getByText('Offered')).toBeVisible()
    await expect(page.getByTestId('driver-retract-btn')).toBeVisible()
    // Ring button visible while offered (waiting for adjacent station to respond)
    await expect(page.getByTestId('driver-ring-btn')).toBeVisible()
    await page.getByTestId('driver-retract-btn').click()
    await expect(page.getByTestId('driver-offer-btn')).toBeVisible()
    await expect(page.getByText('At station')).toBeVisible()
  })

  test('ring button is absent after offer is accepted', async ({ request, browser }) => {
    await patchStation(request, 'stata', { hiddenSimplified: true })
    const ctxDriver = await browser.newContext()
    const ctxDisp = await browser.newContext()
    const driver = await ctxDriver.newPage()
    const dispatcher = await ctxDisp.newPage()
    try {
      await loginStation(driver, STATA.id, STATA.pw)
      await loginStation(dispatcher, STATB.id, STATB.pw)
      await driver.getByTestId('driver-train-btn-train:tp1').click()
      // Ring button IS visible while offered (waiting for response)
      await expect(driver.getByTestId('driver-ring-btn')).toBeVisible({ timeout: 5000 })
      const rowB = trainRow(dispatcher, 'train:tp1')
      await rowB.locator('button[title="Accept train"]').click()
      // Ring button disappears once accepted
      await expect(driver.getByTestId('driver-depart-btn')).toBeVisible({ timeout: 5000 })
      await expect(driver.getByTestId('driver-ring-btn')).not.toBeVisible()
    } finally {
      await ctxDriver.close()
      await ctxDisp.close()
    }
  })

  test('confirm departure is available after remote accept', async ({ request, browser }) => {
    await patchStation(request, 'stata', { hiddenSimplified: true })
    const ctxDriver = await browser.newContext()
    const ctxDisp = await browser.newContext()
    const driver = await ctxDriver.newPage()
    const dispatcher = await ctxDisp.newPage()
    try {
      await loginStation(driver, STATA.id, STATA.pw)
      await loginStation(dispatcher, STATB.id, STATB.pw)
      await driver.getByTestId('driver-train-btn-train:tp1').click()
      const rowB = trainRow(dispatcher, 'train:tp1')
      await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
      await rowB.locator('button[title="Accept train"]').click()
      await expect(driver.getByTestId('driver-depart-btn')).toBeVisible({ timeout: 5000 })
      await driver.getByTestId('driver-depart-btn').click()
      await expect(driver.getByText('Train departed — waiting for arrival confirmation')).toBeVisible({ timeout: 5000 })
    } finally {
      await ctxDriver.close()
      await ctxDisp.close()
    }
  })

  test('incoming offer is auto-accepted and driver can confirm arrival', async ({ request, browser }) => {
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    try {
      await loginStation(pageA, STATA.id, STATA.pw)
      await loginStation(pageB, STATB.id, STATB.pw)
      const rowA = trainRow(pageA, 'train:tp1')
      await rowA.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA)
      // Block free: auto-accepted, driver sees incoming panel with accept button
      await expect(pageB.getByTestId('driver-incoming')).toBeVisible({ timeout: 8000 })
      await expect(pageB.getByTestId('driver-accept-incoming')).toContainText('TP1')
      // Clicking the button confirms arrival
      await pageB.getByTestId('driver-accept-incoming').click()
      // After arrival confirmed, driver view returns to idle (no more incoming)
      await expect(pageB.getByTestId('driver-incoming')).not.toBeVisible({ timeout: 5000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('pass-through: driver confirms arrival, offers forward, can retract offer', async ({ request, browser }) => {
    // statb is simplified; statc is the next normal station.
    // Flow: stata offers tp1 → statb (auto-accepted) → driver confirms → driver offers to statc → driver retracts.
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()
    try {
      await loginStation(pageA, STATA.id, STATA.pw)
      await loginStation(pageB, STATB.id, STATB.pw)
      await loginStation(pageC, 'statc', 'statc')

      // stata offers tp1 to statb
      const rowA = trainRow(pageA, 'train:tp1')
      await rowA.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA)

      // statb auto-accepts → driver sees incoming panel
      await expect(pageB.getByTestId('driver-incoming')).toBeVisible({ timeout: 8000 })

      // Driver confirms arrival
      await pageB.getByTestId('driver-accept-incoming').click()
      await expect(pageB.getByTestId('driver-active')).toBeVisible({ timeout: 5000 })
      await expect(pageB.getByTestId('driver-offer-btn')).toBeVisible({ timeout: 5000 })

      // Driver offers train to next station (statc)
      await pageB.getByTestId('driver-offer-btn').click()
      await expect(pageB.getByTestId('driver-retract-btn')).toBeVisible({ timeout: 5000 })

      // statc should see the incoming offer
      const rowC = trainRow(pageC, 'train:tp1')
      await expect(rowC.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })

      // Driver retracts the offer to statc
      await pageB.getByTestId('driver-retract-btn').click()

      // Train returns to 'arrived' at statb — offer button visible again
      await expect(pageB.getByTestId('driver-offer-btn')).toBeVisible({ timeout: 5000 })
      await expect(pageB.getByTestId('driver-retract-btn')).not.toBeVisible()

      // statc should no longer see the offer
      await expect(rowC.locator('button[title="Accept train"]')).not.toBeVisible({ timeout: 5000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
      await ctxC.close()
    }
  })

  test('simplified hidden station auto-rejects when block is busy', async ({ request, browser }) => {
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    try {
      await loginStation(pageA, STATA.id, STATA.pw)
      await loginStation(pageB, STATB.id, STATB.pw)
      // Offer tp1 to statb — auto-accepted (block free)
      const rowA1 = trainRow(pageA, 'train:tp1')
      await rowA1.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA1)
      await expect(pageB.getByTestId('driver-accept-incoming')).toBeVisible({ timeout: 8000 })
      // Block now busy (tp1 accepted by statb), offer tp2 — should auto-reject
      const rowA2 = trainRow(pageA, 'train:tp2')
      await rowA2.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA2)
      // Auto-reject: tp2 goes back to arrived state, showing Offer button again
      await expect(rowA2.locator('button[title="Offer train"]')).toBeVisible({ timeout: 5000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('driver can add extra train from burger menu and offer it to adjacent station', async ({ request, browser }) => {
    // statb is simplified. Driver adds an extra train via menu, then offers it to statc.
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()
    try {
      await loginStation(pageB, STATB.id, STATB.pw)
      await loginStation(pageC, 'statc', 'statc')

      // Open burger menu and click "Add extra train"
      await pageB.getByTestId('driver-menu-btn').click()
      await expect(pageB.getByTestId('driver-menu-add-extra')).toBeVisible({ timeout: 3000 })
      await pageB.getByTestId('driver-menu-add-extra').click()

      // Fill in the train number and submit
      await expect(pageB.getByTestId('driver-extra-train-input')).toBeVisible({ timeout: 3000 })
      await pageB.getByTestId('driver-extra-train-input').fill('EX99')
      await pageB.getByTestId('driver-extra-train-submit').click()

      // Extra train arrives at statb — driver-active panel visible with "EX99"
      await expect(pageB.getByTestId('driver-active')).toBeVisible({ timeout: 5000 })
      await expect(pageB.getByText('EX99')).toBeVisible()

      // Offer-to-neighbor buttons appear (no fixed nextStation on extra train)
      await expect(pageB.getByTestId('driver-offer-extra-btn-statc')).toBeVisible({ timeout: 3000 })
      await pageB.getByTestId('driver-offer-extra-btn-statc').click()

      // Driver is now in offered status — retract button visible
      await expect(pageB.getByTestId('driver-retract-btn')).toBeVisible({ timeout: 5000 })

      // statc should see the incoming offer
      await expect(pageC.locator('button[title="Accept train"]').first()).toBeVisible({ timeout: 5000 })
    } finally {
      await ctxB.close()
      await ctxC.close()
    }
  })

  test('driver: extra train added locally can be offered and then retracted', async ({ request, browser }) => {
    // statb is simplified. Driver adds extra train, offers to statc, then retracts.
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()
    try {
      await loginStation(pageB, STATB.id, STATB.pw)
      await loginStation(pageC, 'statc', 'statc')

      // Add extra train from menu
      await pageB.getByTestId('driver-menu-btn').click()
      await pageB.getByTestId('driver-menu-add-extra').click()
      await pageB.getByTestId('driver-extra-train-input').fill('EX77')
      await pageB.getByTestId('driver-extra-train-submit').click()

      await expect(pageB.getByTestId('driver-active')).toBeVisible({ timeout: 5000 })

      // Offer to statc
      await pageB.getByTestId('driver-offer-extra-btn-statc').click()
      // Driver sees offered status → retract button visible
      await expect(pageB.getByTestId('driver-retract-btn')).toBeVisible({ timeout: 5000 })

      // statc sees the incoming offer
      await expect(pageC.locator('button[title="Accept train"]').first()).toBeVisible({ timeout: 5000 })

      // Driver retracts
      await pageB.getByTestId('driver-retract-btn').click()
      // Back to arrived — after retract, nextStation is already set so regular offer button shows
      await expect(pageB.getByTestId('driver-offer-btn')).toBeVisible({ timeout: 5000 })

      // statc no longer sees the offer
      await expect(pageC.locator('button[title="Accept train"]')).not.toBeVisible({ timeout: 5000 })
    } finally {
      await ctxB.close()
      await ctxC.close()
    }
  })

  test('driver: extra train arriving from adjacent can be confirmed, then removed permanently', async ({ request, browser }) => {
    // stata (normal) has an extra train offered to statb (simplified).
    // statb auto-accepts; driver confirms arrival, removes permanently.
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    try {
      await loginStation(pageA, STATA.id, STATA.pw)
      await loginStation(pageB, STATB.id, STATB.pw)

      // stata: open extra train modal from Dashboard hamburger and add EX55
      await pageA.getByTestId('dashboard-menu-btn').click()
      await pageA.getByText('Add extra train').click()
      await pageA.locator('input').fill('EX55')
      await pageA.getByRole('button', { name: 'Add', exact: true }).click()

      // Offer the extra train row from stata to statb
      // trainKey = EX55_extra_stata; row id = train-row-EX55_extra_stata
      const extraRow = pageA.locator('tr[id="train-row-EX55_extra_stata"]')
      await expect(extraRow.locator('button[title="Offer train"]')).toBeVisible({ timeout: 5000 })
      await offerTrain(pageA, extraRow)
      // ExtraOfferModal appears — click StatB (slot 1)
      await pageA.getByRole('button', { name: 'StatB (1)', exact: true }).click()
      await expect(pageB.getByTestId('driver-incoming')).toBeVisible({ timeout: 8000 })
      await expect(pageB.getByTestId('driver-accept-incoming')).toContainText('EX55')

      // Driver confirms arrival
      await pageB.getByTestId('driver-accept-incoming').click()
      await expect(pageB.getByTestId('driver-active')).toBeVisible({ timeout: 5000 })
      await expect(pageB.getByText('EX55')).toBeVisible()

      // Remove permanently (extra train — no confirmation dialog, direct removal)
      await pageB.getByTestId('driver-remove-btn').click()
      // No confirmation dialog for terminus/extra trains — goes straight to idle

      // Driver view returns to idle state
      await expect(pageB.getByTestId('driver-idle')).toBeVisible({ timeout: 5000 })
      await expect(pageB.getByTestId('driver-active')).not.toBeVisible()
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('driver: extra train arriving from adjacent can be offered back to another station', async ({ request, browser }) => {
    // Regression: extra train arriving at simplified station crashed server when driver tried to offer it.
    // stata offers EX66 to statb (simplified); driver confirms, then offers EX66 forward to statc.
    await patchStation(request, 'statb', { hiddenSimplified: true })
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()
    try {
      await loginStation(pageA, STATA.id, STATA.pw)
      await loginStation(pageB, STATB.id, STATB.pw)
      await loginStation(pageC, 'statc', 'statc')

      // stata adds extra train EX66 and offers to statb
      await pageA.getByTestId('dashboard-menu-btn').click()
      await pageA.getByText('Add extra train').click()
      await pageA.locator('input').fill('EX66')
      await pageA.getByRole('button', { name: 'Add', exact: true }).click()

      const extraRow = pageA.locator('tr[id="train-row-EX66_extra_stata"]')
      await expect(extraRow.locator('button[title="Offer train"]')).toBeVisible({ timeout: 5000 })
      await offerTrain(pageA, extraRow)
      await pageA.getByRole('button', { name: 'StatB (1)', exact: true }).click()

      // statb auto-accepts, driver confirms arrival
      await expect(pageB.getByTestId('driver-incoming')).toBeVisible({ timeout: 8000 })
      await pageB.getByTestId('driver-accept-incoming').click()
      await expect(pageB.getByTestId('driver-active')).toBeVisible({ timeout: 5000 })

      // Offer-to-neighbor button for statc is visible (no crash)
      await expect(pageB.getByTestId('driver-offer-extra-btn-statc')).toBeVisible({ timeout: 3000 })
      // Button label should show station name, not raw abbreviation
      await expect(pageB.getByTestId('driver-offer-extra-btn-statc')).toContainText('StatC')

      // Driver offers EX66 to statc — server must not crash
      await pageB.getByTestId('driver-offer-extra-btn-statc').click()
      await expect(pageB.getByTestId('driver-retract-btn')).toBeVisible({ timeout: 5000 })

      // statc sees the incoming offer
      await expect(pageC.locator('button[title="Accept train"]').first()).toBeVisible({ timeout: 5000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
      await ctxC.close()
    }
  })
})

test.describe('Simplified hidden station arrival', () => {
  test.beforeEach(async ({ request }) => {
    await resetLayout(request)
  })

  test('confirm arrival stays visible after adjacent station confirms departure', async ({ browser }) => {
    // Regression: incomingEntry only matched status='accepted'. When C confirmed departure
    // (status → 'departed'), the driver view at StatS lost the incoming train and reverted
    // to showing upcoming trains — confirm arrival disappeared.
    const ctxC = await browser.newContext()
    const ctxS = await browser.newContext()
    const pageC = await ctxC.newPage()
    const pageS = await ctxS.newPage()

    try {
      // statc is adjacent, stats is the simplified hidden station (always simplified in E2E layout)
      await loginStation(pageC, 'statc', 'statc')
      await loginStation(pageS, 'stats', 'stats')

      // StatS shows driver view
      await expect(pageS.getByTestId('driver-view')).toBeVisible({ timeout: 5000 })

      // StatC adds TP3 and offers to StatS (auto-accepted by simplified station)
      // TP3 is the statc→stats train; TP1/TP2 are terminus trains (statb→statc) unchanged.
      const rowC = pageC.locator('[id="train-row-train:tp3"]')
      await rowC.locator('button[title="Add train to service"]').click()
      await offerTrain(pageC, rowC)

      // StatS driver view shows incoming train notification
      await expect(pageS.getByTestId('driver-incoming')).toBeVisible({ timeout: 5000 })

      // StatC confirms departure — this was the trigger for the bug
      await rowC.locator('button[title="Confirm departure"]').click()

      // StatS must STILL show confirm arrival (not revert to upcoming trains)
      await expect(pageS.getByTestId('driver-incoming')).toBeVisible({ timeout: 5000 })
      await expect(pageS.getByTestId('driver-accept-incoming')).toBeVisible()

      // StatS confirms arrival
      await pageS.getByTestId('driver-accept-incoming').click()
      await expect(pageS.getByTestId('driver-active')).toBeVisible({ timeout: 5000 })
    } finally {
      await ctxC.close()
      await ctxS.close()
    }
  })
})
