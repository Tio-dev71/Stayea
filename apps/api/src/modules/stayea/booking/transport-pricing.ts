import { BadRequestException } from "@nestjs/common"
export type TransportZoneId =
  | "pqc_airport"
  | "duong_dong"
  | "bai_truong"
  | "bai_vong"
  | "ham_ninh"
  | "bai_sao_khem"
  | "sunset_town"
  | "ong_lang"
  | "grand_world"

export type TransportVehicleClass = "sedan_4" | "suv_7" | "limousine_16" | "motorbike"
export type TransportTripType = "one_way" | "round_trip"

export interface TransportZoneMeta {
  id: TransportZoneId
  label: string
  shortLabel: string
  lat: number
  lng: number
}

export const PHU_QUOC_ZONES: TransportZoneMeta[] = [
  {
    id: "pqc_airport",
    label: "Sân bay Quốc tế Phú Quốc (PQC)",
    shortLabel: "Sân bay PQC",
    lat: 10.1716,
    lng: 103.9912,
  },
  {
    id: "duong_dong",
    label: "Trung tâm Dương Đông / Chợ đêm",
    shortLabel: "Dương Đông",
    lat: 10.2179,
    lng: 103.9597,
  },
  {
    id: "bai_truong",
    label: "Bãi Trường / Marina / Sonasea",
    shortLabel: "Bãi Trường",
    lat: 10.1322,
    lng: 103.9875,
  },
  {
    id: "bai_vong",
    label: "Cảng Bãi Vòng (Tàu cao tốc)",
    shortLabel: "Cảng Bãi Vòng",
    lat: 10.1516,
    lng: 104.0411,
  },
  {
    id: "ham_ninh",
    label: "Làng chài Hàm Ninh",
    shortLabel: "Hàm Ninh",
    lat: 10.1815,
    lng: 104.0488,
  },
  {
    id: "bai_sao_khem",
    label: "Bãi Sao / Bãi Khem / Premier Village",
    shortLabel: "Bãi Sao - Bãi Khem",
    lat: 10.0566,
    lng: 104.0343,
  },
  {
    id: "sunset_town",
    label: "Thị trấn Hoàng Hôn / Cáp treo Hòn Thơm",
    shortLabel: "Sunset Town",
    lat: 10.0298,
    lng: 104.0044,
  },
  {
    id: "ong_lang",
    label: "Bãi Ông Lang / Cửa Cạn",
    shortLabel: "Ông Lang",
    lat: 10.2756,
    lng: 103.9301,
  },
  {
    id: "grand_world",
    label: "Grand World / VinWonders / Safari (Bắc Đảo)",
    shortLabel: "Grand World - Bắc Đảo",
    lat: 10.3358,
    lng: 103.8548,
  },
]

export const VEHICLE_CLASS_CONFIG: Record<
  TransportVehicleClass,
  {
    label: string
    examples: string
    capacity: string
    ratePerKm: number
    minFare: number
    nightSurcharge: number
  }
> = {
  sedan_4: {
    label: "Xe 4 chỗ Sedan",
    examples: "Vios / Accent / City đời mới",
    capacity: "Tối đa 3 khách + 3 vali",
    ratePerKm: 13_000,
    minFare: 160_000,
    nightSurcharge: 30_000,
  },
  suv_7: {
    label: "Xe 7 chỗ SUV/MPV",
    examples: "Xpander / Innova / Veloz",
    capacity: "Tối đa 6 khách + 5 vali",
    ratePerKm: 16_000,
    minFare: 200_000,
    nightSurcharge: 30_000,
  },
  limousine_16: {
    label: "Xe 16 chỗ Transit / Solati",
    examples: "Ford Transit / Hyundai Solati",
    capacity: "Tối đa 14 khách + hành lý",
    ratePerKm: 24_000,
    minFare: 450_000,
    nightSurcharge: 50_000,
  },
  motorbike: {
    label: "Xe máy tay ga giao tận nơi",
    examples: "Honda Vision / AirBlade / Lead",
    capacity: "Giao nhận tận khách sạn/sân bay",
    ratePerKm: 6_000,
    minFare: 130_000,
    nightSurcharge: 0,
  },
}

interface FixedRouteRate {
  a: TransportZoneId
  b: TransportZoneId
  distanceKm: number
  durationMin: number
  fares: Record<TransportVehicleClass, number>
}

export const POPULAR_PHU_QUOC_ROUTES: FixedRouteRate[] = [
  {
    a: "pqc_airport",
    b: "bai_truong",
    distanceKm: 8,
    durationMin: 12,
    fares: { sedan_4: 160_000, suv_7: 200_000, limousine_16: 450_000, motorbike: 130_000 },
  },
  {
    a: "pqc_airport",
    b: "bai_vong",
    distanceKm: 10,
    durationMin: 15,
    fares: { sedan_4: 180_000, suv_7: 230_000, limousine_16: 480_000, motorbike: 140_000 },
  },
  {
    a: "pqc_airport",
    b: "duong_dong",
    distanceKm: 12,
    durationMin: 18,
    fares: { sedan_4: 200_000, suv_7: 250_000, limousine_16: 500_000, motorbike: 150_000 },
  },
  {
    a: "pqc_airport",
    b: "ham_ninh",
    distanceKm: 14,
    durationMin: 20,
    fares: { sedan_4: 220_000, suv_7: 270_000, limousine_16: 550_000, motorbike: 150_000 },
  },
  {
    a: "pqc_airport",
    b: "bai_sao_khem",
    distanceKm: 18,
    durationMin: 25,
    fares: { sedan_4: 260_000, suv_7: 320_000, limousine_16: 650_000, motorbike: 160_000 },
  },
  {
    a: "pqc_airport",
    b: "sunset_town",
    distanceKm: 20,
    durationMin: 28,
    fares: { sedan_4: 280_000, suv_7: 350_000, limousine_16: 700_000, motorbike: 160_000 },
  },
  {
    a: "pqc_airport",
    b: "ong_lang",
    distanceKm: 21,
    durationMin: 32,
    fares: { sedan_4: 300_000, suv_7: 380_000, limousine_16: 750_000, motorbike: 160_000 },
  },
  {
    a: "pqc_airport",
    b: "grand_world",
    distanceKm: 33,
    durationMin: 45,
    fares: { sedan_4: 420_000, suv_7: 520_000, limousine_16: 950_000, motorbike: 180_000 },
  },
  {
    a: "duong_dong",
    b: "grand_world",
    distanceKm: 22,
    durationMin: 30,
    fares: { sedan_4: 300_000, suv_7: 380_000, limousine_16: 750_000, motorbike: 160_000 },
  },
  {
    a: "duong_dong",
    b: "sunset_town",
    distanceKm: 26,
    durationMin: 35,
    fares: { sedan_4: 340_000, suv_7: 420_000, limousine_16: 820_000, motorbike: 170_000 },
  },
]

export const STAYEA_AIRPORT_TRANSFER_ADDON_PRICES = {
  sedan_4: 220_000,
  suv_7: 280_000,
} as const

function haversineRoadKm(a: TransportZoneMeta, b: TransportZoneMeta): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const r = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lng - a.lng)
  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const c =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon
  const straightKm = 2 * r * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c))
  return Math.max(5, Math.round(straightKm * 1.32))
}

function isNightPickup(pickupTime?: string): boolean {
  if (!pickupTime) return false
  const [hourStr] = pickupTime.split(":")
  const hour = Number.parseInt(hourStr ?? "", 10)
  if (Number.isNaN(hour)) return false
  return hour >= 22 || hour < 5
}

export interface TransportQuoteResult {
  pickupZone: TransportZoneMeta
  dropoffZone: TransportZoneMeta
  vehicleType: TransportVehicleClass
  vehicleLabel: string
  vehicleExamples: string
  capacity: string
  tripType: TransportTripType
  distanceKm: number
  estimatedDurationMin: number
  oneWayFare: number
  nightSurcharge: number
  isNightTrip: boolean
  roundTripDiscount: number
  finalAmount: number
  tollIncluded: boolean
  freeWaitingMinutes: number
}

export function calculateTransportQuote(input: {
  pickupZone: TransportZoneId
  dropoffZone: TransportZoneId
  vehicleType: TransportVehicleClass
  tripType?: TransportTripType
  pickupTime?: string
}): TransportQuoteResult {
  const pickup = PHU_QUOC_ZONES.find(zone => zone.id === input.pickupZone)
  const dropoff = PHU_QUOC_ZONES.find(zone => zone.id === input.dropoffZone)
  if (!pickup || !dropoff || pickup.id === dropoff.id || !Object.hasOwn(VEHICLE_CLASS_CONFIG, input.vehicleType) ||
      (input.tripType !== undefined && !["one_way", "round_trip"].includes(input.tripType)) ||
      (input.pickupTime !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.pickupTime))) {
    throw new BadRequestException("Kiểm tra lại tuyến đường, loại xe và giờ đón.")
  }
  const vehicleType = input.vehicleType
  const vehicle = VEHICLE_CLASS_CONFIG[vehicleType]
  const tripType: TransportTripType = input.tripType === "round_trip" ? "round_trip" : "one_way"

  const fixed = POPULAR_PHU_QUOC_ROUTES.find(
    (r) =>
      (r.a === pickup.id && r.b === dropoff.id) ||
      (r.b === pickup.id && r.a === dropoff.id)
  )

  const distanceKm = fixed
    ? fixed.distanceKm
    : pickup.id === dropoff.id
      ? 6
      : haversineRoadKm(pickup, dropoff)
  const estimatedDurationMin = fixed
    ? fixed.durationMin
    : Math.max(12, Math.round(distanceKm * 1.45))

  const computedFromDistance = Math.max(
    vehicle.minFare,
    Math.round((distanceKm * vehicle.ratePerKm) / 10_000) * 10_000
  )
  const oneWayFare = fixed ? fixed.fares[vehicleType] : computedFromDistance
  const isNightTrip = isNightPickup(input.pickupTime)
  const nightSurcharge = isNightTrip ? vehicle.nightSurcharge : 0

  let roundTripDiscount = 0
  let finalAmount = oneWayFare + nightSurcharge
  if (tripType === "round_trip") {
    roundTripDiscount = Math.round((oneWayFare * 0.1) / 1000) * 1000
    finalAmount = oneWayFare * 2 - roundTripDiscount + nightSurcharge
  }

  return {
    pickupZone: pickup,
    dropoffZone: dropoff,
    vehicleType,
    vehicleLabel: vehicle.label,
    vehicleExamples: vehicle.examples,
    capacity: vehicle.capacity,
    tripType,
    distanceKm,
    estimatedDurationMin,
    oneWayFare,
    nightSurcharge,
    isNightTrip,
    roundTripDiscount,
    finalAmount,
    tollIncluded: true,
    freeWaitingMinutes: pickup.id === "pqc_airport" ? 45 : 15,
  }
}
