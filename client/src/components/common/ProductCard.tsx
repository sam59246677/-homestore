
import { Link } from 'react-router-dom'
import type { ProductListItem } from '../../types/product'

interface ProductCardProps {
  product: ProductListItem
}

function ProductCard({ product }: ProductCardProps) {
  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <Link to={`/products/${product.id}`}>
        <div className="flex h-56 items-center justify-center overflow-hidden bg-gray-100">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.imageAlt ?? product.name}
              className="h-full w-full object-contain p-4 transition duration-300 hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-gray-400">
              <span className="text-4xl">▧</span>
              <span className="text-sm">Image unavailable</span>
            </div>
          )}
        </div>

        <div className="p-5">
          <p className="mb-2 text-sm text-gray-500">
            {product.category}
          </p>

          {product.brand && (
            <p className="mb-2 text-sm font-medium text-blue-600">
              {product.brand}
            </p>
          )}

          <h3 className="mb-4 font-semibold text-gray-900">
            {product.name}
          </h3>

          <p className="mb-3 text-sm font-medium text-gray-700">
            Price available at purchase
          </p>

          {product.inStock == null ? (
            <span className="text-sm text-gray-500">
              Stock status unavailable
            </span>
          ) : product.inStock ? (
            <span className="text-sm font-medium text-green-600">
              In stock
            </span>
          ) : (
            <span className="text-sm font-medium text-red-600">
              Out of stock
            </span>
          )}
        </div>
      </Link>
    </article>
  )
}

export default ProductCard
