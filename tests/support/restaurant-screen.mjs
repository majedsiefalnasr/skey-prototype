// Chef display and Reservations sit in the Restaurant operations group of the
// sidebar, closed until its screen is current or someone opens it.
export async function restaurantScreen(page, name) {
  const screen = page.getByRole('button', {name, exact: true})
  if (!(await screen.isVisible())) await page.getByRole('button', {name: 'Restaurant operations', exact: true}).click()
  await screen.click()
}
