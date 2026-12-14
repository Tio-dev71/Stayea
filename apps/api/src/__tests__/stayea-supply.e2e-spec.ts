import { stayeaPaymentTransactionsTable } from '@workspace/database'
import {
  stayeaPmsAuditLogsTable,
  stayeaPmsFolioItemsTable,
  stayeaPmsFolioPaymentsTable,
  stayeaPmsFoliosTable,
  stayeaPmsReservationsTable,
  stayeaPmsRoomsTable,
  stayeaPmsRoomTypesTable,
  fleetVehiclesTable,
  rentalHandoversTable,
  partnerInventoryTable,
  partnerOrdersTable,
  partnerProfilesTable,
  partnerServicesTable,
  stayeaAccommodationsTable,
  stayeaBookingsTable,
  stayeaPromotionsTable,
  stayeaClubProfilesTable,
  stayeaClubPointsTransactionsTable,
  stayeaExperiencesTable,
} from '@workspace/database'
import { and, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createDrizzleInstance } from '@/app/database/db.provider.js'
import { businessDate } from '@/modules/stayea/booking/service-availability.js'
import { StayeaBookingService } from '@/modules/stayea/booking/stayea-booking.service'
import { StayeaFleetService } from '@/modules/stayea/partner/stayea-fleet.service.js'
import { StayeaPartnerService } from '@/modules/stayea/partner/stayea-partner.service'
import { StayeaPaymentService } from '@/modules/stayea/payment/stayea-payment.service'
import { StayeaPmsService } from '@/modules/stayea/pms/stayea-pms.service'

const date = (day: number) => businessDate(new Date(Date.now() + day * 86_400_000))

describe('stayea daily inventory against PostgreSQL', () => {
  const id = crypto.randomUUID()
  const db = createDrizzleInstance({ connectionString: process.env.DATABASE_URL! })
  const booking = new StayeaBookingService(db)
  const partner = new StayeaPartnerService(db)
  const fleet = new StayeaFleetService(db)
  const owner = id + '-owner'
  const home = id + '-home'
  const car = id + '-car'
  const experience = id + '-tour'
  const reserve = (serviceId: string, from: number, to: number, guests = 1) =>
    booking.createBooking(id, {
      bookingType: serviceId === home ? 'stay' : 'transport',
      title: 'Catalog',
      destination: 'Phú Quốc',
      startDate: date(from),
      endDate: date(to),
      guestCount: guests,
      totalAmount: 1,
      details: serviceId === home ? { stayId: home } : { serviceId },
    })
  beforeAll(async () => {
    await db.insert(partnerProfilesTable).values({
      id: owner,
      businessName: 'QA',
      businessType: 'multi',
      userId: id,
      status: 'approved',
      phone: '0900000000',
      email: 'qa@example.test',
      contactName: 'QA',
    })
    await db.insert(partnerServicesTable).values([
      {
        id: home,
        partnerId: owner,
        title: 'Nhà nguyên căn',
        serviceType: 'stay',
        location: 'Phú Quốc',
        price: '1000000',
        unit: 'đêm',
        attributes: { maxGuests: 4 },
      },
      {
        id: car,
        partnerId: owner,
        title: 'Xe điện',
        serviceType: 'transport',
        location: 'Phú Quốc',
        price: '200000',
        unit: 'ngày',
      },
    ])
    await db.insert(stayeaExperiencesTable).values({
      id: experience,
      title: 'Tour',
      slug: experience,
      location: 'Phú Quốc',
      duration: '1 giờ',
      category: 'tour',
      price: '500000',
      imageUrl: '',
    })
  })
  afterAll(async () => {
    await db.delete(stayeaPmsAuditLogsTable).where(eq(stayeaPmsAuditLogsTable.partnerId, owner))
    await db
      .delete(stayeaPmsFolioPaymentsTable)
      .where(eq(stayeaPmsFolioPaymentsTable.partnerId, owner))
    await db.delete(stayeaPmsFolioItemsTable).where(eq(stayeaPmsFolioItemsTable.partnerId, owner))
    await db.delete(stayeaPmsFoliosTable).where(eq(stayeaPmsFoliosTable.partnerId, owner))
    await db
      .delete(stayeaPmsReservationsTable)
      .where(eq(stayeaPmsReservationsTable.partnerId, owner))
    await db.delete(stayeaPmsRoomsTable).where(eq(stayeaPmsRoomsTable.partnerId, owner))
    await db.delete(stayeaPmsRoomTypesTable).where(eq(stayeaPmsRoomTypesTable.partnerId, owner))
    await db
      .delete(stayeaPaymentTransactionsTable)
      .where(eq(stayeaPaymentTransactionsTable.userId, id))
    const ownedServices = db.select({ id: partnerServicesTable.id }).from(partnerServicesTable).where(eq(partnerServicesTable.partnerId, owner))
    const vehicles = await db.select().from(fleetVehiclesTable).where(inArray(fleetVehiclesTable.serviceId, ownedServices))
    for (const v of vehicles)
      await db.delete(rentalHandoversTable).where(eq(rentalHandoversTable.vehicleId, v.id))
    await db.delete(fleetVehiclesTable).where(inArray(fleetVehiclesTable.serviceId, ownedServices))
    await db.delete(partnerOrdersTable).where(eq(partnerOrdersTable.partnerId, owner))
    await db.delete(stayeaBookingsTable).where(eq(stayeaBookingsTable.userId, id))
    await db.delete(partnerInventoryTable).where(eq(partnerInventoryTable.partnerId, owner))
    const catalogRows = await db
      .select({ id: partnerServicesTable.id })
      .from(partnerServicesTable)
      .where(eq(partnerServicesTable.partnerId, owner))
    for (const service of catalogRows)
      await db.delete(stayeaAccommodationsTable).where(eq(stayeaAccommodationsTable.id, service.id))
    await db.delete(partnerServicesTable).where(eq(partnerServicesTable.partnerId, owner))
    await db.delete(partnerProfilesTable).where(eq(partnerProfilesTable.id, owner))
    await db.delete(stayeaExperiencesTable).where(eq(stayeaExperiencesTable.id, experience))
    await db
      .delete(stayeaClubPointsTransactionsTable)
      .where(eq(stayeaClubPointsTransactionsTable.userId, id))
    await db.delete(stayeaPromotionsTable).where(eq(stayeaPromotionsTable.id, id))
    await db.delete(stayeaClubProfilesTable).where(eq(stayeaClubProfilesTable.userId, id))
    await db.$client.end()
  })

  it('sells the last home once across concurrent connections and allows the next guest on checkout day', async () => {
    const outcomes = await Promise.allSettled([reserve(home, 3, 6), reserve(home, 4, 6)])
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1)
    expect(outcomes.find((o) => o.status === 'rejected')?.reason.getStatus()).toBe(409)
    expect((await reserve(home, 6, 7))?.totalAmount).toBe('1000000.00')
  })

  it('enforces guest capacity, closed nights, invalid dates and actual catalog identity', async () => {
    await expect(reserve(home, 10, 12, 5)).rejects.toThrow('sức chứa')
    await partner.bulkUpdateInventory(owner, {
      serviceId: home,
      dates: [{ date: date(11), isAvailable: false }],
    })
    await expect(reserve(home, 10, 12)).rejects.toThrow(date(11))
    await expect(reserve(home, -2, -1)).rejects.toThrow()
    await expect(booking.quoteSupply(home, 'stay', '2030-02-30', '2030-03-02', 1)).rejects.toThrow()
    await expect(reserve(home, 8, 8)).rejects.toThrow()
    await expect(reserve('missing', 10, 12)).rejects.toThrow()
    await expect(booking.quoteSupply(car, 'stay', date(10), date(12), 1)).rejects.toThrow()
  })

  it('charges 600,000 for one vehicle for three days and verifies a repeated notification against SePay', async () => {
    vi.stubEnv('VIETQR_ACCOUNT_NO', '292222288888')
    vi.stubEnv('VIETQR_ACCOUNT_NAME', 'CTY TNHH TOP CN VA NOI DUNG SO')
    vi.stubEnv('VIETQR_BANK_ID', 'MB')
    vi.stubEnv('SEPAY_VERIFY_WITH_API', 'true')
    vi.stubEnv('SEPAY_API_KEY', 'isolated-test-key')
    try {
      const placed = (await booking.createBooking(id, {
        bookingType: 'transport', title: 'Xe máy', destination: 'Phú Quốc',
        startDate: date(40), endDate: date(43), quantity: 1, guestCount: 2,
        paymentMethod: 'vietqr', totalAmount: 1, details: { serviceId: car },
      }))!
      expect(Number(placed.finalAmount)).toBe(600000)
      const queued = (await partner.getAdminOrders({ partnerId: owner })).find(row => row.bookingId === placed.id)!
      expect(queued).toMatchObject({ status: 'pending_admin', canPreapprove: true, paymentStatus: 'unpaid' })
      await expect(partner.adminApproveOrder(queued.id)).rejects.toThrow('chờ thanh toán')
      const decisions = await Promise.allSettled([1, 2].map(() => partner.adminApproveOrder(queued.id, { preapprove: true })))
      expect(decisions.filter(d => d.status === 'fulfilled')).toHaveLength(1)
      expect((await partner.getAdminOrders({ partnerId: owner })).find(row => row.id === queued.id)?.status).toBe('admin_approved')
      const [held] = await db.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, placed.id))
      expect(held).toMatchObject({ status: 'pending', paymentStatus: 'unpaid' })
      expect(held?.details.metadata?.expiresAt).toBe(placed.details.metadata?.expiresAt)
      await expect(partner.adminRejectOrder(queued.id, 'stale', 'pending_admin')).rejects.toThrow('thay đổi')
      const qr = new URL(placed.transfer!.qrCodeUrl)
      expect(qr.pathname).toBe('/image/MB-292222288888-compact2.png')
      expect(qr.searchParams.get('amount')).toBe('600000')
      expect(qr.searchParams.get('accountName')).toBe('CTY TNHH TOP CN VA NOI DUNG SO')
      expect(qr.searchParams.get('addInfo')).toBe('STAYEA ' + placed.bookingCode)
      const wire = {
        referenceCode: crypto.randomUUID(), accountNumber: '292222288888',
        transferType: 'in', transferAmount: 600000, content: qr.searchParams.get('addInfo'),
      }
      const receipt = {
        account_number: wire.accountNumber, reference_number: wire.referenceCode,
        amount_in: 600000, amount_out: 0, bank_brand_name: 'MBBank', transfer_type: 'in',
        transaction_content: 'MB.STAYEA' + placed.bookingCode.replaceAll('-', '') + '.FT26',
      }
      vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'success', data: [receipt] })))
      const payment = new StayeaPaymentService(db)
      await expect(payment.handleSepayWebhook({ ...wire, transferAmount: 1 })).rejects.toThrow()
      const results = await Promise.all([payment.handleSepayWebhook(wire), payment.handleSepayWebhook(wire)])
      expect(results.every(r => r.success)).toBe(true)
      const receipts = await db.select().from(stayeaPaymentTransactionsTable)
        .where(eq(stayeaPaymentTransactionsTable.bookingId, placed.id))
      expect(receipts).toHaveLength(1)
      expect((await partner.getAdminOrders({ partnerId: owner })).find(row => row.id === queued.id)).toMatchObject({
        status: 'sent_to_partner', paymentStatus: 'paid',
      })
      await expect(partner.adminRejectOrder(queued.id, 'stale', 'admin_approved')).rejects.toThrow('thay đổi')
      expect(receipts[0]?.status).toBe('success')
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('prices each rental day, routes to the fleet owner and releases a cancelled car', async () => {
    await partner.bulkUpdateInventory(owner, {
      serviceId: car,
      dates: [
        { date: date(20), totalSlots: 2, priceOverride: 300_000 },
        { date: date(21), totalSlots: 2 },
      ],
    })
    const first = await reserve(car, 20, 22)
    expect(Number(first?.finalAmount)).toBe(500_000)
    const [order] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, first!.id))
    expect(order).toMatchObject({ partnerId: owner, serviceId: car, quantity: 1 })
    await reserve(car, 21, 21)
    await expect(reserve(car, 20, 22)).rejects.toThrow(date(21))
    const days = await partner.getInventory(car, date(20), date(21))
    expect(days.map((d) => d.bookedSlots)).toEqual([1, 2])
    await expect(
      partner.bulkUpdateInventory(owner, {
        serviceId: car,
        dates: [
          { date: date(20), priceOverride: 100_000 },
          { date: date(21), totalSlots: 1 },
        ],
      }),
    ).rejects.toThrow()
    await booking.cancelBooking(id, first!.id)
    expect((await booking.quoteSupply(car, 'transport', date(20), date(22), 1)).amount).toBe(
      500_000,
    )
    await reserve(car, 20, 22)
  })

  it('preserves the house count on a price-only calendar edit and counts offline reservations before lowering capacity', async () => {
    const units = await partner.createService(owner, {
      title: 'Ba căn ven biển',
      serviceType: 'stay',
      location: 'Phú Quốc',
      price: 900_000,
      unit: 'đêm',
      attributes: { totalUnits: 3 },
    })
    const day = date(65)
    await partner.bulkUpdateInventory(owner, {
      serviceId: units.id,
      dates: [{ date: day, priceOverride: 950_000 }],
    })
    const [initial] = await partner.getInventory(units.id, day, day)
    expect(initial?.totalSlots).toBe(3)
    await db
      .update(partnerInventoryTable)
      .set({ bookedSlots: 1 })
      .where(
        and(eq(partnerInventoryTable.serviceId, units.id), eq(partnerInventoryTable.date, day)),
      )
    await booking.createBooking(id, {
      bookingType: 'stay',
      title: units.title,
      destination: units.location,
      startDate: day,
      endDate: date(66),
      totalAmount: 950_000,
      details: { stayId: units.id },
    })
    await expect(
      partner.bulkUpdateInventory(owner, {
        serviceId: units.id,
        dates: [{ date: day, totalSlots: 1 }],
      }),
    ).rejects.toThrow()
    const [visible] = await partner.getInventory(units.id, day, day)
    expect(visible).toMatchObject({ bookedSlots: 2, totalSlots: 3 })
  })

  it('releases an expired hold and its partner order, with two cron workers racing', async () => {
    const hold = (await reserve(home, 26, 27))!
    await db
      .update(stayeaBookingsTable)
      .set({
        details: {
          stayId: home,
          metadata: { expiresAt: new Date(Date.now() - 1000).toISOString() },
        },
      })
      .where(eq(stayeaBookingsTable.id, hold.id))
    await Promise.all([booking.releaseExpiredBookings(), booking.releaseExpiredBookings()])
    const [order] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, hold.id))
    expect(order?.status).toBe('cancelled')
    await reserve(home, 26, 27)
  })

  it('prices a bundled stay from inventory and protects the same house from individual bookings', async () => {
    const result = await booking.createBooking(id, {
      bookingType: 'combo',
      title: 'Combo',
      destination: 'Phú Quốc',
      startDate: date(30),
      endDate: date(32),
      totalAmount: 1,
      guestCount: 2,
      details: { stayId: home, experienceId: experience, airportTransferAddon: 'sedan_4' },
    })
    expect(Number(result?.finalAmount)).toBe((2_000_000 + 1_000_000 + 220_000) * 0.9)
    await expect(reserve(home, 31, 32)).rejects.toThrow()
  })

  it('retries a booking once and keeps a late bank transfer for reconciliation without reopening the slot', async () => {
    const payload = {
      requestId: crypto.randomUUID(),
      bookingType: 'stay' as const,
      title: 'Villa',
      destination: 'Phú Quốc',
      startDate: date(35),
      endDate: date(36),
      totalAmount: 1,
      paymentMethod: 'vietqr',
      details: { stayId: home, airportTransferAddon: 'suv_7' as const },
    }
    const [one, two] = await Promise.all([
      booking.createBooking(id, payload),
      booking.createBooking(id, payload),
    ])
    expect(one?.bookingCode).toBe(two?.bookingCode)
    expect(Number(one?.finalAmount)).toBe(1_280_000)
    await expect(booking.createBooking(id, { ...payload, endDate: date(37) })).rejects.toThrow()
    await booking.cancelBooking(id, one!.id)
    await reserve(home, 35, 36)
    const payment = new StayeaPaymentService(db)
    const wire = {
      referenceCode: crypto.randomUUID(),
      accountNumber: process.env['VIETQR_ACCOUNT_NO'] || undefined,
      transferType: 'in',
      transferAmount: 1_280_000,
      content: 'STAYEA ' + one!.bookingCode,
    }
    const responses = await Promise.all([
      payment.handleSepayWebhook(wire),
      payment.handleSepayWebhook(wire),
    ])
    expect(responses.every((r) => !r.success)).toBe(true)
    const logged = await db
      .select()
      .from(stayeaPaymentTransactionsTable)
      .where(eq(stayeaPaymentTransactionsTable.transactionRef, wire.referenceCode))
    expect(
      (await payment.listReconciliationReceipts()).some((r) => r.reference === wire.referenceCode),
    ).toBe(true)
    expect(logged).toHaveLength(1)
    expect(logged[0]?.gatewayResponse).toMatchObject({ reconciliationRequired: true })
  })

  it("keeps an unpaid approval pending and restores the customer's benefits when operations decline a fully discounted stay", async () => {
    const pending = await reserve(home, 61, 62)
    const [order] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, pending!.id))
    await expect(partner.adminApproveOrder(order!.id)).rejects.toThrow('chờ thanh toán')
    await booking.cancelBooking(id, pending!.id)
    await expect(partner.adminApproveOrder(order!.id)).rejects.toThrow()
    const voucher = ('QA-' + id).toUpperCase()
    await db
      .insert(stayeaClubProfilesTable)
      .values({ id, userId: id, cardCode: id, memberSince: date(0), pointsBalance: 2000 })
    await db.insert(stayeaPromotionsTable).values({
      id,
      code: voucher,
      title: 'QA',
      description: 'QA',
      discountType: 'fixed',
      discountValue: '100000',
      usageLimit: 1,
    })
    const draft = {
      bookingType: 'stay' as const,
      title: 'Home',
      destination: 'Phú Quốc',
      totalAmount: 1,
      startDate: date(61),
      endDate: date(62),
      paymentMethod: 'vietqr',
      voucherCode: voucher,
      pointsToRedeem: 1500,
      details: { stayId: home },
    }
    const covered = await booking.createBooking(id, draft)
    expect(covered).toMatchObject({
      pointsUsed: 900,
      paymentStatus: 'paid',
      status: 'confirmed',
      transfer: undefined,
    })
    const [linked] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, covered!.id))
    await partner.adminRejectOrder(linked!.id, 'Mất điện')
    await expect(partner.adminRejectOrder(linked!.id)).rejects.toThrow()
    const [member] = await db
      .select()
      .from(stayeaClubProfilesTable)
      .where(eq(stayeaClubProfilesTable.userId, id))
    expect(member?.pointsBalance).toBe(2000)
    const [promo] = await db
      .select()
      .from(stayeaPromotionsTable)
      .where(eq(stayeaPromotionsTable.id, id))
    expect(promo?.usedCount).toBe(0)
    await expect(
      booking.createBooking(id, { ...draft, voucherCode: 'MISSING-' + id }),
    ).rejects.toThrow('Mã ưu đãi')
    await reserve(home, 61, 62)
  })

  it('quotes a long residential stay across rate changes and blocks a newly listed scooter before verification', async () => {
    await partner.bulkUpdateInventory(owner, {
      serviceId: home,
      dates: [{ date: date(155), priceOverride: 500_000 }],
    })
    expect((await booking.quoteSupply(home, 'stay', date(150), date(550), 2)).amount).toBe(
      399_500_000,
    )
    const scooter = await partner.createService(owner, {
      title: 'Xe mới',
      serviceType: 'transport',
      location: 'Phú Quốc',
      price: 200_000,
      unit: 'ngày',
    })
    await expect(booking.quoteSupply(scooter.id, 'transport', date(5), date(6), 1)).rejects.toThrow(
      'không còn đủ',
    )
    await partner.updateService(owner, scooter.id, { attributes: { totalUnits: 3 } })
    await expect(booking.quoteSupply(scooter.id, 'transport', date(5), date(6), 1)).rejects.toThrow(
      'không còn đủ',
    )
  })

  it('checks insured supply, owner, signed handover, payment on return, and maintenance before resale', async () => {
    const today = businessDate()
    const plate = '68A' + id.replaceAll('-', '').slice(0, 8)
    const input = {
      plate,
      registrationReference: 'QA-registration',
      insuranceUntil: date(8),
      maintenance: false,
    }
    const vehicle = (await fleet.save(owner, car, input))!
    await expect(booking.quoteSupply(car, 'transport', today, today, 1)).rejects.toThrow()
    await fleet.verify(
      owner,
      vehicle.id,
      'qa-reviewer',
      input.registrationReference,
      input.insuranceUntil,
    )
    await expect(fleet.list('wrong-owner', car)).rejects.toThrow()
    await expect(booking.quoteSupply(car, 'transport', date(10), date(11), 1)).rejects.toThrow()
    await partner.adminUpdatePartnerStatus(owner, {
      status: 'approved',
      rentalCommissionPerDay: 50_000,
    })
    const payload = {
      bookingType: 'transport' as const,
      title: 'Xe',
      destination: 'Phú Quốc',
      startDate: today,
      endDate: date(2),
      paymentMethod: 'checkin',
      totalAmount: 1,
      details: { serviceId: car },
    }
    const hold = (await booking.createBooking(id, payload))!
    const [order] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, hold.id))
    expect(Number(order?.commissionAmount)).toBe(
      50_000 * ((Date.parse(date(2)) - Date.parse(today)) / 86_400_000),
    )
    expect(Number(order?.partnerPayoutAmount)).toBe(0)
    await partner.partnerRespondOrder(owner, order!.id, { action: 'accept' })
    const handoff = {
      vehicleId: vehicle.id,
      contractReference: 'HD-01',
      pickupLocation: 'Sân bay',
      driverChecked: true,
    }
    await expect(
      fleet.handover(owner, id, order!.id, { ...handoff, driverChecked: false }),
    ).rejects.toThrow()
    const attempts = await Promise.all([
      fleet.handover(owner, id, order!.id, handoff),
      fleet.handover(owner, id, order!.id, handoff),
    ])
    expect(attempts[0]?.handedOverAt).toEqual(attempts[1]?.handedOverAt)
    await expect(fleet.save(owner, car, { ...input, maintenance: true })).rejects.toThrow()
    await expect(
      fleet.receive(owner, order!.id, {
        note: 'Trầy gương',
        maintenance: true,
        cashCollected: false,
      }),
    ).rejects.toThrow()
    await fleet.receive(owner, order!.id, {
      note: 'Trầy gương',
      maintenance: true,
      cashCollected: true,
    })
    expect((await fleet.list(owner, car))[0]?.status).toBe('maintenance')
    await expect(booking.quoteSupply(car, 'transport', date(3), date(4), 1)).rejects.toThrow()
    await fleet.save(owner, car, input)
    expect((await booking.quoteSupply(car, 'transport', date(3), date(4), 1)).amount).toBe(200_000)
  })

  it('holds three dated vehicles once and settles only after the third vehicle returns', async () => {
    const serviceId = id + '-rental-group'
    const today = businessDate()
    await db.insert(partnerServicesTable).values({
      id: serviceId, partnerId: owner, title: 'Thuê xe nhóm', serviceType: 'transport',
      location: 'Phú Quốc', price: '200000', unit: 'ngày'.normalize('NFD'), attributes: { totalUnits: 3 },
    })
    const vehicles = []
    for (let i = 0; i < 3; i++) {
      const registration = 'QA-group-' + i
      const vehicle = (await fleet.save(owner, serviceId, { plate: 'GX' + id.slice(0, 8) + i,
        registrationReference: registration, insuranceUntil: date(20), maintenance: false }))!
      await fleet.verify(owner, vehicle.id, id, registration, date(20))
      vehicles.push(vehicle.id)
    }
    const payload = { bookingType: 'transport' as const, title: 'Xe nhóm', destination: 'Phú Quốc',
      startDate: today, endDate: date(1), quantity: 3, totalAmount: 600000, paymentMethod: 'checkin',
      details: { serviceId, expectedBaseAmount: 600000 } }
    const attempts = await Promise.allSettled([booking.createBooking(id, payload), booking.createBooking(id, payload)])
    expect(attempts.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    const [order] = await db.select().from(partnerOrdersTable).where(eq(partnerOrdersTable.serviceId, serviceId))
    expect(order?.quantity).toBe(3)
    await expect(partner.deleteService(owner, serviceId)).rejects.toThrow('còn đơn')
    expect(Number(order?.commissionAmount)).toBe(3 * 50_000)
    await partner.partnerRespondOrder(owner, order!.id, {action: 'accept'})
    for (const vehicleId of vehicles) {
      await fleet.handover(owner, id, order!.id, {vehicleId, contractReference: 'HD', pickupLocation: 'Bến tàu', driverChecked: true})
    }
    const ret = (vehicleId: string, maintenance: boolean, cashCollected: boolean) =>
      fleet.receive(owner, order!.id, {vehicleId, maintenance, cashCollected, note: 'Kiểm tra khi trả'})
    await ret(vehicles[0]!, true, false)
    await ret(vehicles[0]!, true, false)
    await ret(vehicles[1]!, false, false)
    await expect(ret(vehicles[2]!, false, false)).rejects.toThrow()
    expect((await fleet.openOrderHandovers(owner, serviceId)).filter(h => !h.returnedAt)).toHaveLength(1)
    await expect(partner.deleteService(owner, serviceId)).rejects.toThrow('chưa trả')
    // The third customer keeps the vehicle overnight past its scheduled return.
    await db.update(partnerOrdersTable).set({ startDate: date(-2), endDate: date(-1) }).where(eq(partnerOrdersTable.id, order!.id))
    await expect(booking.quoteSupply(serviceId, 'transport', date(3), date(4), 1, 2)).rejects.toThrow()
    expect((await booking.quoteSupply(serviceId, 'transport', date(3), date(4), 1)).amount).toBe(200000)
    await ret(vehicles[2]!, false, true)
    expect((await db.select().from(partnerOrdersTable).where(eq(partnerOrdersTable.id, order!.id)))[0]?.status).toBe('completed')
    await expect(booking.quoteSupply(serviceId, 'transport', date(3), date(4), 1, 3)).rejects.toThrow()
    expect((await booking.quoteSupply(serviceId, 'transport', date(3), date(4), 1, 2)).amount).toBe(400000)
    await partner.deleteService(owner, serviceId)
    expect(await db.select().from(rentalHandoversTable).where(eq(rentalHandoversTable.orderId, order!.id))).toHaveLength(3)
    expect((await partner.getPartnerOrders(owner)).some(o => o.id === order!.id)).toBe(true)
  })

  it('accepts one on-time bank receipt on concurrent delivery and queues the second bank transfer', async () => {
    const placed = await booking.createBooking(id, {
      bookingType: 'stay',
      title: 'Home',
      destination: 'Phú Quốc',
      startDate: date(70),
      endDate: date(71),
      totalAmount: 1,
      paymentMethod: 'vietqr',
      details: { stayId: home },
    })
    const payment = new StayeaPaymentService(db)
    const wire = {
      referenceCode: crypto.randomUUID(),
      accountNumber: process.env['VIETQR_ACCOUNT_NO'] || undefined,
      transferType: 'in',
      transferAmount: Number(placed!.finalAmount),
      content: placed!.bookingCode.replaceAll('-', ''),
    }
    const results = await Promise.all([
      payment.handleSepayWebhook(wire),
      payment.handleSepayWebhook(wire),
    ])
    expect(results.every((r) => r.success)).toBe(true)
    const duplicate = { ...wire, referenceCode: crypto.randomUUID() }
    expect((await payment.handleSepayWebhook(duplicate)).success).toBe(false)
    const [order] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, placed!.id))
    expect(order?.status).toBe('sent_to_partner')
    const awarded = await db
      .select()
      .from(stayeaClubPointsTransactionsTable)
      .where(eq(stayeaClubPointsTransactionsTable.bookingId, placed!.id))
    expect(awarded).toHaveLength(1)
  })
  it('serializes reception and online checkout for the last physical homestay room', async () => {
    const pms = new StayeaPmsService(db)
    const rt = (await pms.createRoomType(owner, {
      name: 'Double',
      code: 'DBL',
      basePrice: 1_000_000,
      serviceId: home,
    }))!
    const room = (await pms.createRoom(owner, { roomNumber: '101', roomTypeId: rt.id }))!
    const walkIn = {
      roomTypeId: rt.id,
      roomId: room.id,
      guestName: 'Khách OTA',
      guestPhone: '0900000000',
      expectedCheckIn: date(40) + 'T14:00:00+07:00',
      expectedCheckOut: date(42) + 'T12:00:00+07:00',
      roomRate: 1_000_000,
    }
    const results = await Promise.allSettled([
      pms.createReservation(owner, walkIn, 'Lễ tân'),
      reserve(home, 40, 42),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.find((r) => r.status === 'rejected')?.reason.getStatus()).toBe(409)
    expect((await booking.quoteSupply(home, 'stay', date(42), date(43), 1)).amount).toBe(1_000_000)
    await db
      .update(stayeaPmsRoomsTable)
      .set({ status: 'maintenance' })
      .where(eq(stayeaPmsRoomsTable.id, room.id))
    await expect(reserve(home, 42, 43)).rejects.toThrow()
  })
  it('keeps pay-at-property lodging unpaid until checkout, records one folio and collects the balance once', async () => {
    const pms = new StayeaPmsService(db)
    const roomType = await pms.createRoomType(owner, {
      name: 'Studio',
      code: 'ST',
      basePrice: 1_000_000,
      serviceId: home,
    })
    const room = await pms.createRoom(owner, { roomNumber: '102', roomTypeId: roomType!.id })
    const placed = await booking.createBooking(id, {
      bookingType: 'stay',
      title: 'Home',
      destination: 'Phú Quốc',
      startDate: businessDate(),
      endDate: date(2),
      totalAmount: 1,
      paymentMethod: 'checkin',
      details: { stayId: home },
    })
    const [order] = await db
      .select()
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, placed!.id))
    await partner.partnerRespondOrder(owner, order!.id, { action: 'accept' })
    const [a, b] = await Promise.all([
      pms.getOrCreateOrderFolio(owner, order!.id),
      pms.getOrCreateOrderFolio(owner, order!.id),
    ])
    expect(a.folio.id).toBe(b.folio.id)
    expect(a.reservation.status).toBe('confirmed')
    expect(Number(a.folio.remainingBalance)).toBe(Number(placed!.finalAmount))
    await pms.checkIn(owner, a.reservation.id, { roomId: room!.id }, 'Lễ tân')
    await expect(booking.cancelBooking(id, placed!.id)).rejects.toThrow()
    await expect(
      pms.checkOut(owner, a.reservation.id, { paymentAmount: 1 }, 'Lễ tân'),
    ).rejects.toThrow()
    const outcomes = await Promise.allSettled(
      [1, 2].map(() =>
        pms.checkOut(
          owner,
          a.reservation.id,
          { paymentAmount: Number(placed!.finalAmount) },
          'Lễ tân',
        ),
      ),
    )
    expect(outcomes.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const final = await pms.getFolio(owner, a.reservation.id)
    expect(final.payments).toHaveLength(1)
    const [closed] = await db
      .select()
      .from(stayeaBookingsTable)
      .where(eq(stayeaBookingsTable.id, placed!.id))
    expect(closed).toMatchObject({ status: 'completed', paymentStatus: 'paid' })
  })

  it('shows the booked vehicle cover after archival and ignores stale cancelled approvals', async () => {
    const listing = await partner.createService(owner, {
      title: 'Xe điện', serviceType: 'transport', location: 'Phú Quốc', price: 200000, unit: 'ngày',
      images: ['/api/uploads/evo.png', '/api/uploads/second.png'],
    })
    const vehicle = (await fleet.save(owner, listing.id, {
      plate: 'EV' + id.slice(0, 8), registrationReference: 'QA-EVO', insuranceUntil: date(40), maintenance: false,
    }))!
    await fleet.verify(owner, vehicle.id, id, 'QA-EVO', date(40))
    const placed = (await reserve(listing.id, 4, 5))!
    const queue = await partner.getAdminOrders({ partnerId: owner, status: 'pending_admin' })
    const order = queue.find(row => row.bookingId === placed.id)!
    expect(order.serviceImages[0]).toBe('/api/uploads/evo.png')
    await expect(partner.adminDeleteService(listing.id)).rejects.toThrow('còn đơn')
    await db.update(stayeaBookingsTable).set({ status: 'cancelled' }).where(eq(stayeaBookingsTable.id, placed.id))
    expect((await partner.getAdminOrders({ partnerId: owner, status: 'pending_admin' })).some(o => o.id === order.id)).toBe(false)
    await expect(partner.adminDeleteService(listing.id)).resolves.toMatchObject({ success: true })
    const history = await booking.findUserBookings(id, { limit: 100 })
    expect(history.items.find(row => row.id === placed.id)?.imageUrl).toBe('/api/uploads/evo.png')
    expect((await booking.findUserBookings(id + '-other', {})).items).toHaveLength(0)
    await expect(partner.adminRejectOrder(order.id)).resolves.toMatchObject({ status: 'cancelled' })
    await expect(partner.adminUpdateServiceStatus(listing.id, { status: 'active' })).rejects.toThrow()
  })

  it('removes hidden accommodation from the public catalog and restores it on approval', async () => {
    const listing = await partner.createService(owner, {
      title: 'Nhà thử nghiệm', serviceType: 'stay', location: 'Phú Quốc', price: 400000, unit: 'đêm',
      images: ['/api/uploads/home.png'],
    })
    const catalog = () => db.select().from(stayeaAccommodationsTable).where(eq(stayeaAccommodationsTable.id, listing.id))
    await partner.adminUpdateServiceStatus(listing.id, { status: 'inactive' })
    expect(await catalog()).toHaveLength(0)
    await partner.adminUpdateServiceStatus(listing.id, { status: 'active' })
    expect((await catalog())[0]?.imageUrl).toBe('/api/uploads/home.png')
    await partner.adminDeleteService(listing.id)
    expect(await catalog()).toHaveLength(0)
  })

  it('archives a fleet without deleting vehicles, supports retry and safely re-registers a plate', async () => {
    const listing = await partner.createService(owner, {
      title: 'Honda Wave', serviceType: 'transport', location: 'Phú Quốc', price: 150000, unit: 'ngày',
    })
    const vehicle = {
      plate: 'QA' + id.slice(0, 8), registrationReference: 'test', insuranceUntil: date(60), maintenance: false,
    }
    const old = (await fleet.save(owner, listing.id, vehicle))!
    try {
      await fleet.verify(owner, old.id, id, vehicle.registrationReference, vehicle.insuranceUntil)
      await expect(partner.deleteService('wrong', listing.id)).rejects.toThrow('quyền xóa')
      await expect(fleet.save(owner, car, vehicle)).rejects.toThrow('dịch vụ khác')
      expect((await fleet.list(owner, listing.id))).toHaveLength(1)
      const retry = await Promise.all([partner.deleteService(owner, listing.id), partner.deleteService(owner, listing.id)])
      expect(retry.every(result => result.success)).toBe(true)
      expect((await partner.getPartnerServices(owner)).some(s => s.id === listing.id)).toBe(false)
      expect((await partner.getAllActiveServices({ partnerId: owner })).some(s => s.id === listing.id)).toBe(false)
      expect((await fleet.reviewList(owner)).some(v => v.id === old.id)).toBe(false)
      expect(await partner.getInventory(listing.id)).toEqual([])
      await expect(booking.quoteSupply(listing.id, 'transport', date(1), date(2), 1)).rejects.toThrow('chưa mở bán')
      await expect(partner.updateService(owner, listing.id, { status: 'active' })).rejects.toThrow()
      await expect(partner.adminUpdateServiceStatus(listing.id, { status: 'active' })).rejects.toThrow()
      await expect(fleet.save(owner, listing.id, vehicle)).rejects.toThrow()
      const restored = await fleet.save(owner, car, vehicle)
      expect(restored).toMatchObject({ id: old.id, serviceId: car, verifiedAt: null })
    } finally {
      await db.delete(fleetVehiclesTable).where(eq(fleetVehiclesTable.id, old.id))
    }
  })

  it('keeps paused listings editable and removes archived listings from the synchronized catalog', async () => {
    const listing = await partner.createService(owner, {
      title: 'Nhà thử', serviceType: 'stay', location: 'Phú Quốc', price: 500000, unit: 'đêm',
    })
    await partner.updateService(owner, listing.id, { status: 'inactive' })
    expect((await partner.getPartnerServices(owner)).find(s => s.id === listing.id)?.status).toBe('inactive')
    await partner.updateService(owner, listing.id, { status: 'active' })
    const catalog = () => db.select().from(stayeaAccommodationsTable).where(eq(stayeaAccommodationsTable.id, listing.id))
    expect(await catalog()).toHaveLength(1)
    await db.update(partnerInventoryTable).set({ bookedSlots: 1 }).where(eq(partnerInventoryTable.serviceId, listing.id))
    await expect(partner.deleteService(owner, listing.id)).rejects.toThrow('lịch đã đặt')
    expect(await catalog()).toHaveLength(1)
    await db.update(partnerInventoryTable).set({ bookedSlots: 0 }).where(eq(partnerInventoryTable.serviceId, listing.id))
    await partner.deleteService(owner, listing.id)
    await partner.syncServiceToCatalog(listing)
    expect(await catalog()).toHaveLength(0)
  })

  it('serializes a new reservation and deletion of the same service', async () => {
    const listing = await partner.createService(owner, {
      title: 'Xe đưa đón', serviceType: 'transport', location: 'Phú Quốc', price: 200000, unit: 'chuyến',
    })
    const results = await Promise.allSettled([
      reserve(listing.id, 2, 2), partner.deleteService(owner, listing.id),
    ])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect((await partner.getPartnerServices(owner)).some(s => s.id === listing.id)).toBe(results[0].status === 'fulfilled')
  })

})
