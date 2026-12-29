import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import {
  X,
  AlertTriangle,
  Sparkles,
  ExternalLink,
  Building2,
  CreditCard,
  CheckCircle2,
  RefreshCw,
} from "lucide-react"
import type { CustomerQuickViewData, LLMInsight } from "@/types/customer"
import { customersService } from "@/services/customers"
import { ApiError } from "@/services/api"
import { formatINR, formatCompactINR, formatLoanProduct, cn } from "@/lib/utils"
import { LoanDetailsDrawer } from "@/components/LoanDetailsDrawer"

interface CustomerQuickViewDrawerProps {
  customerId: string | null
  onClose: () => void
  onActionComplete?: (customerId: string) => void
}

export function CustomerQuickViewDrawer({
  customerId,
  onClose,
}: CustomerQuickViewDrawerProps) {
  const navigate = useNavigate()
  const [data, setData] = useState<CustomerQuickViewData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // AI Risk Reasons decoupled loading state
  const [aiInsights, setAiInsights] = useState<LLMInsight | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)

  const fetchAIInsights = (cid: string) => {
    setAiLoading(true)
    setAiError(null)
    customersService
      .getQuickViewAIInsights(cid)
      .then((res) => {
        setAiInsights(res)
      })
      .catch((err) => {
        setAiError(
          err instanceof ApiError ? err.detail : err.message || "Failed to generate AI risk reasons."
        )
      })
      .finally(() => {
        setAiLoading(false)
      })
  }

  useEffect(() => {
    if (!customerId) {
      setData(null)
      setError(null)
      setAiInsights(null)
      setAiError(null)
      return
    }

    let isMounted = true
    setLoading(true)
    setError(null)
    setAiInsights(null)
    setAiError(null)

    // 1. Fetch core customer details immediately without waiting for AI
    customersService
      .getQuickView(customerId, false)
      .then((res) => {
        if (isMounted) {
          setData(res)
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(
            err instanceof ApiError
              ? err.detail
              : err.message || "Failed to load customer details."
          )
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false)
        }
      })

    // 2. Concurrently fetch AI risk reasons in the background
    fetchAIInsights(customerId)

    return () => {
      isMounted = false
    }
  }, [customerId])

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  if (!customerId) return null

  // Derive initials
  const initials = (data?.who?.customer_name || customerId)
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase()

  const riskLevel = data?.why?.risk_level || "Medium Risk"
  const isCritical = riskLevel.toLowerCase().includes("critical")
  const isHigh = riskLevel.toLowerCase().includes("high")

  // Derive risk reasons list
  const reasons =
    aiInsights?.risk_reasons && aiInsights.risk_reasons.length > 0
      ? aiInsights.risk_reasons
      : data?.why?.risk_reasons && data.why.risk_reasons.length > 0
      ? data.why.risk_reasons
      : []

  const handleOpenProfile = () => {
    onClose()
    navigate(`/customers/${encodeURIComponent(customerId)}`)
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 flex max-w-full pl-10">
        <div className="w-screen max-w-2xl bg-card border-l border-border shadow-2xl flex flex-col justify-between overflow-hidden">
          {/* Top Bar Header */}
          <div className="p-6 border-b border-border bg-card/95 backdrop-blur-md sticky top-0 z-10">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  onClick={handleOpenProfile}
                  className={cn(
                    "size-12 rounded-xl flex items-center justify-center text-sm font-bold shadow-xs shrink-0 cursor-pointer hover:opacity-85 transition",
                    isCritical
                      ? "bg-danger/15 text-danger border border-danger/30"
                      : isHigh
                      ? "bg-warning/15 text-warning-foreground border border-warning/30"
                      : "bg-primary/15 text-primary border border-primary/30"
                  )}
                  title="Open full customer profile page"
                >
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={handleOpenProfile}
                      className="text-lg font-bold text-foreground tracking-tight hover:text-primary transition text-left cursor-pointer flex items-center gap-1.5 group truncate"
                      title="Open full customer profile page"
                    >
                      <span className="group-hover:underline underline-offset-2 truncate">
                        {data?.who?.customer_name || customerId}
                      </span>
                      <ExternalLink className="size-4 opacity-50 group-hover:opacity-100 transition shrink-0 text-primary" />
                    </button>
                    {data && (
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide border shrink-0",
                          isCritical
                            ? "bg-danger/10 text-danger border-danger/30"
                            : isHigh
                            ? "bg-warning/10 text-warning-foreground border-warning/30"
                            : "bg-primary/10 text-primary border-primary/30"
                        )}
                      >
                        {riskLevel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {data
                      ? `${data.who.customer_group} • ${data.who.industry || data.who.customer_type} • ${
                          data.who.territory
                        } • ${formatCompactINR(data.who.total_exposure)} Total Disbursed`
                      : "Loading customer profile..."}
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition cursor-pointer shrink-0"
                title="Close drawer (Esc)"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {loading && (
              <div className="py-24 text-center space-y-3">
                <div className="inline-block size-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                <p className="text-sm font-medium text-muted-foreground">
                  Loading customer details...
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-danger/30 bg-danger/10 p-5 text-sm text-danger flex items-start gap-3">
                <AlertTriangle className="size-5 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-semibold">Unable to load customer details</h4>
                  <p className="text-xs text-danger/80 mt-1">{error}</p>
                </div>
              </div>
            )}

            {!loading && data && (
              <>
                {/* 1. Customer Profile & Demographics Card */}
                <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-border/80 pb-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                      <Building2 className="size-4 text-primary" />
                      <span>Customer Profile & Demographics</span>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {data.who.customer_type}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-border/80 p-3 bg-muted/20">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                        Total Disbursed
                      </span>
                      <p className="text-base font-bold text-foreground mt-1">
                        {formatINR(data.who.total_exposure)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/80 p-3 bg-muted/20">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                        Customer Group
                      </span>
                      <p className="text-sm font-semibold text-foreground mt-1 truncate" title={data.who.customer_group}>
                        {data.who.customer_group}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/80 p-3 bg-muted/20">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                        Market Segment
                      </span>
                      <p className="text-sm font-semibold text-foreground mt-1 truncate" title={data.who.market_segment}>
                        {data.who.market_segment}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/80 p-3 bg-muted/20">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                        Territory
                      </span>
                      <p className="text-sm font-semibold text-foreground mt-1 truncate" title={data.who.territory}>
                        {data.who.territory}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/80 p-3 bg-muted/20">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                        Industry
                      </span>
                      <p className="text-sm font-semibold text-foreground mt-1 truncate" title={data.who.industry || "Commercial Lending"}>
                        {data.who.industry || "Commercial Lending"}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/80 p-3 bg-muted/20">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                        Active Facilities
                      </span>
                      <p className="text-sm font-semibold text-foreground mt-1">
                        {data.who.loans.length} Contract{data.who.loans.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Active Loan Facilities Card */}
                <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-border/80 pb-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                      <CreditCard className="size-4 text-primary" />
                      <span>Loan Facilities & Contracts</span>
                    </div>
                    <span className="text-xs font-semibold text-muted-foreground">
                      {data.who.loans.length} Facility{data.who.loans.length === 1 ? "" : "ies"}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {data.who.loans.map((loan) => {
                      const isOverdue = (loan.days_past_due || 0) > 0
                      const isNpa = loan.is_npa === 1 || loan.manual_npa === 1

                      return (
                        <div
                          key={loan.name}
                          onClick={() => setSelectedLoanId(loan.name)}
                          className="rounded-xl border border-border/80 p-3.5 bg-muted/15 hover:bg-muted/30 hover:border-primary/40 transition-all cursor-pointer group space-y-2"
                          title="Click to view complete loan facility details"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-primary group-hover:underline underline-offset-2 flex items-center gap-1 text-xs">
                                {loan.name}
                                <ExternalLink className="size-3 opacity-40 group-hover:opacity-100 transition" />
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-card border border-border/80 text-[10px] font-medium text-foreground">
                                {formatLoanProduct(loan.loan_product)}
                              </span>
                              {isNpa && (
                                <span className="px-1.5 py-0.5 rounded-md bg-danger/15 text-danger border border-danger/30 text-[10px] font-bold">
                                  NPA
                                </span>
                              )}
                            </div>

                            <span
                              className={cn(
                                "px-2.5 py-0.5 rounded-md text-xs font-bold border shrink-0",
                                isOverdue
                                  ? "bg-danger/10 text-danger border-danger/25"
                                  : "bg-success/10 text-success border-success/25"
                              )}
                            >
                              {isOverdue ? `${loan.days_past_due} DPD Overdue` : "Current / 0 DPD"}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/40">
                            <div>
                              <span>Disbursed: </span>
                              <span className="font-semibold text-foreground">
                                {formatINR(loan.disbursed_amount)}
                              </span>
                              <span className="mx-1.5">•</span>
                              <span>Status: </span>
                              <span className="font-medium text-foreground">{loan.status}</span>
                            </div>

                            {loan.rate_of_interest && (
                              <div className="font-medium text-muted-foreground text-[11px]">
                                {loan.rate_of_interest}% p.a.
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* 3. AI-Generated Risk Reasons Card (Asynchronously Loaded) */}
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="size-4 text-primary" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                        AI-Generated Risk Reasons
                      </h4>
                    </div>

                    {!aiLoading && reasons.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-bold border border-primary/25">
                        {reasons.length} Identified Factor{reasons.length === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>

                  {/* AI Loading Skeleton */}
                  {aiLoading && (
                    <div className="space-y-3 py-1">
                      <div className="flex items-center gap-2 text-xs text-primary font-medium animate-pulse">
                        <Sparkles className="size-4 text-primary animate-spin" />
                        <span>Analyzing customer risk profile & loan telemetry with Gemini...</span>
                      </div>
                      <div className="space-y-2">
                        <div className="h-12 rounded-xl bg-primary/10 border border-primary/15 animate-pulse" />
                        <div className="h-12 rounded-xl bg-primary/10 border border-primary/15 animate-pulse opacity-80" />
                        <div className="h-12 rounded-xl bg-primary/10 border border-primary/15 animate-pulse opacity-60" />
                      </div>
                    </div>
                  )}

                  {/* AI Error with Retry */}
                  {!aiLoading && aiError && (
                    <div className="rounded-xl border border-danger/25 bg-danger/5 p-3.5 text-xs text-danger flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="size-4 shrink-0" />
                        <span>{aiError}</span>
                      </div>
                      <button
                        onClick={() => fetchAIInsights(customerId)}
                        className="px-2.5 py-1 rounded-lg bg-danger/10 hover:bg-danger/20 text-danger text-xs font-semibold transition cursor-pointer flex items-center gap-1 shrink-0"
                      >
                        <RefreshCw className="size-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}

                  {/* AI Reasons Rendered */}
                  {!aiLoading && !aiError && reasons.length > 0 && (
                    <div className="space-y-2.5">
                      {reasons.map((reason, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 rounded-xl bg-card border border-border/80 p-3.5 text-xs text-foreground leading-relaxed shadow-2xs"
                        >
                          <span className="size-5 rounded-full bg-primary/15 text-primary text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 border border-primary/25">
                            {idx + 1}
                          </span>
                          <span className="flex-1 font-medium">{reason}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Empty state when no risk reasons exist */}
                  {!aiLoading && !aiError && reasons.length === 0 && (
                    <div className="p-4 rounded-xl border border-success/30 bg-success/10 text-success text-xs flex items-center gap-2">
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>
                        No active risk factors detected. All facilities are performing normally in good standing.
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer Action Bar */}
          <div className="p-4 border-t border-border bg-card/95 backdrop-blur-md flex items-center justify-end gap-3 sticky bottom-0 z-10">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-border text-foreground hover:bg-muted/70 text-xs font-semibold transition cursor-pointer"
            >
              Close
            </button>
            <button
              onClick={handleOpenProfile}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition shadow-xs cursor-pointer"
            >
              <span>View Full Customer Profile</span>
              <ExternalLink className="size-3.5" />
            </button>
          </div>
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
