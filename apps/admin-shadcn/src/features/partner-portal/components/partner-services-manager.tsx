"use client"

import { servicePhotos, ServicePhoto, ServicePhotoViewer } from "@/components/service-photos"
import { useState } from "react"
import {
  Building2,
  Calendar,
  Car,
  Compass,
  Edit3,
  Image as ImageIcon,
  MapPin,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react"
import { PartnerCreateServiceModal } from "./partner-create-service-modal"
import type { PartnerProfileData, PartnerServiceData } from "../types"

interface PartnerServicesManagerProps {
  profile: PartnerProfileData
  services: PartnerServiceData[]
  onAddService: (newService: Omit<PartnerServiceData, "id" | "partnerId">) => void
  onToggleStatus: (serviceId: string) => void
  onDeleteService: (serviceId: string) => Promise<void>
  onGoToInventory?: (serviceId: string) => void
  onUpdateService?: (serviceId: string, updatedData: Partial<PartnerServiceData>) => Promise<boolean> | void
}

export function PartnerServicesManager({
  profile,
  services,
  onAddService,
  onToggleStatus,
  onDeleteService,
  onGoToInventory,
  onUpdateService,
}: PartnerServicesManagerProps) {
  const [preview, setPreview] = useState<{ title: string; photos: string[] } | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [editingService, setEditingService] = useState<PartnerServiceData | null>(null)

  const filteredServices = services.filter((s) =>
    s.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.location.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const getServiceBadge = (type: string) => {
    switch (type) {
      case "stay":
        return { label: "Homestay / Villa", color: "bg-emerald-50 text-emerald-800 border-emerald-200", icon: Building2 }
      case "transport":
        return { label: "Xe Vận Chuyển", color: "bg-blue-50 text-blue-700 border-blue-200", icon: Car }
      case "experience":
        return { label: "Tour Trải Nghiệm", color: "bg-amber-50 text-amber-700 border-amber-200", icon: Compass }
      default:
        return { label: "Dịch vụ", color: "bg-teal-50 text-teal-700 border-teal-200", icon: Sparkles }
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <span>Danh Sách Dịch Vụ Của Bạn</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
              {services.length} mục
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Quản lý homestay, đội xe hoặc tour trải nghiệm đang mở bán trên nền tảng STAYEA
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm kiếm dịch vụ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 shadow-xs"
            />
          </div>

          {/* Add Service Button */}
          <button
            onClick={() => {
              setEditingService(null)
              setIsCreateModalOpen(true)
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Dịch Vụ Mới</span>
          </button>
        </div>
      </div>

      {/* Partner Approval Notice */}
      {profile.status !== "approved" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-semibold">
            Hồ sơ cơ sở &ldquo;{profile.businessName}&rdquo; đang ở trạng thái chờ Admin xác minh.
          </p>
          <p className="mt-1 text-amber-800">
            Bạn vẫn có thể tạo trước dịch vụ và khai báo đội xe, nhưng chỉ có thể bật trạng thái{" "}
            <strong>Đang mở bán</strong> sau khi Admin STAYEA duyệt hồ sơ đối tác.
          </p>
        </div>
      )}

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 shadow-xs">
          <Building2 className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-700">Chưa có dịch vụ nào</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Bấm &quot;Thêm Dịch Vụ Mới&quot; để bắt đầu niêm yết homestay, đội xe hoặc tour của bạn lên STAYEA.
          </p>
          <button
            onClick={() => {
              setEditingService(null)
              setIsCreateModalOpen(true)
            }}
            className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Dịch Vụ Ngay</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredServices.map((service) => {
            const badge = getServiceBadge(service.serviceType)
            const isActive = service.status === "active"
            const isPendingApproval = service.status === "pending_approval"
            const totalUnits = Number(service.attributes?.totalUnits) || Number(service.attributes?.capacity) || 1
            const photos = servicePhotos(undefined, service.images)

            return (
              <div
                key={service.id}
                className={`group flex flex-col justify-between overflow-hidden rounded-2xl bg-white border transition-all ${
                  isActive
                    ? "border-slate-200/90 hover:border-slate-300 shadow-xs hover:shadow-md"
                    : "border-slate-200 opacity-60 bg-slate-50/50"
                }`}
              >
                {/* Image & Badges */}
                <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                  <button
                    type="button"
                    aria-label={`Xem ảnh ${service.title}`}
                    disabled={!photos.length}
                    onClick={() => setPreview({ title: service.title, photos })}
                    className="absolute inset-0 cursor-zoom-in disabled:cursor-default"
                  >
                    <ServicePhoto
                      src={photos[0] || ""}
                      alt={service.title}
                      fill
                      unoptimized
                      className="object-cover motion-safe:group-hover:scale-105 transition-transform duration-500"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-80" />
                  </button>

                  {/* Top Badges */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span
                      className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider rounded-lg border backdrop-blur-md flex items-center gap-1 shadow-xs ${badge.color}`}
                    >
                      <badge.icon className="w-3 h-3" />
                      <span>{badge.label}</span>
                    </span>

                    {/* Status Toggle Switch */}
                    <button
                      onClick={() => onToggleStatus(service.id)}
                      title={
                        isPendingApproval && profile.status !== "approved"
                          ? "Hồ sơ đối tác cần được Admin duyệt trước khi bật mở bán"
                          : undefined
                      }
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 backdrop-blur-md border transition-colors cursor-pointer shadow-xs ${
                        isActive
                          ? "bg-white/95 text-emerald-800 border-emerald-300"
                          : isPendingApproval
                            ? "bg-amber-50/95 text-amber-800 border-amber-300"
                            : "bg-white/95 text-slate-600 border-slate-300"
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>
                        {isActive
                          ? "Đang mở bán"
                          : isPendingApproval
                            ? "Chờ Admin duyệt"
                            : "Đã tạm dừng"}
                      </span>
                    </button>
                  </div>

                  {/* Image Count Badge & Price Tag */}
                  <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-end justify-between">
                    {/* Image count badge */}
                    <span className="px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-white text-[11px] font-medium flex items-center gap-1 border border-white/20">
                      <ImageIcon className="w-3 h-3 text-emerald-400" />
                      <span>{photos.length} ảnh</span>
                    </span>

                    {/* Price Tag */}
                    <div className="text-right">
                      <div className="text-lg font-extrabold text-white tracking-tight drop-shadow-md">
                        {Number.parseInt(service.price).toLocaleString("vi-VN")} ₫
                        <span className="text-xs font-normal text-slate-200">
                          /{service.unit || "đêm"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm line-clamp-1 group-hover:text-emerald-700 transition-colors">
                      {service.title}
                    </h3>
                    <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{service.location}</span>
                    </div>

                    {/* Capacity & Attributes Badges */}
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {/* Sức chứa / Đội xe */}
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-emerald-600" />
                        <span>
                          {service.serviceType === "transport"
                            ? `Đội xe: ${totalUnits} xe sẵn có`
                            : service.serviceType === "experience"
                            ? `Sức chứa: ${totalUnits} khách/ngày`
                            : `Quy mô: ${totalUnits} phòng/căn`}
                        </span>
                      </span>

                      {service.attributes?.vehicleType && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] text-blue-700 font-medium">
                          {service.attributes.vehicleType}
                        </span>
                      )}
                      {service.attributes?.transmission && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-700 font-medium">
                          {service.attributes.transmission}
                        </span>
                      )}
                      {service.attributes?.bedrooms && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-700 font-medium">
                          {service.attributes.bedrooms} Phòng ngủ
                        </span>
                      )}
                      {service.attributes?.duration && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] text-amber-700 font-medium">
                          {service.attributes.duration}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    {onGoToInventory && (
                      <button
                        onClick={() => onGoToInventory(service.id)}
                        className="flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold transition-colors cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Lịch & Tồn chỗ</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1.5 ml-auto">
                      {/* Edit Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingService(service)
                          setIsCreateModalOpen(true)
                        }}
                        aria-label={`Chỉnh sửa dịch vụ ${service.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                        title="Chỉnh sửa dịch vụ, sức chứa & ảnh"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      {/* Delete Button */}
                      <button
                        type="button"
                        disabled={deleting !== null}
                        aria-busy={deleting === service.id}
                        onClick={async () => {
                          if (!window.confirm(
                            `Xóa dịch vụ “${service.title}” khỏi danh sách và ngừng nhận đặt mới?\n\nHệ thống vẫn lưu lịch sử đơn${service.serviceType === "transport" ? " và hồ sơ xe" : ""}. Nếu chỉ muốn tạm dừng, hãy tắt mở bán.`
                          )) return
                          setDeleting(service.id)
                          try {
                            await onDeleteService(service.id)
                          } finally {
                            setDeleting(null)
                          }
                        }}
                        aria-label={`Xóa dịch vụ ${service.title}`}
                        className="p-1.5 rounded-lg text-slate-500 disabled:opacity-40 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Xóa dịch vụ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create / Edit Service Modal */}
      {preview && <ServicePhotoViewer {...preview} onClose={() => setPreview(null)} />}
      <PartnerCreateServiceModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setEditingService(null)
        }}
        businessType={editingService?.serviceType === "transport" ? "transport" : editingService?.serviceType === "experience" ? "tour" : profile.businessType}
        onSaveService={onAddService}
        serviceToEdit={editingService}
        onUpdateService={onUpdateService}
      />
    </div>
  )
}
