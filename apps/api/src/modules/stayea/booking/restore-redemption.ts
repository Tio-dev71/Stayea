import {
  stayeaClubPointsTransactionsTable,
  stayeaClubProfilesTable,
  stayeaPromotionsTable,
  stayeaUserVouchersTable,
} from '@workspace/database'
import { and, eq, sql } from 'drizzle-orm'

import type { DrizzleDb } from '@/app/database/db.port'
import type { stayeaBookingsTable } from '@workspace/database'

export async function restoreRedemption(
  tx: DrizzleDb,
  booking: typeof stayeaBookingsTable.$inferSelect,
) {
  // Refund redeemed loyalty points if any
  if (booking.pointsUsed && booking.pointsUsed > 0) {
    await tx
      .update(stayeaClubProfilesTable)
      .set({
        pointsBalance: sql`${stayeaClubProfilesTable.pointsBalance} + ${booking.pointsUsed}`,
        updatedAt: new Date(),
      })
      .where(eq(stayeaClubProfilesTable.userId, booking.userId))

    await tx
      .insert(stayeaClubPointsTransactionsTable)
      .values({
        id: crypto.randomUUID(),
        userId: booking.userId,
        bookingId: booking.id,
        points: booking.pointsUsed,
        type: 'bonus',
        title: 'Hoàn điểm cho đơn ' + booking.bookingCode,
      })
  }

  // Restore voucher and the global allotment in the same transaction.
  if (booking.voucherCode) {
    await tx
      .update(stayeaPromotionsTable)
      .set({ usedCount: sql`greatest(0, ${stayeaPromotionsTable.usedCount} - 1)` })
      .where(eq(stayeaPromotionsTable.code, booking.voucherCode))
    await tx
      .update(stayeaUserVouchersTable)
      .set({ isUsed: false, usedAt: null })
      .where(
        and(
          eq(stayeaUserVouchersTable.userId, booking.userId),
          eq(stayeaUserVouchersTable.code, booking.voucherCode),
        ),
      )
  }
}
