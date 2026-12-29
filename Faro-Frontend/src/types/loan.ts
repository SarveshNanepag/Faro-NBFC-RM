export interface Loan {
  name: string
  applicant: string
  loan_amount: number
  disbursed_amount: number
  status: "Disbursed" | "Sanctioned" | "Closed" | string
  loan_product?: string
  rate_of_interest?: number
  monthly_repayment_amount?: number
  repayment_periods?: number
  days_past_due?: number
  is_npa?: number
  posting_date?: string
  company?: string
}

export interface RepaymentScheduleItem {
  idx: number
  payment_date: string
  number_of_days?: number
  principal_amount: number
  interest_amount: number
  total_payment: number
  balance_loan_amount: number
  demand_generated?: number
  status?: "Paid" | "Overdue" | "Raised" | "Pending" | string
}

export interface LoanDisbursementRecord {
  name: string
  posting_date: string
  disbursed_amount: number
  mode_of_payment?: string
  reference_number?: string
  status?: string
}

export interface LoanRepaymentRecord {
  name: string
  posting_date: string
  due_date?: string
  amount_paid: number
  principal_amount_paid: number
  total_interest_paid: number
  penalty_amount?: number
  mode_of_payment?: string
  reference_number?: string
}

export interface LoanDemandRecord {
  name: string
  loan?: string
  demand_date: string
  demand_type?: string
  demand_subtype?: string
  demand_amount: number
  paid_amount: number
  outstanding_amount: number
}

export interface FullLoanDetails extends Loan {
  applicant_type?: string
  loan_application?: string
  disbursement_date?: string
  repayment_schedule_type?: string
  repayment_frequency?: string
  repayment_method?: string
  maximum_loan_amount?: number
  is_secured_loan?: number
  is_term_loan?: number
  classification_name?: string
  total_payment?: number
  total_interest_payable?: number
  total_principal_paid?: number
  total_amount_paid?: number
  cost_center?: string
  disbursement_account?: string
  payment_account?: string
  loan_account?: string
  interest_income_account?: string
  disbursements?: LoanDisbursementRecord[]
  repayments?: LoanRepaymentRecord[]
  demands?: LoanDemandRecord[]
  repayment_schedule?: RepaymentScheduleItem[]
  total_installments_paid?: number
  total_installments_raised?: number
  total_installments_overdue?: number
}

export interface LoanListResponse {
  total: number
  limit: number
  offset: number
  items: Loan[]
}

export interface DashboardSummary {
  total_aum: number
  total_sanctioned: number
  total_loans_count: number
  active_loans_count: number
  sanctioned_loans_count: number
  at_risk_count: number
  total_borrowers_count: number
  recent_loans: Loan[]
}
