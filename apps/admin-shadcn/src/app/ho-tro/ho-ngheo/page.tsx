import type { Metadata } from 'next'
import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'
import { ReviewGuide } from './review-guide'

export const metadata: Metadata = {
  title: 'Tìm nơi đề nghị rà soát hộ nghèo',
  description: 'Tra cứu đầu mối theo xã, phường, chọn mẫu giấy đề nghị rà soát hộ nghèo, hộ cận nghèo và in hướng dẫn.',
  alternates: { canonical: '/ho-tro/ho-ngheo' },
}

export default function PovertyReviewPage() {
  return (
    <main id="main-content" className="min-h-screen bg-slate-50 text-slate-800 print:bg-white">
      <header className="border-b border-slate-100 bg-white print:hidden">
        <nav aria-label="Điều hướng trang hướng dẫn" className="mx-auto flex h-[70px] max-w-6xl items-center justify-between px-4 sm:px-8">
          <a href="/" aria-label="Stayea – Trang chủ" className="flex items-center gap-2.5">
            <Image src="/stayea.png" width={38} height={38} alt="" className="rounded-lg" />
            <span className="flex flex-col">
              <span className="font-brand text-xl font-bold tracking-[0.2em] text-[#0c3b40] sm:text-2xl">STAYEA</span>
              <span className="-mt-0.5 text-[7px] font-semibold tracking-[0.24em] text-slate-500">MORE THAN A STAY</span>
            </span>
          </a>
          <a className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 px-4 text-sm font-semibold text-[#0c3b40] hover:bg-slate-50" href="/"><ArrowLeft size={16} aria-hidden="true" /> Trang chủ</a>
        </nav>
      </header>
      <div className="relative isolate overflow-hidden bg-[#0c3b40] text-white print:bg-white print:text-black">
        <div aria-hidden="true" className="absolute inset-0 left-0 -z-10 sm:left-1/3 print:hidden">
          <Image src="/partner/phu-quoc-aerial.jpg" alt="" fill sizes="(max-width: 640px) 100vw, 67vw" className="object-cover object-center" />
          <div className="absolute inset-0 bg-linear-to-r from-[#0c3b40] via-[#0c3b40]/85 to-[#0c3b40]/55 sm:via-[#0c3b40]/55 sm:to-transparent" />
        </div>
        <div className="mx-auto max-w-6xl px-4 py-9 sm:px-8 sm:py-14 print:p-0">
          <h1 className="max-w-xl text-balance text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Tìm nơi đề nghị rà soát hộ nghèo</h1>
          <p className="mt-4 max-w-lg text-sm leading-6 sm:text-base">Chọn nơi gia đình cư trú để tìm điểm tiếp nhận và mẫu đơn dành cho hộ nghèo, hộ cận nghèo. Bạn có thể in hướng dẫn mà không cần tài khoản.</p>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-9 print:p-0">
        <ReviewGuide />
        <p className="mt-8 text-xs leading-6 text-slate-600">Danh mục địa bàn được rút gọn từ dữ liệu <a className="underline" href="https://github.com/HuyChuong/vietnam-administrative-units">Địa Chỉ Việt</a> theo <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Nếu địa bàn vừa đổi tên, hãy đối chiếu <a className="underline" href="https://danhmuchanhchinh.nso.gov.vn/">danh mục của Cục Thống kê</a>.</p>
      </div>
    </main>
  )
}
