// The header of one record: breadcrumbs back to its list, the title with the
// record's own marks, then the record's actions. The invoice, customer and
// location records use it.
import {escapeHtml} from './collab/fields.js'
import {HEAD_CLASS, TITLE_CLASS} from './page-head.js'

// `backHtml` is the crumb that returns to the list, as the element its screen
// binds. `current` is an English key the shell retranslates. `title` is the
// record's name as plain text, which its screen keeps up to date. `titleHtml`
// follows the title and `noteHtml` sits under it.
export function recordHead({t, backHtml, current, title, titleHtml = '', noteHtml = '', actionsHtml = ''}) {
  const esc = value => escapeHtml(String(value ?? ''))
  const sep = '<span class="sep" aria-hidden="true">›</span>'
  return `<div class="${HEAD_CLASS}">
    <div class="l min-w-0 flex-[1_1_20rem]">
      <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}" data-i18n-aria-label="Breadcrumb"><a href="/" data-home-link data-i18n="Home">${esc(t('Home'))}</a>${sep}${backHtml}${sep}<span aria-current="page" data-i18n="${esc(current)}">${esc(t(current))}</span></nav>
      <div class="tline [.d1_&]:flex [.d1_&]:items-center [.d1_&]:gap-5 [.d1_&]:mt-2! [.d1_&]:flex-wrap"><h1 class="${TITLE_CLASS}">${esc(title)}</h1>${titleHtml}</div>
      ${noteHtml}
    </div>
    <div class="r [.d1_.phead_&]:flex [.d1_.phead_&]:items-center [.d1_.phead_&]:gap-1 [.d1_.phead_&]:mt-1.5!">${actionsHtml}</div>
  </div>`
}
