// Toast facility. The `#toasts` container is the group: a fixed anchor at
// the inline-start (bottom-left, 400px wide; ADS FlagGroup placement).
//
// Look: a toast is framed like a toned dialog (`.dlg[data-tone]` in
// shell.css). The status colour is the soft tone of the frame and the
// header, and the title sits on it in the tone's text colour. The body
// and the action sit on the plain surface below, so the status colour is
// never a solid fill behind the text.
//
// Motion follows Sonner (shadcn/ui): a new toast rises from the bottom
// edge and fades in. Older toasts stack behind it, each one 14px higher
// and 5% smaller, with only their frame showing, and at most 3 are shown.
// Hovering or focusing the group spreads the stack out and pauses every
// timer. A toast can be swiped down or towards the inline-start to
// dismiss it. In reduced motion a toast only fades in and out, over 100ms.
//
//   createToast(host, {motion}) returns toast({tone, title, body, action,
//   onAction, ms, avoid}). `motion` is required for Expressive icon cues so
//   every active cue is tracked by `motion.watchAdvancedMotion()`. `avoid` is
//   a control the toast must not cover, or a function that returns it when the
//   toast is placed; the group lifts above it while that toast is in front.
//
// Tones:
//   ok    success  auto-dismiss (8s), no close button
//   info  info     auto-dismiss (8s), close button
//   warn  warning  never auto-dismiss (ADS: "Never set warning flags to
//                  auto dismiss"), close button
//   bad   error    never auto-dismiss, close button, role="alert"
//
// Any tone takes an explicit `ms` to opt into a timer.

import {uiLocale} from '../../core/locale.js'
import {maxWidthQuery} from '../../core/breakpoints.js'
import {toastEffect} from './effects.js'

/** Auto-dismiss window Atlaskit's AutoDismissFlag uses. */
const AUTO_DISMISS_MS = 8000

/** Sonner's enter, exit and restack duration. */
const MOTION_MS = 400

/** The fade in and out in reduced motion (the `duration-100` below). */
const REDUCED_MOTION_MS = 100

const reducedMotion = () => document.documentElement.dataset.motion === 'reduced'

/** How far each older toast peeks above the one in front (Sonner). */
const STACK_PEEK = 14

/** Toasts shown at once (Sonner's `visibleToasts`). */
const VISIBLE = 3

/** A swipe dismisses past this distance or speed (Sonner). */
const SWIPE_DISTANCE = 45
const SWIPE_VELOCITY = 0.11

const TONES = {
  ok: {
    icon: 'i-check',
    frame: 'border-[var(--success-soft-bg)] bg-[var(--success-soft-bg)]',
    ink: 'text-[var(--success)]',
    dismissible: false,
    auto: true,
  },
  info: {
    icon: 'i-info',
    frame: 'border-[var(--info-soft-bg)] bg-[var(--info-soft-bg)]',
    ink: 'text-[var(--info)]',
    dismissible: true,
    auto: true,
  },
  warn: {
    icon: 'i-warn',
    frame: 'border-[var(--warn-bg)] bg-[var(--warn-bg)]',
    ink: 'text-[var(--warn-ink)]',
    dismissible: true,
    auto: false,
  },
  bad: {
    icon: 'i-error',
    frame: 'border-[var(--danger-soft-bg)] bg-[var(--danger-soft-bg)]',
    ink: 'text-[var(--danger)]',
    dismissible: true,
    auto: false,
  },
}

/** Header and body fade out while their toast is stacked behind another. */
const PART = 'transition-[opacity,visibility] duration-[400ms] [:where(html[data-motion=reduced])_&]:transition-none [[data-behind]>&]:invisible [[data-behind]>&]:opacity-0'

/**
 * @param {HTMLElement} host
 * @param {{motion?: {fallback: boolean, watchAdvancedMotion: () => () => void, subscribe: (listener: () => void) => () => void}}} [options]
 */
export function createToast(host, {motion} = {}) {
  /** toast → the control it must not cover (`avoid` option). */
  const avoids = new WeakMap()
  /** toast → its natural height, before the stack clamps it. */
  const heights = new WeakMap()
  /** toast → {left, start, id} of its auto-dismiss timer. */
  const timers = new WeakMap()
  /** Active Expressive icon cues → idempotent cleanup callback. */
  const activeCues = new Map()
  let stopWatching = () => {}
  let unsubscribe = () => {}
  let expanded = false
  /** How far the group is lifted off a control, in px. */
  let lifted = 0

  const live = () => [...host.children].filter(el => !el.hasAttribute('data-exit'))

  const measure = el => {
    const height = el.style.height
    el.style.height = ''
    heights.set(el, el.offsetHeight)
    el.style.height = height
  }

  // Slot 0 is the newest toast, its bottom edge on the anchor. Collapsed,
  // older toasts take the front toast's height and sit STACK_PEEK higher
  // and 5% smaller per slot. Expanded, each one stands above the next
  // with `--flag-gap` (16px) between them.
  const restack = () => {
    const stack = live().reverse()
    const gap = parseFloat(getComputedStyle(host).getPropertyValue('--flag-gap')) || 16
    host.style.translate = ''
    let anchor = host.getBoundingClientRect().bottom
    const front = stack[0]
    const frontHeight = front ? heights.get(front) ?? front.offsetHeight : 0
    // A toast never sits on the control it reports on (e.g. the Send that
    // retries a failed send on a phone): the group lifts above it.
    const target = front && avoids.get(front)
    const avoid = typeof target === 'function' ? target() : target
    let lift = 0
    if (avoid?.isConnected) {
      const a = avoid.getBoundingClientRect()
      const box = host.getBoundingClientRect()
      const covers = a.width > 0 && a.bottom > anchor - frontHeight && a.top < anchor && a.right > box.left && a.left < box.right
      lift = covers ? Math.max(0, Math.min(anchor - a.top + gap, anchor - frontHeight - gap)) : 0
      if (lift) {
        host.style.translate = `0 ${-lift}px`
        anchor -= lift
      }
    }
    // In reduced motion a leaving toast fades where it is: it takes back the
    // distance the group has just moved for the toasts that stay.
    if (reducedMotion() && lift !== lifted)
      for (const el of host.querySelectorAll(':scope > [data-exit]')) el.style.bottom = `${(parseFloat(el.style.bottom) || 0) + lifted - lift}px`
    lifted = lift
    let offset = 0
    stack.forEach((el, slot) => {
      const height = heights.get(el) ?? el.offsetHeight
      const shown = slot < VISIBLE
      el.toggleAttribute('data-behind', slot > 0 && !expanded)
      el.style.height = `${slot > 0 && !expanded ? frontHeight : height}px`
      el.style.transform = expanded ? `translateY(${-offset}px)` : `translateY(${-slot * STACK_PEEK}px) scale(${1 - slot * 0.05})`
      el.style.opacity = shown ? '' : '0'
      el.style.visibility = shown ? '' : 'hidden'
      offset += height + gap
    })
    // On a phone the toast spans the screen: publish its footprint so page
    // scrollers can add room to scroll content out from under it.
    const peeks = (Math.min(stack.length, VISIBLE) - 1) * STACK_PEEK
    const reserve = front && matchMedia(maxWidthQuery('flag')).matches ? Math.max(0, window.innerHeight - (anchor - frontHeight - peeks)) : 0
    document.documentElement.style.setProperty('--flag-reserve', `${Math.round(reserve)}px`)
  }

  const run = el => {
    const timer = timers.get(el)
    if (!timer || timer.id) return
    timer.start = Date.now()
    timer.id = setTimeout(() => dismiss(el), timer.left)
  }

  const hold = el => {
    const timer = timers.get(el)
    if (!timer?.id) return
    clearTimeout(timer.id)
    timer.id = 0
    timer.left -= Date.now() - timer.start
  }

  // One shared frame sampler for all concurrent cues because a new
  // watchAdvancedMotion() replaces the previous one.
  const releaseCue = el => {
    activeCues.delete(el)
    if (activeCues.size) return
    stopWatching()
    unsubscribe()
    stopWatching = () => {}
    unsubscribe = () => {}
  }

  const acquireCue = () => {
    if (!activeCues.size) {
      stopWatching = motion.watchAdvancedMotion()
      unsubscribe = motion.subscribe(() => {
        if (motion.fallback || document.documentElement.dataset.motionLevel !== 'expressive')
          for (const finish of [...activeCues.values()]) finish(true)
      })
    }
  }

  // Dismissing keeps the toast mounted through its exit, and leaves it out
  // of restack() so the toasts behind it move into place around it.
  const dismiss = (el, swiped = false) => {
    if (el.hasAttribute('data-exit')) return
    const wasFront = live().at(-1) === el
    hold(el)
    activeCues.get(el)?.(true)
    el.style.pointerEvents = 'none'
    el.setAttribute('data-exit', '')
    if (wasFront && !swiped && !reducedMotion()) el.style.transform += ' translateY(100%)'
    el.style.opacity = '0'
    restack()
    setTimeout(() => el.remove(), reducedMotion() ? REDUCED_MOTION_MS : MOTION_MS)
  }

  const setExpanded = value => {
    if (expanded === value) return
    expanded = value
    host.toggleAttribute('data-expanded', value)
    live().forEach(value ? hold : run)
    restack()
  }

  host.addEventListener('pointerenter', () => setExpanded(true))
  host.addEventListener('pointerleave', () => setExpanded(host.contains(document.activeElement)))
  host.addEventListener('focusin', () => setExpanded(true))
  host.addEventListener('focusout', event => setExpanded(host.contains(event.relatedTarget) || host.matches(':hover')))
  window.addEventListener('resize', () => {
    live().forEach(measure)
    restack()
  })

  host.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    const front = live().reverse().find(el => el.querySelector('.x'))
    if (!front) return
    event.stopPropagation()
    front.querySelector('.x').click()
  })

  // Swipe down, or towards the inline-start edge, to dismiss.
  const swipeable = el => {
    let drag = null
    el.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button')) return
      el.setPointerCapture(event.pointerId)
      const start = getComputedStyle(host).direction === 'rtl' ? 1 : -1
      drag = {x: event.clientX, y: event.clientY, time: Date.now(), axis: '', amount: 0, start}
    })
    el.addEventListener('pointermove', event => {
      if (!drag) return
      const dx = event.clientX - drag.x
      const dy = event.clientY - drag.y
      if (!drag.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 4) {
        drag.axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'
        if (!reducedMotion()) el.style.transitionProperty = 'opacity, visibility, height'
      }
      if (drag.axis === 'y') drag.amount = Math.max(0, dy)
      if (drag.axis === 'x') drag.amount = Math.max(0, dx * drag.start)
      el.style.translate = drag.axis === 'y' ? `0 ${drag.amount}px` : `${drag.amount * drag.start}px 0`
    })
    const release = () => {
      if (!drag) return
      const {axis, amount, start, time} = drag
      drag = null
      el.style.transitionProperty = ''
      if (!axis) return
      if (amount >= SWIPE_DISTANCE || amount / Math.max(1, Date.now() - time) > SWIPE_VELOCITY) {
        if (!reducedMotion()) el.style.translate = axis === 'y' ? '0 100%' : `${start * 100}% 0`
        dismiss(el, true)
      } else el.style.translate = ''
    }
    el.addEventListener('pointerup', release)
    el.addEventListener('pointercancel', release)
  }

  const toast = ({tone = 'ok', title, body, action, onAction, ms, avoid}) => {
    title = uiLocale.t(title)
    if (body) body = uiLocale.t(body)
    if (action) action = uiLocale.t(action)
    if (!TONES[tone]) tone = 'ok'
    const kind = TONES[tone]
    const effect = motion ? toastEffect(tone, document.documentElement.dataset.motionLevel) : null
    const t = document.createElement('div')
    t.className = [
      `toast ${tone} pointer-events-auto absolute bottom-0 start-0 flex w-full touch-none flex-col rounded-xl border-4 shadow-shell`,
      'origin-top transition-[transform,opacity,height,visibility,translate] duration-[400ms] ease-[ease] [:where(html[data-motion=reduced])_&]:transition-[opacity,visibility] [:where(html[data-motion=reduced])_&]:duration-100',
      // Bridges the gap above each toast while the stack is spread out,
      // so the pointer moving between toasts does not collapse it.
      'before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-[calc(var(--flag-gap)+4px)] [[data-expanded]>&]:before:pointer-events-auto',
      kind.frame,
    ].join(' ')
    if (tone === 'bad') t.setAttribute('role', 'alert')
    const closeButton = kind.dismissible ? `<button class="ibtn x -my-1.5 shrink-0" aria-label="${uiLocale.t('Dismiss')}"><svg width="14" height="14" aria-hidden="true"><use href="#i-x"/></svg></button>` : ''
    const text = body ? `<p class="m-0 text-subtitle leading-5">${body}</p>` : ''
    const link = action ? `<button class="act ${body ? 'mt-1.5 ' : ''}inline-block border-0 bg-none p-0 text-subtitle font-medium underline ${kind.ink}">${action}</button>` : ''
    t.innerHTML = `<div class="hd flex items-start gap-2 py-2 ps-2 pe-1.5 ${kind.ink} ${PART}"><span class="ic mt-0.5 flex shrink-0${effect ? ` ${effect.name}` : ''}"><svg width="16" height="16" aria-hidden="true"><use href="#${kind.icon}"/></svg></span><h2 class="m-0 min-w-0 flex-1 text-subtitle font-semibold leading-5">${title}</h2>${closeButton}</div>${text || link ? `<div class="bd rounded-lg bg-surface px-3 py-3 text-ink ${PART}">${text}${link}</div>` : ''}`
    if (effect) {
      const icon = t.querySelector('.ic')
      icon.style.animationDuration = effect.duration
      let finished = false
      const finish = removeCue => {
        if (finished) return
        finished = true
        if (removeCue) icon.classList.remove(effect.name)
        releaseCue(t)
      }
      acquireCue()
      activeCues.set(t, finish)
      icon.addEventListener('animationend', () => finish(true), {once: true})
      icon.addEventListener('animationcancel', () => finish(true), {once: true})
    }

    if (kind.dismissible) t.querySelector('.x').onclick = () => dismiss(t)
    if (action)
      t.querySelector('.act').onclick = () => {
        dismiss(t)
        onAction && onAction()
      }
    if (avoid) avoids.set(t, avoid)
    swipeable(t)
    // Enter from below the anchor, then restack() moves it into place.
    t.style.transform = 'translateY(100%)'
    t.style.opacity = '0'
    host.append(t)
    measure(t)
    restack()
    // A toast often comes just before the screen renders the control it
    // must avoid, so the group is placed again once that render is done.
    if (avoid) requestAnimationFrame(restack)
    const wait = kind.auto ? (ms ?? AUTO_DISMISS_MS) : ms
    if (wait != null) {
      timers.set(t, {left: wait, start: 0, id: 0})
      if (!expanded) run(t)
    }
  }
  return toast
}
