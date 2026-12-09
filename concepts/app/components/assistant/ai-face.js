/* The face on the Need Help button (.ai-btn in shell.html). It only sets data attributes;
   every pose and motion lives in the "Need Help button" section of concepts/app/styles/tailwind/shell.css.

   - hover = joyful, press = surprise, keyboard focus = listening
   - click = bright idea for a second, then listening
   - while the assistant works (setBusy(true)) = thinking
   - the eyes follow the pointer only while it is within NEAR px of the button
   - when idle it blinks and now and then does a small move of its own
   Under prefers-reduced-motion there is no tracking, blinking or idle moves. */

const NEAR = 100
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = v => Math.max(-1, Math.min(1, v))

/** `rest` is the mood when nothing is happening: 'idle' on the button, 'listening' on the drawer mark.
 * @returns {{setBusy(on: boolean): void, dispose(): void}} */
export function createAiFace(button, {rest = 'idle'} = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const abort = new AbortController()
  const {signal} = abort
  const timers = new Set()
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
    return id
  }
  const state = {hover: false, press: false, focus: false, busy: false, sequence: null}
  let sequenceTimers = []

  const update = () => {
    button.dataset.mood = state.busy
      ? 'thinking'
      : state.sequence || (state.press ? 'surprise' : state.hover ? 'joyful' : state.focus ? 'listening' : rest)
  }
  const on = (target, type, fn) => target.addEventListener(type, fn, {signal})

  on(button, 'pointerenter', e => {
    if (e.pointerType === 'mouse') {
      state.hover = true
      update()
    }
  })
  on(button, 'pointerleave', () => {
    state.hover = state.press = false
    update()
  })
  on(button, 'pointerdown', () => {
    state.press = true
    update()
  })
  on(window, 'pointerup', () => {
    if (state.press) {
      state.press = false
      update()
    }
  })
  on(button, 'keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      state.press = true
      update()
    }
  })
  on(button, 'keyup', () => {
    state.press = false
    update()
  })
  on(button, 'focus', () => {
    state.focus = button.matches(':focus-visible')
    update()
  })
  on(button, 'blur', () => {
    state.focus = false
    update()
  })
  on(button, 'click', () => {
    sequenceTimers.forEach(clearTimeout)
    state.sequence = 'idea'
    update()
    sequenceTimers = [
      later(() => {
        state.sequence = 'listening'
        update()
      }, 1000),
      later(() => {
        state.sequence = null
        update()
      }, 2600),
    ]
  })

  /* the gaze: only when the pointer is near the button itself, not across the page */
  let lastMove = null
  let queued = false
  const track = () => {
    queued = false
    if (!lastMove || !button.isConnected) return
    const r = button.getBoundingClientRect()
    const dx = Math.max(r.left - lastMove.clientX, 0, lastMove.clientX - r.right)
    const dy = Math.max(r.top - lastMove.clientY, 0, lastMove.clientY - r.bottom)
    if (Math.hypot(dx, dy) <= NEAR && !reduced.matches && r.width > 0) {
      button.setAttribute('data-near', '')
      button.style.setProperty('--lx', clamp((lastMove.clientX - (r.left + r.width / 2)) / 90).toFixed(2))
      button.style.setProperty('--ly', clamp((lastMove.clientY - (r.top + r.height / 2)) / 60).toFixed(2))
    } else {
      button.removeAttribute('data-near')
      button.style.removeProperty('--lx')
      button.style.removeProperty('--ly')
    }
  }
  on(window, 'pointermove', e => {
    if (e.pointerType !== 'mouse') return
    lastMove = e
    if (!queued) {
      queued = true
      requestAnimationFrame(track)
    }
  })
  on(document.documentElement, 'pointerleave', () => {
    lastMove = {clientX: -9999, clientY: -9999}
    track()
  })

  const blink = () => {
    if (!reduced.matches && button.offsetParent) {
      button.setAttribute('data-blink', '')
      later(() => button.removeAttribute('data-blink'), 130)
    }
    later(blink, rnd(2400, 6000))
  }
  later(blink, rnd(900, 2700))

  const direction = () => (getComputedStyle(button).direction === 'rtl' ? -1 : 1)
  const act = (name, ms) => {
    button.dataset.act = name
    later(() => {
      if (button.dataset.act === name) delete button.dataset.act
    }, ms)
  }
  const glance = () => {
    button.style.setProperty('--ax', direction() * 1.2)
    later(() => button.style.removeProperty('--ax'), 1100)
  }
  const lookAround = () => {
    button.dataset.act = 'lookaround'
    ;[[0, -1.2], [420, 1.2], [860, 0]].forEach(([ms, v]) => later(() => button.style.setProperty('--ax', v), ms))
    later(() => {
      button.style.removeProperty('--ax')
      delete button.dataset.act
    }, 1200)
  }
  const doubleBlink = () => {
    button.setAttribute('data-blink', '')
    later(() => button.removeAttribute('data-blink'), 110)
    later(() => button.setAttribute('data-blink', ''), 230)
    later(() => button.removeAttribute('data-blink'), 340)
  }
  const moves = [() => act('wink', 750), () => act('raise', 1000), lookAround, glance, () => act('squint', 900), doubleBlink]
  let last = -1
  const idle = () => {
    if (!reduced.matches && button.offsetParent && button.dataset.mood === rest && !button.hasAttribute('data-near')) {
      let i
      do i = Math.floor(rnd(0, moves.length))
      while (i === last)
      last = i
      moves[i]()
    }
    later(idle, rnd(4000, 8000))
  }
  later(idle, 2200)

  update()
  return {
    setBusy(on) {
      state.busy = on
      update()
    },
    dispose() {
      abort.abort()
      timers.forEach(clearTimeout)
      sequenceTimers.forEach(clearTimeout)
    },
  }
}
