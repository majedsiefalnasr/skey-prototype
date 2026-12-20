import {uiLocale} from '../../core/locale.js'
// Customer record page: model glue, chrome/layout rendering, save/undo/
// guard, and the record's Page-contract lifecycle — moved out of
// concepts/app/legacy-app.js as part of Task 7.
//
// createCustomerRecord({root, footer, deps}) is the actual
// `createCustomerRecord` factory the prior report's plan named: it OWNS the
// mutable `customerData`/`customerState`/`customerSavedSnapshot` bindings
// that used to be module-scoped globals in legacy-app.js, and implements
// the plan's Page contract shape ({id, roots, activate(data), deactivate(),
// dispose()}) so legacy-app.js (and, later, Task 10's real navigator) can
// drive it uniformly.
//
// THE NULL-ROOT FIX (issue 6, per the brief + prior report's confirmed
// scoping): the original queried `document.getElementById(
// 'customer-record-chrome')` (and other customer-private elements) fresh on
// every render call. If prototype restoration ever re-ran this code before
// the page's markup was attached to `document`, that lookup returned null
// and threw. Here, every customer-private DOM reference is resolved ONCE
// against `root` (the retained `.customer-record-view` element passed into
// the factory) at construction time, stored in a small `refs` bundle, and
// reused — never re-queried from `document` on each render. This removed
// the anti-pattern that CAUSED the null-root exception (Task 7).
//
// Task 11 completed the fix: main.js now reads saved prototype state via
// readPrototypeState(sessionStorage) BEFORE any page activates, and calls
// `customers.setMode`/`setLayout` (below) directly — safe at any time,
// since they only touch the DOM when `active` is true. The
// `controlsAbort`-scoped #customer-mode/#customer-layout change listeners
// further down (added in Task 11, mirroring pages/invoices/operations.js's
// permanent #mode/#st/#pay/#dirty listeners) are what actually make manual
// or restored control changes take effect at all — before this task
// neither select had ANY listener, so restoring saved state silently did
// nothing. tests/lifecycle.spec.mjs's "customer mode restores after reload
// without a null-root exception" now passes for real (test.fail() removed).
//
// setMode(mode) updates model state even before activation (record.js's own
// module state, not DOM) — DOM rendering only happens once `root` is a
// connected/attached element via activate(), matching the Interfaces
// section's "DOM rendering uses the retained record root."

import {
  CUSTOMER_DEACTIVATION_DATE,
  CUSTOMER_GUIDED_TABS,
  CUSTOMER_SECTION_ORDER,
  createBlankCustomerData,
  createSavedCustomerData,
  customerSectionKeyForField,
  customerSectionMeta,
  renderCustomerField,
  renderCustomerSectionStatus,
  validateCustomerField,
  validateCustomerRecord,
} from './fields.js'
import {createImagePreview, customerImageData, renderCustomerRecordPhoto} from './images.js'
import {createScrollNavigator, renderCustomerScroll} from './layouts.js'
import {createLookups} from './lookups.js'
import {resolveScroller} from '../../core/scroll.js'
import {emptyState} from '../../components/collab/fields.js'
import {recordHead} from '../../components/record-head.js'
import {recordTitle, freshInvalidIds, confirmedSavedIds} from '../../core/field-state.js'
import {createConfirm} from '../../components/collab/panel.js'
import {createContactDialog, renderContactCards} from './contacts.js'
import {ensureContacts, saveContact, removeContact, setDefaultContact, updateDefaultContact, DEFAULT_CONTACT_FIELDS} from './contacts-model.js'
import {mountLocationPicker, renderLocationPicker} from './location-picker.js'

const CUSTOMER_RENDERERS = {
  scroll: renderCustomerScroll,
}

/**
 * Resolves every customer-record-private DOM element once, scoped to
 * `root`/`document` at construction time (never re-queried per-render).
 * `root` is `.customer-record-view`; the popover/menu/drawer overlays are
 * page-wide singletons sitting outside it (same reasoning images.js and
 * lookups.js already documented for the image popover and lookup menus),
 * so those are resolved from `document` once here too — still never
 * re-queried inside a render call.
 * @param {HTMLElement} root
 */
function resolveRefs(root) {
  return {
    root,
    canvas: root.querySelector('#customer-record-canvas'),
    chrome: root.querySelector('#customer-record-chrome'),
    footer: document.querySelector('.customer-record-footer'),
    footerPositionLabel: document.querySelector('#customer-record-position'),
    footerNote: document.querySelector('#customer-footer-note'),
    modeSelect: document.getElementById('customer-mode'),
    layoutSelect: document.getElementById('customer-layout'),
    imagePopover: document.getElementById('customer-image-popover'),
    guardScrim: document.getElementById('customer-gscrim'),
    guardMessage: document.getElementById('customer-g-msg'),
    guardWhat: document.getElementById('customer-g-what'),
    lookupMenu: document.getElementById('customer-lookup-menu'),
    unitLookupMenu: document.getElementById('customer-unit-lookup-menu'),
    lookupSearchScrim: document.getElementById('customer-lookup-search-scrim'),
    typeAddScrim: document.getElementById('customer-type-add-scrim'),
    unitDrawerScrim: document.getElementById('customer-unit-drawer-scrim'),
    parentUnitDrawerScrim: document.getElementById('customer-parent-unit-drawer-scrim'),
    locationAddScrim: document.getElementById('customer-location-add-scrim'),
  }
}

/**
 * @param {object} params
 * @param {HTMLElement} params.root - the retained `.customer-record-view` element
 * @param {object} params.deps - page-level facilities: t, encodeHtml, toast,
 *   trapFocus, releaseFocus, showContentView, applyRecordValueDirections,
 *   customerRows (CUSTOMER_ROWS), customerReference (CUSTOMER_REFERENCE),
 *   lookupResults (CUSTOMER_LOOKUP_RESULTS), unitRows (UNIT_ROWS),
 *   listRows (optional: the rows the list shows now, in its order; default customerRows)
 * @returns {object} Page contract: {id, roots, activate, deactivate, dispose,
 *   setMode, setLayout, getModel}
 */
export function createCustomerRecord({root, deps}) {
  const {
    t,
    encodeHtml,
    toast,
    trapFocus,
    releaseFocus,
    showContentView,
    applyRecordValueDirections,
    customerRows,
    customerReference,
    lookupResults,
    unitRows,
    listRows = () => customerRows,
  } = deps

  const refs = resolveRefs(root)

  const customerState = {
    mode: 'view',
    customerNo: '',
    layout: 'scroll',
    activeSection: 'identity',
    expanded: new Set(),
    errors: new Map(),
    dirty: false,
  }
  let customerData = createSavedCustomerData(
    customerReference.customerNo,
    customerRows,
    customerReference
  )
  let customerSavedSnapshot = structuredClone(customerData)

  let imagePreview = null
  let lookups = null
  let scrollNavigator = null
  let abortController = null
  let guardAfter = null
  let guardOnStay = null
  /* Set when the user has already agreed to leave through the guard dialog
     (or pressed Undo on a new customer), so the navigation that follows does
     not ask a second time. The next requestLeave() consumes it. */
  let leaveApproved = false
  let active = false
  let unmountDefaultLocation = null
  let lastInvalidIds = []
  let justSaved = false

  // The same preview trigger appears in customer list rows, so its
  // document-delegated controller must exist before the record page is first
  // activated. Creating it lazily in activate() left list avatars inert.
  imagePreview = refs.imagePopover ? createImagePreview({popover: refs.imagePopover}) : null

  const confirmContactRemoval = createConfirm()
  const contactDialog = createContactDialog({trapFocus, releaseFocus, onSave: draft => {
    beginContactEdit()
    saveContact(customerData, draft)
    customerState.dirty = true
    leaveApproved = false
    render({preserveScroll: true})
    toast({tone: 'ok', title: 'Contact updated', body: 'Save the customer to keep your changes.'})
  }})

  function beginContactEdit() {
    if (customerState.mode === 'view') {
      customerSavedSnapshot = structuredClone(customerData)
      customerState.mode = 'edit'
      if (refs.modeSelect) refs.modeSelect.value = 'edit'
    }
  }

  function refreshContactCards() {
    const host = refs.canvas.querySelector('[data-customer-section="contactDetails"] .customer-section-body')
    if (host) host.innerHTML = renderContactCards(customerData, customerState.mode !== 'view')
  }

  const fieldDeps = {
    t,
    encodeHtml,
    customerImageData,
    renderCustomerRecordPhoto: (photo, deps2) =>
      renderCustomerRecordPhoto(
        photo,
        {customerName: customerData.customerName, customerNo: customerData.customerNo},
        deps2 || {encodeHtml}
      ),
  }

  function field(fieldDef, options) {
    return renderCustomerField(fieldDef, customerData, customerState, fieldDeps, options)
  }

  function sectionStatus(key) {
    return renderCustomerSectionStatus(key, customerData, customerState, {encodeHtml})
  }

  function sectionMeta(key) {
    return customerSectionMeta(key, customerData, customerState)
  }

  // --- section/body renderers (record-owned; not extracted further, same
  // "genuinely page-owned" reasoning Task 6 applied to callback-shaped
  // renderers with no config-declared generalization to lean on) ---

  function renderSectionBody(key, {CUSTOMER_SECTIONS}) {
    const section = CUSTOMER_SECTIONS[key]
    if (key === 'contactDetails') return renderContactCards(customerData, customerState.mode !== 'view')
    if (key === 'defaultContact') {
      const fields = section.fields.filter(item => !['contactLatitude', 'contactLongitude'].includes(item.key))
      return `<div class="customer-field-grid grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-050)_var(--ds-space-100)] [padding:var(--ds-space-075)] max-sm:[grid-template-columns:minmax(0,_1fr)]">${fields.map(item => field(item)).join('')}${renderLocationPicker({latitude: customerData.contactLatitude, longitude: customerData.contactLongitude, prefix: 'customer-default', readOnly: customerState.mode === 'view', error: customerState.errors.get('contactLatitude') || '', fieldId: name => `customer-field-contact${name[0].toUpperCase()}${name.slice(1)}`, fieldAttribute: name => `data-customer-field="contact${name[0].toUpperCase()}${name.slice(1)}"`})}</div>`
    }
    if (key === 'identity') {
      const photo = section.fields.find(item => item.type === 'photo')
      const linked = section.fields.find(item => item.key === 'linkedBeneficiaries')
      const identityFields = section.fields.filter(
        item => item !== photo && item.key !== 'linkedBeneficiaries'
      )
      return `<div class="customer-identity-body grid gap-5 [grid-template-columns:minmax(0,_1fr)_minmax(150px,_260px)] items-start [@media((max-width:theme(--breakpoint-legacy-1439)))]:[grid-template-columns:minmax(0,_1fr)]"><div class="customer-field-grid grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-100)_var(--ds-space-200)] [padding:var(--ds-space-150)] [gap:var(--ds-space-050)_var(--ds-space-100)] [padding:var(--ds-space-075)] max-sm:[grid-template-columns:minmax(0,_1fr)]">${identityFields.map(item => field(item)).join('')}${field(linked, {asCardToggle: true})}</div><div class="customer-identity-photo [padding:var(--ds-space-150)_var(--ds-space-150)_var(--ds-space-150)_0] [@media((max-width:theme(--breakpoint-legacy-1439)))]:[padding:0_var(--ds-space-150)_var(--ds-space-150)]">${field(photo)}</div></div>`
    }
    if (section.type === 'subledgers') return renderSubLedgers()

    return `<div class="customer-field-grid grid [grid-template-columns:repeat(auto-fit,_minmax(min(260px,_100%),_1fr))] [gap:var(--ds-space-100)_var(--ds-space-200)] [padding:var(--ds-space-150)] [gap:var(--ds-space-050)_var(--ds-space-100)] [padding:var(--ds-space-075)] max-sm:[grid-template-columns:minmax(0,_1fr)]">${section.fields.map(item => field(item)).join('')}</div>`
  }

  function renderSubLedgers() {
    if (!customerData.subLedgers.length) return `<div class="p-4 [&_h3]:m-0! [&_p]:m-0!" data-subledger-empty>${emptyState({
      iconName: 'i-doc', title: 'No sub ledgers yet',
      body: 'Linked sub ledgers will appear here for this customer.',
      action: customerState.mode === 'view' ? '' : `<button type="button" class="lbtn pri" data-customer-action="add-sub-ledger"><svg width="15" height="15" aria-hidden="true"><use href="#i-plus" /></svg> ${encodeHtml(t('Add sub ledger'))}</button>`,
    })}</div>`
    return `<div class="customer-table-toolbar flex gap-2 items-center [padding:var(--ds-space-100)_var(--ds-space-150)] [border-bottom:1px_solid_var(--line)]">
      <button class="ibtn [.rec-adjustment-row_&]:[margin-bottom:var(--ds-space-0)]!" type="button" aria-label="Add sub ledger" data-customer-action="add-sub-ledger"${customerState.mode === 'view' ? ' hidden' : ''}><svg width="15" height="15" aria-hidden="true"><use href="#i-plus" /></svg></button>
      <div class="sp [.d1_.arow_&]:[flex:1]"></div>
      <label class="customer-table-search flex gap-2 items-center [min-width:240px] [padding:var(--ds-space-075)_var(--ds-space-100)] [border:1px_solid_var(--line)] rounded-md bg-surface [.customer-record-canvas_&_input]:min-w-0 [.customer-record-canvas_&_input]:[border:0] [.customer-record-canvas_&_input]:[outline:0] [.customer-record-canvas_&_input]:[background:transparent]"><svg width="15" height="15" aria-hidden="true"><use href="#i-search" /></svg><input type="search" placeholder="Search" aria-label="Search sub ledgers"></label>
    </div>
    <div class="inv-grid-wrap bg-surface [border:1px_solid_var(--line)] rounded-lg [box-shadow:var(--shadow-1)] overflow-x-auto overflow-y-hidden [margin:var(--ds-space-150)]! [body.density-compact_&]:[margin:var(--ds-space-100)]! [body.density-comfortable_&]:[margin:var(--ds-space-200)]!">
      <table class="inv-grid customer-subledger-grid w-full [border-collapse:collapse] [font-size:13px] [&_th]:text-start [&_th]:[padding:var(--ds-space-100)_var(--ds-space-150)] [&_th]:bg-[var(--line-2)] [&_th]:text-muted [&_th]:font-medium [&_th]:[border-bottom:1px_solid_var(--line)] [&_th]:whitespace-nowrap [&_td]:[padding:var(--ds-space-100)_var(--ds-space-150)] [&_td]:[border-bottom:1px_solid_var(--line-2)] [&_td]:text-ink [&_td]:whitespace-nowrap [&_td]:[text-overflow:ellipsis] [&_td]:overflow-hidden [&_td]:[max-width:200px] [&_tbody_tr:hover]:[background:var(--hover-overlay)] [&_tbody_tr:hover]:[cursor:pointer] [&_td_input]:w-full [&_td_input]:[padding:var(--ds-space-050)_var(--ds-space-075)] [&_td_input]:bg-surface [&_td_input]:text-ink [&_td_input]:[border:1px_solid_var(--line)] [&_td_input]:[border-radius:var(--ds-radius-medium)] [&_td_input]:[font:inherit]">
        <thead><tr><th>#</th><th>Sub Ledger Type</th><th>Number</th><th>Default</th><th>Deactivate</th></tr></thead>
        <tbody><tr><td colspan="5" class="customer-table-empty [padding:var(--ds-space-150)] text-muted text-center">No records to display</td></tr></tbody>
      </table>
      <div class="customer-table-pager [padding:var(--ds-space-150)] text-muted text-center">Display 0 to 0 from 0 inputs</div>
    </div>`
  }

  function renderIdentitySection(concept, sectionsDeps) {
    const {CUSTOMER_SECTIONS} = sectionsDeps
    const section = CUSTOMER_SECTIONS.identity
    const meta = sectionMeta('identity')
    const conceptAttribute = concept ? ` data-customer-concept="${encodeHtml(concept)}"` : ''
    return `<section class="customer-section customer-identity-section overflow-hidden mb-3! [border:1px_solid_var(--line)] rounded-lg bg-surface [box-shadow:var(--shadow-1)] [&[data-customer-has-errors=true]]:[border-color:var(--danger)] [.customer-record-canvas_&>h2]:w-full [.customer-record-canvas_&>h2]:[padding:var(--ds-space-100)_var(--ds-space-150)] [.customer-record-canvas_&>h2]:bg-[var(--line-2)] [.customer-record-canvas_&>h2]:[font-size:12.5px] [.customer-record-canvas_&>h2]:font-bold [.customer-record-canvas_&>h2]:text-start [.customer-compact-card_&]:h-full [.customer-compact-card_&]:mb-0! [body.density-compact_&]:mb-1.5! [body.density-comfortable_&]:mb-4! [body.density-compact_.customer-record-canvas_&>h2]:[padding:var(--ds-space-050)_var(--ds-space-100)] [body.density-comfortable_.customer-record-canvas_&>h2]:[padding:var(--ds-space-150)_var(--ds-space-200)]" data-customer-section="identity"${conceptAttribute} data-customer-has-errors="${meta.hasErrors}"><div class="customer-section-titlebar w-full [padding:var(--ds-space-100)_var(--ds-space-150)] bg-[var(--line-2)] [font-size:12.5px] font-bold text-start flex gap-2 justify-between items-center [.customer-record-canvas_&>h2]:flex [.customer-record-canvas_&>h2]:min-w-0 [.customer-record-canvas_&>h2]:gap-2 [.customer-record-canvas_&>h2]:items-center [.customer-record-canvas_&>h2]:[margin:0]! [.customer-record-canvas_&>h2]:[font:inherit]"><h2><span>${encodeHtml(t(section.title))}</span>${sectionStatus('identity')}</h2></div><div class="customer-section-body">${renderSectionBody('identity', sectionsDeps)}</div></section>`
  }

  function renderTabSection(key, sectionsDeps) {
    const meta = sectionMeta(key)
    return `<section class="customer-section customer-tab-section overflow-hidden mb-3! [border:1px_solid_var(--line)] rounded-lg bg-surface [box-shadow:var(--shadow-1)] [&[data-customer-has-errors=true]]:[border-color:var(--danger)] [.customer-record-canvas_&>h2]:w-full [.customer-record-canvas_&>h2]:[padding:var(--ds-space-100)_var(--ds-space-150)] [.customer-record-canvas_&>h2]:bg-[var(--line-2)] [.customer-record-canvas_&>h2]:[font-size:12.5px] [.customer-record-canvas_&>h2]:font-bold [.customer-record-canvas_&>h2]:text-start [.customer-compact-card_&]:h-full [.customer-compact-card_&]:mb-0! [body.density-compact_&]:mb-1.5! [body.density-comfortable_&]:mb-4! [body.density-compact_.customer-record-canvas_&>h2]:[padding:var(--ds-space-050)_var(--ds-space-100)] [body.density-comfortable_.customer-record-canvas_&>h2]:[padding:var(--ds-space-150)_var(--ds-space-200)]" data-customer-section="${encodeHtml(key)}" data-customer-has-errors="${meta.hasErrors}"><div class="customer-section-body">${renderSectionBody(key, sectionsDeps)}</div></section>`
  }

  function renderCollapsible(key, concept, sectionsDeps) {
    const {CUSTOMER_SECTIONS} = sectionsDeps
    const section = CUSTOMER_SECTIONS[key]
    const expanded = customerState.expanded.has(key)
    const meta = sectionMeta(key)
    const bodyId = `customer-${concept}-${key}-body`
    return `<section class="customer-section overflow-hidden mb-3! [border:1px_solid_var(--line)] rounded-lg bg-surface [box-shadow:var(--shadow-1)] [&[data-customer-has-errors=true]]:[border-color:var(--danger)] [.customer-record-canvas_&>h2]:w-full [.customer-record-canvas_&>h2]:[padding:var(--ds-space-100)_var(--ds-space-150)] [.customer-record-canvas_&>h2]:bg-[var(--line-2)]! [.customer-record-canvas_&>h2]:[font-size:12.5px]! [.customer-record-canvas_&>h2]:font-bold! [.customer-record-canvas_&>h2]:text-start [.customer-compact-card_&]:h-full [.customer-compact-card_&]:mb-0! [body.density-compact_&]:mb-1.5! [body.density-comfortable_&]:mb-4! [body.density-compact_.customer-record-canvas_&>h2]:[padding:var(--ds-space-050)_var(--ds-space-100)] [body.density-comfortable_.customer-record-canvas_&>h2]:[padding:var(--ds-space-150)_var(--ds-space-200)]" data-customer-section="${encodeHtml(key)}" data-customer-concept="${encodeHtml(concept)}" data-customer-has-errors="${meta.hasErrors}"><button class="customer-section-heading w-full bg-[var(--line-2)]! [font-size:12.5px]! font-bold! text-start flex gap-2 justify-between items-center [border:0] [cursor:pointer] [&:hover]:[background:var(--accent-soft)] [&:focus-visible]:[outline:2px_solid_var(--accent)] [&:focus-visible]:[outline-offset:-2px] [.customer-record-canvas_&>svg]:[flex:none] [.customer-record-canvas_&>svg]:[transition:transform_0.15s_ease-out] [padding:var(--ds-space-050)_var(--ds-space-100)] [:where(html[data-motion=reduced])_&]:[.customer-record-canvas_&>svg]:[transition:none]" type="button" data-customer-collapse="${encodeHtml(key)}" aria-controls="${encodeHtml(bodyId)}" aria-expanded="${expanded}"><span class="customer-section-label flex min-w-0 gap-2 items-center"><span>${encodeHtml(t(section.title))}</span>${sectionStatus(key)}</span><svg width="14" height="14" aria-hidden="true"><use href="#i-caret" /></svg></button><div class="customer-section-body" id="${encodeHtml(bodyId)}"${expanded ? '' : ' hidden'}>${renderSectionBody(key, sectionsDeps)}</div></section>`
  }

  function layoutRenderDeps({CUSTOMER_SECTIONS}) {
    return {
      encodeHtml,
      CUSTOMER_SECTION_ORDER,
      CUSTOMER_GUIDED_TABS,
      CUSTOMER_SECTIONS,
      renderCustomerIdentitySection: concept => renderIdentitySection(concept, {CUSTOMER_SECTIONS}),
      renderCustomerSectionStatus: sectionStatus,
      renderCustomerTabSection: key => renderTabSection(key, {CUSTOMER_SECTIONS}),
      renderCustomerCollapsible: (key, concept) =>
        renderCollapsible(key, concept, {CUSTOMER_SECTIONS}),
      // The prototype has no summary-band implementation; retain its empty fallback.
      renderCustomerSummaryBand: () => '',
    }
  }

  // --- chrome/footer ---

  function recordStatusInnerHtml() {
    const editing = customerState.mode === 'edit' || customerState.mode === 'create'
    const parts = []
    const errorCount = customerState.errors.size
    if (errorCount > 0) {
      const text =
        errorCount === 1
          ? t('1 field needs attention')
          : t('{count} fields need attention').replace('{count}', String(errorCount))
      parts.push(
        `<button type="button" class="badge danger inline-flex items-center gap-1 border-0 cursor-pointer [text-transform:none] [letter-spacing:0]" data-customer-action="first-error"><svg width="14" height="14" aria-hidden="true" class="flex-none"><use href="#i-error" /></svg>${encodeHtml(text)}</button>`
      )
    }
    if (editing && customerState.dirty) {
      parts.push(
        `<span class="badge warn inline-flex items-center gap-1 [text-transform:none] [letter-spacing:0]">${encodeHtml(t('Unsaved changes'))}</span>`
      )
    } else if (!editing && justSaved) {
      parts.push(
        `<span class="badge ok inline-flex items-center gap-1 [text-transform:none] [letter-spacing:0]"><svg width="14" height="14" aria-hidden="true" class="flex-none"><use href="#i-check" /></svg>${encodeHtml(t('Saved'))}</span>`
      )
    }
    return parts.join('')
  }

  function recordStatusHtml() {
    const inner = recordStatusInnerHtml()
    return inner
      ? `<span class="inline-flex items-center gap-1.5 flex-wrap" data-record-status role="status">${inner}</span>`
      : ''
  }

  function syncRecordStatus() {
    const tline = refs.chrome?.querySelector('.phead .tline')
    if (!tline) return
    const inner = recordStatusInnerHtml()
    let status = tline.querySelector('[data-record-status]')
    if (!inner) {
      status?.remove()
      return
    }
    if (!status) {
      status = document.createElement('span')
      status.className = 'inline-flex items-center gap-1.5 flex-wrap'
      status.dataset.recordStatus = ''
      status.setAttribute('role', 'status')
      tline.append(status)
    }
    if (status.innerHTML !== inner) status.innerHTML = inner
  }

  function focusFirstError() {
    const firstError = CUSTOMER_SECTION_ORDER.flatMap(sectionKey =>
      sectionsDepsRef.CUSTOMER_SECTIONS[sectionKey].fields.map(f => ({field: f, sectionKey}))
    ).find(({field: f}) => customerState.errors.has(f.key))
    if (!firstError) return
    const selector = `#customer-field-${firstError.field.key}`
    let target = refs.canvas.querySelector(selector)
    if (!target || !target.offsetParent) {
      customerState.expanded.add(firstError.sectionKey)
      if (
        customerState.layout === 'focused' ||
        customerState.layout === 'scroll' ||
        CUSTOMER_GUIDED_TABS.includes(firstError.sectionKey)
      ) {
        customerState.activeSection = firstError.sectionKey
      }
      render({focusSelector: selector})
      target = refs.canvas.querySelector(selector)
    } else {
      target.focus({preventScroll: true})
    }
    target?.scrollIntoView({block: 'center'})
  }

  function markFreshErrors(ids) {
    for (const id of ids) {
      const node = refs.canvas?.querySelector(`#${CSS.escape(id)}`)
      if (node) node.dataset.fieldFresh = ''
    }
  }

  function renderChrome({CUSTOMER_SECTIONS}) {
    const creating = customerState.mode === 'create'
    const editing = customerState.mode === 'edit' || creating
    const title = creating
      ? t('New Customer')
      : recordTitle(customerData.customerNo, customerData.customerName)
    /* Lives in `.recacts` (the .phead action row), never `.arow` — renderChrome
       moves `.arow` out to the shared `.page-action-bar` after every render
       (see below), which drops it from refs.chrome's own subtree and with it
       the `refs.chrome.addEventListener('click', ...)` wiring every
       data-customer-action button here depends on. `.recacts` stays put. */
    const statusActionItem = creating
      ? ''
      : `<button role="menuitem" type="button" class="${customerData.deactivationFrom ? '' : 'dan'}" data-customer-action="change-status"><svg width="14" height="14" aria-hidden="true"><use href="#i-${customerData.deactivationFrom ? 'check' : 'archive'}" /></svg> ${customerData.deactivationFrom ? t('Activate customer') : t('Deactivate customer')}</button>`
    /* An inactive customer states when and why it was deactivated, right under
       the title, so the reason is visible without opening the Deactivate section. */
    const deactivationNote = customerData.deactivationFrom
      ? `<p class="customer-deactivation-note text-sm text-muted mt-1!">${t('Deactivated on')} <span data-customer-deactivation-date>${encodeHtml(customerData.deactivationFrom)}</span>${customerData.deactivationReason ? ` · ${t('Reason')}: <span data-customer-deactivation-reason>${encodeHtml(customerData.deactivationReason)}</span>` : ''}</p>`
      : ''
    /* Capped at two full-visible slots plus one "more actions" overflow so
       the header never grows past three visible controls regardless of how
       many record actions exist. */
    const viewActions = `<button class="lbtn pri" type="button" data-customer-action="modify"><svg width="15" height="15" aria-hidden="true"><use href="#i-edit" /></svg> ${t('Modify')}</button><span class="newwrap menu relative inline-flex [flex:none]"><button class="lbtn out main [.newwrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]! [.newwrap>&]:whitespace-nowrap [.newwrap>&]:[border-inline-end:none]! [[dir=rtl]_.newwrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]! [[dir=rtl]_.newwrap>&]:[border-inline-start:none]! [[dir=rtl]_.newwrap>&]:[border-inline-end:1px_solid_var(--line)]! [.savewrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]! [.savewrap>&]:whitespace-nowrap [[dir=rtl]_.savewrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]! [.d2_.genbtn>&]:[border-radius:var(--ds-radius-large)_0_0_var(--ds-radius-large)]! [[dir=rtl]_.d2_.genbtn>&]:[border-radius:0_var(--ds-radius-large)_var(--ds-radius-large)_0]! [.d4_&]:[flex:1] [.d4_&]:min-w-0 [.d4_&]:flex [.d4_&]:flex-col" type="button" data-customer-action="new"><svg width="15" height="15" aria-hidden="true"><use href="#i-plus" /></svg> ${t('New')}</button><button class="car [.newwrap>&]:[border:1px_solid_var(--line)]! [.newwrap>&]:[border-inline-start:none]! [.newwrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]! [.newwrap>&]:[padding:var(--ds-space-075)_var(--ds-space-075)] [.newwrap>&]:bg-surface [[dir=rtl]_.newwrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]! [[dir=rtl]_.newwrap>&]:[border-inline-start:none]! [[dir=rtl]_.newwrap>&]:[border-inline-end:none]! [.newwrap>&:hover:not(:disabled)]:bg-[var(--line-2)] [.savewrap>&]:[background:var(--accent)] [.savewrap>&]:[color:var(--inverse)] [.savewrap>&]:[border-inline-start:1px_solid_color-mix(in_srgb,_var(--inverse)_35%,_transparent)]! [.savewrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]! [.savewrap>&]:[padding:var(--ds-space-075)_var(--ds-space-075)] [[dir=rtl]_.savewrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]! [.savewrap>&:disabled]:[opacity:0.42] [.d2_.genbtn>&]:[border:1px_solid_var(--line)]! [.d2_.genbtn>&]:[border-inline-start:none]! [.d2_.genbtn>&]:[border-radius:0_var(--ds-radius-large)_var(--ds-radius-large)_0]! [.d2_.genbtn>&]:[padding:var(--ds-space-075)_var(--ds-space-075)] [.d2_.genbtn>&]:bg-surface [[dir=rtl]_.d2_.genbtn>&]:[border-radius:var(--ds-radius-large)_0_0_var(--ds-radius-large)]! [[dir=rtl]_.d2_.genbtn>&]:[border-inline-start:1px_solid_var(--line)]! [[dir=rtl]_.d2_.genbtn>&]:[border-inline-end:none]!" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${t('Other ways to create a customer')}"><svg width="11" height="11" aria-hidden="true"><use href="#i-caret" /></svg></button><div class="mlist mend" role="menu"><button role="menuitem" type="button" data-customer-action="add-from">${t('Add From')}</button><button role="menuitem" type="button" data-customer-action="new-tab">${t('Open in new tab')}</button></div></span><span class="menu relative inline-flex [flex:none]"><button class="ibtn" type="button" data-customer-action="more" aria-haspopup="menu" aria-expanded="false" aria-label="${t('More actions', 'More actions')}"><svg width="16" height="16" aria-hidden="true"><use href="#i-dots" /></svg></button><div class="mlist mend" role="menu">${statusActionItem}<button role="menuitem" type="button" class="dan" data-customer-action="delete" disabled><svg width="14" height="14" aria-hidden="true"><use href="#i-trash" /></svg> ${t('Delete')}</button></div></span>`
    const editActions = `<button class="lbtn pri" type="button" data-customer-action="save"><svg width="15" height="15" aria-hidden="true"><use href="#i-save" /></svg> ${t('Save')}</button><button class="lbtn out" type="button" data-customer-action="undo"><svg width="15" height="15" aria-hidden="true"><use href="#i-undo" /></svg> ${t('Undo')}</button>${
      statusActionItem
        ? `<span class="menu relative inline-flex [flex:none]"><button class="ibtn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${t('More actions', 'More actions')}"><svg width="16" height="16" aria-hidden="true"><use href="#i-dots" /></svg></button><div class="mlist mend" role="menu">${statusActionItem}</div></span>`
        : ''
    }`
    // THE null-root fix: refs.chrome was resolved once against `root` at
    // construction time (resolveRefs), never re-queried from `document`.
    refs.chrome.innerHTML = `
    <div class="arow customer-arow [.d1_&]:flex [.d1_&]:items-center [.d1_&]:gap-1 [.d1_&]:[padding:var(--ds-space-075)_0] [.d1_&]:[border-bottom:1px_solid_var(--line)] [.d1_&]:bg-surface [.d1_&]:flex-wrap px-4!" role="toolbar" aria-label="${t('Customer toolbar')}">
      <div class="menu"><button type="button" aria-haspopup="menu" aria-expanded="false">${t('Record')} <svg width="12" height="12" aria-hidden="true"><use href="#i-caret" /></svg></button><div class="mlist" role="menu"><button role="menuitem" type="button" data-customer-action="new"><svg width="14" height="14" aria-hidden="true"><use href="#i-plus" /></svg> ${t('New')}</button><button role="menuitem" type="button" data-customer-action="add-from"><svg width="14" height="14" aria-hidden="true"><use href="#i-doc" /></svg> ${t('Add From')}</button><button role="menuitem" type="button" data-customer-action="modify"${editing ? ' disabled' : ''}><svg width="14" height="14" aria-hidden="true"><use href="#i-edit" /></svg> ${t('Modify')}</button><button role="menuitem" type="button" data-customer-action="delete"${editing ? ' disabled' : ''}><svg width="14" height="14" aria-hidden="true"><use href="#i-trash" /></svg> ${t('Delete')}</button><button role="menuitem" type="button" data-customer-action="search"><svg width="14" height="14" aria-hidden="true"><use href="#i-search" /></svg> ${t('Search')}</button></div></div>
      <div class="menu"><button type="button" aria-haspopup="menu" aria-expanded="false">${t('Procedure')} <svg width="12" height="12" aria-hidden="true"><use href="#i-caret" /></svg></button><div class="mlist" role="menu"><button role="menuitem" type="button" data-customer-action="save"${editing ? '' : ' disabled'}><svg width="14" height="14" aria-hidden="true"><use href="#i-save" /></svg> ${t('Save')}</button><button role="menuitem" type="button" data-customer-action="lock"><svg width="14" height="14" aria-hidden="true"><use href="#i-lock" /></svg> ${t('Lock Screen')}</button><button role="menuitem" type="button" data-customer-action="reports"><svg width="14" height="14" aria-hidden="true"><use href="#i-doc" /></svg> ${t('Reports')}</button><button role="menuitem" type="button" data-customer-action="print"><svg width="14" height="14" aria-hidden="true"><use href="#i-print" /></svg> ${t('Print')}</button><button role="menuitem" type="button" data-customer-action="undo"${editing ? '' : ' disabled'}><svg width="14" height="14" aria-hidden="true"><use href="#i-undo" /></svg> ${t('Undo')}</button></div></div>
      <div class="menu"><button type="button" aria-haspopup="menu" aria-expanded="false">${t('More')} <svg width="12" height="12" aria-hidden="true"><use href="#i-caret" /></svg></button><div class="mlist" role="menu"><button role="menuitem" type="button" data-customer-action="parameters"><svg width="14" height="14" aria-hidden="true"><use href="#i-sliders" /></svg> ${t('Screen Parameters')}</button><button role="menuitem" type="button" data-customer-action="help"><svg width="14" height="14" aria-hidden="true"><use href="#i-help" /></svg> ${t('Help')}</button></div></div>
      <div class="sp [.d1_.arow_&]:[flex:1]"></div>
      <button type="button" class="lbtn" data-customer-action="accounts-movement"><svg width="15" height="15" aria-hidden="true"><use href="#i-flow" /></svg> ${t('Accounts Movement')}</button>
    </div>
    ${recordHead({
      t,
      backHtml: `<button class="customer-back" type="button">${t('Customers')}</button>`,
      current: creating ? 'New' : 'All',
      title,
      titleHtml: `${customerData.deactivationFrom ? `<span class="badge danger">${t('Inactive')}</span>` : ''}${recordStatusHtml()}`,
      noteHtml: deactivationNote,
      actionsHtml: `<span class="recacts inline-flex items-center [gap:var(--ds-space-075)] flex-wrap">${editing ? editActions : viewActions}</span>`
    })}`
    const pageActionBar = document.querySelector('.page-action-bar')
    const actionBar = refs.chrome.querySelector('.arow')
    pageActionBar?.querySelector('[data-page-action-bar="customer-record"]')?.remove()
    if (actionBar && pageActionBar) {
      actionBar.dataset.pageActionBar = 'customer-record'
      actionBar.hidden = false
      pageActionBar.append(actionBar)
      pageActionBar.hidden = false
    }
    syncFooter()
  }

  /* The rows the list shows right now (its filter and sort). Falls back to
     every row when the open customer is not among them, e.g. it was filtered
     out after opening. Position and Prev/Next both read this one order. */
  function recordOrder() {
    const inView = listRows()
    return inView.some(row => row.customerNo === customerData.customerNo) ? inView : customerRows
  }

  function syncFooter() {
    const footer = refs.footer
    if (!footer) return
    const addContact = footer.querySelector('[data-customer-footer-action="contact"]')
    if (addContact) addContact.hidden = customerState.mode === 'view'
    const rows = recordOrder()
    const position = rows.findIndex(customer => customer.customerNo === customerData.customerNo) + 1
    const pager = footer.querySelector('.pager')
    const input = pager?.querySelector('.pg-i')
    const total = pager?.querySelector('.tot')
    const positionLabel = refs.footerPositionLabel
    if (input && pager && positionLabel) {
      const creating = customerState.mode === 'create'
      // Moving to another record would drop unsaved edits, so only View mode navigates.
      const locked = customerState.mode !== 'view'
      const go = value => {
        const next = Math.min(rows.length, Math.max(1, Number(value) || 1))
        openRecord(rows[next - 1].customerNo, 'view', sectionsDepsRef)
      }
      if (total) total.textContent = `${t('of', 'of')} ${rows.length}`
      input.max = String(rows.length)
      input.value = creating ? '' : String(position)
      input.dataset.last = input.value
      input.readOnly = locked
      pager.querySelector('.pg-f').disabled = locked || position === 1
      pager.querySelector('.pg-p').disabled = locked || position === 1
      pager.querySelector('.pg-n').disabled = locked || position === rows.length
      pager.querySelector('.pg-l').disabled = locked || position === rows.length
      pager.querySelector('.pg-f').onclick = () => go(1)
      pager.querySelector('.pg-p').onclick = () => go(position - 1)
      pager.querySelector('.pg-n').onclick = () => go(position + 1)
      pager.querySelector('.pg-l').onclick = () => go(rows.length)
      input.onchange = () => go(input.value)
      positionLabel.textContent = creating
        ? t('New customer', 'New customer')
        : `${t('Record', 'Record')} ${position} ${t('of', 'of')} ${rows.length}`
    }
    const note = refs.footerNote
    if (note) {
      const message =
        customerState.mode === 'view'
          ? t('Saved customer. Choose Modify to edit.')
          : customerState.mode === 'create'
            ? t('New customer. Save when complete.')
            : t('Editing customer. Save or Undo your changes.')
      note.lastChild.textContent = ` ${message}`
    }
  }

  // --- layout rendering ---

  function renderLayout({focusSelector = '', preserveScroll = false} = {}, sectionsDeps) {
    const canvas = refs.canvas
    if (!canvas) return
    const scroller = resolveScroller(canvas)
    const scrollTop = scroller.scrollTop
    scrollNavigator?.stopTracking()
    unmountDefaultLocation?.()
    unmountDefaultLocation = null
    const renderer = CUSTOMER_RENDERERS.scroll
    renderer(canvas, customerData, customerState, layoutRenderDeps(sectionsDeps))
    const locationHost = canvas.querySelector('[data-customer-section="defaultContact"] [data-location-picker]')
    if (locationHost) unmountDefaultLocation = mountLocationPicker(locationHost)
    applyRecordValueDirections(canvas)
    if (preserveScroll) scroller.scrollTop = scrollTop
    if (customerState.layout === 'scroll') {
      requestAnimationFrame(() => scrollNavigator?.syncActiveSection())
    }
    if (focusSelector) {
      const target = canvas.querySelector(focusSelector)
      if (target) target.focus({preventScroll: true})
    }
  }

  function renderRecord(options, sectionsDeps) {
    renderChrome(sectionsDeps)
    renderLayout(options, sectionsDeps)
  }

  // sectionsDeps ({CUSTOMER_SECTIONS}) is threaded through every render call
  // rather than imported directly, mirroring fields.js's explicit-params
  // rule — record.js is the one place allowed to reach for the fixture
  // import since it owns the record's actual render orchestration.
  let sectionsDepsRef = null

  function render(options) {
    renderRecord(options, sectionsDepsRef)
  }

  function setMode(mode) {
    customerState.mode = mode
    customerState.dirty = false
    leaveApproved = false
    if (mode !== 'view') {
      justSaved = false
    } else {
      customerState.errors.clear()
      lastInvalidIds = []
    }
    if (refs.modeSelect) refs.modeSelect.value = mode
    if (active) render()
  }

  function setLayout(layout) {
    customerState.layout = 'scroll'
    if (active) renderLayout({preserveScroll: true}, sectionsDepsRef)
  }

  // Permanent, construction-time listeners for the prototype-controls
  // panel's #customer-mode/#customer-layout selects (Task 11 fix,
  // known-defects.md issue 6). Mirrors the existing pattern the invoice
  // page already uses for its own #mode/#st/#pay/#dirty controls
  // (pages/invoices/operations.js) — wired once, for the page's whole
  // lifetime, independent of whether this record is the active surface.
  // Before this task neither select had ANY listener at all, so changing
  // them (by hand or via prototype-state restoration) silently did
  // nothing; setMode/setLayout above already guard their DOM work behind
  // `active`, so calling them here is safe however/whenever they fire.
  const controlsAbort = new AbortController()
  if (refs.modeSelect) {
    refs.modeSelect.addEventListener('change', e => setMode(e.target.value), {
      signal: controlsAbort.signal,
    })
  }
  if (refs.layoutSelect) {
    refs.layoutSelect.addEventListener('change', e => setLayout(e.target.value), {
      signal: controlsAbort.signal,
    })
  }

  function saveCustomer() {
    ensureContacts(customerData)
    if (customerState.mode === 'create') {
      customerData.customerNo = String(Math.max(0, ...customerRows.map(row => Number(row.customerNo))) + 1)
    }
    if (!validateCustomerRecord(customerData, customerState)) {
      justSaved = false
      const currentInvalidIds = [...customerState.errors.keys()].map(key => `customer-field-${key}`)
      const freshIds = freshInvalidIds(lastInvalidIds, currentInvalidIds)
      lastInvalidIds = currentInvalidIds
      const firstError = CUSTOMER_SECTION_ORDER.flatMap(sectionKey =>
        sectionsDepsRef.CUSTOMER_SECTIONS[sectionKey].fields.map(f => ({field: f, sectionKey}))
      ).find(({field: f}) => customerState.errors.has(f.key))
      if (firstError) {
        customerState.expanded.add(firstError.sectionKey)
        if (
          customerState.layout === 'focused' ||
          customerState.layout === 'scroll' ||
          CUSTOMER_GUIDED_TABS.includes(firstError.sectionKey)
        ) {
          customerState.activeSection = firstError.sectionKey
        }
        render({focusSelector: `#customer-field-${firstError.field.key}`})
        markFreshErrors(freshIds)
        refs.canvas
          .querySelector(`#customer-field-${firstError.field.key}`)
          ?.scrollIntoView({block: 'center'})
      } else {
        syncRecordStatus()
      }
      toast({
        tone: 'bad',
        title: 'Complete the highlighted customer fields',
        body: 'Fix the fields marked in red, then choose Save again.',
      })
      return false
    }
    let row = customerRows.find(row => row.customerNo === customerData.customerNo)
    if (!row) { row = {}; customerRows.unshift(row) }
    Object.assign(row, {
      customerNo: customerData.customerNo, customerName: customerData.customerName,
      operationUnit: customerData.operationUnit, customerType: customerData.customerType,
      customerGroup: customerData.customerGroup, currency: customerData.currency.split(' - ')[0],
      country: customerData.otherCountry, phone: customerData.contactPhone,
      active: !customerData.deactivationFrom, statusReason: customerData.deactivationReason,
      statusDate: customerData.deactivationFrom, photo: customerData.photo,
      recordData: structuredClone(customerData),
    })
    customerState.customerNo = row.customerNo
    customerSavedSnapshot = structuredClone(customerData)
    justSaved =
      confirmedSavedIds({
        saved: true,
        hasErrors: customerState.errors.size > 0,
        changedIds: ['record'],
      }).length > 0
    lastInvalidIds = []
    setMode('view')
    toast({tone: 'ok', title: 'Customer saved'})
    const onSaved = sectionsDepsRef.onSaved
    sectionsDepsRef.onSaved = null
    onSaved?.(structuredClone(row))
    return true
  }

  function undoCustomer() {
    if (customerState.mode === 'create') {
      customerState.dirty = false
      leaveApproved = true
      showContentView('customers-list')
      return
    }
    customerData = structuredClone(customerSavedSnapshot)
    setMode('view')
  }

  function restoreView(previousMode) {
    if (previousMode !== 'create' && customerSavedSnapshot?.customerNo) {
      customerData = structuredClone(customerSavedSnapshot)
      customerState.customerNo = customerData.customerNo
      return
    }
    customerState.customerNo = customerReference.customerNo
    customerData = createSavedCustomerData(
      customerState.customerNo,
      customerRows,
      customerReference
    )
    customerSavedSnapshot = structuredClone(customerData)
  }

  const customerAtRisk = () =>
    !leaveApproved &&
    (customerState.mode === 'create' || (customerState.mode === 'edit' && customerState.dirty))

  function askGuard(after, label, onStay) {
    guardOnStay?.()
    guardAfter = after
    guardOnStay = onStay || null
    if (refs.guardMessage) {
      refs.guardMessage.textContent =
        customerState.mode === 'create'
          ? 'This customer has never been saved.'
          : 'This customer has changes that were never saved.'
    }
    if (refs.guardWhat) refs.guardWhat.textContent = `You were about to: ${label}.`
    refs.guardScrim?.classList.add('open')
    setTimeout(() => trapFocus(refs.guardScrim.querySelector('.dlg')), 0)
  }

  function closeGuard() {
    refs.guardScrim?.classList.remove('open')
    releaseFocus()
  }

  /* Takes the pending guard's callbacks and clears them, so each choice runs once. */
  function takeGuard() {
    const pending = {after: guardAfter, onStay: guardOnStay}
    guardAfter = null
    guardOnStay = null
    return pending
  }

  /* Page contract: asked by the global navigation before this page is left.
     Resolves true to go ahead, false to stay (Stay here, or Save failing
     validation). A new ask supersedes one still open. */
  function requestLeave() {
    if (!customerAtRisk()) {
      leaveApproved = false
      return true
    }
    return new Promise(resolve => {
      askGuard(
        () => {
          leaveApproved = false
          resolve(true)
        },
        'leave this customer record',
        () => resolve(false)
      )
    })
  }

  function refreshSectionStatus(sectionKey, sectionsDeps) {
    const meta = sectionMeta(sectionKey)
    refs.canvas.querySelectorAll(`[data-customer-status="${sectionKey}"]`).forEach(status => {
      status.textContent = meta.hasErrors ? meta.text : ''
      status.hidden = !meta.hasErrors
      status.classList.toggle('is-error', meta.className === 'is-error')
    })
    refs.canvas.querySelectorAll(`[data-customer-section="${sectionKey}"]`).forEach(section => {
      section.dataset.customerHasErrors = String(meta.hasErrors)
    })
  }

  function refreshFieldError(control, fieldDef) {
    if (!customerState.errors.has(fieldDef.key)) return
    const message = validateCustomerField(fieldDef, customerData)
    if (message) customerState.errors.set(fieldDef.key, message)
    else customerState.errors.delete(fieldDef.key)
    const errorId = `${control.id}-error`
    let error = control.parentElement?.querySelector(`#${CSS.escape(errorId)}`)
    if (message) {
      control.setAttribute('aria-invalid', 'true')
      control.setAttribute('aria-describedby', errorId)
      if (!error) {
        error = document.createElement('span')
        error.className =
          'customer-field-error inline-flex items-center gap-1 mt-1! [color:var(--danger)] text-xs font-semibold'
        error.id = errorId
        error.innerHTML =
          '<svg width="14" height="14" aria-hidden="true" class="flex-none"><use href="#i-error" /></svg><span></span>'
        control.insertAdjacentElement('afterend', error)
      }
      const textNode = error.querySelector('span')
      if (textNode) textNode.textContent = message
      else error.textContent = message
    } else {
      control.removeAttribute('aria-invalid')
      control.removeAttribute('aria-describedby')
      delete control.dataset.fieldFresh
      error?.remove()
    }
    lastInvalidIds = [...customerState.errors.keys()].map(key => `customer-field-${key}`)
    syncRecordStatus()
  }

  function applyLookupValue(fieldKey, value) {
    customerData[fieldKey] = value
    customerState.dirty = true
    render({focusSelector: `#customer-field-${fieldKey}`, preserveScroll: true})
  }

  // --- wiring (registered once per activation, torn down on deactivate) ---

  function wire({CUSTOMER_SECTIONS}) {
    if (abortController) return
    abortController = new AbortController()
    const {signal} = abortController

    const updateField = event => {
      const defaultToggle = event.target.closest('[data-contact-default]')
      if (defaultToggle && customerState.mode !== 'view') {
        if (!defaultToggle.checked) { defaultToggle.checked = true; return }
        setDefaultContact(customerData, defaultToggle.dataset.contactDefault)
        customerState.dirty = true
        leaveApproved = false
        render({preserveScroll: true})
        return
      }
      const control = event.target.closest('[data-customer-field]')
      if (!control) return
      const fieldKey = control.dataset.customerField
      const nextValue = control.type === 'checkbox' ? control.checked : control.value
      if (customerState.mode === 'view' || customerData[fieldKey] === nextValue) return
      customerData[fieldKey] = nextValue
      if (Object.values(DEFAULT_CONTACT_FIELDS).includes(fieldKey)) {
        updateDefaultContact(customerData, fieldKey, control.value)
        refreshContactCards()
      }
      customerState.dirty = true
      leaveApproved = false
      const sectionKey = customerSectionKeyForField(fieldKey)
      const fieldDef = CUSTOMER_SECTIONS[sectionKey]?.fields.find(item => item.key === fieldKey)
      if (fieldDef) refreshFieldError(control, fieldDef)
      if (sectionKey) refreshSectionStatus(sectionKey)
      syncRecordStatus()
    }
    refs.canvas.addEventListener('input', updateField, {signal})
    refs.canvas.addEventListener('change', updateField, {signal})
    refs.canvas.addEventListener(
      'click',
      event => {
        const removeButton = event.target.closest('[data-contact-remove]')
        if (removeButton) {
          if (customerState.mode === 'view') return
          const contact = customerData.contactDetails.find(item => item.id === removeButton.dataset.contactRemove)
          if (!contact) return
          confirmContactRemoval({title: 'Remove this contact?', body: `${contact.name}. ${t('If this is the default contact, the next contact becomes the default. Save the customer to keep this change.')}`, confirmLabel: t('Remove contact'), tone: 'danger'}).then(confirmed => {
            if (!confirmed) return
            beginContactEdit()
            removeContact(customerData, contact.id)
            customerState.dirty = true
            leaveApproved = false
            render({preserveScroll: true})
          })
          return
        }
        const contactAction = event.target.closest('[data-contact-add], [data-contact-edit], [data-contact-view]')
        if (contactAction) {
          if (customerState.mode === 'view' && !contactAction.hasAttribute('data-contact-view')) return
          const contact = customerData.contactDetails.find(item => item.id === (contactAction.dataset.contactEdit || contactAction.dataset.contactView))
          contactDialog.open(contact, {first: !customerData.contactDetails.length, readOnly: Boolean(contactAction.dataset.contactView)})
          return
        }
        const card = event.target.closest('[data-customer-contact-card]')
        if (card && !event.target.closest('button, a, input, select, textarea, label, [data-contact-actions]')) {
          const contact = customerData.contactDetails.find(item => item.id === card.dataset.customerContactCard)
          if (contact) contactDialog.open(contact, {readOnly: true})
          return
        }
        const scrollLink = event.target.closest('[data-customer-scroll-section]')
        if (scrollLink) {
          scrollNavigator?.activateSection(scrollLink.dataset.customerScrollSection)
          return
        }
        const tab = event.target.closest('[data-customer-tab]')
        if (tab) {
          customerState.activeSection = tab.dataset.customerTab
          render({
            focusSelector: `[data-customer-tab="${customerState.activeSection}"]`,
            preserveScroll: true,
          })
          return
        }
        const collapse = event.target.closest('[data-customer-collapse]')
        if (collapse) {
          const key = collapse.dataset.customerCollapse
          const expanded = !customerState.expanded.has(key)
          if (expanded) customerState.expanded.add(key)
          else customerState.expanded.delete(key)
          collapse.setAttribute('aria-expanded', String(expanded))
          collapse.nextElementSibling.hidden = !expanded
          if (customerState.layout === 'scroll') {
            requestAnimationFrame(() => scrollNavigator?.syncActiveSection())
          }
          return
        }
        const action = event.target.closest('[data-customer-action]')?.dataset.customerAction
        if (action === 'photo') toast({tone: 'info', title: 'Photo selection is a prototype'})
        if (action === 'add-sub-ledger' && customerState.mode !== 'view')
          toast({tone: 'info', title: 'Adding a sub ledger is a prototype'})
      },
      {signal}
    )
    refs.canvas.addEventListener(
      'keydown',
      event => {
        const card = event.target.closest('[data-customer-contact-card]')
        if (card && event.target === card && ['Enter', ' '].includes(event.key)) {
          event.preventDefault()
          const contact = customerData.contactDetails.find(item => item.id === card.dataset.customerContactCard)
          if (contact) contactDialog.open(contact, {readOnly: true})
          return
        }
        if (
          scrollNavigator?.isNavigating() &&
          ['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp', ' '].includes(event.key)
        ) {
          scrollNavigator.stopNavigation({interrupt: true})
        }
        const scrollLink = event.target.closest('[data-customer-scroll-section]')
        const tab = event.target.closest('[data-customer-tab]')
        const control = scrollLink || tab
        if (!control) return
        const controls = [
          ...control.parentElement.querySelectorAll(
            scrollLink ? '[data-customer-scroll-section]' : '[data-customer-tab]'
          ),
        ]
        const previousKey = scrollLink ? 'ArrowUp' : 'ArrowLeft'
        const nextKey = scrollLink ? 'ArrowDown' : 'ArrowRight'
        if (!['Home', 'End', previousKey, nextKey].includes(event.key)) return
        event.preventDefault()
        const index = controls.indexOf(control)
        const nextIndex =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? controls.length - 1
              : event.key === previousKey
                ? (index - 1 + controls.length) % controls.length
                : (index + 1) % controls.length
        controls[nextIndex].click()
      },
      {signal}
    )
    refs.canvas.addEventListener(
      'wheel',
      () => {
        if (scrollNavigator?.isNavigating()) scrollNavigator.stopNavigation({interrupt: true})
      },
      {passive: true, signal}
    )
    refs.canvas.addEventListener(
      'touchstart',
      () => {
        if (scrollNavigator?.isNavigating()) scrollNavigator.stopNavigation({interrupt: true})
      },
      {passive: true, signal}
    )
    /* Bound to `document`, not `refs.chrome`: renderChrome moves `.arow` out
       to the shared `.page-action-bar` after every render (see below),
       which takes its buttons out of refs.chrome's own subtree — a
       listener on refs.chrome itself would stop seeing clicks on Modify/
       Save/Delete/Screen Parameters/etc. the moment that happens. Every
       branch below already delegates on the `[data-customer-action]`
       attribute rather than assuming DOM position, so listening on
       `document` costs nothing and matches the pattern invoice's own
       .arow menu already uses (pages/invoices/operations.js's `[data-act]`
       document listeners). */
    document.addEventListener(
      'click',
      event => {
        if (root.hidden) return
        if (event.target.closest('.customer-back')) {
          showContentView('customers-list')
          return
        }
        const actionButton = event.target.closest('[data-customer-action]')
        const action = actionButton?.dataset.customerAction
        if (action === 'new') deps.openCustomerRecord(null, 'create')
        if (action === 'modify') {
          customerSavedSnapshot = structuredClone(customerData)
          setMode('edit')
        }
        if (action === 'save') saveCustomer()
        if (action === 'undo') undoCustomer()
        if (action === 'first-error') focusFirstError()
        if (action === 'search') deps.openCustomerSearch?.()
        if (action === 'print') deps.openPrintSettings?.(`${customerData.customerNo || 'New'}`)
        if (action === 'parameters') deps.openScreenParameters?.()
        if (action === 'change-status') {
          const row = customerRows.find(customer => customer.customerNo === customerData.customerNo)
          if (row) {
            deps.openCustomerStatusDialog?.(row, {
              onDone: updatedRows => {
                const updatedRow = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows
                customerData.deactivationFrom = updatedRow.active ? '' : updatedRow.statusDate || CUSTOMER_DEACTIVATION_DATE
                customerData.deactivationReason = updatedRow.active ? '' : updatedRow.statusReason || ''
                render()
              },
            })
          }
        }
        if (
          [
            'add-from',
            'new-tab',
            'delete',
            'lock',
            'reports',
            'help',
            'accounts-movement',
          ].includes(action)
        ) {
          toast({
            tone: 'info',
            title: uiLocale.t("{v0} is a prototype").replace('{v0}', () => uiLocale.t(String(encodeHtml(actionButton.textContent.trim())))),
            body: 'The real product runs that action here.',
          })
        }
        if (action && !actionButton.matches('[aria-haspopup="menu"]')) deps.closeAllMenus?.()
      },
      {signal}
    )
    if (refs.footer) {
      refs.footer.addEventListener(
        'click',
        event => {
          const action = event.target.closest('[data-customer-footer-action]')
          if (!action) return
          if (action.dataset.customerFooterAction === 'contact') {
            if (customerState.mode === 'view') return
            contactDialog.open(null, {first: !customerData.contactDetails.length})
            return
          }
          toast({tone: 'info', title: uiLocale.t("{v0} is a prototype").replace('{v0}', () => uiLocale.t(String(encodeHtml(action.textContent.trim()))))})
        },
        {signal}
      )
    }
    if (refs.modeSelect) {
      refs.modeSelect.addEventListener(
        'change',
        event => {
          const mode = event.target.value
          const previousMode = customerState.mode
          customerState.errors.clear()
          if (mode === 'create') {
            customerState.customerNo = ''
            customerData = createBlankCustomerData()
          }
          if (mode === 'edit') customerSavedSnapshot = structuredClone(customerData)
          if (mode === 'view') restoreView(previousMode)
          setMode(mode)
        },
        {signal}
      )
    }
    if (refs.layoutSelect) {
      refs.layoutSelect.addEventListener(
        'change',
        event => {
          setLayout(event.target.value)
        },
        {signal}
      )
    }
    let resizeFrame = 0
    window.addEventListener(
      'resize',
      () => {
        if (customerState.layout !== 'scroll' || root.hidden !== false) return
        cancelAnimationFrame(resizeFrame)
        resizeFrame = requestAnimationFrame(() => {
          scrollNavigator?.startSpy()
          scrollNavigator?.syncActiveSection()
        })
      },
      {signal}
    )
    if (refs.guardScrim) {
      document.getElementById('customer-g-stay')?.addEventListener(
        'click',
        () => {
          const {onStay} = takeGuard()
          closeGuard()
          onStay?.()
        },
        {signal}
      )
      document.getElementById('customer-g-discard')?.addEventListener(
        'click',
        () => {
          const {after} = takeGuard()
          customerState.dirty = false
          leaveApproved = true
          if (customerState.mode === 'edit') customerData = structuredClone(customerSavedSnapshot)
          closeGuard()
          toast({
            tone: 'ok',
            title: 'Unsaved customer changes discarded',
            body: 'The customer is back to its saved version.',
          })
          after?.()
        },
        {signal}
      )
      document.getElementById('customer-g-save')?.addEventListener(
        'click',
        () => {
          if (!saveCustomer()) {
            const {onStay} = takeGuard()
            closeGuard()
            onStay?.()
            return
          }
          const {after} = takeGuard()
          closeGuard()
          after?.()
        },
        {signal}
      )
      refs.guardScrim.addEventListener(
        'click',
        event => {
          if (event.target === refs.guardScrim) document.getElementById('customer-g-stay')?.click()
        },
        {signal}
      )
      /* On a phone Leave without saving sits in the "…" menu; its item hands the click to the real button. */
      document.addEventListener(
        'click',
        event => {
          const proxy = event.target.closest('[data-guard-proxy="customer-g-discard"]')
          if (!proxy) return
          proxy.closest('.guard-more')?.removeAttribute('open')
          document.getElementById('customer-g-discard')?.click()
        },
        {signal}
      )
    }
    document.addEventListener(
      'keydown',
      event => {
        if (event.key === 'Escape' && refs.guardScrim?.classList.contains('open')) {
          document.getElementById('customer-g-stay')?.click()
        }
      },
      {signal}
    )
    document.addEventListener(
      'click',
      event => {
        const destination = event.target.closest(
          '.customer-back, .nc1-item, [data-label], .customer-record-view .pager button'
        )
        if (root.hidden || !destination || !customerAtRisk()) return
        event.preventDefault()
        event.stopImmediatePropagation()
        const backToList = destination.classList.contains('customer-back')
        askGuard(
          () => {
            if (backToList) showContentView('customers-list')
            else destination.click()
          },
          backToList ? 'return to the Customers list' : 'leave this customer record'
        )
      },
      {signal, capture: true}
    )
  }

  function unwire() {
    abortController?.abort()
    abortController = null
  }

  function openRecord(customerNo, mode, sectionsDeps) {
    sectionsDepsRef = sectionsDeps
    customerState.mode = mode
    customerState.customerNo = customerNo || ''
    customerState.dirty = false
    leaveApproved = false
    customerState.errors.clear()
    lastInvalidIds = []
    justSaved = false
    customerState.activeSection = 'identity'
    customerData =
      mode === 'create'
        ? createBlankCustomerData()
        : createSavedCustomerData(customerNo, customerRows, customerReference)
    if (mode === 'create' && sectionsDeps.prefill) Object.assign(customerData, sectionsDeps.prefill)
    customerSavedSnapshot = structuredClone(customerData)
    if (refs.modeSelect) refs.modeSelect.value = mode
    if (active) render()
  }

  function activate({sectionsDeps} = {}) {
    if (sectionsDeps) sectionsDepsRef = sectionsDeps
    if (!active) {
      Object.assign(customerState, {
        expanded: new Set(Object.keys(sectionsDepsRef?.CUSTOMER_SECTIONS || {})),
      })
      lookups =
        lookups ||
        createLookups({
          refs: {
            recordCanvas: refs.canvas,
            lookupMenu: refs.lookupMenu,
            unitLookupMenu: refs.unitLookupMenu,
            lookupSearchScrim: refs.lookupSearchScrim,
            typeAddScrim: refs.typeAddScrim,
            unitDrawerScrim: refs.unitDrawerScrim,
            parentUnitDrawerScrim: refs.parentUnitDrawerScrim,
            locationAddScrim: refs.locationAddScrim,
          },
          deps: {
            encodeHtml,
            trapFocus,
            releaseFocus,
            applyLookupValue,
            lookupResults,
            unitRows,
            toast,
          },
        })
      scrollNavigator = createScrollNavigator({
        root: refs.canvas,
        sectionOrder: CUSTOMER_SECTION_ORDER,
        customerState,
      })
      active = true
    }
    wire(sectionsDepsRef)
    render()
  }

  function deactivate() {
    contactDialog.close()
    unmountDefaultLocation?.()
    unmountDefaultLocation = null
    unwire()
    scrollNavigator?.stopTracking()
  }

  function dispose() {
    deactivate()
    controlsAbort.abort()
    contactDialog.dispose()
    imagePreview?.dispose()
    lookups?.dispose()
    imagePreview = null
    lookups = null
    scrollNavigator = null
    active = false
  }

  return {
    id: 'customer-record',
    roots: {root, canvas: refs.canvas},
    activate,
    deactivate,
    dispose,
    requestLeave,
    setMode,
    setLayout,
    openRecord,
    saveCustomer,
    undoCustomer,
    askGuard,
    closeGuard,
    getModel: () => ({customerData, customerState}),
  }
}
