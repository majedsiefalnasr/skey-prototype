import {uiLocale} from '../../core/locale.js'
import {encodeHtml} from '../../core/locale.js'
import {DATA_LIST_CONFIG, DATA_LIST_STATISTICS_CONCEPT_OPTIONS} from './columns.js'
import {applyFrozenDataListColumns as applySharedFrozenDataListColumns} from './menus.js'
import {DATA_MENU_POPOVER_CLASS, DATA_MENU_SUMMARY_CLASS} from './list.js'

const DATA_MANAGE_SUBMENU_SUMMARY_CLASS =
  'flex w-full min-h-[32px] items-center gap-2 rounded-md px-2 py-1.5 text-dense font-normal whitespace-normal text-ink cursor-pointer list-none [&::-webkit-details-marker]:hidden [&_svg:last-child]:ms-auto [&_svg:last-child]:text-muted rtl:[&_svg:last-child]:scale-x-[-1]'

/** Owns list menus state and its DOM bindings. */
export function createListMenus({t, toast, computeDataListLayoutDirty, applyDataListRowAction, applyDataListToolbarCommand, saveDataListLayout, resetDataListLayout, getDataListState, renderDataList, dataListIcon, openDataExport} = {}) {
  let submenuCloseTimer = 0

  function cancelSubmenuClose() {
    clearTimeout(submenuCloseTimer)
    submenuCloseTimer = 0
  }

  function scheduleSubmenuClose(submenu) {
    cancelSubmenuClose()
    if (submenu.dataset.pinned) return
    submenuCloseTimer = setTimeout(() => {
      submenu.removeAttribute('open')
      submenuCloseTimer = 0
    }, 140)
  }

  function positionDataMenu(details) {
    if (!details?.open) return
    const summary = details.querySelector(':scope > summary')
    const popover =
      details.querySelector(':scope > .data-menu-popover') ||
      [...document.body.children].find(child => child.__homeParent === details)
    if (!summary || !popover) return
    const margin = 8
    const gap = 4
    const anchor = summary.getBoundingClientRect()
    popover.style.left = `${margin}px`
    popover.style.top = `${margin}px`
    popover.style.maxHeight = `${Math.max(120, window.innerHeight - margin * 2)}px`
    const rect = popover.getBoundingClientRect()
    if (details.classList.contains('data-manage-submenu')) {
      const rtl = document.documentElement.dir === 'rtl'
      const fitsEnd = rtl
        ? anchor.left - gap - rect.width >= margin
        : anchor.right + gap + rect.width <= window.innerWidth - margin
      let left = rtl
        ? fitsEnd
          ? anchor.left - gap - rect.width
          : anchor.right + gap
        : fitsEnd
          ? anchor.right + gap
          : anchor.left - gap - rect.width
      left = Math.max(margin, Math.min(left, window.innerWidth - rect.width - margin))
      let top = anchor.top
      if (top + rect.height > window.innerHeight - margin)
        top = Math.max(margin, window.innerHeight - margin - rect.height)
      popover.style.left = `${left}px`
      popover.style.top = `${top}px`
      return
    }
    const alignEnd =
      details.classList.contains('end') || details.classList.contains('data-page-manage')
    let left = alignEnd ? anchor.right - rect.width : anchor.left
    left = Math.max(margin, Math.min(left, window.innerWidth - rect.width - margin))
    let top = anchor.bottom + gap
    if (top + rect.height > window.innerHeight - margin)
      top = Math.max(margin, anchor.top - rect.height - gap)
    popover.style.left = `${left}px`
    popover.style.top = `${top}px`
  }

  const applyFrozenDataListColumns = applySharedFrozenDataListColumns

  function dataManageAction(action, icon, title, support, {disabled = false} = {}) {
    return `<button type="button" role="menuitem" data-list-manage-action="${action}"${disabled ? ' disabled' : ''}>${dataListIcon(icon)}<span class="data-manage-copy grid min-w-0 gap-0"><strong class="text-dense font-semibold">${encodeHtml(t(title))}</strong><small class="text-xs font-normal text-muted">${encodeHtml(t(support))}</small></span></button>`
  }

  const DATA_BORDER_MODES = ['default', 'both', 'none', 'horizontal', 'vertical']

  function borderModeLabel(mode) {
    return t(`Border ${mode}`, mode[0].toUpperCase() + mode.slice(1))
  }

  function renderDataManageBorderControls(context, listState) {
    return DATA_BORDER_MODES.map(
      mode =>
        `<label class="data-manage-radio"><input type="radio" name="${encodeHtml(context)}-border" data-list-manage-border="${mode}"${listState.borderMode === mode ? ' checked' : ''}><span>${encodeHtml(borderModeLabel(mode))}</span></label>`
    ).join('')
  }

  function resolvedDataListStatisticsConcept(statisticsConcept) {
    return (
      statisticsConcept || document.getElementById('statistics-concept')?.value || 'balanced'
    )
  }

  function activeDataListStatisticsConcept(listState) {
    return resolvedDataListStatisticsConcept(listState.statisticsConcept)
  }

  function renderDataManageStatisticsControls(context, listState) {
    const active = activeDataListStatisticsConcept(listState)
    return DATA_LIST_STATISTICS_CONCEPT_OPTIONS.map(
      option =>
        `<label class="data-manage-radio"><input type="radio" name="${encodeHtml(context)}-statistics-concept" data-list-manage-statistics-concept="${option.key}"${active === option.key ? ' checked' : ''}><span>${encodeHtml(t(option.label))}</span></label>`
    ).join('')
  }

  function renderDataManageFrozenControls(config, listState) {
    const columns = listState.columnOrder
      .map(key => config.columns.find(column => column.key === key))
      .filter(Boolean)
    if (!columns.length) return `<p class="data-manage-empty">${t('No columns to freeze.')}</p>`
    return columns
      .map(
        column =>
          `<label><input type="checkbox" data-list-manage-frozen="${encodeHtml(column.key)}"${listState.frozenColumns.has(column.key) ? ' checked' : ''}><span>${encodeHtml(t(column.label))}</span></label>`
      )
      .join('')
  }

  function renderDataPageManageMenu(details) {
    const context = details.dataset.listContext
    const config = DATA_LIST_CONFIG[context]
    const listState = getDataListState()[context]
    const popover = details.querySelector('.data-menu-popover')
    if (!config || !listState || !popover) return
    details.className = 'data-page-manage relative'
    const summary = details.querySelector(':scope > summary')
    if (summary)
      summary.className = `${DATA_MENU_SUMMARY_CLASS} border-line! bg-surface!`
    popover.className = `${DATA_MENU_POPOVER_CLASS} inset-x-auto`
    popover.setAttribute('aria-label', t(`Manage ${config.label}`))
    const singular = config.singular[0].toUpperCase() + config.singular.slice(1)
    const borderLabel = DATA_BORDER_MODES.includes(listState.borderMode)
      ? borderModeLabel(listState.borderMode)
      : borderModeLabel('default')
    const statisticsConceptLabel =
      DATA_LIST_STATISTICS_CONCEPT_OPTIONS.find(
        option => option.key === activeDataListStatisticsConcept(listState)
      )?.label || 'Balanced cards'
    const submenuClass = 'data-menu data-manage-submenu relative'
    const submenuSummaryClass = DATA_MANAGE_SUBMENU_SUMMARY_CLASS
    const tablePrefs =
      listState.view === 'list'
        ? `<div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${t('Table preferences')}</div>
      ${dataManageAction('save-layout', 'i-save', 'Save table layout', 'Keep columns, grouping, view and statistics', {disabled: !listState.layoutDirty})}
      ${dataManageAction('reset-layout', 'i-undo', 'Reset table layout', 'Restore the system default')}
      <details class="${submenuClass}"><summary class="${submenuSummaryClass}">${dataListIcon('i-sliders')}<span class="data-manage-copy grid min-w-0 gap-0"><strong class="text-dense font-semibold">${t('Borders')}</strong><small class="text-xs font-normal text-muted">${borderLabel}</small></span>${dataListIcon('i-next', 10)}</summary><div class="${DATA_MENU_POPOVER_CLASS} min-w-[180px] gap-0.5" role="radiogroup" aria-label="${encodeHtml(t('Table borders'))}">${renderDataManageBorderControls(context, listState)}</div></details>
      <details class="${submenuClass}"><summary class="${submenuSummaryClass}">${dataListIcon('i-lock')}<span class="data-manage-copy grid min-w-0 gap-0"><strong class="text-dense font-semibold">${t('Freeze columns')}</strong><small class="text-xs font-normal text-muted">${listState.frozenColumns.size ? t('{count} frozen').replace('{count}', String(listState.frozenColumns.size)) : t('No frozen columns', 'None')}</small></span>${dataListIcon('i-next', 10)}</summary><div class="${DATA_MENU_POPOVER_CLASS} min-w-[180px] gap-0.5" role="group" aria-label="${encodeHtml(t('Frozen columns'))}">${renderDataManageFrozenControls(config, listState)}</div></details>`
        : `<div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${t('Table preferences')}</div>
      ${dataManageAction('save-layout', 'i-save', 'Save table layout', 'Keep columns, grouping, view and statistics', {disabled: !listState.layoutDirty})}
      ${dataManageAction('reset-layout', 'i-undo', 'Reset table layout', 'Restore the system default')}`
    const analysis = `<div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${t('Analysis')}</div>
      ${dataManageAction('statistics-status', 'i-grid', listState.statisticsVisible ? 'Hide statistics' : 'Show statistics', 'Toggle the statistics summary for this view')}
      <details class="${submenuClass}"><summary class="${submenuSummaryClass}">${dataListIcon('i-chart')}<span class="data-manage-copy grid min-w-0 gap-0"><strong class="text-dense font-semibold">${t('Statistics style')}</strong><small class="text-xs font-normal text-muted">${encodeHtml(t(statisticsConceptLabel))}</small></span>${dataListIcon('i-next', 10)}</summary><div class="${DATA_MENU_POPOVER_CLASS} min-w-[180px] gap-0.5" role="radiogroup" aria-label="${encodeHtml(t('Statistics style'))}">${renderDataManageStatisticsControls(context, listState)}</div></details>
      <div class="data-menu-separator h-px my-1 mx-0.5 bg-line"></div>`
    const extra = details.querySelector(':scope > template[data-manage-extra]')?.innerHTML
    popover.innerHTML = `
      ${extra ? `${extra}<div class="data-menu-separator h-px my-1 mx-0.5 bg-line"></div>` : ''}
      <div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${t('Data exchange')}</div>
      ${dataManageAction('export', 'i-external', 'Export', 'Excel, PDF, CSV or Word')}
      <div class="data-menu-separator h-px my-1 mx-0.5 bg-line"></div>
      ${config.noStatistics ? '' : analysis}
      <div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${t('Reporting')}</div>
      ${dataManageAction('report', 'i-doc', `${singular} report`, 'Create a configurable report')}
      <div class="data-menu-separator h-px my-1 mx-0.5 bg-line"></div>
      ${tablePrefs}`
  }

  function renderDataPageManageMenus() {
    document
      .querySelectorAll('.data-page-manage[data-list-context]')
      .forEach(renderDataPageManageMenu)
  }

  function parkRowMenuPopover(details) {
    if (!details.classList.contains('data-row-menu')) return
    // Reopening during an exit finishes that exit, so a stale fade cannot linger.
    details.__rowMenuExit?.()
    const popover = details.querySelector(':scope > .data-menu-popover')
    if (!popover || popover.dataset.parked) return
    popover.dataset.parked = 'true'
    popover.__homeParent = details
    popover.__homeNext = popover.nextSibling
    document.body.appendChild(popover)
  }

  function closeRowMenuPopover(details) {
    if (!details.classList.contains('data-row-menu')) {
      unparkRowMenuPopover(details)
      return
    }
    const popover = [...document.body.children].find(child => child.__homeParent === details)
    if (!popover?.dataset.parked) return
    details.__rowMenuExit?.()
    if (document.documentElement.hasAttribute('data-keyboard')) {
      unparkRowMenuPopover(details)
      return
    }
    popover.inert = true
    popover.dataset.closing = ''
    const reducedMotion = document.documentElement.dataset.motion === 'reduced'
    const animation = popover.animate(
      reducedMotion ? [{opacity: 1}, {opacity: 0}] : [{opacity: 1, transform: 'translateY(0)'}, {opacity: 0, transform: 'translateY(-8px)'}],
      {duration: 100, easing: 'ease-in'}
    )
    let active = true
    const end = () => {
      if (!active || details.__rowMenuExit !== end) return
      active = false
      delete details.__rowMenuExit
      animation.cancel()
      popover.inert = false
      delete popover.dataset.closing
      unparkRowMenuPopover(details)
    }
    details.__rowMenuExit = end
    animation.finished.then(end, end)
  }

  function unparkRowMenuPopover(details) {
    const popover = details.querySelector?.(':scope > .data-menu-popover')
    const parked =
      popover || [...document.body.children].find(child => child.__homeParent === details)
    if (!parked?.dataset.parked) return
    delete parked.dataset.parked
    parked.__homeParent.insertBefore(parked, parked.__homeNext)
    parked.__homeParent = null
    parked.__homeNext = null
  }

  /* A row menu's own popover moves to document.body while open (see
     parkRowMenuPopover), so a submenu nested inside it (e.g. a row's
     "Change status" list) is no longer a DOM descendant of `openMenu` —
     .contains() alone would call that submenu "unrelated" and close the row
     menu out from under it the moment the submenu's own <details> toggles
     open. Checking the parked popover's __homeParent chain too keeps that
     nesting recognized. */
  function menuContainsDetails(openMenu, details) {
    if (openMenu.contains(details)) return true
    const parked = [...document.body.children].find(child => child.__homeParent === openMenu)
    return parked ? parked.contains(details) : false
  }

  /* The inverse walk: given an element inside a submenu, find its nearest
     open menu ancestor — jumping through a parked popover's __homeParent
     the same way menuContainsDetails does, since plain .closest() stops at
     document.body once parking has moved the popover out from under the
     row menu's <details>. Shell menus (.mlist.open, e.g. the avatar user
     menu hosting the Language submenu) count as open menus too so hover
     open/close works inside them. */
  function closestOpenMenu(node) {
    for (let el = node; el; el = el.parentElement) {
      if (el.matches?.('.data-menu[open], .data-page-manage[open], .mlist.open')) return el
      if (el.dataset?.parked && el.__homeParent?.open) return el.__homeParent
    }
    return null
  }

  document.addEventListener(
    'toggle',
    event => {
      const details = event.target.closest?.('.data-menu, .data-page-manage')
      if (!details) return
      if (!details.open) {
        closeRowMenuPopover(details)
        /* Any close path (outside click, Escape, hover-exclusivity) drops
           the pin so a stale pin never keeps a closed popover "pinned". */
        delete details.dataset.pinned
        return
      }
      document
        .querySelectorAll('.data-menu[open], .data-page-manage[open]')
        .forEach(openMenu => {
          if (openMenu !== details && !menuContainsDetails(openMenu, details))
            openMenu.removeAttribute('open')
        })
      parkRowMenuPopover(details)
      requestAnimationFrame(() => positionDataMenu(details))
    },
    true
  )

  document.addEventListener(
    'pointerover',
    event => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      const submenu = event.target.closest?.('.data-manage-submenu')
      if (!submenu || !closestOpenMenu(submenu)) return
      cancelSubmenuClose()
      if (submenu.open) return
      submenu.open = true
      requestAnimationFrame(() => positionDataMenu(submenu))
    },
    true
  )

  document.addEventListener(
    'pointerout',
    event => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      const submenu = event.target.closest?.('.data-manage-submenu[open]')
      if (!submenu || submenu.contains(event.relatedTarget)) return
      scheduleSubmenuClose(submenu)
    },
    true
  )

  /* Pin-on-click for inner submenus. Hover already opens them, but the
     user's click then lands on the <summary> and the native toggle would
     close it again — so a plain click always ended with the popover shut
     and never seen (language-switcher.spec even documented a
     click-until-open workaround). First mouse click on an open,
     unpinned submenu cancels that native close and pins it open (and
     cancels any hover-close already scheduled); the second click drops
     the pin and lets the native toggle close it. Keyboard activation
     (event.detail === 0) and clicks on a closed summary keep the native
     toggle untouched. */
  document.addEventListener('click', event => {
    const summary = event.target.closest?.('.data-manage-submenu > summary')
    if (!summary || event.detail === 0) return
    const details = summary.parentElement
    if (!details?.open) return
    if (details.dataset.pinned) {
      delete details.dataset.pinned
      return
    }
    event.preventDefault()
    cancelSubmenuClose()
    details.dataset.pinned = 'true'
  })

  const repositionOpenDataMenus = () =>
    document
      .querySelectorAll('.data-menu[open], .data-page-manage[open]')
      .forEach(positionDataMenu)

  window.addEventListener('resize', repositionOpenDataMenus)

  document.addEventListener('scroll', repositionOpenDataMenus, true)

  /* Escape closes the innermost open data-menu popover and returns focus
     to its summary — the missing half of the dismissal story (outside
     click already closes these popovers in the click listener below, and
     the toggle listener unparks row menus on any close). The walk mirrors
     closestOpenMenu: a parked row-menu popover counts as inside its
     details. Capture phase + stopPropagation scopes the key to the menu
     layer, so a second Escape still reaches the shell's .mlist handler,
     the panel, and the rest of keyboard.js's Escape cascade. The handler
     is stateless (it inspects the live DOM), matching the positioning
     listeners — nothing to tear down per menu. */
  const openDataMenuFor = node => {
    for (let el = node; el; el = el.parentElement) {
      if (el.matches?.('.data-menu[open], .data-page-manage[open]')) return el
      if (el.dataset?.parked && el.__homeParent?.open) return el.__homeParent
    }
    return null
  }

  document.addEventListener(
    'keydown',
    event => {
      if (event.key !== 'Escape') return
      const modal = event.target.closest?.('[aria-modal="true"]')
      const openMenus = [...document.querySelectorAll('.data-menu[open], .data-page-manage[open]')].filter(
        menu => !modal || modal.contains(menu)
      )
      if (!openMenus.length) return
      /* Innermost wins: an open manage/language submenu closes before its
         parent menu; with focus outside every popover, the last open one
         (DOM order) still dismisses so Escape never strands a popover. */
      const menu = openDataMenuFor(event.target) || openMenus.at(-1)
      event.preventDefault()
      event.stopPropagation()
      menu.removeAttribute('open')
      menu.querySelector(':scope > summary')?.focus()
    },
    true
  )

  document.addEventListener('click', event => {
    const parkedRowAction = event.target.closest(
      '.data-menu-popover[data-parked] [data-list-row-action]'
    )
    if (parkedRowAction) {
      /* parkedRowAction can sit inside a nested submenu popover (e.g. a
         row's "Change status" list) rather than directly in the row menu's
         own popover — .closest('.data-menu-popover') alone would find that
         inner, never-parked popover first and miss its __homeParent. Walk
         every .data-menu-popover ancestor for the one that is parked. */
      let rowPopover = null
      for (let node = parkedRowAction.closest('.data-menu-popover'); node; node = node.parentElement?.closest('.data-menu-popover')) {
        if (node.dataset.parked) {
          rowPopover = node
          break
        }
      }
      const homeParent = rowPopover?.__homeParent
      const context =
        homeParent?.closest('[data-data-list]')?.dataset.dataList ||
        homeParent?.dataset.listContext
      homeParent?.removeAttribute('open')
      // Record actions may immediately replace the list; finish its exit before
      // applying the action so a parked popover cannot remain over the page.
      if (homeParent) {
        homeParent.__rowMenuExit?.()
        unparkRowMenuPopover(homeParent)
      }
      if (context) applyDataListRowAction(context, parkedRowAction)
      return
    }
    const manage = event.target.closest('[data-list-manage-action]')
    if (manage) {
      const details = manage.closest('.data-page-manage')
      const context = details.dataset.listContext
      const action = manage.dataset.listManageAction
      if (action === 'save-layout') saveDataListLayout(context)
      else if (action === 'reset-layout') resetDataListLayout(context)
      else if (action === 'statistics-status')
        applyDataListToolbarCommand(context, action, [...getDataListState()[context].selected][0])
      else if (action === 'export') openDataExport(context)
      else {
        toast({
          tone: 'info',
          title: uiLocale.t("{v0} is ready for integration").replace('{v0}', () => uiLocale.t(String(manage.querySelector('strong')?.textContent || action))),
          body: 'This prototype stops before that screen.',
        })
      }
      details.removeAttribute('open')
      return
    }
    const activeMenu = event.target.closest('.data-menu, .data-page-manage')
    if (!activeMenu) {
      document
        .querySelectorAll('.data-menu[open], .data-page-manage[open]')
        .forEach(details => details.removeAttribute('open'))
    }
  })

  document.addEventListener('change', event => {
    const border = event.target.closest('[data-list-manage-border]')
    const frozen = event.target.closest('[data-list-manage-frozen]')
    const statisticsConcept = event.target.closest('[data-list-manage-statistics-concept]')
    if (!border && !frozen && !statisticsConcept) return
    const details = event.target.closest('.data-page-manage')
    const context = details?.dataset.listContext
    if (!context) return
    const listState = getDataListState()[context]
    if (border) listState.borderMode = border.dataset.listManageBorder
    else if (frozen) {
      const key = frozen.dataset.listManageFrozen
      if (frozen.checked) listState.frozenColumns.add(key)
      else listState.frozenColumns.delete(key)
    } else if (statisticsConcept) {
      listState.statisticsConcept = statisticsConcept.dataset.listManageStatisticsConcept
      computeDataListLayoutDirty(listState)
    }
    renderDataList(context)
    renderDataPageManageMenu(details)
    details.querySelectorAll('.data-manage-submenu').forEach(submenu => {
      if (
        submenu.querySelector(
          border
            ? '[data-list-manage-border]'
            : frozen
              ? '[data-list-manage-frozen]'
              : '[data-list-manage-statistics-concept]'
        )
      ) {
        submenu.setAttribute('open', '')
        requestAnimationFrame(() => positionDataMenu(submenu))
      }
    })
    positionDataMenu(details)
  })

  function bind() {
  renderDataPageManageMenus()
  }

  return {positionDataMenu, applyFrozenDataListColumns, resolvedDataListStatisticsConcept, activeDataListStatisticsConcept, renderDataPageManageMenu, bind}
}
