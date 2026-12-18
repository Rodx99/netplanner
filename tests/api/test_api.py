from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from netplanner.main import MAXIMO_CUERPO_BYTES, app

api = TestClient(app)


def test_health() -> None:
    assert api.get("/health").json() == {"estado": "ok"}


def test_subnet() -> None:
    r = api.get("/api/v1/subnet", params={"cidr": "192.168.1.0/26"})

    assert r.status_code == 200
    assert r.json()["broadcast"] == "192.168.1.63"


def test_subnet_mal_escrita_es_400_como_problem_json() -> None:
    r = api.get("/api/v1/subnet", params={"cidr": "192.168.1.0"})

    assert r.status_code == 400
    assert r.headers["content-type"] == "application/problem+json"
    assert "prefijo" in r.json()["detail"]


def test_vlsm_y_error_de_espacio() -> None:
    ok = api.post(
        "/api/v1/vlsm", json={"red": "192.168.10.0/24", "requerimientos": [{"nombre": "A", "hosts": 100}]}
    )
    sin_espacio = api.post(
        "/api/v1/vlsm", json={"red": "192.168.10.0/24", "requerimientos": [{"nombre": "A", "hosts": 300}]}
    )

    assert ok.status_code == 200
    assert ok.json()["subredes"][0]["prefijo"] == 25
    assert sin_espacio.status_code == 422
    assert sin_espacio.json()["title"] == "No se puede cumplir"


def test_ipv6() -> None:
    r = api.post(
        "/api/v1/ipv6/subnet", json={"prefijo": "2001:db8:acad::/48", "nuevo_prefijo": 64, "cantidad": 2}
    )

    assert r.json()["subredes"] == ["2001:db8:acad::/64", "2001:db8:acad:1::/64"]


def test_overlap() -> None:
    r = api.post("/api/v1/validate/overlap", json={"redes": ["10.0.0.0/24", "10.0.0.0/25"]})

    assert r.json() == {
        "solapan": True,
        "pares": [{"red_a": "10.0.0.0/24", "red_b": "10.0.0.0/25", "relacion": "contiene"}],
    }


@pytest.mark.parametrize(
    ("ruta", "cuerpo", "contiene"),
    [
        ("vlan", {"vlans": [{"id": 10, "nombre": "Ventas"}]}, "vlan 10"),
        (
            "router-on-a-stick",
            {"interfaz": "g0/0/1", "subinterfaces": [{"vlan": 10, "gateway": "10.0.0.1/24"}]},
            "interface GigabitEthernet0/0/1.10",
        ),
        (
            "dhcp",
            {"pools": [{"nombre": "LAN", "red": "10.0.0.0/24", "gateway": "10.0.0.1"}]},
            "ip dhcp pool LAN",
        ),
        ("ospf", {"router_id": "1.1.1.1", "redes": [{"red": "10.0.0.0/24"}]}, "router ospf 1"),
        (
            "acl",
            {"tipo": "estandar", "nombre": "10", "reglas": [{"accion": "permit", "origen": "any"}]},
            "ip access-list standard 10",
        ),
    ],
)
def test_config_en_json_y_en_texto(ruta: str, cuerpo: dict[str, object], contiene: str) -> None:
    json = api.post(f"/api/v1/config/{ruta}", json=cuerpo)
    texto = api.post(f"/api/v1/config/{ruta}", params={"formato": "texto"}, json=cuerpo)

    assert json.status_code == 200
    assert contiene in json.json()["configuracion"]
    assert isinstance(json.json()["advertencias"], list)
    assert texto.headers["content-type"].startswith("text/plain")
    assert texto.text == json.json()["configuracion"]


def test_config_incoherente_es_422() -> None:
    r = api.post("/api/v1/config/vlan", json={"vlans": [{"id": 1003, "nombre": "X"}]})

    assert r.status_code == 422
    assert "reservada" in r.json()["detail"]


def test_campos_invalidos_o_desconocidos_son_400_con_detalle() -> None:
    r = api.post("/api/v1/config/vlan", json={"vlans": [{"id": 10, "nombre": "A\nreload"}], "extra": 1})

    assert r.status_code == 400
    campos = {e["campo"] for e in r.json()["errores"]}
    assert campos == {"vlans.0.nombre", "extra"}


def test_interfaz_invalida_es_400() -> None:
    r = api.post(
        "/api/v1/config/ospf",
        json={"router_id": "1.1.1.1", "redes": [{"red": "10.0.0.0/24"}], "pasivas": ["x0/1"]},
    )

    assert r.status_code == 400


def test_rechaza_cuerpos_demasiado_grandes() -> None:
    relleno = "x" * (MAXIMO_CUERPO_BYTES + 1)

    r = api.post("/api/v1/validate/overlap", content=relleno, headers={"content-type": "application/json"})

    assert r.status_code == 413


def test_rechaza_cuerpos_grandes_sin_content_length() -> None:
    def trozos() -> Iterator[bytes]:
        for _ in range(4):
            yield b"x" * (MAXIMO_CUERPO_BYTES // 2)

    r = api.post("/api/v1/validate/overlap", content=trozos(), headers={"content-type": "application/json"})

    assert r.status_code == 413


def test_swagger_disponible() -> None:
    assert api.get("/docs").status_code == 200
    assert "/api/v1/vlsm" in api.get("/openapi.json").json()["paths"]


def test_swagger_firma_con_el_usuario_de_github() -> None:
    assert api.get("/openapi.json").json()["info"]["contact"] == {"name": "Rodx99"}


def test_los_ejemplos_de_la_documentacion_funcionan() -> None:
    esquema = api.get("/openapi.json").json()
    probados = 0
    for ruta, metodos in esquema["paths"].items():
        if "post" not in metodos:
            continue
        referencia = metodos["post"]["requestBody"]["content"]["application/json"]["schema"]["$ref"]
        ejemplo = esquema["components"]["schemas"][referencia.rsplit("/", 1)[-1]]["examples"][0]

        r = api.post(ruta, json=ejemplo)

        assert r.status_code == 200, (ruta, r.json())
        probados += 1
    assert probados == 8
