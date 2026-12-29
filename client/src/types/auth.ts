
export interface AuthUser {
  id: string
  role_id: string
  first_name?: string
  last_name?: string
  email?: string
}

export interface AuthResponse {
  success: boolean
  message: string
  user: AuthUser
}

export interface MeResponse {
  success: boolean
  user: AuthUser
}

export interface LogoutResponse {
  success: boolean
  message: string
}
