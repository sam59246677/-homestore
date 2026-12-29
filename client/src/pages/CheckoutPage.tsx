

import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getCart } from '../services/cartService'
import { getAddresses, createAddress, type CreateAddressData, } from '../services/addressService'
import { createOrder } from '../services/orderService'

function CheckoutPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null)
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [customerNote, setCustomerNote] = useState('')

  const [addressForm, setAddressForm] = useState({
    title: '', recipient_name: '', recipient_phone: '', province: '', city: '', postal_code: '', street_address: '', plaque: '', unit: '',
  })

  const cartQuery = useQuery({
    queryKey: ['cart'],
    queryFn: getCart,
  })

  const addressesQuery = useQuery({
    queryKey: ['addresses'],
    queryFn: getAddresses,
  })

  const addresses = addressesQuery.data?.addresses ?? []

  useEffect(() => {
    if (selectedAddressId === null && addresses.length > 0) {
      const defaultAddress = addresses.find(
        (address) => address.is_default,
      )

      setSelectedAddressId(defaultAddress?.id ?? addresses[0].id)
    }
  }, [addresses, selectedAddressId])

  const addressMutation = useMutation({
    mutationFn: createAddress,
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({
        queryKey: ['addresses'],
      })

      setSelectedAddressId(response.address.id)
      setShowAddressForm(false)

      setAddressForm({
        title: '',
        recipient_name: '',
        recipient_phone: '',
        province: '',
        city: '',
        postal_code: '',
        street_address: '',
        plaque: '',
        unit: '',
      })
    },
  })

  const orderMutation = useMutation({
    mutationFn: createOrder,

    onSuccess: async (response) => {
      await queryClient.invalidateQueries({
        queryKey: ['cart'],
      })

      navigate(`/payment/${response.payment.id}`)
    },
  })

  function handleAddressSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const addressData: CreateAddressData = {
      recipient_name: addressForm.recipient_name.trim(),
      recipient_phone: addressForm.recipient_phone.trim(),
      province: addressForm.province.trim(),
      city: addressForm.city.trim(),
      street_address: addressForm.street_address.trim(),
      is_default: addresses.length === 0,
    }

    if (addressForm.title.trim()) {
      addressData.title = addressForm.title.trim()
    }

    if (addressForm.postal_code.trim()) {
      addressData.postal_code = addressForm.postal_code.trim()
    }

    if (addressForm.plaque.trim()) {
      addressData.plaque = addressForm.plaque.trim()
    }

    if (addressForm.unit.trim()) {
      addressData.unit = addressForm.unit.trim()
    }

    addressMutation.mutate(addressData)
  }

  function handleOrderSubmit() {
    if (!selectedAddressId) {
      return
    }

    orderMutation.mutate({
      address_id: selectedAddressId,
      customer_note: customerNote.trim(),
    })
  }

  function formatPrice(value: number | string) {
    return Number(value).toLocaleString('en-US')
  }



  if (cartQuery.isLoading || addressesQuery.isLoading) {
    return (
      <main className="p-6 text-center">
        Loading checkout...
      </main>
    )
  }

  if (cartQuery.isError || addressesQuery.isError) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <p className="rounded-lg bg-red-50 p-4 text-red-700">
          {(cartQuery.error as Error)?.message ||
            (addressesQuery.error as Error)?.message ||
            'Failed to load checkout information.'}
        </p>
      </main>
    )
  }

  const items = cartQuery.data?.items ?? []
  const summary = cartQuery.data?.summary

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <h1 className="text-2xl font-bold">Checkout</h1>
        <p className="mt-4 rounded-lg bg-gray-50 p-5 text-gray-600">
          Your cart is empty. Add products before checking out.
        </p>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl p-6">
      <h1 className="mb-8 text-3xl font-bold">Checkout</h1>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <section className="rounded-xl border bg-white p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold"> Shipping Address </h2>
              <button type="button" onClick={() => setShowAddressForm(!showAddressForm)} className="rounded-lg border border-blue-600 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50">
                {showAddressForm ? 'Cancel' : 'Add New Address'}
              </button>
            </div>

            {addresses.length === 0 && !showAddressForm && (
              <p className="rounded-lg bg-amber-50 p-4 text-amber-800">
                You have no saved addresses. Please add an address.
              </p>
            )}

            <div className="space-y-3">
              {addresses.map((address) => (
                <label
                  key={address.id}
                  className={`block cursor-pointer rounded-lg border p-4 ${selectedAddressId === address.id
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-gray-200'
                    }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="shippingAddress"
                      checked={selectedAddressId === address.id}
                      onChange={() => setSelectedAddressId(address.id)}
                      className="mt-1"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap gap-2">
                        <strong>
                          {address.title || 'Shipping Address'}
                        </strong>

                        {address.is_default && (
                          <span className="rounded bg-green-100 px-2 py-1 text-xs text-green-700">
                            Default
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-sm text-gray-700">
                        {address.recipient_name} - {address.recipient_phone}
                      </p>

                      <p className="mt-1 text-sm text-gray-600">
                        {address.province}, {address.city}
                      </p>

                      <p className="mt-1 text-sm text-gray-600">
                        {address.street_address}
                        {address.plaque ? `, Plaque ${address.plaque}` : ''}
                        {address.unit ? `, Unit ${address.unit}` : ''}
                      </p>

                      {address.postal_code && (
                        <p className="mt-1 text-sm text-gray-500">
                          Postal Code: {address.postal_code}
                        </p>
                      )}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            {showAddressForm && (
              <form onSubmit={handleAddressSubmit} className="mt-6 space-y-4 border-t pt-6" >
                <h3 className="font-semibold">New Shipping Address</h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <input
                    placeholder="Address Title (e.g. Home)"
                    value={addressForm.title}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        title: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="Recipient Name"
                    value={addressForm.recipient_name}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        recipient_name: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    required
                    minLength={7}
                    maxLength={20}
                    placeholder="Phone Number"
                    value={addressForm.recipient_phone}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        recipient_phone: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="Province"
                    value={addressForm.province}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        province: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="City"
                    value={addressForm.city}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        city: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    maxLength={20}
                    placeholder="Postal Code"
                    value={addressForm.postal_code}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        postal_code: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    maxLength={20}
                    placeholder="Plaque"
                    value={addressForm.plaque}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        plaque: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />

                  <input
                    maxLength={20}
                    placeholder="Unit"
                    value={addressForm.unit}
                    onChange={(event) =>
                      setAddressForm({
                        ...addressForm,
                        unit: event.target.value,
                      })
                    }
                    className="rounded-lg border p-3"
                  />
                </div>

                <textarea
                  required
                  minLength={5}
                  maxLength={1000}
                  placeholder="Full Street Address"
                  value={addressForm.street_address}
                  onChange={(event) =>
                    setAddressForm({
                      ...addressForm,
                      street_address: event.target.value,
                    })
                  }
                  rows={3}
                  className="w-full rounded-lg border p-3"
                />

                {addressMutation.isError && (
                  <p className="text-sm text-red-600">
                    {(addressMutation.error as Error).message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={addressMutation.isPending}
                  className="rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {addressMutation.isPending
                    ? 'Saving Address...'
                    : 'Save Address'}
                </button>
              </form>
            )}

            {addressMutation.isSuccess && (
              <p className="mt-3 text-sm text-green-700">
                Address saved successfully.
              </p>
            )}
          </section>

          <section className="rounded-xl border bg-white p-6">
            <h2 className="mb-4 text-xl font-semibold">
              Order Note
            </h2>

            <textarea
              value={customerNote}
              onChange={(event) => setCustomerNote(event.target.value)}
              maxLength={1000}
              rows={4}
              placeholder="Additional information about your order (optional)"
              className="w-full rounded-lg border p-3"
            />

            <p className="mt-1 text-right text-xs text-gray-500">
              {customerNote.length}/1000
            </p>
          </section>
        </div>

        <aside className="h-fit rounded-xl border bg-white p-6">
          <h2 className="mb-5 text-xl font-semibold"> Order Summary </h2>

          <div className="space-y-5">
            {items.map((item) => (
              <div key={item.id} className="flex gap-3 border-b pb-4">
                {item.image_url && (
                  <img src={item.image_url} alt={item.product_name} className="h-16 w-16 rounded-lg object-cover" />
                )}

                <div className="min-w-0 flex-1">
                  <h3 className="font-medium">
                    {item.product_name}
                  </h3>

                  <p className="mt-1 text-sm text-gray-500">
                    Quantity: {item.quantity}
                  </p>

                  <p className="mt-1 text-sm font-semibold">
                    {formatPrice(item.line_total)} Toman
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Total Items</span>
              <span>{summary?.total_items ?? 0}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-600">Subtotal</span>
              <span>
                {formatPrice(summary?.subtotal ?? 0)} Toman
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-600">Shipping</span>
              <span>0 Toman</span>
            </div>

            <div className="flex justify-between border-t pt-4 text-lg font-bold">
              <span>Total</span>
              <span>
                {formatPrice(summary?.subtotal ?? 0)} Toman
              </span>
            </div>
          </div>

          {orderMutation.isError && (
            <p className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {(orderMutation.error as Error).message ||
                'Failed to create order. Please try again.'}
            </p>
          )}

          <button
            type="button"
            onClick={handleOrderSubmit}
            disabled={
              !selectedAddressId ||
              orderMutation.isPending ||
              addressMutation.isPending
            }
            className="mt-6 w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {orderMutation.isPending
              ? 'Creating Order...'
              : 'Place Order'}
          </button>

          <p className="mt-3 text-xs text-gray-500">
            Final price and stock availability are verified by the server
            when you place your order.
          </p>
        </aside>
      </div>
    </main>
  )
}

export default CheckoutPage
