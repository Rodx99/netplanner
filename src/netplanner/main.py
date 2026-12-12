"""Punto de entrada de la API."""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from netplanner import __version__
from netplanner.api.errores import registrar_manejadores
from netplanner.api.limite import LimiteDeCuerpo
from netplanner.api.rutas import config, router

MAXIMO_CUERPO_BYTES = 256 * 1024

_DESCRIPCION = """
Herramientas de diseño de redes basadas en el temario CCNA:

* **Subnetting:** análisis IPv4, planes VLSM y subdivisión IPv6.
* **Validación:** detección de redes solapadas.
* **Configuración Cisco IOS:** VLAN, router-on-a-stick, DHCP, OSPF y ACL, con advertencias de diseño.

Los datos mal formados responden **400** y los que no se pueden cumplir **422**, ambos como
`application/problem+json`.
"""


def crear_app() -> FastAPI:
    app = FastAPI(
        title="NetPlanner",
        version=__version__,
        description=_DESCRIPCION,
        contact={"name": "Rodrigo Robles"},
        license_info={"name": "MIT"},
    )
    registrar_manejadores(app)
    app.include_router(router)
    app.include_router(config)

    @app.get("/health", tags=["Estado"], summary="Comprueba que la API responde")
    def salud() -> dict[str, str]:
        return {"estado": "ok"}

    origenes = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
    if origenes:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origenes,
            allow_methods=["GET", "POST"],
            allow_headers=["Content-Type"],
        )
    app.add_middleware(LimiteDeCuerpo, maximo_bytes=MAXIMO_CUERPO_BYTES)
    return app


app = crear_app()
