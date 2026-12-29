"""
Centralized Global Exception Handlers for Faro NBFC Backend.

Ensures:
1. All uncaught and custom exceptions return structured, predictable error responses.
2. Existing API contracts, status codes, and error keys ('detail') are preserved.
3. Sensitive internal details (DB credentials, stack traces, schema details) are logged
   securely on the server and never leaked to external API clients.
"""

import logging
from typing import Any, Dict
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy.exc import SQLAlchemyError
import httpx

from app.core.exceptions import FaroException

logger = logging.getLogger("faro.errors")


def create_error_response(
    status_code: int,
    detail: Any,
    error_code: str,
    extra: Any = None,
) -> JSONResponse:
    """Helper to build consistent error JSON responses matching frontend expectations."""
    content: Dict[str, Any] = {
        "detail": detail,
        "error_code": error_code,
    }
    if extra and isinstance(extra, dict):
        # Include non-sensitive extra metadata if present
        for k, v in extra.items():
            if k not in content and not k.startswith("_"):
                content[k] = v

    return JSONResponse(status_code=status_code, content=content)


def setup_exception_handlers(app: FastAPI) -> None:
    """Registers all centralized global exception handlers with the FastAPI application."""

    @app.exception_handler(FaroException)
    async def faro_exception_handler(request: Request, exc: FaroException) -> JSONResponse:
        # Log at appropriate level with internal details kept server-side
        log_message = (
            f"FaroException [{exc.error_code}] on {request.method} {request.url.path}: "
            f"{exc.detail}"
        )
        if exc.internal_detail:
            log_message += f" | Internal: {exc.internal_detail}"

        if exc.status_code >= 500:
            logger.error(log_message, exc_info=True)
        else:
            logger.warning(log_message)

        return create_error_response(
            status_code=exc.status_code,
            detail=exc.detail,
            error_code=exc.error_code,
            extra=exc.extra,
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        logger.info(
            f"HTTPException [{exc.status_code}] on {request.method} {request.url.path}: {exc.detail}"
        )
        return create_error_response(
            status_code=exc.status_code,
            detail=exc.detail,
            error_code="HTTP_ERROR",
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        logger.warning(
            f"RequestValidationError on {request.method} {request.url.path}: {exc.errors()}"
        )
        return create_error_response(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors(),
            error_code="VALIDATION_ERROR",
        )

    @app.exception_handler(SQLAlchemyError)
    async def sqlalchemy_exception_handler(
        request: Request, exc: SQLAlchemyError
    ) -> JSONResponse:
        # Crucial security control: Never leak raw database queries, schema, or error messages
        logger.error(
            f"Database SQLAlchemyError on {request.method} {request.url.path}: {str(exc)}",
            exc_info=True,
        )
        return create_error_response(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="A database error occurred. Please try again later.",
            error_code="DATABASE_ERROR",
        )

    @app.exception_handler(httpx.HTTPError)
    async def httpx_exception_handler(request: Request, exc: httpx.HTTPError) -> JSONResponse:
        # Catches unhandled httpx network/timeout/status errors from external calls
        logger.error(
            f"HTTPX Integration error on {request.method} {request.url.path}: {str(exc)}",
            exc_info=True,
        )
        return create_error_response(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="External integration service error",
            error_code="EXTERNAL_INTEGRATION_ERROR",
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        # Catch-all to prevent unhandled Python exceptions from exposing tracebacks
        logger.exception(
            f"Unhandled server exception on {request.method} {request.url.path}: {str(exc)}"
        )
        return create_error_response(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected internal server error occurred.",
            error_code="INTERNAL_SERVER_ERROR",
        )
