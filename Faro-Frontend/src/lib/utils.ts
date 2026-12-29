import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatINR(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return "₹0"
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatCompactINR(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return "₹0"
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`
  }
  return formatINR(amount)
}

export const LOAN_PRODUCT_NAME_MAP: Record<string, string> = {
  "BL-GROW-01": "SME Growth Business Loan",
  "CV-FLEET-01": "Commercial Vehicle & Fleet Loan",
  "IPL-DIGI-01": "Instant Digital Personal Loan",
  "MBL-RETAIL-01": "Micro Business Retail Loan",
  "MED-EQUIP-01": "Medical Equipment Finance",
  "PL-EXP-01": "Express Personal Loan",
  "PROF-PRAC-01": "Professional Practice Loan",
}

export function formatLoanProduct(codeOrName?: string | null): string {
  if (!codeOrName || !codeOrName.trim()) return "General Loan"
  const trimmed = codeOrName.trim()
  return LOAN_PRODUCT_NAME_MAP[trimmed] || trimmed
}

