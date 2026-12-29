
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getCart, updateCartItem, removeCartItem, clearCart } from '../services/cartService'

function CartPage() {
  const queryClient = useQueryClient()

  const {
    data,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['cart'],
    queryFn: getCart,
  })

  const updateMutation = useMutation({
    mutationFn: ({
      productId,
      quantity,
    }: {
      productId: string
      quantity: number
    }) => updateCartItem(productId, quantity),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] })
    },
  })

  const removeMutation = useMutation({
    mutationFn: removeCartItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] })
    },
  })

  const clearMutation = useMutation({
    mutationFn: clearCart,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] })
    },
  })

  if (isLoading) {
    return <main className="p-6">Loading cart...</main>
  }

  if (isError) {
    return (
      <main className="p-6">
        <p className="text-red-600">
          {(error as Error).message || 'Failed to load cart.'}
        </p>
      </main>
    )
  }

  const items = data?.items ?? []
  const summary = data?.summary

  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="mb-6 text-2xl font-bold">Shopping Cart</h1>

      {items.length === 0 ? (
        <p className="text-gray-500">Your cart is empty.</p>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
            >
              <div className="flex items-center gap-4">
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={item.product_name}
                    className="h-20 w-20 rounded object-cover"
                  />
                )}

                <div>
                  <h2 className="font-semibold">
                    {item.product_name}
                  </h2>
                  <p className="text-sm text-gray-500">
                    SKU: {item.sku}
                  </p>
                  <p className="mt-1">
                    {Number(item.unit_price).toLocaleString()} Toman
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={
                    item.quantity <= 1 || updateMutation.isPending
                  }
                  onClick={() =>
                    updateMutation.mutate({
                      productId: item.product_id,
                      quantity: item.quantity - 1,
                    })
                  }
                  className="rounded border px-3 py-1 disabled:opacity-40"
                >
                  -
                </button>

                <span>{item.quantity}</span>

                <button
                  type="button"
                  disabled={
                    item.quantity >= item.available_stock ||
                    updateMutation.isPending
                  }
                  onClick={() =>
                    updateMutation.mutate({
                      productId: item.product_id,
                      quantity: item.quantity + 1,
                    })
                  }
                  className="rounded border px-3 py-1 disabled:opacity-40"
                >
                  +
                </button>

                <button
                  type="button"
                  disabled={removeMutation.isPending}
                  onClick={() =>
                    removeMutation.mutate(item.product_id)
                  }
                  className="rounded bg-red-600 px-3 py-1 text-white disabled:opacity-40"
                >
                  Remove
                </button>
              </div>

              <p className="font-semibold">
                {Number(item.line_total).toLocaleString()} Toman
              </p>
            </article>
          ))}

          <section className="rounded-lg border p-5 text-right">
            <p>
              Total items: {summary?.total_items ?? 0}
            </p>

            <p className="mt-2 text-xl font-bold">
              Subtotal: {Number(summary?.subtotal ?? 0).toLocaleString()} Toman
            </p>

            <div className="mt-4 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={clearMutation.isPending}
                onClick={() => {
                  if (window.confirm('Are you sure you want to clear your cart?')) {
                    clearMutation.mutate()
                  }
                }}
                className="rounded bg-red-600 px-6 py-2 text-white disabled:opacity-40"
              >
                {clearMutation.isPending ? 'Clearing...' : 'Clear Cart'}
              </button>

              <Link
                to="/checkout"
                className="rounded bg-blue-600 px-6 py-2 text-white hover:bg-blue-700"
              >
                Proceed to Checkout
              </Link>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

export default CartPage
