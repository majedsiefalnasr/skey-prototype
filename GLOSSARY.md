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

### Point of Sale

**Branch**:
A physical place of the business, such as a restaurant or a shop, that holds one or more **Points of sale**.
_Avoid_: Store, location, outlet

**Point of sale**:
One cashier station in a **Branch**, where **Orders** are taken and paid.
_Avoid_: POS machine, terminal, till, device

**Business type**:
What a **Point of sale** sells: restaurant or retail. A retail point has no **Tables**, sells **Variants** with **Stock**, and its prices include VAT.
_Avoid_: Industry, vertical, store type

**Point of sale status**:
Available (no open **Shift**), Your shift (a **Shift** open under you), In use (a **Shift** open under another cashier) or Closed (stopped by an administrator). Being offline is shown beside the status, not as a status.
_Avoid_: Idle, In progress, Current, Needs attention

**Shift**:
The period a **Point of sale** is open under one cashier, from its opening cash balance to its closing cash count.
_Avoid_: Session, register session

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

**Order status**:
Where an **Order** stands: In progress, Held, Paid, Cancelled or Return (the record of a **Return**). A cancelled order is kept with who cancelled it, when and why. A paid order with returned items also reads Partly returned or Returned.
_Avoid_: Order state, stage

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

**Touch mode**:
A setting that enlarges controls and actions to touch standards. It can be turned on only on a device that supports touch.
_Avoid_: Touch layout, tablet mode
