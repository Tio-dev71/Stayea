"use client"

import { useEffect, useState } from "react"
import type { BookingResult } from "@/lib/stayea-api-service"
import { hotline, phoneHref } from "@/lib/stayea-contact"

type Props = Pick<BookingResult, "transfer" | "totalAmount" | "bookingCode" | "expiresAt"> & { flightQuote?: boolean }

export function BookingTransferPanel({ transfer, totalAmount, bookingCode, expiresAt, flightQuote }: Props) {
  const deadline = expiresAt ? Date.parse(expiresAt) : undefined
  const [now, setNow] = useState(Date.now)
  const [failedImage, setFailedImage] = useState("")
  useEffect(() => {
    if (!deadline || deadline <= Date.now()) {
      setNow(Date.now())
      return
    }
    const timer = window.setTimeout(() => setNow(Date.now()), deadline - Date.now())
    const refresh = () => setNow(Date.now())
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [deadline])

  if (totalAmount === 0) return <p>Đơn này không cần chuyển khoản.</p>
  const expired = deadline !== undefined && (!Number.isFinite(deadline) || deadline <= now)
  const info = transfer?.paymentInstructions
  if (expired || !info?.bankName || !info.accountName || !info.accountNumber || !bookingCode ||
      info.transferContent !== `STAYEA ${bookingCode}` || transfer?.amount !== totalAmount ||
      !Number.isSafeInteger(totalAmount) || totalAmount < 1) {
    return (
      <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
        {expired ? (flightQuote ? "Báo giá vé đã hết hạn." : "Đã hết thời gian giữ chỗ.") : "Chưa xác minh được thông tin thanh toán."} Vui lòng
        dừng chuyển khoản và gọi <a className="font-bold underline" href={phoneHref}>{hotline}</a> để kiểm tra đơn.
      </p>
    )
  }

  return (
    <section aria-label="Chuyển khoản VietQR" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 text-center text-xs text-emerald-950">
      <div className="flex flex-wrap items-center justify-between gap-1 font-semibold">
        <span>Chuyển khoản VietQR</span>
        {deadline && <span>{flightQuote ? "Thanh toán trước" : "Giữ chỗ đến"} {new Date(deadline).toLocaleString("vi-VN", { ...(flightQuote ? { day: "2-digit", month: "2-digit" } as const : {}), timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" })} (giờ Việt Nam)</span>}
      </div>
      {transfer.qrCodeUrl && failedImage !== transfer.qrCodeUrl ? (
        <img src={transfer.qrCodeUrl} alt="VietQR thanh toán đặt chỗ STAYEA" referrerPolicy="no-referrer"
          onError={() => setFailedImage(transfer.qrCodeUrl)}
          className="mx-auto w-52 max-w-full rounded-xl border border-emerald-100 bg-white p-2" />
      ) : <p>Không tải được mã QR. Bạn có thể chuyển khoản theo thông tin dưới đây.</p>}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-2 rounded-xl bg-white p-3 text-left text-slate-600 [&>dd]:select-all [&>dd]:text-right [&>dd]:font-bold [&>dd]:text-slate-900 [&>dd]:[overflow-wrap:anywhere]">
        <dt>Ngân hàng</dt><dd>{info.bankName}</dd>
        <dt>Số tài khoản</dt><dd>{info.accountNumber}</dd>
        <dt>Chủ tài khoản</dt><dd>{info.accountName}</dd>
        <dt>Số tiền</dt><dd>{totalAmount.toLocaleString("vi-VN")} đ</dd>
        <dt>Nội dung CK</dt><dd>{info.transferContent}</dd>
      </dl>
      <p>Kiểm tra đúng người nhận và giữ nguyên nội dung chuyển khoản. Nếu đã chuyển tiền, vui lòng liên hệ <a href={phoneHref} className="font-bold underline">{hotline}</a> trước khi chuyển lại.</p>
    </section>
  )
}
