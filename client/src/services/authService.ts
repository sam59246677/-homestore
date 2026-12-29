import apiRequest from './api'

import type { AuthResponse,  AuthUser,  MeResponse,  LogoutResponse,} from '../types/auth'

interface LoginCredentials {
  email: string
  password: string
}

interface RegisterData {
  first_name: string
  last_name: string
  email: string
  password: string
  phone?: string
}

export async function loginUser( credentials: LoginCredentials): Promise<AuthUser> {
  const response = await apiRequest<AuthResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(credentials),
    },
  )

  return response.user
}

export async function registerUser( data: RegisterData): Promise<AuthUser> {
  const response = await apiRequest<AuthResponse>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )

  return response.user
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await apiRequest<MeResponse>('/auth/me')

  return response.user
}

export async function logoutUser(): Promise<void> {
  await apiRequest<LogoutResponse>(
    '/auth/logout',
    { method: 'POST' },
  )
}