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
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
from random import Random
from typing import Any

import pytest
from pydantic import ValidationError

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.vlsm import PlanVlsm, Requerimiento, SubredAsignada, planificar_vlsm
from netplanner.ios import generador as gen
from netplanner.ios import modelos as m
from netplanner.ios.render import ConfigGenerada

CASOS = int(os.environ.get("PARIDAD_CASOS", "500"))
SEMILLA = int(os.environ.get("PARIDAD_SEMILLA", "20261216"))
SCRIPT = Path(__file__).parents[2] / "frontend" / "scripts" / "paridad.ts"
NODE = shutil.which("node")

REDES_MALAS = ["10.0.0.0", "10.0.0/24", "10.0.0.0/33", "10.0.0.0/", "010.0.0.0/8", "10.0.0.0/255.0.255.0"]
INTERFACES = ["g0/0/0", "GigabitEthernet0/1", "gi1/0/1", "f0/24", "fastethernet 0/0", "te1/1/1", "po1", "e0"]
INTERFACES_MALAS = ["", "s0/0/0", "vlan1", "lo0", "x0/1", "g0/0/0.10", "constructor0"]
DNS = ["", "8.8.8.8", "10.0.0.5"]
DNS_MALOS = ["8.8.8", "256.1.1.1"]
MOTIVOS = {
    "necesita prefijo": "red-sin-prefijo",
    "no es una dirección IPv4": "red-invalida",
    "al menos un requerimiento": "sin-subredes",
    "al menos 1 host": "hosts-invalidos",
    "está repetido": "nombre-repetido",
    "No alcanza": "no-alcanza",
}
CONSEJOS = {"modo troncal": "conectar", "servidor DNS": "sin-dns", "nativa 1": "nativa-uno", "ISL": "isl"}
CONSEJOS_DE_LA_PAGINA = {"subred-llena", "puertos-de-acceso", "vlan-extendida"}

Caso = dict[str, Any]


# ---------- Ejercicios al azar ----------


def _red(azar: Random) -> tuple[str, int]:
    """Una red escrita de cualquiera de las formas válidas, a veces con bits de host, y su tamaño."""
    direccion = IPv4Address(azar.getrandbits(32))
    red = IPv4Network((int(direccion), azar.randint(8, 30)), strict=False)
    mascara = azar.choice([red.prefixlen, red.prefixlen, red.netmask, red.hostmask, f"0{red.prefixlen}"])
    return f"{azar.choice([red.network_address, direccion])}/{mascara}", red.num_addresses


def _hosts(azar: Random, tope: int) -> int:
    """Cualquier cantidad que pueda entrar, con más peso en los enlaces y en las que llenan su bloque."""
    if azar.random() < 0.02:
        return azar.randint(2**31, 9_999_999_999)  # el formulario acepta hasta 10 cifras
    llena = (1 << azar.randint(2, max(2, tope.bit_length() - 1))) - 2
    return azar.choice([azar.randint(1, max(1, tope)), azar.randint(1, 3), llena, llena + 1])


def _ejercicio(azar: Random) -> Caso:
    red, tamano = _red(azar)
    cantidad = azar.randint(1, 12)
    nombres = [f"{azar.choice(['Ventas', 'aula', 'Piso_', '1er.', 'R1-R'])}{i}" for i in range(cantidad)]
    pedidos = [{"nombre": n, "hosts": _hosts(azar, tamano // (2 * cantidad))} for n in nombres]
    vlans = {n: str(azar.randint(2, 4094)) for n in nombres if azar.random() < 0.2}

    if azar.random() < 0.04:
        red = azar.choice(REDES_MALAS)
    if azar.random() < 0.02:
        pedidos = []
    if pedidos and azar.random() < 0.04:
        azar.choice(pedidos)["hosts"] = 0
    if pedidos and azar.random() < 0.04:
        pedidos.append({"nombre": azar.choice(nombres).upper(), "hosts": 5})
    if azar.random() < 0.1:
        vlans[azar.choice(nombres)] = azar.choice(["0", "1", "10", "20", "1002", "1005", "4095"])

    return {
        "red": red,
        "requerimientos": pedidos,
        "opciones": {
            "router": azar.choice(INTERFACES_MALAS if azar.random() < 0.05 else INTERFACES),
            "troncal": azar.choice(INTERFACES_MALAS if azar.random() < 0.05 else INTERFACES),
            "dns": azar.choice(DNS_MALOS if azar.random() < 0.05 else DNS),
            "vlans": vlans,
        },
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


def _consejos(*configs: ConfigGenerada) -> set[str]:
    textos = [a for c in configs for a in c.advertencias]
    codigos = {codigo for texto in textos for parte, codigo in CONSEJOS.items() if parte in texto}
    assert all(any(parte in texto for parte in CONSEJOS) for texto in textos), textos
    return codigos


def _config(redes: list[SubredAsignada], opciones: dict[str, Any]) -> Any:
    ids = [int(opciones["vlans"].get(s.nombre, (i + 1) * 10)) for i, s in enumerate(redes)]
    dns = [opciones["dns"]] if opciones["dns"] else []
    try:
        switch = gen.generar_vlan(
            m.ConfigVlan.model_validate(
                {
                    "vlans": [{"id": i, "nombre": s.nombre} for i, s in zip(ids, redes, strict=True)],
                    "troncales": [{"interfaz": opciones["troncal"]}],
                }
            )
        )
        router = gen.generar_router_on_a_stick(
            m.ConfigRouterOnAStick.model_validate(
                {
                    "interfaz": opciones["router"],
                    "subinterfaces": [
                        {"vlan": i, "gateway": f"{s.primer_host}/{s.prefijo}", "descripcion": s.nombre}
                        for i, s in zip(ids, redes, strict=True)
                    ],
                }
            )
        )
        dhcp = gen.generar_dhcp(
            m.ConfigDhcp.model_validate(
                {
                    "pools": [
                        {
                            "nombre": s.nombre,
                            "red": f"{s.red}/{s.prefijo}",
                            "gateway": s.primer_host,
                            "dns": dns,
                        }
                        for s in redes
                    ]
                }
            )
        )
    except (ErrorDeDominio, ValidationError):
        return "rechazada"
    return {
        "router": (_pegable(router, dhcp), _consejos(router, dhcp)),
        "switch": (_pegable(switch), _consejos(switch)),
    }


def _esperado(caso: Caso) -> tuple[Any, Any]:
    pedidos = [Requerimiento(r["nombre"], r["hosts"]) for r in caso["requerimientos"]]
    try:
        plan: PlanVlsm = planificar_vlsm(caso["red"], pedidos)
    except ErrorDeDominio as e:
        motivo = next(codigo for parte, codigo in MOTIVOS.items() if parte in str(e))
        fallo: dict[str, Any] = {"fallo": motivo}
        if cuanto := re.search(r"necesita (\d+) direcciones y \S+ tiene (\d+)", str(e)):
            fallo |= {"necesarias": int(cuanto[1]), "disponibles": int(cuanto[2])}
        return fallo, None
    redes = [s for s in plan.subredes if s.hosts_solicitados > 2]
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
    casos = [_ejercicio(azar) for _ in range(CASOS)]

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
