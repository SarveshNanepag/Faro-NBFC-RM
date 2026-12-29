import json
from typing import Any, Dict, List
from app.schemas.signal import CustomerEvaluationResult


def build_profile_prompt(eval_res: CustomerEvaluationResult) -> str:
    """
    Builds comprehensive prompt for Customer Full Profile page.
    Generates two distinct outputs:
      1. risk_reasons: dynamically matches the number of active signals (N points for N signals; 1 if 0).
      2. recommended_actions: actionable next-best-actions directly addressing each signal (N points for N signals; 1 if 0).
    """
    signals_count = len(eval_res.signals)
    customer_name = eval_res.customer_name or eval_res.customer_id

    if signals_count == 0:
        return f"""You are an expert NBFC Relationship Manager AI Copilot for Faro.
Customer: {customer_name} ({eval_res.customer_id})
Total Exposure: ₹{eval_res.total_exposure:,.2f} across {eval_res.loan_count} loan(s).
Risk Level: {eval_res.risk_level} | Urgency: {eval_res.urgency_level}
Segment: {eval_res.market_segment} | Industry: {eval_res.industry}
Active Signals Count: 0 (No negative risk triggers detected; account is performing normally).

Task:
Generate structured dossier insights for the Relationship Manager.
Since there are 0 active risk signals for this customer:
1. risk_reasons: Provide EXACTLY 1 reassuring bullet point confirming that no risk signals are detected and all loan facilities are currently performing normally.
2. recommended_actions: Provide EXACTLY 1 proactive relationship management bullet point (e.g. maintaining routine periodic account review or exploring facility renewal/upsell opportunities).

Return ONLY a valid JSON object matching this schema:
{{
  "risk_reasons": ["reassuring status point"],
  "recommended_actions": ["proactive management point"]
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
1. risk_reasons: Provide EXACTLY {signals_count} concise bullet point(s) — exactly ONE bullet point corresponding to each of the {signals_count} active risk signals listed above. Each point must explain why that specific signal puts the customer at risk, using the exact numbers and figures from the evidence.
2. recommended_actions: Provide EXACTLY {signals_count} concrete, actionable next-best-action bullet point(s) for the Relationship Manager — exactly ONE action directly addressing each active signal listed above (e.g., restructuring, legal notice, collateral verification, cash flow inspection, customer outreach). Include timeframe or urgency where relevant.
3. The number of points in each list MUST be purely based on the number of signals generated ({signals_count}).
4. Do NOT invent signals, scores, or false metrics.

Return ONLY a valid JSON object matching this schema:
{{
  "risk_reasons": ["reason 1", "reason 2", ...],
  "recommended_actions": ["action 1", "action 2", ...]
}}"""
