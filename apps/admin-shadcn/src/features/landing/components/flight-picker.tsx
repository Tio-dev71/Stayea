"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Check, ChevronLeft, ChevronRight, Minus, Plus, Search, X } from "lucide-react"
import { findAirports, plusDays, shortDate, type Party } from "../flight"

export function Picker({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const prev = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    return () => {
      el.close()
      document.documentElement.style.overflow = prev
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      className="m-auto w-full max-w-lg rounded-2xl bg-white p-0 text-[#0c3b40] shadow-xl backdrop:bg-slate-950/50 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="flex items-center justify-between bg-[#0c3b40] px-5 py-3 text-white">
          <h2 className="text-lg font-bold">{title}</h2>
          <button aria-label="Đóng" onClick={close} className="rounded-full p-2 hover:bg-white/15">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>
  )
}

export function AirportList({
  value,
  other,
  choose,
}: {
  value: string
  other: string
  choose: (s: string) => void
}) {
  const [q, setQ] = useState("")
  const results = findAirports(q)
  return (
    <>
      <label className="sticky top-0 flex items-center gap-2 border-b bg-white py-4">
        <Search size={20} />
        <input
          autoFocus
          type="search"
          aria-label="Tìm sân bay"
          placeholder="Thành phố, sân bay hoặc mã IATA"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-w-0 flex-1 rounded-md px-1 py-1"
        />
      </label>
      {!results.length && <p className="py-6">Không tìm thấy sân bay phù hợp.</p>}
      {results.map(([code, name, airport]) => (
        <button
          key={code}
          onClick={() => choose(code)}
          disabled={code === other}
          aria-pressed={code === value}
          className="flex w-full items-center gap-4 border-b border-slate-100 py-3 text-left transition-colors hover:bg-teal-50 disabled:opacity-40"
        >
          <span className="w-14 rounded-lg bg-teal-50 py-2 text-center text-sm font-bold">{code}</span>
          <span className="flex-1 font-semibold">
            {name}
            <small className="block font-normal text-slate-500">{airport || "Việt Nam"}</small>
          </span>
          {code === value && <Check size={18} />}
        </button>
      ))}
    </>
  )
}

export function FlightCalendar({
  value,
  min,
  max,
  choose,
}: {
  value: string
  min: string
  max: string
  choose: (v: string) => void
}) {
  const [month, setMonth] = useState((value || min).slice(0, 7) + "-01")
  const first = new Date(month)
  const offset = (first.getUTCDay() + 6) % 7
  const shift = (n: number) =>
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1)).toISOString().slice(0, 10)
  const count = new Date(plusDays(shift(1), -1)).getUTCDate()
  return (
    <div className="pt-3">
      <div className="flex items-center justify-between font-bold">
        <button
          aria-label="Tháng trước"
          disabled={month <= min}
          onClick={() => setMonth(shift(-1))}
          className="p-3 disabled:opacity-25"
        >
          <ChevronLeft size={20} />
        </button>
        <span aria-live="polite">
          Tháng {first.getUTCMonth() + 1} năm {first.getUTCFullYear()}
        </span>
        <button
          aria-label="Tháng sau"
          disabled={shift(1) > max}
          onClick={() => setMonth(shift(1))}
          className="p-3 disabled:opacity-25"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((label) => (
          <span key={label} className="py-3 text-slate-500">
            {label}
          </span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = plusDays(month, i)
          return (
            <button
              key={day}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              aria-label={shortDate(day)}
              aria-pressed={day === value}
              disabled={day < min || day > max}
              onClick={() => choose(day)}
              className="mx-auto aspect-square w-full max-w-12 rounded-full font-semibold transition-colors enabled:hover:bg-teal-100 aria-pressed:bg-[#0c3b40] aria-pressed:text-white aria-pressed:enabled:hover:bg-teal-900 disabled:text-slate-300"
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Passengers({ value, choose }: { value: Party; choose: (v: Party) => void }) {
  const [p, set] = useState(value)
  return (
    <>
      {(
        [
          ["adults", "Người lớn", "Từ 12 tuổi"],
          ["children", "Trẻ em", "Từ 2 đến dưới 12 tuổi"],
          ["infants", "Em bé", "Dưới 2 tuổi"],
        ] as const
      ).map(([key, name, age]) => {
        const min = key === "adults" ? Math.max(1, p.infants) : 0
        const max = key === "infants" ? p.adults : 9 - p[key === "adults" ? "children" : "adults"]
        return (
          <div key={key} className="flex items-center justify-between border-b py-5">
            <div className="font-bold">
              {name}
              <small className="block font-normal text-slate-500">{age}</small>
            </div>
            <div className="flex items-center gap-4 font-bold">
              <button
                aria-label={"Giảm " + name}
                className="rounded-full border p-3 disabled:opacity-30"
                disabled={p[key] <= min}
                onClick={() => set({ ...p, [key]: p[key] - 1 })}
              >
                <Minus size={16} />
              </button>
              {p[key]}
              <button
                aria-label={"Thêm " + name}
                className="rounded-full border p-3 disabled:opacity-30"
                disabled={p[key] >= max}
                onClick={() => set({ ...p, [key]: p[key] + 1 })}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
        )
      })}
      <p className="py-4 text-xs leading-relaxed text-slate-600">
        Mỗi người lớn đi cùng tối đa một em bé. Nếu cần trên 9 ghế, vui lòng liên hệ phòng vé.
      </p>
      <button
        onClick={() => choose(p)}
        className="w-full rounded-xl bg-[#0c3b40] py-3 font-bold text-white"
      >
        Áp dụng
      </button>
    </>
  )
}
