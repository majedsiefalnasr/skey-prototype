import {SCREENS, RECORDS, ACTIONS} from '../prototype/fixtures/navigation.js'
import {uiLocale} from '../core/locale.js'
import {filterSearchResults, parseSearchQualifiers, qualifierErrorMessage} from '../core/search-qualifiers.js'
import {searchText, titleOf} from '../components/collab/meta.js'
import {matchProfileSettings, PROFILE_SETTING_SECTION_TITLES, canReachProfileSetting} from '../core/profile-settings.js'
import {bindingsForScreen, currentScreen, detectPlatform, formatKeys} from '../core/shortcuts.js'
import {isKeyboardModalOpen} from './keyboard.js'
import {KEY_CHIP_CLASS} from '../components/collab/fields.js'

// An invoice command shows the chip of the shared binding it runs, never its own.
const ACTION_BINDINGS = {Save: 'save', New: 'new', Print: 'print', Search: 'search'}
const bindingFor = id => bindingsForScreen('invoice').find(b => b.id === id)

/** Owns search state and its DOM bindings. */
export function createSearch({trapFocus, releaseFocus, actionDialog,toast, getState, blocked, stopSearchTyping, startSearchTyping, openDrawer, openPrintSettings, openRDlg, runAction, openScreen, openApp, getMail, getNotifications, getCustomers, getInvoices, canSearchRecords, openMail, openNotification, openCustomer, openInvoice, openPlaceholder, openScreenParameters, openProfileSetting, canKeyboardSave = () => true, runKeyboardSave = () => false, canRunBinding = () => true, runBinding = () => false} = {}) {
  let sScope = 'all',
    sSel = 0,
    sRows = [],
    sScreensLocked = false
  let actionOpener = null

  const esc = s => s.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c])

  const hi = (t, q) => {
    if (!q) return esc(t)
    const i = t.toLowerCase().indexOf(q)
    return i < 0
      ? esc(t)
      : esc(t.slice(0, i)) +
          '<mark class="rounded-xs bg-[var(--mark-bg)] px-0 text-inherit">' +
          esc(t.slice(i, i + q.length)) +
          '</mark>' +
          esc(t.slice(i + q.length))
  }

  const activePanel = () => document.querySelector('.design.active .spanel')

  const activeInput = () => activePanel().querySelector('input')

  const activeList = () => activePanel().querySelector('.slist')

  /* The invoice record is the page whose action row is showing; the palette
     lives on every page, so its invoice context must not. */
  const onInvoiceRecord = () =>
    !document.querySelector('.lp-view:not([hidden])') &&
    !!document.querySelector(
      '.page-action-bar:not([hidden]) > [data-page-action-bar="record"]:not([hidden])'
    )

  /* "You are on" line and "Actions apply to" footer name the open invoice and
     disappear (emptied, not just hidden) away from the record. */
  const renderInvoiceContext = () => {
    const {docNo, docSeq, mode} = getState()
    const on = onInvoiceRecord()
    const creating = mode === 'create'
    document.querySelectorAll('.sctx-current').forEach(c => {
      c.hidden = !on
      c.querySelector('.sctx-no').textContent = !on
        ? ''
        : creating
          ? uiLocale.t(' · new invoice, not saved yet')
          : ` · ${docSeq}`
    })
    document.querySelectorAll('.sfoot-ctx').forEach(c => {
      c.hidden = !on || creating
      c.textContent = c.hidden ? '' : uiLocale.t('Actions apply to invoice {no}').replace('{no}', docNo)
    })
  }

  const qualifiedGroups = parsed => {
    const groups = [
      {screen: 'invoices', g: 'Sales Invoice', items: getInvoices().map(row => ({
        kind: 'invoice', id: row.no, icon: 'i-doc', t: `${row.seq} · ${uiLocale.tr('Sales Invoice {no}', {no: row.no})}`,
        s: row.custName, text: `${row.no} ${row.seq} ${row.custNo} ${row.custName} Sales Invoice ${row.no}`,
      }))},
      {screen: 'customers', g: 'Customers', items: getCustomers().map(row => ({
        kind: 'customer', id: row.customerNo, icon: 'i-user', t: `${row.customerNo} · ${row.customerName}`,
        s: 'Customer', text: `${row.customerNo} ${row.customerName}`,
      }))},
      {screen: 'mail', g: 'Internal Mail', items: getMail().map(row => ({
        kind: 'mail', id: row.id, icon: 'i-mail', t: titleOf(row), s: row.from?.name, unread: row.unread, text: searchText(row),
      }))},
      {screen: 'notifications', g: 'Notifications', items: getNotifications().map(row => ({
        kind: 'notification', id: row.id, icon: 'i-bell', t: row.what, s: row.source, unread: row.unread, text: `${row.what} ${row.who ?? ''} ${row.source ?? ''}`,
      }))},
    ]
    return groups.map(group => ({...group, items: filterSearchResults(group.items, parsed, {
      screenOf: () => group.screen,
      textOf: item => `${item.text} ${uiLocale.t(item.t)} ${uiLocale.t(item.s || '')}`,
      accessible: canSearchRecords,
    }).rows})).filter(group => group.items.length)
  }

  const paletteGroups = q => {
    const m = x =>
      !q || [x.t, x.s, uiLocale.t(x.t), x.s && uiLocale.t(x.s)].some(text => (text || '').toLowerCase().includes(q))
    /* the command row doesn't grey these out, it removes them — the palette matches:
       Modify only while reading, Save/Undo only while writing, same as .recacts */
    const showSave = getState().mode === 'create' || getState().mode === 'edit'
    const inMode = x => {
      if (x.t === 'Modify') return !showSave
      if (x.t === 'Save') return currentScreen() !== 'invoice' || showSave
      if (x.t === 'Undo') return showSave
      if (x.t === 'Delete') return getState().mode !== 'create'
      return true
    }
    const groups = []
    const screen = currentScreen()
    const platform = detectPlatform()
    if (sScope === 'all' || sScope === 'actions') {
      const acts = (sScope === 'actions' && screen !== 'invoice' ? [] : ACTIONS)
        .filter(m)
        .filter(inMode)
        .map(a => {
          const binding = bindingFor(ACTION_BINDINGS[a.t])
          return {...a, kind: 'action', off: blocked(a.t), ...(binding && {kbd: formatKeys(binding, platform)})}
        })
      // F1 is a discovery surface for commands that can run now, not a list of disabled controls.
      const on = acts.filter(a => !a.off && (a.t !== 'Save' || (screen === 'invoice' && !isKeyboardModalOpen({ignoreSearch: true}) && canKeyboardSave())))
      if (on.length)
        groups.push({g: 'Do on this invoice', items: on.slice(0, sScope === 'all' ? 5 : 99)})
    }
    if (sScope === 'actions' || (sScope === 'all' && ['record', 'email'].includes(screen))) {
      const shown = new Set(screen === 'invoice' ? Object.values(ACTION_BINDINGS) : [])
      const it = bindingsForScreen(screen)
        .filter(b => canRunBinding(b, actionOpener) && !shown.has(b.id) && (sScope === 'actions' ? b.id !== 'save' || (!isKeyboardModalOpen({ignoreSearch: true}) && canKeyboardSave()) : b.id === 'save' && !isKeyboardModalOpen({ignoreSearch: true}) && canKeyboardSave()))
        .map(b => ({t: b.title, icon: b.icon, kbd: formatKeys(b, platform), kind: 'shortcut', id: b.id}))
        .filter(m)
      if (it.length) groups.push({g: 'Keyboard shortcuts on this screen', items: it})
    }
    if (sScope === 'all' || sScope === 'screens') {
      const it = SCREENS.filter(m).map(x => ({...x, kind: 'screen'}))
      if (it.length)
        groups.push({g: 'Go to screen', items: it.slice(0, sScope === 'all' ? 5 : 99)})
    }
    if (q && (sScope === 'all' || sScope === 'screens')) {
      const it = matchProfileSettings(q, {
        translate: uiLocale.t,
        canReach: setting => canReachProfileSetting(setting, getState().role ?? 'administrator'),
      }).map(x => ({
        t: x.title,
        s: PROFILE_SETTING_SECTION_TITLES[x.section],
        icon: 'i-gear',
        kind: 'setting',
        key: x.key,
      }))
      if (it.length) groups.push({g: 'Profile settings', items: it.slice(0, sScope === 'all' ? 4 : 99)})
    }
    if (sScope === 'all' || sScope === 'records') {
      const it = RECORDS.filter(m).map(x => ({...x, kind: 'record'}))
      if (it.length)
        groups.push({g: 'Open record', items: it.slice(0, sScope === 'all' ? 4 : 99)})
    }
    return groups
  }

  const renderSearch = () => {
    renderInvoiceContext()
    const query = activeInput().value.trim()
    // Ctrl+K and the top bar default to Screens with the scope controls hidden.
    // A qualifier targets records there, but never overrides an explicit scope.
    const allowRecords = sScreensLocked || sScope === 'all' || sScope === 'records'
    const parsed = parseSearchQualifiers(query, 'global')
    const qualified = allowRecords && (parsed.screen || parsed.unread || parsed.error)
    const q = (qualified ? parsed.text : query).toLowerCase()
    const list = activeList()
    sRows = []
    if (qualified && parsed.error) {
      list.innerHTML = `<div class="sempty px-4 py-8 text-center text-body text-muted" role="alert">${esc(uiLocale.t(qualifierErrorMessage(parsed.error)))}</div>`
      return
    }
    const groups = qualified ? qualifiedGroups(parsed) : paletteGroups(q)
    if (!groups.length) {
      list.innerHTML = `<div class="sempty px-4 py-8 text-center text-body text-muted"><b class="mb-1 block text-ink">${esc(uiLocale.t('Nothing matches “{query}”').replace('{query}', activeInput().value))}</b>${esc(uiLocale.t('Try a document number, a customer name, or an action such as “Posting”.'))}</div>`
      return
    }
    list.innerHTML = groups
      .map(gr => {
        const rows = gr.items
          .map(it => {
            const i = sRows.push(it) - 1
            return `<button class="sitem flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start disabled:opacity-60" role="option" data-i="${i}" ${gr.dim ? 'disabled' : ''}>
  <span class="ic flex size-[26px] shrink-0 items-center justify-center rounded-lg bg-[var(--line-2)] text-muted"><svg width="14" height="14"><use href="#${it.icon}"/></svg></span>
  <span class="tx min-w-0 flex-1"><span class="t block truncate text-body [.strow_&]:font-semibold [.strow_&]:[font-size:13px] [.strow_&]:flex [.strow_&]:items-center [.strow_&]:[gap:var(--ds-space-075)] [.strow_&]:flex-wrap [.strow.off_&]:text-muted [.dcard_&]:font-semibold [.dcard_&]:[font-size:13px] [.dcard_&]:flex [.dcard_&]:items-center [.dcard_&]:gap-1.5 [.dcard_&]:flex-wrap">${hi(uiLocale.t(it.t), q)}</span>
  ${gr.dim ? `<span class="why block text-xs italic text-faint">${it.off}</span>` : it.s ? `<span class="s mt-0 block text-xs text-muted">${hi(uiLocale.t(it.s), q)}</span>` : ''}</span>
  ${it.kbd && !gr.dim ? `<span dir="ltr" class="kbd ${KEY_CHIP_CLASS}">${it.kbd}</span>` : ''}</button>`
          })
          .join('')
        return `<div class="sgrp flex items-center gap-2 px-3 pb-0.5 pt-2 text-xs uppercase tracking-[0.04em] text-faint">${esc(uiLocale.t(gr.g))}<span class="c rounded-full bg-[var(--line-2)] px-1.5 text-xs">${gr.items.length}</span></div>${rows}`
      })
      .join('')
    sSel = 0
    markSel()
  }

  const markSel = () => {
    const items = [...activeList().querySelectorAll('.sitem:not(:disabled)')]
    items.forEach((el, i) => {
      const selected = i === sSel
      el.classList.toggle('sel', selected)
      el.setAttribute('aria-selected', String(selected))
    })
    items[sSel]?.scrollIntoView({block: 'nearest'})
  }

  const showSaveGuidance = () =>
    toast({
      tone: 'info',
      title: 'Save from the record',
      body: 'Press the Save shortcut while editing an eligible record, or choose Save.',
    })

  const runPaletteSave = () => queueMicrotask(() => {
    if (!isKeyboardModalOpen({ignoreSearch: true}) && !runKeyboardSave()) showSaveGuidance()
  })


  const runSearch = () => {
    const items = [...activeList().querySelectorAll('.sitem:not(:disabled)')]
    const el = items[sSel]
    if (!el) return
    const it = sRows[+el.dataset.i]
    const opener = it.kind === 'shortcut' ? actionOpener : null
    closeSearch()
    if (it.kind === 'mail') return openMail(it.id)
    if (it.kind === 'notification') return openNotification(it.id)
    if (it.kind === 'invoice') {
      if (!openInvoice(it.id)) openPlaceholder(it.t, 'Sales Systems Management')
      return
    }
    if (it.kind === 'customer') return openCustomer(it.id)
    if (it.kind === 'setting') {
      openProfileSetting(it.key)
      return
    }
    if (it.kind === 'shortcut') {
      if (it.id === 'search') openSearch()
      else if (it.id === 'save') {
        runPaletteSave()
      } else if (it.id === 'activity-follow-up') runBinding(it.id, opener)
      return
    }
    if (it.run === 'print') {
      openPrintSettings()
      return
    }
    if (it.run === 'favorite') {
      document.querySelector('.fav-toggle')?.click()
      return
    }
    if (it.run === 'stages' || it.run === 'activity') {
      openDrawer(it.run)
      return
    }
    if (actionDialog(it.t)) {
      openRDlg(actionDialog(it.t))
      return
    }
    if (it.kind === 'action') {
      /* runAction only knows the invoice verbs; the palette also offers
         Save, which runs the active eligible record save or explains how
         to save from the record when invoked away from it */
      if (it.t === 'Save') {
        runPaletteSave()
      } else runAction(it.t)
    }
    else if (it.kind === 'screen') openScreenResult(it)
    else openRecordResult(it)
  }

  /* A screen result opens the screen the rail would open for that row — its
     view, or the "not in this prototype" placeholder; a module opens its
     For You page. Screen Parameters is not a nav row: it is the dialog the
     prototype already has. */
  const openScreenResult = it => {
    if (it.s === 'Module' || it.t === 'Dashboard') openApp(it.t)
    else if (it.t === 'Screen Parameters') openScreenParameters()
    else openScreen(it.t, it.s)
  }

  /* RECORDS carry no type, so it is read from the sample titles: an invoice
     opens when the prototype holds it, a customer opens its record, and
     anything else (items) has no record screen and says so. */
  const openRecordResult = it => {
    const invoiceNo = /Invoice (\d+)$/.exec(it.t)?.[1]
    if (invoiceNo) {
      if (!openInvoice(invoiceNo)) openPlaceholder(it.t, 'Sales Systems Management')
    } else if (it.s === 'Customer') openCustomer(it.t.split(' · ')[0])
    else openPlaceholder(it.t, 'Inventory Systems Management')
  }

  const openSearch = (screensOnly = true, scope, {focus = true} = {}) => {
    if (scope !== 'actions') actionOpener = null
    document.querySelectorAll('.search-typing-label').forEach(label => {
      stopSearchTyping(label.closest('.lp-view, .gtop'))
    })
    const p = activePanel()
    p.classList.add('open')
    p.classList.toggle('screens-only', screensOnly)
    p.closest('.swrap').classList.add('open')
    document.getElementById('sscrim').classList.add('open')
    activeInput().value = ''
    sScope = scope ?? (screensOnly ? 'screens' : 'all')
    sScreensLocked = screensOnly
    p.querySelectorAll('.sscope button').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.scope === sScope))
    )
    renderSearch()
    if (focus) activeInput().focus()
  }

  const closeSearch = () => {
    actionOpener = null
    if (focusTrapped) {
      focusTrapped = false
      queueMicrotask(releaseFocus)
    }
    document.querySelectorAll('.spanel.open').forEach(p => {
      p.classList.remove('open')
      p.closest('.swrap').classList.remove('open')
    })
    document.getElementById('sscrim').classList.remove('open')
    document.querySelectorAll('.search-typing-label').forEach(startSearchTyping)
  }

  const sscrim = document.createElement('div')

  sscrim.className = 'sscrim fixed inset-0 z-[150] hidden [background:var(--scrim)] backdrop-blur-[4px]'

  sscrim.id = 'sscrim'

  document.body.append(sscrim)

  sscrim.addEventListener('click', closeSearch)

  document.addEventListener('click', e => {
    const opener = e.target.closest('.s-open')
    if (opener) openSearch()
    const it = e.target.closest('.sitem:not(:disabled)')
    if (it) {
      sSel = [...activeList().querySelectorAll('.sitem:not(:disabled)')].indexOf(it)
      runSearch()
    }
  })

  document.addEventListener('mouseover', e => {
    const it = e.target.closest('.sitem:not(:disabled)')
    if (!it) return
    const items = [...activeList().querySelectorAll('.sitem:not(:disabled)')]
    const i = items.indexOf(it)
    if (i < 0 || i === sSel) return
    sSel = i
    markSel()
  })

  document
    .querySelectorAll('.spanel input')
    .forEach(i => i.addEventListener('input', renderSearch))

  document.querySelectorAll('.sscope button').forEach(b =>
    b.addEventListener('click', () => {
      sScope = b.dataset.scope
      b.parentElement
        .querySelectorAll('button')
        .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
      renderSearch()
      activeInput().focus()
    })
  )

  document.querySelectorAll('.spanel input').forEach(inp =>
    inp.addEventListener('keydown', e => {
      const n = activeList().querySelectorAll('.sitem:not(:disabled)').length
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        sSel = (sSel + 1) % n
        markSel()
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        sSel = (sSel - 1 + n) % n
        markSel()
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        runSearch()
      }
      if (e.key === 'Tab' && !sScreensLocked) {
        e.preventDefault()
        const o = ['all', 'screens', 'records', 'actions']
        activePanel()
          .querySelector(`.sscope button[data-scope=${o[(o.indexOf(sScope) + 1) % 4]}]`)
          .click()
      }
    })
  )

  /* F1: the commands of this screen, in the same palette as the search */
  let focusTrapped = false
  const openActions = () => {
    // The trap records the focused control to return to, so it runs before the input takes focus.
    actionOpener = document.activeElement
    openSearch(false, 'actions', {focus: false})
    trapFocus(activePanel())
    activeInput().focus()
    focusTrapped = true
  }
  return {renderSearch, openSearch, closeSearch, openActions}
}
