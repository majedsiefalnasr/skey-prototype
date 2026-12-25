

/** Owns menus state and its DOM bindings. */
export function createMenus({showLaunchpad, getLaunchpadEnabled} = {}) {
  const PAGE_MENU_INSET = 8

  const closeAllMenus = except =>
    document.querySelectorAll('.menu > button[aria-expanded="true"]').forEach(b => {
      if (b !== except) {
        b.setAttribute('aria-expanded', 'false')
        b.parentElement.querySelector('.mlist').classList.remove('open')
      }
    })

  const enabledMenuItems = list =>
    [...list.querySelectorAll('[role^="menuitem"]')].filter(item => {
      if (item.disabled || item.closest('[hidden]')) return false
      /* Items inside a collapsed details submenu (language/branch
         popovers) are display:none — focusing them would strand arrow
         navigation. The submenu's own summary stays reachable: it is the
         opener, not a hidden popover row. */
      const closedSubmenu = item.closest('details:not([open])')
      if (closedSubmenu && closedSubmenu.querySelector(':scope > summary') !== item) return false
      return true
    })

  function openMenuFromKeyboard(trigger, edge) {
    const list = trigger.parentElement.querySelector('.mlist')
    closeAllMenus(trigger)
    trigger.setAttribute('aria-expanded', 'true')
    list.classList.add('open')
    positionOpenMenu(trigger, list)
    const items = enabledMenuItems(list)
    items.forEach(item => (item.tabIndex = -1))
    ;(edge === 'last' ? items.at(-1) : items[0])?.focus()
  }

  function closeMenuAndRestoreFocus(trigger) {
    trigger.setAttribute('aria-expanded', 'false')
    trigger.parentElement.querySelector('.mlist').classList.remove('open')
    trigger.focus()
  }

  document.addEventListener('keydown', event => {
    /* A popover that holds other content (role="dialog") only shares Escape. */
    if (event.key === 'Escape') {
      const popover = event.target.closest('.menu')?.querySelector(':scope > .mlist[role="dialog"].open')
      if (popover) {
        event.preventDefault()
        closeMenuAndRestoreFocus(popover.parentElement.querySelector(':scope > button[aria-haspopup]'))
        return
      }
    }
    const trigger = event.target.closest('.menu > button[aria-haspopup="menu"]')
    if (trigger && event.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
      event.preventDefault()
      closeMenuAndRestoreFocus(trigger)
      return
    }
    if (trigger && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault()
      openMenuFromKeyboard(trigger, event.key === 'ArrowUp' ? 'last' : 'first')
      return
    }
    const list = event.target.closest('.mlist[role="menu"]')
    if (!list) return
    const owner = list.parentElement.querySelector(':scope > button[aria-haspopup="menu"]')
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenuAndRestoreFocus(owner)
      return
    }
    if (event.key === 'Tab') {
      /* While focus sits inside an open inner dropdown (details/summary
         submenu, e.g. user menu → Language), let Tab move into the popover
         instead of closing the whole menu; pressing Tab anywhere else in
         the menu still closes it as before. */
      if (event.target.closest?.('details[open]')) return
      owner.setAttribute('aria-expanded', 'false')
      list.classList.remove('open')
      return
    }
    const items = enabledMenuItems(list)
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    let next = current
    if (event.key === 'ArrowDown') next = (current + 1) % items.length
    else if (event.key === 'ArrowUp') next = (current - 1 + items.length) % items.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = items.length - 1
    else return
    event.preventDefault()
    items[next]?.focus()
  })

  document.addEventListener('click', e => {
    const switcherBtn = e.target.closest('.app-switcher-menu > button')
    if (switcherBtn) {
      if (!getLaunchpadEnabled()) return
      const fbody = switcherBtn.closest('.design').querySelector('.fbody')
      showLaunchpad(fbody, {mode: 'switcher', returnFocus: switcherBtn})
      return
    }
    const trg = e.target.closest('.menu > button[aria-haspopup]')
    if (trg) {
      const l = trg.parentElement.querySelector('.mlist')
      const open = trg.getAttribute('aria-expanded') === 'true'
      closeAllMenus(trg)
      trg.setAttribute('aria-expanded', String(!open))
      l.classList.toggle('open', !open)
      if (!open) positionOpenMenu(trg, l)
      return
    }
    if (!e.target.closest('.menu')) closeAllMenus()
  })

  function positionOpenMenu(trigger, list) {
    if (needsFixedMenu(trigger, list)) positionFixedMenu(trigger, list)
    else keepInsidePage(list)
  }

  /* The scrolling page clips a menu that crosses its side edges, which happens
     when the trigger sits too close to the edge the menu grows toward. */
  function keepInsidePage(list) {
    list.style.translate = ''
    const page = list.closest('.page-content, .page-action-bar, aside[role="dialog"]')
    if (!page) return
    // Rects are in screen pixels; the client box and `translate` are zoomed by the interface scale.
    const zoom = page.currentCSSZoom || 1
    const start = page.getBoundingClientRect().left + page.clientLeft * zoom
    const end = start + page.clientWidth * zoom
    const box = list.getBoundingClientRect()
    let shift = 0
    if (box.left < start) shift = start + PAGE_MENU_INSET - box.left
    else if (box.right > end) shift = end - PAGE_MENU_INSET - box.right
    if (shift) list.style.translate = `${shift / (list.currentCSSZoom || 1)}px 0`
  }

  function needsFixedMenu(trigger, list) {
    return list.classList.contains('app-switcher-list') || !!trigger.closest('.dlg')
  }

  function positionFixedMenu(trigger, list) {
    const r = trigger.getBoundingClientRect()
    const rtl = document.documentElement.dir === 'rtl'
    const alignEnd = list.classList.contains('mend')
    list.style.position = 'fixed'
    // An upward (.mup) list is placed by `top` here, so its own bottom offset must not stretch it.
    list.style.bottom = 'auto'
    // A dialog zooms with the interface scale, which also multiplies the offsets set here.
    const zoom = list.currentCSSZoom || 1
    const px = value => value / zoom + 'px'
    const height = list.offsetHeight * zoom
    const maxTop = window.innerHeight - height - 8
    const below = r.bottom + 4
    const fitsAbove = r.top - height - 4 >= 8
    const up = fitsAbove && (list.classList.contains('mup') || below > maxTop)
    list.style.top = px(up ? r.top - height - 4 : Math.max(8, Math.min(below, maxTop)))
    if (alignEnd) {
      list.style.insetInlineStart = 'auto'
      list.style.insetInlineEnd = px(rtl ? r.left : window.innerWidth - r.right)
    } else {
      list.style.insetInlineStart = px(rtl ? window.innerWidth - r.right : r.left)
      list.style.insetInlineEnd = 'auto'
    }
    // Keep it on screen when the trigger sits mid-row on a narrow one.
    list.style.translate = ''
    const box = list.getBoundingClientRect()
    const shift = box.left < PAGE_MENU_INSET ? PAGE_MENU_INSET - box.left : Math.min(0, window.innerWidth - PAGE_MENU_INSET - box.right)
    if (shift) list.style.translate = `${px(shift)} 0`
  }

  return {closeAllMenus, closeMenuAndRestoreFocus}
}
