export interface ApiPaymentCreated {
  readonly pagoId: string
  readonly estado: string
  readonly montoCrc: number
  readonly montoUsd: number
  readonly colonesPorDolar: number
  readonly fechaTipoDeCambio: string
  readonly fuenteTipoDeCambio: string
  readonly urlAprobacionPayPal: string
}

export interface ApiPaymentCaptured {
  readonly pagoId: string
  readonly pedidoId: string | null
  readonly capturaPayPalId: string
  readonly estado: string
  readonly montoUsd: number
}
