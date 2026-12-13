/* The face on the Need Help button (.ai-btn in shell.html) and on the drawer mark. This file decides
   which mood to show and when; concepts/app/components/assistant/ai-face-pose.js draws the moods
   and moves between them. data-mood on the element always names the mood being shown.

   - hover = joyful, press = surprised, keyboard focus = listening
   - click = bright idea for a second, then listening
   - while the assistant works (setBusy(true)) = thinking
   - setMood(name) shows any mood of the pose file until setMood(null); a reaction above wins over it
   - the eyes follow the pointer only while it is within NEAR px of the button
   - when idle it blinks and now and then does a small move of its own
   Under reduced motion the face snaps to each mood: no tracking, blinking or idle moves. */

import {MOODS, createPose} from './ai-face-pose.js'

const NEAR = 100
const SLOW = 1150 // a mood asked for with setMood
const QUICK = 520 // a reaction to the pointer, the keyboard or the assistant
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = v => Math.max(-1, Math.min(1, v))

/** `rest` is the mood when nothing is happening: 'idle' on the button, 'listening' on the drawer mark.
 * @returns {{setBusy(on: boolean): void, setMood(name: string | null): void, dispose(): void}} */
export function createAiFace(button, {rest = 'idle'} = {}) {
  const reduced = {get matches() { return document.documentElement.dataset.motion === 'reduced' }}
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
  const pose = createPose(button.querySelector('.face'), {reduced, start: rest})
  const state = {hover: false, press: false, focus: false, busy: false, sequence: null, pinned: null}
  let sequenceTimers = []

  const update = (ms = QUICK) => {
    const mood = state.busy
      ? 'thinking'
      : state.sequence || (state.press ? 'surprise' : state.hover ? 'joyful' : state.focus ? 'listening' : state.pinned || rest)
    if (button.dataset.mood === mood) return
    button.dataset.mood = mood
    pose.set(mood, {ms})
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
    state.sequence = 'bright'
    update()
    sequenceTimers = [
      later(() => {
        state.sequence = 'listening'
        update()
      }, 1300),
      later(() => {
        state.sequence = null
        update()
      }, 2900),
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
      const lx = clamp((lastMove.clientX - (r.left + r.width / 2)) / 90)
      const ly = clamp((lastMove.clientY - (r.top + r.height / 2)) / 60)
      button.setAttribute('data-near', '')
      button.style.setProperty('--lx', lx.toFixed(2))
      button.style.setProperty('--ly', ly.toFixed(2))
      pose.gaze(lx, ly)
      pose.near(true)
    } else {
      button.removeAttribute('data-near')
      button.style.removeProperty('--lx')
      button.style.removeProperty('--ly')
      pose.gaze(0, 0)
      pose.near(false)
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
    if (!reduced.matches && button.offsetParent) pose.blink()
    later(blink, rnd(2400, 6000))
  }
  later(blink, rnd(900, 2700))

  const direction = () => (getComputedStyle(button).direction === 'rtl' ? -1 : 1)
  const glance = () => {
    pose.look(direction() * 1.2)
    later(() => pose.look(0), 1100)
  }
  const lookAround = () => {
    pose.act('lookaround', 1200)
    ;[[0, -1.2], [420, 1.2], [860, 0]].forEach(([ms, v]) => later(() => pose.look(v), ms))
  }
  const moves = [
    () => pose.act('wink', 750),
    () => pose.act('raise', 1000),
    lookAround,
    glance,
    () => pose.act('squint', 900),
    () => pose.blink(2),
  ]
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
    /** Pins a mood from MOODS (for example 'sorry' or 'pleased'); null goes back to the rest mood. */
    setMood(name) {
      state.pinned = name && MOODS[name] && !MOODS[name].of ? name : null
      update(SLOW)
    },
    dispose() {
      abort.abort()
      timers.forEach(clearTimeout)
      sequenceTimers.forEach(clearTimeout)
      pose.dispose()
    },
  }
}
