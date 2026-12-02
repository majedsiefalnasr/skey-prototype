// The dialog frame and the money keypad shared by the point of sale and the
// clearance screen.
import {escapeHtml, icon} from '../../components/collab/fields.js'

export const TOUCH = 'touch:min-h-11'
export const TOUCH_ICON = 'touch:min-h-11 touch:min-w-11'

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
const WIDTHS = {small: 'w-[min(400px,96vw)]', medium: 'w-[min(600px,96vw)]'}

export const createDialogShell = t =>
  function dialogShell({title, subtitle, body, footer, tone = 'default', size = 'small', titleId = 'pos-dialog-title'}) {
    return `<div class="dscrim open fixed inset-0 z-[140] flex items-center justify-center bg-[var(--scrim)] p-4 backdrop-blur-[4px]" data-pos-dialog-scrim>
      <div class="dlg flex ${WIDTHS[size]} flex-col overflow-hidden rounded-xl" role="dialog" aria-modal="true" aria-labelledby="${titleId}" data-tone="${tone}">
        <div class="dhd flex items-start gap-3">
          <div class="min-w-0"><h3 id="${titleId}">${title}</h3>${subtitle ? `<p class="dhd-subtitle">${subtitle}</p>` : ''}</div>
          <button type="button" class="ibtn ms-auto ${TOUCH_ICON}" data-action="dialog-close" aria-label="${escapeHtml(t('Close'))}">${icon('i-x', 15)}</button>
        </div>
        <div class="dlg-inner flex min-h-0 flex-col overflow-auto">
          <div class="dbody grid content-start gap-4 p-4">${body}</div>
          ${footer ? `<div class="dfoot flex flex-wrap items-center gap-2 border-t border-line p-4">${footer}</div>` : ''}
        </div>
      </div>
    </div>`
  }

// 1-2-3 stays left to right in Arabic, like a physical keypad.
export function keypadMarkup(t, action, {decimal = true} = {}) {
  const keys = KEYPAD.map(key =>
    key === '.' && !decimal
      ? '<span aria-hidden="true"></span>'
      : key === 'back'
      ? `<button type="button" class="lbtn out min-h-12 justify-center" data-action="${action}" data-key="back" data-fk="key-back" aria-label="${escapeHtml(t('Delete digit'))}">⌫</button>`
      : `<button type="button" class="lbtn out min-h-12 justify-center text-heading tabular-nums" data-action="${action}" data-key="${key}" data-fk="key-${key}">${key}</button>`
  ).join('')
  return `<div class="grid grid-cols-3 gap-2" dir="ltr" role="group" aria-label="${escapeHtml(t('Keypad'))}">${keys}</div>`
}
