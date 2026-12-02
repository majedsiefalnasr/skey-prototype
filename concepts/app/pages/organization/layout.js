export function renderOrganizationNav(sectionOrder, sections, activeKey, encodeHtml) {
  const buttons = sectionOrder.map(key => {
    const current = key === activeKey
    return `<button type="button" id="organization-tab-${encodeHtml(key)}" data-organization-section="${encodeHtml(key)}" aria-controls="organization-section-${encodeHtml(key)}"${current ? ' aria-current="page"' : ''} tabindex="${current ? '0' : '-1'}"><span data-i18n="${encodeHtml(sections[key].title)}">${encodeHtml(sections[key].title)}</span></button>`
  }).join('')

  return `<nav class="organization-nav sticky [top:0] [z-index:2] grid [gap:var(--ds-space-0)] [padding:var(--ds-space-100)] [border:1px_solid_var(--line)] rounded-lg bg-surface [box-shadow:var(--shadow-1)] [&_button]:[min-height:36px] [&_button]:[padding:var(--ds-space-100)_var(--ds-space-100)] [&_button]:[border:0] [&_button]:rounded-md [&_button]:text-ink [&_button]:[background:transparent] [&_button]:[font:inherit] [&_button]:text-start [&_button]:[cursor:pointer] [&_button:hover]:bg-[var(--line-2)] [&_button[aria-current=page]]:bg-[var(--accent-soft)] [&_button[aria-current=page]]:text-accent-selected-ink [&_button[aria-current=page]]:font-semibold [&_button:focus-visible]:[outline:2px_solid_var(--focus)] [&_button:focus-visible]:[outline-offset:-2px] max-sm:flex max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:[&_button]:[flex:none]" aria-label="Organization sections" data-i18n-aria-label="Organization sections">${buttons}</nav>`
}

