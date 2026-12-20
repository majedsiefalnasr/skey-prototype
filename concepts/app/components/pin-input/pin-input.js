// The Unlock PIN field: six boxes drawn under one real password input, so
// typing, paste and screen readers still see a single field. Used by sign in,
// the lock screen, setting a PIN and the profile dialog.
import {PIN_PATTERN} from '../../core/pin-store.js'

export const PIN_LENGTH = 6
const REQUIRED_LENGTH = 4

const BOX_CLASS = 'relative block w-full max-w-xs'
const INPUT_CLASS = 'peer absolute inset-0 z-[1] size-full cursor-text text-title opacity-0 disabled:cursor-not-allowed'
const ROW_CLASS =
  'grid grid-cols-6 gap-2 peer-disabled:opacity-60 peer-aria-[invalid=true]:[&>span]:border-danger peer-aria-[invalid=true]:peer-focus:[&>[data-active]]:border-danger peer-aria-[invalid=true]:peer-focus:[&>[data-active]]:[box-shadow:inset_0_0_0_1px_var(--danger)] peer-focus:[&>[data-active]]:border-solid peer-focus:[&>[data-active]]:border-[var(--focus)] peer-focus:[&>[data-active]]:bg-surface peer-focus:[&>[data-active]]:[box-shadow:inset_0_0_0_1px_var(--focus)] forced-colors:peer-focus:[&>[data-active]]:outline-2 forced-colors:peer-focus:[&>[data-active]]:outline-[Highlight]'
// The last two boxes are dashed while empty: a PIN may stop at four digits.
const SLOT_CLASS =
  'grid h-12 place-items-center rounded-lg border-2 border-line bg-[var(--line-2)] text-heading text-ink transition-[border-color,box-shadow] duration-[150ms] [:where(html[data-motion=reduced])_&]:duration-0 data-[optional]:border-dashed'

// An Arabic keyboard layout types Arabic-Indic digits; a PIN is Latin digits.
export const pinDigits = value =>
  String(value)
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 0xf))
    .replace(/\D/g, '')
    .slice(0, PIN_LENGTH)

/** Whether a confirmation can already be called different from the first PIN. */
export const pinMismatch = (first, second) =>
  PIN_PATTERN.test(first) && second.length >= first.length && first !== second

export function mountPinInput(input) {
  if (input.dataset.pinMounted) return input
  input.dataset.pinMounted = 'true'
  const document = input.ownerDocument
  const box = document.createElement('span')
  box.className = input.dataset.pin === 'center' ? `${BOX_CLASS} mx-auto` : BOX_CLASS
  box.dir = 'ltr'
  box.dataset.pinBox = ''
  const row = document.createElement('span')
  row.className = ROW_CLASS
  row.setAttribute('aria-hidden', 'true')
  row.innerHTML = `<span class="${SLOT_CLASS}"></span>`.repeat(PIN_LENGTH)
  input.replaceWith(box)
  box.append(input, row)
  input.className = INPUT_CLASS
  input.setAttribute('maxlength', String(PIN_LENGTH))
  input.setAttribute('dir', 'ltr')

  const native = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')
  function paint() {
    const {length} = native.get.call(input)
    const active = Math.min(length, PIN_LENGTH - 1)
    ;[...row.children].forEach((slot, index) => {
      slot.textContent = index < length ? '●' : ''
      slot.toggleAttribute('data-active', index === active)
      slot.toggleAttribute('data-optional', index >= REQUIRED_LENGTH && index >= length)
    })
  }
  // Screens clear and fill the field from code, which fires no input event.
  Object.defineProperty(input, 'value', {
    configurable: true,
    get: () => native.get.call(input),
    set(next) {
      native.set.call(input, next)
      paint()
    },
  })
  const toEnd = () => input.setSelectionRange(input.value.length, input.value.length)
  input.addEventListener('input', () => {
    const clean = pinDigits(input.value)
    if (clean !== input.value) input.value = clean
    paint()
  })
  // The boxes fill from the left, so the caret stays after the last digit.
  input.addEventListener('click', toEnd)
  input.addEventListener('keyup', event => {
    if (!event.shiftKey && ['ArrowLeft', 'ArrowUp', 'Home'].includes(event.key)) toEnd()
  })
  input.form?.addEventListener('reset', () => setTimeout(paint))
  paint()
  return input
}

export const mountPinInputs = root => root.querySelectorAll('input[data-pin]').forEach(mountPinInput)
