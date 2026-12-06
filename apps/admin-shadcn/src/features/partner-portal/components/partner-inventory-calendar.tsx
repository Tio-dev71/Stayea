"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Unlock,
} from "lucide-react"
import { toast } from "sonner"
import { stayeaApi } from "@/lib/stayea-api-service"
import type { PartnerServiceData } from "../types"

interface PartnerInventoryCalendarProps {
  partnerId?: string
  services: PartnerServiceData[]
  initialServiceId?: string
  fleetRevision?: number
}

interface DaySlot {
  date: string
  dayNumber: number
  isAvailable: boolean
  slots: number
  fleetCapacity?: number
  booked?: number
  priceOverride?: number
  isWeekend?: boolean
}

function buildDaysForMonth(year: number, monthIndex: number, defaultSlots: number): DaySlot[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  return Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1
    const monthStr = String(monthIndex + 1).padStart(2, "0")
    const dayStr = String(day).padStart(2, "0")
    const date = `${year}-${monthStr}-${dayStr}`
    const dayOfWeek = new Date(year, monthIndex, day).getDay()
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
    return {
      date,
      dayNumber: day,
      isAvailable: true,
      slots: defaultSlots,
      isWeekend,
    }
  })
}

export function PartnerInventoryCalendar({
  partnerId,
  services,
  initialServiceId,
  fleetRevision = 0,
}: PartnerInventoryCalendarProps) {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialServiceId || services[0]?.id || ""
  )
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const currentYear = currentMonthDate.getFullYear()
  const currentMonthIndex = currentMonthDate.getMonth()
  const selectedMonth = `Tháng ${currentMonthIndex + 1} / ${currentYear}`
  const leadingEmptyDays = (new Date(currentYear, currentMonthIndex, 1).getDay() + 6) % 7
  const [savedNotice, setSavedNotice] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)

  const activeService = services.find((s) => s.id === selectedServiceId) || services[0]
  const effectiveServiceId = activeService?.id || ""

  // Keep selectedServiceId in sync when services load asynchronously or partner branch changes
  useEffect(() => {
    if (effectiveServiceId && effectiveServiceId !== selectedServiceId) {
      setSelectedServiceId(effectiveServiceId)
    }
  }, [effectiveServiceId, selectedServiceId])

  const serviceTotalUnits =
    Number(activeService?.attributes?.totalUnits) ||
    Number(activeService?.attributes?.capacity) ||
    (activeService?.serviceType === "experience" ? 20 : 1)

  const unitName =
    activeService?.serviceType === "transport"
      ? "xe"
      : activeService?.serviceType === "experience"
        ? "vé"
        : "phòng"

  const [batchSlots, setBatchSlots] = useState<number>(serviceTotalUnits)

  // Update batch slots when activeService changes
  useEffect(() => {
    setBatchSlots(serviceTotalUnits)
  }, [effectiveServiceId, serviceTotalUnits])

  // Generate dynamic calendar slots for active month & year
  const [calendarDays, setCalendarDays] = useState<DaySlot[]>(() =>
    buildDaysForMonth(currentYear, currentMonthIndex, serviceTotalUnits)
  )

  const handleShiftMonth = useCallback((delta: number) => {
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }, [])

  // Load backend inventory records for selected service and month
  useEffect(() => {
    if (!effectiveServiceId) return
    let isCancelled = false

    const baseDays = buildDaysForMonth(currentYear, currentMonthIndex, serviceTotalUnits)
    setCalendarDays(baseDays)

    async function loadInventory() {
      try {
        const records = await stayeaApi.getPartnerInventory(effectiveServiceId, baseDays[0]?.date, baseDays.at(-1)?.date)
        if (isCancelled || !Array.isArray(records) || records.length === 0) {
          return
        }

        const recordMap = new Map(records.map((r: any) => [r.date, r]))
        setCalendarDays(
          baseDays.map((d) => {
            const matched = recordMap.get(d.date) as any
            if (matched) {
              const totalSlots =
                matched.totalSlots !== undefined && matched.totalSlots !== null
                  ? Number(matched.totalSlots)
                  : serviceTotalUnits
              return {
                ...d,
                isAvailable: matched.isAvailable ?? true,
                slots: totalSlots,
                fleetCapacity: matched.fleetCapacity,
                booked: Number(matched.bookedSlots) || 0,
                priceOverride: matched.priceOverride ? Number(matched.priceOverride) : undefined,
              }
            }
            return d
          })
        )
      } catch (err) {
        console.error("Error loading partner inventory:", err)
      }
    }

    loadInventory()
    return () => {
      isCancelled = true
    }
  }, [effectiveServiceId, serviceTotalUnits, currentYear, currentMonthIndex, fleetRevision])

  async function saveChanges(changes: DaySlot[]) {
    if (isSyncing || !changes.length) return
    if (!effectiveServiceId) {
      toast.error("Chưa chọn dịch vụ để cập nhật lịch.")
      return
    }
    setIsSyncing(true)
    try {
      const dates = changes.map(d => ({ date: d.date, isAvailable: d.isAvailable, totalSlots: d.slots }))
      const res = await stayeaApi.bulkUpdatePartnerInventory(
        { serviceId: effectiveServiceId, dates },
        partnerId || activeService?.partnerId
      )
      if (!res.ok) throw new Error(res.error || "Không lưu được lịch. Kiểm tra lại số lượng đã đặt.")
      const saved = new Map(changes.map(d => [d.date, d]))
      setCalendarDays(previous => previous.map(d => saved.get(d.date) ?? d))
      setSavedNotice(true)
      setTimeout(() => setSavedNotice(false), 2500)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể lưu lịch.")
    } finally { setIsSyncing(false) }
  }

  const toggleDayAvailability = (index: number, event: React.MouseEvent) => {
    event.stopPropagation()
    const day = calendarDays[index]
    if (!day) return
    const currentlyOpen = day.isAvailable && day.slots > 0
    const nextAvailable = !currentlyOpen
    const nextSlots = nextAvailable ? (day.slots > 0 ? day.slots : serviceTotalUnits) : day.slots
    void saveChanges([{ ...day, isAvailable: nextAvailable, slots: nextSlots }])
  }
  const adjustDaySlots = (index: number, delta: number, event: React.MouseEvent) => {
    event.stopPropagation()
    const day = calendarDays[index]
    if (!day) return
    const booked = day.booked ?? 0
    if (delta < 0 && day.slots <= booked && booked > 0) {
      toast.info(`Ngày ${day.date} đã có ${booked} ${unitName} được đặt, không thể giảm thấp hơn.`)
      return
    }
    const slots = Math.max(booked, day.slots + delta)
    if (delta > 0 && day.fleetCapacity !== undefined && slots > day.fleetCapacity) {
      toast.info(
        `Đã lưu hạn mức ${slots} ${unitName}, nhưng số xe mở bán thực tế đang giới hạn ở ${day.fleetCapacity} ${unitName} theo số biển số đã được Admin xác minh & còn hạn bảo hiểm.`
      )
    }
    void saveChanges([{ ...day, slots, isAvailable: slots > 0 }])
  }
  const handleApplyBatchSlots = () => void saveChanges(calendarDays.map(day => ({ ...day, slots: batchSlots, isAvailable: true })))
  const handleBulkOpenWeekend = () => void saveChanges(calendarDays.filter(day => day.isWeekend).map(day => ({ ...day, isAvailable: true, slots: day.slots || serviceTotalUnits })))
  const handleBulkCloseMonth = () => void saveChanges(calendarDays.map(day => ({ ...day, isAvailable: false })))

  if (services.length === 0) {
    return (
      <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 shadow-xs">
        <CalendarIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-slate-800">Chưa có dịch vụ nào</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Vui lòng thêm dịch vụ ở tab &quot;Quản lý Dịch vụ&quot; trước khi cài đặt lịch và tồn kho.
        </p>
      </div>
    )
  }

  return (
    <fieldset disabled={isSyncing} className="space-y-6">
      {/* Top Selector & Service Switcher */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Chọn dịch vụ điều chỉnh lịch & tồn chỗ:
            </label>
            <select
              value={effectiveServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="mt-1 bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 rounded-xl px-3.5 py-2 focus:outline-none focus:border-emerald-600 w-full md:w-auto shadow-xs"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({Number.parseInt(s.price).toLocaleString("vi-VN")} ₫/{s.unit || "đêm"}) — {Number(s.attributes?.totalUnits) || 1} {s.serviceType === "transport" ? "xe" : "chỗ"}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Capacity Insight Badge */}
        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl text-xs text-emerald-800">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <div>
            <span>Sức chứa sẵn có: </span>
            <strong className="text-emerald-950 font-extrabold">{serviceTotalUnits} {unitName}</strong>
            <span className="text-[11px] text-emerald-700 block">
              Cho phép nhiều khách cùng đặt lịch trong cùng một ngày
            </span>
          </div>
        </div>
      </div>

      {/* BATCH INVENTORY CONTROLS */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Batch Slots Input Form */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-700">
              Cài đặt số lượng sẵn có mỗi ngày:
            </span>
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 shadow-xs">
              <input
                type="number"
                min={1}
                max={500}
                value={batchSlots}
                onChange={(e) => setBatchSlots(Math.max(1, Number(e.target.value)))}
                className="w-16 bg-transparent text-center font-bold text-sm text-emerald-800 focus:outline-none"
              />
              <span className="text-xs text-slate-500 pr-1">{unitName}/ngày</span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  !window.confirm(
                    `Áp dụng hạn mức ${batchSlots} ${unitName}/ngày cho toàn bộ ${selectedMonth}? Thao tác sẽ ghi đè cài đặt từng ngày trong tháng này.`
                  )
                ) {
                  return
                }
                handleApplyBatchSlots()
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Áp dụng toàn tháng</span>
            </button>
          </div>

          {/* Quick Filter Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleBulkOpenWeekend}
              className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-medium transition-colors cursor-pointer shadow-xs"
            >
              Mở Cuối Tuần
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  !window.confirm(
                    `Xác nhận ĐÓNG TOÀN BỘ lịch mở bán trong ${selectedMonth}? Khách hàng sẽ không thể đặt dịch vụ này trong cả tháng.`
                  )
                ) {
                  return
                }
                handleBulkCloseMonth()
              }}
              className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium transition-colors cursor-pointer shadow-xs"
            >
              Đóng Cả Tháng
            </button>
          </div>
        </div>
      </div>

      {/* Calendar View Container */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs">
        {/* Month Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                aria-label="Tháng trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-sm font-bold text-slate-900 min-w-[120px] text-center">
                {selectedMonth}
              </span>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                aria-label="Tháng sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="text-xs font-normal text-slate-500">
              (Bấm Bật/Tắt khóa hoặc dùng nút &quot;+ / -&quot; để tăng giảm số lượng từng ngày)
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isSyncing && (
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" />
                <span>Đang lưu...</span>
              </span>
            )}
            {savedNotice && (
              <span className="flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 font-medium">
                <Check className="w-3.5 h-3.5" /> Đã lưu lịch & tồn chỗ!
              </span>
            )}
          </div>
        </div>

        {/* Fleet Cap Notice when verified fleet < configured slots */}
        {activeService?.serviceType === "transport" &&
          calendarDays.some((d) => d.fleetCapacity !== undefined && d.fleetCapacity < d.slots) && (() => {
            const caps = calendarDays
              .map((d) => d.fleetCapacity)
              .filter((c): c is number => typeof c === "number")
            const maxCap = caps.length > 0 ? Math.max(...caps) : 0
            return (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                {maxCap === 0 ? (
                  <>
                    <strong>Lịch đang giới hạn ở 0 xe mở bán</strong> vì chưa có biển số nào được Admin xác minh &amp; còn hạn bảo hiểm. Hãy đăng ký biển số ở mục <strong>Đội xe và bàn giao</strong> phía trên, sau đó chờ Admin duyệt tại tab <strong>Duyệt Đội Xe</strong>.
                  </>
                ) : (
                  <>
                    Số lượng mở bán thực tế đang giới hạn tối đa <strong>{maxCap} xe/ngày</strong> theo số biển số đã được Admin xác minh &amp; còn hạn bảo hiểm (hạn mức lịch đang đặt: {serviceTotalUnits} xe).
                  </>
                )}
              </div>
            )
          })()}

        <div className="overflow-x-auto -mx-2 px-2 pb-1">
          <div className="min-w-[680px]">
            {/* Weekday Labels */}
            <div className="grid grid-cols-7 gap-2 mt-4 text-center text-xs font-semibold text-slate-500">
              <div>T2</div>
              <div>T3</div>
              <div>T4</div>
              <div>T5</div>
              <div>T6</div>
              <div className="text-emerald-700 font-bold">T7 (Cuối tuần)</div>
              <div className="text-emerald-700 font-bold">CN (Cuối tuần)</div>
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-2 mt-2">
          {Array.from({ length: leadingEmptyDays }).map((_, blankIdx) => (
            <div key={`empty-${blankIdx}`} className="min-h-[105px] rounded-xl bg-slate-50/40" />
          ))}
          {calendarDays.map((slot, idx) => {
            const isAvail = slot.isAvailable && slot.slots > 0
            const basePrice = activeService ? Number.parseInt(activeService.price) : 1500000
            const dayPrice = basePrice + (slot.priceOverride || 0)

            return (
              <div
                key={slot.date}
                className={`group relative flex flex-col justify-between p-2 sm:p-2.5 rounded-xl border min-h-[105px] transition-all ${isAvail
                  ? "bg-emerald-50/30 border-emerald-200 hover:border-emerald-400 shadow-xs"
                  : "bg-slate-50 border-slate-200 opacity-60 text-slate-400"
                  }`}
              >
                {/* Day Header */}
                <div className="flex items-center justify-between">
                  <span
                    className={`text-sm font-bold ${slot.isWeekend ? "text-emerald-800" : "text-slate-900"
                      }`}
                  >
                    {slot.dayNumber}
                  </span>

                  {/* Toggle Lock / Unlock button */}
                  <button
                    type="button"
                    onClick={(e) => toggleDayAvailability(idx, e)}
                    aria-label={isAvail ? `Đóng ngày ${slot.date}` : `Mở ngày ${slot.date}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                    title={isAvail ? "Bấm để Đóng ngày này" : "Bấm để Mở ngày này"}
                  >
                    {isAvail ? (
                      <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-rose-500" />
                    )}
                  </button>
                </div>

                {/* Status & Price */}
                <div className="my-1">
                  <div className="text-[11px] font-bold text-emerald-800 tabular-nums">
                    {dayPrice.toLocaleString("vi-VN")} ₫
                  </div>

                  {/* Slot Counter with Direct Increment / Decrement */}
                  {isAvail ? (
                    (() => {
                      const effectiveAvail = Math.max(
                        0,
                        Math.min(slot.slots, slot.fleetCapacity ?? Infinity) - (slot.booked ?? 0)
                      )
                      const isCappedByFleet =
                        slot.fleetCapacity !== undefined && slot.fleetCapacity < slot.slots
                      return (
                        <div className="flex items-center justify-between mt-1 pt-1 border-t border-emerald-100">
                          <span
                            className={`text-[10px] font-semibold ${isCappedByFleet && effectiveAvail === 0
                              ? "text-amber-700"
                              : "text-emerald-900"
                              }`}
                            title={
                              isCappedByFleet
                                ? `Hạn mức ngày: ${slot.slots} ${unitName} · Xe đã xác minh: ${slot.fleetCapacity} ${unitName}`
                                : undefined
                            }
                          >
                            {isCappedByFleet
                              ? `Còn ${effectiveAvail}/${slot.slots} ${unitName}`
                              : `Còn ${effectiveAvail} ${unitName}`}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => adjustDaySlots(idx, -1, e)}
                              aria-label={`Giảm 1 ${unitName} ngày ${slot.date}`}
                              className="w-6 h-6 rounded-md bg-slate-200/80 hover:bg-rose-100 text-slate-600 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                              title="Giảm 1 chỗ"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => adjustDaySlots(idx, 1, e)}
                              aria-label={`Tăng 1 ${unitName} ngày ${slot.date}`}
                              className="w-6 h-6 rounded-md bg-slate-200/80 hover:bg-emerald-100 text-slate-600 hover:text-emerald-700 flex items-center justify-center transition-colors cursor-pointer"
                              title="Tăng 1 chỗ"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )
                    })()
                  ) : (
                    <div className="mt-1 text-[10px] font-semibold text-rose-600 bg-rose-50 px-1 py-0.5 rounded border border-rose-100 text-center">
                      Đã đóng / Hết
                    </div>
                  )}
                </div>
              </div>
            )
          })}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="font-medium text-slate-700">Đang mở bán (Còn phòng/xe nhận khách)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              <span>Đã đóng / Hết chỗ</span>
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            * Lịch khả dụng và số lượng chỗ được đồng bộ tức thời trên ứng dụng khách hàng STAYEA.
          </div>
        </div>
      </div>
    </fieldset>
  )
}
