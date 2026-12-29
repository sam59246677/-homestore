import { useQueries, useQuery } from '@tanstack/react-query'

import { getAllProducts,  getProductAvailability,  getProductDetails,} from '../services/productService'

interface ProductFilters {
  categoryId?: string
  brandId?: string
}

export function useAllProducts(filters: ProductFilters = {}) {
  const productsQuery = useQuery({
    queryKey: ['all-products', filters],
    queryFn: () => getAllProducts(filters),
  })

  const products = productsQuery.data?.products ?? []

  const availabilityQueries = useQueries({
    queries: products.map((product) => ({
      queryKey: ['product-availability', product.id],
      queryFn: () => getProductAvailability(product.id),
      staleTime: 1000 * 60,
    })),
  })

  const detailsQueries = useQueries({
    queries: products.map((product) => ({
      queryKey: ['product-details', product.id],
      queryFn: () => getProductDetails(product.id),
      staleTime: 1000 * 60 * 5,
    })),
  })

  const formattedProducts = products.map((product, index) => {
    const availability = availabilityQueries[index]?.data
    const details = detailsQueries[index]?.data?.product

    const primaryImage =
      details?.images?.find((image) => image.is_primary) ??
      details?.images?.[0]

    return {
      id: product.id,
      name: product.name,
      category: `Category ${product.category_id}`,
      price:
        availability?.price?.amount != null
          ? Number(availability.price.amount)
          : null,
      inStock: availability
        ? availability.inventory?.in_stock ?? null
        : null,
      isPriceLoading: availabilityQueries[index]?.isLoading ?? false,
      imageUrl: primaryImage?.image_url ?? null,
      imageAlt: primaryImage?.alt_text ?? product.name,
    }
  })

  return {
    products: formattedProducts,
    isLoading: productsQuery.isLoading,
    isError: productsQuery.isError,
    error: productsQuery.error,
    refetch: productsQuery.refetch,
  }
}