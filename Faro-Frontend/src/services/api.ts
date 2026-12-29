import axios from "axios"

const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000"
const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "")

export class ApiError extends Error {
  status: number
  detail: string
  errorCode?: string
  rawDetail?: unknown
  extra?: Record<string, unknown>

  constructor(
    status: number,
    detail: string,
    errorCode?: string,
    rawDetail?: unknown,
    extra?: Record<string, unknown>
  ) {
    super(detail)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
    this.errorCode = errorCode
    this.rawDetail = rawDetail
    this.extra = extra
  }

  get isUnauthorized(): boolean {
    return this.status === 401 || (this.status === 403 && this.errorCode === "PERMISSION_DENIED")
  }

  get isNotFound(): boolean {
    return this.status === 404 || this.errorCode === "NOT_FOUND"
  }

  get isValidationError(): boolean {
    return this.status === 422 || this.errorCode === "VALIDATION_ERROR"
  }

  get isIntegrationError(): boolean {
    return (
      this.status === 502 ||
      this.status === 503 ||
      this.status === 504 ||
      this.errorCode === "FRAPPE_INTEGRATION_ERROR" ||
      this.errorCode === "FRAPPE_CONNECTION_ERROR" ||
      this.errorCode === "FRAPPE_TIMEOUT_ERROR" ||
      this.errorCode === "EXTERNAL_INTEGRATION_ERROR"
    )
  }
}

function formatErrorDetail(detail: unknown): string {
  if (typeof detail === "string") {
    return detail
  }
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === "string") return item
        if (item && typeof item === "object") {
          const record = item as Record<string, unknown>
          const loc = Array.isArray(record.loc)
            ? record.loc.filter((part) => part !== "body").join(".")
            : ""
          const msg =
            typeof record.msg === "string"
              ? record.msg
              : typeof record.message === "string"
              ? record.message
              : JSON.stringify(record)
          return loc ? `${loc}: ${msg}` : msg
        }
        return String(item)
      })
      .filter(Boolean)
      .join("; ")
  }
  if (detail && typeof detail === "object") {
    const record = detail as Record<string, unknown>
    if (typeof record.msg === "string") {
      return record.msg
    }
    if (typeof record.message === "string") {
      return record.message
    }
    if (typeof record.detail === "string") {
      return record.detail
    }
    return JSON.stringify(record)
  }
  return ""
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("token")
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => {
    return response.data
  },
  (error) => {
    let errorMessage = "An unexpected error occurred"
    let status = 500
    let errorCode: string | undefined
    let rawDetail: unknown
    let extra: Record<string, unknown> | undefined

    if (error.response) {
      status = error.response.status
      const errorData = error.response.data

      if (errorData && typeof errorData === "object" && !Array.isArray(errorData)) {
        const record = errorData as Record<string, unknown>
        rawDetail = record.detail
        const parsed = formatErrorDetail(record.detail)
        const msg = typeof record.message === "string" ? record.message : undefined
        errorMessage = parsed || msg || error.response.statusText || errorMessage
        errorCode = typeof record.error_code === "string" ? record.error_code : undefined

        const { detail: _d, error_code: _ec, ...rest } = record
        if (Object.keys(rest).length > 0) {
          extra = rest
        }
      } else if (typeof errorData === "string" && errorData.trim()) {
        errorMessage = errorData
      } else {
        errorMessage = error.response.statusText || errorMessage
      }

      // Handle session expiration and invalid authorization tokens
      if (
        status === 401 ||
        (status === 403 && (errorCode === "PERMISSION_DENIED" || errorMessage.toLowerCase().includes("credentials")))
      ) {
        const reqUrl = error.config?.url || ""
        if (!reqUrl.includes("/api/auth/login") && !reqUrl.includes("/api/auth/register")) {
          localStorage.removeItem("token")
          window.dispatchEvent(new CustomEvent("faro:unauthorized"))
        }
      }
    } else if (error.request) {
      status = 0
      errorMessage = "Unable to connect to the server. Please check your backend connection."
      errorCode = "NETWORK_ERROR"
    } else {
      errorMessage = error.message || errorMessage
    }

    return Promise.reject(new ApiError(status, errorMessage, errorCode, rawDetail, extra))
  }
)
