const EFFECTS = {
  ok: {
    name: 'toast-check-bounce',
    duration: '720ms',
    className: '[:where(html[data-motion-level=expressive])_&]:animate-[toast-check-bounce_720ms_ease-out_both]',
  },
  info: {
    name: 'toast-info-highlight',
    duration: '250ms',
    className: '[:where(html[data-motion-level=expressive])_&]:animate-[toast-info-highlight_250ms_ease-out_both]',
  },
  warn: {
    name: 'toast-warning-pulse',
    duration: '400ms',
    className: '[:where(html[data-motion-level=expressive])_&]:animate-[toast-warning-pulse_400ms_ease-out_both]',
  },
  bad: {
    name: 'toast-error-cue',
    duration: '400ms',
    className: '[:where(html[data-motion-level=expressive])_&]:animate-[toast-error-cue_400ms_ease-out_both]',
  },
}

export function toastEffect(tone, motionLevel) {
  if (motionLevel !== 'expressive') return null
  return EFFECTS[tone] ?? null
}
