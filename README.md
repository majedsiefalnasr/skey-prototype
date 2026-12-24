![Skey](logo-skey.png)

# Skey ERP app shell prototype

An interactive prototype of Skey ERP's app shell: the launchpad and its 21-app
navigation, dense keyboard-first invoice and customer records, lists and drawers,
dialogs, the organization center, profile, geography, and email surfaces — in
English and Arabic (RTL), light/dark, high contrast, and reduced motion.

The prototype is authored HTML (`concepts/app-shell.html`) assembled into `dist/`
with native browser ES modules, plain CSS, and Tailwind 4 utilities. No framework,
no bundler — behavior parity against the frozen baseline is enforced by tests.

## Quick start

```sh
npm ci
npx playwright install chromium
npm run dev
```

Open <http://127.0.0.1:4173/>. The dev server rebuilds
`dist/` before each app-document response — refresh the browser after edits.
`dist/` is generated and git-ignored; never open the authored HTML directly.
Routes: `/` (default entry — Launchpad or the Dashboard app's For You
landing); one base path per app (`/dashboard`, `/customers`, `/vendors`,
`/sales-systems-management`, … — each boots that app's For You screen);
inner screens nest under their app (`/sales-systems-management/sales-invoices`,
`/customers/list`, `/system-setup/geographical-structure`,
`/help-screens/email`, `/help-screens/activities`, …); shell screens
live under `/system` (`/system/profile?section=…`, `/system/organization`);
the legacy `<http://127.0.0.1:4173/concepts/app-shell.html>`
document still boots for parity testing.

## Static build

```sh
npm run build
node scripts/serve.mjs --root dist --port 4183
```

Serve the whole `dist/` tree (relative module, stylesheet, and image URLs depend
on it) at <http://127.0.0.1:4183/> — `/concepts/app-shell.html` remains the
legacy entry document.

## Tests

Which check to run:

```sh
npm run test:unit      # node:test — *.test.mjs (architecture, Tailwind budget, data, contracts)
npm run test:quick     # Playwright — tests tagged @quick (routing, invoice, customer, navigation honesty) on desktop and mobile-touch
npm run test:browser   # Playwright — *.spec.mjs, 7 projects (full run, about 37 minutes with 5 workers)
```

`test:quick` is what CI runs on every pull request (`quick-browser` job, against a
served `dist/` on port 4183). The tests tagged `@quick` (in six spec files; add the tag to a test to put it in this check) cover routing, the invoice and customer
journeys, navigation honesty, profile setting search and copying a focused list cell. They do not cover geo, email, messaging, lifecycle,
components, accessibility, dark, high-contrast or mobile RTL. Locally it took about
90 seconds with 132 passed and 2 skipped. The job uploads
`test-results/report.json` in the `quick-browser-results` artifact.

The `Full browser run` workflow is configured to run all seven projects nightly.
GitHub will not start the schedule until the workflow file reaches the default
branch (`main`). Each run tests one revision of `develop` across all shards and
uploads `merged-report.json` in the `full-browser-report` artifact.

Browser projects: `desktop`, `mobile-touch`, `desktop-dark`,
`desktop-high-contrast-light`, `desktop-high-contrast-dark`, `mobile-rtl`, and
`desktop-reduced-motion` (dark/contrast/RTL are driven through the prototype's
own `#theme`, `#high-contrast`, and `#rtl` controls, never by setting attributes).

Run against the static server with `PARITY_URL=http://127.0.0.1:4183`, otherwise
it targets the dev server on 4173, which Playwright starts with `npm run dev` or reuses if it is already running. Finish `test:unit` first — the build tests
regenerate `dist/`.

Full browser runs against static `dist/` take about 37 minutes with five workers,
the default on an 11-core machine (36.6 minutes in two consecutive passing runs on
the same revision). Three workers took 52 minutes and passed. Eight workers took 41
minutes and failed nine tests by timeout or load (`profile-photo-layout`,
`page-heading`), so do not raise the worker count above the default. Earlier
runs took 43 to 54 minutes, before the fixed waits were removed. A test that has
failed once under load, `tests/signin-pages.spec.mjs:189`, now polls for its
animation and passed 20 repeats. If a test times out or fails under load, rerun that test and
project with `--workers=1`: if it passes alone, record it as load related, and if
it fails alone, treat it as a real failure. Keep the full-run result as a JSON
report and summarise it:

```sh
PLAYWRIGHT_JSON_OUTPUT_NAME=/absolute/path/report.json PARITY_URL=http://127.0.0.1:4183 \
  npm run test:browser -- --reporter=dot,json
node scripts/playwright-summary.mjs /absolute/path/report.json --names
```

### Locators

Decision in [#183](https://github.com/majedsiefalnasr/skey-prototype/issues/183),
for new tests; existing tests are not rewritten for style.

1. Prefer `getByRole` with a name, then `getByLabel` or `getByText`.
2. When there is no clear role or stable text, use `getByTestId` and add a
   `data-testid` to the markup. Do not use a class or an id that exists for
   styling.
3. A test may move to these rules when it is edited for another reason, or when
   a class rename breaks it. Do not migrate in bulk.
4. Check the markup change against [DESIGN.md](DESIGN.md): `data-testid` must
   not change what is shown.

The older "no new testing hooks" comments applied to the app-shell parity
baseline of 2026-09, when the markup had to stay identical to what was compared.

There are no pixel screenshot baselines. Visual changes are checked by reviewing
the running prototype against the agreed screens. Pre-existing failures are
ledgered in [`tests/support/known-defects.md`](tests/support/known-defects.md).
The gitignored `.baseline/` folder (`node scripts/capture-baseline.mjs`) is still
read by `chart-parity`, `scroll-architecture` and `tests/support/storage.mjs`.

## Branches

Branch from `develop` and open pull requests against it. `main` takes a merge
from `develop` only when a release is agreed. GitHub closes a ticket from
`Closes #N` only when the merge reaches the default branch, `main`, so close the
ticket by hand after merging into `develop`.

## Layout

| Path | What it is |
| --- | --- |
| `concepts/app-shell.html` | Authored entry — assembled into `dist/` by `scripts/build.mjs` |
| `concepts/app/main.js` | Module entry: pages, shell, components wired together |
| `concepts/app/shell/` | Topbar, sidebar rail + panel, launchpad, search, dialogs |
| `concepts/app/pages/` | Invoice, customers, geography, organization, profile, email, home |
| `concepts/app/components/` | Data list, toast/flags, assistant, drawers, and the rest |
| `concepts/app/prototype/fixtures/` | Navigation tree, search, and sample record data |
| `concepts/app/styles/` | Tailwind inputs and compiled utilities |
| `tests/` | Unit tests, Playwright specs, and screenshot baselines; shared POS steps in `tests/support/pos.mjs` |
| `scripts/` | dev/serve/build/Tailwind, baseline and chart-cache tooling; read-only probes built on `scripts/probe-browser.mjs` |
| `docs/` | Development guide, design rationale, plans and specs |

## Docs

- [`docs/app-shell-development.md`](docs/app-shell-development.md) — run, build, and verify
- [`PRODUCT.md`](PRODUCT.md) — users, purpose, and brand commitments
- [`DESIGN.md`](DESIGN.md) — design tokens and Atlassian Design System deviations
- [`docs/adr/0001-prototype-as-design-reference.md`](docs/adr/0001-prototype-as-design-reference.md) — why the prototype, not ADS, is the reference
- [`docs/adr/0002-blind-close-separate-from-clearance.md`](docs/adr/0002-blind-close-separate-from-clearance.md) — why closing a POS shift is blind and separate from clearance
- [`docs/adr/0003-expressive-motion.md`](docs/adr/0003-expressive-motion.md) — opt-in Expressive motion and its frame-gap fallback
- [`docs/tailwind-migration-report.md`](docs/tailwind-migration-report.md) — utility migration and byte budget
- [`tests/support/known-defects.md`](tests/support/known-defects.md) — baseline defect ledger

## Status

Private, unlicensed (`UNLICENSED`) prototype for design and engineering review.
