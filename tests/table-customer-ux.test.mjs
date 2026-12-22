import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {
  renderDataListFilterButtons,
  renderDataListSelectionActions,
  renderDataListToolbar,
  renderDataListViewMenu,
} from '../concepts/app/components/data-list/list.js'
import {applyDataListToolbarCommand} from '../concepts/app/components/data-list/actions.js'
import {renderDataListGroupTrigger} from '../concepts/app/components/data-list/statistics.js'
import {DATA_LIST_VALID_VIEWS} from '../concepts/app/components/data-list/model.js'

const deps = {
  t: value => value,
  dataListIcon: icon => `<svg data-icon="${icon}"></svg>`,
  encodeHtml: value => String(value),
}

test('shared selection actions show only commands eligible for selected rows', () => {
  const config = {
    key: 'id',
    rows: [],
    selectionActions: [
      {command: 'mark-read', label: 'Mark as read', icon: 'i-check', eligible: row => row.unread},
      {command: 'mark-unread', label: 'Mark as unread', icon: 'i-bell', eligible: row => !row.unread},
    ],
  }
  const state = {
    sourceRows: [{id: 'unread', unread: true}, {id: 'read', unread: false}],
    selected: new Set(['unread']),
  }
  const render = () => renderDataListSelectionActions(config, state, deps)

  assert.match(render(), /data-list-action="mark-read"/)
  assert.doesNotMatch(render(), /data-list-action="mark-unread"/)

  state.selected = new Set(['read'])
  assert.doesNotMatch(render(), /data-list-action="mark-read"/)
  assert.match(render(), /data-list-action="mark-unread"/)

  state.selected = new Set(['unread', 'read'])
  assert.match(render(), /data-list-action="mark-read"/)
  assert.match(render(), /data-list-action="mark-unread"/)
})

test('shared toolbar command dispatches custom selection actions with eligible keys only', () => {
  const config = {
    key: 'id',
    rows: [],
    selectionActions: [
      {command: 'mark-read', label: 'Mark as read', icon: 'i-check', eligible: row => row.unread},
      {command: 'mark-unread', label: 'Mark as unread', icon: 'i-bell', eligible: row => !row.unread},
    ],
  }
  const state = {
    sourceRows: [
      {id: 'u1', unread: true},
      {id: 'r1', unread: false},
      {id: 'u2', unread: true},
    ],
    selected: new Set(['u1', 'r1', 'u2']),
  }
  const calls = []
  const actions = {
    run: (command, keys) => {
      calls.push({command, keys})
      return true
    },
  }

  assert.equal(applyDataListToolbarCommand('notifications', 'mark-read', 'u1', state, config, {actions}), true)
  assert.deepEqual(calls, [{command: 'mark-read', keys: ['u1', 'u2']}])

  assert.equal(applyDataListToolbarCommand('notifications', 'mark-unread', 'u1', state, config, {actions}), true)
  assert.deepEqual(calls[1], {command: 'mark-unread', keys: ['r1']})

  state.selected = new Set(['r1'])
  assert.equal(applyDataListToolbarCommand('notifications', 'mark-read', 'r1', state, config, {actions}), false)
  assert.equal(calls.length, 2)
  assert.equal(applyDataListToolbarCommand('notifications', 'unknown', 'r1', state, config, {actions}), false)
})

test('selection actions use selected rows even when a filter hides them', () => {
  const config = {
    key: 'id',
    rows: [{id: 'notice', unread: false}],
    selectionActions: [
      {command: 'mark-read', label: 'Mark as read', icon: 'i-check', eligible: row => row.unread},
      {command: 'mark-unread', label: 'Mark as unread', icon: 'i-bell', eligible: row => !row.unread},
    ],
  }
  const state = {sourceRows: [], selected: new Set(['notice'])}

  const html = renderDataListSelectionActions(config, state, deps)
  assert.match(html, /data-list-action="mark-unread"/)
  assert.doesNotMatch(html, /data-list-action="mark-read"/)
})

test('saved filters show five direct choices and an inline overflow submenu', () => {
  const html = renderDataListFilterButtons(
    {filters: []},
    {
      filter: 'all',
      activeCustomFilterId: '',
      customFilters: Array.from({length: 6}, (_, index) => ({
        id: `filter-${index + 1}`,
        name: `Saved filter ${index + 1}`,
      })),
    },
    deps
  )

  const mainMenu = html.slice(0, html.indexOf('data-list-custom-filter-overflow'))
  assert.equal((mainMenu.match(/data-list-custom-filter-apply/g) || []).length, 5)
  assert.match(html, /data-list-custom-filter-overflow/)
  assert.match(html, /More filters…/)
  assert.match(html, /Saved filter 6/)
})

test('table controls hide print and charts, and offer Kanban only where a context supports it', () => {
  const state = {
    view: 'list',
    filter: 'all',
    activeCustomFilterId: '',
    customFilters: [],
    fieldFilters: [],
    advanced: false,
    selected: new Set(),
    chartVisible: false,
    layoutDirty: false,
    filterMode: 'inline',
    search: '',
    groupBy: [],
    hiddenColumns: new Set(),
    columnOrder: [],
  }
  const config = {
    label: 'Invoices',
    filters: [{key: 'all', icon: 'i-filter', label: 'All'}],
    filterFields: [],
    columns: [],
    supportsKanban: true,
  }
  const toolbar = renderDataListToolbar('invoice', config, state, {
    ...deps,
    renderDataListGroupTrigger: () => '',
  })

  assert.match(toolbar, /data-list-action="print"[^>]* hidden/)
  assert.match(toolbar, /data-list-action="chart"[^>]* hidden/)
  const invoiceMenu = renderDataListViewMenu('invoice', config, state, deps)
  assert.match(invoiceMenu, /data-list-view="kanban"/)
  assert.doesNotMatch(invoiceMenu, /data-list-view="kanban"[^>]* hidden/)
  const listOnlyMenu = renderDataListViewMenu('invoice', {...config, supportsKanban: false}, state, deps)
  assert.doesNotMatch(listOnlyMenu, /data-list-view="kanban"/)
  // A list-only context (no second view) must not be offered views it
  // cannot render: the menu is only rendered when the context declares
  // more than one entry in DATA_LIST_VALID_VIEWS, and its options are
  // filtered to that list.
  assert.deepEqual(DATA_LIST_VALID_VIEWS.screenParameters, ['list'])
  assert.deepEqual(DATA_LIST_VALID_VIEWS.journal, ['list', 'responsive'])
  const journalMenu = renderDataListViewMenu('journal', config, state, deps)
  assert.match(journalMenu, /data-list-view="responsive"/)
  assert.doesNotMatch(journalMenu, /data-list-view="cards"/)
  assert.doesNotMatch(journalMenu, /data-list-view="adaptive"/)
})

test('group-by choices use labels without decorative icons', () => {
  const html = renderDataListGroupTrigger(
    {columns: [{key: 'status', label: 'Status'}]},
    {groupBy: []},
    deps
  )

  const choices = html.slice(html.indexOf('</summary>'))
  assert.match(html, /data-list-group-menu[^>]*>.*data-icon="i-grid"/s)
  assert.doesNotMatch(choices, /data-icon="i-grid"/)
})

test('appearance offers density, card style, input style, and interface-scale presets', async () => {
  const [dialog, controls, baseStyles, frameStyles, shellStyles, shell] = await Promise.all([
    readFile(new URL('../concepts/app/pages/profile/sections.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/appearance.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/styles/tailwind/base.css', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/prototype/controls.css', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/styles/tailwind/shell.css', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/shell.js', import.meta.url), 'utf8'),
  ])

  assert.doesNotMatch(dialog, /data-appearance-density="comfortable"/)
  assert.match(dialog, /data-appearance-card-style="fieldset"/)
  assert.match(dialog, /data-appearance-input-style="floated"/)
  assert.match(dialog, /type="range"[^>]*id="appearance-interface-scale"/)
  assert.match(dialog, /min="0"[^>]*max="3"[^>]*step="1"/)
  assert.match(dialog, /appearance-scale-value/)
  assert.equal((dialog.match(/data-appearance-scale-tick/g) || []).length, 4)
  assert.match(dialog, /appearance-density-grid grid \[grid-template-columns:repeat\(2,_1fr\)\]/)
  for (const group of ['theme', 'accent', 'typography', 'scale', 'layout', 'density', 'card-style', 'input-style']) {
    assert.match(dialog, new RegExp(`appearance-group-${group}`))
  }
  const layoutAndDensity = dialog.slice(dialog.indexOf('appearance-group-layout'))
  for (const description of [
    'Content fills the screen',
    'Content is width-limited',
    'Comfortable spacing',
    'Tighter rows &amp; controls',
    'More room around rows &amp; controls',
  ]) {
    assert.doesNotMatch(layoutAndDensity, new RegExp(description))
  }
  assert.match(controls, /--ui-scale/)
  assert.match(controls, /appearance-interface-scale/)
  assert.match(controls, /const scaleOptions = \['90', '100', '110', '125'\]/)
  assert.doesNotMatch(baseStyles, /body\s*\{[^}]*zoom:/s)
  assert.match(frameStyles, /\.frame\s*\{[^}]*zoom:\s*var\(--ui-scale, 1\)/s)
  assert.match(shellStyles, /\.appearance-group-theme\s*\{\s*order: 1/)
  assert.match(shellStyles, /\.dscrim \.dlg\s*\{[^}]*zoom:\s*var\(--ui-scale, 1\)/s)
  assert.match(shellStyles, /\.dhd\s*\{[^}]*background:\s*var\(--line-2\)/s)
  assert.match(
    shellStyles,
    /customer-modal-header,[^}]*customer-unit-drawer-header,[^}]*\.drhd[^}]*background:\s*var\(--line-2\)/s
  )
  assert.doesNotMatch(shellStyles, /body\.layout-boxed \.frame/)
  assert.match(shell, /page-content flex min-h-0 flex-1 flex-col px-4/)
  assert.match(shellStyles, /body\.layout-boxed \.page-content\s*\{[^}]*padding-inline:[^;}]*1296px/s)
  assert.doesNotMatch(shellStyles, /body\.layout-boxed :is\(\.arow, \.phead, \.canvas, \.fnav\)/)
  assert.match(shellStyles, /\.lp-body\s*\{[^}]*max-width:\s*960px/s)
  assert.doesNotMatch(shellStyles, /body:not\(\.layout-boxed\) \.lp-body/)
  assert.match(shellStyles, /body\.density-comfortable \.lp-body/)
  assert.match(shellStyles, /body\.density-comfortable \.d1 \.arow/)
  assert.match(controls, /applyDensity\(document\.getElementById\('density'\)\.value\)/)
  assert.match(
    controls,
    /applyContentLayout\(document\.getElementById\('content-layout'\)\.value\)/
  )
})

test('launchpad availability is a shared persistent appearance preference', async () => {
  const [dialog, appearance, prototypeControls, home, sidebar, menus, shell] = await Promise.all([
    readFile(new URL('../concepts/app/pages/profile/sections.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/appearance.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/prototype/controls.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/pages/home/home.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/sidebar.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/menus.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/shell.js', import.meta.url), 'utf8'),
  ])

  assert.match(dialog, /id="appearance-launchpad"/)
  assert.match(dialog, /Show App Launchpad/)
  assert.match(appearance, /appearanceLaunchpad/)
  assert.match(appearance, /getElementById\('launchpad'\)/)
  assert.match(prototypeControls, /'launchpad'/)
  assert.match(home, /getLaunchpadEnabled/)
  assert.match(home, /if \(!getLaunchpadEnabled\(\)\) return false/)
  assert.match(sidebar, /getLaunchpadEnabled/)
  assert.match(menus, /getLaunchpadEnabled/)
  assert.match(shell, /getLaunchpadEnabled/)
})

test('boxed content owns list views through the shared page canvas', async () => {
  const [contentHost, main, shell, shellStyles] = await Promise.all([
    readFile(new URL('../concepts/app/shell/content.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/shell.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/styles/tailwind/shell.css', import.meta.url), 'utf8'),
  ])

  assert.match(contentHost, /const content = document\.querySelector\('\.page-content'\)/)
  assert.match(main, /recordRoots: \[\.\.\.document\.querySelector\('\.page-content'\)\.children\]/)
  assert.match(shell, /pageFooter\.className = 'page-footer'/)
  assert.match(shell, /pageFooter\.append\(footer\)/)
  assert.match(shell, /pageActionBar\.className = 'page-action-bar'/)
  assert.match(shell, /pageActionBar\.append\(actionBar\)/)
  assert.match(contentHost, /document\.querySelectorAll\('\.page-footer \[data-page-footer\]'\)/)
  assert.match(
    contentHost,
    /document\.querySelectorAll\('\.page-action-bar \[data-page-action-bar\]'\)/
  )
  assert.match(shellStyles, /\.page-footer\s*\{[^}]*width:\s*100%/s)
  assert.match(shellStyles, /body\.layout-boxed \.page-footer \.fnav\s*\{[^}]*max-width:\s*1296px/s)
  assert.match(shellStyles, /\.page-action-bar\s*\{[^}]*width:\s*100%/s)
  assert.match(
    shellStyles,
    /body\.layout-boxed \.page-action-bar \.arow\s*\{[^}]*max-width:\s*1296px/s
  )
})

test('operation-unit drawers retain their primary and nested widths', async () => {
  const dialogs = await readFile(
    new URL('../concepts/app/pages/customers/dialogs.html', import.meta.url),
    'utf8'
  )
  const shellStyles = await readFile(
    new URL('../concepts/app/styles/tailwind/shell.css', import.meta.url),
    'utf8'
  )

  const primaryDrawer = dialogs.match(/class="customer-unit-drawer drawer-w-extended[^\n]+"/)[0]
  const nestedDrawer = dialogs.match(
    /class="customer-unit-drawer customer-nested-unit-drawer drawer-w-wide[^\n]+"/
  )[0]
  assert.doesNotMatch(primaryDrawer, /\bw-full\b/)
  assert.doesNotMatch(nestedDrawer, /\bw-full\b/)
  assert.match(shellStyles, /\.drawer-w-extended\s*\{\s*width:\s*95vw;/)
  assert.match(shellStyles, /\.drawer-w-wide\s*\{\s*width:\s*600px;/)
  assert.match(
    shellStyles,
    /@media \(width < theme\(--breakpoint-xs\)\)\s*\{\s*\.customer-unit-drawer\s*\{\s*width:\s*100%;/
  )
})

test('global search defaults to screens-only mode while retaining other search implementations', async () => {
  const search = await readFile(new URL('../concepts/app/shell/search.js', import.meta.url), 'utf8')

  assert.match(search, /const openSearch = \(screensOnly = true, scope(?:, \{focus = true\} = \{\})?\)/)
  assert.match(search, /sScope = scope \?\? \(screensOnly \? 'screens' : 'all'\)/)
  assert.match(search, /if \(sScope === 'all' \|\| sScope === 'actions'\)/)
  assert.match(search, /if \(sScope === 'all' \|\| sScope === 'records'\)/)
})

test('invoice record actions expose status changes outside the audit pill', async () => {
  const [chrome, operations, dialogs, shellStyles] = await Promise.all([
    readFile(new URL('../concepts/app/pages/invoices/chrome.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/pages/invoices/operations.js', import.meta.url), 'utf8'),
    readFile(
      new URL('../concepts/app/pages/invoices/record-dialogs.html', import.meta.url),
      'utf8'
    ),
    readFile(new URL('../concepts/app/styles/tailwind/shell.css', import.meta.url), 'utf8'),
  ])

  assert.match(chrome, /data-act="Change status"/)
  assert.match(chrome, /data-status-action="pending"/)
  assert.match(chrome, /data-status-action="returned"/)
  assert.match(operations, /const STATUS_TRANSITIONS/)
  assert.match(operations, /if \(creating\) \{\s*nextInvoiceNo = no \+ 1\s*const row =.*LIST_ROWS\.unshift\(row\).*setStatus\('open'\)/s)
  assert.match(operations, /openStatusDialog/)
  assert.match(dialogs, /data-dlg="status"/)
  assert.match(shellStyles, /\.dlg\[data-tone='danger'\]\s*\{/)
  assert.match(dialogs, /data-tone="danger"\s+data-dlg="delete"/)
})

test('invoice consequence notes use accessible Atlassian-style section messages', async () => {
  const dialogs = await readFile(
    new URL('../concepts/app/pages/invoices/record-dialogs.html', import.meta.url),
    'utf8'
  )
  const messages = [...dialogs.matchAll(/<aside\s+class="effects ([^"]+)"\s+role="note"/g)]

  assert.equal(messages.length, 3)
  messages.forEach(([, classes]) => {
    assert.match(classes, /flex items-start gap-3/)
    assert.match(classes, /rounded-md/)
    assert.match(classes, /p-4/)
    assert.doesNotMatch(classes, /border/)
  })
  assert.match(dialogs, /data-tone=success.*?success-soft-bg/s)
  assert.match(dialogs, /data-tone=danger.*?danger-soft-bg/s)
})

test('account menu describes the branch and uses the default system-user avatar', async () => {
  const [shell, sidebar, activity, email] = await Promise.all([
    readFile(new URL('../concepts/app/shell/shell.html', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/shell/sidebar-dialog.html', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/pages/invoices/activity.js', import.meta.url), 'utf8'),
    readFile(new URL('../concepts/app/pages/email/email.js', import.meta.url), 'utf8'),
  ])

  assert.match(shell, /<div class="glbl"[^>]*>Workspace<\/div>/)
  // The workspace row is now a branch switcher whose summary (and the user
  // card's role/branch line) describes the tenant + current branch from
  // stamped data, not a hardcoded `lastchance · Cairo HQ` button.
  assert.match(shell, /<span data-user-tenant>lastchance<\/span> \/ <span data-user-branch>Cairo HQ<\/span>/)
  assert.doesNotMatch(shell, /Switch\s*account/)
  assert.doesNotMatch(sidebar, /tenant/i)
  assert.ok((shell.match(/<use href="#i-user"/g) || []).length >= 2)
  assert.match(activity, /isSystemUser/)
  assert.match(email, /isSystemUser/)
})
