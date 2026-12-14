import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { BookingTransferPanel } from "./booking-transfer-panel"
import { hotline, phoneHref, supportEmail, zaloHref } from "@/lib/stayea-contact"

const bookingCode = "STA-202612-ABCDEF1234567890"
const transfer = {
  amount: 600000,
  qrCodeUrl: "https://img.vietqr.io/image/MB-292222288888-compact2.png",
  paymentInstructions: {
    accountNumber: "292222288888", accountName: "CTY TNHH TOP CN VA NOI DUNG SO",
    bankName: "MB", transferContent: `STAYEA ${bookingCode}`,
  },
}
const props = { transfer, totalAmount: 600000, bookingCode }
afterEach(() => { cleanup(); vi.useRealTimers() })

describe("rental and combo transfer instructions", () => {
  it("keeps the exact payment details usable when the image fails on mobile", () => {
    render(<BookingTransferPanel {...props} />)
    const qr = screen.getByRole("img")
    expect(qr.getAttribute("src")).toBe(transfer.qrCodeUrl)
    fireEvent.error(qr)
    expect(screen.queryByRole("img")).toBeNull()
    for (const value of Object.values(transfer.paymentInstructions)) expect(screen.getByText(value)).toBeTruthy()
    expect(screen.getByText("600.000 đ")).toBeTruthy()
    expect(screen.getByText("09 1900 82 38").getAttribute("href")).toBe("tel:+84919008238")
    expect(phoneHref).toBe("tel:+84919008238")
    expect(zaloHref).toBe("https://zalo.me/0919008238")
    expect(supportEmail).toBe("hi.stayea.com@gmail.com")
  })

  it.each([{ transfer: undefined }, { totalAmount: 200000 }, { bookingCode: "another-order" },
    { expiresAt: "invalid" }, { totalAmount: 0 }])("does not display an unsafe QR", override => {
    render(<BookingTransferPanel {...props} {...override} />)
    expect(screen.queryByRole("img")).toBeNull()
    expect(screen.queryByText(transfer.paymentInstructions.accountNumber)).toBeNull()
  })

  it("withdraws the QR when the actual hold expires while the panel is open", () => {
    vi.useFakeTimers()
    render(<BookingTransferPanel {...props} expiresAt={new Date(Date.now() + 2000).toISOString()} />)
    expect(screen.getByRole("img")).toBeTruthy()
    act(() => vi.advanceTimersByTime(2000))
    expect(screen.queryByRole("img")).toBeNull()
    expect(screen.getByRole("alert").textContent).toContain(hotline)
  })
})
