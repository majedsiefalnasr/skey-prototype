// Shared list and Kanban item-change motion contract (#214, Option B: Low-travel settle).
// Tracks actual item identity across renders so initial renders, unchanged refreshes,
// cancelled actions, and view/page/filter/sort changes never replay motion.

export const ITEM_MOTION_EASING = 'cubic-bezier(0.23, 1, 0.32, 1)'
export const ITEM_RING_CLASS = 'item-motion-ring'
export const DROP_REFUSED_CLASS = 'is-drop-refused'
export const RING_DURATION_MS = 250
const DROP_FLASH_MS = 350

let defaultMotionController = null
const activeRings = new Set()
const ringTimers = new WeakMap()
const refusedTimers = new WeakMap()
let stopWatching = () => {}
let unsubscribeMotion = () => {}

/** Registers the app's shared motion controller so Expressive rings opt into watchAdvancedMotion(). */
export function setItemMotionController(controller) {
  clearAllRings()
  defaultMotionController = controller || null
}

function clearRing(element) {
  const timer = ringTimers.get(element)
  if (timer) {
    clearTimeout(timer)
    ringTimers.delete(element)
  }
  element?.classList?.remove(ITEM_RING_CLASS)
  activeRings.delete(element)
  if (!activeRings.size) releaseWatch()
}

function clearAllRings() {
  for (const element of [...activeRings]) clearRing(element)
}

function releaseWatch() {
  stopWatching()
  unsubscribeMotion()
  stopWatching = () => {}
  unsubscribeMotion = () => {}
}

function acquireWatch(controller, root) {
  if (!controller || activeRings.size > 1) return
  releaseWatch()
  stopWatching = controller.watchAdvancedMotion?.() || (() => {})
  unsubscribeMotion = controller.subscribe?.(() => {
    const level = root?.dataset?.motionLevel
    if (controller.fallback || level !== 'expressive') clearAllRings()
  }) || (() => {})
}

/**
 * Tracks item identity and group/position across renders.
 * Suppresses motion on first render and whenever `signature` changes
 * (view switch, page change, filter/search/sort change).
 */
export function createItemMotionTracker() {
  let seen = null
  let prevSignature = null

  return {
    reset() {
      seen = null
      prevSignature = null
    },
    update(items, {keyOf, groupOf = null, signature = ''} = {}) {
      const next = new Map()
      const entries = []
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index]
        const key = String(keyOf(item))
        const group = groupOf ? String(groupOf(item) ?? '') : ''
        next.set(key, {group, index})
        entries.push({key, group, index})
      }

      if (!seen || signature !== prevSignature) {
        seen = next
        prevSignature = signature
        return {added: [], moved: []}
      }

      const added = []
      const groupMoved = []
      const indexMoved = []
      let removedCount = 0

      for (const prevKey of seen.keys()) {
        if (!next.has(prevKey)) removedCount += 1
      }

      for (const {key, group, index} of entries) {
        const prev = seen.get(key)
        if (!prev) {
          added.push(key)
        } else if (groupOf && prev.group !== group) {
          groupMoved.push(key)
        } else if (!groupOf && prev.index !== index) {
          indexMoved.push(key)
        }
      }

      seen = next
      prevSignature = signature

      // For flat lists, only report reorders when the identity set itself is unchanged
      // so inserting or deleting one row does not cascade across every shifted sibling.
      const moved = groupOf
        ? groupMoved
        : added.length === 0 && removedCount === 0
          ? indexMoved
          : []

      return {added, moved}
    },
  }
}

export function readMotionFlags(root = globalThis.document?.documentElement) {
  if (!root) return {reduced: false, expressive: false, keyboard: false}
  const reduced = root.dataset?.motion === 'reduced'
  const expressive = !reduced && root.dataset?.motionLevel === 'expressive'
  const keyboard = Boolean(root.hasAttribute?.('data-keyboard'))
  return {reduced, expressive, keyboard}
}

export function itemMotionSpec(kind, {reduced = false, expressive = false, keyboard = false} = {}) {
  if (keyboard) return null

  if (reduced) {
    if (kind === 'add') return {duration: 100, easing: 'ease-out', frames: [{opacity: 0}, {opacity: 1}], ring: false}
    if (kind === 'move') return {duration: 100, easing: 'ease-out', frames: [{opacity: 0.5}, {opacity: 1}], ring: false}
    if (kind === 'remove') return {duration: 100, easing: 'ease-out', frames: [{opacity: 1}, {opacity: 0}], ring: false}
    return null
  }

  if (kind === 'add') {
    return {
      duration: 150,
      easing: ITEM_MOTION_EASING,
      frames: [
        {opacity: 0, transform: 'translateY(-4px)'},
        {opacity: 1, transform: 'none'},
      ],
      ring: Boolean(expressive),
    }
  }
  if (kind === 'move') {
    return {
      duration: 200,
      easing: ITEM_MOTION_EASING,
      frames: [
        {opacity: 0.5, transform: 'translateY(-6px) scale(0.985)'},
        {opacity: 1, transform: 'none'},
      ],
      ring: Boolean(expressive),
    }
  }
  if (kind === 'remove') {
    return {
      duration: 100,
      easing: 'ease-out',
      frames: [
        {opacity: 1, transform: 'scale(1)'},
        {opacity: 0, transform: 'scale(0.98)'},
      ],
      ring: false,
    }
  }
  if (kind === 'reject') {
    return {
      duration: 200,
      easing: 'ease-out',
      frames: [
        {transform: 'translateX(0)'},
        {transform: 'translateX(-4px)'},
        {transform: 'translateX(4px)'},
        {transform: 'translateX(-2px)'},
        {transform: 'translateX(0)'},
      ],
      ring: false,
    }
  }
  return null
}

function applyExpressiveRing(element, {root, motion = defaultMotionController} = {}) {
  if (!element?.classList) return
  const prior = ringTimers.get(element)
  if (prior) clearTimeout(prior)
  element.style?.setProperty?.('--item-motion-ring-duration', `${RING_DURATION_MS}ms`)
  element.style?.setProperty?.('--item-motion-ring-easing', ITEM_MOTION_EASING)
  element.classList.remove(ITEM_RING_CLASS)
  // Force restart if the same item receives rapid consecutive changes.
  void element.offsetWidth
  element.classList.add(ITEM_RING_CLASS)
  activeRings.add(element)
  acquireWatch(motion, root)
  const timer = setTimeout(() => {
    clearRing(element)
  }, RING_DURATION_MS)
  ringTimers.set(element, timer)
}

export function animateItemChange(element, kind, {root = globalThis.document?.documentElement, motion = defaultMotionController, onFinish} = {}) {
  const finishOnce = (() => {
    if (typeof onFinish !== 'function') return null
    let done = false
    return () => {
      if (done) return
      done = true
      onFinish()
    }
  })()

  if (!element) {
    finishOnce?.()
    return null
  }

  if (activeRings.has(element)) clearRing(element)
  element.getAnimations?.().forEach(animation => animation.cancel())
  const spec = itemMotionSpec(kind, readMotionFlags(root))
  if (!spec || typeof element.animate !== 'function') {
    finishOnce?.()
    return null
  }

  const animation = element.animate(spec.frames, {duration: spec.duration, easing: spec.easing})
  if (spec.ring) applyExpressiveRing(element, {root, motion})
  if (finishOnce && animation) {
    animation.onfinish = finishOnce
    animation.oncancel = finishOnce
  }
  return animation
}

export function animateItemChanges(container, {added = [], moved = []} = {}, {selector, keyAttr, root = globalThis.document?.documentElement, motion = defaultMotionController} = {}) {
  if (!container || (!added.length && !moved.length)) return
  const addedSet = new Set(added.map(String))
  const movedSet = new Set(moved.map(String))
  const nodes = container.querySelectorAll(selector)
  for (const node of nodes) {
    const key = node.getAttribute(keyAttr)
    if (addedSet.has(key)) animateItemChange(node, 'add', {root, motion})
    else if (movedSet.has(key)) animateItemChange(node, 'move', {root, motion})
  }
}

export function animateRejectedDrop(cardEl, columnEl, {root = globalThis.document?.documentElement, motion = defaultMotionController} = {}) {
  if (columnEl?.classList) {
    const prior = refusedTimers.get(columnEl)
    if (prior) clearTimeout(prior)
    columnEl.classList.add(DROP_REFUSED_CLASS)
    const timer = setTimeout(() => {
      columnEl.classList.remove(DROP_REFUSED_CLASS)
      refusedTimers.delete(columnEl)
    }, DROP_FLASH_MS)
    refusedTimers.set(columnEl, timer)
  }
  return animateItemChange(cardEl, 'reject', {root, motion})
}

/** Finds a Kanban card and target column by dataset value without selector interpolation. */
export function animateKanbanDropRefusal(container, key, toStatus, options = {}) {
  const scope = container || globalThis.document
  if (!scope?.querySelectorAll) return null
  const cardEl = [...scope.querySelectorAll('.data-kanban-card[data-list-row-key]')].find(
    el => el.dataset.listRowKey === String(key)
  )
  const colEl = [...scope.querySelectorAll('[data-kanban-column]')].find(
    el => el.dataset.kanbanColumn === String(toStatus)
  )
  return animateRejectedDrop(cardEl, colEl, options)
}
