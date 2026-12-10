import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger"
import { Type } from "class-transformer"
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsInt,
  Max,
  IsUUID,
  IsOptional,
  IsString,
  Min,
} from "class-validator"
import type {
  TransportTripType,
  TransportVehicleClass,
  TransportZoneId,
} from "@/modules/stayea/booking/transport-pricing"

export class CreateBookingDto {
  @IsOptional()
  @IsUUID()
  requestId?: string

  @ApiProperty({
    enum: ["stay", "flight", "experience", "package", "combo", "transport"],
    example: "stay",
  })
  @IsEnum(["stay", "flight", "experience", "package", "combo", "transport"])
  @IsNotEmpty()
  bookingType: "stay" | "flight" | "experience" | "package" | "combo" | "transport"

  @ApiProperty({ example: "Premier Village Phu Quoc Resort - Eden Bay Villa" })
  @IsString()
  @IsNotEmpty()
  title: string

  @ApiProperty({ example: "Mũi Ông Đội, An Thới, Phú Quốc" })
  @IsString()
  @IsNotEmpty()
  destination: string

  @ApiProperty({ example: "2026-11-10" })
  @IsString()
  @IsNotEmpty()
  startDate: string

  @ApiProperty({ example: "2026-11-14" })
  @IsString()
  @IsNotEmpty()
  endDate: string

  @ApiPropertyOptional({ example: 2, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  guestCount?: number = 1

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  quantity?: number

  @ApiProperty({ example: 8_500_000 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalAmount: number

  @ApiPropertyOptional({ example: "STAYEA10AIR" })
  @IsOptional()
  @IsString()
  voucherCode?: string

  @ApiPropertyOptional({ example: 500, description: "Points to redeem for discount (1 point = 1,000 VND)" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pointsToRedeem?: number

  @ApiPropertyOptional({ example: "credit_card" })
  @IsOptional()
  @IsString()
  paymentMethod?: string

  @ApiPropertyOptional({
    description: "Detailed service metadata (roomType, flightSegments, guestList, contactInfo)",
  })
  @IsOptional()
  details?: {
    expectedBaseAmount?: number
    stayId?: string
    roomType?: string
    ratePlan?: string
    ratePlanId?: string
    adultCount?: number
    childCount?: number
    childAges?: number[]
    childSurcharges?: number
    nightCount?: number
    flightId?: string
    flightNumber?: string
    seatClass?: string
    experienceId?: string
    packageId?: string
    serviceId?: string
    referralCode?: string
    airportTransferAddon?: "sedan_4" | "suv_7" | null
    transportQuote?: {
      pickupZone?: TransportZoneId
      dropoffZone?: TransportZoneId
      vehicleType?: TransportVehicleClass
      tripType?: TransportTripType
      pickupTime?: string
      flightNumber?: string
    }
    passengers?: { fullName: string; idNumber?: string; type: "adult" | "child" }[]
    contactInfo?: { fullName: string; email: string; phone: string; note?: string }
    metadata?: Record<string, unknown>
  }
}

export class TransportQuoteDto {
  @ApiProperty({ example: "pqc_airport" })
  @IsEnum([
    "pqc_airport",
    "duong_dong",
    "bai_truong",
    "bai_vong",
    "ham_ninh",
    "bai_sao_khem",
    "sunset_town",
    "ong_lang",
    "grand_world",
  ])
  pickupZone: TransportZoneId

  @ApiProperty({ example: "duong_dong" })
  @IsEnum([
    "pqc_airport",
    "duong_dong",
    "bai_truong",
    "bai_vong",
    "ham_ninh",
    "bai_sao_khem",
    "sunset_town",
    "ong_lang",
    "grand_world",
  ])
  dropoffZone: TransportZoneId

  @ApiProperty({ enum: ["sedan_4", "suv_7", "limousine_16", "motorbike"], example: "sedan_4" })
  @IsEnum(["sedan_4", "suv_7", "limousine_16", "motorbike"])
  vehicleType: TransportVehicleClass

  @ApiPropertyOptional({ enum: ["one_way", "round_trip"], default: "one_way" })
  @IsOptional()
  @IsEnum(["one_way", "round_trip"])
  tripType?: TransportTripType

  @ApiPropertyOptional({ example: "14:30" })
  @IsOptional()
  @IsString()
  pickupTime?: string
}

export class UpdateBookingStatusDto {
  @ApiProperty({
    enum: ["pending", "confirmed", "completed", "cancelled", "refunded"],
    example: "confirmed",
  })
  @IsEnum(["pending", "confirmed", "completed", "cancelled", "refunded"])
  @IsNotEmpty()
  status: "pending" | "confirmed" | "completed" | "cancelled" | "refunded"
}

export class BookingQueryDto {
  @ApiPropertyOptional({ description: "Filter by status: all, pending, confirmed, completed, cancelled" })
  @IsOptional()
  @IsString()
  status?: string

  @ApiPropertyOptional({ description: "Filter by type: stay, flight, experience, package, combo" })
  @IsOptional()
  @IsString()
  bookingType?: string

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number = 20

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  offset?: number = 0
}
