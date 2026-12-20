import {isKeyboard, measureTabIndicator, motionTier, tabIndicatorSpec} from '../core/view-transition.js'

const UNDERLINE_TABLIST = ':is(.rec-tabs, .notif-tabs, .drtabs, [data-pos-sections])'
const INDICATOR_CLASS = 'tab-slide-indicator pointer-events-none absolute bottom-0 left-0 h-0.5 bg-accent'

const lastPositions = new Map()

function tablistKey(list) {
  if (!list) return null
  if (list.dataset?.posSections !== undefined) return 'pos-sections'
  const label = list.getAttribute?.('aria-label') || list.getAttribute?.('data-i18n-aria-label')
  return label ? `label:${label}` : null
}

/** Slides a single shared indicator bar beneath `activeTab` inside an underline tablist. */
export function syncTabIndicator(list, activeTab, {immediate = false, from = null} = {}) {
  if (!list || !activeTab) return null
  let indicator = list.querySelector(':scope > .tab-slide-indicator')
  const firstMount = !indicator
  if (!indicator) {
    indicator = list.ownerDocument.createElement('span')
    indicator.className = INDICATOR_CLASS
    indicator.setAttribute('aria-hidden', 'true')
    list.append(indicator)
  }
  const target = measureTabIndicator(list, activeTab)
  if (!target) return indicator
  const key = tablistKey(list)
  const spec = firstMount && !from ? null : tabIndicatorSpec(motionTier(), {immediate})

  if (firstMount && from && spec) {
    indicator.style.transition = 'none'
    indicator.style.width = `${from.width}px`
    indicator.style.transform = `translateX(${from.x}px)`
    // Commit starting coordinates before transitioning to the newly mounted active tab.
    void indicator.offsetWidth
  }

  indicator.style.transition = spec
    ? `transform ${spec.duration}ms ${spec.easing}, width ${spec.duration}ms ${spec.easing}`
    : 'none'
  indicator.style.width = `${target.width}px`
  indicator.style.transform = `translateX(${target.x}px)`
  if (key) lastPositions.set(key, target)
  return indicator
}

function updateTablist(list, {immediate = false} = {}) {
  if (!list || !list.isConnected) return
  const active = list.querySelector('[role="tab"][aria-selected="true"]')
  if (!active || !active.getBoundingClientRect().width) return
  const reduced = motionTier() === 'reduced'
  const existing = list.querySelector(':scope > .tab-slide-indicator')
  if (reduced) {
    delete list.dataset.tabIndicator
    existing?.remove()
    return
  }
  const key = tablistKey(list)
  const prev = !existing && key ? lastPositions.get(key) : null
  const snap = immediate || isKeyboard() || (!existing && !prev) || (!existing && prev && list.dataset.tabIndicator === 'sliding')
  list.dataset.tabIndicator = 'sliding'
  syncTabIndicator(list, active, {immediate: snap, from: snap ? null : prev})
}

/** Observes underline tablists and keeps one shared sliding indicator aligned
 *  with the active tab in Full and Expressive motion (#233, Option B). */
export function mountTabIndicators(root = document) {
  const syncAll = (immediate = true) => {
    root.querySelectorAll(UNDERLINE_TABLIST).forEach(list => updateTablist(list, {immediate}))
  }
  syncAll(true)

  const observer = new MutationObserver(records => {
    const dirty = new Set()
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target === document.documentElement) {
          syncAll(true)
          return
        }
        const list = record.target.closest?.(UNDERLINE_TABLIST)
        if (list) dirty.add(list)
      } else if (record.type === 'childList') {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          if (node.matches(UNDERLINE_TABLIST)) dirty.add(node)
          node.querySelectorAll(UNDERLINE_TABLIST).forEach(list => dirty.add(list))
        }
      }
    }
    for (const list of dirty) updateTablist(list, {immediate: false})
  })

  observer.observe(root.body || root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['aria-selected'],
  })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion', 'data-motion-level', 'dir'],
  })

  const onResize = () => syncAll(true)
  const onScroll = event => {
    if (event.target instanceof Element && event.target.matches(UNDERLINE_TABLIST)) {
      updateTablist(event.target, {immediate: true})
    }
  }
  window.addEventListener('resize', onResize)
  root.addEventListener('scroll', onScroll, {capture: true, passive: true})
  return () => {
    observer.disconnect()
    window.removeEventListener('resize', onResize)
    root.removeEventListener('scroll', onScroll, {capture: true})
  }
}
