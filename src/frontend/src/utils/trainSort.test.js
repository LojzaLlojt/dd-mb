import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isTrainDoneForStation } from './trainSort.js'

test('isTrainDoneForStation: globally done train is done everywhere', () => {
  assert.equal(isTrainDoneForStation({ done: true }, 'sta'), true)
  assert.equal(isTrainDoneForStation({ status: 'done' }, 'stb'), true)
})

test('isTrainDoneForStation: no live state yet is not done (re-addable)', () => {
  assert.equal(isTrainDoneForStation(undefined, 'sta'), false)
})

test('isTrainDoneForStation: a train removed from the layout at a DIFFERENT (downstream) station must not be marked done at its origin — must still be re-addable there', () => {
  // Reproduces the reported bug: "Mn 82200" added at Klobouky (kloboukyubrna), sent onward and
  // removed again at Cejc (cejc). The train:remove failsafe reset leaves active=false but
  // stationId/lastStation pointing at the removing station (cejc) — this must NOT block
  // re-adding the train back at its origin station.
  const ts = {
    trainKey: 'Mn_82200', trainId: 'Mn 82200', stationId: 'cejc', status: 'arrived',
    lastStation: 'cejc', track: '2', offeredTo: null, offeredFrom: null, acceptedBy: null,
    active: false, done: false,
  }
  assert.equal(isTrainDoneForStation(ts, 'kloboukyubrna'), false, 'must not be done at the origin station — dispatcher must be able to re-add it')
  assert.equal(isTrainDoneForStation(ts, 'cejc'), true, 'must be done at the station where it was actually removed')
})

test('isTrainDoneForStation: a train offered/accepted to this station but still physically sitting at the previous station is not yet done here', () => {
  const ts = {
    trainKey: 'tp1', trainId: 'TP1', stationId: 'stb', status: 'offered',
    lastStation: 'sta', offeredTo: 'stc', active: true, done: false,
  }
  assert.equal(isTrainDoneForStation(ts, 'stc'), false, 'must still be considered pending/relevant at the station it was offered to')
})

test('isTrainDoneForStation: done once it has actually departed from this exact station', () => {
  const ts = {
    trainKey: 'tp1', trainId: 'TP1', stationId: 'stb', status: 'departed',
    lastStation: 'stb', active: true, done: false,
  }
  assert.equal(isTrainDoneForStation(ts, 'stb'), true)
})
