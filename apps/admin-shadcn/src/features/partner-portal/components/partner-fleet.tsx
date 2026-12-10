'use client'

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { stayeaApi } from '@/lib/stayea-api-service';
import type { FleetVehicle } from '@/lib/stayea-api-service';

import type { PartnerOrderData, PartnerServiceData } from '@/features/partner-portal/types'

const statusLabel = { available: 'Sẵn sàng', rented: 'Đang thuê', maintenance: 'Bảo dưỡng' }
const field = 'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 mt-1'
const action = 'rounded-lg bg-teal-800 text-white px-4 py-2 disabled:opacity-50 cursor-pointer'

function todayYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function PartnerFleet({
  partnerId,
  services,
  orders,
  fleetRevision = 0,
  refresh,
  onFleetChange,
}: {
  partnerId: string
  services: PartnerServiceData[]
  orders: PartnerOrderData[]
  fleetRevision?: number
  refresh: () => void
  onFleetChange?: () => void
}) {
  const listings = services.filter((s) => s.serviceType === 'transport')
  const [selected, setSelected] = useState('')
  const id = listings.find((s) => s.id === selected)?.id || listings[0]?.id
  return id ? (
    <section className="space-y-4 rounded-2xl border bg-white p-5 text-sm">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Đội xe và bàn giao</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Mỗi dịch vụ là 1 dòng xe. Nhập 1 biển số hoặc nhiều biển số cách nhau bằng dấu phẩy (<code>,</code>) để đăng ký nhanh nhiều xe cùng lúc.
        </p>
      </div>
      <label className="block font-medium text-slate-700">
        Dịch vụ xe
        <select className={field} value={id} onChange={(e) => setSelected(e.target.value)}>
          {listings.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <FleetRegister
        partnerId={partnerId}
        key={id}
        id={id}
        orders={orders.filter((o) => o.serviceId === id)}
        fleetRevision={fleetRevision}
        refresh={refresh}
        onFleetChange={onFleetChange}
      />
    </section>
  ) : null
}

function FleetRegister({
  partnerId,
  id,
  orders,
  fleetRevision = 0,
  refresh,
  onFleetChange,
}: {
  partnerId: string
  id: string
  orders: PartnerOrderData[]
  fleetRevision?: number
  refresh: () => void
  onFleetChange?: () => void
}) {
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([])
  const [handovers, setHandovers] = useState<{orderId: string; vehicleId: string; returnedAt: string | null}[]>([])
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<FleetVehicle | null>(null)
  const path = `services/${encodeURIComponent(id)}`
  const today = todayYmd()
  useEffect(() => {
    let active = true
    Promise.all([
      stayeaApi.fleetRequest<FleetVehicle[]>(path, "GET", undefined, partnerId),
      stayeaApi.fleetRequest<typeof handovers>(path + "/handovers", "GET", undefined, partnerId),
    ]).then(([fleet, records]) => {
      if (active) { setVehicles(fleet); setHandovers(records) }
    })
      .catch((error) => {
        if (active) setMessage(error.message)
      })
    return () => {
      active = false
    }
  }, [path, revision, fleetRevision, partnerId])

  async function submitVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const rawPlate = String(data.get('plate') || '')
    const registrationReference = String(data.get('registrationReference') || '').trim()
    const insuranceUntil = String(data.get('insuranceUntil') || '').trim()
    const maintenance = data.has('maintenance')

    if (!insuranceUntil || insuranceUntil < today) {
      setMessage(`Ngày hết hạn bảo hiểm (${insuranceUntil || 'trống'}) đã qua hạn. Vui lòng chọn ngày từ ${today} trở đi.`)
      return
    }

    const plates = editing
      ? [rawPlate.trim()]
      : rawPlate
          .split(/[\n,;]+/)
          .map((p) => p.trim())
          .filter(Boolean)

    if (plates.length === 0) {
      setMessage('Vui lòng nhập ít nhất 1 biển số xe.')
      return
    }

    setBusy(true)
    try {
      let okCount = 0
      const errors: string[] = []
      for (const plate of plates) {
        try {
          await stayeaApi.fleetRequest(
            path,
            'PUT',
            { plate, registrationReference, insuranceUntil, maintenance },
            partnerId,
          )
          okCount++
        } catch (err) {
          errors.push(`${plate}: ${err instanceof Error ? err.message : 'Lỗi'}`)
        }
      }
      if (okCount > 0) {
        form.reset()
        setEditing(null)
        setRevision((v) => v + 1)
        refresh()
        onFleetChange?.()
      }
      if (errors.length === 0) {
        setMessage(
          editing
            ? 'Đã cập nhật thông tin xe.'
            : `Đã đăng ký ${okCount} xe thành công (đang chờ Admin xác minh tại mục Duyệt Đội Xe).`,
        )
      } else {
        setMessage(`Đã lưu ${okCount}/${plates.length} xe. Lỗi: ${errors.join(' · ')}`)
      }
    } finally {
      setBusy(false)
    }
  }

  async function submitOrderAction(event: FormEvent<HTMLFormElement>, target: string) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const payload = target.endsWith('/return') ? {
      vehicleId: data.get('vehicleId'), note: data.get('note'),
      maintenance: data.has('maintenance'), cashCollected: data.has('cashCollected'),
    } : {
      vehicleId: data.get('vehicleId'), pickupLocation: data.get('pickupLocation'),
      contractReference: data.get('contractReference'), driverChecked: data.has('driverChecked'),
    }
    setBusy(true)
    try {
      await stayeaApi.fleetRequest(target, 'POST', payload, partnerId)
      form.reset()
      setRevision((v) => v + 1)
      refresh()
      onFleetChange?.()
      setMessage('Đã cập nhật trạng thái bàn giao.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể lưu.')
    } finally {
      setBusy(false)
    }
  }

  const verifiedValidCount = vehicles.filter(
    (v) => v.verifiedAt && v.status !== 'maintenance' && v.insuranceUntil >= today,
  ).length
  const open = handovers.filter(h => !h.returnedAt)
  const dueDate = (orderId: string) => {
    const order = orders.find(o => o.id === orderId)
    return order?.endDate || order?.startDate
  }
  const dueToday = open.filter(h => dueDate(h.orderId) === today).length
  const overdue = open.filter(h => (dueDate(h.orderId) || today) < today).length
  const pendingCount = vehicles.filter((v) => !v.verifiedAt).length

  return (
    <>
      <div className="grid grid-cols-3 gap-2" aria-label="Lịch bàn giao hôm nay">
        {[
          ["Cần giao hôm nay", orders.filter(o => o.startDate === today && ['partner_accepted', 'in_progress'].includes(o.status)).reduce((n,o) => n + Math.max(0, o.quantity - handovers.filter(h => h.orderId === o.id).length), 0)],
          ["Dự kiến trả hôm nay", dueToday],
          ["Quá hạn trả", overdue],
        ].map(([label, count]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><strong className="block text-xl">{count}</strong>{label}</div>)}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
          Tổng {vehicles.length} xe
        </span>
        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-800">
          Đủ điều kiện mở bán: {verifiedValidCount}
        </span>
        {pendingCount > 0 && (
          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-800">
            Chờ Admin xác minh: {pendingCount}
          </span>
        )}
        <span className="rounded-full bg-slate-50 border border-slate-200 px-2.5 py-1 text-slate-600">
          Đang thuê {vehicles.filter((v) => v.status === 'rented').length} · Bảo dưỡng{' '}
          {vehicles.filter((v) => v.status === 'maintenance').length}
        </span>
      </div>
      <ul className="divide-y">
        {vehicles.map((v) => {
          const isExpired = v.insuranceUntil < today
          return (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="font-mono text-slate-900">{v.plate}</strong>
                {v.verifiedAt ? (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Đã xác minh · {statusLabel[v.status]}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    Chờ Admin xác minh
                  </span>
                )}
                <span className="text-xs text-slate-600">
                  Bảo hiểm đến{' '}
                  <strong className={isExpired ? 'text-rose-600' : 'text-slate-800'}>
                    {v.insuranceUntil}
                  </strong>
                </span>
                {isExpired && (
                  <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                    Bảo hiểm đã hết hạn — bấm Cập nhật để gia hạn
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label={`Cập nhật thông tin xe biển số ${v.plate}`}
                disabled={v.status === 'rented'}
                onClick={() => setEditing(v)}
                className="text-teal-800 underline text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Cập nhật
              </button>
            </li>
          )
        })}
      </ul>
      <form
        key={editing?.id ?? 'new'}
        onSubmit={submitVehicle}
        className="grid gap-3 md:grid-cols-3"
      >
        <label className="text-xs font-medium text-slate-700">
          {editing ? 'Biển số' : 'Biển số (có thể nhập nhiều biển cách nhau dấu phẩy)'}
          <input
            name="plate"
            className={field}
            placeholder={editing ? undefined : 'VD: 68P1-111.11, 68P1-222.22'}
            defaultValue={editing?.plate}
            readOnly={!!editing}
            required
          />
        </label>
        <label className="text-xs font-medium text-slate-700">
          Mã hồ sơ đăng ký
          <input
            name="registrationReference"
            className={field}
            placeholder="VD: Chính chủ / Cavet 2026"
            defaultValue={editing?.registrationReference}
            required
          />
        </label>
        <label className="text-xs font-medium text-slate-700">
          Bảo hiểm đến ngày
          <input
            type="date"
            name="insuranceUntil"
            min={today}
            className={field}
            defaultValue={editing?.insuranceUntil}
            required
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            name="maintenance"
            defaultChecked={editing?.status === 'maintenance'}
          />{' '}
          Tạm ngưng để bảo dưỡng
        </label>
        <button className={action} disabled={busy}>
          {editing ? 'Lưu thay đổi' : 'Đăng ký xe'}
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Hủy sửa
          </button>
        )}
      </form>
      <p className="text-xs text-slate-600">
        Khi có xe đăng ký, lịch mở bán được giới hạn theo số xe <strong>đã được Admin xác minh</strong> và còn hạn bảo hiểm.
      </p>
      {orders
        .filter((o) => ['partner_accepted', 'in_progress'].includes(o.status))
        .map((o) => {
          const records = handovers.filter(h => h.orderId === o.id)
          const rented = records.filter(h => !h.returnedAt)
          const canDeliver = records.length < o.quantity && o.startDate <= today &&
            ((o.endDate || o.startDate) > today || o.startDate === today)
          const actions = [...(canDeliver ? ['handover'] : []), ...(rented.length ? ['return'] : [])]
          return actions.map(actionType => {
            const returning = actionType === 'return'
            return (
            <form
              key={o.id + actionType}
              className="grid gap-3 border-t pt-4 md:grid-cols-2"
              onSubmit={(e) =>
                submitOrderAction(
                  e,
                  `orders/${encodeURIComponent(o.id)}/${returning ? 'return' : 'handover'}`,
                )
              }
            >
              <h3 className="font-semibold md:col-span-2">
                {o.orderCode} · {o.customerName} · {o.startDate} – {o.endDate || o.startDate}
              </h3>
              {returning ? (
                <>
                  <label>
                    Biển số trả
                    <select className={field} name="vehicleId" required>
                      {rented.map(h => <option key={h.vehicleId} value={h.vehicleId}>{vehicles.find(v => v.id === h.vehicleId)?.plate || h.vehicleId}</option>)}
                    </select>
                  </label>
                  <label>
                    Tình trạng khi trả xe
                    <input className={field} name="note" required />
                  </label>
                  <label>
                    <input type="checkbox" name="maintenance" /> Cần bảo dưỡng trước lượt tiếp theo
                  </label>
                  <label>
                    <input type="checkbox" name="cashCollected" /> Đã thu đủ tiền nếu khách trả trực
                    tiếp
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Xe bàn giao
                    <select className={field} name="vehicleId" required defaultValue="">
                      <option value="">Chọn xe</option>
                      {vehicles
                        .filter(
                          (v) =>
                            v.status === 'available' &&
                            Boolean(v.verifiedAt) &&
                            v.insuranceUntil >= (o.endDate || today) && !records.some(h => h.vehicleId === v.id),
                        )
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate} (BH đến {v.insuranceUntil})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Mã hợp đồng
                    <input className={field} name="contractReference" required />
                  </label>
                  <label>
                    Điểm giao xe
                    <input className={field} name="pickupLocation" required />
                  </label>
                  <label>
                    <input name="driverChecked" type="checkbox" required /> Đã kiểm tra điều kiện
                    người lái và ký hợp đồng
                  </label>
                </>
              )}
              <button type="submit" disabled={busy} className={action}>
                {busy
                  ? 'Đang xử lý…'
                  : returning
                    ? 'Ghi nhận trả xe'
                    : 'Xác nhận giao xe'}
              </button>
            </form>
          )
          })
        })}
      {message && (
        <p role="status" className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800">
          {message}
        </p>
      )}
    </>
  )
}
