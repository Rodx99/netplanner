"""La configuración que genera la API se lee sin líneas desconocidas, como la leería un equipo Cisco.

Batfish (https://batfish.org) analiza archivos de configuración con la misma gramática que el equipo y
marca cada línea que no reconoce. Necesita su servicio corriendo, en la versión fija que indica la sección
"Pruebas" del README; sin BATFISH_HOST, estas pruebas se saltan:

    BATFISH_HOST=localhost uv run --group batfish pytest -m batfish -v

Se valida la salida de Python: la paridad (tests/paridad) ya garantiza que la página da el mismo texto.
"""

import logging
import os
import re
from ipaddress import IPv4Address
from pathlib import Path
from random import Random
from typing import Any

import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.vlsm import PlanVlsm
from netplanner.ios import acl, generador
from netplanner.ios import modelos as m
from tests.casos import INTERFACES, archivo_de_configuracion, caso_al_azar, configs_de_un_caso, plan_del_caso

# Las LAN de router-on-a-stick: ahí van passive-interface y las ACL que arma la página.
SUBINTERFACES = ["g0/0/0.10", "Gi0/0/0.20", "fa0/0.99"]

BATFISH_HOST = os.environ.get("BATFISH_HOST", "")
SEMILLA = int(os.environ.get("BATFISH_SEMILLA", "20261218"))
INTENTOS_POR_CASO = 10

# Líneas que Batfish no reconoce pero IOS y Packet Tracer aceptan, cada una con su motivo. Se exceptúa
# solo esa línea exacta: el resto del archivo se sigue revisando.
EXCEPCIONES = {
    re.compile(r"encapsulation dot1Q \d+ native"): (
        "IOS acepta 'native' en la subinterfaz del router para la VLAN nativa, y Packet Tracer también "
        "(laboratorios de router-on-a-stick del CCNA); la gramática de Batfish 2026.08 no lo tiene."
    ),
}

pytestmark = [
    pytest.mark.batfish,
    pytest.mark.skipif(not BATFISH_HOST, reason="hace falta Batfish: BATFISH_HOST=localhost"),
]


@pytest.fixture(scope="module")
def bf() -> Any:
    from pybatfish.client.session import Session

    logging.getLogger("pybatfish").setLevel(logging.WARNING)
    sesion = Session(host=BATFISH_HOST)
    sesion.set_network("netplanner-pruebas")
    return sesion


def _problemas(bf: Any, archivos: dict[str, str], carpeta: Path) -> list[str]:
    """Lo que Batfish no reconoce de los archivos: los que no pasan y cada línea desconocida."""
    configs = carpeta / "snapshot" / "configs"
    configs.mkdir(parents=True)
    for nombre, texto in archivos.items():
        (configs / nombre).write_text(texto)
    bf.init_snapshot(str(configs.parent), name=carpeta.name, overwrite=True)

    estado = bf.q.fileParseStatus().answer().frame()
    avisos = bf.q.parseWarning().answer().frame()
    # Si Batfish no leyera los archivos o los tomara por otra marca, la prueba no probaría nada.
    assert len(estado) == len(archivos), estado
    assert set(estado["File_Format"]) == {"CISCO_IOS"}, estado

    desconocidas = [f for f in avisos.itertuples() if not _exceptuada(f.Text)]
    # Un archivo cuyas únicas líneas desconocidas son excepciones queda "parcialmente reconocido".
    solo_excepciones = set(avisos["Filename"]) - {f.Filename for f in desconocidas}
    no_pasan = [
        f"{f.File_Name}: {f.Status}"
        for f in estado.itertuples()
        if f.Status != "PASSED"
        and not (f.Status == "PARTIALLY_UNRECOGNIZED" and f.File_Name in solo_excepciones)
    ]
    return no_pasan + [f"{f.Filename}:{f.Line}: {f.Text!r} ({f.Comment})" for f in desconocidas]


def _exceptuada(linea: str) -> bool:
    return any(patron.fullmatch(linea.strip()) for patron in EXCEPCIONES)


def _ejercicios_con_configuracion(azar: Random, cantidad: int) -> list[tuple[PlanVlsm, dict[str, str]]]:
    """Ejercicios al azar que llegan a tener configuración, con sus equipos C00-R1, C00-S1, C01-R1…"""
    elegidos: list[tuple[PlanVlsm, dict[str, str]]] = []
    for _ in range(cantidad * INTENTOS_POR_CASO):
        caso = caso_al_azar(azar)
        if archivos := configs_de_un_caso(caso, prefijo=f"C{len(elegidos):02d}-"):
            elegidos.append((plan_del_caso(caso), archivos))
        if len(elegidos) == cantidad:
            return elegidos
    raise AssertionError(f"Solo {len(elegidos)} de {cantidad} ejercicios llegaron a tener configuración.")


def _ospf_al_azar(azar: Random, plan: PlanVlsm, hostname: str) -> m.ConfigOspf:
    """OSPF que anuncia todas las subredes del plan, escritas como red o como IP de interfaz."""
    return m.ConfigOspf.model_validate(
        {
            "hostname": hostname,
            "proceso": azar.randint(1, 65535),
            "router_id": str(IPv4Address(azar.randint(1, 2**32 - 1))),
            "redes": [
                {
                    "red": azar.choice([f"{s.red}/{s.prefijo}", f"{s.primer_host}/{s.prefijo}"]),
                    "area": azar.choice([0, 0, 0, 1, 4_294_967_295]),
                }
                for s in plan.subredes
            ],
            "pasivas": azar.sample(INTERFACES + SUBINTERFACES, azar.randint(0, 3)),
            "ancho_banda_referencia": azar.choice([None, 1000, 4_294_967]),
            "ruta_por_defecto": azar.random() < 0.5,
        }
    )


def _regla_al_azar(azar: Random, tipo: str, red: str, host: str, nombre: str) -> dict[str, Any]:
    regla: dict[str, Any] = {
        "accion": azar.choice(["permit", "deny"]),
        "origen": azar.choice([red, host, "any"]),
    }
    if azar.random() < 0.3:
        regla["comentario"] = f"Regla para {nombre}"
    if tipo == "estandar":
        return regla
    regla["protocolo"] = azar.choice(["ip", "tcp", "udp", "icmp", None])
    regla["destino"] = azar.choice(["any", red, host])
    if regla["protocolo"] in ("tcp", "udp") and azar.random() < 0.7:
        regla["puerto"] = azar.randint(1, 65535)
        if azar.random() < 0.4:
            regla["puerto_hasta"] = azar.randint(regla["puerto"], 65535)
    return regla


def _acl_al_azar(azar: Random, plan: PlanVlsm) -> m.ConfigAcl:
    """Una ACL estándar o extendida, con nombre o con número, con una regla por subred."""
    tipo = azar.choice(["estandar", "extendida"])
    numeros = {"estandar": [(1, 99), (1300, 1999)], "extendida": [(100, 199), (2000, 2699)]}[tipo]
    return m.ConfigAcl.model_validate(
        {
            "tipo": tipo,
            "nombre": azar.choice([f"ACL_{azar.randint(1, 99)}", str(azar.randint(*azar.choice(numeros)))]),
            "reglas": [
                _regla_al_azar(azar, tipo, f"{s.red}/{s.prefijo}", s.primer_host, s.nombre)
                for s in plan.subredes
            ],
            "aplicar": azar.choice(
                [
                    None,
                    {
                        "interfaz": azar.choice(INTERFACES + SUBINTERFACES),
                        "direccion": azar.choice(["in", "out"]),
                    },
                ]
            ),
        }
    )


def _ejemplo(modelo: type[m.Modelo]) -> dict[str, Any]:
    """El ejemplo de la documentación de la API (/docs) para ese generador."""
    ejemplos: list[dict[str, Any]] = modelo.model_json_schema()["examples"]
    return ejemplos[0]


def _ejemplos_de_router_y_switch() -> dict[str, str]:
    """Los ejemplos de la documentación, que usan lo que los ejercicios al azar no generan.

    Puertos de acceso con portfast, VLAN nativa y permitidas en la troncal, subinterfaz nativa y un pool
    con rango excluido y arrendamiento; al pool se le agrega un dominio para probar domain-name.
    """
    vlan = generador.generar_vlan(m.ConfigVlan.model_validate(_ejemplo(m.ConfigVlan)))
    router = generador.generar_router_on_a_stick(
        m.ConfigRouterOnAStick.model_validate(_ejemplo(m.ConfigRouterOnAStick))
    )
    dhcp = _ejemplo(m.ConfigDhcp)
    dhcp["pools"] = [{**p, "dominio": "netplanner.local"} for p in dhcp["pools"]]
    pools = generador.generar_dhcp(m.ConfigDhcp.model_validate(dhcp))
    # Los ejemplos de VLAN y router ya traen hostname S1 y R1.
    return {
        "EJ-S1.cfg": archivo_de_configuracion([vlan]),
        "EJ-R1.cfg": archivo_de_configuracion([router, pools]),
    }


def test_router_y_switch_se_leen_sin_lineas_desconocidas(bf: Any, tmp_path: Path) -> None:
    azar = Random(SEMILLA)  # noqa: S311 - datos de prueba, no secretos
    ejercicios = _ejercicios_con_configuracion(azar, 50)
    archivos = _ejemplos_de_router_y_switch()
    archivos |= {nombre: texto for _, configs in ejercicios for nombre, texto in configs.items()}

    problemas = _problemas(bf, archivos, tmp_path)

    assert problemas == [], f"semilla {SEMILLA}:\n" + "\n".join(problemas)


def test_ospf_y_acl_se_leen_sin_lineas_desconocidas(bf: Any, tmp_path: Path) -> None:
    azar = Random(SEMILLA + 1)  # noqa: S311 - datos de prueba, no secretos
    # Los ejemplos de la documentación de la API, tal cual: el de OSPF ya trae hostname R1.
    ospf_ejemplo = generador.generar_ospf(m.ConfigOspf.model_validate(_ejemplo(m.ConfigOspf)))
    acl_ejemplo = acl.generar_acl(m.ConfigAcl.model_validate(_ejemplo(m.ConfigAcl)))
    archivos = {
        "EJ-OSPF.cfg": archivo_de_configuracion([ospf_ejemplo]),
        "EJ-ACL.cfg": archivo_de_configuracion([acl_ejemplo], "EJ-ACL"),
    }
    for n, (plan, _) in enumerate(_ejercicios_con_configuracion(azar, 20)):
        try:
            ospf = generador.generar_ospf(_ospf_al_azar(azar, plan, f"C{n:02d}-R1"))
            lista = acl.generar_acl(_acl_al_azar(azar, plan))
        except ErrorDeDominio as e:
            raise AssertionError(f"el ejercicio {n} armó datos que la API rechaza: {e}") from e
        archivos[f"C{n:02d}-R1.cfg"] = archivo_de_configuracion([ospf, lista])

    problemas = _problemas(bf, archivos, tmp_path)

    assert problemas == [], f"semilla {SEMILLA + 1}:\n" + "\n".join(problemas)
