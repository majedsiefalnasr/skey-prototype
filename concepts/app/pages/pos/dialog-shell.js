// The dialog frame and the money keypad shared by the point of sale and the
// clearance screen. The frame carries the same classes as the shared dialogs
// (print settings, log out, profile): scrim at z-[130] with
// --ds-space-300 padding, `.dlg` capped at 90vh. The shared focus facility
// (components/dialog/dialog.js) traps focus, closes with Escape and returns
// focus for it, through the trapFocus and releaseFocus the callers pass in.
import {escapeHtml, icon, setFieldError} from '../../components/collab/fields.js'

export const TOUCH = 'touch:min-h-11'
export const TOUCH_ICON = 'touch:min-h-11 touch:min-w-11'

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
const WIDTHS = {small: 'dlg-w-small', medium: 'dlg-w-medium'}

export const createDialogShell = t =>
  // `thumb` is a small picture before the title; `hero` is a banner between the
  // header and the body. Both are decoration: the caller marks them aria-hidden.
  function dialogShell({title, subtitle, body, footer, tone = 'default', size = 'small', titleId = 'pos-dialog-title', thumb = '', hero = ''}) {
    return `<div class="dscrim open fixed [inset:0] [background:var(--scrim)] backdrop-blur-[4px] [z-index:130] flex items-center justify-center [padding:var(--ds-space-300)]" data-pos-dialog-scrim>
      <div class="dlg ${WIDTHS[size]} rounded-xl overflow-hidden flex flex-col [max-height:90vh]" role="dialog" aria-modal="true" aria-labelledby="${titleId}" data-tone="${tone}">
        <div class="dhd flex items-start gap-3">
          ${thumb}
          <div class="min-w-0"><h3 id="${titleId}">${title}</h3>${subtitle ? `<p class="dhd-subtitle">${subtitle}</p>` : ''}</div>
          <button type="button" class="ibtn ms-auto ${TOUCH_ICON}" data-action="dialog-close" aria-label="${escapeHtml(t('Close'))}">${icon('i-x', 15)}</button>
        </div>
        ${hero}
        <div class="dlg-inner flex min-h-0 flex-col overflow-auto">
          <div class="dbody grid content-start gap-4 p-4">${body}</div>
          ${footer ? `<div class="dfoot flex flex-wrap items-center gap-2 border-t border-line p-4">${footer}</div>` : ''}
        </div>
      </div>
    </div>`
  }

// Redraw the open dialog in `host` with new markup, in place: it keeps its place in the focus
// stack, and focus stays where the user had it (a language change is made from the topbar,
// so focus is usually outside the dialog and must not be pulled in).
export function redrawDialogIn(host, markup, trapFocus) {
  const old = host.querySelector('.dlg')
  const active = document.activeElement
  const inside = Boolean(old?.contains(active))
  const entered = [...(old?.querySelectorAll('input[id], textarea[id], select[id]') ?? [])].map(el => [el.id, el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value])
  const errors = [...(old?.querySelectorAll('[id$="-error"][data-message]') ?? [])].map(el => [el.id.slice(0, -'-error'.length), el.dataset.message])
  // The same control again: by id, by name and value (a radio or checkbox), or by action and key (a keypad key).
  const selector = !inside
    ? null
    : active.id
      ? `#${CSS.escape(active.id)}`
      : active.name && active.value
        ? `[name="${CSS.escape(active.name)}"][value="${CSS.escape(active.value)}"]`
        : active.dataset?.action
          ? `[data-action="${active.dataset.action}"]${active.dataset.key ? `[data-key="${CSS.escape(active.dataset.key)}"]` : ''}`
          : null
  host.innerHTML = markup
  const box = host.querySelector('.dlg')
  trapFocus?.(box, old)
  // What the user typed survives: the markup is the same, only its words change.
  for (const [id, value] of entered) {
    const el = box.querySelector(`#${CSS.escape(id)}`)
    if (!el) continue
    if (typeof value === 'boolean') el.checked = value
    else el.value = value
  }
  // A message shown before the change shows again, in the new language.
  for (const [id, message] of errors) setFieldError(box, id, message)
  if (inside) (box.querySelector(selector || '[data-action="dialog-close"]') || box).focus()
}

// 1-2-3 stays left to right in Arabic, like a physical keypad.
export function keypadMarkup(t, action, {decimal = true} = {}) {
  const keys = KEYPAD.map(key =>
    key === '.' && !decimal
      ? '<span aria-hidden="true"></span>'
      : key === 'back'
      ? `<button type="button" class="lbtn out lg justify-center" data-action="${action}" data-key="back" data-fk="key-back" aria-label="${escapeHtml(t('Delete digit'))}">⌫</button>`
      : `<button type="button" class="lbtn out lg justify-center text-heading tabular-nums" data-action="${action}" data-key="${key}" data-fk="key-${key}">${key}</button>`
  ).join('')
  return `<div class="grid grid-cols-3 gap-2" dir="ltr" role="group" aria-label="${escapeHtml(t('Keypad'))}">${keys}</div>`
}
