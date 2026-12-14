import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { stayeaApi } from "@/lib/stayea-api-service"
import { AdminCatalogModerationTable } from "./admin-catalog-moderation-table"
import { AdminOrderApprovalQueue } from "./admin-order-approval-queue"
import { BookingsPage } from "@/features/landing/components/bookings-page"

vi.mock("@/lib/stayea-realtime", () => ({ useStayeaRealtime: () => undefined }))

const order = {
  id: "order", orderCode: "ORD-QA", bookingId: "booking", serviceTitle: "EVO",
  status: "pending_admin", paymentMethod: "vietqr", paymentStatus: "unpaid", canPreapprove: true,
  serviceImages: ["/api/uploads/evo.png"], totalAmount: "200000", partnerPayoutAmount: "180000",
  commissionAmount: "20000", startDate: "2027-02-01", endDate: "2027-02-02",
}

describe("booked service and admin actions", () => {
  afterEach(() => { vi.restoreAllMocks() })

  it("shows the booked vehicle instead of a hotel and shows vehicle quantity", async () => {
    vi.spyOn(stayeaApi, "getProfile").mockResolvedValue(null)
    vi.spyOn(stayeaApi, "getUserBookings").mockResolvedValue([{
      ...order, bookingType: "transport", status: "pending", title: "EVO", imageUrl: order.serviceImages[0],
      details: { serviceId: "scooter" }, quantity: 1, guestCount: 2,
    }])
    render(<BookingsPage />)
    expect(await screen.findByAltText("EVO")).toHaveAttribute("src", expect.stringContaining("/api/uploads/evo.png"))
    expect(screen.getByText("1 xe")).toBeVisible()
    expect(screen.getByText("Chờ thanh toán")).toBeVisible()
    expect(screen.queryByText("Quản lý đặt phòng")).toBeNull()
  })

  it("preapproves without dispatch, then reloads and allows a reasoned rejection", async () => {
    const approved = { ...order, status: "admin_approved", canPreapprove: false }
    vi.spyOn(stayeaApi, "getAdminOrdersQueue").mockResolvedValueOnce([order]).mockResolvedValueOnce([approved]).mockResolvedValue([])
    const approve = vi.spyOn(stayeaApi, "adminApproveOrder").mockResolvedValue(approved)
    const reject = vi.spyOn(stayeaApi, "adminRejectOrder").mockResolvedValue(true)
    const count = vi.fn()
    render(<AdminOrderApprovalQueue onCountChange={count} />)
    fireEvent.click(await screen.findByRole("button", { name: "Duyệt trước" }))
    expect(approve).toHaveBeenCalledWith(order.id, undefined, undefined, true)
    fireEvent.click(await screen.findByRole("button", { name: /Đã duyệt, chờ thanh toán \(1\)/ }))
    vi.spyOn(window, "prompt").mockReturnValueOnce(null).mockReturnValue("Khách đổi lịch")
    fireEvent.click(screen.getByText("Từ chối"))
    expect(reject).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText("Từ chối"))
    expect(reject).toHaveBeenCalledWith(order.id, "Khách đổi lịch", "admin_approved")
    await waitFor(() => expect(screen.queryByText("ORD-QA")).toBeNull())
    expect(count).toHaveBeenLastCalledWith(0)
  })

  it("does not offer approval for expired holds or cancelled bookings", async () => {
    vi.spyOn(stayeaApi, "getAdminOrdersQueue").mockResolvedValue([{ ...order, expired: true }, { ...order, id: "other", status: "cancelled" }])
    render(<AdminOrderApprovalQueue />)
    fireEvent.click(await screen.findByRole("button", { name: /Tất cả \(2\)/ }))
    expect(screen.getByText("Hết hạn giữ chỗ")).toBeVisible()
    expect(screen.queryByText("Duyệt trước")).toBeNull()
    expect(screen.queryByText("Từ chối")).toBeNull()
  })

  it("requires confirmation and keeps the listing when archival is blocked", async () => {
    vi.spyOn(stayeaApi, "getAdminServices").mockResolvedValue([{ id: "ev", title: "EVO", price: "200000", status: "active", serviceType: "transport" }])
    const remove = vi.spyOn(stayeaApi, "deleteAdminService").mockRejectedValue(new Error("Còn xe chưa trả"))
    vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true)
    render(<AdminCatalogModerationTable />)
    const button = await screen.findByRole("button", { name: "Xóa dịch vụ EVO" })
    fireEvent.click(button)
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(button)
    await waitFor(() => expect(button).toBeEnabled())
    expect(remove).toHaveBeenCalledWith("ev")
    expect(screen.getByText("EVO")).toBeVisible()
  })
})
