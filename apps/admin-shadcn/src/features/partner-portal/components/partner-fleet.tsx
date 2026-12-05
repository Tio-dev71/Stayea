'use client'

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { stayeaApi } from '@/lib/stayea-api-service';
import type { FleetVehicle } from '@/lib/stayea-api-service';

import type { PartnerOrderData, PartnerServiceData } from '@/features/partner-portal/types'

const statusLabel = { available: 'Sẵn sàng', rented: 'Đang thuê', maintenance: 'Bảo dưỡng' }
const field = 'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 mt-1'
const action = 'rounded-lg bg-teal-800 text-white px-4 py-2 disabled:opacity-50'

export function PartnerFleet({
  partnerId,
  services,
  orders,
  refresh,
}: {
  partnerId: string
  services: PartnerServiceData[]
  orders: PartnerOrderData[]
  refresh: () => void
}) {
  const listings = services.filter((s) => s.serviceType === 'transport')
  const [selected, setSelected] = useState('')
  const id = listings.find((s) => s.id === selected)?.id || listings[0]?.id
  return id ? (
    <section className="space-y-4 rounded-2xl border bg-white p-5 text-sm">
      <h2 className="text-lg font-bold">Đội xe và bàn giao</h2>
      <label>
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
        refresh={refresh}
      />
    </section>
  ) : null
}

function FleetRegister({
  partnerId,
  id,
  orders,
  refresh,
}: {
  partnerId: string
  id: string
  orders: PartnerOrderData[]
  refresh: () => void
}) {
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([])
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<FleetVehicle | null>(null)
  const path = `services/${encodeURIComponent(id)}`
  useEffect(() => {
    let active = true
    stayeaApi
      .fleetRequest<FleetVehicle[]>(path, "GET", undefined, partnerId)
      .then((v) => {
        if (active) setVehicles(v)
      })
      .catch((error) => {
        if (active) setMessage(error.message)
      })
    return () => {
      active = false
    }
  }, [path, revision, partnerId])

  async function submit(event: FormEvent<HTMLFormElement>, target: string, method: string) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const payload = {
      ...Object.fromEntries(data),
      maintenance: data.has('maintenance'),
      cashCollected: data.has('cashCollected'),
      driverChecked: data.has('driverChecked'),
    }
    setBusy(true)
    try {
      await stayeaApi.fleetRequest(target, method, payload, partnerId)
      form.reset()
      setEditing(null)
      setRevision((v) => v + 1)
      refresh()
      setMessage('Đã cập nhật.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể lưu.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p>
        Tổng {vehicles.length} xe · Đang thuê {vehicles.filter((v) => v.status === 'rented').length}{' '}
        · Bảo dưỡng {vehicles.filter((v) => v.status === 'maintenance').length}
      </p>
      <ul className="divide-y">
        {vehicles.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              <strong>{v.plate}</strong> ·{' '}
              {v.verifiedAt ? statusLabel[v.status] : 'Chờ xác minh hồ sơ'} · Bảo hiểm đến{' '}
              {v.insuranceUntil}
            </span>
            <button
              type="button"
              disabled={v.status === 'rented'}
              onClick={() => setEditing(v)}
              className="text-teal-800 underline"
            >
              Cập nhật
            </button>
          </li>
        ))}
      </ul>
      <form
        key={editing?.id ?? 'new'}
        onSubmit={(e) => submit(e, path, 'PUT')}
        className="grid gap-3 md:grid-cols-3"
      >
        <label>
          Biển số
          <input
            name="plate"
            className={field}
            defaultValue={editing?.plate}
            readOnly={!!editing}
            required
          />
        </label>
        <label>
          Mã hồ sơ đăng ký
          <input
            name="registrationReference"
            className={field}
            defaultValue={editing?.registrationReference}
            required
          />
        </label>
        <label>
          Bảo hiểm đến ngày
          <input
            type="date"
            name="insuranceUntil"
            className={field}
            defaultValue={editing?.insuranceUntil}
            required
          />
        </label>
        <label>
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
          <button type="button" onClick={() => setEditing(null)}>
            Hủy sửa
          </button>
        )}
      </form>
      <p className="text-xs text-slate-600">
        Khi có xe đăng ký, lịch mở bán được giới hạn theo số xe đủ điều kiện và hạn mức từng ngày.
      </p>
      {orders
        .filter((o) => ['partner_accepted', 'in_progress'].includes(o.status))
        .map((o) => {
          const returning = o.status === 'in_progress'
          return (
            <form
              key={o.id + o.status}
              className="grid gap-3 border-t pt-4 md:grid-cols-2"
              onSubmit={(e) =>
                submit(
                  e,
                  `orders/${encodeURIComponent(o.id)}/${returning ? 'return' : 'handover'}`,
                  'POST',
                )
              }
            >
              <h3 className="font-semibold md:col-span-2">
                {o.orderCode} · {o.customerName} · {o.startDate} – {o.endDate || o.startDate}
              </h3>
              {returning ? (
                <>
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
                        .filter((v) => v.status === 'available' && v.verifiedAt)
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate}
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
              <button disabled={busy} className={action}>
                {returning ? 'Ghi nhận trả xe' : 'Xác nhận giao xe'}
              </button>
            </form>
          )
        })}
      <p role="status">{message}</p>
    </>
  )
}
