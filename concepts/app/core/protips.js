const ENABLED_KEY = 'skey-protips-enabled'
const SKIP_CONFIRMATION_KEY = 'skey-protips-skip-confirmation'
const LAST_SHOWN_KEY = 'skey-protips-last-shown'
const SEEN_KEY = 'skey-protips-seen'

// A tip names an action the person can use right now. The caller passes the
// actions the current role and screen actually show, so an unavailable or
// role-restricted command can never be advertised.
// `bindingId` is a keyboard command bound on the screen; the tip can print its
// key chord. A tip without one names a visible control instead, so advice never
// prints a chord the screen does not answer.
// `state` limits a tip to `list` (rows shown) or `empty` (no rows).
const POINTER_TIPS = [
  {id: 'copy-value', action: 'copy-value', state: 'list', bindingId: 'copy-value'},
  {id: 'new', action: 'new', state: 'empty'},
  {id: 'help', action: 'help', bindingId: 'help'},
]

export function eligibleTips({state, actions = [], touch = false, motionPreference = 'auto', seenTips = []}) {
  const available = new Set(actions)
  const expressive =
    motionPreference !== 'expressive' && !seenTips.includes('expressive') ? [{id: 'expressive'}] : []

  if (touch) {
    const tips = []
    if (state === 'list') {
      if (available.has('open-row')) tips.push({id: 'touch-open'})
      else if (available.has('double-tap-open')) tips.push({id: 'touch-double-open'})
    }
    if (state === 'empty' && available.has('new')) tips.push({id: 'touch-start'})
    return [...tips, ...expressive]
  }

  const tips = POINTER_TIPS.filter(tip => available.has(tip.action) && (!tip.state || tip.state === state)).map(
    tip => (tip.bindingId ? {id: tip.id, bindingId: tip.bindingId} : {id: tip.id})
  )
  if (state === 'empty' && available.has('new')) return [...tips.filter(tip => tip.id === 'new'), ...expressive]
  return [...expressive, ...tips]
}

/**
 * Per-device ProTip state. A caller enters once as a visit starts and leaves
 * when it ends, so redraws keep the same advice for the whole visit.
 */
export function createProTips({storage = () => window.localStorage} = {}) {
  const active = new Map()
  const dismissed = new Set()
  const read = (key, fallback) => {
    try {
      return JSON.parse(storage().getItem(key)) ?? fallback
    } catch {
      return fallback
    }
  }
  const write = (key, value) => {
    try {
      storage().setItem(key, JSON.stringify(value))
    } catch {}
  }

  return {
    isEnabled: () => read(ENABLED_KEY, true),
    setEnabled: enabled => write(ENABLED_KEY, Boolean(enabled)),
    shouldAskToDisable: () => read(ENABLED_KEY, true) && !read(SKIP_CONFIRMATION_KEY, false),
    setSkipConfirmation: skip => write(SKIP_CONFIRMATION_KEY, Boolean(skip)),
    hasSeen: id => read(SEEN_KEY, []).includes(id),
    markSeen(id) {
      const seen = read(SEEN_KEY, [])
      if (!seen.includes(id)) write(SEEN_KEY, [...seen, id])
    },
    // A dismissed tip stays hidden through filtering or a layout change until
    // its screen visit ends. `leave()` without an id closes all visits on navigation.
    dismiss: visit => dismissed.add(visit),
    clearDismissals: () => dismissed.clear(),
    reset() {
      // Restore ProTips and rotation without undoing a saved prompt choice.
      active.clear()
      dismissed.clear()
      try {
        storage().removeItem(ENABLED_KEY)
        storage().removeItem(LAST_SHOWN_KEY)
        storage().removeItem(SEEN_KEY)
      } catch {}
    },
    // Returns the visit's tip. The first entry picks the tip after the one last
    // shown on this visit key, so a new visit shows a new tip; later entries
    // keep the same tip until leave().
    enter(visit, tips) {
      if (!this.isEnabled() || dismissed.has(visit)) return null
      if (!Array.isArray(tips) || !tips.length) {
        active.delete(visit)
        return null
      }
      const current = active.get(visit)
      if (current && tips.some(tip => tip.id === current.id)) return current
      active.delete(visit)
      const lastShown = read(LAST_SHOWN_KEY, {})
      const index = tips.findIndex(tip => tip.id === lastShown[visit])
      const tip = tips[(index + 1) % tips.length]
      active.set(visit, tip)
      write(LAST_SHOWN_KEY, {...lastShown, [visit]: tip.id})
      return tip
    },
    leave(visit) {
      if (visit === undefined) active.clear()
      else active.delete(visit)
    },
  }
}
