// The approved payment treatment (#213): the bill is outside this unit.
export function paymentWave(panel) {
  const mark = panel.querySelector('#pos-done-title').previousElementSibling
  const layer = document.createElement('span')
  layer.className = 'completion-wave'
  layer.setAttribute('aria-hidden', 'true')
  const light = document.createElement('span')
  layer.append(light)
  panel.classList.add('completion-wave-panel')
  panel.prepend(layer)
  const animations = []
  const hints = new Map()
  function animate(element, frames, duration, willChange = 'transform') {
    hints.set(element, element.style.willChange)
    element.style.willChange = willChange
    animations.push(element.animate(frames, {duration, easing: 'linear'}))
  }
  const direction = getComputedStyle(panel).direction === 'rtl' ? -1 : 1
  const sweep = (x, y) => `translate(${x * direction}%, ${y}%)`
  animate(light, [
    {transform: sweep(82, 20), opacity: 0, offset: 0},
    {transform: sweep(24, 6), opacity: .95, offset: .34},
    {transform: sweep(-16, -4), opacity: .24, offset: .51},
    {transform: sweep(-48, -12), opacity: .72, offset: .66},
    {transform: sweep(-88, -20), opacity: 0, offset: 1},
  ], 980, 'transform, opacity')
  animate(panel, [
    {transform: 'translateY(0) scale(1)', offset: 0},
    {transform: 'translateY(1px) scale(.9945)', offset: .34},
    {transform: 'translateY(-2px) scale(1.008)', offset: .66},
    {transform: 'translateY(.5px) scale(.9985)', offset: .86},
    {transform: 'translateY(0) scale(1)', offset: 1},
  ], 980)
  animate(mark, [
    {transform: 'scale(1)', offset: 0},
    {transform: 'scale(.88)', offset: .18},
    {transform: 'scale(1.13)', offset: .46},
    {transform: 'scale(.97)', offset: .75},
    {transform: 'scale(1)', offset: 1},
  ], 720)
  return {
    finished: Promise.allSettled(animations.map(animation => animation.finished)),
    cleanup() {
      animations.forEach(animation => animation.cancel())
      for (const [element, hint] of hints) element.style.willChange = hint
      layer.remove()
      panel.classList.remove('completion-wave-panel')
    },
  }
}
