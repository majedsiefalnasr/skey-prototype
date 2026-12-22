import assert from 'node:assert/strict'
import test from 'node:test'
import {createProTips, eligibleTips} from '../concepts/app/core/protips.js'

function memoryStorage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  }
}

const ids = tips => tips.map(tip => tip.id)
const list = ['copy-value', 'help']

test('ProTips show one new tip on each visit to a screen', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})
  const tips = [{id: 'a'}, {id: 'b'}]

  assert.equal(proTips.enter('invoice-list', tips), tips[0])
  assert.equal(proTips.enter('invoice-list', tips), tips[0])
  proTips.leave('invoice-list')
  assert.equal(proTips.enter('invoice-list', tips), tips[1])
  proTips.leave('invoice-list')
  assert.equal(proTips.enter('invoice-list', tips), tips[0])
})

test('rotation picks the tip after the last one shown, even when the list changes', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})
  const a = {id: 'a'}
  const b = {id: 'b'}
  const c = {id: 'c'}

  assert.equal(proTips.enter('v', [a, b, c]), a)
  proTips.leave('v')
  // `b` became ineligible between visits; the next tip is `c`, never `a` again.
  assert.equal(proTips.enter('v', [a, c]), c)
  proTips.leave('v')
  assert.equal(proTips.enter('v', [a, c]), a)
})

test('a tip that becomes ineligible is replaced by an eligible tip during the same visit', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})

  assert.deepEqual(proTips.enter('v', [{id: 'copy'}, {id: 'help'}]), {id: 'copy'})
  assert.deepEqual(proTips.enter('v', [{id: 'help'}]), {id: 'help'})
})

test('a dismissed tip stays hidden for the rest of the visit and returns on a later visit', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})
  const tips = [{id: 'a'}, {id: 'b'}]

  assert.equal(proTips.enter('v', tips), tips[0])
  proTips.dismiss('v')
  proTips.leave('v')
  assert.equal(proTips.enter('v', tips), null)
  proTips.clearDismissals()
  assert.equal(proTips.enter('v', tips), tips[1])
})

test('leaving with no visit clears every active visit on screen navigation', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})
  const listTips = [{id: 'a'}, {id: 'b'}]
  const emptyTips = [{id: 'c'}, {id: 'd'}]

  assert.equal(proTips.enter('list', listTips), listTips[0])
  assert.equal(proTips.enter('empty', emptyTips), emptyTips[0])
  assert.equal(proTips.enter('list', listTips), listTips[0])
  proTips.leave()
  assert.equal(proTips.enter('list', listTips), listTips[1])
  assert.equal(proTips.enter('empty', emptyTips), emptyTips[1])
})

test('Profile reset restores tips and rotation without re-asking an opted-out person', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})

  assert.equal(proTips.isEnabled(), true)
  assert.equal(proTips.shouldAskToDisable(), true)
  proTips.setEnabled(false)
  proTips.setSkipConfirmation(true)
  assert.equal(createProTips({storage: () => store}).isEnabled(), false)
  assert.equal(createProTips({storage: () => store}).shouldAskToDisable(), false)

  proTips.reset()
  const restored = createProTips({storage: () => store})
  assert.equal(restored.isEnabled(), true)
  assert.equal(restored.shouldAskToDisable(), false)
  assert.deepEqual(restored.enter('invoice-list', [{id: 'a'}]), {id: 'a'})
})

test('ProTips only suggest actions the current screen actually offers', () => {
  const seenTips = ['expressive']
  assert.deepEqual(ids(eligibleTips({state: 'list', actions: list, seenTips})), list)
  assert.deepEqual(ids(eligibleTips({state: 'list', actions: ['help'], seenTips})), ['help'])
  assert.deepEqual(ids(eligibleTips({state: 'empty', actions: ['help'], seenTips})), ['help'])
})

test('a phone prefers a visible record link over a row double-tap hint', () => {
  const base = {touch: true, actions: ['copy-value', 'help', 'open-row', 'double-tap-open'], seenTips: ['expressive']}

  assert.deepEqual(ids(eligibleTips({...base, state: 'list'})), ['touch-open'])
  assert.deepEqual(ids(eligibleTips({...base, state: 'list', actions: ['copy-value', 'help', 'double-tap-open']})), [
    'touch-double-open',
  ])
  assert.deepEqual(ids(eligibleTips({...base, state: 'empty', actions: ['new', 'help']})), ['touch-start'])
  assert.deepEqual(ids(eligibleTips({...base, state: 'list', actions: ['copy-value', 'help']})), [])
})

test('a pointer user never gets a touch-only row tip', () => {
  const tips = eligibleTips({
    state: 'list',
    actions: ['open-row', 'double-tap-open'],
    motionPreference: 'full',
    seenTips: ['expressive'],
  })

  assert.deepEqual(tips, [])
})

test('a keyboard user gets key chords where the screen answers them', () => {
  assert.deepEqual(
    eligibleTips({state: 'list', touch: false, actions: list, motionPreference: 'full', seenTips: ['expressive']}),
    [{id: 'copy-value', bindingId: 'copy-value'}, {id: 'help', bindingId: 'help'}]
  )
})

test('an empty-state ProTip names the visible control, never a key chord the screen lacks', () => {
  const tips = eligibleTips({state: 'empty', touch: false, motionPreference: 'full', seenTips: ['expressive'], actions: ['new', 'help']})

  assert.deepEqual(tips, [{id: 'new'}])
})

test('an empty state with a create control puts that action ahead of generic help', () => {
  const tips = eligibleTips({state: 'empty', actions: ['new', 'help'], motionPreference: 'full', seenTips: ['expressive']})

  assert.deepEqual(tips, [{id: 'new'}])
})

test('no ProTip advertises the save shortcut, which no list screen answers', () => {
  const tips = eligibleTips({state: 'list', actions: ['save', 'help'], motionPreference: 'full', seenTips: ['expressive']})

  assert.deepEqual(ids(tips), ['help'])
})

test('the Expressive tip appears first on pointers and after the touch tip on phones', () => {
  assert.deepEqual(
    ids(eligibleTips({state: 'empty', actions: ['help'], motionPreference: 'auto'})),
    ['expressive', 'help']
  )
  assert.deepEqual(
    ids(eligibleTips({state: 'list', actions: ['open-row'], touch: true, motionPreference: 'auto'})),
    ['touch-open', 'expressive']
  )
})

test('the Expressive tip is offered while available and unseen, but not after it is chosen', () => {
  const base = {state: 'empty', actions: ['help']}

  assert.deepEqual(ids(eligibleTips(base)), ['expressive', 'help'])
  assert.deepEqual(ids(eligibleTips({...base, motionPreference: 'full'})), ['expressive', 'help'])
  assert.deepEqual(ids(eligibleTips({...base, motionPreference: 'expressive'})), ['help'])
  assert.deepEqual(ids(eligibleTips({...base, seenTips: ['expressive']})), ['help'])
})

test('a seen tip is remembered on the device until ProTips reset', () => {
  const store = memoryStorage()
  const proTips = createProTips({storage: () => store})

  assert.equal(proTips.hasSeen('expressive'), false)
  proTips.markSeen('expressive')
  assert.equal(createProTips({storage: () => store}).hasSeen('expressive'), true)
  proTips.reset()
  assert.equal(createProTips({storage: () => store}).hasSeen('expressive'), false)
})
