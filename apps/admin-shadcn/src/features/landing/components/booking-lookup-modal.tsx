"use client"

import * as React from "react"
import {
  X,
  Search,
  Ticket,
  MapPin,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Car,
  QrCode,
} from "lucide-react"
import { FlightStatus } from "./flight-status"
import QRCode from "qrcode"
import { stayeaApi } from "@/lib/stayea-api-service"

interface BookingLookupModalProps {
  readonly open: boolean
  readonly initialCode?: string
  readonly initialContact?: string
  readonly onClose: () => void
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  confirmed: { label: "Đã xác nhận", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  completed: { label: "Hoàn thành", className: "bg-teal-100 text-teal-800 border-teal-200" },
  pending: { label: "Chờ thanh toán / xác nhận", className: "bg-amber-100 text-amber-800 border-amber-200" },
  cancelled: { label: "Đã hủy", className: "bg-rose-100 text-rose-700 border-rose-200" },
  refunded: { label: "Đã hoàn tiền", className: "bg-slate-100 text-slate-700 border-slate-200" },
}

export function BookingLookupModal({
  open,
  initialCode = "",
  initialContact = "",
  onClose,
}: BookingLookupModalProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null)
  const pressedOutside = React.useRef(false)
  const id = React.useId()

  React.useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    // The native modal layer is positioned against the viewport, even inside the sticky header.
    dialog.showModal()
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    root.style.overflow = "hidden"
    return () => {
      dialog.close()
      root.style.overflow = previousOverflow
      pressedOutside.current = false
    }
  }, [open])

  const lookupId = React.useRef(0)
  const [code, setCode] = React.useState(initialCode)
  const [contact, setContact] = React.useState(initialContact)
  const [isLoading, setIsLoading] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const [ticket, setTicket] = React.useState<any | null>(null)
  const [qrDataUrl, setQrDataUrl] = React.useState<string>("")

  React.useEffect(() => {
    lookupId.current++
    setIsLoading(false)
    if (open) {
      setTicket(null)
      setErrorMsg(null)
      if (initialCode) setCode(initialCode)
      if (initialContact) setContact(initialContact)
    }
  }, [open, initialCode, initialContact])

  React.useEffect(() => {
    if (!ticket?.bookingCode || ticket.flight) {
      setQrDataUrl("")
      return
    }
    let cancelled = false
    const payload = JSON.stringify({
      provider: "STAYEA-ETICKET",
      code: ticket.bookingCode,
      id: ticket.id,
      status: ticket.status,
    })
    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      color: { dark: "#0A2239", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("")
      })
    return () => {
      cancelled = true
    }
  }, [ticket])

  if (!open) return null

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim() || !contact.trim()) {
      setErrorMsg("Vui lòng nhập đầy đủ mã đặt chỗ (STA-...) và SĐT hoặc Email đã đặt.")
      return
    }
    setTicket(null)
    const current = ++lookupId.current
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const result = await stayeaApi.lookupPublicBooking(code, contact)
      if (lookupId.current === current) setTicket(result)
    } catch (err: any) {
      if (lookupId.current !== current) return
      setTicket(null)
      setErrorMsg(err?.message || "Không tìm thấy đơn đặt chỗ khớp với thông tin đã nhập.")
    } finally {
      if (lookupId.current === current) setIsLoading(false)
    }
  }

  const badge = ticket ? STATUS_BADGE[ticket.status] || STATUS_BADGE.pending : null

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={id + "-title"}
      onCancel={event => { event.preventDefault(); onClose() }}
      onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget }}
      onClick={event => {
        if (pressedOutside.current && event.target === event.currentTarget) onClose()
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-center justify-center overflow-hidden border-0 bg-transparent p-4 open:flex backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs"
    >
      <div className="flex max-h-full min-h-0 w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 duration-150">
        <div className="p-5 shrink-0 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0c3b40] text-white flex items-center justify-center">
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <h3 id={id + "-title"} className="text-sm font-bold text-slate-900">Tra cứu đơn & E-Ticket QR</h3>
              <p className="text-[11px] text-slate-500">Kiểm tra đơn phòng, xe, báo giá và mã vé máy bay</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tra cứu"
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5">
          <form
            onSubmit={handleLookup}
            onChange={() => {
              lookupId.current++
              setIsLoading(false)
              setTicket(null)
              setErrorMsg(null)
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor={id + "-code"} className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Mã đặt chỗ STAYEA *
                </label>
                <input
                  type="text"
                  id={id + "-code"}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="VD: STA-202611-1234"
                  className="w-full text-xs font-mono uppercase text-slate-900 border border-slate-200 rounded-xl px-3 py-2.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                />
              </div>
              <div>
                <label htmlFor={id + "-contact"} className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Số điện thoại hoặc Email *
                </label>
                <input
                  type="text"
                  id={id + "-contact"}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="SĐT hoặc email đặt đơn"
                  className="w-full text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-10 rounded-xl bg-[#0A2239] hover:bg-[#071626] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {isLoading ? <Clock className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>{isLoading ? "Đang tra cứu..." : "Tra cứu vé điện tử"}</span>
            </button>
          </form>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {ticket?.flight && <FlightStatus bookingCode={ticket.bookingCode} flight={ticket.flight} />}
          {ticket && !ticket.flight && (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-extrabold text-[#0c3b40] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    {ticket.bookingCode}
                  </span>
                  <h4 className="font-bold text-sm text-slate-900 mt-1.5">{ticket.title}</h4>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{ticket.destination}</span>
                  </p>
                </div>
                {badge && (
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${badge.className}`}>
                    {badge.label}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4 bg-white rounded-xl p-3.5 border border-slate-200">
                <div className="shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR vé ${ticket.bookingCode}`}
                      className="w-28 h-28 rounded-lg border border-slate-100 p-1 bg-white"
                    />
                  ) : (
                    <QrCode className="w-24 h-24 text-slate-700" />
                  )}
                </div>
                <div className="flex-1 text-xs space-y-1.5 w-full">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Khách hàng:</span>
                    <span className="font-semibold text-slate-800">{ticket.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Thời gian:
                    </span>
                    <span className="font-semibold text-slate-800">
                      {ticket.startDate}
                      {ticket.endDate && ticket.endDate !== ticket.startDate ? ` → ${ticket.endDate}` : ""}
                    </span>
                  </div>
                  {ticket.detailsSummary?.airportTransferAddon && (
                    <div className="flex justify-between text-emerald-700">
                      <span className="flex items-center gap-1">
                        <Car className="w-3 h-3" /> Xe đón sân bay:
                      </span>
                      <span className="font-bold">
                        {ticket.detailsSummary.airportTransferAddon === "suv_7" ? "SUV 7 chỗ" : "Sedan 4 chỗ"}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 border-t border-slate-100">
                    <span className="text-slate-400">Tổng giá trị:</span>
                    <span className="font-extrabold text-[#0c3b40]">
                      {Number(ticket.finalAmount || 0).toLocaleString("vi-VN")} đ
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Thanh toán:</span>
                    <span className={`font-bold ${ticket.paymentStatus === "paid" ? "text-emerald-600" : "text-amber-600"}`}>
                      {ticket.paymentStatus === "paid" ? "Đã thanh toán" : "Chưa thanh toán"}
                    </span>
                  </div>
                </div>
              </div>

              {ticket.driverInfo && (ticket.driverInfo.driverName || ticket.driverInfo.driverPhone || ticket.driverInfo.vehiclePlate) && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-emerald-700" />
                    <span>Thông tin Tài xế / Xe đón tiếp</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1">
                    {ticket.driverInfo.driverName && (
                      <div>
                        <span className="text-emerald-700/80 block">Tài xế / NV:</span>
                        <strong className="text-slate-900">{ticket.driverInfo.driverName}</strong>
                      </div>
                    )}
                    {ticket.driverInfo.driverPhone && (
                      <div>
                        <span className="text-emerald-700/80 block">Liên hệ:</span>
                        <a
                          href={`tel:${ticket.driverInfo.driverPhone}`}
                          className="font-bold text-emerald-800 underline"
                        >
                          {ticket.driverInfo.driverPhone}
                        </a>
                      </div>
                    )}
                    {ticket.driverInfo.vehiclePlate && (
                      <div>
                        <span className="text-emerald-700/80 block">Biển số xe:</span>
                        <span className="inline-block font-mono font-extrabold bg-white px-2 py-0.5 rounded border border-emerald-200 text-slate-900">
                          {ticket.driverInfo.vehiclePlate}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {ticket.partnerOrderStatus && (
                <div className="flex items-center gap-2 text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>
                    Trạng thái điều phối đối tác ({ticket.partnerOrderCode}):{" "}
                    <strong className="uppercase">{ticket.partnerOrderStatus}</strong>
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}
