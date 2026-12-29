
import { useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {loginUser,  getCurrentUser, logoutUser} from '../services/authService'

import type { AuthUser } from '../types/auth'

const AUTH_QUERY_KEY = ['auth', 'me']

function useAuth() {
  const queryClient = useQueryClient()

  // Check the current user's session
  const {
    data: user,
    isLoading,
    isError,
  } = useQuery<AuthUser>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: getCurrentUser,
    retry: false,
  })

  // Login mutation
  const loginMutation = useMutation({
    mutationFn: loginUser,

    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
    },
  })

  // Logout mutation
  const logoutMutation = useMutation({
    mutationFn: logoutUser,

    onSuccess: () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null)
    },
  })

  return {
    user,
    isLoading,
    isError,
    isAuthenticated: !!user,

    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,

    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  }
}

export default useAuth