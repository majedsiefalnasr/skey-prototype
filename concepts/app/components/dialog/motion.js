// How a modal dialog arrives and leaves (DESIGN.md, Motion). The app has
// already opened or closed it and moved focus; this is only the picture, so
// nothing waits for it. The focus facility (dialog.js) calls both.
const MODAL = '.dlg, .kbdsheet, .box[role="dialog"]'
const LEAVING = 'data-closing'

const keyboard = root => root.hasAttribute('data-keyboard')
const reduced = root => root.dataset.motion === 'reduced'

export function createDialogMotion(document) {
  const root = document.documentElement
  const entrances = new WeakMap()
  const leaving = new Map() // scrim -> ends its exit now

  function play(scrim, box, entering, display) {
    const still = reduced(root)
    const timing = {duration: still ? 100 : entering ? 250 : 200, easing: entering ? 'ease-out' : 'ease-in'}
    const between = (from, to) => (entering ? [from, to] : [to, from])
    // The app has hidden a leaving dialog, so its picture holds `display`.
    const animations = [scrim.animate(between(0, 1).map(opacity => (entering ? {opacity} : {opacity, display})), timing)]
    if (!still) animations.push(box.animate(between('0.95', '1').map(scale => ({scale})), timing))
    return animations
  }

  return {
    /** Returns what `exit` needs once the dialog is gone from view, or null for anything but a modal. */
    enter(box, redraw) {
      const scrim = box.parentElement
      if (!scrim) return null
      leaving.get(scrim)?.()
      if (!box.matches(MODAL)) return null
      if (!redraw) {
        entrances.get(scrim)?.forEach(animation => animation.cancel())
        entrances.delete(scrim)
      }
      const host = scrim.parentNode
      // A removed dialog still fading where this one opens would show twice.
      for (const [other, end] of leaving) if (other.dataset.closing === 'removed' && other.previousSibling === host) end()
      const shown = {scrim, box, host, display: getComputedStyle(scrim).display}
      if (!redraw && !keyboard(root)) entrances.set(scrim, play(scrim, box, true))
      return shown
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
      if (removed) host.after(scrim)
      scrim.setAttribute(LEAVING, removed ? 'removed' : '')
      scrim.inert = true
      const animations = play(scrim, box, false, shown.display === 'none' ? 'flex' : shown.display)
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
