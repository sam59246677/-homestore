
import { useQueries } from '@tanstack/react-query'
import { useProducts } from './useProducts'
import {
  getProductAvailability,
  getProductDetails,
} from '../services/productService'

export function useFeaturedProducts() {
  const productsQuery = useProducts()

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

  const featuredProducts = products.map((product, index) => {
    const availabilityQuery = availabilityQueries[index]
    const detailsQuery = detailsQueries[index]

    const availability = availabilityQuery?.data
    const details = detailsQuery?.data?.product

    const primaryImage =
      details?.images?.find((image) => image.is_primary) ??
      details?.images?.[0]

    return {
      id: product.id,
      name: product.name,
      category: detailsQuery?.isLoading
        ? 'Loading...'
        : details?.category?.name ?? 'Uncategorized',
      price: availability?.price?.amount ?? null,
      currency: availability?.price?.currency ?? 'TOMAN',
      inStock: availability
        ? availability.inventory?.in_stock ?? null
        : null,
      isPriceLoading: availabilityQuery?.isLoading ?? false,
      imageUrl: primaryImage?.image_url ?? null,
      imageAlt: primaryImage?.alt_text ?? product.name,
    }
  })

  return {
    products: featuredProducts,
    isLoading: productsQuery.isLoading,
    isError: productsQuery.isError,
    error: productsQuery.error,
    refetch: productsQuery.refetch,
  }
}
