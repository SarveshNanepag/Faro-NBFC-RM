import json
from typing import Any, Dict, List
from app.schemas.signal import CustomerEvaluationResult


def build_quick_view_prompt(eval_res: CustomerEvaluationResult) -> str:
    """
    Builds concise prompt for Customer Quick View drawer.
    The number of risk reasons generated dynamically matches the number
    of active signals generated for the customer (N points for N signals; 1 if 0).
    """
    signals_count = len(eval_res.signals)
    customer_name = eval_res.customer_name or eval_res.customer_id

    if signals_count == 0:
        return f"""You are an expert NBFC Relationship Manager AI Copilot for Faro.
Customer: {customer_name} ({eval_res.customer_id})
Total Exposure: ₹{eval_res.total_exposure:,.2f} across {eval_res.loan_count} loan(s).
Risk Level: {eval_res.risk_level} | Urgency: {eval_res.urgency_level}
Active Signals Count: 0 (No negative risk triggers detected; account is performing normally).

Task:
Generate structured risk diagnostic for the Relationship Manager.
Since there are 0 active risk signals for this customer:
- Provide EXACTLY 1 reassuring bullet point confirming that no risk signals are detected and all loan facilities are currently performing normally.

Return ONLY a valid JSON object matching this schema:
{{
  "risk_reasons": ["..."]
}}"""

    # Format each signal with its exact evidence details
    signals_formatted: List[str] = []
    for idx, sig in enumerate(eval_res.signals, 1):
        evidence_str = ""
        if sig.evidence:
            evidence_str = f" | Evidence: {json.dumps(sig.evidence)}"
        signals_formatted.append(
            f"{idx}. [{sig.severity}] {sig.summary} (Family: {sig.family}, Score: +{sig.score}{evidence_str})"
        )

    signals_block = "\n".join(signals_formatted)

    return f"""You are an expert NBFC Relationship Manager AI Copilot for Faro.
Customer: {customer_name} ({eval_res.customer_id})
Total Exposure: ₹{eval_res.total_exposure:,.2f} across {eval_res.loan_count} loan(s).
Risk Level: {eval_res.risk_level} | Urgency: {eval_res.urgency_level}
Segment: {eval_res.market_segment} | Industry: {eval_res.industry}
Active Signals Count: {signals_count}

Active Risk Signals:
{signals_block}

CRITICAL INSTRUCTIONS:
1. You MUST generate EXACTLY {signals_count} risk_reasons bullet point(s) — exactly ONE bullet point corresponding to each of the {signals_count} active risk signals listed above.
2. Each bullet point must be concise (max 20 words) and explain why this customer is at risk based on that specific signal.
3. Incorporate the exact numbers, days, or amounts from the signal's evidence.
4. Do NOT invent signals, scores, or facts not present in the input above.

Return ONLY a valid JSON object matching this schema:
{{
  "risk_reasons": ["point 1", "point 2", ...]
}}"""
