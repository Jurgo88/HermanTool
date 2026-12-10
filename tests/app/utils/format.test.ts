import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatLateMinutes,
  formatClockTime,
  formatRentalPeriod,
  isIntraDayPeriod,
  formatCount,
  formatPercent,
  formatDay,
  formatDateTime,
  formatDayOfMonth,
  formatDayRange,
  formatMoney,
  formatTime,
  formatMonth,
  formatWeekdayDay,
  todayInBratislava,
  formatOpeningHours,
  formatOpeningHoursInline,
} from '../../../app/utils/format'

// sk-SK's Intl currency format separates the amount and the symbol with
// U+00A0 (no-break space), not a plain space — matters for exact
// equality, invisible in a terminal.
const NBSP = ' '

describe('formatMoney (D-51, D-21)', () => {
  it('formats minor units as Slovak-locale currency', () => {
    expect(formatMoney({ amount: 1250, currency: 'EUR' })).toBe(`12,50${NBSP}€`)
  })

  it('formats a zero amount', () => {
    expect(formatMoney({ amount: 0, currency: 'EUR' })).toBe(`0,00${NBSP}€`)
  })

  it('always carries the currency, never a bare number', () => {
    const result = formatMoney({ amount: 2000, currency: 'EUR' })
    expect(result).toContain('€')
  })
})

describe('formatDay (D-51)', () => {
  it('formats a RentalDay string as a Slovak calendar date', () => {
    expect(formatDay('2026-08-12')).toBe('12. 8. 2026')
  })

  it('renders the same digits regardless of a leading/trailing UTC offset ambiguity', () => {
    // The whole point of parsing as UTC midnight: this must never render
    // as the 11th or the 13th depending on the reader's own clock.
    expect(formatDay('2026-01-01')).toBe('1. 1. 2026')
    expect(formatDay('2026-12-31')).toBe('31. 12. 2026')
  })
})

describe('formatWeekdayDay (S-08, D-51)', () => {
  it('names the weekday in Slovak before the date', () => {
    expect(formatWeekdayDay('2026-10-20')).toBe('utorok 20. 10. 2026')
  })
})

describe('formatDayRange (D-51)', () => {
  it('collapses to "start. – end. month. year." within the same month', () => {
    expect(formatDayRange('2026-08-12', '2026-08-14')).toBe('12. – 14. 8. 2026')
  })

  it('shows two full dates when the range crosses a month', () => {
    expect(formatDayRange('2026-08-30', '2026-09-02')).toBe('30. 8. 2026 – 2. 9. 2026')
  })

  it('shows two full dates when the range crosses a year', () => {
    expect(formatDayRange('2026-12-30', '2027-01-02')).toBe('30. 12. 2026 – 2. 1. 2027')
  })

  it('handles a single-day range', () => {
    expect(formatDayRange('2026-08-12', '2026-08-12')).toBe('12. – 12. 8. 2026')
  })
})

describe('formatDateTime (D-51)', () => {
  it('formats an instant in Europe/Bratislava, never raw ISO', () => {
    const result = formatDateTime('2026-08-12T10:30:00.000Z')
    expect(result).not.toContain('T')
    expect(result).not.toContain('Z')
    expect(result).toBe('12. 8. 2026 12:30') // UTC+2 in August (CEST)
  })

  it('accepts a Date instance directly', () => {
    expect(formatDateTime(new Date('2026-08-12T10:30:00.000Z'))).toBe('12. 8. 2026 12:30')
  })
})

describe('todayInBratislava (D-51, UIF-01)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is already tomorrow in UTC terms, past midnight Bratislava time — the exact UIF-01 bug', () => {
    // 22:30 UTC on the 11th is 00:30 CEST on the 12th. .toISOString()
    // would say "2026-08-11" here; this must say "2026-08-12".
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-11T22:30:00.000Z'))
    expect(todayInBratislava()).toBe('2026-08-12')
  })

  it('matches the UTC day outside the midnight boundary window', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-12T10:00:00.000Z'))
    expect(todayInBratislava()).toBe('2026-08-12')
  })
})

describe('formatMonth / formatDayOfMonth (S-02, D-51)', () => {
  it('names the month in Slovak', () => {
    expect(formatMonth('2026-10')).toBe('október 2026')
  })

  it('gives the day number without leading zero', () => {
    expect(formatDayOfMonth('2026-10-05')).toBe('5')
    expect(formatDayOfMonth('2026-10-31')).toBe('31')
  })
})

describe('formatRentalPeriod (D-67, #288)', () => {
  it('writes an hourly period with its day and times, from minutes or from "HH:MM"', () => {
    expect(
      formatRentalPeriod({
        startDay: '2026-12-14',
        endDay: '2026-12-14',
        startMinute: 540,
        endMinute: 690,
      }),
    ).toBe('14. 12. 2026, 9:00 – 11:30')
    expect(
      formatRentalPeriod({
        startDay: '2026-12-14',
        endDay: '2026-12-14',
        startTime: '09:00',
        endTime: '11:30',
      }),
    ).toBe('14. 12. 2026, 9:00 – 11:30')
  })

  it('writes a day period as the day range', () => {
    expect(formatRentalPeriod({ startDay: '2026-12-14', endDay: '2026-12-16' })).toBe(
      '14. – 16. 12. 2026',
    )
    expect(isIntraDayPeriod({ startDay: '2026-12-14', endDay: '2026-12-16' })).toBe(false)
    expect(
      isIntraDayPeriod({
        startDay: '2026-12-14',
        endDay: '2026-12-14',
        startTime: '09:00',
        endTime: '10:00',
      }),
    ).toBe(true)
  })
})

describe('formatClockTime (D-75)', () => {
  it('drops the leading zero of the hour, as Slovak writes it', () => {
    expect(formatClockTime('09:30')).toBe('9:30')
    expect(formatClockTime('08:00')).toBe('8:00')
    expect(formatClockTime('14:00')).toBe('14:00')
    expect(formatClockTime('10:30')).toBe('10:30')
  })
})

describe('formatCount (Slovak plural forms)', () => {
  const forms = { one: '{count} deň', few: '{count} dni', many: '{count} dní' }

  it('picks 1 / 2–4 / other', () => {
    expect([0, 1, 2, 4, 5, 11, 21].map((n) => formatCount(n, forms))).toEqual([
      '0 dní',
      '1 deň',
      '2 dni',
      '4 dni',
      '5 dní',
      '11 dní',
      '21 dní',
    ])
  })
})

describe('formatTime', () => {
  it('shows the Bratislava time of day, summer and winter', () => {
    expect(formatTime('2026-10-12T12:35:00Z')).toBe('14:35')
    expect(formatTime('2026-12-12T12:35:00Z')).toBe('13:35')
  })
})

describe('formatPercent (S-25, D-63)', () => {
  it('formats a ratio as a Slovak percentage with one decimal', () => {
    expect(formatPercent(0.425).replace(/\s/g, ' ')).toBe('42,5 %')
    expect(formatPercent(0).replace(/\s/g, ' ')).toBe('0,0 %')
  })
})

describe('formatLateMinutes (D-67, #289)', () => {
  it('reads minutes, hours, and both', () => {
    expect(formatLateMinutes(25)).toBe('25 min')
    expect(formatLateMinutes(120)).toBe('2 h')
    expect(formatLateMinutes(125)).toBe('2 h 5 min')
  })
})

describe('formatOpeningHours (D-59, #303)', () => {
  const short = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne']
  const weekday = { open: '07:00', close: '17:00' }
  const hours = {
    1: weekday, 2: weekday, 3: weekday, 4: weekday, 5: weekday,
    6: { open: '08:00', close: '12:00' },
    7: null,
  }

  it('joins consecutive days with the same hours and shows a closed day as closed', () => {
    expect(formatOpeningHours(hours, short)).toEqual([
      { days: 'Po – Pi', hours: '7:00 – 17:00' },
      { days: 'So', hours: '8:00 – 12:00' },
      { days: 'Ne', hours: null },
    ])
  })

  it('does not join days that are not consecutive', () => {
    const rows = formatOpeningHours({ ...hours, 3: null }, short)
    expect(rows.map((row) => row.days)).toEqual(['Po – Ut', 'St', 'Št – Pi', 'So', 'Ne'])
  })

  it('treats a missing weekday as closed', () => {
    expect(formatOpeningHours({ 1: weekday }, short)).toEqual([
      { days: 'Po', hours: '7:00 – 17:00' },
      { days: 'Ut – Ne', hours: null },
    ])
  })

  it('puts the rows on one line for running text', () => {
    expect(formatOpeningHoursInline(formatOpeningHours(hours, short), 'zatvorené')).toBe(
      'Po – Pi 7:00 – 17:00, So 8:00 – 12:00, Ne zatvorené',
    )
  })
})
