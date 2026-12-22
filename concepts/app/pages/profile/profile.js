import {uiLocale} from '../../core/locale.js'
// Profile page factory — composes the identity header, Scroll Navigator,
// section bodies, security dialogs, and device list into one Page-contract
// object, the same shape pages/customers/record.js's recordPage returns
// (id, roots, activate, deactivate, dispose), registered in main.js's
// pageRegistry and driven by core/navigation.js's real navigator.

import {PROFILE_SECTION_ORDER, PROFILE_SECTIONS} from './fields.js'
import {createProfileScrollNavigator, renderProfileScrollNav} from './layout.js'
import {readSequencesEnabled, saveSequencesEnabled} from '../../core/shortcut-preferences.js'
import {createProTips} from '../../core/protips.js'
import {renderProfileSections} from './sections.js'
import {renderLoginLogTable} from './devices.js'
import {createSecurityDialogs} from './security-dialogs.js'

// Every editable-fields tab (Profile, Employee details, Contact details)
// follows the identical save/undo contract: a storage
// key, a map of {field: elementId}, and the shared bar ids sections.js's
// renderSaveBar stamped for that tab (profile-<key>-save/-undo). Appearance
// applies instantly (no bar, no entry here) and Security/Sessions are
// action dialogs and lists, not field forms.
const EDITABLE_TABS = {
  profile: {
    storageKey: 'skey-proto-profile-personal',
    fields: {
      name: 'profile-name',
      jobTitle: 'profile-job-title',
      email: 'profile-email',
      phone: 'profile-phone',
      timezone: 'profile-timezone',
    },
  },
  employee: {
    storageKey: 'skey-proto-profile-employee',
    fields: {
      workPhone: 'profile-employee-work-phone',
      extension: 'profile-employee-extension',
      officeLocation: 'profile-employee-office-location',
    },
  },
  contact: {
    storageKey: 'skey-proto-profile-contact',
    fields: {
      address: 'profile-contact-address',
      addressDetails: 'profile-contact-address-details',
      city: 'profile-contact-city',
      state: 'profile-contact-state',
      country: 'profile-contact-country',
      postalCode: 'profile-contact-postal-code',
      phone: 'profile-contact-phone',
      email: 'profile-contact-email',
      mobile: 'profile-contact-mobile',
      website: 'profile-contact-website',
    },
  },
}

function readSavedFields(storage, storageKey, editableFields) {
  try {
    const saved = JSON.parse(storage.getItem(storageKey) || '{}')
    if (!saved || Array.isArray(saved) || typeof saved !== 'object') return {}
    return Object.fromEntries(
      Object.keys(editableFields)
        .filter(key => typeof saved[key] === 'string')
        .map(key => [key, saved[key]])
    )
  } catch {
    return {}
  }
}

export function createProfile({root, encodeHtml, currentUser, employeeDetails, contactDetails, loginLogRows, activityRows = [], storage, toast, trapFocus, releaseFocus, pinStore, proTips = createProTips(), syncAppearanceControls, bindAppearanceSection, languageControls, applyDataI18n, onSectionChange}) {
  const navMount = root.querySelector('#profile-scroll-nav-mount')
  const contentMount = root.querySelector('#profile-scroll-content')
  const canvas = root.querySelector('#profile-canvas')
  const savedProfileDetails = {...currentUser, ...readSavedFields(storage, EDITABLE_TABS.profile.storageKey, EDITABLE_TABS.profile.fields)}
  const savedEmployeeDetails = {...employeeDetails, ...readSavedFields(storage, EDITABLE_TABS.employee.storageKey, EDITABLE_TABS.employee.fields)}
  const savedContactDetails = {...contactDetails, ...readSavedFields(storage, EDITABLE_TABS.contact.storageKey, EDITABLE_TABS.contact.fields)}

  // render() runs once, on the very first activate() call -- whatever
  // section that first activate({section}) asked for should already be
  // the one visible on first paint (renderProfileSections' activeKey),
  // not always 'profile' with a flash-correction right after.
  let initialSection = 'profile'
  const profileState = {activeSection: 'profile'}
  let scrollNavigator = null
  let securityDialogs = null
  let rendered = false

  // Same collapse contract pages/invoices/record.js wires for its own
  // .rec-card instances: click the header, flip aria-expanded, toggle the
  // body's hidden attribute. Shared so it can be re-applied to a single
  // section's cards after a targeted re-render (refreshAccountAndSecurity),
  // not just once over the whole page on first render().
  function bindCardCollapse(scope) {
    scope.querySelectorAll('.rec-card-hd').forEach(hd => {
      hd.addEventListener('click', () => {
        const open = hd.getAttribute('aria-expanded') === 'true'
        hd.setAttribute('aria-expanded', String(!open))
        hd.nextElementSibling.hidden = open
      })
    })
  }

  // Same contract on every editable-fields tab (Profile, Employee details,
  // Contact details): the Save/Undo bar (sections.js's
  // renderSaveBar) starts disabled, an `input` on any field in the tab
  // enables both buttons, Save persists + disables the bar again, Undo
  // restores the last-saved values + disables the bar. This is the ERP-
  // standard "form is clean until touched" pattern, applied identically
  // everywhere instead of some tabs saving instantly and others not saving
  // at all.
  function bindEditableTab(key, savedDetails) {
    const {fields, storageKey} = EDITABLE_TABS[key]
    const controls = Object.fromEntries(
      Object.entries(fields).map(([field, id]) => [field, document.getElementById(id)])
    )
    const undoButton = document.getElementById(`profile-${key}-undo`)
    const saveButton = document.getElementById(`profile-${key}-save`)

    const setDirty = dirty => {
      undoButton.disabled = !dirty
      saveButton.disabled = !dirty
    }
    const restoreSavedDetails = () => {
      Object.entries(controls).forEach(([field, control]) => {
        control.value = savedDetails[field]
      })
      setDirty(false)
    }

    Object.values(controls).forEach(control =>
      control.addEventListener('input', () => setDirty(true))
    )
    undoButton.addEventListener('click', () => {
      restoreSavedDetails()
      toast({
        tone: 'ok',
        title: 'Changes discarded',
        body: uiLocale.t("{v0} is back to its last saved values.").replace('{v0}', () => uiLocale.t(String(PROFILE_SECTIONS[key].title))),
      })
    })
    saveButton.addEventListener('click', () => {
      const editableDetails = Object.fromEntries(
        Object.entries(controls).map(([field, control]) => [field, control.value.trim()])
      )
      storage.setItem(storageKey, JSON.stringify(editableDetails))
      Object.assign(savedDetails, editableDetails)
      restoreSavedDetails()
      toast({tone: 'ok', title: uiLocale.t("{v0} saved").replace('{v0}', () => uiLocale.t(String(PROFILE_SECTIONS[key].title)))})
    })
    setDirty(false)
  }

  function bindEditableTabs() {
    bindEditableTab('profile', savedProfileDetails)
    bindEditableTab('employee', savedEmployeeDetails)
    bindEditableTab('contact', savedContactDetails)
  }

  function syncProTipsToggle() {
    const tipsToggle = contentMount.querySelector('[data-protips-enabled]')
    if (tipsToggle) tipsToggle.checked = proTips.isEnabled()
  }

  function render() {
    profileState.activeSection = initialSection
    navMount.innerHTML = renderProfileScrollNav(PROFILE_SECTION_ORDER, PROFILE_SECTIONS, profileState.activeSection, encodeHtml)
    contentMount.innerHTML = renderProfileSections({currentUser: savedProfileDetails, employeeDetails: savedEmployeeDetails, contactDetails: savedContactDetails, encodeHtml, activityRows, activeKey: initialSection, language: languageControls?.getSelected?.() ?? 'en'})

    document.getElementById('profile-login-log').innerHTML = renderLoginLogTable(loginLogRows, encodeHtml)

    // Dialogs live outside the rendered sections. Bind their shared forms
    // once, including when authentication refreshes the Profile identity.
    if (!securityDialogs) {
      securityDialogs = createSecurityDialogs({trapFocus, releaseFocus, toast, pinStore})
      securityDialogs.bind()
    }
    document.querySelector('[data-profile-open-change-password]').addEventListener('click', () => securityDialogs.openChangePassword())
    document.querySelector('[data-profile-open-set-pin]').addEventListener('click', () => securityDialogs.openSetPin())
    bindEditableTabs()

    // The Language select is not part of the Save/Undo contract: picking a
    // language applies immediately (like Appearance does) through the same
    // selectLanguage() the avatar menu's Language submenu uses, so it never
    // dirties the Profile bar. localeControls keeps its value in sync when
    // the language changes anywhere else.
    const languageSelect = document.getElementById('profile-language')
    languageSelect?.addEventListener('change', () => languageControls?.select?.(languageSelect.value))

    navMount.querySelectorAll('[data-profile-scroll-section]').forEach(button =>
      button.addEventListener('click', () => setSection(button.dataset.profileScrollSection))
    )

    bindCardCollapse(contentMount)

    bindAppearanceSection?.()
    syncAppearanceControls?.()
    const sequenceToggle = contentMount.querySelector('[data-shortcut-sequences]')
    if (sequenceToggle) {
      sequenceToggle.checked = readSequencesEnabled()
      sequenceToggle.addEventListener('change', () => saveSequencesEnabled(sequenceToggle.checked))
    }
    const tipsToggle = contentMount.querySelector('[data-protips-enabled]')
    syncProTipsToggle()
    tipsToggle?.addEventListener('change', () => proTips.setEnabled(tipsToggle.checked))
    const restoreTips = contentMount.querySelector('[data-protips-restore]')
    restoreTips?.addEventListener('click', () => {
      proTips.reset()
      syncProTipsToggle()
      toast({tone: 'ok', title: uiLocale.t('ProTips are on again.')})
    })
  }

  // `silent`: the caller already owns the URL (a search result's section and
  // setting arrive in one navigation), so no second history entry is pushed.
  function setSection(key, {silent = false} = {}) {
    if (!PROFILE_SECTION_ORDER.includes(key)) return
    scrollNavigator?.activateSection(key)
    /* Routing v1: explicit section choices are addressable as
       /profile?section=… — the URL follows the selection (history pushes
       are managed by the caller through syncUrl). */
    if (!silent) onSectionChange?.(key)
  }

  // Search opens a setting directly: show its section, open its card when it
  // is collapsed, bring it to the middle of the view and put focus on the
  // existing control. The focus ring is the only cue (#219).
  function revealSetting(key) {
    const target = contentMount.querySelector(`[data-profile-setting="${CSS.escape(key)}"]`)
    if (!target) return
    const section = target.closest('[data-profile-scroll-target]')?.dataset.profileScrollTarget
    if (section) setSection(section, {silent: true})
    const header = target.closest('.rec-card')?.querySelector('.rec-card-hd')
    if (header?.getAttribute('aria-expanded') === 'false') header.click()
    const focusable = target.matches('button, input, select, textarea')
      ? target
      : target.querySelector('[aria-checked="true"]') || target.querySelector('button, input, select')
    target.scrollIntoView({block: 'center'})
    focusable?.focus({preventScroll: true})
  }

  function activate({section, setting} = {}) {
    if (!rendered) {
      if (PROFILE_SECTION_ORDER.includes(section)) initialSection = section
      render()
      scrollNavigator = createProfileScrollNavigator({root: canvas, sectionOrder: PROFILE_SECTION_ORDER, profileState})
      rendered = true
    } else {
      setSection(section || 'profile', {silent: Boolean(setting)})
    }
    // The section markup is generated in English, so data-i18n labels only
    // become Arabic when applyDataI18n runs against them: on every
    // activate — including re-activations after the language changed while
    // this view was detached (applyLocale's document walk can't see it).
    applyDataI18n?.()
    syncProTipsToggle()
    if (setting) revealSetting(setting)
    // Same detachment caveat for the Language select: while detached,
    // localeControls' syncLanguageControls can't reach it, so re-sync the
    // current selection here instead of trusting the value render() wrote.
    const languageSelect = document.getElementById('profile-language')
    if (languageSelect) languageSelect.value = languageControls?.getSelected?.() ?? 'en'
  }

  function deactivate() {
    scrollNavigator?.stopTracking()
  }

  function dispose() {
    deactivate()
    rendered = false
  }

  function setIdentity(identity) {
    // Authentication owns identity; stale saved profile fields must not
    // replace the authenticated name or email on the next activation.
    Object.assign(savedProfileDetails, {name: identity.name, email: identity.email})
    storage.setItem(EDITABLE_TABS.profile.storageKey, JSON.stringify(savedProfileDetails))
    dispose()
  }

  return {setIdentity, id: 'profile', roots: {root}, activate, deactivate, dispose, setSection}
}
