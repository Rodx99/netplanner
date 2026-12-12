"""Renderizado de plantillas IOS."""

import string
from dataclasses import dataclass, field
from typing import Any

from jinja2 import Environment, PackageLoader, StrictUndefined

# Texto plano para pegar en un equipo, no HTML: no hay nada que escapar.
_ENTORNO = Environment(
    loader=PackageLoader("netplanner", "ios/plantillas"),
    undefined=StrictUndefined,
    trim_blocks=True,
    lstrip_blocks=True,
    keep_trailing_newline=True,
    autoescape=False,  # noqa: S701 - texto plano para una consola, no HTML
)
_PERMITIDOS = frozenset(string.printable) - frozenset("\r\x0b\x0c\t")


@dataclass(frozen=True)
class ConfigGenerada:
    configuracion: str
    advertencias: list[str] = field(default_factory=list)


def renderizar(plantilla: str, advertencias: list[str] | None = None, **contexto: Any) -> ConfigGenerada:
    contexto.setdefault("hostname", None)
    texto = _ENTORNO.get_template(plantilla).render(**contexto)
    # Segunda barrera tras la validación de entrada: nada de caracteres de control salvo el salto de línea.
    if not set(texto) <= _PERMITIDOS:
        raise RuntimeError("La configuración generada contiene caracteres no permitidos.")
    return ConfigGenerada(texto, advertencias or [])
