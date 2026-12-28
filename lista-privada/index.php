<?php
// /lista-privada/ — lista de confirmados, SOLO LECTURA y sin contraseña.
//
// OJO: antes de publicar, renombra esta carpeta a algo difícil de adivinar
// (en este repositorio el nombre es público) o ponle contraseña.
// La protege únicamente lo difícil de adivinar la ruta: no se enlaza desde
// ninguna parte del sitio, lleva noindex (meta + X-Robots-Tag) y
// Referrer-Policy: no-referrer para que la ruta no se filtre en el Referer.
// Para cambiar la ruta basta con renombrar la carpeta.
//
// - Total, tabla, buscar y ordenar (lista.js, en el navegador). Cada
//   invitado confirma solo por sí mismo: total de personas = filas.
// - ?exportar=csv descarga la lista (UTF-8 con BOM para Excel).
// - No acepta POST: no se puede modificar nada desde aquí.
declare(strict_types=1);

ini_set('display_errors', '0');

require_once __DIR__ . '/../api/lib/comun.php';
require_once __DIR__ . '/../api/lib/db.php';

header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($metodo !== 'GET' && $metodo !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit;
}

// Sin la barra final, las rutas relativas a ../assets no funcionan.
$ruta = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
if (!str_ends_with($ruta, '/') && !str_ends_with($ruta, '.php')) {
    header('Location: ' . $ruta . '/', true, 301);
    exit;
}

try {
    $pdo = conexionBd();
    $quinceanera = datoDeConfigJs("/quinceanera:\\s*\\{[^}]*?nombre:\\s*'([^']+)'/s", 'quinceanera.nombre');
    $inicial = datoDeConfigJs("/quinceanera:\\s*\\{[^}]*?iniciales:\\s*'([^']+)'/s", 'quinceanera.iniciales');
    $filas = $pdo->query(
        'SELECT nombre, apellido, mensaje, creado_en, actualizado_en
           FROM confirmaciones ORDER BY creado_en DESC, id DESC'
    )->fetchAll();
} catch (Throwable $e) {
    registrarLog('error', 'lista: ' . $e->getMessage());
    http_response_code(503);
    pagina('Lista no disponible', '<main class="lista lista--centro"><div class="glass lista__mensaje"><p>La lista no está disponible en este momento. Revisa config.php y la base de datos.</p></div></main>');
    exit;
}

if (($_GET['exportar'] ?? '') === 'csv') {
    exportarCsv($filas);
    exit;
}

paginaLista($filas, $quinceanera, $inicial);

/* ============================================================================
   CSV
   ============================================================================ */

function exportarCsv(array $filas): void
{
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="confirmados-' . date('Y-m-d') . '.csv"');
    $salida = fopen('php://output', 'w');
    fwrite($salida, "\xEF\xBB\xBF");  // BOM: Excel lo abre como UTF-8
    fputcsv($salida, ['Nombre', 'Apellido', 'Mensaje', 'Confirmó', 'Última actualización'], ',', '"', '');
    foreach ($filas as $f) {
        fputcsv($salida, [
            celdaCsv($f['nombre']), celdaCsv($f['apellido']), celdaCsv($f['mensaje'] ?? ''), $f['creado_en'], $f['actualizado_en'],
        ], ',', '"', '');
    }
    fclose($salida);
}

/** Evita que Excel ejecute fórmulas escritas en el mensaje (=, +, -, @). */
function celdaCsv(string $texto): string
{
    return preg_match('/^[=+\-@\t\r]/', $texto) ? "'" . $texto : $texto;
}

/* ============================================================================
   Vista
   ============================================================================ */

function paginaLista(array $filas, string $quinceanera, string $inicial): void
{
    $personas = count($filas);

    $renglones = '';
    foreach ($filas as $f) {
        $nombre = $f['nombre'] . ' ' . $f['apellido'];
        $actualizado = $f['actualizado_en'] !== $f['creado_en'];
        $renglones .= '
      <tr data-nombre="' . e($nombre) . '" data-fecha="' . e($f['creado_en']) . '">
        <td class="col-nombre">' . e($nombre) . '</td>
        <td class="col-mensaje">' . ($f['mensaje'] !== null ? nl2br(e($f['mensaje'])) : '<span class="texto-suave">—</span>') . '</td>
        <td class="col-fecha"><time datetime="' . e(str_replace(' ', 'T', $f['creado_en'])) . '">' . e(fechaLegible($f['creado_en'])) . '</time>'
            . ($actualizado ? '<span class="lista__actualizado">Actualizó ' . e(fechaLegible($f['actualizado_en'])) . '</span>' : '') . '</td>
      </tr>';
    }

    $tabla = $personas === 0
        ? '<div class="glass lista__mensaje"><p>Aún no hay confirmaciones.</p></div>'
        : '
  <div class="glass lista__herramientas">
    <label class="lista__campo lista__buscar">
      <span>Buscar</span>
      <input type="search" id="buscar" placeholder="Nombre o mensaje" autocomplete="off">
    </label>
    <label class="lista__campo">
      <span>Ordenar</span>
      <select id="ordenar">
        <option value="reciente">Más recientes</option>
        <option value="antiguo">Más antiguos</option>
        <option value="nombre">Nombre (A–Z)</option>
        <option value="nombre-desc">Nombre (Z–A)</option>
      </select>
    </label>
  </div>
  <p class="lista__conteo" id="conteo" aria-live="polite"></p>
  <div class="glass lista__tabla-vidrio">
    <table class="lista__tabla">
      <caption class="visualmente-oculto">Confirmaciones de asistencia</caption>
      <thead>
        <tr><th scope="col">Nombre</th><th scope="col">Mensaje</th><th scope="col">Fecha</th></tr>
      </thead>
      <tbody id="filas">' . $renglones . '
      </tbody>
    </table>
    <p class="lista__sin-resultados" id="sin-resultados" hidden>Nadie coincide con la búsqueda.</p>
  </div>';

    $contenido = '
<main class="lista">
  <header class="lista__cabecera">
    <span class="monograma" aria-hidden="true">' . e($inicial) . '</span>
    <p class="etiqueta">XV años de ' . e($quinceanera) . '</p>
    <h1 class="lista__titulo">Lista de confirmados</h1>
  </header>
  <section class="lista__totales" aria-label="Total">
    <div class="glass glass--destacada lista__total">
      <p class="lista__numero">' . $personas . '</p>
      <p class="etiqueta texto-suave">' . ($personas === 1 ? 'Persona confirmada' : 'Personas confirmadas') . '</p>
    </div>
  </section>
  ' . ($personas ? '<p class="lista__exportar"><a class="glass glass--boton" href="?exportar=csv" download>Exportar CSV</a></p>' : '') . '
  ' . $tabla . '
</main>';
    pagina('Lista de confirmados', $contenido, true);
}

/** "23 sep 2027 · 7:05 p.m." (los TIMESTAMP ya vienen en hora del evento). */
function fechaLegible(string $fecha): string
{
    static $meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    $d = new DateTimeImmutable($fecha, new DateTimeZone(ZONA_EVENTO));
    return sprintf('%d %s %s · %s %s', $d->format('j'), $meses[(int) $d->format('n') - 1], $d->format('Y'),
        $d->format('g:i'), $d->format('a') === 'am' ? 'a.m.' : 'p.m.');
}

function pagina(string $titulo, string $contenido, bool $conScript = false): void
{
    echo '<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="referrer" content="no-referrer">
  <meta name="color-scheme" content="only light">
  <meta name="theme-color" content="#F6F3F7">
  <title>' . e($titulo) . '</title>
  <link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="../assets/img/favicon-32.png" type="image/png" sizes="32x32">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Jost:wght@300;400;500&family=Pinyon+Script&display=swap">
  <link rel="stylesheet" href="../assets/css/tokens.css">
  <link rel="stylesheet" href="../assets/css/base.css">
  <link rel="stylesheet" href="../assets/css/componentes.css">
  <link rel="stylesheet" href="lista.css">
  ' . ($conScript ? '<script src="lista.js" defer></script>' : '') . '
</head>
<body>
  <div class="fondo" aria-hidden="true">
    <div class="fondo__capa">
      <div class="fondo__mancha fondo__mancha--1"></div>
      <div class="fondo__mancha fondo__mancha--2"></div>
      <div class="fondo__mancha fondo__mancha--3"></div>
      <div class="fondo__mancha fondo__mancha--4"></div>
    </div>
  </div>
' . $contenido . '
</body>
</html>';
}
