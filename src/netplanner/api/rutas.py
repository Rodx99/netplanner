"""Endpoints de la API v1."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query
from fastapi.responses import PlainTextResponse

from netplanner.api.esquemas import (
    Ipv6Request,
    SolapamientoRequest,
    SolapamientoResponse,
    VlsmRequest,
)
from netplanner.dominio.ipv4 import InfoSubred, analizar_subred
from netplanner.dominio.ipv6 import PlanIpv6, subdividir_ipv6
from netplanner.dominio.solapamiento import buscar_solapamientos
from netplanner.dominio.vlsm import PlanVlsm, Requerimiento, planificar_vlsm
from netplanner.ios import generador as gen
from netplanner.ios import modelos as m
from netplanner.ios.render import ConfigGenerada

router = APIRouter(prefix="/api/v1")

Formato = Annotated[
    Literal["json", "texto"],
    Query(
        description="'texto' devuelve solo la configuración en text/plain, lista para pegar en la consola."
    ),
]
_RESPUESTA_CONFIG: dict[int | str, dict[str, object]] = {
    200: {
        "content": {"text/plain": {"example": "! Generado por NetPlanner\nconfigure terminal\n...\nend\n"}}
    },
    400: {"description": "Datos inválidos"},
    422: {"description": "La configuración no es coherente"},
}


@router.get("/subnet", tags=["Subnetting"], summary="Analiza una subred IPv4")
def subred(cidr: Annotated[str, Query(max_length=50, examples=["192.168.1.0/26"])]) -> InfoSubred:
    """Red, broadcast, máscara, wildcard, rango de hosts, clase y si es privada."""
    return analizar_subred(cidr)


@router.post("/vlsm", tags=["Subnetting"], summary="Plan VLSM")
def vlsm(peticion: VlsmRequest) -> PlanVlsm:
    """Reparte la red entre los requerimientos, de la subred más grande a la más chica, sin huecos."""
    requerimientos = [Requerimiento(r.nombre, r.hosts) for r in peticion.requerimientos]
    return planificar_vlsm(peticion.red, requerimientos)


@router.post("/ipv6/subnet", tags=["Subnetting"], summary="Subdivide un prefijo IPv6")
def ipv6(peticion: Ipv6Request) -> PlanIpv6:
    return subdividir_ipv6(peticion.prefijo, peticion.nuevo_prefijo, peticion.cantidad)


@router.post("/validate/overlap", tags=["Validación"], summary="Detecta redes solapadas")
def solapamientos(peticion: SolapamientoRequest) -> SolapamientoResponse:
    """Compara cada par de redes (IPv4 o IPv6) y dice cuál contiene a cuál."""
    pares = buscar_solapamientos(peticion.redes)
    return SolapamientoResponse(solapan=bool(pares), pares=pares)


def _responder(config: ConfigGenerada, formato: str) -> ConfigGenerada | PlainTextResponse:
    if formato == "texto":
        return PlainTextResponse(config.configuracion)
    return config


config = APIRouter(prefix="/api/v1/config", tags=["Configuración Cisco IOS"], responses=_RESPUESTA_CONFIG)


@config.post("/vlan", summary="VLAN, puertos de acceso y troncales", response_model=ConfigGenerada)
def config_vlan(peticion: m.ConfigVlan, formato: Formato = "json") -> ConfigGenerada | PlainTextResponse:
    return _responder(gen.generar_vlan(peticion), formato)


@config.post(
    "/router-on-a-stick", summary="Enrutamiento entre VLAN con subinterfaces", response_model=ConfigGenerada
)
def config_router_on_a_stick(
    peticion: m.ConfigRouterOnAStick, formato: Formato = "json"
) -> ConfigGenerada | PlainTextResponse:
    return _responder(gen.generar_router_on_a_stick(peticion), formato)


@config.post("/dhcp", summary="Pools DHCPv4", response_model=ConfigGenerada)
def config_dhcp(peticion: m.ConfigDhcp, formato: Formato = "json") -> ConfigGenerada | PlainTextResponse:
    return _responder(gen.generar_dhcp(peticion), formato)


@config.post("/ospf", summary="OSPFv2 de área única", response_model=ConfigGenerada)
def config_ospf(peticion: m.ConfigOspf, formato: Formato = "json") -> ConfigGenerada | PlainTextResponse:
    return _responder(gen.generar_ospf(peticion), formato)


@config.post("/acl", summary="ACL estándar o extendida", response_model=ConfigGenerada)
def config_acl(peticion: m.ConfigAcl, formato: Formato = "json") -> ConfigGenerada | PlainTextResponse:
    return _responder(gen.generar_acl(peticion), formato)
