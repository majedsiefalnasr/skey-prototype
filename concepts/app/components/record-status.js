// Record status badges for issue #211: errors, unsaved changes and a confirmed save.
// `action` names the screen's click attribute; its "first-error" value moves focus
// to the first invalid field.
import {encodeHtml, uiLocale} from '../core/locale.js'
import {fadeInMessage, reducedMotion} from '../core/state-fade.js'

const BADGE = 'inline-flex items-center gap-1 [text-transform:none] [letter-spacing:0]'
const REGION = 'inline-flex items-center gap-1.5 flex-wrap'
const icon = name => `<svg width="14" height="14" aria-hidden="true" class="flex-none"><use href="#${name}" /></svg>`

export function recordStatusStateKey({errorCount, editing, dirty, saved}) {
  return [errorCount, editing, dirty, saved].join('|')
}

export function recordStatusMarkup({errorCount, editing, dirty, saved, action}) {
  const {t} = uiLocale
  const parts = []
  if (errorCount > 0) {
    const text = errorCount === 1
      ? t('1 field needs attention')
      : t('{count} fields need attention').replace('{count}', String(errorCount))
    parts.push(`<button type="button" class="badge danger ${BADGE} border-0 cursor-pointer" ${action}="first-error">${icon('i-error')}${encodeHtml(text)}</button>`)
  }
  if (editing && dirty) parts.push(`<span class="badge warn ${BADGE}">${encodeHtml(t('Unsaved changes'))}</span>`)
  else if (!editing && saved) parts.push(`<span class="badge ok ${BADGE}">${icon('i-check')}${encodeHtml(t('Saved'))}</span>`)
  return parts.join('')
}

/** One screen's status region. It remembers what it last showed, so only a real
    change fades in; a redraw of the same state stays still. */
export function createRecordStatus(action) {
  let shownStateKey = ''
  const markup = state => recordStatusMarkup({...state, action})
  return {
    /** Region markup for a heading that is drawn whole. */
    html(state) {
      const inner = markup(state)
      return inner ? `<span class="${REGION}" data-record-status role="status">${inner}</span>` : ''
    },
    /** Brings the region in `host` up to date, fading it only when the state changed. */
    sync(host, state) {
      const inner = markup(state)
      const stateKey = recordStatusStateKey(state)
      const changed = stateKey !== shownStateKey
      shownStateKey = stateKey
      if (!host) return
      let region = host.querySelector('[data-record-status]')
      if (!inner) return region?.remove()
      if (!region) {
        region = document.createElement('span')
        region.className = REGION
        region.dataset.recordStatus = ''
        region.setAttribute('role', 'status')
        host.append(region)
      }
      if (region.innerHTML !== inner) region.innerHTML = inner
      if (changed) fadeInMessage(region, reducedMotion())
    },
  }
}
