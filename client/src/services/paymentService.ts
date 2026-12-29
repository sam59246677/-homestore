
import apiRequest from './api'

export interface PaymentDetails {
  id: string
  order_id: string
  amount: string
  currency: string
  status: string
  payment_method: string | null
  created_at: string
  paid_at: string | null
}

export interface PaymentOrder {
  id: string
  order_number: string
  status: string
  created_at: string
}

export interface PaymentDetailsResponse {
  success: boolean
  payment: PaymentDetails
  order: PaymentOrder
}

export interface MockPaymentResult {
  success: boolean
  message: string
  payment_id?: string
  payment_status: string
  order_id?: string
  order_status: string
}

export function getPayment( paymentId: string): Promise<PaymentDetailsResponse> {
  return apiRequest<PaymentDetailsResponse>(
    `/payments/${paymentId}`
  )
}

export function submitMockPayment( paymentId: string, status: 'successful' | 'failed'): Promise<MockPaymentResult> {
  return apiRequest<MockPaymentResult>(
    `/payments/${paymentId}/mock-result`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    }
  )
}