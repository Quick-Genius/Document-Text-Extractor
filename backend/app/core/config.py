from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator, model_validator
from typing import List, Union, Optional, Any
import os
import json
from pathlib import Path
from dotenv import load_dotenv

# Load .env file at module import time
env_file = Path(__file__).parent.parent.parent / ".env"
if env_file.exists():
    load_dotenv(env_file)

class Settings(BaseSettings):
    # Application
    DEBUG: bool = False
    APP_NAME: str = "Document Processing API"
    API_V1_PREFIX: str = "/api/v1"
    FRONTEND_URL: str = "http://localhost:5174"
    
    # CORS
    # Accepts comma-separated string or JSON-style list
    CORS_ORIGINS: Any = ["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"]
    
    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Any) -> List[str]:
        if isinstance(v, str):
            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return v
    
    # Database - Neon supports both pooled and direct connections
    # DATABASE_URL can be either:
    # - Pooled (pgBouncer): postgresql://user:pass@....-pooler.neon.tech/dbname
    # - Direct: postgresql://user:pass@....neon.tech/dbname
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/docproc"
    DATABASE_URL_POOLED: Optional[str] = None  # Neon pooled connection (for serverless/frequent connections)
    DATABASE_URL_DIRECT: Optional[str] = None  # Neon direct connection (for long-running processes)
    
    # Redis
    REDIS_URL: Optional[str] = None
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0
    REDIS_PASSWORD: Optional[str] = None
    
    # RabbitMQ
    RABBITMQ_URL: Optional[str] = None
    RABBITMQ_HOST: str = "localhost"
    RABBITMQ_PORT: int = 5672
    RABBITMQ_USER: str = "guest"
    RABBITMQ_PASSWORD: str = "guest"
    RABBITMQ_VHOST: str = "/"
    
    # Celery
    CELERY_BROKER_URL: Optional[str] = None
    CELERY_RESULT_BACKEND: Optional[str] = None
    
    @model_validator(mode='after')
    def assemble_worker_urls(self) -> 'Settings':
        # Construct RabbitMQ URL if not provided
        rabbitmq_url = self.RABBITMQ_URL
        if not rabbitmq_url:
            rabbitmq_url = (
                f"amqp://{self.RABBITMQ_USER}:{self.RABBITMQ_PASSWORD}"
                f"@{self.RABBITMQ_HOST}:{self.RABBITMQ_PORT}/{self.RABBITMQ_VHOST}"
            )
        
        # Construct Redis URL if not provided
        redis_base_url = self.REDIS_URL
        if not redis_base_url:
            if self.REDIS_PASSWORD:
                redis_base_url = f"redis://:{self.REDIS_PASSWORD}@{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"
            else:
                redis_base_url = f"redis://{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"
        
        # Set CELERY_BROKER_URL to RabbitMQ and CELERY_RESULT_BACKEND to Redis
        if not self.CELERY_BROKER_URL:
            self.CELERY_BROKER_URL = rabbitmq_url
        if not self.CELERY_RESULT_BACKEND:
            self.CELERY_RESULT_BACKEND = redis_base_url
        
        # Neon DB URL selection: prefer pooled for serverless, direct for long-running
        # Default to DATABASE_URL, but allow override via environment-specific URLs
        if self.DATABASE_URL_POOLED:
            self.DATABASE_URL = self.DATABASE_URL_POOLED
        elif self.DATABASE_URL_DIRECT:
            self.DATABASE_URL = self.DATABASE_URL_DIRECT

        # When running inside a Docker container with a localhost DATABASE_URL,
        # route to host.docker.internal so host-mapped Postgres stays reachable.
        if self.DATABASE_URL and Path("/.dockerenv").exists():
            self.DATABASE_URL = (
                self.DATABASE_URL
                .replace("@localhost:", "@host.docker.internal:")
                .replace("@127.0.0.1:", "@host.docker.internal:")
            )

        # Keep os.environ["DATABASE_URL"] in sync so Prisma Python reads the resolved URL
        if self.DATABASE_URL:
            os.environ["DATABASE_URL"] = self.DATABASE_URL
        
        return self

    # Clerk Authentication
    CLERK_SECRET_KEY: str = ""
    CLERK_FRONTEND_API: str = ""
    
    # File Storage
    STORAGE_TYPE: str = "local"  # "local" or "cloudinary"
    LOCAL_STORAGE_PATH: str = "./storage"
    
    # Cloudinary (if STORAGE_TYPE = "cloudinary")
    CLOUDINARY_URL: Optional[str] = None
    CLOUDINARY_CLOUD_NAME: Optional[str] = None
    CLOUDINARY_API_KEY: Optional[str] = None
    CLOUDINARY_API_SECRET: Optional[str] = None
    CLOUDINARY_FOLDER: str = "docflow"
    
    # File Upload Limits
    MAX_UPLOAD_SIZE: int = 50 * 1024 * 1024  # 50MB
    MAX_FILES_PER_UPLOAD: int = 10
    
    # Processing
    TASK_TIMEOUT: int = 1800  # 30 minutes
    MAX_RETRIES: int = 3

    # Groq AI Models
    GROQ_API_KEY: Optional[str] = None
    GROQ_TEXT_MODEL: str = "openai/gpt-oss-120b"
    GROQ_VISION_MODEL: str = "qwen/qwen3.8-27b"
    GROQ_VISION_MAX_PAGES: int = 0
    
    # Concurrency Controls
    MAX_CONCURRENT_JOBS: int = 4  # Max documents actively processing simultaneously
    SLOT_LEASE_TTL: int = 180  # Seconds before an unrefreshed worker slot lease expires
    PRISMA_POOL_TIMEOUT: int = 30
    PRISMA_OPERATION_TIMEOUT: int = 10
    BATCH_UPLOAD_MAX_QUEUE_DEPTH: int = 50

    @field_validator("MAX_CONCURRENT_JOBS")
    @classmethod
    def validate_max_concurrent_jobs(cls, v: int) -> int:
        if v < 1 or v > 32:
            raise ValueError("MAX_CONCURRENT_JOBS must be between 1 and 32")
        return v

    # Scheduler Configuration (stuck-document recovery sweep)
    SCHEDULER_HEALTH_CHECK_INTERVAL: int = 15  # Seconds between recovery sweeps
    SCHEDULER_STUCK_THRESHOLD: int = 300  # Seconds before document considered stuck (5 minutes)

    @field_validator("SCHEDULER_HEALTH_CHECK_INTERVAL")
    @classmethod
    def validate_health_check_interval(cls, v: int) -> int:
        if v < 5 or v > 300:
            raise ValueError("SCHEDULER_HEALTH_CHECK_INTERVAL must be between 5 and 300 seconds")
        return v

    @field_validator("SCHEDULER_STUCK_THRESHOLD")
    @classmethod
    def validate_stuck_threshold(cls, v: int) -> int:
        if v < 60:
            raise ValueError("SCHEDULER_STUCK_THRESHOLD must be at least 60 seconds")
        return v

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore"
    )

settings = Settings()
