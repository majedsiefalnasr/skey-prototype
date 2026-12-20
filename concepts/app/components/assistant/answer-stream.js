// Types an answer out in steps and reports the moment it is genuinely complete.
// The completion event is a fresh object per answer, so the shared completion wave
// can tell one answer from another. Cancelling never completes.
const STEP_CHARS = 3
const STEP_MS = 12

export function streamAnswer({text, schedule, render, onComplete}) {
  let shown = 0
  let finished = false
  const stream = {
    cancel() { finished = true },
    isActive() { return !finished },
  }
  const step = () => {
    if (finished) return
    if (!text.length) {
      finished = true
      return
    }
    shown = Math.min(shown + STEP_CHARS, text.length)
    render(text.slice(0, shown))
    if (shown < text.length) schedule(step, STEP_MS)
    else {
      finished = true
      onComplete({type: 'answer-complete'})
    }
  }
  step()
  return stream
}
