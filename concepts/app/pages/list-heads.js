// The headings of the Customers, Invoices, Geography, People, Notifications,
// Notes, Activities, Events, Internal Mail, Profile and Organization Center screens.
// They are mounted once, into the slots their templates leave, so the shell
// retranslates them in place and the buttons and links keep their listeners.
import {pageHead} from '../components/page-head.js'

// `context` names the data list whose Manage menu the heading carries; a screen
// with no menu names its `slot` instead. `add` is the primary button: the attribute
// its screen binds, its label, then the class its screen binds.
const HELP = {section: 'Help Screens', sectionLink: 'data-collab-home'}

const LIST_HEADS = [
  {context: 'invoice', title: 'Sales Invoice', add: ['id="list-add"', 'Add']},
  {context: 'customer', title: 'Customers', add: ['id="customer-list-add"', 'Add Customer']},
  {context: 'geo', title: 'Geographical Structure', add: ['id="geo-list-add"', 'Add Location']},
  {
    ...HELP,
    context: 'people',
    title: 'People Data',
    note: 'People you deal with, before they become customers, suppliers or users.',
    add: ['data-collab-new', 'New person']
  },
  {context: 'notifications', title: 'Notifications'},
  {...HELP, slot: 'notes', title: 'Notes', note: 'Notes you capture for yourself or link to work in progress.', add: ['data-collab-new', 'New note']},
  {...HELP, slot: 'activities', title: 'Activities', note: 'Assignable work: calls, meetings, emails and to-dos.', add: ['data-collab-new', 'New activity']},
  {...HELP, slot: 'events', title: 'Events', note: 'Meetings, holidays and other time on the calendar.', add: ['data-collab-new', 'New event']},
  {...HELP, sectionLink: 'class="email-back"', slot: 'email', title: 'Internal Mail', add: ['', 'Compose', 'email-compose']},
  {slot: 'profile', title: 'Profile'},
  // The role badge is rewritten by the Organization screen, which finds it by id.
  {slot: 'organization', title: 'Organization Center', badgeHtml: '<span class="badge gray" id="organization-role-badge" data-i18n="Administrator">Administrator</span>'}
]

export function mountListHeads({t}) {
  for (const {add, ...head} of LIST_HEADS) {
    const [attribute, label, className = ''] = add ?? []
    const actionsHtml = add ? `<button class="lbtn pri${className && ` ${className}`}" ${attribute} type="button"><svg width="15" height="15" aria-hidden="true"><use href="#i-plus" /></svg><span data-i18n="${label}">${t(label)}</span></button>` : ''
    document.querySelector(`[data-page-head="${head.slot ?? head.context}"]`).outerHTML = pageHead({t, ...head, actionsHtml, i18n: true})
  }
}
