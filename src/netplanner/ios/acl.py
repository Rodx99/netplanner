"""Generación de ACL estándar y extendidas, con detección de reglas inalcanzables."""

from dataclasses import dataclass
from ipaddress import IPv4Network

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.ipv4 import parsear_direccion, parsear_interfaz
from netplanner.ios import modelos as m
from netplanner.ios.render import ConfigGenerada, renderizar

_NUMEROS = {
    "estandar": (range(1, 100), range(1300, 2000)),
    "extendida": (range(100, 200), range(2000, 2700)),
}
_CUALQUIERA = IPv4Network("0.0.0.0/0")


@dataclass(frozen=True)
class _Regla:
    """Lo que la regla deja pasar o bloquea, para comparar reglas entre sí."""

    protocolo: str
    origen: IPv4Network
    destino: IPv4Network
    puertos: tuple[int, int] | None

    def cubre(self, otra: "_Regla") -> bool:
        if self.protocolo not in ("ip", otra.protocolo):
            return False
        if not (otra.origen.subnet_of(self.origen) and otra.destino.subnet_of(self.destino)):
            return False
        if self.puertos is None:
            return True
        return (
            otra.puertos is not None
            and self.puertos[0] <= otra.puertos[0] <= otra.puertos[1] <= self.puertos[1]
        )


def _direccion(texto: str) -> tuple[str, IPv4Network]:
    """'any', una IP (host) o una red con prefijo -> sintaxis IOS con wildcard."""
    limpio = texto.strip()
    if limpio.lower() == "any":
        return "any", _CUALQUIERA
    if "/" not in limpio:
        ip = parsear_direccion(limpio)
        return f"host {ip}", IPv4Network(ip)
    interfaz = parsear_interfaz(limpio)
    red = interfaz.network
    if interfaz.ip != red.network_address:
        raise ErrorDeDominio(f"'{texto}' tiene bits de host; ¿quisiste decir {red}?")
    if red.prefixlen == 32:
        return f"host {red.network_address}", red
    if red.prefixlen == 0:
        return "any", red
    return f"{red.network_address} {red.hostmask}", red


def _validar_nombre(c: m.ConfigAcl) -> None:
    if not c.nombre.isdigit():
        return
    numero = int(c.nombre)
    if not any(numero in r for r in _NUMEROS[c.tipo]):
        rangos = " o ".join(f"{r.start}-{r.stop - 1}" for r in _NUMEROS[c.tipo])
        raise ErrorDeDominio(f"Una ACL {c.tipo} numerada usa los números {rangos}.")


def _traducir(r: m.ReglaAcl, tipo: str, n: int) -> tuple[str, _Regla]:
    origen, red_origen = _direccion(r.origen)
    if tipo == "estandar":
        if r.protocolo or r.destino or r.puerto or r.puerto_hasta:
            raise ErrorDeDominio(f"Regla {n}: una ACL estándar solo filtra por origen.")
        return f"{r.accion} {origen}", _Regla("ip", red_origen, _CUALQUIERA, None)

    if r.destino is None:
        raise ErrorDeDominio(f"Regla {n}: una ACL extendida necesita destino.")
    destino, red_destino = _direccion(r.destino)
    protocolo = r.protocolo or "ip"
    puertos: tuple[int, int] | None = None
    sufijo = ""
    if r.puerto_hasta is not None and r.puerto is None:
        raise ErrorDeDominio(f"Regla {n}: 'puerto_hasta' necesita 'puerto'.")
    if r.puerto is not None:
        if protocolo not in ("tcp", "udp"):
            raise ErrorDeDominio(f"Regla {n}: solo tcp y udp filtran por puerto.")
        hasta = r.puerto_hasta or r.puerto
        if hasta < r.puerto:
            raise ErrorDeDominio(f"Regla {n}: el rango de puertos {r.puerto}-{hasta} está invertido.")
        puertos = (r.puerto, hasta)
        sufijo = f" eq {r.puerto}" if hasta == r.puerto else f" range {r.puerto} {hasta}"
    texto = f"{r.accion} {protocolo} {origen} {destino}{sufijo}"
    return texto, _Regla(protocolo, red_origen, red_destino, puertos)


def generar_acl(c: m.ConfigAcl) -> ConfigGenerada:
    _validar_nombre(c)
    traducidas = [_traducir(r, c.tipo, n) for n, r in enumerate(c.reglas, start=1)]

    advertencias: list[str] = []
    for j, (_, posterior) in enumerate(traducidas):
        for i, (_, anterior) in enumerate(traducidas[:j]):
            if anterior.cubre(posterior):
                advertencias.append(
                    f"La regla {j + 1} nunca se evalúa: la regla {i + 1} ya cubre ese tráfico."
                )
                break
    if all(r.accion == "deny" for r in c.reglas):
        advertencias.append(
            "Todas las reglas son deny: por el deny implícito del final, la ACL bloquea todo el tráfico."
        )
    if c.aplicar:
        lugar = "cerca del destino" if c.tipo == "estandar" else "cerca del origen"
        advertencias.append(f"Recomendación: aplica las ACL {c.tipo}s lo más {lugar} posible.")

    reglas = [
        {"texto": texto, "comentario": r.comentario}
        for (texto, _), r in zip(traducidas, c.reglas, strict=True)
    ]
    return renderizar(
        "acl.j2",
        advertencias,
        hostname=c.hostname,
        tipo="standard" if c.tipo == "estandar" else "extended",
        nombre=c.nombre,
        reglas=reglas,
        aplicar=c.aplicar,
    )
