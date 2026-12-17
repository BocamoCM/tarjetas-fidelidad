# Fideliza — tarjetas de fidelidad para iPhone y Android

Plataforma multi‑negocio de tarjetas de sellos. Cada negocio tiene su propia tarjeta con diseño personalizado. Sus clientes la guardan en el móvil sin descargar ninguna app: es una PWA que funciona en iPhone y Android.

![Panel de administración](docs/capturas/12-admin-negocios.png)

## Cómo funciona

| Quién | Qué hace | Dónde |
|---|---|---|
| **Tú (administrador)** | Das de alta negocios, diseñas su tarjeta y creas el acceso del personal | `https://tu-dominio/admin` |
| **El negocio** | Escanea la tarjeta del cliente con su móvil y pone sellos o canjea premios | `https://tu-dominio/panel` |
| **El cliente** | Escanea el QR del mostrador, se apunta y guarda la tarjeta en su pantalla de inicio | `https://tu-dominio/b/<negocio>` |

1. **Alta de un negocio (2 minutos):** *Negocios → Nuevo negocio*. Eliges una plantilla, el nombre, cuántos sellos hacen falta, el premio y el usuario del personal.
2. **Diseño:** en la pestaña *Diseño* cambias el logo, el color, el acabado (*opaco* o *cristal*), la fotografía de fondo, la tipografía, el icono y la forma de los sellos. La vista previa se actualiza al momento.
3. **Cartel:** desde el panel del negocio, *Cartel con QR* genera un cartel A4, A5 o una pegatina para imprimir o guardar en PDF.
4. **El cliente** escanea el QR, deja su nombre y teléfono y recibe su tarjeta. La página le explica cómo añadirla a la pantalla de inicio (Safari en iPhone, Chrome en Android).
5. **En caja**, el personal pulsa *Escanear tarjeta*, apunta al QR del cliente y pulsa **+1 sello**. El cliente ve aparecer el sello en su móvil al instante. Si la cámara falla, puede teclear el código de 6 letras.
6. **Con la tarjeta completa** aparece el botón **Canjear premio**. Los sellos sobrantes se conservan.

Otras funciones:

- Aviso de **posible duplicado** si a un cliente se le puso un sello hace menos de 10 minutos.
- Botón para **quitar un sello** puesto por error.
- **Recuperación de la tarjeta:** si el cliente cambia de móvil, el negocio lo busca por teléfono y le muestra un QR para recuperarla.
- **Exportación a CSV** de los clientes de cada negocio.
- **Estadísticas por negocio:** sellos de hoy, clientes activos y premios canjeados.
- El cliente puede **borrar su tarjeta y sus datos** desde la propia tarjeta (RGPD).
- Cada negocio solo ve a sus clientes. El administrador puede entrar en el panel de cualquier negocio.
- La tarjeta se abre aunque no haya cobertura: muestra la última versión vista.
- **Modo oscuro automático** en el panel.

## Stack

| Pieza | Elección | Por qué |
|---|---|---|
| Servidor | **Node.js 22 + Express 5** | Sencillo, rápido, sin pasos de compilación |
| Vistas | **EJS** (HTML renderizado en servidor) | Carga instantánea en móviles baratos y nada que compilar |
| Base de datos | **PostgreSQL 16** | Transacciones para que nunca se pierda ni duplique un sello |
| HTTPS | **Caddy 2** | Certificado de Let's Encrypt automático. La cámara del móvil exige HTTPS |
| Imágenes | **sharp** | Redimensiona logos y fotos y genera el icono de la app de cada negocio |
| QR | `qrcode` (generar) + `html5-qrcode` (escanear con la cámara) | |
| Sesiones | `express-session` guardadas en Postgres | Siguen activas tras reiniciar |
| Despliegue | **Docker Compose** | Un solo comando |

Tipografías autoalojadas: no se hacen llamadas a Google Fonts.

### Diseño

La interfaz sigue el sistema de diseño **Apple** de [open-design](https://github.com/nexu-io/open-design) (`design-systems/apple`). Sus tokens están en el `:root` de `public/css/app.css`. Las claves:

- **Superficies:** neutros blanco, `#f5f5f7` y negro, con cabeceras negras («capítulos») que alternan con zonas claras.
- **Acento:** un solo azul de acción, `#0071e3`.
- **Tipografía:** SF Pro Display y SF Pro Text (Inter como sustituta).
- **Formas y profundidad:** bordes finos en lugar de sombras, radios por niveles (8, 12, 18 y 28 px, y cápsula de 980 px).
- **Navegación y movimiento:** barra oscura translúcida y animaciones con desaceleración suave, sin rebotes.

Las tarjetas de cada negocio usan sus propios colores, con acabado opaco o cristal (*liquid glass*).

## Instalación en tu servidor

Necesitas un servidor con Docker y un dominio o subdominio que apunte a su IP (registro DNS de tipo `A`). Los puertos 80 y 443 deben estar abiertos en el cortafuegos.

```bash
git clone https://github.com/BocamoCM/tarjetas-fidelidad.git
cd tarjetas-fidelidad
./scripts/init-env.sh fidelidad.tudominio.com tu-email@tudominio.com   # crea .env con claves aleatorias
./scripts/deploy.sh                                                   # construye, arranca y comprueba
```

`init-env.sh` muestra la contraseña del administrador una sola vez: apúntala y cámbiala en *Cuenta* tras el primer acceso. En uno o dos minutos tendrás `https://tu-dominio` con certificado válido.

> Para ver datos de ejemplo, pon `SEED_DEMO=true` en `.env` antes del primer arranque. Se crean *Café Aroma* y *Barbería Navaja*. El personal entra con `cafe@demo.local` o `barberia@demo.local` y la contraseña `demo1234`.

### Dar de alta un negocio

Desde el panel (*Negocios → Nuevo negocio*) o desde una carpeta en `negocios/`, que deja el diseño guardado en el repositorio:

```
negocios/novaimatge/
  negocio.json   # nombre, sellos, premio, plantilla y diseño
  logo.png       # opcional: se aplica a la tarjeta y al icono de la app
  fondo.jpg      # opcional: fotografía de fondo
```

Al arrancar, la aplicación crea sola los negocios de `negocios/` que aún no existan (si ya existen no los toca, para no pisar los cambios hechos desde el panel). Para forzar que se apliquen los cambios de la carpeta, o crear el usuario de recepción:

```bash
docker compose exec app node src/negocio.js negocios/novaimatge --personal email-de-recepcion@ejemplo.com
```

Actualiza el negocio sin tocar a sus clientes y, con `--personal`, crea un usuario de mostrador con contraseña aleatoria que se muestra una sola vez. Tras añadir o cambiar ficheros en `negocios/`, ejecuta antes `./scripts/deploy.sh`.

### Actualizar

```bash
./scripts/deploy.sh
```

Hace `git pull`, reconstruye y espera a que la aplicación responda. Las migraciones de la base de datos se aplican solas al arrancar.

### Copias de seguridad

```bash
./scripts/backup.sh
```

Guarda la base de datos y las imágenes en `backups/` y borra las copias de más de 30 días. Para programarla cada noche con cron:

```
0 3 * * * cd /ruta/a/tarjetas-fidelidad && ./scripts/backup.sh >> backups/backup.log 2>&1
```

Para restaurar una copia de la base de datos:

```bash
docker compose exec -T db pg_restore -U fideliza -d fideliza --clean < backups/db-AAAAMMDD-HHMMSS.dump
```

### Si ya tienes Nginx u otro proxy en el servidor

Quita el servicio `caddy` de `docker-compose.yml` y apunta tu proxy a `127.0.0.1:3000`. Pon `PUBLIC_URL=https://tu-dominio` en `.env`.

## Desarrollo local sin Docker

```bash
npm install
# Necesitas un PostgreSQL local con la base "fideliza"
DATABASE_URL=postgres://usuario:clave@localhost:5432/fideliza \
ADMIN_PASSWORD=admin1234 SEED_DEMO=true npm run dev
```

Abre http://localhost:3000. La cámara funciona en `localhost` sin HTTPS.

## Estructura

```
src/
  server.js            arranque, sesiones, rutas
  routes/admin.js      tu panel: negocios, diseño, personal
  routes/panel.js      panel del negocio: escáner, clientes, sellos, cartel
  routes/public.js     página de alta y tarjeta del cliente (PWA)
  lib/design.js        plantillas y opciones de diseño
  lib/loyalty.js       reglas de sellos y premios (con transacciones)
  negocio.js           alta de un negocio desde negocios/<carpeta>
negocios/              configuración y logos de cada negocio
scripts/               init-env.sh, deploy.sh, backup.sh
migrations/            esquema SQL
views/                 plantillas HTML
public/                CSS y JS del navegador
```

## Capturas

| Cliente (iPhone) | Personal (Android) | Editor de diseño |
|---|---|---|
| ![](docs/capturas/02-tarjeta-cliente.png) | ![](docs/capturas/05-sellar-cliente.png) | ![](docs/capturas/10-editor-diseno.png) |
