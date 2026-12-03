# 0002. Closing a Shift is blind and separate from its Clearance

In the old system one "POS Sales Clearance" screen both closes a session and clears it, so a failure there leaves the cashier's session open. We split the two: the cashier counts the drawer before the expected amount is shown and closes the Shift, and an accountant approves its Clearance later.

## Considered Options

- One merged close and Clearance step: the cashier cannot finish while accounting is blocked.
- Show the expected amount first: the cashier can copy it, which hides shortages.
- Block the next Shift until Clearance: selling stops while the accountant is away.

## Consequences

- A confirmed Cash count is locked to the cashier. A difference needs a note, and only an accountant can correct the count, with a recorded reason.
- A new Shift can open while earlier ones await Clearance, so each pending Clearance shows its age.
