from fastapi import FastAPI, Response, status
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, customers, loans
from app.core.config import settings
from app.core.error_handlers import setup_exception_handlers
from app.db.session import check_db_connection
from app.integrations.frappe import frappe_client
from app.schemas.common import HealthCheckResponse, RootResponse

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Backend API for Faro Relationship Manager Copilot",
    version=settings.VERSION,
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Centralized Global Exception Handlers
setup_exception_handlers(app)

# Include API Routers
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(loans.router, prefix="/api", tags=["Loans", "Dashboard"])
app.include_router(customers.router, prefix="/api/customers", tags=["Customers", "Priority Queue"])


@app.get("/", tags=["Root"], response_model=RootResponse)
def read_root() -> RootResponse:
    return RootResponse(
        status="ok",
        message="Welcome to Faro API",
        service=settings.PROJECT_NAME,
        version=settings.VERSION,
    )


@app.get("/status", tags=["Health"], response_model=HealthCheckResponse)
def health_check(response: Response) -> HealthCheckResponse:
    db_status = check_db_connection()
    frappe_status = frappe_client.check_connection()
    is_healthy = db_status.get("connected", False) and frappe_status.get("connected", False)

    if not is_healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return HealthCheckResponse.model_validate({
        "status": "healthy" if is_healthy else "degraded",
        "service": settings.PROJECT_NAME,
        "environment": settings.ENVIRONMENT,
        "version": settings.VERSION,
        "database": db_status,
        "frappe": frappe_status,
    })
