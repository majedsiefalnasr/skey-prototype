// One completion wave across the app. Event objects represent distinct confirmed
// operations, not renders; even an event skipped in Full is consumed.
function observeRemoval(target, cleanup) {
  const observer = new MutationObserver(() => {
    if (!target.isConnected || target.closest('[hidden]')) cleanup()
  })
  observer.observe(target.ownerDocument, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden']})
  return () => observer.disconnect()
}

export function createCompletionWave({motion, observeRemoval: observe = observeRemoval}) {
  const seen = new WeakSet()
  let active
  const enabled = () => motion.preference === 'expressive' && !motion.fallback
  return {
    stop() { active?.() },
    play(event, target, effect) {
      if (seen.has(event)) return
      seen.add(event)
      if (!enabled() || !target?.isConnected) return
      active?.()
      const {finished, cleanup} = effect()
      const stopWatching = motion.watchAdvancedMotion()
      const unsubscribe = motion.subscribe(() => { if (!enabled()) stop() })
      const disconnect = observe(target, () => stop())
      function stop() {
        if (active !== stop) return
        active = undefined
        stopWatching()
        unsubscribe()
        disconnect()
        cleanup()
      }
      active = stop
      finished.then(stop, stop)
    },
  }
}
