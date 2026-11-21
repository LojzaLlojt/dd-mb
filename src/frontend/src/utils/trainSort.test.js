import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isTrainDoneForStation, hasDepartedAndArrivedNext, sortTrainsForDashboard } from './trainSort.js'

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

test('hasDepartedAndArrivedNext: true once arrival at the next station is confirmed, false while merely departed/in-transit', () => {
  assert.equal(hasDepartedAndArrivedNext({ lastStation: 'sta', status: 'arrived' }, 'sta'), true)
  assert.equal(hasDepartedAndArrivedNext({ lastStation: 'sta', status: 'done' }, 'sta'), true)
  assert.equal(hasDepartedAndArrivedNext({ lastStation: 'sta', status: 'departed' }, 'sta'), false)
  assert.equal(hasDepartedAndArrivedNext({ lastStation: 'stb', status: 'arrived' }, 'sta'), false)
  assert.equal(hasDepartedAndArrivedNext(undefined, 'sta'), false)
})

test('sortTrainsForDashboard: with the departed-trains delimiter enabled, a finished/permanently-removed train sorts above a merely departed-and-confirmed one, even with a later scheduled time', () => {
  // "finished" (train:remove with permanent:true): status/done='done', but lastStation was set
  // by an earlier real departure elsewhere — NOT this station — so it gets no delimiter border.
  const finishedLate = { id: 'late_finished', depTime: '23:50' }
  // "merely departed, next station confirmed arrival": lastStation === this station, status
  // advanced past 'departed' — this DOES get the delimiter border underneath it.
  const passedThroughEarly = { id: 'early_passed', depTime: '05:10' }
  const trainStates = {
    late_finished: { stationId: 'sta', status: 'done', done: true, lastStation: 'prevSta' },
    early_passed: { stationId: 'nextSta', status: 'arrived', done: false, lastStation: 'sta' },
  }

  const withDelimiter = sortTrainsForDashboard({
    trains: [passedThroughEarly, finishedLate],
    trainStates,
    stationId: 'sta',
    activeOnTop: true,
    departedDelimiter: true,
  })
  assert.deepEqual(withDelimiter.map(t => t.id), ['late_finished', 'early_passed'],
    'the finished/removed train must sort above the merely-departed one despite its later time')

  // Without the delimiter toggle, fall back to plain chronological order within the done group.
  const withoutDelimiter = sortTrainsForDashboard({
    trains: [passedThroughEarly, finishedLate],
    trainStates,
    stationId: 'sta',
    activeOnTop: true,
    departedDelimiter: false,
  })
  assert.deepEqual(withoutDelimiter.map(t => t.id), ['early_passed', 'late_finished'],
    'without the toggle, plain chronological sort applies within the done group')
})
