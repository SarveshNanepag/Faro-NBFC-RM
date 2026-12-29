from typing import Optional
from fastapi import APIRouter, Query

from app.schemas.customer import (
    CustomerFullProfileResponse,
    CustomerQuickViewResponse,
    PriorityQueueResponse,
    LLMInsight,
)
from app.services.customer_service import customer_service

router = APIRouter()


@router.get("/priority-queue", response_model=PriorityQueueResponse)
def get_priority_queue(
    search: Optional[str] = Query(None, description="Search by customer name, id, loan #, or industry"),
    risk_level: Optional[str] = Query(None, description="Filter by risk level (Critical Risk, High Risk, Medium Risk, Low Risk)"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> PriorityQueueResponse:
    """
    Returns ranked Priority Queue of customers for the Relationship Manager dashboard.
    Ranked by Priority Score (Signal Score 40%, Customer Value 35%, Urgency 25%).
    """
    return customer_service.get_portfolio_priority_queue(
        search=search,
        risk_filter=risk_level,
        limit=limit,
        offset=offset,
    )


@router.get("/{customer_id}/quick-view", response_model=CustomerQuickViewResponse)
def get_customer_quick_view(
    customer_id: str,
    include_ai: bool = Query(default=True, description="Whether to include LLM insights synchronously"),
) -> CustomerQuickViewResponse:
    """
    Returns WHO / WHY / WHAT structured payload for the customer slide-over Quick View drawer.
    When include_ai=False, returns customer profile details immediately without waiting for LLM generation.
    """
    return customer_service.get_customer_quick_view(customer_id=customer_id, include_ai=include_ai)


@router.get("/{customer_id}/quick-view/ai-insights", response_model=LLMInsight)
def get_customer_quick_view_ai_insights(
    customer_id: str,
) -> LLMInsight:
    """
    Returns LLM-generated risk reasons for the customer slide-over Quick View drawer asynchronously.
    """
    return customer_service.get_customer_quick_view_ai_insights(customer_id=customer_id)


@router.get("/{customer_id}/profile", response_model=CustomerFullProfileResponse)
def get_customer_profile(
    customer_id: str,
    include_ai: bool = Query(default=True, description="Whether to include LLM insights synchronously"),
) -> CustomerFullProfileResponse:
    """
    Returns comprehensive customer profile for the dedicated Full Profile Page.
    When include_ai=False, returns customer details immediately without waiting for LLM generation.
    """
    return customer_service.get_customer_full_profile(customer_id=customer_id, include_ai=include_ai)


@router.get("/{customer_id}/profile/ai-insights", response_model=LLMInsight)
def get_customer_profile_ai_insights(
    customer_id: str,
) -> LLMInsight:
    """
    Returns LLM-generated risk reasons and recommended actions for the Customer Profile Page asynchronously.
    """
    return customer_service.get_customer_full_profile_ai_insights(customer_id=customer_id)
