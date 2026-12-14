import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { stayeaPayee } from '@/app/config/stayea-payee'

type Receipt = {
  reference_number: string
  account_number: string
  transaction_content: string
  amount_in: number | string
  amount_out: number | string
  transfer_type: string
  bank_brand_name: string
}

function bookingCode(content: unknown) {
  if (typeof content !== 'string') return
  const matches = [...content.matchAll(/STAYEA[\s._-]*STA[\s_-]?(\d{6})[\s_-]?([0-9a-f]{16})/gi)]
  if (matches.length !== 1) return undefined
  return `STA-${matches[0]![1]}-${matches[0]![2]}`.toUpperCase()
}

// The notification is only a lookup hint. Never credit the caller's amount or booking code.
export async function verifySepayReceipt(hint: Record<string, unknown>, token: string) {
  const reference = hint?.referenceCode
  const code = bookingCode(hint?.content)
  const account = process.env.VIETQR_ACCOUNT_NO
  if (!token || !account || !code || hint.accountNumber !== account || hint.transferType !== 'in' ||
      typeof reference !== 'string' || !/^[A-Za-z0-9._/-]{1,100}$/.test(reference)) {
    throw new UnauthorizedException('Thông báo không đủ thông tin để xác minh với SePay.')
  }

  const url = new URL('https://userapi.sepay.vn/v2/transactions')
  url.searchParams.set('reference_number', reference)
  url.searchParams.set('transfer_type', 'in')
  let rows: Receipt[]
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error()
    const body = await response.json() as { status?: string; data?: unknown } | null
    if (body?.status !== 'success' || !Array.isArray(body.data)) throw new Error()
    rows = body.data
  } catch {
    throw new ServiceUnavailableException('Chưa thể đối chiếu giao dịch với SePay.')
  }

  const matches = rows.filter(row => row?.reference_number === reference && row.account_number === account)
  if (!matches.length) throw new ServiceUnavailableException('SePay chưa đồng bộ giao dịch.')
  const row = matches[0]!
  const amount = Number(row.amount_in)
  if (matches.length !== 1 || !/^(MB|MBBank)$/i.test(row.bank_brand_name) ||
      row.transfer_type !== 'in' || Number(row.amount_out) !== 0 ||
      !Number.isSafeInteger(amount) || amount <= 0 || amount !== Number(hint.transferAmount) ||
      bookingCode(row.transaction_content) !== code) {
    throw new UnauthorizedException('Giao dịch không khớp với dữ liệu SePay.')
  }
  return {
    referenceCode: row.reference_number,
    accountNumber: row.account_number,
    gateway: stayeaPayee.bank,
    transferType: 'in',
    transferAmount: amount,
    content: `STAYEA ${code}`,
  }
}
