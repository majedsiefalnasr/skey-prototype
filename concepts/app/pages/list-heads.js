// The headings of the Customers and Invoices lists. They are mounted once, into
// the slots their templates leave, so the shell retranslates them in place and
// the Add buttons keep their listeners.
import {pageHead} from '../components/page-head.js'

const LIST_HEADS = [
  {context: 'invoice', title: 'Sales Invoice', addId: 'list-add', addLabel: 'Add'},
  {context: 'customer', title: 'Customers', addId: 'customer-list-add', addLabel: 'Add Customer'}
]

export function mountListHeads({t}) {
  for (const {context, title, addId, addLabel} of LIST_HEADS) {
    const actionsHtml = `<button class="lbtn pri" id="${addId}" type="button"><svg width="15" height="15" aria-hidden="true"><use href="#i-plus" /></svg><span data-i18n="${addLabel}">${t(addLabel)}</span></button>`
    document.querySelector(`[data-page-head="${context}"]`).outerHTML = pageHead({t, title, context, actionsHtml, i18n: true})
  }
}
