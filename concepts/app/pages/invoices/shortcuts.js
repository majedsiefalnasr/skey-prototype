

/** Owns invoice shortcuts state and its DOM bindings. */
export function createInvoiceShortcuts({getState, renderActivity} = {}) {
  document.getElementById('emptyflow').addEventListener('change', e => {
    getState().emptyFlow = e.target.checked
    renderActivity()
  })

  return {}
}
