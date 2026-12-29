
import { useQuery } from '@tanstack/react-query'
import { getProductDetails } from '../services/productService'

export function useProductDetails(productId: string | undefined) {
  return useQuery({
    queryKey: ['product-details', productId],
    queryFn: () => getProductDetails(productId!),
    enabled: Boolean(productId),
    staleTime: 1000 * 60 * 5,
  })
}
