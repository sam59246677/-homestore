
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getSupplier, getSupplierProducts, updateSupplierProduct,  getAvailablePurchaseOrderItems, getSupplierShipments, createSupplierShipment, shipSupplierShipment} from '../services/supplierService'
import type {  SupplierProduct,  UpdateSupplierProductData,  AvailablePurchaseOrderItem,  SupplierShipment,} from '../services/supplierService'

function SupplierDashboardPage() {
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<'products' | 'shipments'>('products')
  const [editingProductId, setEditingProductId] = useState<number | null>(null)
  const [purchasePrice, setPurchasePrice] = useState('')
  const [supplierStock, setSupplierStock] = useState('')
  const [selectedItems, setSelectedItems] = useState<  Record<number, string> >({})
  const [trackingNumber, setTrackingNumber] = useState('')
  const [shippingNote, setShippingNote] = useState('')

  const supplierQuery = useQuery({
    queryKey: ['supplier', 'me'],
    queryFn: getSupplier,
    retry: false,
  })

  const productsQuery = useQuery({
    queryKey: ['supplier', 'products'],
    queryFn: getSupplierProducts,
    retry: false,
  })

  const availableItemsQuery = useQuery({
    queryKey: ['supplier', 'available-purchase-orders'],
    queryFn: getAvailablePurchaseOrderItems,
    retry: false,
  })

  const shipmentsQuery = useQuery({
    queryKey: ['supplier', 'shipments'],
    queryFn: getSupplierShipments,
    retry: false,
  })

  const updateMutation = useMutation({
    mutationFn: ({
      productId,
      data,
    }: {
      productId: number
      data: UpdateSupplierProductData
    }) => updateSupplierProduct(productId, data),

    onSuccess: (updatedProduct) => {
      queryClient.setQueryData<SupplierProduct[]>(
        ['supplier', 'products'],
        (oldProducts) =>
          oldProducts?.map((product) =>
            product.id === updatedProduct.id
              ? { ...product, ...updatedProduct }
              : product,
          ),
      )

      setEditingProductId(null)
      setPurchasePrice('')
      setSupplierStock('')
    },
  })

  const createShipmentMutation = useMutation({
    mutationFn: createSupplierShipment,

    onSuccess: async () => {
      setSelectedItems({})
      setTrackingNumber('')
      setShippingNote('')

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['supplier', 'shipments'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['supplier', 'available-purchase-orders'],
        }),
      ])
    },
  })

  const shipMutation = useMutation({
    mutationFn: shipSupplierShipment,

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['supplier', 'shipments'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['supplier', 'products'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['supplier', 'available-purchase-orders'],
        }),
      ])
    },
  })

  function startEditing(product: SupplierProduct) {
    setEditingProductId(product.id)
    setPurchasePrice(String(product.purchase_price))
    setSupplierStock(String(product.supplier_stock))
  }

  function cancelEditing() {
    setEditingProductId(null)
    setPurchasePrice('')
    setSupplierStock('')
  }

  function handleUpdate(productId: number) {
    const price = Number(purchasePrice)
    const stock = Number(supplierStock)

    if (!Number.isFinite(price) || price <= 0) return
    if (!Number.isInteger(stock) || stock < 0) return

    updateMutation.mutate({
      productId,
      data: {
        purchase_price: price,
        supplier_stock: stock,
      },
    })
  }

  function handleCreateShipment() {
    const items = Object.entries(selectedItems)
      .filter(([, quantity]) => quantity.trim() !== '')
      .map(([id, quantity]) => ({
        purchase_order_item_id: Number(id),
        quantity: Number(quantity),
      }))

    if (
      items.length === 0 ||
      items.some(
        (item) =>
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0,
      )
    ) {
      return
    }

    createShipmentMutation.mutate({
      items,
      tracking_number: trackingNumber.trim() || undefined,
      shipping_note: shippingNote.trim() || undefined,
    })
  }

  if (supplierQuery.isLoading ||  productsQuery.isLoading ||  availableItemsQuery.isLoading || shipmentsQuery.isLoading  ) {
    return (
      <main className="min-h-screen bg-gray-50 px-6 py-16">
        <p className="text-gray-500">Loading supplier dashboard...</p>
      </main>
    )
  }

  const pageError =
    supplierQuery.error ??
    productsQuery.error ??
    availableItemsQuery.error ??
    shipmentsQuery.error

  if ( supplierQuery.isError ||  productsQuery.isError || availableItemsQuery.isError || shipmentsQuery.isError ) {
    return (
      <main className="min-h-screen bg-gray-50 px-6 py-16">
        <div className="mx-auto max-w-7xl">
          <h1 className="mb-3 text-2xl font-bold text-gray-900">
            Failed to load dashboard
          </h1>

          <p className="text-red-600">
            {pageError instanceof Error
              ? pageError.message
              : 'Something went wrong.'}
          </p>

          <button
            onClick={() => {
              supplierQuery.refetch()
              productsQuery.refetch()
              availableItemsQuery.refetch()
              shipmentsQuery.refetch()
            }}
            className="mt-5 rounded-lg bg-gray-900 px-5 py-2 text-white hover:bg-gray-700"
          >
            Try again
          </button>
        </div>
      </main>
    )
  }

  const supplier = supplierQuery.data
  const products = productsQuery.data ?? []
  const availableItems: AvailablePurchaseOrderItem[] =   availableItemsQuery.data ?? []
  const shipments: SupplierShipment[] = shipmentsQuery.data ?? []

  const selectedCount = Object.values(selectedItems).filter(
    (quantity) => quantity.trim() !== '',
  ).length

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Supplier Dashboard
          </h1>

          <p className="mt-2 text-gray-600">
            Welcome, {supplier?.name}
          </p>
        </div>

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Products</p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {products.length}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Shipments</p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {shipments.length}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Supplier Status</p>
            <p className="mt-2 text-lg font-semibold text-green-600">
              {supplier?.is_active ? 'Active' : 'Inactive'}
            </p>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          <button
            onClick={() => setActiveTab('products')}
            className={`rounded-lg px-5 py-3 font-medium ${
              activeTab === 'products'
                ? 'bg-indigo-600 text-white'
                : 'border border-gray-300 bg-white text-gray-700'
            }`}
          >
            My Products
          </button>

          <button
            onClick={() => setActiveTab('shipments')}
            className={`rounded-lg px-5 py-3 font-medium ${
              activeTab === 'shipments'
                ? 'bg-indigo-600 text-white'
                : 'border border-gray-300 bg-white text-gray-700'
            }`}
          >
            Shipments
          </button>
        </div>

        {activeTab === 'products' && (
          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="mb-6 text-xl font-bold text-gray-900">
              My Products
            </h2>

            {products.length === 0 ? (
              <p className="py-8 text-center text-gray-500">
                No products found.
              </p>
            ) : (
              <div className="space-y-5">
                {products.map((product) => {
                  const isEditing = editingProductId === product.id

                  return (
                    <div
                      key={product.id}
                      className="rounded-lg border border-gray-200 p-5"
                    >
                      <div className="flex flex-col justify-between gap-4 sm:flex-row">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">
                            {product.name}
                          </h3>

                          <p className="mt-1 text-sm text-gray-500">
                            SKU: {product.sku}
                          </p>

                          <p className="text-sm text-gray-500">
                            Model: {product.model_number || '-'}
                          </p>
                        </div>

                        {!isEditing && (
                          <button
                            onClick={() => startEditing(product)}
                            className="h-fit rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700"
                          >
                            Edit
                          </button>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-2 block text-sm font-medium text-gray-700">
                              Purchase Price ({product.currency})
                            </label>

                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={purchasePrice}
                              onChange={(event) =>
                                setPurchasePrice(event.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-4 py-3"
                            />
                          </div>

                          <div>
                            <label className="mb-2 block text-sm font-medium text-gray-700">
                              Supplier Stock
                            </label>

                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={supplierStock}
                              onChange={(event) =>
                                setSupplierStock(event.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-4 py-3"
                            />
                          </div>

                          <div className="flex flex-wrap gap-3 sm:col-span-2">
                            <button
                              onClick={() => handleUpdate(product.id)}
                              disabled={updateMutation.isPending}
                              className="rounded-lg bg-green-600 px-5 py-2 text-white disabled:opacity-50"
                            >
                              {updateMutation.isPending
                                ? 'Saving...'
                                : 'Save Changes'}
                            </button>

                            <button
                              onClick={cancelEditing}
                              disabled={updateMutation.isPending}
                              className="rounded-lg border border-gray-300 px-5 py-2 text-gray-700"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <p className="text-sm text-gray-500">
                              Purchase Price
                            </p>
                            <p className="mt-1 font-semibold text-gray-900">
                              {Number(product.purchase_price).toLocaleString()} {product.currency}
                            </p>
                          </div>

                          <div>
                            <p className="text-sm text-gray-500">
                              Supplier Stock
                            </p>
                            <p className="mt-1 font-semibold text-gray-900">
                              {product.supplier_stock}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {updateMutation.isError && (
              <p className="mt-5 text-sm text-red-600">
                {updateMutation.error instanceof Error
                  ? updateMutation.error.message
                  : 'Failed to update product.'}
              </p>
            )}

            {updateMutation.isSuccess && (
              <p className="mt-5 text-sm text-green-600">
                Product updated successfully.
              </p>
            )}
          </section>
        )}

        {activeTab === 'shipments' && (
          <div className="space-y-8">

            <section className="rounded-xl border border-gray-200 bg-white p-6">
              <h2 className="mb-6 text-xl font-bold text-gray-900">
                Available Purchase Order Items
              </h2>

              {availableItems.length === 0 ? (
                <p className="py-6 text-center text-gray-500">
                  No purchase order items are currently available for shipment.
                </p>
              ) : (
                <div className="space-y-4">
                  {availableItems.map((item) => {
                    const itemId = Number(item.purchase_order_item_id)

                    return (
                      <div
                        key={itemId}
                        className="grid grid-cols-1 gap-4 rounded-lg border border-gray-200 p-4 sm:grid-cols-6 sm:items-center"
                      >
                        <div className="sm:col-span-2">
                          <p className="font-semibold text-gray-900">
                            {item.product_name}
                          </p>
                          <p className="text-sm text-gray-500">
                            SKU: {item.sku}
                          </p>
                          <p className="text-sm text-gray-500">
                            PO: {item.purchase_order_number}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">
                            Purchased
                          </p>
                          <p className="font-medium">
                            {item.purchased_quantity}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">
                            Already Allocated
                          </p>
                          <p className="font-medium">
                            {item.allocated_quantity}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">
                            Remaining
                          </p>
                          <p className="font-semibold text-green-700">
                            {item.remaining_quantity}
                          </p>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs text-gray-500">
                            Ship Quantity
                          </label>

                          <input
                            type="number"
                            min="0"
                            max={item.remaining_quantity}
                            step="1"
                            value={selectedItems[itemId] ?? ''}
                            onChange={(event) =>
                              setSelectedItems((previous) => ({
                                ...previous,
                                [itemId]: event.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-gray-300 px-3 py-2"
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Tracking Number (Optional)
                  </label>

                  <input
                    value={trackingNumber}
                    onChange={(event) => setTrackingNumber(event.target.value)}
                    maxLength={100}
                    className="w-full rounded-lg border border-gray-300 px-4 py-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Shipping Note (Optional)
                  </label>

                  <input
                    value={shippingNote}
                    onChange={(event) => setShippingNote(event.target.value)}
                    maxLength={2000}
                    className="w-full rounded-lg border border-gray-300 px-4 py-3"
                  />
                </div>
              </div>

              <button
                onClick={handleCreateShipment}
                disabled={
                  selectedCount === 0 ||
                  createShipmentMutation.isPending
                }
                className="mt-5 rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {createShipmentMutation.isPending
                  ? 'Creating Shipment...'
                  : 'Create Shipment'}
              </button>

              {createShipmentMutation.isError && (
                <p className="mt-4 text-sm text-red-600">
                  {createShipmentMutation.error instanceof Error
                    ? createShipmentMutation.error.message
                    : 'Failed to create shipment.'}
                </p>
              )}

              {createShipmentMutation.isSuccess && (
                <p className="mt-4 text-sm text-green-600">
                  Shipment created successfully.
                </p>
              )}
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-6">
              <h2 className="mb-6 text-xl font-bold text-gray-900">
                Shipment History
              </h2>

              {shipments.length === 0 ? (
                <p className="py-8 text-center text-gray-500">
                  No shipments found.
                </p>
              ) : (
                <div className="space-y-5">
                  {shipments.map((shipment) => (
                    <div  key={shipment.id} className="rounded-lg border border-gray-200 p-5">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row">
                        <div>
                          <h3 className="text-lg font-bold text-gray-900">
                            {shipment.shipment_number}
                          </h3>

                          <p className="mt-1 text-sm text-gray-500">
                            Created: {new Date(shipment.created_at).toLocaleString()}
                          </p>

                          {shipment.tracking_number && (
                            <p className="text-sm text-gray-500">
                              Tracking: {shipment.tracking_number}
                            </p>
                          )}
                        </div>

                        <div>
                          <span className="inline-block rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold text-gray-700">
                            {shipment.status.replaceAll('_', ' ').toUpperCase()}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 space-y-3">
                        {shipment.items.map((item) => (
                          <div key={item.shipment_item_id} className="rounded-lg bg-gray-50 p-4">
                            <p className="font-semibold text-gray-900">
                              {item.product_name}
                            </p>

                            <p className="text-sm text-gray-500">
                              SKU: {item.sku}
                            </p>

                            <p className="text-sm text-gray-500">
                              Purchase Order: {item.purchase_order_number}
                            </p>

                            <div className="mt-2 flex flex-wrap gap-5 text-sm">
                              <span>Shipped: {item.quantity}</span>
                              <span>Received: {item.received_quantity}</span>
                              <span>Remaining: {item.remaining_quantity}</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {shipment.status === 'pending' && (
                        <button
                          onClick={() =>
                            shipMutation.mutate(Number(shipment.id))
                          }
                          disabled={shipMutation.isPending}
                          className="mt-5 rounded-lg bg-green-600 px-5 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          {shipMutation.isPending
                            ? 'Shipping...'
                            : 'Ship Shipment'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {shipMutation.isError && (
                <p className="mt-5 text-sm text-red-600">
                  {shipMutation.error instanceof Error
                    ? shipMutation.error.message
                    : 'Failed to ship shipment.'}
                </p>
              )}

              {shipMutation.isSuccess && (
                <p className="mt-5 text-sm text-green-600">
                  Shipment marked as shipped successfully.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  )
}

export default SupplierDashboardPage
