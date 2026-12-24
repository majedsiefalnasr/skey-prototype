// Keep the advanced-motion watcher independent of machine load (ADR 0003).
// Tests can enable simulated frame gaps to exercise the real fallback.
// Frame stamps can lag performance.now(), so a test that reads a tween driven by
// both (the assistant face) must not use this.
export async function steadyFrameTimes(page) {
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window)
    let real, steady
    window.requestAnimationFrame = callback => request(time => {
      if (real === undefined) steady = time
      else if (time !== real) steady += Math.min(time - real, 16) + (window.dropFrames ? 60 : 0)
      real = time
      callback(steady)
    })
  })
}
