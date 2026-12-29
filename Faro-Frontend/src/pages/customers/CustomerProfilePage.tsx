import { useState, useEffect, useMemo } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { customersService } from "@/services/customers"
import { ApiError } from "@/services/api"
import type { CustomerFullProfileData, LLMInsight } from "@/types/customer"
import { formatINR, formatCompactINR, formatLoanProduct, cn } from "@/lib/utils"
import {
  ArrowLeft,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  MapPin,
  Mail,
  Phone,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from "lucide-react"

import { LoanDetailsDrawer } from "@/components/LoanDetailsDrawer"

export function CustomerProfilePage() {
  const { customerId } = useParams<{ customerId: string }>()
  const navigate = useNavigate()

  const [data, setData] = useState<CustomerFullProfileData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // AI Insights decoupled loading state
  const [aiInsights, setAiInsights] = useState<LLMInsight | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<
    "AI_PLAYBOOK" | "LOANS" | "REPAYMENTS" | "DEMANDS" | "ISSUES" | "NOTES"
  >("AI_PLAYBOOK")
  const [demandViewMode, setDemandViewMode] = useState<"COMBINED" | "DETAILED">("COMBINED")
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)
  const [newNote, setNewNote] = useState("")
  const [notesList, setNotesList] = useState<
    Array<{ id: string; timestamp: string; author: string; text: string }>
  >([
    {
      id: "1",
      timestamp: "Today, 11:30 AM",
      author: "Relationship Desk",
      text: "System flagged account for review due to consecutive overdue demands and DPD elevation.",
    },
  ])

  const fetchProfileAIInsights = (cid: string) => {
    setAiLoading(true)
    setAiError(null)
    customersService
      .getProfileAIInsights(cid)
      .then((res) => {
        setAiInsights(res)
      })
      .catch((err) => {
        setAiError(err instanceof ApiError ? err.detail : err.message || "Failed to generate AI insights.")
      })
      .finally(() => {
        setAiLoading(false)
      })
  }

  useEffect(() => {
    if (!customerId) return

    let isMounted = true
    setLoading(true)
    setError(null)
    setAiInsights(null)
    setAiError(null)

    // 1. Fetch core customer profile immediately without waiting for AI
    customersService
      .getFullProfile(customerId, false)
      .then((res) => {
        if (isMounted) setData(res)
      })
      .catch((err) => {
        if (isMounted) setError(err instanceof ApiError ? err.detail : err.message || "Failed to load customer profile.")
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    // 2. Concurrently fetch AI risk reasons and recommendations in the background
    fetchProfileAIInsights(customerId)

    return () => {
      isMounted = false
    }
  }, [customerId])

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newNote.trim()) return
    const noteObj = {
      id: Date.now().toString(),
      timestamp: "Just now",
      author: "Darshan (RM)",
      text: newNote.trim(),
    }
    setNotesList([noteObj, ...notesList])
    setNewNote("")
  }

  // Memoized collections & aggregations (declared before early returns to satisfy React Rules of Hooks)
  const demands = data?.demands || []
  const repayments = data?.repayments || []

  // Consolidated Per-Month Demands (Principal + Interest combined)
  const combinedDemands = useMemo(() => {
    if (!demands || demands.length === 0) return []

    const formatMonth = (dateStr: string) => {
      if (!dateStr) return "Unknown Period"
      try {
        const [year, month] = dateStr.slice(0, 7).split("-")
        const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1)
        return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" })
      } catch {
        return dateStr.slice(0, 7)
      }
    }

    type CombinedGroup = {
      key: string
      monthLabel: string
      dueDate: string
      loan: string
      demandType: string
      principalAmount: number
      interestAmount: number
      otherAmount: number
      demandAmount: number
      paidAmount: number
      outstandingAmount: number
      status: "Paid" | "Partially Paid" | "Unpaid"
      demandIds: string[]
    }

    const groups: Record<string, CombinedGroup> = {}

    demands.forEach((d) => {
      const rawDate = d.demand_date ? d.demand_date.split(" ")[0] : ""
      const yearMonth = rawDate ? rawDate.slice(0, 7) : "Unknown"
      const groupKey = `${d.loan || "General"}__${yearMonth}`

      if (!groups[groupKey]) {
        groups[groupKey] = {
          key: groupKey,
          monthLabel: formatMonth(rawDate),
          dueDate: rawDate,
          loan: d.loan || "--",
          demandType: "Monthly EMI",
          principalAmount: 0,
          interestAmount: 0,
          otherAmount: 0,
          demandAmount: 0,
          paidAmount: 0,
          outstandingAmount: 0,
          status: "Unpaid",
          demandIds: [],
        }
      }

      const g = groups[groupKey]
      const sub = (d.demand_subtype || "").toLowerCase()
      const amt = Number(d.demand_amount) || 0
      const paid = Number(d.paid_amount) || 0
      const out = Number(d.outstanding_amount) || 0

      if (sub === "principal") {
        g.principalAmount += amt
      } else if (sub === "interest") {
        g.interestAmount += amt
      } else {
        g.otherAmount += amt
      }

      g.demandAmount += amt
      g.paidAmount += paid
      g.outstandingAmount += out
      if (d.name) {
        g.demandIds.push(d.name)
      }
    })

    return Object.values(groups)
      .map((g) => {
        let status: "Paid" | "Partially Paid" | "Unpaid" = "Unpaid"
        if (g.outstandingAmount <= 0.01) {
          status = "Paid"
        } else if (g.paidAmount > 0) {
          status = "Partially Paid"
        }
        return { ...g, status }
      })
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  }, [demands])

  // Demands Totals for Footer
  const totalDemanded = useMemo(
    () => demands.reduce((acc, d) => acc + (Number(d.demand_amount) || 0), 0),
    [demands]
  )
  const totalDemandPaid = useMemo(
    () => demands.reduce((acc, d) => acc + (Number(d.paid_amount) || 0), 0),
    [demands]
  )
  const totalDemandOutstanding = useMemo(
    () => demands.reduce((acc, d) => acc + (Number(d.outstanding_amount) || 0), 0),
    [demands]
  )

  // Repayments Totals for Footer
  const totalRepaidAmount = useMemo(
    () => repayments.reduce((acc, r) => acc + (Number(r.amount_paid) || 0), 0),
    [repayments]
  )
  const totalRepaidPrincipal = useMemo(
    () => repayments.reduce((acc, r) => acc + (Number(r.principal_amount_paid) || 0), 0),
    [repayments]
  )
  const totalRepaidInterest = useMemo(
    () => repayments.reduce((acc, r) => acc + (Number(r.total_interest_paid) || 0), 0),
    [repayments]
  )
  const totalRepaidShortfall = useMemo(
    () => repayments.reduce((acc, r) => acc + (Number(r.shortfall_amount) || 0), 0),
    [repayments]
  )

  if (loading) {
    return (
      <div className="py-32 text-center space-y-4">
        <div className="inline-block size-10 animate-spin rounded-full border-3 border-primary border-t-transparent" />
        <h3 className="text-base font-bold text-foreground">Loading Full Customer Profile...</h3>
        <p className="text-xs text-muted-foreground">Aggregating contracts, ledgers & diagnostics from Frappe</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <button
          onClick={() => navigate("/dashboard")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <ArrowLeft className="size-4" />
          <span>Back to Dashboard</span>
        </button>

        <div className="rounded-2xl border border-danger/30 bg-danger/10 p-8 text-center space-y-3">
          <AlertTriangle className="size-8 text-danger mx-auto" />
          <h3 className="text-base font-bold text-danger">Customer Profile Not Found</h3>
          <p className="text-xs text-danger/80 max-w-md mx-auto">{error || "Unable to retrieve customer record."}</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground font-semibold text-xs cursor-pointer shadow-xs"
          >
            Return to Priority Queue
          </button>
        </div>
      </div>
    )
  }

  const { customer, financial_summary, loans, issues, evaluation, llm } = data
  const initials = customer.customer_name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase()

  const isCrit = evaluation.risk_level.toLowerCase().includes("critical")
  const isHi = evaluation.risk_level.toLowerCase().includes("high")

  const riskReasons =
    aiInsights?.risk_reasons && aiInsights.risk_reasons.length > 0
      ? aiInsights.risk_reasons
      : llm?.risk_reasons && llm.risk_reasons.length > 0
      ? llm.risk_reasons
      : evaluation.signals.length === 0
      ? ["No active risk signals detected. All facilities are performing normally in good standing."]
      : evaluation.signals.map((s) => s.summary)

  const recommendedActions =
    aiInsights?.recommended_actions && aiInsights.recommended_actions.length > 0
      ? aiInsights.recommended_actions
      : llm?.recommended_actions && llm.recommended_actions.length > 0
      ? llm.recommended_actions
      : evaluation.signals.length === 0
      ? ["Schedule routine periodic relationship check-in and explore facility renewal or enhancement opportunities."]
      : evaluation.conversation_guidance?.talking_points && evaluation.conversation_guidance.talking_points.length > 0
      ? evaluation.conversation_guidance.talking_points
      : [evaluation.recommended_action?.label || "Execute strategic account review with credit committee."]

  return (
    <div className="space-y-6 pb-12">
      {/* ─────────────────────────────────────────────────────────────
          1. Back Navigation & Header Banner
         ───────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/dashboard")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
        >
          <ArrowLeft className="size-4" />
          <span>Back to Priority Queue</span>
        </button>
      </div>

      {/* Main Identity Banner */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div
              className={cn(
                "size-16 rounded-2xl flex items-center justify-center text-lg font-bold shadow-xs shrink-0",
                isCrit
                  ? "bg-danger/15 text-danger border border-danger/30"
                  : isHi
                  ? "bg-warning/15 text-warning-foreground border border-warning/30"
                  : "bg-primary/15 text-primary border border-primary/30"
              )}
            >
              {initials}
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold text-foreground tracking-tight">
                  {customer.customer_name}
                </h1>
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wide uppercase border whitespace-nowrap inline-flex items-center",
                    isCrit
                      ? "bg-danger/10 text-danger border-danger/30"
                      : isHi
                      ? "bg-warning/10 text-warning-foreground border-warning/30"
                      : "bg-primary/10 text-primary border-primary/30"
                  )}
                >
                  {evaluation.risk_level}
                </span>
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wide uppercase border whitespace-nowrap inline-flex items-center",
                    evaluation.urgency_level === "IMMEDIATE"
                      ? "bg-danger/10 text-danger border-danger/30"
                      : evaluation.urgency_level === "HIGH"
                      ? "bg-warning/10 text-warning-foreground border-warning/30"
                      : "bg-primary/10 text-primary border-primary/30"
                  )}
                >
                  Urgency: {evaluation.urgency_level}
                </span>
              </div>

              <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                <span>{customer.customer_group}</span>
                <span>•</span>
                <span>{customer.industry || customer.customer_type}</span>
                <span>•</span>
                <span>Segment: {customer.market_segment}</span>
                <span>•</span>
                <span>Territory: {customer.territory}</span>
                {customer.tax_id && (
                  <>
                    <span>•</span>
                    <span className="font-mono">Tax ID: {customer.tax_id}</span>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            2. Executive Financial Metric Cards
           ───────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-border">
          <div className="rounded-xl border border-border p-3.5 bg-muted/20">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Sanctioned Book
            </span>
            <p className="text-xl font-bold text-foreground mt-1">
              {formatCompactINR(financial_summary.total_sanctioned)}
            </p>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              {financial_summary.total_loans_count} total facility(s)
            </span>
          </div>

          <div className="rounded-xl border border-border p-3.5 bg-muted/20">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Active Disbursed
            </span>
            <p className="text-xl font-bold text-foreground mt-1">
              {formatCompactINR(financial_summary.total_disbursed)}
            </p>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              {financial_summary.active_loans_count} active contract(s)
            </span>
          </div>

          <div className="rounded-xl border border-border p-3.5 bg-muted/20">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Outstanding Demand
            </span>
            <p
              className={cn(
                "text-xl font-bold mt-1",
                financial_summary.total_outstanding_demand > 0 ? "text-danger" : "text-foreground"
              )}
            >
              {formatINR(financial_summary.total_outstanding_demand)}
            </p>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              {combinedDemands.length} monthly installments
            </span>
          </div>

          <div className="rounded-xl border border-border p-3.5 bg-muted/20">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Repayment Shortfall
            </span>
            <p
              className={cn(
                "text-xl font-bold mt-1",
                financial_summary.total_shortfall > 0 ? "text-warning-foreground" : "text-success"
              )}
            >
              {formatINR(financial_summary.total_shortfall)}
            </p>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              {repayments.length} repayment transactions
            </span>
          </div>

          <div className="rounded-xl border border-border p-3.5 bg-muted/20">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Faro Priority Score
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-bold text-primary">{evaluation.priority_score}</span>
              <span className="text-xs text-muted-foreground">/ 100</span>
            </div>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              Health: {evaluation.health_score}/100
            </span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Tabbed Deep-Dive Content Navigation
         ───────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 border-b border-border pb-1 overflow-x-auto">
        {[
          { key: "AI_PLAYBOOK", label: "Risk Signals", count: evaluation.signals_count },
          { key: "LOANS", label: "Loan Facilities", count: loans.length },
          { key: "DEMANDS", label: "Dues & Demands", count: demandViewMode === "COMBINED" ? combinedDemands.length : demands.length },
          { key: "REPAYMENTS", label: "Repayment Ledger", count: repayments.length },
          { key: "ISSUES", label: "Service Tickets", count: issues.length },
          { key: "NOTES", label: "RM Outreach & Audit", count: notesList.length },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={cn(
              "px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 flex items-center gap-1.5",
              activeTab === tab.key
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px]",
                activeTab === tab.key
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          TAB 1: Risk Signals & Guidance (WHY & WHAT)
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "AI_PLAYBOOK" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Risk Reasons, Recommendations & Signals */}
          <div className="lg:col-span-2 space-y-6">
            {/* Risk Reasons & Recommendations Card */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-6">
              {/* SECTION 1: RISK REASONS */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-border/80 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-warning/15 text-warning-foreground">
                      <AlertTriangle className="size-4" />
                    </div>
                    <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
                      Why This Customer Is At Risk
                    </h3>
                  </div>
                  {!aiLoading && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-warning/10 text-warning-foreground border border-warning/20">
                      {riskReasons.length} Identified Factor{riskReasons.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>

                {aiLoading && (
                  <div className="space-y-3 py-1">
                    <div className="flex items-center gap-2 text-xs text-primary font-medium animate-pulse">
                      <Sparkles className="size-4 text-primary animate-spin" />
                      <span>Generating AI risk reasons with Gemini...</span>
                    </div>
                    <div className="space-y-2">
                      <div className="h-12 rounded-xl bg-muted/30 border border-border/60 animate-pulse" />
                      <div className="h-12 rounded-xl bg-muted/30 border border-border/60 animate-pulse opacity-80" />
                      <div className="h-12 rounded-xl bg-muted/30 border border-border/60 animate-pulse opacity-60" />
                    </div>
                  </div>
                )}

                {aiError && !aiLoading && (
                  <div className="rounded-xl border border-danger/25 bg-danger/5 p-3.5 text-xs text-danger flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-4 shrink-0" />
                      <span>{aiError}</span>
                    </div>
                    <button
                      onClick={() => customerId && fetchProfileAIInsights(customerId)}
                      className="px-2.5 py-1 rounded-lg bg-danger/10 hover:bg-danger/20 text-danger text-xs font-semibold transition cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <RefreshCw className="size-3" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {!aiLoading && !aiError && (
                  <div className="space-y-2.5">
                    {riskReasons.map((reason, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/20 p-3.5 text-xs text-foreground leading-relaxed hover:bg-muted/30 transition shadow-2xs"
                      >
                        <span className="size-5 rounded-full bg-danger/15 text-danger text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 border border-danger/25">
                          {idx + 1}
                        </span>
                        <span className="flex-1 font-medium">{reason}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECTION 2: RECOMMENDED NEXT-BEST ACTIONS */}
              <div className="space-y-3.5 pt-4 border-t border-border/60">
                <div className="flex items-center justify-between border-b border-border/80 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-success/15 text-success">
                      <CheckCircle2 className="size-4" />
                    </div>
                    <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
                      Recommended Next-Best Actions
                    </h3>
                  </div>
                  {!aiLoading && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-success/10 text-success border border-success/20">
                      {recommendedActions.length} Action{recommendedActions.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>

                {aiLoading ? (
                  <div className="space-y-2 py-1">
                    <div className="h-12 rounded-xl bg-muted/30 border border-border/60 animate-pulse" />
                    <div className="h-12 rounded-xl bg-muted/30 border border-border/60 animate-pulse opacity-75" />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {recommendedActions.map((action, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-3.5 text-xs text-foreground leading-relaxed hover:bg-success/10 transition shadow-2xs"
                      >
                        <span className="size-5 rounded-full bg-success/15 text-success text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 border border-success/25">
                          {idx + 1}
                        </span>
                        <span className="flex-1 font-medium">{action}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Col: Customer Profile Details */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Building2 className="size-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground uppercase tracking-wide">
                  Customer Details
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-border/70 p-3 bg-muted/20">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Customer Type & Group
                  </span>
                  <p className="text-sm font-semibold text-foreground mt-0.5">
                    {customer.customer_type} • {customer.customer_group}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 p-3 bg-muted/20">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Territory & Address
                  </span>
                  <p className="text-sm font-semibold text-foreground mt-0.5 flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-primary shrink-0" />
                    <span>{customer.territory}</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {customer.primary_address || "No registered physical address"}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 p-3 bg-muted/20">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Contact Information
                  </span>
                  <div className="space-y-1.5 mt-1.5 text-xs">
                    <p className="flex items-center gap-2 text-foreground font-medium">
                      <Mail className="size-3.5 text-primary shrink-0" />
                      <span>{customer.email_id || "No registered email"}</span>
                    </p>
                    <p className="flex items-center gap-2 text-foreground font-medium">
                      <Phone className="size-3.5 text-primary shrink-0" />
                      <span>{customer.mobile_no || "No registered phone"}</span>
                    </p>
                  </div>
                </div>

                {customer.tax_id && (
                  <div className="rounded-xl border border-border/70 p-3 bg-muted/20">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                      Tax Identification (PAN/GSTIN)
                    </span>
                    <p className="text-sm font-mono font-bold text-foreground mt-0.5">
                      {customer.tax_id}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 2: Loan Facilities (WHO)
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "LOANS" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-foreground">Registered Loan Accounts ({loans.length})</h3>
            <span className="text-xs text-muted-foreground">Frappe Loan Core Master</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {loans.map((loan) => (
              <div
                key={loan.name}
                onClick={() => setSelectedLoanId(loan.name)}
                className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs hover:border-primary/50 hover:shadow-md transition cursor-pointer group"
                title="Click to view full loan facility details"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-bold text-primary group-hover:underline underline-offset-2">
                        {loan.name}
                      </span>
                      <ExternalLink className="size-3 text-muted-foreground opacity-40 group-hover:opacity-100 group-hover:text-primary transition" />
                    </div>
                    <h4 className="text-base font-bold text-foreground mt-0.5">{formatLoanProduct(loan.loan_product)}</h4>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                        loan.status === "Active"
                          ? "bg-success/10 text-success border border-success/20"
                          : "bg-primary/10 text-primary border border-primary/20"
                      )}
                    >
                      {loan.status}
                    </span>
                    {(loan.is_npa === 1 || loan.manual_npa === 1) && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger/10 text-danger border border-danger/20">
                        NPA
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 py-2 border-y border-border/60 text-xs">
                  <div>
                    <span className="text-muted-foreground text-[10px] uppercase font-semibold">Sanctioned</span>
                    <p className="font-bold text-foreground mt-0.5">{formatINR(loan.loan_amount)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[10px] uppercase font-semibold">Disbursed</span>
                    <p className="font-bold text-foreground mt-0.5">{formatINR(loan.disbursed_amount)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[10px] uppercase font-semibold">Interest Rate</span>
                    <p className="font-bold text-foreground mt-0.5">{loan.rate_of_interest || 0}% p.a.</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                  <div>
                    <span>Monthly EMI:</span>{" "}
                    <span className="font-semibold text-foreground">
                      {formatINR(loan.monthly_repayment_amount)}
                    </span>
                  </div>
                  <div>
                    <span>Tenure:</span>{" "}
                    <span className="font-semibold text-foreground">
                      {loan.repayment_periods || "--"} mos
                    </span>
                  </div>
                  <div>
                    <span>Days Past Due:</span>{" "}
                    <span
                      className={cn(
                        "font-bold",
                        (loan.days_past_due || 0) > 0 ? "text-danger" : "text-success"
                      )}
                    >
                      {loan.days_past_due || 0} DPD
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>View payment schedule, disbursements & ledger</span>
                  <span className="font-semibold text-primary group-hover:underline flex items-center gap-0.5">
                    Open Details
                    <ChevronRight className="size-3" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 3: Demands & Dues Breakdown
         ───────────────────────────────────────────────────────────── */}
      {/* ─────────────────────────────────────────────────────────────
          TAB 3: Demands & Dues Breakdown
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "DEMANDS" && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Loan Demands & Due Schedules
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                  {demandViewMode === "COMBINED"
                    ? `${combinedDemands.length} Monthly Installments`
                    : `${demands.length} Ledger Records`}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {demandViewMode === "COMBINED"
                  ? "Consolidated per monthly installment (Principal + Interest combined for RM operations)"
                  : "Detailed Frappe Loan Demand records showing accounting ledger splits"}
              </p>
            </div>

            {/* View Mode Toggle */}
            <div className="inline-flex items-center p-1 rounded-xl bg-muted/60 border border-border text-xs font-medium self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setDemandViewMode("COMBINED")}
                className={cn(
                  "px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                  demandViewMode === "COMBINED"
                    ? "bg-card text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Monthly Combined
              </button>
              <button
                type="button"
                onClick={() => setDemandViewMode("DETAILED")}
                className={cn(
                  "px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                  demandViewMode === "DETAILED"
                    ? "bg-card text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Detailed Ledger Splits
              </button>
            </div>
          </div>

          {demands.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">No active demands raised for this borrower.</p>
          ) : demandViewMode === "COMBINED" ? (
            /* CONSOLIDATED MONTHLY INSTALLMENT VIEW */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/30 text-muted-foreground font-semibold uppercase tracking-wider border-b border-border">
                  <tr>
                    <th className="py-3 px-3">Installment Month</th>
                    <th className="py-3 px-3">Loan Account</th>
                    <th className="py-3 px-3">Type & Composition</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-right">Demand Amount</th>
                    <th className="py-3 px-3 text-right">Paid</th>
                    <th className="py-3 px-3 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {combinedDemands.map((m) => (
                    <tr key={m.key} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-3">
                        <span className="font-bold text-foreground block">{m.monthLabel}</span>
                        <span className="text-[10px] text-muted-foreground">Due: {m.dueDate || "--"}</span>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedLoanId(m.loan)}
                          className="font-mono text-xs font-semibold text-primary hover:underline transition cursor-pointer text-left"
                          title="Open loan facility details"
                        >
                          {m.loan}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-semibold text-foreground inline-block">
                            {m.demandType}
                          </span>
                          {(m.principalAmount > 0 || m.interestAmount > 0) && (
                            <div className="text-[11px] text-muted-foreground">
                              {m.principalAmount > 0 && (
                                <span className="text-blue-600 dark:text-blue-400 font-medium">
                                  {formatINR(m.principalAmount)} P
                                </span>
                              )}
                              {m.principalAmount > 0 && m.interestAmount > 0 && <span> + </span>}
                              {m.interestAmount > 0 && (
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  {formatINR(m.interestAmount)} I
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {m.status === "Paid" && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-success/10 text-success border border-success/20">
                            Paid
                          </span>
                        )}
                        {m.status === "Partially Paid" && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            Partially Paid
                          </span>
                        )}
                        {m.status === "Unpaid" && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-danger/10 text-danger border border-danger/20">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-foreground">
                        {formatINR(m.demandAmount)}
                      </td>
                      <td className="py-3 px-3 text-right text-success font-semibold">
                        {formatINR(m.paidAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-danger">
                        {formatINR(m.outstandingAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/40 font-bold border-t-2 border-border">
                  <tr>
                    <td colSpan={4} className="py-3 px-3 text-foreground font-bold">
                      Total ({combinedDemands.length} Monthly Installments)
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-foreground">
                      {formatINR(totalDemanded)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-success">
                      {formatINR(totalDemandPaid)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-danger">
                      {formatINR(totalDemandOutstanding)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            /* DETAILED LEDGER SPLITS VIEW */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/30 text-muted-foreground font-semibold uppercase tracking-wider border-b border-border">
                  <tr>
                    <th className="py-3 px-3">Demand ID</th>
                    <th className="py-3 px-3">Loan Account</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3 text-right">Demand Amount</th>
                    <th className="py-3 px-3 text-right">Paid</th>
                    <th className="py-3 px-3 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {demands.map((d) => (
                    <tr key={d.name} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-primary">{d.name}</td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedLoanId(d.loan)}
                          className="font-mono text-xs font-semibold text-primary hover:underline transition cursor-pointer text-left"
                          title="Open loan facility details"
                        >
                          {d.loan}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {d.demand_date ? d.demand_date.split(" ")[0] : "--"}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-medium text-foreground">
                            {d.demand_type || "EMI"}
                          </span>
                          {d.demand_subtype && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase ${
                                d.demand_subtype.toLowerCase() === "principal"
                                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                                  : d.demand_subtype.toLowerCase() === "interest"
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                  : d.demand_subtype.toLowerCase() === "penalty"
                                  ? "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {d.demand_subtype}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-foreground">
                        {formatINR(d.demand_amount)}
                      </td>
                      <td className="py-3 px-3 text-right text-success font-semibold">
                        {formatINR(d.paid_amount)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-danger">
                        {formatINR(d.outstanding_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/40 font-bold border-t-2 border-border">
                  <tr>
                    <td colSpan={4} className="py-3 px-3 text-foreground font-bold">
                      Total ({demands.length} Ledger Records)
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-foreground">
                      {formatINR(totalDemanded)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-success">
                      {formatINR(totalDemandPaid)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-danger">
                      {formatINR(totalDemandOutstanding)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 4: Repayment Ledger
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "REPAYMENTS" && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <h3 className="text-base font-bold text-foreground">Repayment Transactions ({repayments.length})</h3>
            <span className="text-xs text-muted-foreground">Frappe Loan Repayment Ledger</span>
          </div>

          {repayments.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">No repayment transactions logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/30 text-muted-foreground font-semibold uppercase tracking-wider border-b border-border">
                  <tr>
                    <th className="py-3 px-3">Receipt #</th>
                    <th className="py-3 px-3">Loan Account</th>
                    <th className="py-3 px-3">Posting Date</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3 text-right">Amount Paid</th>
                    <th className="py-3 px-3 text-right">Principal</th>
                    <th className="py-3 px-3 text-right">Interest</th>
                    <th className="py-3 px-3 text-right">Shortfall</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {repayments.map((r) => (
                    <tr key={r.name} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-primary">{r.name}</td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedLoanId(r.against_loan)}
                          className="font-mono text-xs font-semibold text-primary hover:underline transition cursor-pointer text-left"
                          title="Open loan facility details"
                        >
                          {r.against_loan}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {r.posting_date ? r.posting_date.split(" ")[0] : "--"}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-medium">
                          {r.repayment_type || "Normal"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-success">
                        {formatINR(r.amount_paid)}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-foreground">
                        {formatINR(r.principal_amount_paid)}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-foreground">
                        {formatINR(r.total_interest_paid)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-danger">
                        {formatINR(r.shortfall_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/40 font-bold border-t-2 border-border">
                  <tr>
                    <td colSpan={4} className="py-3 px-3 text-foreground font-bold">
                      Total ({repayments.length} Transactions)
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-success">
                      {formatINR(totalRepaidAmount)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-foreground">
                      {formatINR(totalRepaidPrincipal)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-foreground">
                      {formatINR(totalRepaidInterest)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-danger">
                      {formatINR(totalRepaidShortfall)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 5: Service Tickets & Issues
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "ISSUES" && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <h3 className="text-base font-bold text-foreground">Customer Service Grievances ({issues.length})</h3>
            <span className="text-xs text-muted-foreground">Frappe Issue DocType</span>
          </div>

          {issues.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="size-8 text-success mx-auto" />
              <h4 className="text-sm font-bold text-foreground">No Grievances Recorded</h4>
              <p className="text-xs text-muted-foreground">Customer has 0 pending or open service tickets.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {issues.map((iss) => (
                <div key={iss.name} className="rounded-xl border border-border p-4 bg-muted/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-primary text-xs">{iss.name}</span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                          iss.priority.toLowerCase() === "high"
                            ? "bg-danger/10 text-danger border border-danger/20"
                            : "bg-warning/10 text-warning-foreground border border-warning/20"
                        )}
                      >
                        {iss.priority} Priority
                      </span>
                      <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-semibold text-muted-foreground">
                        {iss.status}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">{iss.opening_date}</span>
                  </div>
                  <h4 className="text-xs font-bold text-foreground">{iss.subject}</h4>
                  {iss.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{iss.description}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 6: RM Outreach & Notes Log
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "NOTES" && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-6">
          <div className="border-b border-border pb-4">
            <h3 className="text-base font-bold text-foreground">Outreach History & RM Audit Log</h3>
            <p className="text-xs text-muted-foreground">Record phone touchpoints, meeting outcomes, and payment commitments.</p>
          </div>

          <form onSubmit={handleAddNote} className="space-y-3">
            <textarea
              rows={3}
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Record touchpoint notes, agreed payment timeline, or customer feedback..."
              className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!newNote.trim()}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground font-semibold text-xs hover:opacity-90 transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                Log Interaction Note
              </button>
            </div>
          </form>

          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Recent Activity</h4>
            <div className="space-y-3">
              {notesList.map((n) => (
                <div key={n.id} className="rounded-xl border border-border p-3.5 bg-muted/15 space-y-1">
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="font-bold text-foreground">{n.author}</span>
                    <span className="text-muted-foreground">{n.timestamp}</span>
                  </div>
                  <p className="text-xs text-foreground/90">{n.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* Complete Loan Details Drawer */}
      <LoanDetailsDrawer
        loanId={selectedLoanId}
        isOpen={!!selectedLoanId}
        onClose={() => setSelectedLoanId(null)}
      />
    </div>
  )
}
