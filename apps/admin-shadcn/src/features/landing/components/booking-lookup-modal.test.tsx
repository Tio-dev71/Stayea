import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BookingLookupModal } from './booking-lookup-modal'

describe('ticket lookup dismissal', () => {
  it('keeps the form open during interaction and dismisses a click that starts outside', () => {
    // jsdom lacks the native dialog methods. Viewport placement is checked in Chrome.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
    const onClose = vi.fn()
    render(<BookingLookupModal open onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Tra cứu đơn & E-Ticket QR' })
    const input = screen.getByLabelText(/Mã đặt chỗ STAYEA/)
    fireEvent.pointerDown(input)
    fireEvent.click(input)
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu vé điện tử' }))
    expect(screen.getByText(/Vui lòng nhập đầy đủ/)).toBeVisible()
    fireEvent.pointerDown(input)
    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(dialog)
    fireEvent.click(dialog)
    expect(onClose).toHaveBeenCalledOnce()
  })
})
