// One label and value pair in a POS data-list card, as a definition list item.
// The value is escaped unless `html` is set, for a value that is already markup.
// `dash` shows an em dash for an empty value; `truncate` cuts a long value instead of wrapping it.
import {encodeHtml, uiLocale} from '../../core/locale.js'

export function posCardFact(label, value, {wide = false, truncate = false, dash = false, html = false} = {}) {
  const shown = dash ? value || '—' : value
  const content = html ? shown : encodeHtml(shown)
  const wrap = truncate ? 'truncate ' : ''
  const tail = truncate ? '' : ' [overflow-wrap:anywhere]'
  return `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(uiLocale.t(label))}</dt><dd class="m-0! ${wrap}text-dense font-semibold text-ink${tail}">${content}</dd></div>`
}
