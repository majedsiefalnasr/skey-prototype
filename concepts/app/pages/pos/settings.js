// Point of Sale settings of this device, apart from the administrator's
// point settings. Four sections beside a section list, the one Profile and
// Organization use: how this device is used (the app's input mode, changed in
// Profile, Appearance, and how soon it locks itself), the order menu, the Chef
// display, and what the administrator set, shown read only.
import {escapeHtml, field, selectInput} from '../../components/collab/fields.js'
import {AUTO_LOCK_RANGE, readAutoLockMinutes, saveAutoLockMinutes} from '../../core/auto-lock.js'
import {syncScrollFade} from '../../core/scroll.js'
import {POS_ITEMS, POS_ORDER_TYPES, POS_VAT_RATE} from '../../prototype/fixtures/pos.js'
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
  ['device', 'This device', 'How you work here, and when the screen locks.'],
  ['menu', 'Menu', 'How items look on the order screen.'],
  ['chef', 'Chef display', 'How the kitchen screen behaves on this device.'],
  ['admin', 'Set by the administrator', 'Ask your administrator to change these.'],
]
// The pictures in the two photo choices: the first menu items that have one.
const PREVIEW_ITEMS = POS_ITEMS.filter(item => item.image).slice(0, 3)
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
// The select of Profile, Appearance, as wide as its value.
const SELECT_CLASS =
  'min-h-[32px] min-w-[104px] rounded-lg border border-line bg-surface px-2 py-1.5 font-[inherit] text-subtitle text-ink appearance-none [-webkit-appearance:none] [background-image:url(data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2712%27%20height=%2712%27%20viewBox=%270%200%2012%2012%27%3E%3Cpath%20fill=%27%2344546f%27%20d=%27M2.5%204.5%206%208l3.5-3.5z%27/%3E%3C/svg%3E)] [background-repeat:no-repeat] [background-position:right_8px_center] [background-size:12px] [padding-inline-end:var(--ds-select-arrow-space)] rtl:[background-position:left_8px_center] focus:border-[var(--focus)] focus:outline-none focus:[box-shadow:inset_0_0_0_1px_var(--focus)] touch:min-h-11'

// The section list: the classes of the Organization section list, under this screen's name.
const NAV_CLASS =
  'pos-settings-nav scroll-fade-x sticky [top:0] sm:[top:var(--ds-space-250)] [z-index:2] grid [gap:var(--ds-space-025)] [padding-inline-end:var(--ds-space-150)] [border-inline-end:1px_solid_var(--line)] bg-surface [&_button]:relative [&_button]:[min-height:36px] [&_button]:[padding:var(--ds-space-075)_var(--ds-space-100)] [&_button]:[border:0] [&_button]:rounded-sm [&_button]:text-ink [&_button]:[background:transparent] [&_button]:[font:inherit] [&_button]:text-start [&_button]:[cursor:pointer] [&_button:hover]:bg-[var(--hover-overlay)] [&_button[aria-current=page]]:bg-[var(--accent-soft)] [&_button[aria-current=page]]:text-accent-selected-ink [&_button:focus-visible]:[outline:2px_solid_var(--focus)] [&_button:focus-visible]:[outline-offset:-2px] max-sm:flex max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:[padding-inline-end:0] max-sm:[border-inline-end:0] max-sm:[border-bottom:1px_solid_var(--line)] max-sm:[&_button]:[flex:none] max-sm:[&_button]:rounded-none max-sm:[&_button]:[font-size:13px] max-sm:[&_button]:font-medium max-sm:[&_button]:text-muted max-sm:[&_button]:[border-bottom:2px_solid_transparent] max-sm:[&_button:hover]:text-ink max-sm:[&_button:hover]:bg-[var(--line-2)] max-sm:[&_button[aria-current=page]]:[background:transparent] max-sm:[&_button[aria-current=page]]:text-accent max-sm:[&_button[aria-current=page]]:[border-bottom-color:var(--accent)]'

export function createPosSettings({t, locale, formatCurrency, inputMode, toast, navigate}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  let unsubscribeLocale = null
  let unsubscribeInput = null
  let mounted = false
  let section = 'device'
  const stripSize = new ResizeObserver(entries => entries.forEach(entry => syncScrollFade(entry.target)))

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))

  // The same card a Profile settings section is made of; its rows carry their own
  // padding. A card that is the whole section needs no title of its own.
  const card = (body, title) => `<section class="rec-card overflow-hidden rounded-lg border border-line bg-surface">
    ${title ? `<h3 class="m-0 bg-[var(--line-2)] [padding:var(--ds-space-100)_var(--ds-space-150)] text-body font-bold text-ink" id="pos-card-${title.id}">${esc(t(title.label))}</h3>` : ''}
    <div>${body}</div>
  </section>`

  // A setting: its name and what it does on the start side, its control on the end side.
  const row = ({id, label, hint, control, labelFor}) => `<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line-2 px-3 py-3 last:border-b-0">
    <div class="min-w-0 flex-[1_1_14rem]">
      ${labelFor ? `<label for="${esc(labelFor)}" class="block text-body font-semibold text-ink">${esc(t(label))}</label>` : `<strong class="block text-body font-semibold text-ink" id="${esc(id)}-label">${esc(t(label))}</strong>`}
      ${hint ? `<small class="mt-0.5 block text-small text-muted" id="${esc(id)}-hint">${esc(t(hint))}</small>` : ''}
    </div>
    <div class="flex min-w-0 flex-wrap items-center gap-2">${control}</div>
  </div>`

  // The switch of a switch row in the collaboration screens, without its frame.
  const toggle = ({id, checked, disabled = false}) => `<span class="relative inline-flex h-5 w-[34px] flex-none touch:h-6 touch:w-11">
    <input type="checkbox" role="switch" id="${esc(id)}" name="${esc(id)}" class="peer absolute inset-0 m-0 cursor-pointer opacity-0" aria-labelledby="${esc(id)}-label" aria-describedby="${esc(id)}-hint"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}>
    <span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-colors duration-[120ms] before:absolute before:start-[var(--ds-space-025)] before:top-[var(--ds-space-025)] before:size-4 before:rounded-full before:bg-inverse before:transition-transform before:duration-[120ms] before:content-[''] peer-checked:bg-accent peer-disabled:opacity-50 peer-checked:before:translate-x-[14px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[14px] touch:before:size-5 touch:peer-checked:before:translate-x-5 touch:rtl:peer-checked:before:-translate-x-5"></span>
  </span>`

  // One of the two ways the menu can look, drawn small. The picture is
  // decoration: the radio's name is its label.
  const photoChoice = ({value, label, checked}) => `<label class="appearance-option-card flex cursor-pointer justify-between">
    <span class="grid grid-cols-3 gap-1.5 rounded-md bg-[var(--line-2)] p-2" aria-hidden="true">${PREVIEW_ITEMS.map(
      item => `<span class="min-w-0 overflow-hidden rounded-sm border border-line bg-surface">${value === 'on' ? `<img class="block aspect-[4/3] w-full object-cover" src="${esc(item.image)}" alt="" draggable="false">` : ''}<span class="block truncate px-1.5 pt-1 text-small font-semibold text-ink">${esc(t(item.name))}</span><span class="block truncate px-1.5 pb-1 text-small text-muted tabular-nums">${esc(formatCurrency(item.price))}</span></span>`
    ).join('')}</span>
    <span class="flex items-center gap-2 px-1 pb-1 text-body font-semibold text-ink"><input type="radio" class="m-0 accent-[var(--accent)] ${FOCUS_RING}" id="pos-item-images-${value}" name="pos-item-images" value="${value}"${checked ? ' checked' : ''}>${esc(t(label))}</span>
  </label>`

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
        extra: {'aria-describedby': 'pos-auto-lock-hint', class: SELECT_CLASS},
      }),
    })
    const keys = SHORTCUTS.map(
      ([key, label]) => `<div class="flex items-center justify-between gap-3 border-e border-line-2 px-3 py-3 last:border-e-0 max-lg:border-e-0 max-lg:border-b max-lg:last:border-b-0"><span class="text-body text-ink">${esc(t(label))}</span><kbd class="rounded-sm border border-line bg-surface px-1.5 text-small font-semibold text-ink">${key}</kbd></div>`
    ).join('')
    // A phone has no keyboard to take them.
    const shortcuts = card(`<div class="grid grid-cols-3 max-lg:grid-cols-1">${keys}</div>`, {id: 'shortcuts', label: 'Keyboard shortcuts'})
    return `${card(input + lock)}<div class="max-sm:hidden">${shortcuts}</div>`
  }

  function menuSection() {
    const images = readItemImages()
    const choices = `<div class="grid grid-cols-2 gap-2 p-3 max-sm:grid-cols-1" role="radiogroup" aria-labelledby="pos-card-images" aria-describedby="pos-item-images-hint">
      ${photoChoice({value: 'on', label: 'With photos', checked: images})}${photoChoice({value: 'off', label: 'Names only', checked: !images})}
    </div>
    <p class="m-0 px-3 pb-3 text-small text-muted" id="pos-item-images-hint">${esc(t('Shows a photo on each item. Items without a photo show their initials.'))}</p>`
    const detail = row({
      id: 'pos-item-detail-images',
      label: 'Show images in item details',
      hint: images ? 'Shows the photo in the item dialog.' : 'Needs “Show item images” to be on.',
      control: toggle({id: 'pos-item-detail-images', checked: readItemDetailImages(), disabled: !images}),
    })
    return card(choices, {id: 'images', label: 'Show item images'}) + card(detail)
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
    return card(rows)
  }

  function adminSection() {
    const types = POS_ORDER_TYPES.map(
      type => `<li class="chip inline-flex h-6 items-center rounded-sm bg-[var(--line-2)] px-2 text-small font-medium text-ink">${esc(t(type.label))}</li>`
    ).join('')
    return card(`<dl class="m-0 grid grid-cols-[minmax(120px,180px)_minmax(0,1fr)] gap-x-4 gap-y-3 p-3 max-sm:grid-cols-1 max-sm:gap-y-1">
      <dt class="text-body text-muted">${esc(t('VAT rate'))}</dt><dd class="m-0 text-body font-semibold text-ink max-sm:mb-2">${Math.round(POS_VAT_RATE * 100)}%</dd>
      <dt class="text-body text-muted">${esc(t('Order types'))}</dt><dd class="m-0"><ul class="m-0 flex list-none flex-wrap gap-1 p-0">${types}</ul></dd>
    </dl>`)
  }

  function render(focusSection = false) {
    const nav = SECTIONS.map(
      ([key, title]) => `<button type="button" id="pos-settings-tab-${key}" data-pos-settings-section="${key}" aria-controls="pos-settings-section-${key}"${key === section ? ' aria-current="page"' : ''}>${esc(t(title))}</button>`
    ).join('')
    const body = {device: deviceSection, menu: menuSection, chef: chefSection, admin: adminSection}[section]()
    const [, title, lead] = SECTIONS.find(([key]) => key === section)
    root.innerHTML = `<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
        <div class="l min-w-0 flex-[1_1_20rem]">
          <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('POS Settings'))}</span></nav>
          <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('POS Settings'))}</h1></div>
          <p class="mt-0.5 text-body text-muted">${esc(t('Settings of this device. Point setup stays with the administrator.'))}</p>
        </div>
      </div>
      <div class="grid [grid-template-columns:minmax(180px,_240px)_minmax(0,_1fr)] items-start gap-5 max-sm:[grid-template-columns:minmax(0,_1fr)] max-sm:gap-3">
        <nav class="${NAV_CLASS}" aria-label="${esc(t('Settings sections'))}">${nav}</nav>
        <div class="min-w-0 max-w-[720px]" id="pos-settings-section-${section}" role="region" aria-labelledby="pos-settings-tab-${section}">
          <h2 class="m-0 text-title font-semibold text-ink">${esc(t(title))}</h2>
          <p class="mb-3 mt-1 text-body text-muted">${esc(t(lead))}</p>
          <div class="grid gap-3">${body}</div>
        </div>
      </div>`
    if (focusSection) root.querySelector(`[data-pos-settings-section="${section}"]`)?.focus()
    // On a phone the sections are a strip that scrolls: keep the current one in
    // sight, and fade the edge that has more.
    const strip = root.querySelector('.pos-settings-nav')
    stripSize.disconnect()
    stripSize.observe(strip)
    strip.querySelector('[aria-current]').scrollIntoView({block: 'nearest', inline: 'nearest'})
    syncScrollFade(strip)
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-action="appearance"]')) return navigate('profile', {section: 'appearance'})
    const tab = event.target.closest('[data-pos-settings-section]')
    if (!tab || tab.dataset.posSettingsSection === section) return
    section = tab.dataset.posSettingsSection
    render(true)
  })
  root.addEventListener('scroll', event => event.target.matches?.('.pos-settings-nav') && syncScrollFade(event.target), {capture: true, passive: true})
  root.addEventListener('change', event => {
    const {id, name, checked, value} = event.target
    if (id === 'pos-auto-lock') {
      const minutes = saveAutoLockMinutes(value)
      toast({tone: 'ok', title: 'Auto-lock saved', body: tr('Locks after {count} idle minutes.', {count: minutes})})
    } else if (name === 'pos-item-images') {
      saveItemImages(value === 'on')
      toast({tone: 'ok', title: 'Saved', body: t(value === 'on' ? 'Item images are on.' : 'Item images are off.')})
      render()
      root.querySelector(`#${id}`)?.focus()
    } else if (id === 'pos-item-detail-images') {
      saveItemDetailImages(checked)
      toast({tone: 'ok', title: 'Saved', body: t(checked ? 'Item images are on.' : 'Item images are off.')})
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
    stripSize.disconnect()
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
