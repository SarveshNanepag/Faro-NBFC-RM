"""
Pydantic Schemas for Customer domain, Priority Queue, and Dossiers.
"""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.signal import (
    SignalItem,
    RecommendedAction,
    ConversationGuidance,
    FamilyScores,
    PrimaryLoanSummary,
)


class PriorityQueueQueryParams(BaseModel):
    """Input filter parameters for the priority queue endpoint."""
    search: Optional[str] = None
    risk_level: Optional[str] = None
    limit: int = Field(default=50, ge=1, le=200)
    offset: int = Field(default=0, ge=0)


class PriorityCustomerItem(BaseModel):
    """Ranked customer card in the RM priority queue."""
    customer_id: str
    customer_name: str
    customer_type: str
    customer_group: str
    territory: str
    market_segment: str
    industry: str
    priority_score: int
    signal_score: int
    value_score: int
    urgency_score: int
    health_score: int
    risk_level: str
    urgency_level: str
    signals: List[SignalItem] = Field(default_factory=list)
    signals_count: int = 0
    primary_signal: str
    total_exposure: float = 0.0
    loan_count: int = 0
    primary_loan: Optional[PrimaryLoanSummary] = None
    rank: int = 1
    family_scores: Optional[FamilyScores] = None
    recommended_action: RecommendedAction
    conversation_guidance: ConversationGuidance

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def __setitem__(self, key: str, value: Any) -> None:
        setattr(self, key, value)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class SummaryKPIs(BaseModel):
    """Aggregated portfolio status counts and at-risk capital."""
    total_customers: int
    action_needed_count: int
    critical_risk_count: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    at_risk_exposure: float


class LiveSignalItem(BaseModel):
    """Compact ticker item for immediate attention signals."""
    customer_id: str
    customer_name: str
    primary_signal: str
    urgency_level: str
    risk_level: str
    action_label: str
    timeframe: str
    loan_product: str
    customer_group: str
    total_exposure: float

    model_config = ConfigDict(extra="allow")


class PriorityQueueResponse(BaseModel):
    """Full priority queue payload returned to the RM dashboard."""
    total: int
    unfiltered_total: int
    limit: int
    offset: int
    summary_kpis: SummaryKPIs
    live_signals: List[LiveSignalItem] = Field(default_factory=list)
    items: List[PriorityCustomerItem] = Field(default_factory=list)

    model_config = ConfigDict(extra="allow")


# ─────────────────────────────────────────────────────────────
# Quick View Drawer Schemas
# ─────────────────────────────────────────────────────────────

class CustomerQuickViewWho(BaseModel):
    """WHO section for Quick View drawer."""
    customer_name: str
    customer_type: str
    customer_group: str
    market_segment: str
    territory: str
    industry: str
    total_exposure: float
    loan_count: int
    primary_loan: Optional[Dict[str, Any]] = None
    loans: List[Dict[str, Any]] = Field(default_factory=list)

    model_config = ConfigDict(extra="allow")


class LLMInsight(BaseModel):
    """Structured LLM-generated explanations and next-best-actions."""
    risk_reasons: List[str] = Field(default_factory=list)
    recommended_actions: List[str] = Field(default_factory=list)
    signals_addressed: int = 0
    fallback_used: bool = False

    model_config = ConfigDict(extra="allow")


class CustomerQuickViewWhy(BaseModel):
    """WHY section for Quick View drawer."""
    signals: List[SignalItem] = Field(default_factory=list)
    primary_signal: str
    signals_count: int = 0
    health_score: int
    signal_score: int
    risk_level: str
    family_scores: FamilyScores
    issues: List[Dict[str, Any]] = Field(default_factory=list)
    risk_reasons: List[str] = Field(default_factory=list)

    model_config = ConfigDict(extra="allow")


class CustomerQuickViewWhat(BaseModel):
    """WHAT section for Quick View drawer."""
    recommended_action: RecommendedAction
    conversation_guidance: ConversationGuidance

    model_config = ConfigDict(extra="allow")


class CustomerQuickViewScores(BaseModel):
    """Summary score metrics for Quick View header."""
    priority_score: int
    signal_score: int
    value_score: int
    urgency_score: int
    health_score: int
    risk_level: str
    urgency_level: str


class CustomerQuickViewResponse(BaseModel):
    """Payload for the customer slide-over Quick View drawer."""
    customer_id: str
    who: CustomerQuickViewWho
    why: CustomerQuickViewWhy
    what: Optional[CustomerQuickViewWhat] = None
    scores: CustomerQuickViewScores
    llm: Optional[LLMInsight] = None

    model_config = ConfigDict(extra="allow")


# ─────────────────────────────────────────────────────────────
# Full Profile Dossier Schemas
# ─────────────────────────────────────────────────────────────

class CustomerProfileHeader(BaseModel):
    """Master record details for full profile header."""
    name: str
    customer_name: str
    customer_type: str
    customer_group: str
    market_segment: str
    territory: str
    industry: str
    mobile_no: Optional[str] = ""
    email_id: Optional[str] = ""
    primary_address: Optional[str] = ""
    tax_id: Optional[str] = ""
    website: Optional[str] = ""
    creation: Optional[str] = ""

    model_config = ConfigDict(extra="allow")


class CustomerFinancialSummary(BaseModel):
    """Total aggregated financial overview across all customer loans."""
    total_sanctioned: float = 0.0
    total_disbursed: float = 0.0
    total_outstanding_demand: float = 0.0
    total_repaid: float = 0.0
    total_shortfall: float = 0.0
    active_loans_count: int = 0
    total_loans_count: int = 0


class CustomerFullProfileResponse(BaseModel):
    """Comprehensive customer profile response for the dedicated dossier page."""
    customer_id: str
    customer: CustomerProfileHeader
    financial_summary: CustomerFinancialSummary
    loans: List[Dict[str, Any]] = Field(default_factory=list)
    schedules: List[Dict[str, Any]] = Field(default_factory=list)
    demands: List[Dict[str, Any]] = Field(default_factory=list)
    repayments: List[Dict[str, Any]] = Field(default_factory=list)
    issues: List[Dict[str, Any]] = Field(default_factory=list)
    evaluation: Dict[str, Any]
    llm: Optional[LLMInsight] = None

    model_config = ConfigDict(extra="allow")
