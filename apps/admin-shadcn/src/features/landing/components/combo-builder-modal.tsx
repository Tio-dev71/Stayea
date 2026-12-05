"use client"

import { useBookingSubmission } from "@/features/landing/use-booking-submission"
import * as React from "react"
import { X, Sparkles, Building2, Car, Compass, CheckCircle2, Clock } from "lucide-react"
import { stayeaApi } from "@/lib/stayea-api-service"

interface ComboBuilderModalProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly onNavigate?: (item: string) => void
}

export function ComboBuilderModal({ open, onClose, onNavigate }: ComboBuilderModalProps) {
  const submitBooking = useBookingSubmission()
  const [accommodations, setAccommodations] = React.useState<any[]>([])
  const [experiences, setExperiences] = React.useState<any[]>([])
  const [selectedStayId, setSelectedStayId] = React.useState<string>("")
  const [selectedExpId, setSelectedExpId] = React.useState<string>("")
  const [airportAddon, setAirportAddon] = React.useState<"sedan_4" | "suv_7" | null>("sedan_4")
  const [nights, setNights] = React.useState(2)
  const [guests, setGuests] = React.useState(2)
  const [checkInDate, setCheckInDate] = React.useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 3)
    return d.toISOString().slice(0, 10)
  })
  const [customerName, setCustomerName] = React.useState("")
  const [customerPhone, setCustomerPhone] = React.useState("")
  const [customerEmail, setCustomerEmail] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const [createdResult, setCreatedResult] = React.useState<{
    bookingCode: string
    totalAmount: number
    title: string
  } | null>(null)

  React.useEffect(() => {
    if (!open) return
    Promise.all([
      stayeaApi.getAccommodations({ limit: 8 }).catch(() => ({ items: [] })),
      stayeaApi.getExperiences({ limit: 8 }).catch(() => ({ items: [] })),
      stayeaApi.getProfile().catch(() => null),
    ]).then(([accRes, expRes, profile]) => {
      const accs = Array.isArray(accRes?.items) ? accRes.items : []
      const exps = Array.isArray(expRes?.items) ? expRes.items : []
      setAccommodations(accs)
      setExperiences(exps)
      if (accs[0]?.id && !selectedStayId) setSelectedStayId(accs[0].id)
      if (exps[0]?.id && !selectedExpId) setSelectedExpId(exps[0].id)
      if (profile) {
        if (profile.displayName || profile.name) setCustomerName(profile.displayName || profile.name)
        if (profile.phone) setCustomerPhone(profile.phone)
        if (profile.email) setCustomerEmail(profile.email)
      }
    })
  }, [open, selectedStayId, selectedExpId])

  if (!open) return null

  const activeStay = accommodations.find((a) => a.id === selectedStayId)
  const activeExp = experiences.find((e) => e.id === selectedExpId)

  const staySubtotal = activeStay ? Number(activeStay.pricePerNight || activeStay.price || 0) * nights : 0
  const expSubtotal = activeExp ? Number(activeExp.price || 0) * guests : 0
  const addonPrice = airportAddon === "sedan_4" ? 220_000 : airportAddon === "suv_7" ? 280_000 : 0

  const partsCount = (activeStay ? 1 : 0) + (activeExp ? 1 : 0) + (addonPrice > 0 ? 1 : 0)
  const rawTotal = staySubtotal + expSubtotal + addonPrice
  const comboDiscount = partsCount >= 2 ? Math.round(rawTotal * 0.1) : 0
  const finalTotal = Math.max(0, rawTotal - comboDiscount)

  const checkOutDate = (() => {
    const d = new Date(checkInDate)
    d.setDate(d.getDate() + nights)
    return d.toISOString().slice(0, 10)
  })()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (partsCount < 2) {
      setErrorMsg("Vui lòng chọn ít nhất 2 dịch vụ để tạo gói Combo tiết kiệm 10%.")
      return
    }
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      const titleParts = [
        activeStay?.title,
        activeExp?.title,
        airportAddon === "suv_7" ? "Xe SUV 7 chỗ PQC" : airportAddon === "sedan_4" ? "Xe Sedan 4 chỗ PQC" : null,
      ].filter(Boolean)

      const refCode =
        typeof window !== "undefined" ? window.localStorage.getItem("stayea_ref_code") || undefined : undefined

      const res = await submitBooking({
        bookingType: "combo",
        title: `Combo Tự Chọn: ${titleParts.join(" + ")}`,
        destination: activeStay?.location || "Phú Quốc",
        startDate: checkInDate,
        endDate: checkOutDate,
        guestCount: guests,
        totalAmount: finalTotal,
        paymentMethod: "vietqr",
        details: {
          stayId: activeStay?.id,
          experienceId: activeExp?.id,
          airportTransferAddon: airportAddon,
          referralCode: refCode,
          nightCount: nights,
          contactInfo: {
            fullName: customerName.trim(),
            phone: customerPhone.trim(),
            email: customerEmail.trim() || "guest@stayea.com",
          },
        },
      })
      if (res.success) {
        setCreatedResult({
          bookingCode: res.bookingCode,
          totalAmount: res.totalAmount,
          title: res.title,
        })
      } else {
        setErrorMsg(res.message || "Không thể đặt Combo lúc này.")
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Đã xảy ra lỗi khi tạo gói Combo.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0c3b40] text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Tự thiết kế Combo Phú Quốc (Giảm ngay 10%)
              </h3>
              <p className="text-[11px] text-slate-500">
                Gộp Phòng/Villa + Xe đón Sân bay PQC + Tour trải nghiệm trong 1 mã đơn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatedResult(null)
              onClose()
            }}
            aria-label="Đóng thiết kế combo"
            className="p-1.5 rounded-full hover:bg-slate-200 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[80vh] overflow-y-auto">
          {createdResult ? (
            <div className="text-center space-y-4 py-2">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-lg font-extrabold text-slate-900">Đặt Combo thành công!</h4>
                <p className="text-xs text-slate-600 mt-1">{createdResult.title}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 text-left max-w-md mx-auto">
                <div className="flex justify-between">
                  <span className="text-slate-500">Mã Combo:</span>
                  <span className="font-mono font-extrabold text-[#0c3b40]">{createdResult.bookingCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tổng thanh toán (đã giảm 10%):</span>
                  <span className="font-extrabold text-slate-900">
                    {Number(createdResult.totalAmount).toLocaleString("vi-VN")} đ
                  </span>
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 max-w-sm mx-auto">
                <p className="text-[11px] font-bold text-emerald-900 mb-2">Quét VietQR để xác nhận trọn gói Combo</p>
                <img
                  src={`https://img.vietqr.io/image/MB-292222288888-compact2.png?amount=${createdResult.totalAmount}&addInfo=${encodeURIComponent(
                    `STAYEA ${createdResult.bookingCode}`
                  )}&accountName=${encodeURIComponent("CTY TNHH TOP CN VA NOI DUNG SO")}`}
                  alt="VietQR Combo STAYEA"
                  className="w-40 h-auto mx-auto rounded-xl bg-white p-1.5 border border-emerald-200"
                />
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedResult(null)
                    onClose()
                    onNavigate?.("bookings")
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0c3b40] text-white text-xs font-bold"
                >
                  Xem trong Đơn đặt của tôi
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Step 1: Stay */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Building2 className="w-4 h-4 text-[#0c3b40]" />
                  <span>1. Chọn Chỗ nghỉ / Villa ({accommodations.length} lựa chọn)</span>
                </div>
                <select
                  value={selectedStayId}
                  onChange={(e) => setSelectedStayId(e.target.value)}
                  className="w-full text-xs font-semibold border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                >
                  <option value="">-- Không chọn lưu trú --</option>
                  {accommodations.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.title} — {Number(acc.pricePerNight || acc.price || 0).toLocaleString("vi-VN")} đ/đêm
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Ngày nhận phòng</label>
                    <input
                      type="date"
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Số đêm</label>
                    <select
                      value={nights}
                      onChange={(e) => setNights(Number(e.target.value))}
                      className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-2 bg-white"
                    >
                      {[1, 2, 3, 4, 5, 7].map((n) => (
                        <option key={n} value={n}>{n} đêm</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Số khách</label>
                    <select
                      value={guests}
                      onChange={(e) => setGuests(Number(e.target.value))}
                      className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-2 bg-white"
                    >
                      {[1, 2, 3, 4, 6, 8].map((g) => (
                        <option key={g} value={g}>{g} khách</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Step 2: Experience */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Compass className="w-4 h-4 text-teal-600" />
                  <span>2. Chọn Tour / Trải nghiệm ({experiences.length} tour)</span>
                </div>
                <select
                  value={selectedExpId}
                  onChange={(e) => setSelectedExpId(e.target.value)}
                  className="w-full text-xs font-semibold border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                >
                  <option value="">-- Không chọn tour --</option>
                  {experiences.map((exp) => (
                    <option key={exp.id} value={exp.id}>
                      {exp.title} — {Number(exp.price || 0).toLocaleString("vi-VN")} đ/khách
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Airport Transfer */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Car className="w-4 h-4 text-emerald-600" />
                  <span>3. Xe đón Sân bay Phú Quốc (PQC)</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setAirportAddon(null)}
                    className={`p-2 rounded-xl border font-semibold ${
                      airportAddon === null ? "border-[#0c3b40] bg-white text-[#0c3b40]" : "border-slate-200 text-slate-500"
                    }`}
                  >
                    Không chọn
                  </button>
                  <button
                    type="button"
                    onClick={() => setAirportAddon("sedan_4")}
                    className={`p-2 rounded-xl border font-semibold ${
                      airportAddon === "sedan_4" ? "border-[#0c3b40] bg-emerald-50 text-[#0c3b40]" : "border-slate-200 text-slate-600"
                    }`}
                  >
                    Sedan 4 chỗ (+220k)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAirportAddon("suv_7")}
                    className={`p-2 rounded-xl border font-semibold ${
                      airportAddon === "suv_7" ? "border-[#0c3b40] bg-emerald-50 text-[#0c3b40]" : "border-slate-200 text-slate-600"
                    }`}
                  >
                    SUV 7 chỗ (+280k)
                  </button>
                </div>
              </div>

              {/* Contact Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Họ và tên *"
                  className="text-xs border border-slate-200 rounded-xl px-3 py-2.5"
                />
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Số điện thoại *"
                  className="text-xs border border-slate-200 rounded-xl px-3 py-2.5"
                />
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Email nhận vé"
                  className="text-xs border border-slate-200 rounded-xl px-3 py-2.5"
                />
              </div>

              {errorMsg && <p className="text-xs text-rose-600 font-medium">{errorMsg}</p>}

              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  {comboDiscount > 0 && (
                    <div className="text-[11px] text-emerald-700 font-semibold">
                      Giá gốc {rawTotal.toLocaleString("vi-VN")} đ · Ưu đãi Combo -10%: -{comboDiscount.toLocaleString("vi-VN")} đ
                    </div>
                  )}
                  <div className="text-lg font-extrabold text-[#0c3b40]">
                    Tổng gói Combo: {finalTotal.toLocaleString("vi-VN")} đ
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-11 px-6 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md disabled:opacity-60"
                >
                  {isSubmitting && <Clock className="w-4 h-4 animate-spin" />}
                  <span>{isSubmitting ? "Đang tạo Combo..." : "Đặt Combo tiết kiệm 10%"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
