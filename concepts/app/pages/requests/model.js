// PROTOTYPE: throwaway sample data and rules for the Employee Requests
// comparison. Pure, in memory only; not a workflow engine.

export const TODAY = '2026-12-24'
const b = (en, ar) => ({en, ar})

export const PEOPLE = {
  sara: {name: b('Sara Hassan', 'سارة حسن'), role: 'Employee'},
  omar: {name: b('Omar Adel', 'عمر عادل'), role: 'Employee'},
  layla: {name: b('Layla Samir', 'ليلى سمير'), role: 'Employee'},
  ahmed: {name: b('Ahmed Fathy', 'أحمد فتحي'), role: 'Direct manager'},
  mona: {name: b('Mona Youssef', 'منى يوسف'), role: 'Finance manager'},
  khaled: {name: b('Khaled Nabil', 'خالد نبيل'), role: 'General manager'},
  hoda: {name: b('Hoda Mansour', 'هدى منصور'), role: 'HR manager'},
  nabil: {name: b('Nabil Hassan', 'نبيل حسن'), role: 'Direct manager'},
  adel: {name: b('Adel Mostafa', 'عادل مصطفى'), role: 'Direct manager'},
  reem: {name: b('Reem Ali', 'ريم علي'), role: 'Finance manager'},
  salma: {name: b('Salma Tarek', 'سلمى طارق'), role: 'HR manager'},
  samir: {name: b('Samir Amin', 'سمير أمين'), role: 'Procurement officer'},
  karim: {name: b('Karim Saad', 'كريم سعد'), role: 'Procurement officer'},
}

/** Full name, so it never collides with a mail user who shares a first name. */
export const emailOf = id => `${PEOPLE[id].name.en.toLowerCase().replace(/ /g, '.')}@lastchance.local`

// The people the "View as" control offers.
export const VIEWERS = ['sara', 'ahmed', 'mona', 'khaled', 'hoda', 'karim', 'adel', 'reem', 'salma', 'samir', 'nabil']

export const TYPES = {
  advance: 'Salary advance',
  expense: 'Expense claim',
  leave: 'Leave request',
  purchase: 'Purchase request',
  certificate: 'Salary certificate',
}

const approver = (id, decision = null, at = '', delegateFor = '', extra = {}) => ({id, decision, at, delegateFor, ...extra})
const stage = (name, mode, approvers, extra = {}) => ({name, mode, rejectPolicy: 'decisive', approvers, ...extra})
const event = (at, actor, action, reason = null, internal = false, extra = {}) => ({at, actor, action, reason, internal, stage: 0, ...extra})
// A sample event at a stage other than the first.
const atStage = (stage, e) => ({...e, stage})
const row = (label, value) => [label, value]
const money = value => b(`EGP ${value}`, `${value} ج.م`)

export const HOST_SCREEN = {
  advance: 'Employee records',
  expense: 'Expenses',
  leave: 'Leave records',
  purchase: 'Procurement',
  certificate: 'Human resources',
}

export const DOC_STATUS = {
  draft: ['gray', 'Draft'],
  not_disbursed: ['warn', 'Not disbursed yet'],
  disbursed: ['ok', 'Disbursed'],
  scheduled: ['ok', 'Scheduled'],
  not_issued: ['gray', 'Not issued yet'],
  closed: ['gray', 'Closed'],
}

export function evaluateConditions(r) {
  for (const s of r.stages) {
    if (s.minAmount == null) continue
    const amount = Number(r.amount || 0)
    s.skipped = amount <= s.minAmount ? `Only above EGP ${s.minAmount.toLocaleString('en-US')}` : ''
  }
}

const ahmedOk = at => stage('Direct manager', 'all', [approver('ahmed', 'approved', at)])

const moreSamples = () => [
  {
    id: 'REQ-1050', type: 'purchase', requester: 'omar', created: '2026-12-19', due: '2026-12-31', status: 'pending', docStatus: 'draft', current: 2, amount: 240000, cycle: 1,
    title: b('Delivery van for the warehouse', 'سيارة توصيل للمخزن'),
    rows: [row('Amount', money('240,000')), row('Vendor', b('Cairo Steel', 'القاهرة للصلب')), row('Delivery', b('Within 8 weeks', 'خلال 8 أسابيع'))],
    attachments: ['offer-van.pdf', 'comparison.pdf'],
    stages: [
      ahmedOk('2026-12-20 09:40'),
      stage('Finance and procurement', 'all', [approver('mona', 'approved', '2026-12-21 11:15'), approver('samir', 'approved', '2026-12-22 16:30')], {parallel: true}),
      stage('General manager', 'all', [approver('khaled')], {slaHours: 72}),
    ],
    history: [event('2026-12-19 12:00', 'omar', 'Submitted the request'), event('2026-12-20 09:40', 'ahmed', 'Approved'), atStage(1, event('2026-12-21 11:15', 'mona', 'Approved')), atStage(1, event('2026-12-22 16:30', 'samir', 'Approved'))],
  },
  {
    id: 'REQ-1049', type: 'purchase', requester: 'layla', created: '2026-12-14', due: '2026-12-27', status: 'pending', docStatus: 'draft', current: 1, amount: 32000, cycle: 2,
    title: b('Meeting room screens', 'شاشات غرف الاجتماعات'),
    rows: [row('Amount', money('32,000')), row('Vendor', b('Delta Technology', 'دلتا للتكنولوجيا'))],
    attachments: ['revised-quotation.pdf'],
    stages: [ahmedOk('2026-12-22 09:10'), stage('Finance review', 'all', [approver('mona')], {slaHours: 48}), stage('General manager', 'all', [approver('khaled')])],
    history: [
      event('2026-12-14 10:00', 'layla', 'Submitted the request'),
      event('2026-12-15 09:00', 'ahmed', 'Approved'),
      atStage(1, event('2026-12-16 14:00', 'mona', 'Sent back for correction', b('The quotation has expired.', 'عرض السعر منتهي الصلاحية.'))),
      event('2026-12-21 17:20', 'layla', 'Resubmitted the request', b('New quotation with a higher price.', 'عرض سعر جديد بسعر أعلى.'), false, {restart: true}),
      event('2026-12-22 09:10', 'ahmed', 'Approved'),
    ],
  },
  {
    id: 'REQ-1048', type: 'leave', requester: 'sara', created: '2026-12-22', due: '2026-12-28', status: 'pending', docStatus: 'draft', current: 0, cycle: 1,
    title: b('Study leave, 3 days', 'إجازة دراسية 3 أيام'),
    rows: [row('Start date', b('2027-01-03', '2027-01-03')), row('End date', b('2027-01-05', '2027-01-05'))],
    attachments: ['exam-schedule.pdf'],
    stages: [stage('Direct manager', 'all', [approver('adel', null, '', '', {reassignedBy: 'ahmed'})]), stage('HR review', 'all', [approver('salma')])],
    history: [event('2026-12-22 08:45', 'sara', 'Submitted the request'), event('2026-12-22 12:00', 'ahmed', 'Reassigned approval', b('Sara moved to Adel’s team this month.', 'انتقلت سارة إلى فريق عادل هذا الشهر.'), false, {targetPerson: 'adel'})],
  },
  {
    id: 'REQ-1047', type: 'advance', requester: 'omar', created: '2026-12-20', due: '2026-12-22', status: 'pending', docStatus: 'not_disbursed', current: 0, amount: 2500, cycle: 1,
    title: b('Salary advance for a medical bill', 'سلفة لفاتورة علاج'),
    rows: [row('Amount', money('2,500')), row('Repayment', b('1 monthly instalment', 'قسط شهري واحد'))],
    attachments: ['medical-bill.pdf'],
    stages: [stage('Direct manager', 'all', [approver('ahmed')], {slaHours: 24}), stage('Finance review', 'all', [approver('mona')])],
    history: [event('2026-12-20 09:05', 'omar', 'Submitted the request')],
  },
  {
    id: 'REQ-1046', type: 'expense', requester: 'layla', created: '2026-12-18', due: '2026-12-26', status: 'pending', docStatus: 'not_disbursed', current: 0, amount: 1780, cycle: 1,
    title: b('Training course fees', 'رسوم دورة تدريبية'),
    rows: [row('Amount', money('1,780')), row('Expense date', b('2026-12-17', '2026-12-17'))],
    attachments: ['course-invoice.pdf'],
    stages: [stage('Direct manager', 'all', [approver('ahmed')]), stage('Finance review', 'all', [approver('mona')])],
    history: [
      event('2026-12-18 11:00', 'layla', 'Submitted the request'),
      event('2026-12-19 10:00', 'ahmed', 'Approved'),
      atStage(1, event('2026-12-23 13:30', 'mona', 'Returned to an earlier stage', b('Confirm the course was in the training plan.', 'يرجى تأكيد أن الدورة ضمن خطة التدريب.'), false, {targetStage: 0})),
    ],
  },
  {
    id: 'REQ-1045', type: 'purchase', requester: 'omar', created: '2026-12-22', due: '2026-12-28', status: 'pending', docStatus: 'draft', current: 0, amount: 6400, cycle: 1,
    title: b('Printers for the front desk', 'طابعات لمكتب الاستقبال'),
    rows: [row('Amount', money('6,400')), row('Vendor', b('Delta Technology', 'دلتا للتكنولوجيا'))],
    attachments: ['quotation-printers.pdf'],
    stages: [stage('Purchase committee', 'any', [approver('ahmed'), approver('karim'), approver('samir')])],
    history: [event('2026-12-22 10:20', 'omar', 'Submitted the request')],
  },
  {
    id: 'REQ-1044', type: 'leave', requester: 'omar', created: '2026-12-10', due: '2026-12-14', status: 'rejected', docStatus: 'closed', current: 0, cycle: 1,
    title: b('Leave during the stock count', 'إجازة أثناء الجرد'),
    rows: [row('Start date', b('2026-12-30', '2026-12-30')), row('End date', b('2026-12-31', '2026-12-31'))],
    attachments: [],
    stages: [stage('Direct manager', 'all', [approver('ahmed', 'rejected', '2026-12-11 09:00')])],
    history: [event('2026-12-10 15:00', 'omar', 'Submitted the request'), event('2026-12-11 09:00', 'ahmed', 'Rejected', b('Year-end stock count needs the full team.', 'جرد نهاية العام يحتاج الفريق كاملًا.'))],
  },
  {
    id: 'REQ-1043', type: 'certificate', requester: 'layla', created: '2026-12-09', due: '2026-12-13', status: 'approved', docStatus: 'not_issued', current: 1, cycle: 1,
    title: b('Experience letter', 'خطاب خبرة'),
    rows: [row('Addressed to', b('To whom it may concern', 'إلى من يهمه الأمر')), row('Language', b('English', 'الإنجليزية'))],
    attachments: [],
    stages: [ahmedOk('2026-12-10 08:50'), stage('HR review', 'any', [approver('hoda', 'approved', '2026-12-11 12:10'), approver('salma')])],
    history: [event('2026-12-09 09:30', 'layla', 'Submitted the request'), event('2026-12-10 08:50', 'ahmed', 'Approved'), atStage(1, event('2026-12-11 12:10', 'hoda', 'Approved'))],
  },
]

const moment = at => new Date(at.replace(' ', 'T'))
const pad = n => String(n).padStart(2, '0')
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`

/** A sample decision was opened a while before it was made, never before it arrived. */
function seedOpened(r) {
  const visits = stageVisits(r)
  r.stages.forEach((s, i) => {
    const arrived = visits[i].at(-1)?.arrived
    for (const a of s.approvers) {
      if (!arrived || !a.at || a.openedAt) continue
      const gap = Math.max(0, moment(a.at) - moment(arrived))
      a.openedAt = stamp(new Date(moment(a.at) - Math.min(40 * 60000, gap / 2)))
    }
  })
  return r
}

export function createSamples() {
  return [...moreSamples(), ...baseSamples()].map(seedOpened)
}

function baseSamples() {
  return [
    {
      id: 'REQ-1042', type: 'advance', requester: 'sara', created: '2026-12-18', due: '2026-12-28', status: 'pending', docStatus: 'not_disbursed', current: 2, amount: 6000, cycle: 1,
      title: b('Salary advance for a family expense', 'سلفة لمصروف عائلي'),
      rows: [row('Amount', money('6,000')), row('Repayment', b('3 monthly instalments', '3 أقساط شهرية')), row('Purpose', b('School fees for the second term', 'مصاريف مدرسة الفصل الثاني')), row('Current salary', {...money('18,500'), secret: true})],
      attachments: ['school-invoice.pdf'],
      stages: [
        stage('HR review', 'all', [approver('hoda', 'approved', '2026-12-22 10:00')]),
        stage('Direct manager', 'all', [approver('adel', 'approved', '2026-12-22 11:00')]),
        stage('Review committee', 'min', ['ahmed', 'mona', 'karim', 'hoda', 'reem', 'salma', 'samir', 'adel'].map(id => approver(id)), {min: 5, rejectPolicy: 'decisive'}),
        stage('Finance review', 'all', [approver('mona')]),
        stage('Payroll review', 'all', [approver('reem')]),
        stage('General manager', 'all', [approver('khaled')], {minAmount: 10000, skipped: 'Only above EGP 10,000'}),
      ],
      // HR review ran three times: sent back to Sara once, then returned to it by the direct manager.
      history: [
        event('2026-12-18 09:14', 'sara', 'Submitted the request'),
        event('2026-12-18 13:00', 'hoda', 'Sent back for correction', b('Attach the school invoice.', 'أرفقي فاتورة المدرسة.')),
        event('2026-12-19 09:30', 'sara', 'Resubmitted the request', b('The invoice is attached.', 'تم إرفاق الفاتورة.')),
        event('2026-12-19 11:00', 'hoda', 'Approved'),
        atStage(1, event('2026-12-20 10:00', 'adel', 'Returned to an earlier stage', b('Check the instalments against the current salary.', 'راجعي الأقساط مقارنة بالراتب الحالي.'), false, {targetStage: 0})),
        event('2026-12-21 09:00', 'hoda', 'Requested information', b('How many instalments do you prefer?', 'كم عدد الأقساط الذي تفضلينه؟')),
        event('2026-12-21 15:00', 'sara', 'Replied with information', b('Three instalments, please.', 'ثلاثة أقساط من فضلك.')),
        event('2026-12-22 10:00', 'hoda', 'Approved'),
        atStage(1, event('2026-12-22 11:00', 'adel', 'Approved')),
      ],
    },
    {
      id: 'REQ-1041', type: 'expense', requester: 'omar', created: '2026-12-15', due: '2026-12-21', status: 'pending', docStatus: 'not_disbursed', current: 1, amount: 3450, cycle: 1,
      title: b('Client visit travel expenses', 'مصاريف سفر لزيارة عميل'),
      rows: [row('Amount', money('3,450')), row('Expense date', b('2026-12-12', '2026-12-12')), row('Purpose', b('Alexandria client visit', 'زيارة عميل بالإسكندرية'))],
      attachments: ['train-tickets.pdf', 'hotel-receipt.jpg'],
      stages: [stage('Direct manager', 'all', [approver('ahmed', 'approved', '2026-12-16 11:02')]), stage('Finance review', 'all', [approver('mona')], {slaHours: 48})],
      history: [event('2026-12-15 16:40', 'omar', 'Submitted the request'), event('2026-12-16 11:02', 'ahmed', 'Approved'), atStage(1, event('2026-12-20 10:00', 'mona', 'Added an internal note', b('Check the hotel rate against the travel policy.', 'مراجعة سعر الفندق مع سياسة السفر.'), true))],
    },
    {
      id: 'REQ-1040', type: 'leave', requester: 'sara', created: '2026-12-08', due: '2026-12-11', status: 'approved', docStatus: 'scheduled', current: 0, cycle: 1,
      title: b('Annual leave, 5 days', 'إجازة سنوية 5 أيام'),
      rows: [row('Start date', b('2027-01-10', '2027-01-10')), row('End date', b('2027-01-14', '2027-01-14')), row('Cover', b('Omar Adel', 'عمر عادل'))],
      attachments: [],
      stages: [stage('Direct manager', 'all', [approver('ahmed', 'approved', '2026-12-09 08:30')])],
      history: [event('2026-12-08 13:00', 'sara', 'Submitted the request'), event('2026-12-09 08:30', 'ahmed', 'Approved')],
    },
    {
      id: 'REQ-1039', type: 'purchase', requester: 'omar', created: '2026-12-17', due: '2026-12-29', status: 'pending', docStatus: 'draft', current: 1, amount: 48500, cycle: 1,
      title: b('Six laptops for the sales team', 'ستة أجهزة لاب توب لفريق المبيعات'),
      rows: [row('Amount', money('48,500')), row('Vendor', b('Delta Technology', 'دلتا للتكنولوجيا')), row('Items', b('6 × business laptop', '6 × لاب توب للأعمال')), row('Budget line', b('IT hardware 2026', 'أجهزة تقنية 2026'))],
      attachments: ['quotation-delta.pdf', 'quotation-nile.pdf'],
      stages: [
        stage('Direct manager', 'all', [approver('ahmed', 'approved', '2026-12-18 09:20')]),
        stage('Finance and procurement', 'all', [approver('mona'), approver('karim', 'approved', '2026-12-21 14:05')], {parallel: true}),
        stage('General manager', 'all', [approver('khaled')]),
      ],
      history: [event('2026-12-17 10:11', 'omar', 'Submitted the request'), event('2026-12-18 09:20', 'ahmed', 'Approved'), atStage(1, event('2026-12-21 14:05', 'karim', 'Approved'))],
    },
    {
      id: 'REQ-1038', type: 'certificate', requester: 'sara', created: '2026-12-16', due: '2026-12-22', status: 'returned', docStatus: 'not_issued', current: 0, returnedBy: 'hoda', cycle: 1,
      title: b('Salary certificate for the bank', 'شهادة راتب للبنك'),
      rows: [row('Addressed to', b('National Bank', 'البنك الأهلي')), row('Language', b('Arabic', 'العربية'))],
      attachments: [],
      stages: [stage('HR review', 'any', [approver('hoda', 'returned', '2026-12-17 12:00')])],
      history: [event('2026-12-16 09:00', 'sara', 'Submitted the request'), event('2026-12-17 12:00', 'hoda', 'Sent back for correction', b('Attach the bank letter that asks for the certificate.', 'أرفقي خطاب البنك الذي يطلب الشهادة.'))],
    },
    {
      id: 'REQ-1037', type: 'purchase', requester: 'layla', created: '2026-12-19', due: '2026-12-30', status: 'pending', docStatus: 'draft', current: 1, amount: 120000, cycle: 1,
      title: b('Warehouse shelving system', 'نظام أرفف للمخزن'),
      rows: [row('Amount', money('120,000')), row('Vendor', b('Cairo Steel', 'القاهرة للصلب')), row('Delivery', b('Within 6 weeks', 'خلال 6 أسابيع'))],
      attachments: ['offer-cairo-steel.pdf'],
      stages: [
        stage('Direct manager', 'all', [approver('ahmed', 'approved', '2026-12-20 10:00')]),
        stage('Purchase committee', 'min', [approver('mona', 'approved', '2026-12-22 15:30'), approver('karim'), approver('hoda')], {min: 2, rejectPolicy: 'majority'}),
        stage('General manager', 'all', [approver('khaled')]),
      ],
      history: [event('2026-12-19 11:00', 'layla', 'Submitted the request'), event('2026-12-20 10:00', 'ahmed', 'Approved'), atStage(1, event('2026-12-22 15:30', 'mona', 'Approved'))],
    },
    {
      id: 'REQ-1036', type: 'advance', requester: 'sara', created: '2026-12-01', due: '2026-12-08', status: 'rejected', docStatus: 'closed', current: 1, amount: 15000, cycle: 1, allowResubmitAfterReject: true,
      title: b('Salary advance for a car repair', 'سلفة لإصلاح السيارة'),
      rows: [row('Amount', money('15,000')), row('Repayment', b('6 monthly instalments', '6 أقساط شهرية')), row('Current salary', {...money('18,500'), secret: true})],
      attachments: ['repair-estimate.pdf'],
      stages: [
        stage('Direct manager', 'all', [approver('ahmed', 'approved', '2026-12-02 09:00')]),
        stage('Finance review', 'all', [approver('mona', 'rejected', '2026-12-03 13:45')]),
        stage('General manager', 'all', [approver('khaled')], {minAmount: 10000}),
      ],
      history: [event('2026-12-01 08:30', 'sara', 'Submitted the request'), event('2026-12-02 09:00', 'ahmed', 'Approved'), atStage(1, event('2026-12-03 13:45', 'mona', 'Rejected', b('An earlier advance is still being repaid.', 'توجد سلفة سابقة لم يتم سدادها بعد.')))],
    },
    {
      id: 'REQ-1035', type: 'expense', requester: 'layla', created: '2026-12-05', due: '2026-12-12', status: 'withdrawn', docStatus: 'closed', current: 0, amount: 620, cycle: 1,
      title: b('Office supplies reimbursement', 'استرداد مستلزمات المكتب'),
      rows: [row('Amount', money('620')), row('Purpose', b('Printer toner', 'حبر الطابعة'))],
      attachments: ['receipt.jpg'],
      stages: [stage('Direct manager', 'all', [approver('ahmed')]), stage('Finance review', 'all', [approver('mona')])],
      history: [event('2026-12-05 10:00', 'layla', 'Submitted the request'), event('2026-12-05 15:12', 'layla', 'Withdrew the request', b('Paid from petty cash instead.', 'تم الدفع من العهدة النثرية.'))],
    },
    {
      id: 'REQ-1034', type: 'leave', requester: 'layla', created: '2026-12-21', due: '2026-12-24', status: 'pending', docStatus: 'draft', current: 0, cycle: 1,
      title: b('Emergency leave, 2 days', 'إجازة طارئة يومين'),
      rows: [row('Start date', b('2026-12-27', '2026-12-27')), row('End date', b('2026-12-28', '2026-12-28'))],
      attachments: [],
      stages: [stage('Direct manager', 'all', [approver('mona', null, '', 'ahmed', {delegateType: 'temporary'})]), stage('HR review', 'all', [approver('hoda')])],
      history: [event('2026-12-21 08:05', 'layla', 'Submitted the request'), event('2026-12-21 08:05', 'ahmed', 'Delegated approval to a colleague', b('Ahmed is away this week; Mona decides on their behalf.', 'أحمد خارج العمل هذا الأسبوع ومنى تقرر نيابة عنه.'))],
    },
    {
      id: 'REQ-1033', type: 'certificate', requester: 'sara', created: '2026-12-20', due: '2026-12-27', status: 'info', docStatus: 'not_issued', current: 0, askedBy: 'hoda', cycle: 1,
      title: b('Employment certificate for an embassy', 'شهادة عمل للسفارة'),
      rows: [row('Addressed to', b('Embassy of Italy', 'سفارة إيطاليا')), row('Language', b('English', 'الإنجليزية'))],
      attachments: [],
      stages: [stage('HR review', 'any', [approver('hoda')])],
      history: [event('2026-12-20 12:30', 'sara', 'Submitted the request'), event('2026-12-23 09:10', 'hoda', 'Requested information', b('Which travel dates should the letter mention?', 'ما تواريخ السفر المطلوب ذكرها في الخطاب؟'))],
    },
    {
      id: 'REQ-1032', type: 'purchase', requester: 'omar', created: '2026-12-23', due: '2026-12-26', status: 'pending', docStatus: 'draft', current: 0, amount: 9200, cycle: 1,
      title: b('Urgent replacement server fan', 'مروحة خادم بديلة عاجلة'),
      rows: [row('Amount', money('9,200')), row('Vendor', b('Delta Technology', 'دلتا للتكنولوجيا'))],
      attachments: [],
      stages: [stage('Urgent sign-off', 'any', [approver('mona'), approver('khaled')])],
      history: [event('2026-12-23 17:50', 'omar', 'Submitted the request')],
    },
    {
      id: 'REQ-1031', type: 'advance', requester: 'omar', created: '2026-11-28', due: '2026-12-03', status: 'approved', docStatus: 'disbursed', current: 1, amount: 4000, cycle: 1,
      title: b('Field travel advance', 'سلفة سفر ميداني'),
      rows: [row('Amount', money('4,000')), row('Repayment', b('Deducted from expense claim', 'تُخصم من تسوية المصروفات'))],
      attachments: ['travel-order.pdf'],
      stages: [
        stage('Direct manager', 'all', [approver('ahmed', 'approved', '2026-11-29 10:00')]),
        stage('Finance review', 'all', [approver('mona', 'approved', '2026-11-30 14:20')]),
      ],
      history: [event('2026-11-28 09:00', 'omar', 'Submitted the request'), event('2026-11-29 10:00', 'ahmed', 'Approved'), atStage(1, event('2026-11-30 14:20', 'mona', 'Approved'))],
    },
  ]
}

export const CONTACT_LOG = ['Sent an internal message', 'Sent a buzz']

export const activeStages = request => request.stages.filter(s => !s.skipped)

export function stageDone(s) {
  const approved = s.approvers.filter(a => a.decision === 'approved').length
  if (s.mode === 'any') return approved > 0
  if (s.mode === 'min') return approved >= s.min
  return approved === s.approvers.length
}

export function stageState(request, index) {
  const s = request.stages[index]
  if (s.skipped) return 'skipped'
  if (s.approvers.some(a => a.decision === 'rejected') && !stageDone(s)) return request.status === 'rejected' && index === request.current ? 'rejected' : 'current'
  if (stageDone(s)) return 'done'
  if (request.status === 'withdrawn') return 'waiting'
  if (index === request.current) return request.status === 'returned' ? 'returned' : 'current'
  return 'waiting'
}

export const isLate = r => ['pending', 'returned', 'info'].includes(r.status) && r.due < TODAY
export const canReopen = (r, viewer) => viewer === 'khaled' && ['approved', 'rejected'].includes(r.status) && r.docStatus !== 'disbursed'
export const needsFinancialCorrection = r => r.status === 'approved' && r.docStatus === 'disbursed'

export function isVisible(r, viewer) {
  if (viewer === 'khaled' || r.requester === viewer) return true
  return r.stages.some((s, i) => !s.skipped && i <= r.current && s.approvers.some(a => a.id === viewer || a.delegateFor === viewer || a.reassignedBy === viewer))
}

export const canSeeSalary = (r, viewer) => r.requester === viewer || viewer === 'hoda' || viewer === 'khaled'

/** The stage whose decision by `viewer` can still be taken back, or -1. */
export function revocableStage(r, viewer) {
  if (r.status === 'withdrawn' || r.status === 'returned' || r.status === 'info') return -1
  for (let i = r.stages.length - 1; i >= 0; i--) {
    const s = r.stages[i]
    if (s.skipped || !s.approvers.some(a => a.id === viewer && ['approved', 'rejected'].includes(a.decision))) continue
    const later = r.stages.slice(i + 1).some(next => !next.skipped && next.approvers.some(a => a.decision))
    return later ? -1 : i
  }
  return -1
}

export const priorStages = r => r.stages.flatMap((s, i) => i < r.current && !s.skipped ? [i] : [])
export const transferTargets = (r, viewer) => VIEWERS.filter(id => id !== viewer && id !== r.requester && PEOPLE[id].role !== 'Employee' && !r.stages[r.current].approvers.some(a => a.id === id))

export function actionsFor(r, viewer) {
  if (r.requester === viewer) {
    if (r.status === 'returned') return ['resubmit', 'withdraw']
    if (r.status === 'rejected' && r.allowResubmitAfterReject) return ['resubmit']
    if (r.status === 'info') return ['reply', 'withdraw']
    return r.status === 'pending' ? ['withdraw'] : []
  }
  const out = []
  const s = r.stages[r.current]
  const mine = s?.approvers.find(a => a.id === viewer)
  if (r.status === 'pending' && mine && !mine.decision && !stageDone(s)) {
    out.push('approve', 'reject', 'return')
    if (r.stages.slice(0, r.current).some(x => !x.skipped)) out.push('previous')
    out.push('info')
    if (transferTargets(r, viewer).length) out.push('delegate', 'reassign')
  }
  if (r.status === 'pending' && isLate(r) && !out.includes('remind')) out.push('remind', 'escalate')
  if (revocableStage(r, viewer) !== -1) out.push('revoke')
  if (canReopen(r, viewer)) out.push('reopen')
  return out
}

/** True when the request waits on this person, not merely allows an action. */
export const awaits = (r, viewer) => actionsFor(r, viewer).some(a => ['approve', 'resubmit', 'reply'].includes(a))

export const ACTIONS = {
  approve: {label: 'Approve', log: 'Approved', tone: 'pri'},
  reject: {label: 'Reject', log: 'Rejected', tone: 'out danger', reason: true},
  return: {label: 'Send back for correction', log: 'Sent back for correction', reason: true},
  previous: {label: 'Return to an earlier stage', log: 'Returned to an earlier stage', reason: true},
  delegate: {label: 'Delegate', log: 'Delegated approval to a colleague', reason: true},
  reassign: {label: 'Reassign', log: 'Reassigned approval', reason: true},
  info: {label: 'Request information', log: 'Requested information', reason: true},
  remind: {label: 'Send reminder', log: 'Sent a reminder'},
  escalate: {label: 'Escalate', log: 'Escalated overdue stage', reason: true},
  revoke: {label: 'Revoke my decision', log: 'Revoked a decision', reason: true},
  reopen: {label: 'Reopen request', log: 'Reopened the request', reason: true},
  resubmit: {label: 'Resubmit', log: 'Resubmitted the request', tone: 'pri', reason: true},
  reply: {label: 'Send reply', log: 'Replied with information', tone: 'pri', reason: true},
  withdraw: {label: 'Withdraw request', log: 'Withdrew the request', tone: 'out danger', reason: true},
}

export function apply(r, viewer, action, reason, target, extra = {}) {
  if (!actionsFor(r, viewer).includes(action) || (ACTIONS[action].reason && !reason?.trim())) return false
  if (['delegate', 'reassign'].includes(action) && !transferTargets(r, viewer).includes(target)) return false
  if (action === 'previous' && (target === '' || target == null || !priorStages(r).includes(Number(target)))) return false
  const at = `${TODAY} ${new Date().toTimeString().slice(0, 5)}`
  const s = r.stages[r.current]
  const mine = s?.approvers.find(a => a.id === viewer)
  // Where it happened, read before the action moves the request on.
  const from = action === 'revoke' ? revocableStage(r, viewer) : r.current
  const onBehalf = mine?.delegateFor
  let restart = false
  const decide =value => Object.assign(mine, {decision: value, at, openedAt: mine.openedAt || at})
  const clear = list => list.forEach(a => Object.assign(a, {decision: null, at: '', openedAt: '', buzzedAt: ''}))
  if (action === 'approve') {
    decide('approved')
    if (stageDone(s)) {
      const next = r.stages.findIndex((x, i) => i > r.current && !x.skipped)
      if (next === -1) r.status = 'approved'
      else r.current = next
    }
  } else if (action === 'reject') {
    decide('rejected')
    // Decisive reject ends the request immediately; majority continues while quorum is still possible.
    const open = s.approvers.filter(a => a.decision !== 'rejected').length
    const needed = s.mode === 'min' ? s.min : s.mode === 'any' ? 1 : s.approvers.length
    if (s.rejectPolicy !== 'majority' || open < needed) r.status = 'rejected'
  } else if (action === 'return') {
    decide('returned')
    r.status = 'returned'
    r.returnedBy = viewer
  } else if (action === 'previous') {
    const prev = Number(target)
    r.stages.slice(prev, r.current + 1).forEach(stage => clear(stage.approvers))
    r.current = prev
  } else if (action === 'delegate' || action === 'reassign') {
    Object.assign(mine, {id: target, delegateFor: action === 'delegate' ? viewer : '', reassignedBy: action === 'reassign' ? viewer : '', openedAt: '', buzzedAt: ''})
  } else if (action === 'info') {
    r.status = 'info'
    r.askedBy = viewer
  } else if (action === 'revoke') {
    const index = revocableStage(r, viewer)
    clear(r.stages[index].approvers.filter(a => a.id === viewer))
    r.current = index
    r.status = 'pending'
  } else if (action === 'reopen') {
    clear(r.stages[r.current].approvers)
    r.status = 'pending'
    r.cycle = (r.cycle || 1) + 1
  } else if (action === 'resubmit') {
    const isMaterial = target === 'material' || r.status === 'rejected'
    restart = isMaterial
    if (isMaterial) {
      if (extra.amount != null && !Number.isNaN(Number(extra.amount)) && Number(extra.amount) > 0) {
        r.amount = Number(extra.amount)
        const formatted = r.amount.toLocaleString('en-US')
        const amtRow = r.rows.find(([label]) => label === 'Amount')
        if (amtRow) amtRow[1] = money(formatted)
        evaluateConditions(r)
      }
      r.stages.forEach(st => clear(st.approvers))
      r.current = Math.max(0, r.stages.findIndex(st => !st.skipped))
      r.cycle = (r.cycle || 1) + 1
    } else {
      clear(s.approvers.filter(a => a.decision === 'returned'))
    }
    r.status = 'pending'
  } else if (action === 'reply') {
    r.status = 'pending'
  } else if (action === 'withdraw') {
    r.status = 'withdrawn'
  }
  r.history.push({
    ...event(at, viewer, ACTIONS[action].log, reason ? b(reason, reason) : null),
    stage: action === 'resubmit' ? r.current : from,
    ...(restart ? {restart} : {}),
    ...(onBehalf && ['approve', 'reject', 'return'].includes(action) ? {onBehalf} : {}),
    ...(action === 'previous' ? {targetStage: Number(target)} : ['delegate', 'reassign'].includes(action) ? {targetPerson: target} : {}),
  })
  return true
}

/**
 * Every time the request was at each stage, oldest first. Decisions are cleared
 * when a request goes back, so the rounds are read from the history.
 */
export function stageVisits(r) {
  const visits = r.stages.map(() => [])
  const end = (visit, outcome) => {
    if (visit && !visit.closed) Object.assign(visit, {closed: true, outcome})
  }
  const enter = (i, arrived) => {
    const visit = {round: visits[i].length + 1, arrived, events: [], closed: false, outcome: ''}
    visits[i].push(visit)
    return visit
  }
  let last = ''
  for (const e of r.history) {
    const i = e.stage
    // Talk never opens a round or moves the clock.
    if (CONTACT_LOG.includes(e.action)) {
      const open = visits[i].at(-1)
      if (open && !open.closed) open.events.push(e)
      continue
    }
    // A material change voids every earlier round.
    if (e.restart) visits.forEach(list => end(list.at(-1), list.at(-1)?.events.some(x => x.action === 'Rejected') ? 'rejected' : 'redone'))
    if (e.action === 'Reopened the request') end(visits[i].at(-1), 'reopened')
    let visit = visits[i].at(-1)
    const arrives = ['Submitted the request', 'Resubmitted the request', 'Reopened the request'].includes(e.action)
    if (!visit || visit.closed) visit = enter(i, arrives ? e.at : last || e.at)
    visit.events.push(e)
    if (e.action === 'Sent back for correction') end(visit, 'returned')
    if (e.action === 'Returned to an earlier stage') {
      end(visit, 'earlier')
      for (let j = e.targetStage; j < i; j++) end(visits[j].at(-1), 'redone')
    }
    last = e.at
  }
  if (['pending', 'info'].includes(r.status)) {
    const visit = visits[r.current].at(-1)
    if (!visit || visit.closed) enter(r.current, last)
  }
  visits.forEach((list, i) => {
    const visit = list.at(-1)
    if (!visit || visit.closed) return
    const state = stageState(r, i)
    if (r.status === 'withdrawn' && i === r.current) visit.outcome = 'withdrawn'
    else visit.outcome = {done: 'approved', rejected: 'rejected', current: 'open', returned: 'open'}[state] || 'redone'
  })
  return visits
}

const pendingApprover = (r, index, id) =>
  r.status === 'pending' && index === r.current && !stageDone(r.stages[index]) ? r.stages[index].approvers.find(a => a.id === id && !a.decision) : undefined

/** Records the first time an approver opened a request that waits for them. */
export function markOpened(r, viewer, at) {
  const mine = pendingApprover(r, r.current, viewer)
  if (mine && !mine.openedAt) mine.openedAt = at
}

export const canBuzz = (r, viewer, index, id) => id !== viewer && isVisible(r, viewer) && Boolean(pendingApprover(r, index, id)) && !pendingApprover(r, index, id).buzzedAt

/** One nudge for each waiting approver in a stage. */
export function buzz(r, viewer, index, id, at) {
  if (!canBuzz(r, viewer, index, id)) return false
  pendingApprover(r, index, id).buzzedAt = at
  r.history.push(event(at, viewer, 'Sent a buzz', null, false, {stage: index, targetPerson: id}))
  return true
}

/** A message stays between its two people. */
export function logMessage(r, viewer, index, id, at, text, mailId) {
  r.history.push(event(at, viewer, 'Sent an internal message', b(text, text), false, {stage: index, targetPerson: id, between: [viewer, id], mailId}))
}

/**
 * The times of one approver on the latest round of a stage, as [from, to] pairs.
 * Waiting runs until the approver opens the request, processing until they decide.
 */
export function approverTimes(r, index, a, at) {
  const visit = stageVisits(r)[index].at(-1)
  const sent = visit?.arrived || ''
  const end = a.at || (visit?.outcome === 'open' && !stageDone(r.stages[index]) ? at : '')
  return {
    sent,
    decided: a.at || '',
    waiting: sent && end ? [sent, a.openedAt || end] : null,
    processing: sent && end && a.openedAt ? [a.openedAt, end] : null,
  }
}
