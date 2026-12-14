import type { BookingResult } from "@/lib/stayea-api-service"

export const airports = [
  ["PQC", "Phú Quốc", "Kiên Giang"],
  ["HAN", "Hà Nội", "Nội Bài"],
  ["SGN", "TP. Hồ Chí Minh", "Tân Sơn Nhất · Sài Gòn"],
  ["DAD", "Đà Nẵng", ""],
  ["CXR", "Nha Trang", "Cam Ranh"],
  ["HPH", "Hải Phòng", "Cát Bi"],
  ["HUI", "Huế", "Phú Bài"],
  ["VCA", "Cần Thơ", ""],
  ["VCS", "Côn Đảo", "Cỏ Ống"],
  ["DLI", "Đà Lạt", "Liên Khương"],
  ["VCL", "Chu Lai", "Quảng Nam"],
  ["UIH", "Quy Nhơn", "Phù Cát"],
  ["BMV", "Buôn Ma Thuột", "Đắk Lắk"],
  ["CAH", "Cà Mau", ""],
  ["VKG", "Rạch Giá", ""],
  ["TBB", "Tuy Hòa", "Phú Yên"],
  ["PXU", "Pleiku", "Gia Lai"],
  ["VDH", "Đồng Hới", "Quảng Bình"],
  ["VII", "Vinh", "Nghệ An"],
  ["THD", "Thanh Hóa", "Thọ Xuân"],
  ["VDO", "Vân Đồn", "Quảng Ninh"],
  ["DIN", "Điện Biên", "Điện Biên Phủ"],
] as const
export function findAirports(query: string) {
  const fold = (v: string) =>
    v
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("đ", "d")
      .replace(/[^a-z0-9]/g, "")
  return airports.filter((a) => fold(a.join(" ")).includes(fold(query)))
}
export function vnDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}
export const plusDays = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const shortDate = (day: string) => day.split("-").reverse().join("/")
export const city = (code: string) => airports.find((a) => a[0] === code)?.[1] || code
export const flightLabels = {
  requested: "Chờ báo giá",
  quoted: "Đã báo giá · Chờ thanh toán",
  paid: "Đã thanh toán · Chờ xuất vé",
  issued: "Đã xuất vé",
  closed: "Đã đóng hoặc hết hạn",
  declined: "Phòng vé từ chối",
  refunded: "Đã hoàn tiền",
}
export type Party = { adults: number; children: number; infants: number }
export const partyText = (p: Party) =>
  [p.adults + " người lớn", p.children && p.children + " trẻ em", p.infants && p.infants + " em bé"]
    .filter(Boolean)
    .join(", ")
type Leg = { number: string; time: string }
export type AirRequest = Party & {
  from: string
  to: string
  departure: string
  returnDate?: string
  state: keyof typeof flightLabels
  expiresAt?: string
  transfer?: BookingResult["transfer"]
  quote?: { outbound: Leg; inbound?: Leg; amount: number; terms: string }
  ticket?: { outboundCode: string; inboundCode?: string }
  reason?: string
}
export function tripLines(f: AirRequest) {
  const line = (a: string, b: string, d: string, leg?: Leg) =>
    `${a} → ${b} · ${shortDate(d)}${leg ? " · " + leg.number + " · " + leg.time : ""}`
  return [
    line(f.from, f.to, f.departure, f.quote?.outbound),
    ...(f.returnDate ? [line(f.to, f.from, f.returnDate, f.quote?.inbound)] : []),
  ]
}
