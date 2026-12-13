import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync, readFileSync} from 'node:fs'
import {createMotion} from '../concepts/app/core/motion.js'

function device({reduce = false, saved, blocked = false} = {}) {
  const store = new Map(saved ? [['skey-motion', saved]] : [])
  const root = {dataset: {}}
  const changes = []
  const query = {matches: reduce, addEventListener: (type, listener) => changes.push(listener)}
  const motion = createMotion({
    root,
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
