const EFFECTS = {
  ok: {name: 'toast-check-bounce', duration: 720},
  info: {name: 'toast-info-highlight', duration: 250},
  warn: {name: 'toast-warning-pulse', duration: 400},
  bad: {name: 'toast-error-cue', duration: 400},
}

export function toastEffect(tone, motionLevel) {
  if (motionLevel !== 'expressive') return null
  return EFFECTS[tone] ?? null
}
