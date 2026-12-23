import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpotlight, flipPlacementForRtl, SPOTLIGHT_STYLE_ID, SPOTLIGHT_POPOVER_CLASS} from '../concepts/app/components/spotlight/spotlight.js';
import {shellTourSteps, tourStepsFor, TOUR_SURFACES, SHELL_TOUR_ID} from '../concepts/app/components/spotlight/tour.js';
import {createLocale} from '../concepts/app/core/locale.js';
import {ATLASSIAN_SPOTLIGHT_CSS} from '../concepts/app/components/spotlight/driver-style.js';

/* Minimal fake DOM: just enough for target resolution (querySelectorAll,
   rects) and style injection. Positioning/rendering belong to driver.js
   and are covered by browser smoke tests, not here. */

function fakeEl(tag = 'div', rect = {left: 100, top: 200, width: 120, height: 36}) {
  const el = {
    tag,
    tagName: tag.toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    attributes: {},
    hidden: false,
    className: '',
    textContent: '',
    id: '',
    focused: false,
    setAttribute(k, v) { this.attributes[k] = v; },
    getAttribute(k) { return this.attributes[k] ?? null; },
    removeAttribute(k) { delete this.attributes[k]; },
    appendChild(child) { this.children.push(child); return child; },
    contains(node) {
      return node === this || this.children.some(c => c === node || c.contains?.(node));
    },
    focus() { this.focused = true; },
    getBoundingClientRect() {
      return {left: rect.left, top: rect.top, right: rect.left + rect.width,
        bottom: rect.top + rect.height, width: rect.width, height: rect.height};
    },
  };
  return el;
}

const HIDDEN_RECT = {left: 0, top: 0, width: 0, height: 0};

function fakeDocument({targets = {}, dir = 'ltr'} = {}) {
  const body = fakeEl('body');
  const findById = (node, id) => {
    if (node.id === id) return node;
    for (const child of node.children || []) {
      const hit = findById(child, id);
      if (hit) return hit;
    }
    return null;
  };
  return {
    documentElement: {dir, clientWidth: 1280, clientHeight: 800},
    body,
    head: null,
    activeElement: null,
    createElement: tag => fakeEl(tag),
    querySelectorAll: sel => targets[sel] || [],
    getElementById: id => findById(body, id),
    contains(node) { return body.contains(node); },
  };
}

/* Fake driver.js factory: records configs, runs onDestroyed on destroy. */
function fakeDriverFactory(drivers) {
  return config => {
    const instance = {
      config,
      driven: false,
      destroyed: false,
      movedNext: 0,
      movedPrev: 0,
      drive() { this.driven = true; },
      destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.config.onDestroyed?.();
      },
      moveNext() { this.movedNext += 1; },
      movePrevious() { this.movedPrev += 1; },
    };
    drivers.push(instance);
    return instance;
  };
}

const STEPS = () => [
  {id: 'a', target: '.pager', headline: 'Move between records', body: 'Jump anywhere.', placement: 'top', primary: 'Next'},
  {id: 'b', target: 'button.stpill', headline: 'Track document status', body: 'Always named.', placement: 'bottom', primary: 'Next'},
  {id: 'c', targets: ['.save', '.modify'], headline: 'Modify, then save', body: 'Edit first.', placement: 'bottom', primary: 'Done'},
];

function visibleTargets() {
  return {
    '.pager': [fakeEl('div')],
    'button.stpill': [fakeEl('button')],
    '.save': [fakeEl('button', HIDDEN_RECT)],
    '.modify': [fakeEl('button')],
  };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('flipPlacementForRtl mirrors left/right and keeps top/bottom', () => {
  assert.equal(flipPlacementForRtl('left-start'), 'right-start');
  assert.equal(flipPlacementForRtl('right-end'), 'left-end');
  assert.equal(flipPlacementForRtl('top-center'), 'top-center');
  assert.equal(flipPlacementForRtl('bottom'), 'bottom');
  assert.equal(flipPlacementForRtl(undefined), 'bottom');
});

test('tour definition is a 3-step, single-screen onboarding tour', () => {
  assert.equal(SHELL_TOUR_ID, 'invoice-shell-onboarding');
  const steps = shellTourSteps();
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.map(s => s.id), ['pager', 'status', 'save']);
  assert.ok(steps.every(s => (s.target || s.targets) && s.headline && s.body && s.placement));
  assert.notEqual(shellTourSteps(), shellTourSteps());
});

test('Activities tour teaches finding, completing, and following up an activity', () => {
  const steps = tourStepsFor('activities')
  assert.deepEqual(steps.map(step => step.id), ['find', 'done', 'follow-up'])
  assert.deepEqual(steps.map(step => step.headline), ['Find the activity', 'Mark it done', 'Schedule the follow-up'])
  assert.deepEqual(steps[0].targets, [
    '.activities-view [data-card-id="act-1"]:has([data-card-action="done"])',
    '.activities-view [data-card-id]:has([data-card-action="done"])',
  ])
  assert.deepEqual(steps[1].targets, [
    '.activities-view [data-card-id="act-1"]:has([data-card-action="done"])',
    '.activities-view [data-card-id]:has([data-card-action="done"])',
  ])
  assert.deepEqual(steps[2].targets, ['#collab-panel.open [data-action="follow-up"]', '.activities-view'])
  assert.equal(steps[2].enterWhen, '#collab-panel.open [data-action="follow-up"]')
  assert.equal(steps[2].deferred, true)
})

test('Activities tour falls back to any open activity when the featured one is not open', () => {
  const [find, done] = tourStepsFor('activities', {featuredActivityOpen: false})
  const anyOpen = ['.activities-view [data-card-id]:has([data-card-action="done"])']
  assert.deepEqual(find.targets, anyOpen)
  assert.deepEqual(done.targets, anyOpen)
  assert.equal(find.body, 'Find an open activity on the board.')
})

test('pager tour skips a page-size select inside a closed details menu', () => {
  const pages = tourStepsFor('list', {rowCount: 25})[2]
  const hiddenSize = fakeEl('select')
  hiddenSize.closest = selector =>
    selector === 'details:not([open])' ? {querySelector: () => fakeEl('summary')} : null
  const moreSummary = fakeEl('summary')
  const doc = fakeDocument({targets: {
    '#list-fnav [data-list-page-size]': [hiddenSize],
    '#list-fnav .data-pagination-more > summary': [moreSummary],
    '#list-fnav [data-list-page]:not(:disabled)': [],
    '#list-fnav [data-list-record]:not(:disabled)': [],
  }})
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  assert.equal(tour.start([pages]), true)
  assert.equal(drivers[0].config.steps[0].element, moreSummary)
})

test('pager tour chooses a usable page-size or page control', () => {
  const pages = tourStepsFor('list', {rowCount: 25})[2]
  const doc = fakeDocument({targets: {
    '#list-fnav [data-list-page-size]': [],
    '#list-fnav [data-list-page]:not(:disabled)': [fakeEl('button')],
    '#list-fnav [data-list-record]:not(:disabled)': [],
  }})
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  assert.equal(tour.start([pages]), true)
  assert.equal(drivers[0].config.steps[0].element, doc.querySelectorAll('#list-fnav [data-list-page]:not(:disabled)')[0])
})

test('tour contexts expose only reachable actions and organization sections', () => {
  const posted = tourStepsFor('record', {invoiceMode: 'record', invoiceStatus: 'posted'})
  assert.equal(posted[2].headline, 'Change status')
  assert.deepEqual(posted[2].targets, ['[data-act="Change status"]'])
  assert.equal(posted[2].body, 'Change this posted invoice\u2019s status or undo the posting before editing.')
  const draft = tourStepsFor('record', {invoiceMode: 'record', invoiceStatus: 'draft'})
  assert.deepEqual(draft[2].targets, ['[data-act="Modify"]'])
  const editing = tourStepsFor('record', {invoiceMode: 'edit', invoiceStatus: 'draft'})
  assert.equal(editing[2].headline, 'Save your changes')
  assert.deepEqual(editing[2].targets, ['[data-act="Save"]:not(:disabled)', '[data-act="Undo"]:not(:disabled)'])
  for (const status of ['canceled', 'inactive']) {
    const locked = tourStepsFor('record', {invoiceMode: 'record', invoiceStatus: status})
    assert.deepEqual(locked.map(s => s.id), ['pager', 'status'], `${status} teaches no disabled action`)
  }

  for (const [role, sections] of [
    ['administrator', ['overview', 'settings', 'users', 'application-sessions', 'database-sessions']],
    ['manager', ['overview', 'settings', 'users', 'application-sessions']],
    ['user', []],
  ]) {
    for (const section of [...sections, 'overview']) {
      const steps = tourStepsFor('organization', {role, section})
      assert.deepEqual(steps.map(step => step.id), sections.length && sections.includes(section)
        ? ['areas', 'role', 'section']
        : [])
      if (steps[2]) assert.equal(steps[2].targets[0], `#organization-section-${section}`)
    }
  }
})

test('geography open step stays reachable on the record and explains an empty result', () => {
  const [search, open] = tourStepsFor('geo-list')
  assert.ok(open.targets.includes('.geo-back-list'))
  assert.equal(open.fallback.body, 'Go Back and change the search.')
  assert.equal(open.fallback.target, search.target)
  const ar = createLocale()
  ar.setLocale('ar')
  assert.equal(ar.t(open.fallback.body), 'ارجع وغيّر البحث.')
})

test('notes tour teaches capture, group quick-add, then retrieval', () => {
  const steps = tourStepsFor('notes')
  assert.deepEqual(steps.map(s => s.id), ['capture', 'group', 'find'])
  assert.deepEqual(steps.map(s => s.target), ['.notes-view [data-collab-new]', '.notes-view [data-quick-add="draft"]', '.notes-view [data-collab-search]'])
  assert.deepEqual(steps.map(s => s.primary), ['Next', 'Next', 'Done'])
})

test('notes tour skips the group step when the list view has no quick-add', () => {
  const steps = tourStepsFor('notes', {listView: true})
  assert.deepEqual(steps.map(s => s.id), ['capture', 'find'])
  assert.deepEqual(steps.map(s => s.target), ['.notes-view [data-collab-new]', '.notes-view [data-collab-search]'])
})

test('notifications tour teaches unread, open, then pin', () => {
  const toggle = 'label[for="notifications-page-unread-only"]'
  const open = '.notifications-list-view button[data-list-open-record]'
  const pin = '#notification-modal-actions [data-notification-action="pin"]'
  const steps = tourStepsFor('notifications')
  assert.deepEqual(steps.map(s => s.id), ['unread', 'open', 'pin'])
  assert.deepEqual(steps.map(s => s.primary), ['Next', 'Next', 'Done'])
  assert.deepEqual(steps[0].targets, [`${toggle}:has(input:not(:checked))`])
  assert.equal(steps[0].fallback.target, toggle)
  // An unread notification first; the first in the list when none is unread.
  assert.deepEqual(steps[1].targets, [`${open}:has(.sr-only)`, open])
  assert.equal(steps[1].fallback.target, toggle)
  assert.deepEqual(steps[2].targets, [`${pin}[aria-pressed="false"]`])
  assert.equal(steps[2].fallback.target, pin)
  // The tour never removes a pin: it does not put the focus on the control.
  assert.equal(steps[2].fallback.focus, false)
  assert.equal(steps[2].closeFocus, '#notification-modal-close')

  const ar = createLocale()
  ar.setLocale('ar')
  for (const step of steps) {
    for (const copy of [step.headline, step.body, step.fallback?.body].filter(Boolean)) {
      assert.notEqual(ar.t(copy), copy, `Arabic for: ${copy}`)
      assert.ok(copy.length <= 75, `body budget: ${copy}`)
    }
  }
})

test('notifications tour does not promise a read change when nothing is unread', () => {
  assert.match(tourStepsFor('notifications', {hasUnread: true})[1].body, /marks it as read/)
  const [, open] = tourStepsFor('notifications', {hasUnread: false})
  assert.doesNotMatch(open.body, /as read/)
  const ar = createLocale()
  ar.setLocale('ar')
  assert.notEqual(ar.t(open.body), open.body)
})

test('a fallback focuses its target unless it asks not to', () => {
  const doc = fakeDocument({targets: {'.alt': [fakeEl('button')]}})
  const drivers = []
  const spotlight = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  const step = {id: 'a', targets: ['.missing'], headline: 'A', body: 'B', fallback: {target: '.alt'}}
  spotlight.start([step, {...step, id: 'b', fallback: {target: '.alt', focus: false}}])
  const [typing, explaining] = drivers[0].config.steps
  assert.equal(typeof typing.onHighlighted, 'function')
  assert.equal(explaining.onHighlighted, undefined)
})

test('opening the next screen does not advance a tour that already moved there', async () => {
  const row = fakeEl('button')
  let onClick
  row.addEventListener = (type, listener) => { onClick = listener }
  row.removeEventListener = () => {}
  const doc = fakeDocument({targets: {'.row': [row]}})
  const drivers = []
  const spotlight = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  spotlight.start([{id: 'a', target: '.row', headline: 'A', body: 'B', opensNext: true}])
  let index = 0
  drivers[0].getActiveIndex = () => index
  drivers[0].config.steps[0].onHighlightStarted(row)

  onClick()
  await tick()
  assert.equal(drivers[0].movedNext, 1)

  // The next screen's `enterWhen` moved the tour before the click's own turn.
  onClick()
  index = 1
  await tick()
  assert.equal(drivers[0].movedNext, 1)
})

test('the step counter follows the page direction instead of forcing LTR', () => {
  // "1 of 3" in Arabic must read "1 من 3" in order: no forced direction.
  assert.doesNotMatch(ATLASSIAN_SPOTLIGHT_CSS, /progress-text\{[^}]*direction:\s*ltr/)
})

test('every non-last step writes Next, even when the later step is not drawn yet', () => {
  const doc = fakeDocument({targets: {'.first': [fakeEl('div')]}})
  const drivers = []
  const spotlight = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  spotlight.start([
    {id: 'a', target: '.first', headline: 'A', body: 'B'},
    {id: 'b', targets: ['.later'], headline: 'C', body: 'D', deferred: true},
  ])
  const [first, last] = drivers[0].config.steps
  assert.equal(first.popover.doneBtnText, 'Next')
  assert.equal(last.popover.doneBtnText, undefined)
})

test('Next is disabled on an opening step while no notification can be selected', () => {
  const targets = {'.toggle': [fakeEl('label')]}
  const doc = fakeDocument({targets})
  const drivers = []
  const spotlight = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  spotlight.start([
    {id: 'a', target: '.toggle', headline: 'A', body: 'B'},
    {id: 'open', targets: ['.row'], fallback: {body: 'Turn the filter off', target: '.toggle'},
      headline: 'Open', body: 'Open it', deferred: true, opensNext: true},
  ])
  const render = drivers[0].config.steps[1].popover.onPopoverRender
  const classes = new Set()
  const nextButton = {disabled: false, classList: {toggle: (name, on) => (on ? classes.add(name) : classes.delete(name))}}
  render({nextButton}, {})
  assert.equal(nextButton.disabled, true)
  // driver.js greys out a button only through this class; the attribute alone looks enabled.
  assert.equal(classes.has('driver-popover-btn-disabled'), true)
  targets['.row'] = [fakeEl('button')]
  render({nextButton}, {})
  assert.equal(nextButton.disabled, false)
  assert.equal(classes.has('driver-popover-btn-disabled'), false)
})

test('a fallback keeps the focus where the person is typing when the list refills', () => {
  const search = fakeEl('input')
  const row = fakeEl('button')
  row.addEventListener = row.removeEventListener = () => {}
  const targets = {'.search': [search], '.row': []}
  const {doc, tour, drivers, changed} = pausableTour(targets)
  tour.start([{id: 'open', targets: ['.row'], fallback: {body: 'Search again', target: '.search'},
    headline: 'Open', body: 'Open it.', deferred: true, opensNext: true}])
  const open = drivers[0].config.steps[0]
  open.element()
  open.onHighlightStarted(search)
  doc.activeElement = search
  targets['.row'] = [row]
  changed()
  return tick().then(() => {
    assert.equal(drivers[0].movedTo, 0)
    // driver.js reports the new target once it has moved there.
    open.onHighlighted(row)
    assert.equal(row.focused, false)
    assert.equal(search.focused, false)

    // The next keystroke redraws the rows: neither old nor new target holds the focus.
    open.onHighlightStarted(row)
    row.isConnected = false
    const narrowed = fakeEl('button')
    narrowed.addEventListener = narrowed.removeEventListener = () => {}
    targets['.row'] = [narrowed]
    changed()
    return tick().then(() => {
      open.onHighlighted(narrowed)
      assert.equal(narrowed.focused, false)
    })
  })
})

test('every registered surface tour obeys the 1–3 step rule', () => {
  assert.deepEqual([...TOUR_SURFACES].sort(), ['activities', 'email', 'events', 'geo-list', 'geo-record', 'launchpad', 'list', 'notes', 'notifications', 'organization', 'profile', 'record']);
  for (const surface of TOUR_SURFACES) {
    const steps = tourStepsFor(surface);
    assert.ok(steps.length >= 1 && steps.length <= 3, `${surface} has ${steps.length} steps`);
    for (const step of steps) {
      assert.ok(step.id && (step.target || step.targets), `${surface}/${step.id} names a target`);
      assert.ok(step.headline && step.headline.length <= 27, `${surface}/${step.id} headline budget`);
      assert.ok(step.body && step.body.length <= 75, `${surface}/${step.id} body budget`);
    }
  }
  assert.equal(tourStepsFor('nope'), null);
  assert.equal(tourStepsFor(undefined), null);
  const a = tourStepsFor('record');
  const b = tourStepsFor('record');
  assert.notEqual(a, b);
  assert.notEqual(a[2].targets, b[2].targets);
});

test('driver styles (base + Atlassian) inject exactly once', () => {
  const doc = fakeDocument({targets: visibleTargets()});
  const drivers = [];
  createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)});
  createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)});
  const styles = doc.body.children.filter(c => c.id === SPOTLIGHT_STYLE_ID);
  assert.equal(styles.length, 1);
  assert.match(styles[0].textContent, /\.driver-popover/);
  assert.match(styles[0].textContent, /skey-spotlight/);
  assert.ok(!styles[0].textContent.includes('spotlight-pulse'), 'no pulse ring on targets');
  // A stray backtick would terminate the template literal and break boot.
  assert.ok(!styles[0].textContent.includes('`'), 'injected CSS holds no backticks');
});

test('start maps steps to driver config with resolved elements', () => {
  const doc = fakeDocument({targets: visibleTargets()});
  const drivers = [];
  const dict = {'Move between records': 'التنقل بين السجلات', of: 'من', Next: 'التالي', Back: 'رجوع', 'Done button': 'تم', Dismiss: 'إغلاق'};
  const tour = createSpotlight({document: doc, t: k => dict[k] || k, createDriver: fakeDriverFactory(drivers)});
  assert.equal(tour.start(STEPS()), true);
  assert.equal(tour.isActive(), true);
  assert.equal(drivers.length, 1);
  const [instance] = drivers;
  assert.equal(instance.driven, true);
  const {config} = instance;
  assert.equal(config.popoverClass, SPOTLIGHT_POPOVER_CLASS);
  assert.equal(config.nextBtnText, 'التالي');
  assert.equal(config.prevBtnText, 'رجوع');
  assert.equal(config.doneBtnText, 'تم');
  assert.equal(config.closeBtnLabel, 'إغلاق');
  assert.equal(config.progressText, '{{current}} من {{total}}');
  assert.equal(config.showProgress, true);
  assert.equal(config.steps.length, 3);
  // side/align split from placement; elements are first-visible matches.
  assert.deepEqual(config.steps.map(s => [s.popover.side, s.popover.align]), [['top', 'center'], ['bottom', 'center'], ['bottom', 'center']]);
  assert.deepEqual(config.steps.map(s => s.popover.title), ['التنقل بين السجلات', 'Track document status', 'Modify, then save']);
  const modify = doc.querySelectorAll('.modify')[0];
  assert.equal(config.steps[2].element, modify);
});

test('a deferred step resolves its target when it is entered', () => {
  const targets = {'.surface': [fakeEl('main')], '.follow-up': []}
  const doc = fakeDocument({targets})
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  const steps = [
    {target: '.surface', headline: 'Find', body: 'Find the item.'},
    {targets: ['.follow-up', '.surface'], deferred: true, headline: 'Follow up', body: 'Start a follow-up.'},
  ]

  assert.equal(tour.start(steps), true)
  const resolveActiveTarget = drivers[0].config.steps[1].element
  assert.equal(typeof resolveActiveTarget, 'function')
  assert.equal(resolveActiveTarget(), targets['.surface'][0])

  const followUp = fakeEl('button')
  targets['.follow-up'] = [followUp]
  assert.equal(resolveActiveTarget(), followUp)
});

test('a step is entered once the user action reveals its enterWhen target', async () => {
  const targets = {'.card': [fakeEl('article')], '.follow-up': []}
  const doc = fakeDocument({targets})
  const observers = []
  doc.defaultView = {MutationObserver: class {
    constructor(callback) { observers.push(callback) }
    observe() {}
    disconnect() {}
  }}
  const notify = () => observers.forEach(callback => callback([]))
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  tour.start([
    {target: '.card', headline: 'Find', body: 'Find it.'},
    {target: '.card', headline: 'Done', body: 'Mark it done.'},
    {targets: ['.follow-up', '.card'], enterWhen: '.follow-up', headline: 'Follow up', body: 'Schedule it.'},
  ])
  const [driver] = drivers
  let index = 1
  const moves = []
  driver.getConfig = () => ({animate: true})
  driver.getActiveIndex = () => index
  driver.moveTo = next => { index = next; moves.push(next) }

  notify()
  targets['.follow-up'] = [fakeEl('button')]
  notify()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(moves, [2])

  // Back keeps the user on the earlier step while the target stays visible.
  index = 1
  notify()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(moves, [2])
});

test('hidden targets filter out; no visible target starts nothing', () => {
  const doc = fakeDocument({targets: {'.pager': [fakeEl('div', HIDDEN_RECT)]}});
  const drivers = [];
  const tour = createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)});
  assert.equal(tour.start(STEPS()), false);
  assert.equal(tour.isActive(), false);
  assert.equal(drivers.length, 0);
});

test('kill switch OFF blocks start; turning OFF mid-tour destroys', () => {
  const doc = fakeDocument({targets: visibleTargets()});
  const drivers = [];
  const tour = createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)});
  tour.setEnabled(false);
  assert.equal(tour.isEnabled(), false);
  assert.equal(tour.start(STEPS()), false);
  assert.equal(drivers.length, 0);

  tour.setEnabled(true);
  assert.equal(tour.start(STEPS()), true);
  assert.equal(tour.isActive(), true);
  tour.setEnabled(false);
  assert.equal(drivers[0].destroyed, true);
  assert.equal(tour.isActive(), false);
  // Re-enabling starts nothing on its own.
  tour.setEnabled(true);
  assert.equal(tour.isActive(), false);
  assert.equal(drivers.length, 1);
});

test('trigger runs a single step without progress', () => {
  const doc = fakeDocument({targets: visibleTargets()});
  const drivers = [];
  const tour = createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)});
  assert.equal(tour.trigger(STEPS()[0]), true);
  assert.equal(drivers[0].config.steps.length, 1);
  assert.equal(drivers[0].config.showProgress, false);
  assert.equal(tour.trigger(STEPS()[0]), false, 'no second tour while active');
});

test('dismiss returns focus to the invoker rather than to the dismissed menu item', async () => {
  const invoker = fakeEl('button')
  const doc = fakeDocument({targets: visibleTargets()})
  doc.body.appendChild(invoker)
  const drivers = []
  const tour = createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)})
  tour.start(STEPS(), invoker)
  tour.dismiss()
  await tick()
  assert.equal(invoker.focused, true)
})

test('a tour that ends over a dialog leaves the focus in it, else on the invoker', async () => {
  const close = fakeEl('button')
  const targets = {...visibleTargets(), '.close': [close]}
  const finishOn = async () => {
    const invoker = fakeEl('button')
    const doc = fakeDocument({targets})
    doc.body.appendChild(invoker)
    doc.body.appendChild(close)
    close.focused = false
    const drivers = []
    const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
    tour.start([{id: 'a', target: '.pager', headline: 'A', body: 'B', closeFocus: '.close'}], invoker)
    drivers[0].config.steps[0].onHighlightStarted(targets['.pager'][0])
    drivers[0].destroy()
    await tick()
    return {close: close.focused, invoker: invoker.focused}
  }
  assert.deepEqual(await finishOn(), {close: true, invoker: false})
  targets['.close'] = []
  assert.deepEqual(await finishOn(), {close: false, invoker: true})
})

test('dismiss clears state even when the driver skips onDestroyed', async () => {
  // Regression: driver.js skips onDestroyed when destroyed mid-transition
  // (its step state lands only after the enter animation), so dismiss()
  // must not depend on the hook firing.
  const silentFactory = configs => {
    const instances = [];
    const factory = config => {
      configs.push(config);
      const instance = {
        config,
        drive() {},
        destroy() {},
        moveNext() {},
        movePrevious() {},
      };
      instances.push(instance);
      return instance;
    };
    factory.instances = instances;
    return factory;
  };
  const configs = [];
  const factory = silentFactory(configs);
  const invoker = fakeEl('button');
  const doc = fakeDocument({targets: visibleTargets()});
  doc.body.appendChild(invoker);
  const tour = createSpotlight({document: doc, t: k => k, createDriver: factory});
  assert.equal(tour.start(STEPS(), invoker), true);
  tour.dismiss();
  assert.equal(tour.isActive(), false);
  await tick();
  assert.equal(invoker.focused, true);
  // A fresh tour starts cleanly afterwards.
  assert.equal(tour.start(STEPS(), invoker), true);
  assert.equal(factory.instances.length, 2);
});

test('next/back delegate to the driver; dismiss destroys and returns focus', async () => {
  const invoker = fakeEl('button');
  const doc = fakeDocument({targets: visibleTargets()});
  doc.body.appendChild(invoker);
  const drivers = [];
  const tour = createSpotlight({document: doc, t: k => k, createDriver: fakeDriverFactory(drivers)});
  tour.next();
  tour.back();
  tour.dismiss();
  tour.start(STEPS(), invoker);
  tour.next();
  tour.back();
  assert.equal(drivers[0].movedNext, 1);
  assert.equal(drivers[0].movedPrev, 1);
  tour.dismiss();
  assert.equal(drivers[0].destroyed, true);
  assert.equal(tour.isActive(), false);
  await tick();
  assert.equal(invoker.focused, true);
});

test('RTL flips physical sides before handing to driver.js', () => {
  const doc = fakeDocument({targets: {'.x': [fakeEl('div')]}});
  const drivers = [];
  const tour = createSpotlight({document: doc, t: k => k, getDirection: () => 'rtl', createDriver: fakeDriverFactory(drivers)});
  tour.start([{id: 'x', target: '.x', headline: 'H', body: 'B', placement: 'left-start'}]);
  assert.deepEqual(
    [drivers[0].config.steps[0].popover.side, drivers[0].config.steps[0].popover.align],
    ['right', 'start']
  );
});

// driver.js skips onDestroyed when Done lands before the step has finished
// entering. A tour that is gone must not keep reporting itself as running.
test('a tour driver.js tore down without the hook is no longer active', () => {
  const doc = fakeDocument({targets: visibleTargets()});
  const drivers = [];
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)});
  tour.start(STEPS());
  drivers[0].isActive = () => false;
  assert.equal(tour.isActive(), false);
  assert.equal(tour.start(STEPS()), true);
});

test('internal mail tour teaches search, open and compose in three steps', () => {
  const steps = tourStepsFor('email')
  assert.deepEqual(
    steps.map(step => step.id),
    ['search', 'open', 'compose']
  )
  assert.equal(steps.at(-1).primary, 'Done')
})

test('geography list tour finds a location, opens it and inspects its parent', () => {
  const [search, open, parent] = tourStepsFor('geo-list');
  assert.deepEqual([search.id, open.id, parent.id], ['search', 'open', 'parent']);
  assert.deepEqual(open.targets, [
    '.geo-list-view button[data-list-open-record="AIN"]',
    '.geo-list-view button[data-list-open-record]',
    '.geo-back-list',
  ], 'falls back to any listed location when the seeded one is absent');
  assert.equal(open.opensNext, true);
  assert.equal(parent.deferred, true);
  assert.equal(parent.backTarget, '.geo-back-list');
});

test('geography record tour only explains the parent and matches the record mode', () => {
  const view = tourStepsFor('geo-record');
  const edit = tourStepsFor('geo-record', {geoEditing: true});
  assert.deepEqual(view.map(step => step.id), ['parent']);
  assert.match(view[0].body, /Modify changes it; New adds another/);
  assert.doesNotMatch(edit[0].body, /Modify/);
  assert.equal(view[0].deferred, undefined);
  assert.equal(view[0].backTarget, undefined);
});

test('a deferred step waits for its screen; an opening step drives the app there', async () => {
  const opener = fakeEl('button');
  let returned = 0;
  let clicked;
  opener.addEventListener = (type, listener) => { if (type === 'click') clicked = listener; };
  opener.click = () => clicked();
  const back = fakeEl('button');
  back.click = () => { returned += 1; };
  const targets = {'.open': [opener], '.back': [back]};
  const drivers = [];
  const spotlight = createSpotlight({document: fakeDocument({targets}), createDriver: fakeDriverFactory(drivers)});

  spotlight.start([
    {id: 'open', target: '.open', headline: 'a', body: 'b', opensNext: true},
    {id: 'parent', target: '.parent', headline: 'c', body: 'd', deferred: true, backTarget: '.back'},
  ]);

  const [openStep, parentStep] = drivers[0].config.steps;
  openStep.onHighlightStarted(opener);
  openStep.popover.onNextClick();
  await tick();
  assert.equal(drivers[0].movedNext, 1, 'the click itself advances the tour, once');

  const parent = fakeEl('select');
  targets['.parent'] = [parent];
  assert.equal(parentStep.element(), parent);
  parentStep.popover.onPrevClick();
  await tick();
  assert.equal(returned, 1);
  assert.equal(drivers[0].movedPrev, 1);
});

test('an opening step with nothing to open stays put so Back still works', () => {
  const targets = {'.search': [fakeEl('input')]};
  const drivers = [];
  const spotlight = createSpotlight({document: fakeDocument({targets}), createDriver: fakeDriverFactory(drivers)});
  spotlight.start([
    {id: 'search', target: '.search', headline: 'a', body: 'b'},
    {id: 'open', target: '.open', headline: 'c', body: 'd', opensNext: true, deferred: true},
  ]);
  drivers[0].config.steps[1].popover.onNextClick();
  assert.equal(spotlight.isActive(), true);
  assert.equal(drivers[0].movedNext, 0);
});

test('an opening step does not activate its fallback target as the open action', async () => {
  const search = fakeEl('input')
  const listeners = new Set()
  let clicks = 0
  search.addEventListener = (type, listener) => listeners.add(listener)
  search.removeEventListener = (type, listener) => listeners.delete(listener)
  search.click = () => {
    clicks += 1
    for (const listener of listeners) listener()
  }
  const drivers = []
  const spotlight = createSpotlight({document: fakeDocument({targets: {'.open': [], '.search': [search]}}), createDriver: fakeDriverFactory(drivers)})
  spotlight.start([{
    id: 'open', targets: ['.open'], headline: 'Open a location', body: 'Select a result.', opensNext: true,
    fallback: {body: 'Go Back and change the search.', target: '.search'},
  }])
  const step = drivers[0].config.steps[0]
  step.onHighlightStarted(search)
  step.popover.onNextClick()
  await tick()
  assert.equal(clicks, 0)
  assert.equal(drivers[0].movedNext, 0)
})

test('closing a tour removes the pending click listener', () => {
  const opener = fakeEl('button');
  const listeners = new Set();
  opener.addEventListener = (type, listener) => listeners.add(listener);
  opener.removeEventListener = (type, listener) => listeners.delete(listener);
  const drivers = [];
  const spotlight = createSpotlight({document: fakeDocument({targets: {'.open': [opener]}}), createDriver: fakeDriverFactory(drivers)});
  const steps = [{id: 'open', target: '.open', headline: 'a', body: 'b', opensNext: true}];

  for (const close of [() => spotlight.dismiss(), () => drivers.at(-1).destroy()]) {
    spotlight.start(steps);
    drivers.at(-1).config.steps[0].onHighlightStarted(opener);
    assert.equal(listeners.size, 1);
    close();
    assert.equal(listeners.size, 0);
  }
  spotlight.start(steps);
  const [step] = drivers.at(-1).config.steps;
  step.onHighlightStarted(opener);
  step.onDeselected();
  assert.equal(listeners.size, 0, 'leaving the step removes it too');
});

test('a tour whose first deferred target is not on screen does not start', () => {
  const drivers = [];
  const spotlight = createSpotlight({document: fakeDocument(), createDriver: fakeDriverFactory(drivers)});
  assert.equal(spotlight.start([{id: 'search', target: '.search', headline: 'a', body: 'b', deferred: true}]), false);
  assert.equal(drivers.length, 0);
});

test('a deferred step follows its target when the screen redraws it', () => {
  const first = fakeEl('button');
  const targets = {'.open': [first]};
  const observers = [];
  const doc = fakeDocument({targets});
  doc.defaultView = {MutationObserver: class {
    constructor(callback) { observers.push(callback); }
    observe() {}
    disconnect() {}
  }};
  const moves = [];
  const drivers = [];
  const factory = fakeDriverFactory(drivers);
  const spotlight = createSpotlight({document: doc, createDriver: config => Object.assign(factory(config), {
    getConfig: () => ({animate: true}),
    getActiveIndex: () => 0,
    moveTo: index => moves.push(index),
  })});
  spotlight.start([{id: 'open', target: '.open', headline: 'a', body: 'b', deferred: true}]);
  drivers[0].config.steps[0].onHighlightStarted(first);

  const redraw = () => observers.forEach(callback => callback([]));
  redraw();
  assert.deepEqual(moves, [], 'an unchanged target is left alone');

  first.getBoundingClientRect = () => ({width: 0, height: 0});
  targets['.open'] = [fakeEl('button')];
  redraw();
  assert.deepEqual(moves, [0]);
});

test('Events tour teaches the week, event inspection, and scheduling with an empty-period fallback', () => {
  const steps = tourStepsFor('events')
  assert.deepEqual(steps.map(step => step.id), ['week', 'inspect', 'schedule'])
  assert.deepEqual(steps.map(step => step.primary), ['Next', 'Next', 'Done'])
  assert.equal(steps[0].advanceOnClick, true)
  assert.equal(steps[0].target, '.events-view [data-cal-modes] [data-value="week"]')
  assert.equal(steps[1].target, '.events-view [data-cal-item], .events-view [data-agenda-event]')
  assert.match(steps[1].body, /Open an event to inspect/)
  assert.equal(steps[1].fallback.headline, 'No events in this period')
  assert.match(steps[1].fallback.body, /Next week.*Reopen the tour/)
  assert.equal(steps[1].fallback.target, '.events-view [data-cal-next]')
  assert.equal(steps[2].advanceOnClick, true)
  assert.equal(steps[2].target, '.events-view [data-collab-new]')
})

test('a step with a fallback picks its content when it is entered, not when the tour starts', () => {
  const event = fakeEl('button')
  const arrow = fakeEl('button')
  const targets = {'.week': [fakeEl('button')], '.event': [event], '.next': [arrow]}
  const {tour, drivers} = pausableTour(targets)
  tour.start([
    {id: 'week', target: '.week', headline: 'Week', body: 'Switch view.', advanceOnClick: true},
    {id: 'inspect', target: '.event', headline: 'Open an event', body: 'Open it.',
      fallback: {headline: 'No events', body: 'Browse.', target: '.next'}},
  ])
  const [week, inspect] = drivers[0].config.steps
  assert.equal(week.advanceOnClick, true)
  assert.equal(inspect.popover.title, 'Open an event')

  targets['.event'] = []
  assert.equal(inspect.popover.title, 'No events')
  assert.equal(inspect.popover.description, 'Browse.')
  assert.equal(inspect.element(), arrow)

  targets['.event'] = [event]
  assert.equal(inspect.popover.title, 'Open an event')
  assert.equal(inspect.element(), event)
})

test('a fallback step re-anchors when the screen re-renders under it', () => {
  const arrow = fakeEl('button')
  arrow.isConnected = true
  const targets = {'.event': [], '.next': [arrow]}
  const {tour, drivers, changed} = pausableTour(targets)
  tour.start([{id: 'inspect', target: '.event', headline: 'Event', body: 'Open it.',
    fallback: {headline: 'No events', body: 'Browse.', target: '.next'}}])
  const inspect = drivers[0].config.steps[0]
  inspect.element()
  inspect.onHighlightStarted(arrow)
  changed()
  assert.equal(drivers[0].movedTo, undefined)

  arrow.isConnected = false
  const replacement = fakeEl('button')
  targets['.next'] = [replacement]
  changed()
  return tick().then(() => {
    assert.equal(drivers[0].movedTo, 0)
    assert.equal(replacement.focused, true)
  })
})

test('advanceOnClick retains a click received during step entry', async () => {
  const target = fakeEl('button')
  let clicked
  target.addEventListener = (type, listener) => { if (type === 'click') clicked = listener }
  const doc = fakeDocument({targets: {'.week': [target]}})
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: config => {
    const instance = {
      config,
      index: 0,
      drive() {},
      getActiveIndex() { return this.index },
      getActiveElement() { return target },
      moveNext() { this.index += 1 },
      destroy() {},
    }
    drivers.push(instance)
    return instance
  }})
  tour.start([{id: 'week', target: '.week', headline: 'Week', body: 'Switch.', advanceOnClick: true}])
  drivers[0].config.steps[0].onHighlightStarted(target)
  clicked()
  await tick()
  assert.equal(drivers[0].index, 1)
})

test('driver restores invoker focus after dismissing its own dialog', async () => {
  const invoker = fakeEl('button')
  const popover = fakeEl('div')
  popover.closest = selector => selector === '.driver-popover' || selector === '[role="dialog"], [role="alertdialog"]' ? popover : null
  const doc = fakeDocument({targets: visibleTargets()})
  doc.body.appendChild(invoker)
  doc.body.appendChild(popover)
  doc.activeElement = popover
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  tour.start(STEPS(), invoker)
  tour.dismiss()
  await tick()
  assert.equal(invoker.focused, true)
})

test('future spotlight targets resolve against the current screen when reached', () => {
  const previous = fakeEl('button')
  const replacement = fakeEl('button')
  const targets = {
    '.week': [fakeEl('button')],
    '.event': [previous],
  }
  const doc = fakeDocument({targets})
  const drivers = []
  const tour = createSpotlight({document: doc, createDriver: fakeDriverFactory(drivers)})
  const inspect = {id: 'event', target: '.event', headline: 'Event', body: 'Inspect it.', placement: 'bottom', deferred: true}
  assert.equal(tour.start([
    {id: 'week', target: '.week', headline: 'Week', body: 'Switch view.', placement: 'bottom'},
    inspect,
  ]), true)

  const [instance] = drivers
  assert.equal(instance.config.skipMissingElement, true)
  assert.equal(typeof instance.config.steps[1].element, 'function')
  targets['.event'] = [replacement]
  assert.equal(instance.config.steps[1].element(), replacement)
})


test('finishing a tour keeps focus inside a dialog opened by the active target', async () => {
  const doc = fakeDocument({targets: visibleTargets()});
  const invoker = fakeEl('button');
  const dialog = fakeEl('div');
  const input = fakeEl('input');
  dialog.contains = node => node === dialog || node === input;
  input.closest = selector => selector === '[role="dialog"], [role="alertdialog"]' ? dialog : null;
  input.focus = () => { input.focused = true; doc.activeElement = input }
  invoker.focus = () => { invoker.focused = true; doc.activeElement = invoker }
  doc.body.appendChild(invoker);
  doc.body.appendChild(dialog);
  const drivers = [];
  const tour = createSpotlight({document: doc, createDriver: config => {
    const instance = {
      config,
      drive() {},
      destroy() {
        if (this.destroyed) return
        this.destroyed = true
        config.onDestroyed?.()
        invoker.focus()
      },
    }
    drivers.push(instance)
    return instance
  }});
  tour.start(STEPS(), invoker);

  doc.activeElement = input;
  drivers[0].destroy();
  await tick();
  assert.equal(invoker.focused, true, 'driver restored its captured invoker before the dialog focus was restored');
  assert.equal(doc.activeElement, input);
  assert.equal(tour.isActive(), false);
});


test('a step pauses the tour while its panel is open, then resumes at the next step', () => {
  const targets = {'.event': [fakeEl('button')], '.new': [fakeEl('button')], '.close': []}
  const doc = fakeDocument({targets})
  const observers = []
  const changed = () => observers.forEach(callback => callback())
  doc.defaultView = {MutationObserver: class {
    constructor(callback) { this.callback = callback }
    observe(node) { if (node === doc.body) observers.push(this.callback) }
    disconnect() {}
  }}
  const drivers = []
  const factory = fakeDriverFactory(drivers)
  const tour = createSpotlight({document: doc, createDriver: config => Object.assign(factory(config), {
    getActiveIndex: () => 0,
    drive(index = 0) { this.startedAt = index },
  })})
  tour.start([
    {id: 'inspect', target: '.event', headline: 'Event', body: 'Open it.', pauseWhileOpen: '.close'},
    {id: 'schedule', target: '.new', headline: 'New', body: 'Schedule.'},
  ])

  targets['.close'] = [fakeEl('button')]
  changed()
  assert.equal(drivers[0].destroyed, true)
  assert.equal(tour.isActive(), true)

  targets['.close'] = []
  changed()
  assert.equal(drivers.length, 2)
  assert.equal(drivers[1].startedAt, 1)
})

test('closing the panel with Escape resumes only after the key is released', async () => {
  const targets = {'.event': [fakeEl('button')], '.new': [fakeEl('button')], '.close': []}
  const doc = fakeDocument({targets})
  const listeners = {}
  doc.addEventListener = (type, listener) => { listeners[type] = listener }
  doc.removeEventListener = type => { delete listeners[type] }
  const observers = []
  const changed = () => observers.forEach(callback => callback())
  doc.defaultView = {MutationObserver: class {
    constructor(callback) { this.callback = callback }
    observe(node) { if (node === doc.body) observers.push(this.callback) }
    disconnect() {}
  }}
  const drivers = []
  const factory = fakeDriverFactory(drivers)
  const tour = createSpotlight({document: doc, createDriver: config => Object.assign(factory(config), {getActiveIndex: () => 0})})
  tour.start(PAUSING_STEPS())
  targets['.close'] = [fakeEl('button')]
  changed()

  listeners.keydown({key: 'Escape'})
  targets['.close'] = []
  changed()
  assert.equal(drivers.length, 1)
  listeners.keyup({key: 'Escape'})
  await tick()
  assert.equal(drivers.length, 2)
})

/* A spotlight over a fake screen whose mutations the test fires by hand. */
function pausableTour(targets) {
  const doc = fakeDocument({targets})
  const listeners = {}
  doc.addEventListener = (type, listener) => { listeners[type] = listener }
  doc.removeEventListener = type => { delete listeners[type] }
  const observers = []
  doc.defaultView = {MutationObserver: class {
    constructor(callback) { this.callback = callback }
    observe(node) { if (node === doc.body) observers.push(this.callback) }
    disconnect() {}
  }}
  const drivers = []
  const factory = fakeDriverFactory(drivers)
  const tour = createSpotlight({document: doc, createDriver: config => Object.assign(factory(config), {
    index: 0,
    getActiveIndex() { return this.index },
    drive(index = 0) { this.index = index },
    moveTo(index) { this.movedTo = index },
  })})
  return {doc, tour, drivers, listeners, changed: () => observers.forEach(callback => callback())}
}

const PAUSING_STEPS = () => [
  {id: 'inspect', target: '.event', headline: 'Event', body: 'Open it.', pauseWhileOpen: '.close'},
  {id: 'schedule', target: '.new', headline: 'New', body: 'Schedule.'},
]

test('a tour with no reachable step left after its panel closes ends and can restart', () => {
  const targets = {'.event': [fakeEl('button')], '.new': [fakeEl('button')], '.close': []}
  const {tour, drivers, changed} = pausableTour(targets)
  tour.start(PAUSING_STEPS())
  targets['.close'] = [fakeEl('button')]
  changed()
  targets['.close'] = []
  targets['.new'] = []
  changed()

  assert.equal(drivers.length, 1)
  assert.equal(tour.isActive(), false)
  assert.equal(tour.start(PAUSING_STEPS()), true)
})

test('dismissing a paused tour leaves the focus with the open panel', async () => {
  const targets = {'.event': [fakeEl('button')], '.new': [fakeEl('button')], '.close': []}
  const {doc, tour, changed} = pausableTour(targets)
  const invoker = fakeEl('button')
  doc.body.appendChild(invoker)
  tour.start(PAUSING_STEPS(), invoker)
  targets['.close'] = [fakeEl('button')]
  changed()

  tour.setEnabled(false)
  await tick()
  assert.equal(tour.isActive(), false)
  assert.equal(invoker.focused, false)
})
