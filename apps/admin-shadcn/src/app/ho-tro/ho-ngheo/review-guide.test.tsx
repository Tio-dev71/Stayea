import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReviewGuide } from './review-guide'

describe('Tra cứu nơi đề nghị rà soát', () => {
  it('clears the old address when a family moves and shows the local directory when available', () => {
    render(<ReviewGuide />)
    const province = screen.getByLabelText('Tỉnh, thành phố')
    const ward = screen.getByLabelText('Xã, phường, đặc khu')
    expect(ward).toBeDisabled()
    fireEvent.change(province, { target: { value: '91' } })
    fireEvent.change(ward, { target: { value: '31078' } })
    expect(screen.getByText(/03 Mai Thị Hồng Hạnh/)).toBeVisible()
    fireEvent.change(province, { target: { value: '01' } })
    expect(ward).toHaveValue('')
    expect(screen.queryByText(/03 Mai Thị Hồng Hạnh/)).not.toBeInTheDocument()
    fireEvent.change(ward, { target: { value: '00004' } })
    expect(screen.getByRole('link', { name: /danh bạ điểm tiếp nhận/ })).toHaveAttribute('href', expect.stringContaining('hanoi.gov.vn'))
    fireEvent.change(province, { target: { value: '' } })
    expect(ward).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Cổng Dịch vụ công Quốc gia' })).toBeVisible()
  })

  it('requires an explicit review period and can print the selected guidance', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<ReviewGuide />)
    const period = screen.getByLabelText(/Kỳ rà soát ghi trong/)
    expect(screen.queryByRole('link', { name: /Mở Mẫu/ })).not.toBeInTheDocument()
    fireEvent.change(period, { target: { value: '2026' } })
    expect(screen.getByRole('link', { name: /Mở Mẫu/ })).toHaveAttribute('href', expect.stringContaining('24.signed.pdf'))
    fireEvent.change(period, { target: { value: '2027' } })
    expect(screen.getByRole('link', { name: /Mở Mẫu/ })).toHaveAttribute('href', expect.stringContaining('25-bnnmt-1.pdf'))
    fireEvent.click(screen.getByRole('button', { name: 'In hướng dẫn' }))
    expect(print).toHaveBeenCalledOnce()
    print.mockRestore()
  })
})
