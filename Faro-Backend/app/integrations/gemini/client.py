import json
import logging
from typing import Any, Dict, Optional
from google import genai
from google.genai import types

from app.core.config import settings

logger = logging.getLogger("faro.gemini")


class GeminiClient:
    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: Optional[int] = None,
    ):
        self.api_key: Optional[str] = api_key or settings.GEMINI_API_KEY
        self.model: str = model or settings.GEMINI_MODEL or "gemini-flash-lite-latest"
        self.timeout_seconds: int = timeout_seconds or settings.GEMINI_TIMEOUT_SECONDS or 15
        self._client: Optional[genai.Client] = None

    @property
    def client(self) -> Optional[genai.Client]:
        if self._client is None and self.api_key:
            try:
                self._client = genai.Client(api_key=self.api_key)
            except Exception as e:
                logger.error(f"Failed to initialize Gemini Client: {e}")
                self._client = None
        return self._client

    def check_connection(self) -> Dict[str, Any]:
        """Verify Gemini API configuration and availability."""
        if not self.api_key:
            return {"connected": False, "error": "GEMINI_API_KEY is not configured"}
        if not self.client:
            return {"connected": False, "error": "Gemini client could not be initialized"}
        try:
            resp = self.client.models.generate_content(
                model=self.model,
                contents="ping",
                config=types.GenerateContentConfig(
                    max_output_tokens=5,
                    temperature=0.0,
                ),
            )
            return {
                "connected": True,
                "model": self.model,
                "status": "ready",
            }
        except Exception as e:
            logger.warning(f"Gemini connection check failed: {e}")
            return {"connected": False, "model": self.model, "error": str(e)}

    def generate_json(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Sends prompt to Gemini and parses the structured JSON response.
        Returns parsed dict on success, or None on error/timeout/fallback.
        """
        if not self.api_key or not self.client:
            logger.warning("Gemini API key is not configured or client initialization failed")
            return None

        models_to_try = [self.model]
        for fallback_m in ["gemini-3.8-flash", "gemini-3.5-flash-lite"]:
            if fallback_m not in models_to_try:
                models_to_try.append(fallback_m)

        last_error = None
        for target_model in models_to_try:
            try:
                config_params: Dict[str, Any] = {
                    "response_mime_type": "application/json",
                    "temperature": 0.2,
                }
                if system_instruction:
                    config_params["system_instruction"] = system_instruction

                response = self.client.models.generate_content(
                    model=target_model,
                    contents=prompt,
                    config=types.GenerateContentConfig(**config_params),
                )

                if not response or not response.text:
                    logger.warning(f"Gemini model {target_model} returned empty response text")
                    continue

                raw_text = response.text.strip()
                # Clean possible markdown fence if present
                if raw_text.startswith("```json"):
                    raw_text = raw_text[7:]
                elif raw_text.startswith("```"):
                    raw_text = raw_text[3:]
                if raw_text.endswith("```"):
                    raw_text = raw_text[:-3]
                raw_text = raw_text.strip()

                parsed = json.loads(raw_text)
                if isinstance(parsed, dict):
                    return parsed
                logger.warning(f"Gemini response did not parse as a JSON dictionary: {parsed}")
                return None

            except Exception as e:
                last_error = e
                logger.warning(f"Gemini generate_json call failed for model {target_model}: {e}")

        logger.warning(f"All Gemini models exhausted. Final error: {last_error}")
        return None


gemini_client = GeminiClient()
