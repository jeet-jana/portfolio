from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    environment: str = "development"  # "production" turns on strict checks
    database_url: str = f"sqlite:///{BACKEND_DIR / 'portfolio.db'}"

    admin_username: str = "admin"
    admin_initial_password: str = ""  # only read while no admin account exists

    session_hours: int = 8
    session_idle_minutes: int = 60
    cookie_secure: bool | None = None  # defaults to True in production
    cookie_samesite: str = "lax"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # Number of reverse proxies that append to X-Forwarded-For in front of the app.
    trusted_proxy_hops: int = 0

    storage_backend: str = "local"  # "local" or "s3"
    upload_dir: str = str(BACKEND_DIR / "uploads")
    max_upload_mb: int = 8

    s3_bucket: str = ""
    s3_region: str = ""
    s3_endpoint_url: str = ""  # set for Cloudflare R2, Supabase, MinIO ...
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_public_base_url: str = ""  # public URL prefix of the bucket

    contact_limit_per_hour: int = 5
    login_limit_per_15_min: int = 5

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def secure_cookie(self) -> bool:
        return self.is_production if self.cookie_secure is None else self.cookie_secure

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    def validate_for_production(self) -> None:
        if not self.is_production:
            return
        problems = []
        if self.sqlalchemy_url.startswith("sqlite"):
            problems.append("DATABASE_URL must point to PostgreSQL")
        if self.storage_backend != "s3":
            problems.append("STORAGE_BACKEND must be 's3' (local files are not persistent)")
        if "*" in self.origins:
            problems.append("CORS_ORIGINS cannot contain '*'")
        if not self.secure_cookie:
            problems.append("COOKIE_SECURE cannot be false")
        if problems:
            raise RuntimeError("Unsafe production configuration: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
