// The one definition of the app's keyboard commands. Routing, F1 help and
// ProTip eligibility all read BINDINGS; nothing else lists a key.
// Keys are matched by physical key (event.code), so an Arabic layout works.
import {hasVisibleCopyableTable} from '../components/data-list/cell-focus.js'

export const BINDINGS = [
  {id: 'search', title: 'Search', icon: 'i-search', code: 'KeyK', command: true, eitherCommandKey: true, screens: '*'},
  {id: 'save', title: 'Save', icon: 'i-save', code: 'KeyS', command: true, commandInFields: true, allowRepeat: false, screens: ['invoice', 'record', 'email']},
  {id: 'activity-follow-up', title: 'Schedule follow-up', icon: 'i-plus', code: 'KeyF', alt: true, shift: true, allowRepeat: false, screens: ['activities']},
  // Alt+N is the ERP convention (Dynamics 365): browsers keep Ctrl+N for a new window. Ctrl+N stays as an alias.
  {id: 'new', title: 'New', icon: 'i-plus', code: 'KeyN', alt: true, screens: ['invoice']},
  {id: 'new', title: 'New', icon: 'i-plus', code: 'KeyN', command: true, alias: true, screens: ['invoice']},
  {id: 'print', title: 'Print', icon: 'i-print', code: 'KeyP', command: true, screens: ['invoice']},
  // Ctrl+C on a focused data-list cell with no text selected; anywhere else the browser's own copy runs.
  {id: 'copy-value', title: 'Copy focused value', icon: 'i-doc', code: 'KeyC', command: true, screens: ['list']},
  {id: 'help', title: 'Show shortcuts', icon: 'i-gear', code: 'F1', screens: '*'},
  {id: 'pos-search', title: 'Search POS', icon: 'i-search', code: 'F2', inFields: true, screens: ['pos-order']},
  {id: 'pay', title: 'Take payment', icon: 'i-doc', code: 'F12', inFields: true, screens: ['pos-order']},
]

export const detectPlatform = () => (/Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '') ? 'mac' : 'windows')

export const isVisible = element => Boolean(element && (element.checkVisibility?.() ?? element.offsetParent !== null))

/** The screen a command is judged against: POS, invoice, record, list, activities, or shell. */
export function currentScreen(root = document) {
  if (root.querySelector('.lp-view:not([hidden])')) return 'shell'
  if (root.querySelector('.activities-view:not([hidden])')) return 'activities'
  const posView = root.querySelector('.pos-view:not([hidden])')
  if (posView) {
    if (posView.dataset.screen === 'order') return 'pos-order'
    return hasVisibleCopyableTable(posView) ? 'list' : 'pos'
  }
  if (root.querySelector('.page-action-bar:not([hidden]) > [data-page-action-bar="record"]:not([hidden])')) return 'invoice'
  if (root.querySelector('.email-view:not([hidden])')) return 'email'
  const recordSurface = [...root.querySelectorAll('.customer-record-view, #geo-record-chrome, .people-record-view')]
    .some(isVisible)
  if (recordSurface) return 'record'
  return hasVisibleCopyableTable(root) ? 'list' : 'shell'
}

export const bindingsForScreen = screen =>
  BINDINGS.filter(binding => !binding.alias && (binding.screens === '*' || binding.screens.includes(screen)))

const keyName = code => {
  const letter = /^(Key|Digit)(.)$/.exec(code)
  return letter ? letter[2] : code
}

/** The chips shown for a binding, e.g. ['⌘', 'S'] on macOS, ['Ctrl', 'S'] elsewhere. */
export function keyLabels(binding, platform) {
  return [
    binding.command ? (platform === 'mac' ? '⌘' : 'Ctrl') : null,
    binding.alt ? (platform === 'mac' ? '⌥' : 'Alt') : null,
    binding.shift ? 'Shift' : null,
    keyName(binding.code),
  ].filter(Boolean)
}

/** The chip text: ⌘⇧S on macOS, Ctrl+Shift+S elsewhere. */
export const formatKeys = (binding, platform) => {
  const labels = keyLabels(binding, platform)
  return platform === 'mac' ? labels.map(l => (l === 'Shift' ? '⇧' : l)).join('') : labels.join('+')
}

const modifiersMatch = (binding, event, platform) => {
  if (binding.eitherCommandKey) {
    return event.metaKey !== event.ctrlKey && !event.altKey && !event.shiftKey
  }
  const commandDown = platform === 'mac' ? event.metaKey : event.ctrlKey
  const strayCommand = platform === 'mac' ? event.ctrlKey : event.metaKey
  return (
    Boolean(binding.command) === commandDown &&
    !strayCommand &&
    Boolean(binding.alt) === event.altKey &&
    Boolean(binding.shift) === event.shiftKey
  )
}

export function resolveBinding(event, {platform, screen}) {
  return (
    BINDINGS.find(
      binding =>
        binding.code === event.code &&
        modifiersMatch(binding, event, platform) &&
        (binding.screens === '*' || binding.screens.includes(screen)),
    ) ?? null
  )
}

/** One-shot commands declare allowRepeat: false so a held key cannot dispatch again while running. */
export const allowsRepeat = binding => binding?.allowRepeat !== false

const TYPING_TAGS = /^(INPUT|TEXTAREA|SELECT)$/

/**
 * True when the key must be left alone. A plain key (no ⌘/Ctrl) is text while
 * the user types or a scanner is sending; ⌘/Ctrl and function keys are not.
 * Composition and an open modal block every command except help.
 */
export function isGuarded(event, {target, modalOpen = false, scanning = false, binding = null}) {
  if (event.isComposing) return true
  const isHelp = event.code === 'F1'
  if (modalOpen && !isHelp) return true
  if (scanning) return true
  // Save is an app action inside ordinary record fields. Other fields and contenteditable editors keep their native command.
  if (
    binding?.commandInFields &&
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !target?.isContentEditable &&
    target?.closest?.('#canvas-root, .customer-record-view, .geo-record-view .geo-form, .people-record-view, #email-reading')
  ) return false
  // The POS order screen is built around its item search field: F2 and F12 work from it (never with a chord).
  if (binding?.inFields && !event.metaKey && !event.ctrlKey && !event.altKey) return false
  // Native fields and editors own every key, including chords and function keys.
  // This also protects POS scanner input from a global command stealing a burst.
  return TYPING_TAGS.test(target?.tagName ?? '') || Boolean(target?.isContentEditable)
}

/** Two-key letter sequences. Opt-in from Profile; see createSequences. */
export const SEQUENCES = [
  {id: 'go-customers', codes: ['KeyG', 'KeyC']},
  {id: 'go-invoices', codes: ['KeyG', 'KeyI']},
  {id: 'go-pos', codes: ['KeyG', 'KeyP']},
]
