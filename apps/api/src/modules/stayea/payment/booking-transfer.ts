import { ServiceUnavailableException } from '@nestjs/common'

export function bookingTransfer(bookingCode: string, amount: number) {
  const bankId = process.env.VIETQR_BANK_ID || 'MB'
  const accountNumber = process.env.VIETQR_ACCOUNT_NO
  const accountName = process.env.VIETQR_ACCOUNT_NAME
  if (process.env.NODE_ENV === 'production' && (!accountNumber || !accountName)) {
    throw new ServiceUnavailableException('Thanh toán chuyển khoản tạm thời chưa được cấu hình.')
  }
  const account = accountNumber || '292222288888'
  const holder = accountName || 'CTY TNHH TOP CN VA NOI DUNG SO'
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
