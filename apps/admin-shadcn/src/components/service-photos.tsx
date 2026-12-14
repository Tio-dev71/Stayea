"use client"

import { useEffect, useRef, useState } from "react"
import Image, { type ImageProps } from "next/image"
import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react"

export function servicePhotos(cover: unknown, gallery: unknown, images?: unknown): string[] {
  const sources = [cover, ...(Array.isArray(gallery) ? gallery : []), ...(Array.isArray(images) ? images : [])]
  return [...new Set(sources.flatMap(src => typeof src === "string" && src.trim() ? [src.trim()] : []))]
}

export function ServicePhoto({ src, alt, ...props }: Omit<ImageProps, "src"> & { src: string }) {
  const [failed, setFailed] = useState<string>()
  if (!src || typeof src !== "string" || !/^(?:\/(?!\/)|https?:\/\/)/i.test(src) || failed === src) {
    return (
      <span role="img" aria-label={src ? "Không tải được ảnh" : "Chưa có ảnh"}
        className="flex size-full flex-col items-center justify-center gap-1 bg-slate-100 text-xs text-slate-600">
        <ImageOff size={20} />
        <span className="hidden sm:inline">{src ? "Không tải được ảnh" : "Chưa có ảnh"}</span>
      </span>
    )
  }
  // Public uploads are served directly by the API proxy, outside the Next.js image optimizer.
  const direct = src.startsWith("/api/uploads/") ||
    (/^https?:\/\//i.test(src) && !/^https:\/\/(images\.unsplash\.com|images\.shadcnspace\.com)\//i.test(src))
  return <Image {...props} src={src} alt={alt} unoptimized={direct || props.unoptimized} onError={() => setFailed(src)} />
}

export function ServicePhotoViewer({ photos, title, initialIndex = 0, onClose }: {
  photos: string[]
  title: string
  initialIndex?: number
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(initialIndex)
  const count = photos.length
  const current = index < count ? index : 0
  const move = (step: number) => setIndex((current + count + step) % count)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    return () => {
      dialog.close()
      document.documentElement.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }, [current])

  if (!count) return null
  return (
    <dialog
      ref={ref}
      aria-label={`Ảnh dịch vụ ${title}`}
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={event => {
        if (event.key === "ArrowLeft") move(-1)
        if (event.key === "ArrowRight") move(1)
      }}
      className="m-auto h-[92dvh] w-[96vw] max-w-6xl overflow-hidden bg-transparent p-0 text-white backdrop:bg-slate-950/95"
    >
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <span aria-live="polite" className="truncate text-sm font-semibold">Ảnh {current + 1} / {count} · {title}</span>
          <button type="button" aria-label="Đóng ảnh" onClick={onClose} className="rounded-full bg-white/15 p-3 hover:bg-white/25"><X size={20} /></button>
        </div>
        <div className="relative min-h-0 flex-1">
          <ServicePhoto key={photos[current]} src={photos[current] || ""} alt={`${title} ảnh ${current + 1}`} fill unoptimized className="object-contain" />
          {count > 1 && (
            <>
              <button type="button" aria-label="Ảnh trước" onClick={() => move(-1)} className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-3 hover:bg-black/80"><ChevronLeft size={20} /></button>
              <button type="button" aria-label="Ảnh tiếp theo" onClick={() => move(1)} className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-3 hover:bg-black/80"><ChevronRight size={20} /></button>
            </>
          )}
        </div>
        {count > 1 && (
          <div className="mx-auto flex max-w-full shrink-0 gap-2 overflow-x-auto p-1">
            {photos.map((photo, i) => (
              <button type="button" key={i} aria-label={`Xem ảnh ${i + 1}`} aria-current={current === i}
                onClick={() => setIndex(i)}
                className="relative size-14 shrink-0 overflow-hidden rounded-lg border-2 border-transparent opacity-65 aria-current:border-amber-400 aria-current:opacity-100">
                <ServicePhoto src={photo} alt="" fill sizes="56px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  )
}
