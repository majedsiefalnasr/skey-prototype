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
- Screenshot baselines change only with the user's approval of that change.

### Verify

- Check desktop, phone (390px, touch), Arabic right to left, dark, high contrast and keyboard use.
- Before a browser run, read the Tests section of [README.md](README.md): which check to run, run time, timeouts and the result summary.
- Add every new string in English and Arabic. Digits stay Latin in both.
- Report what was verified and what was not checked.
