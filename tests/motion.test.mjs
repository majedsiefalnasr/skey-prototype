import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync, readFileSync} from 'node:fs'
import {createMotion} from '../concepts/app/core/motion.js'
import {drawerMotion} from '../concepts/app/components/dialog/motion.js'
import {expandCollapseMotion} from '../concepts/app/components/collapsible/motion.js'

// Expand/collapse motion (#234): Full/Expressive opens fade and travel 4px;
// Reduced, keyboard toggles and all closes are immediate.
test('expand and collapse motion follows the approved low-travel contract', () => {
  assert.deepEqual(expandCollapseMotion({entering: true}), {
    duration: 150,
    easing: 'ease-out',
    from: {opacity: 0, transform: 'translateY(-4px)'},
    to: {opacity: 1, transform: 'none'},
  })
  assert.equal(expandCollapseMotion({entering: false}), null)
  assert.equal(expandCollapseMotion({entering: true, reduced: true}), null)
  assert.equal(expandCollapseMotion({entering: true, keyboard: true}), null)
})

function device({reduce = false, saved, blocked = false, frames} = {}) {
  const store = new Map(saved ? [['skey-motion', saved]] : [])
  const root = {dataset: {}}
  const changes = []
  const query = {matches: reduce, addEventListener: (type, listener) => changes.push(listener)}
  const motion = createMotion({
    root,
    frames,
    media: text => {
      assert.equal(text, '(prefers-reduced-motion: reduce)')
      return query
    },
    storage: () => {
      if (blocked) throw new Error('storage is blocked')
      return {getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value)}
    },
  })
  const setDevice = next => {
    query.matches = next
    for (const listener of changes) listener()
  }
  return {motion, root, store, setDevice}
}

test('Automatic follows the device and marks the page', () => {
  assert.equal(device().motion.preference, 'auto')
  assert.equal(device().root.dataset.motion, 'full')
  assert.equal(device({reduce: true}).root.dataset.motion, 'reduced')
})

test('a choice overrides the device in both directions and is kept on it', () => {
  const {motion, root, store} = device({reduce: true})
  motion.setPreference('full')
  assert.equal(root.dataset.motion, 'full')
  assert.equal(motion.mode, 'full')
  assert.equal(motion.automatic, 'reduced')
  assert.equal(store.get('skey-motion'), 'full')
  assert.equal(device({reduce: true, saved: 'full'}).root.dataset.motion, 'full')
  assert.equal(device({saved: 'reduced'}).root.dataset.motion, 'reduced')
  motion.setPreference('auto')
  assert.equal(root.dataset.motion, 'reduced')
  assert.equal(store.get('skey-motion'), 'auto')
})

test('Expressive is saved independently of the ordinary motion contract', () => {
  const {motion, root, store, setDevice} = device({reduce: true})
  motion.setPreference('expressive')
  assert.equal(store.get('skey-motion'), 'expressive')
  assert.equal(motion.mode, 'full')
  assert.equal(root.dataset.motion, 'full')
  assert.equal(root.dataset.motionLevel, 'expressive')
  setDevice(false)
  assert.equal(root.dataset.motionLevel, 'expressive')
  assert.equal(device({saved: 'expressive', reduce: true}).root.dataset.motionLevel, 'expressive')
  motion.setPreference('full')
  assert.equal(root.dataset.motionLevel, undefined)
})

function frameClock() {
  let next, visibility
  return {
    hidden: false,
    request(callback) { next = callback; return 1 },
    cancel() { next = undefined },
    onVisibility(callback) { visibility = callback; return () => { visibility = undefined } },
    tick(time) { const callback = next; next = undefined; callback?.(time) },
    hide(hidden) { this.hidden = hidden; visibility?.() },
  }
}

test('advanced motion falls back on three visible gaps over 50ms within a second', () => {
  const frames = frameClock()
  const {motion, root, store, setDevice} = device({saved: 'expressive', frames})
  const stop = motion.watchAdvancedMotion()
  for (const time of [0, 50, 110, 170]) frames.tick(time)
  assert.equal(root.dataset.motionLevel, 'expressive')
  frames.tick(230)
  assert.equal(root.dataset.motionLevel, undefined)
  assert.equal(motion.mode, 'full')
  assert.equal(motion.preference, 'expressive')
  assert.equal(store.get('skey-motion'), 'expressive')
  setDevice(true)
  assert.equal(root.dataset.motionLevel, undefined)
  stop()
  motion.setPreference('expressive')
  assert.equal(root.dataset.motionLevel, 'expressive')
})

test('only active visible effects count recent gaps', () => {
  const frames = frameClock()
  const {motion, root} = device({saved: 'expressive', frames})
  const stop = motion.watchAdvancedMotion()
  frames.tick(0)
  frames.tick(60)
  for (let time = 100; time <= 1200; time += 50) frames.tick(time)
  frames.tick(1260)
  frames.tick(1320)
  assert.equal(root.dataset.motionLevel, 'expressive')
  frames.hide(true)
  frames.tick(2000)
  frames.hide(false)
  frames.tick(3000)
  frames.tick(3060)
  assert.equal(root.dataset.motionLevel, 'expressive')
  stop()
  frames.tick(3120)
  frames.tick(3180)
  assert.equal(root.dataset.motionLevel, 'expressive')
})

test('watching does nothing unless Expressive is chosen, and a new watch replaces the old one', () => {
  const frames = frameClock()
  const idle = device({saved: 'full', frames}).motion.watchAdvancedMotion()
  frames.tick(0)
  frames.tick(100)
  idle()
  idle()
  const {motion, root} = device({saved: 'expressive', frames})
  const first = motion.watchAdvancedMotion()
  const second = motion.watchAdvancedMotion()
  for (const time of [0, 100, 200, 300, 400]) frames.tick(time)
  assert.equal(root.dataset.motionLevel, undefined)
  first()
  second()
  assert.equal(motion.preference, 'expressive')
})

test('the fallback note is a status line outside the Expressive card, so the card keeps its name', () => {
  const source = readFileSync(new URL('../concepts/app/pages/profile/sections.js', import.meta.url), 'utf8')
  const card = source.match(/<button[^>]*data-appearance-motion="expressive"[\s\S]*?<\/button>/)[0]
  assert.ok(!card.includes('data-motion-fallback'))
  assert.match(source, /<p[^>]*role="status"[^>]*>\s*<span[^>]*data-motion-fallback/)
})

test('an unknown value or blocked storage falls back to Automatic', () => {
  assert.equal(device({saved: 'nonsense'}).motion.preference, 'auto')
  const {motion, root} = device({blocked: true})
  motion.setPreference('nonsense')
  assert.equal(motion.preference, 'auto')
  motion.setPreference('reduced')
  assert.equal(root.dataset.motion, 'reduced')
})

test('only the motion resolver reads the device motion setting', () => {
  const app = new URL('../concepts/', import.meta.url)
  const readers = readdirSync(app, {recursive: true})
    .filter(file => /\.(css|html|m?js)$/.test(file) && !file.includes('third-party'))
    .filter(file => /prefers-reduced-motion|motion-(reduce|safe):/.test(readFileSync(new URL(file, app), 'utf8')))
  assert.deepEqual(readers, ['app/core/motion.js'])
})

test('listeners learn when the device setting changes', () => {
  const {motion, root, setDevice} = device()
  const seen = []
  motion.subscribe(() => seen.push([motion.mode, motion.automatic]))
  setDevice(true)
  assert.equal(root.dataset.motion, 'reduced')
  motion.setPreference('full')
  setDevice(false)
  setDevice(true)
  assert.equal(root.dataset.motion, 'full')
  assert.deepEqual(seen, [
    ['reduced', 'reduced'],
    ['full', 'reduced'],
    ['full', 'full'],
    ['full', 'reduced'],
  ])
})

// The drawer transition contract (#210): one slide from the inline end, the
// scrim fading, the same paced 250/200 as a dialog, a fade only under Reduced,
// and no picture at all for a keyboard open or close.

const keys = spec =>
  new Set(
    [spec.panel, spec.scrim]
      .filter(Boolean)
      .flatMap(part => [...Object.keys(part.from), ...Object.keys(part.to)])
  )

test('a drawer slides from the inline end over a scrim at the dialog pace', () => {
  const enter = drawerMotion({entering: true})
  assert.equal(enter.duration, 250)
  assert.equal(enter.easing, 'ease-out')
  assert.deepEqual(enter.panel, {from: {transform: 'translateX(100%)'}, to: {transform: 'none'}})
  assert.deepEqual(enter.scrim, {from: {opacity: 0}, to: {opacity: 1}})

  const exit = drawerMotion({entering: false})
  assert.equal(exit.duration, 200)
  assert.equal(exit.easing, 'ease-in')
  assert.deepEqual(exit.panel, {from: {transform: 'none'}, to: {transform: 'translateX(100%)'}})
  assert.deepEqual(exit.scrim, {from: {opacity: 1}, to: {opacity: 0}})
})

test('the drawer slides from the left when it sits at the left edge', () => {
  assert.deepEqual(drawerMotion({entering: true, fromLeft: true}).panel.from, {transform: 'translateX(-100%)'})
  assert.deepEqual(drawerMotion({entering: false, fromLeft: true}).panel.to, {transform: 'translateX(-100%)'})
})

test('Reduced keeps the fade and drops the slide', () => {
  for (const entering of [true, false]) {
    const spec = drawerMotion({entering, reduced: true})
    assert.equal(spec.duration, 100)
    assert.equal(spec.panel, null)
    assert.deepEqual(spec.scrim.from, {opacity: entering ? 0 : 1})
    assert.deepEqual(spec.scrim.to, {opacity: entering ? 1 : 0})
  }
})

test('a keyboard open or close has no picture', () => {
  assert.equal(drawerMotion({entering: true, keyboard: true}), null)
  assert.equal(drawerMotion({entering: false, keyboard: true}), null)
})

test('the drawer moves only transform and opacity, within the Full ceiling', () => {
  for (const reduced of [false, true])
    for (const entering of [true, false]) {
      const spec = drawerMotion({entering, reduced, fromLeft: true})
      assert.ok(spec.duration <= 600)
      assert.deepEqual([...keys(spec)].sort(), reduced ? ['opacity'] : ['opacity', 'transform'])
    }
})
