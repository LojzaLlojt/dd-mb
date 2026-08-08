/**
 * Dispatcher UI end-to-end tests.
 *
 * Tests the full dispatch flow:
 *   upcoming → add → arrived → offer → accepted → retract / arrive
 *
 * Each test resets layout before running so they are fully independent.
 */

const { test, expect } = require('@playwright/test')
const { loginAsStation, resetLayout, trainRow, BASE_URL } = require('./helpers')

// Station credentials (password = normalizeStationId(name) = lowercase, strip non-alphanumeric)
const STATA = { id: 'stata', pw: 'stata' }
const STATB = { id: 'statb', pw: 'statb' }
const STATC = { id: 'statc', pw: 'statc' }

// Helper: click "Offer train" and, if a slot picker appears, pick the given slot (1-based, default 1).
async function offerTrain(page, row, slot = 1) {
  await row.locator('button[title="Offer train"]').click()
  // If slot picker dialog appears (multi-block segment), pick the requested track
  const slotBtn = page.getByRole('button', { name: new RegExp(`track ${slot}`, 'i') })
  const visible = await slotBtn.isVisible().catch(() => false)
  if (visible) await slotBtn.click()
}

test.beforeEach(async ({ request }) => {
  await resetLayout(request)
})

test.describe('Train row states', () => {
  test('upcoming train has row-upcoming class before being added', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const row = trainRow(page, 'train:tp1')
    await expect(row).toHaveClass(/row-upcoming/)
  })

  test('adding a train changes row to arrived (orange row-in-station)', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const row = trainRow(page, 'train:tp1')

    // Add button only visible on origin train (no confirm dialog needed)
    await row.locator('button[title="Add train to service"]').click()
    await expect(row).toHaveClass(/row-in-station/)
  })

  test('offer button appears after train is added', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const row = trainRow(page, 'train:tp1')
    await row.locator('button[title="Add train to service"]').click()
    await expect(row.locator('button[title="Offer train"]')).toBeVisible()
  })

  test('offered train shows yellow row-active at origin', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const row = trainRow(page, 'train:tp1')
    await row.locator('button[title="Add train to service"]').click()
    await offerTrain(page, row)
    await expect(row).toHaveClass(/row-active/)
  })

  test('offered train shows withdraw button at origin', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const row = trainRow(page, 'train:tp1')
    await row.locator('button[title="Add train to service"]').click()
    await offerTrain(page, row)
    // Withdraw button (red minus) replaces the offer button
    await expect(row.locator('button[title="Cancel offer"]')).toBeVisible()
    await expect(row.locator('button[title="Offer train"]')).not.toBeVisible()
  })
})

test.describe('Offer → accept flow', () => {
  test('receiving station sees pulsing offered row', async ({ browser }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    const rowB = trainRow(pageB, 'train:tp1')
    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })

    await ctxA.close()
    await ctxB.close()
  })

  test('accepting offered train turns row lime at receiving station', async ({ browser }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    const rowB = trainRow(pageB, 'train:tp1')
    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()

    // B accepted: should show lime row-accepted-inbound (train not yet physically here)
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    await ctxA.close()
    await ctxB.close()
  })

  test('green highlight stays at receiving station after departure confirmed at origin', async ({ browser }) => {
    // Regression: row-accepted-inbound was only applied for status='accepted', so when A confirmed
    // departure (status -> 'departed') the green background at B disappeared prematurely.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')

    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // A confirms departure — status becomes 'departed'
    await rowA.locator('button[title="Confirm departure"]').click()
    await expect(rowA).toHaveClass(/row-active/, { timeout: 5000 })

    // B must still show green (row-accepted-inbound) until arrival is confirmed
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 3000 })
    await expect(rowB).not.toHaveClass(/row-upcoming/)

    await ctxA.close()
    await ctxB.close()
  })

  test('origin station row stays yellow (row-active) after remote accept', async ({ browser }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    const rowB = trainRow(pageB, 'train:tp1')
    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // Origin still has the train — stays orange (row-active)
    await expect(rowA).toHaveClass(/row-active/)

    await ctxA.close()
    await ctxB.close()
  })

  test('accept button visible at receiving station, not at origin', async ({ browser }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    const rowB = trainRow(pageB, 'train:tp1')
    await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
    await expect(rowA.locator('button[title="Accept train"]')).not.toBeVisible()

    await ctxA.close()
    await ctxB.close()
  })
  test('arrival cannot be confirmed while train is only offered (not yet accepted)', async ({ browser }) => {
    // Regression: the arrival button was enabled for status='offered', allowing dispatcher at B
    // to confirm arrival before accepting the train. Must require accept first.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')

    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    // B sees offered row — arrival time button must be disabled (grey, not pulsing)
    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })
    const arrivalBtn = rowB.locator(`button[title="Confirm arrival"]`)
    // Button exists but must NOT be enabled/pulsing — it should be grey (cursor-default)
    await expect(arrivalBtn).toHaveClass(/cursor-default/, { timeout: 3000 })
    await expect(arrivalBtn).not.toHaveClass(/animate-pulse/)

    // After accepting, arrival button becomes active (departure from A is not required)
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })
    // Arrival button is now enabled — dispatcher at B can confirm arrival even if A never clicks departure
    await expect(arrivalBtn).not.toHaveClass(/cursor-default/, { timeout: 3000 })
    await expect(arrivalBtn).toHaveClass(/animate-pulse/)

    await ctxA.close()
    await ctxB.close()
  })

  test('arrival can be confirmed at B after B forwards to C, even when A already departed', async ({ browser }) => {
    // Regression: when B accepted from A, forwarded to C, and A confirmed departure, the
    // "Confirm arrival" button at B disappeared because status flipped to 'offered' (for C)
    // which was not included in canArrival. B must still be able to confirm arrival.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)
    await loginAsStation(pageC, 'statc', 'statc')

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')

    // A adds and offers to B
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    // B accepts
    await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // B forwards to C (pass-through offer before confirming arrival)
    await offerTrain(pageB, rowB)
    await expect(trainRow(pageC, 'train:tp1').locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })

    // A confirms departure — status becomes 'offered' (to C) at this point
    await rowA.locator('button[title="Confirm departure"]').click()

    // B must still show an active "Confirm arrival" button (train has left A)
    const arrivalBtnB = rowB.locator('button[title="Confirm arrival"]')
    await expect(arrivalBtnB).toHaveClass(/animate-pulse/, { timeout: 5000 })
    await expect(arrivalBtnB).not.toHaveClass(/cursor-default/)

    // B confirms arrival — should succeed and row moves to active (still offering to C)
    await arrivalBtnB.click()
    await expect(rowB).toHaveClass(/row-active/, { timeout: 5000 })

    await ctxA.close()
    await ctxB.close()
    await ctxC.close()
  })

  test('custom incoming color is applied to accepted-inbound row (not reverted to default)', async ({ browser }) => {
    // Regression: row-accepted-inbound used hardcoded Tailwind bg-lime-900/40 so custom colors
    // had no effect — the row reverted to default lime when the offer was accepted.
    // We verify by checking the --row-accepted-inbound-bg CSS variable is derived from the custom
    // color (tr.getComputedStyle is unreliable in Chromium for table row backgrounds).
    const CUSTOM_COLOR = '#1e3a5f' // dark blue — clearly not the default lime/green

    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    // Inject custom color into localStorage before login at station B
    await pageB.goto(BASE_URL)
    await pageB.evaluate((color) => {
      localStorage.setItem('dispatcher_color_incoming_dark', color)
    }, CUSTOM_COLOR)

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')

    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })

    // CSS variable must reflect custom color (rgb channels 30,58,95 from #1e3a5f)
    const offeredVar = await pageB.evaluate(() =>
      document.documentElement.style.getPropertyValue('--row-offered-in-bg'))
    expect(offeredVar).toMatch(/30,\s*58,\s*95/)

    // Accept — row becomes accepted-inbound
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // --row-accepted-inbound-bg must also use the custom color (same incoming hue)
    const acceptedVar = await pageB.evaluate(() =>
      document.documentElement.style.getPropertyValue('--row-accepted-inbound-bg'))
    expect(acceptedVar).toMatch(/30,\s*58,\s*95/)

    // row-accepted-inbound must NOT revert to default lime (lime green channels: ~132,225,100)
    expect(acceptedVar).not.toMatch(/132,\s*225,\s*100/)

    await ctxA.close()
    await ctxB.close()
  })

  test('custom instation color persists on row-active when train is offered forward', async ({ browser }) => {
    // Regression: row-active used hardcoded Tailwind bg-yellow-900/40, so when a train arrived
    // and was offered to the next station the custom instation color reverted to default yellow.
    const CUSTOM_COLOR = '#1e3a5f' // dark blue — clearly not the default yellow/orange

    const ctxA = await browser.newContext()
    const pageA = await ctxA.newPage()

    await pageA.goto(BASE_URL)
    await pageA.evaluate((color) => {
      localStorage.setItem('dispatcher_color_instation_dark', color)
    }, CUSTOM_COLOR)

    await loginAsStation(pageA, STATA.id, STATA.pw)
    const rowA = trainRow(pageA, 'train:tp1')

    // Add train → row-in-station (arrived state uses instation color)
    await rowA.locator('button[title="Add train to service"]').click()
    await expect(rowA).toHaveClass(/row-in-station/, { timeout: 5000 })

    const instationVar = await pageA.evaluate(() =>
      document.documentElement.style.getPropertyValue('--row-in-station-bg'))
    expect(instationVar).toMatch(/30,\s*58,\s*95/)

    // Offer train → row-active (still at station, being offered out)
    await offerTrain(pageA, rowA)
    await expect(rowA).toHaveClass(/row-active/, { timeout: 5000 })

    // --row-active-bg must use the same custom instation color
    const activeVar = await pageA.evaluate(() =>
      document.documentElement.style.getPropertyValue('--row-active-bg'))
    expect(activeVar).toMatch(/30,\s*58,\s*95/)

    // Must NOT revert to default yellow (yellow-900 channels: ~113,63,18)
    expect(activeVar).not.toMatch(/113,\s*63,\s*18/)

    await ctxA.close()
  })
})

test.describe('Withdraw offer', () => {
  test('withdrawing offer returns train to arrived state', async ({ page }) => {
    await loginAsStation(page, STATA.id, STATA.pw)
    const row = trainRow(page, 'train:tp1')

    await row.locator('button[title="Add train to service"]').click()
    await offerTrain(page, row)
    await expect(row).toHaveClass(/row-active/)

    // Withdraw (no confirmation dialog)
    await row.locator('button[title="Cancel offer"]').click()

    // Train returns to arrived state at origin
    await expect(row).toHaveClass(/row-in-station/)
    await expect(row.locator('button[title="Offer train"]')).toBeVisible()
  })

  test('withdraw removes offered row at receiving station', async ({ browser }) => {
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    const rowB = trainRow(pageB, 'train:tp1')
    await expect(rowB).toHaveClass(/row-offered-in/, { timeout: 5000 })

    // Withdraw from origin
    await rowA.locator('button[title="Cancel offer"]').click()
    await expect(rowA).toHaveClass(/row-in-station/)

    // B no longer sees the offer notification
    await expect(rowB).not.toHaveClass(/row-offered-in/, { timeout: 5000 })

    await ctxA.close()
    await ctxB.close()
  })
  test('pass-through: B accepts from A, offers to C, can retract to return to accepted state', async ({ browser }) => {
    // B accepts train from A, then re-offers to C as pass-through.
    // B should be able to retract the forward offer, returning to accepted-inbound state.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)
    await loginAsStation(pageC, 'statc', 'statc')

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')
    const rowC = trainRow(pageC, 'train:tp1')

    // A adds and offers to B
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    // B accepts
    await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // B offers to C as pass-through (before departure from A)
    await expect(rowB.locator('button[title="Offer train"]')).toBeVisible({ timeout: 5000 })
    await offerTrain(pageB, rowB)

    // C sees the offer
    await expect(rowC.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })

    // B retracts the forward offer to C — cancel acceptance button should be visible
    await expect(rowB.locator('button[title="Cancel offer"]')).toBeVisible({ timeout: 5000 })
    await rowB.locator('button[title="Cancel offer"]').click()
    // Confirm the retract in the modal dialog
    await pageB.getByRole('button', { name: 'Confirm' }).click()

    // B is back to accepted-inbound state (A→B accepted, no forward offer)
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })
    await expect(rowB.locator('button[title="Offer train"]')).toBeVisible({ timeout: 2000 })

    // C no longer sees the offer
    await expect(rowC.locator('button[title="Accept train"]')).not.toBeVisible({ timeout: 5000 })

    await ctxA.close()
    await ctxB.close()
    await ctxC.close()
  })
  test('pass-through: cancel button visible even when row is collapsed', async ({ browser }) => {
    // Regression: cancel-accept button was hidden when the row was collapsed.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')

    // A offers to B, B accepts
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)
    await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB.locator('button[title="Offer train"]')).toBeVisible({ timeout: 5000 })

    // B offers to C (pass-through)
    await offerTrain(pageB, rowB)

    // Now collapse the row at B
    await rowB.locator('button[title="Collapse row"]').click()
    // Row is collapsed — verify cancel button is still visible in the collapsed row
    await expect(rowB.locator('button[title="Cancel offer"]')).toBeVisible({ timeout: 3000 })

    // Retract from collapsed row
    await rowB.locator('button[title="Cancel offer"]').click()
    await pageB.getByRole('button', { name: 'Confirm' }).click()

    // B returns to accepted-inbound state, row auto-shows offer button again
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    await ctxA.close()
    await ctxB.close()
  })

  test('pass-through: row-accepted-inbound background stays at B while train is forwarded to C', async ({ browser }) => {
    // Regression: when B re-offered the train to C (pass-through), isOfferedToMe became false
    // (offeredTo changed to C) and isAcceptedInbound was also false (status='offered' not 'accepted'),
    // so the row got no color class at all — background disappeared at B.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)
    await loginAsStation(pageC, 'statc', 'statc')

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')

    // A adds and offers to B
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    // B accepts → row-accepted-inbound
    await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // B offers to C as pass-through — train is still at A
    await offerTrain(pageB, rowB)
    await expect(rowB.locator('button[title="Cancel offer"]')).toBeVisible({ timeout: 5000 })

    // B must still show row-accepted-inbound (train physically at A, B is the pass-through node)
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 3000 })
    await expect(rowB).not.toHaveClass(/row-upcoming/)

    await ctxA.close()
    await ctxB.close()
    await ctxC.close()
  })

  test('pass-through: row-accepted-inbound stays at B after C accepts the forwarded offer', async ({ browser }) => {
    // Regression: when C accepted the train (status changed 'offered'→'accepted'),
    // isPassThroughForwardOffer only checked status==='offered' so it flipped to false
    // and B's row lost its background color.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    await loginAsStation(pageA, STATA.id, STATA.pw)
    await loginAsStation(pageB, STATB.id, STATB.pw)
    await loginAsStation(pageC, 'statc', 'statc')

    const rowA = trainRow(pageA, 'train:tp1')
    const rowB = trainRow(pageB, 'train:tp1')
    const rowC = trainRow(pageC, 'train:tp1')

    // A adds and offers to B
    await rowA.locator('button[title="Add train to service"]').click()
    await offerTrain(pageA, rowA)

    // B accepts → row-accepted-inbound
    await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
    await rowB.locator('button[title="Accept train"]').click()
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // B offers to C as pass-through
    await offerTrain(pageB, rowB)
    await expect(rowC.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })

    // C accepts — status becomes 'accepted', acceptedBy=C
    await rowC.locator('button[title="Accept train"]').click()
    await expect(rowC).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

    // B must still show row-accepted-inbound (train still physically at A)
    await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 3000 })
    await expect(rowB).not.toHaveClass(/row-upcoming/)

    await ctxA.close()
    await ctxB.close()
    await ctxC.close()
  })

  test('pass-through: C withdraws acceptance, B→C block is freed and B regains custody', async ({ browser }) => {
    // Regression: when C accepted a forwarded offer and then cancelled (withdrew acceptance),
    // the B→C block remained occupied. It must be freed and the train returned to B's custody.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    try {
      await loginAsStation(pageA, STATA.id, STATA.pw)
      await loginAsStation(pageB, STATB.id, STATB.pw)
      await loginAsStation(pageC, 'statc', 'statc')

      const rowA = trainRow(pageA, 'train:tp1')
      const rowB = trainRow(pageB, 'train:tp1')
      const rowC = trainRow(pageC, 'train:tp1')

      // A adds and offers to B
      await rowA.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA)

      // B accepts
      await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
      await rowB.locator('button[title="Accept train"]').click()
      await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

      // B offers to C (pass-through)
      await offerTrain(pageB, rowB)
      await expect(rowC.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })

      // C accepts
      await rowC.locator('button[title="Accept train"]').click()
      await expect(rowC).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

      // B→C block at B should be occupied (red)
      const blockBtoC = pageB.locator('.route-block-occupied').first()
      await expect(blockBtoC).toBeVisible({ timeout: 3000 })

      // C withdraws acceptance (cancel accept button → confirm modal)
      await rowC.locator('button[title="Cancel acceptance"]').click()
      await pageC.getByRole('button', { name: 'Confirm' }).click()

      // B→C block at B must now be free (green) — A→B block stays occupied
      await expect(pageB.locator('.route-block-free').first()).toBeVisible({ timeout: 5000 })
      // Verify B→C block specifically is gone: no occupied block should show StatC in its text
      await expect(pageB.locator('.route-block-occupied').filter({ hasText: 'StatC' })).not.toBeVisible()

      // B must be back to row-accepted-inbound (regained custody of the train)
      await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 3000 })

      // C must no longer have the train in custody
      await expect(rowC).not.toHaveClass(/row-accepted-inbound/)
    } finally {
      await ctxA.close()
      await ctxB.close()
      await ctxC.close()
    }
  })

  test('pass-through: B recalls B→C offer after C accepted — A→B block stays, B regains custody', async ({ browser }) => {
    // Regression: when B (intermediary) recalled the forward B→C offer after C already accepted,
    // the A→B block was also cleared and the train was reset to A instead of staying at B.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    try {
      await loginAsStation(pageA, STATA.id, STATA.pw)
      await loginAsStation(pageB, STATB.id, STATB.pw)
      await loginAsStation(pageC, 'statc', 'statc')

      const rowA = trainRow(pageA, 'train:tp1')
      const rowB = trainRow(pageB, 'train:tp1')
      const rowC = trainRow(pageC, 'train:tp1')

      // A adds and offers to B
      await rowA.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA)

      // B accepts
      await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
      await rowB.locator('button[title="Accept train"]').click()
      await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

      // B offers to C (pass-through)
      await offerTrain(pageB, rowB)
      await expect(rowC.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })

      // C accepts
      await rowC.locator('button[title="Accept train"]').click()
      await expect(rowC).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

      // B→C block at B is now occupied
      await expect(pageB.locator('.route-block-occupied').filter({ hasText: 'StatC' })).toBeVisible({ timeout: 3000 })

      // B recalls the forward offer to C (Cancel offer button in B's row)
      await rowB.locator('button[title="Cancel offer"]').click()
      await pageB.getByRole('button', { name: 'Confirm' }).click()

      // B→C block at B must be freed (no longer occupied with StatC)
      await expect(pageB.locator('.route-block-occupied').filter({ hasText: 'StatC' })).not.toBeVisible({ timeout: 5000 })

      // A→B block at B must still be occupied (train did not go back to A)
      await expect(pageB.locator('.route-block-occupied').filter({ hasText: 'StatA' })).toBeVisible({ timeout: 3000 })

      // B must be back to row-accepted-inbound (regained custody, train still A→B)
      await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 3000 })

      // C must no longer have the train in custody
      await expect(rowC).not.toHaveClass(/row-accepted-inbound/)

      // A→B block at A must remain occupied (train hasn't gone back to A)
      await expect(pageA.locator('.route-block-occupied')).toBeVisible({ timeout: 3000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
      await ctxC.close()
    }
  })
})

test.describe('Multi-slot block track matching', () => {
  test('track shown at receiving station matches the chosen block slot', async ({ browser }) => {
    // Regression: when offering via slot 2 (Track 2), the receiving station
    // always showed track 1 block occupied (slot 0) instead of slot 1 (track 2).
    // Both the route block boxes AND the train row track cell must match.
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await loginAsStation(pageA, STATA.id, STATA.pw)
      await loginAsStation(pageB, STATB.id, STATB.pw)

      const rowA = trainRow(pageA, 'train:tp1')
      const rowB = trainRow(pageB, 'train:tp1')

      // TP1 has platform '1' at statB (the scheduled default).
      // We offer via slot 2 (Track 2) — both statA and statB must show track 2 occupied.
      await rowA.locator('button[title="Add train to service"]').click()

      // Offer via track 2 (slot index 1)
      await offerTrain(pageA, rowA, 2)

      // ── statA side ────────────────────────────────────────────────────────
      // StatA's slot-2 block toward StatB must be offered (yellow)
      const aBlock2 = pageA.locator('.route-block-offered').filter({ hasText: 'StatB (2)' })
      await expect(aBlock2).toBeVisible({ timeout: 5000 })
      // StatA's slot-1 block toward StatB must remain free (green)
      const aBlock1 = pageA.locator('.route-block-free').filter({ hasText: 'StatB (1)' })
      await expect(aBlock1).toBeVisible({ timeout: 3000 })

      // ── statB side ────────────────────────────────────────────────────────
      // B sees the offered train row
      await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
      // Track cell in B's train row must show '2'
      const trackCell = rowB.locator('td').nth(4)
      await expect(trackCell).toHaveText('2', { timeout: 3000 })
      // StatB's slot-2 block toward StatA must be offered (yellow) — the key bug
      const bBlock2 = pageB.locator('.route-block-offered').filter({ hasText: 'StatA (2)' })
      await expect(bBlock2).toBeVisible({ timeout: 3000 })
      // StatB's slot-1 block toward StatA must remain free (green)
      const bBlock1 = pageB.locator('.route-block-free').filter({ hasText: 'StatA (1)' })
      await expect(bBlock1).toBeVisible({ timeout: 3000 })

      // B accepts — block turns occupied (red), track still '2'
      await rowB.locator('button[title="Accept train"]').click()
      await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })
      await expect(trackCell).toHaveText('2')
      // B's slot-2 block is now occupied
      await expect(pageB.locator('.route-block-occupied').filter({ hasText: 'StatA (2)' })).toBeVisible({ timeout: 3000 })
      // B's slot-1 block remains free
      await expect(pageB.locator('.route-block-free').filter({ hasText: 'StatA (1)' })).toBeVisible()
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('pass-through intermediary on slot 2: no spurious offer button after downstream accepts', async ({ browser }) => {
    // Regression: when B accepted from A via slot 2 (track 2) and forwarded to C, and C accepted,
    // B showed both "Retract offer" and "Offer train" buttons because outboundBlockFree only
    // checked slot 0 of B→C, not all slots. After C accepts, B must show only "Retract offer".
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const ctxC = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const pageC = await ctxC.newPage()

    try {
      await loginAsStation(pageA, STATA.id, STATA.pw)
      await loginAsStation(pageB, STATB.id, STATB.pw)
      await loginAsStation(pageC, STATC.id, STATC.pw)

      const rowA = trainRow(pageA, 'train:tp1')
      const rowB = trainRow(pageB, 'train:tp1')
      const rowC = trainRow(pageC, 'train:tp1')

      // A adds TP1 and offers to B via track 2 (slot 1)
      await rowA.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA, 2)

      // B accepts
      await expect(rowB.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
      await rowB.locator('button[title="Accept train"]').click()
      await expect(rowB).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

      // B forwards to C (normal single-slot segment B→C)
      await offerTrain(pageB, rowB)

      // C accepts
      await expect(rowC.locator('button[title="Accept train"]')).toBeVisible({ timeout: 5000 })
      await rowC.locator('button[title="Accept train"]').click()
      await expect(rowC).toHaveClass(/row-accepted-inbound/, { timeout: 5000 })

      // At B: "Cancel offer" (pass-through cancel forward offer) must be visible — NOT "Offer train"
      await expect(rowB.locator('button[title="Cancel offer"]')).toBeVisible({ timeout: 3000 })
      await expect(rowB.locator('button[title="Offer train"]')).not.toBeVisible()
    } finally {
      await ctxA.close()
      await ctxB.close()
      await ctxC.close()
    }
  })
})

test.describe('Block box scroll-to-train', () => {
  test('clicking offered train ID in yellow block box scrolls to and expands the train row', async ({ browser }) => {
    // A adds TP1 and offers to B. At A, the right-side block box becomes yellow with "TP1 (offered)".
    // The trainId text "TP1" must be a clickable span with title tooltip.
    // Clicking it should expand the collapsed TP1 row (proving scroll/expand worked).
    const ctxA = await browser.newContext()
    const pageA = await ctxA.newPage()

    try {
      await loginAsStation(pageA, STATA.id, STATA.pw)

      const rowA = trainRow(pageA, 'train:tp1')

      // A adds and offers TP1 to B
      await rowA.locator('button[title="Add train to service"]').click()
      await offerTrain(pageA, rowA)

      // Wait for block to turn yellow (offered) — the trainId span is clickable in offered state
      const blockBox = pageA.locator('.route-block-offered').first()
      await expect(blockBox).toBeVisible({ timeout: 5000 })

      // The trainId span must be clickable (has the scroll-to-train title tooltip)
      const scrollSpan = blockBox.locator('span[title]').filter({ hasText: 'TP1' })
      await expect(scrollSpan).toBeVisible()

      // Row is currently expanded — verify "Collapse row" button is present
      await expect(rowA.locator('button[title="Collapse row"]')).toBeVisible()

      // Collapse TP1 row at A using the collapse button
      await rowA.locator('button[title="Collapse row"]').click()
      await expect(rowA.locator('button[title="Collapse row"]')).not.toBeVisible()

      // Click the trainId span in the block box — should expand and scroll to the row
      await scrollSpan.click()

      // Row must be expanded again ("Collapse row" button visible)
      await expect(rowA.locator('button[title="Collapse row"]')).toBeVisible({ timeout: 3000 })
    } finally {
      await ctxA.close()
    }
  })
})

test.describe('Admin panel', () => {
  test('admin can see layout stations', async ({ page }) => {
    const { loginAsAdmin } = require('./helpers')
    await loginAsAdmin(page)
    // Station configuration section lists stations
    await expect(page.locator('text=Station configuration')).toBeVisible()
    await expect(page.locator('text=StatA')).toBeVisible()
    await expect(page.locator('text=StatB')).toBeVisible()
    await expect(page.locator('text=StatC')).toBeVisible()
  })

  test('TimeKeeper section visible in admin', async ({ page }) => {
    const { loginAsAdmin } = require('./helpers')
    await loginAsAdmin(page)
    await expect(page.locator('text=Time synchronization')).toBeVisible()
  })
})

test.describe('Live assignment updates', () => {
  const CIRC_ID = 'e2e-circ-tp1-0000-000000000001'
  const { getAdminToken } = require('./helpers')

  test.beforeEach(async ({ request }) => {
    const token = await getAdminToken(request)
    await request.put(BASE_URL + '/api/circulations/' + CIRC_ID, {
      headers: { Authorization: 'Bearer ' + token },
      data: { person: '' },
    })
  })

  test('assigning person in roster live-updates dispatcher view without refresh', async ({ page, request }) => {
    // Login as dispatcher at stata with "Show assignments" ON via localStorage
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('dispatcher_showAssignments', 'true'))
    await loginAsStation(page, STATA.id, STATA.pw)

    const row = trainRow(page, 'train:tp1')

    // Before assignment: should show "Unassigned"
    await expect(row.locator('text=Unassigned')).toBeVisible()

    // Assign person via API (simulates admin action in roster portal)
    const token = await getAdminToken(request)
    await request.put(BASE_URL + '/api/circulations/' + CIRC_ID, {
      headers: { Authorization: 'Bearer ' + token },
      data: { person: 'Jan Novak' },
    })

    // Dispatcher view must update live — no page reload allowed
    await expect(row.locator('text=Jan Novak')).toBeVisible({ timeout: 5000 })
    await expect(row.locator('text=Unassigned')).not.toBeVisible()
  })

  test('resetting all assignments live-clears dispatcher view', async ({ page, request }) => {
    // Pre-assign person via API
    const token = await getAdminToken(request)
    await request.put(BASE_URL + '/api/circulations/' + CIRC_ID, {
      headers: { Authorization: 'Bearer ' + token },
      data: { person: 'Maria Horak' },
    })

    // Login as dispatcher with assignments visible
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('dispatcher_showAssignments', 'true'))
    await loginAsStation(page, STATA.id, STATA.pw)

    const row = trainRow(page, 'train:tp1')

    // Should show assigned person on load
    await expect(row.locator('text=Maria Horak')).toBeVisible()

    // Reset all assignments via API
    await request.post(BASE_URL + '/api/circulations/reset-assignments', {
      headers: { Authorization: 'Bearer ' + token },
    })

    // Dispatcher view must clear live — no page reload
    await expect(row.locator('text=Unassigned')).toBeVisible({ timeout: 5000 })
    await expect(row.locator('text=Maria Horak')).not.toBeVisible()
  })
})
