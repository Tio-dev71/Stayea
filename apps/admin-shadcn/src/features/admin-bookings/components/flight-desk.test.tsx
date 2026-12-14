import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FlightDesk } from "./flight-desk"
import { stayeaApi } from "@/lib/stayea-api-service"

const row = {
  id: "air-test",
  bookingCode: "STA-TEST",
  contact: { fullName: "Khách thử", phone: "0900000000", email: "", note: "" },
  createdAt: "2026-12-14T08:00:00Z",
  flight: {
    from: "PQC",
    to: "HAN",
    departure: "2027-01-01",
    returnDate: "2027-01-03",
    adults: 1,
    children: 0,
    infants: 0,
  },
}

function listed(state: string) {
  return Response.json({ items: [{ ...row, flight: { ...row.flight, state } }], more: false })
}

describe("flight desk", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("requires both segments and staff verification before quoting the full party", async () => {
    const api = vi
      .spyOn(stayeaApi, "fetchWithAuth")
      .mockResolvedValueOnce(listed("requested"))
      .mockResolvedValueOnce(Response.json({ flight: { state: "quoted" } }))
      .mockResolvedValueOnce(listed("quoted"))
    const { container } = render(<FlightDesk />)
    fireEvent.click(await screen.findByText(/STA-TEST/))
    const fill = (key: string, value: string) =>
      fireEvent.change(container.querySelector('[name="' + key + '"]')!, { target: { value } })
    fill("outbound", "VN123")
    fill("outboundTime", "10:00")
    fill("inbound", "VN124")
    fill("inboundTime", "15:00")
    fill("amount", "1234000")
    fill("terms", "7kg xách tay")
    fireEvent.click(screen.getByText("Xác nhận báo giá"))
    expect(api).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByLabelText(/Đã kiểm tra chỗ/))
    fireEvent.click(screen.getByText("Xác nhận báo giá"))
    await screen.findByText(/Chờ thanh toán/)
    expect(JSON.parse(String(api.mock.calls[1]![1]?.body))).toEqual({
      action: "quote",
      outbound: { number: "VN123", time: "10:00" },
      inbound: { number: "VN124", time: "15:00" },
      minutes: 15,
      terms: "7kg xách tay",
      amount: 1234000,
    })
    expect(screen.queryByText("Công bố mã hãng")).toBeNull()
  })

  it("publishes two airline codes after payment and keeps the finished request available to copy", async () => {
    const api = vi
      .spyOn(stayeaApi, "fetchWithAuth")
      .mockResolvedValueOnce(listed("paid"))
      .mockResolvedValueOnce(Response.json({ flight: { state: "issued" } }))
      .mockResolvedValueOnce(listed("issued"))
    render(<FlightDesk />)
    fireEvent.click(await screen.findByText(/STA-TEST/))
    fireEvent.change(screen.getByLabelText(/Mã đặt chỗ hãng chiều đi/), { target: { value: "QATEST" } })
    fireEvent.change(screen.getByLabelText(/Mã đặt chỗ hãng chiều về/), { target: { value: "TESTQA" } })
    fireEvent.click(screen.getByLabelText(/Đã xuất vé tại hãng/))
    fireEvent.click(screen.getByText("Công bố mã hãng"))
    await waitFor(() => expect(screen.getByLabelText(/Gồm cả yêu cầu đã đóng/)).toBeChecked())
    expect(api.mock.calls[2]?.[0]).toContain("all=true")
    expect(JSON.parse(String(api.mock.calls[1]![1]?.body))).toEqual({
      action: "issue",
      outboundCode: "QATEST",
      inboundCode: "TESTQA",
    })
    await screen.findByText(/STA-TEST.*Đã xuất vé/)
  })
})
