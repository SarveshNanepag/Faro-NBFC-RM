import logging
from typing import Any, Dict, List, Optional

from app.integrations.gemini import gemini_client
from app.llm.prompts import build_profile_prompt, build_quick_view_prompt
from app.schemas.customer import LLMInsight
from app.schemas.signal import CustomerEvaluationResult

logger = logging.getLogger("faro.llm_service")


class LLMService:
    def __init__(self):
        self.client = gemini_client

    def _generate_fallback_actions(self, eval_res: CustomerEvaluationResult) -> List[str]:
        """
        Generates deterministic next-best-actions matching the number of signals
        when LLM is unavailable or unconfigured.
        """
        if not eval_res.signals:
            return [
                "Schedule routine periodic relationship check-in and explore facility renewal or enhancement opportunities."
            ]

        actions: List[str] = []
        timeframe = eval_res.recommended_action.timeframe if eval_res.recommended_action else "Immediate"
        primary_label = eval_res.recommended_action.label if eval_res.recommended_action else "Account Review"

        for sig in eval_res.signals:
            loan_ref = ""
            if sig.evidence and isinstance(sig.evidence, dict):
                loan_ref = sig.evidence.get("loan") or ""

            if sig.family == "REPAYMENT":
                target = f" on {loan_ref}" if loan_ref else ""
                actions.append(f"Execute immediate recovery outreach to resolve overdue repayment{target} ({timeframe}).")
            elif sig.family == "LOAN_HEALTH":
                target = f" on {loan_ref}" if loan_ref else ""
                actions.append(f"Conduct intensive loan restructuring and security collateral review{target} ({timeframe}).")
            elif sig.family == "SERVICE":
                actions.append(f"Engage operations and customer support to expedite resolution of open grievances ({timeframe}).")
            else:
                actions.append(f"Execute tactical relationship action: {primary_label} ({timeframe}).")

        return actions

    def get_quick_view_insight(self, eval_res: CustomerEvaluationResult) -> LLMInsight:
        """
        Generates structured LLM risk explanation bullets for Quick View drawer.
        The number of points generated is dynamically based on the number of signals.
        """
        signals_count = len(eval_res.signals)

        try:
            prompt = build_quick_view_prompt(eval_res)
            data = self.client.generate_json(prompt)

            if data and isinstance(data, dict):
                raw_reasons = data.get("risk_reasons")
                if isinstance(raw_reasons, list) and len(raw_reasons) > 0:
                    cleaned_reasons = [str(r).strip() for r in raw_reasons if str(r).strip()]
                    if cleaned_reasons:
                        return LLMInsight(
                            risk_reasons=cleaned_reasons,
                            recommended_actions=[],
                            signals_addressed=signals_count,
                            fallback_used=False,
                        )
        except Exception as exc:
            logger.warning(f"Error generating Quick View LLM insight for {eval_res.customer_id}: {exc}")

        # Deterministic Fallback
        if signals_count == 0:
            fallback_reasons = [
                "No active risk signals detected. All loan facilities are currently performing normally in good standing."
            ]
        else:
            fallback_reasons = [sig.summary for sig in eval_res.signals]

        return LLMInsight(
            risk_reasons=fallback_reasons,
            recommended_actions=[],
            signals_addressed=signals_count,
            fallback_used=True,
        )

    def get_profile_insight(self, eval_res: CustomerEvaluationResult) -> LLMInsight:
        """
        Generates structured LLM risk explanation and next-best-action bullets for Full Profile page.
        The number of points generated is dynamically based on the number of signals.
        """
        signals_count = len(eval_res.signals)

        try:
            prompt = build_profile_prompt(eval_res)
            data = self.client.generate_json(prompt)

            if data and isinstance(data, dict):
                raw_reasons = data.get("risk_reasons")
                raw_actions = data.get("recommended_actions")

                cleaned_reasons = (
                    [str(r).strip() for r in raw_reasons if str(r).strip()]
                    if isinstance(raw_reasons, list)
                    else []
                )
                cleaned_actions = (
                    [str(a).strip() for a in raw_actions if str(a).strip()]
                    if isinstance(raw_actions, list)
                    else []
                )

                if cleaned_reasons and cleaned_actions:
                    return LLMInsight(
                        risk_reasons=cleaned_reasons,
                        recommended_actions=cleaned_actions,
                        signals_addressed=signals_count,
                        fallback_used=False,
                    )
        except Exception as exc:
            logger.warning(f"Error generating Profile LLM insight for {eval_res.customer_id}: {exc}")

        # Deterministic Fallback
        if signals_count == 0:
            fallback_reasons = [
                "No active risk signals detected. All credit facilities are currently performing within agreed terms."
            ]
        else:
            fallback_reasons = [sig.summary for sig in eval_res.signals]

        fallback_actions = self._generate_fallback_actions(eval_res)

        return LLMInsight(
            risk_reasons=fallback_reasons,
            recommended_actions=fallback_actions,
            signals_addressed=signals_count,
            fallback_used=True,
        )


llm_service = LLMService()
