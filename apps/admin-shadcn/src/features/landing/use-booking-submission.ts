"use client"

import { useRef } from "react"
import { stayeaApi } from "@/lib/stayea-api-service"
import type { CreateBookingPayload } from "@/lib/stayea-api-service"

export function useBookingSubmission() {
  const pending = useRef<{ body: string; key: string } | null>(null)
  return async (payload: CreateBookingPayload) => {
    const body = JSON.stringify(payload)
    if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() }
    const key = pending.current.key
    const result = await stayeaApi.createBooking({ ...payload, requestId: key })
    if (result.success && pending.current?.key === key) pending.current = null
    return result
  }
}
