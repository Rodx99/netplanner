# NetPlanner

Resuelve ejercicios de VLSM en el navegador. Escribes la red y cuántos hosts necesita cada subred, y la página
dibuja el plan, explica la cuenta paso a paso y arma la configuración Cisco para pegar en Packet Tracer. No hay
nada que instalar y lo que escribes no sale de tu navegador.

**Pruébalo en vivo:** <https://rodx99.github.io/netplanner/>

**In English:** NetPlanner solves VLSM exercises in the browser: it draws the subnet plan, explains the math step
by step and writes the Cisco router and switch configuration to paste into Packet Tracer. No install, no account,
no server. The page is available in English and Spanish. Try it live: <https://rodx99.github.io/netplanner/>

![Plan VLSM: formulario, mapa de direcciones y tabla](docs/frontend.png)

## Qué hace

- **Plan VLSM:** reparte la red de la subred más grande a la más chica y la dibuja como un mapa, con su tabla.
- **Cuenta paso a paso:** muestra de dónde sale cada prefijo, cada máscara y cada dirección de inicio.
- **Configuración para Packet Tracer:** un bloque para el router (subinterfaces 802.1Q y DHCP) y otro para el
  switch (VLAN y puerto troncal). Se eligen los números de VLAN, las interfaces y el DNS. Si el switch es un 3560
  u otro que también admite ISL, una casilla agrega `switchport trunk encapsulation dot1q`, que esos equipos piden
  antes de aceptar el modo troncal.
- **OSPF y ACL:** dos pestañas más en la configuración. OSPF anuncia todas las subredes del plan en el área 0, con
  router-id, proceso, las subinterfaces LAN como pasivas y la ruta por defecto si se pide. La ACL, estándar o
  extendida, se arma regla por regla con origen y destino elegidos del plan, any o escritos, y se aplica en la
  interfaz que se elija. Avisa las reglas que nunca se evalúan porque una anterior ya decide ese tráfico.
- **Subredes IPv6:** arriba se elige entre IPv4 (VLSM) e IPv6. IPv6 reparte un prefijo en subredes iguales mientras
  se escribe, dice de qué tipo es (documentación, enlace local, ULA, multicast o unicast global) y cuántas subredes
  hay en total, aunque sean 2¹²⁸. Muestra hasta las primeras 1024.
- **Consejos:** avisa, por ejemplo, si una subred queda llena y el router le quita lugar a un equipo.
- **Modo práctica:** oculta las respuestas y deja escribir la red, el primer y el último host y el broadcast de cada
  subred. "Comprobar" marca cada dato bien o mal (acepta el prefijo o la máscara y espacios de más), "Ver respuestas"
  muestra el plan y "Ejercicio al azar" arma uno nuevo.
- **Link para compartir:** el ejercicio viaja dentro del link, sin cuentas ni servidor. Con `modo=practica` abre con
  las respuestas ocultas y con `herramienta=ipv6`, en la sección IPv6.

![Cuenta paso a paso y configuración para Packet Tracer](docs/configuracion.png)

![Modo práctica: cada subred con sus cuatro campos y la corrección](docs/practica.png)

El repositorio incluye además una **API REST en Python** para usar los mismos cálculos desde otros programas. Suma
la detección de redes solapadas.

## Tecnologías

- **Página:** React 19 · TypeScript · Vite · Vitest · Testing Library · Playwright
- **API:** Python 3.14 · FastAPI · Pydantic 2 · Jinja2 · pytest · Ruff · mypy (modo estricto) · uv
- **Despliegue:** GitHub Actions y GitHub Pages para la página · Docker Compose para usar todo en local

## Arquitectura

```mermaid
graph LR
  Persona[Navegador] --> Web[página · React]
  Web --> Ts[dominio e ios<br/>en TypeScript]
  Programa[Otros programas] -- HTTP --> Api[api<br/>rutas, errores, límite de cuerpo]
  Api --> Ios[ios<br/>modelos, generadores, plantillas Jinja2]
  Api --> Dom[dominio<br/>IPv4, VLSM, IPv6, solapamientos, interfaces]
  Ios --> Dom
  Ts <-. tests/paridad .-> Ios
```

- **frontend/src/dominio** y **frontend/src/ios:** el cálculo y la configuración de la página, en módulos puros que
  no conocen React ni el navegador.
- **frontend/src/i18n:** los textos en español e inglés. Un texto sin traducir no compila.
- **src/netplanner/dominio:** cálculos puros sobre el módulo `ipaddress` de Python, sin dependencias de FastAPI.
- **src/netplanner/ios:** valida la coherencia de cada configuración y la genera con plantillas Jinja2.
- **src/netplanner/api:** expone todo por HTTP y traduce los errores a `application/problem+json`.

La página no llama a la API. Ninguna de las dos guarda datos.

## Requisitos

- Para la página: Node.js 22.18 o superior.
- Para la API: [uv](https://docs.astral.sh/uv/), que instala Python 3.14 si falta.
- O Docker con Docker Compose para levantar las dos.

## Instalación

La página:

```bash
cd frontend
npm ci
npm run dev        # http://localhost:5173
```

La API:

```bash
uv sync
uv run uvicorn netplanner.main:app --reload
```

Las dos con Docker:

```bash
docker compose up -d --build
```

- Página: <http://localhost:3000>. Abre con un ejemplo ya resuelto.
- Swagger: <http://localhost:8000/docs>. Cada endpoint trae un ejemplo listo para **Try it out**.

![Documentación Swagger](docs/swagger.png)

## Documentación de la API

Con la API corriendo, Swagger está en <http://localhost:8000/docs> (FastAPI lo genera del código).

| Método | Endpoint | Descripción |
|---|---|---|
| GET | `/api/v1/subnet?cidr=192.168.1.0/26` | Red, broadcast, máscara, wildcard, rango de hosts, clase y si es privada |
| POST | `/api/v1/vlsm` | Plan VLSM a partir de una red y una lista de requerimientos de hosts |
| POST | `/api/v1/ipv6/subnet` | Subdivide un prefijo IPv6 (lista hasta 1024 subredes) |
| POST | `/api/v1/validate/overlap` | Pares de redes que se solapan y cuál contiene a cuál |
| POST | `/api/v1/config/vlan` | VLAN, puertos de acceso y troncales (con `encapsulacion_dot1q` para el 3560) |
| POST | `/api/v1/config/router-on-a-stick` | Subinterfaces 802.1Q para enrutamiento entre VLAN |
| POST | `/api/v1/config/dhcp` | Pools DHCPv4 con direcciones excluidas |
| POST | `/api/v1/config/ospf` | OSPFv2 de área única con wildcard e interfaces pasivas |
| POST | `/api/v1/config/acl` | ACL estándar o extendida, nombrada o numerada, y su aplicación |
| GET | `/health` | Estado de la API |

Los endpoints de configuración responden `{"configuracion": "...", "advertencias": [...]}`. Con
`?formato=texto` devuelven solo la configuración en `text/plain`:

```console
$ curl -X POST "localhost:8000/api/v1/config/ospf?formato=texto" -H "Content-Type: application/json" \
    -d '{"router_id": "1.1.1.1", "redes": [{"red": "192.168.10.0/24"}, {"red": "10.0.0.0/30"}]}'
! Generado por NetPlanner
configure terminal
router ospf 1
 router-id 1.1.1.1
 network 192.168.10.0 0.0.0.255 area 0
 network 10.0.0.0 0.0.0.3 area 0
exit
end
```

La colección de [Bruno](https://www.usebruno.com/) en `docs/bruno` tiene una petición por endpoint.

Hay una sola variable de entorno, `CORS_ORIGINS`: los orígenes permitidos, separados por coma. Viene vacía y solo
hace falta si otra web llama a la API. Para cambiarla, copia `.env.example` a `.env`.

## Pruebas

```bash
uv run pytest --cov      # 143 pruebas (las 2 de Batfish se saltan), cobertura mínima exigida: 90 %
uv run ruff check src tests
uv run mypy src tests

cd frontend
npm run test:coverage    # 543 pruebas, cobertura mínima exigida: 80 %
npm run typecheck
npm run lint
npx playwright install chromium
npm run test:e2e         # 24 pruebas en un navegador real, en tamaño celular y computadora
```

Con `BASE_URL`, las pruebas de navegador usan una copia ya levantada en vez de compilar la página. Por
ejemplo, contra el Docker: `docker compose up -d --build` y `BASE_URL=http://localhost:3000 npm run test:e2e`.

La configuración generada también se lee con [Batfish](https://batfish.org), que usa la gramática de los
equipos Cisco y marca cada línea que no reconoce. Necesita Docker; la versión de Batfish (2026.08.27.3685)
queda fija, igual que en CI:

```bash
docker run -d --name batfish -p 127.0.0.1:9996:9996 \
  batfish/batfish@sha256:7909378197c5a3974f2e8180af58cef0ca17b74d1cd9ba39f2d1fddb64737e55
BATFISH_HOST=localhost uv run --group batfish pytest -m batfish -v
```

- **Paridad:** `tests/paridad` inventa 500 ejercicios, los resuelve con el código de la página y con la API, y
  exige que den el mismo plan, el mismo motivo y las mismas cifras cuando el plan no se puede armar, y el mismo
  texto de configuración. Lo mismo con 500 OSPF y 500 ACL al azar (el mismo texto y los mismos avisos) y con 500
  prefijos IPv6, 4 de cada 10 cerca de los bordes de cada tipo de dirección. Las opciones que una rechaza también
  tiene que rechazarlas la otra. Necesita Node.js.
- **Batfish:** `tests/ios_batfish` arma la configuración del router y del switch de 50 ejercicios al azar,
  OSPF y ACL de otros 20 y los ejemplos de la documentación, y exige que Batfish lea cada archivo sin líneas
  desconocidas. Hay una sola excepción, anotada con su motivo: `encapsulation dot1Q N native`, que IOS y
  Packet Tracer aceptan y Batfish todavía no. En CI corre en su propio trabajo, `ios`.
- **Unitarias:** cálculos de subredes, VLSM, IPv6, solapamientos, nombres de interfaz y cada generador IOS,
  incluidas sus validaciones y advertencias.
- **API:** códigos de respuesta, formato de errores, salida en texto, límite de tamaño del cuerpo y que
  cada ejemplo de la documentación funcione.
- **Página:** resolver, configurar, copiar, compartir, links dañados, cambio de idioma y uso con teclado.
- **En el navegador:** lo mismo sobre la página compilada, además de usarla sin conexión y comprobar que no manda
  datos afuera.

## Decisiones técnicas

De la página:

- **Todo en el navegador:** así no hay servidor que mantener ni que despertar, y sigue funcionando si se corta la
  conexión. El precio es tener el cálculo escrito dos veces; la prueba de paridad impide que se separen. Por
  ejemplo, Python redondea 3,125 a 3,12 y JavaScript a 3,13; la página respeta el de Python.
- **Nada sale del navegador:** la página no manda lo que escribes a ningún lado, y su Content-Security-Policy
  bloquea las conexiones que se usan para enviar datos (`fetch`, XHR, WebSocket y beacons) y los recursos de otros
  sitios. El ejercicio va en el link después de `#`, la parte que nunca se manda al servidor.
- **Nombres de verdad:** «Sala de profesores» o «Administración» se aceptan tal cual. Para IOS se pasan a una sola
  palabra sin acentos y sin repetir, porque el switch y el DHCP no admiten otra cosa.
- **Listo para pegar:** el bloque empieza con `enable`, porque en un equipo recién abierto `configure terminal`
  falla.
- **Enlaces:** las subredes de hasta 2 hosts se toman como enlace entre routers y no llevan VLAN.

Del cálculo y la API:

- **VLSM de mayor a menor:** al asignar primero las subredes grandes, cada bloque empieza alineado a su
  tamaño y no quedan huecos. Con empate se respeta el orden de entrada. El plan informa el espacio libre
  como bloques CIDR reutilizables.
- **Prefijos /31 y /32:** se reportan con sus 2 y 1 direcciones utilizables (RFC 3021), pero el VLSM
  usa /30 como mínimo, como en CCNA.
- **Validación antes de generar:** VLAN reservadas (1, 1002-1005), VLAN no definidas en troncales o
  puertos, interfaces repetidas, gateways que son dirección de red o broadcast, redes solapadas entre
  subinterfaces o pools, números de ACL fuera de rango y redes con bits de host en una ACL.
- **Sin inyección de comandos:** todo texto que llega a la configuración (nombres, descripciones,
  dominios) pasa por un patrón estricto, porque un salto de línea en un nombre colaría comandos en lo que
  se pegará en el equipo. Después de generar se comprueba que no haya caracteres de control.
- **Interfaces:** se aceptan abreviaturas (`g0/0/1`, `fa0/1`, `s0/1/0`) y se escriben con el nombre
  completo.
- **Advertencias de diseño:** VLAN nativa 1, reglas de ACL que nunca se evalúan porque una anterior ya
  cubre ese tráfico, ACL que solo tiene deny, pools sin DNS, varias áreas OSPF y ubicación recomendada de
  cada tipo de ACL.
- **Errores:** los datos mal formados responden 400 y los imposibles de cumplir 422, ambos como
  `application/problem+json`. Los campos desconocidos se rechazan para no ignorar errores de tipeo.
- **Límites:** cuerpo de 256 KB como máximo (también sin `Content-Length`) y tope en cada lista, para que
  ninguna petición dispare un cálculo desproporcionado.

De la interfaz y el despliegue:

- **Mapa proporcional:** cada bloque ocupa el ancho que le toca por su tamaño, con un mínimo de 4 px
  para que un /30 dentro de un /16 siga visible. Pasar el cursor o el foco del teclado por un bloque
  resalta su fila en la tabla; pasar el cursor por una fila resalta su bloque. En el celular, el detalle se lee
  debajo al tocar un bloque.
- **Accesible:** etiquetas en cada campo, errores anunciados con `role="alert"`, todo navegable con teclado,
  colores con contraste AA, modo oscuro automático y sin animaciones si el sistema pide movimiento reducido.
- **Cabeceras de seguridad en nginx:** la misma Content-Security-Policy más bloqueo de iframes, `nosniff` y
  `no-referrer`. Estas tres solo valen con Docker: GitHub Pages no deja configurar cabeceras.
- **Contenedores:** usuario sin privilegios, sistema de archivos de solo lectura, sin capacidades extra y
  puertos publicados solo en `127.0.0.1`.

## Próximos pasos

- Validar las configuraciones generadas en Packet Tracer.
- Que OSPF y la ACL viajen en el link, como el resto del ejercicio: hoy se arman de nuevo al abrirlo.
- Más generadores: rutas estáticas, seguridad de puertos y SLAAC/DHCPv6.

## Autor

Rodrigo Robles López · [Portafolio](https://rodx99.github.io/Rodx/) · [GitHub](https://github.com/Rodx99)

## Licencia

[MIT](LICENSE)

Proyecto independiente, sin relación con Cisco. Cisco y Packet Tracer son marcas de Cisco Systems, Inc.
