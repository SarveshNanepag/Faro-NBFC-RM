import { apiClient } from "./api"
import type { LoginCredentials, RegisterCredentials, TokenResponse, User } from "@/types/auth"

export const authService = {
  async login(credentials: LoginCredentials): Promise<TokenResponse> {
    const formData = new URLSearchParams()
    formData.append("username", credentials.email)
    formData.append("password", credentials.password)

    return apiClient.post<unknown, TokenResponse>("/api/auth/login", formData, {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    })
  },

  async register(credentials: RegisterCredentials): Promise<User> {
    return apiClient.post<unknown, User>("/api/auth/register", credentials)
  },

  async getMe(): Promise<User> {
    return apiClient.get<unknown, User>("/api/auth/me")
  },
}
