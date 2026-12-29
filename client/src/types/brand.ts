export interface Brand {
  id: string
  name: string
  slug: string
  description: string | null
  logo_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface BrandsResponse {
  success: boolean
  count: number
  brands: Brand[]
}