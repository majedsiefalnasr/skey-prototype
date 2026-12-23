// ADS tree keys. `rows` are the visible rows in order, each {level, expanded?};
// `expanded` is left out on a leaf. Returns the move for a key, or null when the
// key is not a tree key. Arrows do not wrap. `collapsible: false` is for branches
// a filter holds open.
export function treeMove(rows, index, key, {rtl = false, collapsible = true} = {}) {
  const row = rows[index]
  if (!row) return null
  const focus = next => ({type: 'focus', index: rows[next] ? next : index})
  if (key === 'ArrowDown') return focus(index + 1)
  if (key === 'ArrowUp') return focus(index - 1)
  if (key === 'Home') return focus(0)
  if (key === 'End') return focus(rows.length - 1)
  if (key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
    if (row.expanded === false) return {type: 'expand', index}
    return focus(rows[index + 1]?.level > row.level ? index + 1 : index)
  }
  if (key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
    if (row.expanded && collapsible) return {type: 'collapse', index}
    return focus(rows.findLastIndex((other, i) => i < index && other.level < row.level))
  }
  return null
}
