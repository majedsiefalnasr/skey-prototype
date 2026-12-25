// How a modal dialog arrives and leaves (DESIGN.md, Motion). The app has
// already opened or closed it and moved focus; this is only the picture, so
// nothing waits for it. The focus facility (dialog.js) calls both.
const MODAL = '.dlg, .box[role="dialog"]'
const DRAWER = 'aside[role="dialog"]'
const SCRIM = '.drscrim, .customer-overlay, #collab-panel-scrim'
const LEAVING = 'data-closing'

const keyboard = root => root.hasAttribute('data-keyboard')
const reduced = root => root.dataset.motion === 'reduced'

/** The drawer's scrim is its parent in the assistant and customer drawers, and its previous sibling in the invoice and collaboration layouts. */
const scrimOf = box => {
  if (!box.matches(DRAWER)) return box.parentElement
  if (box.parentElement?.matches(SCRIM)) return box.parentElement
  return box.previousElementSibling?.matches(SCRIM) ? box.previousElementSibling : null
}

/** The side a drawer is pinned to: logical `end-0` follows the page, the customer drawers stay on the physical right. */
function fromLeft(box, root) {
  if (box.matches('.customer-unit-drawer')) return false
  const style = getComputedStyle(box)
  const left = style.left !== 'auto'
  const right = style.right !== 'auto'
  if (left !== right) return left
  return root.dir === 'rtl'
}

/**
 * The drawer transition (#210): the panel slides in from the inline end over
 * a fading scrim, at the dialog pace (DESIGN.md, Motion). Reduced keeps the
 * fade and drops the slide; a keyboard open or close has no picture at all.
 * Only `transform` and `opacity` move. `fromLeft` is the side it slides from.
 */
export function drawerMotion({entering = true, reduced: still = false, keyboard: immediate = false, fromLeft: left = false} = {}) {
  if (immediate) return null
  const duration = still ? 100 : entering ? 250 : 200
  const easing = entering ? 'ease-out' : 'ease-in'
  const scrim = entering
    ? {from: {opacity: 0}, to: {opacity: 1}}
    : {from: {opacity: 1}, to: {opacity: 0}}
  if (still) return {duration, easing, panel: null, scrim}
  const shift = `translateX(${left ? '-' : ''}100%)`
  const panel = entering
    ? {from: {transform: shift}, to: {transform: 'none'}}
    : {from: {transform: 'none'}, to: {transform: shift}}
  return {duration, easing, panel, scrim}
}

export function createDialogMotion(document) {
  const root = document.documentElement
  const entrances = new WeakMap()
  const leaving = new Map() // scrim -> ends its exit now
  const visualExits = new WeakMap()

  function play(scrim, box, entering, shown) {
    const still = reduced(root)
    if (box.matches(DRAWER)) {
      const spec = drawerMotion({entering, reduced: still, fromLeft: shown.left})
      const timing = {duration: spec.duration, easing: spec.easing}
      // The app has hidden a leaving drawer, so its picture holds `display`.
      const frames = (part, display) =>
        [part.from, part.to].map(frame => (entering ? frame : {...frame, display}))
      const animations = [scrim.animate(frames(spec.scrim, shown.display), timing)]
      if (spec.panel) animations.push(box.animate(frames(spec.panel, shown.panel), timing))
      return animations
    }
    const timing = {duration: still ? 100 : entering ? 250 : 200, easing: entering ? 'ease-out' : 'ease-in'}
    const between = (from, to) => (entering ? [from, to] : [to, from])
    // The app has hidden a leaving dialog, so its picture holds `display`.
    const display = shown.display === 'none' ? 'flex' : shown.display
    const animations = [scrim.animate(between(0, 1).map(opacity => (entering ? {opacity} : {opacity, display})), timing)]
    if (!still) animations.push(box.animate(between('0.95', '1').map(scale => ({scale})), timing))
    return animations
  }

  return {
    /** Returns what `exit` needs once the dialog is gone from view, or null for anything but a modal. */
    enter(box, redraw) {
      const scrim = scrimOf(box)
      if (!scrim) return null
      leaving.get(scrim)?.()
      const drawer = box.matches(DRAWER)
      if (!drawer && !box.matches(MODAL)) return null
      if (!redraw) {
        entrances.get(scrim)?.forEach(animation => animation.cancel())
        entrances.delete(scrim)
      }
      const host = scrim.parentNode
      // A removed dialog still fading where this one opens would show twice.
      for (const [other, end] of leaving) if (other.dataset.closing === 'removed' && (other.previousSibling === host || (host === document.body && other.parentNode === host))) end()
      const shown = {
        scrim,
        box,
        host,
        display: getComputedStyle(scrim).display,
        panel: drawer ? getComputedStyle(box).display : null,
        left: drawer ? fromLeft(box, root) : false,
      }
      if (!redraw && !keyboard(root)) entrances.set(scrim, play(scrim, box, true, shown))
      return shown
    },

    visualEnter(scrim, box, duration = 250) {
      // Ending a pending exit must not run its `after`: the caller has just reopened the dialog.
      visualExits.get(scrim)?.(false)
      if (keyboard(root)) return
      scrim.hidden = false
      box.hidden = false
      scrim.inert = false
      delete scrim.dataset.closing
      const timing = {duration: reduced(root) ? 100 : duration, easing: 'ease-out'}
      const entrance = [scrim.animate([{opacity: 0}, {opacity: 1}], timing)]
      if (!reduced(root)) entrance.push(box.animate([{scale: '0.95'}, {scale: '1'}], timing))
      return entrance
    },

    visualExit(scrim, box, {duration = 200, after = () => {}} = {}) {
      visualExits.get(scrim)?.(false)
      if (keyboard(root)) {
        after()
        return
      }
      scrim.hidden = false
      box.hidden = false
      scrim.inert = true
      scrim.dataset.closing = ''
      const timing = {duration: reduced(root) ? 100 : duration, easing: 'ease-in'}
      const exits = [scrim.animate([{opacity: 1}, {opacity: 0}], timing)]
      if (!reduced(root)) exits.push(box.animate([{scale: '1'}, {scale: '0.95'}], timing))
      let active = true
      // `complete` is false when a newer open or close replaces this exit.
      const end = (complete = true) => {
        if (!active) return
        active = false
        visualExits.delete(scrim)
        exits.forEach(animation => animation.cancel())
        scrim.inert = false
        delete scrim.dataset.closing
        if (complete) after()
      }
      visualExits.set(scrim, end)
      exits[0].finished.then(() => end(), () => end())
      return end
    },

    exit(shown) {
      if (!shown) return
      const {scrim, box, host} = shown
      entrances.get(scrim)?.forEach(animation => animation.cancel())
      entrances.delete(scrim)
      if (keyboard(root)) return
      const removed = !scrim.isConnected
      if (removed && !host.isConnected) return
      // Beside its host, not in it: the host is the app's to read and redraw.
      // Except `<body>`: outside it the leaving picture would lose the app's font and body classes.
      if (removed) host === document.body ? host.append(scrim) : host.after(scrim)
      scrim.setAttribute(LEAVING, removed ? 'removed' : '')
      scrim.inert = true
      const animations = play(scrim, box, false, shown)
      const end = () => {
        if (!leaving.delete(scrim)) return
        for (const animation of animations) animation.cancel()
        scrim.inert = false
        scrim.removeAttribute(LEAVING)
        if (removed) scrim.remove()
      }
      leaving.set(scrim, end)
      animations[0].finished.then(end, end)
    },
  }
}
