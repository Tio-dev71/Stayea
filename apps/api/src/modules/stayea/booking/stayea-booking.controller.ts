import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
} from "@nestjs/common"
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger"
import { Throttle } from "@nestjs/throttler"

import { Public } from "@/shared-kernel/infrastructure/decorators/public.decorator"
import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { UseEnvelope } from "@/shared-kernel/infrastructure/decorators/use-envelope.decorator"

import {
  BookingQueryDto,
  CreateBookingDto,
  TransportQuoteDto,
  UpdateBookingStatusDto,
} from "@/modules/stayea/booking/dtos/booking.dto"
import { StayeaBookingService } from "@/modules/stayea/booking/stayea-booking.service"

@ApiTags("Stayea - Bookings")
@Controller("stayea/bookings")
@ApiBearerAuth()
export class StayeaBookingController {
  constructor(private readonly bookingService: StayeaBookingService) {}

  @Public()
  @Get("availability")
  quoteSupply(@Query("id") id: string, @Query("kind") kind: "stay" | "transport", @Query("start") start: string, @Query("end") end: string, @Query("guests") guests: string, @Query("quantity") quantity?: string) {
    return this.bookingService.quoteSupply(id, kind, start, end, Number(guests), quantity === undefined ? 1 : Number(quantity))
  }

  @Public()
  @Get("transport/routes")
  @ApiOperation({ summary: "Get Phú Quốc transport zones, vehicle classes, and fixed route fares" })
  getTransportRoutes() {
    return this.bookingService.getTransportRoutes()
  }

  @Public()
  @Post("transport/quote")
  @ApiOperation({ summary: "Calculate transparent route-based transport fare quote" })
  quoteTransport(@Body() dto: TransportQuoteDto) {
    return this.bookingService.quoteTransport(dto)
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post("lookup")
  async lookupByContact(@Body() body: { code?: string; contact?: string }) {
    return this.bookingService.lookupPublicBooking(
      typeof body?.code === "string" ? body.code : "",
      typeof body?.contact === "string" ? body.contact : "",
    )
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Get("lookup")
  @ApiOperation({ summary: "Public booking / E-Ticket lookup using booking code + contact phone/email" })
  async lookupPublicBooking(
    @Query("code") code: string,
    @Query("contact") contact: string
  ) {
    return this.bookingService.lookupPublicBooking(code, contact)
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post()
  @ApiOperation({ summary: "Create a new booking (stay, flight, tour, combo)" })
  async create(
    @Request() req: { user?: { id?: string } },
    @Body() dto: CreateBookingDto
  ) {
    const userId = req.user?.id || (dto.details?.contactInfo?.email
      ? `guest_${dto.details.contactInfo.email.toLowerCase().replaceAll(/[^a-z0-9]/g, '_')}`
      : `guest_${dto.requestId || crypto.randomUUID()}`)
    return this.bookingService.createBooking(userId, dto)
  }

  @Get()
  @UseEnvelope()
  @ApiOperation({ summary: "Get current user booking history" })
  async findUserBookings(
    @Request() req: { user: { id: string; email?: string } },
    @Query() query: BookingQueryDto
  ) {
    return this.bookingService.findUserBookings(req.user.id, query, req.user.email)
  }

  @Get("admin/all")
  @Roles("ADMIN")
  @UseEnvelope()
  @ApiOperation({ summary: "Get all bookings across platform (Admin only)" })
  async findAllBookingsForAdmin(
    @Query() query: BookingQueryDto & { search?: string }
  ) {
    return this.bookingService.findAllBookingsForAdmin(query)
  }

  @Get("admin/analytics/revenue")
  @Roles("ADMIN")
  @UseEnvelope()
  @ApiOperation({ summary: "Get real-time revenue analytics & daily trends (Admin only)" })
  async getRevenueAnalytics(@Query("days") days?: string) {
    const daysNum = days ? Number.parseInt(days, 10) : 7
    return this.bookingService.getRevenueAnalytics(daysNum)
  }

  @Get("admin/:idOrCode")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Get any booking details (Admin only)" })
  async findOneForAdmin(@Param("idOrCode") idOrCode: string) {
    return this.bookingService.findBookingByIdForAdmin(idOrCode)
  }

  @Get(":idOrCode")
  @ApiOperation({ summary: "Get booking details by ID or bookingCode" })
  async findOne(
    @Request() req: { user: { id: string } },
    @Param("idOrCode") idOrCode: string
  ) {
    return this.bookingService.findBookingById(req.user.id, idOrCode)
  }

  @Patch(":id/cancel")
  @ApiOperation({ summary: "Cancel booking by ID" })
  async cancel(
    @Request() req: { user: { id: string } },
    @Param("id") id: string
  ) {
    return this.bookingService.cancelBooking(req.user.id, id)
  }

  @Patch(":id/status")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Update booking status (Admin only)" })
  async updateStatus(
    @Param("id") id: string,
    @Body() dto: UpdateBookingStatusDto
  ) {
    return this.bookingService.updateStatus(id, dto.status)
  }
}
