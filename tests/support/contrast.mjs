// The contrast ratio of an element's text against the colour behind it, read
// from what the browser paints. Colours are normalised through a canvas, so
// any CSS colour syntax the page uses is understood.
export const contrastOf = locator => locator.evaluate(element => {
  const context = document.createElement('canvas').getContext('2d', {willReadFrequently: true})
  const rgba = css => {
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = '#000'
    context.fillStyle = css
    context.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
    return {r, g, b, a: a / 255}
  }
  const behind = () => {
    for (let node = element; node; node = node.parentElement) {
      const color = rgba(getComputedStyle(node).backgroundColor)
      if (color.a > 0.99) return color
    }
    return rgba(getComputedStyle(document.body).backgroundColor)
  }
  const luminance = ({r, g, b}) => {
    const [lr, lg, lb] = [r, g, b].map(value => {
      const channel = value / 255
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
  }
  const text = rgba(getComputedStyle(element).color)
  const back = behind()
  const [light, dark] = [luminance(text), luminance(back)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
})
