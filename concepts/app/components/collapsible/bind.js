import {applyExpandCollapseMotion} from './motion.js'

const TRIGGERS = '.rec-card-hd, .customer-section-heading, .nc1-item, [data-geo-toggle-branch]'

function panelFor(document, trigger) {
  if (trigger.matches('[data-geo-toggle-branch]')) {
    const code = trigger.dataset.geoNode
    const current = [...document.querySelectorAll('[data-geo-node]')]
      .find(node => node.dataset.geoNode === code)
    return current?.nextElementSibling
  }
  if (trigger.matches('.data-list-chart-hd'))
    return document.querySelector('.data-list-chart-body')
  return trigger.nextElementSibling || trigger.parentElement?.querySelector(':scope > .nc1-sub')
}

export function bindExpandCollapseMotion({
  document = globalThis.document,
  root = document?.documentElement,
  signal,
} = {}) {
  if (!document || !root) return () => {}
  const onClick = event => {
    const trigger = event.target.closest?.(TRIGGERS)
    if (!trigger) return
    const code = trigger.dataset.geoNode
    const chart = trigger.matches('[data-list-chart-toggle]')
    requestAnimationFrame(() => {
      // Geography and the list chart redraw on toggle, so the clicked button is replaced.
      const current = code
        ? [...document.querySelectorAll('[data-geo-node]')].find(node => node.dataset.geoNode === code)
        : chart
          ? document.querySelector('[data-list-chart-toggle]')
          : trigger
      if (!current?.isConnected) return
      applyExpandCollapseMotion(
        panelFor(document, current),
        current.getAttribute('aria-expanded') === 'true',
        {root},
      )
    })
  }
  document.addEventListener('click', onClick, {capture: true, signal})
  return () => document.removeEventListener('click', onClick, {capture: true})
}
