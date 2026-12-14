"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  Search,
  Ticket,
  UsersRound,
} from "lucide-react"
import { hotline, phoneHref, zaloHref } from "@/lib/stayea-contact"
import { city, partyText, plusDays, shortDate, vnDate, type Party } from "../flight"
import { AirportList, FlightCalendar, Passengers, Picker } from "./flight-picker"
import { BookingLookupModal } from "./booking-lookup-modal"

type PickerId = "from" | "to" | "departure" | "returnDate" | "party"
const labels = {
  from: "Điểm khởi hành",
  to: "Điểm đến",
  departure: "Ngày đi",
  returnDate: "Ngày về",
  party: "Hành khách",
}
const icons = {
  from: PlaneTakeoff,
  to: PlaneLanding,
  departure: CalendarDays,
  returnDate: CalendarDays,
  party: UsersRound,
}
const input =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base font-normal focus:border-teal-700"
type Schedule = {
  flightNumber: string
  airlineName: string
  departureTime: string
  arrivalTime: string
  price: string
}

function RouteOptions({
  from,
  to,
  day,
  select,
}: {
  from: string
  to: string
  day: string
  select: (value: string) => void
}) {
  const [list, set] = useState<Schedule[] | null>()
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ fromAirport: from, toAirport: to, departureDate: day })
    fetch("/api/stayea/flights/search?" + params, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error()
        const json = await response.json()
        const items = json.items ?? json.data?.items
        if (!Array.isArray(items)) throw new Error()
        if (!controller.signal.aborted) set(items)
      })
      .catch(() => {
        if (!controller.signal.aborted) set(null)
      })
    return () => controller.abort()
  }, [from, to, day])
  return (
    <div className="space-y-2 border-b border-slate-200 py-4">
      <h3 className="font-bold">
        {from} → {to} · {shortDate(day)}
      </h3>
      {list === undefined ? (
        <p role="status">Đang tìm lịch bay…</p>
      ) : !list?.length ? (
        <p className="text-sm text-slate-600">
          {list === null ? "Chưa tải được lịch bay." : "Chưa có lịch tham khảo cho ngày này."} Phòng vé sẽ
          kiểm tra khi nhận yêu cầu.
        </p>
      ) : (
        <label className="block text-sm">
          Chuyến ưu tiên · Giá tham khảo mỗi khách
          <select className={input} onChange={(e) => select(e.target.value)}>
            <option value="">Linh hoạt giờ bay</option>
            {list.map((f, i) => (
              <option key={i} value={f.flightNumber + " " + f.departureTime}>
                {f.airlineName} · {f.flightNumber} · {f.departureTime} – {f.arrivalTime}
                {Number(f.price) > 0 ? " · " + Number(f.price).toLocaleString("vi-VN") + " đ" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

export function StayeaFlightBookingPage({ onNavigate }: { onNavigate?: (item: string) => void }) {
  const [from, setFrom] = useState("PQC")
  const [to, setTo] = useState("HAN")
  const [today, setToday] = useState("")
  const [departure, setDeparture] = useState("")
  const [back, setBack] = useState("")
  const [round, setRound] = useState(false)
  const [party, setParty] = useState<Party>({ adults: 1, children: 0, infants: 0 })
  const [picker, setPicker] = useState<PickerId>()
  const [lookup, setLookup] = useState(false)
  const [search, setSearch] = useState(false)
  const [outbound, setOutbound] = useState("")
  const [inbound, setInbound] = useState("")
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)
  const [success, setSuccess] = useState<{ bookingCode: string; phone: string }>()
  const pending = useRef<{ body: string; id: string } | undefined>(undefined)
  const section = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const day = vnDate()
    setToday(day)
    setDeparture(plusDays(day, 1))
  }, [])
  function reveal() {
    requestAnimationFrame(() =>
      section.current?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "start",
      }),
    )
  }
  function reset() {
    setSearch(false)
    setError("")
    setOutbound("")
    setInbound("")
  }
  function toggle(next: boolean) {
    if (next === round) return
    reset()
    setRound(next)
    if (next && back < departure)
      setBack(plusDays(departure, 3) > plusDays(today, 365) ? departure : plusDays(departure, 3))
  }
  function field(key: PickerId) {
    const Icon = icons[key]
    const code = key === "from" ? from : key === "to" ? to : ""
    const day = key === "departure" ? departure : back
    return (
      <button
        type="button"
        disabled={sending}
        aria-haspopup="dialog"
        onClick={() => {
          setToday(vnDate())
          setPicker(key)
        }}
        className="flex min-h-[76px] min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 text-left transition-colors hover:border-teal-600 focus-visible:outline-teal-700 sm:px-4"
      >
        <Icon className="size-5 shrink-0 text-teal-800" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-slate-500">{labels[key]}</span>
          <span className="mt-1 block text-sm font-bold sm:text-base">
            {code ? (
              <>
                {city(code)} <span className="text-teal-700">{code}</span>
              </>
            ) : key === "party" ? (
              partyText(party)
            ) : day ? (
              shortDate(day)
            ) : (
              "Chọn ngày"
            )}
          </span>
        </span>
        {!code && <ChevronDown size={15} className="hidden shrink-0 text-slate-400 sm:block" />}
      </button>
    )
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sending) return
    const data = new FormData(e.currentTarget)
    const phone = String(data.get("phone")).trim()
    const note = [
      outbound && "Chiều đi " + outbound,
      inbound && "Chiều về " + inbound,
      String(data.get("note")).trim(),
    ]
      .filter(Boolean)
      .join(" · ")
    const payload = {
      from,
      to,
      departure,
      returnDate: round ? back : undefined,
      ...party,
      fullName: String(data.get("name")).trim(),
      phone,
      email: String(data.get("email")).trim(),
      note,
    }
    const body = JSON.stringify(payload)
    if (pending.current?.body !== body) pending.current = { body, id: crypto.randomUUID() }
    setSending(true)
    setError("")
    try {
      const res = await fetch("/api/stayea/flight-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, requestId: pending.current.id }),
      })
      const result = await res.json()
      if (!res.ok || !result.bookingCode)
        throw new Error(result.detail || result.message || "Vui lòng kiểm tra lại yêu cầu.")
      setSuccess({ bookingCode: result.bookingCode, phone })
      pending.current = undefined
      reveal()
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof TypeError) && !(err instanceof SyntaxError)
          ? err.message
          : "Chưa thể xác nhận đã nhận yêu cầu. Vui lòng thử gửi lại.",
      )
    } finally {
      setSending(false)
    }
  }
  return (
    <main className="min-h-[80vh] bg-[#f3f8f7] pb-24 text-[#0c3b40]">
      <section className="relative isolate overflow-hidden bg-[#0c3b40] text-white">
        <div
          className="absolute inset-0 -z-10 bg-cover bg-center"
          style={{
            backgroundImage:
              "linear-gradient(95deg,rgba(4,35,44,.91),rgba(4,48,58,.62) 55%,rgba(4,48,58,.15)),url(/homepagemainbanner.png)",
          }}
        />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 pb-24 pt-8 sm:pb-32 sm:pt-14">
          <div>
            <button
              onClick={() => onNavigate?.("transport")}
              className="mb-4 text-sm text-white/90 hover:underline"
            >
              ← Di chuyển
            </button>
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Tìm vé máy bay</h1>
            <p className="mt-3 max-w-md text-sm leading-6 text-white/95 sm:text-base">
              Chọn hành trình nội địa. Phòng vé Stayea kiểm tra chỗ và báo tổng giá trước khi bạn thanh
              toán.
            </p>
          </div>
          <div aria-hidden className="hidden items-center gap-5 text-3xl font-bold lg:flex">
            {from}
            <div className="relative w-40 border-t border-dashed border-white/80">
              <Plane className="absolute -top-5 left-1/2 size-8 -translate-x-1/2 rotate-45 fill-amber-300 text-amber-300" />
            </div>
            {to}
          </div>
        </div>
      </section>

      <div className="relative mx-auto -mt-16 max-w-6xl px-3 sm:-mt-20 sm:px-5">
        {!success && (
          <div className="rounded-3xl bg-white p-4 shadow-[0_14px_45px_rgba(12,59,64,.10)] sm:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-full bg-[#edf5f3] p-1 text-sm font-bold">
                {["Một chiều", "Khứ hồi"].map((s, i) => (
                  <button
                    key={s}
                    disabled={sending}
                    aria-pressed={round === !!i}
                    onClick={() => toggle(!!i)}
                    className="rounded-full px-4 py-2 transition-colors aria-pressed:bg-[#0c3b40] aria-pressed:text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setLookup(true)}
                className="flex items-center gap-1.5 text-sm font-semibold hover:underline"
              >
                <Ticket size={18} />
                Tra cứu vé
              </button>
            </div>
            <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr]">
              <div className="relative flex flex-col gap-2 sm:flex-row sm:gap-3">
                {field("from")}
                <button
                  disabled={sending}
                  aria-label="Đảo chiều bay"
                  onClick={() => {
                    reset()
                    setFrom(to)
                    setTo(from)
                  }}
                  className="absolute right-4 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-teal-100 bg-white text-teal-800 shadow-md transition-transform hover:scale-105 sm:left-1/2 sm:-translate-x-1/2"
                >
                  <ArrowLeftRight size={18} className="rotate-90 sm:rotate-0" />
                </button>
                {field("to")}
              </div>
              <div className="flex gap-2">
                {field("departure")}
                {round && field("returnDate")}
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              {field("party")}
              <button
                disabled={sending || !departure}
                onClick={() => {
                  if (departure < vnDate()) {
                    setToday(vnDate())
                    setPicker("departure")
                    return
                  }
                  setSearch(true)
                  reveal()
                }}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#ffc958] px-8 font-bold text-[#092e34] transition-colors hover:bg-[#ffbd37] disabled:opacity-60 sm:w-2/5"
              >
                <Search size={19} />
                Tìm chuyến bay
              </button>
            </div>
          </div>
        )}

        <div ref={section} className="scroll-mt-24">
          {success ? (
            <div className="mx-auto max-w-xl space-y-4 rounded-3xl bg-white p-6 text-center shadow-lg">
              <CheckCircle2 className="mx-auto size-11 text-teal-700" />
              <h2 className="text-xl font-bold">Đã nhận yêu cầu báo giá</h2>
              <p>
                {city(from)} {round ? "⇄" : "→"} {city(to)} · {shortDate(departure)}{" "}
                {round && "– " + shortDate(back)}
              </p>
              <strong className="block select-all break-all rounded-xl bg-teal-50 p-3 font-mono">
                {success.bookingCode}
              </strong>
              <p className="text-sm leading-6">
                Lưu mã Stayea này để tra cứu cùng số điện thoại hoặc email. Phòng vé sẽ liên hệ xác nhận.
                Bạn chưa có vé và chưa cần chuyển khoản.
              </p>
              <button
                className="w-full rounded-xl bg-[#0c3b40] py-3 font-bold text-white"
                onClick={() => setLookup(true)}
              >
                Tra cứu yêu cầu
              </button>
              <button
                className="text-sm font-bold underline"
                onClick={() => {
                  reset()
                  setSuccess(undefined)
                }}
              >
                Tìm hành trình khác
              </button>
            </div>
          ) : (
            search && (
              <form
                onSubmit={submit}
                className="mt-6 grid gap-6 rounded-3xl border border-teal-900/10 bg-white p-5 sm:p-7 lg:grid-cols-2 lg:gap-12"
              >
                <div>
                  <h2 className="text-xl font-bold">Hành trình của bạn</h2>
                  <p className="mt-1 text-sm">{partyText(party)}</p>
                  <RouteOptions from={from} to={to} day={departure} select={setOutbound} />
                  {round && <RouteOptions from={to} to={from} day={back} select={setInbound} />}
                  <p className="mt-4 text-sm leading-6 text-teal-800">
                    Báo giá sẽ gồm thuế, phí và điều kiện hành lý cho cả đoàn. Gửi yêu cầu miễn phí, chưa
                    giữ chỗ.
                  </p>
                </div>
                <div className="space-y-4 text-sm font-semibold [&_label]:block">
                  <h2 className="text-xl font-bold">Nhận báo giá từ phòng vé</h2>
                  <label>
                    Họ tên người liên hệ
                    <input
                      className={input}
                      name="name"
                      autoComplete="name"
                      minLength={2}
                      maxLength={100}
                      required
                    />
                  </label>
                  <label>
                    Số di động Việt Nam
                    <input
                      className={input}
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={24}
                      required
                    />
                  </label>
                  <label>
                    Email (tùy chọn)
                    <input
                      className={input}
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                    />
                  </label>
                  <label>
                    Ghi chú (tùy chọn)
                    <textarea
                      className={input}
                      name="note"
                      rows={2}
                      maxLength={380}
                      placeholder="Giờ bay mong muốn, hành lý ký gửi…"
                    />
                  </label>
                  {error && (
                    <p role="alert" className="text-red-700">
                      {error}
                    </p>
                  )}
                  <button
                    className="w-full rounded-xl bg-[#0c3b40] py-4 text-white hover:bg-teal-800 disabled:opacity-60"
                    disabled={sending}
                  >
                    {sending ? "Đang gửi…" : "Gửi yêu cầu báo giá"}
                  </button>
                </div>
              </form>
            )
          )}
        </div>
        <div className="mx-2 mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-teal-900/15 py-6">
          <div className="flex items-center gap-3">
            <Headphones size={26} />
            <div>
              <h2 className="font-bold">Hỗ trợ từ phòng vé</h2>
              <p className="mt-1 text-sm text-slate-600">
                Đổi lịch, hoàn vé hoặc mua thêm hành lý theo điều kiện của hãng.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm font-bold">
            <a href={phoneHref}>{hotline}</a>
            <a href={zaloHref} className="rounded-full border border-teal-800 px-5 py-2">
              Chat Zalo
            </a>
          </div>
        </div>
      </div>
      {picker && (
        <Picker title={labels[picker]} close={() => setPicker(undefined)}>
          {picker === "from" || picker === "to" ? (
            <AirportList
              value={picker === "from" ? from : to}
              other={picker === "from" ? to : from}
              choose={(v) => {
                reset()
                if (picker === "from") setFrom(v)
                else setTo(v)
                setPicker(undefined)
              }}
            />
          ) : picker === "party" ? (
            <Passengers
              value={party}
              choose={(v) => {
                reset()
                setParty(v)
                setPicker(undefined)
              }}
            />
          ) : (
            <FlightCalendar
              min={picker === "returnDate" ? departure : today}
              max={plusDays(today, 365)}
              value={picker === "departure" ? departure : back}
              choose={(v) => {
                reset()
                if (picker === "departure") {
                  setDeparture(v)
                  if (back < v) setBack(v)
                } else setBack(v)
                setPicker(undefined)
              }}
            />
          )}
        </Picker>
      )}
      {lookup && (
        <BookingLookupModal
          open
          onClose={() => setLookup(false)}
          initialCode={success?.bookingCode}
          initialContact={success?.phone}
        />
      )}
    </main>
  )
}
