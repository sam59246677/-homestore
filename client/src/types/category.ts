
export interface Category {
  id: string
  parent_id: string | null
  name: string
  slug: string
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CategoriesResponse {
  success: boolean
  count: number
  categories: Category[]
}
