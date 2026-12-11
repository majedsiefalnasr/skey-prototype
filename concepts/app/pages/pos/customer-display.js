// Customer display for the restaurant POS: the order numbers the kitchen is
// still preparing and the ones ready to collect. It is view only for the
// customer, never locks by itself, and shows no names, items or amounts. Its
// heading is the shared page heading; the one control is Full screen, which
// covers the shell so the board can face the customers (Escape leaves it).
import {POS_POINTS} from '../../prototype/fixtures/pos.js'
import {escapeHtml, icon} from '../../components/collab/fields.js'
import {pageHead} from '../../components/page-head.js'
import {coverShell} from './full-screen.js'
import {getOrders, leftKitchen, onOrdersChange} from './orders-store.js'

const ROOT_CLASS = 'customer-display-view flex min-h-0 flex-1 flex-col gap-4 pb-4'
const FULLSCREEN_CLASSES = 'fixed inset-0 z-110 overflow-auto bg-bg px-4 pt-4'
// How long an order that just became ready stays marked.
const NEW_READY_MS = 8000
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const COLUMNS = [
  {key: 'preparing', title: 'Preparing', empty: 'Nothing is being prepared right now.', tone: 'info'},
  {key: 'ready', title: 'Ready', empty: 'No order is ready yet.', tone: 'ok'},
]

// The order numbers the kitchen still works on, by the Chef display's rule:
// restaurant orders with items sent to the kitchen, not cancelled. An order is
// Ready when every sent item is ready. A dine-in order stays until it is paid.
// Only the orders of the branch the shell is on appear.
const shellBranchId = () => document.querySelector('.branch-submenu [data-branch][aria-checked="true"]')?.dataset.branchId || ''

export function customerDisplayGroups(orders = getOrders(), branchId = shellBranchId()) {
  const groups = {preparing: [], ready: []}
  for (const order of orders) {
    const point = POS_POINTS.find(entry => entry.id === order.pointId)
    if (point?.business !== 'restaurant' || point.branch !== branchId || leftKitchen(order)) continue
    const sent = order.lines.filter(line => line.sent > 0)
    if (!sent.length) continue
    const open = ['open', 'hold'].includes(order.status)
    const waitingTakeaway = order.status === 'paid' && order.type !== 'dine-in' && sent.some(line => line.kitchenStatus !== 'ready')
    if (!open && !waitingTakeaway) continue
    const ready = sent.every(line => line.kitchenStatus === 'ready')
    groups[ready ? 'ready' : 'preparing'].push(order.number)
  }
  for (const key of Object.keys(groups)) groups[key].sort((first, second) => first - second)
  return groups
}

export function createCustomerDisplay({t, locale}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  let mounted = false
  let fullscreen = false
  let unsubscribeOrders = null
  let unsubscribeLocale = null
  let keyAbort = null
  let branchObserver = null
  let markTimer = null
  // Order numbers that were Ready on the last draw, and when each became so.
  let knownReady = null
  const newlyReady = new Map()

  const esc = value => escapeHtml(String(value ?? ''))

  function headMarkup() {
    const label = t(fullscreen ? 'Exit full screen' : 'Full screen')
    const actionsHtml = `<button type="button" class="ibtn border border-line ${FOCUS_RING} touch:min-h-11 touch:min-w-11" data-action="fullscreen" aria-pressed="${fullscreen}" aria-label="${esc(label)}">${icon(fullscreen ? 'i-collapse' : 'i-expand', 14)}</button>`
    // The branch the shell is on, so the board says whose orders it shows.
    const branch = document.querySelector('[data-user-branch]')?.textContent.trim()
    const badgeHtml = branch ? `<span class="badge gray" data-customer-display-branch>${esc(branch)}</span>` : ''
    return pageHead({t, section: t('POS System Management'), title: t('Customer display'), note: t('Order numbers in preparation and ready to collect.'), badgeHtml, actionsHtml})
  }

  function columnMarkup({key, title, empty, tone}, numbers) {
    const ready = key === 'ready'
    const tile = number => {
      const fresh = ready && newlyReady.has(number)
      const look = ready
        ? 'border-[var(--ds-border-success)] bg-[var(--ds-background-success)] text-[var(--ds-text-success)]'
        : 'border-line bg-bg text-ink'
      const size = fullscreen ? 'text-display-lg py-6' : 'text-page-title'
      // The outline stays for the whole mark time; the pulse is in shell.css and
      // only runs when motion is allowed.
      const mark = fresh ? ' customer-display-fresh outline-2 outline-offset-2 outline-[var(--ds-border-success)]' : ''
      return `<li class="rounded-lg border p-4 text-center ${size} font-bold tabular-nums ${look}${mark}" dir="ltr"${fresh ? ' data-new-ready' : ''}>${esc(number)}</li>`
    }
    const body = numbers.length
      ? `<ul class="m-0 grid list-none grid-cols-2 gap-3 p-0${fullscreen ? ' md:grid-cols-4' : ''}" role="list">${numbers.map(tile).join('')}</ul>`
      : `<p class="m-0 text-body text-muted">${esc(t(empty))}</p>`
    return `<section class="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4" aria-labelledby="customer-display-${key}" data-customer-display-column="${key}">
      <header class="flex items-center gap-2"><h2 class="m-0 ${fullscreen ? 'text-display' : 'text-subtitle'} font-semibold text-ink" id="customer-display-${key}">${esc(t(title))}</h2><span class="badge ${tone} ms-auto">${numbers.length}</span></header>
      ${body}
    </section>`
  }

  // An order that just turned Ready is marked for a few seconds, and read out.
  function markNewlyReady(groups) {
    const now = Date.now()
    if (knownReady) for (const number of groups.ready) if (!knownReady.has(number)) newlyReady.set(number, now)
    for (const [number, at] of newlyReady) if (now - at > NEW_READY_MS || !groups.ready.includes(number)) newlyReady.delete(number)
    knownReady = new Set(groups.ready)
    clearTimeout(markTimer)
    markTimer = newlyReady.size ? setTimeout(render, NEW_READY_MS + 50) : null
  }

  function render() {
    const groups = customerDisplayGroups()
    markNewlyReady(groups)
    for (const name of FULLSCREEN_CLASSES.split(' ')) root.classList.toggle(name, fullscreen)
    coverShell(fullscreen)
    const announce = [...newlyReady.keys()].map(number => `${t('Ready')} ${number}`).join(', ')
    root.innerHTML = `${headMarkup()}
      <p class="sr-only" role="status" aria-live="polite">${esc(announce)}</p>
      <div class="grid flex-1 content-start items-start gap-4 md:grid-cols-2">${COLUMNS.map(column => columnMarkup(column, groups[column.key])).join('')}</div>`
  }

  function setFullscreen(on) {
    fullscreen = on
    render()
    root.querySelector('[data-action="fullscreen"]')?.focus()
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-action="fullscreen"]')) setFullscreen(!fullscreen)
  })

  function deactivate() {
    if (!mounted) return
    unsubscribeOrders?.()
    unsubscribeLocale?.()
    keyAbort?.abort()
    branchObserver?.disconnect()
    branchObserver = null
    keyAbort = null
    clearTimeout(markTimer)
    markTimer = null
    fullscreen = false
    coverShell(false)
    for (const name of FULLSCREEN_CLASSES.split(' ')) root.classList.remove(name)
    knownReady = null
    newlyReady.clear()
    mounted = false
    root.remove()
  }

  return {
    id: 'customer-display',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      if (!root.isConnected) document.querySelector('.page-content').append(root)
      root.hidden = false
      if (!mounted) {
        unsubscribeOrders = onOrdersChange(() => {
          if (mounted) render()
        })
        unsubscribeLocale = locale.subscribe(render)
        // The shell's branch switch rewrites this text; draw the badge again.
        const branchLabel = document.querySelector('[data-user-branch]')
        if (branchLabel) {
          branchObserver = new MutationObserver(() => {
            if (mounted) render()
          })
          branchObserver.observe(branchLabel, {childList: true, characterData: true, subtree: true})
        }
        keyAbort = new AbortController()
        document.addEventListener(
          'keydown',
          event => {
            if (event.key === 'Escape' && fullscreen && !event.defaultPrevented) setFullscreen(false)
          },
          {signal: keyAbort.signal},
        )
      }
      mounted = true
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
