/** Owns keyboard state and its DOM bindings. */
import {allowsRepeat, isVisible, resolveBinding, isGuarded, detectPlatform, currentScreen} from '../core/shortcuts.js'
import {createBarcodeScanner} from '../core/barcode-scanner.js'
import {createSequences} from '../core/shortcut-sequences.js'
import {readSequencesEnabled} from '../core/shortcut-preferences.js'

// Any dialog, drawer or palette the user is working in: commands wait until it closes.
export const isKeyboardModalOpen = ({ignoreSearch = false} = {}) =>
  Boolean(document.querySelector(ignoreSearch ? '.dscrim.open .dlg, .notification-modal.open' : '.dscrim.open .dlg, .notification-modal.open, .spanel.open')) ||
  [...document.querySelectorAll('[aria-modal="true"]')].some(isVisible)

/** Dispatch a resolved binding and cancel the browser default only when handled. */
export function dispatchBinding(binding, event, onBinding) {
  const handled = onBinding?.(binding, event)
  if (handled) event.preventDefault()
  return Boolean(handled)
}

export function createKeyboard({hideLaunchpad, closeAllMenus, closePop, closeDrawer, getPscrim, releaseFocus, openSearch, openActions, closeSearch, closeRDlg, getGscrim, closeCustomize, closeAI, onBinding, onSequence, isSearchOpen, isBarcodeActive, onBarcodeScan, onBarcodeCandidateKey, onBarcodeCandidateAbort} = {}) {
  const sequences = createSequences({enabled: () => readSequencesEnabled()})
  const scanGuard = createBarcodeScanner({onScan: onBarcodeScan, onCandidateKey: onBarcodeCandidateKey, onCandidateAbort: onBarcodeCandidateAbort})
  const handledRepeats = new Map()
  document.addEventListener('keyup', e => handledRepeats.delete(e.code))
  window.addEventListener('blur', () => handledRepeats.clear())
  // F1 and the Help menu items open the search palette on its Actions scope.
  const openKbd = () => {
    closeAllMenus()
    openActions()
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-act="Help"]')) openKbd()
  })
  const barcodeEvents = new WeakSet()
  document.addEventListener('keydown', e => {
    if (e.__barcodeReplay) return
    const screen = currentScreen()
    const modalOpen = isKeyboardModalOpen()
    const posActive = screen === 'pos-order' || screen === 'pos'
    const scanActive = isBarcodeActive ? isBarcodeActive(e) : posActive
    if (scanActive && !modalOpen) {
      const scanState = scanGuard.handleKey(e)
      if (scanState.consume) {
        barcodeEvents.add(e)
        sequences.reset()
        e.preventDefault()
        return
      }
    } else scanGuard.reset()
  }, true)
  document.addEventListener('keydown', e => {
    if (barcodeEvents.has(e)) return
    if (e.key === 'Escape') {
      const switcher = document.querySelector('.lp-view[data-mode="switcher"]:not([hidden])')
      if (switcher) {
        e.preventDefault()
        hideLaunchpad(switcher.closest('.frame'), {restoreFocus: true})
        return
      }
      closeAllMenus()
      closePop()
      closeDrawer()
      closeSearch()
      closeRDlg()
      closeCustomize()
      closeAI()
      if (getPscrim().classList.contains('open')) {
        getPscrim().classList.remove('open')
        releaseFocus()
      }
      if (getGscrim().classList.contains('open')) document.getElementById('g-stay').click()
    }
    if (!e.repeat) handledRepeats.delete(e.code)
    if (e.repeat && handledRepeats.has(e.code)) {
      const oneShot = handledRepeats.get(e.code)
      if (
        oneShot === 'activity-follow-up' ||
        ((e.metaKey || e.ctrlKey) && !(e.metaKey && e.ctrlKey) && !e.altKey && !e.shiftKey)
      ) {
        e.preventDefault()
        return
      }
      handledRepeats.delete(e.code)
    }
    const modalOpen = isKeyboardModalOpen()
    const screen = currentScreen()
    const sequence = sequences.handle(e, {target: e.target, modalOpen})
    if (sequence?.id) {
      e.preventDefault()
      onSequence?.(sequence.id)
      return
    }
    if (sequence?.pending) return
    const binding = resolveBinding(e, {platform: detectPlatform(), screen})
    if (!binding) return
    // F1 is the escape hatch for the palette itself, even while its input owns focus.
    if (binding.id === 'help' && isSearchOpen?.()) {
      e.preventDefault()
      closeSearch()
      return
    }
    if (isGuarded(e, {target: e.target, modalOpen, binding})) return
    const handled = dispatchBinding(binding, e, onBinding)
    if (handled && !allowsRepeat(binding)) handledRepeats.set(binding.code, binding.id)
    if (handled) return
    if (binding.id === 'search') {
      e.preventDefault()
      openSearch()
    } else if (binding.id === 'help') {
      e.preventDefault()
      if (isSearchOpen?.()) closeSearch()
      else openKbd()
    }
  })
  return {openKbd}
}
