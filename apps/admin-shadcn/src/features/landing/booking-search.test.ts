import { describe, expect, it } from 'vitest'

import { bookingSearch, carrySearch } from './booking-search'

describe('booking links', () => {
  const now = new Date(2027, 0, 1, 0, 10)
  it('keeps four guests and two nights through a shared detail link', () => {
    const path = carrySearch(
      '/service-detail?type=stay&id=villa',
      'start=2027-01-10&end=2027-01-12&adults=3&children=1&tracking=x',
    )
    const url = new URL(path, 'https://stayea.com')
    expect(bookingSearch(url.search, now)).toMatchObject({
      start: '2027-01-10',
      end: '2027-01-12',
      adults: 3,
      children: 1,
    })
    expect(url.searchParams.get('id')).toBe('villa')
    expect(url.searchParams.has('tracking')).toBe(false)
  })
  it('recovers from a stale or impossible date and invalid quantities', () => {
    expect(bookingSearch('start=2026-12-31&end=2027-02-30&adults=-2&quantity=1.2', now)).toEqual({
      start: '2027-01-02',
      end: '2027-01-05',
      adults: 2,
      children: 0,
      quantity: 1,
    })
  })
})
