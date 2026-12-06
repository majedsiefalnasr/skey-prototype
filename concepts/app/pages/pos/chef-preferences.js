// What this device remembers about the Chef display: whether it plays a sound
// for new orders and whether it opens in full screen. The Chef display and POS
// Settings both read and write these, so they stay in one place.
const FULLSCREEN_KEY = 'skey-chef-fullscreen'
const SOUND_KEY = 'skey-chef-sound'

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

export const readChefFullscreen = () => read(FULLSCREEN_KEY, false)
export const saveChefFullscreen = on => save(FULLSCREEN_KEY, on)
export const readChefSound = () => read(SOUND_KEY, true)
export const saveChefSound = on => save(SOUND_KEY, on)
