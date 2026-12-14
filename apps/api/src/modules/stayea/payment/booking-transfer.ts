import { ServiceUnavailableException } from '@nestjs/common'

import { stayeaPayee } from '@/app/config/stayea-payee'

export function isExpiredHold(booking: { status: string; details?: { metadata?: Record<string, unknown> } | null }) {
  const expiry = booking.details?.metadata?.expiresAt
  return booking.status === 'pending' && typeof expiry === 'string' && !(Date.parse(expiry) > Date.now())
}

export function bookingTransfer(bookingCode: string, amount: number) {
  const bankId = process.env.VIETQR_BANK_ID || stayeaPayee.bank
  const accountNumber = process.env.VIETQR_ACCOUNT_NO
  const accountName = process.env.VIETQR_ACCOUNT_NAME
  if (process.env.NODE_ENV === 'production' && (!accountNumber || !accountName)) {
    throw new ServiceUnavailableException('Thanh toán chuyển khoản tạm thời chưa được cấu hình.')
  }
  const account = accountNumber || stayeaPayee.account
  const holder = accountName || stayeaPayee.holder
  const transferContent = `STAYEA ${bookingCode}`
  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: transferContent,
    accountName: holder,
  })
  return {
    amount,
    qrCodeUrl: `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(account)}-compact2.png?${params}`,
    paymentInstructions: {
      bankName: bankId,
      accountNumber: account,
      accountName: holder,
      transferContent,
      amount,
    },
  }
}
