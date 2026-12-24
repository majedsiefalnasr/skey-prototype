import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createLocale} from '../concepts/app/core/locale.js'
import {REQUESTS_AR} from '../concepts/app/core/requests-translations.js'
import {
  PEOPLE,
  TYPES,
  ACTIONS,
  HOST_SCREEN,
  DOC_STATUS,
  createSamples,
  stageState,
  stageDone,
  isLate,
  isVisible,
  canSeeSalary,
  canReopen,
  needsFinancialCorrection,
  revocableStage,
  actionsFor,
  awaits,
  apply,
  priorStages,
  transferTargets,
  stageVisits,
} from '../concepts/app/pages/requests/model.js'

const find = (samples, id) => samples.find(r => r.id === id)

test('visibility: requester, GM, current/past approvers and delegates see request; future approvers do not', () => {
  const samples = createSamples()
  const r1042 = find(samples, 'REQ-1042')
  // Stage 0 (hoda) done, stage 1 (adel) done, stage 2 (committee including ahmed/mona) current, stage 4 (reem) also in committee.
  assert.equal(isVisible(r1042, 'sara'), true)
  assert.equal(isVisible(r1042, 'khaled'), true)
  assert.equal(isVisible(r1042, 'hoda'), true)
  assert.equal(isVisible(r1042, 'ahmed'), true)
  // REQ-1034 has mona acting as delegate for ahmed on current stage 0; stage 1 (hoda) is future.
  const r1034 = find(samples, 'REQ-1034')
  assert.equal(isVisible(r1034, 'ahmed'), true)
  assert.equal(isVisible(r1034, 'mona'), true)
  assert.equal(isVisible(r1034, 'hoda'), false)
})

test('salary visibility is restricted to requester, HR and GM', () => {
  const r = find(createSamples(), 'REQ-1042')
  assert.equal(canSeeSalary(r, 'sara'), true)
  assert.equal(canSeeSalary(r, 'hoda'), true)
  assert.equal(canSeeSalary(r, 'khaled'), true)
  assert.equal(canSeeSalary(r, 'ahmed'), false)
  assert.equal(canSeeSalary(r, 'mona'), false)
})

test('stage completion modes: any, all and minimum count', () => {
  const s = createSamples()
  // any: REQ-1032 Urgent sign-off (mona or khaled)
  const r1032 = find(s, 'REQ-1032')
  assert.equal(stageDone(r1032.stages[0]), false)
  assert.equal(apply(r1032, 'mona', 'approve', ''), true)
  assert.equal(r1032.status, 'approved')
  // all + parallel: REQ-1039 Finance & procurement (karim approved, mona pending)
  const r1039 = find(s, 'REQ-1039')
  assert.equal(stageDone(r1039.stages[1]), false)
  assert.equal(apply(r1039, 'mona', 'approve', ''), true)
  assert.equal(r1039.current, 2)
  // min: REQ-1037 Purchase committee (min 2 of 3; mona already approved)
  const r1037 = find(s, 'REQ-1037')
  assert.equal(stageDone(r1037.stages[1]), false)
  assert.equal(apply(r1037, 'karim', 'approve', ''), true)
  assert.equal(r1037.current, 2)
})

test('decisive reject ends the request immediately; majority reject continues while quorum is possible', () => {
  const r1042 = find(createSamples(), 'REQ-1042')
  assert.equal(apply(r1042, 'ahmed', 'reject', 'missing details'), true)
  assert.equal(r1042.status, 'rejected')
  assert.equal(stageState(r1042, 2), 'rejected')

  const r1037 = find(createSamples(), 'REQ-1037')
  // min 2 of 3; mona approved, karim rejects -> hoda can still complete quorum
  assert.equal(apply(r1037, 'karim', 'reject', 'need review'), true)
  assert.equal(r1037.status, 'pending')
  assert.equal(apply(r1037, 'hoda', 'reject', 'over budget'), true)
  assert.equal(r1037.status, 'rejected')
})

test('send back for correction and resubmit: clarify keeps prior approvals, material change restarts and re-evaluates condition', () => {
  const r1042 = find(createSamples(), 'REQ-1042')
  assert.equal(r1042.stages[5].skipped, 'Only above EGP 10,000')
  assert.equal(apply(r1042, 'ahmed', 'return', 'attach updated quote'), true)
  assert.equal(r1042.status, 'returned')
  assert.equal(awaits(r1042, 'sara'), true)

  // Clarify keeps stage 0 & 1 approvals and stays at stage 2.
  assert.equal(apply(r1042, 'sara', 'resubmit', 'attached quote', 'clarify'), true)
  assert.equal(r1042.status, 'pending')
  assert.equal(r1042.current, 2)
  assert.equal(r1042.stages[0].approvers[0].decision, 'approved')
  assert.equal(r1042.cycle, 1)

  // Return again, then material change above 10,000 activates GM stage and restarts at cycle 2.
  assert.equal(apply(r1042, 'ahmed', 'return', 'change amount'), true)
  assert.equal(apply(r1042, 'sara', 'resubmit', 'raised amount', 'material', {amount: 15000}), true)
  assert.equal(r1042.amount, 15000)
  assert.equal(r1042.stages[5].skipped, '')
  assert.equal(r1042.current, 0)
  assert.equal(r1042.cycle, 2)
  assert.equal(r1042.stages[0].approvers[0].decision, null)
})

test('return to an earlier stage clears intermediate decisions and moves pointer back', () => {
  const r1042 = find(createSamples(), 'REQ-1042')
  assert.deepEqual(priorStages(r1042), [0, 1])
  assert.equal(apply(r1042, 'ahmed', 'previous', '', 0), false, 'reason is mandatory')
  assert.equal(apply(r1042, 'ahmed', 'previous', 'recheck HR', 0), true)
  assert.equal(r1042.current, 0)
  assert.equal(r1042.stages[0].approvers[0].decision, null)
  assert.equal(r1042.stages[1].approvers[0].decision, null)
})

test('request information pauses the request and reply resumes at the same stage', () => {
  const r1033 = find(createSamples(), 'REQ-1033')
  assert.equal(r1033.status, 'info')
  assert.ok(actionsFor(r1033, 'sara').includes('reply'))
  assert.equal(apply(r1033, 'sara', 'reply', '10 to 20 January'), true)
  assert.equal(r1033.status, 'pending')
  assert.equal(r1033.current, 0)
})

test('delegate and reassign transfer the slot and keep attribution', () => {
  const samples = createSamples()
  const r1032 = find(samples, 'REQ-1032')
  const targets = transferTargets(r1032, 'mona')
  assert.ok(targets.includes('hoda'))
  assert.equal(targets.includes('omar'), false, 'cannot transfer to requester')
  assert.equal(targets.includes('mona'), false, 'cannot transfer to self')
  assert.equal(apply(r1032, 'mona', 'delegate', 'out of office', 'hoda'), true)
  const slot = r1032.stages[0].approvers[0]
  assert.equal(slot.id, 'hoda')
  assert.equal(slot.delegateFor, 'mona')

  const r1039 = find(createSamples(), 'REQ-1039')
  assert.equal(apply(r1039, 'mona', 'reassign', 'moved team', 'reem'), true)
  assert.equal(r1039.stages[1].approvers[0].id, 'reem')
  assert.equal(r1039.stages[1].approvers[0].reassignedBy, 'mona')
})

test('revoke is allowed only before any later stage decides', () => {
  const r1041 = find(createSamples(), 'REQ-1041')
  assert.equal(revocableStage(r1041, 'ahmed'), 0)
  assert.ok(actionsFor(r1041, 'ahmed').includes('revoke'))
  assert.equal(apply(r1041, 'ahmed', 'revoke', 'need to recheck receipts'), true)
  assert.equal(r1041.current, 0)
  assert.equal(r1041.status, 'pending')

  // After a later stage decides, revoking is blocked.
  const r1042 = find(createSamples(), 'REQ-1042')
  assert.equal(revocableStage(r1042, 'hoda'), -1)
})

test('reopen is GM-only and blocked after disbursement (financial correction required)', () => {
  const samples = createSamples()
  const r1040 = find(samples, 'REQ-1040')
  assert.equal(canReopen(r1040, 'khaled'), true)
  assert.equal(canReopen(r1040, 'ahmed'), false)
  assert.equal(apply(r1040, 'khaled', 'reopen', 'audit check'), true)
  assert.equal(r1040.status, 'pending')
  assert.equal(r1040.cycle, 2)

  const r1031 = find(samples, 'REQ-1031')
  assert.equal(needsFinancialCorrection(r1031), true)
  assert.equal(canReopen(r1031, 'khaled'), false)
})

test('late requests expose remind and escalate actions', () => {
  const r1041 = find(createSamples(), 'REQ-1041')
  assert.equal(isLate(r1041), true)
  assert.ok(actionsFor(r1041, 'mona').includes('remind'))
  assert.ok(actionsFor(r1041, 'mona').includes('escalate'))
  assert.equal(apply(r1041, 'mona', 'remind', ''), true)
  assert.equal(apply(r1041, 'mona', 'escalate', 'SLA breached'), true)
})

test('resubmit after reject starts a new cycle when policy allows', () => {
  const r1036 = find(createSamples(), 'REQ-1036')
  assert.ok(actionsFor(r1036, 'sara').includes('resubmit'))
  assert.equal(apply(r1036, 'sara', 'resubmit', 'lower amount', 'material', {amount: 8000}), true)
  assert.equal(r1036.status, 'pending')
  assert.equal(r1036.cycle, 2)
  assert.equal(r1036.current, 0)
  assert.equal(r1036.stages[2].skipped, 'Only above EGP 10,000')
})

test('withdraw closes a pending request and enforces mandatory reason', () => {
  const r1042 = find(createSamples(), 'REQ-1042')
  assert.equal(apply(r1042, 'sara', 'withdraw', '   '), false)
  assert.equal(apply(r1042, 'sara', 'withdraw', 'no longer needed'), true)
  assert.equal(r1042.status, 'withdrawn')
  assert.deepEqual(actionsFor(r1042, 'sara'), [])
})

test('a stage keeps every round it went through, though its decisions are cleared', () => {
  const r = find(createSamples(), 'REQ-1042')
  const outcomes = index => stageVisits(r)[index].map(v => v.outcome)
  // HR sent it back once, then the direct manager returned it to HR.
  assert.deepEqual(outcomes(0), ['returned', 'redone', 'approved'])
  assert.deepEqual(outcomes(1), ['earlier', 'approved'])
  assert.deepEqual(outcomes(2), ['open'])
  assert.deepEqual(stageVisits(r)[3], [])
})

test('sending a request back and resubmitting it opens a new round', () => {
  const r = find(createSamples(), 'REQ-1042')
  assert.equal(apply(r, 'ahmed', 'return', 'Fix the total'), true)
  assert.equal(apply(r, 'sara', 'resubmit', 'Fixed', 'clarify'), true)
  assert.deepEqual(stageVisits(r)[2].map(v => v.outcome), ['returned', 'open'])
  // A material change restarts the route: the old rounds stay and new ones begin.
  assert.equal(apply(r, 'ahmed', 'return', 'Amount is wrong'), true)
  assert.equal(apply(r, 'sara', 'resubmit', 'New amount', 'material', {amount: 5000}), true)
  assert.equal(stageVisits(r)[0].length, 4)
  assert.equal(stageVisits(r)[0].at(-1).outcome, 'open')
})

test('every requests label has an Arabic translation and keeps Latin digits', async () => {
  const arabic = createLocale()
  arabic.setLocale('ar')
  const hasAr = text => /[\u0600-\u06ff]/.test(text)
  const keys = new Set()
  const source = await readFile(new URL('../concepts/app/pages/requests/requests.js', import.meta.url), 'utf8')
  for (const m of source.matchAll(/\b(?:t|tr)\('([^']+)'/g)) keys.add(m[1])
  for (const m of source.matchAll(/label:\s*'([^']+)'/g)) keys.add(m[1])
  for (const m of source.matchAll(/card\('([^']+)'/g)) keys.add(m[1])
  for (const m of source.matchAll(/viewRow\('([^']+)'/g)) keys.add(m[1])
  for (const m of source.matchAll(/text:\s*'([^']+)'/g)) keys.add(m[1])
  for (const m of source.matchAll(/title:\s*'([^']+)'/g)) keys.add(m[1])
  for (const obj of [TYPES, HOST_SCREEN]) for (const v of Object.values(obj)) keys.add(v)
  for (const v of Object.values(DOC_STATUS)) keys.add(v[1])
  for (const a of Object.values(ACTIONS)) { keys.add(a.label); keys.add(a.log) }
  for (const p of Object.values(PEOPLE)) keys.add(p.role)
  for (const r of createSamples()) {
    for (const s of r.stages) { keys.add(s.name); if (s.skipped) keys.add(s.skipped) }
    for (const [lbl] of r.rows) keys.add(lbl)
    for (const h of r.history) keys.add(h.action)
  }
  const missing = [...keys].filter(k => !hasAr(arabic.t(k)))
  assert.deepEqual(missing, [])
  const indicDigits = Object.values(REQUESTS_AR).filter(v => /[\u0660-\u0669]/.test(v))
  assert.deepEqual(indicDigits, [])
})
