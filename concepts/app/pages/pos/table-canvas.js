// Pan, zoom, fit, centre and full screen for the floor plan, the way the
// hierarchy flow in Geography works. The plan is drawn inside
// [data-canvas-inner]; this module only moves and scales it.
//
// One view (scale and offset) is kept across redraws: a new draw of the same
// floor at the same width keeps where the person left the plan, a new floor or
// width fits it again. Handlers are delegated on the host, so a redraw needs
// no re-wiring. The first view never draws a table smaller than its full size,
// and a plan that does not fit is panned from its top left corner. Fit shows
// the whole floor.
const MIN_SCALE = 0.25
const MAX_SCALE = 2
const READABLE_SCALE = 1
const ZOOM_STEP = 1.2
const WHEEL_STEP = 1.1
const KEY_PAN = 40
const DRAG_THRESHOLD = 5
const EDGE = 8

export function createTableCanvas(host) {
  let scale = 1
  let tx = 0
  let ty = 0
  let touched = false
  // The person asked for Fit; it stays through redraws until the floor changes.
  let whole = false
  let signature = ''
  let drag = null
  let moved = false
  // Full screen outlives a redraw, so changing the floor does not leave it.
  let full = false

  const wrap = () => host.querySelector('[data-canvas-wrap]')
  const viewport = () => host.querySelector('[data-canvas-viewport]')
  const inner = () => host.querySelector('[data-canvas-inner]')

  function apply() {
    const node = inner()
    const area = viewport()
    if (!node || !area) return
    node.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`
    // The dots of the background move and grow with the plan.
    const dots = 16 * scale
    area.style.backgroundSize = `${dots}px ${dots}px`
    area.style.backgroundPosition = `${tx}px ${ty}px`
    const label = host.querySelector('[data-canvas-zoom]')
    if (label) label.textContent = `${Math.round(scale * 100)}%`
  }

  // The room the floating controls take at the top and at the bottom of the
  // frame, so the plan is never hidden under them.
  function insets(area) {
    const frame = area.parentElement
    const bounds = frame.getBoundingClientRect()
    let top = 0
    let bottom = 0
    frame.querySelectorAll('[data-canvas-overlay]').forEach(overlay => {
      const box = overlay.getBoundingClientRect()
      if (box.top - bounds.top < bounds.height / 2) top = Math.max(top, box.bottom - bounds.top + EDGE)
      else bottom = Math.max(bottom, bounds.bottom - box.top + EDGE)
    })
    return [top, bottom]
  }

  // `fromStart` keeps the first tables whole when the plan is wider than the frame.
  function center(fromStart = false) {
    const area = viewport()
    const node = inner()
    if (!area || !node) return
    const [top, bottom] = insets(area)
    const x = (area.clientWidth - node.offsetWidth * scale) / 2
    tx = fromStart ? Math.max(0, x) : x
    ty = top + Math.max(0, (area.clientHeight - top - bottom - node.offsetHeight * scale) / 2)
    apply()
  }

  function fit() {
    const area = viewport()
    const node = inner()
    if (!area || !node) return
    touched = false
    const [top, bottom] = insets(area)
    const fits = Math.min(area.clientWidth / node.offsetWidth, (area.clientHeight - top - bottom) / node.offsetHeight)
    scale = Math.min(MAX_SCALE, Math.max(whole ? MIN_SCALE : READABLE_SCALE, fits))
    center(true)
  }

  function showWholeFloor() {
    whole = true
    fit()
  }

  function zoomAt(factor, x, y) {
    const area = viewport()
    if (!area) return
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor))
    const ratio = next / scale
    const box = area.getBoundingClientRect()
    const px = (x ?? box.left + box.width / 2) - box.left
    const py = (y ?? box.top + box.height / 2) - box.top
    tx = px - (px - tx) * ratio
    ty = py - (py - ty) * ratio
    scale = next
    touched = true
    apply()
  }

  function setFullscreen(on) {
    const frame = wrap()
    if (!frame) return
    full = on
    frame.classList.toggle('is-fullscreen', on)
    frame.querySelectorAll('[data-canvas="fs"]').forEach(button => button.setAttribute('aria-pressed', String(on)))
    fit()
    sizeKey()
  }

  // The frame clips what leaves it, so a key that opens upwards inside it gets
  // only the room between its button and the frame's top edge.
  function sizeKey() {
    const frame = viewport()?.parentElement
    const button = frame?.querySelector('[data-keytoggle][aria-expanded="true"]')
    const panel = button && frame.querySelector(`#${button.getAttribute('aria-controls')}`)
    if (!panel) return
    const room = button.getBoundingClientRect().top - frame.getBoundingClientRect().top
    panel.style.setProperty('--key-room', `calc(${room}px - var(--ds-space-200))`)
  }

  function setKey(open) {
    host.querySelectorAll('[data-keytoggle]').forEach(button => {
      button.setAttribute('aria-expanded', String(open))
      const panel = host.querySelector(`#${button.getAttribute('aria-controls')}`)
      if (panel) panel.hidden = !open
    })
    sizeKey()
  }

  const onWheel = event => {
    const area = event.target.closest?.('[data-canvas-viewport]')
    if (!area) return
    event.preventDefault()
    zoomAt(event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, event.clientX, event.clientY)
  }
  const onDown = event => {
    const area = event.target.closest?.('[data-canvas-viewport]')
    if (!area || event.button) return
    drag = {x: event.clientX, y: event.clientY, tx, ty, area, id: event.pointerId}
    moved = false
  }
  const onMove = event => {
    if (!drag) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!moved) {
      moved = true
      touched = true
      drag.area.classList.add('is-dragging')
      drag.area.setPointerCapture?.(drag.id)
    }
    tx = drag.tx + dx
    ty = drag.ty + dy
    apply()
  }
  const onUp = () => {
    drag?.area.classList.remove('is-dragging')
    drag = null
  }
  // A drag must not press the table it ends on.
  const onClickCapture = event => {
    if (!moved) return
    moved = false
    event.stopPropagation()
    event.preventDefault()
  }
  const onClick = event => {
    const tool = event.target.closest?.('[data-canvas]')
    if (tool) {
      const action = tool.dataset.canvas
      if (action === 'in') zoomAt(ZOOM_STEP)
      else if (action === 'out') zoomAt(1 / ZOOM_STEP)
      else if (action === 'fit') showWholeFloor()
      else if (action === 'center') center()
      else if (action === 'fs') setFullscreen(!wrap().classList.contains('is-fullscreen'))
      return
    }
    const toggle = event.target.closest?.('[data-keytoggle]')
    if (toggle) {
      setKey(toggle.getAttribute('aria-expanded') !== 'true')
      return
    }
    if (!event.target.closest?.('[data-key-panel]')) setKey(false)
  }
  // A table that takes focus is brought into view by panning the plan, and the
  // browser's own scrolling of the hidden overflow is undone.
  const onFocusIn = event => {
    const area = viewport()
    if (!area || !area.contains(event.target)) return
    area.scrollLeft = 0
    area.scrollTop = 0
    // Only keyboard focus pans: a press must not move the table from under the
    // finger before the click.
    if (event.target === area || !event.target.matches(':focus-visible')) return
    const [top, bottom] = insets(area)
    const box = event.target.getBoundingClientRect()
    const frame = area.getBoundingClientRect()
    let dx = 0
    let dy = 0
    if (box.left < frame.left + EDGE) dx = frame.left + EDGE - box.left
    else if (box.right > frame.right - EDGE) dx = frame.right - EDGE - box.right
    if (box.top < frame.top + top) dy = frame.top + top - box.top
    else if (box.bottom > frame.bottom - bottom) dy = frame.bottom - bottom - box.bottom
    if (!dx && !dy) return
    tx += dx
    ty += dy
    touched = true
    apply()
  }
  const onKeydown = event => {
    if (event.key === 'Escape') {
      const frame = wrap()
      const keyOpen = host.querySelector('[data-keytoggle][aria-expanded="true"]')
      if (keyOpen) {
        event.stopPropagation()
        setKey(false)
        keyOpen.focus()
      } else if (frame?.classList.contains('is-fullscreen')) {
        event.stopPropagation()
        setFullscreen(false)
        frame.querySelector('[data-canvas="fs"]')?.focus()
      }
      return
    }
    if (!event.target.closest?.('[data-canvas-viewport]')) return
    const pans = {ArrowLeft: [KEY_PAN, 0], ArrowRight: [-KEY_PAN, 0], ArrowUp: [0, KEY_PAN], ArrowDown: [0, -KEY_PAN]}
    if (pans[event.key]) {
      event.preventDefault()
      tx += pans[event.key][0]
      ty += pans[event.key][1]
      touched = true
      apply()
    } else if (event.key === '+' || event.key === '=') zoomAt(WHEEL_STEP)
    else if (event.key === '-') zoomAt(1 / WHEEL_STEP)
    else if (event.key === '0') showWholeFloor()
  }

  host.addEventListener('wheel', onWheel, {passive: false})
  host.addEventListener('pointerdown', onDown)
  host.addEventListener('pointermove', onMove)
  host.addEventListener('pointerup', onUp)
  host.addEventListener('pointercancel', onUp)
  host.addEventListener('click', onClickCapture, true)
  host.addEventListener('click', onClick)
  // In the capture phase, so Escape closes the key or the full screen before the
  // screen's own Escape (cancel a move) sees it.
  host.addEventListener('keydown', onKeydown, true)
  host.addEventListener('focusin', onFocusIn)

  return {
    // Call after every draw of the tables screen.
    sync() {
      const node = inner()
      // The grid has no canvas: coming back to the plan is not full screen.
      if (!node) {
        full = false
        return
      }
      if (full) {
        wrap().classList.add('is-fullscreen')
        wrap().querySelectorAll('[data-canvas="fs"]').forEach(button => button.setAttribute('aria-pressed', 'true'))
      }
      const next = node.dataset.canvasSig || ''
      if (!touched || next !== signature) {
        if (next !== signature) whole = false
        signature = next
        fit()
      } else apply()
    },
    // Leaving the tables screen: the next visit starts at the first view, not full screen.
    leave() {
      full = false
      touched = false
      signature = ''
    },
    destroy() {
      host.removeEventListener('wheel', onWheel)
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      host.removeEventListener('click', onClickCapture, true)
      host.removeEventListener('click', onClick)
      host.removeEventListener('keydown', onKeydown, true)
      host.removeEventListener('focusin', onFocusIn)
    },
  }
}
