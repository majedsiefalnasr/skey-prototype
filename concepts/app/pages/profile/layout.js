// Profile page's tab navigator — the sidebar behaves like real tabs
// (click a link, only that section's content shows) rather than the
// scroll-spy/smooth-scroll-to-anchor behavior this page used before:
// every section stayed mounted and visible via one long scroll, which
// meant "opening" a section was actually just scrolling to it. Real tabs
// match how most settings pages (including Atlassian's own account
// settings) behave, and avoid the scroll-position ambiguity multi-section
// scroll-spy pages can have.
function setActiveSection(root, key, sectionOrder, profileState) {
  if (!sectionOrder.includes(key)) return
  profileState.activeSection = key
  root.querySelectorAll('.profile-scroll-nav button').forEach(button => {
    const active = button.dataset.profileScrollSection === key
    button.setAttribute('aria-current', active ? 'page' : 'false')
    button.tabIndex = active ? 0 : -1
  })
  root.querySelectorAll('[data-profile-scroll-target]').forEach(section => {
    section.hidden = section.dataset.profileScrollTarget !== key
  })
}

export function createProfileScrollNavigator({root, sectionOrder, profileState}) {
  function activateSection(key) {
    setActiveSection(root, key, sectionOrder, profileState)
  }

  // startSpy/stopTracking are no-ops now (kept so profile.js's existing
  // activate()/deactivate() calls don't need their own conditional) --
  // there's nothing to observe once switching sections is a plain
  // show/hide instead of a scroll position to track.
  return {startSpy: () => {}, stopTracking: () => {}, activateSection, isNavigating: () => false}
}

// Section list: from `sm` up the current item looks like the current side
// navigation item (selected background and the bar from shell.css); below
// `sm` the list is an underline tab strip like the record tabs.
export function renderProfileScrollNav(sectionOrder, sections, activeKey, encodeHtml) {
  const nav = sectionOrder
    .map(key => {
      const current = activeKey === key
      return `<button type="button" id="profile-tab-${encodeHtml(key)}" data-profile-scroll-section="${encodeHtml(key)}" aria-controls="profile-section-${encodeHtml(key)}"${current ? ' aria-current="page"' : ''} tabindex="${current ? '0' : '-1'}"><span data-i18n="${encodeHtml(sections[key].title)}">${encodeHtml(sections[key].title)}</span></button>`
    })
    .join('')
  return `<nav class="profile-scroll-nav [.profile-canvas_&_button:focus-visible]:[outline:2px_solid_var(--focus)] [.profile-canvas_&_button:focus-visible]:[outline-offset:-2px] sticky [top:0] sm:[top:var(--ds-space-250)] grid [gap:var(--ds-space-025)] [padding-inline-end:var(--ds-space-150)] [border-inline-end:1px_solid_var(--line)] bg-surface [.profile-canvas_&_button]:relative [.profile-canvas_&_button]:[min-height:36px] [.profile-canvas_&_button]:[padding:var(--ds-space-075)_var(--ds-space-100)] [.profile-canvas_&_button]:[border:0] [.profile-canvas_&_button]:rounded-sm [.profile-canvas_&_button]:text-ink [.profile-canvas_&_button]:[background:transparent] [.profile-canvas_&_button]:[font:inherit] [.profile-canvas_&_button]:text-start [.profile-canvas_&_button]:[cursor:pointer] [.profile-canvas_&_button:hover]:bg-[var(--hover-overlay)] [.profile-canvas_&_button[aria-current=page]]:bg-[var(--accent-soft)] [.profile-canvas_&_button[aria-current=page]]:text-accent-selected-ink max-sm:[z-index:2] max-sm:flex max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:[padding-inline-end:0] max-sm:[border-inline-end:0] max-sm:[border-bottom:1px_solid_var(--line)] max-sm:[.profile-canvas_&_button]:[flex:none] max-sm:[.profile-canvas_&_button]:rounded-none max-sm:[.profile-canvas_&_button]:[font-size:13px] max-sm:[.profile-canvas_&_button]:font-medium max-sm:[.profile-canvas_&_button]:text-muted max-sm:[.profile-canvas_&_button]:[border-bottom:2px_solid_transparent] max-sm:[.profile-canvas_&_button:hover]:text-ink max-sm:[.profile-canvas_&_button:hover]:bg-[var(--line-2)] max-sm:[.profile-canvas_&_button[aria-current=page]]:[background:transparent] max-sm:[.profile-canvas_&_button[aria-current=page]]:text-accent max-sm:[.profile-canvas_&_button[aria-current=page]]:[border-bottom-color:var(--accent)]" aria-label="Profile sections" data-i18n-aria-label="Profile sections">${nav}</nav>`
}
