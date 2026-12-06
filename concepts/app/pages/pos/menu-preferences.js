// What this device remembers about the order menu: whether items show their
// photo, and whether the item dialog shows it larger. The order screen and POS
// Settings both read and write these, so they stay in one place. Both are on
// until a person turns them off; the second only counts while the first is on.
const IMAGES_KEY = 'skey-pos-item-images'
const DETAIL_IMAGES_KEY = 'skey-pos-item-detail-images'

function read(key, fallback) {
  try {
    const value = localStorage.getItem(key)
    return value === null ? fallback : value === 'on'
  } catch {
    return fallback
  }
}

function save(key, on) {
  try {
    localStorage.setItem(key, on ? 'on' : 'off')
  } catch {}
}

export const readItemImages = () => read(IMAGES_KEY, true)
export const saveItemImages = on => save(IMAGES_KEY, on)
export const readItemDetailImages = () => read(DETAIL_IMAGES_KEY, true)
export const saveItemDetailImages = on => save(DETAIL_IMAGES_KEY, on)
