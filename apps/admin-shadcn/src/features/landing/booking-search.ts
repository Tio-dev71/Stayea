export function calendarDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function bookingSearch(search: string, now = new Date()) {
  const params = new URLSearchParams(search)
  const today = calendarDay(now)
  const nextDay = (day: string, offset: number) => {
    const date = new Date(day + 'T12:00:00')
    date.setDate(date.getDate() + offset)
    return calendarDay(date)
  }
  function dateValue(key: string) {
    const raw = params.get(key) || ''
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) &&
      raw >= today &&
      calendarDay(new Date(raw + 'T12:00:00')) === raw
      ? raw
      : ''
  }
  function count(key: string, min: number, max: number, fallback: number) {
    const raw = params.get(key)
    const n = Number(raw)
    return raw && Number.isInteger(n) && n >= min && n <= max ? n : fallback
  }
  const start = dateValue('start') || nextDay(today, 1)
  const end = dateValue('end')
  return {
    start,
    end: end >= start ? end : nextDay(start, 3),
    adults: count('adults', 1, 16, 2),
    children: count('children', 0, 15, 0),
    quantity: count('quantity', 1, 99, 1),
  }
}

export function carrySearch(path: string, search: string) {
  const target = new URL(path, 'https://stayea.com')
  const source = new URLSearchParams(search)
  for (const key of [
    'start',
    'end',
    'adults',
    'children',
    'ages',
    'quantity',
    'category',
    'destination',
    'pickup',
  ]) {
    const value = source.get(key)
    if (value) target.searchParams.set(key, value)
  }
  return target.pathname + target.search
}
