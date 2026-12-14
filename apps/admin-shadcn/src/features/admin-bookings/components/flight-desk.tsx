"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Plane } from "lucide-react"
import { toast } from "sonner"
import { stayeaApi } from "@/lib/stayea-api-service"
import { flightLabels, partyText, tripLines, type AirRequest } from "@/features/landing/flight"

type Row = {
  id: string
  bookingCode: string
  createdAt: string
  flight: AirRequest
  contact: { fullName: string; phone: string; email: string; note: string }
}
const endpoint = "/api/stayea/flight-requests"
const button =
  "rounded-lg bg-[#0c3b40] px-4 py-2 font-bold text-white hover:bg-teal-800 disabled:opacity-40"
const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 font-normal"
function RequestRow({ item, refresh }: { item: Row; refresh: (closed: boolean) => void }) {
  const { flight: f, contact, bookingCode } = item
  const [busy, setBusy] = useState(false)
  const [decline, setDecline] = useState(false)
  const [error, setError] = useState("")
  const legs = f.returnDate ? ["outbound", "inbound"] : ["outbound"]
  const expiry = f.expiresAt
    ? new Date(f.expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : ""
  async function change(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const leg = (s: string) => ({ number: data.get(s), time: data.get(s + "Time") })
    const payload = decline
      ? { action: "decline", reason: data.get("reason") }
      : f.state === "paid"
        ? {
            action: "issue",
            outboundCode: data.get("outbound"),
            inboundCode: f.returnDate ? data.get("inbound") : undefined,
          }
        : {
            action: "quote",
            outbound: leg("outbound"),
            inbound: f.returnDate ? leg("inbound") : undefined,
            amount: Number(data.get("amount")),
            minutes: Number(data.get("minutes")),
            terms: data.get("terms"),
          }
    setBusy(true)
    setError("")
    try {
      const res = await stayeaApi.fetchWithAuth(endpoint + "/" + item.id, {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
      const result = await res.json()
      if (!res.ok || !result.flight)
        throw new Error(result.detail || result.message || "Không thể lưu thay đổi.")
      toast.success("Đã cập nhật mục Tra cứu vé. Hãy gửi thông tin cho khách.")
      refresh(decline || f.state === "paid")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được thay đổi. Hãy tải lại dữ liệu.")
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    const lines = [
      "STAYEA · " + bookingCode,
      flightLabels[f.state],
      ...tripLines(f),
      partyText(f),
      f.reason,
      f.quote && "Tổng gồm thuế, phí " + f.quote.amount.toLocaleString("vi-VN") + " đ",
      f.quote?.terms,
      f.state === "quoted" && "Thanh toán trước " + expiry + " (giờ Việt Nam) trong mục Tra cứu vé.",
      f.ticket && "Mã hãng chiều đi " + f.ticket.outboundCode,
      f.ticket?.inboundCode && "Mã hãng chiều về " + f.ticket.inboundCode,
      "Vào https://stayea.com/flight-booking → Tra cứu vé với mã Stayea và số điện thoại đã đăng ký.",
    ]
    try {
      await navigator.clipboard.writeText(lines.filter(Boolean).join("\n"))
      toast.success("Đã sao chép để gửi khách.")
    } catch {
      toast.error("Không sao chép được. Vui lòng chọn thông tin thủ công.")
    }
  }
  return (
    <details className="border-t border-slate-200 py-3">
      <summary className="cursor-pointer text-sm font-semibold text-teal-950">
        {bookingCode} · {f.from} {f.returnDate ? "⇄" : "→"} {f.to} · {contact.fullName} ·{" "}
        {flightLabels[f.state]}
      </summary>
      <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
        <div className="space-y-2 break-words">
          <div>
            {new Date(item.createdAt).toLocaleString("vi-VN")} ·{" "}
            <a className="underline" href={"tel:" + contact.phone}>
              {contact.phone}
            </a>{" "}
            {contact.email}
          </div>
          {tripLines(f).map((line) => (
            <p key={line} className="font-bold">
              {line}
            </p>
          ))}
          <p>{partyText(f)}</p>
          <p>{contact.note}</p>
          {f.quote && (
            <p>
              {f.quote.amount.toLocaleString("vi-VN")} đ · {f.quote.terms}
            </p>
          )}
          {f.state === "quoted" && <p>Hạn thanh toán {expiry} (giờ Việt Nam)</p>}
          {f.reason && <p>{f.reason}</p>}
          {f.ticket && (
            <p>
              Mã hãng {f.ticket.outboundCode} {f.ticket.inboundCode}
            </p>
          )}
          <button className="font-semibold text-teal-800 underline" onClick={copy}>
            Sao chép nội dung gửi khách
          </button>
        </div>
        {["requested", "quoted", "paid"].includes(f.state) && (
          <form onSubmit={change} className="space-y-3 rounded-xl bg-slate-50 p-4 text-xs font-semibold">
            {decline ? (
              <label>
                Lý do từ chối
                <input className={field} required minLength={3} maxLength={300} name="reason" />
              </label>
            ) : f.state === "requested" ? (
              <>
                {legs.map((key, i) => (
                  <div className="flex gap-3" key={key}>
                    <label className="min-w-0 flex-1">
                      Số hiệu {i ? "chiều về" : "chiều đi"}
                      <input required name={key} className={field} placeholder="VN123" maxLength={8} />
                    </label>
                    <label>
                      Giờ bay (VN)
                      <input required name={key + "Time"} type="time" className={field} />
                    </label>
                  </div>
                ))}
                <label className="block">
                  Tổng cả đoàn gồm thuế, phí (đ)
                  <input required type="number" min={1} max={9999999999} name="amount" className={field} />
                </label>
                <label className="block">
                  Hành lý và điều kiện vé
                  <textarea name="terms" required minLength={3} maxLength={600} className={field} />
                </label>
                <label className="block">
                  Hạn thanh toán
                  <select className={field} name="minutes">
                    {[15, 30, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} phút
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex gap-2">
                  <input type="checkbox" required /> Đã kiểm tra chỗ và tổng giá với hãng. Khách sẽ thấy QR
                  ngay sau khi lưu.
                </label>
              </>
            ) : f.state === "paid" ? (
              <>
                {legs.map((key, i) => (
                  <label className="block" key={key}>
                    Mã đặt chỗ hãng {i ? "chiều về" : "chiều đi"}
                    <input required minLength={5} maxLength={10} name={key} className={field} />
                  </label>
                ))}
                <label className="flex gap-2">
                  <input type="checkbox" required /> Đã xuất vé tại hãng và đối chiếu đúng khách.
                </label>
              </>
            ) : (
              <p>Chờ SePay xác nhận. Nếu khách đã chuyển tiền, hãy kiểm tra đối soát trước khi hủy.</p>
            )}
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            {(decline || f.state !== "quoted") && (
              <button className={button} disabled={busy}>
                {decline ? "Xác nhận từ chối" : f.state === "paid" ? "Công bố mã hãng" : "Xác nhận báo giá"}
              </button>
            )}
            {f.state !== "paid" && (
              <button
                type="button"
                className="ml-3 py-2 text-red-800 underline"
                disabled={busy}
                onClick={() => setDecline(!decline)}
              >
                {decline ? "Quay lại" : "Từ chối yêu cầu"}
              </button>
            )}
          </form>
        )}
      </div>
    </details>
  )
}

export function FlightDesk() {
  const [page, setPage] = useState(0)
  const [all, setAll] = useState(false)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<{ items: Row[]; more: boolean }>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let stale = false
    async function load() {
      setError(false)
      try {
        const res = await stayeaApi.fetchWithAuth(endpoint + "?page=" + page + "&all=" + all)
        const result = await res.json()
        if (!res.ok || !Array.isArray(result.items)) throw new Error()
        if (!stale) setData(result)
      } catch {
        if (!stale) setError(true)
      }
    }
    void load()
    const timer = setInterval(load, 30000)
    return () => {
      stale = true
      clearInterval(timer)
    }
  }, [page, all, revision])
  return (
    <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-4 py-2">
        <h2 className="mr-auto flex items-center gap-2 font-bold">
          <Plane size={19} />
          Phòng vé máy bay
        </h2>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={all}
            onChange={() => {
              setPage(0)
              setAll(!all)
            }}
          />
          Gồm cả yêu cầu đã đóng
        </label>
        <button className="text-xs font-semibold underline" onClick={() => setRevision((n) => n + 1)}>
          Tải lại phòng vé
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          Không tải được phòng vé. Vui lòng thử lại.
        </p>
      ) : !data ? (
        <p>Đang tải…</p>
      ) : !data.items.length ? (
        <p className="py-1 text-sm text-slate-500">Không có yêu cầu trên trang này.</p>
      ) : (
        data.items.map(
          (row) =>
            row.flight && (
              <RequestRow
                key={row.id + row.flight.state}
                item={row}
                refresh={(closed) => {
                  setPage(0)
                  if (closed) setAll(true)
                  setRevision((n) => n + 1)
                }}
              />
            ),
        )
      )}
      {(page > 0 || data?.more) && (
        <div className="flex gap-3 text-sm">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Trang trước
          </button>
          {page + 1}
          <button disabled={!data?.more} onClick={() => setPage(page + 1)}>
            Trang sau
          </button>
        </div>
      )}
    </section>
  )
}
