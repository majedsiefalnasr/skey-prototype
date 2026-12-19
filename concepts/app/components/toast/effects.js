const EFFECTS = {
  ok: {name: 'toast-check-bounce', duration: '720ms'},
  info: {name: 'toast-info-highlight', duration: '250ms'},
  warn: {name: 'toast-warning-pulse', duration: '400ms'},
  bad: {name: 'toast-error-cue', duration: '400ms'},
}

export function toastEffect(tone, motionLevel) {
  if (motionLevel !== 'expressive') return null
  return EFFECTS[tone] ?? null
}
