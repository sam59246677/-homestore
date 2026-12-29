import apiRequest from './api'
import type { BrandsResponse } from '../types/brand'

export function getBrands(): Promise<BrandsResponse> {
  return apiRequest<BrandsResponse>('/brands')
}