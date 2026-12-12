"""Errores como application/problem+json (RFC 9457)."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from netplanner.dominio.errores import EntradaInvalida, ErrorDeDominio

_TIPO = "application/problem+json"


def problema(estado: int, titulo: str, detalle: str, **extra: object) -> JSONResponse:
    cuerpo = {"title": titulo, "status": estado, "detail": detalle, **extra}
    return JSONResponse(cuerpo, status_code=estado, media_type=_TIPO)


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validacion(_: Request, e: RequestValidationError) -> JSONResponse:
        errores = [
            {"campo": ".".join(map(str, err["loc"][1:])) or "cuerpo", "mensaje": err["msg"]}
            for err in e.errors()
        ]
        return problema(400, "Datos inválidos", "Revisa los campos indicados.", errores=errores)

    @app.exception_handler(EntradaInvalida)
    async def entrada_invalida(_: Request, e: EntradaInvalida) -> JSONResponse:
        return problema(400, "Datos inválidos", str(e))

    @app.exception_handler(ErrorDeDominio)
    async def regla(_: Request, e: ErrorDeDominio) -> JSONResponse:
        return problema(422, "No se puede cumplir", str(e))
