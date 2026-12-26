import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  BACKGROUND_EFFECTS_STORAGE_KEY,
  readBackgroundEffectsState,
  validateBackgroundImageDimensions,
  validateBackgroundImageFile,
  writeBackgroundEffectsState,
} from '../concepts/app/core/background-effects.js'

const storageWith = value => {
  const map = new Map(value === undefined ? [] : [[BACKGROUND_EFFECTS_STORAGE_KEY, value]])
  return {getItem: key => map.get(key) ?? null, setItem: (key, next) => map.set(key, next)}
}

test('background effects start on Dust at 30% on Launchpad, top bar and side navigation', () => {
  const state = readBackgroundEffectsState(storageWith())
  assert.equal(state.effect, 'dust')
  assert.equal(state.master, true)
  assert.equal(state.opacity, 0.3)
  assert.equal(state.bgImage, null)
  assert.deepEqual(state.places, {launchpad: true, topbar: true, side: true, header: false, footer: false})
})

test('background effects ignore damaged or unknown stored values', () => {
  assert.equal(readBackgroundEffectsState(storageWith('{')).effect, 'dust')
  const state = readBackgroundEffectsState(storageWith(JSON.stringify({effect: 'fire', opacity: 7, places: {side: 'no'}})))
  assert.equal(state.effect, 'dust')
  assert.equal(state.opacity, 1)
  assert.equal(state.places.side, true)
})

test('a background image cannot use the Dust effect', () => {
  const storage = storageWith()
  writeBackgroundEffectsState(storage, {effect: 'dust', bgImage: {dataUrl: 'data:image/webp;base64,AA=='}})
  assert.equal(readBackgroundEffectsState(storage).effect, 'none')
})

test('background image type, weight and size limits', () => {
  assert.equal(validateBackgroundImageFile({type: 'image/png', size: 2 * 1024 * 1024}), '')
  assert.match(validateBackgroundImageFile({type: 'image/gif', size: 1}), /PNG/)
  assert.match(validateBackgroundImageFile({type: 'image/png', size: 2 * 1024 * 1024 + 1}), /2 MB/)
  assert.equal(validateBackgroundImageDimensions(100, 2560), '')
  assert.match(validateBackgroundImageDimensions(99, 100), /at least/)
  assert.match(validateBackgroundImageDimensions(2561, 100), /smaller/)
})
