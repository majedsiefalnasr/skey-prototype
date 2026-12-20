// The approved payment treatment (#213): the bill is outside this unit.
export function paymentWave(panel) {
  const mark = panel.querySelector('#pos-done-title').previousElementSibling
  const layer = document.createElement('span')
  layer.className = 'completion-wave'
  layer.setAttribute('aria-hidden', 'true')
  const light = document.createElement('span')
  light.className = 'completion-wave-light'
  const lens = document.createElement('span')
  const rim = document.createElement('span')
  lens.className = 'completion-wave-lens'
  rim.className = 'completion-wave-rim'
  layer.append(light, lens, rim)
  // The wave and the panel's squeeze both start at the centre of the success mark.
  const box = panel.getBoundingClientRect()
  const centre = mark.getBoundingClientRect()
  panel.style.setProperty('--wave-x', `${(centre.left + centre.width / 2 - box.left) / box.width * 100}%`)
  panel.style.setProperty('--wave-y', `${(centre.top + centre.height / 2 - box.top) / box.height * 100}%`)
  panel.classList.add('completion-wave-panel')
  panel.prepend(layer)
  const animations = []
  const hints = new Map()
  function animate(element, frames, duration, willChange = 'transform') {
    hints.set(element, element.style.willChange)
    element.style.willChange = willChange
    animations.push(element.animate(frames, {duration, easing: 'linear', fill: 'both'}))
  }
  animate(panel, [
    {transform: 'translateY(0) scale(1)', offset: 0, easing: 'cubic-bezier(.22,.8,.3,1)'},
    {transform: 'translateY(2px) scale(.9945)', offset: .34, easing: 'cubic-bezier(.22,.8,.3,1)'},
    {transform: 'translateY(-2px) scale(1.008)', offset: .66, easing: 'cubic-bezier(.22,.8,.3,1)'},
    {transform: 'translateY(1px) scale(.9985)', offset: .86, easing: 'cubic-bezier(.22,.8,.3,1)'},
    {transform: 'translateY(0) scale(1)', offset: 1},
  ], 980)
  const rippleFrames = [
    ['.05', 0, 0, 0], ['.29', .48, 4, .15], ['.45', .62, 8, .30],
    ['.58', .64, 11, .45], ['.70', .55, 14, .60], ['.83', .38, 17, .75],
    ['.98', .16, 20, .90], ['1.1', 0, 22, 1],
  ]
  const direction = getComputedStyle(panel).direction === 'rtl' ? -1 : 1
  const waveFrames = rippleFrames.map(([scale, opacity, rotation, offset]) => ({
    transform: `translate(-50%, -50%) scale(${scale}) rotate(${rotation * direction}deg)`, opacity, offset,
  }))
  animate(light, waveFrames, 980, 'transform, opacity')
  const lensFrames = [
    ['.05', 0, .0], ['.29', .62, .15], ['.45', .82, .30], ['.58', .86, .45],
    ['.70', .76, .60], ['.83', .52, .75], ['.98', .24, .90], ['1.1', 0, 1],
  ].map(([scale, opacity, offset]) => ({transform: `translate(-50%, -50%) scale(${scale})`, opacity, offset}))
  animate(lens, lensFrames, 980, 'transform, opacity')
  animate(rim, [
    {opacity: 0, offset: 0}, {opacity: 0, offset: .58},
    {opacity: .8, offset: .78, easing: 'ease-out'}, {opacity: 0, offset: 1},
  ], 980, 'opacity')
  animate(mark, [
    {transform: 'scale(.88) translateY(1px)', offset: 0, easing: 'cubic-bezier(.34,1.45,.64,1)'},
    {transform: 'scale(1) translateY(0)', offset: .38, easing: 'cubic-bezier(.34,1.45,.64,1)'},
    {transform: 'scale(1.22) translateY(-2px)', offset: .54, easing: 'cubic-bezier(.34,1.45,.64,1)'},
    {transform: 'scale(.92) translateY(1px)', offset: .74, easing: 'cubic-bezier(.34,1.45,.64,1)'},
    {transform: 'scale(1.05) translateY(0)', offset: .89, easing: 'cubic-bezier(.34,1.45,.64,1)'},
    {transform: 'scale(1) translateY(0)', offset: 1},
  ], 720)
  return {
    finished: Promise.allSettled(animations.map(animation => animation.finished)),
    cleanup() {
      animations.forEach(animation => animation.cancel())
      for (const [element, hint] of hints) element.style.willChange = hint
      layer.remove()
      panel.style.removeProperty('--wave-x')
      panel.style.removeProperty('--wave-y')
      panel.classList.remove('completion-wave-panel')
    },
  }
}
