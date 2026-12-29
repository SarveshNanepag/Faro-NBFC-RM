import { useState, useEffect, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { loansService } from "@/services/loans"
import { ApiError } from "@/services/api"
import type { FullLoanDetails } from "@/types/loan"
import { formatINR, formatLoanProduct, cn } from "@/lib/utils"
import {
  X,
  ExternalLink,
  Copy,
  Check,
  CreditCard,
  Calendar,
  Layers,
  FileText,
  Building2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Receipt,
  ArrowRight,
} from "lucide-react"

interface LoanDetailsDrawerProps {
  loanId: string | null
  isOpen: boolean
  onClose: () => void
}

type TabKey = "overview" | "schedule" | "repayments" | "disbursements" | "demands" | "accounting"

export function LoanDetailsDrawer({ loanId, isOpen, onClose }: LoanDetailsDrawerProps) {
  const navigate = useNavigate()
  const [loan, setLoan] = useState<FullLoanDetails | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>("overview")
  const [demandViewMode, setDemandViewMode] = useState<"COMBINED" | "DETAILED">("COMBINED")
  const [copied, setCopied] = useState(false)

  // Consolidated Per-Month Demands for Drawer
  const combinedDemands = useMemo(() => {
    if (!loan?.demands || loan.demands.length === 0) return []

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

    loan.demands.forEach((d) => {
      const rawDate = d.demand_date ? d.demand_date.split(" ")[0] : ""
      const yearMonth = rawDate ? rawDate.slice(0, 7) : "Unknown"
      const groupKey = `${d.loan || loan.name || "General"}__${yearMonth}`

      if (!groups[groupKey]) {
        groups[groupKey] = {
          key: groupKey,
          monthLabel: formatMonth(rawDate),
          dueDate: rawDate,
          loan: d.loan || loan.name || "--",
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
  }, [loan?.demands])

  // Demands Totals for Drawer
  const totalDemanded = useMemo(
    () => (loan?.demands || []).reduce((acc, d) => acc + (Number(d.demand_amount) || 0), 0),
    [loan?.demands]
  )
  const totalDemandPaid = useMemo(
    () => (loan?.demands || []).reduce((acc, d) => acc + (Number(d.paid_amount) || 0), 0),
    [loan?.demands]
  )
  const totalDemandOutstanding = useMemo(
    () => (loan?.demands || []).reduce((acc, d) => acc + (Number(d.outstanding_amount) || 0), 0),
    [loan?.demands]
  )

  useEffect(() => {
    if (!loanId || !isOpen) {
      setLoan(null)
      return
    }

    let isMounted = true
    setLoading(true)
    setError(null)
    setActiveTab("overview")

    loansService
      .getLoanById(loanId)
      .then((data) => {
        if (isMounted) setLoan(data)
      })
      .catch((err) => {
        if (isMounted) {
          console.error("Failed to load loan details:", err)
          const message =
            err instanceof ApiError
              ? err.detail
              : err instanceof Error
              ? err.message
              : "Failed to fetch complete loan details from Frappe Core."
          setError(message)
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [loanId, isOpen])

  if (!isOpen) return null

  const handleCopyId = () => {
    if (!loan?.name) return
    navigator.clipboard.writeText(loan.name)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const isDisbursed = loan?.status === "Active" || loan?.status === "Disbursed"
  const isSanctioned = loan?.status === "Sanctioned"
  const isNPA = (loan?.is_npa || 0) === 1
  const dpd = loan?.days_past_due || 0

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden bg-black/60 backdrop-blur-xs flex justify-end">
      {/* Backdrop click to close */}
      <div className="fixed inset-0 cursor-pointer" onClick={onClose} />

      {/* Drawer Container */}
      <div className="relative w-full max-w-2xl sm:max-w-3xl bg-background border-l border-border h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-200">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-border bg-card shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm sm:text-base font-bold text-primary">
                  {loanId}
                </span>
                <button
                  onClick={handleCopyId}
                  className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                  title="Copy Loan Account ID"
                >
                  {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                </button>
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground">
                  Frappe Lending Core
                </span>
              </div>

              {loan?.applicant && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => {
                      onClose()
                      navigate(`/customers/${encodeURIComponent(loan.applicant)}`)
                    }}
                    className="text-base sm:text-lg font-bold text-foreground hover:text-primary transition text-left flex items-center gap-1.5 group cursor-pointer"
                  >
                    <span className="group-hover:underline underline-offset-2">{loan.applicant}</span>
                    <ExternalLink className="size-4 text-muted-foreground opacity-60 group-hover:opacity-100 group-hover:text-primary transition" />
                  </button>
                  <span className="text-xs text-muted-foreground">
                    ({loan.applicant_type || "Customer"})
                  </span>
                </div>
              )}
            </div>

            {/* Actions: Profile + Close */}
            <div className="flex items-center gap-2 shrink-0">
              {loan?.applicant && (
                <button
                  onClick={() => {
                    const applicant = loan.applicant
                    onClose()
                    navigate(`/customers/${encodeURIComponent(applicant)}`)
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 transition cursor-pointer"
                >
                  <span>Customer 360</span>
                  <ArrowRight className="size-3" />
                </button>
              )}
              <button
                onClick={onClose}
                className="p-2 text-muted-foreground hover:text-foreground rounded-xl hover:bg-muted transition cursor-pointer"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* Badges Strip */}
          {loan && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider",
                  isDisbursed
                    ? "bg-success/10 text-success border border-success/20"
                    : isSanctioned
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "bg-muted text-muted-foreground border border-border"
                )}
              >
                {loan.status === "Active" ? "Disbursed" : loan.status}
              </span>

              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1",
                  dpd === 0
                    ? "bg-success/10 text-success border border-success/20"
                    : dpd > 90
                    ? "bg-danger/10 text-danger border border-danger/20"
                    : "bg-warning/10 text-warning border border-warning/20"
                )}
              >
                <Clock className="size-3" />
                {dpd} DPD
              </span>

              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1",
                  isNPA
                    ? "bg-danger/10 text-danger border border-danger/20"
                    : "bg-muted text-muted-foreground border border-border"
                )}
              >
                {isNPA ? (
                  <>
                    <ShieldAlert className="size-3" />
                    NPA Flagged
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-3" />
                    {loan.classification_name || "Standard Asset"}
                  </>
                )}
              </span>

              {loan.loan_product && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                  Product: {formatLoanProduct(loan.loan_product)}
                </span>
              )}
            </div>
          )}

          {/* Tab Navigation */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-border/60 pt-2 -mb-1">
            {[
              { key: "overview", label: "Financial Overview", icon: CreditCard },
              {
                key: "schedule",
                label: `Schedule (${loan?.repayment_schedule?.length || 0})`,
                icon: Calendar,
              },
              {
                key: "repayments",
                label: `Repayments (${loan?.repayments?.length || 0})`,
                icon: Receipt,
              },
              {
                key: "disbursements",
                label: `Disbursements (${loan?.disbursements?.length || 0})`,
                icon: Layers,
              },
              {
                key: "demands",
                label: `Demands (${loan?.demands?.length || 0})`,
                icon: FileText,
              },
              { key: "accounting", label: "Ledgers & Meta", icon: Building2 },
            ].map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as TabKey)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0",
                    activeTab === tab.key
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span className="text-sm font-medium">Fetching complete loan contract from Frappe Core...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm flex items-center gap-2">
              <AlertTriangle className="size-5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : !loan ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No details found for loan {loanId}
            </div>
          ) : (
            <>
              {/* TAB 1: FINANCIAL OVERVIEW */}
              {activeTab === "overview" && (
                <div className="space-y-6">
                  {/* Top Key Metrics Grid */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                      Principal Exposure & Limits
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Sanctioned Limit
                        </span>
                        <p className="text-base sm:text-lg font-bold text-foreground mt-1">
                          {formatINR(loan.loan_amount)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Sanctioned by Credit
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Disbursed Amount
                        </span>
                        <p className="text-base sm:text-lg font-bold text-foreground mt-1">
                          {formatINR(loan.disbursed_amount)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          {isDisbursed ? "Fully Disbursed" : "Pending Disbursement"}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Monthly Repayment (EMI)
                        </span>
                        <p className="text-base sm:text-lg font-bold text-primary mt-1">
                          {loan.monthly_repayment_amount
                            ? formatINR(loan.monthly_repayment_amount)
                            : "As per schedule"}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          {loan.repayment_frequency || "Monthly"}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Rate of Interest
                        </span>
                        <p className="text-base sm:text-lg font-bold text-foreground mt-1">
                          {loan.rate_of_interest ? `${loan.rate_of_interest}%` : "--"}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">Per Annum</span>
                      </div>
                    </div>
                  </div>

                  {/* Collections & Repayment Ledger Card */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                      Repayment Summary & Balance
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Total Amount Paid
                        </span>
                        <p className="text-base font-bold text-success mt-1">
                          {formatINR(loan.total_amount_paid || 0)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Lifetime Collections
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Principal Paid
                        </span>
                        <p className="text-base font-bold text-foreground mt-1">
                          {formatINR(loan.total_principal_paid || 0)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Principal Amortized
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Total Interest Payable
                        </span>
                        <p className="text-base font-bold text-foreground mt-1">
                          {formatINR(loan.total_interest_payable || 0)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Total Tenured Interest
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase block">
                          Total Contract Value
                        </span>
                        <p className="text-base font-bold text-foreground mt-1">
                          {formatINR(loan.total_payment || 0)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Principal + Interest
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Contract Specifics */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                      Loan Agreement & Terms
                    </h3>
                    <div className="rounded-xl border border-border bg-card divide-y divide-border text-xs">
                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Tenure (Periods)</span>
                        <span className="font-semibold text-foreground">
                          {loan.repayment_periods ? `${loan.repayment_periods} Months` : "--"}
                        </span>
                      </div>

                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Repayment Method</span>
                        <span className="font-semibold text-foreground">
                          {loan.repayment_method || "Repay Over Number of Periods"}
                        </span>
                      </div>

                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Schedule Type</span>
                        <span className="font-semibold text-foreground">
                          {loan.repayment_schedule_type || "Monthly as per repayment start date"}
                        </span>
                      </div>

                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Security / Collateral Type</span>
                        <span className="font-semibold text-foreground">
                          {loan.is_secured_loan ? "Secured Facility" : "Unsecured Facility"}
                        </span>
                      </div>

                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Disbursement Date</span>
                        <span className="font-semibold text-foreground">
                          {loan.disbursement_date || "Pending"}
                        </span>
                      </div>

                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Posting Date</span>
                        <span className="font-semibold text-foreground">{loan.posting_date || "--"}</span>
                      </div>

                      <div className="p-3.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Loan Application Doc</span>
                        <span className="font-mono font-semibold text-primary">
                          {loan.loan_application || "--"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: REPAYMENT SCHEDULE (AMORTIZATION) */}
              {activeTab === "schedule" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Amortization Schedule
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Month-by-month principal and interest breakdown from Frappe Repayment Schedule
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-primary/10 text-primary">
                      {loan.repayment_schedule?.length || 0} Installments
                    </span>
                  </div>

                  {!loan.repayment_schedule || loan.repayment_schedule.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                      No repayment schedule generated yet for this account.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="overflow-x-auto no-scrollbar max-h-[460px]">
                        <table className="w-full text-left text-xs whitespace-nowrap">
                          <thead className="bg-muted/50 text-muted-foreground uppercase font-semibold sticky top-0 border-b border-border">
                            <tr>
                              <th className="py-2.5 px-3 text-center">#</th>
                              <th className="py-2.5 px-3">Payment Date</th>
                              <th className="py-2.5 px-3 text-right">Principal</th>
                              <th className="py-2.5 px-3 text-right">Interest</th>
                              <th className="py-2.5 px-3 text-right">Total EMI</th>
                              <th className="py-2.5 px-3 text-right">Balance Loan</th>
                              <th className="py-2.5 px-3 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {loan.repayment_schedule.map((row) => {
                              // Resolve true installment status
                              let status = row.status
                              if (!status) {
                                const isClosed = loan.status === "Closed"
                                const totalPaid = loan.total_installments_paid || 0
                                if (isClosed || row.idx <= totalPaid) {
                                  status = "Paid"
                                } else if (
                                  row.payment_date &&
                                  new Date(row.payment_date).setHours(0, 0, 0, 0) < new Date().setHours(0, 0, 0, 0)
                                ) {
                                  status = "Overdue"
                                } else if (row.demand_generated) {
                                  status = "Raised"
                                } else {
                                  status = "Pending"
                                }
                              }

                              return (
                                <tr key={row.idx} className="hover:bg-muted/30 transition">
                                  <td className="py-2.5 px-3 text-center font-mono font-semibold text-muted-foreground">
                                    {row.idx}
                                  </td>
                                  <td className="py-2.5 px-3 font-medium text-foreground">
                                    {row.payment_date}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-medium text-foreground">
                                    {formatINR(row.principal_amount)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-medium text-muted-foreground">
                                    {formatINR(row.interest_amount)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold text-primary">
                                    {formatINR(row.total_payment)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-medium text-foreground">
                                    {formatINR(row.balance_loan_amount)}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    {status === "Paid" && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                        Paid
                                      </span>
                                    )}
                                    {status === "Overdue" && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                        Overdue
                                      </span>
                                    )}
                                    {status === "Raised" && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                                        Raised
                                      </span>
                                    )}
                                    {status === "Pending" && (
                                      <span className="px-2 py-0.5 rounded text-[10px] text-muted-foreground bg-muted border border-border">
                                        Pending
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: REPAYMENTS LEDGER */}
              {activeTab === "repayments" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Repayments Log
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Payments received and credited against this loan account
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-success/10 text-success">
                      Total: {formatINR(loan.total_amount_paid || 0)}
                    </span>
                  </div>

                  {!loan.repayments || loan.repayments.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                      No repayment transactions recorded for this account.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {loan.repayments.map((rep) => (
                        <div
                          key={rep.name}
                          className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="font-mono text-xs font-bold text-primary block">
                                {rep.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                Posting Date: {rep.posting_date}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-sm font-bold text-success block">
                                {formatINR(rep.amount_paid)}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                Mode: {rep.mode_of_payment || "Direct Transfer"}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-muted/30 text-xs text-center border border-border/50">
                            <div>
                              <span className="text-[10px] text-muted-foreground block">Principal</span>
                              <span className="font-semibold text-foreground mt-0.5 block">
                                {formatINR(rep.principal_amount_paid)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-muted-foreground block">Interest</span>
                              <span className="font-semibold text-foreground mt-0.5 block">
                                {formatINR(rep.total_interest_paid)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-muted-foreground block">Penalty</span>
                              <span className="font-semibold text-foreground mt-0.5 block">
                                {formatINR(rep.penalty_amount || 0)}
                              </span>
                            </div>
                          </div>

                          {rep.reference_number && (
                            <div className="text-[11px] text-muted-foreground">
                              Reference No: <span className="font-mono font-medium">{rep.reference_number}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: DISBURSEMENTS */}
              {activeTab === "disbursements" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Disbursement Tranches
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Loan disbursement vouchers created in Frappe Lending
                    </p>
                  </div>

                  {!loan.disbursements || loan.disbursements.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                      No disbursement vouchers found for this loan.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {loan.disbursements.map((disb) => (
                        <div
                          key={disb.name}
                          className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="font-mono text-xs font-bold text-primary block">
                                {disb.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                Date: {disb.posting_date}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-base font-bold text-foreground block">
                                {formatINR(disb.disbursed_amount)}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-success/10 text-success">
                                {disb.status || "Submitted"}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-border">
                            <div>
                              <span className="text-muted-foreground">Mode of Payment: </span>
                              <span className="font-medium text-foreground">
                                {disb.mode_of_payment || "Wire Transfer"}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Reference: </span>
                              <span className="font-mono font-medium text-foreground">
                                {disb.reference_number || "--"}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: DEMANDS */}
              {activeTab === "demands" && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Demand Notices & Overdues
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                          {demandViewMode === "COMBINED"
                            ? `${combinedDemands.length} Monthly Installments`
                            : `${loan.demands?.length || 0} Ledger Records`}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {demandViewMode === "COMBINED"
                          ? "Consolidated per monthly installment (Principal + Interest combined)"
                          : "Individual Frappe Loan Demand ledger records with accounting splits"}
                      </p>
                    </div>

                    {/* View Mode Toggle */}
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border text-[11px] font-medium self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setDemandViewMode("COMBINED")}
                        className={cn(
                          "px-2.5 py-1 rounded-md transition cursor-pointer",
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
                          "px-2.5 py-1 rounded-md transition cursor-pointer",
                          demandViewMode === "DETAILED"
                            ? "bg-card text-foreground shadow-xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Ledger Splits
                      </button>
                    </div>
                  </div>

                  {!loan.demands || loan.demands.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                      No demand records currently generated for this loan account.
                    </div>
                  ) : demandViewMode === "COMBINED" ? (
                    /* CONSOLIDATED MONTHLY INSTALLMENT VIEW */
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="overflow-x-auto no-scrollbar max-h-[460px]">
                        <table className="w-full text-left text-xs whitespace-nowrap">
                          <thead className="bg-muted/50 text-muted-foreground uppercase font-semibold border-b border-border sticky top-0">
                            <tr>
                              <th className="py-2.5 px-3">Installment Month</th>
                              <th className="py-2.5 px-3">Type & Composition</th>
                              <th className="py-2.5 px-3 text-center">Status</th>
                              <th className="py-2.5 px-3 text-right">Demand Amount</th>
                              <th className="py-2.5 px-3 text-right">Paid Amount</th>
                              <th className="py-2.5 px-3 text-right">Outstanding</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {combinedDemands.map((m) => (
                              <tr key={m.key} className="hover:bg-muted/30 transition">
                                <td className="py-2.5 px-3">
                                  <span className="font-bold text-foreground block">{m.monthLabel}</span>
                                  <span className="text-[10px] text-muted-foreground">Due: {m.dueDate || "--"}</span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="space-y-0.5">
                                    <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-semibold text-foreground inline-block">
                                      {m.demandType}
                                    </span>
                                    {(m.principalAmount > 0 || m.interestAmount > 0) && (
                                      <div className="text-[10px] text-muted-foreground">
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
                                <td className="py-2.5 px-3 text-center">
                                  {m.status === "Paid" && (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-success/10 text-success border border-success/20">
                                      Paid
                                    </span>
                                  )}
                                  {m.status === "Partially Paid" && (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                      Partially Paid
                                    </span>
                                  )}
                                  {m.status === "Unpaid" && (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-danger/10 text-danger border border-danger/20">
                                      Overdue
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-foreground">
                                  {formatINR(m.demandAmount)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-semibold text-success">
                                  {formatINR(m.paidAmount)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-danger">
                                  {formatINR(m.outstandingAmount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-muted/40 font-bold border-t-2 border-border sticky bottom-0">
                            <tr>
                              <td colSpan={3} className="py-2.5 px-3 text-foreground font-bold">
                                Total ({combinedDemands.length} Monthly Installments)
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-foreground">
                                {formatINR(totalDemanded)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-success">
                                {formatINR(totalDemandPaid)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-danger">
                                {formatINR(totalDemandOutstanding)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  ) : (
                    /* DETAILED LEDGER SPLITS VIEW */
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="overflow-x-auto no-scrollbar max-h-[460px]">
                        <table className="w-full text-left text-xs whitespace-nowrap">
                          <thead className="bg-muted/50 text-muted-foreground uppercase font-semibold border-b border-border sticky top-0">
                            <tr>
                              <th className="py-2.5 px-3">Demand ID</th>
                              <th className="py-2.5 px-3">Demand Date</th>
                              <th className="py-2.5 px-3">Type</th>
                              <th className="py-2.5 px-3 text-right">Demand Amount</th>
                              <th className="py-2.5 px-3 text-right">Paid Amount</th>
                              <th className="py-2.5 px-3 text-right">Outstanding</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {loan.demands.map((dem) => (
                              <tr key={dem.name} className="hover:bg-muted/30 transition">
                                <td className="py-2.5 px-3 font-mono font-semibold text-primary">
                                  {dem.name}
                                </td>
                                <td className="py-2.5 px-3 text-muted-foreground">
                                  {dem.demand_date}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-muted text-[10px] font-medium text-foreground">
                                      {dem.demand_type || "EMI"}
                                    </span>
                                    {dem.demand_subtype && (
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase ${
                                          dem.demand_subtype.toLowerCase() === "principal"
                                            ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                                            : dem.demand_subtype.toLowerCase() === "interest"
                                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                            : dem.demand_subtype.toLowerCase() === "penalty"
                                            ? "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20"
                                            : "bg-muted text-muted-foreground"
                                        }`}
                                      >
                                        {dem.demand_subtype}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-medium text-foreground">
                                  {formatINR(dem.demand_amount)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-medium text-success">
                                  {formatINR(dem.paid_amount)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-danger">
                                  {formatINR(dem.outstanding_amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-muted/40 font-bold border-t-2 border-border sticky bottom-0">
                            <tr>
                              <td colSpan={3} className="py-2.5 px-3 text-foreground font-bold">
                                Total ({loan.demands.length} Ledger Records)
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-foreground">
                                {formatINR(totalDemanded)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-success">
                                {formatINR(totalDemandPaid)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-danger">
                                {formatINR(totalDemandOutstanding)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: ACCOUNTING & LEDGER META */}
              {activeTab === "accounting" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Frappe ERP General Ledger Mapping
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Chart of accounts, cost centers, and company configuration
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-card divide-y divide-border text-xs">
                    <div className="p-3.5 flex items-center justify-between">
                      <span className="text-muted-foreground">Lending Company</span>
                      <span className="font-semibold text-foreground">
                        {loan.company || "Parkar Finance Pvt Ltd"}
                      </span>
                    </div>

                    <div className="p-3.5 flex items-center justify-between">
                      <span className="text-muted-foreground">Cost Center</span>
                      <span className="font-medium text-foreground">{loan.cost_center || "Main - PFPL"}</span>
                    </div>

                    <div className="p-3.5 flex items-center justify-between">
                      <span className="text-muted-foreground">Loan Asset Account</span>
                      <span className="font-medium text-foreground">
                        {loan.loan_account || "Loans and Advances (Assets) - PFPL"}
                      </span>
                    </div>

                    <div className="p-3.5 flex items-center justify-between">
                      <span className="text-muted-foreground">Payment Account</span>
                      <span className="font-medium text-foreground">
                        {loan.payment_account || "Cash - PFPL"}
                      </span>
                    </div>

                    <div className="p-3.5 flex items-center justify-between">
                      <span className="text-muted-foreground">Disbursement Account</span>
                      <span className="font-medium text-foreground">
                        {loan.disbursement_account || "Cash - PFPL"}
                      </span>
                    </div>

                    <div className="p-3.5 flex items-center justify-between">
                      <span className="text-muted-foreground">Interest Income Account</span>
                      <span className="font-medium text-foreground">
                        {loan.interest_income_account || "Sales - PFPL"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}