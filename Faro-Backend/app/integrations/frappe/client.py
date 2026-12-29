import json
import logging
from typing import Any, Dict, List, Optional
import httpx

from app.core.config import settings
from app.core.exceptions import (
    EntityNotFoundError,
    FrappeConnectionError,
    FrappeIntegrationError,
    FrappeTimeoutError,
)

logger = logging.getLogger("faro.frappe")


class FrappeClient:
    def __init__(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        api_secret: Optional[str] = None,
    ):
        self.base_url: str = (base_url or settings.FRAPPE_URL or "").rstrip("/")
        self.api_key: Optional[str] = api_key or settings.FRAPPE_API_KEY
        self.api_secret: Optional[str] = api_secret or settings.FRAPPE_API_SECRET

    @property
    def headers(self) -> Dict[str, str]:
        headers = {"Accept": "application/json"}
        if self.api_key and self.api_secret:
            headers["Authorization"] = f"token {self.api_key}:{self.api_secret}"
        return headers

    def check_connection(self) -> Dict[str, Any]:
        """Verify connection to Frappe site for health check monitoring."""
        if not self.base_url:
            return {"connected": False, "error": "FRAPPE_URL is not configured"}
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.get(
                    f"{self.base_url}/api/method/frappe.auth.get_logged_user",
                    headers=self.headers,
                )
                if res.status_code == 200:
                    data = res.json()
                    return {
                        "connected": True,
                        "user": data.get("message"),
                        "frappe_url": self.base_url,
                    }
                return {
                    "connected": False,
                    "status_code": res.status_code,
                    "error": res.text,
                }
        except Exception as e:
            return {"connected": False, "error": str(e)}

    def get_list(
        self,
        doctype: str,
        fields: Optional[List[str]] = None,
        filters: Optional[Dict[str, Any]] = None,
        limit_page_length: int = 50,
        order_by: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Fetch list of documents from Frappe with comprehensive error mapping."""
        if not self.base_url:
            raise FrappeConnectionError(
                detail="Frappe integration URL is not configured",
                internal_detail="settings.FRAPPE_URL is empty or None",
            )

        params: Dict[str, Any] = {
            "limit_page_length": limit_page_length,
        }
        if fields:
            params["fields"] = json.dumps(fields)
        if filters:
            params["filters"] = json.dumps(filters)
        if order_by:
            params["order_by"] = order_by

        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.get(
                    f"{self.base_url}/api/resource/{doctype}",
                    headers=self.headers,
                    params=params,
                )
                if res.status_code in (401, 403):
                    raise FrappeIntegrationError(
                        detail="Frappe integration authentication error",
                        status_code=502,
                        internal_detail=f"HTTP {res.status_code} on doctype {doctype}: {res.text}",
                    )
                if res.status_code == 404:
                    raise EntityNotFoundError(
                        detail=f"Doctype '{doctype}' not found in Frappe",
                        entity_name=doctype,
                    )
                res.raise_for_status()
                data = res.json()
                return data.get("data", [])
        except (EntityNotFoundError, FrappeIntegrationError, FrappeConnectionError, FrappeTimeoutError):
            raise
        except httpx.TimeoutException as exc:
            raise FrappeTimeoutError(
                detail="Frappe request timed out",
                internal_detail=f"Timeout getting list for doctype {doctype}: {str(exc)}",
            ) from exc
        except httpx.ConnectError as exc:
            raise FrappeConnectionError(
                detail="Unable to connect to Frappe NBFC core",
                internal_detail=f"Connection error for doctype {doctype}: {str(exc)}",
            ) from exc
        except httpx.HTTPStatusError as exc:
            raise FrappeIntegrationError(
                detail=f"Frappe integration error ({exc.response.status_code})",
                status_code=502,
                internal_detail=f"HTTP {exc.response.status_code} for doctype {doctype}: {exc.response.text}",
            ) from exc
        except httpx.RequestError as exc:
            raise FrappeIntegrationError(
                detail="Frappe network request failed",
                status_code=502,
                internal_detail=f"Request error for doctype {doctype}: {str(exc)}",
            ) from exc

    def get_doc(self, doctype: str, name: str) -> Dict[str, Any]:
        """Fetch a single document from Frappe with entity-not-found translation."""
        if not self.base_url:
            raise FrappeConnectionError(
                detail="Frappe integration URL is not configured",
                internal_detail="settings.FRAPPE_URL is empty or None",
            )

        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.get(
                    f"{self.base_url}/api/resource/{doctype}/{name}",
                    headers=self.headers,
                )
                if res.status_code == 404:
                    raise EntityNotFoundError(
                        detail=f"{doctype} '{name}' not found",
                        entity_name=doctype,
                        entity_id=name,
                    )
                if res.status_code in (401, 403):
                    raise FrappeIntegrationError(
                        detail="Frappe integration authentication error",
                        status_code=502,
                        internal_detail=f"HTTP {res.status_code} on {doctype}/{name}: {res.text}",
                    )
                res.raise_for_status()
                data = res.json()
                return data.get("data", {})
        except (EntityNotFoundError, FrappeIntegrationError, FrappeConnectionError, FrappeTimeoutError):
            raise
        except httpx.TimeoutException as exc:
            raise FrappeTimeoutError(
                detail="Frappe request timed out",
                internal_detail=f"Timeout getting doc {doctype}/{name}: {str(exc)}",
            ) from exc
        except httpx.ConnectError as exc:
            raise FrappeConnectionError(
                detail="Unable to connect to Frappe NBFC core",
                internal_detail=f"Connection error for doc {doctype}/{name}: {str(exc)}",
            ) from exc
        except httpx.HTTPStatusError as exc:
            raise FrappeIntegrationError(
                detail=f"Frappe integration error ({exc.response.status_code})",
                status_code=502,
                internal_detail=f"HTTP {exc.response.status_code} for doc {doctype}/{name}: {exc.response.text}",
            ) from exc
        except httpx.RequestError as exc:
            raise FrappeIntegrationError(
                detail="Frappe network request failed",
                status_code=502,
                internal_detail=f"Request error for doc {doctype}/{name}: {str(exc)}",
            ) from exc


frappe_client = FrappeClient()
