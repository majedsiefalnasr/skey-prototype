// Profile settings that global search can open directly. Each key is a stable
// destination: /system/profile?section=<section>&setting=<key>, and the
// control carries data-profile-setting="<key>" in sections.js. Titles are
// translation keys; sections reuse the Profile section titles.
const PROFILE_SETTING_ROLES = ['administrator', 'manager', 'user']

export const PROFILE_SETTINGS = [
  {key: 'language', title: 'Language', section: 'profile'},
  {key: 'photo', title: 'Profile photo', section: 'profile'},
  {key: 'theme', title: 'Interface theme', section: 'appearance'},
  {key: 'contrast', title: 'High contrast', section: 'appearance'},
  {key: 'accent', title: 'Accent color', section: 'appearance'},
  {key: 'scale', title: 'Interface scale', section: 'appearance'},
  {key: 'typography', title: 'Typography', section: 'appearance'},
  {key: 'layout', title: 'Layout', section: 'appearance'},
  {key: 'density', title: 'Density', section: 'appearance'},
  {key: 'input-mode', title: 'Input mode', section: 'appearance'},
  {key: 'card-style', title: 'Card style', section: 'appearance'},
  {key: 'input-style', title: 'Input style', section: 'appearance'},
  {key: 'motion', title: 'Motion', section: 'appearance'},
  {key: 'password', title: 'Password', section: 'security'},
  {key: 'pin', title: 'PIN code', section: 'security'},
].map(setting => ({...setting, roles: PROFILE_SETTING_ROLES}))
export const PROFILE_SETTING_SECTION_TITLES = {profile: 'Profile', appearance: 'Appearance', security: 'Security'}

export const findProfileSetting = key => PROFILE_SETTINGS.find(setting => setting.key === key)
export const canReachProfileSetting = (setting, role = 'administrator') => setting.roles.includes(role)

/** Settings whose title or section name contains the query. `translate` adds
 *  the active language; `canReach` omits settings the person cannot use. */
export function matchProfileSettings(query, {translate = text => text, canReach = () => true} = {}) {
  const needle = String(query ?? '').trim().toLowerCase()
  if (!needle) return []
  return PROFILE_SETTINGS.filter(setting => {
    const section = PROFILE_SETTING_SECTION_TITLES[setting.section]
    return [setting.title, translate(setting.title), section, translate(section)].some(text =>
      String(text).toLowerCase().includes(needle)
    )
  }).filter(canReach)
}
