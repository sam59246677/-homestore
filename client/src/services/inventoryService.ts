
import apiRequest from './api'

// Inventory item returned by GET /api/inventory
export interface InventoryItem {
  id: number | null
  product_id: number
  product_name: string
  sku: string
  target_stock: number | null
  on_hand: number | null
  reserved: number | null
  available_stock: number | null
  updated_at: string | null
}

export interface InventoryListResponse {
  success: boolean
  count: number
  inventory: InventoryItem[]
}

// Common response for inventory operations
export interface InventoryActionResponse {
  success: boolean
  message: string
  inventory?: InventoryItem
  movement?: InventoryMovement | null
}

export interface InventoryMovement {
  id: number
  product_id: number
  movement_type: string
  quantity: number
  reference_type: string | null
  reference_id: number | null
  note: string | null
  created_at: string
}

// Movement history response
export interface InventoryMovementsResponse {
  success: boolean
  product: {
    product_id: number
    product_name: string
    sku: string
  }
  pagination: {
    currentPage: number
    perPage: number
    totalMovements: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }
  count: number
  movements: InventoryMovement[]
}

// Shipment item waiting for admin receipt
export interface ReceivableShipmentItem {
  shipment_item_id: number
  purchase_order_item_id: number
  purchase_order_number: string
  product_id: number
  product_name: string
  sku: string
  quantity: number
  received_quantity: number
  remaining_quantity: number
}

// Shipment waiting for admin receipt
export interface ReceivableShipment {
  id: number
  supplier_id: number
  shipment_number: string
  status: 'shipped' | 'in_transit' | 'partially_received'
  tracking_number: string | null
  shipping_note: string | null
  shipped_at: string | null
  received_at: string | null
  created_at: string
  updated_at: string
  item_count: number
  items: ReceivableShipmentItem[]
}

export interface ReceivableShipmentsResponse {
  success: boolean
  count: number
  data: ReceivableShipment[]
}

export interface ShipmentReceiptItemInput {
  shipment_item_id: number
  quantity: number
}

export interface ShipmentReceiptResponse {
  success: boolean
  message: string
  shipment: {
    id: number
    shipment_number: string
    status: string
    received_at: string | null
  }
}

// GET /api/inventory
export function getInventory(): Promise<InventoryListResponse> {
  return apiRequest<InventoryListResponse>('/inventory')
}

// POST /api/inventory
export function createInitialInventory(data: {
  product_id: number
  initial_stock: number
  note?: string
}): Promise<InventoryActionResponse> {
  return apiRequest<InventoryActionResponse>('/inventory', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

// POST /api/inventory/:productId/restock
export function restockInventory(
  productId: number,
  data: {
    quantity: number
    note?: string
  },
): Promise<InventoryActionResponse> {
  return apiRequest<InventoryActionResponse>(
    `/inventory/${productId}/restock`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
}

// POST /api/inventory/:productId/damage
export function recordInventoryDamage(
  productId: number,
  data: {
    quantity: number
    note?: string
  },
): Promise<InventoryActionResponse> {
  return apiRequest<InventoryActionResponse>(
    `/inventory/${productId}/damage`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
}

// POST /api/inventory/:productId/loss
export function recordInventoryLoss(
  productId: number,
  data: {
    quantity: number
    note?: string
  },
): Promise<InventoryActionResponse> {
  return apiRequest<InventoryActionResponse>(
    `/inventory/${productId}/loss`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
}

// POST /api/inventory/:productId/adjustment
export function adjustInventory(
  productId: number,
  data: {
    new_on_hand: number
    note?: string
  },
): Promise<InventoryActionResponse> {
  return apiRequest<InventoryActionResponse>(
    `/inventory/${productId}/adjustment`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
}

// GET /api/inventory/:productId/movements
export function getInventoryMovements(
  productId: number,
  options: {
    page?: number
    limit?: number
    movement_type?: string
  } = {},
): Promise<InventoryMovementsResponse> {
  const params = new URLSearchParams()

  if (options.page !== undefined) {
    params.set('page', String(options.page))
  }

  if (options.limit !== undefined) {
    params.set('limit', String(options.limit))
  }

  if (options.movement_type) {
    params.set('movement_type', options.movement_type)
  }

  const query = params.toString()

  return apiRequest<InventoryMovementsResponse>(
    `/inventory/${productId}/movements${query ? `?${query}` : ''}`,
  )
}

// GET /api/inventory/shipments/receivable
export function getReceivableShipments(): Promise<ReceivableShipmentsResponse> {
  return apiRequest<ReceivableShipmentsResponse>(
    '/inventory/shipments/receivable',
  )
}

// POST /api/inventory/shipments/:shipmentId/receive
export function receiveSupplierShipment(
  shipmentId: number,
  items: ShipmentReceiptItemInput[],
): Promise<ShipmentReceiptResponse> {
  return apiRequest<ShipmentReceiptResponse>(
    `/inventory/shipments/${shipmentId}/receive`,
    {
      method: 'POST',
      body: JSON.stringify({ items }),
    },
  )
}
