import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  VIEW_EASE,
  VIEW_DURATIONS,
  isKeyboard,
  motionTier,
  routeTransitionSpec,
  tabIndicatorSpec,
  drawerTransitionSpec,
  measureTabIndicator,
  createRouteTransition,
} from '../concepts/app/core/view-transition.js'

test('isKeyboard reflects data-keyboard attribute on root', () => {
  assert.equal(isKeyboard({hasAttribute: name => name === 'data-keyboard'}), true)
  assert.equal(isKeyboard({hasAttribute: () => false}), false)
  assert.equal(isKeyboard(null), false)
})

test('motionTier distinguishes reduced, full, and expressive with fallback', () => {
  assert.equal(motionTier({dataset: {motion: 'reduced'}}), 'reduced')
  assert.equal(motionTier({dataset: {motion: 'reduced', motionLevel: 'expressive'}}), 'reduced')
  assert.equal(motionTier({dataset: {motion: 'full'}}), 'full')
  assert.equal(motionTier({dataset: {motion: 'full', motionLevel: 'expressive'}}), 'expressive')
  assert.equal(motionTier({dataset: {}}), 'full')
})

test('routeTransitionSpec matches approved Option B per tier', () => {
  assert.equal(routeTransitionSpec('reduced'), null)
  assert.equal(routeTransitionSpec('full', {immediate: true}), null)
  assert.equal(routeTransitionSpec('expressive', {immediate: true}), null)

  const full = routeTransitionSpec('full')
  assert.deepEqual(full.keyframes, [{opacity: 0}, {opacity: 1}])
  assert.equal(full.options.duration, VIEW_DURATIONS.route)
  assert.equal(full.options.easing, VIEW_EASE)

  const expressive = routeTransitionSpec('expressive')
  assert.deepEqual(expressive.keyframes, [
    {opacity: 0, transform: 'translateY(4px)'},
    {opacity: 1, transform: 'translateY(0)'},
  ])
  assert.equal(expressive.options.duration, VIEW_DURATIONS.route)
  assert.equal(expressive.options.easing, VIEW_EASE)
})

test('tabIndicatorSpec enables sliding indicator in Full and Expressive only', () => {
  assert.equal(tabIndicatorSpec('reduced'), null)
  assert.equal(tabIndicatorSpec('full', {immediate: true}), null)
  assert.deepEqual(tabIndicatorSpec('full'), {duration: VIEW_DURATIONS.tab, easing: VIEW_EASE})
  assert.deepEqual(tabIndicatorSpec('expressive'), {duration: VIEW_DURATIONS.tab, easing: VIEW_EASE})
})

test('drawerTransitionSpec mirrors slide direction in RTL and disables in Reduced', () => {
  assert.equal(drawerTransitionSpec('reduced', true), null)
  assert.equal(drawerTransitionSpec('full', true, {immediate: true}), null)

  const ltrOpen = drawerTransitionSpec('full', true, {rtl: false})
  assert.equal(ltrOpen.duration, 220)
  assert.deepEqual(ltrOpen.panel, [{transform: 'translateX(-100%)'}, {transform: 'translateX(0)'}])
  assert.deepEqual(ltrOpen.scrim, [{opacity: 0}, {opacity: 1}])

  const rtlOpen = drawerTransitionSpec('expressive', true, {rtl: true})
  assert.equal(rtlOpen.duration, 220)
  assert.deepEqual(rtlOpen.panel, [{transform: 'translateX(100%)'}, {transform: 'translateX(0)'}])

  const rtlClose = drawerTransitionSpec('full', false, {rtl: true})
  assert.equal(rtlClose.duration, 150)
  assert.deepEqual(rtlClose.panel, [{transform: 'translateX(0)'}, {transform: 'translateX(100%)'}])
  assert.deepEqual(rtlClose.scrim, [{opacity: 1}, {opacity: 0}])
})

test('measureTabIndicator handles offsetParent and scrolled rect fallback', () => {
  const list = {
    scrollLeft: 40,
    getBoundingClientRect: () => ({left: 100}),
  }
  const positionedTab = {offsetParent: list, offsetLeft: 120.456, offsetWidth: 80.123}
  assert.deepEqual(measureTabIndicator(list, positionedTab), {x: 120.46, width: 80.12})

  const fallbackTab = {
    offsetParent: {},
    getBoundingClientRect: () => ({left: 180, width: 64}),
  }
  // (180 - 100) + 40 scrollLeft = 120
  assert.deepEqual(measureTabIndicator(list, fallbackTab), {x: 120, width: 64})
})

test('createRouteTransition cancels stale animations and respects keyboard immediacy', () => {
  const events = []
  let tier = 'full'
  let keyboard = false
  const routeTransition = createRouteTransition({
    getTier: () => tier,
    isImmediate: () => keyboard,
  })

  const makeNode = name => ({
    animate(keyframes, options) {
      const anim = {
        onfinish: null,
        oncancel: null,
        cancel() {
          events.push(`cancel:${name}`)
          this.oncancel?.()
        },
      }
      events.push(`start:${name}:${keyframes[0].transform ? 'rise' : 'fade'}:${options.duration}`)
      return anim
    },
  })

  routeTransition.play(makeNode('a'))
  tier = 'expressive'
  routeTransition.play(makeNode('b'))
  keyboard = true
  routeTransition.play(makeNode('c'))
  keyboard = false
  tier = 'reduced'
  routeTransition.play(makeNode('d'))

  assert.deepEqual(events, ['start:a:fade:150', 'cancel:a', 'start:b:rise:150', 'cancel:b'])
})

test('createRouteTransition tracks watchAdvancedMotion for Expressive and cancels on downgrade', () => {
  let tier = 'expressive'
  let watches = 0
  let stops = 0
  let listener = null
  const motion = {
    watchAdvancedMotion() {
      watches++
      return () => { stops++ }
    },
    subscribe(cb) {
      listener = cb
      return () => { listener = null }
    },
  }
  const routeTransition = createRouteTransition({
    getTier: () => tier,
    isImmediate: () => false,
    motion,
  })

  let lastAnim = null
  let cancels = 0
  const node = {
    animate() {
      lastAnim = {
        onfinish: null,
        oncancel: null,
        cancel() {
          cancels++
          this.oncancel?.()
        },
      }
      return lastAnim
    },
  }

  // Full does not start watchAdvancedMotion.
  tier = 'full'
  routeTransition.play(node)
  assert.equal(watches, 0)
  lastAnim.onfinish()

  // Expressive starts watchAdvancedMotion and cleans up on finish.
  tier = 'expressive'
  routeTransition.play(node)
  assert.equal(watches, 1)
  assert.equal(stops, 0)
  lastAnim.onfinish()
  assert.equal(stops, 1)

  // Downgrade mid-animation cancels the Expressive animation and stops sampling.
  routeTransition.play(node)
  assert.equal(watches, 2)
  assert.equal(stops, 1)
  tier = 'full'
  listener()
  assert.equal(cancels, 1)
  assert.equal(stops, 2)

  routeTransition.dispose()
  assert.equal(listener, null)
})
