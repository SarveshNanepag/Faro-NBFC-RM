"""
Pydantic Schemas for the Signal Engine.
"""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict


class PortfolioValuePercentiles(BaseModel):
    """Percentile distribution thresholds of portfolio exposure."""
    p60: float
    p90: float
    max: float
    min: float

    def __getitem__(self, item: str) -> float:
        return getattr(self, item)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class SignalItem(BaseModel):
    """Individual evaluated signal event."""
    type: str
    severity: str
    score: int
    family: str
    summary: str
    evidence: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class RecommendedAction(BaseModel):
    """Next best action recommended for the Relationship Manager."""
    action_type: str
    label: str
    timeframe: str

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class ConversationGuidance(BaseModel):
    """Tailored discussion talking points and battle-cards for RM."""
    suggested_opener: str
    talking_points: List[str]
    offer_to_lead_with: str
    avoid: str

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class FamilyScores(BaseModel):
    """Score breakdown across the three signal families."""
    repayment: int
    loan_health: int
    service: int
    caps: Dict[str, int]

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class PrimaryLoanSummary(BaseModel):
    """Summary of the primary/most critical loan facility."""
    name: Optional[str] = None
    loan_product: Optional[str] = None
    disbursed_amount: float = 0.0
    loan_amount: float = 0.0
    status: Optional[str] = None
    days_past_due: Optional[int] = 0
    is_npa: Optional[int] = 0

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)


class CustomerEvaluationResult(BaseModel):
    """
    Deterministic evaluation output for a customer dossier.
    Implements dict-like access for seamless backward compatibility.
    """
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
    signals: List[SignalItem]
    signals_count: int
    primary_signal: str
    total_exposure: float
    loan_count: int
    primary_loan: Optional[PrimaryLoanSummary] = None
    family_scores: FamilyScores
    recommended_action: RecommendedAction
    conversation_guidance: ConversationGuidance

    model_config = ConfigDict(extra="allow")

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def __setitem__(self, key: str, value: Any) -> None:
        setattr(self, key, value)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)
