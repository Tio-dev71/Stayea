import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { findAirports, vnDate } from "../flight"
import { StayeaFlightBookingPage } from "./stayea-flight-booking-page"
import { FlightCalendar, Passengers } from "./flight-picker"
import { FlightStatus } from "./flight-status"

describe("flight concierge", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
    HTMLElement.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })
  it("finds airports by unaccented city, airport and code", () => {
    expect(findAirports("da nang")[0]?.[0]).toBe("DAD")
    expect(findAirports("noi bai")[0]?.[0]).toBe("HAN")
    expect(findAirports("sgn")[0]?.[0]).toBe("SGN")
  })
  it("uses the Vietnamese calendar at the year boundary", () => {
    expect(vnDate(new Date("2026-12-31T17:05:00Z"))).toBe("2027-01-01")
    const choose = vi.fn()
    render(<FlightCalendar min="2026-12-31" max="2027-06-01" value="2026-12-31" choose={choose} />)
    expect(screen.getByLabelText("30/12/2026")).toBeDisabled()
    fireEvent.click(screen.getByLabelText("Tháng sau"))
    fireEvent.click(screen.getByLabelText("01/01/2027"))
    expect(choose).toHaveBeenCalledWith("2027-01-01")
  })
  it("prevents more infants than adults and seat counts above nine", () => {
    render(<Passengers value={{ adults: 2, children: 7, infants: 2 }} choose={vi.fn()} />)
    for (const name of ["Thêm Em bé", "Giảm Người lớn", "Thêm Trẻ em", "Thêm Người lớn"])
      expect(screen.getByLabelText(name)).toBeDisabled()
  })
  it("keeps the same request ID after lost response, no fabricated booking or QR", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ bookingCode: "STA-202612-ABCDEF1234567890" }))
    vi.stubGlobal("fetch", send)
    render(<StayeaFlightBookingPage />)
    fireEvent.click(screen.getByLabelText("Đảo chiều bay"))
    fireEvent.click(screen.getByText("Tìm chuyến bay"))
    await screen.findByText(/Chưa có lịch/)
    fireEvent.change(screen.getByLabelText("Họ tên người liên hệ"), { target: { value: "Khách thử" } })
    fireEvent.change(screen.getByLabelText("Số di động Việt Nam"), { target: { value: "0900000000" } })
    fireEvent.click(screen.getByText("Gửi yêu cầu báo giá"))
    await screen.findByRole("alert")
    expect(screen.queryByText("Đã nhận yêu cầu báo giá")).toBeNull()
    fireEvent.click(screen.getByText("Gửi yêu cầu báo giá"))
    await waitFor(() => expect(screen.getByText("STA-202612-ABCDEF1234567890")).toBeTruthy())
    const body = JSON.parse(send.mock.calls[1]![1].body)
    expect(body).toMatchObject({ from: "HAN", to: "PQC", adults: 1 })
    expect(body.requestId).toBeTruthy()
    expect(send.mock.calls[1]![1].body).toEqual(send.mock.calls[2]![1].body)
    expect(screen.queryByRole("img")).toBeNull()
  })
  it("does not present a payment as an issued ticket", () => {
    render(
      <FlightStatus
        bookingCode="STA-TEST"
        flight={{
          state: "paid",
          from: "PQC",
          to: "HAN",
          departure: "2027-01-01",
          adults: 1,
          children: 0,
          infants: 0,
        }}
      />,
    )
    expect(screen.getByText(/Đã thanh toán · Chờ xuất vé/)).toBeTruthy()
    expect(screen.queryByRole("img")).toBeNull()
  })
})
