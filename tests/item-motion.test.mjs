import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  ITEM_MOTION_EASING,
  createItemMotionTracker,
  itemMotionSpec,
  readMotionFlags,
  animateItemChange,
  animateRejectedDrop,
  animateKanbanDropRefusal,
  setItemMotionController,
  ITEM_RING_CLASS,
  DROP_REFUSED_CLASS,
} from '../concepts/app/core/item-motion.js'

const keyOf = item => item.id
const groupOf = item => item.status
const items = list => list.map(([id, status]) => ({id, status}))

test('first render reports no added or moved items', () => {
  const tracker = createItemMotionTracker()
  const result = tracker.update(items([['A', 'open'], ['B', 'pending']]), {
    keyOf,
    groupOf,
    signature: 'kanban|page=1',
  })
  assert.deepEqual(result, {added: [], moved: []})
})

test('unchanged refresh reports no added or moved items', () => {
  const tracker = createItemMotionTracker()
  const sig = 'kanban|page=1'
  tracker.update(items([['A', 'open'], ['B', 'pending']]), {keyOf, groupOf, signature: sig})
  const result = tracker.update(items([['A', 'open'], ['B', 'pending']]), {keyOf, groupOf, signature: sig})
  assert.deepEqual(result, {added: [], moved: []})
})

test('a new item added after initial render is reported in added only', () => {
  const tracker = createItemMotionTracker()
  const sig = 'kanban|page=1'
  tracker.update(items([['A', 'open']]), {keyOf, groupOf, signature: sig})
  const result = tracker.update(items([['C', 'open'], ['A', 'open']]), {keyOf, groupOf, signature: sig})
  assert.deepEqual(result, {added: ['C'], moved: []})
})

test('moving an item to another group reports only that item in moved', () => {
  const tracker = createItemMotionTracker()
  const sig = 'kanban|page=1'
  tracker.update(items([['A', 'open'], ['B', 'open'], ['C', 'pending']]), {keyOf, groupOf, signature: sig})
  const result = tracker.update(items([['B', 'open'], ['A', 'pending'], ['C', 'pending']]), {keyOf, groupOf, signature: sig})
  assert.deepEqual(result, {added: [], moved: ['A']})
})

test('removing an item does not report remaining shifted rows as moved', () => {
  const tracker = createItemMotionTracker()
  const sig = 'list|page=1'
  tracker.update(items([['A', 'open'], ['B', 'open'], ['C', 'open']]), {keyOf, signature: sig})
  const result = tracker.update(items([['B', 'open'], ['C', 'open']]), {keyOf, signature: sig})
  assert.deepEqual(result, {added: [], moved: []})
})

test('reordering a flat list reports moved items when identity set is unchanged', () => {
  const tracker = createItemMotionTracker()
  const sig = 'list|page=1'
  tracker.update(items([['A', 'open'], ['B', 'open'], ['C', 'open']]), {keyOf, signature: sig})
  const result = tracker.update(items([['B', 'open'], ['A', 'open'], ['C', 'open']]), {keyOf, signature: sig})
  assert.deepEqual(result, {added: [], moved: ['B', 'A']})
})

test('changing the context signature (view, page, filter, sort) suppresses motion', () => {
  const tracker = createItemMotionTracker()
  tracker.update(items([['A', 'open'], ['B', 'pending']]), {keyOf, groupOf, signature: 'list|page=1'})
  const switched = tracker.update(items([['B', 'pending'], ['C', 'open']]), {keyOf, groupOf, signature: 'kanban|page=1'})
  assert.deepEqual(switched, {added: [], moved: []})
  // Subsequent real change under the new signature is detected.
  const moved = tracker.update(items([['B', 'open'], ['C', 'open']]), {keyOf, groupOf, signature: 'kanban|page=1'})
  assert.deepEqual(moved, {added: [], moved: ['B']})
})

test('Option B motion specs match Full, Expressive, Reduced and Keyboard rules', () => {
  assert.equal(itemMotionSpec('add', {keyboard: true}), null)
  assert.equal(itemMotionSpec('move', {keyboard: true}), null)
  assert.equal(itemMotionSpec('remove', {keyboard: true}), null)
  assert.equal(itemMotionSpec('reject', {keyboard: true}), null)

  // Reduced motion: opacity only, 100ms, no shake, no ring
  assert.deepEqual(itemMotionSpec('add', {reduced: true, expressive: true}), {
    duration: 100,
    easing: 'ease-out',
    frames: [{opacity: 0}, {opacity: 1}],
    ring: false,
  })
  assert.deepEqual(itemMotionSpec('move', {reduced: true, expressive: true}), {
    duration: 100,
    easing: 'ease-out',
    frames: [{opacity: 0.5}, {opacity: 1}],
    ring: false,
  })
  assert.deepEqual(itemMotionSpec('remove', {reduced: true}), {
    duration: 100,
    easing: 'ease-out',
    frames: [{opacity: 1}, {opacity: 0}],
    ring: false,
  })
  assert.equal(itemMotionSpec('reject', {reduced: true}), null)

  // Full motion (Option B low-travel settle)
  assert.deepEqual(itemMotionSpec('add', {reduced: false, expressive: false}), {
    duration: 150,
    easing: ITEM_MOTION_EASING,
    frames: [
      {opacity: 0, transform: 'translateY(-4px)'},
      {opacity: 1, transform: 'none'},
    ],
    ring: false,
  })
  assert.deepEqual(itemMotionSpec('move', {reduced: false, expressive: false}), {
    duration: 200,
    easing: ITEM_MOTION_EASING,
    frames: [
      {opacity: 0.5, transform: 'translateY(-6px) scale(0.985)'},
      {opacity: 1, transform: 'none'},
    ],
    ring: false,
  })
  assert.deepEqual(itemMotionSpec('remove', {reduced: false, expressive: false}), {
    duration: 100,
    easing: 'ease-out',
    frames: [
      {opacity: 1, transform: 'scale(1)'},
      {opacity: 0, transform: 'scale(0.98)'},
    ],
    ring: false,
  })
  assert.deepEqual(itemMotionSpec('reject', {reduced: false, expressive: false}), {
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
  })

  // Expressive adds one-shot ring on add and move only
  assert.equal(itemMotionSpec('add', {reduced: false, expressive: true}).ring, true)
  assert.equal(itemMotionSpec('move', {reduced: false, expressive: true}).ring, true)
  assert.equal(itemMotionSpec('remove', {reduced: false, expressive: true}).ring, false)
  assert.equal(itemMotionSpec('reject', {reduced: false, expressive: true}).ring, false)
})

test('readMotionFlags derives flags from root dataset attributes', () => {
  const makeRoot = (dataset, hasKbd = false) => ({
    dataset,
    hasAttribute: name => name === 'data-keyboard' && hasKbd,
  })
  assert.deepEqual(readMotionFlags(makeRoot({motion: 'full'})), {
    reduced: false,
    expressive: false,
    keyboard: false,
  })
  assert.deepEqual(readMotionFlags(makeRoot({motion: 'full', motionLevel: 'expressive'})), {
    reduced: false,
    expressive: true,
    keyboard: false,
  })
  assert.deepEqual(readMotionFlags(makeRoot({motion: 'reduced', motionLevel: 'expressive'})), {
    reduced: true,
    expressive: false,
    keyboard: false,
  })
  assert.deepEqual(readMotionFlags(makeRoot({motion: 'full'}, true)), {
    reduced: false,
    expressive: false,
    keyboard: true,
  })
})

test('animateItemChange cancels prior animations and supports Expressive ring', () => {
  const cancelled = []
  const calls = []
  const classes = new Set()
  const el = {
    getAnimations: () => [{cancel: () => cancelled.push(1)}],
    animate: (frames, options) => {
      calls.push({frames, options})
      return {onfinish: null, oncancel: null}
    },
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
    },
    offsetWidth: 100,
  }
  const root = {
    dataset: {motion: 'full', motionLevel: 'expressive'},
    hasAttribute: () => false,
  }
  animateItemChange(el, 'move', {root})
  assert.equal(cancelled.length, 1)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.duration, 200)
  assert.equal(classes.has('item-motion-ring'), true)
})

test('animateItemChange calls onFinish immediately on keyboard or missing animate', () => {
  let finished = 0
  const root = {dataset: {motion: 'full'}, hasAttribute: name => name === 'data-keyboard'}
  animateItemChange({getAnimations: () => [], classList: {add() {}, remove() {}}}, 'remove', {
    root,
    onFinish: () => { finished += 1 },
  })
  assert.equal(finished, 1)
})

test('animateRejectedDrop flashes column and shakes card in Full mode only', () => {
  const colClasses = new Set()
  const col = {classList: {add: c => colClasses.add(c), remove: c => colClasses.delete(c)}}
  const calls = []
  const card = {
    getAnimations: () => [],
    animate: (frames, options) => {
      calls.push({frames, options})
      return {onfinish: null, oncancel: null}
    },
    classList: {add() {}, remove() {}},
  }
  const fullRoot = {dataset: {motion: 'full'}, hasAttribute: () => false}
  animateRejectedDrop(card, col, {root: fullRoot})
  assert.equal(colClasses.has('is-drop-refused'), true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.duration, 200)

  const reducedRoot = {dataset: {motion: 'reduced'}, hasAttribute: () => false}
  animateRejectedDrop(card, col, {root: reducedRoot})
  assert.equal(calls.length, 1) // no shake added in reduced mode
})

test('Expressive ring starts watchAdvancedMotion and clears on fallback', () => {
  let watchCount = 0
  let stopCount = 0
  let subscriber = null
  const controller = {
    fallback: false,
    watchAdvancedMotion() {
      watchCount += 1
      return () => { stopCount += 1 }
    },
    subscribe(fn) {
      subscriber = fn
      return () => { subscriber = null }
    },
  }
  const classes = new Set()
  const props = new Map()
  const el = {
    getAnimations: () => [],
    animate: () => ({onfinish: null, oncancel: null}),
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
    },
    style: {
      setProperty: (k, v) => props.set(k, v),
    },
    offsetWidth: 100,
  }
  const root = {
    dataset: {motion: 'full', motionLevel: 'expressive'},
    hasAttribute: () => false,
  }
  setItemMotionController(controller)
  animateItemChange(el, 'add', {root})
  assert.equal(watchCount, 1)
  assert.equal(classes.has(ITEM_RING_CLASS), true)
  assert.equal(props.get('--item-motion-ring-duration'), '250ms')
  assert.equal(props.get('--item-motion-ring-easing'), ITEM_MOTION_EASING)

  // Simulate runtime fallback from Expressive to Full.
  controller.fallback = true
  delete root.dataset.motionLevel
  subscriber?.()
  assert.equal(classes.has(ITEM_RING_CLASS), false)
  assert.equal(stopCount, 1)
  setItemMotionController(null)
})

test('animateKanbanDropRefusal locates card and column by dataset without selector interpolation', () => {
  const colClasses = new Set()
  const cardCalls = []
  const card = {
    dataset: {listRowKey: '1040'},
    getAnimations: () => [],
    animate: (frames, options) => {
      cardCalls.push({frames, options})
      return {onfinish: null, oncancel: null}
    },
    classList: {add() {}, remove() {}},
  }
  const col = {
    dataset: {kanbanColumn: 'open'},
    classList: {add: c => colClasses.add(c), remove: c => colClasses.delete(c)},
  }
  const scope = {
    querySelectorAll: selector => {
      if (selector === '.data-kanban-card[data-list-row-key]') return [card]
      if (selector === '[data-kanban-column]') return [col]
      return []
    },
  }
  const root = {dataset: {motion: 'full'}, hasAttribute: () => false}
  animateKanbanDropRefusal(scope, '1040', 'open', {root})
  assert.equal(colClasses.has(DROP_REFUSED_CLASS), true)
  assert.equal(cardCalls.length, 1)
  assert.equal(cardCalls[0].options.duration, 200)
})
