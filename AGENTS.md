# Skey app shell prototype

A design reference for Skey ERP. Run, build and test instructions are in [README.md](README.md).

## UI rules

Read these before any change that can be seen on screen:

- [DESIGN.md](DESIGN.md): tokens, sizes, breakpoints, component behaviour and the listed ADS deviations.
- [ADR 0001](docs/adr/0001-prototype-as-design-reference.md): ADS is the default for values and behaviour; the agreed screens are the reference for the look. A value that is neither ADS nor a listed exception is a defect.
- [GLOSSARY.md](GLOSSARY.md): the terms to use in the UI and in code.

### Reuse before building

- Start from how the Customers, People and Invoices screens solve the same problem: page heading, command bar, list, record, dialog, settings.
- Reuse `concepts/app/components/`, including the data list and the dialog focus facility.
- Reuse the `.ibtn`, `.lbtn` and `badge` atoms in `concepts/app/styles/tailwind/shell.css`, the field helpers in `concepts/app/components/collab/fields.js`, and the tab keys in `concepts/app/core/tabs.js`.
- Do not add a component, a variant, a one-off style or a raw size or colour without asking. If nothing fits, say what is missing and propose the shared change.

### Keep accepted screens

- A change to an agreed layout, colour or behaviour is proposed and approved before it is made.

### Verify

- Check desktop, phone (390px, touch), Arabic right to left, dark, high contrast and keyboard use.
- Before a browser run, read the Tests section of [README.md](README.md): which check to run, run time, timeouts and the result summary.
- Add every new string in English and Arabic. Digits stay Latin in both.
- Report what was verified and what was not checked.

## Ticket workflow

- At the start of a ticket cycle, identify the current integration branch.
  Treat that branch as the base for all tickets in the cycle. Do not assume
  that a previous integration branch remains the integration branch for
  future work.
- Before creating a ticket branch, run `git fetch origin` and verify that
  the integration branch is clean and up to date with its remote branch.
- Create one worktree per ticket and create the ticket branch from the latest
  integration branch. Use the repository branch naming convention:
  `type/<ticket-id>-<short-kebab-description>`.
  Example: `feat/234-expand-collapse`.
- Keep each ticket's changes isolated in its own worktree. Do not develop
  ticket work directly in the integration worktree.
- When the ticket is complete, open a pull request from its ticket branch
  into the current integration branch. Include the ticket number in the PR
  title, following the project's Conventional Commit format.
  Example: `test(motion): assert gated Toast cue utilities (#232)`.
- After confirming that the pull request has been merged successfully, remove
  the ticket worktree and delete the local ticket branch.
- Report the integration branch, worktree path, ticket branch, base commit,
  verification performed, pull request, merge result, and cleanup result.
