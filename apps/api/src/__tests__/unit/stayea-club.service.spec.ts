import { describe, expect, it, vi } from "vitest"

import { StayeaClubService } from "@/modules/stayea/club/stayea-club.service"

describe("stayea club service (CTV & Referral)", () => {
  it("validates public referral codes against club cardCode", async () => {
    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([{ cardCode: "STY-8899-VIP", tier: "Gold" }]).mockResolvedValueOnce([]),
    }

    const service = new StayeaClubService(mockDb as any)

    const valid = await service.validateReferralCode("sty-8899-vip")
    expect(valid.isValid).toBe(true)
    expect(valid.referralCode).toBe("STY-8899-VIP")
    expect(valid.discountPercent).toBe(5)

    const invalid = await service.validateReferralCode("NOPE-0000")
    expect(invalid.isValid).toBe(false)
  })

  it("computes CTV referral overview with paid and pending commissions", async () => {
    const mockProfile = {
      id: "club-1",
      userId: "user-ctv",
      cardCode: "STY-5555-VIP",
      tier: "Gold",
      pointsBalance: 200,
    }

    const mockBookings = [
      {
        id: "bk-1",
        bookingCode: "STA-202612-0001",
        title: "Villa Biển",
        bookingType: "stay",
        finalAmount: "4000000",
        status: "confirmed",
        paymentStatus: "paid",
        details: { referralCommissionPoints: 200 },
        createdAt: new Date(),
      },
      {
        id: "bk-2",
        bookingCode: "STA-202612-0002",
        title: "Xe đón sân bay",
        bookingType: "transport",
        finalAmount: "500000",
        status: "pending",
        paymentStatus: "unpaid",
        details: { referralCommissionPoints: 25 },
        createdAt: new Date(),
      },
    ]

    let selectIdx = 0
    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockImplementation(async () => {
        selectIdx += 1
        return selectIdx === 1 ? [mockProfile] : mockBookings
      }),
    }

    const service = new StayeaClubService(mockDb as any)
    const overview = await service.getReferralOverview("user-ctv")

    expect(overview.referralCode).toBe("STY-5555-VIP")
    expect(overview.totalReferrals).toBe(2)
    expect(overview.confirmedReferrals).toBe(1)
    expect(overview.earnedCommissionPoints).toBe(200)
    expect(overview.earnedCommissionVnd).toBe(200_000)
    expect(overview.pendingCommissionPoints).toBe(25)
  })
})
