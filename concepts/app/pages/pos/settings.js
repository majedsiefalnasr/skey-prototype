// Point of Sale settings of this device, apart from the administrator's
// point settings. Three sections beside a section list, the one Profile and
// Organization use: how this device is used (the app's input mode, changed in
// Profile, Appearance, and how soon it locks itself), the Chef display, and
// what the administrator set, shown read only.
import {escapeHtml, field, selectInput} from '../../components/collab/fields.js'
import {AUTO_LOCK_RANGE, readAutoLockMinutes, saveAutoLockMinutes} from '../../core/auto-lock.js'
import {intlLocale} from '../../core/locale.js'
import {POS_ORDER_TYPES, POS_VAT_RATE} from '../../prototype/fixtures/pos.js'
import {readChefFullscreen, readChefSound, saveChefFullscreen, saveChefSound} from './chef-preferences.js'
import {readItemDetailImages, readItemImages, saveItemDetailImages, saveItemImages} from './menu-preferences.js'

const ROOT_CLASS = 'pos-settings-view flex min-h-0 flex-1 flex-col gap-3 pb-4'
const MINUTES = Array.from({length: AUTO_LOCK_RANGE.max - AUTO_LOCK_RANGE.min + 1}, (_, index) => AUTO_LOCK_RANGE.min + index)
const MODE_NAMES = {touch: 'Touch', pointer: 'Mouse and keyboard'}
const SHORTCUTS = [
  ['F2', 'Search the menu'],
  ['F12', 'Pay the order'],
  ['Enter', 'Add the first match'],
]
const SECTIONS = [
  ['device', 'This device'],
  ['menu', 'Menu'],
  ['chef', 'Chef display'],
  ['admin', 'Set by the administrator'],
]
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

// The section list: the classes of the Organization section list, under this screen's name.
const NAV_CLASS =
  'pos-settings-nav sticky [top:0] sm:[top:var(--ds-space-250)] [z-index:2] grid [gap:var(--ds-space-025)] [padding-inline-end:var(--ds-space-150)] [border-inline-end:1px_solid_var(--line)] bg-surface [&_button]:relative [&_button]:[min-height:36px] [&_button]:[padding:var(--ds-space-075)_var(--ds-space-100)] [&_button]:[border:0] [&_button]:rounded-sm [&_button]:text-ink [&_button]:[background:transparent] [&_button]:[font:inherit] [&_button]:text-start [&_button]:[cursor:pointer] [&_button:hover]:bg-[var(--hover-overlay)] [&_button[aria-current=page]]:bg-[var(--accent-soft)] [&_button[aria-current=page]]:text-accent-selected-ink [&_button:focus-visible]:[outline:2px_solid_var(--focus)] [&_button:focus-visible]:[outline-offset:-2px] max-sm:flex max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:[padding-inline-end:0] max-sm:[border-inline-end:0] max-sm:[border-bottom:1px_solid_var(--line)] max-sm:[&_button]:[flex:none] max-sm:[&_button]:rounded-none max-sm:[&_button]:[font-size:13px] max-sm:[&_button]:font-medium max-sm:[&_button]:text-muted max-sm:[&_button]:[border-bottom:2px_solid_transparent] max-sm:[&_button:hover]:text-ink max-sm:[&_button:hover]:bg-[var(--line-2)] max-sm:[&_button[aria-current=page]]:[background:transparent] max-sm:[&_button[aria-current=page]]:text-accent max-sm:[&_button[aria-current=page]]:[border-bottom-color:var(--accent)]'

export function createPosSettings({t, locale, inputMode, toast, navigate}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  let unsubscribeLocale = null
  let unsubscribeInput = null
  let mounted = false
  let section = 'device'

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))

  // The same card a Profile settings section is made of; its rows carry their own padding.
  const card = (title, rows) => `<section class="rec-card overflow-hidden rounded-lg border border-line bg-surface" aria-label="${esc(t(title))}">
    <h2 class="m-0 bg-[var(--line-2)] [padding:var(--ds-space-100)_var(--ds-space-150)] text-body font-bold text-ink">${esc(t(title))}</h2>
    <div>${rows}</div>
  </section>`

  // A setting: its name and what it does on the start side, its control on the end side.
  const row = ({id, label, hint, control, labelFor}) => `<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line-2 px-3 py-3 last:border-b-0">
    <div class="min-w-0 flex-[1_1_14rem]">
      ${labelFor ? `<label for="${esc(labelFor)}" class="block text-body font-semibold text-ink">${esc(t(label))}</label>` : `<strong class="block text-body font-semibold text-ink" id="${esc(id)}-label">${esc(t(label))}</strong>`}
      ${hint ? `<small class="mt-0.5 block text-small text-muted" id="${esc(id)}-hint">${esc(t(hint))}</small>` : ''}
    </div>
    <div class="flex flex-none flex-wrap items-center gap-2">${control}</div>
  </div>`

  // The switch of a switch row in the collaboration screens, without its frame.
  const toggle = ({id, checked, disabled = false}) => `<span class="relative inline-flex h-5 w-[34px] flex-none touch:h-6 touch:w-11">
    <input type="checkbox" role="switch" id="${esc(id)}" name="${esc(id)}" class="peer absolute inset-0 m-0 cursor-pointer opacity-0" aria-labelledby="${esc(id)}-label" aria-describedby="${esc(id)}-hint"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}>
    <span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-colors duration-[120ms] before:absolute before:start-[var(--ds-space-025)] before:top-[var(--ds-space-025)] before:size-4 before:rounded-full before:bg-inverse before:transition-transform before:duration-[120ms] before:content-[''] peer-checked:bg-accent peer-disabled:opacity-50 peer-checked:before:translate-x-[14px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[14px] touch:before:size-5 touch:peer-checked:before:translate-x-5 touch:rtl:peer-checked:before:-translate-x-5"></span>
  </span>`

  const readOnly = value => `<span class="text-body text-ink" dir="auto">${esc(value)}</span><span class="badge gray">${esc(t('Read only'))}</span>`

  function deviceSection() {
    const mode = t(MODE_NAMES[inputMode.mode])
    const current = inputMode.preference === 'auto' && !inputMode.locked ? tr('{mode} (automatic)', {mode}) : mode
    const input = row({
      id: 'pos-input-mode',
      label: 'Input mode',
      hint: 'Used across the whole app on this device.',
      control: `<span class="text-body text-muted">${esc(current)}</span><button type="button" class="lbtn out ${FOCUS_RING} touch:min-h-11" data-action="appearance">${esc(t('Change in Appearance'))}</button>`,
    })
    const lock = row({
      id: 'pos-auto-lock',
      label: 'Lock after idle minutes',
      hint: 'Applies inside the Point of Sale and while a shift is open. A warning shows 30 seconds before.',
      labelFor: 'pos-auto-lock',
      control: selectInput({
        id: 'pos-auto-lock',
        value: String(readAutoLockMinutes()),
        options: MINUTES.map(value => [String(value), tr('{count} min', {count: value})]),
        extra: {'aria-describedby': 'pos-auto-lock-hint'},
      }),
    })
    const keys = SHORTCUTS.map(
      ([key, label]) => `<div class="flex items-center justify-between gap-3 border-b border-line-2 px-3 py-2 last:border-b-0"><span class="text-body text-ink">${esc(t(label))}</span><kbd class="rounded-sm border border-line bg-surface px-1.5 text-small font-semibold text-ink">${key}</kbd></div>`
    ).join('')
    return `<div class="grid gap-3">${card('This device', input + lock)}${card('Keyboard shortcuts', keys)}</div>`
  }

  function menuSection() {
    const images = readItemImages()
    const rows = [
      row({
        id: 'pos-item-images',
        label: 'Show item images',
        hint: 'Shows a photo on each item. Items without a photo show their initials.',
        control: toggle({id: 'pos-item-images', checked: images}),
      }),
      row({
        id: 'pos-item-detail-images',
        label: 'Show images in item details',
        hint: images ? 'Shows the photo in the item dialog.' : 'Needs “Show item images” to be on.',
        control: toggle({id: 'pos-item-detail-images', checked: readItemDetailImages(), disabled: !images}),
      }),
    ].join('')
    return card('Menu', rows)
  }

  function chefSection() {
    const rows = [
      row({
        id: 'pos-chef-sound',
        label: 'Sound alerts',
        hint: 'Play a sound when a new order arrives.',
        control: toggle({id: 'pos-chef-sound', checked: readChefSound()}),
      }),
      row({
        id: 'pos-chef-fullscreen',
        label: 'Open in full screen',
        hint: 'Start the Chef display in full screen on this device.',
        control: toggle({id: 'pos-chef-fullscreen', checked: readChefFullscreen()}),
      }),
    ].join('')
    return card('Chef display', rows)
  }

  function adminSection() {
    const list = new Intl.ListFormat(intlLocale(locale.getLocale?.()), {style: 'narrow', type: 'unit'})
    const rows = [
      row({id: 'pos-vat', label: 'VAT rate', control: readOnly(`${Math.round(POS_VAT_RATE * 100)}%`)}),
      row({id: 'pos-order-types', label: 'Order types', control: readOnly(list.format(POS_ORDER_TYPES.map(type => t(type.label))))}),
    ].join('')
    return `<div class="grid gap-3">${card('Set by the administrator', rows)}<p class="m-0 text-small text-muted">${esc(t('Ask your administrator to change these.'))}</p></div>`
  }

  function render(focusSection = false) {
    const nav = SECTIONS.map(
      ([key, title]) => `<button type="button" id="pos-settings-tab-${key}" data-pos-settings-section="${key}" aria-controls="pos-settings-section-${key}"${key === section ? ' aria-current="page"' : ''}>${esc(t(title))}</button>`
    ).join('')
    const body = {device: deviceSection, menu: menuSection, chef: chefSection, admin: adminSection}[section]()
    root.innerHTML = `<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
        <div class="l min-w-0 flex-[1_1_20rem]">
          <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('POS Settings'))}</span></nav>
          <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('POS Settings'))}</h1></div>
          <p class="mt-0.5 text-body text-muted">${esc(t('Settings of this device. Point setup stays with the administrator.'))}</p>
        </div>
      </div>
      <div class="grid [grid-template-columns:minmax(180px,_240px)_minmax(0,_1fr)] items-start gap-5 max-sm:[grid-template-columns:minmax(0,_1fr)] max-sm:gap-3">
        <nav class="${NAV_CLASS}" aria-label="${esc(t('Settings sections'))}">${nav}</nav>
        <div class="min-w-0 max-w-[720px]" id="pos-settings-section-${section}" role="region" aria-labelledby="pos-settings-tab-${section}">${body}</div>
      </div>`
    if (focusSection) root.querySelector(`[data-pos-settings-section="${section}"]`)?.focus()
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-action="appearance"]')) return navigate('profile', {section: 'appearance'})
    const tab = event.target.closest('[data-pos-settings-section]')
    if (!tab || tab.dataset.posSettingsSection === section) return
    section = tab.dataset.posSettingsSection
    render(true)
  })
  root.addEventListener('change', event => {
    const {id, checked, value} = event.target
    if (id === 'pos-auto-lock') {
      const minutes = saveAutoLockMinutes(value)
      toast({tone: 'ok', title: 'Auto-lock saved', body: tr('Locks after {count} idle minutes.', {count: minutes})})
    } else if (id === 'pos-item-images' || id === 'pos-item-detail-images') {
      if (id === 'pos-item-images') saveItemImages(checked)
      else saveItemDetailImages(checked)
      toast({tone: 'ok', title: 'Saved', body: t(checked ? 'Item images are on.' : 'Item images are off.')})
      if (id === 'pos-item-images') {
        render()
        root.querySelector('#pos-item-images')?.focus()
      }
    } else if (id === 'pos-chef-sound') {
      saveChefSound(checked)
      toast({tone: 'ok', title: 'Saved', body: t(checked ? 'Sound alerts are on.' : 'Sound alerts are off.')})
    } else if (id === 'pos-chef-fullscreen') {
      saveChefFullscreen(checked)
      toast({tone: 'ok', title: 'Saved', body: t(checked ? 'The Chef display opens in full screen.' : 'The Chef display opens in a window.')})
    }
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
        unsubscribeLocale = locale.subscribe(() => render())
        unsubscribeInput = inputMode.subscribe(() => render())
      }
      mounted = true
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
