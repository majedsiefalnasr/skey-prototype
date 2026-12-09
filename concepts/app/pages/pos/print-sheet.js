// Prints one simple receipt with the browser print dialog. The sheet is the
// only thing the print stylesheet shows (styles/tailwind/components.css), and
// it is removed once printing ends. The final receipt design comes later.
export function printSheet(markup) {
  const sheet = document.createElement('section')
  sheet.className = 'pos-print-sheet'
  sheet.innerHTML = markup
  document.body.append(sheet)
  document.body.classList.add('printing-pos')
  const done = () => {
    document.body.classList.remove('printing-pos')
    sheet.remove()
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}
