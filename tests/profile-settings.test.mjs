import assert from 'node:assert/strict'
import test from 'node:test'
import * as profileFixtures from '../concepts/app/prototype/fixtures/profile.js'
import {PROFILE_SECTION_ORDER} from '../concepts/app/pages/profile/fields.js'
import {renderProfileSections} from '../concepts/app/pages/profile/sections.js'
import {PROFILE_SETTINGS, matchProfileSettings, findProfileSetting} from '../concepts/app/pages/profile/settings.js'
import {createLocale} from '../concepts/app/core/locale.js'
import {parse, format} from '../concepts/app/core/routes.js'

const {CURRENT_USER, EMPLOYEE_DETAILS, CONTACT_DETAILS} = profileFixtures
const AGREED_KEYS = [
  'language', 'photo',
  'theme', 'contrast', 'accent', 'scale', 'typography', 'layout', 'density', 'input-mode', 'card-style', 'input-style', 'motion',
  'password', 'pin',
]

test('profile settings: the agreed settings, in section order, with unique keys', () => {
  assert.deepEqual(PROFILE_SETTINGS.map(s => s.key), AGREED_KEYS)
  assert.equal(new Set(PROFILE_SETTINGS.map(s => s.key)).size, PROFILE_SETTINGS.length)
  PROFILE_SETTINGS.forEach(s => {
    assert.ok(['profile', 'appearance', 'security'].includes(s.section), s.key)
    assert.ok(PROFILE_SECTION_ORDER.includes(s.section), s.key)
    assert.match(s.key, /^[a-z0-9-]+$/)
  })
})

test('profile settings: every destination exists in the rendered Profile sections', () => {
  const html = renderProfileSections({
    currentUser: CURRENT_USER, employeeDetails: EMPLOYEE_DETAILS, contactDetails: CONTACT_DETAILS, encodeHtml: v => String(v),
  })
  PROFILE_SETTINGS.forEach(s => {
    const region = html.split(`id="profile-section-${s.section}"`)[1] ?? ''
    const next = region.search(/id="profile-section-/)
    const body = next < 0 ? region : region.slice(0, next)
    assert.ok(body.includes(`data-profile-setting="${s.key}"`), `${s.key} has no destination in ${s.section}`)
  })
})

test('profile settings: titles and sections have Arabic', () => {
  const ar = createLocale()
  ar.setLocale('ar')
  PROFILE_SETTINGS.forEach(s => {
    assert.notEqual(ar.t(s.title), s.title, `${s.title} not translated`)
  })
  ;['Profile', 'Appearance', 'Security'].forEach(k => assert.notEqual(ar.t(k), k, k))
})

test('profile settings: match by title in English and Arabic, ignoring case', () => {
  assert.deepEqual(matchProfileSettings('MOTION').map(s => s.key), ['motion'])
  const ar = createLocale()
  ar.setLocale('ar')
  assert.ok(matchProfileSettings(ar.t('Motion'), {translate: ar.t}).some(s => s.key === 'motion'))
})

test('profile settings: an empty query lists nothing; the section name matches its settings', () => {
  assert.deepEqual(matchProfileSettings(''), [])
  assert.deepEqual(matchProfileSettings('   '), [])
  const keys = matchProfileSettings('security').map(s => s.key)
  assert.ok(keys.includes('password') && keys.includes('pin'))
})

test('profile settings: unreachable settings are omitted', () => {
  const keys = matchProfileSettings('security', {canReach: s => s.key !== 'pin'}).map(s => s.key)
  assert.ok(keys.includes('password'))
  assert.ok(!keys.includes('pin'))
})

test('profile settings: findProfileSetting validates keys', () => {
  assert.equal(findProfileSetting('motion').section, 'appearance')
  assert.equal(findProfileSetting('nope'), undefined)
  assert.equal(findProfileSetting(undefined), undefined)
})

test('routes: the stable destination carries section and setting', () => {
  assert.equal(format('profile', {section: 'appearance', setting: 'motion'}), '/system/profile?section=appearance&setting=motion')
  assert.deepEqual(parse('/system/profile', '?section=appearance&setting=motion'), {
    id: 'profile', data: {section: 'appearance', setting: 'motion'},
  })
  assert.deepEqual(parse('/system/profile', '?setting=motion'), {id: 'profile', data: {}})
  assert.deepEqual(parse('/system/profile', '?section=appearance&setting=bad value'), {id: 'profile', data: {section: 'appearance'}})
  assert.deepEqual(parse('/system/profile', '?section=security&setting=motion'), {id: 'profile', data: {section: 'security'}})
  assert.deepEqual(parse('/system/profile', '?section=security&setting=nope'), {id: 'profile', data: {section: 'security'}})
  assert.equal(format('profile', {section: 'appearance', setting: 'bad value'}), '/system/profile?section=appearance'
  )
  assert.equal(format('organization', {section: 'users', setting: 'motion'}), '/system/organization?section=users')
})
