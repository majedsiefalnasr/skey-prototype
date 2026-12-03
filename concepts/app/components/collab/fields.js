import {uiLocale} from '../../core/locale.js'
const {t} = uiLocale
// Form + toolbar building blocks shared by the collaboration screens.
// The field look is the same `rec-field` treatment the Customers dialogs
// use (bordered 6px/8px controls, accent-line hover, accent-soft focus
// ring, RTL-aware select arrow), so every editor shares one form framework.
import {encodeHtml} from '../../core/locale.js'

export const escapeHtml = encodeHtml

export const FIELD_CLASS =
  'rec-field grid content-start gap-1 [&>label]:text-xs [&>label]:text-muted [&_input:not([type=checkbox]):not([type=radio])]:w-full [&_input:not([type=checkbox]):not([type=radio])]:[height:34px] [&_input:not([type=checkbox]):not([type=radio])]:[padding:var(--ds-space-075)_var(--ds-space-100)] [&_input:not([type=checkbox]):not([type=radio])]:[border:1px_solid_var(--line)] [&_input]:rounded-md [&_input]:[font:inherit] [&_input]:text-ink [&_input]:bg-surface [&_select]:w-full [&_select]:[height:34px] [&_select]:[padding:var(--ds-space-075)_var(--ds-select-arrow-space)_var(--ds-space-075)_var(--ds-space-100)] [&_select]:[border:1px_solid_var(--line)] [&_select]:rounded-md [&_select]:[font:inherit] [&_select]:text-ink [&_select]:bg-surface [&_select]:[appearance:none] [&_select]:[background-image:url(data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2712%27%20height=%2712%27%20viewBox=%270%200%2012%2012%27%3E%3Cpath%20fill=%27%2344546f%27%20d=%27M2.5%204.5%206%208l3.5-3.5z%27/%3E%3C/svg%3E)] [&_select]:[background-repeat:no-repeat] [&_select]:[background-position:right_8px_center] [&_select]:[background-size:12px] [[dir=rtl]_&_select]:[padding:var(--ds-space-075)_var(--ds-space-100)_var(--ds-space-075)_var(--ds-select-arrow-space)] [[dir=rtl]_&_select]:[background-position:left_8px_center] [&_textarea]:w-full [&_textarea]:[padding:var(--ds-space-075)_var(--ds-space-100)] [&_textarea]:[border:1px_solid_var(--line)] [&_textarea]:rounded-md [&_textarea]:[font:inherit] [&_textarea]:text-ink [&_textarea]:bg-surface [&_textarea]:[resize:vertical] [&_:is(input,select,textarea):hover]:[border-color:var(--accent-line)] [&_:is(input,select,textarea):focus-visible]:[outline:none] [&_:is(input,select,textarea):focus-visible]:[box-shadow:inset_0_0_0_1px_var(--focus)] [&_:is(input,select,textarea):focus-visible]:[border-color:var(--focus)] [&_input:not([type=checkbox]):not([type=radio]):focus-visible]:[border-color:var(--focus)] [&_[aria-invalid=true]]:[border-color:var(--danger)]!'

export const GRID_CLASS = 'grid grid-cols-1 gap-3 sm:grid-cols-2'
export const SECTION_TITLE_CLASS = 'mb-2 text-xs font-semibold uppercase tracking-[.04em] text-faint'
export const ERROR_CLASS = 'text-xs text-[color:var(--danger)]'
export const HINT_CLASS = 'text-xs text-muted'
export const CHIP_CLASS =
  'inline-flex items-center gap-1 rounded-full bg-[var(--line-2)] px-2 py-0.5 text-xs text-ink'
/** Read-only record view: a definition list of label/value rows, the
 *  panel's view mode counterpart to the editor grid. */
export const VIEW_LIST_CLASS = 'm-0 grid grid-cols-[minmax(88px,auto)_minmax(0,1fr)] items-baseline gap-x-4 gap-y-3 text-sm'
export const VIEW_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-[.04em] text-faint'

/** One read-only row; `valueHtml` is trusted (already escaped or built
 *  from the icon/chip helpers above). */
export const viewRow = (label, valueHtml) =>
  `<dt class="${VIEW_LABEL_CLASS}">${escapeHtml(t(label))}</dt><dd class="m-0 min-w-0 text-ink [overflow-wrap:anywhere]">${valueHtml}</dd>`

/** Context that deserves attention in both record views and editors, as
 *  compact flags. Only signals the panel header does not already carry
 *  belong here. */
export const recordHighlights = items => {
  const tones = {danger: 'bg-[var(--danger-soft-bg)] text-[var(--danger)]', accent: 'bg-[var(--accent-soft)] text-accent-selected-ink', muted: 'bg-[var(--line-2)] text-muted'}
  return items.length ? `<div class="mb-4 flex flex-wrap gap-1.5" role="status" data-record-highlights>${items.map(({label, tone = 'accent', iconName = 'i-info'}) => `<span class="inline-flex min-h-7 items-center gap-1.5 rounded-md px-2 py-1 text-body font-semibold ${tones[tone] || tones.accent}">${icon(iconName, 14)}${escapeHtml(t(label))}</span>`).join('')}</div>` : ''
}

const attrs = map =>
  Object.entries(map)
    .filter(([, value]) => value !== undefined && value !== false && value !== null)
    .map(([key, value]) => (value === true ? ` ${key}` : ` ${key}="${escapeHtml(value)}"`))
    .join('')

/** A labelled field wrapper; `control` is trusted markup built by the
 *  helpers below. `wide` spans both grid columns. */
export function field({id, label, required = false, control, hint = '', wide = false}) {
  const mark = required ? ' <span aria-hidden="true" class="text-[color:var(--danger)]">*</span>' : ''
  return `<div class="${FIELD_CLASS}${wide ? ' sm:col-span-2' : ''}" data-field="${escapeHtml(id)}">
    <label for="${escapeHtml(id)}">${escapeHtml(t(label))}${mark}</label>${control}
    ${hint ? `<p class="${HINT_CLASS}" id="${escapeHtml(id)}-hint">${escapeHtml(t(hint))}</p>` : ''}
    <p class="${ERROR_CLASS}" id="${escapeHtml(id)}-error" hidden></p>
  </div>`
}

export const textInput = ({id, value = '', required = false, type = 'text', placeholder, describedBy, extra = {}}) =>
  `<input${attrs({id, name: id, type, value, required, placeholder, dir: type === 'text' ? 'auto' : undefined, 'aria-describedby': describedBy, ...extra})}>`

export const selectInput = ({id, value = '', options, extra = {}}) =>
  `<select${attrs({id, name: id, ...extra})}>${options
    .map(([optionValue, label]) => `<option value="${escapeHtml(optionValue)}"${String(optionValue) === String(value) ? ' selected' : ''}>${escapeHtml(t(label))}</option>`)
    .join('')}</select>`

export const textarea = ({id, value = '', rows = 4, placeholder}) =>
  `<textarea${attrs({id, name: id, rows, placeholder, dir: 'auto'})}>${escapeHtml(value)}</textarea>`

/** Atlassian-style switch. The real checkbox stays in the DOM — so it can be
 *  checked, labelled and collected by the panel — and the `peer` styling
 *  does the rest; the same pattern the Profile appearance toggles use. Every
 *  boolean control on the collaboration screens is one of these. */
export const switchInput = ({id, label, checked = false} = {}) =>
  `<label class="inline-flex min-h-8 items-center gap-2 text-body text-ink" for="${escapeHtml(id)}">
    <span class="switch relative inline-flex h-[var(--ds-switch-height)] w-[var(--ds-switch-width)] flex-none">
      <input type="checkbox" role="switch" id="${escapeHtml(id)}" name="${escapeHtml(id)}" class="peer absolute inset-0 m-0 cursor-pointer opacity-0"${checked ? ' checked' : ''}>
      <span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-[background] duration-[120ms] before:absolute before:start-0.5 before:top-0.5 before:size-[var(--ds-switch-thumb-size)] before:rounded-full before:bg-inverse before:transition-[translate] before:duration-[120ms] before:content-[''] peer-checked:bg-accent peer-checked:before:translate-x-[var(--ds-switch-thumb-travel)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[var(--ds-switch-thumb-travel)]"></span>
    </span> ${escapeHtml(t(label))}
  </label>`

export const switchRow = ({id, label, checked = false} = {}) =>
  `<label class="flex w-full min-h-[38px] cursor-pointer items-center justify-between gap-4 rounded-md border border-line bg-surface px-3 py-1.5 hover:border-[var(--accent-line)] focus-within:border-[var(--focus)] focus-within:[box-shadow:inset_0_0_0_1px_var(--focus)]" for="${escapeHtml(id)}">
    <span class="text-body font-normal text-ink">${escapeHtml(t(label))}</span>
    <span class="relative inline-flex h-5 w-[34px] flex-none">
      <input type="checkbox" role="switch" id="${escapeHtml(id)}" name="${escapeHtml(id)}" class="peer absolute inset-0 m-0 cursor-pointer opacity-0"${checked ? ' checked' : ''}>
      <span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-colors duration-[120ms] before:absolute before:start-[var(--ds-space-025)] before:top-[var(--ds-space-025)] before:size-4 before:rounded-full before:bg-inverse before:transition-transform before:duration-[120ms] before:content-[''] peer-checked:bg-accent peer-checked:before:translate-x-[14px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[14px]"></span>
    </span>
  </label>`

/** Show/clear an inline error under a field built with field(). */
export function setFieldError(root, id, message) {
  const control = root.querySelector(`#${CSS.escape(id)}`)
  const error = root.querySelector(`#${CSS.escape(id)}-error`)
  if (!control || !error) return
  error.textContent = t(message) || ''
  error.hidden = !message
  if (message) {
    control.setAttribute('aria-invalid', 'true')
    control.setAttribute('aria-describedby', `${id}-error`)
  } else {
    control.removeAttribute('aria-invalid')
    control.removeAttribute('aria-describedby')
  }
}

export const icon = (name, size = 14) =>
  `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#${name}"/></svg>`

/* ---------- toolbar pieces ---------- */
/* One control box for every toolbar input on the collaboration screens —
   the same 32px height, border, radius and type the rest of the app's
   toolbars use. Selects swap the browser's arrow for the same drawn one
   `rec-field` uses, so a toolbar select and a form select are one control. */
const CONTROL_BASE =
  'min-h-8 rounded-md border border-line bg-surface py-1 text-body text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]'
const SELECT_SKIN =
  '[appearance:none] [background-image:url(data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2712%27%20height=%2712%27%20viewBox=%270%200%2012%2012%27%3E%3Cpath%20fill=%27%2344546f%27%20d=%27M2.5%204.5%206%208l3.5-3.5z%27/%3E%3C/svg%3E)] [background-repeat:no-repeat] [background-position:right_8px_center] [background-size:12px] rtl:[background-position:left_8px_center]'

export const TOOLBAR_CONTROL_CLASS = `${CONTROL_BASE} ps-2 pe-2`
export const SELECT_CONTROL_CLASS = `${CONTROL_BASE} h-8 ps-2 pe-[var(--ds-select-arrow-space)] ${SELECT_SKIN}`

export const searchBox = ({id, label, value = ''}) =>
  `<label class="flex min-h-8 min-w-[160px] flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2 text-faint sm:max-w-[240px] focus-within:border-[var(--focus)] focus-within:[box-shadow:inset_0_0_0_1px_var(--focus)]" for="${id}">${icon('i-search', 13)}<input type="search" id="${id}" class="min-w-0 flex-1 border-0 bg-transparent py-1 text-body text-ink outline-none" placeholder="${escapeHtml(t(label))}" aria-label="${escapeHtml(t(label))}" value="${escapeHtml(value)}" autocomplete="off"></label>`

export const toolbarSelect = ({id, label, value, options}) =>
  `<label class="inline-flex items-center gap-1.5 text-xs text-muted" for="${id}">${escapeHtml(t(label))} ${selectInput({id, value, options, extra: {class: SELECT_CONTROL_CLASS}})}</label>`

/** A hairline between toolbar groups, the same rule the message action row
 *  uses. Hidden from assistive tech: it separates, it isn't content. */
export const TOOLBAR_SEP = '<span class="mx-1 h-5 w-px flex-none bg-line" aria-hidden="true"></span>'

export const toolbarToggle = ({id, label, checked}) => switchInput({id, label, checked})

/** A pressed-state filter chip for the toolbar row: reads as a filter you
 *  toggle on/off (not a form control), announces its state through
 *  aria-pressed, and only spends accent color while it is on. */
export const toolbarChip = ({id, label, pressed, iconName}) =>
  `<button type="button" id="${escapeHtml(id)}" aria-pressed="${pressed}" class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-2 text-body font-medium text-muted hover:bg-[var(--line-2)] hover:text-ink aria-pressed:border-[var(--accent-line)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-accent-selected-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]">${iconName ? icon(iconName, 12) : ''}<span>${escapeHtml(t(label))}</span></button>`

/** Segmented view switch. Buttons carry aria-pressed so the current view
 *  is announced, not just colored, and each view names itself with an icon
 *  plus its label. */
export const segmented = ({label, views, current, dataAttr = 'data-view-switch'}) =>
  `<div class="inline-flex overflow-hidden rounded-md border border-line" role="group" aria-label="${escapeHtml(t(label))}" ${dataAttr}>${views
    .map(([id, text, iconName]) =>
      `<button type="button" data-value="${escapeHtml(id)}" aria-pressed="${id === current}" class="inline-flex min-h-8 items-center gap-1.5 border-0 border-e border-line bg-surface px-2 text-body font-medium text-ink last:border-e-0 hover:bg-[var(--line-2)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-accent-selected-ink focus-visible:relative focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus)]">${iconName ? icon(iconName, 14) : ''}<span>${escapeHtml(t(text))}</span></button>`
    )
    .join('')}</div>`

export const emptyState = ({iconName = 'i-info', title, body = '', action = ''}) =>
  `<div class="mx-auto my-10 grid max-w-[420px] justify-items-center gap-1.5 text-center" data-empty>
    <span class="grid size-9 place-items-center rounded-full bg-[var(--line-2)] text-muted">${icon(iconName, 16)}</span>
    <h3 class="text-sm font-semibold text-ink">${escapeHtml(t(title))}</h3>
    ${body ? `<p class="text-body text-muted">${escapeHtml(t(body))}</p>` : ''}
    ${action ? `<div class="mt-3">${action}</div>` : ''}
  </div>`

/** Information section message: a tinted note that explains the section
 *  it sits in. With `i18n`, `title` and `body` are catalog keys that are
 *  translated now and again on a language switch (data-i18n); without it
 *  they are text the caller already translated. `attrs` adds hook
 *  attributes; `className` adds layout classes such as a margin. */
export const sectionMessage = ({title = '', body, iconName = 'i-help', i18n = false, attrs = '', className = ''}) => {
  const text = (value, tag, classes) =>
    `<${tag} class="${classes}"${i18n ? ` data-i18n="${escapeHtml(value)}"` : ''}>${escapeHtml(i18n ? t(value) : value)}</${tag}>`
  return `<aside role="note"${attrs ? ` ${attrs}` : ''} class="flex items-start gap-3 rounded-md bg-[var(--info-soft-bg)] p-3 text-ink${className ? ` ${className}` : ''}"><span class="mt-0.5 flex size-6 flex-none items-center justify-center text-[var(--info-soft-ink)]">${icon(iconName, 17)}</span><div class="min-w-0">${title ? text(title, 'strong', 'block text-body font-semibold') : ''}${text(body, 'p', title ? 'mt-1 mb-0 text-xs leading-5 text-muted' : 'm-0 text-body')}</div></aside>`
}

export const TABLE_CLASS =
  'w-full border-collapse text-body [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:text-xs [&_th]:font-semibold [&_th]:text-muted [&_td]:border-b [&_td]:border-[var(--line-2)] [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_tbody_tr:hover]:bg-[var(--hover-overlay)]'
export const ROW_BUTTON_CLASS =
  'border-0 bg-transparent p-0 text-start font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] [overflow-wrap:anywhere]'
