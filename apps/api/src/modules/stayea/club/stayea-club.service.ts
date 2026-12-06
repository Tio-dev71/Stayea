import { BadRequestException, Inject, Injectable } from "@nestjs/common"
import {
  stayeaBookingsTable,
  stayeaClubProfilesTable,
  stayeaClubPointsTransactionsTable,
  stayeaClubPerksTable,
} from "@workspace/database"
import dayjs from "dayjs"
import { and, desc, eq, sql } from "drizzle-orm"

import { DB_TOKEN } from "@/app/database/db.port"
import { ErrorCode } from "@/shared-kernel/infrastructure/enums/error-code"

import type { DrizzleDb } from "@/app/database/db.port"
import type { AddPointsDto, ClaimPerkDto } from "@/modules/stayea/club/dtos/club.dto"

@Injectable()
export class StayeaClubService {
  constructor(@Inject(DB_TOKEN) private readonly db: DrizzleDb) {}

  /**
   * Get user loyalty profile, auto-initialize if not yet exists
   */
  async getProfile(userId: string) {
    const [existing] = await this.db
      .select()
      .from(stayeaClubProfilesTable)
      .where(eq(stayeaClubProfilesTable.userId, userId))
      .limit(1)

    if (existing) {
      return existing
    }

    // Initialize new profile for user with high-entropy unique cardCode
    const randomCode = crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()
    const cardCode = `STY-${randomCode}-VIP`
    const memberSince = dayjs().format("MM/YYYY")

    const [created] = await this.db
      .insert(stayeaClubProfilesTable)
      .values({
        id: `club-${crypto.randomUUID()}`,
        userId,
        tier: "Silver",
        pointsBalance: 0,
        pointsToNextTier: 1000,
        currentProgressPercent: 0,
        memberSince: `Tháng ${memberSince}`,
        cardCode,
        expiresAt: "31/12/2026",
      })
      .returning()

    return created
  }

  /**
   * List all perks claimed by user
   */
  async getPerks(userId: string) {
    return this.db
      .select()
      .from(stayeaClubPerksTable)
      .where(eq(stayeaClubPerksTable.userId, userId))
      .orderBy(desc(stayeaClubPerksTable.claimedAt))
  }

  /**
   * Claim a new club perk/offer
   */
  async claimPerk(userId: string, dto: ClaimPerkDto) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000)
    const perkCode = `CLUB-${randomSuffix}`

    const [perk] = await this.db
      .insert(stayeaClubPerksTable)
      .values({
        id: `perk-${crypto.randomUUID()}`,
        userId,
        offerId: dto.offerId,
        title: dto.title,
        discount: dto.discount,
        code: perkCode,
        status: "active",
        expiresAt: dayjs().add(30, "days").toDate(),
      })
      .returning()

    return perk
  }

  /**
   * Get user points transaction history
   */
  async getPointsHistory(userId: string) {
    return this.db
      .select()
      .from(stayeaClubPointsTransactionsTable)
      .where(eq(stayeaClubPointsTransactionsTable.userId, userId))
      .orderBy(desc(stayeaClubPointsTransactionsTable.createdAt))
  }

  /**
   * Award or deduct points
   */
  async addPoints(userId: string, dto: AddPointsDto) {
    const profile = await this.getProfile(userId)
    const newBalance = Math.max(0, (profile?.pointsBalance ?? 0) + dto.points)

    await this.db
      .update(stayeaClubProfilesTable)
      .set({
        pointsBalance: newBalance,
        updatedAt: new Date(),
      })
      .where(eq(stayeaClubProfilesTable.userId, userId))

    const [tx] = await this.db
      .insert(stayeaClubPointsTransactionsTable)
      .values({
        id: `ptx-${crypto.randomUUID()}`,
        userId,
        points: dto.points,
        type: dto.type,
        title: dto.title,
        description: dto.description,
      })
      .returning()

    return {
      transaction: tx,
      currentPoints: newBalance,
    }
  }

  /**
   * Return CTV / Referral dashboard overview & referred orders ledger
   */
  async getReferralOverview(userId: string) {
    const profile = await this.getProfile(userId)
    const cardCode = profile?.cardCode || ""
    if (!cardCode) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Không thể khởi tạo mã giới thiệu Stayea Club",
      })
    }

    const referredBookings = await this.db
      .select({
        id: stayeaBookingsTable.id,
        bookingCode: stayeaBookingsTable.bookingCode,
        title: stayeaBookingsTable.title,
        bookingType: stayeaBookingsTable.bookingType,
        finalAmount: stayeaBookingsTable.finalAmount,
        status: stayeaBookingsTable.status,
        paymentStatus: stayeaBookingsTable.paymentStatus,
        details: stayeaBookingsTable.details,
        createdAt: stayeaBookingsTable.createdAt,
      })
      .from(stayeaBookingsTable)
      .where(
        and(
          sql`upper(COALESCE(${stayeaBookingsTable.details}->>'referralCode', '')) = ${cardCode.toUpperCase()}`,
          sql`${stayeaBookingsTable.userId} <> ${userId}`
        )
      )
      .orderBy(desc(stayeaBookingsTable.createdAt))
      .limit(50)

    let confirmedCount = 0
    let earnedCommissionPoints = 0
    let pendingCommissionPoints = 0

    const recentReferrals = referredBookings.map((b) => {
      const pts = Number((b.details as any)?.referralCommissionPoints || Math.max(10, Math.floor((Number(b.finalAmount) * 0.05) / 1000)))
      const isPaid = b.paymentStatus === "paid" || b.status === "completed"
      if (isPaid) {
        confirmedCount += 1
        earnedCommissionPoints += pts
      } else if (b.status !== "cancelled" && b.status !== "refunded") {
        pendingCommissionPoints += pts
      }
      return {
        id: b.id,
        bookingCode: b.bookingCode,
        title: b.title,
        bookingType: b.bookingType,
        finalAmount: Number(b.finalAmount),
        status: b.status,
        paymentStatus: b.paymentStatus,
        commissionPoints: pts,
        commissionVnd: pts * 1000,
        createdAt: b.createdAt,
      }
    })

    const appUrl = (process.env["FRONTEND_URL"] || process.env["APP_URL"] || "https://stayea.com").replace(/\/$/, "")

    return {
      referralCode: cardCode,
      shareUrl: `${appUrl}/?ref=${encodeURIComponent(cardCode)}`,
      commissionRatePercent: 5,
      referredDiscountPercent: 5,
      referredDiscountMaxVnd: 150_000,
      totalReferrals: referredBookings.length,
      confirmedReferrals: confirmedCount,
      earnedCommissionPoints,
      earnedCommissionVnd: earnedCommissionPoints * 1000,
      pendingCommissionPoints,
      pendingCommissionVnd: pendingCommissionPoints * 1000,
      recentReferrals,
    }
  }

  /**
   * Publicly verify a CTV / member referral code
   */
  async validateReferralCode(code: string) {
    const cleanCode = (code || "").trim().toUpperCase()
    if (!cleanCode) {
      return { isValid: false, message: "Vui lòng nhập mã giới thiệu" }
    }

    const [profile] = await this.db
      .select({
        cardCode: stayeaClubProfilesTable.cardCode,
        tier: stayeaClubProfilesTable.tier,
      })
      .from(stayeaClubProfilesTable)
      .where(sql`upper(${stayeaClubProfilesTable.cardCode}) = ${cleanCode}`)
      .limit(1)

    if (!profile) {
      return { isValid: false, message: "Mã giới thiệu không tồn tại trên hệ thống STAYEA" }
    }

    return {
      isValid: true,
      referralCode: profile.cardCode,
      tier: profile.tier,
      discountPercent: 5,
      maxDiscountVnd: 150_000,
      message: "Áp dụng thành công mã giới thiệu — Giảm 5% (tối đa 150.000đ)",
    }
  }
}
