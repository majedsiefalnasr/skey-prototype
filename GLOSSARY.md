# Skey

Terms used across the Skey prototype.

## Language

### Notes

Notes are organized into named groups.

**Note group**:
A named collection of notes, displayed as a board column. Group membership does not represent a lifecycle or workflow status.
_Avoid_: Note status, note stage, note lifecycle

**System note group**:
Draft and Archive are fixed note groups whose names, visibility, and positions cannot be changed. Other note groups can be edited or removed while preserving their notes.

### App

**Contextual shortcut**:
A keyboard command shown and enabled for the current screen or record. The same binding definition supplies its routing, F1 help entry, and shortcut hint; it is not a second command system.
_Avoid_: Global shortcut, hidden hotkey

**ProTip**:
A short contextual hint below a list or empty state. It names a keyboard command or visible action available on that screen, or gives a one-time feature-discovery hint that points to a setting in Profile. A person can dismiss it for the current visit.
_Avoid_: Tutorial, tooltip, onboarding tour

**Search qualifier**:
A stable `key:value` term that narrows search results, such as `screen:mail` or `is:unread`. Qualifiers combine with text and structured filters.
_Avoid_: Search operator (in user-facing text)

**Letter shortcut sequence**:
An opt-in two-key navigation command, such as `G` then `C` for Customers. It has a 1-second timeout and resets on Escape or a non-matching key.
_Avoid_: Chord, key combo

**Full screen**:
Hiding the app shell around the order screen and the Chef display, so only the selling area is left. A person chooses it with a visible button, it is kept per device, and it is never switched on automatically. It does not hide the browser's own bars.
_Avoid_: Kiosk mode, Focus mode, Presentation mode

**Expressive motion**:
The opt-in fourth Motion choice. It keeps Full motion and allows advanced effects (`data-motion-level="expressive"`). Automatic never selects it. If frames stall during an advanced effect, the app uses Full for the session (the fallback) and keeps the saved choice.
_Avoid_: Fancy mode, Animations on

**Input mode**:
How a person works on one device, across the whole app: by touch, with larger controls and an on-screen keypad, or by mouse and keyboard. It follows the device unless the person chooses it.
_Avoid_: Touch mode, touch layout, tablet mode

**Lock**:
Covering the app so its data cannot be seen or used until the same user returns. The **Order** and the **Shift** stay as they were.
_Avoid_: Sign out, suspend

**Unlock PIN**:
The 4 to 6 digit code a user sets to end a **Lock**.
_Avoid_: Password, passcode

**Toast**:
A short status message over the screen that says what just happened. A success toast leaves on its own after a few seconds. A warning or an error stays until it is dismissed.
_Avoid_: Flag, Snackbar

### Point of Sale

**Branch**:
A physical place of the business, such as a restaurant or a shop, that holds one or more **Points of sale**.
_Avoid_: Store, location, outlet

**Point of sale**:
One cashier station in a **Branch**, where **Orders** are taken and paid.
_Avoid_: POS machine, terminal, till, device

**Offline**:
The Point of Sale working without a connection: only cash can be taken, and orders are kept on the device until the connection returns. They are then sent together, and one toast says what was sent.
_Avoid_: Disconnected, no network

**Business type**:
What a **Point of sale** sells: restaurant or retail. A retail point has no **Tables**, sells **Variants** with **Stock**, and its prices include VAT.
_Avoid_: Industry, vertical, store type

**Point of sale status**:
Available (no open **Shift**), Your shift (a **Shift** open under you), In use (a **Shift** open under another cashier) or Closed (stopped by an administrator). Being offline is shown beside the status, not as a status.
_Avoid_: Idle, In progress, Current, Needs attention

**Readiness**:
Whether a **Point of sale** has what it needs to open a **Shift** and to take each payment method. A missing setup is named with who fixes it. It either stops the **Shift** from opening (shown as Not ready in place of Available) or turns off only its payment method.
_Avoid_: Health, configuration status

**Shift**:
The period a **Point of sale** is open under one cashier, from its opening **Cash count** to its closing one. A cashier has at most one open **Shift**.
_Avoid_: Session, register session

**Cash count**:
The cash a cashier counts in the drawer to open or close a **Shift**, entered before the amount it is compared with is shown. A difference needs a note, and once confirmed only an accountant can correct it, with a reason.
_Avoid_: Reconciliation, drawer balance

**Clearance**:
An accountant's approval of a closed **Shift**, checking the amount received by each payment method against the expected one. A shortage or surplus needs a note. It is a separate step after closing.
_Avoid_: Settlement, session clearance

**Deferred refund**:
The cash of a **Return** that could not be handed over at the time, for a stated reason. It is paid later during an open **Shift** and leaves that drawer once.
_Avoid_: Pending refund, unpaid voucher

**Cash in / out**:
Money a cashier puts into or takes out of the drawer during a **Shift**, other than sales and refunds, with an amount, a reason and permission. It is recorded on the **Shift** and does not show the cashier what the drawer should hold.
_Avoid_: Petty cash, cash drop, adjustment

**Credit receipt**:
A receipt with a barcode, given to a customer in place of the refund of a **Return**. It holds the refunded amount as store credit, spent in parts at a **Point of sale** (or online) until nothing is left. It is not the payment of a sale made on credit.
_Avoid_: Store credit, voucher, gift card, credit sale

**Sent item**:
An item of an **Order** that the cashier has sent to the kitchen. It cannot be edited; cancelling it needs a reason, and the kitchen is told what was cancelled and why.
_Avoid_: Fired item, locked item

**Preparation station**:
A part of the kitchen (Grill, Hot kitchen, Cold and desserts, Drinks) that cooks the **Sent items** of certain menu categories. The Chef display can be narrowed to one.
_Avoid_: Station on its own, which also names a cashier **Point of Sale**

**POS role**:
What a person does in the Point of Sale, which decides the screens and actions they get: **Cashier**, **Waiter**, **Chef**, **Delivery coordinator**, **Accountant** or **Branch manager**.
_Avoid_: Active role, permission group

**Cashier**:
Sells at a **Point of sale** under their own **Shift**, and handles its invoices, returns and refund payments.

**Waiter**:
Takes **Tables**, **Orders** and **Reservations** without taking payment. Includes the hall captain.

**Chef**:
Prepares the **Order** items shown on the Chef display.

**Delivery coordinator**:
Follows delivery **Orders** from the kitchen to the customer.

**Accountant**:
Reviews invoices, returns and payments, approves **Clearance** and follows document synchronisation.

**Branch manager**:
Has every Point of Sale screen and action for a **Branch**.
_Avoid_: Admin, supervisor

**Order**:
One sale at a **Point of sale**, taken during a **Shift**, with its items and payments. Used for every kind of business.
_Avoid_: Sale, ticket, check, visit, bill

**Order type**:
How an **Order** is served: Dine in, Takeaway, Delivery or In store (retail). Each **Point of sale** allows some of them.
_Avoid_: Service type, channel

**Variant**:
One colour and size of a retail product. It is what a **Barcode** names and what **Stock** is counted for.
_Avoid_: SKU (in UI copy), option, model

**Barcode**:
The code printed on a **Variant**'s label. Scanning it adds that **Variant** to the **Order**.
_Avoid_: Product code, EAN (in UI copy)

**Stock**:
How many of a **Variant** are left at the **Point of sale**. A **Variant** with no stock cannot be sold.
_Avoid_: Inventory, quantity on hand (in UI copy)

**Line discount**:
A discount on one item line of an **Order**, as a percent or an amount. It comes before the order discount.
_Avoid_: Item promo, markdown

**Held order**:
An **Order** set aside before payment, to be resumed later.
_Avoid_: Parked order, suspended order, saved order

**Order transfer**:
Handing a **Held order**, or an **Order** in progress, to the next **Shift** at the same **Point of sale**, recording who and when. A **Shift** cannot close while one of these is neither paid, cancelled nor transferred.
_Avoid_: Handover, order move (moving is between **Tables**)

**Order status**:
Where an **Order** stands: In progress, Held, Paid, Cancelled or Return (the record of a **Return**). A cancelled order is kept with who cancelled it, when and why. A paid order with returned items also reads Partly returned or Returned.
_Avoid_: Order state, stage

**Delivery stage**:
Where a delivery **Order** is on its way to the customer: Preparing, Ready, Out for delivery, Delivered or Not delivered with a reason. It is separate from the **Order status** and from payment.
_Avoid_: Delivery status, tracking state

**Return**:
An **Order** that takes back items of one paid retail **Order**, within 14 days of its payment, and refunds them to the methods that order was paid with. It is listed on its own with a negative total, the cashier's name and the time. An order can have several returns until every item is back.
_Avoid_: Refund (for the record), credit note, reverse order

**Exchange**:
A **Return** that also sells new items in the same **Order**. The customer pays the difference, or is refunded it.
_Avoid_: Swap, replacement order

**Return reason**:
Why items are returned: Wrong size, Defective, Customer changed their mind, or Other with a note. Every **Return** has one.
_Avoid_: Return cause, return code

**Restock**:
Putting a returned **Variant** back into **Stock**. Returned items are restocked unless the cashier marks them damaged.
_Avoid_: Put away, re-inventory

**Floor**:
One area of a restaurant with its own tables, such as the 1st floor or the out area.
_Avoid_: Room, hall, zone

**Table**:
A place where a dine-in **Order** is served. It is Free, Occupied (an order is open or held on it) or Reserved (booked for a time).
_Avoid_: Seat, spot

**Reservation**:
A booking of one **Table** for a time today, with a name, number of guests, and optionally a phone and a note. A table has at most one. It ends when its guests arrive or it is cancelled.
_Avoid_: Booking (in UI copy), appointment

**Walk-in customer**:
The customer of an **Order** when no named customer is chosen.
_Avoid_: Guest, anonymous customer

### Approvals

A shared approval workflow used by requests and documents across Skey.

**Request**:
A submitted record (such as a salary advance, expense claim, leave request, purchase request, or salary certificate) routed for approval.
_Avoid_: Ticket, case

**Approval stage**:
One step in a **Request**'s approval path, with one or more **Approvers** and a completion rule (any, all, or minimum count). A stage may be sequential, parallel, or conditional.
_Avoid_: Level, tier

**Approver**:
A person authorised to decide on an **Approval stage**, directly or as a **Delegate** or replacement.
_Avoid_: Signer, reviewer

**Send back for correction**:
Returning a **Request** to its requester to fix missing data or attachments before resubmitting.
_Avoid_: Return (reserved for POS sales returns)

**Send back to previous stage**:
Returning a **Request** to an earlier authorised **Approval stage** for re-review, clearing decisions from that stage forward.
_Avoid_: Return (reserved for POS sales returns), kick back

**Request information**:
Asking for a clarification while keeping the **Request** paused at its current **Approval stage**.
_Avoid_: Query, hold

**Withdraw**:
The requester cancelling their own pending **Request** before approval completes, leaving the cycle history intact.
_Avoid_: Reject (used only by an **Approver**)

**Revoke decision**:
An **Approver** taking back their own decision while no later stage has decided, no new cycle has started, and the **Request** has not been resubmitted.
_Avoid_: Undo, unapprove

**Reopen**:
A privileged action that returns a completed or rejected **Request** (or one with later decisions) back into review, unless financial execution requires a financial correction instead.
_Avoid_: Unlock, revert

**Delegate**:
Allowing another eligible person to act on an **Approver**'s behalf (permanent backup, time-boxed, or on delay), recording both names in the audit trail.
_Avoid_: Proxy, substitute (in action labels)

**Reassign**:
Transferring responsibility for an **Approval stage** from the current **Approver** to another eligible person.
_Avoid_: Forward, transfer

**Decisive reject**:
A stage rejection policy in which a single rejection ends the approval cycle immediately, regardless of remaining **Approvers**.
_Avoid_: Hard reject, veto

**Material change**:
An edit after **Send back for correction** that changes a decision-critical field (such as the amount), restarting approval from the first active stage and re-evaluating conditional stages while keeping voided approvals in history.
_Avoid_: Major edit
