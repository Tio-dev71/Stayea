import { createHmac } from "node:crypto"
import { stayeaBookingsTable, stayeaPaymentTransactionsTable } from "@workspace/database"
import { eq } from "drizzle-orm"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { createDrizzleInstance } from "@/app/database/db.provider.js"
import { FlightRequestService } from "@/modules/stayea/booking/flight-request.service.js"
import { StayeaBookingService } from "@/modules/stayea/booking/stayea-booking.service"
import { StayeaPaymentService } from "@/modules/stayea/payment/stayea-payment.service"
import { businessDate } from "@/modules/stayea/booking/service-availability.js"

const db = createDrizzleInstance({ connectionString: process.env.DATABASE_URL! })
const desk = new FlightRequestService(db)
const booking = new StayeaBookingService(db)
const payment = new StayeaPaymentService(db)
const date = (days: number) => businessDate(new Date(Date.now() + days * 86400000))
const draft = {
  from: "PQC",
  to: "HAN",
  departure: date(5),
  returnDate: date(7),
  adults: 2,
  children: 1,
  infants: 1,
  fullName: "Khách thử",
  phone: "+84 900 000 000",
}
const quote = {
  action: "quote",
  amount: 3456000,
  minutes: 15,
  outbound: { number: "VN123", time: "08:00" },
  inbound: { number: "VN124", time: "16:00" },
  terms: "Bao gồm thuế và 7kg hành lý xách tay",
}
const issue = { action: "issue", outboundCode: "QATEST", inboundCode: "TESTQA" }
let requestId = crypto.randomUUID()
const id = () => "air-" + requestId
const lookup = async (code: string) => (await booking.lookupPublicBooking(code, "0900000000")).flight!
describe("flight desk on PostgreSQL", () => {
  afterEach(async () => {
    vi.unstubAllEnvs()
    await db
      .delete(stayeaPaymentTransactionsTable)
      .where(eq(stayeaPaymentTransactionsTable.bookingId, id()))
    await db.delete(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, id()))
    requestId = crypto.randomUUID()
  })
  afterAll(async () => {
    await db.$client.end()
  })
  it.each([
    { from: "HAN" },
    { departure: date(-1) },
    { returnDate: date(2) },
    { adults: 0 },
    { infants: 3 },
    { children: 8 },
    { amount: 100 },
    { phone: "1234" },
  ])("rejects invalid or client-priced requests", async (change) => {
    await expect(desk.create({ ...draft, requestId, ...change })).rejects.toThrow()
  })
  it("retries safely, blocks early issuance, quotes once, confirms a receipt once and then releases both PNRs", async () => {
    vi.stubEnv("SEPAY_API_KEY", "")
    vi.stubEnv("SEPAY_VERIFY_WITH_API", "false")
    const [one, two] = await Promise.all([
      desk.create({ ...draft, requestId }),
      desk.create({ ...draft, requestId }),
    ])
    expect(one.bookingCode).toBe(two.bookingCode)
    await expect(desk.create({ ...draft, requestId, adults: 1 })).rejects.toThrow()
    await expect(booking.lookupPublicBooking(one.bookingCode, "000000")).rejects.toThrow()
    expect((await lookup(one.bookingCode)).transfer).toBeUndefined()
    expect((await desk.list(0, false)).items.some((r) => r.id === id())).toBe(true)
    const regular = await booking.findAllBookingsForAdmin({ search: one.bookingCode, excludeFlightDesk: "true" })
    expect(regular.items).toHaveLength(0)
    await expect(desk.change(id(), "admin", issue)).rejects.toThrow()
    await expect(desk.change(id(), "admin", { ...quote, inbound: undefined })).rejects.toThrow()
    const quotes = await Promise.allSettled([desk.change(id(), "a", quote), desk.change(id(), "b", quote)])
    expect(quotes.filter((q) => q.status === "fulfilled")).toHaveLength(1)
    const quoted = await lookup(one.bookingCode)
    expect(quoted.transfer?.amount).toBe(quote.amount)
    await expect(booking.updateStatus(id(), "confirmed")).rejects.toThrow()
    const wire = {
      transferType: "in",
      transferAmount: quote.amount,
      accountNumber: process.env.VIETQR_ACCOUNT_NO,
      content: "STAYEA " + one.bookingCode,
      referenceCode: crypto.randomUUID(),
    }
    const unpaid = await payment.handleSepayWebhook({
      ...wire,
      transferAmount: 100,
      referenceCode: crypto.randomUUID(),
    })
    expect(unpaid.success).toBe(false)
    expect((await lookup(one.bookingCode)).state).toBe("quoted")
    await Promise.all([payment.handleSepayWebhook(wire), payment.handleSepayWebhook(wire)])
    const paid = await lookup(one.bookingCode)
    expect(paid.state).toBe("paid")
    expect(paid.transfer).toBeUndefined()
    expect(paid.ticket).toBeUndefined()
    await expect(desk.change(id(), "admin", { ...issue, inboundCode: undefined })).rejects.toThrow()
    await desk.change(id(), "admin", issue)
    expect((await lookup(one.bookingCode)).ticket).toEqual(issue)
    await expect(desk.change(id(), "admin", issue)).rejects.toThrow()
  })
  it("does not accept a generic payment callback for an unquoted flight", async () => {
    const { bookingCode } = await desk.create({ ...draft, requestId })
    const secret = crypto.randomUUID()
    vi.stubEnv("PAYMENT_WEBHOOK_SECRET", secret)
    const signature = createHmac("sha256", secret).update(bookingCode + "|100|PAID").digest("hex")
    await expect(
      payment.handlePaymentWebhook(
        { orderCode: bookingCode, amount: 100, status: "PAID", transactionRef: crypto.randomUUID() },
        signature,
      ),
    ).rejects.toThrow("SePay")
    expect((await lookup(bookingCode)).state).toBe("requested")
  })
  it("withdraws an expired quote before the cron sweep", async () => {
    const { bookingCode } = await desk.create({ ...draft, requestId })
    await desk.change(id(), "admin", quote)
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      vi.setSystemTime(Date.now() + 16 * 60000)
      const result = await lookup(bookingCode)
      expect(result.state).toBe("closed")
      expect(result.transfer).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })
  it("can decline an unpriced one-way request and never issues a QR", async () => {
    const { bookingCode } = await desk.create({ ...draft, requestId, returnDate: undefined })
    await expect(desk.change(id(), "a", quote)).rejects.toThrow()
    await desk.change(id(), "a", { action: "decline", reason: "Hết chỗ" })
    expect(await lookup(bookingCode)).toMatchObject({ state: "declined", reason: "Hết chỗ" })
    await expect(desk.change(id(), "b", { ...quote, inbound: undefined })).rejects.toThrow()
  })
})
