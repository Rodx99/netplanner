"""Detección de redes que se pisan entre sí."""

from dataclasses import dataclass
from ipaddress import IPv4Network, IPv6Network, ip_network
from typing import Literal

from netplanner.dominio.errores import EntradaInvalida, ErrorDeDominio

type Red = IPv4Network | IPv6Network
type Relacion = Literal["igual", "contiene", "contenida"]


@dataclass(frozen=True)
class Solapamiento:
    red_a: str
    red_b: str
    relacion: Relacion


def parsear_cualquier_red(texto: str) -> Red:
    if "/" not in texto:
        raise EntradaInvalida(f"'{texto}' necesita prefijo, por ejemplo 10.0.0.0/24.")
    try:
        return ip_network(texto.strip(), strict=False)
    except ValueError as e:
        raise EntradaInvalida(f"'{texto}' no es una red IPv4 ni IPv6 válida.") from e


def relacion(a: Red, b: Red) -> Relacion | None:
    """Dos bloques CIDR solo pueden ser iguales, uno dentro del otro o ajenos."""
    if a.version != b.version:
        return None
    if a == b:
        return "igual"
    if b.subnet_of(a):  # type: ignore[arg-type]  # misma versión comprobada arriba
        return "contiene"
    if a.subnet_of(b):  # type: ignore[arg-type]
        return "contenida"
    return None


def buscar_solapamientos(redes: list[str]) -> list[Solapamiento]:
    if not redes:
        raise ErrorDeDominio("Indica al menos una red.")
    parseadas = [parsear_cualquier_red(r) for r in redes]

    pares: list[Solapamiento] = []
    for i, a in enumerate(parseadas):
        for b in parseadas[i + 1 :]:
            if (r := relacion(a, b)) is not None:
                pares.append(Solapamiento(str(a), str(b), r))
    return pares
