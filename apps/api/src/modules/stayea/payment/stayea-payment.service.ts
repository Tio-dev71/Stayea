import { verifySepayReceipt } from "./sepay-receipt.js"
import { bookingTransfer, isExpiredHold } from "./booking-transfer.js"
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common"
import { EventEmitter2 } from "@nestjs/event-emitter"
import {
  partnerOrdersTable,
  partnerPayoutRequestsTable,
  partnerProfilesTable,
  stayeaBookingsTable,
  stayeaClubProfilesTable,
  stayeaClubPointsTransactionsTable,
  stayeaPaymentMethodsTable,
  stayeaPaymentTransactionsTable,
} from "@workspace/database"
import crypto from "node:crypto"
import dayjs from "dayjs"
import { and, desc, eq, inArray, ne, notInArray, or, sql } from "drizzle-orm"

import { DB_TOKEN } from "@/app/database/db.port"
import { ErrorCode } from "@/shared-kernel/infrastructure/enums/error-code"
import { StayeaNotificationService } from "@/modules/stayea/notification/stayea-notification.service"

import type { DrizzleDb } from "@/app/database/db.port"
import type {
  AdminUpdatePayoutStatusDto,
  CheckoutBookingDto,
  CreatePaymentMethodDto,
  InitiatePaymentDto,
  PaymentWebhookDto,
  RequestPayoutDto,
  ResolveReconciliationDto,
} from "@/modules/stayea/payment/dtos/payment.dto"

@Injectable()
export class StayeaPaymentService {
  private readonly logger = new Logger(StayeaPaymentService.name)

  constructor(
    @Inject(DB_TOKEN) private readonly db: DrizzleDb,
    @Optional() private readonly notificationService?: StayeaNotificationService,
    @Optional() private readonly eventEmitter?: EventEmitter2
  ) { }

  /**
   * Get all user saved payment methods
   */
  async getPaymentMethods(userId: string) {
    return this.db
      .select()
      .from(stayeaPaymentMethodsTable)
      .where(eq(stayeaPaymentMethodsTable.userId, userId))
      .orderBy(desc(stayeaPaymentMethodsTable.isDefault))
  }

  /**
   * Add a new payment method (PCI-DSS safe: rejects raw credit/debit card PANs; supports bank/wallet only)
   */
  async addPaymentMethod(userId: string, dto: CreatePaymentMethodDto) {
    const details = dto.details ?? {}
    const rawCard = details.cardNumber?.replaceAll(/\s+/g, "") || ""
    if (
      (String(dto.type) === "credit_card" || String(dto.type) === "debit_card") &&
      rawCard.length > 4
    ) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message:
          "STAYEA không thu thập số thẻ tín dụng trực tiếp vì tiêu chuẩn bảo mật PCI-DSS. Vui lòng thanh toán qua SePay VietQR hoặc lưu tài khoản ngân hàng.",
      })
    }

    const maskedCard = rawCard.length === 4 ? `•••• ${rawCard}` : undefined
    const rawAcc = details.accountNumber?.replaceAll(/\s+/g, "") || ""
    const maskedAcc = rawAcc.length >= 4 ? `•••• ${rawAcc.slice(-4)}` : undefined
    const rawPhone = details.phoneNumber?.replaceAll(/\s+/g, "") || ""
    const maskedPhone = rawPhone.length >= 4 ? `•••• ${rawPhone.slice(-4)}` : undefined

    const runInsert = async (tx: DrizzleDb) => {
      if (dto.isDefault) {
        await tx
          .update(stayeaPaymentMethodsTable)
          .set({ isDefault: false })
          .where(eq(stayeaPaymentMethodsTable.userId, userId))
      }

      const [created] = await tx
        .insert(stayeaPaymentMethodsTable)
        .values({
          id: `pm-${crypto.randomUUID()}`,
          userId,
          type: dto.type,
          brand: dto.brand.toLowerCase(),
          title: dto.title,
          isDefault: dto.isDefault ?? false,
          details: {
            cardHolder: details.cardHolder,
            cardNumberMasked: maskedCard,
            expDate: details.expDate,
            bankName: details.bankName,
            accountNumberMasked: maskedAcc,
            walletProvider: details.walletProvider,
            phoneNumberMasked: maskedPhone,
          },
        })
        .returning()

      return created
    }

    if (typeof (this.db as any).transaction === "function") {
      return this.db.transaction(async (tx) => runInsert(tx as unknown as DrizzleDb))
    }
    return runInsert(this.db)
  }

  /**
   * Delete payment method
   */
  async deletePaymentMethod(userId: string, id: string) {
    const [deleted] = await this.db
      .delete(stayeaPaymentMethodsTable)
      .where(
        and(
          eq(stayeaPaymentMethodsTable.userId, userId),
          eq(stayeaPaymentMethodsTable.id, id)
        )
      )
      .returning()

    if (!deleted) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Payment method ${id} not found`,
      })
    }

    return { success: true, id: deleted.id }
  }

  /**
   * Set default payment method
   */
  async setDefaultPaymentMethod(userId: string, id: string) {
    await this.db
      .update(stayeaPaymentMethodsTable)
      .set({ isDefault: false })
      .where(eq(stayeaPaymentMethodsTable.userId, userId))

    const [updated] = await this.db
      .update(stayeaPaymentMethodsTable)
      .set({ isDefault: true, updatedAt: new Date() })
      .where(
        and(
          eq(stayeaPaymentMethodsTable.userId, userId),
          eq(stayeaPaymentMethodsTable.id, id)
        )
      )
      .returning()

    if (!updated) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Payment method ${id} not found`,
      })
    }

    return updated
  }

  /**
   * Initiate Real Payment Flow (VietQR, PayOS, VNPay, MoMo)
   */
  async listReconciliationReceipts() {
    return this.db.select({
      id: stayeaPaymentTransactionsTable.id,
      reference: stayeaPaymentTransactionsTable.transactionRef,
      amount: stayeaPaymentTransactionsTable.amount,
      expected: stayeaBookingsTable.finalAmount,
      bookingCode: stayeaBookingsTable.bookingCode,
      receivedAt: stayeaPaymentTransactionsTable.createdAt,
    }).from(stayeaPaymentTransactionsTable)
      .innerJoin(stayeaBookingsTable, eq(stayeaBookingsTable.id, stayeaPaymentTransactionsTable.bookingId))
      .where(and(eq(stayeaPaymentTransactionsTable.status, "pending"),
        sql`${stayeaPaymentTransactionsTable.gatewayResponse}->>'reconciliationRequired' = 'true'`))
      .orderBy(desc(stayeaPaymentTransactionsTable.createdAt)).limit(100)
  }

  async resolveReconciliationReceipt(
    transactionId: string,
    adminUserId: string,
    dto: ResolveReconciliationDto
  ) {
    const [existing] = await this.db
      .select()
      .from(stayeaPaymentTransactionsTable)
      .where(
        and(
          eq(stayeaPaymentTransactionsTable.id, transactionId),
          eq(stayeaPaymentTransactionsTable.status, "pending"),
          sql`${stayeaPaymentTransactionsTable.gatewayResponse}->>'reconciliationRequired' = 'true'`
        )
      )
      .limit(1)

    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: "Không tìm thấy giao dịch cần đối soát hoặc giao dịch đã được xử lý.",
      })
    }

    const nextStatus =
      dto.resolution === "refunded"
        ? "refunded"
        : dto.resolution === "applied"
          ? "success"
          : "failed"

    const runResolve = async (tx: DrizzleDb) => {
      const [updated] = await tx
        .update(stayeaPaymentTransactionsTable)
        .set({
          status: nextStatus,
          gatewayResponse: {
            ...(existing.gatewayResponse || {}),
            reconciliationRequired: false,
            reconciliationResolved: true,
            reconciliationResolution: dto.resolution,
            reconciliationNote: dto.note?.trim() || null,
            reconciliationResolvedBy: adminUserId,
            reconciliationResolvedAt: new Date().toISOString(),
          },
        })
        .where(
          and(
            eq(stayeaPaymentTransactionsTable.id, existing.id),
            eq(stayeaPaymentTransactionsTable.status, "pending")
          )
        )
        .returning()

      if (!updated) {
        throw new NotFoundException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: "Giao dịch đối soát đã được xử lý trước đó.",
        })
      }

      // When Admin applies a reconciled receipt, atomically confirm the booking & dispatch partner order
      if (dto.resolution === "applied" && updated.bookingId) {
        await tx
          .update(stayeaBookingsTable)
          .set({
            status: "confirmed",
            paymentStatus: "paid",
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(stayeaBookingsTable.id, updated.bookingId),
              ne(stayeaBookingsTable.paymentStatus, "paid")
            )
          )

        await tx
          .update(partnerOrdersTable)
          .set({
            status: "sent_to_partner",
            updatedAt: new Date(),
            adminNotes: `Đã đối soát và áp dụng thanh toán thủ công bởi Admin (${dto.note?.trim() || "không ghi chú"})`,
          })
          .where(
            and(
              eq(partnerOrdersTable.bookingId, updated.bookingId),
              inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved"])
            )
          )
      }

      return updated
    }

    const updated =
      typeof (this.db as any).transaction === "function"
        ? await this.db.transaction(async (tx) => runResolve(tx as unknown as DrizzleDb))
        : await runResolve(this.db)

    this.eventEmitter?.emit("stayea.payment.updated", {
      transactionId: updated.id,
      bookingId: updated.bookingId,
      userId: updated.userId,
      status: updated.status,
      reconciliationResolved: true,
    })

    return {
      success: true,
      id: updated.id,
      status: updated.status,
      resolution: dto.resolution,
    }
  }

  async initiatePayment(userId: string, dto: InitiatePaymentDto) {
    const [booking] = await this.db
      .select()
      .from(stayeaBookingsTable)
      .where(
        and(
          eq(stayeaBookingsTable.userId, userId),
          eq(stayeaBookingsTable.id, dto.bookingId)
        )
      )
      .limit(1)

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking ${dto.bookingId} not found`,
      })
    }

    if (booking.paymentStatus === "paid") {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Đơn đặt này đã được thanh toán thành công",
      })
    }

    if (isExpiredHold(booking) || ["completed", "cancelled", "refunded"].includes(booking.status) ||
        booking.paymentMethod === "checkin" || booking.paymentStatus === "refunded" || Number(booking.finalAmount) <= 0) {
      throw new BadRequestException("Đơn không còn đủ điều kiện thanh toán chuyển khoản.")
    }

    const amount = Number(booking.finalAmount)
    const randomSuffix = Math.floor(100_000 + Math.random() * 900_000)
    const transactionRef = `TX-${dayjs().format("YYYYMMDD")}-${randomSuffix}`
    const gateway = dto.gatewayProvider ?? "vietqr"

    const { qrCodeUrl, paymentInstructions } = bookingTransfer(booking.bookingCode, amount)

    // Insert pending payment transaction
    const [transaction] = await this.db
      .insert(stayeaPaymentTransactionsTable)
      .values({
        id: `tx-${crypto.randomUUID()}`,
        bookingId: booking.id,
        userId,
        amount: booking.finalAmount,
        currency: booking.currency,
        paymentMethod: gateway,
        status: "pending",
        transactionRef,
        gatewayResponse: {
          gateway,
          qrCodeUrl,
          bankAccount: paymentInstructions,
          transferContent: paymentInstructions.transferContent,
          returnUrl: dto.returnUrl,
          cancelUrl: dto.cancelUrl,
          initiatedAt: new Date().toISOString(),
        },
      })
      .returning()

    return {
      success: true,
      transactionRef,
      bookingCode: booking.bookingCode,
      amount,
      currency: booking.currency,
      gateway,
      qrCodeUrl,
      paymentInstructions,
      transaction,
    }
  }

  /**
   * Handle Webhook Notification from Payment Gateway (with Mandatory HMAC Verification & Idempotency)
   */
  async handlePaymentWebhook(dto: PaymentWebhookDto, signatureHeader?: string) {
    const configuredSecret = process.env["PAYMENT_WEBHOOK_SECRET"]
    const webhookSecret =
      configuredSecret ||
      (process.env["NODE_ENV"] === "production" ? "" : "stayea-webhook-secret-key-2026")

    if (!webhookSecret) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: "Chưa cấu hình PAYMENT_WEBHOOK_SECRET trên máy chủ",
      })
    }

    // 1. Mandatory HMAC Signature Verification (SEC-002: no bypass in any mode)
    const signature = signatureHeader || dto.signature
    if (!signature || signature === "skip_dev_check") {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: "Thiếu chữ ký Webhook hợp lệ (Missing or Invalid HMAC Signature)",
      })
    }

    const dataToSign = `${dto.orderCode}|${dto.amount}|${dto.status}`
    const computedHash = crypto
      .createHmac("sha256", webhookSecret)
      .update(dataToSign)
      .digest("hex")

    const sigBuffer = Buffer.from(signature)
    const compBuffer = Buffer.from(computedHash)

    if (
      sigBuffer.length !== compBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, compBuffer)
    ) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: "Chữ ký Webhook không hợp lệ (Invalid HMAC Signature)",
      })
    }

    // 2. Lookup booking by bookingCode (support bank descriptions like "STAYEA STA-202611-1001", "STAYEA_STA-202611-1001", or "STA-202611-1001")
    const rawOrderCode = dto.orderCode.trim()
    const cleanOrderCode = rawOrderCode.replace(/^STAYEA[\s_-]*/i, "")

    const [booking] = await this.db
      .select()
      .from(stayeaBookingsTable)
      .where(
        or(
          eq(stayeaBookingsTable.bookingCode, rawOrderCode),
          eq(stayeaBookingsTable.bookingCode, cleanOrderCode),
          eq(stayeaBookingsTable.id, rawOrderCode)
        )
      )
      .limit(1)

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking code ${dto.orderCode} not found`,
      })
    }

    if (booking.bookingType === "flight" && booking.details.metadata?.flight) {
      throw new BadRequestException("Đơn phòng vé chỉ nhận xác nhận chuyển khoản qua SePay.")
    }

    // 3. Idempotency Check: if already paid, return early to avoid duplicate loyalty credits
    if (booking.paymentStatus === "paid") {
      return {
        success: true,
        replayed: true,
        message: "Đơn đặt đã được xác nhận thanh toán trước đó",
        bookingCode: booking.bookingCode,
      }
    }

    // 4. Atomic database transaction to update booking, log transaction and grant loyalty points
    const result = await this.db.transaction(async (tx) => {
      const [current] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, booking.id)).limit(1).for("update")
      if (current?.paymentStatus === "paid") return { success: true, replayed: true, bookingCode: booking.bookingCode }
      const expiresAt = (current?.details?.metadata as { expiresAt?: string })?.expiresAt
      if (!current || !["pending", "confirmed"].includes(current.status) ||
        (current.status === "pending" && expiresAt && Date.parse(expiresAt) <= Date.now())) {
        throw new BadRequestException("Đơn đã hết hạn hoặc bị hủy. Khoản chuyển cần được đối soát.")
      }
      const isPaid = dto.status === "PAID"

      // Update or create payment transaction log
      await tx.insert(stayeaPaymentTransactionsTable).values({
        id: `tx-${crypto.randomUUID()}`,
        bookingId: booking.id,
        userId: booking.userId,
        amount: dto.amount.toString(),
        currency: booking.currency,
        paymentMethod: dto.gateway ?? "webhook",
        status: isPaid ? "success" : "failed",
        transactionRef: dto.transactionRef,
        gatewayResponse: {
          webhookReceivedAt: new Date().toISOString(),
          gatewayStatus: dto.status,
          amount: dto.amount,
        },
      })

      if (!isPaid) {
        return {
          success: false,
          message: `Thanh toán không thành công (Status: ${dto.status})`,
          bookingCode: booking.bookingCode,
        }
      }

      if (booking.status === "cancelled" || booking.status === "refunded") {
        throw new BadRequestException({
          code: ErrorCode.BAD_REQUEST,
          message: `Đơn đặt ${booking.bookingCode} đã bị hủy hoặc hoàn tiền`,
        })
      }

      const expectedAmount = Number(booking.finalAmount || 0)
      if (Number(dto.amount) < expectedAmount) {
        throw new BadRequestException({
          code: ErrorCode.BAD_REQUEST,
          message: `Số tiền thanh toán (${dto.amount}) nhỏ hơn giá trị đơn hàng (${expectedAmount})`,
        })
      }

      // Update booking to paid & confirmed atomically (only if not yet paid)
      const [updatedBooking] = await tx
        .update(stayeaBookingsTable)
        .set({
          paymentStatus: "paid",
          status: "confirmed",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(stayeaBookingsTable.id, booking.id),
            ne(stayeaBookingsTable.paymentStatus, "paid")
          )
        )
        .returning()

      if (!updatedBooking) {
        return {
          success: true,
          replayed: true,
          message: "Đơn đặt đã được xác nhận thanh toán trước đó",
          bookingCode: booking.bookingCode,
        }
      }

      // Automatically dispatch partner order to partner upon successful payment
      await tx
        .update(partnerOrdersTable)
        .set({
          status: "sent_to_partner",
          updatedAt: new Date(),
        })
        .where(and(eq(partnerOrdersTable.bookingId, booking.id), inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved"])))

      // Award loyalty points
      let awardedPoints = 0
      if (booking.pointsEarned && booking.pointsEarned > 0) {
        awardedPoints = booking.pointsEarned
        const [clubProfile] = await tx
          .select()
          .from(stayeaClubProfilesTable)
          .where(eq(stayeaClubProfilesTable.userId, booking.userId))
          .limit(1)

        if (clubProfile) {
          await tx
            .update(stayeaClubProfilesTable)
            .set({
              pointsBalance: sql`${stayeaClubProfilesTable.pointsBalance} + ${awardedPoints}`,
              updatedAt: new Date(),
            })
            .where(eq(stayeaClubProfilesTable.userId, booking.userId))

          await tx.insert(stayeaClubPointsTransactionsTable).values({
            id: `ptx-${crypto.randomUUID()}`,
            userId: booking.userId,
            points: awardedPoints,
            type: "earned",
            title: `Tích điểm thanh toán: ${booking.title}`,
            description: `Thanh toán thành công ${Number(booking.finalAmount).toLocaleString("vi-VN")} VND`,
            bookingId: booking.id,
          })
        }
      }

      // Award CTV / Referral commission points to referrer if booking used a valid referralCode
      await this.awardReferralCommission(tx, booking)

      return {
        success: true,
        replayed: false,
        booking: updatedBooking,
        awardedPoints,
        message: "Thanh toán thành công và đã cập nhật trạng thái đơn đặt",
      }
    })

    if (result.success && !result.replayed && result.booking) {
      this.dispatchNotifications(result.booking, dto.gateway || "VietQR").catch((err) => {
        this.logger.warn(`Failed to dispatch booking notification: ${err.message}`)
      })
    }

    return result
  }

  /**
   * Handle Webhook Notification from SePay (Automated VietQR MBBank Payment Processing)
   */
  async handleSepayWebhook(payload: any, authHeader?: string) {
    const configuredApiKey = (process.env["SEPAY_API_KEY"] || "")
      .trim()
      .replace(/^(Apikey|Bearer)\s+/i, "")
      .trim()
    if (process.env["NODE_ENV"] === "production" && !configuredApiKey) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: "SEPAY_API_KEY chưa được cấu hình trên môi trường production",
      })
    }
    if (process.env.SEPAY_VERIFY_WITH_API === "true") {
      if (payload?.transferType === "out" || (typeof payload?.content === "string" && !/STAYEA/i.test(payload.content))) {
        return { success: true, ignored: true }
      }
      payload = await verifySepayReceipt(payload, configuredApiKey)
    } else if (configuredApiKey) {
      const cleanToken = (authHeader || "")
        .trim()
        .replace(/^(Apikey|Bearer)\s+/i, "")
        .trim()
      const tokenBuf = Buffer.from(cleanToken)
      const keyBuf = Buffer.from(configuredApiKey)
      if (
        tokenBuf.length !== keyBuf.length ||
        !crypto.timingSafeEqual(tokenBuf, keyBuf)
      ) {
        throw new UnauthorizedException({
          code: ErrorCode.UNAUTHORIZED,
          message: "SePay API Key không hợp lệ (Unauthorized SePay Webhook)",
        })
      }
    }

    const transferType = String(payload?.transferType || "").toLowerCase()
    const transferAmount = Number(payload?.transferAmount || payload?.amount || 0)
    // 2. Filter out outgoing transactions (chỉ xử lý tiền vào)
    if (transferType === "out") {
      return {
        success: true,
        ignored: true,
        message: "Giao dịch chuyển tiền ra - bỏ qua xử lý đơn đặt",
      }
    }

    if (transferType !== "in" || !Number.isSafeInteger(transferAmount) || transferAmount <= 0) {
      throw new BadRequestException("Thông tin tiền vào không hợp lệ.")
    }

    // 2b. Ensure transfer arrived in the configured Stayea collection account
    const expectedAccount = (process.env["VIETQR_ACCOUNT_NO"] || "").replace(/[\s.-]/g, "")
    const incomingAccount = String(payload?.accountNumber || "").replace(/[\s.-]/g, "")
    if (expectedAccount && incomingAccount !== expectedAccount) {
      this.logger.warn(
        `[SePay Webhook] Ignored transfer for mismatched/missing account=${incomingAccount || "missing"} (expected=${expectedAccount})`
      )
      return {
        success: true,
        ignored: true,
        message: "Giao dịch thuộc tài khoản ngân hàng khác - bỏ qua xử lý đơn đặt",
      }
    }

    const rawContent = `${payload?.content || ""} ${payload?.description || ""} ${payload?.code || ""}`.trim()

    // 3. Extract Booking Code candidates from transfer content
    // Matches 16-hex codes (STA-YYYYMM-XXXXXXXXXXXXXXXX) even when bank refs like FT26... are concatenated directly,
    // plus legacy 4-digit codes (STA-YYYYMM-1234).
    const candidates: string[] = []
    const hexMatch = rawContent.match(/STA[-_\s]?(\d{6})[-_\s]?([0-9A-F]{16})/i)
    if (hexMatch?.[1] && hexMatch[2]) {
      candidates.push(`STA-${hexMatch[1]}-${hexMatch[2].toUpperCase()}`)
    }
    const legacyMatch = rawContent.match(/STA[-_\s]?(\d{6})[-_\s]?(\d{4})(?!\d)/i)
    if (legacyMatch?.[1] && legacyMatch[2]) {
      const legacyCode = `STA-${legacyMatch[1]}-${legacyMatch[2]}`
      if (!candidates.includes(legacyCode)) candidates.push(legacyCode)
    }
    if (candidates.length === 0) {
      const simpleMatch = rawContent.match(/STA[-_\s]?([A-Z0-9-]+)/i)
      if (simpleMatch?.[1]) {
        candidates.push(`STA-${simpleMatch[1].trim().replace(/^STA[-_]?/i, "").toUpperCase()}`)
      }
    }

    // 4. Lookup booking in stayeaBookingsTable
    let booking: any = null
    if (candidates.length > 0) {
      const [found] = await this.db
        .select()
        .from(stayeaBookingsTable)
        .where(
          or(
            inArray(stayeaBookingsTable.bookingCode, candidates),
            inArray(stayeaBookingsTable.id, candidates)
          )
        )
        .limit(1)
      booking = found
    }

    if (!booking) {
      this.logger.warn(`[SePay Webhook] No matching booking found for content: "${rawContent}"`)
      return {
        success: true,
        ignored: true,
        matched: false,
        message: `Không tìm thấy đơn đặt phòng cho nội dung giao dịch: "${rawContent}"`,
      }
    }

    const transactionRef = String(payload.referenceCode || payload.id || "").trim()
    if (!transactionRef) throw new BadRequestException("Thiếu mã giao dịch ngân hàng.")
    const result = await this.db.transaction(async tx => {
      const [current] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, booking.id)).limit(1).for("update")
      if (!current) throw new NotFoundException("Không tìm thấy đơn.")
      const [prior] = await tx.select().from(stayeaPaymentTransactionsTable).where(eq(stayeaPaymentTransactionsTable.transactionRef, transactionRef)).limit(1)
      if (prior) {
        if (prior.bookingId !== current.id || Number(prior.amount) !== transferAmount) throw new BadRequestException("Mã giao dịch không khớp đơn hoặc số tiền.")
        return { success: prior.status === "success", replayed: true, bookingCode: current.bookingCode }
      }
      const expired = isExpiredHold(current)
      if (expired || current.paymentMethod === "awaiting_quote" || current.paymentMethod === "checkin" || !["pending", "confirmed"].includes(current.status) || current.paymentStatus === "paid" || transferAmount !== Number(current.finalAmount)) {
        const message = "Khoản chuyển cần đối soát do số tiền hoặc trạng thái đơn không khớp."
        await tx.insert(stayeaPaymentTransactionsTable).values({
          id: `tx-${crypto.randomUUID()}`, bookingId: current.id, userId: current.userId, amount: String(transferAmount),
          currency: current.currency, paymentMethod: "sepay_vietqr", status: "pending", transactionRef,
          gatewayResponse: { reconciliationRequired: true, expectedAmount: current.finalAmount, bookingStatus: current.status, expired, receivedAt: new Date().toISOString() },
        })
        return { success: false, replayed: false, message, bookingCode: current.bookingCode }
      }
      // Insert payment transaction record
      await tx.insert(stayeaPaymentTransactionsTable).values({
        id: `tx-${crypto.randomUUID()}`,
        bookingId: booking.id,
        userId: booking.userId,
        amount: transferAmount > 0 ? transferAmount.toString() : booking.finalAmount,
        currency: booking.currency || "VND",
        paymentMethod: "sepay_vietqr",
        status: "success",
        transactionRef,
        gatewayResponse: {
          webhookReceivedAt: new Date().toISOString(),
          gateway: payload.gateway || "MBBank",
          accountNumber: payload.accountNumber,
          transferAmount,
          content: payload.content,
          referenceCode: payload.referenceCode,
        },
      })

      // Update booking to paid & confirmed atomically
      const [updatedBooking] = await tx
        .update(stayeaBookingsTable)
        .set({
          paymentStatus: "paid",
          status: "confirmed",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(stayeaBookingsTable.id, booking.id),
            ne(stayeaBookingsTable.paymentStatus, "paid")
          )
        )
        .returning()

      if (!updatedBooking) {
        return {
          success: true,
          replayed: true,
          message: "Đơn đặt chỗ đã được xác nhận thanh toán trước đó",
          bookingCode: booking.bookingCode,
        }
      }

      // Automatically dispatch or update partner order to sent_to_partner
      await tx
        .update(partnerOrdersTable)
        .set({
          status: "sent_to_partner",
          customerNote: sql`COALESCE(${partnerOrdersTable.customerNote}, ${((booking.details as any)?.contactInfo?.note || "")})`,
          updatedAt: new Date(),
        })
        .where(and(eq(partnerOrdersTable.bookingId, booking.id), inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved"])))

      // Award loyalty points
      let awardedPoints = 0
      if (booking.pointsEarned && booking.pointsEarned > 0) {
        awardedPoints = booking.pointsEarned
        const [clubProfile] = await tx
          .select()
          .from(stayeaClubProfilesTable)
          .where(eq(stayeaClubProfilesTable.userId, booking.userId))
          .limit(1)

        if (clubProfile) {
          await tx
            .update(stayeaClubProfilesTable)
            .set({
              pointsBalance: sql`${stayeaClubProfilesTable.pointsBalance} + ${awardedPoints}`,
              updatedAt: new Date(),
            })
            .where(eq(stayeaClubProfilesTable.userId, booking.userId))

          await tx.insert(stayeaClubPointsTransactionsTable).values({
            id: `ptx-${crypto.randomUUID()}`,
            userId: booking.userId,
            points: awardedPoints,
            type: "earned",
            title: `Tích điểm thanh toán SePay: ${booking.title}`,
            description: `Thanh toán thành công ${Number(booking.finalAmount).toLocaleString("vi-VN")} VND qua SePay/VietQR`,
            bookingId: booking.id,
          })
        }
      }

      await this.awardReferralCommission(tx, booking)

      return {
        success: true,
        replayed: false,
        booking: updatedBooking,
        awardedPoints,
        message: `Thanh toán SePay thành công cho đơn đặt phòng ${booking.bookingCode}`,
      }
    })

    if (result.success && !result.replayed && result.booking) {
      this.dispatchNotifications(result.booking, "SePay VietQR").catch((err) => {
        this.logger.warn(`Failed to dispatch booking notification: ${err.message}`)
      })
      this.eventEmitter?.emit("stayea.payment.updated", {
        bookingId: result.booking.id,
        bookingCode: result.booking.bookingCode,
        userId: result.booking.userId,
        status: result.booking.status,
        paymentStatus: result.booking.paymentStatus,
        gateway: "sepay_vietqr",
      })
    } else if (!result.success && !result.replayed) {
      this.eventEmitter?.emit("stayea.payment.updated", {
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        userId: booking.userId,
        reconciliationRequired: true,
        gateway: "sepay_vietqr",
      })
    }

    return result
  }

  /**
   * Sandbox Payment Checkout Simulation (with Transaction & Idempotency)
   */
  async processCheckout(userId: string, dto: CheckoutBookingDto) {
    if (process.env["NODE_ENV"] === "production") {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: "Sandbox checkout bị vô hiệu hóa trên môi trường Production",
      })
    }

    const [booking] = await this.db
      .select()
      .from(stayeaBookingsTable)
      .where(
        and(
          eq(stayeaBookingsTable.userId, userId),
          eq(stayeaBookingsTable.id, dto.bookingId)
        )
      )
      .limit(1)

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking ${dto.bookingId} not found`,
      })
    }

    if (booking.status === "cancelled" || booking.status === "refunded") {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: `Không thể thanh toán đơn đặt ở trạng thái ${booking.status}`,
      })
    }

    if (booking.paymentStatus === "paid") {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Đơn đặt này đã được thanh toán",
      })
    }

    const result = await this.db.transaction(async (tx) => {
      const randomSuffix = Math.floor(100_000 + Math.random() * 900_000)
      const transactionRef = `TX-${dayjs().format("YYYYMMDD")}-${randomSuffix}`

      const [transaction] = await tx
        .insert(stayeaPaymentTransactionsTable)
        .values({
          id: `tx-${crypto.randomUUID()}`,
          bookingId: booking.id,
          userId,
          amount: booking.finalAmount,
          currency: booking.currency,
          paymentMethod: dto.paymentMethodType ?? booking.paymentMethod ?? "credit_card",
          status: "success",
          transactionRef,
          gatewayResponse: {
            gateway: "stayea-sandbox-pay",
            authorizedAt: new Date().toISOString(),
            paymentMethodId: dto.paymentMethodId ?? null,
          },
        })
        .returning()

      const [updatedBooking] = await tx
        .update(stayeaBookingsTable)
        .set({
          paymentStatus: "paid",
          status: "confirmed",
          updatedAt: new Date(),
        })
        .where(eq(stayeaBookingsTable.id, booking.id))
        .returning()

      // Automatically dispatch partner order to partner upon successful payment
      await tx
        .update(partnerOrdersTable)
        .set({
          status: "sent_to_partner",
          updatedAt: new Date(),
        })
        .where(and(eq(partnerOrdersTable.bookingId, booking.id), inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved"])))

      let awardedPoints = 0
      if (booking.pointsEarned && booking.pointsEarned > 0) {
        awardedPoints = booking.pointsEarned
        const [clubProfile] = await tx
          .select()
          .from(stayeaClubProfilesTable)
          .where(eq(stayeaClubProfilesTable.userId, userId))
          .limit(1)

        if (clubProfile) {
          await tx
            .update(stayeaClubProfilesTable)
            .set({
              pointsBalance: sql`${stayeaClubProfilesTable.pointsBalance} + ${awardedPoints}`,
              updatedAt: new Date(),
            })
            .where(eq(stayeaClubProfilesTable.userId, userId))

          await tx.insert(stayeaClubPointsTransactionsTable).values({
            id: `ptx-${crypto.randomUUID()}`,
            userId,
            points: awardedPoints,
            type: "earned",
            title: `Tích điểm thanh toán: ${booking.title}`,
            description: `Thanh toán thành công ${Number(booking.finalAmount).toLocaleString("vi-VN")} VND`,
            bookingId: booking.id,
          })
        }
      }

      return {
        success: true,
        transactionRef,
        transaction,
        booking: updatedBooking,
        awardedPoints,
      }
    })

    if (result.success && result.booking) {
      this.dispatchNotifications(result.booking, dto.paymentMethodId || "VietQR").catch((err) => {
        this.logger.warn(`Failed to dispatch booking notification: ${err.message}`)
      })
    }

    return result
  }

  // ---------------------------------------------------------------------------
  // Partner Settlement & Payout Engine
  // ---------------------------------------------------------------------------

  /**
   * Request a new partner payout withdrawal
   */
  async requestPartnerPayout(
    userId: string,
    dto: RequestPayoutDto,
    partnerId?: string,
    userRoles?: string[]
  ) {
    const isAdmin = Array.isArray(userRoles) && userRoles.includes("ADMIN")
    let partner: typeof partnerProfilesTable.$inferSelect | undefined

    if (partnerId) {
      const [found] = await this.db
        .select()
        .from(partnerProfilesTable)
        .where(eq(partnerProfilesTable.id, partnerId))
        .limit(1)
      if (found && !isAdmin && found.userId !== userId) {
        throw new ForbiddenException({
          code: ErrorCode.FORBIDDEN,
          message: "Bạn không có quyền gửi yêu cầu quyết toán cho đối tác khác",
        })
      }
      partner = found
    }

    if (!partner && userId) {
      const [found] = await this.db
        .select()
        .from(partnerProfilesTable)
        .where(eq(partnerProfilesTable.userId, userId))
        .limit(1)
      partner = found
    }

    if (!partner) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: "Bạn chưa có hồ sơ đối tác STAYEA để yêu cầu quyết toán",
      })
    }

    const bankName = dto.bankName || partner.bankName
    const bankAccount = dto.bankAccount || partner.bankAccount
    const bankAccountHolder = dto.bankAccountHolder || partner.bankAccountHolder

    if (!bankName || !bankAccount || !bankAccountHolder) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Vui lòng cập nhật đầy đủ thông tin tài khoản ngân hàng nhận tiền trước khi yêu cầu quyết toán",
      })
    }

    if (dto.amount < 100_000) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Số tiền yêu cầu quyết toán tối thiểu là 100,000 VND",
      })
    }

    if (!Number.isSafeInteger(dto.amount) || dto.amount < 100_000) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Số tiền yêu cầu quyết toán phải là số nguyên tối thiểu 100,000 VND",
      })
    }

    const executePayout = async (tx: DrizzleDb) => {
      // Serialize concurrent payout requests per partner to prevent double-withdrawal under READ COMMITTED
      if (typeof (tx as any).execute === "function") {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${`payout:${partner.id}`}, 0))`
        )
      }

      // Calculate cleared balance strictly from completed orders (aligned with overview)
      const completedOrders = await tx
        .select()
        .from(partnerOrdersTable)
        .where(
          and(
            eq(partnerOrdersTable.partnerId, partner.id),
            eq(partnerOrdersTable.status, "completed")
          )
        )

      const totalEarned = completedOrders.reduce(
        (sum, o) => sum + Number(o.partnerPayoutAmount || 0),
        0
      )

      const existingPayouts = await tx
        .select()
        .from(partnerPayoutRequestsTable)
        .where(
          and(
            eq(partnerPayoutRequestsTable.partnerId, partner.id),
            inArray(partnerPayoutRequestsTable.status, [
              "pending",
              "approved",
              "processing",
              "paid",
            ])
          )
        )

      const totalPayouts = existingPayouts.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0
      )

      const availableBalance = Math.max(0, totalEarned - totalPayouts)

      if (dto.amount > availableBalance) {
        throw new BadRequestException({
          code: ErrorCode.BAD_REQUEST,
          message: `Số dư khả dụng (${availableBalance.toLocaleString("vi-VN")} VND) không đủ để yêu cầu rút ${dto.amount.toLocaleString("vi-VN")} VND`,
        })
      }

      const payoutCode = `PAY-${dayjs().format("YYYYMM")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`

      const [payoutRequest] = await tx
        .insert(partnerPayoutRequestsTable)
        .values({
          id: `pay-${crypto.randomUUID()}`,
          payoutCode,
          partnerId: partner.id,
          amount: dto.amount.toString(),
          currency: "VND",
          bankName,
          bankAccount,
          bankAccountHolder,
          status: "pending",
        })
        .returning()

      return {
        success: true,
        message: "Yêu cầu quyết toán đã được gửi tới Ban quản trị STAYEA",
        payoutRequest,
        availableBalance: availableBalance - dto.amount,
      }
    }

    if (typeof (this.db as any).transaction === "function") {
      return this.db.transaction(async (tx) => executePayout(tx as unknown as DrizzleDb))
    }
    return executePayout(this.db)
  }

  /**
   * Get partner settlement overview (available balance, total earned, payout history)
   */
  async getPartnerPayoutOverview(
    userId?: string,
    partnerId?: string,
    userRoles?: string[]
  ) {
    const isAdmin = Array.isArray(userRoles) && userRoles.includes("ADMIN")
    let partner: typeof partnerProfilesTable.$inferSelect | undefined

    if (partnerId) {
      const [found] = await this.db
        .select()
        .from(partnerProfilesTable)
        .where(eq(partnerProfilesTable.id, partnerId))
        .limit(1)
      if (found && !isAdmin && userId && found.userId !== userId) {
        throw new ForbiddenException({
          code: ErrorCode.FORBIDDEN,
          message: "Bạn không có quyền xem đối soát của đối tác khác",
        })
      }
      partner = found
    }

    if (!partner && userId) {
      const [found] = await this.db
        .select()
        .from(partnerProfilesTable)
        .where(eq(partnerProfilesTable.userId, userId))
        .limit(1)
      partner = found
    }

    if (!partner) {
      return {
        partner: null,
        availableBalance: 0,
        totalEarned: 0,
        inProgressEarned: 0,
        totalWithdrawn: 0,
        payoutRequests: [],
      }
    }

    const partnerOrders = await this.db
      .select()
      .from(partnerOrdersTable)
      .where(
        and(
          eq(partnerOrdersTable.partnerId, partner.id),
          inArray(partnerOrdersTable.status, [
            "completed",
            "partner_accepted",
            "in_progress",
          ])
        )
      )

    const completedEarned = partnerOrders
      .filter((o) => o.status === "completed")
      .reduce((sum, o) => sum + Number(o.partnerPayoutAmount || 0), 0)

    const inProgressEarned = partnerOrders
      .filter((o) => o.status === "partner_accepted" || o.status === "in_progress")
      .reduce((sum, o) => sum + Number(o.partnerPayoutAmount || 0), 0)

    const totalEarned = completedEarned + inProgressEarned

    const payoutRequests = await this.db
      .select()
      .from(partnerPayoutRequestsTable)
      .where(eq(partnerPayoutRequestsTable.partnerId, partner.id))
      .orderBy(desc(partnerPayoutRequestsTable.createdAt))

    const totalWithdrawnOrPending = payoutRequests
      .filter((p) => ["pending", "approved", "processing", "paid"].includes(p.status))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0)

    const availableBalance = Math.max(0, completedEarned - totalWithdrawnOrPending)

    return {
      partner,
      availableBalance,
      totalEarned,
      completedEarned,
      inProgressEarned,
      totalWithdrawn: totalWithdrawnOrPending,
      payoutRequests,
    }
  }

  /**
   * List all partner payout requests for Admin review
   */
  async getAllPayoutsForAdmin(
    status?: "pending" | "approved" | "processing" | "paid" | "rejected"
  ) {
    const query = this.db
      .select({
        id: partnerPayoutRequestsTable.id,
        payoutCode: partnerPayoutRequestsTable.payoutCode,
        partnerId: partnerPayoutRequestsTable.partnerId,
        amount: partnerPayoutRequestsTable.amount,
        currency: partnerPayoutRequestsTable.currency,
        bankName: partnerPayoutRequestsTable.bankName,
        bankAccount: partnerPayoutRequestsTable.bankAccount,
        bankAccountHolder: partnerPayoutRequestsTable.bankAccountHolder,
        status: partnerPayoutRequestsTable.status,
        adminNotes: partnerPayoutRequestsTable.adminNotes,
        transactionRef: partnerPayoutRequestsTable.transactionRef,
        requestedAt: partnerPayoutRequestsTable.requestedAt,
        processedAt: partnerPayoutRequestsTable.processedAt,
        createdAt: partnerPayoutRequestsTable.createdAt,
        partnerBusinessName: partnerProfilesTable.businessName,
        partnerContactName: partnerProfilesTable.contactName,
        partnerPhone: partnerProfilesTable.phone,
      })
      .from(partnerPayoutRequestsTable)
      .leftJoin(
        partnerProfilesTable,
        eq(partnerPayoutRequestsTable.partnerId, partnerProfilesTable.id)
      )
      .orderBy(desc(partnerPayoutRequestsTable.createdAt))

    if (status) {
      return query.where(eq(partnerPayoutRequestsTable.status, status))
    }
    return query
  }

  /**
   * Admin updates payout status (e.g. approve, mark paid, reject)
   */
  async updatePayoutStatus(id: string, dto: AdminUpdatePayoutStatusDto) {
    const runUpdate = async (tx: DrizzleDb) => {
      const existingQuery = tx
        .select()
        .from(partnerPayoutRequestsTable)
        .where(eq(partnerPayoutRequestsTable.id, id))
        .limit(1)
      const [existing] =
        typeof (existingQuery as any).for === "function"
          ? await (existingQuery as any).for("update")
          : await existingQuery

      if (!existing) {
        throw new NotFoundException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: `Không tìm thấy yêu cầu quyết toán ${id}`,
        })
      }

      if (existing.status === "paid" || existing.status === "rejected") {
        throw new BadRequestException({
          code: ErrorCode.BAD_REQUEST,
          message: `Yêu cầu quyết toán đã ở trạng thái cuối (${existing.status}), không thể thay đổi`,
        })
      }

      const [updated] = await tx
        .update(partnerPayoutRequestsTable)
        .set({
          status: dto.status,
          adminNotes: dto.adminNotes ?? existing.adminNotes,
          transactionRef: dto.transactionRef ?? existing.transactionRef,
          processedAt: ["paid", "rejected"].includes(dto.status)
            ? new Date()
            : existing.processedAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(partnerPayoutRequestsTable.id, id),
            notInArray(partnerPayoutRequestsTable.status, ["paid", "rejected"])
          )
        )
        .returning()

      if (!updated) {
        throw new BadRequestException({
          code: ErrorCode.BAD_REQUEST,
          message: "Yêu cầu quyết toán đã được xử lý trước đó.",
        })
      }

      return updated
    }

    const updated =
      typeof (this.db as any).transaction === "function"
        ? await this.db.transaction(async (tx) => runUpdate(tx as unknown as DrizzleDb))
        : await runUpdate(this.db)

    if (this.notificationService && updated) {
      this.notificationService
        .sendPayoutStatusNotification({
          partnerId: updated.partnerId,
          partnerName: `Đối tác ${updated.partnerId}`,
          payoutId: updated.id,
          amount: updated.amount,
          bankName: updated.bankName,
          bankAccount: updated.bankAccount,
          status: updated.status as any,
          rejectionReason: updated.adminNotes ?? undefined,
        })
        .catch(() => { })
    }

    return updated
  }

  /**
   * Helper to dispatch booking confirmation voucher and partner order alert
   */
  private async dispatchNotifications(booking: any, paymentMethod: string) {
    // Flight payments still need manual ticket issuance. No generic service voucher.
    if (!this.notificationService || booking.bookingType === "flight") return
    try {
      const details = booking.details || {}
      const contactInfo = details.contactInfo || {}
      const customerName = contactInfo.fullName || booking.contactName || details.contactName || "Quý khách"
      const customerEmail = contactInfo.email || booking.contactEmail || details.contactEmail || "guest@stayea.com"
      const customerPhone = contactInfo.phone || booking.contactPhone || details.contactPhone || ""
      const startDate = booking.startDate || (booking.checkIn ? new Date(booking.checkIn).toLocaleDateString("vi-VN") : "Linh hoạt")
      const endDate = booking.endDate || (booking.checkOut ? new Date(booking.checkOut).toLocaleDateString("vi-VN") : undefined)

      await this.notificationService.sendBookingConfirmation({
        bookingCode: booking.bookingCode,
        serviceTitle: booking.title || "Dịch vụ nghỉ dưỡng / trải nghiệm STAYEA",
        serviceType: booking.bookingType || "stay",
        customerName,
        customerEmail,
        customerUserId: booking.userId,
        customerPhone,
        startDate,
        endDate,
        totalAmount: booking.finalAmount || booking.totalAmount,
        paymentMethod,
        transactionId: booking.paymentTransactionId || booking.bookingCode,
      })

      const [order] = await this.db
        .select()
        .from(partnerOrdersTable)
        .where(
          and(
            eq(partnerOrdersTable.bookingId, booking.id),
            inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved", "sent_to_partner"])
          )
        )
        .limit(1)

      if (order && order.partnerId) {
        const [partner] = await this.db
          .select()
          .from(partnerProfilesTable)
          .where(eq(partnerProfilesTable.id, order.partnerId))
          .limit(1)

        if (partner) {
          await this.notificationService.sendPartnerOrderAlert({
            partnerId: partner.id,
            partnerName: partner.businessName || partner.contactName,
            partnerEmail: partner.email,
            serviceTitle: booking.title || "Dịch vụ đối tác STAYEA",
            bookingCode: booking.bookingCode,
            startDate,
            endDate,
            customerName,
            customerPhone,
            estimatedPayout: order.partnerPayoutAmount,
          })
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to dispatch notifications: ${err.message}`)
    }
  }

  /**
   * Credit CTV / Referral bonus points when a referred booking completes payment
   */
  private async awardReferralCommission(tx: any, booking: any) {
    const refOwnerId = (booking.details as any)?.referralOwnerUserId
    const refPoints = Number((booking.details as any)?.referralCommissionPoints || 0)
    if (!refOwnerId || refOwnerId === booking.userId || refPoints <= 0) {
      return
    }

    const [refProfile] = await tx
      .select()
      .from(stayeaClubProfilesTable)
      .where(eq(stayeaClubProfilesTable.userId, refOwnerId))
      .limit(1)

    if (!refProfile) return

    await tx
      .update(stayeaClubProfilesTable)
      .set({
        pointsBalance: sql`${stayeaClubProfilesTable.pointsBalance} + ${refPoints}`,
        updatedAt: new Date(),
      })
      .where(eq(stayeaClubProfilesTable.userId, refOwnerId))

    await tx.insert(stayeaClubPointsTransactionsTable).values({
      id: `ptx-${crypto.randomUUID()}`,
      userId: refOwnerId,
      points: refPoints,
      type: "bonus",
      title: `Hoa hồng CTV giới thiệu đơn ${booking.bookingCode}`,
      description: `+${refPoints} điểm (${(refPoints * 1000).toLocaleString("vi-VN")} VND) từ đơn "${booking.title}"`,
      bookingId: booking.id,
    })
  }
}
