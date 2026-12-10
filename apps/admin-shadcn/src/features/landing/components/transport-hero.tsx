"use client"

import { bookingSearch } from "../booking-search"
import * as React from "react"
import Image from "next/image"
import {
  Zap,
  ShieldCheck,
  Tag,
  Headphones,
  MapPin,
  Calendar,
  Car,
  Clock,
  ChevronDown,
  ArrowRight,
  ArrowLeftRight,
  Ticket,
} from "lucide-react"
import { TRANSPORT_HERO_BADGES } from "@/features/landing/data/stayea-mock-data"
import { stayeaApi } from "@/lib/stayea-api-service"

export interface InstantTransportQuoteSelection {
  pickupZone: string
  pickupLabel: string
  dropoffZone: string
  dropoffLabel: string
  vehicleType: "sedan_4" | "suv_7" | "limousine_16" | "motorbike"
  vehicleLabel: string
  tripType: "one_way" | "round_trip"
  pickupDate: string
  pickupTime: string
  distanceKm: number
  estimatedDurationMin: number
  finalAmount: number
  nightSurcharge: number
  roundTripDiscount: number
}

interface TransportHeroProps {
  readonly onSearch?: (params: {
    pickup: string
    date: string
    serviceType: string
    guests: string
  }) => void
  readonly onQuickQuoteBook?: (quote: InstantTransportQuoteSelection) => void
  readonly onOpenLookup?: () => void
}

const DEFAULT_ZONES = [
  { id: "pqc_airport", label: "Sân bay Quốc tế Phú Quốc (PQC)" },
  { id: "duong_dong", label: "Trung tâm Dương Đông / Chợ đêm" },
  { id: "bai_truong", label: "Bãi Trường / Marina / Sonasea" },
  { id: "bai_vong", label: "Cảng Bãi Vòng (Tàu cao tốc)" },
  { id: "ham_ninh", label: "Làng chài Hàm Ninh" },
  { id: "bai_sao_khem", label: "Bãi Sao / Bãi Khem / Premier Village" },
  { id: "sunset_town", label: "Thị trấn Hoàng Hôn / Cáp treo Hòn Thơm" },
  { id: "ong_lang", label: "Bãi Ông Lang / Cửa Cạn" },
  { id: "grand_world", label: "Grand World / VinWonders / Safari (Bắc Đảo)" },
]

const VEHICLE_OPTIONS: Array<{ id: "sedan_4" | "suv_7" | "limousine_16" | "motorbike"; label: string }> = [
  { id: "sedan_4", label: "Xe 4 chỗ Sedan (1-3 khách)" },
  { id: "suv_7", label: "Xe 7 chỗ SUV/MPV (4-6 khách)" },
  { id: "limousine_16", label: "Xe 16 chỗ Transit/Solati" },
  { id: "motorbike", label: "Xe máy tay ga giao tận nơi" },
]

export function TransportHero({ onSearch, onQuickQuoteBook, onOpenLookup }: TransportHeroProps) {
  const [zones, setZones] = React.useState(DEFAULT_ZONES)
  const [pickupZone, setPickupZone] = React.useState("pqc_airport")
  const [dropoffZone, setDropoffZone] = React.useState("duong_dong")
  const [vehicleType, setVehicleType] = React.useState<"sedan_4" | "suv_7" | "limousine_16" | "motorbike">("sedan_4")
  const [tripType, setTripType] = React.useState<"one_way" | "round_trip">("one_way")
  const [pickupDate, setPickupDate] = React.useState(() =>
    bookingSearch(typeof window === "undefined" ? "" : window.location.search).start
  )
  const [pickupTime, setPickupTime] = React.useState("14:00")
  const [quoteData, setQuoteData] = React.useState<any | null>(null)
  const [isQuoting, setIsQuoting] = React.useState(false)

  React.useEffect(() => {
    stayeaApi.getTransportRoutes().then((res) => {
      if (res?.zones && res.zones.length > 0) {
        setZones(res.zones)
      }
    }).catch(() => {})
  }, [])

  React.useEffect(() => {
    let active = true
    setIsQuoting(true)
    stayeaApi
      .quoteTransport({
        pickupZone,
        dropoffZone,
        vehicleType,
        tripType,
        pickupTime,
      })
      .then((res) => {
        if (active && res) setQuoteData(res)
      })
      .finally(() => {
        if (active) setIsQuoting(false)
      })
    return () => {
      active = false
    }
  }, [pickupZone, dropoffZone, vehicleType, tripType, pickupTime])

  function handleSwapZones() {
    setPickupZone(dropoffZone)
    setDropoffZone(pickupZone)
  }

  function handleQuickBookSubmit(e: React.FormEvent) {
    e.preventDefault()
    const pickupLabel = zones.find((z) => z.id === pickupZone)?.label || pickupZone
    const dropoffLabel = zones.find((z) => z.id === dropoffZone)?.label || dropoffZone
    const vehicleLabel = VEHICLE_OPTIONS.find((v) => v.id === vehicleType)?.label || "Xe đưa đón"

    onSearch?.({
      pickup: pickupLabel,
      date: pickupDate,
      serviceType: pickupZone === "pqc_airport" || dropoffZone === "pqc_airport" ? "Đưa đón sân bay" : "Tất cả dịch vụ",
      guests: vehicleType === "limousine_16" ? "Nhóm đông người" : vehicleType === "suv_7" ? "5-7 khách" : "1 khách",
    })

    if (onQuickQuoteBook && quoteData) {
      onQuickQuoteBook({
        pickupZone,
        pickupLabel,
        dropoffZone,
        dropoffLabel,
        vehicleType,
        vehicleLabel,
        tripType,
        pickupDate,
        pickupTime,
        distanceKm: quoteData.distanceKm ?? 12,
        estimatedDurationMin: quoteData.estimatedDurationMin ?? 18,
        finalAmount: quoteData.finalAmount ?? 200_000,
        nightSurcharge: quoteData.nightSurcharge ?? 0,
        roundTripDiscount: quoteData.roundTripDiscount ?? 0,
      })
    }
  }

  return (
    <section className="relative w-full pt-28 pb-16 lg:pt-32 lg:pb-20 overflow-hidden bg-slate-900 text-white">
      {/* Background Hero Image with Coastal Road & Airplane Atmosphere */}
      <div className="absolute inset-0 z-0">
        <Image
          src="/transport/hero-transport.jpg"
          alt="Di chuyển Phú Quốc"
          fill
          unoptimized
          priority
          className="object-cover object-center scale-105 transform motion-safe:transition-transform duration-1000"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#071E33]/92 via-[#0A2E4D]/78 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/40" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[11px] font-semibold tracking-widest uppercase text-teal-300 mb-4">
              PHÚ QUỐC · BÁO GIÁ TRỌN GÓI TỨC THÌ
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white leading-[1.15] tracking-tight mb-4 drop-shadow-md">
              Đặt xe sân bay & <br className="hidden sm:inline" />
              di chuyển tại Phú Quốc
            </h1>

            <p className="text-sm sm:text-base text-slate-200 max-w-xl font-normal leading-relaxed drop-shadow">
              Xem giá trọn gói theo tuyến ngay lập tức — đã bao gồm phí sân bay & cầu đường, miễn phí chờ máy bay trễ 45 phút, không phụ thu ẩn.
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
            <p className="hidden lg:block font-serif italic text-2xl text-white/80 leading-snug drop-shadow-md text-right">
              Good Journeys <br />
              Brighter Memories
            </p>
            {onOpenLookup && (
              <button
                type="button"
                onClick={onOpenLookup}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-xs font-semibold text-white transition-all shadow-sm"
              >
                <Ticket className="w-4 h-4 text-teal-300" />
                <span>Tra cứu mã đơn & Vé QR</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Frosted Value Badges */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl">
          {TRANSPORT_HERO_BADGES.map((badge) => {
            return (
              <div
                key={badge.title}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 text-white shadow-sm hover:bg-white/20 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-300/30 flex items-center justify-center shrink-0 text-teal-300">
                  {badge.icon === "zap" && <Zap className="w-4 h-4" />}
                  {badge.icon === "shield-check" && <ShieldCheck className="w-4 h-4" />}
                  {badge.icon === "tag" && <Tag className="w-4 h-4" />}
                  {badge.icon === "headphones" && <Headphones className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight truncate">{badge.title}</div>
                  <div className="text-[11px] text-slate-300 leading-tight truncate">{badge.desc}</div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Instant Route Quote & Booking Bar */}
        <div className="mt-7 bg-white rounded-2xl shadow-2xl p-4 sm:p-5 text-slate-800 border border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTripType("one_way")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                  tripType === "one_way"
                    ? "bg-[#0A2239] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Một chiều
              </button>
              <button
                type="button"
                onClick={() => setTripType("round_trip")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
                  tripType === "round_trip"
                    ? "bg-[#0c3b40] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <span>Khứ hồi</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 text-emerald-700 text-[10px]">
                  Giảm 10% chiều về
                </span>
              </button>
            </div>

            {quoteData && (
              <div className="text-[11px] text-slate-500 flex items-center gap-3 font-medium">
                <span>Quãng đường: <strong className="text-slate-800">~{quoteData.distanceKm} km</strong></span>
                <span>·</span>
                <span>Thời gian: <strong className="text-slate-800">~{quoteData.estimatedDurationMin} phút</strong></span>
                <span>·</span>
                <span className="text-emerald-700 font-semibold">Đã bao gồm phí sân bay & cầu đường</span>
              </div>
            )}
          </div>

          <form
            onSubmit={handleQuickBookSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center"
          >
            {/* Pickup Zone */}
            <div className="lg:col-span-3 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 relative">
              <label className="text-[10px] font-semibold text-slate-400 uppercase block mb-0.5">
                Điểm đón
              </label>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <select
                  value={pickupZone}
                  onChange={(e) => setPickupZone(e.target.value)}
                  className="w-full text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer pr-4 appearance-none truncate"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 pointer-events-none" />
              </div>
            </div>

            {/* Swap Button */}
            <div className="hidden lg:flex lg:col-span-1 justify-center">
              <button
                type="button"
                onClick={handleSwapZones}
                aria-label="Đảo điểm đón và điểm đến"
                className="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[#0c3b40] flex items-center justify-center transition-colors shadow-2xs"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Dropoff Zone */}
            <div className="lg:col-span-3 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 relative">
              <label className="text-[10px] font-semibold text-slate-400 uppercase block mb-0.5">
                Điểm đến
              </label>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <select
                  value={dropoffZone}
                  onChange={(e) => setDropoffZone(e.target.value)}
                  className="w-full text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer pr-4 appearance-none truncate"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 pointer-events-none" />
              </div>
            </div>

            {/* Vehicle Type */}
            <div className="lg:col-span-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
              <label className="text-[10px] font-semibold text-slate-400 uppercase block mb-0.5">
                Dòng xe
              </label>
              <div className="flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as any)}
                  className="w-full text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer truncate"
                >
                  {VEHICLE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Date & Time */}
            <div className="lg:col-span-3 grid grid-cols-2 gap-1.5">
              <div className="px-2.5 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <label className="text-[10px] font-semibold text-slate-400 uppercase block mb-0.5">
                  Ngày đón
                </label>
                <div className="flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-teal-600 shrink-0" />
                  <input
                    type="date"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="w-full text-[11px] font-bold text-slate-800 bg-transparent outline-none"
                  />
                </div>
              </div>
              <div className="px-2.5 py-2 bg-slate-50 rounded-xl border border-slate-200">
                <label className="text-[10px] font-semibold text-slate-400 uppercase block mb-0.5">
                  Giờ đón
                </label>
                <div className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-teal-600 shrink-0" />
                  <input
                    type="time"
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                    className="w-full text-[11px] font-bold text-slate-800 bg-transparent outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Instant Quote Price + CTA */}
            <div className="sm:col-span-2 lg:col-span-12 pt-2 mt-1 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <div>
                  <span className="text-[11px] text-slate-500 font-medium mr-2">
                    Giá trọn gói dự kiến:
                  </span>
                  <span className="text-xl sm:text-2xl font-extrabold text-[#0c3b40]">
                    {isQuoting
                      ? "Đang tính..."
                      : quoteData
                        ? `${Number(quoteData.finalAmount).toLocaleString("vi-VN")} đ`
                        : "200.000 đ"}
                  </span>
                </div>
                {quoteData?.roundTripDiscount > 0 && (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Tiết kiệm {Number(quoteData.roundTripDiscount).toLocaleString("vi-VN")} đ khứ hồi
                  </span>
                )}
                {quoteData?.nightSurcharge > 0 && (
                  <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    Gồm phụ phí đêm (22:00–05:30): +{Number(quoteData.nightSurcharge).toLocaleString("vi-VN")} đ
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={!quoteData || isQuoting}
                className="h-11 px-6 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] disabled:opacity-60"
              >
                <span>Đặt xe giá này ngay</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  )
}
