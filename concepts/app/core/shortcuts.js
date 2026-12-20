// The one definition of the app's keyboard commands. Routing, F1 help and
// ProTip eligibility all read BINDINGS; nothing else lists a key.
// Keys are matched by physical key (event.code), so an Arabic layout works.
export const BINDINGS = [
  {id: 'search', code: 'KeyK', command: true, eitherCommandKey: true, screens: '*'},
  {id: 'save', code: 'KeyS', command: true, screens: '*'},
  {id: 'new', code: 'KeyN', command: true, screens: '*'},
  {id: 'print', code: 'KeyP', command: true, screens: '*'},
  {id: 'copy-value', code: 'KeyC', command: true, shift: true, screens: '*'},
  {id: 'help', code: 'F1', screens: '*'},
  {id: 'pos-search', code: 'F2', screens: ['pos']},
  {id: 'pay', code: 'F12', screens: ['pos']},
]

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

const TYPING_TAGS = /^(INPUT|TEXTAREA|SELECT)$/

/**
 * True when the key must be left alone. A plain key (no ⌘/Ctrl) is text while
 * the user types or a scanner is sending; ⌘/Ctrl and function keys are not.
 * Composition and an open modal block every command except help.
 */
export function isGuarded(event, {target, modalOpen = false, scanning = false}) {
  if (event.isComposing) return true
  const isHelp = event.code === 'F1'
  if (modalOpen && !isHelp) return true
  const isFunctionKey = /^F\d+$/.test(event.code)
  const isChord = event.metaKey || event.ctrlKey
  if (isFunctionKey || isChord) return false
  if (scanning) return true
  return TYPING_TAGS.test(target?.tagName ?? '') || Boolean(target?.isContentEditable)
}

/** Two-key letter sequences. Opt-in from Profile; see createSequences. */
export const SEQUENCES = [
  {id: 'go-customers', codes: ['KeyG', 'KeyC']},
  {id: 'go-invoices', codes: ['KeyG', 'KeyI']},
  {id: 'go-pos', codes: ['KeyG', 'KeyP']},
]
