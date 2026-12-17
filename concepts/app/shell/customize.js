import {NAV_TREE, NAV_ICONS} from '../prototype/fixtures/navigation.js'
import {uiLocale} from '../core/locale.js'
import {registerLocaleRedraw} from '../components/dialog/locale-redraw.js'
import {DATA_MENU_SUMMARY_CLASS, DATA_MENU_POPOVER_CLASS} from '../components/data-list/menu-classes.js'

/* Phone only: the "…" menus replace the small inline buttons (#199). The popover sits above the dialog scrim (z-130). */
const CS_POPOVER_CLASS = DATA_MENU_POPOVER_CLASS.replace('z-[120]', 'z-[140]')
const csMenu = items =>
  `<details class="data-menu cs-more relative hidden max-sm:inline-flex [flex:none]">` +
  `<summary class="${DATA_MENU_SUMMARY_CLASS}" aria-label="${uiLocale.t('More actions')}" title="${uiLocale.t('More actions')}"><svg width="15" height="15" aria-hidden="true"><use href="#i-dots"/></svg></summary>` +
  `<div class="${CS_POPOVER_CLASS}" role="menu">${items}</div></details>`

/** Owns customize state and its DOM bindings. */
export function createCustomize({trapFocus, releaseFocus, toast, childrenOf, leavesOf, getForYouGroups, setForYouGroups, renderSide} = {}) {
  const cscrim = document.getElementById('cscrim')

  const csTree = document.getElementById('cs-tree')

  const csGroupsEl = document.getElementById('cs-groups')

  const csCount = document.getElementById('cs-count')

  let csDraft = []

  let csGroupSeq = 0

  const csSyncCount = () => {
    const n = csDraft.reduce((sum, g) => sum + g.items.length, 0)
    const groups = uiLocale.tr(csDraft.length === 1 ? '{n} group' : '{n} groups', {n: csDraft.length})
    const screens = uiLocale.tr(n === 1 ? '{n} screen' : '{n} screens', {n})
    csCount.textContent = `${groups}${uiLocale.t(', ')}${screens}`
  }

  let csTreeRows = []

  /* Phone: the screens tree is a bottom sheet, opened from a group's "Add screens"; this is the group it adds to. */
  let csPickTarget = null
  const csDlg = cscrim.querySelector('.dlg')
  const csPickerTarget = document.getElementById('cs-picker-target')
  const csOpenPicker = group => {
    csPickTarget = group.id
    csPickerTarget.textContent = uiLocale.tr('Add to {group}', {group: group.name})
    csDlg.classList.add('cs-picking')
    csSyncTreeDisabled()
    document.getElementById('cs-picker-close').focus()
  }
  /* One Escape reaches closeCustomize twice (the dialog's own close button and the global key handler):
     the sheet's close must not carry on to close the dialog in the same keypress. */
  let csPickerJustClosed = false
  const csClosePicker = () => {
    if (csPickerJustClosed) return true
    if (!csPickTarget) return false
    csPickerJustClosed = true
    setTimeout(() => (csPickerJustClosed = false), 0)
    const id = csPickTarget
    csPickTarget = null
    csDlg.classList.remove('cs-picking')
    csSyncTreeDisabled()
    const group = csGroupsEl.querySelector(`.cs-group[data-gid="${id}"]`)
    const opener = group?.querySelector('.cs-add-screens:not([hidden])') || group?.querySelector('.cs-group-hd .cs-more > summary')
    opener?.focus()
    return true
  }
  document.getElementById('cs-picker-close').addEventListener('click', csClosePicker)

  const csTreeRow = (label, depth, icon, dragPayload) => {
    const li = document.createElement('li')
    li.className = 'cs-tree-row'
    li.dataset.depth = depth
    li.draggable = true
    li.innerHTML =
      (depth === 0
        ? `<span class="cs-icn"><svg width="14" height="14" aria-hidden="true"><use href="#${icon}"/></svg></span>`
        : '<span class="cs-expand-spacer"></span>') + '<span class="cs-lbl"></span>'
    li.querySelector('.cs-lbl').textContent = uiLocale.t(label)
    li.addEventListener('dragstart', e => {
      if (li.classList.contains('disabled')) {
        e.preventDefault()
        return
      }
      e.dataTransfer.effectAllowed = 'copy'
      e.dataTransfer.setData('application/json', JSON.stringify(dragPayload))
      requestAnimationFrame(() => li.classList.add('dragging'))
    })
    li.addEventListener('dragend', () => li.classList.remove('dragging'))
    li.addEventListener('keydown', e => {
      if (e.target !== li || (e.key !== 'Enter' && e.key !== ' ')) return
      e.preventDefault()
      li.click()
    })
    li.addEventListener('click', e => {
      if (!csPickTarget || e.target.closest('.cs-expand') || li.classList.contains('disabled')) return
      const group = csDraft.find(g => g.id === csPickTarget)
      if (!group) return
      const existing = new Set(group.items.map(it => it.label))
      dragPayload.screens
        .filter(label => !existing.has(label))
        .forEach(label => group.items.push({label, appLabel: dragPayload.appLabel}))
      csRenderGroups()
    })
    csTreeRows.push({el: li, screens: dragPayload.screens, label})
    return li
  }

  const csSyncTreeDisabled = () => {
    const used = new Set(csDraft.flatMap(g => g.items.map(it => it.label)))
    csTreeRows.forEach(({el, screens}) => {
      const allUsed = screens.every(s => used.has(s))
      el.classList.toggle('disabled', allUsed)
      el.draggable = !allUsed
      /* While the phone sheet is open each row is a keyboard button; a used-up row says why. */
      if (csPickTarget) {
        el.setAttribute('role', 'button')
        el.tabIndex = allUsed ? -1 : 0
        el.setAttribute('aria-disabled', String(allUsed))
        el.title = allUsed ? uiLocale.t('Already in a group') : ''
      } else {
        el.removeAttribute('role')
        el.removeAttribute('aria-disabled')
        el.removeAttribute('tabindex')
        el.removeAttribute('title')
      }
    })
  }

  const csRenderTree = () => {
    csTree.innerHTML = ''
    csTreeRows = []
    NAV_TREE.forEach(group => {
      const appLabel = group[0]
      const kids = childrenOf(group)
      const row = csTreeRow(appLabel, 0, NAV_ICONS[appLabel] || 'i-doc', {
        appLabel,
        screens: leavesOf(group),
      })
      const li = document.createElement('li')
      li.appendChild(row)
      if (kids.length) {
        const expand = document.createElement('button')
        expand.type = 'button'
        expand.className = 'cs-expand'
        expand.setAttribute('aria-expanded', 'false')
        expand.setAttribute('aria-label', 'Show screens')
        expand.innerHTML =
          '<svg width="11" height="11" aria-hidden="true"><use href="#i-caret"/></svg>'
        row.insertBefore(expand, row.firstChild)
        const sub = document.createElement('ul')
        sub.className = 'cs-tree-sub'
        sub.hidden = true
        const addLeaves = (entry, depth) => {
          const entryLabel = Array.isArray(entry) ? entry[0] : entry
          const entryKids = childrenOf(entry)
          if (!entryKids.length) {
            sub.appendChild(
              csTreeRow(entryLabel, depth, null, {appLabel, screens: [entryLabel]})
            )
          } else {
            sub.appendChild(
              csTreeRow(entryLabel, depth, null, {appLabel, screens: leavesOf(entry)})
            )
            entryKids.forEach(k => addLeaves(k, depth + 1))
          }
        }
        kids.forEach(k => addLeaves(k, 1))
        expand.addEventListener('click', () => {
          sub.hidden = !sub.hidden
          expand.setAttribute('aria-expanded', String(!sub.hidden))
        })
        csTree.append(li, sub)
      } else {
        csTree.appendChild(li)
      }
    })
    csSyncTreeDisabled()
  }

  let csItemDragSrc =
    null

  let csGroupDragLabel = null

  const csRenderItem = (group, item, index) => {
    const li = document.createElement('li')
    li.className = 'cs-group-item'
    li.draggable = true
    li.innerHTML = `<span class="cs-grip">⋮⋮</span><span class="cs-item-lbl"></span><span class="cs-item-app"></span><button type="button" class="cs-item-del max-sm:hidden!" aria-label="Remove"><svg width="11" height="11" aria-hidden="true"><use href="#i-x"/></svg></button>` +
      csMenu(`<button type="button" role="menuitem" data-cs-remove>${uiLocale.t('Remove')}</button>`)
    li.querySelector('.cs-item-lbl').textContent = uiLocale.t(item.label)
    li.querySelector('.cs-item-app').textContent = uiLocale.t(item.appLabel)
    const removeItem = () => {
      group.items.splice(index, 1)
      csRenderGroups()
      csGroupsEl.querySelector(`.cs-group[data-gid="${group.id}"] .cs-more > summary`)?.focus()
    }
    li.querySelector('.cs-item-del').addEventListener('click', removeItem)
    li.querySelector('[data-cs-remove]').addEventListener('click', removeItem)
    li.addEventListener('dragstart', e => {
      e.stopPropagation()
      csItemDragSrc = {group, index}
      e.dataTransfer.effectAllowed = 'move'
      requestAnimationFrame(() => li.classList.add('dragging'))
    })
    li.addEventListener('dragend', () => {
      csItemDragSrc = null
      li.classList.remove('dragging')
    })
    /* dropping directly on another item inserts at that item's position,
       instead of falling through to the group-level drop which only appends —
       this is what actually lets items be reordered within a group */
    li.addEventListener('dragover', e => {
      if (csGroupDragLabel) return
      e.preventDefault()
      e.stopPropagation()
    })
    li.addEventListener('drop', e => {
      if (csGroupDragLabel) return
      e.preventDefault()
      e.stopPropagation()
      const targetIndex = group.items.indexOf(item)
      if (csItemDragSrc) {
        const {group: srcGroup, index: srcIndex} = csItemDragSrc
        const [moved] = srcGroup.items.splice(srcIndex, 1)
        /* removing the dragged item from its own group can shift the target's
   position left by one — reorder relative to where the target item now sits */
        const insertAt =
          srcGroup === group && srcIndex < targetIndex ? targetIndex - 1 : targetIndex
        group.items.splice(insertAt, 0, moved)
        csItemDragSrc = null
      } else {
        const json = e.dataTransfer.getData('application/json')
        if (!json) return
        const {appLabel, screens} = JSON.parse(json)
        const existing = new Set(group.items.map(it => it.label))
        const fresh = screens.filter(label => !existing.has(label))
        group.items.splice(targetIndex, 0, ...fresh.map(label => ({label, appLabel})))
      }
      csRenderGroups()
    })
    return li
  }

  let csCollapsedGroups = new Set()

  const csRenderGroups = () => {
    csGroupsEl.innerHTML = ''
    csDraft.forEach(group => {
      const li = document.createElement('li')
      li.className = 'cs-group'
      li.dataset.gid = group.id
      const collapsed = csCollapsedGroups.has(group.id)
      const hd = document.createElement('div')
      hd.className = 'cs-group-hd'
      hd.innerHTML =
        `<span class="cs-grip">⋮⋮</span>` +
        `<button type="button" class="cs-group-expand" aria-expanded="${!collapsed}" aria-label="${collapsed ? 'Expand' : 'Collapse'} group"><svg width="11" height="11" aria-hidden="true"><use href="#i-caret"/></svg></button>` +
        `<input class="cs-group-name" type="text" aria-label="Group name">` +
        `<span class="cs-group-tally"></span>` +
        `<button type="button" class="cs-group-del max-sm:hidden!" aria-label="Delete group"><svg width="12" height="12" aria-hidden="true"><use href="#i-x"/></svg></button>` +
        csMenu(`<button type="button" role="menuitem" data-cs-add-screens>${uiLocale.t('Add screens')}</button><button type="button" role="menuitem" data-cs-delete-group>${uiLocale.t('Delete group')}</button>`)
      const nameInput = hd.querySelector('.cs-group-name')
      nameInput.value = group.name
      nameInput.addEventListener('input', () => (group.name = nameInput.value))
      hd.querySelector('.cs-group-tally').textContent = group.items.length
      const deleteGroup = () => {
        csDraft = csDraft.filter(g => g.id !== group.id)
        csRenderGroups()
        document.getElementById('cs-add-group').focus()
      }
      hd.querySelector('.cs-group-del').addEventListener('click', deleteGroup)
      hd.querySelector('[data-cs-delete-group]').addEventListener('click', deleteGroup)
      const addScreens = document.createElement('button')
      addScreens.type = 'button'
      addScreens.className = 'cs-add-screens lbtn out hidden max-sm:flex'
      addScreens.hidden = collapsed
      addScreens.textContent = uiLocale.t('Add screens')
      addScreens.addEventListener('click', () => csOpenPicker(group))
      hd.querySelector('[data-cs-add-screens]').addEventListener('click', () => {
        hd.querySelector('.cs-more').removeAttribute('open')
        csOpenPicker(group)
      })
      hd.querySelector('.cs-grip').draggable = true
      hd.querySelector('.cs-grip').addEventListener('dragstart', e => {
        csGroupDragLabel = group.id
        e.dataTransfer.effectAllowed = 'move'
        requestAnimationFrame(() => li.classList.add('dragging'))
      })
      hd.querySelector('.cs-grip').addEventListener('dragend', () => {
        csGroupDragLabel = null
        li.classList.remove('dragging')
        /* the live DOM moves during dragover only reordered elements — commit
   that final order back into csDraft once, instead of on every tick */
        csDraft = [...csGroupsEl.querySelectorAll('.cs-group')]
          .map(el => csDraft.find(g => g.id === el.dataset.gid))
          .filter(Boolean)
        csSyncTreeDisabled()
      })

      const itemsList = document.createElement('ul')
      itemsList.className = 'cs-group-items'
      itemsList.hidden = collapsed
      group.items.forEach((item, i) => itemsList.appendChild(csRenderItem(group, item, i)))

      hd.querySelector('.cs-group-expand').addEventListener('click', () => {
        const nowCollapsed = !itemsList.hidden
        itemsList.hidden = nowCollapsed
        hd.querySelector('.cs-group-expand').setAttribute(
          'aria-expanded',
          String(!nowCollapsed)
        )
        hd.querySelector('.cs-group-expand').setAttribute(
          'aria-label',
          (nowCollapsed ? 'Expand' : 'Collapse') + ' group'
        )
        addScreens.hidden = nowCollapsed
        if (nowCollapsed) csCollapsedGroups.add(group.id)
        else csCollapsedGroups.delete(group.id)
      })

      /* drop target: a screen dragged from the left tree, or an existing item
         being moved from another group (or reordered within this one) */
      li.addEventListener('dragover', e => {
        if (!csGroupDragLabel) e.preventDefault()
        li.classList.add('drop-target')
      })
      li.addEventListener('dragleave', () => li.classList.remove('drop-target'))
      li.addEventListener('drop', e => {
        li.classList.remove('drop-target')
        if (csGroupDragLabel)
          return /* group cards are reordered by the outer list, not dropped into one another */
        e.preventDefault()
        if (csItemDragSrc) {
          const [moved] = csItemDragSrc.group.items.splice(csItemDragSrc.index, 1)
          group.items.push(moved)
          csItemDragSrc = null
        } else {
          const json = e.dataTransfer.getData('application/json')
          if (!json) return
          const {appLabel, screens} = JSON.parse(json)
          const existing = new Set(group.items.map(it => it.label))
          screens
            .filter(label => !existing.has(label))
            .forEach(label => group.items.push({label, appLabel}))
        }
        csRenderGroups()
      })

      li.append(hd, itemsList, addScreens)
      csGroupsEl.appendChild(li)
    })
    csSyncCount()
    csSyncTreeDisabled()
  }

  csGroupsEl.addEventListener('dragover', e => {
    if (!csGroupDragLabel) return
    e.preventDefault()
    const dragging = csGroupsEl.querySelector('.cs-group.dragging')
    const over = e.target.closest('.cs-group')
    if (!dragging || !over || over === dragging) return
    const rect = over.getBoundingClientRect()
    const before = e.clientY < rect.top + rect.height / 2
    over.parentElement.insertBefore(dragging, before ? over : over.nextSibling)
  })

  document.getElementById('cs-add-group').addEventListener('click', () => {
    csGroupSeq += 1
    csDraft.push({id: 'g' + csGroupSeq, name: 'New group', items: []})
    csRenderGroups()
    csGroupsEl.querySelector('.cs-group:last-child .cs-group-name')?.select()
  })

  let stopRedraw = null

  const openCustomize = () => {
    csGroupSeq = 0
    csCollapsedGroups = new Set()
    csDraft = getForYouGroups().map(g => {
      csGroupSeq += 1
      return {id: 'g' + csGroupSeq, name: g.name, items: g.items.map(it => ({...it}))}
    })
    csClosePicker()
    csRenderTree()
    csRenderGroups()
    stopRedraw?.()
    stopRedraw = registerLocaleRedraw(() => {
      // Tree, group items and footer count are built in JS, so repaint their words (#193).
      csTreeRows.forEach(({el, label}) => (el.querySelector('.cs-lbl').textContent = uiLocale.t(label)))
      csRenderGroups()
    })
    cscrim.classList.add('open')
    trapFocus(cscrim.querySelector('.dlg'))
  }

  /* Signature of what Save would write, so closing without saving can tell
     a changed draft apart from a clean one (mirrors cs-save's own filter/
     normalize pass). */
  const savedSignature = () =>
    JSON.stringify(
      getForYouGroups().map(g => ({name: g.name, items: g.items}))
    )

  const draftSignature = () =>
    JSON.stringify(
      csDraft
        .filter(g => g.items.length)
        .map(g => ({name: g.name.trim() || 'Untitled group', items: g.items}))
    )

  const closeCustomize = () => {
    if (cscrim.classList.contains('open')) {
      if (csClosePicker()) return
      const changed = draftSignature() !== savedSignature()
      stopRedraw?.()
      stopRedraw = null
      cscrim.classList.remove('open')
      releaseFocus()
      if (changed)
        toast({
          tone: 'ok',
          title: 'Sidebar changes discarded',
          body: 'Nothing was applied — the sidebar still shows the saved groups.',
        })
    }
  }

  cscrim.addEventListener('click', e => {
    if (e.target === cscrim || e.target.closest('.c-close')) closeCustomize()
  })

  document.getElementById('cs-save').addEventListener('click', () => {
    setForYouGroups(csDraft
      .filter(g => g.items.length)
      .map(g => ({name: g.name.trim() || 'Untitled group', items: g.items})))
    document
      .querySelectorAll('.side')
      .forEach(side => renderSide(side, {bootToLaunchpad: false}))
    toast({
      tone: 'ok',
      title: 'Sidebar updated',
      body: getForYouGroups().length
        ? `For You now has ${getForYouGroups().length} group${getForYouGroups().length === 1 ? '' : 's'}`
        : 'For You is empty — the icon is hidden until you add a group',
    })
    closeCustomize()
  })

  return {openCustomize, closeCustomize}
}
