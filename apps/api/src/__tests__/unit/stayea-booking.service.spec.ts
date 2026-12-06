import { describe, expect, it, vi } from "vitest"
import { BadRequestException, NotFoundException } from "@nestjs/common"

import { StayeaBookingService } from "@/modules/stayea/booking/stayea-booking.service"

describe("stayea booking service", () => {
  it("rejects a stay without a catalog ID before charging or reserving inventory", async () => {
    const service = new StayeaBookingService({} as any)
    await expect(service.createBooking("guest", { bookingType: "stay", title: "Villa", destination: "Phú Quốc", startDate: "2030-01-01", endDate: "2030-01-02", totalAmount: 5000 })).rejects.toThrow(BadRequestException)
  })

  it("rejects cancellation if booking is already completed or cancelled", async () => {
    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      transaction: vi.fn(async cb => cb(mockDb)),
      limit: vi.fn().mockReturnThis(),
      for: vi.fn().mockResolvedValue([
        {
          id: "bk-1",
          userId: "user-1",
          status: "completed",
        },
      ]),
    }

    const service = new StayeaBookingService(mockDb as any)

    await expect(service.cancelBooking("user-1", "bk-1")).rejects.toThrow(
      BadRequestException
    )
  })

  it("aggregates real-time financial metrics and continuous timeline points in getRevenueAnalytics", async () => {
    const today = new Date()
    const mockBookings = [
      {
        id: "bk-1",
        createdAt: today,
        finalAmount: "5000000",
        currency: "VND",
        status: "confirmed",
        paymentStatus: "paid",
        serviceType: "stay",
      },
      {
        id: "bk-2",
        createdAt: today,
        finalAmount: "2000000",
        currency: "VND",
        status: "pending",
        paymentStatus: "unpaid",
        serviceType: "tour",
      },
    ]

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue(mockBookings),
      then: (resolve: (v: unknown) => unknown) => resolve([{ amount: "125000" }]),
    }

    const service = new StayeaBookingService(mockDb as any)
    const analytics = await service.getRevenueAnalytics(7)

    expect(analytics.windowDays).toBe(7)
    expect(analytics.timeline).toHaveLength(7)
    expect(analytics.kpis.totalBookings).toBe(2)
    expect(analytics.kpis.totalRevenue).toBe(7_000_000)
    expect(analytics.kpis.paidRevenue).toBe(5_000_000)
    expect(analytics.kpis.pendingRevenue).toBe(2_000_000)
    expect(analytics.kpis.platformCommission).toBe(125000)
    expect(analytics.categoryBreakdown).toHaveLength(2)
  })

  it("calculates transparent route quote with 10% round-trip discount and night surcharge", () => {
    const service = new StayeaBookingService({} as any)

    const oneWay = service.quoteTransport({
      pickupZone: "pqc_airport",
      dropoffZone: "grand_world",
      vehicleType: "sedan_4",
      tripType: "one_way",
      pickupTime: "14:00",
    })
    expect(oneWay.distanceKm).toBe(33)
    expect(oneWay.oneWayFare).toBe(420_000)
    expect(oneWay.nightSurcharge).toBe(0)
    expect(oneWay.finalAmount).toBe(420_000)

    const roundTripNight = service.quoteTransport({
      pickupZone: "pqc_airport",
      dropoffZone: "grand_world",
      vehicleType: "sedan_4",
      tripType: "round_trip",
      pickupTime: "23:15",
    })
    expect(roundTripNight.isNightTrip).toBe(true)
    expect(roundTripNight.nightSurcharge).toBe(30_000)
    expect(roundTripNight.roundTripDiscount).toBe(42_000)
    expect(roundTripNight.finalAmount).toBe(420_000 * 2 - 42_000 + 30_000)
  })

  it("computes authoritative transport route fare server-side on createBooking", async () => {
    const insertedValues: any[] = []
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
      insert: vi.fn().mockReturnValue({
        values: vi.fn((val: any) => {
          insertedValues.push(val)
          return { returning: vi.fn().mockResolvedValue([{ id: val.id, ...val }]) }
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
      }),
    }
    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
      transaction: vi.fn().mockImplementation(async (cb) => cb(mockTx)),
    }

    const service = new StayeaBookingService(mockDb as any)

    // 1. Tampered client price should be overridden by authoritative route quote (PQC -> Dương Đông 4 chỗ = 200k)
    const transportBooking = await service.createBooking("guest-1", {
      bookingType: "transport",
      title: "Sân bay PQC → Dương Đông (Xe 4 chỗ)",
      destination: "Dương Đông",
      startDate: "2026-12-01",
      endDate: "2026-12-01",
      totalAmount: 10_000,
      details: {
        transportQuote: {
          pickupZone: "pqc_airport",
          dropoffZone: "duong_dong",
          vehicleType: "sedan_4",
          tripType: "one_way",
          pickupTime: "10:00",
        },
      },
    })
    expect(Number(transportBooking?.finalAmount)).toBe(200_000)

  })

  it("verifies both bookingCode and contact phone/email in lookupPublicBooking", async () => {
    const mockRecord = {
      id: "bk-pub-1",
      bookingCode: "STA-202612-8888",
      bookingType: "transport",
      title: "Sân bay PQC → Sunset Town",
      destination: "Sunset Town",
      startDate: "2026-12-01",
      endDate: "2026-12-01",
      guestCount: 2,
      status: "confirmed",
      paymentStatus: "paid",
      paymentMethod: "vietqr",
      totalAmount: "280000",
      discountAmount: "0",
      finalAmount: "280000",
      currency: "VND",
      details: {
        contactInfo: {
          fullName: "Trần Minh",
          phone: "0912345678",
          email: "minh@example.com",
        },
        driverInfo: {
          driverName: "Lê Hoàng Nam",
          driverPhone: "0908111222",
          vehiclePlate: "68A-123.45",
        },
      },
      createdAt: new Date(),
    }

    let selectCount = 0
    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockImplementation(async () => {
        selectCount += 1
        return selectCount % 2 === 1 ? [mockRecord] : [{ orderCode: "ORD-STA-202612-8888", status: "partner_accepted" }]
      }),
    }

    const service = new StayeaBookingService(mockDb as any)

    const ok = await service.lookupPublicBooking("STA-202612-8888", "0912345678")
    expect(ok.bookingCode).toBe("STA-202612-8888")
    expect(ok.finalAmount).toBe(280_000)
    expect(ok.partnerOrderStatus).toBe("partner_accepted")
    expect(ok.driverInfo?.vehiclePlate).toBe("68A-123.45")

    await expect(service.lookupPublicBooking("STA-202612-8888", "0999999999")).rejects.toThrow(NotFoundException)
  })

  it("rejects 0 VND price tampering for package/flight/experience without valid DB catalog item", async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    }
    const mockDb = {
      transaction: vi.fn().mockImplementation(async (cb) => cb(mockTx)),
    }
    const service = new StayeaBookingService(mockDb as any)

    await expect(
      service.createBooking("guest-tamper", {
        bookingType: "package",
        title: "Free Package Tamper",
        destination: "Phú Quốc",
        startDate: "2030-01-01",
        endDate: "2030-01-03",
        totalAmount: 0,
        details: { packageId: "non-existent-pkg" },
      })
    ).rejects.toThrow(NotFoundException)

    await expect(
      service.createBooking("guest-tamper", {
        bookingType: "flight",
        title: "Free Flight Tamper",
        destination: "Phú Quốc",
        startDate: "2030-01-01",
        endDate: "2030-01-01",
        totalAmount: 0,
      })
    ).rejects.toThrow(BadRequestException)
  })
})
