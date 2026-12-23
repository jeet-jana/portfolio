import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException

log = logging.getLogger("portfolio")


def register_exception_handlers(app: FastAPI) -> None:
    """Every error has the shape {"detail": str, "errors": {field: message}}."""

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        return JSONResponse({"detail": exc.detail}, exc.status_code, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        errors = {}
        for err in exc.errors():
            field = ".".join(str(p) for p in err["loc"] if p != "body") or "request"
            errors.setdefault(field, err["msg"].removeprefix("Value error, "))
        return JSONResponse({"detail": "Please check the highlighted fields.", "errors": errors}, 422)

    @app.exception_handler(SQLAlchemyError)
    async def database_error(_: Request, exc: SQLAlchemyError):
        log.error("Database error", exc_info=exc)
        return JSONResponse({"detail": "The database could not complete the request."}, 503)

    @app.exception_handler(Exception)
    async def unexpected_error(_: Request, exc: Exception):
        log.error("Unhandled error", exc_info=exc)
        return JSONResponse({"detail": "Something went wrong on the server."}, 500)
