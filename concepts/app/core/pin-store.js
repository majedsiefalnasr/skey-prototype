// The Unlock PIN: one PIN per user on this device, shared by sign in, the
// profile and the lock screen. Prototype only: the djb2 digest keeps the raw
// digits out of storage, it is not security.
export const ACCOUNTS_KEY = 'skey-proto-accounts'
export const PIN_PATTERN = /^\d{4,6}$/

export function hashPin(pin) {
  let hash = 5381
  for (const char of String(pin)) hash = ((hash << 5) + hash + char.charCodeAt(0)) >>> 0
  return hash.toString(36)
}

const normalize = email => String(email || '').trim().toLowerCase()

export function createPinStore({email, storage = () => window.localStorage}) {
  const owner = normalize(email)
  const mine = record => normalize(record?.email) === owner
  const read = () => {
    try {
      const list = JSON.parse(storage().getItem(ACCOUNTS_KEY) || '[]')
      return Array.isArray(list) ? list : []
    } catch {
      return []
    }
  }
  const write = list => {
    try {
      storage().setItem(ACCOUNTS_KEY, JSON.stringify(list))
    } catch {}
  }
  const saved = () => read().find(record => mine(record) && record.pinHash)

  return {
    has: () => Boolean(saved()),
    verify: pin => PIN_PATTERN.test(pin) && saved()?.pinHash === hashPin(pin),
    set(pin) {
      if (!PIN_PATTERN.test(pin)) return false
      const list = read()
      const record = {...list.find(mine), email: owner, pinHash: hashPin(pin), savedAt: Date.now()}
      write([...list.filter(entry => !mine(entry)), record])
      return true
    },
    forget: () => write(read().filter(record => !mine(record))),
  }
}
