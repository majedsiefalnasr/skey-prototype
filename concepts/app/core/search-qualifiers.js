export const SEARCH_SCREENS = Object.freeze(['invoices', 'customers', 'mail', 'notifications'])
const UNREAD_SCREENS = new Set(['mail', 'notifications'])

/** Parse the small shared qualifier language without changing the search text. */
export function parseSearchQualifiers(query, surface, structured = {}) {
  const words = String(query ?? '').trim().split(/\s+/).filter(Boolean)
  const text = []
  let screen = null
  let unread = Boolean(structured.unread)
  let error = null
  let seenUnread = false

  for (const word of words) {
    if (word.startsWith('screen:')) {
      if (screen !== null) error = 'duplicate-screen'
      else {
        screen = word.slice('screen:'.length)
        if (!screen) error = 'malformed-qualifier'
        else if (!SEARCH_SCREENS.includes(screen)) error = 'unknown-screen'
      }
    } else if (word.startsWith('is:')) {
      if (word === 'is:unread') {
        if (seenUnread) error = 'duplicate-unread'
        seenUnread = true
        unread = true
      } else error = word === 'is:' ? 'malformed-qualifier' : 'unknown-qualifier'
    } else text.push(word)
  }

  if (!error && screen && surface !== 'global' && screen !== surface) error = 'unsupported-scope'
  if (!error && unread && screen && !UNREAD_SCREENS.has(screen)) error = 'unsupported-combination'
  // Preserve the original spacing of text-only searches.
  return {text: screen !== null || seenUnread ? text.join(' ') : String(query ?? '').trim(), screen, unread, error}
}

export function qualifierErrorMessage(error) {
  return ({
    'duplicate-screen': 'Use only one screen qualifier.',
    'duplicate-unread': 'Use is:unread only once.',
    'malformed-qualifier': 'Enter a value after the qualifier.',
    'unknown-screen': 'Use screen:invoices, screen:customers, screen:mail or screen:notifications.',
    'unknown-qualifier': 'Only is:unread is supported.',
    'unsupported-scope': 'This screen qualifier is not available here.',
    'unsupported-combination': 'Unread status is not available for this screen.',
  })[error]
}

/** Apply a parsed query (or raw text) to accessible records owned by the requested screen. */
export function filterSearchResults(rows, query, {surface = 'global', screenOf, textOf, accessible = () => true, structured = {}} = {}) {
  const parsed = typeof query === 'string' ? parseSearchQualifiers(query, surface, structured) : query
  if (parsed.error) return {...parsed, rows: []}
  const needle = parsed.text.toLocaleLowerCase()
  const screen = parsed.screen ?? (surface === 'global' ? null : surface)
  return {
    ...parsed,
    rows: rows.filter(row =>
      accessible(row) &&
      (!screen || screenOf(row) === screen) &&
      (!parsed.unread || row.unread === true) &&
      (!needle || String(textOf(row)).toLocaleLowerCase().includes(needle))
    ),
  }
}
