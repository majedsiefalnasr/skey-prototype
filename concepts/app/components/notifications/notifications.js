import {EMAIL_DATA, NOTIF_DATA} from '../../prototype/fixtures/messages.js'
import {uiLocale} from '../../core/locale.js'
import {nextTab} from '../../core/tabs.js'
import {notificationItems} from './state.js'
import {changedStateKeys, fadeStateIndicator} from '../../core/state-fade.js'

const EMAIL_AVATAR_TONE_1_CLASS = 'bg-[var(--avatar-tone-1-bg)]! text-[var(--avatar-tone-1-ink)]!'
const EMAIL_AVATAR_TONE_2_CLASS = 'bg-[var(--avatar-tone-2-bg)]! text-[var(--avatar-tone-2-ink)]!'
const EMAIL_AVATAR_TONE_3_CLASS = 'bg-[var(--avatar-tone-3-bg)]! text-[var(--avatar-tone-3-ink)]!'
const EMAIL_AVATAR_TONE_4_CLASS = 'bg-[var(--avatar-tone-4-bg)]! text-[var(--avatar-tone-4-ink)]!'
const EMAIL_AVATAR_TONE_5_CLASS = 'bg-[var(--avatar-tone-5-bg)]! text-[var(--avatar-tone-5-ink)]!'
const EMAIL_AVATAR_TONE_CLASSES = [
  EMAIL_AVATAR_TONE_1_CLASS,
  EMAIL_AVATAR_TONE_2_CLASS,
  EMAIL_AVATAR_TONE_3_CLASS,
  EMAIL_AVATAR_TONE_4_CLASS,
  EMAIL_AVATAR_TONE_5_CLASS,
]
const isSystemUser = name => /^(system|system admin)$/i.test(name || '')
const systemUserAvatar = '<svg width="14" height="14" aria-hidden="true"><use href="#i-user"/></svg>'

/* getEmailMessages returns the inbox in the popover's row shape
   ({id, day, from, subject, time, unread, hue}); the composition root
   passes the collaboration store's inbox, the fixture list is only the
   standalone default. */
export function createNotifications({closeAllMenus, openEmailView, closeMenuAndRestoreFocus, getEmailMessages = () => EMAIL_DATA, getEventReminders = () => [], openEventReminder = () => {}}) {
const pageAbort = new AbortController()
let notificationSnapshot = ''
        const emailAvatarTone = hue => (Math.abs(Math.round(Number(hue) / 60)) % 5) + 1
        const emailAvatarToneClass = hue => EMAIL_AVATAR_TONE_CLASSES[emailAvatarTone(hue) - 1]
        const unreadOnly = () => document.getElementById('notif-unread-only')?.checked
        const renderEmailTab = (body, shown) => {
          const inbox = getEmailMessages()
          const messages = unreadOnly() ? inbox.filter(message => message.unread) : inbox
          if (!messages.length) {
            body.innerHTML = `<div class="notif-empty flex flex-col items-center gap-2 px-6 pb-8 pt-8 text-center text-faint"><svg width="34" height="34" aria-hidden="true"><use href="#i-mail"/></svg><p class="max-w-[26ch] text-body text-muted">${uiLocale.t('No email yet.')}</p></div>`
            return
          }
          body.innerHTML = ''
          let lastDay = null
          messages.forEach(m => {
            if (m.day !== lastDay) {
              body.appendChild(
                Object.assign(document.createElement('div'), {
                  className: 'nc-group-lbl px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-[.04em] text-faint first:pt-1.5',
                  textContent: uiLocale.t(m.day),
                })
              )
              lastDay = m.day
            }
            const row = document.createElement('button')
            row.type = 'button'
            row.className = 'notif-row flex w-full cursor-pointer items-start gap-2 rounded-lg border-none bg-none px-2 py-2 text-start font-[inherit] hover:bg-[var(--hover-overlay)]' + (m.unread ? ' unread' : '')
            row.innerHTML = `<span class="notif-icn email-avatar relative mt-0 flex size-7 shrink-0 items-center justify-center rounded-full ${emailAvatarToneClass(m.hue)}" data-avatar-tone="${emailAvatarTone(m.hue)}"></span>
      <span class="notif-txt flex-1 min-w-0 pt-0 text-body leading-[1.5] text-ink${m.unread ? ' font-semibold' : ''}">${m.unread ? `<span class="visually-hidden">${uiLocale.t('Unread.')} </span>` : ''}<b class="font-semibold"></b> <span class="notif-what text-muted"></span></span>
      <span class="notif-time shrink-0 pt-0.5 text-xs text-faint"></span>`
            row.querySelector('.email-avatar').innerHTML = isSystemUser(m.from)
              ? systemUserAvatar
              : m.from.charAt(0)
            row.querySelector('b').textContent = m.from
            row.querySelector('.notif-what').textContent = m.subject
            row.querySelector('.notif-time').textContent = uiLocale.t(m.time)
            row.addEventListener('click', () => {
              closeAllMenus()
              openEmailView(m.id)
            }, {signal: pageAbort.signal})
            shown.push({key: `email:${m.id}`, unread: m.unread, title: row.querySelector('.notif-txt')})
            body.appendChild(row)
          })
        }
        const drawNotif = (tab, shown) => {
          const body = document.getElementById('notif-body')
          if (tab === 'email') {
            renderEmailTab(body, shown)
            return
          }
          const reminders = getEventReminders()
          const allItems = [...(tab === 'direct' ? notificationItems() : NOTIF_DATA[tab] || []), ...(tab === 'direct' ? reminders.map(event => ({who: event.title, what: 'Event reminder', time: event.start.replace('T', ' '), unread: event.unread, icon: 'i-cal', event})) : [])]
          const items = unreadOnly() ? allItems.filter(item => item.unread) : allItems
          if (!items.length) {
            body.innerHTML = `<div class="notif-empty flex flex-col items-center gap-2 px-6 pb-8 pt-8 text-center text-faint"><svg width="34" height="34" aria-hidden="true"><use href="#i-bell"/></svg>
      <p class="max-w-[26ch] text-body text-muted">${uiLocale.t("You're all caught up — no notifications yet.")}</p></div>`
            return
          }
          body.innerHTML = ''
          items.forEach(n => {
            const row = document.createElement(n.event ? 'button' : 'div')
            if (n.event) {
              row.type = 'button'
              row.addEventListener('click', () => { closeAllMenus(); openEventReminder(n.event) }, {signal: pageAbort.signal})
            }
            row.className = 'notif-row flex w-full cursor-pointer items-start gap-2 rounded-lg border-none bg-none px-2 py-2 text-start font-[inherit] hover:bg-[var(--hover-overlay)]' + (n.unread ? ' unread' : '')
            row.innerHTML = `<span class="notif-icn relative mt-0 flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--hover-overlay)] text-muted"><svg width="15" height="15" aria-hidden="true"><use href="#${n.icon}"/></svg></span>
      <span class="notif-txt flex-1 min-w-0 pt-0 text-body leading-[1.5] text-ink${n.unread ? ' font-semibold' : ''}">${n.unread ? `<span class="visually-hidden">${uiLocale.t('Unread.')} </span>` : ''}<b class="font-semibold"></b> <span class="notif-what text-muted"></span></span>
      <span class="notif-time shrink-0 pt-0.5 text-xs text-faint"></span>`
            row.querySelector('b').textContent = uiLocale.t(n.who)
            row.querySelector('.notif-what').textContent = uiLocale.t(n.what)
            row.querySelector('.notif-time').textContent = uiLocale.t(n.time)
            shown.push({key: n.event ? `reminder:${n.event.id}:${n.time}` : `direct:${n.id}`, unread: n.unread, title: row.querySelector('.notif-txt')})
            body.appendChild(row)
          })
        }
        let shownUnread = null
        // Only a change to a record already drawn counts; a redraw with the same state, or the first draw, fades nothing.
        const renderNotif = (tab, {fade = false} = {}) => {
          const shown = []
          drawNotif(tab, shown)
          const {changed, next} = changedStateKeys(shownUnread, shown, entry => entry.key, entry => entry.unread)
          const titles = new Map(shown.map(entry => [entry.key, entry.title]))
          shownUnread = next
          if (fade) for (const key of changed) fadeStateIndicator(titles.get(key), document.documentElement.dataset.motion === 'reduced')
        }
        function selectNotificationTab(tab) {
          tab
            .closest('.notif-tabs')
            .querySelectorAll('button')
            .forEach(button => {
              const selected = button === tab
              button.setAttribute('aria-selected', String(selected))
              button.tabIndex = selected ? 0 : -1
            })
          renderNotif(tab.dataset.tab)
        }
        document.querySelectorAll('.notif-tabs button').forEach(tab => {
          tab.addEventListener('click', () => selectNotificationTab(tab), {signal: pageAbort.signal})
          tab.addEventListener('keydown', event => {
            const target = nextTab(event.currentTarget, event.key)
            if (!target) return
            event.preventDefault()
            selectNotificationTab(target)
            target.focus()
          }, {signal: pageAbort.signal})
        })
        document.getElementById('notif-unread-only').addEventListener('change', () => {
          const selectedTab = document.querySelector('.notif-tabs [aria-selected="true"]')
          renderNotif(selectedTab?.dataset.tab || 'direct')
        }, {signal: pageAbort.signal})
        const notificationsTrigger = document.querySelector(
          '[aria-controls="notifications-popover"]'
        )
        notificationsTrigger.addEventListener('click', () => {
          renderNotif(document.querySelector('.notif-tabs [aria-selected="true"]')?.dataset.tab || 'direct')
          const popover = document.getElementById('notifications-popover')
          const body = document.getElementById('notif-body')
          if (popover) popover.scrollTop = 0
          if (body) body.scrollTop = 0
        }, {signal: pageAbort.signal})
        document.getElementById('notifications-popover').addEventListener('keydown', event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          closeMenuAndRestoreFocus(notificationsTrigger)
        }, {signal: pageAbort.signal})
        renderNotif('direct')
        function syncNotifBadge() {
          const messages = getEmailMessages()
          const reminders = getEventReminders()
          const direct = notificationItems()
          const snapshot = JSON.stringify([messages, reminders, direct.map(item => [item.unread, item.pinned])])
          const count = direct.filter(n => n.unread).length + messages.filter(m => m.unread).length + reminders.filter(event => event.unread).length
          const badge = document.getElementById('notif-badge')
          badge.textContent = count
          badge.hidden = !count
          if (snapshot !== notificationSnapshot && document.getElementById('notifications-popover').classList.contains('open')) renderNotif(document.querySelector('.notif-tabs [aria-selected="true"]')?.dataset.tab || 'direct', {fade: true})
          notificationSnapshot = snapshot
        }
        syncNotifBadge()
        document.addEventListener('notifications:changed', syncNotifBadge, {signal: pageAbort.signal})
        const reminderTimer = setInterval(syncNotifBadge, 60000)

        /* ---- email view: opened from Notifications' Email tab, replaces the invoice
   content in place while the real topbar and sidebar stay put ---- */
        /* .content holds swappable views as direct children: the record page's
   top-level elements remain unwrapped while email and list surfaces use wrappers. */

return {refresh: syncNotifBadge, dispose() { pageAbort.abort(); clearInterval(reminderTimer) }, syncNotifBadge}
}
