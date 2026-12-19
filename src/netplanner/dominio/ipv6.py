"""Subdivisión de prefijos IPv6."""

from dataclasses import dataclass
from ipaddress import AddressValueError, IPv6Network, NetmaskValueError
from itertools import islice

from netplanner.dominio.errores import EntradaInvalida, ErrorDeDominio

LIMITE_SUBREDES = 1024

_TIPOS = (
    (IPv6Network("2001:db8::/32"), "documentación"),
    (IPv6Network("fe80::/10"), "enlace local"),
    (IPv6Network("fc00::/7"), "ULA (privada)"),
    (IPv6Network("ff00::/8"), "multicast"),
    (IPv6Network("2000::/3"), "unicast global"),
)


@dataclass(frozen=True)
class PlanIpv6:
    prefijo: str
    nuevo_prefijo: int
    tipo: str
    total_subredes: int
    subredes: list[str]
    truncado: bool


def parsear_red_ipv6(texto: str) -> IPv6Network:
    if "/" not in texto:
        raise EntradaInvalida(f"'{texto}' necesita prefijo, por ejemplo 2001:db8:acad::/48.")
    # Una zona (fe80::1%eth0) nombra una interfaz de un equipo: no tiene sentido al repartir un prefijo.
    if "%" in texto:
        raise EntradaInvalida(f"'{texto}' no es un prefijo IPv6 válido: no lleva zona (%).")
    try:
        return IPv6Network(texto.strip(), strict=False)
    except (AddressValueError, NetmaskValueError, ValueError) as e:
        raise EntradaInvalida(f"'{texto}' no es un prefijo IPv6 válido.") from e


def tipo_ipv6(red: IPv6Network) -> str:
    return next((nombre for bloque, nombre in _TIPOS if red.subnet_of(bloque)), "otro")


def subdividir_ipv6(prefijo: str, nuevo_prefijo: int, cantidad: int | None = None) -> PlanIpv6:
    red = parsear_red_ipv6(prefijo)
    if not red.prefixlen < nuevo_prefijo <= 128:
        raise ErrorDeDominio(f"El nuevo prefijo debe estar entre /{red.prefixlen + 1} y /128.")

    total = 2 ** (nuevo_prefijo - red.prefixlen)
    pedidas = min(cantidad or LIMITE_SUBREDES, LIMITE_SUBREDES)
    subredes = [str(s) for s in islice(red.subnets(new_prefix=nuevo_prefijo), pedidas)]
    return PlanIpv6(
        prefijo=str(red),
        nuevo_prefijo=nuevo_prefijo,
        tipo=tipo_ipv6(red),
        total_subredes=total,
        subredes=subredes,
        truncado=len(subredes) < total,
    )
