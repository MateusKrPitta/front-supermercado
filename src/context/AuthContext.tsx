import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import type { AuthUser, Company } from '../types'
import { authService, getStoredToken, setStoredToken } from '../services/api'

interface AuthContextType {
  user: AuthUser | null
  company: Company | null
  isLoading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  login: (email: string, password: string) => Promise<{ user: AuthUser; company: Company | null }>
  logout: () => Promise<void>
  refreshProfile: () => Promise<void>
  updateSessionData: (user: AuthUser, company: Company | null) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [company, setCompany] = useState<Company | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setCompany(null)
      setIsLoading(false)
      return
    }

    try {
      const data = await authService.me()
      setUser(data.user)
      setCompany(data.company)
    } catch {
      setStoredToken(null)
      setUser(null)
      setCompany(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshProfile()
  }, [refreshProfile])

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
      setCompany(null)
    }
    window.addEventListener('superofertas:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('superofertas:unauthorized', handleUnauthorized)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await authService.login(email, password)
    setStoredToken(res.token)
    setUser(res.user)
    setCompany(res.company)
    return { user: res.user, company: res.company }
  }, [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } catch {}
    setStoredToken(null)
    setUser(null)
    setCompany(null)
  }, [])

  const updateSessionData = useCallback((nextUser: AuthUser, nextCompany: Company | null) => {
    setUser(nextUser)
    setCompany(nextCompany)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        company,
        isLoading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        logout,
        refreshProfile,
        updateSessionData,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider')
  }
  return context
}
