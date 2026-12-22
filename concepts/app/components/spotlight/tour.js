// Guided-tour registry — one short tour per surface. Every tour obeys
// the Atlassian rule (max 3 steps, one screen, sequenced, Back + step
// count); steps reference copy keys resolved through the shared locale
// `t()` (EN text is the key, AR in the dictionary), so EN/AR + RTL come
// from the existing locale facility.
//
// A step may name several `targets` (first visible wins): the record
// action cluster shows Modify while reading and Save while writing, and
// section-bound targets (profile language, org content actions) are only
// visible on their own section. The engine skips hidden targets, so a
// tour degrades to its visible steps instead of pointing at nothing.

import {organizationSectionsForRole} from '../../pages/organization/access.js'

export const SHELL_TOUR_ID = 'invoice-shell-onboarding'

// The last Geographical Structure step, shared by both entry points.
const GEO_PARENT_STEP = {
  id: 'parent',
  target: '#geo-field-parent',
  headline: 'Check the parent',
  body: 'Parent Location shows where it sits. Modify changes it; New adds another.',
  placement: 'bottom',
  primary: 'Done',
}

const TOURS = {
  // Single invoice (record view): pager, status, save cluster.
  record: [
    {
      id: 'pager',
      target: '.pager',
      headline: 'Move between records',
      body: 'Jump to any invoice without losing your place.',
      // The pager is bottom-anchored: 'top' keeps the card clear of it
      // (bottom would clamp back over the target).
      placement: 'top',
      primary: 'Next',
    },
    {
      id: 'status',
      target: 'button.stpill',
      headline: 'Track document status',
      body: 'Status is always named here, including Draft.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'save',
      // Exactly one primary at a time: Modify while reading, Save while
      // writing (see pages/invoices/operations.js applyState).
      targets: ['.phead [data-act="Save"]', '.phead [data-act="Modify"]'],
      headline: 'Modify, then save',
      body: 'Modify to edit, then Save or Undo your changes.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Invoice list: search, open, page.
  list: [
    {
      id: 'search',
      target: '.data-list-toolbar input',
      headline: 'Search this list',
      body: 'Filter these invoices as you type.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'open',
      // The stable action is shared by table rows, cards and board views.
      target: 'button[data-list-open-record]',
      headline: 'Open a record',
      body: 'Click a row\u2019s number to open it.',
      placement: 'top',
      primary: 'Next',
    },
    {
      id: 'pages',
      targets: [
        '#list-fnav [data-list-page-size]',
        '#list-fnav .data-pagination-more > summary',
        '#list-fnav [data-list-page]:not(:disabled)',
        '#list-fnav [data-list-record]:not(:disabled)',
      ],
      headline: 'Page through results',
      body: 'Change the number of rows, or page across results without losing filters.',
      placement: 'top',
      primary: 'Done',
    },
  ],
  // Geographical Structure: find a location in the list, open it, then read
  // its parent on the record. The tour follows the person across both.
  'geo-list': [
    {
      id: 'search',
      target: '.geo-list-view .data-list-toolbar input[type="search"]',
      headline: 'Find a location',
      body: 'Search by location code or name to narrow the list.',
      placement: 'bottom',
      deferred: true,
      primary: 'Next',
    },
    {
      id: 'open',
      targets: ['.geo-list-view button[data-list-open-record="AIN"]', '.geo-list-view button[data-list-open-record]'],
      headline: 'Open a location',
      body: 'Select a location code. None listed? Go Back and change the search.',
      placement: 'bottom',
      deferred: true,
      opensNext: true,
      primary: 'Next',
    },
    {...GEO_PARENT_STEP, deferred: true, backTarget: '.geo-back-list'},
  ],
  // A location already open: only the parent is left to teach.
  'geo-record': [GEO_PARENT_STEP],
  // Profile (settings): sections, fields, language.
  profile: [
    {
      id: 'sections',
      target: '#profile-scroll-nav-mount button',
      headline: 'Jump between sections',
      body: 'Profile, security, and sessions live here.',
      placement: 'right',
      primary: 'Next',
    },
    {
      id: 'fields',
      target: '#profile-name',
      headline: 'Your details',
      body: 'Keep your name and contact current.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'language',
      // Profile section only; skipped when that section is not showing.
      target: '#profile-language',
      headline: 'Prefer Arabic?',
      body: 'Switch the whole app to العربية here.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Organization Center: areas, role, actions. Steps that depend on the
  // active section or role are filtered by tourStepsFor(context).
  organization: [
    {
      id: 'areas',
      target: '#organization-nav-mount button',
      headline: 'Switch admin areas',
      body: 'Users and sessions live here.',
      placement: 'right',
      primary: 'Next',
    },
    {
      id: 'role',
      target: '#organization-role-badge',
      headline: 'Your access level',
      body: 'Menus follow this role.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'section',
      // The visible section panel; tourStepsFor narrows this to the
      // section the person has open.
      targets: ['#organization-section-overview', '#organization-section-settings', '#organization-section-users', '#organization-section-application-sessions', '#organization-section-database-sessions'],
      headline: 'Work in this area',
      body: 'Use the actions available in the section you opened.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Internal Mail (Inbox): find a message, open it, start a message or draft.
  email: [
    {
      id: 'search',
      target: '#email-search-input',
      headline: 'Find a message',
      body: 'Search your messages as you type.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'open',
      target: '.email-list-row',
      headline: 'Open a message',
      body: 'Select a message to open it.',
      placement: 'right',
      primary: 'Next',
    },
    {
      id: 'compose',
      target: '.email-compose',
      headline: 'Start a message',
      body: 'Compose a new message. Saved drafts stay in Drafts.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Launchpad (app launcher overlay): search, tiles, quick lists.
  launchpad: [
    {
      id: 'find',
      target: '.lp-search',
      headline: 'Find anything',
      body: 'Apps and screens are one search away.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'open',
      target: '.lp-tile',
      headline: 'Open an app',
      body: 'Pick up where you left off.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'quick',
      target: '[data-lp-quick-tab]',
      headline: 'Starred and recent',
      body: 'Pin favorites for one-click return.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
}

export const TOUR_SURFACES = Object.keys(TOURS)

const MIN_LIST_PAGE_SIZE = 10

function cloneStep(step) {
  return {...step, targets: Array.isArray(step.targets) ? [...step.targets] : step.targets}
}

function listSteps(context) {
  const pageable = typeof context.rowCount !== 'number' || context.rowCount > MIN_LIST_PAGE_SIZE
  const steps = TOURS.list.filter(step => step.id !== 'pages' || pageable).map(cloneStep)
  steps.at(-1).primary = 'Done'
  return steps
}

function organizationSteps(context) {
  const sections = organizationSectionsForRole(context.role)
  const section = context.section || 'overview'
  if (!sections.includes(section)) return []
  return TOURS.organization.map(step =>
    step.id === 'section'
      ? {...cloneStep(step), targets: [`#organization-section-${section}`]}
      : cloneStep(step)
  )
}

// The last record step teaches the one action this invoice allows. Save is
// disabled until something changed, so editing points at whichever of Save
// or Undo is enabled; a canceled or deactivated invoice has no action at all.
function recordSaveStep(context) {
  const step = TOURS.record.find(s => s.id === 'save')
  if (context.invoiceMode === 'edit' || context.invoiceMode === 'create') {
    return {
      ...step,
      headline: 'Save your changes',
      targets: ['[data-act="Save"]:not(:disabled)', '[data-act="Undo"]:not(:disabled)'],
      body: 'Save or Undo your changes.',
    }
  }
  if (context.invoiceStatus === 'canceled' || context.invoiceStatus === 'inactive') return null
  if (context.invoiceStatus === 'posted') {
    return {
      ...step,
      headline: 'Change status',
      targets: ['[data-act="Change status"]'],
      body: 'Change this posted invoice\u2019s status or undo the posting before editing.',
    }
  }
  return {...step, targets: ['[data-act="Modify"]'], body: 'Modify to edit, then Save or Undo your changes.'}
}

function recordSteps(context) {
  const steps = TOURS.record.filter(step => step.id !== 'save').map(cloneStep)
  const save = recordSaveStep(context)
  return save ? [...steps, save] : steps
}

function geoRecordSteps(context) {
  return TOURS['geo-record'].map(step => ({
    ...cloneStep(step),
    ...(context.geoEditing && {body: 'Pick the location this one sits under.'}),
  }))
}

/**
 * Fresh copy of a surface's steps (the engine never mutates the
 * registry). Returns null for unknown surfaces — callers treat that as
 * "no tour here" (e.g. Help shows a toast instead of starting).
 *
 * Context filters steps whose target is not reachable on the current
 * screen or role: a posted invoice cannot be edited, so the save step
 * teaches Change status instead; a User has no Organization section.
 * @param {string} surface
 * @param {{invoiceMode?: string, invoiceStatus?: string, role?: string, section?: string, geoEditing?: boolean}} [context]
 */
export function tourStepsFor(surface, context = {}) {
  if (!TOURS[surface]) return null
  if (surface === 'organization') return organizationSteps(context)
  if (surface === 'record') return recordSteps(context)
  if (surface === 'list') return listSteps(context)
  if (surface === 'geo-record') return geoRecordSteps(context)
  return TOURS[surface].map(step => ({
    ...step,
    targets: Array.isArray(step.targets) ? [...step.targets] : step.targets,
  }))
}

/** Fresh copy of the T1 invoice-shell onboarding (record) tour. */
export function shellTourSteps() {
  return tourStepsFor('record')
}
