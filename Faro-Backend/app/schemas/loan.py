"""
Pydantic Schemas for Loan domain and Dashboard summaries.
"""

from datetime import date, datetime
from typing import Any, List, Optional, Union
from pydantic import BaseModel, ConfigDict, Field


class LoanQueryParams(BaseModel):
    """Input parameters for listing loans."""
    status: Optional[str] = None
    search: Optional[str] = None
    limit: int = Field(default=50, ge=1, le=200)
    offset: int = Field(default=0, ge=0)


class LoanItem(BaseModel):
    """Represents a loan summary in portfolio listings and dashboards."""
    name: str
    applicant: str
    loan_amount: float = 0.0
    disbursed_amount: float = 0.0
    status: str
    loan_product: Optional[str] = None
    rate_of_interest: Optional[float] = None
    monthly_repayment_amount: Optional[float] = None
    repayment_periods: Optional[int] = None
    days_past_due: Optional[int] = 0
    is_npa: Optional[int] = 0
    posting_date: Optional[Union[str, date, datetime]] = None
    company: Optional[str] = None

    model_config = ConfigDict(extra="allow")


class LoanListResponse(BaseModel):
    """Paginated response for loan listings."""
    total: int
    limit: int
    offset: int
    items: List[LoanItem]


class LoanDisbursementRecord(BaseModel):
    """Loan disbursement event record."""
    name: str
    posting_date: Optional[Union[str, date, datetime]] = None
    disbursed_amount: float = 0.0
    mode_of_payment: Optional[str] = None
    reference_number: Optional[str] = None
    status: Optional[str] = None

    model_config = ConfigDict(extra="allow")


class LoanRepaymentRecord(BaseModel):
    """Loan repayment transaction record."""
    name: str
    posting_date: Optional[Union[str, date, datetime]] = None
    due_date: Optional[Union[str, date, datetime]] = None
    amount_paid: float = 0.0
    principal_amount_paid: Optional[float] = 0.0
    total_interest_paid: Optional[float] = 0.0
    penalty_amount: Optional[float] = 0.0
    mode_of_payment: Optional[str] = None
    reference_number: Optional[str] = None

    model_config = ConfigDict(extra="allow")


class LoanDemandRecord(BaseModel):
    """Loan demand installment record."""
    name: str
    loan: Optional[str] = None
    demand_date: Optional[Union[str, date, datetime]] = None
    demand_type: Optional[str] = None
    demand_subtype: Optional[str] = None
    demand_amount: float = 0.0
    paid_amount: float = 0.0
    outstanding_amount: float = 0.0

    model_config = ConfigDict(extra="allow")


class RepaymentScheduleItem(BaseModel):
    """Single period installment row in repayment amortization schedule."""
    idx: int
    payment_date: Optional[Union[str, date, datetime]] = None
    number_of_days: Optional[int] = None
    principal_amount: float = 0.0
    interest_amount: float = 0.0
    total_payment: float = 0.0
    balance_loan_amount: float = 0.0
    demand_generated: Optional[int] = 0
    status: Optional[str] = "Pending"

    model_config = ConfigDict(extra="allow")


class LoanDetailResponse(LoanItem):
    """Comprehensive loan document including all linked accounting ledger entries."""
    applicant_type: Optional[str] = None
    loan_application: Optional[str] = None
    disbursement_date: Optional[Union[str, date, datetime]] = None
    repayment_schedule_type: Optional[str] = None
    repayment_frequency: Optional[str] = None
    repayment_method: Optional[str] = None
    maximum_loan_amount: Optional[float] = None
    is_secured_loan: Optional[int] = None
    is_term_loan: Optional[int] = None
    classification_name: Optional[str] = None
    total_payment: Optional[float] = None
    total_interest_payable: Optional[float] = None
    total_principal_paid: Optional[float] = None
    total_amount_paid: Optional[float] = None
    cost_center: Optional[str] = None
    disbursement_account: Optional[str] = None
    payment_account: Optional[str] = None
    loan_account: Optional[str] = None
    interest_income_account: Optional[str] = None

    disbursements: List[LoanDisbursementRecord] = Field(default_factory=list)
    repayments: List[LoanRepaymentRecord] = Field(default_factory=list)
    demands: List[LoanDemandRecord] = Field(default_factory=list)
    repayment_schedule: List[RepaymentScheduleItem] = Field(default_factory=list)

    total_installments_paid: Optional[int] = 0
    total_installments_raised: Optional[int] = 0
    total_installments_overdue: Optional[int] = 0

    model_config = ConfigDict(extra="allow")


class DashboardSummaryResponse(BaseModel):
    """Rollup portfolio KPIs and top active loans for the RM dashboard."""
    total_aum: float = 0.0
    total_sanctioned: float = 0.0
    total_loans_count: int = 0
    active_loans_count: int = 0
    sanctioned_loans_count: int = 0
    at_risk_count: int = 0
    total_borrowers_count: int = 0
    recent_loans: List[LoanItem] = Field(default_factory=list)

    model_config = ConfigDict(extra="allow")
