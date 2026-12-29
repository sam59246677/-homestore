
import apiRequest from './api'
import type { ProductsResponse } from '../types/product'

export interface ProductAvailabilityResponse {
  success: boolean
  product: {
    id: string
    name: string
  }
  inventory: {in_stock: boolean } | null
  price: {  amount: number | string, currency: string } | null
}

export interface ProductImage {
  id: string
  image_url: string
  alt_text: string | null
  is_primary: boolean
  sort_order: number
}

export interface ProductAttribute {
  id: string
  name: string
  attribute_key: string
  data_type: string
  unit: string | null
  is_required: boolean
  value: string | number | boolean | null
}

export interface ProductDetailsResponse {
  success: boolean
  product: {
    id: string
    category_id: string
    brand_id: string | null
    sku: string
    slug: string
    name: string
    model_number: string | null
    description: string | null
    warranty_months: number | null
    created_at: string
    updated_at: string

    category: {
      id: number
      name: string
      slug: string
    } | null

    brand: {
      id: number
      name: string
      slug: string
      logo_url: string | null
    } | null

    images: ProductImage[]
    attributes: ProductAttribute[]
  }
}

export function getProducts(): Promise<ProductsResponse> {
  return apiRequest<ProductsResponse>('/products?limit=4')
}
export interface ProductFilters {
  categoryId?: string
  brandId?: string
}

export function getAllProducts( filters: ProductFilters = {},): Promise<ProductsResponse> {
  const params = new URLSearchParams({ limit: '100' })

  if (filters.categoryId) {
    params.set('category_id', filters.categoryId)
  }

  if (filters.brandId) {
    params.set('brand_id', filters.brandId)
  }

  return apiRequest<ProductsResponse>(
    `/products?${params.toString()}`,
  )
}

export function getProductAvailability( productId: string | number): Promise<ProductAvailabilityResponse> {
  return apiRequest<ProductAvailabilityResponse>(
    `/products/${productId}/availability`,
  )
}

export function getProductDetails( productId: string | number): Promise<ProductDetailsResponse> {
  return apiRequest<ProductDetailsResponse>(
    `/products/${productId}`,
  )
}

export function getAdminProducts(): Promise<ProductsResponse> {
  return apiRequest<ProductsResponse>('/products/admin')
}

export interface ProductActionResponse {
  success: boolean
  message: string
}

export function activateProduct(
  productId: string | number,
): Promise<ProductActionResponse> {
  return apiRequest<ProductActionResponse>(
    `/products/${productId}/activate`,
    {
      method: 'PATCH',
    },
  )
}

export function deactivateProduct(
  productId: string | number,
): Promise<ProductActionResponse> {
  return apiRequest<ProductActionResponse>(
    `/products/${productId}`,
    {
      method: 'DELETE',
    },
  )
}