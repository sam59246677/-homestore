import { useSearchParams } from 'react-router-dom'

import ProductCard from '../components/common/ProductCard'
import { useAllProducts } from '../hooks/useAllProducts'
import { useCategories } from '../hooks/useCategories'
import { useBrands } from '../hooks/useBrands'

function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const categoryId = searchParams.get('category') ?? undefined
  const brandId = searchParams.get('brand') ?? undefined

  const {
    products,
    isLoading,
    isError,
    error,
    refetch,
  } = useAllProducts({categoryId, brandId })

  const { data: categoriesData } = useCategories()
  const { data: brandsData } = useBrands()

  const categories = categoriesData?.categories ?? []
  const brands = brandsData?.brands ?? []

  const selectedCategory = categories.find(
    (category) => category.id === categoryId,
  )

  const selectedBrand = brands.find(
    (brand) => brand.id === brandId,
  )

  function handleCategoryChange(value: string) {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams)

      if (value) {
        nextParams.set('category', value)
      } else {
        nextParams.delete('category')
      }

      return nextParams
    })
  }

  function handleBrandChange(value: string) {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams)

      if (value) {
        nextParams.set('brand', value)
      } else {
        nextParams.delete('brand')
      }

      return nextParams
    })
  }

  if (isLoading) {
    return (
      <main className="min-h-screen bg-gray-50 px-6 py-16">
        <div className="mx-auto max-w-7xl">
          <p className="text-gray-500">Loading products...</p>
        </div>
      </main>
    )
  }

  if (isError) {
    return (
      <main className="min-h-screen bg-gray-50 px-6 py-16">
        <div className="mx-auto max-w-7xl">
          <h1 className="mb-4 text-2xl font-bold">
            Failed to load products
          </h1>

          <p className="mb-4 text-gray-600">
            {error instanceof Error
              ? error.message
              : 'Something went wrong.'}
          </p>

          <button
            onClick={() => refetch()}
            className="rounded-lg bg-gray-900 px-5 py-2 text-white hover:bg-gray-700"
          >
            Try again
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-16">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <h1 className="mb-3 text-3xl font-bold text-gray-900">
            {selectedCategory?.name ?? 'All Products'},
            {selectedBrand?.name ??'All Products'}
          </h1>

          <p className="text-gray-500">
            {selectedCategory
              ? `Explore our ${selectedCategory.name.toLowerCase()} collection.`
              : 'Explore our home appliances collection.'}
          </p>
        </div>

        <div className="mb-8 flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="category-filter" className="mb-2 block text-sm font-medium text-gray-700" >
              Category
            </label>

            <select
              id="category-filter"
              value={categoryId ?? ''}
              onChange={(event) => handleCategoryChange(event.target.value) }
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-700 outline-none focus:border-indigo-500"
            >
              <option value="">All Categories</option>

              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1">
            <label htmlFor="brand-filter" className="mb-2 block text-sm font-medium text-gray-700">
              Brand
            </label>

            <select
              id="brand-filter"
              value={brandId ?? ''}
              onChange={(event) =>  handleBrandChange(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-700 outline-none focus:border-indigo-500"
            >
              <option value="">All Brands</option>

              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-gray-500">
            {products.length} products found
          </p>

          {(categoryId || brandId) && (
            <button
              onClick={() => setSearchParams({})}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
            >
              Clear filters
            </button>
          )}
        </div>

        {products.length === 0 ? (
          <div className="rounded-xl bg-white p-10 text-center">
            <p className="text-gray-500">
              No products found with these filters.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

export default ProductsPage