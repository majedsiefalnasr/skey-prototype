/** Owns keyboard state and its DOM bindings. */
import {resolveBinding, isGuarded, detectPlatform, currentScreen} from '../core/shortcuts.js'
import {createSequences} from '../core/shortcut-sequences.js'
import {readSequencesEnabled} from '../core/shortcut-preferences.js'

// Any dialog, drawer or palette the user is working in: commands wait until it closes.
const isModalOpen = () =>
  Boolean(document.querySelector('.dscrim.open .dlg, .notification-modal.open, .spanel.open')) ||
  [...document.querySelectorAll('[aria-modal="true"]')].some(el => el.checkVisibility?.() ?? el.offsetParent !== null)

export function createKeyboard({hideLaunchpad, closeAllMenus, closePop, closeDrawer, getPscrim, releaseFocus, openSearch, openActions, closeSearch, closeRDlg, getGscrim, closeCustomize, closeAI, onBinding, onSequence, isSearchOpen} = {}) {
  const sequences = createSequences({enabled: () => readSequencesEnabled()})
  // F1 and the Help menu items open the search palette on its Actions scope.
  const openKbd = () => {
    closeAllMenus()
    openActions()
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-act="Help"]')) openKbd()
  })
  document.addEventListener('keydown', e => {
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
    const modalOpen = isModalOpen()
    const sequence = sequences.handle(e, {target: e.target, modalOpen})
    if (sequence?.id) {
      e.preventDefault()
      onSequence?.(sequence.id)
      return
    }
    if (sequence?.pending) return
    const binding = resolveBinding(e, {platform: detectPlatform(), screen: currentScreen()})
    if (!binding) return
    // F1 is the escape hatch for the palette itself, even while its input owns focus.
    if (binding.id === 'help' && isSearchOpen?.()) {
      e.preventDefault()
      closeSearch()
      return
    }
    if (isGuarded(e, {target: e.target, modalOpen, binding})) return
    if (onBinding?.(binding, e)) {
      e.preventDefault()
      return
    }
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
