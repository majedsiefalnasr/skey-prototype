import {encodeHtml} from '../core/locale.js'
import {belowQuery} from '../core/breakpoints.js'
import {isKeyboard, motionTier, drawerTransitionSpec, VIEW_DURATIONS} from '../core/view-transition.js'
import {
  NAV_TREE,
  NAV_FAVORITES,
  NAV_RECENTS,
  NAV_ICONS,
  NAV_ACCOUNT_GROUP,
  ACCOUNT_VIEW_BY_LABEL,
} from '../prototype/fixtures/navigation.js'

/** Owns sidebar state and its DOM bindings. */
export function createSidebar({t, getShowContentView, getLaunchpadEnabled, buildNavLaunchpad, restoreLaunchpadActions, stopSearchTyping, hideLaunchpad, showLaunchpad, syncTopbarChrome, closeEmailView, visibleDirtyDataListContext, guardDataListLeave, openForYou, motion = null} = {}) {
  const visibleGroups = () => NAV_TREE

  const childrenOf = entry => (Array.isArray(entry) ? entry.slice(1) : [])

  const leavesOf = entry => {
    const kids = childrenOf(entry)
    if (!kids.length) return [Array.isArray(entry) ? entry[0] : entry]
    return kids.flatMap(leavesOf)
  }

  /** The owning group for a nav label. Some rows exist in more than one
   *  group (Activities sits in both CRM and Help Screens), so a plain
   *  first-match lookup lights up the wrong panel — pass `preferred` to
   *  pin the group the caller knows the row belongs to; it wins when that
   *  group actually lists the label. */
  const findNavGroup = (label, preferred) =>
    (preferred ? visibleGroups().find(group => group[0] === preferred && leavesOf(group).includes(label)) : null) ||
    visibleGroups().find(group => leavesOf(group).includes(label))

  let forYouGroups = [
    {
      name: 'Daily sales',
      items: [
        {label: 'Sales Invoice', appLabel: 'Sales Systems Management'},
        {label: 'Sales Order', appLabel: 'Sales Systems Management'},
        {label: 'Sales Return', appLabel: 'Sales Systems Management'},
        {label: 'Customers', appLabel: 'Customers'},
      ],
    },
    {
      name: 'Finance',
      items: [
        {label: 'Receipt Voucher', appLabel: 'Finance and Accounting'},
        {label: 'Payment Voucher', appLabel: 'Finance and Accounting'},
        {label: 'Journal Entry', appLabel: 'Finance and Accounting'},
        {label: 'Chart of Accounts', appLabel: 'Finance and Accounting'},
      ],
    },
    {
      name: 'Admin & reports',
      items: [
        {label: 'Key Performance Indicators', appLabel: 'Dashboard'},
        {label: 'Financial statistics', appLabel: 'Finance and Accounting'},
        {label: 'Vendors', appLabel: 'Vendors'},
      ],
    },
  ]

  let navCurrentLabel = 'Sales Invoice'

  let currentAppLabel = findNavGroup(navCurrentLabel)?.[0] || navCurrentLabel

  const applyNavState = (label, groupLabel) => {
    navCurrentLabel = label
    /* Resolve the owning group: an explicit hint first (deep links pass the
       route's known group), then the group the rail is already showing if
       it lists this label — so clicking Help Screens' Activities keeps the
       Help Screens panel up instead of jumping to CRM's — and only then the
       first group that has the label at all. */
    const explicit = groupLabel ? findNavGroup(label, groupLabel) : null
    const current = visibleGroups().find(group => group[0] === currentAppLabel && leavesOf(group).includes(label))
    currentAppLabel = (explicit || current || findNavGroup(label))?.[0] || label
  }

  const applyNavHighlight = (root, label) => {
    root.querySelectorAll('.current').forEach(el => el.classList.remove('current'))
    root.querySelectorAll('.on-path').forEach(el => el.classList.remove('on-path'))
    root.querySelectorAll('.nc1-item').forEach(el => {
      if (el.dataset.label !== label) return
      el.classList.add('current')
      let n = el.closest('.nc1-node')
      while (n) {
        n.classList.add('open', 'on-path')
        n = n.parentElement.closest('.nc1-node')
      }
    })
  }

  /** Highlight + label state only — no navigation. Used when history
   * restores drive navigation themselves (popstate), so the guard result
   * stays with navigate() while the rail highlight follows the route. */
  const applyNavCurrent = (root, label, {forYou = false, groupLabel} = {}) => {
    applyNavState(label, groupLabel)
    if (forYou) navCurrentLabel = 'For You'
    applyNavHighlight(root, forYou ? 'For You' : label)
  }

  /** The app that owns a row with no screen: the group the rail resolved
   *  (applyNavState has just run), else the For You group's own app. */
  const placeholderApp = label => {
    if (visibleGroups().some(group => group[0] === currentAppLabel)) return currentAppLabel
    const owner = forYouGroups.flatMap(group => group.items).find(item => item.label === label)
    currentAppLabel = owner?.appLabel ?? visibleGroups()[0][0]
    return currentAppLabel
  }

  const setNavCurrent = (root, label, {skipListLayoutGuard = false} = {}) => {
    const targetListContext =
      label === 'Sales Invoice' ? 'invoice' : label === 'Customers' ? 'customer' : ''
    if (
      !skipListLayoutGuard &&
      visibleDirtyDataListContext() !== targetListContext &&
      guardDataListLeave(() => setNavCurrent(root, label, {skipListLayoutGuard: true}))
    )
      return
    /* "For You" is the current app's landing row: resolve the owning app
       before nav state moves, and don't let the row itself become the
       current app (it is a screen of the app, not an app). Quick groups
       (Starred/Recent) own no app, so their row falls back to the
       default entry's app. */
    const forYouApp =
      label === 'For You'
        ? (visibleGroups().find(group => group[0] === currentAppLabel)?.[0] ?? 'Dashboard')
        : null
    if (forYouApp) navCurrentLabel = label
    else applyNavState(label)
    const viewByNavLabel = {
      'Sales Invoice': 'list',
      Customers: 'customers-list',
      'Geographical Structure': 'geo-list',
      'Internal Mail': 'email',
      Notifications: 'notifications',
      Events: 'events',
      'Employee Requests': 'requests',
      Activities: 'activities',
      Notes: 'notes',
      'People Data': 'people',
      'Point of Sale': 'pos',
      'Chef display': 'kitchen',
      'Follow delivery orders': 'delivery-orders',
      'Waiter display': 'waiter-display',
      'Customer display': 'customer-display',
      'Reservations': 'reservations',
      'POS Sales Clearance': 'pos-clearance',
      'POS Invoice': 'pos-invoice',
      'POS Return': 'pos-return',
      'Cash payment for returns': 'pos-return-payments',
      'Cash Receipt Pos': 'pos-cash-receipts',
      'Cash Payment Pos': 'pos-cash-payments',
      'POS Settings': 'pos-settings',
      ...ACCOUNT_VIEW_BY_LABEL,
    }
    /* A row with no screen opens the "not in this prototype" placeholder
       naming that row and its app — never another screen's content. */
    const view = viewByNavLabel[label] || 'placeholder'
    const placeholderData = view === 'placeholder' ? {label, app: placeholderApp(label)} : undefined
    /* Internal Mail's own row IS the email destination, not a view to
       leave: closeEmailView() would bounce the content through 'record'
       first and land on a history entry that never rendered. Only an open
       email view needs closing — from any other page it would navigate to
       Help Screens' For You and leave that entry in history. */
    if (view !== 'email' && document.querySelector('.email-view:not([hidden])')) closeEmailView()
    if (forYouApp) getShowContentView()('foryou', {app: forYouApp})
    else getShowContentView()(view, placeholderData)
    const frame = root.closest('.frame')
    const lp = frame && frame.querySelector('.lp-view')
    if (lp && !lp.hidden) {
      /* Hide with the navigation target: the content view only swaps after
         the async navigation settles, so the URL must record where the
         click is going, not what it left. Route plans ({id, data}) carry
         app-scoped targets; plain strings keep the v1 view-name shape. */
      hideLaunchpad(frame, {
        targetRoute: forYouApp
          ? {id: 'foryou', data: {app: forYouApp}}
          : placeholderData
            ? {id: view, data: placeholderData}
            : view,
      })
    }
    applyNavHighlight(root, label)
  }

  /** Opens a nav row from outside the rail (the search palette): the same
   *  navigation a rail click performs, pinned to the app that owns the row
   *  when the caller knows it. Labels that are not nav rows are ignored. */
  const openScreen = (label, groupLabel) => {
    if (!findNavGroup(label, groupLabel)) return
    if (findNavGroup(label, groupLabel)?.[0] === groupLabel) currentAppLabel = groupLabel
    setNavCurrent(document.querySelector('.side'), label)
  }

  const clickedCollapseToggle = e =>
    e
      .composedPath()
      .some(
        el =>
          el instanceof Element &&
          (el.classList.contains('side-toggle') || el.classList.contains('side-handle'))
      )

  function ncBuildItem(entry, depth, root) {
    const isBranch = Array.isArray(entry)
    const label = isBranch ? entry[0] : entry
    const node = document.createElement('div')
    node.className = 'nc1-node'
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'nc1-item flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-start text-body leading-[1.3] text-ink hover:bg-[var(--hover-overlay)] focus-visible:relative focus-visible:z-[1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
    btn.dataset.label = label
    btn.innerHTML =
      '<span class="nc1-lbl"></span>' +
      (isBranch
        ? '<svg class="nc1-chev shrink-0 text-faint transition-transform duration-[150ms] [:where(html[data-motion=reduced])_&]:transition-none" width="12" height="12" aria-hidden="true"><use href="#i-caret"/></svg>'
        : '')
    btn.querySelector('.nc1-lbl').textContent = t(label)
    node.appendChild(btn)
    if (isBranch) {
      const sub = document.createElement('div')
      sub.className = 'nc1-sub ms-4 hidden border-s border-line ps-3'
      childrenOf(entry).forEach(child => sub.appendChild(ncBuildItem(child, depth + 1, root)))
      node.appendChild(sub)
      btn.setAttribute('aria-expanded', 'false')
      btn.addEventListener('click', () => {
        const open = node.classList.toggle('open')
        btn.setAttribute('aria-expanded', String(open))
      })
    } else {
      btn.addEventListener('click', () => {
        closeCompactSide()
        setNavCurrent(root, label)
      })
    }
    return node
  }

  function makeGroupPanel(root, {showFavs = true} = {}) {
    const panel = document.createElement('div')
    panel.className = 'nc3-panel ms-[var(--rail-w)] flex min-h-0 w-[264px] shrink-0 flex-col border-e border-line bg-surface'
    if (showFavs) {
      const favs = document.createElement('div')
      favs.className = 'nc3-favs shrink-0 border-b border-line pb-1 pt-0.5'
      const favLbl = document.createElement('div')
      favLbl.className = 'nc-group-lbl px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-[.04em] text-faint first:pt-1.5'
      favLbl.textContent = t('Favorites')
      favs.appendChild(favLbl)
      NAV_FAVORITES.forEach(f => {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'nc-fav mx-1.5 flex w-[calc(100%-12px)] items-center gap-1.5 rounded-sm px-2 py-1 text-start text-dense text-muted hover:bg-[var(--hover-overlay)]'
        b.dataset.label = f
        b.innerHTML =
          '<svg width="13" height="13" aria-hidden="true"><use href="#i-spark"/></svg><span></span>'
        b.querySelector('span').textContent = t(f)
        b.addEventListener('click', () => setNavCurrent(root, f))
        favs.appendChild(b)
      })
      panel.appendChild(favs)
    }
    const body = document.createElement('div')
    body.className = 'nc-scroll nc3-body min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-1.5 pt-0.5 transition-opacity duration-[100ms] ease-out'
    panel.appendChild(body)
    /* the For You rail icon renders forYouGroups instead of a NAV_TREE branch —
       one flat, unlabeled-depth list of screens per user-made group, each group
       getting its own title row instead of the single app title an ordinary
       panel shows */
    const fillForYou = () => {
      body.innerHTML = ''
      const title = document.createElement('div')
      title.className = 'nc3-title px-2 pb-1 pt-2 text-dense font-bold text-ink'
      title.textContent = t('For You')
      body.appendChild(title)
      forYouGroups.forEach(g => {
        const lbl = document.createElement('div')
        lbl.className = 'nc-group-lbl px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-[.04em] text-faint first:pt-1.5'
        lbl.textContent = g.name
        body.appendChild(lbl)
        g.items.forEach(item => body.appendChild(ncBuildItem(item.label, 0, root)))
      })
    }
    const fill = (group, withForYou) => {
      if (group === 'for-you') {
        fillForYou()
      } else {
        body.innerHTML = ''
        const title = document.createElement('div')
        title.className = 'nc3-title px-2 pb-1 pt-2 text-dense font-bold text-ink'
        title.dataset.label = group[0]
        title.textContent = t(group[0])
        body.appendChild(title)
        if (withForYou) body.appendChild(ncBuildItem('For You', 0, root))
        childrenOf(group).forEach(entry => body.appendChild(ncBuildItem(entry, 0, root)))
      }
      applyNavHighlight(root, navCurrentLabel)
    }
    /* a plain innerHTML swap reads as a hard cut when you're clicking rail icons in
       quick succession — a short crossfade makes the panel feel like it's updating
       in place instead of flickering */
    let swapTimer
    let pendingSwap = null
    const flushSwap = () => {
      if (!pendingSwap) return
      const {group, withForYou} = pendingSwap
      pendingSwap = null
      clearTimeout(swapTimer)
      fill(group, withForYou)
      body.classList.remove('swap-out')
    }
    motion?.subscribe?.(() => {
      if (motionTier() === 'reduced' && pendingSwap) flushSwap()
    })
    const show = (group, {withForYou = false} = {}) => {
      clearTimeout(swapTimer)
      pendingSwap = null
      if (motionTier() === 'reduced' || isKeyboard() || !body.children.length) {
        fill(group, withForYou)
        body.classList.remove('swap-out')
        return
      }
      pendingSwap = {group, withForYou}
      body.classList.add('swap-out')
      swapTimer = setTimeout(flushSwap, VIEW_DURATIONS.sidebarSwap)
    }
    return {el: panel, show}
  }

  function buildRailAndPanel(fbody, side) {
    const root = document.createElement('div')
    root.className = 'nc nc2 relative flex min-h-0 flex-1'
    const rail = document.createElement('div')
    rail.className = 'nc2-rail absolute inset-s-0 inset-y-0 z-[4] flex h-full w-[var(--rail-w)] shrink-0 flex-col overflow-hidden border-e border-line bg-surface px-1.5 transition-[width] duration-[150ms] [:where(html[data-motion=reduced])_&]:transition-none ease-out'
    /* Three blocks: the quick groups pin the top of the rail, the apps scroll
       between them, and the Account group pins the bottom. Nothing but apps
       lives in the scrolling middle, so neither end can drift out of reach —
       all 20 apps overflow a 900px-tall viewport on their own, and anything
       left to that scroll would end up below the fold where nobody could
       click it. */
    const railTop = document.createElement('div')
    railTop.className = 'nc2-rail-top flex shrink-0 flex-col gap-0.5 pt-2'
    const railScroll = document.createElement('div')
    railScroll.className = 'nc2-rail-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-x-hidden overflow-y-auto py-2'
    rail.append(railTop, railScroll)
    const {el: panel, show} = makeGroupPanel(root, {
      showFavs: false,
    }) /* Starred now lives in the rail itself */

    /* every rail icon — Starred, Recent, each app, and the Account group —
       feeds the same pinned panel the same way, so switching between them
       never changes behaviour. Any of them also leaves the launchpad, same as
       picking a page would, unless `keepOverlay` says the caller owns that
       decision (the route sync only moves the icon). Returns false only when
       the collapsed-rail toggle closed the panel. */
    const activate = (btn, group, opts) => {
      const collapsed = side.classList.contains('collapsed')
      if (collapsed && btn.classList.contains('active') && !panel.hidden) {
        panel.hidden = true
        btn.classList.remove('active')
        return false
      }
      const frame = fbody.closest('.frame')
      const lp = frame.querySelector('.lp-view')
      if (lp && !lp.hidden && !opts?.keepOverlay) {
        hideLaunchpad(frame, {targetRoute: opts?.targetRoute ?? null})
      }
      rail.querySelectorAll('.active').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      show(group, opts)
      panel.hidden = false
      return true
    }
    const railIcon = (label, icon, group, opts) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'nc2-icn relative inline-flex h-9 w-full min-w-[calc(var(--rail-w)-12px)] shrink-0 items-center gap-2 rounded-md ps-3 text-muted hover:bg-[var(--hover-overlay)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus)]'
      btn.setAttribute('aria-label', t(label))
      btn.innerHTML = `<svg class="shrink-0" width="18" height="18" aria-hidden="true"><use href="#${icon}"/></svg><span class="nc2-lbl overflow-hidden whitespace-nowrap text-body opacity-0">${encodeHtml(t(label))}</span>`
      /* a mouse click leaves focus sitting on the button, which keeps
         ":focus-within" (and so the hover-expanded rail) engaged until an
         unrelated outside click knocks it loose — blur right away so the rail
         collapses as soon as the pointer actually leaves it. event.detail is 0
         for a keyboard-triggered click, so keyboard users keep their focus ring
         (and the rail stays open for them to keep navigating). */
      btn.addEventListener('click', e => {
        const opened = activate(btn, group, {
          ...opts,
          ...(opts?.withForYou ? {targetRoute: {id: 'foryou', data: {app: label}}} : {}),
        })
        if (opened && opts?.withForYou) openForYou(label)
        if (e.detail > 0) btn.blur()
      })
      return btn
    }

    /* the For You icon only earns its place once the user has actually built a
       group — an empty pin at the top of every rail, forever, isn't worth it */
    if (forYouGroups.length) {
      const forYouSep = document.createElement('div')
      forYouSep.className = 'nc2-rail-sep ms-2 my-1 h-px w-6 bg-line'
      railTop.append(railIcon('For You', 'i-user', 'for-you'), forYouSep)
    }

    const railSep = document.createElement('div')
    railSep.className = 'nc2-rail-sep ms-2 my-1 h-px w-6 bg-line'
    const starredGroup = ['Starred', ...NAV_FAVORITES]
    const recentGroup = ['Recent', ...NAV_RECENTS]
    const starredBtn = railIcon('Starred', 'i-spark', starredGroup)
    const recentBtn = railIcon('Recent', 'i-clock', recentGroup)
    railTop.append(starredBtn, recentBtn, railSep)

    const groups = visibleGroups()
    /* Starred/Recent aren't NAV_TREE groups, so they're seeded here instead of
       in the groups.forEach loop below -- activateByLabel (used by the
       launchpad's quick-row "More" button) needs both maps to resolve them. */
    const iconByLabel = new Map([['Starred', starredBtn], ['Recent', recentBtn]])
    const quickGroupByLabel = new Map([['Starred', starredGroup], ['Recent', recentGroup]])
    groups.forEach(group => {
      const label = group[0]
      const btn = railIcon(label, NAV_ICONS[label] || 'i-doc', group, {withForYou: true})
      iconByLabel.set(label, btn)
      railScroll.appendChild(btn)
    })
    /* The Account group pins the bottom of the rail, below every app: it holds
        the shell's own screens (Profile / Organization Center), which
        are not apps, so they share one icon instead of taking one each and
       never enter NAV_TREE — which is also why the launchpad and the app
       switcher can't offer them. Like Starred/Recent it only opens the panel;
       its rows are what navigate. Deliberately left out of iconByLabel: it is
       not an app and must never be resolved as one by activateByLabel.
       It lives outside the scrolling list, so it is reachable without
       scrolling, and the footer's bottom padding keeps it clear of the fixed
       "Prototype controls" pill that sits over the rail's last 48px. */
    const accountSep = document.createElement('div')
    accountSep.className = 'nc2-rail-sep ms-2 my-1 h-px w-6 bg-line'
    const accountBtn = railIcon(NAV_ACCOUNT_GROUP[0], 'i-account', NAV_ACCOUNT_GROUP)
    const railFoot = document.createElement('div')
    railFoot.className = 'nc2-rail-foot flex shrink-0 flex-col gap-0.5 pb-12'
    railFoot.append(accountSep, accountBtn)
    rail.appendChild(railFoot)
    document.addEventListener('click', e => {
      if (
        side.classList.contains('collapsed') &&
        !panel.hidden &&
        !clickedCollapseToggle(e)
      ) {
        const p = e.composedPath()
        if (!p.includes(root)) {
          panel.hidden = true
          rail.querySelectorAll('.active').forEach(b => b.classList.remove('active'))
        }
      }
    })
    /* roving focus: with 18+ icons and no text labels, Tabbing through every one
       to reach the bottom of the rail is slow — arrow keys move focus directly */
    rail.addEventListener('keydown', e => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      const icons = [...rail.querySelectorAll('.nc2-icn')]
      const i = icons.indexOf(document.activeElement)
      if (i === -1) return
      e.preventDefault()
      const next =
        e.key === 'ArrowDown'
          ? icons[(i + 1) % icons.length]
          : e.key === 'ArrowUp'
            ? icons[(i - 1 + icons.length) % icons.length]
            : e.key === 'Home'
              ? icons[0]
              : icons[icons.length - 1]
      next.focus()
    })
    root.append(rail, panel)
    /* Selects a rail group from outside the rail itself. `keepLayout` leaves
       the sidebar's own collapsed/expanded state alone — the route sync only
       follows the view, it is not answering a click — and `keepOverlay` leaves
       the launchpad up, because moving an icon is not a navigation action and
       the overlay's own callers decide whether it goes down with one. */
    const selectGroup = (
      btn,
      group,
      {targetRoute = null, withForYou = true, keepLayout = false, keepOverlay = false} = {}
    ) => {
      if (!btn || !group) return
      if (!keepLayout) {
        closeCompactSide()
        side.classList.toggle('collapsed', compactShell.matches)
        updateSideWidth(side)
      }
      activate(btn, group, {withForYou, targetRoute, keepOverlay})
      if (compactShell.matches && sideCollapsed) panel.hidden = true
    }
    /* selects an app's rail icon + opens its panel from outside the rail itself —
        used by the topbar app-switcher, the launchpad tiles, and boot */
    root.activateByLabel = (label, {targetRoute = null, keepLayout = false} = {}) => {
      currentAppLabel = label
      selectGroup(
        iconByLabel.get(label),
        groups.find(g => g[0] === label) || quickGroupByLabel.get(label),
        {targetRoute, keepLayout}
      )
    }
    /* Whether the given app's icon is the one on screen. Route sync uses it
       to decide if the rail needs re-pointing at a route's owning group —
       activate/selectGroup always re-fill, so they must not run on every
       navigation that already lands on the right group. */
    root.showingApp = label => Boolean(iconByLabel.get(label)?.classList.contains('active'))
    /* Puts the Account group on screen for the shell's own screens — Profile
        and Organization Center have a page and a URL but no app to
        activate. main.js calls this whenever one of them becomes current, no
       matter which entry got there (boot deep link, avatar menu, Back/Forward,
       the role gate). It only opens the panel when the Account group isn't
       already the one on screen, so moving between the group's own screens
       never re-fills — and re-fades — rows that are already up. */
    root.selectAccount = label => {
      if (!accountBtn.classList.contains('active')) {
        selectGroup(accountBtn, NAV_ACCOUNT_GROUP, {withForYou: false, keepLayout: true, keepOverlay: true})
      }
      applyNavCurrent(side, label)
    }
    /* The reverse: the route left the shell screens for a screen that does
       belong to an app, so the Account group must not stay on screen claiming
       a page it doesn't own. No-op unless it is the group on screen, so the
       route sync can run this on every navigation without re-filling panels
       that are already right. Returns whether it released anything, so the
       caller knows it also just moved the rail onto a different group — and
       can put that route's row in it (the highlight would otherwise stay on
       whatever the shell screen left behind). */
    root.releaseAccountGroup = appLabel => {
      if (!accountBtn.classList.contains('active')) return false
      currentAppLabel = appLabel
      selectGroup(iconByLabel.get(appLabel), groups.find(g => g[0] === appLabel), {keepLayout: true})
      return true
    }
    return root
  }

  const compactShell = matchMedia(belowQuery('md'))

  let sideCollapsed = compactShell.matches

  function updateSideWidth(side) {
    side.classList.toggle('wide', !sideCollapsed)
  }

  function renderSide(side, {bootToLaunchpad = true, skipAutoNav = false} = {}) {
    const fbody = side.parentElement
    const frame = fbody.closest('.frame')
    const wasShowingLaunchpad = !!frame.querySelector('.lp-view:not([hidden])')
    const nav = side.querySelector('.nc')
    if (nav) nav.remove()
    const lp = frame.querySelector('.lp-view')
    if (lp) {
      stopSearchTyping(lp)
      restoreLaunchpadActions(frame)
      lp.remove()
    }
    side.classList.remove('collapsed')
    const built = buildNavLaunchpad(fbody)
    side.prepend(built)
    if (getLaunchpadEnabled() && (bootToLaunchpad || wasShowingLaunchpad)) {
      showLaunchpad(fbody, {mode: 'home'})
    } else if (!skipAutoNav) {
      queueMicrotask(() => setNavCurrent(side, navCurrentLabel))
    }
    if (sideCollapsed) side.classList.add('collapsed')
    updateSideWidth(side)
  }

  const drawerAnims = new Map()
  const cancelDrawerAnim = (side, {finish = false} = {}) => {
    const entry = drawerAnims.get(side)
    if (!entry) return
    drawerAnims.delete(side)
    entry.panel?.cancel()
    entry.scrim?.cancel()
    if (finish) entry.onFinish?.()
  }
  const startDrawerAnim = (side, scrim, spec, onFinish) => {
    const panelAnim = side.animate(spec.panel, {duration: spec.duration, easing: spec.easing})
    const scrimAnim = scrim.animate(spec.scrim, {duration: spec.duration, easing: spec.easing})
    const entry = {panel: panelAnim, scrim: scrimAnim, onFinish}
    drawerAnims.set(side, entry)
    panelAnim.onfinish = () => {
      if (drawerAnims.get(side) !== entry) return
      drawerAnims.delete(side)
      onFinish?.()
    }
  }
  motion?.subscribe?.(() => {
    if (motionTier() !== 'reduced') return
    for (const side of [...drawerAnims.keys()]) cancelDrawerAnim(side, {finish: true})
  })

  function applySideCollapsedState({immediate = false} = {}) {
    const rtl = getComputedStyle(document.documentElement).direction === 'rtl'
    const snap = immediate || isKeyboard()
    document.querySelectorAll('.side').forEach(side => {
      const wasCollapsed = side.classList.contains('collapsed')
      const scrim = side.nextElementSibling?.classList.contains('side-scrim') ? side.nextElementSibling : null
      const panel = side.querySelector('.nc3-panel')
      const handle = side.querySelector('.side-handle')
      const content = side.parentElement?.querySelector(':scope > .content')

      cancelDrawerAnim(side)
      side.classList.remove('closing')

      if (handle)
        handle.setAttribute(
          'aria-label',
          sideCollapsed ? t('Expand sidebar') : t('Collapse sidebar')
        )
      if (content) content.inert = compactShell.matches && !sideCollapsed

      const spec = compactShell.matches && !snap && (wasCollapsed !== sideCollapsed)
        ? drawerTransitionSpec(motionTier(), !sideCollapsed, {rtl})
        : null

      if (spec && sideCollapsed && scrim && side.animate) {
        side.classList.remove('collapsed')
        side.classList.add('closing')
        updateSideWidth(side)
        startDrawerAnim(side, scrim, spec, () => {
          side.classList.remove('closing')
          side.classList.add('collapsed')
          if (panel) panel.hidden = true
        })
        return
      }

      side.classList.toggle('collapsed', sideCollapsed)
      updateSideWidth(side)
      /* the panel is pinned open whenever the sidebar is expanded, and is
         an on-demand flyout once collapsed — collapsing should close it right
         away instead of leaving it floating until a separate outside click */
      if (panel) panel.hidden = sideCollapsed

      if (spec && !sideCollapsed && scrim && side.animate) {
        startDrawerAnim(side, scrim, spec)
      }
    })
    syncTopbarChrome()
  }

  function toggleSideCollapse({immediate = false} = {}) {
    sideCollapsed = !sideCollapsed
    applySideCollapsedState({immediate})
  }

  /* Below `md` the open side navigation covers the page, so it closes once
     it has done its job. Focus it was holding goes back to its button. */
  function closeCompactSide({focusToggle = false, immediate = false} = {}) {
    if (!compactShell.matches || sideCollapsed) return
    const heldFocus = Boolean(document.activeElement?.closest('.side'))
    toggleSideCollapse({immediate})
    if (focusToggle || heldFocus) document.querySelector('.gtop .side-toggle')?.focus()
  }

  document.addEventListener('click', event => {
    if (clickedCollapseToggle(event)) return
    const outside = event
      .composedPath()
      .some(el => el instanceof Element && el.matches('.side-scrim, .gtop'))
    if (outside) closeCompactSide()
  })

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    if (!compactShell.matches || sideCollapsed) return
    if (event.target !== document.body && !event.target.closest?.('.side, .side-toggle')) return
    event.preventDefault()
    closeCompactSide({focusToggle: true, immediate: true})
  })

  compactShell.addEventListener('change', event => {
    sideCollapsed = event.matches
    applySideCollapsedState({immediate: true})
  })

  window.addEventListener('popstate', () => closeCompactSide())

  return {visibleGroups, childrenOf, leavesOf, findNavGroup, getForYouGroups: () => forYouGroups, setForYouGroups: value => { forYouGroups = value }, getCurrentAppLabel: () => currentAppLabel, getNavCurrentLabel: () => navCurrentLabel, setNavCurrent, openScreen, applyNavCurrent, buildRailAndPanel, getSideCollapsed: () => sideCollapsed, renderSide, applySideCollapsedState, toggleSideCollapse}
}
