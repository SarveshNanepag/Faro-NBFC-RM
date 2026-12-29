import { apiClient } from "./api"
import type { DashboardSummary, LoanListResponse, FullLoanDetails } from "@/types/loan"

export interface FetchLoansParams {
  status?: string
  search?: string
  limit?: number
  offset?: number
}

export const loansService = {
  async getSummary(): Promise<DashboardSummary> {
    return apiClient.get<unknown, DashboardSummary>("/api/dashboard/summary")
  },

  async getLoans(params: FetchLoansParams = {}): Promise<LoanListResponse> {
    const query = new URLSearchParams()
    if (params.status && params.status !== "All") {
      query.append("status", params.status)
    }
    if (params.search) {
      query.append("search", params.search)
    }
    if (params.limit !== undefined) {
      query.append("limit", params.limit.toString())
    }
    if (params.offset !== undefined) {
      query.append("offset", params.offset.toString())
    }

    const queryString = query.toString()
    const endpoint = queryString ? `/api/loans?${queryString}` : "/api/loans"
    return apiClient.get<unknown, LoanListResponse>(endpoint)
  },

  async getLoanById(name: string): Promise<FullLoanDetails> {
    return apiClient.get<unknown, FullLoanDetails>(`/api/loans/${encodeURIComponent(name)}`)
  },
}
