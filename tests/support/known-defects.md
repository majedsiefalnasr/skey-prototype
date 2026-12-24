# Known defects (baseline ledger)

**Branch status — 2026-11-28 (#59):** the current status of every entry on
`feat/ads-alignment` is in [Status on feat/ads-alignment](#status-on-featads-alignment-59-2026-11-28)
at the end of this file. The sections before it are historical records.

**Delivery update — 2026-10-17:** the preservation-only wording below describes
the original component refactor. The approved
`docs/superpowers/plans/2026-10-17-skey-demo-prototype-delivery.md` explicitly
authorizes correcting #1–5 and #7–12. Their current implementation and
verification status is recorded below. Historical regression measurements,
including the 76-failure record, remain unchanged. Prototype acceptance is
pending per-path visual approval and the final full regression run.

Source: `audit/app-shell-prototype-audit-2026-09-13.md` (untracked in the main
worktree; preserved there per the plan's execution rules). 12 distinct issues
were found against the current `concepts/app-shell.html` prototype: 1 P0,
5 P1, 6 P2, 0 P3.

This refactor (`docs/superpowers/plans/2026-09-13-app-shell-components.md`)
preserves observable behavior, including these defects, with **one explicit
exception**: issue 6 (customer restoration reload exception), fixed in Task 11
as the plan's single allowed behavior correction. Every other defect below is
carried forward unchanged by design — parity tests must not "fix" them, and
no test in this suite may pass by silently accepting a defect as permanently
correct behavior. Passing parity screenshots capture the defect's *current*
visual state, not an endorsement that the state is desired.

## P0 — Blocking

1. **Mobile email leaves effectively no space for the reader or composer.**
   `.email-app` is 306px wide at 390px viewport; `.email-reading` gets only
   4px. Reproduce: open an email via Notifications -> Email, set viewport to
   390x900. Not exercised as a passing assertion here; out of scope for this
   refactor (Responsive design).

   **Resolved (VQA-01); re-checked 2026-12-10.** At 390px the reader and
   composer are usable, left to right and right to left. `messaging.spec.mjs`
   now sends a message on the mobile projects.

## P1 — Major

2. **List pagination Previous/Next buttons have no accessible name.**
   `renderShellPager` generates icon-only `.data-pagination-prev` /
   `.data-pagination-next` buttons with `aria-hidden="true"` SVGs and no
   label. Affects invoice, customer, and geo lists alike.

3. **Mobile Columns/view-selection triggers lose their accessible name.**
   At <=620px, `.data-toolbar-label-text` is `display:none` and the
   containing `<summary>` has no independent accessible name.

4. **Selected navigation/pagination text fails light-theme contrast.**
   `.nc1-item.current` and `.data-pagination-page.is-current` render at
   ~4.28:1 in standard light mode (below the 4.5:1 AA minimum for the text
   size). Dark/high-contrast selected states were not found to reproduce
   this.

5. **Switching email messages silently discards an unsent draft.**
   `renderEmailReading`/`renderComposeNew` replace the reader's `innerHTML`
   with no save/discard/stay guard, unlike the customer record's unsaved-work
   guard.

6. **FIXED in Task 11 — Restoring Customer Create mode threw during reload.**
   `renderCustomerRecordChrome` (around `setCustomerMode` / `restoreState`)
   used to throw `TypeError: Cannot set properties of null (setting
   'innerHTML')` on reload when Prototype Controls had "Creating a new
   customer" saved, because the customer view was deferred/detached when
   the restoration handler queried it via `document.getElementById`. This
   was the *only* defect this refactor was allowed to fix, and only in
   Task 11. Task 7 root-scoped record.js's DOM queries against the
   retained `.customer-record-view` root (removing the null-lookup
   anti-pattern); Task 11 completed the fix by having main.js read saved
   prototype state via `readPrototypeState(sessionStorage)` before any
   page activates and apply customer-mode/customer-layout through
   `customers.setMode`/`setLayout` directly (safe at any time — they only
   touch the DOM once the record page is active), and by adding permanent
   `#customer-mode`/`#customer-layout` change listeners in record.js
   (mirroring the invoice record's own `#mode`/`#st`/`#pay`/`#dirty`
   listeners) so those controls actually take effect at all. See
   `tests/lifecycle.spec.mjs`'s "customer mode restores after reload
   without a null-root exception" test (no longer expected-failure) and
   `concepts/app/prototype/controls.js`'s module comment for the full
   mechanism.

## P2 — Minor / prototype correctness

7. **Internal Mail and other unmapped destinations fall back to an invoice.**
   `setNavCurrent`'s `viewByNavLabel[label] || 'record'` fallback means
   clicking "Internal Mail" opens Sales Invoice 126 instead of Email, even
   though Email is fully implemented and reachable via Notifications. Any
   parity test that opens Email must go through Notifications -> Email, not
   the Internal Mail shortcut, and must preserve this fallback rather than
   route around it silently.
   *Update 2026-10-13 (collaboration suite):* Internal Mail, Events,
   Activities, Notes and People Data now map to their own views; other
   unmapped rows still fall back to the invoice. Parity tests keep opening
   Email through Notifications.

8. **Opening an invoice changes its number without loading matching data/status.**
   `openInvoiceRecord` only updates `state.docNo`; the shared invoice
   fixture, status, and payment mode do not change to match the row that was
   opened (e.g. Draft invoice 144 opens showing Posted, read-only fields).

9. **Simulated totals advertise empty pages and contradict the statistics.**
   `DATA_LIST_SIMULATED_TOTAL` (125 for invoices, 72 for customers) is
   unrelated to the actual fixture row counts (8 invoices, 3 customers), so
   page 2 of any list claims rows exist yet renders "No … match this view."

10. **Coarse-pointer rules omit several shared list controls.**
    Filter/Columns/view `<summary>` triggers, row-action summaries, the
    select-all checkbox, and the page-size select remain below 44px even
    under a confirmed `(pointer: coarse)` touch context, though many topbar
    buttons correctly expand.

11. **Mobile statistics push the primary list below the initial viewport.**
    At 390x900 the four invoice statistics cards occupy ~489px of a ~543px
    scrolling canvas, so the table begins below the visible fold on first
    load (recoverable by scrolling).

12. **Chart dependency blocks every initial page load, including Home.**
    ApexCharts loads as a classic, non-deferred external `<script>` in
    `<head>` before body parsing, even though the initial Home screen never
    renders a chart.

13. **Assistant drawer does not close with Escape.** *(Fixed 2026-09-30.)*
    `tests/messaging.spec.mjs`'s "assistant proposal answers and closes with
    Escape" test failed: `#aiscrim` kept its `open` class after `Escape` was
    pressed. Found during the Tailwind utility migration's
    (`docs/superpowers/plans/2026-09-14-tailwind-migration.md`) Task 6 and
    Task 7 test runs, but confirmed unrelated to that migration by two
    independent checks (Task 6's implementer and its task reviewer, then
    Task 7): every migration task's diff range is silent on
    `concepts/app/shell/main.js`, any keyboard-handling file, and
    `concepts/app/components/assistant/*.js` — a pre-existing gap in the
    prototype's Escape-key wiring, not something the migration introduced.
    `components/assistant/assistant.js` now binds a `keydown` listener that
    calls `closeAI()` (scoped by `pageAbort.signal`). The test's own
    assertion was also repaired: `toHaveClass(/open/)` matches the
    `[&.open]:block` utility in the element's class list, so the drawer's
    open/closed state is now asserted with `toBeVisible()` / `toBeHidden()`.

## Known failing tests at the collaboration-suite merge (2026-10-16)

Measured with `npx playwright test` (all 7 projects) against `npm run dev`,
on `main` at `ab21018` and on `feat/collaboration-suite` at `566756e`.
`main` fails 57 tests; the branch fails 80 (55 shared, 2 fixed by the
branch, 25 branch-only). These are recorded, not hidden: no test or
baseline was changed to make them pass.

14. **`parity › record` fails on desktop (out of scope).**
    `record.png` differs by 18 pixels around the title's star icon and the
    Customer No. lookup's dropdown arrow. Kept as a deliberate, documented
    failure; the baseline is not re-captured.

15. **Non-desktop parity baselines predate intentional collaboration-suite
    UI changes.** The branch re-captured only `desktop/email.png`; the other
    six projects still hold the earlier images, so 18 snapshots fail:
    - `customer-record` on all six non-desktop projects, and `record` on
      all of them except desktop-high-contrast-dark — a few-pixel
      select-arrow difference from the form primitives change (`d2e7a64`).
    - `email` on all six non-desktop projects — the Internal Mail redesign.
    - `launchpad` on mobile-rtl.
    Re-capturing them is pending an explicit decision.

16. **`data-list-component › toolbar data-menus dismiss with Escape and
    outside click` fails on mobile-touch and mobile-rtl (test design).** At
    390px the Columns popover covers the search input the test clicks as its
    "outside" target, so the click lands inside the popover and times out.
    Passes on all desktop projects. The app behaviour is not at fault.

17. **Failures inherited from `main` (55 tests).** Mostly mobile-rtl (25)
    and mobile-touch (11): customer-record lifecycle and invoice record
    flows time out on clicks, and several data-list / messaging element
    screenshots differ. Present on `main` before the merge; not introduced
    by the collaboration suite.

18. **Load-sensitive tests.** `help-screens-consistency` ("a new person can
    be saved…", "translated copy keeps its spacing…") on desktop-dark and
    `components` ("print dialog traps Tab…", "a simulated failure resets
    busy state…") on desktop-high-contrast-dark failed in the full parallel
    run but passed in isolated reruns (`--repeat-each=2`).
    *Update 2026-10-16:* later investigation traced these, and similar
    boot-time failures in other full runs, to the dev server: `npm run dev`
    rebuilds `dist/` before every document request, and `build.mjs`'s
    removal of the previous `.dist-old-*` directory intermittently fails
    with `ENOTEMPTY` when macOS writes a `.DS_Store` into it, so the
    request is answered `500 Build failed`. A full run against one frozen
    static build (`node scripts/serve.mjs --root <copy of dist> --port
    4177`, `PARITY_URL` pointed at it, `--workers=2 --retries=0` under
    `caffeinate -dims`) showed none of them.

19. **Sign-in focus race: a delayed autofocus can move a password into the
    username field (exists on `main`).** `show()` in
    `concepts/app/pages/signin/signin.js:226` focuses the newly shown pane's
    `data-si-focus` target after `setTimeout(..., 60)`; for pane 2 that is
    `#si-user`. When that timer fires late (busy main thread), focus
    returns to `#si-user` while the password is being filled, so the
    password text is appended to the username and the demo check rejects
    the credentials.
    - **Confirmed** for `signin-pages.spec.mjs` › "password sign-in as a
      different identity does not carry the prefilled branch". In every
      captured failure the page snapshot shows `Username: adminskey123`, an
      empty Password, and the alert "Invalid credentials in this demo — try
      admin / skey123.", so the save pane never appears. Failed in the
      static full run on desktop-high-contrast-light and mobile-rtl.
      Targeted reruns (frozen static build, `--workers=2 --retries=0`,
      `--repeat-each=10`): desktop-high-contrast-light 2/10, desktop 1/10,
      mobile-touch 2/10, mobile-rtl 0/10, desktop-dark 0/10; mobile-touch
      with `--trace=retain-on-failure` 6/10 (higher under trace-recording
      load). A standalone script without the test runner's parallel load
      reproduced 0/75.
    - **Inferred, not confirmed** for `signin-gate.spec.mjs` › "logging
      out shows the gate, and signing in again lands on the default entry"
      (failed once on desktop-dark in the static full run, waiting for
      `#si-save-not-now`). Its `signIn()` helper fills `#si-user` then
      `#si-pass` right after a pane change, and the symptom matches (the
      save step never appears), but 20 reruns (desktop-dark, desktop)
      passed and no failing snapshot was captured.
    - Not introduced by the collaboration-suite merge: `ab21018..9386bdd`
      does not touch `signin.js` or either test; the delayed focus dates
      from `82708ac` (2026-10-06).


    *Update 2026-10-16, `feat/prototype-quality-pass`: fixed and verified.*
    The email-first password pane removes `#si-user`, eliminating the
    original two-field failure path. Shared pane focus now cancels older
    callbacks, checks the active transition/visibility, and skips autofocus
    after focus, pointer, keyboard or input interaction in the new pane,
    including when focus subsequently leaves it. Deactivation also cancels
    pending focus. The historical `signin-gate` connection above remains
    inferred; this update does not retroactively establish its cause.
    - Both deterministic focus regressions fail with the guard disabled
      in a temporary build, and pass with the guard enabled.
    - Four focus/password-manager/keyboard regressions repeated 20 times
      across all seven projects: **560 passed**, two workers, no retries.
    - Final revision: **182/182 sign-in tests passed** within the complete
      frozen-build run; the identity/reload test also passed separately on
      all seven projects. Unit tests: **143 passed**; build succeeded.
    - Full regression: **1,193 passed, 76 failed, 516 skipped** (29.1 min).
      Exact project/test-name comparison reproduces entries 14/15/16/17
      as 1/18/2/55 failures, with no additions or missing failures. This
      preserves the known-failure baseline; it does not make the suite
      healthy. All nine existing parity surfaces ran on every project.
    - No visual baselines were updated. This fix is on the feature branch;
      `main` remains at `61f5200` with the original defect documented.

*Pre-delivery measurement 2026-10-17 (does not replace the 76 record above):*
full suite on a frozen build of the tree before demo-prototype delivery work:
**1,360 passed, 73 failed, 541 skipped** (30.2 min). Classified by entry
description (the exact 76-name list was not retained): #14 = 1, #16 = 2,
#15 + #17 = 70, unclassified new = 0. The detailed JSON report was archived with the retired Superpowers reports.

## How this ledger is used by tests

### Demo delivery corrections (2026-10-17)

The detailed acceptance report was archived with the retired Superpowers reports.

| Entry | Correction | Regression evidence |
|---|---|---|
| #1 | Mobile reader/composer space corrected by accepted VQA-01 | `visual-qa-batch1.spec.mjs`; original acceptance retained |
| #2 | Previous/Next list controls have accessible names | `a11y-ledger.spec.mjs` |
| #3 | Mobile toolbar summaries retain independent names | `a11y-ledger.spec.mjs` |
| #4 | Selected navigation/pagination contrast meets 4.5:1 in measured states | `a11y-ledger.spec.mjs` |
| #5 | Existing draft flush/recovery verified on message switching; no replacement storage mechanism | `mail-draft-exit.spec.mjs` |
| #7 | Unbuilt leaves open named prototype placeholders; built collaboration routes open their own screens | `navigation-honesty.spec.mjs`, `routing.spec.mjs` |
| #8 | Invoice identity, status and list header fields follow the selected row; shared details/totals are disclosed | `invoice-selection.spec.mjs`, `invoice-journey.spec.mjs` |
| #9 | List and record pagers use actual rows and current position | `data-list.test.mjs`, `a11y-ledger.spec.mjs`, customer/invoice journeys |
| #10 | Shared list controls receive coarse-pointer sizing | `a11y-ledger.spec.mjs`; density review-aid limitation retained |
| #11 | Mobile invoice statistics start collapsed and can be shown | `a11y-ledger.spec.mjs` |
| #12 | ApexCharts is deferred with integrity/crossorigin retained | `chart-parity.spec.mjs`, build/static checks |
| GEO-03 | Geography status labels and feedback assertions follow the active locale | `invoice-geography.spec.mjs` |

These are implementation corrections with focused evidence, not a claim that
the complete suite or visual acceptance gate has passed. #14–18 and the open
raster investigations remain recorded until exact-name comparison and review.

### Original component-refactor policy (historical)

- No test in `tests/parity.spec.mjs` or elsewhere may assert that any of
  defects 1-5 or 7-12 are *fixed*; screenshots simply capture whatever the
  current rendering is, defects included.
- Console errors are never suppressed wholesale in test helpers
  (`tests/support/browser.mjs`) to make a defect quietly disappear from test
  output; finding 6's exception no longer occurs after Task 11's fix, and
  its regression test asserts an empty error list explicitly rather than
  filtering anything out globally.
- Defect 6 was the only entry expected to change status (from "expected
  failure" to "fixed") over the life of this plan; that transition landed
  in Task 11 and is now complete. Defect 13 changed status later, on
  2026-09-30, when its Escape handler was implemented — its test asserts
  the fixed behaviour now, and the drawer's open/closed state is checked
  through visibility rather than through the class token (see entry 13).
  Entry 19 was additionally fixed and verified on the email-first sign-in
  feature branch on 2026-10-16, as recorded above.

### Delivery comparison evidence — 2026-10-18

The exact-name T0.1 comparison now observes all 73 recorded baseline failures.
Thirteen customer lifecycle cases pass in the completed behavioral sweep;
58 original visual failures and two #16 toolbar timeouts remain. Twenty
additional failures are screenshot differences awaiting visual review.
Final focused checks pass after ten new behavioral test failures were corrected.
This combines a prior-build sweep with final-build focused evidence; G7 is
still unrun. Historical 55/76 counts above remain historical records.
The detailed regression comparison and consolidated acceptance record were archived with the retired Superpowers reports.

## Status on feat/ads-alignment (#59, 2026-11-28)

Full run of all 7 projects, `parity.spec.mjs` included, against one frozen
static build of the #59 tree (`node scripts/serve.mjs --root <copy of dist>`,
`--workers=4 --retries=0`): **3,750 passed, 83 failed, 878 skipped**.
`zz-probe-t34.spec.mjs` was left out. The 83 failing tests and the two
`switch-size` tests below were rerun by name against a frozen build of
`1e332a3`: all 83 fail there too, and no test fails only on the #59 tree.
The touch rail fix landed after that build, so `mobile-touch` and
`mobile-rtl` were rerun on a rebuilt copy: 1,054 passed, 18 failed (the same
`parity` screenshots), 278 skipped. Unit tests: 206 passed.

With approval, the 83 screenshots were re-captured from the #59 tree
(`--update-snapshots=changed`, 83 files). The same 98 tests then passed
twice in a row (`--repeat-each=2`, 196 passed). `zz-probe-t34.spec.mjs`, a
leftover probe, was removed; its pager check is covered by
`invoice-geography.spec.mjs`.

| Entry | Status | Evidence in the run |
|---|---|---|
| #1–5, #7–11 | Fixed (2026-10-17) | Their regression specs pass: `visual-qa-batch1`, `a11y-ledger`, `mail-draft-exit`, `navigation-honesty`, `routing`, `invoice-selection`, `invoice-journey`, `invoice-geography` |
| #6 | Fixed | The three null-root tests in `lifecycle.spec.mjs` pass on all 7 projects |
| #12 | Fixed; chart check not run | `chart-parity.spec.mjs` is skipped because charts are hidden in the prototype (#54) |
| #13 | Fixed | "assistant proposal answers and closes with Escape" passes on all 7 projects |
| #14, #15 | Re-captured (2026-11-28) | All 63 `parity.spec.mjs` screenshots failed (9 surfaces × 7 projects). The baselines dated from 2026-10-20 and predated the ADS changes; the launchpad search panel differed most, from the blur added in `b0852df`. Reviewed side by side and re-captured with approval |
| #16 | No longer fails | "toolbar data-menus dismiss with Escape and outside click" passes on all 7 projects |
| #17 | Re-captured (2026-11-28) | The last 20 were screenshots: `data-list-component.spec.mjs` (4 invoice list views) and `messaging.spec.mjs` (notification email) on `desktop-dark`, both high-contrast projects and `desktop-reduced-motion`. The reduced-motion captures matched the approved `desktop` images byte for byte; the dark differences were shifted columns. Reviewed side by side and re-captured with approval |
| #18 | Build cause fixed (#55) | The four named tests pass on all 7 projects |
| #19 | Fixed | `signin-pages.spec.mjs` and `signin-gate.spec.mjs` pass on all 7 projects |

Fixed in #59 from the defects recorded in its comments (details in
`DESIGN.md`, after the #60 entry): the high-contrast switch thumb (the two
`switch-size` failures on `1e332a3`), floating labels over read-only People
values, switch fields cut off with inline labels on the Invoice and Customer
records, and four side navigation limits left by #60. Two Geography defects
did not reproduce on `1e332a3`, and the record pager at 390px with a 125%
interface scale fits the screen.

## Status on fix/277-browser-test-baseline (#277, 2026-12-24)

Resolved the 28 baseline browser test failures and hardened load-sensitive
motion/timing tests in the test suite only (no application code changed):

- **21 Toast failures** (`tests/motion-press-toast-launchpad.spec.mjs`): tests
  relied on `Ctrl+S` raising an info toast, which #217 (`6014b484`) removed
  intentionally (`DESIGN.md:491`). Replaced with `raiseInfo(page)` clicking
  `#collab-reset`.
- **7 note-pin failures** (`tests/note-pin.spec.mjs:54`): reload ran before the
  simulated 150ms save (`concepts/app/main.js:731`) finished. The test now
  awaits the pinned note state before reloading.
- **Load-sensitive test hardening** (kept inside #277): added
  `tests/support/motion.mjs` (`steadyFrameTimes(page)`) so busy machines do not
  trip the ADR 0003 Expressive fallback mid-test (with a warning not to combine
  it with tweens driven by both rAF timestamps and `performance.now()`, such as
  `ai-face-pose.js`); applied it in `ai-answer-wave`, `item-motion`,
  `loading-arrival`, `motion-press-toast-launchpad`, `motion-view-switching`,
  `pos-completion-wave`, and `record-save-wave`; slowed animations via CDP in
  `motion-drawer` and `pos-completion-wave` (fallback and forced-colours);
  used `page.clock` during `sendScan` in `pos-barcode-scanner`; and raised the
  `waveCount` poll timeout to 15s in `ai-answer-wave`.

Verification (all against a local static build served on port `4278`):

- Unit tests (`npm run test:unit`): **521 passed, 0 failed**.
- Affected 10 specs across all 7 projects (`--workers=1`): **657 passed, 252
  skipped, 1 failed** (`desktop` `loading-arrival.spec.mjs:105`,
  `aria-busy="true"` still present after dialog close; passed 1/1 alone in
  4.2s, 10/10 repeated at 5 workers in 10.7s, and 4/4 with its file on
  `desktop` in 9.9s).
- Full browser suite, default workers, final run (`full4.json`): **6,855 passed,
  3,185 skipped, 16 timed out, 3 failed** (exit 1). All 19 failures were on
  `desktop-dark` and `desktop-high-contrast-light` during a load burst: 16 30s
  timeouts (`field-states`, `global-search-qualifiers`, `leave-guard`,
  `loading-arrival`, `motion-dialog-popover`), one `clock.pauseAt` past-time
  race (`mail-draft-exit.spec.mjs:34`), one transient
  `net::ERR_NAME_NOT_RESOLVED` (`motion-press-toast-launchpad.spec.mjs:293`),
  and one `0s` `animation-duration` on `.toast.warn .ic`
  (`motion-press-toast-launchpad.spec.mjs:189`). Rerunning all 19 with
  `--workers=1` (`rerun4.json`) gave **42 passed, 0 failed**.
- Earlier full runs before the later load-flake edits: `full.json` (6,868
  passed, 3,179 skipped, 5 failed), `full2.json` (6,871 passed, 3,185 skipped,
  3 failed), `full3.json` (6,872 passed, 3,185 skipped, 2 failed). None of the
  28 baseline failures reproduced in any of the four full runs.

Remaining:

- Guided-tour keyboard behavior stays out of scope (#266, already merged on
  base `263ca7e7`).
- Under heavy host load, the full suite at default workers can still show
  isolated timeouts, `mail-draft-exit.spec.mjs:34` `clock.pauseAt` ordering,
  and unblocked DNS errors in `motion-press-toast-launchpad.spec.mjs:293`; each
  passed when rerun with `--workers=1`.
