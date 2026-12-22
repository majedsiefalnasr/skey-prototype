// Automatic keyboard-wedge barcode scanner detection and normalisation.
// Timing thresholds are provisional until validated against real scanner hardware.

/** Maximum gap (ms) between consecutive keys to count as one scanner burst. Provisional. */
export const SCAN_GAP_MS = 50
/** Minimum characters required before a fast burst is emitted as a barcode. */
export const SCAN_MIN_LENGTH = 8
/** Idle delay (ms) before a fast burst with no terminator is emitted. Provisional. */
export const SCAN_SETTLE_MS = 80
/** Window (ms) after a scan in which a doubled Enter terminator is suppressed. Provisional. */
export const SCAN_DUPLICATE_ENTER_MS = 250

const ARABIC_INDIC_DIGIT = /[\u0660-\u0669]/g
const EXTENDED_ARABIC_INDIC_DIGIT = /[\u06F0-\u06F9]/g
const BARCODE_CHAR = /^[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9]$/
const SCAN_TERMINATORS = new Set(['Enter', 'Tab', 'F12'])

/** Convert Arabic-Indic and Extended Arabic-Indic digits to ASCII Latin digits. */
export const normalizeBarcode = raw =>
  String(raw ?? '')
    .trim()
    .replace(ARABIC_INDIC_DIGIT, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_INDIC_DIGIT, ch => String(ch.charCodeAt(0) - 0x06f0))

export const isBarcodeChar = key => typeof key === 'string' && BARCODE_CHAR.test(key)

export const isScanTerminator = key => typeof key === 'string' && SCAN_TERMINATORS.has(key)

/**
 * Stateful burst detector for keyboard-wedge barcode scanners.
 * Returns {consume, inBurst, burstConfirmed, length, duplicateEnter} from handleKey(event).
 */
export function createBarcodeScanner({
  onScan,
  onCandidateKey,
  onCandidateAbort,
  gapMs = SCAN_GAP_MS,
  minLength = SCAN_MIN_LENGTH,
  settleMs = SCAN_SETTLE_MS,
  duplicateEnterMs = SCAN_DUPLICATE_ENTER_MS,
  now = () => globalThis.performance?.now?.() ?? Date.now(),
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = id => globalThis.clearTimeout(id),
} = {}) {
  let buffer = ''
  let lastCharAt = -Infinity
  let inBurst = false
  let settleTimer = null
  let candidateEvents = []
  let lastScanAt = -Infinity
  let candidateHeld = false

  const cancelSettle = () => {
    if (settleTimer !== null) {
      clearTimer(settleTimer)
      settleTimer = null
    }
  }

  const reset = () => {
    cancelSettle()
    buffer = ''
    lastCharAt = -Infinity
    inBurst = false
    candidateHeld = false
    candidateEvents = []
  }

  const abortCandidate = () => {
    if (candidateHeld) onCandidateAbort?.(candidateEvents)
    reset()
  }

  const emit = () => {
    const code = normalizeBarcode(buffer)
    reset()
    candidateHeld = false
    if (code.length < minLength) return null
    lastScanAt = now()
    onScan?.(code)
    return code
  }

  const scheduleSettle = () => {
    cancelSettle()
    if (!candidateHeld) return
    settleTimer = setTimer(() => {
      settleTimer = null
      if (buffer.length >= minLength && inBurst) emit()
      else abortCandidate()
    }, buffer.length >= minLength && inBurst ? settleMs : gapMs)
  }

  const idleResult = {consume: false, inBurst: false, burstConfirmed: false, length: 0, duplicateEnter: false}

  return {
    reset,
    handleKey(event) {
      if (!event || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) {
        abortCandidate()
        return idleResult
      }
      if (event.repeat) return idleResult

      const timestamp = now()
      const key = event.key

      if (isScanTerminator(key)) {
        if (inBurst && buffer.length >= minLength && timestamp - lastCharAt <= Math.max(gapMs, settleMs)) {
          emit()
          return {consume: true, inBurst: false, burstConfirmed: true, length: 0, duplicateEnter: false}
        }
        // A scan flushed by the settle timer, or a doubled Enter, must not reach the screen's Enter handling.
        if (key === 'Enter' && timestamp - lastScanAt <= duplicateEnterMs) {
          lastScanAt = -Infinity
          return {consume: true, inBurst: false, burstConfirmed: false, length: 0, duplicateEnter: true}
        }
        abortCandidate()
        return idleResult
      }

      if (!isBarcodeChar(key)) {
        abortCandidate()
        return idleResult
      }

      const gap = timestamp - lastCharAt
      if (buffer.length > 0 && gap <= gapMs) {
        buffer += key
        inBurst = true
        lastCharAt = timestamp
        scheduleSettle()
        candidateEvents.push(event)
        onCandidateKey?.(event)
        return {
          consume: true,
          inBurst: true,
          burstConfirmed: buffer.length >= minLength,
          length: buffer.length,
          duplicateEnter: false,
        }
      }

      // First char (or a slow human keystroke after a gap): flush any held candidate, then start a fresh one.
      abortCandidate()
      buffer = key
      inBurst = false
      candidateHeld = true
      lastCharAt = timestamp
      candidateEvents = [event]
      onCandidateKey?.(event)
      // A lone character is typing: release it once the gap passes, so it shows without waiting for the next key.
      settleTimer = setTimer(() => {
        settleTimer = null
        if (candidateHeld && !inBurst) abortCandidate()
      }, gapMs)
      return {consume: true, inBurst: false, burstConfirmed: false, length: 1, duplicateEnter: false}
    },
  }
}
