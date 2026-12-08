// The headings of the Customers, Invoices, Geography, People and Notifications
// lists. They are mounted once, into the slots their templates leave, so the
// shell retranslates them in place and the buttons and links keep their listeners.
import {pageHead} from '../components/page-head.js'

// `add` is the primary button: the attribute its screen binds, then its label.
const LIST_HEADS = [
  {context: 'invoice', title: 'Sales Invoice', add: ['id="list-add"', 'Add']},
  {context: 'customer', title: 'Customers', add: ['id="customer-list-add"', 'Add Customer']},
  {context: 'geo', title: 'Geographical Structure', add: ['id="geo-list-add"', 'Add Location']},
  {
    context: 'people',
    section: 'Help Screens',
    sectionLink: 'data-collab-home',
    title: 'People Data',
    note: 'People you deal with, before they become customers, suppliers or users.',
    add: ['data-collab-new', 'New person']
  },
  {context: 'notifications', title: 'Notifications'}
]

export function mountListHeads({t}) {
  for (const {add, ...head} of LIST_HEADS) {
    const [attribute, label] = add ?? []
    const actionsHtml = add ? `<button class="lbtn pri" ${attribute} type="button"><svg width="15" height="15" aria-hidden="true"><use href="#i-plus" /></svg><span data-i18n="${label}">${t(label)}</span></button>` : ''
    document.querySelector(`[data-page-head="${head.context}"]`).outerHTML = pageHead({t, ...head, actionsHtml, i18n: true})
  }
}
