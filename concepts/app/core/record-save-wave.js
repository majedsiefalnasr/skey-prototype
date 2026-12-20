// Expressive acknowledgement of a confirmed record save (#237): the payment
// wave (#213) scoped to the record body. Header, status and values never move.
const EASE = 'cubic-bezier(.22,.8,.3,1)'

export function recordSaveWave(body) {
  const layer = document.createElement('span')
  layer.className = 'completion-wave'
  layer.dataset.testid = 'completion-wave'
  layer.setAttribute('aria-hidden', 'true')
  const light = document.createElement('span')
  const lens = document.createElement('span')
  const rim = document.createElement('span')
  light.className = 'completion-wave-light'
  lens.className = 'completion-wave-lens'
  rim.className = 'completion-wave-rim'
  layer.append(light, lens, rim)
  body.classList.add('completion-wave-panel')
  body.prepend(layer)
  const animations = []
  const hints = new Map()
  function animate(element, frames, willChange) {
    hints.set(element, element.style.willChange)
    element.style.willChange = willChange
    animations.push(element.animate(frames, {duration: 980, easing: 'linear', fill: 'both'}))
  }
  animate(body, [
    {transform: 'translateY(0) scale(1)', offset: 0, easing: EASE},
    {transform: 'translateY(2px) scale(.9945)', offset: .34, easing: EASE},
    {transform: 'translateY(-2px) scale(1.008)', offset: .66, easing: EASE},
    {transform: 'translateY(1px) scale(.9985)', offset: .86, easing: EASE},
    {transform: 'translateY(0) scale(1)', offset: 1},
  ], 'transform')
  const direction = getComputedStyle(body).direction === 'rtl' ? -1 : 1
  animate(light, [
    ['.05', 0, 0, 0], ['.29', .48, 4, .15], ['.45', .62, 8, .30], ['.58', .64, 11, .45],
    ['.70', .55, 14, .60], ['.83', .38, 17, .75], ['.98', .16, 20, .90], ['1.1', 0, 22, 1],
  ].map(([scale, opacity, rotation, offset]) => ({
    transform: `translate(-50%, -50%) scale(${scale}) rotate(${rotation * direction}deg)`, opacity, offset,
  })), 'transform, opacity')
  animate(lens, [
    ['.05', 0, 0], ['.29', .62, .15], ['.45', .82, .30], ['.58', .86, .45],
    ['.70', .76, .60], ['.83', .52, .75], ['.98', .24, .90], ['1.1', 0, 1],
  ].map(([scale, opacity, offset]) => ({transform: `translate(-50%, -50%) scale(${scale})`, opacity, offset})), 'transform, opacity')
  animate(rim, [
    {opacity: 0, offset: 0}, {opacity: 0, offset: .58},
    {opacity: .8, offset: .78, easing: 'ease-out'}, {opacity: 0, offset: 1},
  ], 'opacity')
  return {
    finished: Promise.allSettled(animations.map(animation => animation.finished)),
    cleanup() {
      animations.forEach(animation => animation.cancel())
      for (const [element, hint] of hints) element.style.willChange = hint
      layer.remove()
      body.classList.remove('completion-wave-panel')
    },
  }
}
