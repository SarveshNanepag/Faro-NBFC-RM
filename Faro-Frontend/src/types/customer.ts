export interface SignalEvidence {
  [key: string]: any
}

export interface Signal {
  type: string
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  score: number
  family: "REPAYMENT" | "LOAN_HEALTH" | "SERVICE"
  summary: string
  evidence?: SignalEvidence
}

export interface RecommendedAction {
  action_type: string
  label: string
  timeframe: string
}

export interface ConversationGuidance {
  suggested_opener: string
  talking_points: string[]
  offer_to_lead_with: string
  avoid: string
}

export interface PriorityCustomer {
  customer_id: string
  customer_name: string
  customer_type: string
  customer_group: string
  territory: string
  market_segment: string
  industry: string
  priority_score: number
  signal_score: number
  value_score: number
  urgency_score: number
  health_score: number
  risk_level: "Critical Risk" | "High Risk" | "Medium Risk" | "Low Risk" | string
  urgency_level: "IMMEDIATE" | "HIGH" | "NORMAL" | "MONITOR" | string
  signals: Signal[]
  signals_count: number
  primary_signal: string
  total_exposure: number
  loan_count: number
  primary_loan?: {
    name?: string
    loan_product?: string
    disbursed_amount?: number
    loan_amount?: number
    status?: string
    days_past_due?: number
    is_npa?: number
  } | null
  rank: number
  family_scores?: {
    repayment: number
    loan_health: number
    service: number
    caps: Record<string, number>
  }
  recommended_action: RecommendedAction
  conversation_guidance: ConversationGuidance
}

export interface SummaryKPIs {
  total_customers: number
  action_needed_count: number
  critical_risk_count: number
  high_risk_count: number
  medium_risk_count: number
  low_risk_count: number
  at_risk_exposure: number
}

export interface LiveSignalItem {
  customer_id: string
  customer_name: string
  primary_signal: string
  urgency_level: string
  risk_level: string
  action_label: string
  timeframe: string
  loan_product: string
  customer_group: string
  total_exposure: number
}

export interface PriorityQueueResponse {
  total: number
  unfiltered_total: number
  limit: number
  offset: number
  summary_kpis: SummaryKPIs
  live_signals: LiveSignalItem[]
  items: PriorityCustomer[]
}

export interface LLMInsight {
  risk_reasons: string[]
  recommended_actions: string[]
  signals_addressed?: number
  fallback_used?: boolean
}

export interface CustomerQuickViewData {
  customer_id: string
  who: {
    customer_name: string
    customer_type: string
    customer_group: string
    market_segment: string
    territory: string
    industry: string
    total_exposure: number
    loan_count: number
    primary_loan?: any
    loans: any[]
  }
  why: {
    signals: Signal[]
    primary_signal: string
    signals_count: number
    health_score: number
    signal_score: number
    risk_level: string
    family_scores: {
      repayment: number
      loan_health: number
      service: number
      caps: Record<string, number>
    }
    issues: any[]
    risk_reasons?: string[]
  }
  what?: {
    recommended_action: RecommendedAction
    conversation_guidance: ConversationGuidance
  }
  scores: {
    priority_score: number
    signal_score: number
    value_score: number
    urgency_score: number
    health_score: number
    risk_level: string
    urgency_level: string
  }
  llm?: LLMInsight
}

export interface CustomerFullProfileData {
  customer_id: string
  customer: {
    name: string
    customer_name: string
    customer_type: string
    customer_group: string
    market_segment: string
    territory: string
    industry: string
    mobile_no?: string
    email_id?: string
    primary_address?: string
    tax_id?: string
    website?: string
    creation?: string
  }
  financial_summary: {
    total_sanctioned: number
    total_disbursed: number
    total_outstanding_demand: number
    total_repaid: number
    total_shortfall: number
    active_loans_count: number
    total_loans_count: number
  }
  loans: Array<{
    name: string
    applicant: string
    loan_product?: string
    loan_amount: number
    disbursed_amount: number
    status: string
    days_past_due?: number
    is_npa?: number
    manual_npa?: number
    loan_restructure_count?: number
    written_off_amount?: number
    rate_of_interest?: number
    monthly_repayment_amount?: number
    repayment_periods?: number
    repayment_frequency?: string
    posting_date?: string
    company?: string
  }>
  schedules: Array<{
    name: string
    loan: string
    total_installments_paid?: number
    total_installments_raised?: number
    total_installments_overdue?: number
    status?: string
    monthly_repayment_amount?: number
    repayment_start_date?: string
    maturity_date?: string
  }>
  demands: Array<{
    name: string
    loan: string
    applicant?: string
    demand_date?: string
    demand_type?: string
    demand_subtype?: string
    demand_amount: number
    paid_amount: number
    waived_amount: number
    outstanding_amount: number
  }>
  repayments: Array<{
    name: string
    against_loan: string
    applicant?: string
    posting_date: string
    amount_paid: number
    principal_amount_paid?: number
    total_interest_paid?: number
    shortfall_amount?: number
    penalty_amount?: number
    repayment_type?: string
  }>
  issues: Array<{
    name: string
    customer: string
    status: string
    priority: string
    subject: string
    opening_date?: string
    description?: string
  }>
  evaluation: {
    customer_id: string
    customer_name: string
    priority_score: number
    signal_score: number
    value_score: number
    urgency_score: number
    health_score: number
    risk_level: string
    urgency_level: string
    signals: Signal[]
    signals_count: number
    primary_signal: string
    total_exposure: number
    loan_count: number
    family_scores: {
      repayment: number
      loan_health: number
      service: number
      caps: Record<string, number>
    }
    recommended_action: RecommendedAction
    conversation_guidance: ConversationGuidance
  }
  llm?: LLMInsight
}

