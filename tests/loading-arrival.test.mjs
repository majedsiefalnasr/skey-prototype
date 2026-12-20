import test from 'node:test'
import assert from 'node:assert/strict'
import {createWork} from '../concepts/app/core/work.js'
import {createLoading, skeletonExitDuration} from '../concepts/app/components/loading/loading.js'
import {uiLocale} from '../concepts/app/core/locale.js'

function fakeButton({html = 'Save', width = 120} = {}) {
  const attrs = new Map()
  return {
    innerHTML: html,
    style: {minWidth: ''},
    attrs,
    getBoundingClientRect: () => ({width, height: 34, left: 0, top: 0, right: width, bottom: 34}),
    getAttribute: key => attrs.get(key) ?? null,
    setAttribute: (key, value) => attrs.set(key, String(value)),
    removeAttribute: key => attrs.delete(key),
  }
}

async function withGlobals(overrides, run) {
  const previous = new Map()
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    globalThis[key] = value
  }
  try {
    return await run()
  } finally {
    for (const [key, descriptor] of previous.entries()) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
}

test('skeletonExitDuration uses 150ms in Full/Expressive and 100ms in Reduced', () => {
  assert.equal(skeletonExitDuration(false), 150)
  assert.equal(skeletonExitDuration(true), 100)
})

test('runWork locks button width, ignores duplicate calls with null, and restores on success and error', async () => {
  const previousLocale = uiLocale.getLocale()
  uiLocale.setLocale('en')
  let failCalls = 0
  let nextFail = false
  const runWork = createWork({
    shouldFail: () => {
      failCalls += 1
      return nextFail
    },
  })
  const btn = fakeButton({html: '<span>Save</span>', width: 132})
  try {
    const first = runWork(btn, 'Saving…', 15)
    assert.equal(btn.attrs.get('aria-busy'), 'true')
    assert.equal(btn.style.minWidth, '132px')
    assert.match(btn.innerHTML, /class="spin"/)

    // Concurrent click returns null (ignored), never false (failure).
    const duplicate = await runWork(btn, 'Saving…', 15)
    assert.equal(duplicate, null)
    assert.equal(failCalls, 0)

    assert.equal(await first, true)
    assert.equal(btn.innerHTML, '<span>Save</span>')
    assert.equal(btn.style.minWidth, '')
    assert.equal(btn.attrs.has('aria-busy'), false)
    assert.equal(failCalls, 1)

    // Real failure restores cleanly and returns false.
    nextFail = true
    btn.style.minWidth = '80px'
    const failed = await runWork(btn, 'Saving…', 10)
    assert.equal(failed, false)
    assert.equal(btn.innerHTML, '<span>Save</span>')
    assert.equal(btn.style.minWidth, '80px')
    assert.equal(btn.attrs.has('aria-busy'), false)
    assert.equal(failCalls, 2)
  } finally {
    uiLocale.setLocale(previousLocale)
  }
})

test('runWork returns null on pre-aborted and in-flight AbortSignal without calling shouldFail', async () => {
  const previousLocale = uiLocale.getLocale()
  uiLocale.setLocale('en')
  let failCalls = 0
  const runWork = createWork({
    shouldFail: () => {
      failCalls += 1
      return false
    },
  })
  const btn = fakeButton({html: 'Post', width: 96})
  try {
    const preAborted = new AbortController()
    preAborted.abort()
    const skipped = await runWork(btn, 'Posting…', 10, {signal: preAborted.signal})
    assert.equal(skipped, null)
    assert.equal(btn.innerHTML, 'Post')
    assert.equal(btn.attrs.has('aria-busy'), false)
    assert.equal(failCalls, 0)

    const controller = new AbortController()
    const pending = runWork(btn, 'Posting…', 500, {signal: controller.signal})
    assert.equal(btn.attrs.get('aria-busy'), 'true')
    assert.equal(btn.style.minWidth, '96px')
    controller.abort()
    const result = await pending
    assert.equal(result, null)
    assert.equal(btn.innerHTML, 'Post')
    assert.equal(btn.style.minWidth, '')
    assert.equal(btn.attrs.has('aria-busy'), false)
    assert.equal(failCalls, 0)
  } finally {
    uiLocale.setLocale(previousLocale)
  }
})

test('initTickers leaves financial and stat values immediate with no count-up', async () => {
  let rafCalls = 0
  const nodes = [
    {textContent: 'EGP 15,300.00'},
    {textContent: '67%'},
    {textContent: '42'},
  ]
  const root = {querySelectorAll: () => nodes}

  await withGlobals(
    {
      document: {documentElement: {dataset: {motion: 'full'}}, getElementById: () => null},
      addEventListener: () => {},
      cancelAnimationFrame: () => {},
      requestAnimationFrame: () => {
        rafCalls += 1
        return rafCalls
      },
    },
    () => {
      for (const mode of ['full', 'reduced']) {
        globalThis.document.documentElement.dataset.motion = mode
        const loading = createLoading({getContainer: () => null, isSimulationEnabled: () => false})
        loading.initTickers(root)
        loading.dispose()
      }
    }
  )
  assert.deepEqual(nodes.map(n => n.textContent), ['EGP 15,300.00', '67%', '42'])
  assert.equal(rafCalls, 0)
})

test('createLoading fades out skeleton overlay on exit, cancels queued frames on clear, and cleans up on dispose', async () => {
  const animations = []
  let rafCb = null
  const createdOverlays = []

  const makeEl = tag => {
    const attrs = new Map()
    const classes = new Set()
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      style: {},
      dataset: {},
      children: [],
      removed: false,
      classList: {
        add: (...names) => names.forEach(n => classes.add(n)),
        remove: (...names) => names.forEach(n => classes.delete(n)),
        contains: n => classes.has(n),
      },
      getAttribute: k => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: k => attrs.delete(k),
      appendChild(child) { this.children.push(child); return child },
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({left: 0, top: 0, right: 200, bottom: 100, width: 200, height: 100}),
      remove() { this.removed = true },
      animate(frames, options) {
        let resolveFinished
        const finished = new Promise(resolve => { resolveFinished = resolve })
        const record = {
          frames,
          options,
          cancelled: false,
          finish: () => resolveFinished(),
          cancel() { this.cancelled = true },
          finished,
        }
        animations.push(record)
        return record
      },
    }
    if (tag === 'div') createdOverlays.push(el)
    return el
  }

  const container = makeEl('section')
  await withGlobals(
    {
      document: {
        documentElement: {dataset: {motion: 'full'}},
        getElementById: () => null,
        createElement: makeEl,
      },
      getComputedStyle: () => ({position: 'relative'}),
      addEventListener: () => {},
      removeEventListener: () => {},
      requestAnimationFrame: cb => { rafCb = cb; return 1 },
      cancelAnimationFrame: () => { rafCb = null },
    },
    async () => {
      const loading = createLoading({getContainer: () => container, isSimulationEnabled: () => true})

      // clear() cancels a pending rAF so no overlay appears after cancellation.
      loading.queue()
      assert.ok(rafCb)
      loading.clear()
      assert.equal(rafCb, null)
      assert.equal(createdOverlays.length, 0)

      // Show overlay and exit with 150ms opacity fade in Full mode.
      loading.queue()
      assert.ok(rafCb)
      rafCb()
      assert.equal(container.getAttribute('aria-busy'), 'true')
      assert.equal(createdOverlays.length, 1)

      loading.clear()
      assert.equal(animations.length, 1)
      assert.equal(animations[0].options.duration, 150)
      assert.deepEqual(animations[0].frames, [{opacity: 1}, {opacity: 0}])
      assert.equal(createdOverlays[0].removed, false)
      animations[0].finish()
      await animations[0].finished
      await Promise.resolve()
      assert.equal(createdOverlays[0].removed, true)
      assert.equal(container.getAttribute('aria-busy'), null)

      // Reduced mode uses 100ms exit fade and dispose cancels immediately.
      globalThis.document.documentElement.dataset.motion = 'reduced'
      loading.queue()
      rafCb()
      assert.equal(createdOverlays.length, 2)
      loading.clear()
      assert.equal(animations.length, 2)
      assert.equal(animations[1].options.duration, 100)
      loading.dispose()
      assert.equal(animations[1].cancelled, true)
      assert.equal(createdOverlays[1].removed, true)
      assert.equal(container.getAttribute('aria-busy'), null)
    }
  )
})
