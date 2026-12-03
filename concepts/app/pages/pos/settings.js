// Point of Sale settings of this device, apart from the administrator's
// point settings: how this device is used (the app's input mode, changed in
// Profile, Appearance) and how soon it locks itself.
import {escapeHtml, field, selectInput} from '../../components/collab/fields.js'
import {AUTO_LOCK_RANGE, readAutoLockMinutes, saveAutoLockMinutes} from '../../core/auto-lock.js'

const ROOT_CLASS = 'pos-settings-view flex min-h-0 flex-1 flex-col gap-3 pb-4'
const MINUTES = Array.from({length: AUTO_LOCK_RANGE.max - AUTO_LOCK_RANGE.min + 1}, (_, index) => AUTO_LOCK_RANGE.min + index)
const MODE_NAMES = {touch: 'Touch', pointer: 'Mouse and keyboard'}

export function createPosSettings({t, locale, inputMode, toast, navigate}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  let unsubscribeLocale = null
  let unsubscribeInput = null
  let mounted = false

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))

  // The same card a Profile settings section is made of.
  const card = (title, body) => `<section class="rec-card overflow-hidden rounded-lg border border-line bg-surface" aria-label="${esc(t(title))}">
    <h2 class="m-0 bg-[var(--line-2)] [padding:var(--ds-space-100)_var(--ds-space-150)] text-body font-bold text-ink">${esc(t(title))}</h2>
    <div class="[padding:var(--ds-space-150)]">${body}</div>
  </section>`

  function render() {
    const mode = t(MODE_NAMES[inputMode.mode])
    const current = inputMode.preference === 'auto' && !inputMode.locked ? tr('{mode} (automatic)', {mode}) : mode
    const input = `<div class="flex flex-wrap items-center justify-between gap-3">
      <span class="min-w-0"><strong class="block text-body-lg text-ink">${esc(current)}</strong><small class="block text-xs text-muted">${esc(t('Used across the whole app on this device.'))}</small></span>
      <button type="button" class="lbtn out" data-action="appearance">${esc(t('Change in Appearance'))}</button>
    </div>`
    const minutes = readAutoLockMinutes()
    const lock = `<div class="max-w-[240px]">${field({
      id: 'pos-auto-lock',
      label: 'Lock after idle minutes',
      hint: 'Applies inside the Point of Sale and while a shift is open. A warning shows 30 seconds before.',
      control: selectInput({id: 'pos-auto-lock', value: String(minutes), options: MINUTES.map(value => [String(value), String(value)]), extra: {'aria-describedby': 'pos-auto-lock-hint'}}),
    })}</div>`
    root.innerHTML = `<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
        <div class="l min-w-0 flex-[1_1_20rem]">
          <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('POS Settings'))}</span></nav>
          <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('POS Settings'))}</h1></div>
          <p class="mt-0.5 text-body text-muted">${esc(t('Settings of this device. Point setup stays with the administrator.'))}</p>
        </div>
      </div>
      <div class="grid max-w-[720px] gap-3">${card('Input mode', input)}${card('Screen lock', lock)}</div>`
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-action="appearance"]')) navigate('profile', {section: 'appearance'})
  })
  root.addEventListener('change', event => {
    if (event.target.id !== 'pos-auto-lock') return
    const minutes = saveAutoLockMinutes(event.target.value)
    toast({tone: 'ok', title: 'Auto-lock saved', body: tr('Locks after {count} idle minutes.', {count: minutes})})
  })

  function deactivate() {
    if (!mounted) return
    unsubscribeLocale?.()
    unsubscribeInput?.()
    mounted = false
    root.remove()
  }

  return {
    id: 'pos-settings',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      if (!root.isConnected) document.querySelector('.page-content').append(root)
      root.hidden = false
      if (!mounted) {
        unsubscribeLocale = locale.subscribe(render)
        unsubscribeInput = inputMode.subscribe(render)
      }
      mounted = true
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
