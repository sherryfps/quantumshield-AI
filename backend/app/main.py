import logging

import torch
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api.routes import router
from app.core.config import MAX_UPLOAD, ORIGINS
from app.services.workspace import Workspace

logger = logging.getLogger(__name__)


def error_payload(message, issues=None):
    return {"error": {"message": message, "issues": issues or []}}


class BodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return
        body = bytearray()
        while True:
            event = await receive()
            if event["type"] == "http.disconnect":
                return
            chunk = event.get("body", b"")
            if len(body) + len(chunk) > MAX_UPLOAD + 16 * 1024:
                await JSONResponse(error_payload("Request body exceeds the size limit."), 413)(scope, receive, send)
                return
            body.extend(chunk)
            if not event.get("more_body", False):
                break

        sent = False

        async def bounded_receive():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, bounded_receive, send)


def create_app(local: Workspace | None = None) -> FastAPI:
    torch.set_num_threads(2)
    app = FastAPI(title="QuantumShield AI API", version="1.0.0", description="Local hybrid intrusion detection research API.")
    app.state.workspace = local or Workspace()
    app.add_middleware(BodyLimit)
    app.add_middleware(
        CORSMiddleware, allow_origins=ORIGINS, allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"], max_age=600,
    )

    @app.exception_handler(HTTPException)
    async def http_error(_request: Request, error: HTTPException):
        return JSONResponse(error_payload(error.detail), error.status_code, headers=error.headers)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, error: RequestValidationError):
        issues = [{"field": ".".join(map(str, item["loc"])), "message": item["msg"]} for item in error.errors()]
        return JSONResponse(error_payload("Request validation failed.", issues), 422)

    @app.exception_handler(Exception)
    async def unexpected_error(_request: Request, error: Exception):
        logger.exception("Request failed.", exc_info=error)
        return JSONResponse(error_payload("The local service could not complete the request."), 500)

    app.include_router(router)
    return app


app = create_app()
