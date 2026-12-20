// Shared simulated-work facility — extracted from the single-file
// legacy application script (concepts/app/legacy-app.js, the "one place
// where slow work is run, so every button behaves the same" block
// immediately after the toast block). The algorithm is unchanged; only the
// original's direct `document.getElementById('failsim')` reads moved to
// the createWork({shouldFail}) constructor parameter, per the plan's
// stated contract.
//
// The original's failNext() both READ the #failsim checkbox and, on a
// failure, RESET it back to unchecked (so the next click succeeds) —
// `shouldFail()` preserves both: it is called once per runWork() call and
// is expected to perform that same read-then-reset-on-failure behavior
// (see the caller in legacy-app.js's startLegacyApp for the exact
// #failsim wiring). Scheduling and cleanup retain that original behavior;
// delivery copy now translates the temporary button label at this boundary.
//
// createWork({shouldFail}) returns runWork(btn, label, ms, {signal}):
// - Locks `min-width` while busy to avoid layout shift and sets `aria-busy="true"`
//   with the approved `.spin` icon (kept turning in Reduced motion).
// - Ignores concurrent calls on the same busy button and supports optional
//   `AbortSignal` cancellation/interruption.
// - Resolves `true` on success, `false` on real failure (`shouldFail()`), and
//   `null` when cancelled/aborted or ignored as a duplicate click so callers do
//   not show a failure message or report false completion.

import {uiLocale} from './locale.js'

/**
 * @param {{shouldFail: () => boolean}} deps
 * @returns {(btn: Element|null, label: string, ms?: number, options?: {signal?: AbortSignal}) => Promise<boolean|null>}
 */
export function createWork({shouldFail}) {
  const busyButtons = new WeakSet()
  const runWork = (btn, label, ms = 900, {signal} = {}) => {
    if (signal?.aborted) return Promise.resolve(null)
    if (btn && busyButtons.has(btn)) return Promise.resolve(null)
    return new Promise(resolve => {
      label = uiLocale.t(label)
      const original = btn ? btn.innerHTML : null
      const canLockWidth = Boolean(btn?.getBoundingClientRect && btn?.style)
      const previousMinWidth = canLockWidth ? btn.style.minWidth : ''
      let settled = false
      let timer = 0

      if (btn) {
        busyButtons.add(btn)
        if (canLockWidth) {
          btn.style.minWidth = `${Math.ceil(btn.getBoundingClientRect().width)}px`
        }
        btn.setAttribute('aria-busy', 'true')
        btn.innerHTML = `<svg class="spin" data-testid="busy-spinner" width="15" height="15" aria-hidden="true"><use href="#i-loader"/></svg> ${label}`
      }

      const cleanup = () => {
        if (btn) {
          busyButtons.delete(btn)
          btn.removeAttribute('aria-busy')
          btn.innerHTML = original
          if (canLockWidth) btn.style.minWidth = previousMinWidth
        }
        signal?.removeEventListener('abort', onAbort)
      }

      const onAbort = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        cleanup()
        resolve(null)
      }

      signal?.addEventListener('abort', onAbort, {once: true})

      timer = setTimeout(() => {
        if (settled) return
        settled = true
        cleanup()
        const failed = shouldFail()
        resolve(!failed)
      }, ms)
    })
  }
  return runWork
}
