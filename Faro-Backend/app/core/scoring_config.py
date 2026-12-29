from dataclasses import dataclass, field
from typing import List, Dict, Any


@dataclass
class SignalRule:
    signal_type: str       # e.g. "DPD", "NPA", "INSTALLMENTS_OVERDUE", "OUTSTANDING_DEMAND", "UNRESOLVED_ISSUE"
    enabled: bool
    threshold_min: float
    threshold_max: float
    score: int
    severity: str          # LOW, MEDIUM, HIGH, CRITICAL
    family: str            # REPAYMENT, LOAN_HEALTH, SERVICE
    summary_template: str  # Template with placeholders e.g. "{dpd} days past due"


FAMILY_CAPS: Dict[str, int] = {
    "REPAYMENT": 40,
    "LOAN_HEALTH": 40,
    "SERVICE": 25,
}

PRIORITY_WEIGHTS: Dict[str, float] = {
    "SIGNAL": 0.40,
    "VALUE": 0.35,
    "URGENCY": 0.25,
}

URGENCY_LEVELS: Dict[str, int] = {
    "IMMEDIATE": 90,
    "HIGH": 70,
    "NORMAL": 40,
    "MONITOR": 15,
}

SIGNAL_RULES: List[SignalRule] = [
    # ── Repayment Family (Cap: 40) ─────────────────────────────────
    SignalRule("DPD", True, 1, 3, 10, "LOW", "REPAYMENT", "{dpd} days past due"),
    SignalRule("DPD", True, 4, 7, 20, "MEDIUM", "REPAYMENT", "{dpd} days past due"),
    SignalRule("DPD", True, 8, 30, 30, "HIGH", "REPAYMENT", "Repayment overdue by {dpd} days"),
    SignalRule("DPD", True, 31, 9999, 35, "CRITICAL", "REPAYMENT", "Severely overdue — {dpd} days past due"),
    
    SignalRule("INSTALLMENTS_OVERDUE", True, 2, 2, 10, "MEDIUM", "REPAYMENT", "{count} installments overdue"),
    SignalRule("INSTALLMENTS_OVERDUE", True, 3, 9999, 15, "HIGH", "REPAYMENT", "{count} installments overdue"),
    
    SignalRule("REPAYMENT_SHORTFALL", True, 1, 999999999, 10, "MEDIUM", "REPAYMENT", "Repayment shortfall of ₹{amount}"),
    
    SignalRule("OUTSTANDING_DEMAND", True, 1, 999999999, 10, "MEDIUM", "REPAYMENT", "Outstanding EMI demand of ₹{amount}"),
    SignalRule("DEMAND_AGE", True, 31, 9999, 15, "HIGH", "REPAYMENT", "Demand overdue for {days} days"),

    # ── Loan Health Family (Cap: 40) ──────────────────────────────
    SignalRule("NPA", True, 1, 1, 35, "CRITICAL", "LOAN_HEALTH", "Account classified as NPA"),
    SignalRule("RESTRUCTURED", True, 1, 1, 8, "MEDIUM", "LOAN_HEALTH", "Loan has been restructured"),
    SignalRule("RESTRUCTURED", True, 2, 9999, 15, "HIGH", "LOAN_HEALTH", "Loan restructured {count} times"),
    SignalRule("WRITTEN_OFF", True, 1, 999999999, 25, "CRITICAL", "LOAN_HEALTH", "Written off exposure exists"),

    # ── Service Family (Cap: 25) ──────────────────────────────────
    SignalRule("UNRESOLVED_ISSUE", True, 1, 9999, 10, "MEDIUM", "SERVICE", "Customer has {count} unresolved service issue(s)"),
    SignalRule("HIGH_PRIORITY_ISSUE", True, 1, 9999, 10, "HIGH", "SERVICE", "High-priority service issue open: {subject}"),
    SignalRule("ISSUE_AGE", True, 7, 14, 5, "LOW", "SERVICE", "Service issue open for {days} days"),
    SignalRule("ISSUE_AGE", True, 15, 9999, 8, "MEDIUM", "SERVICE", "Service issue unresolved for {days} days"),
]
