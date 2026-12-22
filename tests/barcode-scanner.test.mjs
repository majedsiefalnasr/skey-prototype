import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SCAN_DUPLICATE_ENTER_MS,
  SCAN_GAP_MS,
  SCAN_MIN_LENGTH,
  SCAN_SETTLE_MS,
  createBarcodeScanner,
  isBarcodeChar,
  isScanTerminator,
  normalizeBarcode,
} from '../concepts/app/core/barcode-scanner.js'

const makeClock = () => {
  let time = 1000
  let nextId = 1
  const timers = new Map()
  return {
    now: () => time,
    advance: ms => {
      time += ms
      for (const [id, timer] of [...timers]) {
        if (timer.at <= time) {
          timers.delete(id)
          timer.fn()
        }
      }
    },
    setTimer: (fn, delay) => {
      const id = nextId++
      timers.set(id, {at: time + delay, fn})
      return id
    },
    clearTimer: id => timers.delete(id),
    pendingTimers: () => timers.size,
  }
}

const keyEvent = (key, extra = {}) => ({
  key,
  code: extra.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key),
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  isComposing: false,
  repeat: false,
  ...extra,
})

const sendBurst = (scanner, clock, text, {gap = 25, terminator = 'Enter'} = {}) => {
  const results = []
  for (let i = 0; i < text.length; i++) {
    if (i > 0) clock.advance(gap)
    results.push(scanner.handleKey(keyEvent(text[i])))
  }
  if (terminator) {
    clock.advance(gap)
    results.push(scanner.handleKey(keyEvent(terminator)))
  }
  return results
}

test('barcode scanner: exports provisional named threshold constants', () => {
  assert.ok(SCAN_GAP_MS > 0 && SCAN_GAP_MS <= 80)
  assert.equal(SCAN_MIN_LENGTH, 8)
  assert.ok(SCAN_SETTLE_MS >= SCAN_GAP_MS)
  assert.ok(SCAN_DUPLICATE_ENTER_MS >= 100)
})

test('normalizeBarcode: converts Arabic-Indic and Extended Arabic-Indic digits to Latin', () => {
  assert.equal(normalizeBarcode('6221005001000'), '6221005001000')
  assert.equal(normalizeBarcode('٦٢٢١٠٠٥٠٠١٠٠٠'), '6221005001000')
  assert.equal(normalizeBarcode('۶۲۲۱۰۰۵۰۰۱۰۰۰'), '6221005001000')
  assert.equal(normalizeBarcode(' GC١٢٣٤٥٦٧٨ '), 'GC12345678')
  assert.equal(normalizeBarcode(''), '')
})

test('barcode helpers: classify single barcode chars and terminators', () => {
  assert.equal(isBarcodeChar('6'), true)
  assert.equal(isBarcodeChar('٦'), true)
  assert.equal(isBarcodeChar('G'), true)
  assert.equal(isBarcodeChar('c'), true)
  assert.equal(isBarcodeChar('Enter'), false)
  assert.equal(isBarcodeChar('-'), false)
  assert.equal(isScanTerminator('Enter'), true)
  assert.equal(isScanTerminator('Tab'), true)
  assert.equal(isScanTerminator('F12'), true)
  assert.equal(isScanTerminator('Escape'), false)
})

test('barcode scanner: every fast character is consumed without becoming a shortcut', () => {
  const clock = makeClock()
  const scanner = createBarcodeScanner({...clock})
  const first = scanner.handleKey(keyEvent('E'))
  assert.equal(first.consume, true)
  assert.equal(first.inBurst, false)
  for (const key of '2345678') {
    clock.advance(20)
    const result = scanner.handleKey(keyEvent(key))
    assert.equal(result.consume, true)
    assert.equal(result.burstConfirmed, key === '8')
  }
  clock.advance(20)
  assert.equal(scanner.handleKey(keyEvent('Enter')).burstConfirmed, true)
})

test('barcode scanner: emits normalized code on Enter, Tab, and F12 terminators', () => {
  for (const terminator of ['Enter', 'Tab', 'F12']) {
    const clock = makeClock()
    const scans = []
    const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})
    const results = sendBurst(scanner, clock, '6221005001000', {terminator})
    assert.deepEqual(scans, ['6221005001000'], `terminator ${terminator}`)
    assert.equal(results.at(-1).consume, true, `consume ${terminator}`)
    assert.equal(results.at(-1).inBurst, false)
  }
})

test('barcode scanner: normalizes Arabic-Indic digits from an Arabic keyboard layout', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})
  sendBurst(scanner, clock, '٦٢٢١٠٠٥٠٠١٠٠٠', {terminator: 'Enter'})
  assert.deepEqual(scans, ['6221005001000'])
})

test('barcode scanner: flushes a fast burst with no terminator after settleMs', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})
  sendBurst(scanner, clock, '6221005001000', {terminator: null})
  assert.deepEqual(scans, [])
  clock.advance(SCAN_SETTLE_MS - 1)
  assert.deepEqual(scans, [])
  clock.advance(1)
  assert.deepEqual(scans, ['6221005001000'])
})

test('barcode scanner: suppresses a doubled Enter right after a scan completes', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})
  sendBurst(scanner, clock, '6221005001000', {terminator: 'Enter'})
  clock.advance(40)
  const dup = scanner.handleKey(keyEvent('Enter'))
  assert.equal(dup.consume, true)
  assert.equal(dup.duplicateEnter, true)
  assert.deepEqual(scans, ['6221005001000'])

  clock.advance(SCAN_DUPLICATE_ENTER_MS + 10)
  const later = scanner.handleKey(keyEvent('Enter'))
  assert.equal(later.consume, false)
})

test('barcode scanner: consumes an Enter that arrives after the settle flush of the same scan', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})
  sendBurst(scanner, clock, '6221005001000', {terminator: null})
  clock.advance(SCAN_SETTLE_MS)
  assert.deepEqual(scans, ['6221005001000'])
  clock.advance(30)
  const late = scanner.handleKey(keyEvent('Enter'))
  assert.equal(late.consume, true)
  assert.equal(late.duplicateEnter, true)
  assert.deepEqual(scans, ['6221005001000'])
})

test('barcode scanner: releases a single held character after the gap so typing shows at once', () => {
  const clock = makeClock()
  const released = []
  const scanner = createBarcodeScanner({onCandidateAbort: () => released.push(true), ...clock})
  scanner.handleKey(keyEvent('7'))
  assert.deepEqual(released, [])
  clock.advance(SCAN_GAP_MS + 1)
  assert.deepEqual(released, [true])
  assert.equal(clock.pendingTimers(), 0)
})

test('barcode scanner: abort replays every held character in a short burst', () => {
  const clock = makeClock()
  const replayed = []
  const scanner = createBarcodeScanner({
    onCandidateKey: event => replayed.push(event.key),
    onCandidateAbort: events => assert.deepEqual(events.map(event => event.key), replayed),
    ...clock,
  })

  for (const key of 'Mo') {
    if (replayed.length) clock.advance(20)
    scanner.handleKey(keyEvent(key))
  }
  clock.advance(SCAN_GAP_MS)
  assert.deepEqual(replayed, ['M', 'o'])
})

test('barcode scanner: replays a short fast burst and ignores it as a barcode when terminated', () => {
  const clock = makeClock()
  const scans = []
  const replayed = []
  const scanner = createBarcodeScanner({
    onScan: code => scans.push(code),
    onCandidateAbort: events => replayed.push(...events.map(event => event.key)),
    ...clock,
  })
  const results = sendBurst(scanner, clock, '12345', {gap: 20, terminator: 'Enter'})
  assert.deepEqual(scans, [])
  assert.deepEqual(replayed, ['1', '2', '3', '4', '5'])
  assert.equal(results.at(-1).consume, false)
})
test('barcode scanner: ignores slow human typing', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})

  sendBurst(scanner, clock, '6221005001000', {gap: SCAN_GAP_MS + 25, terminator: 'Enter'})
  assert.deepEqual(scans, [])
})

test('barcode scanner: separates leftover slow text from a following fast scan', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})

  for (const ch of 'shirt') {
    scanner.handleKey(keyEvent(ch))
    clock.advance(140)
  }
  sendBurst(scanner, clock, '6221005001000', {gap: 20, terminator: 'Enter'})
  assert.deepEqual(scans, ['6221005001000'])
})

test('barcode scanner: flags fast GC burst immediately on second char and emits code', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})

  const first = scanner.handleKey(keyEvent('G'))
  assert.equal(first.inBurst, false)
  clock.advance(25)
  const second = scanner.handleKey(keyEvent('C'))
  assert.equal(second.inBurst, true)
  assert.equal(second.consume, true)

  for (const ch of '12345678') {
    clock.advance(25)
    assert.equal(scanner.handleKey(keyEvent(ch)).consume, true)
  }
  clock.advance(25)
  const end = scanner.handleKey(keyEvent('Enter'))
  assert.equal(end.burstConfirmed, true)
  assert.deepEqual(scans, ['GC12345678'])
})

test('barcode scanner: ignores modifier chords, composition, and repeats', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})

  assert.equal(scanner.handleKey(keyEvent('g', {ctrlKey: true})).consume, false)
  assert.equal(scanner.handleKey(keyEvent('6', {isComposing: true})).consume, false)
  assert.equal(scanner.handleKey(keyEvent('6', {repeat: true})).consume, false)
  assert.equal(clock.pendingTimers(), 0)
})

test('barcode scanner: reset cancels pending buffer and timer', () => {
  const clock = makeClock()
  const scans = []
  const scanner = createBarcodeScanner({onScan: code => scans.push(code), ...clock})
  sendBurst(scanner, clock, '6221005001000', {terminator: null})
  assert.equal(clock.pendingTimers(), 1)
  scanner.reset()
  assert.equal(clock.pendingTimers(), 0)
  clock.advance(SCAN_SETTLE_MS * 2)
  assert.deepEqual(scans, [])
})
