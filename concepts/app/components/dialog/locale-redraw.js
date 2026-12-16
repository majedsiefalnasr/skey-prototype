// Open dialogs that fill their words once, when they open, register a redraw here.
// A language change calls every registered redraw, so the dialog stays open and keeps
// what was typed (#180, #190). A dialog registers when it opens and unregisters when it
// closes; a dialog that cannot be redrawn closes instead (as "Manage note groups" does).
const redraws = new Set()

/** Register `redraw` for as long as a dialog is open. Returns the function that unregisters it. */
export function registerLocaleRedraw(redraw) {
  redraws.add(redraw)
  return () => redraws.delete(redraw)
}

/** Redraw every open registered dialog in the current language. */
export function redrawOpenDialogs() {
  for (const redraw of [...redraws]) redraw()
}
