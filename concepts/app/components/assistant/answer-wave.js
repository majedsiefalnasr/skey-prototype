export function answerWave(target) {
  const layer = document.createElement('span')
  layer.className = 'completion-wave'
  layer.setAttribute('aria-hidden', 'true')
  const light = document.createElement('span')
  const lens = document.createElement('span')
  const rim = document.createElement('span')
  light.className = 'completion-wave-light'
  lens.className = 'completion-wave-lens'
  rim.className = 'completion-wave-rim'
  layer.append(light, lens, rim)
  target.classList.add('completion-wave-target')
  target.prepend(layer)
  const timing = {duration: 600, fill: 'both'}
  const animations = [
    layer.animate([{opacity: 0}, {opacity: 1, offset: .2}, {opacity: 0}], {...timing, easing: 'ease-out'}),
    light.animate([{transform: 'translate(-50%, -50%) scale(.05)', opacity: 0}, {transform: 'translate(-50%, -50%) scale(1.1)', opacity: .7, offset: .45}, {transform: 'translate(-50%, -50%) scale(1.8)', opacity: 0}], {...timing, easing: 'linear'}),
    lens.animate([{transform: 'translate(-50%, -50%) scale(.05)', opacity: 0}, {transform: 'translate(-50%, -50%) scale(1)', opacity: .55, offset: .45}, {transform: 'translate(-50%, -50%) scale(1.7)', opacity: 0}], {...timing, easing: 'linear'}),
    rim.animate([{opacity: 0}, {opacity: .8, offset: .55}, {opacity: 0}], {...timing, easing: 'ease-out'}),
  ]
  return {
    finished: Promise.allSettled(animations.map(animation => animation.finished)),
    cleanup() {
      animations.forEach(animation => animation.cancel())
      layer.remove()
      target.classList.remove('completion-wave-target')
    },
  }
}
