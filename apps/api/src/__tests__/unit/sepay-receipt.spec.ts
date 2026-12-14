import { afterEach, describe, expect, it, vi } from 'vitest'
import { envSchema } from '@/app/config/env.schema'
import { verifySepayReceipt } from '@/modules/stayea/payment/sepay-receipt'
import { StayeaPaymentService } from '@/modules/stayea/payment/stayea-payment.service'

const env = {
  NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), ALLOWED_ORIGINS: 'https://stayea.com',
  PAYMENT_WEBHOOK_SECRET: 'test-value', SEPAY_API_KEY: 'isolated-test',
  VIETQR_BANK_ID: 'MB', VIETQR_ACCOUNT_NO: '292222288888', VIETQR_ACCOUNT_NAME: 'CTY TNHH TOP CN VA NOI DUNG SO',
}
const hint = {
  accountNumber: env.VIETQR_ACCOUNT_NO, transferType: 'in', transferAmount: 600000,
  content: 'STAYEA STA-202612-1234567890ABCDEF', referenceCode: 'FT12345678',
}
const receipt = {
  account_number: hint.accountNumber, transfer_type: 'in', amount_in: 600000, amount_out: 0,
  bank_brand_name: 'MB', transaction_content: hint.content, reference_number: hint.referenceCode,
}

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('SePay recipient and bank receipt verification', () => {
  it('prevents deploying the former sample recipient or a different account', () => {
    expect(envSchema.safeParse(env).success).toBe(true)
    for (const override of [{ VIETQR_ACCOUNT_NO: '0988776655' }, { VIETQR_BANK_ID: 'ACB' },
      { VIETQR_ACCOUNT_NAME: 'CONG TY CP STAYEA' }, { SEPAY_API_KEY: 'your-sepay-webhook-api-key' }]) {
      expect(envSchema.safeParse({ ...env, ...override }).success).toBe(false)
    }
  })

  it.each([
    [], [receipt, receipt], [{ ...receipt, amount_in: 1000 }], [{ ...receipt, account_number: '0988776655' }],
    [{ ...receipt, transfer_type: 'out' }], [{ ...receipt, reference_number: 'OTHER' }],
    [{ ...receipt, transaction_content: 'STAYEA STA-202612-1111111111111111' }],
    [{ ...receipt, transaction_content: 'TOPIFY' }], [{ ...receipt, bank_brand_name: 'ACB' }],
  ].map(data => ({ data })))('rejects missing, ambiguous or mismatched bank records', async ({ data }) => {
    vi.stubEnv('VIETQR_ACCOUNT_NO', hint.accountNumber)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'success', data })))
    await expect(verifySepayReceipt(hint, 'test')).rejects.toThrow()
  })

  it('fails closed without exposing the access token or falling back to posted payment data', async () => {
    vi.stubEnv('VIETQR_ACCOUNT_NO', hint.accountNumber)
    vi.stubEnv('SEPAY_VERIFY_WITH_API', 'true')
    vi.stubEnv('SEPAY_API_KEY', 'test')
    const read = vi.fn().mockRejectedValue(new Error('network down'))
    vi.stubGlobal('fetch', read)
    const db = { select: vi.fn() }
    const service = new StayeaPaymentService(db as any)
    await expect(service.handleSepayWebhook(hint, 'Apikey test')).rejects.toThrow('đối chiếu')
    expect(db.select).not.toHaveBeenCalled()
    expect(read.mock.calls[0]?.[0].href).toBe('https://userapi.sepay.vn/v2/transactions?reference_number=FT12345678&transfer_type=in')
  })

  it('cannot initiate another transfer after a rental hold has expired', async () => {
    const db = {
      select: vi.fn().mockReturnThis(), from: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ status: 'pending', paymentStatus: 'unpaid', finalAmount: '600000',
        details: { metadata: { expiresAt: new Date(Date.now() - 1).toISOString() } } }]),
    }
    await expect(new StayeaPaymentService(db as any).initiatePayment('user', {
      bookingId: 'expired', gatewayProvider: 'vietqr',
    })).rejects.toThrow('không còn đủ điều kiện')
  })
})
