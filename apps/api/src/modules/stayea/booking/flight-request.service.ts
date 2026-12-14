import { createHash, randomBytes, randomUUID } from "node:crypto"
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common"
import { EventEmitter2 } from "@nestjs/event-emitter"
import { stayeaBookingsTable as bookings } from "@workspace/database"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { z } from "zod"
import { DB_TOKEN, type DrizzleDb } from "@/app/database/db.port"
import { businessDate, calendarTime } from "./service-availability.js"
import { bookingTransfer, isExpiredHold } from "../payment/booking-transfer.js"

const airport = z.enum([
  "HAN",
  "SGN",
  "PQC",
  "DAD",
  "CXR",
  "HPH",
  "HUI",
  "VCA",
  "VCS",
  "DLI",
  "VCL",
  "UIH",
  "BMV",
  "CAH",
  "VKG",
  "TBB",
  "PXU",
  "VDH",
  "VII",
  "THD",
  "VDO",
  "DIN",
])
const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^<>]*$/)
export const phoneDigits = (s: string) => s.replace(/[ .()-]/g, "").replace(/^\+?84/, "0")
const request = z.strictObject({
  requestId: z.uuid(),
  from: airport,
  to: airport,
  departure: z.iso.date(),
  returnDate: z.iso.date().optional(),
  adults: z.int().min(1).max(9),
  children: z.int().min(0).max(8),
  infants: z.int().min(0).max(9),
  fullName: text(2, 100),
  phone: z
    .string()
    .max(24)
    .transform(phoneDigits)
    .pipe(z.string().regex(/^0[35789]\d{8}$/)),
  email: z.union([z.email().max(254), z.literal("")]).default(""),
  note: text(0, 500).default(""),
})
const leg = z.strictObject({
  number: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,3} ?\d{1,4}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
})
const pnr = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{5,10}$/)
const action = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("quote"),
    outbound: leg,
    inbound: leg.optional(),
    amount: z.int().positive().max(9999999999),
    terms: text(3, 600),
    minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  }),
  z.strictObject({ action: z.literal("issue"), outboundCode: pnr, inboundCode: pnr.optional() }),
  z.strictObject({ action: z.literal("decline"), reason: text(3, 300) }),
])
type Booking = typeof bookings.$inferSelect
type Trip = Pick<
  z.infer<typeof request>,
  "from" | "to" | "adults" | "children" | "infants" | "returnDate" | "departure"
>
type Action = z.infer<typeof action>
type Flight = Trip & {
  quote?: Extract<Action, { action: "quote" }>
  ticket?: Extract<Action, { action: "issue" }>
  reason?: string
}

// Only expose confirmed itinerary fields. Staff IDs and request fingerprints stay private.
export function flightStatus(row: Booking) {
  const flight = row.details.metadata?.flight as Flight | undefined
  if (row.bookingType !== "flight" || !flight) return
  const expired = isExpiredHold(row)
  const state =
    row.status === "refunded"
      ? "refunded"
      : flight.reason
        ? "declined"
        : row.status === "cancelled" || expired
          ? "closed"
          : row.paymentStatus === "paid"
            ? flight.ticket
              ? "issued"
              : "paid"
            : flight.quote
              ? "quoted"
              : "requested"
  return {
    ...flight,
    state,
    ticket: state === "issued" ? flight.ticket : undefined,
    expiresAt: row.details.metadata?.expiresAt,
    transfer: state === "quoted" ? bookingTransfer(row.bookingCode, Number(row.finalAmount)) : undefined,
  }
}

@Injectable()
export class FlightRequestService {
  constructor(
    @Inject(DB_TOKEN) private readonly db: DrizzleDb,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async create(body: unknown) {
    const result = request.safeParse(body)
    if (!result.success)
      throw new BadRequestException("Kiểm tra hành trình, tên, số di động Việt Nam và email.")
    const { requestId, fullName, phone, email, note, ...trip } = result.data
    const { departure, returnDate, from, to, adults, children, infants } = trip
    const today = businessDate()
    if (
      from === to ||
      departure < today ||
      (returnDate && returnDate < departure) ||
      calendarTime(returnDate || departure) > calendarTime(today) + 365 * 86400000
    ) {
      throw new BadRequestException("Chọn hai sân bay khác nhau và ngày bay hợp lệ trong 365 ngày tới.")
    }
    if (infants > adults || adults + children > 9)
      throw new BadRequestException("Tối đa 9 khách có ghế và mỗi người lớn đi cùng tối đa một em bé.")
    const fingerprint = createHash("sha256").update(JSON.stringify(result.data)).digest("hex")
    const id = "air-" + requestId
    const code =
      "STA-" + today.slice(0, 7).replace("-", "") + "-" + randomBytes(8).toString("hex").toUpperCase()
    const [created] = await this.db
      .insert(bookings)
      .values({
        id,
        bookingCode: code,
        bookingType: "flight",
        userId: "guest_" + randomUUID(),
        title: `Vé máy bay ${from} ${returnDate ? "⇄" : "→"} ${to}`,
        destination: to,
        startDate: departure,
        endDate: returnDate || departure,
        guestCount: adults + children + infants,
        paymentMethod: "awaiting_quote",
        totalAmount: "0",
        finalAmount: "0",
        details: { contactInfo: { fullName, phone, email, note }, metadata: { flight: trip, fingerprint } },
      })
      .onConflictDoNothing({ target: bookings.id })
      .returning()
    if (created) {
      this.events?.emit("stayea.booking.created", {
        id,
        bookingCode: code,
        bookingType: "flight",
        title: created.title,
      })
      return { bookingCode: code }
    }
    const [existing] = await this.db.select().from(bookings).where(eq(bookings.id, id))
    if (existing?.details.metadata?.fingerprint !== fingerprint)
      throw new ConflictException("Mã yêu cầu đã được dùng cho hành trình khác.")
    return { bookingCode: existing.bookingCode }
  }

  async list(page: number, all: boolean) {
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000)
      throw new BadRequestException("Trang không hợp lệ.")
    const rows = await this.db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.bookingType, "flight"),
          sql`${bookings.details}->'metadata'->'flight' IS NOT NULL`,
          all ? undefined : inArray(bookings.status, ["pending", "confirmed"]),
        ),
      )
      .orderBy(desc(bookings.updatedAt), desc(bookings.id))
      .limit(21)
      .offset(page * 20)
    return {
      more: rows.length > 20,
      items: rows.slice(0, 20).map((row) => ({
        id: row.id,
        bookingCode: row.bookingCode,
        createdAt: row.createdAt,
        contact: row.details.contactInfo,
        flight: flightStatus(row),
      })),
    }
  }

  async change(id: string, staffId: string, body: unknown) {
    const result = action.safeParse(body)
    if (!result.success)
      throw new BadRequestException("Kiểm tra số hiệu chuyến, giờ bay, giá, điều kiện hoặc mã đặt chỗ.")
    const cmd = result.data
    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(bookings)
        .where(and(eq(bookings.id, id), eq(bookings.bookingType, "flight")))
        .for("update")
      const flight = row?.details.metadata?.flight as Flight | undefined
      if (!row || !flight) throw new NotFoundException("Không tìm thấy yêu cầu vé.")
      const state = flightStatus(row)?.state
      const metadata = { ...row.details.metadata, flight }
      const values: Partial<Booking> = { details: { ...row.details, metadata }, updatedAt: new Date() }
      if (cmd.action === "quote") {
        if (state !== "requested" || row.status !== "pending")
          throw new ConflictException("Yêu cầu đã được xử lý.")
        if (!!cmd.inbound !== !!flight.returnDate)
          throw new BadRequestException("Cần báo giá đúng số chặng khách đã chọn.")
        const start = Date.parse(flight.departure + "T" + cmd.outbound.time + ":00+07:00")
        const expires = Date.now() + cmd.minutes * 60000
        if (
          start <= expires ||
          (cmd.inbound && Date.parse(flight.returnDate + "T" + cmd.inbound.time + ":00+07:00") <= start)
        )
          throw new BadRequestException(
            "Giờ khởi hành phải sau hạn thanh toán và chuyến về phải sau chuyến đi.",
          )
        flight.quote = cmd
        Object.assign(metadata, { expiresAt: new Date(expires).toISOString(), quotedBy: staffId })
        Object.assign(values, {
          totalAmount: String(cmd.amount),
          finalAmount: String(cmd.amount),
          paymentMethod: "vietqr",
        })
      } else if (cmd.action === "issue") {
        if (state !== "paid" || !flight.quote || row.status !== "confirmed")
          throw new ConflictException("Cần xác nhận thanh toán trước khi ghi nhận xuất vé.")
        if (!!flight.returnDate !== !!cmd.inboundCode)
          throw new BadRequestException("Nhập mã đặt chỗ cho từng chiều.")
        flight.ticket = cmd
        Object.assign(metadata, { issuedBy: staffId, issuedAt: new Date().toISOString() })
        values.status = "completed"
      } else {
        if (state !== "requested" && state !== "quoted")
          throw new ConflictException("Không thể từ chối yêu cầu này.")
        flight.reason = cmd.reason
        Object.assign(metadata, { declinedBy: staffId })
        values.status = "cancelled"
      }
      const [saved] = await tx.update(bookings).set(values).where(eq(bookings.id, id)).returning()
      return saved!
    })
    this.events?.emit("stayea.booking.updated", {
      id,
      bookingCode: updated.bookingCode,
      bookingType: "flight",
    })
    return { bookingCode: updated.bookingCode, flight: flightStatus(updated) }
  }
}
