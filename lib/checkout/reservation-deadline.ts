// Reservation deadline of a web order as the buyer reads it, in Argentine time and 24-hour clock («03/12/2026, 14:35 hs»).
// One format for every receipt: the 12-hour «p. m.» ended in a period and printed «p. m..» before the next sentence.
const deadline = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
});

export function formatReservationDeadline(iso: string) {
  return `${deadline.format(new Date(iso))} hs`;
}
