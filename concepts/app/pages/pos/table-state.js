// How a table's booking relates to the clock. A booking marks its table
// Reserved only from RESERVED_WINDOW_MIN minutes before its time; before that
// the table is Free and shows the booking as a note, so a cashier can seat
// guests who will leave in time. A booking past its time is Late.
export const RESERVED_WINDOW_MIN = 45

// Signed minutes from `now` to a `HH:MM` time, across midnight: 23:50 to 00:20
// is 30, and 00:20 to 23:50 is -30. A booking more than 12 hours away counts
// as the other side of the clock.
export function minutesUntil(time, now = new Date()) {
  const [hours, minutes] = String(time).split(':').map(Number)
  const diff = hours * 60 + minutes - (now.getHours() * 60 + now.getMinutes())
  return ((((diff % 1440) + 1440 + 720) % 1440) - 720)
}

// 'late' (past its time), 'soon' (inside the window, so the table is
// Reserved) or 'later' (the table is still Free).
export function bookingPhase(time, now = new Date()) {
  const away = minutesUntil(time, now)
  return away < 0 ? 'late' : away <= RESERVED_WINDOW_MIN ? 'soon' : 'later'
}
