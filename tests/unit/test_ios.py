import pytest
from pydantic import ValidationError

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.ios import generador as gen
from netplanner.ios import modelos as m


def lineas(texto: str) -> list[str]:
    return texto.splitlines()


# ---------- VLAN ----------


def vlans(**cambios: object) -> m.ConfigVlan:
    datos: dict[str, object] = {
        "hostname": "S1",
        "vlans": [{"id": 10, "nombre": "Ventas"}, {"id": 20, "nombre": "TI"}, {"id": 99, "nombre": "Nativa"}],
        "acceso": [{"interfaz": "fa0/1", "vlan": 10}],
        "troncales": [{"interfaz": "g0/1", "permitidas": [10, 20, 99], "nativa": 99}],
    }
    return m.ConfigVlan.model_validate(datos | cambios)


def test_vlan_genera_la_configuracion_completa() -> None:
    config = gen.generar_vlan(vlans())

    assert config.configuracion == "\n".join(
        [
            "! Generado por NetPlanner",
            "configure terminal",
            "hostname S1",
            "vlan 10",
            " name Ventas",
            "exit",
            "vlan 20",
            " name TI",
            "exit",
            "vlan 99",
            " name Nativa",
            "exit",
            "interface FastEthernet0/1",
            " switchport mode access",
            " switchport access vlan 10",
            " spanning-tree portfast",
            " no shutdown",
            "exit",
            "interface GigabitEthernet0/1",
            " switchport mode trunk",
            " switchport trunk native vlan 99",
            " switchport trunk allowed vlan 10,20,99",
            " no shutdown",
            "exit",
            "end",
            "",
        ]
    )


def test_vlan_compacta_rangos_y_avisa_si_la_nativa_es_1() -> None:
    config = gen.generar_vlan(
        vlans(
            vlans=[{"id": i, "nombre": f"V{i}"} for i in (10, 11, 12, 20)],
            acceso=[],
            troncales=[{"interfaz": "g0/1", "permitidas": [12, 10, 11, 20]}],
        )
    )

    assert " switchport trunk allowed vlan 10-12,20" in lineas(config.configuracion)
    assert any("nativa" in a for a in config.advertencias)


def test_troncal_con_dot1q_va_antes_del_modo_troncal() -> None:
    troncal = {"interfaz": "g0/1", "nativa": 99, "encapsulacion_dot1q": True}
    config = gen.generar_vlan(vlans(troncales=[troncal]))

    texto = lineas(config.configuracion)
    assert texto[texto.index(" switchport mode trunk") - 1] == " switchport trunk encapsulation dot1q"
    assert not any("ISL" in a for a in config.advertencias)


def test_troncal_sin_dot1q_no_la_agrega_y_aconseja_revisar_isl() -> None:
    config = gen.generar_vlan(vlans())

    assert " switchport trunk encapsulation dot1q" not in lineas(config.configuracion)
    assert any("ISL" in a and '"encapsulacion_dot1q": true' in a for a in config.advertencias)


@pytest.mark.parametrize(
    "cambios",
    [
        {"vlans": [{"id": 10, "nombre": "A"}, {"id": 10, "nombre": "B"}]},
        {"vlans": [{"id": 1002, "nombre": "A"}]},
        {"vlans": [{"id": 1, "nombre": "A"}]},
        {"acceso": [{"interfaz": "fa0/1", "vlan": 30}]},
        {"troncales": [{"interfaz": "g0/1", "permitidas": [10, 55]}]},
        {"acceso": [{"interfaz": "g0/1", "vlan": 10}]},  # misma interfaz que la troncal
    ],
)
def test_vlan_rechaza_configuraciones_incoherentes(cambios: dict[str, object]) -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_vlan(vlans(**cambios))


@pytest.mark.parametrize(
    "nombre",
    ["Ventas\nreload", "Ventas; reload", "", "x" * 33, "Ventas exit"],
)
def test_nombres_con_caracteres_peligrosos_no_pasan_la_validacion(nombre: str) -> None:
    with pytest.raises(ValidationError):
        vlans(vlans=[{"id": 10, "nombre": nombre}])


# ---------- Router-on-a-stick ----------


def test_router_on_a_stick_crea_subinterfaces() -> None:
    config = gen.generar_router_on_a_stick(
        m.ConfigRouterOnAStick.model_validate(
            {
                "interfaz": "g0/0/1",
                "subinterfaces": [
                    {"vlan": 10, "gateway": "192.168.10.1/24", "descripcion": "Ventas"},
                    {"vlan": 99, "gateway": "192.168.99.1/24", "nativa": True},
                ],
            }
        )
    )

    texto = lineas(config.configuracion)
    assert "interface GigabitEthernet0/0/1.10" in texto
    assert " description Ventas" in texto
    assert " encapsulation dot1Q 10" in texto
    assert " ip address 192.168.10.1 255.255.255.0" in texto
    assert " encapsulation dot1Q 99 native" in texto
    assert texto.index("interface GigabitEthernet0/0/1") > texto.index("interface GigabitEthernet0/0/1.99")


@pytest.mark.parametrize(
    "subinterfaces",
    [
        [{"vlan": 10, "gateway": "192.168.10.0/24"}],  # dirección de red
        [{"vlan": 10, "gateway": "192.168.10.255/24"}],  # broadcast
        [{"vlan": 10, "gateway": "192.168.10.1/24"}, {"vlan": 20, "gateway": "192.168.10.129/25"}],
        [{"vlan": 10, "gateway": "192.168.10.1/24"}, {"vlan": 10, "gateway": "192.168.20.1/24"}],
        [
            {"vlan": 10, "gateway": "10.0.0.1/24", "nativa": True},
            {"vlan": 20, "gateway": "10.0.1.1/24", "nativa": True},
        ],
    ],
)
def test_router_on_a_stick_rechaza_errores(subinterfaces: list[dict[str, object]]) -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_router_on_a_stick(
            m.ConfigRouterOnAStick.model_validate({"interfaz": "g0/0/1", "subinterfaces": subinterfaces})
        )


def test_router_on_a_stick_exige_interfaz_fisica() -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_router_on_a_stick(
            m.ConfigRouterOnAStick.model_validate(
                {"interfaz": "vlan10", "subinterfaces": [{"vlan": 10, "gateway": "10.0.0.1/24"}]}
            )
        )


# ---------- DHCP ----------


def pool(**cambios: object) -> dict[str, object]:
    base: dict[str, object] = {
        "nombre": "VENTAS",
        "red": "192.168.10.0/24",
        "gateway": "192.168.10.1",
        "dns": ["8.8.8.8", "1.1.1.1"],
        "dominio": "empresa.local",
        "excluidas": [{"desde": "192.168.10.2", "hasta": "192.168.10.10"}],
        "arrendamiento_dias": 7,
    }
    return base | cambios


def test_dhcp_genera_pool_y_exclusiones() -> None:
    config = gen.generar_dhcp(m.ConfigDhcp.model_validate({"pools": [pool()]}))

    texto = lineas(config.configuracion)
    assert "ip dhcp excluded-address 192.168.10.1" in texto
    assert "ip dhcp excluded-address 192.168.10.2 192.168.10.10" in texto
    assert "ip dhcp pool VENTAS" in texto
    assert " network 192.168.10.0 255.255.255.0" in texto
    assert " default-router 192.168.10.1" in texto
    assert " dns-server 8.8.8.8 1.1.1.1" in texto
    assert " domain-name empresa.local" in texto
    assert " lease 7" in texto
    assert config.advertencias == []


def test_dhcp_sin_dns_avisa() -> None:
    config = gen.generar_dhcp(m.ConfigDhcp.model_validate({"pools": [pool(dns=[], excluir_gateway=False)]}))

    assert "ip dhcp excluded-address 192.168.10.1" not in lineas(config.configuracion)
    assert any("DNS" in a for a in config.advertencias)


@pytest.mark.parametrize(
    "cambios",
    [
        {"gateway": "10.0.0.1"},
        {"gateway": "192.168.10.0"},
        {"excluidas": [{"desde": "192.168.10.20", "hasta": "192.168.10.10"}]},
        {"excluidas": [{"desde": "192.168.11.1"}]},
    ],
)
def test_dhcp_rechaza_direcciones_fuera_de_la_red(cambios: dict[str, object]) -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_dhcp(m.ConfigDhcp.model_validate({"pools": [pool(**cambios)]}))


def test_dhcp_rechaza_pools_solapados_o_repetidos() -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_dhcp(
            m.ConfigDhcp.model_validate(
                {"pools": [pool(), pool(nombre="OTRO", red="192.168.10.128/25", gateway="192.168.10.129")]}
            )
        )
    with pytest.raises(ErrorDeDominio):
        gen.generar_dhcp(
            m.ConfigDhcp.model_validate(
                {"pools": [pool(), pool(red="192.168.20.0/24", gateway="192.168.20.1", excluidas=[])]}
            )
        )


# ---------- OSPF ----------


def ospf(**cambios: object) -> m.ConfigOspf:
    base: dict[str, object] = {
        "proceso": 10,
        "router_id": "1.1.1.1",
        "redes": [{"red": "192.168.10.0/24"}, {"red": "10.0.0.1/30"}],
        "pasivas": ["g0/0/1"],
        "ancho_banda_referencia": 1000,
        "ruta_por_defecto": True,
    }
    return m.ConfigOspf.model_validate(base | cambios)


def test_ospf_usa_wildcard_y_area_0() -> None:
    config = gen.generar_ospf(ospf())
    texto = lineas(config.configuracion)

    assert any("reference-bandwidth" in a for a in config.advertencias)

    assert "router ospf 10" in texto
    assert " router-id 1.1.1.1" in texto
    assert " auto-cost reference-bandwidth 1000" in texto
    assert " network 192.168.10.0 0.0.0.255 area 0" in texto
    assert " network 10.0.0.0 0.0.0.3 area 0" in texto
    assert " passive-interface GigabitEthernet0/0/1" in texto
    assert " default-information originate" in texto


def test_ospf_avisa_si_hay_varias_areas() -> None:
    config = gen.generar_ospf(ospf(redes=[{"red": "10.0.0.0/24"}, {"red": "10.0.1.0/24", "area": 1}]))

    assert " network 10.0.1.0 0.0.0.255 area 1" in lineas(config.configuracion)
    assert any("área" in a for a in config.advertencias)


@pytest.mark.parametrize(
    "cambios",
    [
        {"router_id": "0.0.0.0"},
        {"redes": [{"red": "10.0.0.0/24"}, {"red": "10.0.0.0/24"}]},
        {"redes": [{"red": "10.0.0.0/16"}, {"red": "10.0.5.0/24"}]},
    ],
)
def test_ospf_rechaza_errores(cambios: dict[str, object]) -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_ospf(ospf(**cambios))


def test_ospf_acepta_subinterfaces_pasivas() -> None:
    texto = lineas(gen.generar_ospf(ospf(pasivas=["g0/0/0.10", "Gi0/0/0.20"])).configuracion)

    assert " passive-interface GigabitEthernet0/0/0.10" in texto
    assert " passive-interface GigabitEthernet0/0/0.20" in texto


# ---------- ACL ----------


def acl(**cambios: object) -> m.ConfigAcl:
    base: dict[str, object] = {
        "tipo": "extendida",
        "nombre": "WEB",
        "reglas": [
            {
                "accion": "permit",
                "protocolo": "tcp",
                "origen": "192.168.10.0/24",
                "destino": "10.0.0.5",
                "puerto": 80,
                "comentario": "Ventas al servidor web",
            },
            {
                "accion": "permit",
                "protocolo": "udp",
                "origen": "any",
                "destino": "any",
                "puerto": 20,
                "puerto_hasta": 21,
            },
            {"accion": "deny", "protocolo": "ip", "origen": "any", "destino": "any"},
        ],
        "aplicar": {"interfaz": "g0/0/0", "direccion": "in"},
    }
    return m.ConfigAcl.model_validate(base | cambios)


def test_acl_extendida_traduce_direcciones_puertos_y_la_aplica() -> None:
    texto = lineas(gen.generar_acl(acl()).configuracion)

    assert "ip access-list extended WEB" in texto
    assert " remark Ventas al servidor web" in texto
    assert " permit tcp 192.168.10.0 0.0.0.255 host 10.0.0.5 eq 80" in texto
    assert " permit udp any any range 20 21" in texto
    assert " deny ip any any" in texto
    assert "interface GigabitEthernet0/0/0" in texto
    assert " ip access-group WEB in" in texto


def test_acl_estandar_numerada() -> None:
    config = gen.generar_acl(
        m.ConfigAcl.model_validate(
            {
                "tipo": "estandar",
                "nombre": "10",
                "reglas": [
                    {"accion": "deny", "origen": "192.168.10.5/32"},
                    {"accion": "permit", "origen": "any"},
                ],
                "aplicar": {"interfaz": "g0/0/1", "direccion": "out"},
            }
        )
    )

    texto = lineas(config.configuracion)
    assert "ip access-list standard 10" in texto
    assert " deny host 192.168.10.5" in texto
    assert " permit any" in texto
    assert any("cerca del destino" in a for a in config.advertencias)


def test_acl_detecta_reglas_que_nunca_se_evaluan() -> None:
    config = gen.generar_acl(
        acl(
            reglas=[
                {"accion": "permit", "protocolo": "ip", "origen": "10.0.0.0/8", "destino": "any"},
                {
                    "accion": "deny",
                    "protocolo": "tcp",
                    "origen": "10.1.0.0/16",
                    "destino": "8.8.8.8",
                    "puerto": 53,
                },
                {
                    "accion": "permit",
                    "protocolo": "tcp",
                    "origen": "192.168.0.0/16",
                    "destino": "any",
                    "puerto": 443,
                },
            ]
        )
    )

    assert any("regla 2" in a and "regla 1" in a for a in config.advertencias)
    assert not any("regla 3" in a for a in config.advertencias)


def test_acl_solo_deny_avisa_que_bloquea_todo() -> None:
    config = gen.generar_acl(
        acl(reglas=[{"accion": "deny", "protocolo": "ip", "origen": "any", "destino": "any"}], aplicar=None)
    )

    assert any("bloquea todo" in a for a in config.advertencias)
    assert "ip access-group" not in config.configuracion


@pytest.mark.parametrize(
    "cambios",
    [
        {"tipo": "estandar", "nombre": "150"},  # número de extendida
        {"tipo": "extendida", "nombre": "10"},  # número de estándar
        {
            "reglas": [
                {"accion": "permit", "protocolo": "icmp", "origen": "any", "destino": "any", "puerto": 80}
            ]
        },
        {"reglas": [{"accion": "permit", "protocolo": "tcp", "origen": "any"}]},  # extendida sin destino
        {"reglas": [{"accion": "permit", "protocolo": "tcp", "origen": "10.0.0.5/24", "destino": "any"}]},
        {
            "reglas": [
                {
                    "accion": "permit",
                    "protocolo": "tcp",
                    "origen": "any",
                    "destino": "any",
                    "puerto": 80,
                    "puerto_hasta": 70,
                }
            ]
        },
        {
            "tipo": "estandar",
            "nombre": "STD",
            "reglas": [{"accion": "permit", "origen": "any", "destino": "any"}],
        },
    ],
)
def test_acl_rechaza_reglas_incoherentes(cambios: dict[str, object]) -> None:
    with pytest.raises(ErrorDeDominio):
        gen.generar_acl(acl(**cambios))


def test_acl_se_aplica_en_una_subinterfaz() -> None:
    texto = lineas(gen.generar_acl(acl(aplicar={"interfaz": "g0/0/0.20", "direccion": "out"})).configuracion)

    assert "interface GigabitEthernet0/0/0.20" in texto
    assert " ip access-group WEB out" in texto
