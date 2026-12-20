import {normalizeHexColor, deriveAccentPair} from '../core/appearance.js'
import {uiLocale} from '../core/locale.js'
import {createMessageFade} from '../core/state-fade.js'

/** Owns appearance controls state and its DOM bindings.
 *
 * The demo-bar controls (`#theme`, `#high-contrast`, `#content-layout`,
 * `#density`, `#interface-scale`, `#launchpad`, `#input-style`,
 * `#section-style` — Category A) live in the permanent prototype chrome and
 * exist at boot, so their lookups and listeners are wired eagerly below at
 * construction time.
 *
 * The profile page's Appearance section controls (Category B — custom
 * accent color, reset button, font family, the section's own interface
 * scale/high-contrast/launchpad mirrors, theme/layout/density card grids)
 * live in markup that `pages/profile/sections.js`'s
 * `renderAppearanceSectionFields()` only renders once the profile page's
 * `render()` runs, which happens lazily on first `activate()` — i.e. not at
 * app boot. Looking those up or binding listeners to them eagerly would hit
 * `null` at boot and crash. Instead, Category B lookups and listener
 * attachment are deferred into `bindAppearanceSection()`, called by the
 * profile page's `render()` after that markup exists — mirroring the
 * `createSecurityDialogs(...)`/`bind()` pattern in
 * `pages/profile/security-dialogs.js`. `bindAppearanceSection()` re-queries
 * `document` fresh each call (rather than capturing references once) so it
 * stays safe if ever invoked more than once. `syncAppearanceControls()` is
 * only ever called after the profile page has rendered (see
 * `pages/profile/profile.js`'s `render()`), so it also looks up Category B
 * elements fresh rather than relying on construction-time references. */
export function createAppearanceControls({createAppearance, setLaunchpadEnabled, inputMode, motion} = {}) {
  const preferenceKey = 'skey-appearance-preferences'
  let preferences = {}
  try { preferences = JSON.parse(localStorage.getItem(preferenceKey) || '{}') || {} } catch {}
  if (typeof preferences !== 'object' || Array.isArray(preferences)) preferences = {}
  let fontChoice = 'system'
  const persistPreferences = () => {
    try { localStorage.setItem(preferenceKey, JSON.stringify({font: fontChoice, accent: appearanceAccentState})) } catch {}
  }
  const interfaceScaleSelect = document.getElementById('interface-scale')
  const scaleOptions = ['90', '100', '110', '125']
  const fontFamilies = {
    system: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    Inter: 'Inter, ui-sans-serif, system-ui, sans-serif',
    Roboto: 'Roboto, ui-sans-serif, system-ui, sans-serif',
    'Open Sans': '"Open Sans", ui-sans-serif, system-ui, sans-serif',
    Poppins: 'Poppins, ui-sans-serif, system-ui, sans-serif',
    Montserrat: 'Montserrat, ui-sans-serif, system-ui, sans-serif',
  }
  const fontStylesheets = {
    Inter: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
    Roboto: 'https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap',
    'Open Sans': 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700&display=swap',
    Poppins: 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap',
    Montserrat: 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap',
  }

  function loadFont(value) {
    const href = fontStylesheets[value]
    if (!href || document.querySelector(`link[data-app-font="${value}"]`)) return

    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = href
    link.dataset.appFont = value
    document.head.append(link)
  }

  function applyFontFamily(value) {
    fontChoice = Object.hasOwn(fontFamilies, value) ? value : 'system'
    const fontFamily = fontFamilies[fontChoice]
    loadFont(value)
    document.documentElement.style.setProperty('--app-font-family', fontFamily)
    document.body.style.fontFamily = fontFamily
    persistPreferences()
  }

  function applyInterfaceScale(value) {
    const scale = scaleOptions.includes(String(value)) ? String(value) : '100'
    document.documentElement.style.setProperty('--ui-scale', Number(scale) / 100)
  }

  function syncInterfaceScaleControl(value = interfaceScaleSelect.value) {
    const appearanceInterfaceScale = document.getElementById('appearance-interface-scale')
    const appearanceScaleValue = document.getElementById('appearance-scale-value')
    if (!appearanceInterfaceScale || !appearanceScaleValue) return
    const scale = scaleOptions.includes(String(value)) ? String(value) : '100'
    const index = scaleOptions.indexOf(scale)
    const progress = index / (scaleOptions.length - 1)
    appearanceInterfaceScale.value = String(index)
    appearanceScaleValue.textContent = `${scale}%`
    appearanceInterfaceScale.style.setProperty('--appearance-scale-progress', `${progress * 100}%`)
    const thumbOffset = 10 + progress * Math.max(0, appearanceInterfaceScale.clientWidth - 20)
    appearanceScaleValue.style.setProperty('--appearance-scale-thumb-offset', `${thumbOffset}px`)
  }

  const appearanceAccentState = {
    kind: 'preset',
    light: '#1868DB',
    dark: '#669DF1',
    seed: '#1868DB',
  }

  const savedAccent = preferences.accent
  if (savedAccent && ['preset', 'custom'].includes(savedAccent.kind) && normalizeHexColor(savedAccent.seed) && normalizeHexColor(savedAccent.light) && normalizeHexColor(savedAccent.dark)) {
    Object.assign(appearanceAccentState, {kind: savedAccent.kind, seed: normalizeHexColor(savedAccent.seed), light: normalizeHexColor(savedAccent.light), dark: normalizeHexColor(savedAccent.dark)})
  }
  applyFontFamily(preferences.font)

  const accentErrorFades = new WeakMap()
  const fadeAccentError = (node, message) => {
    if (!node) return
    let fade = accentErrorFades.get(node)
    if (!fade) {
      fade = createMessageFade()
      accentErrorFades.set(node, fade)
    }
    fade('accent', node, message)
  }

  function clearCustomAccentError() {
    const appearanceCustomHex = document.getElementById('appearance-custom-hex')
    const appearanceCustomError = document.getElementById('appearance-custom-error')
    if (!appearanceCustomHex || !appearanceCustomError) return
    appearanceCustomHex.removeAttribute('aria-invalid')
    appearanceCustomError.textContent = ''
    fadeAccentError(appearanceCustomError, '')
  }

  function commitCustomAccent(value) {
    const appearanceCustomHex = document.getElementById('appearance-custom-hex')
    const appearanceCustomError = document.getElementById('appearance-custom-error')
    const seed = normalizeHexColor(value)
    if (!seed) {
      if (appearanceCustomHex) appearanceCustomHex.setAttribute('aria-invalid', 'true')
      if (appearanceCustomError) {
        appearanceCustomError.textContent = uiLocale.t('Enter a 3- or 6-digit hex color.')
        fadeAccentError(appearanceCustomError, 'Enter a 3- or 6-digit hex color.')
      }
      return false
    }
    const pair = deriveAccentPair(seed)
    Object.assign(appearanceAccentState, {kind: 'custom', seed, ...pair})
    clearCustomAccentError()
    applyAppearanceAccent()
    syncAppearanceControls()
    return true
  }

  function syncAppearanceChoices(selector, dataKey, selectedValue) {
    document.querySelectorAll(selector).forEach(card => {
      const selected = card.dataset[dataKey] === selectedValue
      card.setAttribute('aria-checked', String(selected))
      card.tabIndex = selected ? 0 : -1
    })
  }

  function syncAppearanceControls() {
    const appearanceCustomColor = document.getElementById('appearance-custom-color')
    const appearanceCustomHex = document.getElementById('appearance-custom-hex')
    const appearanceCustomGroup = document.querySelector('[data-custom-accent]')
    const appearanceHighContrast = document.getElementById('appearance-high-contrast')
    const appearanceLaunchpad = document.getElementById('appearance-launchpad')
    const appearanceFontFamily = document.getElementById('appearance-font-family')

    const isDark = document.documentElement.dataset.colorMode === 'dark'
    document.querySelectorAll('.accent-swatch').forEach((swatch, index) => {
      const hex = isDark ? swatch.dataset.accentDark : swatch.dataset.accent
      swatch.style.setProperty('--sw', hex)
      const selected =
        appearanceAccentState.kind === 'preset' &&
        swatch.dataset.accent.toUpperCase() === appearanceAccentState.light
      swatch.setAttribute(
        'aria-checked',
        String(selected)
      )
      swatch.tabIndex = selected || (appearanceAccentState.kind === 'custom' && index === 0) ? 0 : -1
    })
    if (appearanceCustomColor) appearanceCustomColor.value = appearanceAccentState.seed.toLowerCase()
    if (appearanceCustomHex && !appearanceCustomHex.hasAttribute('aria-invalid')) {
      appearanceCustomHex.value = appearanceAccentState.seed
    }
    if (appearanceCustomGroup) {
      appearanceCustomGroup.style.setProperty('--custom-accent', appearanceAccentState.seed)
      appearanceCustomGroup.dataset.selected = String(appearanceAccentState.kind === 'custom')
    }
    syncAppearanceChoices('[data-appearance-theme]', 'appearanceTheme', themeSelect.value)
    syncAppearanceChoices(
      '[data-appearance-layout]',
      'appearanceLayout',
      document.getElementById('content-layout').value
    )
    syncAppearanceChoices(
      '[data-appearance-density]',
      'appearanceDensity',
      document.getElementById('density').value
    )
    syncAppearanceChoices(
      '[data-appearance-card-style]',
      'appearanceCardStyle',
      document.getElementById('section-style').value
    )
    syncAppearanceChoices(
      '[data-appearance-input-style]',
      'appearanceInputStyle',
      document.getElementById('input-style').value
    )
    syncInterfaceScaleControl()
    syncInputModeControl()
    syncMotionControl()
    if (appearanceHighContrast) appearanceHighContrast.checked = highContrastToggle.checked
    if (appearanceLaunchpad) appearanceLaunchpad.checked = document.getElementById('launchpad').checked
    if (appearanceFontFamily) appearanceFontFamily.value = fontChoice
  }

  function syncInputModeControl() {
    if (!inputMode) return
    const locked = inputMode.locked
    syncAppearanceChoices(
      '[data-appearance-input-mode]',
      'appearanceInputMode',
      locked ? 'touch' : inputMode.preference
    )
    document.querySelectorAll('[data-appearance-input-mode]').forEach(card => {
      card.disabled = locked && card.dataset.appearanceInputMode !== 'touch'
    })
    document.querySelectorAll('[data-automatic-input-mode]').forEach(note => {
      note.hidden = note.dataset.automaticInputMode !== inputMode.automatic
    })
    const lockedNote = document.querySelector('[data-input-mode-locked]')
    if (lockedNote) lockedNote.hidden = !locked
  }
  inputMode?.subscribe(() => syncInputModeControl())

  function syncMotionControl() {
    if (!motion) return
    syncAppearanceChoices('[data-appearance-motion]', 'appearanceMotion', motion.preference)
    document.querySelectorAll('[data-automatic-motion]').forEach(note => {
      note.hidden = note.dataset.automaticMotion !== motion.automatic
    })
    document.querySelectorAll('[data-motion-fallback]').forEach(note => {
      note.hidden = !motion.fallback
    })
  }
  motion?.subscribe(() => syncMotionControl())

  function bindAppearanceRadioKeys(group, selector) {
    if (!group) return
    group.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
      const current = e.target.closest(selector)
      if (!current) return
      e.preventDefault()
      const items = [...group.querySelectorAll(selector)].filter(item => !item.disabled)
      const direction = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1
      const next = items[(items.indexOf(current) + direction + items.length) % items.length]
      next.focus()
      next.click()
    })
  }

  // Binds the profile page's Appearance section controls (Category B).
  // Looks up every element fresh from `document` each call, since the
  // section's markup is (re)created by `renderAppearanceSectionFields()`
  // and doesn't exist at construction time — only once the profile page's
  // `render()` has run. Safe to call more than once: it never mutates
  // module-level state that would double up, and re-querying `document`
  // means a repeat call simply rebinds against whatever markup currently
  // exists.
  function bindAppearanceSection() {
    const appearanceCustomColor = document.getElementById('appearance-custom-color')
    const appearanceCustomHex = document.getElementById('appearance-custom-hex')
    const appearanceInterfaceScale = document.getElementById('appearance-interface-scale')
    const appearanceHighContrast = document.getElementById('appearance-high-contrast')
    const appearanceLaunchpad = document.getElementById('appearance-launchpad')
    const appearanceReset = document.getElementById('appearance-reset')
    const appearanceFontFamily = document.getElementById('appearance-font-family')

    document.querySelectorAll('.accent-swatch').forEach(swatch =>
      swatch.addEventListener('click', () => {
        Object.assign(appearanceAccentState, {
          kind: 'preset',
          seed: swatch.dataset.accent.toUpperCase(),
          light: swatch.dataset.accent.toUpperCase(),
          dark: swatch.dataset.accentDark.toUpperCase(),
        })
        clearCustomAccentError()
        applyAppearanceAccent()
        syncAppearanceControls()
      })
    )

    appearanceCustomColor?.addEventListener('input', e => commitCustomAccent(e.target.value))

    appearanceCustomHex?.addEventListener('change', e => commitCustomAccent(e.target.value))

    appearanceCustomHex?.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        commitCustomAccent(e.currentTarget.value)
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.currentTarget.value = appearanceAccentState.seed
        clearCustomAccentError()
      }
    })

    document.querySelectorAll('[data-appearance-theme]').forEach(card =>
      card.addEventListener('click', () => {
        themeSelect.value = card.dataset.appearanceTheme
        themeSelect.dispatchEvent(new Event('change'))
        syncAppearanceControls()
      })
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-theme-grid'),
      '[data-appearance-theme]'
    )

    bindAppearanceRadioKeys(
      document.querySelector('.accent-swatches'),
      '.accent-swatch[role="radio"]'
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-layout-grid'),
      '[data-appearance-layout]'
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-density-grid'),
      '[data-appearance-density]'
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-card-style-grid'),
      '[data-appearance-card-style]'
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-input-style-grid'),
      '[data-appearance-input-style]'
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-input-mode-grid'),
      '[data-appearance-input-mode]'
    )

    document.querySelectorAll('[data-appearance-input-mode]').forEach(card =>
      card.addEventListener('click', () => inputMode?.setPreference(card.dataset.appearanceInputMode))
    )

    bindAppearanceRadioKeys(
      document.querySelector('.appearance-motion-grid'),
      '[data-appearance-motion]'
    )

    document.querySelectorAll('[data-appearance-motion]').forEach(card =>
      card.addEventListener('click', () => motion?.setPreference(card.dataset.appearanceMotion))
    )

    document.querySelectorAll('[data-appearance-layout]').forEach(card =>
      card.addEventListener('click', () => {
        const layoutSelect = document.getElementById('content-layout')
        layoutSelect.value = card.dataset.appearanceLayout
        layoutSelect.dispatchEvent(new Event('change'))
        syncAppearanceControls()
      })
    )

    document.querySelectorAll('[data-appearance-density]').forEach(card =>
      card.addEventListener('click', () => {
        const densitySelect = document.getElementById('density')
        densitySelect.value = card.dataset.appearanceDensity
        densitySelect.dispatchEvent(new Event('change'))
        syncAppearanceControls()
      })
    )

    document.querySelectorAll('[data-appearance-card-style]').forEach(card =>
      card.addEventListener('click', () => {
        const sectionStyleSelect = document.getElementById('section-style')
        sectionStyleSelect.value = card.dataset.appearanceCardStyle
        sectionStyleSelect.dispatchEvent(new Event('change'))
        syncAppearanceControls()
      })
    )

    document.querySelectorAll('[data-appearance-input-style]').forEach(card =>
      card.addEventListener('click', () => {
        const inputStyleSelect = document.getElementById('input-style')
        inputStyleSelect.value = card.dataset.appearanceInputStyle
        inputStyleSelect.dispatchEvent(new Event('change'))
        syncAppearanceControls()
      })
    )

    appearanceInterfaceScale?.addEventListener('input', event => {
      const scale = scaleOptions[Number(event.target.value)] || '100'
      interfaceScaleSelect.value = scale
      interfaceScaleSelect.dispatchEvent(new Event('change'))
      syncInterfaceScaleControl(scale)
    })

    appearanceHighContrast?.addEventListener('change', e => {
      highContrastToggle.checked = e.target.checked
      highContrastToggle.dispatchEvent(new Event('change'))
      syncAppearanceControls()
    })

    appearanceLaunchpad?.addEventListener('change', e => {
      const launchpad = document.getElementById('launchpad')
      launchpad.checked = e.target.checked
      launchpad.dispatchEvent(new Event('change'))
      syncAppearanceControls()
    })

    appearanceReset?.addEventListener('click', () => {
      Object.assign(appearanceAccentState, {
        kind: 'preset',
        light: '#1868DB',
        dark: '#669DF1',
        seed: '#1868DB',
      })
      clearCustomAccentError()
      themeSelect.value = 'system'
      highContrastToggle.checked = systemContrastQuery.matches
      const layoutSelect = document.getElementById('content-layout')
      const densitySelect = document.getElementById('density')
      const sectionStyleSelect = document.getElementById('section-style')
      const inputStyleSelect = document.getElementById('input-style')
      layoutSelect.value = 'fluid'
      densitySelect.value = 'default'
      sectionStyleSelect.value = 'standard'
      inputStyleSelect.value = 'default'
      document.getElementById('launchpad').checked = true
      interfaceScaleSelect.value = '100'
      const resetFontFamily = document.getElementById('appearance-font-family')
      if (resetFontFamily) resetFontFamily.value = 'system'
      applyFontFamily('system')
      inputMode?.setPreference('auto')
      motion?.setPreference('auto')
      themeSelect.dispatchEvent(new Event('change'))
      highContrastToggle.dispatchEvent(new Event('change'))
      layoutSelect.dispatchEvent(new Event('change'))
      densitySelect.dispatchEvent(new Event('change'))
      sectionStyleSelect.dispatchEvent(new Event('change'))
      inputStyleSelect.dispatchEvent(new Event('change'))
      interfaceScaleSelect.dispatchEvent(new Event('change'))
      document.getElementById('launchpad').dispatchEvent(new Event('change'))
      syncAppearanceControls()
    })

    appearanceFontFamily?.addEventListener('change', event => applyFontFamily(event.target.value))
  }

  const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)')

  const systemContrastQuery = window.matchMedia('(prefers-contrast: more)')

  const highContrastToggle = document.getElementById('high-contrast')

  let onRefreshCharts = () => {}

  const appearance = createAppearance({
    root: document.documentElement,
    readControls: () => ({mode: document.getElementById('theme')?.value, highContrast: document.getElementById('high-contrast')?.checked}),
    onChange: () => onRefreshCharts(),
  })

  function applyTheme(requestedMode) {
    appearance.apply({
      mode: requestedMode,
      highContrast: highContrastToggle.checked,
      accentLight: appearanceAccentState.light,
      accentDark: appearanceAccentState.dark,
    })
  }

  function applyAppearanceAccent() {
    persistPreferences()
    appearance.apply({
      accentLight: appearanceAccentState.light,
      accentDark: appearanceAccentState.dark,
    })
  }

  let dataListChartRefreshReady = false

  const themeSelect = document.getElementById('theme')

  themeSelect.addEventListener('change', e => applyTheme(e.target.value))

  highContrastToggle.addEventListener('change', () => applyTheme(themeSelect.value))

  document.getElementById('launchpad').addEventListener('change', event => {
    setLaunchpadEnabled?.(event.target.checked)
    syncAppearanceControls()
  })

  const syncSystemTheme = () => {
    if (themeSelect.value === 'system') applyTheme('system')
  }

  systemThemeQuery.addEventListener('change', syncSystemTheme)

  systemContrastQuery.addEventListener('change', () => {
    highContrastToggle.checked = systemContrastQuery.matches
    applyTheme(themeSelect.value)
  })

  highContrastToggle.checked = systemContrastQuery.matches

  applyTheme(document.getElementById('theme').value)

  const applyDensity = value => {
    document.body.classList.toggle('density-compact', value === 'compact')
    document.body.classList.remove('density-comfortable')
  }
  const densitySelect = document.getElementById('density')
  densitySelect.addEventListener('change', e => applyDensity(e.target.value))
  applyDensity(document.getElementById('density').value)

  interfaceScaleSelect.addEventListener('change', e => applyInterfaceScale(e.target.value))
  applyInterfaceScale(interfaceScaleSelect.value)

  const applyContentLayout = value => {
    document.body.classList.toggle('layout-boxed', value === 'boxed')
  }
  const contentLayoutSelect = document.getElementById('content-layout')
  contentLayoutSelect.addEventListener('change', e => applyContentLayout(e.target.value))
  applyContentLayout(document.getElementById('content-layout').value)

  const applyInputStyle = value => {
    document.body.classList.remove('style-floated', 'style-inline')
    if (value === 'floated' || value === 'inline') document.body.classList.add(`style-${value}`)
  }
  const inputStyleSelect = document.getElementById('input-style')
  inputStyleSelect.addEventListener('change', e => applyInputStyle(e.target.value))
  applyInputStyle(inputStyleSelect.value)

  const applySectionStyle = value => {
    document.body.classList.toggle('cards-fieldset', value === 'fieldset')
  }
  const sectionStyleSelect = document.getElementById('section-style')
  sectionStyleSelect.addEventListener('change', e => applySectionStyle(e.target.value))
  applySectionStyle(sectionStyleSelect.value)

  return {
    onRefreshCharts,
    setOnRefreshCharts: value => { onRefreshCharts = value },
    appearance,
    getDataListChartRefreshReady: () => dataListChartRefreshReady,
    setDataListChartRefreshReady: value => { dataListChartRefreshReady = value },
    bindAppearanceSection,
    syncAppearanceControls,
  }
}
