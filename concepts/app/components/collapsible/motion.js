// Shared expand/collapse motion contract (#234).
// Full and Expressive reveal an already-open panel with a short fade and
// 4px of travel. Reduced, keyboard toggles and all closes remain immediate.

export function expandCollapseMotion({entering = true, reduced = false, keyboard = false} = {}) {
  if (!entering || reduced || keyboard) return null
  return {
    duration: 150,
    easing: 'ease-out',
    from: {opacity: 0, transform: 'translateY(-4px)'},
    to: {opacity: 1, transform: 'none'},
  }
}

export function applyExpandCollapseMotion(panel, expanded, {
  root = document.documentElement,
} = {}) {
  if (!panel) return null
  panel.getAnimations().forEach(animation => animation.cancel())
  if (!expanded) return null
  const spec = expandCollapseMotion({
    entering: true,
    reduced: root.dataset.motion === 'reduced',
    keyboard: root.hasAttribute('data-keyboard'),
  })
  if (!spec || typeof panel.animate !== 'function') return null
  return panel.animate([spec.from, spec.to], {
    duration: spec.duration,
    easing: spec.easing,
  })
}
