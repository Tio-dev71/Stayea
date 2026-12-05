export function partnerCommission(
  partner: { commissionRate: string; metadata?: Record<string, unknown> },
  isDailyRental: boolean,
  vehicleDays: number,
  total: number,
) {
  const perDay = partner.metadata?.rentalCommissionPerDay
  const amount =
    isDailyRental && typeof perDay === 'number' && Number.isSafeInteger(perDay) && perDay >= 0
      ? perDay * vehicleDays
      : Math.round((total * Number(partner.commissionRate)) / 100)
  return Math.max(0, Math.min(total, amount))
}
