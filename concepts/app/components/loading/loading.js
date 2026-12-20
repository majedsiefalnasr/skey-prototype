// Shared loading facility — extracted from concepts/app/legacy-app.js and
// updated for #168/#235:
//   - `queue`: debounced-by-rAF skeleton overlay for the current view.
//   - `clear`: cancels any queued frame and fades active overlays out (150ms in
//     Full/Expressive, 100ms in Reduced via `state-fade.js`), or removes them
//     immediately when `{immediate: true}`.
//   - `dispose`: aborts listeners, cancels queued frames, and clears overlays
//     immediately.
//   - `initTickers`: preserved no-op entry point so financial numbers and
//     statistics display final values immediately without a count-up.

import {fadeDuration, reducedMotion} from '../../core/state-fade.js'

/* Financial numbers and statistics render their final values immediately in
   every motion mode (#168, #235). Keep this entry point as a no-op so callers
   stay unchanged without running an intermediate 0 -> target count-up. */
function initNumberTickers() {}

/* ---- skeleton loading ----
   Navigation shows a brief loading state by default. Prototype controls > Debug
   > Simulate loading holds that state until turned off. Rather than choosing from
   generic templates, the overlay redraws the current view's visible structure. */
const SKELETON_DELAY_MS = 700

export function skeletonExitDuration(reduced) {
  return fadeDuration(reduced)
}

function clippedSkeletonBox(bounds, rect, widthScale) {
  const left = Math.max(bounds.left, rect.left)
  const top = Math.max(bounds.top, rect.top)
  const right = Math.min(bounds.right, rect.right)
  const bottom = Math.min(bounds.bottom, rect.bottom)
  return {
    left: left - bounds.left,
    top: top - bounds.top,
    width: Math.max(0, right - left) * widthScale,
    height: Math.max(0, bottom - top),
  }
}

function skeletonShape(overlay, bounds, {rect, kind, radius = 6, widthScale = 1, borderWidths}) {
  const box = clippedSkeletonBox(bounds, rect, widthScale)
  const minimumHeight = kind === 'divider' ? 1 : 4
  if (box.width < 4 || box.height < minimumHeight) return
  const shape = document.createElement('span')
  const animatedClass =
    ' bg-[linear-gradient(90deg,var(--line-2)_25%,color-mix(in_srgb,var(--line-2)_55%,var(--surface))_50%,var(--line-2)_75%)] bg-[length:250%_100%] [animation:skeleton-shimmer_1.4s_ease-in-out_infinite] [:where(html[data-motion=reduced])_&]:animate-none'
  const kindClass = kind === 'surface'
    ? ' bg-[color-mix(in_srgb,var(--line-2)_35%,transparent)] border-0 border-solid border-line'
    : kind === 'divider'
      ? ' min-h-px! rounded-none! bg-line'
      : animatedClass
  shape.className = 'skeleton-shape absolute min-w-[4px] min-h-[4px] rounded-md' + kindClass
  shape.dataset.skeletonKind = kind
  shape.dataset.testid = 'skeleton-shape'
  Object.assign(shape.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius: `${Math.min(radius, box.height / 2)}px`,
  })
  if (borderWidths) Object.assign(shape.style, borderWidths)
  overlay.appendChild(shape)
}

function skeletonTextLines(overlay, bounds, element, rect) {
  const style = getComputedStyle(element)
  const fontSize = Number.parseFloat(style.fontSize) || 14
  const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.35
  const count = Math.max(1, Math.min(3, Math.round(rect.height / lineHeight)))
  const blockHeight = Math.max(7, Math.min(14, fontSize * 0.72))
  // The bars sit where the real glyphs will land: start-aligned by default,
  // but the sign-in card (and anything else that centers its copy) would
  // otherwise jump sideways the moment the skeleton lifts. `start`/`end` are
  // logical, so resolve them against the writing direction.
  const align = style.textAlign
  const rtl = style.direction === 'rtl'
  const pinnedEnd = align === 'right' || (rtl ? align === 'start' : align === 'end')
  const centered = align === 'center'
  const span = rect.right - rect.left
  for (let index = 0; index < count; index += 1) {
    const lineTop = rect.top + Math.max(0, (lineHeight - blockHeight) / 2) + index * lineHeight
    const remainingHeight = rect.bottom - lineTop
    if (remainingHeight < 4) break
    const width = span * (index === count - 1 && count > 1 ? 0.68 : 0.9)
    const offset = centered ? (span - width) / 2 : pinnedEnd ? span - width : 0
    const lineRect = {
      left: rect.left + offset,
      right: rect.left + offset + width,
      top: lineTop,
      bottom: lineTop + Math.min(blockHeight, remainingHeight),
    }
    skeletonShape(overlay, bounds, {
      rect: lineRect,
      kind: 'text',
      radius: blockHeight / 2,
      widthScale: 1,
    })
  }
}

function skeletonElementIsVisible(element, bounds) {
  if (element.closest('.skeleton-overlay')) return false
  if (element.checkVisibility && !element.checkVisibility({checkVisibilityCSS: true})) return false
  const closedDetails = element.closest('details:not([open])')
  if (closedDetails && !element.closest('summary')) return false
  const style = getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  const rect = element.getBoundingClientRect()
  return (
    rect.width >= 4 &&
    rect.height >= 4 &&
    rect.right > bounds.left &&
    rect.left < bounds.right &&
    rect.bottom > bounds.top &&
    rect.top < bounds.bottom
  )
}

function skeletonSurfaceElements(container, bounds) {
  const seenBoxes = new Set()
  return [...container.querySelectorAll('*')]
    .filter(element => skeletonElementIsVisible(element, bounds))
    .filter(element => !element.matches('button, input, select, textarea, summary, th, td, tr'))
    .filter(element => {
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      const hasBorder = ['Top', 'Right', 'Bottom', 'Left'].some(
        edge => Number.parseFloat(style[`border${edge}Width`]) > 0
      )
      if (!hasBorder || rect.width * rect.height < 1800) return false
      const boxKey = [rect.left, rect.top, rect.width, rect.height]
        .map(value => Math.round(value))
        .join(':')
      if (seenBoxes.has(boxKey)) return false
      seenBoxes.add(boxKey)
      return true
    })
    .slice(0, 64)
}

function addSkeletonSurfaces(container, overlay, bounds) {
  skeletonSurfaceElements(container, bounds).forEach(element => {
    const style = getComputedStyle(element)
    skeletonShape(overlay, bounds, {
      rect: element.getBoundingClientRect(),
      kind: 'surface',
      radius: Number.parseFloat(style.borderRadius) || 0,
      borderWidths: {
        borderTopWidth: style.borderTopWidth,
        borderRightWidth: style.borderRightWidth,
        borderBottomWidth: style.borderBottomWidth,
        borderLeftWidth: style.borderLeftWidth,
      },
    })
  })
}

function addSkeletonTableDividers(container, overlay, bounds) {
  container.querySelectorAll('tr').forEach(row => {
    if (!skeletonElementIsVisible(row, bounds)) return
    const cells = [...row.children]
    const width = Math.max(
      0,
      ...cells.map(cell => Number.parseFloat(getComputedStyle(cell).borderBottomWidth))
    )
    if (!width) return
    const rect = row.getBoundingClientRect()
    skeletonShape(overlay, bounds, {
      rect: {
        left: rect.left,
        right: rect.right,
        top: rect.bottom - width,
        bottom: rect.bottom,
      },
      kind: 'divider',
      radius: 0,
    })
  })
}

function addSkeletonTableText(overlay, bounds, rect) {
  const inset = Math.min(10, rect.width * 0.08)
  const height = Math.min(12, Math.max(7, rect.height * 0.38))
  skeletonShape(overlay, bounds, {
    rect: {
      left: rect.left + inset,
      right: rect.right - inset,
      top: rect.top + (rect.height - height) / 2,
      bottom: rect.top + (rect.height + height) / 2,
    },
    kind: 'text',
    radius: height / 2,
    widthScale: 0.82,
  })
}

function addSkeletonContent(element, overlay, bounds) {
  const rect = element.getBoundingClientRect()
  const compositeControl = element.matches('.lp-tile')
  const control =
    element.matches('button, input, select, textarea, .badge, .stpill') && !compositeControl
  const media = element.matches('img, .email-avatar, .customer-photo-preview')
  const ownerControl = element.closest('button, .badge, .stpill')
  if (!control && !media && ownerControl && !ownerControl.matches('.lp-tile')) return
  if (compositeControl) return
  if (element.matches('label') && element.querySelector('input, select, textarea')) return
  if (element.matches('th, td')) {
    addSkeletonTableText(overlay, bounds, rect)
    return
  }
  if (!control && !media) {
    skeletonTextLines(overlay, bounds, element, rect)
    return
  }
  const kind = media ? 'media' : 'control'
  skeletonShape(overlay, bounds, {
    rect,
    kind,
    radius: Number.parseFloat(getComputedStyle(element).borderRadius) || (media ? 10 : 6),
  })
}

function addSkeletonContentShapes(container, overlay, bounds) {
  const candidates = container.querySelectorAll(
    'button, input, select, textarea, output, img, h1, h2, h3, h4, p, small, strong, label, legend, th, td, a, .badge, .stpill, .pos, .tm, .email-avatar, .customer-photo-preview, .lp-tile-lbl, .lp-tile-desc'
  )
  ;[...candidates]
    .filter(element => skeletonElementIsVisible(element, bounds))
    .forEach(element => addSkeletonContent(element, overlay, bounds))
}

function buildSkeletonFromPage(container, overlay) {
  const bounds = container.getBoundingClientRect()
  addSkeletonSurfaces(container, overlay, bounds)
  addSkeletonTableDividers(container, overlay, bounds)
  addSkeletonContentShapes(container, overlay, bounds)
}

/**
 * @param {{getContainer: () => Element|null, isSimulationEnabled: () => boolean}} deps
 */
export function createLoading({getContainer, isSimulationEnabled}) {
  const activeSkeletons = new Map()
  let frame = 0

  function finalizeSkeletonOverlay(container, activeSkeleton) {
    if (activeSkeleton.finalized) return
    activeSkeleton.finalized = true
    clearTimeout(activeSkeleton.timeout)
    clearTimeout(activeSkeleton.exitTimeout)
    activeSkeleton.exitAnimation?.cancel?.()
    activeSkeleton.overlay.remove()
    if (activeSkeleton.addedHostClass) container.classList.remove('skeleton-host', 'relative!')
    if (activeSkeleton.previousBusy == null) container.removeAttribute('aria-busy')
    else container.setAttribute('aria-busy', activeSkeleton.previousBusy)
    if (activeSkeletons.get(container) === activeSkeleton) {
      activeSkeletons.delete(container)
    }
  }

  function clearSkeletonOverlay(container, {immediate = false} = {}) {
    const activeSkeleton = activeSkeletons.get(container)
    if (!activeSkeleton) return
    clearTimeout(activeSkeleton.timeout)
    if (immediate || typeof activeSkeleton.overlay.animate !== 'function') {
      finalizeSkeletonOverlay(container, activeSkeleton)
      return
    }
    if (activeSkeleton.exiting) return
    activeSkeleton.exiting = true
    const duration = skeletonExitDuration(reducedMotion())
    const animation = activeSkeleton.overlay.animate(
      [{opacity: 1}, {opacity: 0}],
      {duration, easing: 'ease-out', fill: 'forwards'}
    )
    activeSkeleton.exitAnimation = animation
    const finish = () => finalizeSkeletonOverlay(container, activeSkeleton)
    if (animation?.finished?.then) animation.finished.then(finish, finish)
    activeSkeleton.exitTimeout = setTimeout(finish, duration + 50)
  }

  function clear(options) {
    cancelAnimationFrame(frame)
    frame = 0
    ;[...activeSkeletons.keys()].forEach(container => clearSkeletonOverlay(container, options))
  }

  function showSkeletonOverlay(container) {
    if (!container) return
    clear({immediate: true})
    const computedPosition = getComputedStyle(container).position
    const addedHostClass = computedPosition === 'static'
    if (addedHostClass) container.classList.add('skeleton-host', 'relative!')
    const previousBusy = container.getAttribute('aria-busy')
    container.setAttribute('aria-busy', 'true')
    const overlay = document.createElement('div')
    overlay.dataset.testid = 'skeleton-overlay'
    overlay.className = 'skeleton-overlay absolute inset-0 z-40 overflow-hidden bg-surface pointer-events-none [contain:paint]'
    overlay.setAttribute('aria-hidden', 'true')
    buildSkeletonFromPage(container, overlay)
    container.appendChild(overlay)
    const activeSkeleton = {
      overlay,
      addedHostClass,
      previousBusy,
      timeout: 0,
      exitTimeout: 0,
      exitAnimation: null,
      exiting: false,
      finalized: false,
    }
    activeSkeletons.set(container, activeSkeleton)
    if (!isSimulationEnabled()) {
      activeSkeleton.timeout = setTimeout(() => clearSkeletonOverlay(container), SKELETON_DELAY_MS)
    }
  }

  function showSkeletonForCurrentView() {
    showSkeletonOverlay(getContainer())
  }

  function queue() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      frame = 0
      showSkeletonForCurrentView()
    })
  }

  const controller = new AbortController()
  document.getElementById('simulate-loading')?.addEventListener(
    'change',
    event => {
      if (event.target.checked) queue()
      else clear()
    },
    {signal: controller.signal}
  )
  addEventListener(
    'resize',
    () => {
      if (activeSkeletons.size || isSimulationEnabled()) queue()
    },
    {signal: controller.signal}
  )

  function dispose() {
    controller.abort()
    cancelAnimationFrame(frame)
    frame = 0
    clear({immediate: true})
  }

  return {
    queue,
    clear,
    dispose,
    initTickers: initNumberTickers,
  }
}
