// The customers a cashier picks on an order. Sample data in memory; a
// customer added offline waits to sync.
import {POS_CUSTOMERS, POS_CUSTOMER_DETAILS} from '../../prototype/fixtures/pos.js'

const customers = POS_CUSTOMERS.map((name, index) => ({id: String(index + 1), name, mobile: '', address: '', ...POS_CUSTOMER_DETAILS[name], pendingSync: false}))

export const getCustomers = () => customers
export const getCustomer = id => customers.find(customer => customer.id === id)
// An order names its customer; one picked from the list also keeps the id.
export const customerOf = ({customerId, customer}) => getCustomer(customerId) || customers.find(entry => entry.name === customer)

/** The digits of a typed mobile number, Arabic digits made Latin, or '' when
 *  it holds anything but digits, spaces, brackets, dashes and a leading +. */
export function mobileDigits(text) {
  const latin = String(text).replace(/[٠-٩]/g, digit => digit.charCodeAt(0) - 0x660).trim()
  return /^\+?[\d\s()-]+$/.test(latin) ? latin.replace(/\D/g, '') : ''
}

export const validMobile = text => /^\d{8,15}$/.test(mobileDigits(text))

// The last ten digits, so +20 100… and 0100… are the same number.
const tail = text => mobileDigits(text).slice(-10)

export const findByMobile = mobile => (validMobile(mobile) ? customers.find(customer => customer.mobile && tail(customer.mobile) === tail(mobile)) : undefined)

// A number already in use is warned about on the screen, not refused.
export function addCustomer({name, mobile, offline = false}) {
  if (!name.trim() || !validMobile(mobile)) return null
  const customer = {id: String(customers.length + 1), name: name.trim(), mobile: mobileDigits(mobile), address: '', pendingSync: offline}
  customers.push(customer)
  return customer
}

export function syncCustomers() {
  const waiting = customers.filter(customer => customer.pendingSync)
  waiting.forEach(customer => (customer.pendingSync = false))
  return waiting.length
}
