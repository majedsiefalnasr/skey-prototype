

import {createRouteTransition} from '../core/view-transition.js'

/** Owns content host state and its DOM bindings. */
export function createContentHost({syncPrototypeControlsPage, queueSkeletonForCurrentView, applyDataI18n, renderCustomerList, renderGeoList, renderListA, renderNotifications, closeAdvancedSearch, motion} = {}) {
  let currentContentViewName = 'record'
  let hasShownView = false
  const routeTransition = createRouteTransition({motion})

  function currentSkeletonContainer() {
    const launchpad = document.querySelector('.lp-view:not([hidden])')
    if (launchpad) return launchpad
    const selectors = {
      record: '.page-content',
      email: '.email-view:not([hidden])',
      list: '.list-view:not([hidden])',
      'customers-list': '.customer-list-view:not([hidden])',
      'customer-record': '.customer-record-view:not([hidden])',
      'geo-list': '.geo-list-view:not([hidden])',
      'geo-record': '.geo-record-view:not([hidden])',
      profile: '.profile-view:not([hidden])',
      organization: '.organization-view:not([hidden])',
      foryou: '.foryou-view:not([hidden])',
      notes: '.notes-view:not([hidden])',
      activities: '.activities-view:not([hidden])',
      events: '.events-view:not([hidden])',
      requests: '.requests-view:not([hidden])',
      people: '.people-view:not([hidden])',
      'people-record': '.people-record-view:not([hidden])',
      signin: '.signin-view:not([hidden])',
      notifications: '.notifications-list-view:not([hidden])',
      reservations: '.reservations-view:not([hidden])',
      'pos-clearance': '.clearance-view:not([hidden])',
      'pos-invoice': '.pos-invoice-view:not([hidden])',
      'pos-return': '.pos-return-view:not([hidden])',
      'pos-return-payments': '.return-payments-view:not([hidden])',
      'pos-cash-receipts': '.cash-receipts-view:not([hidden])',
      'pos-cash-payments': '.cash-payments-view:not([hidden])',
      'pos-settings': '.pos-settings-view:not([hidden])',
      pos: '.pos-view:not([hidden])',
      kitchen: '.kitchen-view:not([hidden])',
      'delivery-orders': '.delivery-orders-view:not([hidden])',
      'waiter-display': '.waiter-display-view:not([hidden])',
      'customer-display': '.customer-display-view:not([hidden])',
      placeholder: '.placeholder-view:not([hidden])',
    }
    const selector = selectors[currentContentViewName]
    return selector ? document.querySelector(selector) : null
  }

  const deferredContentViews = new Map()

  const initializedContentViews = new Set()

  let contentViewDeferralReady = false

  let ensureContentViewRendered = () => {}

  function attachAndShowView(name) {
    /* adv-search-scrim is a sibling outside .content, so switching which
     .page-content child is visible doesn't touch it — close it here so it never
     strands open across an unrelated navigation (e.g. breadcrumb back to the
     list) */
    const advScrim = document.getElementById('adv-search-scrim')
    if (advScrim && advScrim.classList.contains('open')) closeAdvancedSearch()

    const content = document.querySelector('.page-content')
    const viewSelectors = {
      email: '.email-view',
      list: '.list-view',
      'customers-list': '.customer-list-view',
      'customer-record': '.customer-record-view',
      'geo-list': '.geo-list-view',
      'geo-record': '.geo-record-view',
      profile: '.profile-view',
      organization: '.organization-view',
      foryou: '.foryou-view',
      notes: '.notes-view',
      activities: '.activities-view',
      events: '.events-view',
      requests: '.requests-view',
      people: '.people-view',
      'people-record': '.people-record-view',
      signin: '.signin-view',
      notifications: '.notifications-list-view',
      reservations: '.reservations-view',
      'pos-clearance': '.clearance-view',
      'pos-invoice': '.pos-invoice-view',
      'pos-return': '.pos-return-view',
      'pos-return-payments': '.return-payments-view',
      'pos-cash-receipts': '.cash-receipts-view',
      'pos-cash-payments': '.cash-payments-view',
      'pos-settings': '.pos-settings-view',
    }
    const namedViews = Object.fromEntries(
      Object.entries(viewSelectors).map(([key, selector]) => {
        const view = content.querySelector(selector) || deferredContentViews.get(key)
        if (view) deferredContentViews.set(key, view)
        return [key, view]
      })
    )
    const targetView = namedViews[name]
    if (contentViewDeferralReady && targetView && !targetView.isConnected) {
      content.appendChild(targetView)
      applyDataI18n(targetView)
    }
    ensureContentViewRendered(name)
    const wrappedViews = Object.values(namedViews)
    wrappedViews.forEach(view => {
      if (!view) return
      view.hidden = view !== targetView
      if (contentViewDeferralReady && view !== targetView) view.remove()
    })
    ;[...content.children].forEach(el => {
      if (wrappedViews.includes(el)) return
      el.hidden = name !== 'record'
    })
    document.querySelectorAll('.page-footer [data-page-footer]').forEach(footer => {
      footer.hidden = footer.dataset.pageFooter !== name
    })
    const pageActionBar = document.querySelector('.page-action-bar')
    const activeActionBars = [...document.querySelectorAll('.page-action-bar [data-page-action-bar]')]
    activeActionBars.forEach(actionBar => {
      actionBar.hidden = actionBar.dataset.pageActionBar !== name
    })
    if (pageActionBar) pageActionBar.hidden = !activeActionBars.some(actionBar => !actionBar.hidden)
    routeTransition.cancel()
  }

  function routeAnimationTarget(name) {
    if (name === 'record') {
      return document.querySelector('.page-content > .design.active') || document.querySelector('.page-content > .design:not([hidden])')
    }
    return currentSkeletonContainer()
  }

  function onNavigationChange(name) {
    const previousName = currentContentViewName
    currentContentViewName = name
    syncPrototypeControlsPage(name)
    queueSkeletonForCurrentView()
    const shouldAnimate = hasShownView && name !== previousName && name !== 'signin' && name !== 'launchpad'
    hasShownView = true
    if (shouldAnimate) {
      const target = routeAnimationTarget(name)
      if (target) routeTransition.play(target)
    } else {
      routeTransition.cancel()
    }
  }

  ensureContentViewRendered = name => {
    if (initializedContentViews.has(name)) return
    if (name === 'list') renderListA(document.getElementById('list-canvas'))
    else if (name === 'customers-list') renderCustomerList()
    else if (name === 'geo-list') renderGeoList()
    else if (name === 'notifications' && renderNotifications) renderNotifications()
    else return
    initializedContentViews.add(name)
    applyDataI18n()
  }

  return {getCurrentContentViewName: () => currentContentViewName, currentSkeletonContainer, getContentViewDeferralReady: () => contentViewDeferralReady, setContentViewDeferralReady: value => { contentViewDeferralReady = value }, attachAndShowView, onNavigationChange}
}
