from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Faro API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://localhost:5174"]

    # Auth
    SECRET_KEY: str = "80ce0e50403fceda9a3796a0fdcff6afdba0b7c4c0f1ccc41b0f6a04b203b031"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Database Configuration (PostgreSQL - for Faro application data)
    # Will be configured and connected in a future phase
    DATABASE_URL: Optional[str] = None

    # Frappe Integration (External system of record)
    # Will be configured and connected in a future phase
    FRAPPE_URL: Optional[str] = None
    FRAPPE_API_KEY: Optional[str] = None
    FRAPPE_API_SECRET: Optional[str] = None

    # Gemini LLM Integration
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-flash-lite-latest"
    GEMINI_TIMEOUT_SECONDS: int = 15

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
