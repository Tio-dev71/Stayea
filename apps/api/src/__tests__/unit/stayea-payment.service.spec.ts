import crypto from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common"

import { StayeaPaymentService } from "@/modules/stayea/payment/stayea-payment.service"

const TEST_SECRET = "stayea-webhook-secret-key-2026"

function computeSignature(orderCode: string, amount: number, status: string, secret: string = TEST_SECRET): string {
  const data = `${orderCode}|${amount}|${status}`
  return crypto.createHmac("sha256", secret).update(data).digest("hex")
}

describe("stayea payment service", () => {
  it("initiates payment with valid VietQR URL and pending transaction", async () => {
    const mockBooking = {
      id: "bk-100",
      bookingCode: "STA-202610-7777",
      userId: "user-1",
      finalAmount: "3500000",
      currency: "VND",
      paymentStatus: "unpaid",
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockBooking]),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            { id: "tx-1", bookingId: "bk-100", status: "pending" },
          ]),
        }),
      }),
    }

    const service = new StayeaPaymentService(mockDb as any)

    const res = await service.initiatePayment("user-1", {
      bookingId: "bk-100",
      gatewayProvider: "vietqr",
    })

    expect(res.success).toBe(true)
    expect(res.qrCodeUrl).toContain("img.vietqr.io")
    expect(res.amount).toBe(3_500_000)
    expect(res.bookingCode).toBe("STA-202610-7777")
  })

  it("rejects initiatePayment if booking is already paid", async () => {
    const mockPaidBooking = {
      id: "bk-100",
      userId: "user-1",
      paymentStatus: "paid",
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockPaidBooking]),
    }

    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.initiatePayment("user-1", { bookingId: "bk-100" })
    ).rejects.toThrow(BadRequestException)
  })

  it("rejects webhook if signature header is missing", async () => {
    const mockDb = {}
    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.handlePaymentWebhook({
        orderCode: "STA-202610-7777",
        transactionRef: "TX-001",
        amount: 3_500_000,
        status: "PAID",
      })
    ).rejects.toThrow(UnauthorizedException)
  })

  it("rejects webhook if signature is skip_dev_check bypass attempt", async () => {
    const mockDb = {}
    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.handlePaymentWebhook(
        {
          orderCode: "STA-202610-7777",
          transactionRef: "TX-001",
          amount: 3_500_000,
          status: "PAID",
        },
        "skip_dev_check"
      )
    ).rejects.toThrow(UnauthorizedException)
  })

  it("rejects webhook if signature hash is tampered or invalid", async () => {
    const mockDb = {}
    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.handlePaymentWebhook(
        {
          orderCode: "STA-202610-7777",
          transactionRef: "TX-001",
          amount: 3_500_000,
          status: "PAID",
        },
        "invalid-hex-signature-1234567890abcdef"
      )
    ).rejects.toThrow(UnauthorizedException)
  })

  it("accepts webhook with valid HMAC signature and handles idempotent replay", async () => {
    const mockAlreadyPaidBooking = {
      id: "bk-100",
      bookingCode: "STA-202610-7777",
      userId: "user-1",
      paymentStatus: "paid",
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockAlreadyPaidBooking]),
    }

    const service = new StayeaPaymentService(mockDb as any)
    const validSignature = computeSignature("STA-202610-7777", 3_500_000, "PAID")

    const res = await service.handlePaymentWebhook(
      {
        orderCode: "STA-202610-7777",
        transactionRef: "TX-001",
        amount: 3_500_000,
        status: "PAID",
      },
      validSignature
    )

    expect(res.success).toBe(true)
    expect(res.replayed).toBe(true)
  })

  it("handles webhook with STAYEA prefix in transfer description and dispatches order to partner", async () => {
    const mockPendingBooking = {
      id: "bk-200",
      bookingCode: "STA-202611-1001",
      userId: "user-2",
      finalAmount: "4500000",
      currency: "VND",
      paymentStatus: "unpaid",
      title: "Sunset Villa Phu Quoc",
    }

    const mockTx = {
      select: vi.fn().mockReturnThis(), from: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
      for: vi.fn().mockResolvedValue([{ ...mockPendingBooking, status: "pending" }]),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockResolvedValue([{ id: "tx-2" }]),
      }),
      update: vi.fn().mockImplementation(() => ({
        set: vi.fn().mockImplementation(() => ({
          where: vi.fn().mockImplementation(() => ({
            returning: vi.fn().mockResolvedValue([{ ...mockPendingBooking, paymentStatus: "paid", status: "confirmed" }]),
          })),
        })),
      })),
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockPendingBooking]),
      transaction: vi.fn().mockImplementation(async (cb) => cb(mockTx)),
    }

    const service = new StayeaPaymentService(mockDb as any)
    const validSignature = computeSignature("STAYEA STA-202611-1001", 4_500_000, "PAID")

    const res = await service.handlePaymentWebhook(
      {
        orderCode: "STAYEA STA-202611-1001",
        transactionRef: "TX-20261102-001",
        amount: 4_500_000,
        status: "PAID",
      },
      validSignature
    )

    expect(res.success).toBe(true)
    expect(res.replayed).toBe(false)
    if ("booking" in res && res.booking) {
      expect(res.booking.status).toBe("confirmed")
    }
    expect(mockTx.update).toHaveBeenCalled()
  })

  it("rejects payout request if user has no partner profile", async () => {
    const mockDb: any = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    }
    mockDb.transaction = vi.fn().mockImplementation(async (cb) => cb(mockDb))

    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.requestPartnerPayout("user-without-partner", {
        amount: 1_000_000,
      })
    ).rejects.toThrow(ForbiddenException)
  })

  it("rejects payout request if amount is less than 100,000 VND", async () => {
    const mockPartner = {
      id: "ptn-1",
      userId: "user-1",
      bankName: "MB Bank",
      bankAccount: "0988776655",
      bankAccountHolder: "NGUYEN VAN A",
    }

    const mockDb: any = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockPartner]),
    }
    mockDb.transaction = vi.fn().mockImplementation(async (cb) => cb(mockDb))

    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.requestPartnerPayout("user-1", {
        amount: 50_000,
      })
    ).rejects.toThrow(BadRequestException)
  })

  it("rejects payout request if amount exceeds available balance", async () => {
    const mockPartner = {
      id: "ptn-1",
      userId: "user-1",
      bankName: "MB Bank",
      bankAccount: "0988776655",
      bankAccountHolder: "NGUYEN VAN A",
    }

    // Orders earned: 2,000,000; already requested: 1,500,000 -> Available: 500,000
    const mockOrders = [
      { partnerPayoutAmount: "2000000", status: "completed" },
    ]
    const mockPayouts = [
      { amount: "1500000", status: "paid" },
    ]

    let selectCount = 0
    const mockDb: any = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockImplementation(() => {
        selectCount++
        if (selectCount === 1) {
          // partner profile query
          return { limit: vi.fn().mockResolvedValue([mockPartner]) }
        }
        if (selectCount === 2) {
          // partner orders query
          return Promise.resolve(mockOrders)
        }
        // existing payouts query
        return Promise.resolve(mockPayouts)
      }),
    }
    mockDb.transaction = vi.fn().mockImplementation(async (cb) => cb(mockDb))

    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.requestPartnerPayout("user-1", {
        amount: 1_000_000, // exceeds available 500,000
      })
    ).rejects.toThrow(BadRequestException)
  })

  it("successfully processes valid payout request and calculates remaining balance", async () => {
    const mockPartner = {
      id: "ptn-1",
      userId: "user-1",
      bankName: "MB Bank",
      bankAccount: "0988776655",
      bankAccountHolder: "NGUYEN VAN A",
    }

    const mockOrders = [
      { partnerPayoutAmount: "5000000", status: "completed" },
    ]
    const mockPayouts: any[] = []

    let selectCount = 0
    const mockDb: any = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockImplementation(() => {
        selectCount++
        if (selectCount === 1) {
          return { limit: vi.fn().mockResolvedValue([mockPartner]) }
        }
        if (selectCount === 2) {
          return Promise.resolve(mockOrders)
        }
        return Promise.resolve(mockPayouts)
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: "pay-1",
              payoutCode: "PAY-202611-1234",
              amount: "2000000",
              status: "pending",
            },
          ]),
        }),
      }),
    }
    mockDb.transaction = vi.fn().mockImplementation(async (cb) => cb(mockDb))

    const service = new StayeaPaymentService(mockDb as any)

    const res = await service.requestPartnerPayout("user-1", {
      amount: 2_000_000,
    })

    expect(res.success).toBe(true)
    expect(res.availableBalance).toBe(3_000_000)
    expect(res.payoutRequest?.status).toBe("pending")
  })

  it("admin updates payout status successfully", async () => {
    const mockExistingPayout = {
      id: "pay-1",
      payoutCode: "PAY-202611-1234",
      amount: "2000000",
      status: "pending",
      adminNotes: null,
      transactionRef: null,
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockExistingPayout]),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              {
                ...mockExistingPayout,
                status: "paid",
                adminNotes: "Đã giải ngân qua VCB",
                transactionRef: "FT123456",
              },
            ]),
          }),
        }),
      }),
    }

    const service = new StayeaPaymentService(mockDb as any)

    const updated = await service.updatePayoutStatus("pay-1", {
      status: "paid",
      adminNotes: "Đã giải ngân qua VCB",
      transactionRef: "FT123456",
    })

    expect(updated?.status).toBe("paid")
    expect(updated?.adminNotes).toBe("Đã giải ngân qua VCB")
    expect(updated?.transactionRef).toBe("FT123456")
  })

  it("rejects underpaid payment webhook before confirming booking", async () => {
    const mockBooking = {
      id: "bk-underpaid",
      bookingCode: "STA-202611-8888",
      userId: "user-1",
      finalAmount: "2000000",
      status: "pending",
      paymentStatus: "unpaid",
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockImplementation(() => Object.assign(Promise.resolve([mockBooking]), { for: async () => [{ ...mockBooking, status: "pending" }] })),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([]),
      transaction: vi.fn(async (cb: any) => cb(mockDb)),
    }

    const service = new StayeaPaymentService(mockDb as any)
    const sig = computeSignature("STA-202611-8888", 1000, "PAID")

    await expect(
      service.handlePaymentWebhook(
        {
          orderCode: "STA-202611-8888",
          transactionRef: "TX-LOW",
          amount: 1000,
          status: "PAID",
        },
        sig
      )
    ).rejects.toThrow(BadRequestException)
  })

  it("rejects webhook for cancelled/expired booking", async () => {
    const mockCancelledBooking = {
      id: "bk-cancelled",
      bookingCode: "STA-202611-7777",
      userId: "user-1",
      finalAmount: "2000000",
      status: "cancelled",
      paymentStatus: "unpaid",
    }

    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockImplementation(() => Object.assign(Promise.resolve([mockCancelledBooking]), { for: async () => [mockCancelledBooking] })),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([]),
      transaction: vi.fn(async (cb: any) => cb(mockDb)),
    }

    const service = new StayeaPaymentService(mockDb as any)
    const sig = computeSignature("STA-202611-7777", 2_000_000, "PAID")

    await expect(
      service.handlePaymentWebhook(
        {
          orderCode: "STA-202611-7777",
          transactionRef: "TX-EXP",
          amount: 2_000_000,
          status: "PAID",
        },
        sig
      )
    ).rejects.toThrow(BadRequestException)
  })

  it("verifies SePay API key after normalizing whitespace/prefix and rejects wrong keys", async () => {
    const prevKey = process.env["SEPAY_API_KEY"]
    process.env["SEPAY_API_KEY"] = "  Apikey sepay-live-secret-123  "
    try {
      const mockDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      }
      const service = new StayeaPaymentService(mockDb as any)

      await expect(
        service.handleSepayWebhook(
          { transferType: "in", transferAmount: 500_000, content: "random" },
          "Apikey wrong-key"
        )
      ).rejects.toThrow(UnauthorizedException)

      const ignored = await service.handleSepayWebhook(
        { transferType: "in", transferAmount: 500_000, content: "Chuyen tien noi bo" },
        "Apikey sepay-live-secret-123"
      )
      expect(ignored).toMatchObject({ success: true, ignored: true, matched: false })
    } finally {
      if (prevKey === undefined) delete process.env["SEPAY_API_KEY"]
      else process.env["SEPAY_API_KEY"] = prevKey
    }
  })

  it("ignores SePay webhook when incoming accountNumber does not match VIETQR_ACCOUNT_NO", async () => {
    const prevAcc = process.env["VIETQR_ACCOUNT_NO"]
    const prevKey = process.env["SEPAY_API_KEY"]
    process.env["VIETQR_ACCOUNT_NO"] = "0988776655"
    delete process.env["SEPAY_API_KEY"]
    try {
      const mockDb = { select: vi.fn() }
      const service = new StayeaPaymentService(mockDb as any)
      const res = await service.handleSepayWebhook({
        transferType: "in",
        transferAmount: 500_000,
        accountNumber: "1111222233",
        content: "STAYEA STA-202612-ABCDEF1234567890",
      })
      expect(res).toMatchObject({ success: true, ignored: true })
      expect(mockDb.select).not.toHaveBeenCalled()
    } finally {
      if (prevAcc === undefined) delete process.env["VIETQR_ACCOUNT_NO"]
      else process.env["VIETQR_ACCOUNT_NO"] = prevAcc
      if (prevKey === undefined) delete process.env["SEPAY_API_KEY"]
      else process.env["SEPAY_API_KEY"] = prevKey
    }
  })

  it("extracts 16-hex booking code even when bank reference like FT26 is concatenated without space", async () => {
    const prevKey = process.env["SEPAY_API_KEY"]
    const prevAcc = process.env["VIETQR_ACCOUNT_NO"]
    delete process.env["SEPAY_API_KEY"]
    process.env["VIETQR_ACCOUNT_NO"] = "0988776655"
    try {
      const mockBooking = {
        id: "bk-sepay-hex",
        bookingCode: "STA-202612-A1B2C3D4E5F67890",
        userId: "user-1",
        finalAmount: "150000",
        currency: "VND",
        status: "pending",
        paymentStatus: "unpaid",
        paymentMethod: "vietqr",
        title: "Wave alpha 110",
      }
      let selectCall = 0
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockImplementation(() => {
          selectCall++
          if (selectCall === 1) {
            return { for: vi.fn().mockResolvedValue([mockBooking]) }
          }
          return Promise.resolve([])
        }),
        insert: vi.fn().mockReturnValue({ values: vi.fn().mockResolvedValue([]) }),
        update: vi.fn().mockReturnValue({
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ ...mockBooking, paymentStatus: "paid", status: "confirmed" }]),
            }),
          }),
        }),
      }
      const mockDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([mockBooking]),
        transaction: vi.fn().mockImplementation(async (cb) => cb(mockTx)),
      }
      const service = new StayeaPaymentService(mockDb as any)
      const res = await service.handleSepayWebhook({
        referenceCode: "FT2634099999",
        accountNumber: "0988776655",
        transferType: "in",
        transferAmount: 150_000,
        content: "MBVCB.12345.STAYEA STA202612A1B2C3D4E5F67890FT2634099999",
      })
      expect(res).toMatchObject({ success: true, replayed: false })
    } finally {
      if (prevKey === undefined) delete process.env["SEPAY_API_KEY"]
      else process.env["SEPAY_API_KEY"] = prevKey
      if (prevAcc === undefined) delete process.env["VIETQR_ACCOUNT_NO"]
      else process.env["VIETQR_ACCOUNT_NO"] = prevAcc
    }
  })

  it("resolves a pending reconciliation receipt and marks it refunded", async () => {
    const mockPendingTx = {
      id: "tx-reconcile-1",
      status: "pending",
      gatewayResponse: { reconciliationRequired: true, expectedAmount: "500000" },
    }
    const mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockPendingTx]),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              { ...mockPendingTx, status: "refunded" },
            ]),
          }),
        }),
      }),
    }
    const service = new StayeaPaymentService(mockDb as any)
    const res = await service.resolveReconciliationReceipt("tx-reconcile-1", "admin-1", {
      resolution: "refunded",
      note: "Đã hoàn tiền MBBank",
    })
    expect(res).toEqual({
      success: true,
      id: "tx-reconcile-1",
      status: "refunded",
      resolution: "refunded",
    })
  })

  it("rejects raw credit card PAN submission in addPaymentMethod (PCI-DSS)", async () => {
    const mockDb = {}
    const service = new StayeaPaymentService(mockDb as any)

    await expect(
      service.addPaymentMethod("user-1", {
        type: "credit_card",
        brand: "visa",
        title: "Visa 4242",
        details: { cardNumber: "4242424242424242" },
      } as any)
    ).rejects.toThrow(BadRequestException)
  })

  it("ignores SePay webhook when VIETQR_ACCOUNT_NO is configured and accountNumber is omitted", async () => {
    const prevAcc = process.env["VIETQR_ACCOUNT_NO"]
    const prevKey = process.env["SEPAY_API_KEY"]
    process.env["VIETQR_ACCOUNT_NO"] = "0988776655"
    delete process.env["SEPAY_API_KEY"]
    try {
      const mockDb = { select: vi.fn() }
      const service = new StayeaPaymentService(mockDb as any)
      const res = await service.handleSepayWebhook({
        transferType: "in",
        transferAmount: 500_000,
        content: "STAYEA STA-202612-ABCDEF1234567890",
      })
      expect(res).toMatchObject({ success: true, ignored: true })
      expect(mockDb.select).not.toHaveBeenCalled()
    } finally {
      if (prevAcc === undefined) delete process.env["VIETQR_ACCOUNT_NO"]
      else process.env["VIETQR_ACCOUNT_NO"] = prevAcc
      if (prevKey === undefined) delete process.env["SEPAY_API_KEY"]
      else process.env["SEPAY_API_KEY"] = prevKey
    }
  })
})
