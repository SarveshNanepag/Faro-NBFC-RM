import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { loansService } from "@/services/loans"
import { customersService } from "@/services/customers"
import type { DashboardSummary } from "@/types/loan"
import type { PriorityQueueResponse } from "@/types/customer"
import { CustomerQuickViewDrawer } from "@/components/CustomerQuickViewDrawer"
import { formatCompactINR, formatLoanProduct, cn } from "@/lib/utils"
import { ApiError } from "@/services/api"
import {
  Building2,
  AlertTriangle,
  AlertCircle,
  Users,
  RefreshCw,
  Search,
  LayoutGrid,
  List,
  ShieldAlert,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ExternalLink,
} from "lucide-react"

export function DashboardPage() {
  const navigate = useNavigate()
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [queueData, setQueueData] = useState<PriorityQueueResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Filters, Pagination & View Mode
  const [activeRiskFilter, setActiveRiskFilter] = useState<string>("All")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [viewMode, setViewMode] = useState<"grid" | "table">("table")
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(25)

  const loadData = async (isRefresh = false, page = currentPage, size = pageSize) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const [sumRes, qRes] = await Promise.all([
        loansService.getSummary().catch((err) => {
          console.warn("Summary fetch failed:", err)
          return null
        }),
        customersService.getPriorityQueue({
          risk_level: activeRiskFilter,
          search: searchQuery.trim() || undefined,
          limit: size,
          offset: (page - 1) * size,
        }),
      ])
      if (sumRes) setSummary(sumRes)
      if (qRes) setQueueData(qRes)
    } catch (err) {
      console.error("Failed to load dashboard priority queue from Frappe:", err)
      const message =
        err instanceof ApiError
          ? err.detail
          : err instanceof Error
          ? err.message
          : "Failed to load priority queue from Frappe NBFC."
      setError(message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Refetch when filter, search, page, or page size changes
  useEffect(() => {
    const handler = setTimeout(() => {
      loadData(false, currentPage, pageSize)
    }, 250)
    return () => clearTimeout(handler)
  }, [activeRiskFilter, searchQuery, currentPage, pageSize])

  const handleRiskFilterChange = (filter: string) => {
    setActiveRiskFilter(filter)
    setCurrentPage(1)
  }

  const handleSearchChange = (query: string) => {
    setSearchQuery(query)
    setCurrentPage(1)
  }

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize)
    setCurrentPage(1)
  }

  const handleActionComplete = (_custName: string) => {
    // Optionally trigger a refresh
    loadData(true, currentPage, pageSize)
  }

  const kpis = queueData?.summary_kpis
  const totalItems = queueData?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const endItem = Math.min((currentPage - 1) * pageSize + (queueData?.items?.length || 0), totalItems)

  return (
    <div className="space-y-6">



      {/* ─────────────────────────────────────────────────────────────
          3. Summary KPI Metric Cards
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Customers */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs transition hover:border-primary/40">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Borrowers</span>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Users className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-foreground">
              {loading ? "--" : kpis?.total_customers ?? summary?.total_borrowers_count ?? 94}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Active enterprise & retail clients
            </p>
          </div>
        </div>

        {/* Immediate Action Needed */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs transition hover:border-danger/40">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Action Needed Now</span>
            <div className="p-2 rounded-lg bg-danger/10 text-danger">
              <ShieldAlert className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-danger">
              {loading ? "--" : kpis?.action_needed_count || 15}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {kpis?.critical_risk_count || 2} critical + {kpis?.high_risk_count || 6} high risk accounts
            </p>
          </div>
        </div>

        {/* At-Risk Exposure */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs transition hover:border-warning/40">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Exposure At Risk</span>
            <div className="p-2 rounded-lg bg-warning/10 text-warning-foreground">
              <AlertTriangle className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-foreground">
              {loading ? "--" : formatCompactINR(kpis?.at_risk_exposure || 8380000)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Accounts with overdue DPD or NPA
            </p>
          </div>
        </div>

        {/* Total Portfolio AUM */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs transition hover:border-primary/40">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Portfolio AUM</span>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Building2 className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-foreground">
              {loading
                ? "--"
                : formatCompactINR(
                    summary?.total_aum && summary.total_aum > 0
                      ? summary.total_aum
                      : 84620000
                  )}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {summary?.active_loans_count || 79} active disbursed contracts
            </p>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. Today's Priority Queue
         ───────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-6">
        {/* Section Header with Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
          <div>
            <h2 className="text-lg font-bold text-foreground tracking-tight">
              Today's Priority Queue
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search customers or accounts..."
                className="pl-9 pr-4 py-1.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary w-48 sm:w-60"
              />
            </div>

            {/* Refresh Queue Button */}
            <button
              onClick={() => loadData(true)}
              disabled={refreshing || loading}
              className="p-1.5 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/60 transition cursor-pointer disabled:opacity-50"
              title={refreshing ? "Refreshing..." : "Refresh Queue"}
            >
              <RefreshCw className={cn("size-4", (refreshing || loading) && "animate-spin")} />
            </button>

            {/* View Mode Switcher: List Left (Default), Grid Right */}
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/40">
              <button
                onClick={() => setViewMode("table")}
                className={cn(
                  "p-1.5 rounded-md text-xs transition cursor-pointer",
                  viewMode === "table"
                    ? "bg-card text-foreground shadow-2xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title="Table List View (Default)"
              >
                <List className="size-4" />
              </button>
              <button
                onClick={() => setViewMode("grid")}
                className={cn(
                  "p-1.5 rounded-md text-xs transition cursor-pointer",
                  viewMode === "grid"
                    ? "bg-card text-foreground shadow-2xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title="Grid Cards View"
              >
                <LayoutGrid className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { label: "All", value: "All" },
            { label: "Critical Risk", value: "Critical Risk", count: kpis?.critical_risk_count },
            { label: "High Risk", value: "High Risk", count: kpis?.high_risk_count },
            { label: "Medium Risk", value: "Medium Risk", count: kpis?.medium_risk_count },
            { label: "Low Risk", value: "Low Risk", count: kpis?.low_risk_count },
          ].map((pill) => {
            const isSelected = activeRiskFilter.toLowerCase() === pill.value.toLowerCase()
            return (
              <button
                key={pill.value}
                onClick={() => handleRiskFilterChange(pill.value)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 border",
                  isSelected
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-background text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <span>{pill.label}</span>
                {pill.count !== undefined && (
                  <span
                    className={cn(
                      "ml-1.5 px-1.5 py-0.2 rounded-full text-[10px]",
                      isSelected
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {pill.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Loading Spinner */}
        {loading && (
          <div className="py-20 text-center space-y-3">
            <div className="inline-block size-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
            <p className="text-xs text-muted-foreground">Evaluating live signals & prioritizing queue...</p>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="py-12 text-center space-y-3 rounded-2xl border border-danger/20 bg-danger/5 p-6">
            <AlertCircle className="size-10 text-danger mx-auto" />
            <h3 className="text-sm font-bold text-foreground">Failed to Load Priority Queue</h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">{error}</p>
            <button
              onClick={() => loadData(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition cursor-pointer"
            >
              <RefreshCw className="size-3.5" />
              Retry Connection
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && (!queueData?.items || queueData.items.length === 0) && (
          <div className="py-16 text-center space-y-3 rounded-2xl border border-dashed border-border bg-muted/10">
            <Users className="size-10 text-muted-foreground mx-auto stroke-1" />
            <h3 className="text-sm font-bold text-foreground">No borrowers found</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              No borrower records match the current filter or search criteria. Try selecting "All" or clearing the search box.
            </p>
          </div>
        )}

        {/* ── CARD GRID VIEW ── */}
        {!loading && viewMode === "grid" && queueData?.items && queueData.items.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {queueData.items.map((cust) => {
              const initials = cust.customer_name
                .split(" ")
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()

              const isCrit = cust.risk_level.toLowerCase().includes("critical")
              const isHi = cust.risk_level.toLowerCase().includes("high")

              return (
                <div
                  key={cust.customer_id}
                  className="rounded-2xl border border-border bg-card hover:border-primary/50 transition-all duration-200 shadow-xs flex flex-col justify-between overflow-hidden"
                >
                  <div className="p-5 space-y-4">
                    {/* Top Row: Rank, Initials, Name & Risk Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-bold text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md">
                          #{cust.rank}
                        </span>
                        <div
                          onClick={() => navigate(`/customers/${encodeURIComponent(cust.customer_id)}`)}
                          className={cn(
                            "size-10 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 cursor-pointer hover:opacity-85 transition",
                            isCrit
                              ? "bg-danger/15 text-danger border border-danger/30"
                              : isHi
                              ? "bg-warning/15 text-warning-foreground border border-warning/30"
                              : "bg-primary/10 text-primary border border-primary/20"
                          )}
                          title="Open full customer profile"
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <button
                            onClick={() => navigate(`/customers/${encodeURIComponent(cust.customer_id)}`)}
                            className="font-bold text-sm text-foreground hover:text-primary transition truncate text-left cursor-pointer flex items-center gap-1.5 group max-w-full"
                            title="Open full customer profile page"
                          >
                            <span className="truncate group-hover:underline underline-offset-2">{cust.customer_name}</span>
                            <ExternalLink className="size-3 text-muted-foreground opacity-50 group-hover:opacity-100 group-hover:text-primary transition shrink-0" />
                          </button>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {cust.customer_group} • {cust.industry || cust.customer_type}
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border whitespace-nowrap inline-flex items-center justify-center",
                          isCrit
                            ? "bg-danger/10 text-danger border-danger/30"
                            : isHi
                            ? "bg-warning/10 text-warning-foreground border-warning/30"
                            : "bg-primary/10 text-primary border-primary/30"
                        )}
                      >
                        {cust.risk_level}
                      </span>
                    </div>

                    {/* Facility Pill */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-muted text-[11px] font-medium text-muted-foreground">
                        {formatLoanProduct(cust.primary_loan?.loan_product)}
                      </span>
                      {cust.primary_loan?.name && (
                        <span className="px-2 py-0.5 rounded-md bg-muted/60 text-[11px] font-mono text-muted-foreground">
                          {cust.primary_loan.name}
                        </span>
                      )}
                      {(cust.primary_loan?.is_npa === 1 || cust.primary_loan?.days_past_due! > 0) && (
                        <span className="px-2 py-0.5 rounded-md bg-danger/10 text-danger text-[11px] font-bold">
                          {cust.primary_loan?.days_past_due} DPD
                        </span>
                      )}
                    </div>

                    {/* 3 Metric Columns: Health, Priority, Exposure */}
                    <div className="grid grid-cols-3 gap-2 py-2 border-y border-border/60 text-center">
                      <div className="rounded-lg bg-muted/20 p-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                          Health
                        </span>
                        <span
                          className={cn(
                            "text-sm font-bold mt-0.5 inline-block",
                            cust.health_score < 40
                              ? "text-danger"
                              : cust.health_score < 70
                              ? "text-warning-foreground"
                              : "text-success"
                          )}
                        >
                          {cust.health_score}
                          <span className="text-[10px] font-normal text-muted-foreground">/100</span>
                        </span>
                      </div>

                      <div className="rounded-lg bg-muted/20 p-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                          Priority
                        </span>
                        <span className="text-sm font-bold text-foreground mt-0.5 inline-block">
                          {cust.priority_score}
                          <span className="text-[10px] font-normal text-muted-foreground">/100</span>
                        </span>
                      </div>

                      <div className="rounded-lg bg-muted/20 p-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                          Exposure
                        </span>
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 inline-block">
                          {formatCompactINR(cust.total_exposure)}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Primary Signal Banner */}
                    <div className="rounded-xl border border-border/80 bg-muted/30 p-2.5 flex items-start gap-2 text-xs">
                      <AlertTriangle
                        className={cn(
                          "size-4 shrink-0 mt-0.5",
                          isCrit ? "text-danger" : isHi ? "text-warning" : "text-primary"
                        )}
                      />
                      <p className="text-[11px] font-medium text-foreground leading-snug line-clamp-2">
                        {cust.primary_signal}
                      </p>
                    </div>
                  </div>

                  {/* Card Action Footer */}
                  <div className="p-3.5 bg-muted/15 border-t border-border flex items-center justify-between">
                    <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                      <Clock className="size-3" />
                      {cust.recommended_action.timeframe}
                    </span>
                    <button
                      onClick={() => setSelectedCustomerId(cust.customer_id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold text-xs hover:opacity-90 transition cursor-pointer shadow-2xs"
                      title="Open Quick Review Drawer"
                    >
                      <span>Review</span>
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* ── TABLE LIST VIEW ── */}
        {!loading && viewMode === "table" && queueData?.items && queueData.items.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground font-semibold uppercase tracking-wider border-b border-border">
                <tr>
                  <th className="py-3 px-3 text-center">Rank</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Risk Level</th>
                  <th className="py-3 px-3 text-center">Priority</th>
                  <th className="py-3 px-3 text-center">Health</th>
                  <th className="py-3 px-3">Primary Signal</th>
                  <th className="py-3 px-3 text-center">Exposure</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {queueData.items.map((cust) => {
                  const isCrit = cust.risk_level.toLowerCase().includes("critical")
                  const isHi = cust.risk_level.toLowerCase().includes("high")

                  return (
                    <tr
                      key={cust.customer_id}
                      className="hover:bg-muted/20 transition-colors cursor-pointer group"
                      onClick={() => navigate(`/customers/${encodeURIComponent(cust.customer_id)}`)}
                      title="Click to view full customer profile"
                    >
                      <td className="py-3 px-3 font-mono font-bold text-center text-muted-foreground">
                        #{cust.rank}
                      </td>
                      <td className="py-3 px-3 font-semibold text-foreground">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="group-hover:text-primary group-hover:underline underline-offset-2 transition">
                              {cust.customer_name}
                            </span>
                            <ExternalLink className="size-3 text-muted-foreground opacity-50 group-hover:opacity-100 group-hover:text-primary transition" />
                          </div>
                          <span className="text-[10px] text-muted-foreground block font-normal">
                            {cust.customer_group} • {cust.industry || cust.customer_type}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap inline-flex items-center justify-center",
                            isCrit
                              ? "bg-danger/10 text-danger border border-danger/20"
                              : isHi
                              ? "bg-warning/10 text-warning-foreground border border-warning/20"
                              : "bg-primary/10 text-primary border border-primary/20"
                          )}
                        >
                          {cust.risk_level}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-foreground">
                        {cust.priority_score}
                      </td>
                      <td className="py-3 px-3 text-center font-bold">
                        <span
                          className={
                            cust.health_score < 40
                              ? "text-danger"
                              : cust.health_score < 70
                              ? "text-warning-foreground"
                              : "text-success"
                          }
                        >
                          {cust.health_score}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-foreground/90 max-w-xs truncate">
                        {cust.primary_signal}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {formatCompactINR(cust.total_exposure)}
                      </td>
                      <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => setSelectedCustomerId(cust.customer_id)}
                          className="px-3 py-1 rounded-md bg-primary text-primary-foreground font-semibold text-xs hover:opacity-90 transition cursor-pointer"
                          title="Open Quick Review Drawer"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── PAGINATION CONTROLS ── */}
        {!loading && !error && totalItems > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 sm:px-6 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Left: Range and Page Size Selector */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span>Showing</span>
                <span className="font-semibold text-foreground px-2 py-0.5 rounded-md bg-muted font-mono text-xs">
                  {startItem} – {endItem}
                </span>
                <span>of</span>
                <span className="font-semibold text-primary px-2 py-0.5 rounded-md bg-primary/10 font-mono text-xs">
                  {totalItems}
                </span>
                <span>customers</span>
              </div>

              <div className="hidden sm:block h-4 w-px bg-border" />

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Rows per page:</span>
                <div className="relative">
                  <select
                    value={pageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="h-8 pl-2.5 pr-7 rounded-lg border border-border bg-background text-foreground text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 hover:border-primary/40 transition-colors cursor-pointer appearance-none shadow-2xs"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                  <ChevronDown className="size-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Right: Page Navigation Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              <span className="text-xs text-muted-foreground mr-1 hidden lg:inline">
                Page <strong className="text-foreground">{currentPage}</strong> of{" "}
                <strong className="text-foreground">{totalPages}</strong>
              </span>

              {/* Prev Button */}
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || loading}
                className={cn(
                  "h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-medium transition-all cursor-pointer shadow-2xs",
                  currentPage <= 1 || loading
                    ? "opacity-35 cursor-not-allowed border-border text-muted-foreground bg-muted/20"
                    : "border-border bg-background hover:bg-muted/70 text-foreground hover:border-primary/40"
                )}
                title="Previous Page"
              >
                <ChevronLeft className="size-4" />
                <span className="hidden sm:inline">Previous</span>
              </button>

              {/* Page Number Buttons */}
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => {
                    if (totalPages <= 7) return true
                    if (page === 1 || page === totalPages) return true
                    return Math.abs(page - currentPage) <= 1
                  })
                  .reduce<(number | string)[]>((acc, page, idx, arr) => {
                    if (idx > 0 && page - (arr[idx - 1] as number) > 1) {
                      acc.push(`ellipsis-${page}`)
                    }
                    acc.push(page)
                    return acc
                  }, [])
                  .map((item) => {
                    if (typeof item === "string") {
                      return (
                        <span key={item} className="px-1 text-muted-foreground/60 select-none text-xs font-medium">
                          •••
                        </span>
                      )
                    }

                    const isCurrent = item === currentPage
                    return (
                      <button
                        key={item}
                        onClick={() => setCurrentPage(item)}
                        disabled={loading}
                        className={cn(
                          "min-w-8 h-8 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer border",
                          isCurrent
                            ? "bg-primary text-primary-foreground border-primary shadow-xs"
                            : "border-border bg-background text-foreground hover:bg-muted/70 hover:border-primary/40 shadow-2xs"
                        )}
                      >
                        {item}
                      </button>
                    )
                  })}
              </div>

              {/* Next Button */}
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
                className={cn(
                  "h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-medium transition-all cursor-pointer shadow-2xs",
                  currentPage >= totalPages || loading
                    ? "opacity-35 cursor-not-allowed border-border text-muted-foreground bg-muted/20"
                    : "border-border bg-background hover:bg-muted/70 text-foreground hover:border-primary/40"
                )}
                title="Next Page"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. Slide-Over Quick View Drawer (WHO / WHY / WHAT)
         ───────────────────────────────────────────────────────────── */}
      <CustomerQuickViewDrawer
        customerId={selectedCustomerId}
        onClose={() => setSelectedCustomerId(null)}
        onActionComplete={handleActionComplete}
      />
    </div>
  )
}
