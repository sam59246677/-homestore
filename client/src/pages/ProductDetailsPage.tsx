
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ShoppingCart, ArrowLeft, Package, ShieldCheck } from 'lucide-react'

import { useProductDetails } from '../hooks/useProductDetails'
import { getProductAvailability } from '../services/productService'
import { addCartItem } from '../services/cartService'


function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const [selectedImage, setSelectedImage] = useState(0)

  const queryClient = useQueryClient()

  const { data, isLoading, isError } = useProductDetails(id)

  const availabilityQuery = useQuery({
    queryKey: ['product-availability', id],
    queryFn: () => getProductAvailability(id!),
    enabled: Boolean(id),
    staleTime: 1000 * 60,
  })

  const addToCartMutation = useMutation({
    mutationFn: () => addCartItem(Number(id), 1),

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['cart'],
      })
    },
  })

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-20 text-center">
        <p className="text-gray-500">Loading product...</p>
      </div>
    )
  }

  if (isError || !data?.product) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-20 text-center">
        <h1 className="mb-4 text-2xl font-bold text-gray-900">
          Product not found
        </h1>

        <Link
          to="/products"
          className="text-blue-600 hover:underline"
        >
          Back to products
        </Link>
      </div>
    )
  }

  const product = data.product
  const availability = availabilityQuery.data
  const images = product.images ?? []
  const currentImage = images[selectedImage] ?? images[0]
  const price = availability?.price?.amount

  const formattedPrice =
    price != null
      ? Number(price).toLocaleString('en-US')
      : null

  return (
    <main className="mx-auto max-w-7xl px-6 py-10">
      <Link
        to="/products"
        className="mb-8 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900"
      >
        <ArrowLeft size={18} />
        Back to products
      </Link>

      <div className="grid gap-10 md:grid-cols-2">
        {/* Product Images */}
        <section>
          <div className="flex h-[420px] items-center justify-center overflow-hidden rounded-2xl bg-gray-100">
            {currentImage ? (
              <img
                src={currentImage.image_url}
                alt={currentImage.alt_text ?? product.name}
                className="h-full w-full object-contain p-8"
              />
            ) : (
              <Package size={64} className="text-gray-400" />
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-4 flex gap-3">
              {images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setSelectedImage(index)}
                  className={`h-20 w-20 overflow-hidden rounded-lg border-2 ${selectedImage === index
                    ? 'border-blue-600'
                    : 'border-gray-200'
                    }`}
                >
                  <img
                    src={image.image_url}
                    alt={image.alt_text ?? product.name}
                    className="h-full w-full object-contain p-2"
                  />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Product Information */}
        <section>
          {product.brand && (
            <p className="mb-2 text-sm font-medium text-blue-600">
              {product.brand.name}
            </p>
          )}

          <h1 className="mb-4 text-3xl font-bold text-gray-900">
            {product.name}
          </h1>

          {product.category && (
            <p className="mb-4 text-sm text-gray-500">
              Category: {product.category.name}
            </p>
          )}

          <p className="mb-6 leading-7 text-gray-600">
            {product.description ?? 'No description available.'}
          </p>

          <div className="mb-6 rounded-xl bg-gray-50 p-5">
            <p className="mb-2 text-sm text-gray-500">
              Price
            </p>

            {availabilityQuery.isLoading ? (
              <p className="text-gray-500">Loading price...</p>
            ) : formattedPrice ? (
              <p className="text-3xl font-bold text-gray-900">
                {formattedPrice} Toman
              </p>
            ) : (
              <p className="text-gray-500">
                Price unavailable
              </p>
            )}

            <div className="mt-4">
              {availabilityQuery.isLoading ? (
                <span className="text-sm text-gray-500">
                  Checking stock...
                </span>
              ) : availability?.inventory?.in_stock ? (
                <span className="text-sm font-medium text-green-600">
                  In stock
                </span>
              ) : availability?.inventory ? (
                <span className="text-sm font-medium text-red-600">
                  Out of stock
                </span>
              ) : (
                <span className="text-sm text-gray-500">
                  Stock status unavailable
                </span>
              )}
            </div>
          </div>

          <div className="mb-6 flex items-center gap-3 text-sm text-gray-600">
            <ShieldCheck className="text-green-600" size={20} />
            {product.warranty_months
              ? `${product.warranty_months} months warranty`
              : 'Warranty information unavailable'}
          </div>

          <button
            type="button"
            disabled={
              !availability?.inventory?.in_stock ||
              !availability?.price ||
              addToCartMutation.isPending
            }
            onClick={() => addToCartMutation.mutate()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-4 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            <ShoppingCart size={20} />
            {addToCartMutation.isPending
              ? 'Adding to cart...'
              : 'Add to cart'}
          </button>

          {addToCartMutation.isSuccess && (
            <p className="mt-3 text-sm font-medium text-green-600">
              Product added to your cart successfully.
            </p>
          )}

          {addToCartMutation.isError && (
            <p className="mt-3 text-sm font-medium text-red-600">
              {addToCartMutation.error instanceof Error
                ? addToCartMutation.error.message
                : 'Failed to add product to cart.'}
            </p>
          )}

          <p className="mt-4 text-xs text-gray-400">
            SKU: {product.sku}
          </p>
        </section>
      </div>

      {/* Technical Specifications */}
      <section className="mt-16">
        <h2 className="mb-6 text-2xl font-bold text-gray-900">
          Technical Specifications
        </h2>

        <div className="overflow-hidden rounded-xl border border-gray-200">
          {product.attributes.map((attribute) => (
            <div  key={attribute.id}  className="grid grid-cols-2 border-b border-gray-100 last:border-b-0" >
              <div className="bg-gray-50 px-5 py-4 text-sm font-medium text-gray-700">
                {attribute.name}
              </div>

              <div className="px-5 py-4 text-sm text-gray-600">
                {String(attribute.value)}
                {attribute.unit ? ` ${attribute.unit}` : ''}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}

export default ProductDetailsPage
