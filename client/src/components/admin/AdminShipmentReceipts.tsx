
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getReceivableShipments, receiveSupplierShipment, type ReceivableShipment, type ShipmentReceiptItemInput,} from '../../services/inventoryService'

type ReceiptInputs = Record<number, Record<number, string>>

function formatDate(value: string | null) {
  if (!value) return '—'

  return new Date(value).toLocaleString()
}

export default function AdminShipmentReceipts() {
  const queryClient = useQueryClient()

  const [receiptInputs, setReceiptInputs] = useState<ReceiptInputs>({})
  const [message, setMessage] = useState('')

  const shipmentsQuery = useQuery({
    queryKey: ['admin', 'inventory', 'receivable-shipments'],
    queryFn: getReceivableShipments,
  })

  const receiveMutation = useMutation({
    mutationFn: ({
      shipmentId,
      items,
    }: {
      shipmentId: number
      items: ShipmentReceiptItemInput[]
    }) => receiveSupplierShipment(shipmentId, items),

    onSuccess: async (response) => {
      setMessage(response.message || 'Shipment receipt recorded successfully.')
      setReceiptInputs({})

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['admin', 'inventory'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['admin', 'inventory', 'receivable-shipments'],
        }),
      ])
    },

    onError: (error) => {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Failed to record shipment receipt.',
      )
    },
  })

  const shipments = shipmentsQuery.data?.data ?? []

  const updateReceiptInput = (
    shipmentId: number,
    shipmentItemId: number,
    value: string,
  ) => {
    setReceiptInputs((current) => ({
      ...current,
      [shipmentId]: {
        ...current[shipmentId],
        [shipmentItemId]: value,
      },
    }))
  }

  const handleReceive = (shipment: ReceivableShipment) => {
    setMessage('')

    const shipmentInputs = receiptInputs[shipment.id] ?? {}
    const items: ShipmentReceiptItemInput[] = []

    for (const item of shipment.items) {
      const rawValue = shipmentInputs[item.shipment_item_id]

      if (rawValue === undefined || rawValue.trim() === '') {
        continue
      }

      const quantity = Number(rawValue)

      if (
        !Number.isSafeInteger(quantity) ||
        quantity < 0 ||
        quantity > item.remaining_quantity
      ) {
        setMessage(
          `Invalid quantity for ${item.product_name}. Maximum allowed: ${item.remaining_quantity}.`,
        )
        return
      }

      if (quantity > 0) {
        items.push({
          shipment_item_id: item.shipment_item_id,
          quantity,
        })
      }
    }

    if (items.length === 0) {
      setMessage('Enter at least one received quantity greater than zero.')
      return
    }

    receiveMutation.mutate({
      shipmentId: shipment.id,
      items,
    })
  }

  if (shipmentsQuery.isLoading) {
    return <p className="py-6 text-gray-500">Loading shipments...</p>
  }

  if (shipmentsQuery.isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
        Failed to load receivable shipments.
        <button
          type="button"
          onClick={() => shipmentsQuery.refetch()}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">
          Shipment Receipts
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Confirm the actual quantities received from the supplier.
        </p>
      </div>

      {message && (
        <div  role="status"  className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700" >
          {message}
        </div>
      )}

      {shipments.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center">
          <p className="font-medium text-gray-800">
            No shipments waiting for receipt.
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Shipped supplier orders will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {shipments.map((shipment) => (
            <article
              key={shipment.id}
              className="overflow-hidden rounded-xl border border-gray-200 bg-white"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 p-4">
                <div>
                  <h3 className="font-semibold text-gray-900">
                    {shipment.shipment_number}
                  </h3>

                  <p className="mt-1 text-sm text-gray-500">
                    Status: {shipment.status.replaceAll('_', ' ')}
                  </p>

                  <p className="mt-1 text-sm text-gray-500">
                    Shipped: {formatDate(shipment.shipped_at)}
                  </p>

                  {shipment.tracking_number && (
                    <p className="mt-1 text-sm text-gray-500">
                      Tracking: {shipment.tracking_number}
                    </p>
                  )}
                </div>

                <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
                  {shipment.item_count} items
                </span>
              </div>

              {shipment.shipping_note && (
                <div className="border-b border-gray-100 px-4 py-3 text-sm text-gray-600">
                  Note: {shipment.shipping_note}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Product</th>
                      <th className="px-4 py-3 font-medium">PO Number</th>
                      <th className="px-4 py-3 font-medium">Shipped</th>
                      <th className="px-4 py-3 font-medium">Received</th>
                      <th className="px-4 py-3 font-medium">Remaining</th>
                      <th className="px-4 py-3 font-medium">Actual Receipt</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {shipment.items.map((item) => (
                      <tr key={item.shipment_item_id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900">
                            {item.product_name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {item.sku}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-gray-600">
                          {item.purchase_order_number}
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          {item.quantity}
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          {item.received_quantity}
                        </td>

                        <td className="px-4 py-3 font-medium tabular-nums">
                          {item.remaining_quantity}
                        </td>

                        <td className="px-4 py-3">
                          {item.remaining_quantity > 0 ? (
                            <input
                              type="number"
                              min={0}
                              max={item.remaining_quantity}
                              step={1}
                              value={
                                receiptInputs[shipment.id]?.[
                                  item.shipment_item_id
                                ] ?? ''
                              }
                              onChange={(event) =>
                                updateReceiptInput(
                                  shipment.id,
                                  item.shipment_item_id,
                                  event.target.value,
                                )
                              }
                              disabled={receiveMutation.isPending}
                              placeholder="0"
                              className="w-28 rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                            />
                          ) : (
                            <span className="text-green-700">Completed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 p-4">
                <p className="text-xs text-gray-500">
                  Only enter quantities physically received. Leave other
                  fields empty.
                </p>

                <button
                  type="button"
                  onClick={() => handleReceive(shipment)}
                  disabled={
                    receiveMutation.isPending ||
                    shipment.items.every(
                      (item) => item.remaining_quantity === 0,
                    )
                  }
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {receiveMutation.isPending
                    ? 'Recording Receipt...'
                    : 'Confirm Receipt'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
