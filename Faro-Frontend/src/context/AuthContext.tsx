import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import { authService } from "@/services/auth"
import type { User } from "@/types/auth"

interface AuthContextType {
  user: User | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (token: string) => Promise<void>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"))
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)

  const fetchUserProfile = async () => {
    try {
      const profile = await authService.getMe()
      setUser(profile)
    } catch (error) {
      console.error("Failed to load user profile:", error)
      // Invalid/expired token
      logout()
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (token) {
      fetchUserProfile()
    } else {
      setUser(null)
      setIsLoading(false)
    }
  }, [token])

  useEffect(() => {
    const handleUnauthorized = () => {
      logout()
    }
    window.addEventListener("faro:unauthorized", handleUnauthorized)
    return () => {
      window.removeEventListener("faro:unauthorized", handleUnauthorized)
    }
  }, [])

  const login = async (newToken: string) => {
    localStorage.setItem("token", newToken)
    setToken(newToken)
    setIsLoading(true)
    try {
      const profile = await authService.getMe()
      setUser(profile)
    } catch {
      logout()
    } finally {
      setIsLoading(false)
    }
  }

  const logout = () => {
    localStorage.removeItem("token")
    setToken(null)
    setUser(null)
  }

  const refreshUser = async () => {
    if (token) {
      await fetchUserProfile()
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
