// The header of a data screen: breadcrumbs, title, then the Manage menu and the
// page actions, as on Customers and Invoices. The Manage menu of the given list
// context is filled by the shared list on each render.
import {escapeHtml} from './collab/fields.js'

const icon = (id, size, className = '') => `<svg${className && ` class="${className}"`} width="${size}" height="${size}" aria-hidden="true"><use href="#${id}" /></svg>`

// The Manage menu alone, for a screen that has its own header (POS orders).
// `compact` keeps only the icon on a phone, where that header is full. The
// classes sit on the summary's children: the list rewrites the details' own.
// `menuHtml` holds the screen's own menu items; the list puts them first.
export function manageMenu({t, context, compact = false, menuHtml = ''}) {
  return `<details class="data-page-manage" data-list-context="${context}"><summary data-fk="manage">${icon('i-sliders', 15)}<span class="${compact ? 'max-sm:sr-only' : ''}" data-i18n="Manage">${escapeHtml(String(t('Manage')))}</span>${icon('i-caret', 11, compact ? 'max-sm:hidden!' : '')}</summary><div class="data-menu-popover" role="group"></div>${menuHtml && `<template data-manage-extra>${menuHtml}</template>`}</details>`
}

// The frame and the title of a heading, shared with the record heading.
export const HEAD_CLASS = 'phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap'
export const TITLE_CLASS = 'text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title'

// A screen under no section leaves `section` out; `sectionLink` is the attribute of
// a section crumb that is a link. `i18n` is for a heading that is mounted once:
// `title`, `section` and `note` are then English keys, and the marks let the shell
// retranslate the text when the language changes. `badgeHtml` is a badge that sits
// beside the title; it makes the title row a `.tline`, which carries the density gaps.
export function pageHead({t, section = '', sectionLink = '', title, context = '', note = '', badgeHtml = '', actionsHtml = '', menuHtml = '', i18n = false}) {
  const esc = value => escapeHtml(String(value ?? ''))
  const text = value => esc(i18n ? t(value) : value)
  const mark = (key, attribute = 'data-i18n') => i18n ? ` ${attribute}="${esc(key)}"` : ''
  const sep = '<span class="sep" aria-hidden="true">›</span>'
  const sectionCrumb = sectionLink
    ? `<a href="#" ${sectionLink}${mark(section)}>${text(section)}</a>`
    : `<span${mark(section)}>${text(section)}</span>`
  const bar = (context ? manageMenu({t, context, menuHtml}) : '') + actionsHtml
  return `<div class="${HEAD_CLASS}">
    <div class="l min-w-0 flex-[1_1_20rem]">
      <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"${mark('Breadcrumb', 'data-i18n-aria-label')}><a href="/" data-home-link${mark('Home')}>${esc(t('Home'))}</a>${sep}${section && sectionCrumb + sep}<span aria-current="page"${mark(title)}>${text(title)}</span></nav>
      <div class="${badgeHtml ? 'tline [.d1_&]:flex [.d1_&]:items-center [.d1_&]:gap-3 [.d1_&]:mt-2! [.d1_&]:flex-wrap' : 'mt-2'}"><h1 class="${TITLE_CLASS}"${mark(title)}>${text(title)}</h1>${badgeHtml}</div>
      ${note ? `<p class="mt-0.5 text-body text-muted"${mark(note)}>${text(note)}</p>` : ''}
    </div>
    ${bar ? `<div class="r flex flex-wrap items-center gap-1 [.d1_.phead_&]:mt-1.5!">${bar}</div>` : ''}
  </div>`
}
