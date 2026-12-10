'use client'

import { useState } from 'react'
import { FileText, MapPin, Printer } from 'lucide-react'
import localities from './localities.json'

const provinces: Record<string, { name: string; wards: Record<string, string> }> = localities
const sortedProvinces = Object.entries(provinces).sort(([, a], [, b]) =>
  a.name.replace(/^(Tỉnh|Thành phố) /, '').localeCompare(b.name.replace(/^(Tỉnh|Thành phố) /, ''), 'vi'),
)
const periods = {
  '2026': {
    label: 'Xét cho năm 2026',
    note: 'Dùng Mẫu số 01 của Quyết định 24/2021/QĐ-TTg khi địa phương rà soát theo chuẩn áp dụng đến hết năm 2026.',
    form: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2021/07/24.signed.pdf#page=11',
  },
  '2027': {
    label: 'Xét cho giai đoạn 2027–2030',
    note: 'Dùng Mẫu số 01, Phụ lục I của Thông tư 25/2026/TT-BNNMT, kể cả đợt rà soát đầu kỳ tổ chức cuối năm 2026.',
    form: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/5/25-bnnmt-1.pdf#page=2',
  },
} as const
type Period = keyof typeof periods
const field = 'mt-2 block min-h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0c3b40] disabled:bg-slate-100'
const link = 'font-semibold text-teal-800 underline decoration-teal-700/50 underline-offset-4'
const portal = 'https://dichvucong.gov.vn/p/home/dvc-danh-sach-dich-vu-cong.html'
const phuQuocSource = 'https://phuquoc.angiang.gov.vn/uy-ban-nhan-dan-dac-khu-phu-quoc-cong-khai-dau-moi-tiep-nhan-yeu-cau-cung-cap-thong-tin-tren-dia-ban-dac-khu-phu-quoc'
const directories: Record<string, string> = {
  '01': 'https://ttpvhcc.hanoi.gov.vn/van-ban/cong-khai-dia-diem-cac-diem-phuc-vu-hanh-chinh-cong-thuoc-ubnd-126-xa-phuong-cac-chi-nhanh-thuoc-221356',
  '79': 'https://svhtt.hochiminhcity.gov.vn/documents/10184/422425/phu_luc_ii_signed-%2B%282%29.pdf/e87a45b7-d76d-4c50-8af4-ab35fed9b436',
}

export function ReviewGuide() {
  const [provinceId, setProvinceId] = useState('')
  const [wardId, setWardId] = useState('')
  const [period, setPeriod] = useState<Period | ''>('')
  const province = provinces[provinceId]
  const ward = province?.wards[wardId]
  const selected = period ? periods[period] : undefined

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] print:block print:space-y-5">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 print:border-0 print:p-0 print:shadow-none" aria-labelledby="area-title">
        <h2 id="area-title" className="flex items-center gap-3 text-xl font-bold tracking-tight text-[#0c3b40]"><MapPin size={36} aria-hidden="true" className="shrink-0 rounded-xl bg-[#fff5de] p-2 text-[#865c18]" /> Nơi tiếp nhận</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 print:hidden">
          <label>Tỉnh, thành phố
            <select className={field} value={provinceId} onChange={e => { setProvinceId(e.target.value); setWardId('') }}>
              <option value="">Chọn tỉnh, thành phố</option>
              {sortedProvinces.map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}
            </select>
          </label>
          <label>Xã, phường, đặc khu
            <select className={field} value={wardId} disabled={!province} onChange={e => setWardId(e.target.value)}>
              <option value="">Chọn xã, phường, đặc khu</option>
              {province && Object.entries(province.wards).sort(([, a], [, b]) => a.localeCompare(b, 'vi')).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-5 space-y-2 rounded-xl bg-[#eff6f2] p-4 leading-relaxed print:p-0" aria-live="polite">
          {ward && <h3 className="font-bold">{ward}, {province.name}</h3>}
          {wardId === '31078' ? <>
            <p>Trung tâm Phục vụ hành chính công đặc khu Phú Quốc, số 03 Mai Thị Hồng Hạnh, khu phố 2 Dương Đông.</p>
            <a className={link} href={phuQuocSource}>Xem thông báo của UBND đặc khu Phú Quốc</a>
          </> : <p>Liên hệ điểm phục vụ hành chính công tại xã, phường hoặc đặc khu nơi gia đình cư trú. Hỏi địa chỉ quầy tiếp nhận hồ sơ rà soát hộ nghèo trước khi đến hoặc gửi bưu điện.</p>}
          {ward && wardId !== '31078' && <p>
            <a className={link} href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Điểm phục vụ hành chính công ' + ward + ', ' + province.name)}>Tìm điểm tiếp nhận trên bản đồ</a>
            <span className="block text-sm">Liên hệ UBND địa phương để xác nhận địa chỉ trong kết quả tìm kiếm.</span>
          </p>}
          {ward && directories[provinceId] && <a className={link} href={directories[provinceId]}>Xem danh bạ điểm tiếp nhận của {province.name}</a>}
        </div>
        <p className="mt-4 text-sm leading-6">Để tìm kênh nộp trực tuyến, chọn địa phương rồi tìm “hộ nghèo” trên <a className={link} href={portal}>Cổng Dịch vụ công Quốc gia</a>. Nếu chưa thấy dịch vụ, hãy liên hệ điểm tiếp nhận tại địa phương.</p>
      </section>
      <section aria-labelledby="form-title" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 print:border-0 print:p-0 print:shadow-none">
        <h2 id="form-title" className="flex items-center gap-3 text-xl font-bold tracking-tight text-[#0c3b40]"><FileText size={36} aria-hidden="true" className="shrink-0 rounded-xl bg-[#fff5de] p-2 text-[#865c18]" /> Chuẩn bị giấy đề nghị</h2>
        <label className="mt-4 block max-w-lg print:hidden">Kỳ rà soát ghi trong thông báo của địa phương
          <select className={field} value={period} onChange={e => setPeriod(e.target.value as Period | '')}>
            <option value="">Chọn kỳ rà soát</option>
            {Object.entries(periods).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
          </select>
        </label>
        <div className="mt-4 space-y-2 leading-relaxed" aria-live="polite">
          {selected ? <><h3 className="font-bold">{selected.label}</h3><p>{selected.note}</p><a className={link} href={selected.form}>Mở Mẫu số 01 trong văn bản chính thức (PDF)</a></>
            : <p>Nếu chưa rõ gia đình được rà soát cho kỳ nào, hãy hỏi điểm tiếp nhận trước khi điền mẫu.</p>}
        </div>
        <p className="mt-4 text-sm leading-6">Nếu gia đình đã nằm trong danh sách rà soát định kỳ của xã, hãy kiểm tra với cán bộ phụ trách trước khi chuẩn bị thêm đơn. Khi đã nộp, dùng mã trên giấy tiếp nhận để <a className={link} href="https://dichvucong.gov.vn/p/home/dvc-tra-cuu-ho-so.html">tra cứu hồ sơ</a> hoặc hỏi tại nơi đã nộp.</p>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 lg:col-span-2">
        <p className="max-w-xl text-sm leading-6">Stayea cung cấp hướng dẫn. Chủ tịch UBND cấp xã quyết định công nhận sau khi rà soát. <a className={link} href="https://chinhphu.vn/?docid=218283&amp;orggroupid=4&amp;pageid=27160">Xem Thông tư 25/2026/TT-BNNMT</a>.</p>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-[#0c3b40] px-5 py-3 font-semibold text-white hover:bg-teal-900 print:hidden"><Printer size={17} aria-hidden="true" /> In hướng dẫn</button>
      </div>
    </div>
  )
}
