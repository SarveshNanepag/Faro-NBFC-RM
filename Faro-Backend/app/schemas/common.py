"""
Common Pydantic Schemas for Faro NBFC Backend.
"""

from typing import Any, Dict, List, Optional, Union
from pydantic import BaseModel, ConfigDict


class ErrorResponse(BaseModel):
    """Standardized API error response format."""
    detail: Union[str, List[Any], Dict[str, Any]]
    error_code: Optional[str] = None


class ConnectionStatus(BaseModel):
    """Health check connectivity status payload."""
    connected: bool
    message: Optional[str] = None
    user: Optional[str] = None
    frappe_url: Optional[str] = None
    error: Optional[str] = None
    status_code: Optional[int] = None

    model_config = ConfigDict(extra="allow")


class HealthCheckResponse(BaseModel):
    """Status endpoint payload."""
    status: str
    service: str
    environment: str
    version: str
    database: ConnectionStatus
    frappe: ConnectionStatus


class RootResponse(BaseModel):
    """Root endpoint payload."""
    status: str
    message: str
    service: str
    version: str
