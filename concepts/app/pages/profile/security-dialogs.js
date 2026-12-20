import {uiLocale} from '../../core/locale.js'
// Change Password / Set PIN dialogs for the profile page's Security section.
// Prototype-only: validates required/matching fields client-side and shows
// a success toast — there is no real credential or account backend to call
// (per the design spec's Mock data & persistence section). The PIN is the
// one exception: it is kept on this device, for sign in and the lock screen.
import {PIN_LENGTH, mountPinInputs, pinMismatch} from '../../components/pin-input/pin-input.js'
import {PIN_PATTERN} from '../../core/pin-store.js'
import {createFieldProblem} from '../../core/state-fade.js'

export function createSecurityDialogs({trapFocus, releaseFocus, toast, pinStore}) {
  const passwordScrim = document.getElementById('change-password-scrim')
  const passwordForm = document.getElementById('change-password-form')
  const passwordError = document.getElementById('change-password-error')
  const pinScrim = document.getElementById('set-pin-scrim')
  const pinForm = document.getElementById('set-pin-form')
  const pinError = document.getElementById('set-pin-error')
  const allScrims = [passwordScrim, pinScrim]
  const pinFields = ['current-pin', 'new-pin', 'confirm-pin'].map(id => document.getElementById(id))
  const [currentPin, newPin, confirmPin] = pinFields
  mountPinInputs(pinForm)

  // One error text serves several fields, so only the refused field is marked and the
  // message fades in once; asking again with the same refusal leaves it still (#211).
  const problem = createFieldProblem()
  const passwordFields = ['current-password', 'new-password', 'confirm-password'].map(id => document.getElementById(id))

  function refuse(fields, error, input, key) {
    for (const field of fields) if (field !== input) field.removeAttribute('aria-invalid')
    problem(input, error, uiLocale.t(key))
  }
  const clearProblem = (fields, error) => fields.forEach(field => problem(field, error, ''))
  const refusePin = (input, key) => refuse(pinFields, pinError, input, key)
  const clearPinProblem = () => clearProblem(pinFields, pinError)
  const refusePassword = (input, key) => refuse(passwordFields, passwordError, input, key)
  const clearPasswordProblem = () => clearProblem(passwordFields, passwordError)

  function openDialog(scrim) {
    clearPasswordProblem()
    clearPinProblem()
    scrim.classList.add('open')
    trapFocus(scrim.querySelector('.dlg'))
  }

  function closeDialog(scrim) {
    if (!scrim.classList.contains('open')) return
    scrim.classList.remove('open')
    releaseFocus()
  }

  const openChangePassword = () => {
    passwordForm.reset()
    openDialog(passwordScrim)
  }

  const openSetPin = () => {
    pinForm.reset()
    clearPinProblem()
    openDialog(pinScrim)
  }

  function bind() {
    allScrims.forEach(scrim =>
      scrim.addEventListener('click', e => {
        if (e.target === scrim || e.target.closest('.c-close')) closeDialog(scrim)
      })
    )

    passwordForm.addEventListener('submit', e => {
      e.preventDefault()
      const next = document.getElementById('new-password').value
      const confirm = document.getElementById('confirm-password').value
      const fail = (input, key) => {
        refusePassword(input, key)
        input.focus()
      }
      if (next.length < 8) return fail(passwordFields[1], 'New password must be at least 8 characters.')
      if (next !== confirm) return fail(passwordFields[2], 'New password and confirmation do not match.')
      closeDialog(passwordScrim)
      toast({
        tone: 'ok',
        title: 'Password changed',
        body: 'Use it the next time you sign in.',
      })
    })

    pinForm.addEventListener('submit', e => {
      e.preventDefault()
      const fail = (input, key) => {
        refusePin(input, key)
        input.focus()
      }
      if (pinStore.has() && !pinStore.verify(currentPin.value)) return fail(currentPin, 'The current PIN is incorrect.')
      if (!PIN_PATTERN.test(newPin.value)) return fail(newPin, 'PIN must be 4–6 digits.')
      if (newPin.value !== confirmPin.value) return fail(confirmPin, 'New PIN and confirmation do not match.')
      pinStore.set(newPin.value)
      closeDialog(pinScrim)
      toast({tone: 'ok', title: 'PIN code saved'})
    })

    passwordFields.forEach(input => input.addEventListener('input', clearPasswordProblem))

    pinFields.forEach((input, index) => {
      const next = pinFields[index + 1]
      input.addEventListener('input', () => {
        clearPinProblem()
        if (pinMismatch(newPin.value, confirmPin.value)) refusePin(confirmPin, 'New PIN and confirmation do not match.')
        if (next && input.value.length === PIN_LENGTH) next.focus()
      })
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || !next || next.value) return
        if (!PIN_PATTERN.test(input.value) && !(input === currentPin && !input.value)) return
        event.preventDefault()
        next.focus()
      })
    })
  }

  return {
    openChangePassword,
    openSetPin,
    bind,
  }
}
