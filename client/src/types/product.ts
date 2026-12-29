
export interface Product {
  id: number
  category_id: number
  brand_id: number | null
  sku: string
  slug: string
  name: string
  model_number: string | null
  description: string | null
  warranty_months: number | null
  is_active: boolean
  status: string
  created_at: string
  updated_at: string
  category_name: string
  brand_name: string | null
}

export interface ProductListItem {
  id: number
  name: string
  category: string
  brand?: string | null
  inStock: boolean | null
  imageUrl: string | null
  imageAlt: string
}

export interface ProductsResponse {
  success: boolean

  pagination: {
    currentPage: number
    perPage: number
    totalProducts: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }

  count: number
  products: Product[]
}
