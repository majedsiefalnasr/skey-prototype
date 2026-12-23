// Spotlight tours, powered by driver.js (vendored at
// ../../third-party/driver.js/driver.js.mjs, v1.9.0, MIT) and restyled to the
// Atlassian spotlight anatomy (see driver-style.js: surface card,
// headline/body, step count, Back/Next-Done, X dismiss).
//
// Why the library: page-level overlay + popover (immune to nested
// scroll/overflow clipping), intelligent side/align auto-fit, target
// scroll-into-view, focus trap, and Esc/arrow-key handling — all behaviors
// the hand-built engine reimplemented by hand.
//
// Public API is unchanged from the hand-built engine, so triggers
// (Help → Take a tour, Prototype Controls, ?tour=) and tour.js need no
// changes: start/trigger/next/back/dismiss/isActive/isEnabled/setEnabled.
//
// Kill switch: `setEnabled(false)` disables ALL tour behavior (start,
// trigger, auto-start) and immediately dismisses a running tour. The
// Prototype Controls "Tour" toggle owns this flag; it is prototype
// configuration, never a product setting.
//
// Nothing ever auto-starts: a tour only runs after an explicit start().
// Steps whose target has no VISIBLE element are filtered up front —
// driver.js would otherwise render those as center-screen modals. A
// `deferred` step is looked up when entered instead, so only the first one
// is checked at start.

import {driver as createDriverJs} from '../../third-party/driver.js/driver.js.mjs'
import {DRIVER_BASE_CSS, ATLASSIAN_SPOTLIGHT_CSS} from './driver-style.js'
import {FOCUSABLE, tabbable} from '../dialog/dialog.js'

export const SPOTLIGHT_STYLE_ID = 'spotlight-style'
export const SPOTLIGHT_POPOVER_CLASS = 'skey-spotlight'

/**
 * Pure helper: mirror a requested popover side for RTL. driver.js sides
 * are physical, so `left-*` becomes `right-*` and vice versa;
 * top/bottom are direction-neutral. Exported for unit tests.
 * @param {string} placement
 * @returns {string}
 */
export function flipPlacementForRtl(placement) {
  if (typeof placement !== 'string') return 'bottom'
  if (placement.startsWith('left')) return placement.replace(/^left/, 'right')
  if (placement.startsWith('right')) return placement.replace(/^right/, 'left')
  return placement
}

function isVisible(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false
  if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false
  if (typeof el.closest === 'function') {
    const closedDetails = el.closest('details:not([open])')
    if (closedDetails) {
      const summary = closedDetails.querySelector?.(':scope > summary')
      if (!summary || (el !== summary && !summary.contains?.(el))) return false
    }
  }
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

/**
 * @param {object} params
 * @param {Document} params.document - injectable for tests; defaults to global document.
 * @param {(key: string) => string} params.t - locale lookup; defaults to identity.
 * @param {() => string} params.getDirection - returns 'rtl'|'ltr'; defaults to document.dir.
 * @param {(config: object) => object} params.createDriver - driver.js factory; inject a fake in tests.
 */
export function createSpotlight({document: doc = document, t = key => key, getDirection, createDriver} = {}) {
  const makeDriver = createDriver || createDriverJs
  const dir = () => {
    if (typeof getDirection === 'function') return getDirection()
    return doc.documentElement?.dir === 'rtl' ? 'rtl' : 'ltr'
  }

  let enabled = true
  let active = false
  let driverObj = null
  let invokerEl = null
  let motionObserver
  let pauseObserver
  let escapeHeld = false
  let resumePending = false
  let resumePaused = () => {}
  // The deferred step on screen and the element it highlights, so the tour
  // can follow the target when the app redraws it.
  let redrawObserver
  let actionObserver
  let shown
  let releaseFocus
  // Where the step on screen wants the focus when the tour ends on it.
  let closeFocus
  // Removes the click listener of the opening step now on screen, if any.
  let unbindOpener
  const releaseOpener = () => {
    unbindOpener?.()
    unbindOpener = undefined
  }
  const onKeyDown = event => {
    if (event.key === 'Escape') escapeHeld = true
  }
  const onKeyUp = event => {
    if (event.key !== 'Escape') return
    escapeHeld = false
    if (!resumePending) return
    resumePending = false
    setTimeout(resumePaused, 0)
  }
  const listenForEscape = () => {
    doc.addEventListener?.('keydown', onKeyDown, true)
    doc.addEventListener?.('keyup', onKeyUp, true)
  }
  const unlistenForEscape = () => {
    doc.removeEventListener?.('keydown', onKeyDown, true)
    doc.removeEventListener?.('keyup', onKeyUp, true)
    escapeHeld = false
    resumePending = false
  }
  const animateTour = () => doc.documentElement?.dataset?.motion !== 'reduced'

  ensureStyle()

  // driver.js skips onDestroyed when torn down mid-transition, so ask it
  // before trusting our own flag: a stale flag would hold the keyboard.
  const isActive = () => {
    if (active && driverObj?.isActive?.() === false) released()
    return active
  }
  const isEnabled = () => enabled

  function ensureStyle() {
    if (typeof doc.createElement !== 'function') return
    if (typeof doc.getElementById === 'function' && doc.getElementById(SPOTLIGHT_STYLE_ID)) return
    const host = doc.head || doc.body
    if (!host || typeof host.appendChild !== 'function') return
    const style = doc.createElement('style')
    style.id = SPOTLIGHT_STYLE_ID
    style.textContent = `${DRIVER_BASE_CSS}\n${ATLASSIAN_SPOTLIGHT_CSS}`
    host.appendChild(style)
  }

  // First visible element across a step's selectors. The record action
  // cluster shows Modify while reading and Save while writing, and
  // section-bound targets only exist on their own section — first
  // visible wins so tours stay complete across modes and sections.
  function findVisible(step) {
    if (!step || typeof doc.querySelectorAll !== 'function') return null
    const selectors = Array.isArray(step.targets) ? step.targets : [step.target]
    for (const selector of selectors) {
      if (!selector) continue
      const hit = [...doc.querySelectorAll(selector)].find(isVisible)
      if (hit) return hit
    }
    return null
  }

  function contentFor(step) {
    if (!step.fallback || findVisible(step)) return step
    return {...step, targets: undefined, ...step.fallback}
  }

  function resolveElement(step) {
    return step ? findVisible(contentFor(step)) : null
  }

  // A fallback takes the focus unless its step only explains the control.
  const focusesFallback = step => Boolean(step.fallback) && step.fallback.focus !== false
  // The step explains its fallback because its real target is not on screen.
  const fallbackShown = step => Boolean(step.fallback) && !findVisible(step)

  // Run a tour move after the app has drawn the next screen, unless the tour
  // was closed, or replaced, in the meantime.
  function moveAfterRender(move) {
    const running = driverObj
    setTimeout(() => {
      if (running && driverObj === running) move(running)
    }, 0)
  }

  const isTextEntry = el => el?.tagName === 'TEXTAREA'
    || (el?.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'radio')

  // The card's buttons, then what the highlighted target holds.
  const tabStops = () => [doc.querySelector('.driver-popover'), driverObj?.getActiveElement()]
    .flatMap(root => (root
      ? [root, ...root.querySelectorAll(FOCUSABLE)].filter(el => el.matches(FOCUSABLE) && tabbable(el, root))
      : []))
    .filter(canFocus)

  // A stop that refuses the focus would hold Tab on the one before it.
  function canFocus(el) {
    const style = doc.defaultView.getComputedStyle(el)
    return el.tabIndex >= 0 && !el.closest('[inert]') && isVisible(el)
      && style.visibility !== 'hidden' && style.pointerEvents !== 'none'
  }

  // driver.js listens on the window, so a key stopped on the document never
  // reaches it. Its own Tab cycle knows no search field, and it moves the tour
  // on the arrow keys even while they move the caret.
  function keepTabInTour(event) {
    if (event.key !== 'Tab') return
    const stops = tabStops()
    if (!stops.length) return
    event.preventDefault()
    event.stopPropagation()
    const at = stops.indexOf(doc.activeElement)
    const next = event.shiftKey ? stops[at - 1] ?? stops.at(-1) : stops[at + 1] ?? stops[0]
    next.focus()
  }
  function keepArrowsInField(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if (isTextEntry(event.target) || event.target.tagName === 'SELECT') event.stopPropagation()
  }

  // The person was typing in the redrawn field: give it back the focus that
  // driver.js moves to the card when it highlights again.
  function keepTyping(field) {
    releaseFocus?.()
    const keep = event => {
      if (!event.target?.closest?.('.driver-popover')) return
      releaseFocus?.()
      field.focus()
    }
    doc.addEventListener('focusin', keep)
    releaseFocus = () => {
      doc.removeEventListener('focusin', keep)
      releaseFocus = undefined
    }
  }

  function followRedraw() {
    if (!driverObj || !shown) return
    const replacement = resolveElement(shown.step)
    if (!replacement) return
    // The list gained or lost its rows: the step must say so and re-render.
    const stateChanged = fallbackShown(shown.step) !== shown.onFallback
    // Comparing with what was last highlighted (not driver's active element,
    // which lags during the transition) keeps this from looping.
    if (!stateChanged && replacement === shown.element) return
    if (!stateChanged && shown.element?.isConnected !== false && isVisible(shown.element)) return
    const index = driverObj.getActiveIndex()
    if (index === undefined) return
    // Someone typing keeps the focus, whichever target the redraw moves to.
    const typingIn = isTextEntry(doc.activeElement) ? doc.activeElement : undefined
    shown.element = replacement
    shown.onFallback = fallbackShown(shown.step)
    if (typingIn) keepTyping(typingIn)
    driverObj.moveTo(index)
    if (!typingIn && shown.onFallback && focusesFallback(shown.step)) replacement.focus?.()
  }

  function stopWatching() {
    releaseOpener()
    releaseFocus?.()
    motionObserver?.disconnect()
    motionObserver = undefined
    pauseObserver?.disconnect()
    pauseObserver = undefined
    unlistenForEscape()
    doc.removeEventListener?.('keydown', keepTabInTour)
    doc.removeEventListener?.('keyup', keepArrowsInField)
    redrawObserver?.disconnect()
    redrawObserver = undefined
    actionObserver?.disconnect()
    actionObserver = undefined
    shown = undefined
    closeFocus = undefined
  }

  function finish(returnFocus) {
    const stayOn = returnFocus ? closeFocus : undefined
    stopWatching()
    active = false
    driverObj = null
    const focused = doc.activeElement
    const inPopover = focused?.closest?.('.driver-popover')
    const dialog = inPopover ? null : focused?.closest?.('[role="dialog"], [role="alertdialog"]')
    const returnTo = returnFocus && !dialog ? invokerEl : null
    invokerEl = null
    if (dialog && focused && doc.contains?.(dialog) && doc.contains?.(focused)) {
      setTimeout(() => {
        if (doc.contains?.(dialog) && !dialog.contains(doc.activeElement)) focused.focus?.()
      }, 0)
    } else if (returnTo || stayOn) {
      setTimeout(() => {
        // The tour ended over a dialog: the invoker is behind it.
        const next = resolveElement(stayOn && {target: stayOn}) ?? returnTo
        if (next && doc.contains?.(next)) next.focus?.()
      }, 0)
    }
  }

  function watchScreen(steps, createInstance) {
    if (!steps.some(step => step.pauseWhileOpen) || !doc.defaultView?.MutationObserver) return
    let pausedAt
    const paused = () => pausedAt !== undefined
    resumePaused = () => {
      if (!active || !paused()) return
      const next = steps.findIndex((step, index) => index > pausedAt && resolveElement(step))
      pausedAt = undefined
      if (next < 0) return finish(true)
      driverObj = createInstance()
      driverObj.drive(next)
    }
    const resume = () => {
      if (escapeHeld) resumePending = true
      else resumePaused()
    }
    listenForEscape()
    pauseObserver = new doc.defaultView.MutationObserver(() => {
      if (!paused()) {
        const index = driverObj?.getActiveIndex()
        const selector = steps[index]?.pauseWhileOpen
        if (!selector || !resolveElement({target: selector})) return
        pausedAt = index
        const focused = doc.activeElement
        const pauseTarget = resolveElement({target: selector})
        const dialog = pauseTarget?.closest?.('[role="dialog"], [role="alertdialog"]')
        const focusTarget = dialog && !dialog.contains(focused) ? pauseTarget : focused
        const instance = driverObj
        driverObj = null
        instance.destroy()
        if (focusTarget) setTimeout(() => {
          if (doc.contains?.(focusTarget)) focusTarget.focus?.()
        }, 0)
      } else if (!resolveElement({target: steps[pausedAt].pauseWhileOpen})) {
        resume()
      }
    })
    pauseObserver.observe(doc.body, {subtree: true, childList: true, attributeFilter: ['class', 'hidden']})
  }

  function toDriverStep(step, isLast) {
    const placement = dir() === 'rtl' ? flipPlacementForRtl(step.placement || 'bottom') : step.placement || 'bottom'
    const [side, align = 'center'] = placement.split('-')
    const popover = {
      get title() { return t(contentFor(step).headline) },
      get description() { return t(contentFor(step).body) },
      side,
      align,
    }
    // driver.js writes Done when it cannot see a later target yet, so every
    // step before the last one says Next explicitly.
    if (!isLast) popover.doneBtnText = t('Next')
    // A step that leads to the next screen: Next does what the person's own
    // click on the target does, and that click advances the tour.
    if (step.opensNext) {
      popover.onNextClick = () => {
        // Nothing listed: the fallback only explains how to change the search.
        findVisible(step)?.click()
      }
      // Nothing to open: Next would do nothing, so it waits for a row.
      popover.onPopoverRender = popoverDom => {
        const off = fallbackShown(step)
        popoverDom.nextButton.disabled = off
        // driver.js greys a button only through this class.
        popoverDom.nextButton.classList.toggle('driver-popover-btn-disabled', off)
      }
    }
    if (step.backTarget) {
      popover.onPrevClick = () => {
        resolveElement({target: step.backTarget})?.click()
        moveAfterRender(running => running.movePrevious())
      }
    }
    // Advance after the app's own click handlers have shown the next screen.
    // `enterWhen` may get there first, when nothing animates the next screen in.
    const advance = () => {
      const from = driverObj?.getActiveIndex?.()
      moveAfterRender(running => {
        if (running.getActiveIndex?.() === from) running.moveNext()
      })
    }
    const listen = target => {
      releaseOpener()
      target?.addEventListener('click', advance, {once: true})
      unbindOpener = () => target?.removeEventListener?.('click', advance)
    }
    const boundTargets = new WeakSet()
    return {
      // Deferred and fallback targets are resolved when driver enters the step.
      element: step.deferred || step.fallback ? () => resolveElement(step) : resolveElement(step),
      ...(step.disableActiveInteraction ? {disableActiveInteraction: true} : {}),
      advanceOnClick: step.advanceOnClick === true,
      onHighlightStarted: element => {
        closeFocus = step.closeFocus
        shown = step.deferred || step.fallback ? {step, element, onFallback: fallbackShown(step)} : undefined
        if (step.opensNext && findVisible(step) === element) listen(element)
        if (step.advanceOnClick && element?.addEventListener && !boundTargets.has(element)) {
          boundTargets.add(element)
          element.addEventListener('click', () => setTimeout(() => {
            if (driverObj?.getActiveElement?.() === element) driverObj.moveNext()
          }, 0), {once: true})
        }
      },
      onHighlighted: focusesFallback(step) ? element => {
        if (!isTextEntry(doc.activeElement)) element?.focus?.()
      } : undefined,
      ...(step.opensNext && {onDeselected: releaseOpener}),
      popover,
    }
  }

  // Driver-initiated destroys (overlay click, Esc, Done) funnel here since
  // dismiss() wasn't called. Idempotent with dismiss(): flags are already
  // clear, and focusing the same element twice is a visual no-op.
  function released() {
    finish(true)
  }

  // A step with `enterWhen` is entered as soon as the user's own action makes
  // that selector visible, so the tour never keeps teaching a finished action.
  // Only the hidden -> visible change counts, so Back still works afterwards.
  function followUserAction(steps) {
    const Observer = doc.defaultView?.MutationObserver
    if (!Observer || !steps.some(step => step.enterWhen)) return
    const visible = step => Boolean(step.enterWhen && resolveElement({target: step.enterWhen}))
    let before = steps.map(visible)
    const driver = driverObj
    const activeIndex = () => driver.getActiveIndex?.() ?? -1
    actionObserver = new Observer(() => {
      const now = steps.map(visible)
      const index = now.findIndex((shown, i) => shown && !before[i])
      before = now
      if (index < 0 || activeIndex() >= index) return
      // Highlight where the target ends up, not where its panel is sliding from.
      const running = (doc.getAnimations?.() ?? [])
        .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
      Promise.allSettled(running.map(animation => animation.finished)).then(() => {
        if (driverObj === driver && activeIndex() < index) driver.moveTo(index)
      })
    })
    actionObserver.observe(doc.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden']})
  }

  function start(nextSteps, invoker, {showProgress = true} = {}) {
    if (!enabled || isActive() || !Array.isArray(nextSteps) || !nextSteps.length) return false
    const steps = nextSteps.filter(step => step.deferred || step.fallback || resolveElement(step))
    if (!steps.length || !resolveElement(steps[0])) return false
    const driverSteps = steps.map((step, index) => toDriverStep(step, index === steps.length - 1))
    shown = undefined
    invokerEl = invoker || doc.activeElement || null
    const animate = animateTour()
    const config = {
      animate,
      allowClose: true,
      overlayClickBehavior: 'close',
      allowKeyboardControl: true,
      skipMissingElement: true,
      stagePadding: 6,
      stageRadius: 8,
      popoverOffset: 10,
      overlayOpacity: 0.55,
      showProgress,
      showButtons: ['next', 'previous', 'close'],
      nextBtnText: t('Next'),
      prevBtnText: t('Back'),
      doneBtnText: t('Done button', 'Done'),
      closeBtnLabel: t('Dismiss'),
      progressText: `{{current}} ${t('of')} {{total}}`,
      popoverClass: SPOTLIGHT_POPOVER_CLASS,
      steps: driverSteps,
    }
    const createInstance = () => {
      const instance = makeDriver({
        ...config,
        onDestroyed: () => {
          if (instance === driverObj) finish(true)
        },
      })
      return instance
    }
    driverObj = createInstance()
    active = true
    driverObj.drive()
    doc.addEventListener?.('keydown', keepTabInTour)
    doc.addEventListener?.('keyup', keepArrowsInField)
    watchScreen(steps, createInstance)
    followUserAction(steps)
    if (driverObj && doc.defaultView?.MutationObserver) {
      motionObserver = new doc.defaultView.MutationObserver(() => {
        if (!driverObj) return
        const animate = animateTour()
        const config = driverObj.getConfig()
        if (config.animate === animate) return
        driverObj.setConfig({...config, animate})
        // Driver applies these classes only when the tour starts.
        doc.body.classList.toggle('driver-fade', animate)
        doc.body.classList.toggle('driver-simple', !animate)
        // If the running step was waiting for its highlight animation,
        // enter it immediately so its popover is not lost on the switch.
        const popover = doc.querySelector('.driver-popover')
        if (!animate && (!popover || popover.style.display === 'none')) {
          const step = driverObj.getActiveIndex()
          if (step !== undefined) driverObj.moveTo(step)
        }
      })
      motionObserver.observe(doc.documentElement, {attributeFilter: ['data-motion']})
      redrawObserver = new doc.defaultView.MutationObserver(followRedraw)
      redrawObserver.observe(doc.body, {childList: true, subtree: true})
    }
    return true
  }

  /**
   * Single triggered spotlight (Atlassian's Flag "Show me" pattern): one
   * step, no step count, Done dismisses. Same gates as start().
   */
  function trigger(step, invoker) {
    return start([step], invoker, {showProgress: false})
  }

  function next() {
    if (active && driverObj) driverObj.moveNext()
  }

  function back() {
    if (active && driverObj) driverObj.movePrevious()
  }

  function dismiss() {
    if (!active) return
    // Clear first: driver.js skips onDestroyed when destroyed mid-transition
    // (its __activeStep/__activeElement land only after the enter animation),
    // so the kill switch must never depend on the hook firing.
    const obj = driverObj
    finish(Boolean(obj))
    try {
      obj?.destroy()
    } catch {}
  }

  /**
   * Global kill switch (Prototype Controls → Tour). Turning OFF while a
   * tour runs immediately dismisses the active spotlight.
   */
  function setEnabled(on) {
    enabled = Boolean(on)
    if (!enabled) dismiss()
  }

  return {start, trigger, next, back, dismiss, isActive, isEnabled, setEnabled}
}
