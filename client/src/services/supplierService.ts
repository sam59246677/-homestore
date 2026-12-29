
import apiRequest from './api'

export interface Supplier {
  id: number
  name: string
  is_active: boolean
}

export interface SupplierProduct {
  id: number
  product_id: number
  name: string
  sku: string
  model_number: string | null
  purchase_price: number | string
  supplier_stock: number
  currency: string
  is_active: boolean
}

export interface UpdateSupplierProductData {
  purchase_price: number
  supplier_stock: number
}

export interface AvailablePurchaseOrderItem {
  purchase_order_id: number | string
  purchase_order_number: string
  purchase_order_status: string
  currency: string
  purchase_order_item_id: number | string
  supplier_product_id: number | string
  product_id: number | string
  product_name: string
  sku: string
  model_number: string | null
  purchased_quantity: number
  allocated_quantity: number
  remaining_quantity: number
}

export interface ShipmentItem {
  shipment_item_id: number | string
  purchase_order_item_id: number | string
  purchase_order_number: string
  product_id: number | string
  product_name: string
  sku: string
  quantity: number
  received_quantity: number
  remaining_quantity: number
}

export interface SupplierShipment {
  id: number | string
  supplier_id: number | string
  shipment_number: string
  status: 'pending'| 'shipped'| 'in_transit'| 'partially_received'| 'received'| 'cancelled'
  tracking_number: string | null
  shipping_note: string | null
  shipped_at: string | null
  received_at: string | null
  created_at: string
  updated_at: string
  item_count: number
  items: ShipmentItem[]
}

interface SupplierResponse {
  success: boolean
  data: Supplier
}

interface SupplierProductsResponse {
  success: boolean
  data: SupplierProduct[]
}

interface UpdateSupplierProductResponse {
  success: boolean
  message: string
  data: SupplierProduct
}

interface AvailablePurchaseOrderItemsResponse {
  success: boolean
  data: AvailablePurchaseOrderItem[]
}

interface SupplierShipmentsResponse {
  success: boolean
  count: number
  data: SupplierShipment[]
}

interface ShipmentResponse {
  success: boolean
  message: string
  data?: SupplierShipment
  shipment?: SupplierShipment
}

export async function getSupplier(): Promise<Supplier> {
  const response = await apiRequest<SupplierResponse>('/supplier/me')
  return response.data
}

export async function getSupplierProducts(): Promise<SupplierProduct[]> {
  const response =
    await apiRequest<SupplierProductsResponse>('/supplier/products')

  return response.data
}

export async function updateSupplierProduct(
  productId: number,
  data: UpdateSupplierProductData,
): Promise<SupplierProduct> {
  const response = await apiRequest<UpdateSupplierProductResponse>(
    `/supplier/products/${productId}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    },
  )

  return response.data
}

export async function getAvailablePurchaseOrderItems(): Promise<
  AvailablePurchaseOrderItem[]
> {
  const response =
    await apiRequest<AvailablePurchaseOrderItemsResponse>(
      '/supplier/purchase-orders/available',
    )

  return response.data
}

export async function getSupplierShipments(): Promise<SupplierShipment[]> {
  const response =  await apiRequest<SupplierShipmentsResponse>('/supplier/shipments')

  return response.data
}

export async function createSupplierShipment(data: {
  items: {
    purchase_order_item_id: number
    quantity: number
  }[]
  tracking_number?: string
  shipping_note?: string
}): Promise<SupplierShipment> {
  const response = await apiRequest<ShipmentResponse>('/supplier/shipments', {
    method: 'POST',
    body: JSON.stringify(data),
  })

  if (!response.shipment && !response.data) {
    throw new Error('Shipment response did not contain shipment data.')
  }

  return (response.shipment ?? response.data)!
}

export async function shipSupplierShipment( shipmentId: number,): Promise<SupplierShipment> {
  const response = await apiRequest<ShipmentResponse>(
    `/supplier/shipments/${shipmentId}/ship`,
    {
      method: 'PATCH',
    },
  )

  if (!response.shipment && !response.data) {
    throw new Error('Shipment response did not contain shipment data.')
  }

  return (response.shipment ?? response.data)!
}