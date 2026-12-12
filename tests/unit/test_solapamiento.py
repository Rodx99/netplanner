import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.solapamiento import buscar_solapamientos


def test_detecta_contencion_e_igualdad() -> None:
    pares = buscar_solapamientos(["10.0.0.0/24", "10.0.0.128/25", "192.168.1.0/24", "10.0.0.0/24"])

    assert [(p.red_a, p.red_b, p.relacion) for p in pares] == [
        ("10.0.0.0/24", "10.0.0.128/25", "contiene"),
        ("10.0.0.0/24", "10.0.0.0/24", "igual"),
        ("10.0.0.128/25", "10.0.0.0/24", "contenida"),
    ]


def test_redes_vecinas_y_de_distinta_version_no_se_solapan() -> None:
    assert buscar_solapamientos(["10.0.0.0/25", "10.0.0.128/25", "2001:db8::/32"]) == []


def test_mezcla_ipv6() -> None:
    pares = buscar_solapamientos(["2001:db8::/32", "2001:db8:acad::/48"])

    assert pares[0].relacion == "contiene"


def test_normaliza_bits_de_host() -> None:
    pares = buscar_solapamientos(["10.0.0.5/24", "10.0.0.0/24"])

    assert (pares[0].red_a, pares[0].relacion) == ("10.0.0.0/24", "igual")


@pytest.mark.parametrize("redes", [["10.0.0.0"], ["nada/24"], []])
def test_rechaza_entradas_invalidas(redes: list[str]) -> None:
    with pytest.raises(ErrorDeDominio):
        buscar_solapamientos(redes)
