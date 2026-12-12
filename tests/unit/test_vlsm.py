import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.vlsm import Requerimiento, planificar_vlsm


def test_asigna_de_mayor_a_menor_sin_huecos() -> None:
    plan = planificar_vlsm(
        "192.168.10.0/24",
        [
            Requerimiento("Ventas", 50),
            Requerimiento("TI", 100),
            Requerimiento("Enlace", 2),
            Requerimiento("Gerencia", 20),
        ],
    )

    resumen = [(s.nombre, s.red, s.prefijo, s.hosts_utiles) for s in plan.subredes]
    assert resumen == [
        ("TI", "192.168.10.0", 25, 126),
        ("Ventas", "192.168.10.128", 26, 62),
        ("Gerencia", "192.168.10.192", 27, 30),
        ("Enlace", "192.168.10.224", 30, 2),
    ]
    assert plan.direcciones_usadas == 228
    assert plan.direcciones_libres == 28
    assert plan.espacio_libre == ["192.168.10.228/30", "192.168.10.232/29", "192.168.10.240/28"]


def test_con_empate_respeta_el_orden_de_entrada() -> None:
    plan = planificar_vlsm("10.0.0.0/24", [Requerimiento("A", 10), Requerimiento("B", 10)])

    assert [s.nombre for s in plan.subredes] == ["A", "B"]


def test_un_host_usa_un_30_como_minimo() -> None:
    plan = planificar_vlsm("10.0.0.0/29", [Requerimiento("Solo", 1)])

    assert plan.subredes[0].prefijo == 30


def test_la_red_se_normaliza_si_viene_con_bits_de_host() -> None:
    plan = planificar_vlsm("192.168.10.77/24", [Requerimiento("A", 10)])

    assert plan.red == "192.168.10.0/24"
    assert plan.subredes[0].red == "192.168.10.0"


def test_falla_si_no_alcanza_y_dice_cuanto_falta() -> None:
    with pytest.raises(ErrorDeDominio, match="512"):
        planificar_vlsm("192.168.10.0/24", [Requerimiento("A", 200), Requerimiento("B", 200)])


def test_falla_con_nombres_repetidos_o_lista_vacia() -> None:
    with pytest.raises(ErrorDeDominio):
        planificar_vlsm("10.0.0.0/24", [Requerimiento("A", 5), Requerimiento("a", 5)])
    with pytest.raises(ErrorDeDominio):
        planificar_vlsm("10.0.0.0/24", [])


def test_falla_con_hosts_no_positivos() -> None:
    with pytest.raises(ErrorDeDominio):
        planificar_vlsm("10.0.0.0/24", [Requerimiento("A", 0)])
