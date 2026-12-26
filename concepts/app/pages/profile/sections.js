// Profile page section bodies. Each group of fields is wrapped in the
// codebase's shared .rec-card/.rec-card-hd/.rec-card-body primitive (the
// same one pages/invoices/templates.html and the customer record's own
// renderSection/renderCollapsible already use) instead of a bespoke
// fieldset-legend pattern, so these cards automatically follow the
// prototype's card-style toggle (standard vs. fieldset, body.cards-fieldset
// in styles/tailwind/customers.css) exactly like every other record page.
// The Appearance section's field markup (ids, structure) stays verbatim —
// only its outer wrapper changes — since shell/appearance.js's
// bindAppearanceSection() depends on those exact ids existing.

import {PROFILE_SECTIONS} from './fields.js'
import {LANGUAGES} from '../../core/locale.js'
import {renderToggle} from '../../components/toggle.js'
import {renderBackgroundEffectsFields} from './background-effects-card.js'

// Exported so profile.js's refreshAccountAndSecurity (targeted re-render of
// a single section after a dialog closes) can rebuild the exact same
// heading markup instead of duplicating it and risking drift.
export function renderSectionHeading(key, encodeHtml) {
  const section = PROFILE_SECTIONS[key]
  return `<h2 class="profile-section-heading text-subject font-semibold text-ink mb-1" data-i18n="${encodeHtml(section.title)}">${encodeHtml(section.title)}</h2><p class="profile-section-description text-body text-muted mb-3!" data-i18n="${encodeHtml(section.description)}">${encodeHtml(section.description)}</p>`
}

// .rec-card-hd is the clickable collapse toggle — same contract
// pages/invoices/record.js wires for its own .rec-card instances
// (click flips aria-expanded and hides/shows nextElementSibling), so the
// same delegated listener works for both without a profile-specific
// collapse mechanism.
//
function renderCard(title, bodyHtml, extraClass = '') {
  const classAttr = extraClass ? `${extraClass} rec-card` : 'rec-card'
  const setting = /data-profile-setting="([^"]+)"/.exec(bodyHtml)?.[1]
  const settingAttr = setting ? ` data-profile-setting-card="${setting}"` : ''
  return `<div${settingAttr} class="${classAttr} [border:1px_solid_var(--line)] rounded-lg mb-3! overflow-hidden">
    <button type="button" class="rec-card-hd flex items-center justify-between gap-2 w-full text-start [padding:var(--ds-space-100)_var(--ds-space-150)] [font-size:12.5px]! font-bold! bg-[var(--line-2)]! border-0! [cursor:pointer]" aria-expanded="true"><span class="flex items-center gap-1.5" data-i18n="${title}">${title}</span></button>
    <div class="rec-card-body [padding:var(--ds-space-150)]">${bodyHtml}</div>
  </div>`
}

// Shared Save/Undo bar for every editable-fields tab (Profile, Employee
// details, Contact details) — one bar per tab instead of
// per-card, sticky at the tab's bottom, disabled until profile.js's dirty
// tracking (bindEditableTab) flips a field. Appearance applies instantly
// (its own established pattern) and Security/Sessions are action dialogs
// and lists, not field forms, so neither gets this bar.
function renderSaveBar(key) {
  return `<div class="profile-save-bar sticky bottom-0 z-10 flex justify-end gap-2 [padding:var(--ds-space-100)_var(--ds-space-150)] mt-3! border-t border-line bg-surface" data-profile-save-bar="${key}">
    <button type="button" class="lbtn out" id="profile-${key}-undo" disabled data-i18n="Undo">Undo</button>
    <button type="button" class="lbtn pri" id="profile-${key}-save" disabled data-i18n="Save">Save</button>
  </div>`
}

// .rec-field is the app's shared field-wrapper class: the prototype's
// #input-style demo control (standard/floating/inline) targets .rec-field
// directly, so every real field on every record page (pages/customers/
// fields.js, pages/invoices/templates.html) carries this exact class plus
// this exact utility set — copied verbatim here rather than inventing a
// separate input treatment for the profile page.
const REC_FIELD_CLASS =
  'rec-field'

function renderProfileField({
  id,
  label,
  type = 'text',
  value,
  encodeHtml,
  readonly = false,
  options,
  setting,
}) {
  const controlAttrs = (readonly ? ' disabled' : '') + (setting ? ` data-profile-setting="${setting}"` : '')
  if (type === 'select') {
    const optionMarkup = options
      .map(
        opt =>
          `<option value="${encodeHtml(opt.value)}"${opt.lang ? ` lang="${encodeHtml(opt.lang)}"` : ` data-i18n="${encodeHtml(opt.label)}"`}${opt.value === value ? ' selected' : ''}>${encodeHtml(opt.label)}</option>`
      )
      .join('')
    return `<div class="${REC_FIELD_CLASS}"><label for="${id}" data-i18n="${encodeHtml(label)}">${encodeHtml(label)}</label><select id="${id}"${controlAttrs}>${optionMarkup}</select></div>`
  }
  return `<div class="${REC_FIELD_CLASS}"><label for="${id}" data-i18n="${encodeHtml(label)}">${encodeHtml(label)}</label><input id="${id}" type="${type}" value="${encodeHtml(value)}"${controlAttrs}></div>`
}

function renderActivityRow(entry, encodeHtml) {
  return `<div class="flex items-center gap-5 [padding:var(--ds-space-100)] [border-top:1px_solid_var(--line)]">
    <span class="flex-1"><b class="text-body-lg text-ink">${encodeHtml(entry.action)}</b> <span class="text-body-lg text-ink">${encodeHtml(entry.target)}</span></span>
    <span class="text-xs text-muted whitespace-nowrap">${encodeHtml(entry.timestamp)}</span>
  </div>`
}

function renderRecentActivitySection(activityRows, encodeHtml) {
  const rowsHtml = activityRows.map(entry => renderActivityRow(entry, encodeHtml)).join('')
  return renderCard(
    'Recent activity',
    `<div class="[&>div:first-child]:[border-top:0!important]">${rowsHtml}</div>`
  )
}

function renderProfileSection(currentUser, encodeHtml, language = 'en') {
  // Single identity card, fields + photo side-by-side — same
  // customer-identity-body layout the customer record's identity section
  // uses (pages/customers/record.js:160): a fields grid on the start side,
  // a photo box pinned to the end, one card instead of two.
  const initials = encodeHtml(
    (currentUser.name || '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0])
      .join('')
      .toUpperCase() || '?'
  )
  const fieldsHtml = [
    renderProfileField({
      id: 'profile-name',
      label: 'Full name',
      value: currentUser.name,
      encodeHtml,
    }),
    renderProfileField({
      id: 'profile-job-title',
      label: 'Job title',
      value: currentUser.jobTitle,
      encodeHtml,
    }),
    renderProfileField({
      id: 'profile-email',
      label: 'Email',
      type: 'email',
      value: currentUser.email,
      encodeHtml,
    }),
    renderProfileField({
      id: 'profile-phone',
      label: 'Phone',
      type: 'tel',
      value: currentUser.phone,
      encodeHtml,
    }),
    renderProfileField({
      id: 'profile-timezone',
      label: 'Timezone',
      value: currentUser.timezone,
      encodeHtml,
    }),
    // Profile half of the language selector: the same seven-catalog
    // endonym + ISO list the avatar menu's Language submenu shows. The
    // change handler (profile.js) routes it through localeControls'
    // selectLanguage(), so EN/AR switch the app while the demo-only codes
    // stay presentation-only. It is not a Save/Undo field.
    renderProfileField({
      id: 'profile-language',
      setting: 'language',
      label: 'Language',
      type: 'select',
      value: language,
      encodeHtml,
      options: LANGUAGES.map(entry => ({
        value: entry.code,
        label: `${entry.name} (${entry.iso})`,
        lang: entry.code,
      })),
    }),
  ].join('')
  // Photo box matches the customer record's identity-section photo field
  // (pages/customers/record.js: `[border:1px_dashed_var(--line)] rounded-lg`
  // dashed placeholder, label above, action button below) — kept to a
  // static initials circle rather than customer's full image-preview/zoom
  // popover, which is a separate component (images.js) out of this scope.
  const photoBoxHtml = `<div class="${REC_FIELD_CLASS} grid [place-items:center] gap-2 [min-height:120px] [padding:var(--ds-space-150)] [border:1px_dashed_var(--line)] rounded-lg h-full [min-height:280px]">
    <label for="profile-photo-select" data-i18n="Profile photo">Profile photo</label>
    <span class="grid [place-items:center] [width:min(164px,_100%)] [aspect-ratio:1] [padding:0] overflow-hidden text-muted [border:1px_solid_var(--line)] [border-radius:var(--ds-radius-full)] bg-[var(--line-2)] [font-size:20px] font-bold" aria-hidden="true">${initials}</span>
    <button type="button" class="lbtn out" id="profile-photo-select" data-profile-setting="photo"><svg width="15" height="15" aria-hidden="true"><use href="#i-clip" /></svg> <span data-i18n="Select photo">Select photo</span></button>
  </div>`
  return renderCard(
    'Personal information',
    `<div class="grid gap-5 [grid-template-columns:minmax(0,_1fr)_minmax(150px,_260px)] items-start [@media((max-width:theme(--breakpoint-legacy-1439)))]:[grid-template-columns:minmax(0,_1fr)]">
      <div class="profile-personal-fields grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-100)_var(--ds-space-200)] [padding:var(--ds-space-150)]">${fieldsHtml}</div>
      <div class="profile-photo-column [padding:var(--ds-space-150)_var(--ds-space-150)_var(--ds-space-150)_0] [@media((max-width:theme(--breakpoint-legacy-1439)))]:[padding:0_var(--ds-space-150)_var(--ds-space-150)]">${photoBoxHtml}</div>
    </div>`
  )
}

export function renderEmployeeSection(employeeDetails, encodeHtml) {
  const employmentFields = [
    ['number', 'Employee number', 'employeeNumber'],
    ['job-title', 'Job title', 'jobTitle'],
    ['department', 'Department', 'department'],
    ['manager', 'Manager', 'manager'],
    ['branch', 'Branch', 'branch'],
    ['hire-date', 'Hire date', 'hireDate'],
    ['employment-status', 'Employment status', 'employmentStatus'],
  ]
    .map(([id, label, key]) =>
      renderProfileField({
        id: `profile-employee-${id}`,
        label,
        value: employeeDetails[key],
        encodeHtml,
        readonly: true,
      })
    )
    .join('')
  const contactFields = [
    ['work-phone', 'Work phone', 'workPhone', 'tel'],
    ['extension', 'Extension', 'extension', 'text'],
    ['office-location', 'Office location', 'officeLocation', 'text'],
  ]
    .map(([id, label, key, type]) =>
      renderProfileField({
        id: `profile-employee-${id}`,
        label,
        type,
        value: employeeDetails[key],
        encodeHtml,
      })
    )
    .join('')
  return (
    renderCard(
      'Employment',
      `<div class="profile-employee-fields grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-100)_var(--ds-space-200)] [padding:var(--ds-space-150)]">${employmentFields}</div>`
    ) +
    renderCard(
      'Workplace contact',
      `<div class="profile-employee-fields grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-100)_var(--ds-space-200)] [padding:var(--ds-space-150)]">${contactFields}</div>`
    )
  )
}

export function renderContactSection(contactDetails, encodeHtml) {
  const fieldsHtml = [
    ['address', 'Address', 'text'],
    ['address-details', 'Address details', 'text'],
    ['city', 'City', 'text'],
    ['state', 'State', 'text'],
    ['country', 'Country', 'text'],
    ['postal-code', 'Postal Code', 'text'],
    ['phone', 'Phone', 'tel'],
    ['email', 'E-mail', 'email'],
    ['mobile', 'Mobile No.', 'tel'],
    ['website', 'Website', 'url'],
  ]
    .map(([id, label, type]) =>
      renderProfileField({
        id: `profile-contact-${id}`,
        label,
        type,
        value: contactDetails[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())],
        encodeHtml,
      })
    )
    .join('')
  return renderCard(
    'Contact information',
    `<div class="profile-contact-fields grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-100)_var(--ds-space-200)] [padding:var(--ds-space-150)]">${fieldsHtml}</div>`
  )
}

function renderAppearanceSectionFields() {
  // Field ids stay verbatim — shell/appearance.js queries them. Card style
  // and input style write #section-style and #input-style, the same selects
  // the prototype chrome already persists.
  return (
    renderCard(
      'Interface theme',
      `<div class="dgrid appearance-theme-grid grid [grid-template-columns:repeat(3,_1fr)] gap-2" role="radiogroup" aria-label="Interface theme" data-profile-setting="theme">
      <button type="button" class="appearance-theme-card" role="radio" data-appearance-theme="system" aria-checked="true">
        <span class="theme-preview theme-preview-system" data-theme-preview aria-hidden="true"><span class="theme-preview-chrome"><i></i><i></i><i></i></span><span class="theme-preview-sidebar"></span><span class="theme-preview-toolbar"></span><span class="theme-preview-lines"><i></i><i></i><i></i></span></span>
        <span class="theme-choice-label"><span class="theme-choice-radio" aria-hidden="true"></span><span data-i18n="System preference">System preference</span></span>
      </button>
      <button type="button" class="appearance-theme-card" role="radio" data-appearance-theme="light" aria-checked="false">
        <span class="theme-preview theme-preview-light" data-theme-preview aria-hidden="true"><span class="theme-preview-chrome"><i></i><i></i><i></i></span><span class="theme-preview-sidebar"></span><span class="theme-preview-toolbar"></span><span class="theme-preview-lines"><i></i><i></i><i></i></span></span>
        <span class="theme-choice-label"><span class="theme-choice-radio" aria-hidden="true"></span><span data-i18n="Light">Light</span></span>
      </button>
      <button type="button" class="appearance-theme-card" role="radio" data-appearance-theme="dark" aria-checked="false">
        <span class="theme-preview theme-preview-dark" data-theme-preview aria-hidden="true"><span class="theme-preview-chrome"><i></i><i></i><i></i></span><span class="theme-preview-sidebar"></span><span class="theme-preview-toolbar"></span><span class="theme-preview-lines"><i></i><i></i><i></i></span></span>
        <span class="theme-choice-label"><span class="theme-choice-radio" aria-hidden="true"></span><span data-i18n="Dark">Dark</span></span>
      </button>
    </div>
    <label class="appearance-contrast-row">
      <span class="switch relative inline-flex h-[var(--ds-switch-height)] w-[var(--ds-switch-width)] flex-none"><input class="peer absolute inset-0 m-0 cursor-pointer opacity-0" type="checkbox" id="appearance-high-contrast" data-profile-setting="contrast" /><span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-[background] duration-[150ms] before:absolute before:start-0.5 before:top-0.5 before:size-[var(--ds-switch-thumb-size)] before:rounded-full before:bg-inverse before:transition-[translate] before:duration-[150ms] [:where(html[data-motion=reduced])_&]:before:duration-0 before:content-[''] peer-checked:bg-accent peer-checked:before:translate-x-[var(--ds-switch-thumb-travel)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[var(--ds-switch-thumb-travel)]"></span></span>
      <span><strong data-i18n="High contrast">High contrast</strong><small data-i18n="Increase text, border, focus, and control distinction.">Increase text, border, focus, and control distinction.</small></span>
    </label>`,
      'appearance-group-theme'
    ) +
    renderCard(
      'Accent color',
      `<div class="accent-swatches flex items-center gap-2 flex-wrap" role="radiogroup" aria-label="Accent color" data-profile-setting="accent">
      <button type="button" class="accent-swatch [width:28px] [height:28px] touch:size-11 [border-radius:var(--ds-radius-full)] [background:var(--sw)] [border:2px_solid_transparent] [padding:0] [cursor:pointer] [box-shadow:inset_0_0_0_1px_var(--line)]" role="radio" data-accent="#1868DB" data-accent-dark="#669DF1" aria-checked="true" aria-label="Blue (default)" style="--sw: #1868db"></button>
      <button type="button" class="accent-swatch [width:28px] [height:28px] touch:size-11 [border-radius:var(--ds-radius-full)] [background:var(--sw)] [border:2px_solid_transparent] [padding:0] [cursor:pointer] [box-shadow:inset_0_0_0_1px_var(--line)]" role="radio" data-accent="#5B7F24" data-accent-dark="#82B536" aria-checked="false" aria-label="Green" style="--sw: #5b7f24"></button>
      <button type="button" class="accent-swatch [width:28px] [height:28px] touch:size-11 [border-radius:var(--ds-radius-full)] [background:var(--sw)] [border:2px_solid_transparent] [padding:0] [cursor:pointer] [box-shadow:inset_0_0_0_1px_var(--line)]" role="radio" data-accent="#803FA5" data-accent-dark="#B57EDC" aria-checked="false" aria-label="Purple" style="--sw: #803fa5"></button>
      <button type="button" class="accent-swatch [width:28px] [height:28px] touch:size-11 [border-radius:var(--ds-radius-full)] [background:var(--sw)] [border:2px_solid_transparent] [padding:0] [cursor:pointer] [box-shadow:inset_0_0_0_1px_var(--line)]" role="radio" data-accent="#AE2E24" data-accent-dark="#F87168" aria-checked="false" aria-label="Red" style="--sw: #ae2e24"></button>
      <button type="button" class="accent-swatch [width:28px] [height:28px] touch:size-11 [border-radius:var(--ds-radius-full)] [background:var(--sw)] [border:2px_solid_transparent] [padding:0] [cursor:pointer] [box-shadow:inset_0_0_0_1px_var(--line)]" role="radio" data-accent="#946F00" data-accent-dark="#E2B203" aria-checked="false" aria-label="Amber" style="--sw: #946f00"></button>
      <button type="button" class="accent-swatch [width:28px] [height:28px] touch:size-11 [border-radius:var(--ds-radius-full)] [background:var(--sw)] [border:2px_solid_transparent] [padding:0] [cursor:pointer] [box-shadow:inset_0_0_0_1px_var(--line)]" role="radio" data-accent="#206A83" data-accent-dark="#6CC3D5" aria-checked="false" aria-label="Teal" style="--sw: #206a83"></button>
      <div class="accent-custom grid [grid-template-columns:28px_auto_minmax(112px,_1fr)] items-center gap-2 [min-width:min(100%,_240px)]" data-custom-accent data-selected="false">
        <label class="accent-custom-picker relative [width:28px] [height:28px] [border-radius:var(--ds-radius-full)] [cursor:pointer] [&_input]:absolute [&_input]:[inset:0] [&_input]:w-full [&_input]:h-full [&_input]:[padding:0] [&_input]:[opacity:0] [&_input]:[cursor:pointer]" for="appearance-custom-color">
          <input type="color" id="appearance-custom-color" value="#1868db" aria-label="Choose a custom accent color" />
          <span class="accent-custom-swatch block [width:28px] [height:28px] [border:2px_solid_transparent] [border-radius:var(--ds-radius-full)] [background:var(--custom-accent,_#1868db)] [box-shadow:inset_0_0_0_1px_var(--line)] [pointer-events:none] [border-color:var(--ink)] [box-shadow:0_0_0_2px_var(--surface),_0_0_0_3.5px_var(--custom-accent,_#1868db)] [outline:2px_solid_var(--focus)] [outline-offset:3px]" aria-hidden="true"></span>
        </label>
        <label class="accent-custom-label text-xs font-semibold text-ink" for="appearance-custom-hex" data-i18n="Custom">Custom</label>
        <input class="accent-custom-hex w-full [min-height:32px] [padding:var(--ds-space-050)_var(--ds-space-100)] [border:1px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [font:inherit] [font-variant-numeric:tabular-nums] [text-transform:uppercase] bg-surface text-ink" id="appearance-custom-hex" type="text" value="#1868DB" inputmode="text" maxlength="7" spellcheck="false" aria-describedby="appearance-custom-error" />
        <span class="accent-custom-error [grid-column:1_/_-1] [font-size:11px] [line-height:1.35] [color:var(--danger)] [&:empty]:hidden" id="appearance-custom-error" role="status"></span>
      </div>
    </div>`,
      'appearance-group-accent'
    ) +
    renderCard(
      'Interface scale',
      `<div class="appearance-scale-control" aria-describedby="appearance-interface-scale-description">
      <div class="appearance-scale-head"><span data-i18n="Smaller">Smaller</span><span data-i18n="Larger">Larger</span></div>
      <div class="appearance-scale-slider-wrap"><output class="appearance-scale-value" id="appearance-scale-value" for="appearance-interface-scale">100%</output><input class="appearance-scale-slider" type="range" id="appearance-interface-scale" data-profile-setting="scale" min="0" max="3" step="1" value="1" aria-label="Interface scale" /></div>
      <div class="appearance-scale-ticks" aria-hidden="true"><span data-appearance-scale-tick="90">90%</span><span data-appearance-scale-tick="100">100%</span><span data-appearance-scale-tick="110">110%</span><span data-appearance-scale-tick="125">125%</span></div>
      <p id="appearance-interface-scale-description" data-i18n="Scales text, controls, icons, and spacing across the interface.">Scales text, controls, icons, and spacing across the interface.</p>
    </div>`,
      'appearance-group-scale'
    ) +
    renderCard(
      'Typography',
      `<label class="grid gap-1.5 text-body font-semibold" for="appearance-font-family">
      Font family
      <select id="appearance-font-family" data-profile-setting="typography" class="w-full min-h-[32px] rounded-lg border border-line bg-surface px-2 py-1.5 font-[inherit] text-subtitle text-ink appearance-none [-webkit-appearance:none] [background-image:url(data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2712%27%20height=%2712%27%20viewBox=%270%200%2012%2012%27%3E%3Cpath%20fill=%27%2344546f%27%20d=%27M2.5%204.5%206%208l3.5-3.5z%27/%3E%3C/svg%3E)] [background-repeat:no-repeat] [background-position:right_8px_center] [background-size:12px] [padding-inline-end:var(--ds-select-arrow-space)] focus:border-[var(--focus)] focus:outline-none focus:[box-shadow:inset_0_0_0_1px_var(--focus)] rtl:[background-position:left_8px_center] rtl:[padding-inline-end:var(--ds-space-100)] rtl:[padding-inline-start:var(--ds-select-arrow-space)]">
        <option value="system" data-i18n="System default">System default</option>
        <option value="Inter" data-i18n="Inter">Inter</option>
        <option value="Roboto" data-i18n="Roboto">Roboto</option>
        <option value="Open Sans" data-i18n="Open Sans">Open Sans</option>
        <option value="Poppins" data-i18n="Poppins">Poppins</option>
        <option value="Montserrat" data-i18n="Montserrat">Montserrat</option>
      </select>
    </label>`,
      'appearance-group-typography'
    ) +
    renderCard(
      'Layout',
      `<div class="dgrid appearance-layout-grid grid [grid-template-columns:repeat(3,_1fr)] gap-2" role="radiogroup" aria-label="Layout" data-profile-setting="layout">
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-layout="fluid" aria-checked="true">
        <span class="appearance-option-preview layout-preview-fluid" data-option-preview aria-hidden="true"><span class="layout-preview-chrome"><i></i><i></i><i></i></span><span class="layout-preview-rail"></span><span class="layout-preview-content"></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Fluid">Fluid</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-layout="boxed" aria-checked="false">
        <span class="appearance-option-preview layout-preview-boxed" data-option-preview aria-hidden="true"><span class="layout-preview-chrome"><i></i><i></i><i></i></span><span class="layout-preview-rail"></span><span class="layout-preview-content"></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Boxed">Boxed</span></span></span>
      </button>
    </div>
    <label class="appearance-contrast-row">
      <span class="switch relative inline-flex h-[var(--ds-switch-height)] w-[var(--ds-switch-width)] flex-none"><input class="peer absolute inset-0 m-0 cursor-pointer opacity-0" type="checkbox" id="appearance-launchpad" checked /><span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-[background] duration-[150ms] before:absolute before:start-0.5 before:top-0.5 before:size-[var(--ds-switch-thumb-size)] before:rounded-full before:bg-inverse before:transition-[translate] before:duration-[150ms] [:where(html[data-motion=reduced])_&]:before:duration-0 before:content-[''] peer-checked:bg-accent peer-checked:before:translate-x-[var(--ds-switch-thumb-travel)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[var(--ds-switch-thumb-travel)]"></span></span>
      <span><strong data-i18n="Show App Launchpad">Show App Launchpad</strong><small data-i18n="Show the app home screen and app switcher.">Show the app home screen and app switcher.</small></span>
    </label>`,
      'appearance-group-layout'
    ) +
    renderCard(
      'Density',
      `<div class="dgrid appearance-density-grid grid [grid-template-columns:repeat(2,_1fr)] gap-2" role="radiogroup" aria-label="Density" data-profile-setting="density">
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-density="default" aria-checked="true">
        <span class="appearance-option-preview density-preview-default" data-option-preview aria-hidden="true"><span class="density-preview-chrome"><i></i><i></i><i></i></span><span class="density-preview-rail"></span><span class="density-preview-toolbar"></span><span class="density-preview-rows"><i></i><i></i><i></i></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Default">Default</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-density="compact" aria-checked="false">
        <span class="appearance-option-preview density-preview-compact" data-option-preview aria-hidden="true"><span class="density-preview-chrome"><i></i><i></i><i></i></span><span class="density-preview-rail"></span><span class="density-preview-toolbar"></span><span class="density-preview-rows"><i></i><i></i><i></i><i></i><i></i></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Compact">Compact</span></span></span>
      </button>
    </div>`,
      'appearance-group-density'
    ) +
    renderCard(
      'Input mode',
      `<div class="dgrid appearance-input-mode-grid grid [grid-template-columns:repeat(3,_1fr)] gap-2" role="radiogroup" aria-label="Input mode" data-profile-setting="input-mode">
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start disabled:cursor-not-allowed disabled:opacity-60" role="radio" data-appearance-input-mode="auto" aria-checked="true">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Automatic">Automatic</span><small class="block text-xs text-muted" data-automatic-input-mode="touch" data-i18n="Follows this device. Now: touch." hidden>Follows this device. Now: touch.</small><small class="block text-xs text-muted" data-automatic-input-mode="pointer" data-i18n="Follows this device. Now: mouse and keyboard.">Follows this device. Now: mouse and keyboard.</small></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start disabled:cursor-not-allowed disabled:opacity-60" role="radio" data-appearance-input-mode="touch" aria-checked="false">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Touch">Touch</span><small class="block text-xs text-muted" data-i18n="Larger controls and an on-screen keypad.">Larger controls and an on-screen keypad.</small></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start disabled:cursor-not-allowed disabled:opacity-60" role="radio" data-appearance-input-mode="pointer" aria-checked="false">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Mouse and keyboard">Mouse and keyboard</span><small class="block text-xs text-muted" data-i18n="Smaller controls and typed entry.">Smaller controls and typed entry.</small></span></span>
      </button>
    </div>
    <p class="m-0 mt-2 text-xs text-muted" data-input-mode-locked data-i18n="A phone always uses touch." hidden>A phone always uses touch.</p>`,
      'appearance-group-input-mode'
    ) +
    renderCard(
      'Card style',
      `<div class="dgrid appearance-card-style-grid grid [grid-template-columns:repeat(2,_1fr)] gap-2" role="radiogroup" aria-label="Card style" data-profile-setting="card-style">
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-card-style="standard" aria-checked="true">
        <span class="appearance-option-preview card-style-preview-standard" data-option-preview aria-hidden="true"><span class="card-style-preview-card"><span class="card-style-preview-hd"></span><span class="card-style-preview-line"></span><span class="card-style-preview-line short"></span></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Standard">Standard</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-card-style="fieldset" aria-checked="false">
        <span class="appearance-option-preview card-style-preview-fieldset" data-option-preview aria-hidden="true"><span class="card-style-preview-card"><span class="card-style-preview-hd"></span><span class="card-style-preview-line"></span><span class="card-style-preview-line short"></span></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Fieldset">Fieldset</span></span></span>
      </button>
    </div>`,
      'appearance-group-card-style'
    ) +
    renderCard(
      'Input style',
      `<div class="dgrid appearance-input-style-grid grid [grid-template-columns:repeat(3,_1fr)] gap-2" role="radiogroup" aria-label="Input style" data-profile-setting="input-style">
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-input-style="default" aria-checked="true">
        <span class="appearance-option-preview input-style-preview-default" data-option-preview aria-hidden="true"><span class="input-style-preview-field"><span class="input-style-preview-label"></span><span class="input-style-preview-control"></span></span><span class="input-style-preview-field"><span class="input-style-preview-label"></span><span class="input-style-preview-control"></span></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Standard">Standard</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-input-style="floated" aria-checked="false">
        <span class="appearance-option-preview input-style-preview-floated" data-option-preview aria-hidden="true"><span class="input-style-preview-field"><span class="input-style-preview-label"></span><span class="input-style-preview-control"></span></span><span class="input-style-preview-field"><span class="input-style-preview-label"></span><span class="input-style-preview-control"></span></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Floating label">Floating label</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-input-style="inline" aria-checked="false">
        <span class="appearance-option-preview input-style-preview-inline" data-option-preview aria-hidden="true"><span class="input-style-preview-field"><span class="input-style-preview-label"></span><span class="input-style-preview-control"></span></span><span class="input-style-preview-field"><span class="input-style-preview-label"></span><span class="input-style-preview-control"></span></span></span>
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Inline label">Inline label</span></span></span>
      </button>
    </div>`,
      'appearance-group-input-style'
    ) +
    renderCard(
      'Motion',
      `<div class="dgrid appearance-motion-grid grid [grid-template-columns:repeat(2,_1fr)] gap-2" role="radiogroup" aria-label="Motion" data-i18n-aria-label="Motion" data-profile-setting="motion">
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-motion="auto" aria-checked="true">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Automatic">Automatic</span><small class="block text-xs text-muted" data-automatic-motion="reduced" data-i18n="Follows this device. Now: reduced motion." hidden>Follows this device. Now: reduced motion.</small><small class="block text-xs text-muted" data-automatic-motion="full" data-i18n="Follows this device. Now: full motion.">Follows this device. Now: full motion.</small></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-motion="reduced" aria-checked="false">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Reduced motion">Reduced motion</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-motion="full" aria-checked="false">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Full motion">Full motion</span></span></span>
      </button>
      <button type="button" class="dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex [gap:var(--ds-space-100)] items-start" role="radio" data-appearance-motion="expressive" aria-checked="false">
        <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span><span><span class="t" data-i18n="Expressive motion">Expressive motion</span></span></span>
      </button>
    </div>
    <p class="text-xs text-muted [margin-block-start:var(--ds-space-100)]" role="status"><span data-motion-fallback data-i18n="Using Full motion for performance." hidden>Using Full motion for performance.</span></p>`,
      'appearance-group-motion'
    ) +
    renderCard('Background effects', renderBackgroundEffectsFields(), 'appearance-group-background')
  )
}

export function renderSecuritySection() {
  return renderCard(
    'Sign-in security',
    `<div class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-5">
        <span><strong class="block text-body-lg text-ink" data-i18n="Password">Password</strong><small class="block text-xs text-muted" data-i18n="Change the password used to sign in.">Change the password used to sign in.</small></span>
        <button type="button" class="lbtn out" data-profile-setting="password" data-profile-open-change-password data-i18n="Change password">Change password</button>
      </div>
      <div class="flex items-center justify-between gap-5">
        <span><strong class="block text-body-lg text-ink" data-i18n="PIN code">PIN code</strong><small class="block text-xs text-muted" data-i18n="Used for quick re-authentication on shared terminals.">Used for quick re-authentication on shared terminals.</small></span>
        <button type="button" class="lbtn out" data-profile-setting="pin" data-profile-open-set-pin data-i18n="Set / change PIN">Set / change PIN</button>
      </div>
    </div>`
  )
}

function renderSessionsSection(activityRows, encodeHtml) {
  return (
    renderRecentActivitySection(activityRows, encodeHtml) +
    renderCard('Login log', `<div id="profile-login-log"></div>`)
  )
}

export function renderProfileSections({
  currentUser,
  employeeDetails,
  contactDetails,
  encodeHtml,
  activityRows = [],
  activeKey = 'profile',
  language = 'en',
}) {
  // Every editable-fields tab gets the identical Save/Undo bar appended
  // after its cards — Appearance applies instantly (no bar) and Security/
  // Sessions are action dialogs and lists, not field forms (no bar).
  const EDITABLE_TAB_KEYS = ['profile', 'employee', 'contact']
  const bodies = {
    profile: renderProfileSection(currentUser, encodeHtml, language),
    employee: renderEmployeeSection(employeeDetails, encodeHtml),
    contact: renderContactSection(contactDetails, encodeHtml),
    appearance: renderAppearanceSectionFields() + renderCard(
      'Keyboard navigation',
      `<label class="flex items-center justify-between gap-5"><span><strong class="block text-body-lg text-ink" data-i18n="Letter shortcuts">Letter shortcuts</strong><small class="block text-xs text-muted" data-i18n="Use two-letter sequences such as G then C to move between screens.">Use two-letter sequences such as G then C to move between screens.</small></span><input type="checkbox" class="toggle" data-shortcut-sequences /></label>`,
      'appearance-group-shortcuts'
    ) + renderCard(
      'ProTips',
      `<div class="flex flex-col gap-3"><div>${renderToggle({id: 'protips-enabled', label: 'Contextual tips', labelAttributes: 'data-i18n="Contextual tips"', attributes: 'data-protips-enabled'})}</div><small class="block text-xs text-muted" data-i18n="Short tips below lists and empty screens teach the actions this screen offers.">Short tips below lists and empty screens teach the actions this screen offers.</small><div><button type="button" class="lbtn out" data-protips-restore data-i18n="Show tips again">Show tips again</button></div></div>`,
      'appearance-group-protips'
    ),
    security: renderSecuritySection(),
    sessions: renderSessionsSection(activityRows, encodeHtml),
  }
  EDITABLE_TAB_KEYS.forEach(key => {
    bodies[key] += renderSaveBar(key)
  })
  return Object.entries(bodies)
    .map(
      ([key, body]) =>
        // hidden by default on every section except activeKey, so the very
        // first paint already shows only the intended tab instead of every
        // section stacked until JS's first activateSection() call runs.
        `<div id="profile-section-${key}" data-profile-scroll-target="${key}" role="tabpanel" aria-labelledby="profile-tab-${key}"${key === activeKey ? '' : ' hidden'}>${renderSectionHeading(key, encodeHtml)}${body}</div>`
    )
    .join('')
}
