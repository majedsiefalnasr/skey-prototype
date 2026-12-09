// A right-click (or Shift+F10 / the Menu key) menu for a thing on screen that
// is not a data-list row. It is a shortcut: every item must already be a
// visible control or a "..." menu entry on the same screen, so touch,
// keyboard and screen readers lose nothing. With no items the browser's own
// menu stays. The data lists keep their own menu in components/data-list.
import {escapeHtml, icon} from '../collab/fields.js'

// The look of the data-list context menu, so the two read as one.
const MENU_CLASS =
  'data-menu-popover fixed z-[120] grid min-w-[160px] max-w-[min(420px,calc(100vw-16px))] max-h-[min(420px,calc(100vh-16px))] gap-0.5 overflow-auto rounded-lg border border-line bg-surface p-1.5 [box-shadow:var(--shadow-1)] [&>button]:flex [&>button]:w-full [&>button]:min-h-8 [&>button]:cursor-pointer [&>button]:items-center [&>button]:gap-2 [&>button]:rounded-md [&>button]:border-0 [&>button]:bg-transparent [&>button]:px-2 [&>button]:py-1.5 [&>button]:text-start [&>button]:font-[inherit] [&>button]:text-sm [&>button]:text-ink [&>button:hover]:bg-[var(--line-2)] [&>button:focus-visible]:outline-2 [&>button:focus-visible]:outline-offset-1 [&>button:focus-visible]:outline-accent [&>button:disabled]:cursor-default [&>button:disabled]:opacity-50 [&_.data-menu-separator]:mx-0.5 [&_.data-menu-separator]:my-1 [&_.data-menu-separator]:h-px [&_.data-menu-separator]:bg-line'

let menu = null
let origin = null
let closeMenu = () => {}

function host() {
  if (menu?.isConnected) return menu
  menu = document.createElement('div')
  menu.className = MENU_CLASS
  menu.setAttribute('role', 'menu')
  menu.hidden = true
  document.body.append(menu)
  return menu
}

function place(x, y) {
  const box = menu.getBoundingClientRect()
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - box.width - 8))}px`
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - box.height - 8))}px`
}

const markup = items =>
  items
    .map(item =>
      item === '-'
        ? '<div class="data-menu-separator" role="separator"></div>'
        : `<button type="button" role="menuitem" data-context-item="${escapeHtml(item.id)}"${item.disabled ? ' disabled' : ''}${item.danger ? ' class="text-danger"' : ''}>${item.icon ? icon(item.icon, 14) : ''}${escapeHtml(item.label)}</button>`
    )
    .join('')

/** Opens the menu for `items` at a point; `onPick(id)` runs after it closes. */
function open({x, y, items, onPick, from}) {
  closeMenu()
  const popover = host()
  popover.innerHTML = markup(items)
  popover.hidden = false
  origin = from
  place(x, y)
  const buttons = () => [...popover.querySelectorAll('button:not(:disabled)')]
  buttons()[0]?.focus({preventScroll: true})
  const abort = new AbortController()
  const {signal} = abort
  closeMenu = (restore = false) => {
    abort.abort()
    popover.hidden = true
    popover.innerHTML = ''
    closeMenu = () => {}
    if (restore && origin?.isConnected) origin.focus({preventScroll: true})
    origin = null
  }
  const outside = event => !popover.contains(event.target) && closeMenu()
  document.addEventListener('pointerdown', outside, {capture: true, signal})
  document.addEventListener('contextmenu', event => !popover.contains(event.target) && closeMenu(), {capture: true, signal})
  window.addEventListener('resize', () => closeMenu(), {signal})
  window.addEventListener('blur', () => closeMenu(), {signal})
  window.addEventListener('scroll', event => !popover.contains(event.target) && closeMenu(), {capture: true, signal})
  popover.addEventListener(
    'keydown',
    event => {
      const list = buttons()
      const at = list.indexOf(document.activeElement)
      const move = to => {
        event.preventDefault()
        list[(to + list.length) % list.length]?.focus()
      }
      if (event.key === 'ArrowDown') move(at + 1)
      else if (event.key === 'ArrowUp') move(at < 0 ? -1 : at - 1)
      else if (event.key === 'Home') move(0)
      else if (event.key === 'End') move(-1)
      else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeMenu(true)
      } else if (event.key === 'Tab') closeMenu(true)
    },
    {signal}
  )
  popover.addEventListener(
    'click',
    event => {
      const button = event.target.closest('[data-context-item]')
      if (!button || button.disabled) return
      const id = button.dataset.contextItem
      closeMenu(true)
      onPick(id)
    },
    {signal}
  )
}

/**
 * Gives every `target` inside `root` a context menu.
 * @param {object} options
 * @param {Element} options.root
 * @param {string} options.target - selector of what is right-clicked
 * @param {(element: Element) => Array<{id: string, label: string, icon?: string, danger?: boolean, disabled?: boolean} | '-'>} options.items
 *   the items for one target, already translated; empty keeps the browser's menu
 * @param {(id: string, element: Element) => void} options.onPick
 * @param {() => boolean} [options.skip] true leaves the browser's menu alone
 * @param {AbortSignal} [options.signal]
 */
export function bindContextMenu({root, target, items, onPick, skip, signal}) {
  root.addEventListener(
    'contextmenu',
    event => {
      if (event.defaultPrevented || skip?.()) return
      const element = event.target.closest?.(target)
      if (!element || !root.contains(element)) return
      const list = items(element)
      if (!list.some(item => item !== '-')) return
      event.preventDefault()
      // From the keyboard there is no pointer: the menu opens under the target.
      const keyboard = !event.clientX && !event.clientY
      const box = element.getBoundingClientRect()
      const rtl = getComputedStyle(element).direction === 'rtl'
      open({
        x: keyboard ? (rtl ? box.right : box.left) : event.clientX,
        y: keyboard ? box.bottom : event.clientY,
        items: list,
        onPick: id => onPick(id, element),
        from: element,
      })
    },
    {signal}
  )
  signal?.addEventListener('abort', () => closeMenu())
}
