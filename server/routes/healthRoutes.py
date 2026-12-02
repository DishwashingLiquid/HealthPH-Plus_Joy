"""Process liveness and deployment readiness; no database writes or inference."""

import asyncio
import os

from fastapi import APIRouter
from fastapi.responses import JSONResponse
import httpx
from pydantic import BaseModel


router = APIRouter()


class LivenessResponse(BaseModel):
    status: str
    service: str


@router.get(
    "/live",
    response_model=LivenessResponse,
    summary="API process liveness",
    description="Confirms HTTP reachability only. Does not check MongoDB, model readiness, or environmental providers.",
)
def liveness():
    return {"status": "ok", "service": "HealthPH+ API"}


class ReadinessResponse(BaseModel):
    status: str
    service: str
    checks: dict[str, str]


async def database_ready():
    try:
        from config.database import db

        result = await asyncio.wait_for(asyncio.to_thread(db.command, "ping"), timeout=2)
        return "database", result.get("ok") == 1
    except Exception:
        return "database", False


@router.get(
    "/ready",
    response_model=ReadinessResponse,
    responses={503: {"description": "Database or a required model service is unavailable"}},
    summary="Database and model-service readiness",
    description="Checks MongoDB ping and all four model readiness routes without processing reports or changing data.",
)
async def readiness():
    async with httpx.AsyncClient(timeout=2, trust_env=False, follow_redirects=False) as client:
        async def model_ready(name, variable, default):
            try:
                origin = os.getenv(variable, default).rstrip("/")
                response = await client.get(f"{origin}/health/ready")
                response.raise_for_status()
                return name, response.json().get("status") == "ready"
            except Exception:
                return name, False

        results = await asyncio.gather(
            database_ready(),
            model_ready("language", "HEALTHPH_LANGUAGE_URL", "http://127.0.0.1:8001"),
            model_ready("disease", "HEALTHPH_DISEASE_URL", "http://127.0.0.1:8002"),
            model_ready("sentiment", "HEALTHPH_SENTIMENT_URL", "http://127.0.0.1:8003"),
            model_ready("forecasting", "HEALTHPH_FORECAST_URL", "http://127.0.0.1:8005"),
        )
    ready = all(available for _, available in results)
    body = {
        "status": "ready" if ready else "unavailable",
        "service": "HealthPH+ API",
        "checks": {name: "ready" if available else "unavailable" for name, available in results},
    }
    return body if ready else JSONResponse(status_code=503, content=body)
