export const BACKGROUND_EFFECTS_STORAGE_KEY = 'skey-background-effects'

export const BACKGROUND_EFFECTS = ['none', 'dust', 'dither', 'ascii', 'halftone', 'scanlines', 'blur']

export const BACKGROUND_PLACES = ['launchpad', 'topbar', 'side', 'header', 'footer']

export const DEFAULT_LOGO_MOTION = {
  formSpeed: 0.6,
  waveAmount: 0.7,
  hoverRadius: 200,
  hoverForce: 2.0,
  returnSpeed: 0.5,
  coreGap: 0,
}

export const DEFAULT_BACKGROUND_PLACES = {
  launchpad: true,
  topbar: true,
  side: true,
  header: false,
  footer: false,
}

export const DEFAULT_BACKGROUND_EFFECTS = {
  effect: 'dust',
  master: true,
  places: {...DEFAULT_BACKGROUND_PLACES},
  opacity: 0.3,
  bgImage: null,
  logo: {...DEFAULT_LOGO_MOTION},
}

export const BACKGROUND_IMAGE_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  minDim: 100,
  maxDim: 2560,
  storeMax: 1280,
  types: ['image/png', 'image/jpeg', 'image/webp'],
}

export const EFFECT_LABELS = {
  none: 'None',
  dust: 'Dust',
  dither: 'Dither',
  ascii: 'ASCII',
  halftone: 'Halftone',
  scanlines: 'Scanlines',
  blur: 'Blur',
}

export const PLACE_LABELS = {
  launchpad: 'Launchpad and sign-in',
  topbar: 'Top bar',
  side: 'Side navigation',
  header: 'Page header',
  footer: 'Content bottom',
}

export function clampOpacity(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return DEFAULT_BACKGROUND_EFFECTS.opacity
  return Math.max(0.05, Math.min(1, num))
}

export function normalizeBackgroundEffectsState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      effect: DEFAULT_BACKGROUND_EFFECTS.effect,
      master: DEFAULT_BACKGROUND_EFFECTS.master,
      places: {...DEFAULT_BACKGROUND_PLACES},
      opacity: DEFAULT_BACKGROUND_EFFECTS.opacity,
      bgImage: null,
      logo: {...DEFAULT_LOGO_MOTION},
    }
  }
  const bgImage = raw.bgImage && typeof raw.bgImage === 'object' && typeof raw.bgImage.dataUrl === 'string' && raw.bgImage.dataUrl
    ? {
        dataUrl: raw.bgImage.dataUrl,
        name: typeof raw.bgImage.name === 'string' ? raw.bgImage.name : '',
        width: Number(raw.bgImage.width) || 0,
        height: Number(raw.bgImage.height) || 0,
        sizeKB: Number(raw.bgImage.sizeKB) || 0,
      }
    : null
  const rawFx = BACKGROUND_EFFECTS.includes(raw.effect) ? raw.effect : DEFAULT_BACKGROUND_EFFECTS.effect
  const places = {...DEFAULT_BACKGROUND_PLACES}
  if (raw.places && typeof raw.places === 'object') {
    for (const place of BACKGROUND_PLACES) {
      if (typeof raw.places[place] === 'boolean') places[place] = raw.places[place]
    }
  }
  const logo = {...DEFAULT_LOGO_MOTION}
  if (raw.logo && typeof raw.logo === 'object') {
    for (const key of Object.keys(DEFAULT_LOGO_MOTION)) {
      if (typeof raw.logo[key] === 'number' && Number.isFinite(raw.logo[key])) logo[key] = raw.logo[key]
    }
  }
  return {
    effect: bgImage && rawFx === 'dust' ? 'none' : rawFx,
    master: typeof raw.master === 'boolean' ? raw.master : DEFAULT_BACKGROUND_EFFECTS.master,
    places,
    opacity: typeof raw.opacity === 'number' ? clampOpacity(raw.opacity) : DEFAULT_BACKGROUND_EFFECTS.opacity,
    bgImage,
    logo,
  }
}

export function readBackgroundEffectsState(storage) {
  try {
    const raw = storage?.getItem(BACKGROUND_EFFECTS_STORAGE_KEY)
    return normalizeBackgroundEffectsState(raw ? JSON.parse(raw) : null)
  } catch {
    return normalizeBackgroundEffectsState(null)
  }
}

export function writeBackgroundEffectsState(storage, state) {
  try {
    storage?.setItem(BACKGROUND_EFFECTS_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function validateBackgroundImageFile(file) {
  if (!file) return ''
  if (!BACKGROUND_IMAGE_LIMITS.types.includes(file.type)) {
    return 'Only PNG, JPG, or WebP images are allowed.'
  }
  if (file.size > BACKGROUND_IMAGE_LIMITS.maxBytes) {
    return 'Image must be 2 MB or smaller.'
  }
  return ''
}

export function validateBackgroundImageDimensions(width, height) {
  if (width < BACKGROUND_IMAGE_LIMITS.minDim || height < BACKGROUND_IMAGE_LIMITS.minDim) {
    return 'Image must be at least 100×100 px.'
  }
  if (width > BACKGROUND_IMAGE_LIMITS.maxDim || height > BACKGROUND_IMAGE_LIMITS.maxDim) {
    return 'Image must be 2560×2560 px or smaller.'
  }
  return ''
}
