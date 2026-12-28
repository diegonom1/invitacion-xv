<?php
// comun.php — utilidades compartidas por api/rsvp.php y la lista de confirmados:
// configuración, log, zona horaria y hash de la IP.
//
// No usa mbstring ni intl (no siempre están instalados): el texto se
// procesa con PCRE en modo /u.
declare(strict_types=1);

const RAIZ = __DIR__ . '/../..';
const ZONA_EVENTO = 'America/Mexico_City';
const ARCHIVO_LOG = RAIZ . '/logs/app.log';

date_default_timezone_set(ZONA_EVENTO);

/**
 * Lee config.php de la raíz del proyecto (protegido por .htaccess; nunca en
 * git). Lanza RuntimeException si falta o está incompleto.
 */
function cargarConfig(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }
    $ruta = RAIZ . '/config.php';
    if (!is_file($ruta)) {
        throw new RuntimeException('Falta config.php (ver config.example.php)');
    }
    $datos = require $ruta;
    if (!is_array($datos) || !isset($datos['db'], $datos['seguridad']['ip_salt'])) {
        throw new RuntimeException('config.php incompleto (ver config.example.php)');
    }
    return $config = $datos;
}

/** Una línea en logs/app.log. Nunca falla: si no puede escribir, usa error_log. */
function registrarLog(string $tipo, string $texto): void
{
    $linea = sprintf("[%s] %s: %s\n", date('Y-m-d H:i:s'), $tipo, str_replace(["\r", "\n"], ' ', $texto));
    if (@file_put_contents(ARCHIVO_LOG, $linea, FILE_APPEND | LOCK_EX) === false) {
        error_log(trim($linea));
    }
}

/**
 * IP del visitante como HMAC (no se guarda la IP real). Se usa REMOTE_ADDR
 * y no cabeceras como X-Forwarded-For, que el cliente puede falsificar
 * para saltarse el límite de envíos.
 */
function hashIp(array $config): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    return hash_hmac('sha256', $ip, (string) $config['seguridad']['ip_salt']);
}

/**
 * Un texto de assets/js/config.js (la fuente única de los datos del evento),
 * buscado con una expresión regular cuyo grupo 1 es el valor. Así PHP no
 * duplica fechas ni nombres. Lanza RuntimeException si no lo encuentra.
 */
function datoDeConfigJs(string $patron, string $descripcion): string
{
    static $js = null;
    $js ??= @file_get_contents(RAIZ . '/assets/js/config.js');
    if ($js === false || !preg_match($patron, $js, $m)) {
        throw new RuntimeException("No se encontró $descripcion en assets/js/config.js");
    }
    return $m[1];
}

/** Escapa para HTML. */
function e(?string $texto): string
{
    return htmlspecialchars($texto ?? '', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
