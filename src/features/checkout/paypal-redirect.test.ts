import { describe, expect, it } from 'vitest'
import { isSafePayPalApprovalUrl } from './paypal-redirect'

describe('URL de aprobación PayPal', () => {
  it.each([
    'https://www.sandbox.paypal.com/checkoutnow?token=abc',
  ])('acepta el host HTTPS de PayPal: %s', (url) => {
    expect(isSafePayPalApprovalUrl(url)).toBe(true)
  })

  it.each([
    'http://www.sandbox.paypal.com/checkoutnow?token=abc',
    'https://www.paypal.com/checkoutnow?token=abc',
    'https://paypal.com.attacker.example/checkoutnow',
    'https://attacker.example/paypal.com',
    '/pago/resultado?resultado=aprobado',
  ])('rechaza URLs de aprobación que no son HTTPS PayPal: %s', (url) => {
    expect(isSafePayPalApprovalUrl(url)).toBe(false)
  })
})
