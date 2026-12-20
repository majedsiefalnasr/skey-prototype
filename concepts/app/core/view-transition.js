// Shared view-switching continuity contract (#233, Option B).
// Full: soft route fade (150ms), sliding tab indicator (180ms), mobile drawer slide+scrim (220ms open / 150ms close).
// Expressive: adds a 4px vertical rise on route arrival when data-motion-level="expressive".
// Reduced (and immediate keyboard actions): instant swaps with zero spatial motion.

export const VIEW_EASE = 'cubic-bezier(0.22, 0.8, 0.3, 1)'

export const VIEW_DURATIONS = {
  route: 150,
  tab: 180,
  drawerOpen: 220,
  drawerClose: 150,
  sidebarSwap: 100,
}

export function isKeyboard(root = globalThis.document?.documentElement) {
  return Boolean(root?.hasAttribute?.('data-keyboard'))
}

export function motionTier(root = globalThis.document?.documentElement) {
  if (root?.dataset?.motion === 'reduced') return 'reduced'
  if (root?.dataset?.motionLevel === 'expressive') return 'expressive'
  return 'full'
}

export function routeTransitionSpec(tier, {immediate = false} = {}) {
  if (immediate || tier === 'reduced') return null
  const keyframes = tier === 'expressive'
    ? [{opacity: 0, transform: 'translateY(4px)'}, {opacity: 1, transform: 'translateY(0)'}]
    : [{opacity: 0}, {opacity: 1}]
  return {keyframes, options: {duration: VIEW_DURATIONS.route, easing: VIEW_EASE}}
}

export function tabIndicatorSpec(tier, {immediate = false} = {}) {
  if (immediate || tier === 'reduced') return null
  return {duration: VIEW_DURATIONS.tab, easing: VIEW_EASE}
}

export function drawerTransitionSpec(tier, open, {rtl = false, immediate = false} = {}) {
  if (immediate || tier === 'reduced') return null
  const off = rtl ? '100%' : '-100%'
  if (open) {
    return {
      duration: VIEW_DURATIONS.drawerOpen,
      easing: VIEW_EASE,
      panel: [{transform: `translateX(${off})`}, {transform: 'translateX(0)'}],
      scrim: [{opacity: 0}, {opacity: 1}],
    }
  }
  return {
    duration: VIEW_DURATIONS.drawerClose,
    easing: VIEW_EASE,
    panel: [{transform: 'translateX(0)'}, {transform: `translateX(${off})`}],
    scrim: [{opacity: 1}, {opacity: 0}],
  }
}

/** Pure geometry calculation for the sliding tab indicator inside a `[role="tablist"]`.
 *  Always returns `{x, width}` in the tablist's `left: 0` scroll content coordinate space. */
export function measureTabIndicator(list, activeTab) {
  if (!list || !activeTab) return null
  if (activeTab.offsetParent === list) {
    return {
      x: Math.round(activeTab.offsetLeft * 100) / 100,
      width: Math.round(activeTab.offsetWidth * 100) / 100,
    }
  }
  const listRect = list.getBoundingClientRect()
  const tabRect = activeTab.getBoundingClientRect()
  return {
    x: Math.round((tabRect.left - listRect.left + (list.scrollLeft || 0)) * 100) / 100,
    width: Math.round(tabRect.width * 100) / 100,
  }
}

/** Coordinates one active route arrival animation; cancels any prior animation immediately,
 *  tracks Expressive frame sampling via `motion.watchAdvancedMotion()`, and cancels if the
 *  effective motion level downgrades mid-animation (ADR 0003). */
export function createRouteTransition({
  getTier = () => motionTier(),
  isImmediate = () => isKeyboard(),
  motion = null,
} = {}) {
  let active = null
  let activeTier = null
  let stopWatch = null

  const cleanupWatch = () => {
    if (!stopWatch) return
    const stop = stopWatch
    stopWatch = null
    stop()
  }

  const cancel = () => {
    cleanupWatch()
    activeTier = null
    if (!active) return
    const current = active
    active = null
    current.cancel()
  }

  const unsubscribe = motion?.subscribe?.(() => {
    if (!active) return
    const nextTier = getTier()
    if (nextTier === 'reduced' || (activeTier === 'expressive' && nextTier !== 'expressive')) {
      cancel()
    }
  }) ?? null

  const play = (node, {immediate} = {}) => {
    cancel()
    const tier = getTier()
    const spec = routeTransitionSpec(tier, {immediate: immediate ?? isImmediate()})
    if (!spec || !node?.animate) return null
    if (tier === 'expressive' && typeof motion?.watchAdvancedMotion === 'function') {
      stopWatch = motion.watchAdvancedMotion()
    }
    const anim = node.animate(spec.keyframes, spec.options)
    if (!anim) {
      cleanupWatch()
      return null
    }
    active = anim
    activeTier = tier
    const clear = () => {
      if (active !== anim) return
      active = null
      activeTier = null
      cleanupWatch()
    }
    anim.onfinish = clear
    anim.oncancel = clear
    return anim
  }

  const dispose = () => {
    cancel()
    unsubscribe?.()
  }

  return {play, cancel, dispose}
}
