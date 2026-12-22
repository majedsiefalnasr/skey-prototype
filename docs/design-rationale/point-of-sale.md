# Point of Sale prototype

Status: eighth slice (cash in and out, a new customer from the order, refund choices with credit receipts, and Cash payment for returns) built, not yet reviewed. The seventh slice (Input mode, POS settings, screen lock and the new point of sale header) is not yet reviewed either, nor is the sixth (opening and closing a shift, sales clearance and point readiness). The fifth slice (the Kitchen Display, now the Chef display, and a Reservations screen) is in progress. The fourth slice (returns and exchanges at the clothing store) is the last one written up for design review. Each point has a business type: restaurant or retail.
The ninth slice has started with Send to kitchen (a step of its own, locked sent items, cancelling one with a reason, and a kitchen that shows only what was sent), the Chef display (cancelled-order notices and a station filter), the Restaurant operations group in the sidebar, and clearance by payment method. It is built and not yet reviewed.
Reached from the sidebar leaves under POS System Management: Point of Sale (`/pos-system-management/point-of-sale`), POS Sales Clearance (`/pos-system-management/sales-clearance`), Cash Receipt Pos (`/pos-system-management/cash-receipts`), Cash Payment Pos (`/pos-system-management/cash-payments`), Cash payment for returns (`/pos-system-management/return-payments`), POS Settings (`/pos-system-management/settings`), and, inside the Restaurant operations group, Chef display (`/pos-system-management/kitchen`) and Reservations (`/pos-system-management/reservations`).
Terms (Branch, Point of sale, Business type, Readiness, Shift, Cash count, Clearance, Deferred refund, Cash in / out, Credit receipt, Sent item, POS role, Order, Order type, Order status, Held order, Order transfer, Floor, Table, Variant, Barcode, Stock, Line discount, Return, Exchange, Return reason, Restock, Input mode, Lock, Unlock PIN) are defined in `GLOSSARY.md`.

## References

- Square Point of Sale, Shopify POS and Odoo POS: the point is chosen before selling, the menu sits on the start side and the order on the end side, and Pay is the largest action.
- The restaurant reference screens shared for these slices (Select POS, Menu, Payment, Tables, Orders): a "Where are you selling from?" screen with branch tabs and a continue card, a category column beside the item grid, an order panel with customer, table and guests, a payment screen with the bill beside a keypad and quick amounts, tables as a floor plan or a grid with floor tabs and a free, occupied and reserved legend, and orders as cards filtered by status.
- Retail: Shopify POS and Square for Retail add a scanned item at once and ask for size and colour only when the product is tapped; Odoo shows stock per variant and blocks what is out of stock. The clothing slice follows them.
- Returns: Shopify POS, Square and Odoo start a return from the original order (found by number or by scanning the receipt), let the cashier pick items and quantities, ask for a reason, refund to the original payment method and restock by default. Shopify and Odoo let new items join the same transaction as an exchange.
- The references set layout and flow only. Look and tokens follow `DESIGN.md` and ADS (ADR 0001): shared `lbtn`, `ibtn` and `badge` atoms, the data-list component, the shared field helpers (`segmented`, `searchBox`, `switchInput`, `field`, `selectInput`, `emptyState`) and the shell dialog structure. No new component was added.

## Screens

1. **POS points.** Breadcrumb and title, a "Continue at" card for the cashier's own open shift (Continue selling and Close shift; on a phone the buttons sit under the text), then the points in the shared data-list (cards by default, list view available). Branch is a filter, not tabs: it sits in the list's own Filter menu beside the status filter, as a select with the three branches, and shows as a removable chip while it is on. Each card is laid out like the Customers card: name, branch and status, then a shift summary beside the last closing date (your shift and since when, the cashier selling there and since when, closed by a manager, or no open shift with why: ready to start, setup needed, or how long a shift has waited for clearance), then the allowed order types, and a full-width Start selling or Continue selling at the bottom. Cards in a row keep their actions on one line. It never shows what the drawer holds. A missing setup is written on the card with who fixes it. A point in another cashier's shift, closed or not ready says why it cannot be opened. A cashier holds one open shift: Start selling at a second point asks, in the shell confirm dialog, to close the open one (or to finish closing it) first, and opens its closing dialog.
2. **Order.** A header laid out like a record, with no card: back to points, the point as the title with its connection beside it and the cashier and shift under it, then held orders, Lock, Full screen, and a More menu with Close shift and Settings at the end; the Tables, Menu and Orders tabs sit on their own full-width line under it. Then the menu (search, one category strip, items as tiles in Touch or dense rows with mouse and keyboard) and the order panel (number, time, order type, customer, table and guests for dine in, lines, totals, Pay, Hold, Cancel order). On a phone the first line is back, the point with the connection under it, held orders, Lock and More (which then also holds Full screen and names the cashier and the shift), with the tabs on the line under it. On the POS points screen the header is only the cashier and shift line with the connection, and the actions, above a divider.
   In a window at least 1024px wide and 600px tall the screen fits it: the categories, the items and the order (details and lines) each scroll on their own, while search, totals, Pay, Hold and Cancel order stay in place. An order opens at its latest lines and an added line comes into view. A redraw keeps each part where it was; a new search or category starts the items at the top. A narrower or shorter window scrolls the page.
   Inside a point, underline tabs under the header move between Tables (dine-in points only), Menu and Orders.
   Where the screen fits the window, once the order's details scroll out of view a one-line summary stays at the top of the order pane: number (or the return's title), order type, table and guests for dine in, and customer. Its Edit button scrolls back to the details. It is hidden when the details are in view and where the page scrolls, so nothing repeats.
   - **Cash in / out.** In the More menu, with an open shift only. One dialog for Cash in or Cash out with an amount (the money keypad in Touch), a reason (Change added to the drawer, Expense, Moved to the safe or Other, which needs a note) and Confirm. It is disabled, with the reason, when the cashier has no permission, when no shift is open or while the shift is closing. It works offline and marks the shift Provisional. The cashier is never shown what the drawer should hold, so the amount is not checked against it.
   - **New customer.** A button beside the customer select opens a dialog with a name and a mobile number, both required. A name or number already on file shows the matching customer first and asks to use it or to add anyway. It works offline. The new customer is chosen on the order when the dialog closes.
   - **Send to kitchen.** At a restaurant point a button above the totals sends the items the kitchen does not have yet. It says how many (Send to kitchen · 3) and, once everything is sent, reads All sent to the kitchen and is disabled. A dine-in order needs its table first. Each sent line shows Sent, Preparing or Ready, and how many units are not sent yet when more were added. Pay sends what is left, so nothing is paid for and never cooked. A sent line cannot be edited: it is cancelled and the new one added.
   - **Cancel a sent item.** Removing a sent line, or lowering it below what was sent, opens a dialog with the reasons used to cancel an order (Other needs a note). Units not yet sent are removed at once, with Undo as before. The kitchen card lists what was cancelled, how many and why.
   - **Tables.** No heading (the Tables tab names the screen). The floor plan sits in a framed, dotted canvas that pans by drag, zooms with the wheel or the buttons, and has Fit, Center and Full screen like the hierarchy flow in Geography; it opens at full size on every screen and is panned when it does not fit, and Fit shows the whole floor. The floor is a dropdown in one row with the order and reservation actions and the view switch. The status counts and the info button that opens Colours and symbols share the floating bar of the plan with the zoom and view tools, which show their names where there is room. The grid view is a choice beside it, with the counts above the cards. Each table is drawn with its chairs, tinted in its status colour with its name on a chip, and says its status in text as well as colour: Free (with its seats), Occupied (with guests against seats, its order number and total, and the minutes since it opened, marked from 30 and 60 minutes) Reserved (a booking within 45 minutes: its time and name, and Late N min once it has passed), or Needs cleaning (after payment, until it is marked clean). A table whose booking is later stays Free and shows the booking as a note. An occupied table shows Bill printed once the bill was printed for the current total (the order panel has a Print bill button) and the waiter's initials. Seated guests fill the chairs; a booking outlines them. Items not yet sent to the kitchen show as a count on the chip. A point that also takes away or delivers shows that order type as a button, for an order without a table. Pressing an occupied table shows its details first (items, totals, time open, waiter) with Open order, Print bill and Move, so a look at a table changes nothing; a table waiting to be cleaned offers Mark as clean, a booked one shows its booking and a free one opens the menu.
   - **Orders.** The point's orders in the shared data-list (cards by default; list and Kanban views available, the Kanban being the Invoices one with a column per status; dragging an order runs the corresponding action, with the same confirmation and restrictions), with statistics cards above like Invoices. The status filter (All orders, In progress, Held, Paid, Returns, Cancelled) is the list's own quick-filter menu, not a row of chips. The title is gone and New order sits at the end of the list toolbar, beside search and the view menu. Each card is laid out like the Invoices card: the number, order type and time with the status; a grey snapshot with the table (and guests) or the customer and the item count beside the total; the cashier and, for an order in progress or held, how long it has been open; and the action at the bottom, lined up across a row. An order in progress or held opens on the menu; a paid order opens its bill; a cancelled order opens a read-only bill with who cancelled it and when. A paid order with returns also shows Partly returned or Returned. Enter on an order number in the search (what a scanner types from a receipt) opens that order. New order starts where a new order starts at this point.
3. **Item options.** A dialog for items with sizes or add-ons: size, add-ons, a note for the kitchen, quantity, an item discount and a live item total. At a retail point it shows colour (with a swatch) and size, each size with what is left, instead of add-ons and the kitchen note.
4. **Payment.** The bill (lines, order discount, totals, payments taken) beside the payment area (Cash, Card, E-wallet, at a retail point Credit receipt, amount, quick amounts, change). The amount starts at all that is still due, for every method and again after a part payment: the first digit replaces it and Backspace clears it. In Touch the amount is typed on a keypad. With mouse and keyboard it is a focused field with the amount selected, and the bill adds unit price and VAT per line, the customer's mobile number and, for a delivery, the address.
   - **Credit receipt.** The cashier types or scans the 12-digit code (a keypad in Touch) and checks it first: an unknown code, or a receipt with nothing left, is explained under the field. A found receipt shows its balance, and the amount taken is the smaller of the balance and what is still due; the rest stays on the receipt for later. Another receipt can be used for the remainder, or another method.
5. **Done.** Paid total and change, an offline note when needed, Print receipt and a large New order. The screen itself says the payment completed, so no success flag follows a sale; screen readers hear it.
6. **Return items.** On the bill of a paid retail order, Return items opens a dialog: each line that still has units to return, with a stepper up to that count and its refund, a "Damaged, do not restock" box per chosen line, a required reason and a note. Continue creates the return as its own order ("Return #n for order #m") with the chosen lines as negative, read-only lines, and opens it on Products so new items can be added for an exchange.
7. **Refund.** When the return or exchange owes the customer money, Pay becomes Refund and opens the bill beside the refund choices. The cashier first chooses how to give it: Original payment (one row per method with its amount, no keypad) or Credit receipt (one new receipt for the whole refund, with a barcode the customer can spend in parts, here or online). For the cash part of an original-payment refund the cashier chooses Give now or Pay later. Pay later needs a reason (Not enough cash in the drawer, Customer collects it later or Other with a note) and lists the refund on Cash payment for returns. When the new items cost more, Pay takes the difference on the usual payment screen; when they cost the same, Complete exchange. The done screen shows what was refunded or paid, who did it and when, the reason, and, for a credit receipt, its code and amount.
8. **Cash payment for returns.** A screen under POS System Management for the cashier's deferred refunds, in the shared data-list (cards by default, list view available). The statistics cards say how many are still to pay and their total; with an open shift, the heading says that the cash leaves that drawer. Each refund shows its return, original order, customer, amount, reason, point, when and by whom it was returned, and its status: To pay first, then Paid with the time and cashier. Pay opens the shell confirm dialog, which names the amount, the customer and the drawer, and pays in cash once. Without an open shift the list is read only, with a note that says to start one and a button to the points. Offline, Pay is disabled with the reason, so a refund is never paid twice from two devices.
9. **Cash Receipt Pos and Cash Payment Pos.** Two read-only lists of the cash in and out of every shift outside a sale: receipts are the cash put into a drawer, payments the cash taken out. Statistics cards show the movement count, average amount and total added or taken out. The shared data-list shows the amount, reason, point, cashier, time and note, newest first, with Details available from each card and the row and right-click menus. Sales and refunds are not listed, and the screens show no drawer total, so the count stays blind. Cash in / out is still recorded on the point of sale.

A retail point uses the same order screen. It has no tables and no dine in, opens on Products, and its order types are In store and Delivery. Product tiles show their colours as dots and a stock badge when few are left.

### Opening and closing a shift

Both use the shell dialog. In Touch the count is typed on the money keypad. With mouse and keyboard it is a focused field in a smaller dialog. Enter confirms in both.

- **Open.** The cashier counts the drawer before selling. A count equal to the last closing count starts the shift at once. A different one shows both amounts and the difference, locks the count and asks for a reason before Start shift. Closing the dialog there keeps the count: the card reads Finish opening.
- **Close**, from the top strip or the continue card:
  1. Held orders and orders in progress with items are listed. Open one to pay or cancel it, or transfer them all to the next shift at the same point.
  2. Blind count: the expected amount is not shown anywhere.
  3. Review: only what was counted. Focus is on Count again, so a second Enter never locks a count.
  4. Confirm count locks it, records the transfer and stops selling at the point.
  5. The result shows counted, expected and the difference. A difference needs a reason. Close shift ends it; leaving here keeps the step, and the card reads Finish closing.
- After closing, the points screen confirms it with the counted amount and the number of transferred orders. The next cashier at that point sees those orders on opening, with who transferred them and when.
- While a shift is open, the Continue card names the point and says it must be closed before another point is started. Starting at another point still asks to close it first.

### POS Sales Clearance

The accountant's screen. The statistics cards count the shifts waiting and cleared. Below them is the shared list (Cards by default, or a List), with search and a quick-filter menu: All shifts (the default), **Waiting** and **Cleared**. Waiting shifts come first, the oldest first with their age; cleared ones follow, the newest first. Each card shows the opening count, cash received and refunded, expected, counted, difference, notes, transferred orders and corrections.

- **Correct a count** changes the opening or closing count, with a required reason. The cashier's own figure stays visible beside it. A corrected opening count moves the expected amount, and a corrected closing count is what the next opening is compared with.
- **Approve clearance** confirms the amounts in the shell dialog. If the shift took anything by card, e-wallet or credit receipt, the dialog asks what was received for each method instead, starting from the expected amount, and shows any difference as it is typed. A difference needs a note. Cash is still checked by the count, shown at the top of the dialog, and the cashier never sees the expected cash. A cleared shift is read-only, and shows for each method what was expected, what was received, the difference and its note.
- A shift closed offline is marked Provisional: both actions are disabled, with the reason, until it syncs.

### Chef display

One card per order of a restaurant point that has items sent to the kitchen, with table and guests (or its order type for takeaway and delivery), time, point, and each sent line with its options and kitchen note. Items not sent are not shown, and neither are prices. Items cancelled after sending are listed on the card in red, with how many and why. A line goes Pending, Preparing, Ready, one step at a time, or the whole order is marked ready or reset. Under the heading, underline tabs (All stations and each station) show how many orders each has and narrow the screen to one. Below them is the shared list: the status (All orders, Pending, Preparing, Ready, Cancelled) is its quick-filter menu, and the view menu shows the orders as Cards (the default), a List, or a Kanban with a column per status and a button on each card. The List and the Kanban name what the Cards show: each item's options and kitchen note, the items cancelled after sending with their reason, and who cancelled a whole order and why. A sound switch and a Full screen button sit at the end of the heading. Full screen fills the display as on the order screen and is remembered on this device. A card that is not ready shows how long it has waited since it was sent, refreshed every 30 seconds. A paid dine-in order leaves the screen, whether or not its lines are ready, because dine in is paid after the meal. Takeaway and delivery are paid before cooking, so a paid one stays until every sent line is ready. A cancelled order does not leave quietly: it shows a Cancelled card first on the screen, with who cancelled it, when and why, its items struck through and no buttons to advance them, and a Got it button. It stays until someone presses Got it, and it is not counted in the strip. An order whose sent items were all cancelled one by one becomes cancelled when the cashier leaves it, so the kitchen gets the same notice. A second row under the strip narrows the screen to one preparation station (Grill, Hot kitchen, Cold and desserts, Drinks), which shows only its own lines and cancelled items, hides orders with none, counts and marks ready by the lines it shows. The station comes from the item's menu category. The screen is called Chef display, in the sidebar and as its title.

The Point of Sale and the Chef display read the same in-memory orders (`concepts/app/pages/pos/orders-store.js`).

Keyboard focus stays on the pressed button. If the button goes away (a ready line, Mark ready, Reset), focus moves to its order card, so a second Enter never triggers another action. If the card leaves the chosen status, focus moves to the chosen station. A mouse or touch press does not scroll the screen after the card.

### Reservations

One card per table booking, in time order, with table, time, guests, floor, seats, name, phone and note. Statistics cards show the bookings and guests in the current view, and how many of those bookings have their table occupied. The shared list (Cards by default, or a List), with search and a quick-filter menu by floor (All floors, then each floor). A booking has no status of its own: it ends when its guests arrive or it is cancelled, as in `GLOSSARY.md`.

- **Guests arrived** opens the Point of Sale and does what the same button does on a reserved table: a new order for that table with the booking's name and guest count, and the booking ends. The order opens at the dine-in point the cashier is selling at, else at their own. An order they had open without a table stays in Orders and is not given to the arriving guests. If a payment was already taken on the order being paid, the cashier stays on it and the booking is kept.
- A booked table with an open order reads Occupied, and Guests arrived is disabled until the table is free.
- **Cancel** asks in the shell confirm dialog.
- With no open shift at a dine-in point, the cashier lands on the points screen with a message that says to start one.
- **Reserve table**, at the end of the list's toolbar, opens the tables screen of the Point of Sale with New reservation focused. Bookings are made there only, so there is one booking form.

The Point of Sale and the Reservations screen share one in-memory table plan (`getTablePlan()` in `orders-store.js`), so a booking made or cancelled in one shows in the other.

## Placement of primary actions

- Pay sits at the bottom of the order panel, under the total, full width and taller than every other button. The eye reads the total, then lands on Pay. It stays in place while the order grows (sticky footer), so the hand learns one position.
- Hold and Cancel order sit under Pay, smaller and split in two. Cancel order uses the danger style and opens a danger dialog that asks for a reason (a short list, as Square does). "Other" requires a note, and the dialog's Cancel order stays disabled until the reason is complete. Keep order is the safe way out.
- Removing one line is not confirmed. It shows a toast with Undo instead, which is faster for a frequent, recoverable action.
- In payment, the take or complete action sits under the keypad or the amount field, on the same side as the hand that types; Back to order is beside it and secondary.
- A held Enter or F12 acts once, so it never runs on from the order into a completed sale. The second tap of a double tap (the same place within 400ms) never takes money, refunds or starts a new order.
- Quick amounts (Full, 50, 100, 200, 500) sit in a column beside the keypad in Touch and in a row under the amount field otherwise, so the common cash case is one press.
- On narrow screens (below 1024px) the order panel moves below the menu, and a sticky bar keeps the item count, total and Pay on screen. It is the only sticky bar there and holds the only Pay: the order panel's totals, Hold and Cancel order sit at the end of the order, so they never cover a focused control (#96).

## States

- **Default:** empty order shows an empty state with the next step (tap an item, or F2 then Enter). Pay, Hold and Cancel order are disabled.
- **Active:** a selected category, order type and payment method use the accent-soft pressed style. An item already in the order shows its count on the tile.
- **Error:** Pay on a dine-in order without a table marks the table field with a field error. A declined card shows an error and keeps the order open. An amount larger than the remainder for card or e-wallet is refused with a reason.
- **Stock:** a tile with 3 or fewer left says "Low stock: n"; a product with none left says "Out of stock" and cannot be tapped. In the dialog a size with none left is disabled, and + stops at what is left. A scanned barcode for a variant with none left adds nothing and says so under the search.
- **Offline:** the connection badge turns to Offline with the number of orders waiting to sync. Card and E-wallet are disabled with the reason; cash still works. The done screen says the order is saved on this device. Going back online sends the waiting orders and confirms with one toast that counts what was sent.
- **Returns:** Continue stays disabled until at least one unit and a reason are chosen ("Other" also needs a note). An order paid more than 14 days ago keeps Return items, disabled, with the reason beside it. Offline, a refund that goes back to a card or e-wallet is disabled with the reason; a cash-only refund still works.
- **Not ready:** a point with no cash box in EGP or no items cannot start a shift. A payment method with no account is disabled on the payment screen, with the setup that is missing; the other methods still work.
- **Shift offline:** opening and closing work offline. The difference reads Provisional until the connection is back, and going online confirms the sync in the same single toast.
- **Blocked actions:** a refusal is an error flag, which stays until dismissed, or a message beside the control, and says what to do next.

## POS Settings

- **Menu item images:** photo on top of the tile on touch (the tap target is large, so the picture helps recognition), a small photo before the name in mouse and keyboard rows (the row keeps its height, so scanning stays fast), hover zoom with a mouse like the customers' photos. Items without a photo show initials. In the Menu section two pictured choices, With photos and Names only, show what each looks like before it is picked; a switch below turns the photo in the item dialog off.
- Four sections beside the Profile and Organization section list: This device (input mode with a link to Appearance, screen lock, keyboard shortcuts F2, F12 and Enter, left out on a phone, which has no keyboard), Menu (item images), Chef display (sound alerts, open in full screen) and Set by the administrator (VAT rate, order types; read only, with who to ask said once). The Chef display reads the same two preferences, so changing them there or here is the same setting. Each change saves at once.

## Input mode

- One setting for the whole app, Automatic, Touch, or Mouse and keyboard, in Profile, Appearance, beside Density, kept per device. The Point of Sale header More menu has the same three choices under Input mode (a radio group, last in the menu), so a cashier can change it without leaving the order. On a phone only Touch can be chosen, and the menu says so. POS Settings shows the current value with a link to change it.
- Automatic follows the primary pointer and does not switch on each touch or mouse move, so targets do not move under the hand. A phone is always Touch; any other device can override.
- Touch wins over Compact density: controls are at least 44px, and Compact only tightens spacing. Mouse and keyboard uses normal sizes even on a touch screen.
- It replaces the app's separate coarse-pointer rules, so every size follows the same setting (`core/input-mode.js`, the `touch:` variant).

| Part | Touch | Mouse and keyboard |
| --- | --- | --- |
| Items | Tiles | Rows |
| Payment entry | Keypad | Focused amount field |
| Bill during payment | Lines and totals | Adds unit price and VAT per line, and the customer's contact details |
| Cash count | Keypad | Input field in a smaller dialog |
| Unlock PIN on the lock screen and when setting it | PIN boxes with a keypad | PIN boxes |
| Shortcut hints | Hidden | Shown |

- Keyboard: F2 focuses item search, Enter adds the first match, F12 pays. The keys are shown inside their controls, not in a row of hints: F2 at the end of the search field, an Enter chip beside it once the field has text, and F12 on Pay. Touch shows none of them. The search field and Pay carry `aria-keyshortcuts`. In payment, digits, `.`, Backspace, Enter, F12 and Escape work without touching the screen.
- Barcode: at a retail point, a fast keyboard-wedge burst or Enter on a search of 8 or more characters reads it as a barcode. A known code adds that exact colour and size without the dialog. An unknown code, or one with no stock left, is explained under the search as a field error (announced as an alert); the next scan or the next keystroke clears it. Either way the search clears and keeps focus, ready for the next scan. On the payment or refund screen a product scan leaves the amount and sale untouched and shows a clear message; a known credit receipt barcode keeps its existing receipt-check behaviour.
- Scan errors are not flags: an ADS error flag never closes by itself, so on a narrow screen a few missed scans would stack over Pay and Complete sale.
- The keypad keeps 1-2-3 left to right in RTL, like a physical keypad.
- After removing a line, focus returns to search with mouse and keyboard and nowhere in Touch, so the on-screen keyboard does not open.

## Lock

- Covers the whole app and hides its data, keeping the order and payments. It starts from the point of sale header or the account menu on any screen. A reload stays locked.
- It is laid out like sign in: the same background, centred card, logo and language menu, then the user's name, the PIN boxes, Unlock, "Don’t remember your PIN? Sign in again" and Sign in as another user.
- Every PIN field (sign in, lock screen, setting a PIN, Profile) is the shared `components/pin-input`: six boxes over one password field, dots instead of digits, left to right in both languages. Arabic-Indic digits become Latin. The fifth and sixth boxes are dashed while empty, because a PIN may stop at four.
- The sixth digit unlocks or signs in without a button; a shorter PIN uses the button or Enter. A wrong PIN clears the field. When setting a PIN, the sixth digit moves to the confirmation, and a mismatch shows as soon as the confirmation is as long as the first PIN. Errors sit under the boxes.
- It starts by itself on the Point of Sale, Reservations, Sales Clearance, POS Invoice, POS Return, Cash Receipt Pos, Cash Payment Pos, Cash payment for returns and POS Settings screens after 5 idle minutes (1 to 15 in POS Settings, never off), with a 30 second warning. Other screens lock while the cashier has an open shift. The Chef, Waiter, Customer and Follow delivery displays are exempt.
- The Unlock PIN is 4 to 6 digits everywhere, including sign in, one per user on this device. It is offered at a shift opening or the first lock, and Not now goes on without one. An automatic lock without a PIN goes to sign in and comes back to the same screen; offline it shows the locked screen instead.
- Five attempts, with the remaining count shown from the third. After them, or on Sign in again, the user signs in again, the old PIN is cancelled, the same user sets a new one and returns to the same screen, order and shift. With no PIN or no attempts left, the boxes, keypad and Unlock are hidden and Sign in again is the main action. Offline, the app stays locked with a message and deletes nothing.
- Sign in as another user leaves the shift and the unfinished order with their owner.

## Decisions

Approved by the product owner on 2026-12-01 for the eighth slice: the credit receipt, deferred refund, cash in and out and new customer rules below, the sample data, and the renamed "Returned on" column.

- Restaurant prices are before VAT; VAT 14% is added and shown as its own line. Retail prices include VAT, as shelf prices do; the bill shows "VAT 14% included" with the amount inside the total.
- Each line can have its own discount, percent or amount, through Edit item. It works at every point, beside the order discount, and the line shows it under its name.
- Colour and size are chosen in the item options dialog, not on the tile, so the tile stays one tap for the common case and the grid stays short.
- Selling more than is in stock is not allowed.
- Full screen is a toggle in the top strip (a More menu item on a phone): press to fill the screen, press again to return. It hides the app shell, not the browser chrome.
- Dine in requires a table before payment.
- Sending to the kitchen is a step of its own, so the kitchen starts on what the cashier chooses and a change of mind costs nothing before it. Only new items go; a ready line that gains units is cooked again, and one being prepared keeps its status. A sent item is locked, and cancelling it needs a reason, because the kitchen may already be cooking it.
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
- The refund of a line is its share of what was paid, after line and order discounts. By default it goes back the way the order was paid: card and e-wallet first, then cash from the drawer, which lowers what the drawer should hold at closing. A purchase paid with a credit receipt goes back onto that receipt first. The cashier can choose a new credit receipt for the whole refund instead.
- A refund is paid at once by default. The cash part can be deferred with a reason, and then it is paid from Cash payment for returns, once, by a cashier with an open shift; it leaves that drawer and lowers what it should hold at closing. Any listed deferred refund can be paid from the cashier's own shift, not only by the one who took the return.
- A credit receipt is a store-credit slip given instead of a refund, with its own 12-digit code and a barcode for scanning. It is spent in parts until nothing is left. It is not the settlement of a credit sale (a sale paid later). It never expires in this slice, and it is spent at a retail point's payment only; spending it online is the product's job and is not modelled.
- A new credit receipt can be issued offline. Money cannot go back to a card, e-wallet or an earlier receipt while offline, and a deferred refund cannot be paid offline.
- Cash in and out need an amount, a reason and permission. The permission is a prototype toggle until roles exist.
- A new customer needs a name and a mobile number, works offline and warns about duplicates; the order keeps the customer by id, so two customers with the same name stay apart.
- Returned items go back to stock unless marked "Damaged, do not restock".
- The reason is required, as for cancelling an order: Wrong size, Defective, Customer changed their mind or Other (with a note).
- An exchange is one transaction: the returned lines and the new items sit in the same order, and only the difference is paid or refunded.
- A return is its own record in Orders with a negative total, the cashier and the time. The original order keeps its Paid status and adds Partly returned or Returned. No manager approval is asked in this slice.
- Closing is blind and separate from clearance (`docs/adr/0002-blind-close-separate-from-clearance.md`). A new shift can open while earlier ones wait.
- A shift cannot close over unpaid orders: each is paid, cancelled or transferred. A return in progress is finished or cancelled first, because it belongs to the cashier who took the items back.
- A cashier has one open shift at a time, and a shift whose count is confirmed counts until it is closed. Starting at a second point offers to close the first.
- A taken payment can be removed before the sale completes. Cash is removed in one press with Undo. A card or e-wallet payment is removed only after the cashier confirms the machine cancelled it, and the order keeps the amount, name and time under Removed payments.
- While payments are taken, the cashier cannot leave the payment for the points, held orders or closing the shift.

## Prototype controls

Under Point of Sale: Offline (also shown on Cash payment for returns), Card is declined, Show auto-lock warning, Cash in and out not allowed (the cashier's permission, a toggle until roles exist), End my shift without a count (a way to test the no-shift states), and on a retail point Scan a product (one known barcode after another), Scan an unknown code, Scan a receipt (opens, in turn, the paid orders that can still be returned, from the Orders section) and Scan a credit receipt (fills in the next sample receipt code at payment). Under Appearance, Simulated device (This device, Mouse or Touch screen) shows either input mode on any machine. The panel starts hidden behind its pill so screens and screenshots are not covered.

## Agreed, not built yet

Decided with the product owner on 2026-12-01. Where these differ from the sections above, the sections above describe the prototype as it is today.

### Order of work

1. Shared elements, Input mode, POS settings and Lock. Built; described above.
2. Selling, payment, return and shift. Built; described above, including deferred refunds, credit receipts, new customers and cash in and out.
3. Kitchen, reservations and clearance. Built: Send to kitchen, the Chef display, Reservations under Restaurant operations and clearance by payment method; described above.
4. Roles and the new screens.

Each batch is shown with before and after screenshots.

### Roles

| Role | Screens and actions |
| --- | --- |
| Cashier | Selling, the invoices and returns of their own point, cash payment for returns, delivery follow-up, customer display |
| Waiter | Tables, orders and reservations without payment, waiter display |
| Chef | Chef display only |
| Delivery coordinator | Delivery follow-up |
| Accountant | Invoices, returns, payment view, clearance, document sync |
| Branch manager | Everything |

A POS role switch in the prototype controls changes the navigation and For You, hides screens the role does not have, and answers a direct link with "outside your role". Only the Branch manager changes the auto-lock minutes.

### Screens and navigation

- POS System Management: For You, Point of Sale, POS Invoice, POS Return, Cash payment for returns, POS Sales Clearance, Document Sync (Issue Documents, Sync Logs), Restaurant operations (Follow delivery orders, Chef display, Waiter display, Customer display) and POS settings.
- Kitchen Display became the Chef display. Reservations, the Chef display, the Waiter display and the Customer display sit under Restaurant operations (built); Follow delivery orders is built too.
- Chef, waiter and customer displays fill the screen and never lock by themselves. The customer display is view only and shows no personal data.
- POS Return is a read-only list of the returns made at the POS points, each with Details and a Print return button. Built with a browser print of a simple receipt; the final receipt design comes later.
- POS Invoice is a read-only list of the paid sales of the POS points, each with Details and a Print invoice button. An invoice that was partly or fully returned says so; returns and exchanges are on POS Return. Printing is the same browser print as POS Return for now. The cashier seeing only their own point's invoices follows the role work, which is not built.
- Cash Receipt Pos, Cash Payment Pos, Cash payment for returns and POS Sales Clearance each have read-only details, opened as on POS Return.
- POS settings follows the Profile settings pattern, holds the Point of Sale settings of this device and stays separate from the administrator's point settings.

### Money and kitchen

- Clearance checks each payment method, with a note for any difference (built). The cash count stays blind.

### For You

Each role gets one primary action and links to what needs attention. There are no figures that lead nowhere. The Chef opens the Chef display directly.

| Role | Primary action | Needs attention |
| --- | --- | --- |
| Cashier | Open shift, or continue selling | Held orders, unpaid deferred refunds, driver collections |
| Waiter | Open tables | Orders ready to serve, today's reservations |
| Delivery coordinator | Follow delivery orders | Orders without a driver, late, not delivered |
| Accountant | POS Sales Clearance | Shifts waiting, with their age, and sync errors |
| Branch manager | Points status | Points not ready, clearances and errors, today's sales |

A cashier never sees the expected amount in the drawer.

### Delivery and driver cash

- Delivery stages are Preparing, Ready, Out for delivery and Delivered, or Not delivered with a reason. The Chef marks the order ready; the Delivery coordinator assigns the driver and follows it.
- A Not delivered order can be sent again, or cancelled by the Cashier.
- The Delivery stage is separate from payment. Drivers have no sign in.
- Cash on delivery stays unpaid under the driver until a Cashier with an open shift receives it into their drawer. Several orders can be received at once. A prepaid order needs no collection.
- At shift close, orders still with drivers move to the next shift. A cash float for drivers is deferred.
- Follow delivery orders is built on the shared list, with the List, Cards and Kanban views, search and filters (driver, payment, late, area), one column per stage. Preparing and Ready come from the Chef display, so the screen has no button for them. A ready order goes out only once a driver is chosen from the list (sample drivers until the settings screen exists). Not delivered asks for a reason, and Send again returns the order to Ready without a driver. An order that has left (Out, Delivered, Not delivered) is gone from the Chef and Customer displays. An order is late once more than 45 full minutes have passed since it was taken (the 46th minute) and it is still Preparing, Ready or Out; a delivered or not delivered order is never late. The Cash to collect card adds up the cash on delivery orders whose cash the cashier has not received yet, whether or not they are delivered, and leaves out the ones that were not delivered. Receiving the cash stays on the cashier's screen, not here.

### Displays

- Waiter display lists ready items grouped by table, with each item's options, its kitchen note, the waiting time and a Served button (built). Each item shows its chosen size and add-ons in the card, the list and the row action, so two sizes of one item do not read the same. Served is a separate flag on the item: the kitchen status stays Ready, so the Chef and Customer displays do not change. Only dine-in orders that are open or on hold appear, because takeaway and delivery are not carried to a table. An item cooked again leaves the list until it is ready.
- Customer display shows only the order numbers that are Preparing and Ready (built).
- Preparation stations are a filter inside the Chef display (built).

### Document sync

- Issue Documents lists pending and failed documents, each with a plain reason, a link to the missing setup or account mapping, and Retry.
- Sync Logs are read only.
- Sync screens never change the items, amounts or payments of a sale. A wrong sale is corrected by a return or an exchange.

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
- The Unlock PIN is kept on the device as a digest and the lock runs in the browser. It shows the flow and is not security. There is no role check yet, so anyone can change the auto-lock minutes.
- Shifts live in memory. Server failures are not simulated, and there is no permission system: POS Sales Clearance is open to everyone and records the current user as the accountant. Setup problems are sample data.
- Orders are transferred all together. Cash in and out are recorded on the shift and listed on POS Sales Clearance, but are not checked against the drawer, since the cashier never sees its expected amount.
- Stock lives in memory and goes down when an order is paid. A held order does not reserve its items.
- The amounts taken by card, e-wallet and credit receipt are kept per shift, net of refunds, and the clearance dialog starts from the expected amount, so the accountant must change it where the report differs. Nothing compares them with a real machine or provider report, and the seeded shifts carry sample amounts.
- On a short touch screen (1024×768) the order's details and lines share about 250px, so the details scroll out of view above the lines.
- Customer contact details are sample data for three customers.
- The kitchen's status shows on the order screen when it is opened again, not live, since the two screens are never open together. A cancelled item whose station has no other line on the order shows only under All stations, because a station hides orders with none of its lines; the full Cancelled card shows in every station that had a line or a cancelled item. The Chef display plays no sound for a cancelled order. Returns at restaurant points, returns without a receipt and manager approval are not modelled.
- The credit receipt's barcode is stated in text only; none is drawn or printed. Receipts have no expiry and are spent at retail payment only.
- Any cashier can pay any listed deferred refund from their own shift, and the cash in and out permission is a toggle, until roles exist.
- Sample data: two deferred refunds (return 1014 to pay, 1011 paid) and one credit receipt, `290000000001`, with 300 of 500 left.
- Retail categories other than All and Favorite have no icons.
- The floor plan is hand-placed sample data on an 8-column grid. Editing the layout and joining or merging tables are not modelled.
- One booking per table for the day: no timeline, no overlap check against the booking time, and no reminder when it comes. A booking on a table seated with other guests does not show on the tables screen until the table is free. A reservation can be made from the tables screen only, not changed after it is saved.
- Cashier and customer names are sample names and are not translated; the UI copy and menu are.
