// Full screen on the order screen and the Chef display hides the app shell
// behind the view, so Tab must not reach it.
const SHELL = '.skip-link, .gtop, .side, .page-footer'

export function coverShell(on) {
  for (const node of document.querySelectorAll(SHELL)) node.inert = on
}
