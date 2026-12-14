import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { stayeaApi } from "@/lib/stayea-api-service"
import { PartnerServicesManager } from "./partner-services-manager"
import type { PartnerProfileData, PartnerServiceData } from "../types"

const service: PartnerServiceData = {
  id: "service", partnerId: "owner", serviceType: "transport", title: "Honda Wave",
  location: "Phú Quốc", price: "150000", unit: "ngày", images: [], attributes: {}, status: "active",
}

describe("partner service removal", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("explains retention, respects cancellation and blocks repeated clicks while saving", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true)
    let complete!: () => void
    const remove = vi.fn(() => new Promise<void>(resolve => { complete = resolve }))
    render(
      <PartnerServicesManager
        profile={{ status: "approved", businessType: "transport" } as PartnerProfileData}
        services={[service]}
        onAddService={vi.fn()}
        onToggleStatus={vi.fn()}
        onDeleteService={remove}
      />,
    )
    const button = screen.getByRole("button", { name: "Xóa dịch vụ Honda Wave" })
    fireEvent.click(button)
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("hồ sơ xe"))
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith(service.id)
    complete()
    await waitFor(() => expect(button).toBeEnabled())
  })

  it("uses the owner's service list and forwards conflict details to the partner", async () => {
    const fetch = vi.spyOn(stayeaApi, "fetchWithAuth")
      .mockResolvedValueOnce(Response.json({ data: [{ ...service, status: "inactive" }] }))
      .mockResolvedValueOnce(Response.json({ detail: "Có xe chưa trả." }, { status: 409 }))
    expect((await stayeaApi.getPartnerServices("owner"))[0].status).toBe("inactive")
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/stayea/partner/services?partnerId=owner")
    expect(await stayeaApi.deletePartnerService("service", "owner")).toEqual({ ok: false, error: "Có xe chưa trả." })
  })
})
