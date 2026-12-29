
import SectionHeading from '../common/SectionHeading'
import ProductCard from '../common/ProductCard'
import { useFeaturedProducts } from '../../hooks/useFeaturedProducts'

function FeaturedProducts() {
  const {
    products,
    isLoading,
    isError,
    error,
    refetch,
  } = useFeaturedProducts()

  return (
    <section className="bg-gray-50 py-20">
      <div className="max-w-7xl mx-auto px-6">
        <SectionHeading
          title="Featured Products"
          description="Discover some of our popular home appliances."
        />

        {isLoading && (
          <p className="py-12 text-center text-gray-500">
            Loading products...
          </p>
        )}

        {isError && (
          <div className="py-12 text-center">
            <p className="text-red-600 mb-4">
              {error instanceof Error
                ? error.message
                : 'Failed to load products.'}
            </p>

            <button
              onClick={() => refetch()}
              className="rounded-lg bg-gray-900 px-5 py-2 text-white"
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && products.length === 0 && (
          <p className="py-12 text-center text-gray-500">
            No products found.
          </p>
        )}

        {!isLoading && !isError && products.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={{
                  id: product.id,
                  name: product.name,
                  category: product.category,
                  inStock: product.inStock,
                  imageUrl: product.imageUrl,
                  imageAlt: product.imageAlt,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default FeaturedProducts
