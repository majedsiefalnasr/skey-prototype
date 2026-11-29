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
How an **Order** is served: Dine in, Takeaway or Delivery. Each **Point of sale** allows some of them.
_Avoid_: Service type, channel

**Held order**:
An **Order** set aside before payment, to be resumed later.
_Avoid_: Parked order, suspended order, saved order

**Order status**:
Where an **Order** stands: In progress, Held, Paid or Cancelled. A cancelled order is kept with who cancelled it, when and why.
_Avoid_: Order state, stage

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
