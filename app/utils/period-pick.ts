// S-02 period picking on the calendar (D-58; #281). One click picks a
// one-day RentalPeriod at once; a click on a later day stretches it to that
// day; a click on an earlier day, or any click once a longer period is
// picked, starts again from that day. No date arithmetic: ISO days compare
// as strings, as AvailabilityCalendar already does to paint the range.
export interface PickedPeriod {
  startDay: string | null
  endDay: string | null
}

export function nextPickedPeriod(current: PickedPeriod, day: string): PickedPeriod {
  const { startDay, endDay } = current
  const oneDayPicked = startDay !== null && endDay === startDay
  if (oneDayPicked && day > startDay) return { startDay, endDay: day }
  return { startDay: day, endDay: day }
}
