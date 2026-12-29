
import apiRequest from './api'
import type { CategoriesResponse } from '../types/category'

export function getCategories(): Promise<CategoriesResponse> {
  return apiRequest<CategoriesResponse>('/categories')
}