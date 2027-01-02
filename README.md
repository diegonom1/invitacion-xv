# Invitación web de XV años

[![Demo en línea](https://img.shields.io/badge/demo-en%20l%C3%ADnea-2ea44f)](https://diegonom1.github.io/invitacion-xv/)
![PHP 8.1+](https://img.shields.io/badge/PHP-8.1%2B-777BB4?logo=php&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?logo=mysql&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![GSAP](https://img.shields.io/badge/GSAP-88CE02?logo=greensock&logoColor=black)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Invitación web interactiva de XV años con confirmación de asistencia. Es una sola página pensada primero para el celular, porque se comparte por WhatsApp, y también se adapta a escritorio.

> **Los datos personales se sustituyeron por datos de ejemplo.** Los nombres, lugares, fechas, enlaces de mapas y mensajes de este repositorio son ficticios. La canción original se cambió por una melodía de relleno.

<p align="center">
  <img src="capturas/apertura.gif" width="300" alt="El sobre se abre, sale la tarjeta y vuelan las mariposas">
</p>

**[Ver la demo](https://diegonom1.github.io/invitacion-xv/)** · [Ver el itinerario durante el evento](https://diegonom1.github.io/invitacion-xv/?now=2027-10-16T19:30)

La demo está en GitHub Pages, que no ejecuta PHP. Ahí el formulario simula la respuesta y no envía los datos. La lista privada solo funciona al correr el proyecto con PHP y MySQL.

| | |
|---|---|
| **Uso real** | Se usó en un evento real y recibió más de 12 confirmaciones de asistencia. |
| **Mi rol** | Proyecto individual. La construí por fases con asistencia de IA para escribir el código: definí qué debía hacer y cómo debía verse, probé cada fase y la publiqué para el evento. |
| **Backend** | PHP y MySQL con consultas preparadas, IP guardada como HMAC, límite de envíos por IP, campo trampa antispam y lista privada con contraseña, sesión segura y token CSRF. |

## Funciones

- **Animación de apertura:** un sobre con sello de cera que se rompe al tocarlo. La tarjeta sale, vuelan mariposas y empieza la música.
- **Secciones:** portada, cuenta regresiva, familia, ceremonia y fiesta con ubicación, vestimenta, regalos, confirmación y despedida.
- **Itinerario en vivo:** un panel que marca qué momento está en curso, cuál sigue y cuánto falta.
- **Código de vestimenta:** en su propia tarjeta con íconos.
- **Agregar al calendario:** Google Calendar o archivo `.ics`.
- **Confirmación de asistencia:** formulario con validación en vivo, aviso si falla la red y cierre automático en la fecha límite.
- **Lista privada para la anfitriona:** total de confirmados, búsqueda, orden y exportación a CSV. Pide contraseña y es de solo lectura.
- **Accesibilidad:** navegación con teclado, textos para lectores de pantalla y respeto a `prefers-reduced-motion`.

## Capturas

| Sobre de apertura | Portada | Cuenta regresiva |
|---|---|---|
| ![Sobre cerrado con sello de cera](capturas/sobre.png) | ![Portada con el nombre y la fecha](capturas/portada.png) | ![Cuenta regresiva y botón de calendario](capturas/contador.png) |

| Ceremonia y fiesta | Itinerario | Confirmación |
|---|---|---|
| ![Tarjetas de la misa y la fiesta](capturas/eventos.png) | ![Panel del itinerario](capturas/itinerario.png) | ![Formulario de confirmación](capturas/confirmacion.png) |

**Lista privada para la anfitriona** (con confirmaciones inventadas)

![Lista de confirmados con total, búsqueda y tabla](capturas/lista.png)

## En el celular

| Portada | Cuenta regresiva | Itinerario en curso | Confirmación |
|---|---|---|---|
| ![Portada en celular](capturas/movil-portada.png) | ![Cuenta regresiva en celular](capturas/movil-contador.png) | ![Itinerario en curso en celular](capturas/movil-itinerario.png) | ![Formulario en celular](capturas/movil-confirmacion.png) |

## Cómo funciona el backend

El formulario envía un JSON por `POST` a `api/rsvp.php`, que sigue este orden:

1. **Revisa la petición:** método, tamaño máximo de 4 KB, que sea JSON y que venga del mismo sitio (cabecera `Origin`).
2. **Revisa la fecha límite**, que lee de `assets/js/config.js` para no tenerla escrita en dos lugares.
3. **Aplica el rate limiting** por IP.
4. **Revisa el campo trampa** y valida los datos en el servidor.
5. **Guarda la confirmación** en MySQL con PDO y consultas preparadas, dentro de una transacción.
6. **Registra un aviso** en `logs/app.log`. Si el aviso falla, la confirmación ya quedó guardada.

### Nombres normalizados para evitar duplicados

El nombre completo se guarda también en una versión simplificada: minúsculas, sin acentos, con los guiones como espacios y sin espacios dobles. Así, `María José Pérez-López` y `maria jose perez lopez` son la misma persona.

Esa versión tiene un índice `UNIQUE` en la tabla `confirmaciones`. Si alguien confirma dos veces, se actualiza su registro en lugar de crear otro. Si dos envíos iguales llegan al mismo tiempo, el segundo choca con el índice, se reintenta y termina como actualización.

### IP protegida con HMAC-SHA256

La IP real no se guarda en la base de datos. Se guarda su HMAC-SHA256, calculado con una clave secreta de `config.php` (`ip_salt`). Esto permite reconocer envíos de una misma IP sin almacenarla. Un hash simple no bastaría: hay tan pocas direcciones IPv4 que se podrían probar todas, y la clave secreta lo impide mientras no se filtre.

### Rate limiting con la tabla `intentos`

Cada envío que llega a este paso agrega una fila a `intentos` con el hash de la IP y la hora. Si una IP ya hizo 5 envíos en los últimos 60 minutos, la API responde `429` e indica cuánto esperar en la cabecera `Retry-After`. El máximo se cambia en `config.php`, y las filas de más de un día se borran solas. La misma tabla limita los intentos de inicio de sesión de la lista privada.

### Campo trampa antispam

El formulario incluye un campo oculto (`sitio_web`) que una persona no ve, pero que muchos bots llenan. Si llega con contenido, la API responde como si todo hubiera salido bien y no guarda nada.

### Inicio de sesión de la lista privada

`lista-privada/` pide una contraseña antes de mostrar o exportar datos:

- **Contraseña:** `config.php` guarda solo su hash, creado con `password_hash`, y PHP lo comprueba con `password_verify`. La plantilla lo trae vacío y, mientras no pongas el tuyo, la lista no se abre.
- **Sesión:** al entrar se genera un identificador nuevo con `session_regenerate_id`. La cookie es `HttpOnly` y `SameSite=Strict`, y también `Secure` cuando hay HTTPS.
- **Límite de intentos:** después de 5 contraseñas incorrectas desde la misma IP en 15 minutos, responde `429` y hay que esperar, aunque la siguiente sea correcta. Usa la tabla `intentos` y el mismo HMAC de la IP. Ambos valores se cambian en `config.php`.
- **Formularios:** entrar y salir llevan un token CSRF.
- **Cerrar sesión:** el botón borra la sesión en el servidor y la cookie.
- **Exportación a CSV segura:** si un nombre o mensaje empieza con `=`, `+`, `-` o `@`, se le antepone un apóstrofo para que Excel no lo ejecute como fórmula.

La página tampoco se enlaza desde la invitación y pide a los buscadores no indexarla. Publica el sitio con HTTPS para que la contraseña viaje cifrada.

## Pruebas

El cálculo del itinerario en vivo (qué momento está en curso, cuál sigue y cuánto falta) tiene 18 pruebas en `_dev/tests/itinerario.test.html`, que se corren en el navegador. Cubren casos como la medianoche del día del evento y el cierre exacto a las 2:00.

## Tecnologías

- HTML, CSS y JavaScript (módulos ES), sin framework ni paso de compilación
- [GSAP](https://gsap.com/) con ScrollTrigger y MotionPathPlugin, incluidos en `assets/vendor/`
- PHP 8.1 o superior con PDO
- MySQL 8 o MariaDB 10.4+
- Apache o LiteSpeed (`.htaccess`) para producción
- Google Fonts: Cormorant Garamond, Jost y Pinyon Script

## Estructura de carpetas

```
.
├── index.html              Página de la invitación
├── config.example.php      Plantilla de configuración
├── .htaccess               Bloqueo de archivos sensibles, compresión y caché
├── api/
│   ├── rsvp.php            Recibe y guarda las confirmaciones
│   └── lib/                Conexión, validación, sesión, hash de IP y avisos
├── assets/
│   ├── css/                Variables, base, componentes y animaciones
│   ├── js/                 Un módulo por función; config.js tiene los datos del evento
│   ├── img/  svg/  audio/  Imágenes, ilustraciones y melodía de relleno
│   └── vendor/             GSAP y sus plugins
├── capturas/               Imágenes de este README
├── lista-privada/          Lista de confirmados para la anfitriona
├── sql/schema.sql          Tablas de la base de datos
├── logs/                   Aquí se crea app.log (no se sube a git)
└── _dev/                   Pruebas del itinerario y generador de imágenes
```

## Correrlo en local

Necesitas PHP 8.1+ con `pdo_mysql` y MySQL 8 o MariaDB.

1. Clona el repositorio:

   ```bash
   git clone https://github.com/diegonom1/invitacion-xv.git
   cd invitacion-xv
   ```

2. Crea la base y el usuario. Entra a MySQL con `sudo mysql` (o `mysql -u root -p`) y ejecuta:

   ```sql
   CREATE DATABASE invitacion_xv CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'tu_usuario'@'localhost' IDENTIFIED BY 'tu_contraseña';
   GRANT ALL ON invitacion_xv.* TO 'tu_usuario'@'localhost';
   ```

3. Crea las tablas:

   ```bash
   mysql -u tu_usuario -p invitacion_xv < sql/schema.sql
   ```

4. Copia la plantilla y escribe en `config.php` tu base, usuario, contraseña, una clave para `ip_salt` y el hash de la contraseña de la lista:

   ```bash
   cp config.example.php config.php
   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"   # clave para ip_salt
   php -r "echo password_hash('tu_clave', PASSWORD_DEFAULT), PHP_EOL;"   # hash para lista.password_hash
   ```

5. Inicia el servidor:

   ```bash
   php -S localhost:8000
   ```

Después abre:

- Invitación: <http://localhost:8000>
- Lista privada: <http://localhost:8000/lista-privada/>
- Pruebas del itinerario: <http://localhost:8000/_dev/tests/itinerario.test.html>
- Simular la noche del evento: <http://localhost:8000/?now=2027-10-16T19:30>

El servidor de PHP es solo para desarrollo e ignora los `.htaccess`. Antes de publicar, pon `permitirNowDebug: false` en `assets/js/config.js`, cambia las direcciones `diegonom1.github.io` de `index.html` por las tuyas y no subas `_dev/` ni `sql/`.

## Personalizarla

Los nombres, fechas, lugares, textos e itinerario están en `assets/js/config.js`. El título y la descripción que se ven al compartir el enlace están en `index.html`. La imagen para compartir se edita en `_dev/og/` y se regenera con:

```bash
node _dev/og/generar.mjs http://localhost:8000
```

## Licencia

El código de este proyecto se publica con la [licencia MIT](LICENSE).

Los archivos de `assets/vendor/` (GSAP, ScrollTrigger y MotionPathPlugin) no están incluidos en ella: son de GreenSock y tienen [su propia licencia](https://gsap.com/standard-license).
