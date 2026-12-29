
import apiRequest from './api'

export interface CartItem {
  id: string
  cart_id: string
  product_id: string
  quantity: number
  product_name: string
  sku: string
  image_url: string | null
  unit_price: number | string
  line_total: number | string
  currency: string
  on_hand: number
  reserved: number
  available_stock: number
}

export interface CartSummary {
  total_items: number
  subtotal: number
  currency: string
}

export interface CartResponse {
  success: boolean
  cart: {
    id: string
    user_id: string
    status: string
    created_at?: string
    updated_at?: string
  } | null
  items: CartItem[]
  summary: CartSummary
}

export interface CartActionResponse {
  success: boolean
  message: string
  item?: CartItem
  pricing?: {
    unit_price: number | string
    line_total: number | string
    currency: string
  }
  available_stock?: number
  deleted_item?: unknown
  deleted_items?: number
}

export function getCart(): Promise<CartResponse> {
  return apiRequest<CartResponse>('/cart')
}

export function addCartItem(productId: number, quantity: number) {
  return apiRequest('/cart/items', {
    method: 'POST',
    body: JSON.stringify({
      product_id: productId,
      quantity,
    }),
  })
}

export function updateCartItem(
  productId: string | number,
  quantity: number,
): Promise<CartActionResponse> {
  return apiRequest<CartActionResponse>(
    `/cart/items/${productId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    },
  )
}

export function removeCartItem(
  productId: string | number,
): Promise<CartActionResponse> {
  return apiRequest<CartActionResponse>(
    `/cart/items/${productId}`,
    {
      method: 'DELETE',
    },
  )
}

export function clearCart(): Promise<CartActionResponse> {
  return apiRequest<CartActionResponse>('/cart', {
    method: 'DELETE',
  })
}
