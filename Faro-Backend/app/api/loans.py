from typing import Optional
from fastapi import APIRouter, Depends, Query

from app.api import deps
from app.models.user import User
from app.schemas.loan import (
    DashboardSummaryResponse,
    LoanDetailResponse,
    LoanListResponse,
)
from app.services.frappe_service import frappe_service

router = APIRouter()


@router.get("/dashboard/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    current_user: User = Depends(deps.get_current_user),
) -> DashboardSummaryResponse:
    """
    Get live portfolio KPI rollup and recent loans for the Relationship Manager.
    """
    return frappe_service.get_dashboard_summary()


@router.get("/loans", response_model=LoanListResponse)
def list_loans(
    status: Optional[str] = Query(None, description="Filter by loan status, e.g. Disbursed, Sanctioned"),
    search: Optional[str] = Query(None, description="Search by borrower name, loan account #, or product"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(deps.get_current_user),
) -> LoanListResponse:
    """
    List live loan accounts from Frappe NBFC Core.
    """
    return frappe_service.get_loans(
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/loans/{loan_name}", response_model=LoanDetailResponse)
def get_loan_details(
    loan_name: str,
    current_user: User = Depends(deps.get_current_user),
) -> LoanDetailResponse:
    """
    Get complete loan record by document name (e.g. ACC-LOAN-2026-00101).
    """
    return frappe_service.get_loan_by_id(loan_name=loan_name)
