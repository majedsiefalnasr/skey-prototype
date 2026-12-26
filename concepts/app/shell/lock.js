// Screen lock: covers the whole app until the user's Unlock PIN is typed, and
// keeps whatever is underneath. It also starts by itself after idle minutes
// where `autoApplies()` says so. It is laid out like sign in. The rules are in
// docs/design-rationale/point-of-sale.md.
import {escapeHtml} from '../components/collab/fields.js'
import {PIN_LENGTH, mountPinInput, mountPinInputs, pinDigits, pinMismatch} from '../components/pin-input/pin-input.js'
import {readAutoLockMinutes} from '../core/auto-lock.js'
import {PIN_PATTERN} from '../core/pin-store.js'
import {createFieldProblem, createMessageFade} from '../core/state-fade.js'
import {createDialogShell, keypadMarkup} from '../pages/pos/dialog-shell.js'

export const LOCK_KEY = 'skey-locked'
export const MAX_ATTEMPTS = 5
export const WARNING_SECONDS = 30
const SHOW_REMAINING_FROM = 3
const OFFLINE_MESSAGE = 'You are offline. Signing in again needs a connection. The app stays locked and nothing is deleted.'
const LINK_CLASS =
  'border-0 bg-transparent p-0 font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const ERROR_CLASS =
  'w-full rounded-md border border-[var(--danger-soft-line)] bg-[var(--danger-soft-bg)] px-3 py-2 text-start text-sm text-danger [&:empty]:hidden'

// A pointer press leaves the boxes active; a keyboard press stays on the key.
function pressKey(input, key, event) {
  input.value = key === 'back' ? input.value.slice(0, -1) : pinDigits(input.value + key)
  if (event.detail) input.focus()
  input.dispatchEvent(new Event('input', {bubbles: true}))
}

export function createLock({t, locale, inputMode, pinStore, userName, signInView, toast, trapFocus, releaseFocus, isSignedIn, autoApplies, isOffline, onSignIn, storage = window.sessionStorage, readMinutes = readAutoLockMinutes, now = Date.now}) {
  const dialogShell = createDialogShell(t)
  const text = key => escapeHtml(t(key))
  const pinHost = document.createElement('div')
  const warningHost = document.createElement('div')
  const lockHost = document.createElement('div')
  const fadeLockMessage = createMessageFade()
  const newPinProblem = createFieldProblem()
  pinHost.dataset.lockPinHost = ''
  warningHost.dataset.lockWarningHost = ''
  lockHost.dataset.lockHost = ''
  document.body.append(pinHost, warningHost, lockHost)

  let locked = null
  let warning = false
  let pinRequest = null
  let covered = []
  let lastActive = now()
  const controller = new AbortController()
  const {signal} = controller

  const limit = () => readMinutes() * 60000
  const find = selector => lockHost.querySelector(selector)

  const pinField = (id, label, {labelClass, autocomplete, describedBy}) => `<div class="grid w-full justify-items-center gap-2">
    <label class="${labelClass}" for="${id}">${text(label)}</label>
    <input id="${id}" data-pin="center" type="password" inputmode="${inputMode.touch ? 'none' : 'numeric'}" autocomplete="${autocomplete}" aria-describedby="${describedBy}">
  </div>`
  const keypad = action =>
    inputMode.touch ? `<div class="mx-auto mt-4 w-full max-w-xs">${keypadMarkup(t, action, {decimal: false})}</div>` : ''

  /* ---------- the lock screen ---------- */

  function cover() {
    covered = [...document.body.children].filter(
      node => !node.inert && node !== lockHost && !node.matches('#kit, #kit-pill, #toasts'))
    for (const node of covered) node.inert = true
  }
  function uncover() {
    for (const node of covered) node.inert = false
    covered = []
  }
  const persist = () => {
    try {
      storage.setItem(LOCK_KEY, JSON.stringify({failed: locked.failed}))
    } catch {}
  }

  // The sign-in background and language menu, so both screens look the same.
  function frame() {
    lockHost.innerHTML = `<div class="fixed inset-0 z-[350] flex flex-col bg-surface text-ink" role="dialog" aria-modal="true" aria-labelledby="lock-title" data-lock>
      <div class="relative z-[1] min-h-0 flex-1 overflow-y-auto">
        <div class="grid min-h-full w-full place-items-center px-4 py-4 sm:py-8">
          <form class="flex w-full max-w-[480px] flex-col items-center rounded-lg border border-line bg-surface px-6 py-6 text-center [box-shadow:var(--shadow-1)] sm:px-8 sm:py-8" novalidate></form>
        </div>
      </div>
      <footer class="relative z-[1] flex w-full justify-center px-4 py-1 text-xs text-muted sm:py-4"></footer>
    </div>`
    const background = signInView?.querySelector('.lp-orbs')?.cloneNode(true)
    // The copy takes the shapes only; background effects paints the lock screen itself.
    background?.classList.remove('fx-filtered')
    background?.querySelector('.fx-canvas')?.remove()
    if (background) find('[data-lock]').prepend(background)
    const language = signInView?.querySelector('.si-language')?.cloneNode(true)
    if (!language) return
    language.open = false
    language.querySelector('summary').removeAttribute('id')
    for (const radio of language.querySelectorAll('input')) radio.name = 'skey-lock-language'
    find('footer').append(language)
    // Sign in leaves the page while signed in, so its menu can be a language behind.
    const current = language.querySelector(`[data-si-language="${document.documentElement.lang}"]`)
    if (!current) return
    current.querySelector('input').checked = true
    language.querySelector('[data-si-language-current]').textContent = current.querySelector('span').textContent
    language.querySelector('[role="radiogroup"]').setAttribute('aria-label', t('Language'))
  }

  function render() {
    const form = find('form')
    const value = find('#lock-pin')?.value ?? ''
    const hadFocus = form.contains(document.activeElement)
    form.innerHTML = `<img src="/logo-skey.png" alt="Skey ERP" class="h-[58px] w-auto" data-skey-logo>
      <h1 id="lock-title" class="mt-6 text-display font-semibold leading-8 text-balance">${text('Screen locked')}</h1>
      <p class="mt-2 text-base text-muted" data-lock-intro>${text('Enter your PIN to continue where you left off.')}</p>
      <p class="mt-4 w-full rounded-md border border-line bg-[var(--line-2)] px-2 py-1 text-sm"><b><bdi>${escapeHtml(userName)}</bdi></b></p>
      <div class="mt-4 w-full" data-lock-entry>${pinField('lock-pin', 'PIN', {labelClass: 'text-xs font-medium text-muted', autocomplete: 'off', describedBy: 'lock-message'})}</div>
      <p id="lock-message" role="alert" class="mt-3 ${ERROR_CLASS}"></p>
      <div class="w-full" data-lock-keys>${keypad('lock-key')}</div>
      <button type="submit" class="lbtn pri mt-4 w-full justify-center text-sm">${text('Unlock')}</button>
      <p class="mt-3 w-full text-sm text-muted"><span data-lock-hint>${text('Don’t remember your PIN?')}</span> <button type="button" data-lock-forgot>${text('Sign in again')}</button></p>
      <button type="button" class="lbtn out mt-5 w-full justify-center text-sm" data-lock-switch>${text('Sign in as another user')}</button>`
    mountPinInput(find('#lock-pin')).value = value
    paint()
    if (hadFocus) focusEntry()
  }

  // Without a PIN, or with no attempts left, only signing in again is open.
  const blocked = () => !pinStore.has() || locked.failed >= MAX_ATTEMPTS

  function paint() {
    const closed = blocked()
    for (const control of lockHost.querySelectorAll('#lock-pin, [data-action="lock-key"], button[type="submit"]'))
      control.disabled = closed
    for (const part of lockHost.querySelectorAll('[data-lock-intro], [data-lock-entry], [data-lock-keys], [data-lock-hint], button[type="submit"]'))
      part.hidden = closed
    find('[data-lock-forgot]').className = closed ? 'lbtn pri w-full justify-center text-sm' : LINK_CLASS
    const fallback = !closed ? '' : pinStore.has() ? 'No attempts left. Sign in again to continue.' : 'Sign in again to continue.'
    const {key = fallback, values = {}} = locked.message ?? {}
    find('#lock-message').textContent = Object.entries(values).reduce(
      (message, [name, value]) => message.replaceAll(`{${name}}`, String(value)), key ? t(key) : '')
    if (locked.message) find('#lock-pin').setAttribute('aria-invalid', 'true')
    else find('#lock-pin').removeAttribute('aria-invalid')
    // Keyed by the untranslated message, so a language redraw does not fade it again.
    fadeLockMessage('lock', find('#lock-message'), key ? JSON.stringify({key, values}) : '')
  }

  const focusEntry = () => (find('#lock-pin:not(:disabled)') ?? find('[data-lock-forgot]'))?.focus()

  function say(key, values) {
    if (!locked) return
    locked.message = key ? {key, values} : null
    paint()
  }

  function show(failed = 0) {
    closeWarning()
    closePinDialog()
    if (!locked) cover()
    locked = {failed, message: null}
    persist()
    if (!find('[data-lock]')) frame()
    render()
    trapFocus(find('[data-lock]'))
    focusEntry()
  }

  function release() {
    closeWarning()
    closePinDialog()
    lastActive = now()
    try {
      storage.removeItem(LOCK_KEY)
    } catch {}
    if (!locked) return
    locked = null
    uncover()
    lockHost.innerHTML = ''
    releaseFocus()
  }

  function leave({recover = false, another = false, notice} = {}) {
    if (isOffline()) return say(OFFLINE_MESSAGE)
    if (recover) pinStore.forget()
    release()
    onSignIn({recover, another})
    if (notice) toast({tone: 'info', title: notice})
  }

  function submit() {
    if (blocked()) return
    const input = find('#lock-pin')
    if (!PIN_PATTERN.test(input.value)) return say('PIN must be 4–6 digits.')
    if (pinStore.verify(input.value)) return release()
    locked.failed += 1
    persist()
    input.value = ''
    if (locked.failed >= MAX_ATTEMPTS) {
      if (!isOffline()) return leave({recover: true, notice: t('Too many wrong PINs. Sign in again.')})
      say(OFFLINE_MESSAGE)
    } else if (locked.failed >= SHOW_REMAINING_FROM) {
      say('Incorrect PIN. Attempts left: {count}.', {count: MAX_ATTEMPTS - locked.failed})
    } else say('Incorrect PIN.')
    focusEntry()
  }

  lockHost.addEventListener('submit', event => {
    event.preventDefault()
    submit()
  }, {signal})
  // A sixth digit completes the longest PIN, so it unlocks without a button.
  lockHost.addEventListener('input', event => {
    if (event.target.id !== 'lock-pin') return
    say(null)
    if (event.target.value.length === PIN_LENGTH) submit()
  }, {signal})
  lockHost.addEventListener('click', event => {
    if (event.target.closest('[data-lock-forgot]')) return leave({recover: true})
    if (event.target.closest('[data-lock-switch]')) return leave({another: true})
    const key = event.target.closest('[data-action="lock-key"]')?.dataset.key
    if (key) pressKey(find('#lock-pin'), key, event)
  }, {signal})
  // Keys typed on the lock screen stay on it.
  lockHost.addEventListener('keydown', event => {
    event.stopPropagation()
    const menu = event.key === 'Escape' && find('.si-language[open]')
    if (!menu) return
    menu.open = false
    menu.querySelector('summary').focus()
  }, {signal})

  /* ---------- setting a PIN ---------- */

  const newPinFields = () => ['#lock-new-pin', '#lock-new-pin2'].map(selector => pinHost.querySelector(selector))

  function askForPin(then, {optional}) {
    pinRequest = {then, optional, field: 'lock-new-pin', step: 1}
    renderPinDialog()
    trapFocus(pinHost.querySelector('.dlg'))
    newPinFields()[0].focus()
  }

  // Setting a PIN is two steps in one dialog: choose it, then type it again.
  function goToStep(step) {
    pinRequest.step = step
    pinRequest.field = step === 1 ? 'lock-new-pin' : 'lock-new-pin2'
    if (step === 1) newPinFields()[1].value = ''
    renderPinDialog()
    pinHost.querySelector(`#${pinRequest.field}`).focus()
  }

  function renderPinDialog() {
    const values = newPinFields().map(input => input?.value ?? '')
    const {step} = pinRequest
    const field = (id, label, own) => `<div data-pin-step="${own}"${step === own ? '' : ' hidden'}>${pinField(id, label, {labelClass: 'text-body font-semibold', autocomplete: 'new-password', describedBy: 'lock-new-error'})}</div>`
    const ready = PIN_PATTERN.test(values[0])
    const markup = dialogShell({
      titleId: 'lock-new-title',
      title: text('Set your PIN'),
      subtitle: `<span class="font-semibold text-accent">${text(step === 1 ? 'Step 1 of 2' : 'Step 2 of 2')}</span> · ${text(step === 1 ? '4 to 6 digits. It unlocks the screen and signs you in on this device.' : 'Enter the same PIN again to confirm it.')}`,
      body: `${field('lock-new-pin', 'PIN', 1)}${field('lock-new-pin2', 'Confirm PIN', 2)}<p id="lock-new-error" role="alert" class="${ERROR_CLASS}"></p>${keypad('lock-new-key')}`,
      footer: step === 1
        ? `<button type="button" class="lbtn out ms-auto" ${pinRequest.optional ? 'data-lock-skip' : 'data-action="dialog-close"'}>${text(pinRequest.optional ? 'Not now' : 'Cancel')}</button>
        <button type="button" class="lbtn pri disabled:cursor-not-allowed disabled:opacity-55" data-lock-next${ready ? '' : ' disabled'}>${text('Continue')}</button>`
        : `<button type="button" class="lbtn out ms-auto" data-lock-prev>${text('Back')}</button>
        <button type="button" class="lbtn pri" data-lock-save>${text('Save PIN')}</button>`,
    })
    // An open dialog keeps its frame, so the focus trap stays on it.
    const open = pinHost.querySelector('.dlg')
    if (open) {
      const next = document.createElement('template')
      next.innerHTML = markup
      open.replaceChildren(...next.content.querySelector('.dlg').childNodes)
    } else pinHost.innerHTML = markup
    mountPinInputs(pinHost)
    newPinFields().forEach((input, index) => (input.value = values[index]))
    // The message node is new on every draw, so the next refusal is a new one.
    clearNewPinProblem()
  }

  function closePinDialog() {
    if (!pinRequest) return
    pinRequest = null
    pinHost.innerHTML = ''
    releaseFocus()
  }

  function refuse(input, key) {
    for (const field of newPinFields()) if (field !== input) field.removeAttribute('aria-invalid')
    newPinProblem(input, pinHost.querySelector('#lock-new-error'), t(key))
  }
  const clearNewPinProblem = () => {
    const error = pinHost.querySelector('#lock-new-error')
    for (const field of newPinFields()) newPinProblem(field, error, '')
  }

  function savePin() {
    const [first, second] = newPinFields()
    const fail = (input, key) => {
      refuse(input, key)
      input.focus()
    }
    if (!PIN_PATTERN.test(first.value)) {
      goToStep(1)
      return fail(first, 'PIN must be 4–6 digits.')
    }
    if (first.value !== second.value) {
      second.value = ''
      return fail(second, 'PINs do not match.')
    }
    pinStore.set(first.value)
    const {then} = pinRequest
    closePinDialog()
    toast({tone: 'ok', title: t('PIN code saved')})
    then()
  }

  pinHost.addEventListener('click', event => {
    if (event.target.closest('[data-lock-save]')) return savePin()
    if (event.target.closest('[data-lock-next]')) return PIN_PATTERN.test(newPinFields()[0].value) && goToStep(2)
    if (event.target.closest('[data-lock-prev]')) return goToStep(1)
    if (event.target.closest('[data-lock-skip]')) {
      const {then} = pinRequest
      closePinDialog()
      return then()
    }
    const key = event.target.closest('[data-action="lock-new-key"]')?.dataset.key
    if (key) return pressKey(pinHost.querySelector(`#${pinRequest.field}`), key, event)
    if (event.target.closest('[data-action="dialog-close"]') || event.target.matches('[data-pos-dialog-scrim]')) closePinDialog()
  }, {signal})
  // The keypad types into the PIN field used last.
  pinHost.addEventListener('focusin', event => {
    if (event.target.matches('input')) pinRequest.field = event.target.id
  }, {signal})
  pinHost.addEventListener('input', event => {
    const [first, second] = newPinFields()
    clearNewPinProblem()
    if (event.target === first) {
      const next = pinHost.querySelector('[data-lock-next]')
      if (next) next.disabled = !PIN_PATTERN.test(first.value)
      // A full six digits cannot grow, so it moves on by itself.
      if (first.value.length === PIN_LENGTH) goToStep(2)
    } else if (pinMismatch(first.value, second.value)) {
      refuse(second, 'PINs do not match.')
    }
  }, {signal})
  pinHost.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key === 'Tab') return
    event.stopPropagation()
    if (event.key === 'Enter' && event.target.matches('input')) {
      event.preventDefault()
      if (pinRequest.step === 1) PIN_PATTERN.test(newPinFields()[0].value) && goToStep(2)
      else savePin()
    }
  }, {signal})

  /* ---------- the automatic lock ---------- */

  function showWarning(seconds) {
    if (warning) {
      warningHost.querySelector('[data-lock-seconds]').textContent = seconds
      return
    }
    warning = true
    const hasPin = pinStore.has()
    const sentence = hasPin ? 'The screen locks in {seconds} seconds.' : 'You will be signed out in {seconds} seconds.'
    warningHost.innerHTML = dialogShell({
      titleId: 'lock-warning-title',
      title: text(hasPin ? 'Screen is about to lock' : 'You are about to be signed out'),
      body: `<p class="text-body">${text(sentence).replace('{seconds}', `<b class="tabular-nums" data-lock-seconds>${seconds}</b>`)}</p>`,
      footer: `<button type="button" class="lbtn out" data-lock-now>${text(hasPin ? 'Lock now' : 'Set your PIN')}</button>
        <button type="button" class="lbtn pri ms-auto" data-lock-stay>${text('Stay unlocked')}</button>`,
    })
    trapFocus(warningHost.querySelector('.dlg'))
    warningHost.querySelector('[data-lock-stay]').focus()
  }

  function closeWarning() {
    if (!warning) return
    warning = false
    warningHost.innerHTML = ''
    releaseFocus()
  }

  function stay() {
    lastActive = now()
    closeWarning()
  }

  warningHost.addEventListener('click', event => {
    if (event.target.closest('[data-lock-now]')) {
      stay()
      return pinStore.has() ? show() : askForPin(() => {}, {optional: false})
    }
    if (event.target.closest('[data-lock-stay], [data-action="dialog-close"]') || event.target.matches('[data-pos-dialog-scrim]')) stay()
  }, {signal})
  warningHost.addEventListener('keydown', event => event.stopPropagation(), {signal})

  function tick() {
    if (locked || !isSignedIn() || !autoApplies()) {
      lastActive = now()
      return closeWarning()
    }
    const left = lastActive + limit() - now()
    if (left <= 0) {
      closeWarning()
      closePinDialog()
      // Signing in needs a connection: without a PIN and offline, stay covered.
      if (pinStore.has() || isOffline()) return show()
      return leave({notice: t('Signed out after being idle.')})
    }
    if (left <= WARNING_SECONDS * 1000) return showWarning(Math.ceil(left / 1000))
    closeWarning()
  }

  function noteActivity() {
    if (warning) return
    // After the device slept past the limit, lock before the new input counts.
    if (now() - lastActive >= limit()) tick()
    lastActive = now()
  }

  for (const type of ['pointerdown', 'pointermove', 'wheel', 'input'])
    window.addEventListener(type, noteActivity, {capture: true, passive: true, signal})
  window.addEventListener('keydown', event => {
    if (warning) {
      if (event.key === 'Tab' || (warningHost.contains(event.target) && (event.key === 'Enter' || event.key === ' '))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      return stay()
    }
    noteActivity()
    if (!locked || event.key === 'Tab' || lockHost.contains(event.target) || event.target.closest?.('#kit')) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }, {capture: true, signal})
  document.addEventListener('visibilitychange', () => document.hidden || tick(), {signal})
  window.addEventListener('online', () => say(null), {signal})
  const timer = setInterval(tick, 1000)
  const redraw = () => {
    if (locked) render()
    if (pinRequest) renderPinDialog()
  }
  const unsubscribeInput = inputMode.subscribe(({changed}) => changed && redraw())
  const unsubscribeLocale = locale.subscribe(redraw)

  return {
    get locked() {
      return Boolean(locked)
    },
    /** Lock now. A user without a PIN sets one first. */
    lock() {
      if (!isSignedIn() || locked) return
      if (!pinStore.has()) return askForPin(() => show(), {optional: false})
      show()
    },
    /** Run `then`, offering a user without a PIN to set one on the way. */
    offerPin(then) {
      if (pinStore.has()) return then()
      askForPin(then, {optional: true})
    },
    /** Put the lock back after a reload. */
    restore() {
      let saved = null
      try {
        saved = JSON.parse(storage.getItem(LOCK_KEY))
      } catch {}
      if (!saved || !isSignedIn()) return release()
      if (!pinStore.has() && !isOffline()) return leave()
      show(saved.failed || 0)
    },
    /** Show the idle warning now (prototype controls). */
    warnNow() {
      lastActive = now() - limit() + WARNING_SECONDS * 1000
      tick()
    },
    /** The connection changed: drop a stale offline message. */
    refresh: () => say(null),
    release,
    dispose() {
      release()
      clearInterval(timer)
      controller.abort()
      unsubscribeInput()
      unsubscribeLocale()
      pinHost.remove()
      warningHost.remove()
      lockHost.remove()
    },
  }
}
