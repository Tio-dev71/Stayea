import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PartnerCreateServiceModal } from "./partner-create-service-modal"
import type { PartnerServiceData } from "../types"

const electric: PartnerServiceData = {
  id: "ev", partnerId: "owner", serviceType: "transport", title: "Evo200 giao tại sân bay",
  location: "Phú Quốc", price: "150000", unit: "ngày", images: ["/bike.jpg"], status: "active",
  attributes: { vehicleType: "Xe máy điện", transmission: "Động cơ điện", totalUnits: 3 },
}

describe("partner motorbike rental", () => {
  afterEach(cleanup)

  it("publishes electric drive instead of the previous gearbox and restores it when switching back", () => {
    const save = vi.fn()
    const { container } = render(
      <PartnerCreateServiceModal isOpen businessType="transport" onClose={vi.fn()} onSaveService={save} />
    )
    const type = screen.getByLabelText("Phân loại xe")
    const drive = screen.getByLabelText("Loại truyền động")
    fireEvent.change(drive, { target: { value: "Số sàn (MT)" } })
    fireEvent.change(type, { target: { value: "Xe máy điện" } })
    expect(drive).toBeDisabled()
    expect(drive).toHaveValue("Động cơ điện")
    fireEvent.change(type, { target: { value: "Xe máy số" } })
    expect(drive).toBeEnabled()
    expect(drive).toHaveValue("Số sàn (MT)")
    fireEvent.change(type, { target: { value: "Xe máy điện" } })
    fireEvent.change(screen.getByPlaceholderText(/Evo200/), { target: { value: electric.title } })
    fireEvent.submit(container.querySelector("form")!)
    expect(save.mock.calls[0][0]).toMatchObject({
      serviceType: "transport", title: electric.title,
      attributes: { vehicleType: "Xe máy điện", transmission: "Động cơ điện", hasDriver: false },
    })
  })

  it("keeps fleet size on edit and does not carry electric drive into the next listing", () => {
    const update = vi.fn()
    const props = { isOpen: true, businessType: "transport" as const, onClose: vi.fn(), onSaveService: vi.fn(), onUpdateService: update }
    const { container, rerender } = render(<PartnerCreateServiceModal {...props} serviceToEdit={electric} />)
    expect(screen.getByLabelText("Phân loại xe")).toHaveValue("Xe máy điện")
    fireEvent.submit(container.querySelector("form")!)
    expect(update).toHaveBeenCalledWith("ev", expect.objectContaining({
      attributes: expect.objectContaining(electric.attributes),
    }))
    rerender(<PartnerCreateServiceModal {...props} />)
    expect(screen.getByLabelText("Phân loại xe")).not.toHaveValue("Xe máy điện")
    expect(screen.getByLabelText("Loại truyền động")).toHaveValue("Số tự động (AT)")
  })
})
