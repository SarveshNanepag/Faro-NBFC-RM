import { useState, useEffect, useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { loansService } from "@/services/loans"
import type { Loan } from "@/types/loan"
import { formatINR, formatLoanProduct, cn } from "@/lib/utils"
import { ApiError } from "@/services/api"
import {
  Search,
  RefreshCw,
  ExternalLink,
  AlertCircle,
} from "lucide-react"

import { LoanDetailsDrawer } from "@/components/LoanDetailsDrawer"

export function LoansPage() {
  const navigate = useNavigate()
  const [loans, setLoans] = useState<Loan[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("All")
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLoans = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const res = await loansService.getLoans({
        status: statusFilter,
        search: search.trim() || undefined,
        limit: 100,
      })
      setLoans(res.items || [])
      setTotal(res.total || 0)
    } catch (err) {
      console.error("Failed to load loans from Frappe:", err)
      const message =
        err instanceof ApiError
          ? err.detail
          : err instanceof Error
          ? err.message
          : "Failed to load loans from Frappe NBFC."
      setError(message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [search, statusFilter])

  useEffect(() => {
    fetchLoans()
  }, [fetchLoans])

  return (
    <div className="space-y-5">
      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Status Pills */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-card border border-border overflow-x-auto no-scrollbar">
          {["All", "Disbursed", "Sanctioned"].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer shrink-0",
                statusFilter === s
                  ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
            </button>
          ))}
        </div>

        {/* Search & Sync from Frappe */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search borrower or loan account..."
              className="w-full rounded-xl border border-border bg-card py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
          </div>
          <button
            onClick={() => fetchLoans(true)}
            disabled={refreshing || loading}
            className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60 transition cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
            title={refreshing ? "Syncing..." : "Sync from Frappe"}
          >
            <RefreshCw className={cn("size-4", (refreshing || loading) && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Loan Table & Responsive List */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            {loading ? "Loading loan records..." : `Showing ${loans.length} of ${total} accounts`}
          </span>
          <span className="text-xs text-muted-foreground font-mono">
            Source: Frappe NBFC
          </span>
        </div>

        {/* Mobile View: Compact Cards (< md) */}
        <div className="block md:hidden divide-y divide-border">
          {loading ? (
            <div className="py-12 text-center text-muted-foreground space-y-2">
              <div className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto" />
              <p className="text-xs">Fetching live accounts from Frappe...</p>
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-3 p-4">
              <AlertCircle className="size-8 text-danger mx-auto" />
              <p className="text-xs text-danger font-medium">{error}</p>
              <button
                onClick={() => fetchLoans(true)}
                className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : loans.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No loan accounts found matching criteria.
            </div>
          ) : (
            loans.map((loan) => (
              <div key={loan.name} className="p-4 space-y-3 hover:bg-muted/10 transition">
                {/* Top: Account # & Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      onClick={() => setSelectedLoanId(loan.name)}
                      className="font-mono text-xs font-bold text-primary hover:underline underline-offset-2 transition text-left cursor-pointer"
                      title={`View Loan Details for ${loan.name}`}
                    >
                      {loan.name}
                    </button>
                    <button
                      onClick={() => loan.applicant && navigate(`/customers/${encodeURIComponent(loan.applicant)}`)}
                      className="text-sm font-semibold text-foreground hover:text-primary transition text-left mt-0.5 flex items-center gap-1 group truncate max-w-full"
                    >
                      <span className="group-hover:underline underline-offset-2 truncate">
                        {loan.applicant || "Not Specified"}
                      </span>
                      <ExternalLink className="size-3 text-muted-foreground opacity-50 group-hover:opacity-100 group-hover:text-primary transition shrink-0" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                        loan.status === "Disbursed" || loan.status === "Active"
                          ? "bg-success/10 text-success border border-success/20"
                          : "bg-primary/10 text-primary border border-primary/20"
                      )}
                    >
                      {loan.status === "Active" ? "Disbursed" : loan.status}
                    </span>
                    <span
                      className={cn(
                        "px-1.5 py-0.5 rounded-full text-[10px] font-bold",
                        (loan.days_past_due || 0) === 0
                          ? "bg-muted text-muted-foreground"
                          : "bg-danger/10 text-danger border border-danger/20"
                      )}
                    >
                      {loan.days_past_due || 0} DPD
                    </span>
                  </div>
                </div>

                {/* 3-Column Metrics */}
                <div className="grid grid-cols-3 gap-2 py-2 border-y border-border/60 text-center text-xs">
                  <div className="p-2 rounded-lg bg-muted/20">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Sanctioned</span>
                    <span className="font-medium text-muted-foreground mt-0.5 block">{formatINR(loan.loan_amount)}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-muted/20">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Disbursed</span>
                    <span className="font-bold text-foreground mt-0.5 block">{formatINR(loan.disbursed_amount)}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-muted/20">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Rate</span>
                    <span className="font-medium text-foreground mt-0.5 block">
                      {loan.rate_of_interest ? `${loan.rate_of_interest}%` : "--"}
                    </span>
                  </div>
                </div>

                {/* Bottom Action Footer */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-muted-foreground px-2 py-0.5 rounded bg-muted">
                    {formatLoanProduct(loan.loan_product)}
                  </span>
                  <div className="flex items-center gap-2">
                    {loan.applicant && (
                      <button
                        onClick={() => navigate(`/customers/${encodeURIComponent(loan.applicant)}`)}
                        className="px-2.5 py-1 rounded-lg border border-border text-foreground hover:bg-muted/60 text-xs font-semibold transition cursor-pointer"
                      >
                        Profile
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedLoanId(loan.name)}
                      className="px-3 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                    >
                      Details
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop View: Comprehensive Table (>= md) */}
        <div className="hidden md:block overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs whitespace-nowrap min-w-[1050px]">
            <thead className="bg-muted/40 text-muted-foreground uppercase tracking-wider font-semibold border-b border-border">
              <tr>
                <th className="py-3 px-4 whitespace-nowrap">Loan Account #</th>
                <th className="py-3 px-4 whitespace-nowrap">Borrower / Applicant</th>
                <th className="py-3 px-4 whitespace-nowrap">Product</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Sanction Amount</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Disbursed Amount</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Interest</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">DPD</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <div className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <span>Fetching live accounts from Frappe...</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                      <AlertCircle className="size-7 text-danger" />
                      <p className="text-xs text-danger font-medium">{error}</p>
                      <button
                        onClick={() => fetchLoans(true)}
                        className="mt-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : loans.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    No loan accounts found matching criteria.
                  </td>
                </tr>
              ) : (
                loans.map((loan) => (
                  <tr
                    key={loan.name}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono font-semibold text-primary whitespace-nowrap">
                      <button
                        onClick={() => setSelectedLoanId(loan.name)}
                        className="font-mono font-bold text-primary hover:underline underline-offset-2 hover:text-primary/80 transition cursor-pointer text-left inline-flex items-center gap-1 group"
                        title={`View Complete Loan Details for ${loan.name}`}
                      >
                        <span>{loan.name}</span>
                        <ExternalLink className="size-3 text-primary opacity-40 group-hover:opacity-100 transition shrink-0" />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-foreground whitespace-nowrap">
                      <button
                        onClick={() => loan.applicant && navigate(`/customers/${encodeURIComponent(loan.applicant)}`)}
                        className="hover:text-primary hover:underline underline-offset-2 transition text-left inline-flex items-center gap-1.5 group max-w-xs truncate"
                        title="View Full Borrower Profile"
                      >
                        <span className="truncate">{loan.applicant || "Not Specified"}</span>
                        <ExternalLink className="size-3 text-muted-foreground opacity-40 group-hover:opacity-100 group-hover:text-primary transition shrink-0" />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-muted-foreground font-medium whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-muted text-[11px] whitespace-nowrap inline-block">
                        {formatLoanProduct(loan.loan_product)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right text-muted-foreground whitespace-nowrap">
                      {formatINR(loan.loan_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-foreground whitespace-nowrap">
                      {formatINR(loan.disbursed_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-center text-foreground font-medium whitespace-nowrap">
                      {loan.rate_of_interest ? `${loan.rate_of_interest}%` : "--"}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap inline-block",
                          (loan.days_past_due || 0) === 0
                            ? "bg-success/10 text-success"
                            : "bg-danger/10 text-danger",
                        )}
                      >
                        {loan.days_past_due || 0} DPD
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap inline-block",
                          loan.status === "Disbursed" || loan.status === "Active"
                            ? "bg-success/10 text-success border border-success/20"
                            : "bg-primary/10 text-primary border border-primary/20",
                        )}
                      >
                        {loan.status === "Active" ? "Disbursed" : loan.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                        {loan.applicant && (
                          <button
                            onClick={() => navigate(`/customers/${encodeURIComponent(loan.applicant)}`)}
                            className="px-2 py-1 rounded-md text-xs font-medium border border-border text-foreground hover:bg-muted/60 transition cursor-pointer"
                            title="Open Full Customer Profile"
                          >
                            Profile
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedLoanId(loan.name)}
                          className="px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 transition cursor-pointer"
                          title="View Complete Loan Details"
                        >
                          Details
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Complete Loan Details Drawer */}
      <LoanDetailsDrawer
        loanId={selectedLoanId}
        isOpen={!!selectedLoanId}
        onClose={() => setSelectedLoanId(null)}
      />
    </div>
  )
}
