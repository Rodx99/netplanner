"""Cuerpos de petición y respuesta que no salen directamente del dominio."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from netplanner.dominio.ipv6 import LIMITE_SUBREDES
from netplanner.dominio.solapamiento import Solapamiento
from netplanner.ios.modelos import NombreIos

Red = Annotated[str, StringConstraints(max_length=50)]


class Peticion(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class RequerimientoHosts(Peticion):
    nombre: NombreIos
    hosts: int = Field(ge=1, le=2**31)


class VlsmRequest(Peticion):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "red": "192.168.10.0/24",
                    "requerimientos": [
                        {"nombre": "TI", "hosts": 100},
                        {"nombre": "Ventas", "hosts": 50},
                        {"nombre": "Gerencia", "hosts": 20},
                        {"nombre": "Enlace-R1-R2", "hosts": 2},
                    ],
                }
            ]
        }
    )

    red: Red
    requerimientos: list[RequerimientoHosts] = Field(min_length=1, max_length=256)


class Ipv6Request(Peticion):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [{"prefijo": "2001:db8:acad::/48", "nuevo_prefijo": 64, "cantidad": 4}]
        }
    )

    prefijo: Red
    nuevo_prefijo: int = Field(ge=1, le=128)
    cantidad: int | None = Field(
        default=None,
        ge=1,
        le=LIMITE_SUBREDES,
        description=f"Cuántas subredes listar (máximo {LIMITE_SUBREDES}).",
    )


class SolapamientoRequest(Peticion):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"redes": ["10.0.0.0/24", "10.0.0.128/25", "192.168.1.0/24"]}]}
    )

    redes: list[Red] = Field(min_length=1, max_length=500)


class SolapamientoResponse(BaseModel):
    solapan: bool
    pares: list[Solapamiento]
