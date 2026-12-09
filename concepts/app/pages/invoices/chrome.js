import {recordHead} from '../../components/record-head.js'

/** The record's heading goes into its template before the shell clones it, so the
    shell fills the status pill and the code below finds Save as template markup. */
export function mountRecordHead({t}) {
  const button = (kind, act, icon) => `<button class="lbtn ${kind}" data-act="${act}"><svg width="15" height="15" aria-hidden="true"><use href="#${icon}" /></svg> <span data-i18n="${act}">${t(act)}</span></button>`
  const favourite = `<button class="ibtn fav-toggle [.rec-adjustment-row_&]:[margin-bottom:var(--ds-space-0)]! [color:var(--faint)]" aria-label="${t('Add to Favorites')}" data-i18n-aria-label="Add to Favorites" aria-pressed="false"><svg width="16" height="16" aria-hidden="true"><use href="#i-spark" /></svg><span class="tip" data-i18n="Add to Favorites">${t('Add to Favorites')}</span></button>`
  document.querySelector('.body-tpl').content.querySelector('[data-record-head="invoice"]').outerHTML = recordHead({
    t,
    backHtml: `<a href="#" class="record-back" data-i18n="Sales Invoice">${t('Sales Invoice')}</a>`,
    current: 'All',
    title: 'Sales Invoice 126',
    titleHtml: `${favourite}<span class="pill-mount"></span><span class="badge-mount" style="display: contents"></span>`,
    actionsHtml: button('pri', 'Save', 'i-save') + button('out', 'Undo', 'i-undo')
  })
}

/** Owns record chrome state and its DOM bindings. */
export function createRecordChrome({getShowContentView, getState, renderActivity, getModeSel, applyMode} = {}) {
  document.querySelectorAll('.design.active').forEach(d => {
    /* this record's own actions come first, the general ones after them */
    d.querySelectorAll('.lbtn[data-act="Save"]').forEach(btn => {
      const modify = document.createElement('button')
      modify.className = 'lbtn pri'
      modify.dataset.act = 'Modify'
      modify.innerHTML =
        '<svg width="15" height="15" aria-hidden="true"><use href="#i-edit"/></svg> <span data-i18n="Modify">Modify</span>'
      btn.parentNode.insertBefore(modify, btn)
    })

    /* the general actions sit behind whatever this record is doing -- capped
       at two full-visible slots (Transition here) plus one "more actions"
       overflow so the header never grows past three visible controls
       regardless of how many record actions exist. */
    d.querySelectorAll('.lbtn[data-act="Save"]').forEach(btn => {
      const row = btn.parentNode
      const host = document.createElement('span')
      host.className = 'recacts inline-flex items-center [gap:var(--ds-space-075)] flex-wrap'
      host.innerHTML =
        '<span class="statuswrap menu relative inline-flex [flex:none]">' +
        '<button class="lbtn out" data-act="Change status" aria-haspopup="menu" aria-expanded="false"><svg width="15" height="15" aria-hidden="true"><use href="#i-flow"/></svg> <span data-i18n="Transition">Transition</span> <svg width="11" height="11" aria-hidden="true"><use href="#i-caret"/></svg></button>' +
        '<div class="mlist mend" role="menu" style="min-width:210px">' +
        '<button role="menuitem" data-status-action="open"><svg width="14" height="14" aria-hidden="true"><use href="#i-doc"/></svg> <span data-i18n="Open invoice">Open invoice</span></button>' +
        '<button role="menuitem" data-status-action="pending"><svg width="14" height="14" aria-hidden="true"><use href="#i-clock"/></svg> <span data-i18n="Mark as pending">Mark as pending</span></button>' +
        '<button role="menuitem" data-status-action="posted"><svg width="14" height="14" aria-hidden="true"><use href="#i-post"/></svg> <span data-i18n="Post invoice">Post invoice</span></button>' +
        '<button role="menuitem" data-status-action="returned"><svg width="14" height="14" aria-hidden="true"><use href="#i-undo"/></svg> <span data-i18n="Return invoice">Return invoice</span></button>' +
        '<hr><button role="menuitem" class="dan" data-status-action="canceled"><svg width="14" height="14" aria-hidden="true"><use href="#i-x"/></svg> <span data-i18n="Cancel invoice">Cancel invoice</span></button>' +
        '</div></span>' +
        '<span class="menu relative inline-flex [flex:none]">' +
        '<button class="ibtn" data-act="More" aria-haspopup="menu" aria-expanded="false" aria-label="More actions" data-i18n-aria-label="More actions"><svg width="16" height="16" aria-hidden="true"><use href="#i-dots"/></svg></button>' +
        '<div class="mlist mend" role="menu" style="min-width:210px">' +
        '<button role="menuitem" data-act="New"><svg width="14" height="14" aria-hidden="true"><use href="#i-plus"/></svg> <span data-i18n="New">New</span></button>' +
        '<button role="menuitem" data-act="Add From"><span data-i18n="Add From">Add From</span></button>' +
        '<button role="menuitem" data-act="New in new tab"><svg width="14" height="14" aria-hidden="true"><use href="#i-next"/></svg> <span data-i18n="Open in new tab">Open in new tab</span></button>' +
        '<hr><button role="menuitem" class="dan" data-act="Delete"><svg width="14" height="14" aria-hidden="true"><use href="#i-trash"/></svg> <span data-i18n="Delete">Delete</span></button>' +
        '</div></span>'
      const undo = row.querySelector('[data-act="Undo"]')
      ;(undo || btn).after(host)
    })
    d.querySelectorAll('.lbtn[data-act="Save"]').forEach(btn => {
      const wrap = document.createElement('span')
      wrap.className = 'savewrap menu relative inline-flex [flex:none]'
      btn.parentNode.insertBefore(wrap, btn)
      wrap.appendChild(btn)
      btn.classList.add(
        'main',
        '[.savewrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]!',
        '[.savewrap>&]:whitespace-nowrap',
        '[.savewrap>&]:[border-inline-end:none]!',
        '[[dir=rtl]_.savewrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]!',
        '[[dir=rtl]_.savewrap>&]:[border-inline-start:none]!',
        '[[dir=rtl]_.savewrap>&]:[border-inline-end:1px_solid_color-mix(in_srgb,_var(--inverse)_35%,_transparent)]!'
      )
      const car = document.createElement('button')
      car.className = 'car [.newwrap>&]:[border:1px_solid_var(--line)]! [.newwrap>&]:[border-inline-start:none]! [.newwrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]! [.newwrap>&]:[padding:var(--ds-space-075)_var(--ds-space-075)] [.newwrap>&]:bg-surface [[dir=rtl]_.newwrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]! [[dir=rtl]_.newwrap>&]:[border-inline-start:none]! [[dir=rtl]_.newwrap>&]:[border-inline-end:none]! [.newwrap>&:hover:not(:disabled)]:bg-[var(--line-2)] [.savewrap>&]:[background:var(--accent)] [.savewrap>&]:[color:var(--inverse)] [.savewrap>&]:[border-inline-start:1px_solid_color-mix(in_srgb,_var(--inverse)_35%,_transparent)]! [.savewrap>&]:[border-radius:0_var(--ds-radius-medium)_var(--ds-radius-medium)_0]! [.savewrap>&]:[padding:var(--ds-space-075)_var(--ds-space-075)] [[dir=rtl]_.savewrap>&]:[border-radius:var(--ds-radius-medium)_0_0_var(--ds-radius-medium)]! [.savewrap>&:disabled]:[opacity:0.42] [.d2_.genbtn>&]:[border:1px_solid_var(--line)]! [.d2_.genbtn>&]:[border-inline-start:none]! [.d2_.genbtn>&]:[border-radius:0_var(--ds-radius-large)_var(--ds-radius-large)_0]! [.d2_.genbtn>&]:[padding:var(--ds-space-075)_var(--ds-space-075)] [.d2_.genbtn>&]:bg-surface [[dir=rtl]_.d2_.genbtn>&]:[border-radius:var(--ds-radius-large)_0_0_var(--ds-radius-large)]! [[dir=rtl]_.d2_.genbtn>&]:[border-inline-start:1px_solid_var(--line)]! [[dir=rtl]_.d2_.genbtn>&]:[border-inline-end:none]!'
      car.setAttribute('aria-haspopup', 'menu')
      car.setAttribute('aria-expanded', 'false')
      car.setAttribute('aria-label', 'Other ways to save')
      car.innerHTML =
        '<svg width="11" height="11" aria-hidden="true"><use href="#i-caret"/></svg>'
      const list = document.createElement('div')
      list.className = 'mlist mend'
      list.setAttribute('role', 'menu')
      list.style.minWidth = '210px'
      list.innerHTML =
        '<button role="menuitem" data-save="new" data-i18n="Save and start another">Save and start another</button>'
      wrap.append(car, list)
      const chip = document.createElement('span')
      chip.className = 'reqchip inline-flex items-center gap-1.5 text-xs font-semibold [background:var(--warn-bg)] [color:var(--warn-ink)] [border-radius:var(--ds-radius-full)] [padding:var(--ds-space-050)_var(--ds-space-150)]'
      chip.hidden = true
      wrap.parentNode.insertBefore(chip, wrap)
    })
    /* lives in the footer next to "Record N of N" instead of its own
       full-width banner above the canvas, or crowding the title row — same
       always-visible reason, without spending a row on it anywhere. Scoped to
       the record page's own .fnav (inside the shared page footer) so it doesn't also
       attach to the List page's unrelated ".pos" (page count), which lives
       inside .list-view instead. */
    d.querySelectorAll('.page-footer [data-page-footer="record"] .pos').forEach(p => {
      const bar = document.createElement('span')
      bar.className = 'lockbanner inline-flex items-center gap-1.5 [font-size:12.5px] text-muted [&_svg]:[color:var(--faint)]'
      bar.hidden = true
      bar.innerHTML =
        '<svg width="13" height="13" aria-hidden="true"><use href="#i-lock"/></svg><span></span>'
      p.after(bar)
    })
    d.querySelectorAll('.pager-mount').forEach(m => {
      const b = document.createElement('button')
      b.className = 'backlist inline-flex items-center gap-1.5 [padding:var(--ds-space-075)_var(--ds-space-150)] [border:1px_solid_var(--line)] [border-radius:var(--ds-radius-large)] bg-surface [font-size:13px] whitespace-nowrap [&:hover]:bg-[var(--line-2)]'
      b.hidden = true
      b.innerHTML =
        '<svg width="14" height="14" aria-hidden="true"><use href="#i-prev"/></svg> <span data-i18n="Back to the invoice list">Back to the invoice list</span>'
      m.parentNode.insertBefore(b, m.nextSibling)
    })
  })

  document.querySelectorAll('.record-back').forEach(b =>
    b.addEventListener('click', e => {
      e.preventDefault()
      getShowContentView()('list')
    })
  )

  function bind() {
  document.getElementById('st').disabled = getState().mode === 'create'

  renderActivity()

  applyMode(getModeSel().value || 'record')
  }

  return {bind}
}
