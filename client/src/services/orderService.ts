import apiRequest from './api'

export interface CreateOrderData {
  address_id: number
  customer_note?: string
}

export interface CreatedOrder {
  id: string
  order_number: string
  status: string
  total_amount: string
  currency: string
  created_at: string
}

export interface Payment {
  id: string
  order_id: string
  amount: string
  currency: string
  status: string
  payment_method: string
  created_at: string
}

export interface OrderSummary {
  item_count: string
  subtotal: string
  discount_amount: string
  shipping_cost: string
  total_amount: string
  currency: string
}

export interface CreateOrderResponse {
  success: boolean
  message: string
  order: CreatedOrder
  payment: Payment
  summary: OrderSummary
}

export function createOrder( data: CreateOrderData): Promise<CreateOrderResponse> {
  return apiRequest<CreateOrderResponse>('/orders/checkout', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}