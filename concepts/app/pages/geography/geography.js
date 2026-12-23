import {uiLocale} from '../../core/locale.js'
import {saveWaveEligible} from '../../core/save-wave.js'
import {recordSaveWave} from '../../core/record-save-wave.js'
import {maxWidthQuery} from '../../core/breakpoints.js'
import {encodeHtml} from '../../core/locale.js'
import {nextTab} from '../../core/tabs.js'
import {GEO_ROWS} from '../../prototype/fixtures/geography.js'
import {createGeographyHierarchy, enableFlowPan} from './hierarchy.js'
import {createConfirm} from '../../components/collab/panel.js'
import {createGeographyPickers} from './pickers.js'
import {recordHead} from '../../components/record-head.js'
import {bindContextMenu} from '../../components/context-menu/context-menu.js'
import {createFieldProblem} from '../../core/state-fade.js'
import {createRecordStatus} from '../../components/record-status.js'

export function createGeography({
  root,
  getList,
  t,
  dataListIcon,
  trapFocus,
  releaseFocus,
  toast,
  showContentView,
  renderGeoList,
  openNewDataListRecord,
  openPrintSettings,
  openAdvancedSearch,
  openGeoStatusDialog,
  openScreenParameters,
  completionWave = null,
}) {
  const pageAbort = new AbortController()
  const fieldProblem = createFieldProblem()
  const recordStatus = createRecordStatus('data-geo-record-action')
  let saved = false
  let edited = false

  const geoParentPickerScrim = document.getElementById('geo-parent-picker-scrim')
  const geoHierarchyScrim = document.getElementById('geo-hierarchy-scrim')
  const confirmDiscardEdits = createConfirm()
  // Runs `next`, which leaves or redraws the open record. Unsaved edits are dropped
  // only after the user confirms; without any, it runs at once.
  function leaveRecord(next) {
    if (geoState.mode === 'view' || !edited) return next()
    return confirmDiscardEdits({
      title: 'Discard changes?',
      body: 'Your edits to this item have not been saved.',
      confirmLabel: 'Discard',
      tone: 'danger',
    }).then(discard => {
      if (!discard) return false
      geoState.mode = 'view'
      return next()
    })
  }
  const queryId = id =>
    root.querySelector('#' + CSS.escape(id)) ||
    geoParentPickerScrim.querySelector('#' + CSS.escape(id)) ||
    geoHierarchyScrim.querySelector('#' + CSS.escape(id)) ||
    document.getElementById(id)
  const geoState = {
    code: 'CAI',
    mode: 'view',
    expanded: new Set(['EG', 'CAI']),
    hierarchyView: 'tree',
    treeQuery: '',
    flowScale: 1,
    flowFocusCode: '',
  }

  function renderGeoRecordChrome(row) {
    const editing = geoState.mode !== 'view'
    const creating = geoState.mode === 'create'
    const title = creating ? t('New Location') : row.name
    /* Same reasoned activate/deactivate dialog as the list row menu
       (status-dialogs.js's openGeoStatusDialog) — a new, unsaved location
       has no status of its own yet, so the action is left out entirely. */
    const statusActionItem = creating
      ? ''
      : `<button role="menuitem" type="button" class="${row.active ? 'dan' : ''}" data-geo-record-action="change-status">${dataListIcon(row.active ? 'i-archive' : 'i-check', 14)} ${row.active ? t('Deactivate') : t('Activate')}</button>`
    const actions = editing
      ? `<button class="lbtn pri" type="button" data-geo-record-action="save">${dataListIcon('i-save')} ${t('Save')}</button><button class="lbtn out" type="button" data-geo-record-action="undo">${dataListIcon('i-undo')} ${t('Undo')}</button>${
          statusActionItem
            ? `<span class="menu relative inline-flex [flex:none]"><button class="ibtn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${t('More actions', 'More actions')}">${dataListIcon('i-dots')}</button><div class="mlist mend" role="menu">${statusActionItem}</div></span>`
            : ''
        }`
      : `<button class="lbtn pri" type="button" data-geo-record-action="modify">${dataListIcon('i-edit')} ${t('Modify')}</button><button class="lbtn out" type="button" data-geo-record-action="new">${dataListIcon('i-plus')} ${t('New')}</button><span class="menu relative inline-flex [flex:none]"><button class="ibtn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${t('More actions', 'More actions')}">${dataListIcon('i-dots')}</button><div class="mlist mend" role="menu">${statusActionItem}<button role="menuitem" type="button" class="dan" data-geo-record-action="delete">${dataListIcon('i-trash', 14)} ${t('Delete')}</button></div></span>`
    queryId('geo-record-chrome').innerHTML = `
    <div class="arow customer-arow [.d1_&]:flex [.d1_&]:items-center [.d1_&]:gap-1 [.d1_&]:[padding:var(--ds-space-075)_0] [.d1_&]:[border-bottom:1px_solid_var(--line)] [.d1_&]:bg-surface [.d1_&]:flex-wrap px-4!" role="toolbar" aria-label="Location toolbar">
      <div class="menu"><button type="button" aria-haspopup="menu" aria-expanded="false">${t('Record')} ${dataListIcon('i-caret', 12)}</button><div class="mlist" role="menu"><button role="menuitem" type="button" data-geo-record-action="new">${dataListIcon('i-plus', 14)} ${t('New')}</button><button role="menuitem" type="button" data-geo-record-action="modify"${editing ? ' disabled' : ''}>${dataListIcon('i-edit', 14)} ${t('Modify')}</button><button role="menuitem" type="button" data-geo-record-action="delete"${editing ? ' disabled' : ''}>${dataListIcon('i-trash', 14)} ${t('Delete')}</button><button role="menuitem" type="button" data-geo-record-action="search">${dataListIcon('i-search', 14)} ${t('Search')}</button></div></div>
      <div class="menu"><button type="button" aria-haspopup="menu" aria-expanded="false">${t('Procedure')} ${dataListIcon('i-caret', 12)}</button><div class="mlist" role="menu"><button role="menuitem" type="button" data-geo-record-action="save"${editing ? '' : ' disabled'}>${dataListIcon('i-save', 14)} ${t('Save')}</button><button role="menuitem" type="button" data-geo-record-action="print">${dataListIcon('i-print', 14)} ${t('Print')}</button><button role="menuitem" type="button" data-geo-record-action="undo"${editing ? '' : ' disabled'}>${dataListIcon('i-undo', 14)} ${t('Undo')}</button></div></div>
      <div class="menu"><button type="button" aria-haspopup="menu" aria-expanded="false">${t('More')} ${dataListIcon('i-caret', 12)}</button><div class="mlist" role="menu"><button role="menuitem" type="button" data-geo-record-action="parameters">${dataListIcon('i-sliders', 14)} ${t('Screen Parameters')}</button><button role="menuitem" type="button" data-geo-record-action="help">${dataListIcon('i-help', 14)} ${t('Help')}</button></div></div>
    </div>
    ${recordHead({
      t,
      backHtml: `<button class="geo-back-list" type="button">${t('Geographical Structure')}</button>`,
      current: creating ? 'New' : 'All',
      title,
      titleHtml: `${row.active ? '' : `<span class="badge danger">${t('Inactive')}</span>`}<span data-geo-status-mount></span>`,
      actionsHtml: `<span class="recacts inline-flex items-center [gap:var(--ds-space-075)] flex-wrap">${actions}</span>`
    })}`
    const pageActionBar = document.querySelector('.page-action-bar')
    const actionBar = queryId('geo-record-chrome').querySelector('.arow')
    pageActionBar?.querySelector('[data-page-action-bar="geo-record"]')?.remove()
    if (actionBar && pageActionBar) {
      actionBar.dataset.pageActionBar = 'geo-record'
      actionBar.hidden = false
      pageActionBar.append(actionBar)
      pageActionBar.hidden = false
    }
    syncGeoStatus()
  }

  /* The badges follow the open record: errors on its fields, edits made since
     Modify/New (`edited`) and the confirmation of its own save (`saved`). */
  function syncGeoStatus() {
    const editing = geoState.mode !== 'view'
    recordStatus.sync(queryId('geo-record-chrome').querySelector('[data-geo-status-mount]'), {
      errorCount: root.querySelectorAll('[aria-invalid="true"]').length,
      editing,
      dirty: editing && edited,
      saved,
    })
  }

  function clearGeoFieldProblems(fieldId = '') {
    if (!fieldId || fieldId === 'geo-field-code') fieldProblem(queryId('geo-field-code'), queryId('geo-field-code-error'), '')
    if (!fieldId || fieldId === 'geo-field-name') fieldProblem(queryId('geo-field-name'), queryId('geo-field-name-error'), '')
  }

  /* The rows the list shows right now (its filter and sort). Falls back to
     every row when the open location is not among them, e.g. it was filtered
     out after opening. Position and Prev/Next both read this one order. */
  function geoRecordOrder() {
    const inView = getList().model.rowsInView()
    return inView.some(row => row.code === geoState.code) ? inView : GEO_ROWS
  }

  function syncGeoRecordPager() {
    const pager = document.querySelector('.geo-record-footer .pager')
    const input = pager?.querySelector('.pg-i')
    const total = pager?.querySelector('.tot')
    if (!pager || !input || !total) return
    const rows = geoRecordOrder()
    const position = rows.findIndex(row => row.code === geoState.code) + 1
    const creating = geoState.mode === 'create'
    // Moving to another record would drop unsaved edits, so only View mode navigates.
    const locked = geoState.mode !== 'view'
    const setPosition = value => {
      const next = Math.min(rows.length, Math.max(1, Number(value) || 1))
      geoState.code = rows[next - 1].code
      renderGeoRecord()
    }
    total.textContent = `${t('of', 'of')} ${rows.length}`
    input.max = String(rows.length)
    input.value = creating ? '' : String(position)
    input.dataset.last = input.value
    input.readOnly = locked
    pager.querySelector('.pg-f').disabled = locked || position === 1
    pager.querySelector('.pg-p').disabled = locked || position === 1
    pager.querySelector('.pg-n').disabled = locked || position === rows.length
    pager.querySelector('.pg-l').disabled = locked || position === rows.length
    pager.querySelector('.pg-f').onclick = () => setPosition(1)
    pager.querySelector('.pg-p').onclick = () => setPosition(position - 1)
    pager.querySelector('.pg-n').onclick = () => setPosition(position + 1)
    pager.querySelector('.pg-l').onclick = () => setPosition(rows.length)
    input.onchange = () => setPosition(input.value)
    queryId('geo-record-position').toggleAttribute('data-unsaved', creating)
    queryId('geo-record-position').textContent = creating
      ? t('New location', 'New location')
      : `${t('Record', 'Record')} ${position} ${t('of', 'of')} ${rows.length}`
  }

  function geoDescendantCodes(code) {
    const descendants = new Set()
    const collect = parentCode => {
      GEO_ROWS.filter(row => row.parentCode === parentCode).forEach(child => {
        descendants.add(child.code)
        collect(child.code)
      })
    }
    collect(code)
    return descendants
  }

  function renderGeoParentOptions(row, creating) {
    const select = queryId('geo-field-parent')
    const excluded = creating ? new Set() : geoDescendantCodes(row.code)
    if (!creating) excluded.add(row.code)
    const options = GEO_ROWS.filter(candidate => !excluded.has(candidate.code))
    select.innerHTML =
      '<option value="">No parent location</option>' +
      options
        .map(
          candidate =>
            `<option value="${encodeHtml(candidate.code)}"${candidate.code === row.parentCode ? ' selected' : ''}>${encodeHtml(candidate.code)} - ${encodeHtml(candidate.name)}</option>`
        )
        .join('')
  }

  const geoRecordChanged = row =>
    Boolean(row) && (
      row.name !== queryId('geo-field-name').value.trim() ||
      row.parentCode !== queryId('geo-field-parent').value ||
      row.type !== queryId('geo-field-type').value ||
      row.active !== (queryId('geo-field-status').value === 'Active') ||
      row.remarks !== queryId('geo-field-remarks').value
    )


  function saveGeoRecord() {
    const row = GEO_ROWS.find(item => item.code === geoState.code)
    if (!row) return
    const parentCode = queryId('geo-field-parent').value
    const parentRow = GEO_ROWS.find(item => item.code === parentCode)
    row.name = queryId('geo-field-name').value.trim()
    row.type = queryId('geo-field-type').value
    row.active = queryId('geo-field-status').value === 'Active'
    row.remarks = queryId('geo-field-remarks').value
    row.parentCode = parentCode
    row.parent = parentRow ? `${parentRow.code} - ${parentRow.name}` : ''
    row.level = (parentRow?.level || 0) + 1
    const cascadeLevel = current => {
      GEO_ROWS.filter(child => child.parentCode === current.code).forEach(child => {
        child.parent = `${current.code} - ${current.name}`
        child.level = current.level + 1
        cascadeLevel(child)
      })
    }
    cascadeLevel(row)
  }

  function renderGeoRecord({keepSaved = false} = {}) {
    const creating = geoState.mode === 'create'
    const editing = geoState.mode !== 'view'
    saved = keepSaved
    edited = false
    const row = creating
      ? {
          code: '',
          parentCode: geoState.code || '',
          name: '',
          level: (GEO_ROWS.find(item => item.code === geoState.code)?.level || 0) + 1,
          type: 'District',
          active: true,
          remarks: '',
        }
      : GEO_ROWS.find(item => item.code === geoState.code) || GEO_ROWS[0]
    if (!creating) geoState.code = row.code
    renderGeoRecordChrome(row)
    renderGeoTree()
    syncGeoHierarchyView()
    syncGeoTreePanelToggle()
    queryId('geo-field-code').value = row.code
    queryId('geo-field-code').readOnly = !creating
    renderGeoParentOptions(row, creating)
    queryId('geo-field-name').value = row.name
    queryId('geo-field-level').value = row.level
    queryId('geo-field-type').value = row.type
    queryId('geo-field-status').value = row.active ? 'Active' : 'Inactive'
    queryId('geo-field-remarks').value = row.remarks
    queryId('geo-field-name').readOnly = !editing
    queryId('geo-field-parent').disabled = !editing
    queryId('geo-parent-picker-trigger').disabled = !editing
    queryId('geo-field-type').disabled = !editing
    queryId('geo-field-status').disabled = !editing
    queryId('geo-field-remarks').readOnly = !editing
    const note = queryId('geo-footer-note')
    if (note) {
      const message = creating
        ? t('New location. Save when complete.')
        : editing
          ? t('Editing location. Save or Undo your changes.')
          : t('Saved location. Choose Modify to edit.')
      note.querySelector('[data-geo-note]').textContent = message
    }
    root.querySelectorAll('[data-i18n]').forEach(node => {node.textContent = t(node.dataset.i18n)})
    root.querySelectorAll('[data-i18n-placeholder]').forEach(node => {node.placeholder = t(node.dataset.i18nPlaceholder)})
    root.querySelectorAll('[data-i18n-aria-label]').forEach(node => {node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel))})
    root.querySelectorAll('[data-i18n-title]').forEach(node => {node.title = t(node.dataset.i18nTitle)})
    syncGeoRecordPager()
    syncGeoFlowNodeDialog()
  }

  function openGeoRecord(code, mode = 'view') {
    geoState.code = code || GEO_ROWS[0]?.code || ''
    geoState.mode = mode
    let parentCode = GEO_ROWS.find(row => row.code === geoState.code)?.parentCode
    while (parentCode) {
      geoState.expanded.add(parentCode)
      parentCode = GEO_ROWS.find(row => row.code === parentCode)?.parentCode
    }
    showContentView('geo-record')
    renderGeoRecord()
  }

  queryId('geo-parent-picker-trigger').addEventListener(
    'click',
    () => {
      openGeoParentPicker()
    },
    {signal: pageAbort.signal}
  )

  const geoHierarchyMediaQuery = window.matchMedia(maxWidthQuery('legacy1200'))

  geoHierarchyMediaQuery.addEventListener(
    'change',
    event => {
      if (!event.matches) closeGeoHierarchyDialog()
      syncGeoTreePanelToggle()
    },
    {signal: pageAbort.signal}
  )

  queryId('geo-tree').addEventListener(
    'click',
    event => {
      const node = event.target.closest('[data-geo-node]')
      if (node) selectGeoTreeNode(node)
    },
    {signal: pageAbort.signal}
  )
  queryId('geo-tree').addEventListener('keydown', event => handleGeoTreeKey(event), {signal: pageAbort.signal})
  queryId('geo-tree').addEventListener(
    'focusin',
    event => {
      const node = event.target.closest('[data-geo-node]')
      if (node) setGeoTreeTabStop(node.dataset.geoNode)
    },
    {signal: pageAbort.signal}
  )
  queryId('geo-tree').addEventListener(
    'focusout',
    event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setGeoTreeTabStop()
    },
    {signal: pageAbort.signal}
  )

  queryId('geo-field-parent').addEventListener(
    'change',
    event => {
      const parentCode = event.target.value
      const parentRow = GEO_ROWS.find(item => item.code === parentCode)
      queryId('geo-field-level').value = (parentRow?.level || 0) + 1
    },
    {signal: pageAbort.signal}
  )

  // Any edit to a record field counts as a change and corrects its own message.
  const geoEditFieldIds = ['geo-field-code', 'geo-field-name', 'geo-field-parent', 'geo-field-type', 'geo-field-status', 'geo-field-remarks']
  function markGeoEdited(event) {
    if (geoState.mode === 'view' || !geoEditFieldIds.includes(event.target.id)) return
    if (event.target.id === 'geo-field-code' || event.target.id === 'geo-field-name') clearGeoFieldProblems(event.target.id)
    edited = true
    syncGeoStatus()
  }
  root.addEventListener('input', markGeoEdited, {signal: pageAbort.signal})
  root.addEventListener('change', markGeoEdited, {signal: pageAbort.signal})

  document.addEventListener(
    'keydown',
    event => {
      const view = event.target.closest?.('#geo-hierarchy-panel [data-geo-view]')
      const target = view && nextTab(view, event.key)
      if (!target) return
      event.preventDefault()
      setGeoHierarchyView(target.dataset.geoView, {focusFlow: false})
      target.focus()
    },
    {signal: pageAbort.signal}
  )

  document.addEventListener(
    'click',
    event => {
      if (!event.target.closest('#geo-hierarchy-panel')) return
      const view = event.target.closest('[data-geo-view]')
      if (view) {
        setGeoHierarchyView(view.dataset.geoView)
        return
      }
      if (event.target.closest('[data-geo-expand-all]')) {
        GEO_ROWS.filter(row => GEO_ROWS.some(child => child.parentCode === row.code)).forEach(row =>
          geoState.expanded.add(row.code)
        )
        renderGeoTree()
        return
      }
      if (event.target.closest('[data-geo-collapse-all]')) {
        geoState.expanded.clear()
        renderGeoTree()
        return
      }
      const zoom = event.target.closest('[data-geo-flow-zoom]')
      if (zoom) {
        setGeoFlowScale(geoState.flowScale + (zoom.dataset.geoFlowZoom === 'in' ? 0.1 : -0.1))
        return
      }
      // Fit and Center sit in the "…" menu on a phone: close it and give focus back to its button.
      const closeFlowMenu = () => {
        const menu = event.target.closest('.geo-flow-more')
        if (!menu) return
        menu.removeAttribute('open')
        menu.querySelector('summary')?.focus()
      }
      if (event.target.closest('[data-geo-flow-fit]')) {
        fitGeoFlow()
        closeFlowMenu()
        return
      }
      if (event.target.closest('[data-geo-flow-center]')) {
        centerGeoFlow()
        closeFlowMenu()
        return
      }
      if (event.target.closest('[data-geo-flow-fullscreen]')) {
        toggleGeoFlowFullscreen()
        return
      }
      if (event.target.closest('[data-geo-flow-unfocus]')) {
        geoState.flowFocusCode = ''
        renderGeoFlow()
        fitGeoFlow()
        return
      }
      const nodeAction = event.target.closest('#geo-flow-pane [data-geo-flow-node-action]')
      if (nodeAction) {
        const code = nodeAction.dataset.geoNodeTarget
        const action = nodeAction.dataset.geoFlowNodeAction
        if (action === 'focus') {
          geoState.flowFocusCode = geoState.flowFocusCode === code ? '' : code
          renderGeoFlow()
          // Focusing (or returning to the full tree) changes the
          // canvas's content size and layout entirely -- re-fit and
          // re-center the scroll instead of leaving the viewport
          // wherever it happened to be scrolled before, which could
          // now be pointing at empty space outside the new content.
          fitGeoFlow()
          return
        }
        if (action === 'delete') {
          openGeoDeleteTreeConfirm(code)
          return
        }
        // 'new' and 'modify'. In fullscreen the flow canvas covers the viewport,
        // so the record also opens in the node dialog, where it can be reached.
        const mode = action === 'new' ? 'create' : 'edit'
        const wasFullscreen = isGeoFlowFullscreen()
        const showDetails = () => {
          if (wasFullscreen) openGeoFlowNodeDialog()
          return true
        }
        // Modify on the record already being edited keeps what was typed.
        if (mode === 'edit' && geoState.mode === 'edit' && code === geoState.code) showDetails()
        else
          leaveRecord(() => {
            openGeoRecord(code, mode)
            return showDetails()
          })
        return
      }
      const flowNode = event.target.closest('#geo-flow-pane [data-geo-node]')
      if (flowNode) {
        const openDetails = selected => {
          if (selected && isGeoFlowFullscreen()) openGeoFlowNodeDialog()
        }
        // A pending confirm comes first: the details dialog would cover it.
        const selected = selectGeoTreeNode(flowNode)
        if (selected === true) openDetails(selected)
        else selected.then(openDetails)
      }
    },
    {signal: pageAbort.signal}
  )

  const geoFlowNodeScrim = document.getElementById('geo-flow-node-scrim')
  let geoFlowNodeOpen = false
  let geoFlowNodeDetailHome = null
  // Right-click (or Shift+F10) on a node of the flow: the four buttons of its
  // hover toolbar, which the node carries all the time.
  const GEO_NODE_MENU = [
    ['modify', 'Modify', 'i-edit'],
    ['focus', 'Focus this tree', 'i-target'],
    ['new', 'New child location', 'i-plus'],
    ['delete', 'Delete this tree', 'i-trash'],
  ]
  const geoNodeButton = (group, action) => group.querySelector(`[data-geo-flow-node-action="${action}"]`)
  // The flow moves into the hierarchy dialog on a narrow screen, outside `root`,
  // so the menu listens on the document and keeps to the flow's nodes.
  bindContextMenu({
    root: document,
    target: '#geo-flow-pane .geo-flow-node-group',
    signal: pageAbort.signal,
    items: group =>
      GEO_NODE_MENU.filter(([action]) => geoNodeButton(group, action)).map(([action, label, iconName]) => ({
        id: action,
        label: t(action === 'focus' && geoNodeButton(group, action).getAttribute('aria-pressed') === 'true' ? 'Showing only this tree' : label),
        icon: iconName,
        danger: action === 'delete',
      })),
    onPick: (action, group) => geoNodeButton(group, action)?.click(),
  })

  let geoFlowNodeTitleHome = null
  let geoFlowNodeActionsHome = null

  function syncGeoFlowNodeDialog() {
    if (!geoFlowNodeOpen) return
    const detailMount = document.getElementById('geo-flow-node-mount')
    const titleMount = document.getElementById('geo-flow-node-title-mount')
    const actionsMount = document.getElementById('geo-flow-node-actions-mount')
    const card = document.querySelector('.geo-detail-card')
    const title = queryId('geo-record-chrome').querySelector('.tline')
    const actions = queryId('geo-record-chrome').querySelector('.recacts')
    // Every renderGeoRecord() rebuilds #geo-record-chrome from scratch, so the
    // title/actions nodes it just created always start back in the chrome --
    // re-pull them into the dialog's mounts each time, remembering where they
    // came from so closeGeoFlowNodeDialog() can put them back.
    if (card && detailMount && !detailMount.contains(card)) {
      geoFlowNodeDetailHome = geoFlowNodeDetailHome || {
        parent: card.parentElement,
        next: card.nextSibling,
      }
      detailMount.appendChild(card)
    }
    if (title && titleMount) {
      geoFlowNodeTitleHome = {parent: title.parentElement, next: title.nextSibling}
      titleMount.replaceChildren(title)
    }
    if (actions && actionsMount) {
      geoFlowNodeActionsHome = {parent: actions.parentElement, next: actions.nextSibling}
      actionsMount.replaceChildren(actions)
    }
  }

  function openGeoFlowNodeDialog() {
    geoFlowNodeOpen = true
    syncGeoFlowNodeDialog()
    geoFlowNodeScrim.classList.add('open')
    trapFocus(geoFlowNodeScrim.querySelector('.dlg'))
    const primary = geoFlowNodeScrim.querySelector(
      '[data-geo-record-action="modify"], [data-geo-record-action="save"]'
    )
    primary?.focus()
  }

  function closeGeoFlowNodeDialog() {
    geoFlowNodeOpen = false
    const card = document.getElementById('geo-flow-node-mount')?.firstElementChild
    if (card && geoFlowNodeDetailHome) {
      geoFlowNodeDetailHome.parent.insertBefore(card, geoFlowNodeDetailHome.next)
    }
    geoFlowNodeDetailHome = null
    const title = document.getElementById('geo-flow-node-title-mount')?.firstElementChild
    if (title && geoFlowNodeTitleHome) {
      geoFlowNodeTitleHome.parent.insertBefore(title, geoFlowNodeTitleHome.next)
    }
    geoFlowNodeTitleHome = null
    const actions = document.getElementById('geo-flow-node-actions-mount')?.firstElementChild
    if (actions && geoFlowNodeActionsHome) {
      geoFlowNodeActionsHome.parent.insertBefore(actions, geoFlowNodeActionsHome.next)
    }
    geoFlowNodeActionsHome = null
    geoFlowNodeScrim.classList.remove('open')
    releaseFocus()
    if (geoState.mode !== 'view') {
      geoState.mode = 'view'
      renderGeoRecord()
    }
  }

  geoFlowNodeScrim.addEventListener(
    'click',
    event => {
      if (event.target === geoFlowNodeScrim || event.target.closest('.geo-flow-node-close')) {
        closeGeoFlowNodeDialog()
        return
      }
      handleGeoRecordAction(event)
    },
    {signal: pageAbort.signal}
  )

  const geoDeleteTreeScrim = document.getElementById('geo-delete-tree-scrim')
  let geoDeleteTreeCode = ''

  function openGeoDeleteTreeConfirm(code) {
    const row = GEO_ROWS.find(item => item.code === code)
    if (!row) return
    geoDeleteTreeCode = code
    const affected = geoFlowLineageCodes(code)
    queryId('geo-delete-tree-name').textContent = `${row.code} - ${row.name}`
    queryId('geo-delete-tree-count').textContent = String(affected.size)
    queryId('geo-delete-tree-code').textContent = row.code
    const input = queryId('geo-delete-tree-confirm-input')
    input.value = ''
    queryId('geo-delete-tree-confirm').disabled = true
    geoDeleteTreeScrim.classList.add('open')
    trapFocus(geoDeleteTreeScrim.querySelector('.dlg'))
    input.focus()
  }

  function closeGeoDeleteTreeConfirm() {
    geoDeleteTreeCode = ''
    geoDeleteTreeScrim.classList.remove('open')
    releaseFocus()
  }

  // Real removal (splice, not a soft-delete flag): GEO_ROWS is this
  // prototype's complete in-memory geo dataset. Pagers read its actual
  // length, so shrinking the array makes a deleted tree disappear from
  // every GEO_ROWS consumer (list, pickers, tree, flow) by construction.
  function deleteGeoTree(code) {
    const codes = geoFlowLineageCodes(code)
    const removedCount = codes.size
    for (let i = GEO_ROWS.length - 1; i >= 0; i -= 1) {
      if (codes.has(GEO_ROWS[i].code)) GEO_ROWS.splice(i, 1)
    }
    geoState.expanded.forEach(expandedCode => {
      if (codes.has(expandedCode)) geoState.expanded.delete(expandedCode)
    })
    if (geoState.flowFocusCode && codes.has(geoState.flowFocusCode)) geoState.flowFocusCode = ''
    if (codes.has(geoState.code)) geoState.code = GEO_ROWS[0]?.code || ''
    return removedCount
  }

  geoDeleteTreeScrim.addEventListener(
    'click',
    event => {
      if (event.target === geoDeleteTreeScrim || event.target.closest('.geo-delete-tree-close')) {
        closeGeoDeleteTreeConfirm()
        return
      }
      if (event.target.closest('#geo-delete-tree-confirm')) {
        const code = geoDeleteTreeCode
        const removedCount = deleteGeoTree(code)
        closeGeoDeleteTreeConfirm()
        if (geoFlowNodeOpen) closeGeoFlowNodeDialog()
        if (GEO_ROWS.length) {
          renderGeoRecord()
          if (geoState.hierarchyView === 'flow') fitGeoFlow()
        } else {
          // No locations left: there is no record to show, so go back to the list.
          showContentView('geo-list')
        }
        toast({
          tone: 'ok',
          title: 'Location tree deleted',
          body: uiLocale.t("{v0} location{v1} removed.").replace('{v0}', () => uiLocale.t(String(removedCount))).replace('{v1}', () => uiLocale.t(String(removedCount === 1 ? '' : 's'))),
        })
      }
    },
    {signal: pageAbort.signal}
  )

  queryId('geo-delete-tree-confirm-input').addEventListener(
    'input',
    event => {
      const row = GEO_ROWS.find(item => item.code === geoDeleteTreeCode)
      queryId('geo-delete-tree-confirm').disabled = !row || event.target.value.trim() !== row.code
    },
    {signal: pageAbort.signal}
  )

  queryId('geo-tree-search').addEventListener(
    'input',
    event => {
      geoState.treeQuery = event.target.value
      renderGeoTree()
    },
    {signal: pageAbort.signal}
  )

  document.querySelector('[data-geo-tree-collapse]').addEventListener(
    'click',
    event => {
      toggleGeoTreePanel(event.currentTarget)
    },
    {signal: pageAbort.signal}
  )

  document.querySelector('.geo-tree-refresh').addEventListener(
    'click',
    () =>
      leaveRecord(() => {
        renderGeoRecord()
        toast({tone: 'ok', title: 'Geographical Structure refreshed'})
        return true
      }),
    {signal: pageAbort.signal}
  )

  function handleGeoRecordAction(event) {
    const action = event.target.closest('[data-geo-record-action]')?.dataset.geoRecordAction
    if (!action) return false
    if (action === 'modify') {
      geoState.mode = 'edit'
      renderGeoRecord()
    } else if (action === 'new') openNewDataListRecord('geo')
    else if (action === 'save') {
        if (geoState.mode === 'create') {
          const code = queryId('geo-field-code').value.trim()
          const name = queryId('geo-field-name').value.trim()
          const codeInput = queryId('geo-field-code')
          const nameInput = queryId('geo-field-name')
          const codeError = queryId('geo-field-code-error')
          const nameError = queryId('geo-field-name-error')
          const duplicate = GEO_ROWS.some(row => row.code === code)
          const codeMessage = !code ? t('Location Code is required.') : duplicate ? t('Location Code must be unique.') : ''
          const nameMessage = !name ? t('Location Name is required.') : ''
          fieldProblem(codeInput, codeError, codeMessage)
          fieldProblem(nameInput, nameError, nameMessage)
          if (codeMessage || nameMessage) {
            if (codeMessage) codeInput.focus()
            else nameInput.focus()
            syncGeoStatus()
            return true
          }
          GEO_ROWS.push({code, name, parentCode: '', parent: '', level: 1, type: '', active: true, remarks: ''})
          geoState.code = code
        } else {
          const nameInput = queryId('geo-field-name')
          const nameError = queryId('geo-field-name-error')
          const nameMessage = nameInput.value.trim() ? '' : t('Location Name is required.')
          fieldProblem(nameInput, nameError, nameMessage)
          if (nameMessage) {
            nameInput.focus()
            syncGeoStatus()
            return true
          }
        }
      const changed = geoState.mode === 'create' || geoRecordChanged(GEO_ROWS.find(item => item.code === geoState.code))
      clearGeoFieldProblems()
      saved = true
      saveGeoRecord()
      geoState.mode = 'view'
      renderGeoRecord({keepSaved: true})
      toast({tone: 'ok', title: 'Location saved'})
      if (saveWaveEligible({saved: true, changed})) {
        const body = queryId('geo-field-code').closest('section')
        completionWave?.play({}, body, () => recordSaveWave(body))
      }
    } else if (action === 'first-error') {
      root.querySelector('[aria-invalid="true"]')?.focus()
    } else if (action === 'undo') {
      clearGeoFieldProblems()
      geoState.mode = 'view'
      renderGeoRecord()
      toast({tone: 'ok', title: 'Changes discarded'})
    } else if (action === 'print') openPrintSettings(`Location ${geoState.code}`)
    else if (action === 'search') openAdvancedSearch('geo')
    else if (action === 'parameters') openScreenParameters?.()
    else if (action === 'change-status') {
      const row = GEO_ROWS.find(item => item.code === geoState.code)
      if (row) {
        openGeoStatusDialog?.(row, {
          onDone: () => renderGeoRecord(),
        })
      }
    } else
      toast({
        tone: 'info',
        title: uiLocale.t("{v0} is ready for integration").replace('{v0}', () => uiLocale.t(String(action[0].toUpperCase() + action.slice(1)))),
        body: 'This prototype stops before that screen.',
      })
    return true
  }

  /* Bound to `document`, not the chrome element itself: renderGeoRecordChrome
     moves `.arow` out to the shared `.page-action-bar` after every render
     (main.js's shell wiring), which takes its buttons out of the chrome's
     own subtree — a listener on the chrome element would stop seeing clicks
     on Modify/Save/Delete/Screen Parameters/etc. the moment that happens.
     handleGeoRecordAction already delegates on the `[data-geo-record-action]`
     attribute rather than assuming DOM position, so listening on `document`
     costs nothing and matches invoice's own .arow menu (operations.js's
     `[data-act]` document listeners). */
  document.addEventListener(
    'click',
    event => {
      if (root.hidden) return
      if (event.target.closest('.geo-back-list')) {
        if (geoHierarchyScrim.classList.contains('open')) closeGeoHierarchyDialog()
        showContentView('geo-list')
        renderGeoList()
        return
      }
      handleGeoRecordAction(event)
    },
    {signal: pageAbort.signal}
  )
  const {
    dispose: disposeHierarchy,
    geoLocationIcon,
    geoTreeRowMatches,
    renderGeoTreeBranch,
    renderGeoTree,
    layoutGeoFlowPositions,
    geoFlowLineageCodes,
    renderGeoFlow,
    syncGeoHierarchyView,
    selectGeoTreeNode,
    setGeoTreeTabStop,
    handleGeoTreeKey,
    toggleGeoTreePanel,
    syncGeoTreePanelToggle,
    setGeoHierarchyView,
    setGeoFlowScale,
    fitGeoFlow,
    centerGeoFlow,
    isGeoFlowFullscreen,
    toggleGeoFlowFullscreen,
  } = createGeographyHierarchy({
    geoState,
    leaveRecord,
    queryId,
    dataListIcon,
    geoHierarchyMediaQuery,
    renderGeoRecord,
    openGeoHierarchyDialog: (...args) => openGeoHierarchyDialog(...args),
  })
  const {
    dispose: disposePickers,
    renderGeoParentPickerBranch,
    renderGeoParentPickerTree,
    renderGeoParentPickerFlow,
    setGeoParentPickerView,
    openGeoHierarchyDialog,
    closeGeoHierarchyDialog,
    openGeoParentPicker,
    closeGeoParentPicker,
    chooseGeoParent,
  } = createGeographyPickers({
    queryId,
    dataListIcon,
    geoLocationIcon,
    layoutGeoFlowPositions,
    geoFlowLineageCodes,
    geoDescendantCodes,
    geoParentPickerScrim,
    geoHierarchyScrim,
    trapFocus,
    releaseFocus,
  })
  enableFlowPan('geo-flow-viewport')
  enableFlowPan('geo-parent-picker-flow-viewport')
  const listRoot = document.querySelector('.geo-list-view')
  const listCanvas = document.getElementById('geo-list-canvas')
  const listFooter = document.getElementById('geo-list-fnav')
  const listPage = {
    id: 'geo-list',
    roots: [listRoot],
    activate() {
      getList().activate({root: listCanvas, footer: listFooter})
    },
    deactivate() {
      getList().deactivate()
    },
    dispose() {
      getList().dispose()
    },
  }
  const recordPage = {
    id: 'geo-record',
    roots: [root],
    activate: renderGeoRecord,
    deactivate() {
      closeGeoParentPicker()
      closeGeoHierarchyDialog()
    },
    dispose() {
      pageAbort.abort()
      disposeHierarchy()
      disposePickers()
    },
  }
  return {
    listPage,
    recordPage,
    isEditing: () => geoState.mode !== 'view',
    dispose: () => pageAbort.abort(),
    renderGeoRecord,
    canKeyboardSave: () => geoState.mode === 'create' || (geoState.mode === 'edit' && geoRecordChanged(GEO_ROWS.find(row => row.code === geoState.code))),
    openGeoRecord,
    closeGeoParentPicker,
    closeGeoHierarchyDialog,
  }
}
