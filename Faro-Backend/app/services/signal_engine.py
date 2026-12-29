from datetime import datetime, date
from typing import Any, Dict, List, Optional, Union
import math

from app.core.scoring_config import (
    FAMILY_CAPS,
    PRIORITY_WEIGHTS,
    URGENCY_LEVELS,
    SIGNAL_RULES,
)
from app.schemas.signal import (
    CustomerEvaluationResult,
    FamilyScores,
    PortfolioValuePercentiles,
    PrimaryLoanSummary,
    RecommendedAction,
    ConversationGuidance,
    SignalItem,
)


def _parse_date(date_val: Any) -> Optional[date]:
    """Helper to safely parse various date/datetime representations from Frappe."""
    if not date_val:
        return None
    if isinstance(date_val, datetime):
        return date_val.date()
    if isinstance(date_val, date):
        return date_val
    if isinstance(date_val, str):
        clean_str = date_val.strip().split(" ")[0]
        try:
            return datetime.strptime(clean_str, "%Y-%m-%d").date()
        except Exception:
            return None
    return None


def calculate_portfolio_value_percentiles(
    customers_exposure: Dict[str, float]
) -> PortfolioValuePercentiles:
    """
    Given a mapping of customer_id -> total_exposure, compute p60 and p90 percentile thresholds.
    """
    if not customers_exposure:
        return PortfolioValuePercentiles(p60=0.0, p90=0.0, max=0.0, min=0.0)

    values = sorted(list(customers_exposure.values()))
    n = len(values)
    if n == 0:
        return PortfolioValuePercentiles(p60=0.0, p90=0.0, max=0.0, min=0.0)

    def get_percentile(p: float) -> float:
        idx = int(math.ceil(p * n)) - 1
        return values[max(0, min(idx, n - 1))]

    return PortfolioValuePercentiles(
        p60=get_percentile(0.60),
        p90=get_percentile(0.90),
        max=values[-1],
        min=values[0],
    )


def evaluate_customer(
    customer: Dict[str, Any],
    loans: List[Dict[str, Any]],
    repayment_schedules: List[Dict[str, Any]],
    demands: List[Dict[str, Any]],
    issues: List[Dict[str, Any]],
    portfolio_value_percentiles: Optional[Union[Dict[str, float], PortfolioValuePercentiles]] = None,
    as_of_date: Optional[date] = None,
) -> CustomerEvaluationResult:
    """
    Deterministic evaluation of a customer's portfolio health and RM prioritization.
    Returns structured CustomerEvaluationResult (WHO/WHY/WHAT).
    """
    today = as_of_date or date.today()
    customer_id = customer.get("name") or customer.get("customer_name") or "Unknown"
    customer_name = customer.get("customer_name") or customer_id

    # ─────────────────────────────────────────────────────────────
    # 1. REPAYMENT SIGNALS
    # ─────────────────────────────────────────────────────────────
    repayment_signals: List[SignalItem] = []

    # 1a. DPD (use Loan.days_past_due — maximum across active loans)
    max_dpd = 0
    dpd_loan = ""
    for loan in loans:
        dpd = loan.get("days_past_due") or 0
        if dpd > max_dpd:
            max_dpd = dpd
            dpd_loan = loan.get("name", "")

    if max_dpd > 0:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "DPD" and rule.threshold_min <= max_dpd <= rule.threshold_max:
                repayment_signals.append(
                    SignalItem(
                        type="DPD",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template.format(dpd=max_dpd),
                        evidence={
                            "days_past_due": max_dpd,
                            "loan": dpd_loan,
                        },
                    )
                )
                break

    # 1b. Installments Overdue (from schedules or loans)
    max_installments_overdue = 0
    overdue_schedule = ""
    for sched in repayment_schedules:
        cnt = sched.get("total_installments_overdue") or 0
        if cnt > max_installments_overdue:
            max_installments_overdue = cnt
            overdue_schedule = sched.get("name", "")

    if max_installments_overdue >= 2:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "INSTALLMENTS_OVERDUE" and rule.threshold_min <= max_installments_overdue <= rule.threshold_max:
                repayment_signals.append(
                    SignalItem(
                        type="INSTALLMENTS_OVERDUE",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template.format(count=max_installments_overdue),
                        evidence={
                            "installments_overdue": max_installments_overdue,
                            "schedule": overdue_schedule,
                        },
                    )
                )
                break

    # 1c. Outstanding Demands
    total_demand_outstanding = 0.0
    max_demand_age_days = 0
    for demand in demands:
        out_amt = float(demand.get("outstanding_amount") or 0.0)
        total_demand_outstanding += out_amt
        d_date = _parse_date(demand.get("demand_date"))
        if d_date and out_amt > 0:
            age_days = (today - d_date).days
            if age_days > max_demand_age_days:
                max_demand_age_days = age_days

    if total_demand_outstanding > 0:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "OUTSTANDING_DEMAND":
                repayment_signals.append(
                    SignalItem(
                        type="OUTSTANDING_DEMAND",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template.format(amount=f"{total_demand_outstanding:,.2f}"),
                        evidence={
                            "total_outstanding_demand": total_demand_outstanding,
                            "demand_count": len(demands),
                        },
                    )
                )
                break

    if max_demand_age_days > 30:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "DEMAND_AGE" and rule.threshold_min <= max_demand_age_days <= rule.threshold_max:
                repayment_signals.append(
                    SignalItem(
                        type="DEMAND_AGE",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template.format(days=max_demand_age_days),
                        evidence={
                            "oldest_demand_age_days": max_demand_age_days,
                        },
                    )
                )
                break

    repayment_raw_score = sum(s.score for s in repayment_signals)
    repayment_family_score = min(repayment_raw_score, FAMILY_CAPS["REPAYMENT"])

    # ─────────────────────────────────────────────────────────────
    # 2. LOAN HEALTH SIGNALS
    # ─────────────────────────────────────────────────────────────
    loan_health_signals: List[SignalItem] = []

    # 2a. NPA
    has_npa = any((l.get("is_npa") == 1 or l.get("manual_npa") == 1) for l in loans)
    npa_loans = [l.get("name") for l in loans if l.get("is_npa") == 1 or l.get("manual_npa") == 1]
    if has_npa:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "NPA":
                loan_health_signals.append(
                    SignalItem(
                        type="NPA",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template,
                        evidence={
                            "npa_loans": npa_loans,
                        },
                    )
                )
                break

    # 2b. Restructuring
    total_restructures = sum(l.get("loan_restructure_count") or 0 for l in loans)
    if total_restructures >= 1:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "RESTRUCTURED" and rule.threshold_min <= total_restructures <= rule.threshold_max:
                loan_health_signals.append(
                    SignalItem(
                        type="RESTRUCTURED",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template.format(count=total_restructures),
                        evidence={
                            "restructure_count": total_restructures,
                        },
                    )
                )
                break

    # 2c. Written Off
    has_written_off = any((float(l.get("written_off_amount") or 0) > 0 or l.get("status") == "Written Off") for l in loans)
    written_off_loans = [l.get("name") for l in loans if float(l.get("written_off_amount") or 0) > 0 or l.get("status") == "Written Off"]
    if has_written_off:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "WRITTEN_OFF":
                loan_health_signals.append(
                    SignalItem(
                        type="WRITTEN_OFF",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template,
                        evidence={
                            "written_off_loans": written_off_loans,
                        },
                    )
                )
                break

    loan_health_raw_score = sum(s.score for s in loan_health_signals)
    loan_health_family_score = min(loan_health_raw_score, FAMILY_CAPS["LOAN_HEALTH"])

    # ─────────────────────────────────────────────────────────────
    # 3. SERVICE SIGNALS
    # ─────────────────────────────────────────────────────────────
    service_signals: List[SignalItem] = []
    open_issues = [
        i for i in issues
        if str(i.get("status", "")).lower() in ["open", "replied"]
    ]

    if open_issues:
        for rule in SIGNAL_RULES:
            if rule.signal_type == "UNRESOLVED_ISSUE":
                service_signals.append(
                    SignalItem(
                        type="UNRESOLVED_ISSUE",
                        severity=rule.severity,
                        score=rule.score,
                        family=rule.family,
                        summary=rule.summary_template.format(count=len(open_issues)),
                        evidence={
                            "open_issue_count": len(open_issues),
                            "issues": [{"name": i.get("name"), "subject": i.get("subject"), "status": i.get("status")} for i in open_issues],
                        },
                    )
                )
                break

        high_pri_issues = [i for i in open_issues if str(i.get("priority", "")).lower() == "high"]
        if high_pri_issues:
            for rule in SIGNAL_RULES:
                if rule.signal_type == "HIGH_PRIORITY_ISSUE":
                    service_signals.append(
                        SignalItem(
                            type="HIGH_PRIORITY_ISSUE",
                            severity=rule.severity,
                            score=rule.score,
                            family=rule.family,
                            summary=rule.summary_template.format(subject=high_pri_issues[0].get("subject") or "Issue pending"),
                            evidence={
                                "high_priority_issues": [i.get("name") for i in high_pri_issues],
                            },
                        )
                    )
                    break

        oldest_issue_days = 0
        for iss in open_issues:
            op_date = _parse_date(iss.get("opening_date"))
            if op_date:
                age = (today - op_date).days
                if age > oldest_issue_days:
                    oldest_issue_days = age

        if oldest_issue_days >= 7:
            for rule in SIGNAL_RULES:
                if rule.signal_type == "ISSUE_AGE" and rule.threshold_min <= oldest_issue_days <= rule.threshold_max:
                    service_signals.append(
                        SignalItem(
                            type="ISSUE_AGE",
                            severity=rule.severity,
                            score=rule.score,
                            family=rule.family,
                            summary=rule.summary_template.format(days=oldest_issue_days),
                            evidence={
                                "oldest_issue_age_days": oldest_issue_days,
                            },
                        )
                    )
                    break

    service_raw_score = sum(s.score for s in service_signals)
    service_family_score = min(service_raw_score, FAMILY_CAPS["SERVICE"])

    # ─────────────────────────────────────────────────────────────
    # 4. SIGNAL SCORE CALCULATION (0-100)
    # ─────────────────────────────────────────────────────────────
    raw_signal_total = repayment_family_score + loan_health_family_score + service_family_score
    signal_score = min(100, round((raw_signal_total / 105.0) * 100))
    all_signals = repayment_signals + loan_health_signals + service_signals

    # ─────────────────────────────────────────────────────────────
    # 5. CUSTOMER VALUE SCORE (0-100)
    # ─────────────────────────────────────────────────────────────
    total_exposure = sum(
        float(l.get("disbursed_amount") or l.get("loan_amount") or 0.0)
        for l in loans
    )

    if portfolio_value_percentiles and portfolio_value_percentiles.get("p90", 0) > 0:
        p90 = portfolio_value_percentiles["p90"]
        p60 = portfolio_value_percentiles["p60"]
        max_val = portfolio_value_percentiles.get("max", p90)

        if total_exposure >= p90:
            diff = max_val - p90
            ratio = (total_exposure - p90) / diff if diff > 0 else 1.0
            value_score = round(80 + 20 * min(1.0, ratio))
        elif total_exposure >= p60:
            diff = p90 - p60
            ratio = (total_exposure - p60) / diff if diff > 0 else 0.5
            value_score = round(40 + 39 * min(1.0, ratio))
        else:
            ratio = total_exposure / p60 if p60 > 0 else 0.2
            value_score = round(10 + 29 * min(1.0, ratio))
    else:
        value_score = min(100, max(15, round((total_exposure / 5000000.0) * 100)))

    # ─────────────────────────────────────────────────────────────
    # 6. URGENCY SCORE & LEVEL
    # ─────────────────────────────────────────────────────────────
    if has_npa or max_dpd > 60:
        urgency_level = "IMMEDIATE"
    elif max_dpd >= 30 or any(s.type == "HIGH_PRIORITY_ISSUE" for s in service_signals):
        urgency_level = "HIGH"
    elif max_dpd >= 1 or total_demand_outstanding > 0:
        urgency_level = "NORMAL"
    else:
        urgency_level = "MONITOR"

    urgency_score = URGENCY_LEVELS.get(urgency_level, 15)

    # ─────────────────────────────────────────────────────────────
    # 7. PRIORITY SCORE (0-100)
    # ─────────────────────────────────────────────────────────────
    priority_score = round(
        (signal_score * PRIORITY_WEIGHTS["SIGNAL"]) +
        (value_score * PRIORITY_WEIGHTS["VALUE"]) +
        (urgency_score * PRIORITY_WEIGHTS["URGENCY"])
    )
    priority_score = max(0, min(100, priority_score))

    # ─────────────────────────────────────────────────────────────
    # 8. RISK LEVEL (Derived from Signal Score)
    # ─────────────────────────────────────────────────────────────
    if signal_score >= 76:
        risk_level = "Critical Risk"
    elif signal_score >= 51:
        risk_level = "High Risk"
    elif signal_score >= 26:
        risk_level = "Medium Risk"
    else:
        risk_level = "Low Risk"

    health_score = max(10, 100 - signal_score)
    primary_loan = loans[0] if loans else {}

    # ─────────────────────────────────────────────────────────────
    # 9. RECOMMENDED ACTION & CONVERSATION GUIDANCE (WHAT)
    # ─────────────────────────────────────────────────────────────
    first_name = customer_name.split()[0] if customer_name else "Client"

    if has_npa or max_dpd > 60:
        action_type = "CRITICAL_RESOLUTION"
        action_label = "Review immediately"
        timeframe = "Call within 1 hr"
        suggested_opener = (
            f"\"Hello {first_name}, this is your Relationship Desk at Faro. I was conducting our monthly portfolio "
            f"review and wanted to connect regarding your recent repayment status on account {dpd_loan or primary_loan.get('name', '')}. "
            f"We value our partnership and want to assist in structuring a manageable resolution before regular processing escalates.\""
        )
        talking_points = [
            f"Acknowledge the {max_dpd} days past due situation with empathy without sounding confrontational.",
            f"Discuss immediate partial clearance of outstanding demand (₹{total_demand_outstanding:,.2f}) to halt further penalty accrual.",
            "Explore structured tenure extension or loan restructuring options if cash flow is constrained.",
            "Confirm updated operational cash flows and scheduled customer receivables."
        ]
        offer_to_lead_with = "Possible waiver of penal interest charges upon settlement of core overdue demand within 5 business days."
        avoid = "Do not threaten legal escalation or aggressive recovery in the initial touchpoint. Focus on account normalization."
    elif max_dpd > 0 or total_demand_outstanding > 0:
        action_type = "OVERDUE_RECOVERY"
        action_label = "Reach out today"
        timeframe = "Reach out today"
        suggested_opener = (
            f"\"Good day {first_name}, calling from Faro NBFC. We noticed a pending installment on your loan account "
            f"that is currently {max_dpd} days past due. I wanted to check if there were any technical issues during auto-debit or if we can assist today.\""
        )
        talking_points = [
            "Verify if auto-debit / NACH clearance failed due to timing or technical issues.",
            f"Highlight current outstanding demand of ₹{total_demand_outstanding:,.2f} before standard credit reporting cycles.",
            "Offer direct digital payment link or RTGS coordinates for instant credit.",
            "Check if aligning future EMI due dates with customer invoice cycles would prevent future delays."
        ]
        offer_to_lead_with = "Re-alignment of EMI cycle date to better match monthly client inflows."
        avoid = "Avoid accusatory language regarding missed payments; frame as account protection."
    elif open_issues:
        action_type = "SERVICE_RESOLUTION"
        action_label = "Resolve service ticket"
        timeframe = "Within 4 hrs"
        issue_subj = open_issues[0].get("subject") or "service inquiry"
        suggested_opener = (
            f"\"Hi {first_name}, I'm reaching out directly from the Relationship Desk. I saw your recent request regarding "
            f"'{issue_subj}' and wanted to personally ensure this is being resolved swiftly for you.\""
        )
        talking_points = [
            f"Provide an immediate status update on ticket #{open_issues[0].get('name')} ('{issue_subj}').",
            "Take personal ownership of coordinating with operations/technical teams.",
            "Ensure customer experience remains intact to protect long-term relationship.",
            "Confirm customer satisfaction before closing out pending requests."
        ]
        offer_to_lead_with = "Dedicated priority ticket escalation with same-day confirmation."
        avoid = "Don't deflect responsibility to central support or generic helpdesk numbers."
    else:
        action_type = "RELATIONSHIP_CHECKIN"
        action_label = "Relationship check-in"
        timeframe = "This week"
        suggested_opener = (
            f"\"Hi {first_name}, touching base from Faro to see how operations are going and ensure your existing facility "
            f"is supporting your business growth seamlessly.\""
        )
        talking_points = [
            "Confirm that existing loan terms and limits are meeting operational needs.",
            "Review eligibility for limit enhancements or top-up facilities based on healthy repayment track record.",
            "Gather feedback on service and turnaround times."
        ]
        offer_to_lead_with = "Preferred rate review or top-up pre-qualification."
        avoid = "Do not pitch irrelevant products without understanding current quarterly requirements."

    primary_loan_summary = (
        PrimaryLoanSummary(
            name=primary_loan.get("name"),
            loan_product=primary_loan.get("loan_product"),
            disbursed_amount=float(primary_loan.get("disbursed_amount") or 0.0),
            loan_amount=float(primary_loan.get("loan_amount") or 0.0),
            status=primary_loan.get("status"),
            days_past_due=primary_loan.get("days_past_due") or 0,
            is_npa=primary_loan.get("is_npa") or 0,
        )
        if primary_loan
        else None
    )

    family_scores_obj = FamilyScores(
        repayment=repayment_family_score,
        loan_health=loan_health_family_score,
        service=service_family_score,
        caps=FAMILY_CAPS,
    )

    recommended_action_obj = RecommendedAction(
        action_type=action_type,
        label=action_label,
        timeframe=timeframe,
    )

    guidance_obj = ConversationGuidance(
        suggested_opener=suggested_opener,
        talking_points=talking_points,
        offer_to_lead_with=offer_to_lead_with,
        avoid=avoid,
    )

    return CustomerEvaluationResult(
        customer_id=customer_id,
        customer_name=customer_name,
        customer_type=customer.get("customer_type") or "Company",
        customer_group=customer.get("customer_group") or "Commercial",
        territory=customer.get("territory") or "India",
        market_segment=customer.get("market_segment") or "Middle Income",
        industry=customer.get("industry") or "",
        priority_score=priority_score,
        signal_score=signal_score,
        value_score=value_score,
        urgency_score=urgency_score,
        health_score=health_score,
        risk_level=risk_level,
        urgency_level=urgency_level,
        signals=all_signals,
        signals_count=len(all_signals),
        primary_signal=all_signals[0].summary if all_signals else "All facilities regular and current",
        total_exposure=total_exposure,
        loan_count=len(loans),
        primary_loan=primary_loan_summary,
        family_scores=family_scores_obj,
        recommended_action=recommended_action_obj,
        conversation_guidance=guidance_obj,
    )
