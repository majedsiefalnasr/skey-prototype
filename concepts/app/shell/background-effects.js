// Background effects runtime: paints the Launchpad, sign-in and shell
// backgrounds, drives the logo Dust animation, and binds the Appearance card
// rendered by pages/profile/background-effects-card.js.
import {
  BACKGROUND_IMAGE_LIMITS,
  normalizeBackgroundEffectsState,
  readBackgroundEffectsState,
  writeBackgroundEffectsState,
  validateBackgroundImageFile,
  validateBackgroundImageDimensions,
  clampOpacity,
  BACKGROUND_PLACES,
} from '../core/background-effects.js'
import {createBackgroundRenderer, homeOrbs, shellOrbs, SHELL_SCENES} from './background-effects-renderer.js'
import {createLogoDust} from './background-effects-logo.js'

const FRAME = 1000 / 60

export function createBackgroundEffects({motion, t, storage = localStorage, bindRadioKeys} = {}) {
  const root = document.documentElement
  let state = readBackgroundEffectsState(storage)
  let error = ''
  let image = null
  let imageVersion = 0

  const probe = document.createElement('i')
  probe.hidden = true
  probe.setAttribute('aria-hidden', 'true')
  document.body.append(probe)
  const dot = document.createElement('canvas').getContext('2d', {willReadFrequently: true})
  function rgb(value) {
    probe.style.color = value
    dot.clearRect(0, 0, 1, 1)
    dot.fillStyle = getComputedStyle(probe).color
    dot.fillRect(0, 0, 1, 1)
    return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255)
  }
  let accent = [0, 0, 1]
  let surface = [1, 1, 1]
  let colorsDirty = true
  function updateColors() {
    if (!colorsDirty) return
    colorsDirty = false
    accent = rgb('var(--accent)')
    surface = rgb('var(--surface)')
  }

  const level = () => (root.dataset.motion === 'reduced' ? 'reduced' : root.dataset.motionLevel === 'expressive' ? 'expressive' : 'full')
  const contrastOff = () => matchMedia('(forced-colors: active)').matches || !!document.getElementById('high-contrast')?.checked
  const visible = el => !!el && el.offsetParent !== null && el.getClientRects().length > 0
  // The lock screen covers the page, so its own background and logo win.
  const scope = () => document.querySelector('[data-lock]') || document
  const homeHost = () => [...scope().querySelectorAll('.lp-orbs')].find(e => e.getClientRects().length && e.offsetWidth)
  // Writing an unchanged `hidden` still records a mutation, which would repaint forever.
  const setHidden = (el, value) => { if (el.hidden !== value) el.hidden = value }

  function loadImage() {
    image = null
    imageVersion++
    if (!state.bgImage) return
    const next = new Image()
    next.onload = () => { image = next; imageVersion++; refresh() }
    next.src = state.bgImage.dataUrl
  }

  function change(patch) {
    const before = state
    state = normalizeBackgroundEffectsState({...state, ...patch})
    if (!writeBackgroundEffectsState(storage, state)) {
      error = 'Image could not be saved in storage (too large).'
      // An image that cannot be stored would block every later save.
      if (patch.bgImage) state = before
    }
    refresh()
  }

  function fail(message) {
    error = message
    refresh()
  }

  // A browser without a WebP encoder answers with a much larger PNG; JPEG needs an opaque ground.
  function encode(canvas) {
    const webp = canvas.toDataURL('image/webp', 0.84)
    if (webp.startsWith('data:image/webp')) return webp
    const context = canvas.getContext('2d')
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.84)
  }

  function chooseImage(file) {
    error = ''
    if (!file) return
    const invalid = validateBackgroundImageFile(file)
    if (invalid) return fail(invalid)
    const reader = new FileReader()
    reader.onload = () => {
      const raw = new Image()
      raw.onload = () => {
        const badSize = validateBackgroundImageDimensions(raw.naturalWidth, raw.naturalHeight)
        if (badSize) return fail(badSize)
        const scale = Math.min(1, BACKGROUND_IMAGE_LIMITS.storeMax / Math.max(raw.naturalWidth, raw.naturalHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(raw.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(raw.naturalHeight * scale))
        canvas.getContext('2d').drawImage(raw, 0, 0, canvas.width, canvas.height)
        change({
          bgImage: {
            dataUrl: encode(canvas),
            name: file.name,
            width: raw.naturalWidth,
            height: raw.naturalHeight,
            sizeKB: Math.max(1, Math.round(file.size / 1024)),
          },
        })
        loadImage()
      }
      raw.onerror = () => fail('Could not read the selected image.')
      raw.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  }

  function removeImage() {
    error = ''
    change({bgImage: null})
    loadImage()
  }

  function reset() {
    error = ''
    change(normalizeBackgroundEffectsState(null))
    loadImage()
  }

  const layers = new Map()
  function drop(host, entry) {
    entry.renderer?.dispose()
    entry.canvas.remove()
    layers.delete(host)
  }
  function layer(host, className, first) {
    let entry = layers.get(host)
    if (entry?.canvas.isConnected && !entry.renderer?.lost()) return entry
    if (entry) drop(host, entry)
    const canvas = document.createElement('canvas')
    canvas.className = `fx-canvas ${className}`
    canvas.setAttribute('aria-hidden', 'true')
    first ? host.prepend(canvas) : host.append(canvas)
    entry = {canvas, renderer: createBackgroundRenderer(canvas)}
    layers.set(host, entry)
    return entry
  }

  function regions(frame) {
    const box = frame.getBoundingClientRect()
    const out = {}
    const rel = q => ({x: q.left - box.left, y: q.top - box.top, w: q.width, h: q.height})
    const phone = innerWidth < 640
    const topbar = frame.querySelector('.gtop')
    if (!phone && state.places.topbar && visible(topbar)) out.topbar = rel(topbar.getBoundingClientRect())
    const side = frame.querySelector('.side')
    if (state.places.side && visible(side)) {
      const r = side.getBoundingClientRect()
      // An image sits in a short box at the bottom of the side navigation.
      const h = image ? Math.min(240, Math.max(120, Math.round(r.height * 0.28))) : r.height
      out.side = rel({left: r.left, top: r.bottom - h, width: r.width, height: h})
    }
    const main = frame.querySelector('.page-content')
    if (phone || !visible(main)) return out
    const m = main.getBoundingClientRect()
    const title = state.places.header && [...main.querySelectorAll('h1')].find(visible)
    if (title) {
      const bottom = Math.min(title.getBoundingClientRect().bottom + 28, m.top + 140)
      if (bottom > m.top) out.header = rel({left: m.left, top: m.top, width: m.width, height: bottom - m.top})
    }
    if (state.places.footer && m.height > 160) {
      const h = Math.min(280, Math.max(120, Math.round(m.height * 0.4)))
      out.footer = rel({left: m.left, top: m.bottom - h, width: m.width, height: h})
    }
    return out
  }

  let clock = 4

  function paintHome(home, on) {
    if (!home || !on) {
      const entry = home && layers.get(home)
      if (entry) setHidden(entry.canvas, true)
      home?.classList.toggle('fx-filtered', false)
      return
    }
    const entry = layer(home, 'fx-home')
    const {canvas, renderer} = entry
    home.classList.toggle('fx-filtered', !!renderer)
    if (!renderer) return
    setHidden(canvas, false)
    const w = home.clientWidth
    const h = Math.max(1, Math.min(home.clientHeight, innerHeight))
    const crisp = state.effect === 'none' || state.effect === 'blur'
    const gain = image ? (crisp ? 0.85 : 0.72) : state.effect === 'none' ? 0.9 : state.effect === 'blur' ? 0.85 : innerWidth < 640 ? 0.3 : 0.62
    const key = `${w}|${h}|${state.effect}|${state.opacity}|${gain}|${image ? imageVersion : -1}|${accent}|${surface}|${clock}|${!!home.closest('.lp-view')}`
    if (entry.key === key) return
    entry.key = key
    renderer.resize(w, h)
    renderer.draw({
      x: 0, y: 0, w, h,
      orbs: homeOrbs(w, h, clock).filter(o => home.closest('.lp-view') || !(o.y > h * 0.8 && !o.small)),
      fx: state.effect,
      gain,
      opacity: state.opacity,
      image, imageVersion,
      imageAlign: 0.5,
      accent, surface,
      time: clock,
    })
  }

  function paintShell(home, on) {
    const frame = document.querySelector('.frame')
    if (!frame) return
    const covered = !!home && !!(home.closest('.lp-view') || home.closest('[class*=signin]'))
    if (!on || covered || !BACKGROUND_PLACES.some(p => p !== 'launchpad' && state.places[p])) {
      const entry = layers.get(frame)
      if (entry) setHidden(entry.canvas, true)
      frame.classList.toggle('fx-on', false)
      return
    }
    frame.classList.toggle('fx-on', true)
    const entry = layer(frame, 'fx-shell', true)
    const {canvas, renderer} = entry
    setHidden(canvas, false)
    if (!renderer) return
    const fw = frame.clientWidth
    const fh = frame.clientHeight
    const rtl = root.dir === 'rtl'
    const crisp = state.effect === 'none' || state.effect === 'blur'
    const entries = Object.entries(regions(frame))
    const key = `${fw}|${fh}|${state.effect}|${state.opacity}|${image ? imageVersion : -1}|${accent}|${surface}|${clock}|${rtl}|${entries.map(([p, r]) => `${p}:${r.x},${r.y},${r.w},${r.h}`).join(';')}`
    if (entry.key === key) return
    entry.key = key
    renderer.resize(fw, fh)
    for (const [place, rect] of entries) {
      const scene = SHELL_SCENES[place]
      renderer.draw({
        ...rect,
        orbs: shellOrbs(place, rect.w, rect.h, clock, rtl),
        fx: state.effect,
        gain: image ? (crisp ? 0.78 : Math.min(0.85, scene.gain * 1.45)) : crisp ? Math.min(0.85, scene.gain * 1.65) : scene.gain,
        opacity: state.opacity,
        mask: image ? scene.imgMask(rtl) : scene.mask(rtl),
        image, imageVersion,
        imageAlign: scene.imgAlign,
        accent, surface,
        time: clock,
      })
    }
  }

  function paint() {
    // The Launchpad and the lock screen rebuild their hosts each time they open.
    for (const [host, entry] of layers) if (!host.isConnected) drop(host, entry)
    const on = state.master && !contrastOff()
    const home = homeHost()
    const homeOn = on && state.places.launchpad
    // `data-fx` lists the painted places; shell.css reads it.
    let nextFx = 'launchpad-off'
    if (state.master && !contrastOff()) {
      const flags = BACKGROUND_PLACES.filter(p => p !== 'launchpad' && state.places[p])
      if (!homeOn) flags.push('launchpad-off')
      nextFx = flags.join(' ')
    }
    if (root.dataset.fx !== nextFx) root.dataset.fx = nextFx
    const nextFxHome = homeOn && state.effect !== 'none' && state.effect !== 'blur' ? 'pattern' : ''
    if (root.dataset.fxHome !== nextFxHome) root.dataset.fxHome = nextFxHome
    paintHome(home, homeOn)
    paintShell(home, on)
  }

  // Shell areas move only with Expressive motion; Launchpad and sign-in also with Full.
  function moving() {
    // A background image is a still picture, and without WebGL there is nothing to move.
    if (!state.master || contrastOff() || lowPower || document.hidden || state.bgImage) return false
    if (![...layers.values()].some(entry => entry.renderer)) return false
    if (homeHost()) return state.places.launchpad && level() !== 'reduced'
    return level() === 'expressive' && BACKGROUND_PLACES.some(p => p !== 'launchpad' && state.places[p])
  }

  let raf = 0
  let last = 0
  let previous = 0
  let gaps = []
  let settled = 0
  let lowPower = false
  let lowPowerTimer = 0

  function resetLowPower() {
    clearTimeout(lowPowerTimer)
    lowPowerTimer = 0
    lowPower = false
    gaps = []
    previous = 0
    last = 0
    settled = performance.now()
  }

  // A slow device keeps a still picture and tries again after ten seconds.
  function tripLowPower() {
    lowPower = true
    clearTimeout(lowPowerTimer)
    lowPowerTimer = setTimeout(() => {
      if (document.hidden) return
      resetLowPower()
      refresh()
    }, 10000)
  }

  function tick(now) {
    raf = 0
    if (!moving()) return
    raf = requestAnimationFrame(tick)
    if (now - settled > 3500) {
      gaps = gaps.filter(g => now - g <= 2000)
      const delta = previous ? now - previous : 0
      if (delta > 65 && delta < 250) gaps.push(now)
      if (gaps.length >= 6) {
        tripLowPower()
        paint()
        return
      }
    }
    previous = now
    if (now - last < FRAME - 2) return
    clock += Math.min(0.05, (now - (last || now)) / 1000)
    last = now
    paint()
  }

  function run() {
    if (raf || !moving()) return
    previous = 0
    last = 0
    gaps = []
    settled = performance.now()
    raf = requestAnimationFrame(tick)
  }

  const played = new WeakSet()
  let dust = null
  function syncLogo() {
    const img = [...scope().querySelectorAll('[data-skey-logo]')].find(visible)
    // A resize or rotation moves the logo, so its canvases are built again.
    if (dust && (dust.img !== img || dust.moved())) {
      dust.stop()
      dust = null
    }
    const allowed = level() !== 'reduced' && !contrastOff() && !lowPower
    if (!img || dust) return dust?.allow(allowed)
    if (!img.complete || !img.naturalWidth) {
      img.addEventListener('load', refresh, {once: true})
      return
    }
    dust = createLogoDust(img, () => state.logo)
    dust.allow(allowed)
    if (allowed && !played.has(img)) {
      played.add(img)
      dust.play()
    }
  }

  let previewLayer = null
  function paintPreviews(card) {
    const canvases = [...card.querySelectorAll('[data-fx-preview]')].filter(visible)
    if (!canvases.length) return
    if (!previewLayer || previewLayer.renderer?.lost()) {
      const canvas = document.createElement('canvas')
      previewLayer = {canvas, renderer: createBackgroundRenderer(canvas)}
    }
    const {canvas, renderer} = previewLayer
    if (!renderer) return
    const key = `${state.opacity}|${image ? imageVersion : -1}|${accent}|${surface}|${clock}|${canvases.map(c => `${c.dataset.fxPreview}:${c.clientWidth}x${c.clientHeight}`).join(',')}`
    if (previewLayer.card === card && previewLayer.key === key) return
    previewLayer.card = card
    previewLayer.key = key
    for (const target of canvases) {
      const w = target.clientWidth
      const h = target.clientHeight
      const fx = target.dataset.fxPreview
      renderer.resize(w, h)
      renderer.draw({
        x: 0, y: 0, w, h,
        orbs: [{x: w * 0.2, y: h * 0.42, r: 11, a: 0.95, small: 1}, {x: w * 0.66, y: h * 0.62, r: 44, a: 0.9, small: 0}],
        fx,
        gain: fx === 'none' ? 0.95 : fx === 'blur' ? 0.85 : 0.8,
        opacity: Math.max(0.25, state.opacity),
        image, imageVersion,
        imageAlign: 0.5,
        accent, surface,
        time: clock,
      })
      target.width = canvas.width
      target.height = canvas.height
      target.getContext('2d').drawImage(canvas, 0, 0)
    }
  }

  const settingsCard = () => document.querySelector('.appearance-group-background')

  function syncSettings() {
    const card = settingsCard()
    if (!card) return
    const hasImage = !!state.bgImage
    card.querySelectorAll('[data-fx-effect]').forEach(button => {
      const effect = button.dataset.fxEffect
      const unavailable = hasImage && effect === 'dust'
      const checked = effect === state.effect
      button.disabled = unavailable
      button.setAttribute('aria-checked', String(checked))
      button.tabIndex = checked ? 0 : -1
      if (unavailable) button.title = t('Not available with a background image')
      else button.removeAttribute('title')
    })
    card.querySelectorAll('[data-fx-switch]').forEach(input => {
      const key = input.dataset.fxSwitch
      input.checked = key === 'master' ? state.master : state.places[key]
      input.disabled = key !== 'master' && !state.master
    })
    const range = card.querySelector('[data-fx-opacity]')
    if (Number(range.value) !== state.opacity) range.value = String(state.opacity)
    card.querySelector('[data-fx-opacity-value]').textContent = `${Math.round(state.opacity * 100)}%`
    const thumb = card.querySelector('[data-fx-image-thumb]')
    setHidden(thumb, !hasImage)
    if (hasImage && thumb.getAttribute('src') !== state.bgImage.dataUrl) thumb.src = state.bgImage.dataUrl
    const meta = card.querySelector('[data-fx-image-meta]')
    setHidden(meta, !hasImage)
    meta.textContent = hasImage ? `${state.bgImage.name} · ${state.bgImage.width}×${state.bgImage.height} ${t('px')} · ${state.bgImage.sizeKB} ${t('KB')}` : ''
    setHidden(card.querySelector('[data-fx-image-remove]'), !hasImage)
    const problem = card.querySelector('[data-fx-image-error]')
    setHidden(problem, !error)
    problem.textContent = error ? t(error) : ''
    const note = card.querySelector('[data-fx-motion-note]')
    const motionLevel = level()
    note.textContent = motionLevel === 'expressive' ? ''
      : t(motionLevel === 'full' ? 'Full motion: shapes move on the Launchpad and sign-in only.' : 'Reduced motion: shapes stay still.')
    paintPreviews(card)
  }

  function bindSettings() {
    const card = settingsCard()
    if (!card) return
    card.querySelectorAll('[data-fx-effect]').forEach(button =>
      button.addEventListener('click', () => change({effect: button.dataset.fxEffect})))
    bindRadioKeys?.(card.querySelector('[data-fx-effects]'), '[data-fx-effect]')
    card.querySelectorAll('[data-fx-switch]').forEach(input =>
      input.addEventListener('change', () => {
        const key = input.dataset.fxSwitch
        resetLowPower()
        if (key === 'master') change({master: input.checked})
        else change({places: {...state.places, [key]: input.checked}})
      }))
    const range = card.querySelector('[data-fx-opacity]')
    range.addEventListener('input', () => change({opacity: clampOpacity(range.value)}))
    const file = card.querySelector('[data-fx-image-input]')
    card.querySelector('[data-fx-image-choose]').addEventListener('click', () => {
      file.value = ''
      file.click()
    })
    file.addEventListener('change', () => chooseImage(file.files?.[0]))
    card.querySelector('[data-fx-image-remove]').addEventListener('click', removeImage)
    document.getElementById('appearance-reset')?.addEventListener('click', reset)
    refresh()
  }

  let queued = 0
  function refresh() {
    if (queued) return
    queued = requestAnimationFrame(() => {
      queued = 0
      updateColors()
      paint()
      syncLogo()
      syncSettings()
      run()
    })
  }

  motion?.subscribe(() => {
    resetLowPower()
    refresh()
  })
  new MutationObserver(() => {
    colorsDirty = true
    refresh()
  }).observe(root, {attributes: true, attributeFilter: ['class', 'style', 'lang', 'dir', 'data-theme', 'data-color-mode', 'data-motion', 'data-motion-level']})
  new MutationObserver(records => {
    const card = settingsCard()
    if (records.some(r => !card?.contains(r.target))) refresh()
  }).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class']})
  document.addEventListener('scroll', () => { if (!raf) refresh() }, {capture: true, passive: true})
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    resetLowPower()
    refresh()
  })
  document.addEventListener('change', refresh)
  addEventListener('resize', refresh)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    colorsDirty = true
    refresh()
  })

  loadImage()
  refresh()

  return {bindSettings, syncSettings, refresh}
}
