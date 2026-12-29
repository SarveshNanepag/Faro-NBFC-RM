"""
Custom Exception Hierarchy for Faro NBFC Backend.

Provides structured, domain-specific exceptions categorized into:
1. Application / Domain errors
2. Validation errors
3. Database errors (sanitized for client security)
4. External Integration errors (e.g., Frappe NBFC Core)
"""

from typing import Any, Dict, List, Optional


class FaroException(Exception):
    """Base exception for all Faro backend errors."""

    def __init__(
        self,
        detail: str = "An internal error occurred",
        status_code: int = 500,
        error_code: str = "INTERNAL_SERVER_ERROR",
        internal_detail: Optional[str] = None,
        extra: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code
        self.error_code = error_code
        self.internal_detail = internal_detail
        self.extra = extra or {}


# ─────────────────────────────────────────────────────────────
# 1. APPLICATION & DOMAIN EXCEPTIONS
# ─────────────────────────────────────────────────────────────

class ApplicationError(FaroException):
    """Base class for application and domain business logic errors."""

    def __init__(
        self,
        detail: str = "Application operation failed",
        status_code: int = 400,
        error_code: str = "APPLICATION_ERROR",
        internal_detail: Optional[str] = None,
        extra: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
            internal_detail=internal_detail,
            extra=extra,
        )


class EntityNotFoundError(ApplicationError):
    """Raised when a requested resource or entity is not found."""

    def __init__(
        self,
        detail: str = "Resource not found",
        entity_name: Optional[str] = None,
        entity_id: Optional[str] = None,
        error_code: str = "NOT_FOUND",
    ):
        extra: Dict[str, Any] = {}
        if entity_name:
            extra["entity_name"] = entity_name
        if entity_id:
            extra["entity_id"] = entity_id
        super().__init__(
            detail=detail,
            status_code=404,
            error_code=error_code,
            extra=extra,
        )


class AuthenticationError(ApplicationError):
    """Raised when authentication credentials are invalid or missing."""

    def __init__(
        self,
        detail: str = "Incorrect email or password",
        status_code: int = 400,
        error_code: str = "AUTHENTICATION_FAILED",
    ):
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
        )


class PermissionDeniedError(ApplicationError):
    """Raised when authorization or token validation fails."""

    def __init__(
        self,
        detail: str = "Could not validate credentials",
        status_code: int = 403,
        error_code: str = "PERMISSION_DENIED",
    ):
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
        )


class DuplicateResourceError(ApplicationError):
    """Raised when a resource being created already exists."""

    def __init__(
        self,
        detail: str = "Resource already exists",
        error_code: str = "DUPLICATE_RESOURCE",
    ):
        super().__init__(
            detail=detail,
            status_code=400,
            error_code=error_code,
        )


# ─────────────────────────────────────────────────────────────
# 2. VALIDATION EXCEPTIONS
# ─────────────────────────────────────────────────────────────

class ValidationError(FaroException):
    """Base exception for input or business rule validation failures."""

    def __init__(
        self,
        detail: str = "Validation failed",
        status_code: int = 422,
        error_code: str = "VALIDATION_ERROR",
        errors: Optional[List[Dict[str, Any]]] = None,
    ):
        extra = {"errors": errors} if errors else {}
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
            extra=extra,
        )


class InvalidParameterError(ValidationError):
    """Raised when query parameters or input arguments are out of range or malformed."""

    def __init__(
        self,
        detail: str = "Invalid request parameter",
        parameter_name: Optional[str] = None,
        error_code: str = "INVALID_PARAMETER",
    ):
        extra = {"parameter": parameter_name} if parameter_name else {}
        super().__init__(
            detail=detail,
            status_code=400,
            error_code=error_code,
            errors=[extra] if extra else None,
        )


# ─────────────────────────────────────────────────────────────
# 3. DATABASE EXCEPTIONS
# ─────────────────────────────────────────────────────────────

class DatabaseError(FaroException):
    """
    Base exception for internal database operations.
    Keeps internal SQL and connection details confidential from client responses.
    """

    def __init__(
        self,
        detail: str = "A database error occurred. Please try again later.",
        status_code: int = 500,
        error_code: str = "DATABASE_ERROR",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
            internal_detail=internal_detail,
        )


class DatabaseConnectionError(DatabaseError):
    """Raised when connection to PostgreSQL fails or is unconfigured."""

    def __init__(
        self,
        detail: str = "Database connection unavailable",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=503,
            error_code="DATABASE_CONNECTION_ERROR",
            internal_detail=internal_detail,
        )


class DataIntegrityError(DatabaseError):
    """Raised on database constraint, foreign key, or uniqueness violations."""

    def __init__(
        self,
        detail: str = "Database constraint violation",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=409,
            error_code="DATA_INTEGRITY_ERROR",
            internal_detail=internal_detail,
        )


# ─────────────────────────────────────────────────────────────
# 4. EXTERNAL INTEGRATION EXCEPTIONS
# ─────────────────────────────────────────────────────────────

class ExternalIntegrationError(FaroException):
    """Base exception for third-party or external integration failures."""

    def __init__(
        self,
        detail: str = "External integration error",
        status_code: int = 502,
        error_code: str = "EXTERNAL_INTEGRATION_ERROR",
        service_name: str = "External Service",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
            internal_detail=internal_detail,
            extra={"service": service_name},
        )
        self.service_name = service_name


class FrappeIntegrationError(ExternalIntegrationError):
    """Raised when the Frappe NBFC Core API returns an error or unexpected status."""

    def __init__(
        self,
        detail: str = "Frappe integration error",
        status_code: int = 502,
        error_code: str = "FRAPPE_INTEGRATION_ERROR",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=status_code,
            error_code=error_code,
            service_name="Frappe NBFC",
            internal_detail=internal_detail,
        )


class FrappeConnectionError(FrappeIntegrationError):
    """Raised when the Frappe server cannot be reached."""

    def __init__(
        self,
        detail: str = "Unable to connect to Frappe NBFC core",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=503,
            error_code="FRAPPE_CONNECTION_ERROR",
            internal_detail=internal_detail,
        )


class FrappeTimeoutError(FrappeIntegrationError):
    """Raised when a request to Frappe times out."""

    def __init__(
        self,
        detail: str = "Frappe request timed out",
        internal_detail: Optional[str] = None,
    ):
        super().__init__(
            detail=detail,
            status_code=504,
            error_code="FRAPPE_TIMEOUT_ERROR",
            internal_detail=internal_detail,
        )
