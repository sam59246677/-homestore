import apiRequest from './api'

export interface Address {
  id: number
  title: string | null
  recipient_name: string
  recipient_phone: string
  province: string
  city: string
  postal_code: string | null
  street_address: string
  plaque: string | null
  unit: string | null
  is_default: boolean
  created_at?: string
  updated_at?: string
}

export interface AddressResponse {
  success: boolean
  addresses: Address[]
}

export interface CreateAddressData {
  title?: string | null
  recipient_name: string
  recipient_phone: string
  province: string
  city: string
  postal_code?: string | null
  street_address: string
  plaque?: string | null
  unit?: string | null
  is_default?: boolean
}

export interface CreateAddressResponse {
  success: boolean
  message: string
  address: Address
}

export function getAddresses(): Promise<AddressResponse> {
  return apiRequest<AddressResponse>('/addresses')
}

export function createAddress( address: CreateAddressData): Promise<CreateAddressResponse> {
  return apiRequest<CreateAddressResponse>('/addresses', {
    method: 'POST',
    body: JSON.stringify(address),
  })
}