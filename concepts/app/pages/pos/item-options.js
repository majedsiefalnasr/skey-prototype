// The item behind an order line, and the line's chosen options as translated
// labels. POS Invoice, POS Return and the Point of Sale's scanner use it. The
// kitchen and the cart still keep their own copies of this logic.
import {POS_ITEMS, POS_RETAIL_ITEMS} from '../../prototype/fixtures/pos.js'

const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]

export const itemOf = itemId => ALL_ITEMS.find(item => item.id === itemId)

// The colour, size and add-ons of a line, translated, in that order. A colour
// or size id with no matching option stays as it is, so an older order still reads.
export function optionLabels(t, item, line) {
  const color = item?.options?.colors?.find(option => option.id === line.color)
  const size = item?.options?.sizes?.find(option => option.id === line.size)
  const addons = (line.addons ?? []).map(id => t(item?.options?.addons?.find(option => option.id === id)?.label ?? id))
  return [color ? t(color.label) : line.color, size ? t(size.label) : line.size, ...addons].filter(Boolean)
}
