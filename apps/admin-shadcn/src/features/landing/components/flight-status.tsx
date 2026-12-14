import { flightLabels, partyText, tripLines, type AirRequest } from "../flight"
import { BookingTransferPanel } from "./booking-transfer-panel"
import { hotline, phoneHref } from "@/lib/stayea-contact"

export function FlightStatus({ flight: f, bookingCode }: { flight: AirRequest; bookingCode: string }) {
  return (
    <section className="space-y-3 rounded-2xl bg-teal-50/70 p-4 text-sm text-teal-950">
      <h3 className="font-bold">{flightLabels[f.state]}</h3>
      <div className="break-all font-mono text-xs">{bookingCode}</div>
      {tripLines(f).map((line) => (
        <p key={line} className="font-semibold">
          {line}
        </p>
      ))}
      <p>{partyText(f)}</p>
      {f.reason && <p>{f.reason}</p>}
      {f.state === "requested" && (
        <p>Phòng vé đang kiểm tra chỗ. Vui lòng chờ báo giá trước khi thanh toán.</p>
      )}
      {f.quote && (
        <div className="space-y-1 border-t border-teal-100 pt-3">
          <strong>Tổng gồm thuế, phí · {f.quote.amount.toLocaleString("vi-VN")} đ</strong>
          <p className="whitespace-pre-wrap break-words">{f.quote.terms}</p>
        </div>
      )}
      {f.state === "quoted" && f.quote && (
        <BookingTransferPanel
          flightQuote
          transfer={f.transfer}
          totalAmount={f.quote.amount}
          bookingCode={bookingCode}
          expiresAt={f.expiresAt}
        />
      )}
      {f.state === "paid" && (
        <p>Đã nhận tiền. Phòng vé sẽ cập nhật mã đặt chỗ của hãng tại đây sau khi xuất vé.</p>
      )}
      {f.ticket && (
        <div className="rounded-xl bg-white p-3 font-bold">
          <p>Mã hãng chiều đi · {f.ticket.outboundCode}</p>
          {f.ticket.inboundCode && <p>Mã hãng chiều về · {f.ticket.inboundCode}</p>}
        </div>
      )}
      <p className="text-xs">
        Tra cứu lại để cập nhật trạng thái. Hỗ trợ{" "}
        <a className="font-bold underline" href={phoneHref}>
          {hotline}
        </a>
      </p>
    </section>
  )
}
