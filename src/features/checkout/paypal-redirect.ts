const PAYPAL_APPROVAL_HOSTS = new Set([
  'paypal.com',
  'www.paypal.com',
  'sandbox.paypal.com',
  'www.sandbox.paypal.com',
])

export function isSafePayPalApprovalUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      !url.username && !url.password &&
      PAYPAL_APPROVAL_HOSTS.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

export function redirectToPayPalApproval(url: string): void {
  window.location.assign(url)
}
