import type { Metadata } from 'next'
import { ArrowLeft } from 'lucide-react'
import { ReviewGuide } from './review-guide'

export const metadata: Metadata = {
  title: 'Tìm nơi đề nghị rà soát hộ nghèo',
  description: 'Tra cứu đầu mối theo xã, phường, chọn mẫu giấy đề nghị rà soát hộ nghèo, hộ cận nghèo và in hướng dẫn.',
  alternates: { canonical: '/ho-tro/ho-ngheo' },
}

export default function PovertyReviewPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#f6f8f5] text-[#133d3c] print:bg-white">
      <header className="border-b border-[#d6e3df] bg-white print:hidden">
        <nav className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
          <a className="font-brand text-xl font-bold tracking-widest" href="/">STAYEA</a>
          <a className="inline-flex items-center gap-2 text-sm underline-offset-4 hover:underline" href="/"><ArrowLeft size={16} /> Trang chủ</a>
        </nav>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14 print:p-0">
        <h1 className="max-w-3xl text-3xl font-semibold leading-tight sm:text-5xl">Tìm nơi đề nghị rà soát hộ nghèo</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-slate-700">Chọn nơi gia đình cư trú để xem đầu mối tiếp nhận và mẫu đơn dành cho hộ nghèo, hộ cận nghèo. Bạn có thể tra cứu và in hướng dẫn mà không cần tài khoản.</p>
        <ReviewGuide />
        <p className="mt-8 text-xs leading-6 text-slate-600">Danh mục địa bàn được rút gọn từ dữ liệu <a className="underline" href="https://github.com/HuyChuong/vietnam-administrative-units">Địa Chỉ Việt</a> theo <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Nếu địa bàn vừa đổi tên, hãy đối chiếu <a className="underline" href="https://danhmuchanhchinh.nso.gov.vn/">danh mục của Cục Thống kê</a>.</p>
      </div>
    </main>
  )
}
