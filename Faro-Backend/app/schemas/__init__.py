"""
Schema exports for the Faro API.
"""

from app.schemas.user import UserBase, UserCreate, UserResponse, Token, TokenPayload
from app.schemas.common import (
    ErrorResponse,
    ConnectionStatus,
    HealthCheckResponse,
    RootResponse,
)
from app.schemas.loan import (
    LoanQueryParams,
    LoanItem,
    LoanListResponse,
    LoanDisbursementRecord,
    LoanRepaymentRecord,
    LoanDemandRecord,
    RepaymentScheduleItem,
    LoanDetailResponse,
    DashboardSummaryResponse,
)
from app.schemas.signal import (
    PortfolioValuePercentiles,
    SignalItem,
    RecommendedAction,
    ConversationGuidance,
    FamilyScores,
    PrimaryLoanSummary,
    CustomerEvaluationResult,
)
from app.schemas.customer import (
    PriorityQueueQueryParams,
    PriorityCustomerItem,
    SummaryKPIs,
    LiveSignalItem,
    PriorityQueueResponse,
    CustomerQuickViewWho,
    CustomerQuickViewWhy,
    CustomerQuickViewWhat,
    CustomerQuickViewScores,
    CustomerQuickViewResponse,
    CustomerProfileHeader,
    CustomerFinancialSummary,
    CustomerFullProfileResponse,
)

__all__ = [
    # User
    "UserBase",
    "UserCreate",
    "UserResponse",
    "Token",
    "TokenPayload",
    # Common
    "ErrorResponse",
    "ConnectionStatus",
    "HealthCheckResponse",
    "RootResponse",
    # Loan
    "LoanQueryParams",
    "LoanItem",
    "LoanListResponse",
    "LoanDisbursementRecord",
    "LoanRepaymentRecord",
    "LoanDemandRecord",
    "RepaymentScheduleItem",
    "LoanDetailResponse",
    "DashboardSummaryResponse",
    # Signal
    "PortfolioValuePercentiles",
    "SignalItem",
    "RecommendedAction",
    "ConversationGuidance",
    "FamilyScores",
    "PrimaryLoanSummary",
    "CustomerEvaluationResult",
    # Customer
    "PriorityQueueQueryParams",
    "PriorityCustomerItem",
    "SummaryKPIs",
    "LiveSignalItem",
    "PriorityQueueResponse",
    "CustomerQuickViewWho",
    "CustomerQuickViewWhy",
    "CustomerQuickViewWhat",
    "CustomerQuickViewScores",
    "CustomerQuickViewResponse",
    "CustomerProfileHeader",
    "CustomerFinancialSummary",
    "CustomerFullProfileResponse",
]
