"""La página calcula y configura en TypeScript: acá se comprueba que da lo mismo que esta API.

Cada ejercicio al azar se resuelve dos veces, con el código de la página (ejecutado con Node) y con el
dominio en Python. El plan, el motivo del rechazo y el texto para pegar tienen que ser idénticos.

Para una corrida más larga: PARIDAD_CASOS=20000 PARIDAD_SEMILLA=7 uv run pytest tests/paridad
"""

import json
import os
import re
import shutil
import subprocess
from dataclasses import asdict
from pathlib import Path
from random import Random
from typing import Any

import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.vlsm import SubredAsignada
from netplanner.ios.render import ConfigGenerada
from tests.casos import (
    Caso,
    caso_al_azar,
    generar_configs,
    generar_ospf_del_caso,
    ospf_al_azar,
    plan_del_caso,
    subredes_con_vlan,
)

CASOS = int(os.environ.get("PARIDAD_CASOS", "500"))
SEMILLA = int(os.environ.get("PARIDAD_SEMILLA", "20261216"))
SCRIPT = Path(__file__).parents[2] / "frontend" / "scripts" / "paridad.ts"
NODE = shutil.which("node")

MOTIVOS = {
    "necesita prefijo": "red-sin-prefijo",
    "no es una dirección IPv4": "red-invalida",
    "al menos un requerimiento": "sin-subredes",
    "al menos 1 host": "hosts-invalidos",
    "está repetido": "nombre-repetido",
    "No alcanza": "no-alcanza",
}
CONSEJOS = {"modo troncal": "conectar", "servidor DNS": "sin-dns", "nativa 1": "nativa-uno", "ISL": "isl"}
CONSEJOS_DE_LA_PAGINA = {"subred-llena", "puertos-de-acceso", "vlan-extendida", "dot1q", "ospf-sin-pasivas"}
CONSEJOS_OSPF = {
    "ABR": "ospf-varias-areas",
    "backbone": "ospf-area-no-cero",
    "reference-bandwidth": "ospf-ancho-de-banda",
}


# ---------- La referencia: esta API ----------


def _pegable(*configs: ConfigGenerada) -> str:
    """Varias configuraciones en un solo bloque y con `enable`, como las entrega la página."""
    cuerpos: list[str] = []
    for config in configs:
        comentario, entrar, *cuerpo, salir = config.configuracion.splitlines()
        assert (comentario, entrar, salir) == ("! Generado por NetPlanner", "configure terminal", "end")
        cuerpos += cuerpo
    return "\n".join(["! Generado por NetPlanner", "enable", "configure terminal", *cuerpos, "end", ""])


def _consejos(*configs: ConfigGenerada, tabla: dict[str, str] = CONSEJOS) -> set[str]:
    """De los avisos de la API a los códigos de la página; falla si alguno no tiene código."""
    textos = [a for c in configs for a in c.advertencias]
    codigos = {codigo for texto in textos for parte, codigo in tabla.items() if parte in texto}
    assert all(any(parte in texto for parte in tabla) for texto in textos), textos
    return codigos


def _config(redes: list[SubredAsignada], opciones: dict[str, Any]) -> Any:
    configs = generar_configs(redes, opciones)
    if configs is None:
        return "rechazada"
    return {equipo: (_pegable(*c), _consejos(*c)) for equipo, c in configs.items()}


def _esperado(caso: Caso) -> tuple[Any, Any]:
    try:
        plan = plan_del_caso(caso)
    except ErrorDeDominio as e:
        motivo = next(codigo for parte, codigo in MOTIVOS.items() if parte in str(e))
        fallo: dict[str, Any] = {"fallo": motivo}
        if cuanto := re.search(r"necesita (\d+) direcciones y \S+ tiene (\d+)", str(e)):
            fallo |= {"necesarias": int(cuanto[1]), "disponibles": int(cuanto[2])}
        return fallo, None
    redes = subredes_con_vlan(plan)
    return asdict(plan), _config(redes, caso["opciones"]) if redes else None


# ---------- Comparación ----------


def _de_la_pagina(casos: list[Caso]) -> list[Any]:
    assert NODE is not None
    proceso = subprocess.run(  # noqa: S603 - ejecuta un script de este repositorio
        [NODE, SCRIPT], input=json.dumps(casos), capture_output=True, text=True, check=False
    )
    assert proceso.returncode == 0, proceso.stderr
    resultados: list[Any] = json.loads(proceso.stdout)
    return resultados


def _comparable(config: Any) -> Any:
    if config is None:
        return None
    if "fallo" in config:
        return "rechazada"
    return {
        equipo: (bloque["texto"], {c["codigo"] for c in bloque["consejos"]} - CONSEJOS_DE_LA_PAGINA)
        for equipo, bloque in config.items()
    }


@pytest.mark.skipif(NODE is None, reason="hace falta Node.js 22.18 o superior")
def test_la_pagina_da_lo_mismo_que_la_api() -> None:
    azar = Random(SEMILLA)  # noqa: S311 - datos de prueba, no secretos
    casos = [caso_al_azar(azar) for _ in range(CASOS)]

    resultados = _de_la_pagina(casos)

    resueltos = configurados = 0
    for caso, resultado in zip(casos, resultados, strict=True):
        plan, config = _esperado(caso)
        assert resultado["plan"] == plan, caso
        assert _comparable(resultado["config"]) == config, caso
        resueltos += "fallo" not in plan
        configurados += isinstance(config, dict)
    # Si casi todo se rechazara, la comparación no probaría nada.
    assert resueltos > CASOS * 0.5
    assert configurados > CASOS * 0.4


@pytest.mark.skipif(NODE is None, reason="hace falta Node.js 22.18 o superior")
def test_ospf_igual_que_la_api() -> None:
    azar = Random(SEMILLA + 1)  # noqa: S311 - datos de prueba, no secretos
    casos = [ospf_al_azar(azar) for _ in range(CASOS)]

    resultados = _de_la_pagina(casos)

    generados = 0
    for caso, resultado in zip(casos, resultados, strict=True):
        esperado = generar_ospf_del_caso(caso)
        bloque = resultado["config"]
        obtenido = (
            "rechazada"
            if "fallo" in bloque
            else (bloque["texto"], {c["codigo"] for c in bloque["consejos"]} - CONSEJOS_DE_LA_PAGINA)
        )
        referencia = (
            "rechazada"
            if esperado is None
            else (_pegable(esperado), _consejos(esperado, tabla=CONSEJOS_OSPF))
        )
        assert obtenido == referencia, caso
        generados += esperado is not None
    assert generados > CASOS * 0.6
