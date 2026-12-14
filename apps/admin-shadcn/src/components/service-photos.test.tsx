import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { servicePhotos, ServicePhoto, ServicePhotoViewer } from "./service-photos"

describe("service photos", () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
  })
  afterEach(cleanup)

  it("loads an uploaded cover directly instead of sending it through /_next/image", () => {
    const src = "/api/uploads/scooter.png"
    render(<ServicePhoto src={src} alt="EVO" fill />)
    expect(screen.getByAltText("EVO")).toHaveProperty("src", new URL(src, document.baseURI).href)
    expect(screen.getByAltText("EVO")).not.toHaveAttribute("srcset")
  })

  it("keeps the cover first and includes all ten photos even when repeated in both fields", () => {
    const photos = Array.from({ length: 10 }, (_, i) => `/api/uploads/${i}.jpg`)
    expect(servicePhotos(photos[0], [null, "", ...photos.slice(1)], photos)).toEqual(photos)
    expect(servicePhotos("", undefined, null)).toEqual([])
  })

  it("can navigate past a broken photo to the last image and wrap to the first", () => {
    const close = vi.fn()
    render(<ServicePhotoViewer photos={["/one.jpg", "/two.jpg", "/three.jpg"]} initialIndex={1} title="EVO" onClose={close} />)
    const dialog = screen.getByRole("dialog")
    fireEvent.error(screen.getByAltText("EVO ảnh 2"))
    expect(screen.getByRole("img", { name: "Không tải được ảnh" })).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Ảnh tiếp theo" }))
    expect(screen.getByAltText("EVO ảnh 3")).toHaveProperty("src", new URL("/three.jpg", document.baseURI).href)
    fireEvent.keyDown(dialog, { key: "ArrowRight" })
    expect(screen.getByAltText("EVO ảnh 1")).toBeVisible()
    fireEvent.keyDown(dialog, { key: "ArrowLeft" })
    expect(screen.getByAltText("EVO ảnh 3")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Đóng ảnh" }))
    expect(close).toHaveBeenCalledOnce()
  })

  it("omits unnecessary arrows for a single photo and restores scrolling on close", () => {
    const { unmount } = render(<ServicePhotoViewer title="EVO" photos={["/api/uploads/one.png"]} onClose={vi.fn()} />)
    expect(screen.queryByRole("button", { name: "Ảnh trước" })).toBeNull()
    expect(document.documentElement.style.overflow).toBe("hidden")
    unmount()
    expect(document.documentElement.style.overflow).toBe("")
  })
})
