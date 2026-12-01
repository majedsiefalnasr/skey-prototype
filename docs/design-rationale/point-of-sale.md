# Point of Sale prototype

Status: fifth slice (Kitchen Display and a Reservations screen) in progress. The fourth slice (returns and exchanges at the clothing store) is the last one written up for design review. Each point has a business type: restaurant or retail.
Reached from the sidebar leaves under POS System Management: Point of Sale (`/pos-system-management/point-of-sale`), Kitchen Display (`/pos-system-management/kitchen`) and Reservations (`/pos-system-management/reservations`).
Terms (Branch, Point of sale, Business type, Shift, Order, Order type, Order status, Held order, Floor, Table, Variant, Barcode, Stock, Line discount, Return, Exchange, Return reason, Restock, Touch mode) are defined in `GLOSSARY.md`.

## References

- Square Point of Sale, Shopify POS and Odoo POS: the point is chosen before selling, the menu sits on the start side and the order on the end side, and Pay is the largest action.
- The restaurant reference screens shared for these slices (Select POS, Menu, Payment, Tables, Orders): a "Where are you selling from?" screen with branch tabs and a continue card, a category column beside the item grid, an order panel with customer, table and guests, a payment screen with the bill beside a keypad and quick amounts, tables as a floor plan or a grid with floor tabs and a free, occupied and reserved legend, and orders as cards filtered by status.
- Retail: Shopify POS and Square for Retail add a scanned item at once and ask for size and colour only when the product is tapped; Odoo shows stock per variant and blocks what is out of stock. The clothing slice follows them.
- Returns: Shopify POS, Square and Odoo start a return from the original order (found by number or by scanning the receipt), let the cashier pick items and quantities, ask for a reason, refund to the original payment method and restock by default. Shopify and Odoo let new items join the same transaction as an exchange.
- The references set layout and flow only. Look and tokens follow `DESIGN.md` and ADS (ADR 0001): shared `lbtn`, `ibtn` and `badge` atoms, the data-list component, the shared field helpers (`segmented`, `searchBox`, `switchInput`, `field`, `selectInput`, `emptyState`) and the shell dialog structure. No new component was added.

## Screens

1. **POS points.** Breadcrumb and title, a "Continue at" card for the cashier's own open shift, branch tabs, then the points in the shared data-list (cards by default, list view available). Each card shows status, allowed order types, cashier, last closing date and cash balance, with Start selling or Continue selling. A point in another cashier's shift or closed says why it cannot be opened.
2. **Order.** A top strip (back to points, point, cashier, shift, held orders, connection, Touch mode, Full screen), then the menu (search, a category column, items as tiles in touch mode or rows in keyboard mode) and the order panel (number, time, order type, customer, table and guests for dine in, lines, totals, Pay, Hold, Cancel order).
   Inside a point, a section row under the strip moves between Tables (dine-in points only), Menu and Orders.
   - **Tables.** Floor tabs, a legend with counts, and the tables of that floor as a floor plan (default on wide screens) or a grid (default below the `sm` breakpoint). Each table says its status in text as well as colour: Free, Occupied (with its order number and total) or Reserved (with the booking time and name). A point that also takes away or delivers shows that order type as a button, for an order without a table.
   - **Orders.** The point's orders in the shared data-list (cards by default, list view available), filtered by status: All orders, In progress, Held, Paid, Returns, Cancelled. An order in progress or held opens on the menu; a paid order opens its bill; a cancelled order opens a read-only bill with who cancelled it and when. A paid order with returns also shows Partly returned or Returned. Enter on an order number in the search (what a scanner types from a receipt) opens that order. New order starts where a new order starts at this point.
3. **Item options.** A dialog for items with sizes or add-ons: size, add-ons, a note for the kitchen, quantity, an item discount and a live item total. At a retail point it shows colour (with a swatch) and size, each size with what is left, instead of add-ons and the kitchen note.
4. **Payment.** The bill (lines, order discount, totals, payments taken) beside the payment area (Cash, Card, E-wallet, amount, keypad, quick amounts, change).
5. **Done.** Paid total and change, an offline note when needed, Print receipt and a large New order.
6. **Return items.** On the bill of a paid retail order, Return items opens a dialog: each line that still has units to return, with a stepper up to that count and its refund, a "Damaged, do not restock" box per chosen line, a required reason and a note. Continue creates the return as its own order ("Return #n for order #m") with the chosen lines as negative, read-only lines, and opens it on Products so new items can be added for an exchange.
7. **Refund.** When the return or exchange owes the customer money, Pay becomes Refund and opens the bill beside the refund split: no keypad, one row per method with its amount. When the new items cost more, Pay takes the difference on the usual payment screen; when they cost the same, Complete exchange. The done screen shows what was refunded or paid, who did it and when, and the reason.

A retail point uses the same order screen. It has no tables and no dine in, opens on Products, and its order types are In store and Delivery. Product tiles show their colours as dots and a stock badge when few are left.

### Kitchen Display

One card per open or held dine-in order of a restaurant point, with table, guests, time, point, and each line with its options and kitchen note. A line goes Pending, Preparing, Ready, one step at a time, or the whole order is marked ready or reset. The strip counts orders per status, filters by status, and has a sound switch. A paid or cancelled order leaves the screen, whether or not its lines are ready.

The Point of Sale and the Kitchen Display read the same in-memory orders (`concepts/app/pages/pos/orders-store.js`).

Keyboard focus stays on the pressed button. If the button goes away (a ready line, Mark ready, Reset), focus moves to its order card, so a second Enter never triggers another action. If the card leaves the chosen filter, focus moves to that filter. A mouse or touch press does not scroll the screen after the card.

### Reservations

One card per table booking, in time order, with table, time, guests, floor, name, phone and note. The strip filters by floor. A booking has no status of its own: it ends when its guests arrive or it is cancelled, as in `GLOSSARY.md`.

- **Guests arrived** opens the Point of Sale and does what the same button does on a reserved table: a new order for that table with the booking's name and guest count, and the booking ends. The order opens at the dine-in point the cashier is selling at, else at their own. An order they had open without a table stays in Orders and is not given to the arriving guests. If a payment was already taken on the order being paid, the cashier stays on it and the booking is kept.
- A booked table with an open order reads Occupied, and Guests arrived is disabled until the table is free.
- **Cancel** asks in the shell confirm dialog.
- A floor with no booking offers **Reserve table**, which opens the tables screen of the Point of Sale with New reservation focused. Bookings are made there only, so there is one booking form.

The Point of Sale and the Reservations screen share one in-memory table plan (`getTablePlan()` in `orders-store.js`), so a booking made or cancelled in one shows in the other.

## Placement of primary actions

- Pay sits at the bottom of the order panel, under the total, full width and taller than every other button. The eye reads the total, then lands on Pay. It stays in place while the order grows (sticky footer), so the hand learns one position.
- Hold and Cancel order sit under Pay, smaller and split in two. Cancel order uses the danger style and opens a danger dialog that asks for a reason (a short list, as Square does). "Other" requires a note, and the dialog's Cancel order stays disabled until the reason is complete. Keep order is the safe way out.
- Removing one line is not confirmed. It shows a toast with Undo instead, which is faster for a frequent, recoverable action.
- In payment, the take or complete action sits under the keypad on the same side as the hand that types; Back to order is beside it and secondary.
- Quick amounts (Full, 50, 100, 200, 500) sit in a column beside the keypad, so the common cash case is one tap.
- On narrow screens the order panel moves below the menu, and a sticky bar keeps the item count, total and Pay on screen.

## States

- **Default:** empty order shows an empty state with the next step (tap an item, or F2 then Enter). Pay, Hold and Cancel order are disabled.
- **Active:** a selected category, order type and payment method use the accent-soft pressed style. An item already in the order shows its count on the tile.
- **Error:** Pay on a dine-in order without a table marks the table field with a field error. A declined card shows an error and keeps the order open. An amount larger than the remainder for card or e-wallet is refused with a reason.
- **Stock:** a tile with 3 or fewer left says "Low stock: n"; a product with none left says "Out of stock" and cannot be tapped. In the dialog a size with none left is disabled, and + stops at what is left. A scanned barcode for a variant with none left adds nothing and says so under the search.
- **Offline:** the connection badge turns to Offline with the number of orders waiting to sync. Card and E-wallet are disabled with the reason; cash still works. The done screen says the order is saved on this device. Going back online sends the waiting orders and confirms with a toast.
- **Returns:** Continue stays disabled until at least one unit and a reason are chosen ("Other" also needs a note). An order paid more than 14 days ago keeps Return items, disabled, with the reason beside it. Offline, a refund that goes back to a card or e-wallet is disabled with the reason; a cash-only refund still works.

## Input: touch and keyboard

- Both are supported. Touch mode is a switch in the top strip, shown only on a device that supports touch. Turning it on enlarges controls to at least 44px and shows tiles instead of rows.
- Keyboard: F2 focuses item search, Enter adds the first match, F12 pays. In payment, digits, `.`, Backspace, Enter, F12 and Escape work without touching the screen.
- Barcode: at a retail point, Enter on a search of 8 digits or more reads it as a barcode, which is how a USB scanner types. A known code adds that exact colour and size without the dialog. An unknown code, or one with no stock left, is explained under the search as a field error (announced as an alert); the next scan or the next keystroke clears it. Either way the search clears and keeps focus, ready for the next scan.
- Scan errors are not flags: an ADS error flag never closes by itself, so on a narrow screen a few missed scans would stack over Pay and Complete sale.
- The keypad keeps 1-2-3 left to right in RTL, like a physical keypad.
- After removing a line, focus returns to search in keyboard mode and nowhere in touch mode, so the on-screen keyboard does not open.

## Decisions

- Restaurant prices are before VAT; VAT 14% is added and shown as its own line. Retail prices include VAT, as shelf prices do; the bill shows "VAT 14% included" with the amount inside the total.
- Each line can have its own discount, percent or amount, through Edit item. It works at every point, beside the order discount, and the line shows it under its name.
- Colour and size are chosen in the item options dialog, not on the tile, so the tile stays one tap for the common case and the grid stays short.
- Selling more than is in stock is not allowed.
- Full screen is a toggle in the top strip: press to fill the screen, press again to return. It hides the app shell, not the browser chrome.
- Dine in requires a table before payment.
- Partial payments split the bill across methods. The order discount locks after the first payment, and Back to order is disabled once a payment is taken.
- Resuming a held order holds the current one if it has items.
- A dine-in point opens on its tables; a takeaway or delivery point opens on the menu. After Hold, Cancel order or New order, the cashier returns to that same start.
- A table with an open or held order opens that order instead of starting a new one. A free table starts a dine-in order, or seats the current dine-in order that has items but no table yet.
- A reserved table opens its booking: name, time, guests, phone and note. Guests arrived seats them and ends the booking, with the booking's name and guest count on the order. If the cashier leaves that order without an item, the order is not kept and the booking goes back on its table. Seat other guests seats walk-ins and keeps the booking. Cancel reservation asks once, without a reason (reasons are kept for orders, for cash control), and frees the table.
- New reservation sits on the tables screen. Its dialog asks for the table (only tables with no order and no booking, on any floor), time, guests and name, with phone and note optional. Tapping a free table still starts an order at once, so the most common action keeps one tap. A table holds one booking for the day. Enter saves in keyboard mode. After saving, the tables screen shows the booking's floor with the table focused.
- A held order keeps its table, so the table stays occupied.
- An order the cashier leaves without adding an item is not kept.
- A cancelled order stays in the orders list with the Cancelled status, the cashier's name, the time and the reason, as in Odoo and Square. This keeps cancellations visible for cash control. It frees its table.
- The table field in the order panel only offers tables without another order.
- Move to another table sits under the table field once a seated order has items. It opens the tables screen in a move mode (the pattern of Odoo's Transfer): a note names the order and its table, the order's own table reads "This order" and occupied tables are disabled, and a reserved table asks first. Choosing a free table moves the order, shows "Order #n moved from A3 to A5" and returns to the order. Cancel move or Escape returns without a change. Changing the table field of a seated order moves it too, with the same message.
- Digits are Latin (0-9) in both languages, as the rest of the app (see Digits in `DESIGN.md`). Order numbers, amounts, quantities, times and table codes (A3) read the same on the screen, the keypad, the receipt and the table.
- A discount amount is written with its minus by `Intl`, which keeps the sign next to the digits in Arabic (−130.00 EGP, not 130.00− EGP).
- Returns are for retail points only and always start from the original order; there is no return without it.
- The cashier picks lines and quantities. A line can be returned up to what was bought minus what was already returned, so one order can have several returns.
- Returns are accepted for 14 days after payment (`POS_RETURN_DAYS`). This window is a placeholder that needs product confirmation.
- The refund of a line is its share of what was paid, after line and order discounts. It goes back the way the order was paid: card and e-wallet first, then cash from the drawer, which lowers the point's cash balance. Store credit is not offered yet.
- Returned items go back to stock unless marked "Damaged, do not restock".
- The reason is required, as for cancelling an order: Wrong size, Defective, Customer changed their mind or Other (with a note).
- An exchange is one transaction: the returned lines and the new items sit in the same order, and only the difference is paid or refunded.
- A return is its own record in Orders with a negative total, the cashier and the time. The original order keeps its Paid status and adds Partly returned or Returned. No manager approval is asked in this slice.

## Prototype controls

Under Point of Sale: Device has a touch screen, Touch mode, Offline, Card is declined, and on a retail point Scan a product (one known barcode after another), Scan an unknown code and Scan a receipt (opens, in turn, the paid orders that can still be returned, from the Orders section). The panel starts hidden behind its pill so screens and screenshots are not covered.

## UX and CX laws applied

- Fitts's law: Pay is the largest target and sits under the total; touch targets are at least 44px.
- Hick's law: one category at a time, and payment asks one question at a time (method, amount, take).
- Jakob's law: the layout follows common POS products, so cashiers meet a familiar pattern.
- Recognition over recall: options, notes and quantity are visible on every line; quick amounts remove typing.
- Visibility of system status: connection, waiting-to-sync count, remaining amount and change are always visible.
- Error prevention: Pay is disabled for an empty order, the table is required for dine in, cancelling an order or returning items needs a reason, a move only offers free tables, sizes or products with no stock cannot be chosen, and a return cannot exceed what is left to return.
- Peak-end rule: a sale ends on a clear done screen with change and one large New order.

## Known limits

- Data is sample data in memory; nothing is saved, printed or synced.
- Stock lives in memory and goes down when an order is paid. A held order does not reserve its items.
- The kitchen has no explicit send step and does not report ready status back to the order screen. Returns at restaurant points, store credit, returns without a receipt and manager approval are not modelled.
- Retail categories other than All and Favorite have no icons.
- The floor plan is hand-placed sample data on an 8-column grid. Editing the layout and joining or merging tables are not modelled.
- One booking per table for the day: no timeline, no overlap check against the booking time, and no reminder when it comes. A booking on a table seated with other guests does not show on the tables screen until the table is free. A reservation can be made from the tables screen only, not changed after it is saved.
- Cashier and customer names are sample names and are not translated; the UI copy and menu are.
