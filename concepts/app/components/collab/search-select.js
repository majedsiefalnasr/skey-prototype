// A select you can type in: one value out of a list, found by typing part of
// its label or of a second line of detail (a customer's name or mobile).
// It is a combobox with a list popup: Arrow keys move through the matches,
// Enter picks, Escape closes and puts the chosen label back. It reports the
// pick as a `search-select:pick` event with `{id, value}`, so a screen that
// re-renders its markup binds once on a parent with `bindSearchSelect`.
import {uiLocale} from '../../core/locale.js'
import {escapeHtml} from './fields.js'

const {t} = uiLocale

// "0100 123-4567" and "0100123 4567" are the same mobile, Arabic digits read
// as Latin ones; case is ignored.
export const normalize = text =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[\s\-().+]/g, '')

/** The options whose label, detail or extra search text contain the query.
 *  An empty query keeps them all. */
export function matchOptions(options, query) {
  const wanted = normalize(query)
  if (!wanted) return options
  return options.filter(option => normalize(`${option.label} ${option.detail ?? ''} ${option.search ?? ''}`).includes(wanted))
}

/** Markup of the control. `options` are `{value, label, detail?, search?}`
 *  with labels already translated. `label` names the control when the field
 *  around it does not (the `for` of a field label still points at the input). */
export function searchSelect({id, value, options, placeholder = 'Search by name or mobile', empty = 'No match'}) {
  const chosen = options.find(option => String(option.value) === String(value)) ?? options[0]
  const key = escapeHtml(id)
  const items = options
    .map(
      (option, index) =>
        `<li role="option" id="${key}-option-${index}" class="flex min-h-8 cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1 text-body text-ink touch:min-h-11 aria-selected:font-semibold data-[active]:bg-[var(--line-2)]" data-value="${escapeHtml(option.value)}" data-label="${escapeHtml(option.label)}" data-index="${index}" aria-selected="${option === chosen}"><span class="min-w-0 truncate">${escapeHtml(option.label)}</span>${option.detail ? `<span class="flex-none text-small text-muted tabular-nums" dir="ltr">${escapeHtml(option.detail)}</span>` : ''}</li>`
    )
    .join('')
  return `<div class="relative" data-search-select>
    <input type="text" id="${key}" name="${key}" role="combobox" class="pe-8" autocomplete="off" spellcheck="false" dir="auto" aria-expanded="false" aria-autocomplete="list" aria-controls="${key}-list" placeholder="${escapeHtml(t(placeholder))}" value="${escapeHtml(chosen?.label ?? '')}" data-value="${escapeHtml(chosen?.value ?? '')}" data-label="${escapeHtml(chosen?.label ?? '')}">
    <svg class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted" width="12" height="12" aria-hidden="true"><use href="#i-caret"></use></svg>
    <ul id="${key}-list" role="listbox" popover="manual" class="search-select-list" aria-label="${escapeHtml(t(placeholder))}">${items}<li role="presentation" class="px-2 py-2 text-body text-muted" data-empty hidden>${escapeHtml(t(empty))}</li></ul>
  </div>`
}

const hostOf = node => node?.closest?.('[data-search-select]')
const optionsOf = host => [...host.querySelectorAll('[role="option"]')]
const shownOf = host => optionsOf(host).filter(option => !option.hidden)

function setActive(host, option) {
  const input = host.querySelector('input')
  for (const other of optionsOf(host)) other.toggleAttribute('data-active', other === option)
  if (option) {
    input.setAttribute('aria-activedescendant', option.id)
    // Only the list scrolls: scrollIntoView would also move the panel behind it.
    const list = option.parentElement
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight
  } else input.removeAttribute('aria-activedescendant')
}

function filter(host, query) {
  const input = host.querySelector('input')
  const options = optionsOf(host).map(option => ({option, label: option.dataset.label, detail: option.querySelector('[dir]')?.textContent}))
  const keep = new Set(matchOptions(options, query).map(entry => entry.option))
  for (const {option} of options) option.hidden = !keep.has(option)
  host.querySelector('[data-empty]').hidden = keep.size > 0
  setActive(host, shownOf(host)[0])
  return input
}

// Under the field, or over it when there is no room below.
function place(host) {
  const input = host.querySelector('input')
  const list = host.querySelector('[role="listbox"]')
  const box = input.getBoundingClientRect()
  const below = window.innerHeight - box.bottom - 12
  const above = box.top - 12
  const up = below < 160 && above > below
  Object.assign(list.style, {
    left: `${box.left}px`,
    width: `${box.width}px`,
    maxHeight: `${Math.max(120, Math.min(288, up ? above : below))}px`,
    top: up ? 'auto' : `${box.bottom + 4}px`,
    bottom: up ? `${window.innerHeight - box.top + 4}px` : 'auto',
  })
}

function open(host) {
  const input = host.querySelector('input')
  const list = host.querySelector('[role="listbox"]')
  if (input.getAttribute('aria-expanded') === 'true') return
  for (const option of optionsOf(host)) option.hidden = false
  host.querySelector('[data-empty]').hidden = true
  list.showPopover()
  place(host)
  input.setAttribute('aria-expanded', 'true')
  setActive(host, optionsOf(host).find(option => option.getAttribute('aria-selected') === 'true') ?? shownOf(host)[0])
}

function close(host, {restore = true} = {}) {
  const input = host.querySelector('input')
  const list = host.querySelector('[role="listbox"]')
  if (input.getAttribute('aria-expanded') !== 'true') return
  list.hidePopover()
  input.setAttribute('aria-expanded', 'false')
  setActive(host, null)
  if (restore) input.value = input.dataset.label
}

function pick(host, option) {
  const input = host.querySelector('input')
  input.dataset.value = option.dataset.value
  input.dataset.label = option.dataset.label
  input.value = option.dataset.label
  for (const other of optionsOf(host)) other.setAttribute('aria-selected', String(other === option))
  close(host, {restore: false})
  input.dispatchEvent(new CustomEvent('search-select:pick', {bubbles: true, detail: {id: input.id, value: option.dataset.value}}))
}

/** Wires every `searchSelect` inside `root`, now and after it re-renders.
 *  Returns the function that removes the listeners. */
export function bindSearchSelect(root) {
  const controller = new AbortController()
  const {signal} = controller
  const openHosts = () => [...root.querySelectorAll('[data-search-select]')].filter(host => host.querySelector('input').getAttribute('aria-expanded') === 'true')

  root.addEventListener(
    'click',
    event => {
      const host = hostOf(event.target)
      if (!host) return
      const option = event.target.closest('[role="option"]')
      if (option) return pick(host, option)
      if (event.target.closest('input')) {
        open(host)
        if (event.target.matches(':focus')) event.target.select()
      }
    },
    {signal}
  )
  // A press on the list must not take the focus from the input.
  root.addEventListener('mousedown', event => event.target.closest('[role="listbox"]') && event.preventDefault(), {signal})
  root.addEventListener(
    'input',
    event => {
      const host = hostOf(event.target)
      if (!host || !event.target.matches('input')) return
      open(host)
      filter(host, event.target.value)
      place(host)
    },
    {signal}
  )
  root.addEventListener(
    'keydown',
    event => {
      const host = hostOf(event.target)
      if (!host || !event.target.matches('input') || event.ctrlKey || event.metaKey) return
      const isOpen = event.target.getAttribute('aria-expanded') === 'true'
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        event.stopPropagation()
        if (!isOpen) return open(host)
        const shown = shownOf(host)
        if (!shown.length) return
        const at = shown.findIndex(option => option.hasAttribute('data-active'))
        setActive(host, shown[(at + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length])
      } else if (event.key === 'Enter' && isOpen) {
        event.preventDefault()
        event.stopPropagation()
        const active = host.querySelector('[role="option"][data-active]')
        if (active) pick(host, active)
      } else if (event.key === 'Escape' && isOpen) {
        event.preventDefault()
        event.stopPropagation()
        close(host)
      }
    },
    {signal}
  )
  root.addEventListener(
    'focusout',
    event => {
      const host = hostOf(event.target)
      if (host && !host.contains(event.relatedTarget)) close(host)
    },
    {signal}
  )
  // The list is fixed to the screen, so scrolling or resizing moves it back
  // under its field (the browser itself scrolls a focused field into view).
  const follow = event => {
    if (event.target.closest?.('[role="listbox"]')) return
    for (const host of openHosts()) place(host)
  }
  document.addEventListener('scroll', follow, {capture: true, passive: true, signal})
  window.addEventListener('resize', follow, {passive: true, signal})
  return () => controller.abort()
}
