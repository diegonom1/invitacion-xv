<?php
// rsvp.php — recibe la confirmación (POST JSON), la guarda y después avisa.
//
// Entrada: {"nombre", "apellido", "mensaje"?, "sitio_web": ""}
//          Cada invitado confirma solo por sí mismo: personas siempre es 1
//          (si llega "personas" se ignora).
// Salida:  {"ok": true, "actualizado": bool, "nombre": "…", "mensaje": "…"}
//          {"ok": false, "error": "…", "campos"?: {"nombre": "…"}}
//
// Códigos: 201 nueva · 200 actualizada · 400 JSON inválido · 403 otro origen
// · 405 no es POST · 410 pasó la fecha límite · 413 demasiado grande
// · 415 no es JSON · 422 datos inválidos · 429 demasiados envíos · 500/503 error.
//
// Orden: primero se guarda en BD y DESPUÉS se intenta avisar; un fallo del
// aviso nunca hace fallar la confirmación.
declare(strict_types=1);

ini_set('display_errors', '0');

require_once __DIR__ . '/lib/comun.php';
require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/validacion.php';
require_once __DIR__ . '/lib/notificador.php';

const MAX_BYTES = 4096;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');

function responder(int $codigo, array $cuerpo): never
{
    http_response_code($codigo);
    echo json_encode($cuerpo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fallar(int $codigo, string $error, array $extra = []): never
{
    responder($codigo, ['ok' => false, 'error' => $error] + $extra);
}

// --- Petición ----------------------------------------------------------------

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fallar(405, 'Solo se aceptan envíos del formulario.');
}

if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_BYTES) {
    fallar(413, 'El envío es demasiado grande.');
}
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
    fallar(415, 'El envío debe ser JSON.');
}

// Solo desde la propia invitación (si el navegador manda Origin).
$origen = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origen !== '' && parse_url($origen, PHP_URL_HOST) !== parse_url('//' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST)) {
    fallar(403, 'Envío no permitido.');
}

$cuerpo = file_get_contents('php://input', false, null, 0, MAX_BYTES + 1);
if ($cuerpo === false || strlen($cuerpo) > MAX_BYTES) {
    fallar(413, 'El envío es demasiado grande.');
}
$entrada = json_decode($cuerpo, true);
if (!is_array($entrada) || array_is_list($entrada)) {
    fallar(400, 'No se pudo leer el envío. Intenta de nuevo.');
}

try {
    $config = cargarConfig();
    $limite = fechaLimiteRsvp();
} catch (Throwable $e) {
    registrarLog('error', 'rsvp config: ' . $e->getMessage());
    fallar(503, 'Las confirmaciones no están disponibles en este momento. Intenta más tarde.');
}

if (new DateTimeImmutable() > $limite) {
    fallar(410, 'La fecha para confirmar ya pasó. Si aún quieres avisar, comunícate con la familia.');
}

// --- Límite por IP, honeypot y validación --------------------------------------

try {
    $pdo = conexionBd();
    $ipHash = hashIp($config);
    $maximo = (int) ($config['rsvp']['max_envios_por_ip_hora'] ?? 5);
    if (contarIntentos($pdo, 'rsvp', $ipHash, 60) >= $maximo) {
        $espera = segundosParaReintentar($pdo, 'rsvp', $ipHash, 60, $maximo);
        header('Retry-After: ' . $espera);
        fallar(429, sprintf('Hiciste muchos envíos seguidos. Intenta de nuevo en %d minutos.', (int) ceil($espera / 60)));
    }
    registrarIntento($pdo, 'rsvp', $ipHash);
} catch (PDOException $e) {
    registrarLog('error', 'rsvp bd: ' . $e->getMessage());
    fallar(500, 'No pudimos guardar tu confirmación. Intenta de nuevo en unos minutos.');
}

// Un bot llenó el campo oculto: se le responde como si todo saliera bien.
if (esBot($entrada)) {
    registrarLog('honeypot', 'envío descartado');
    responder(201, ['ok' => true, 'actualizado' => false, 'nombre' => '', 'mensaje' => '¡Gracias! Recibimos tu confirmación.']);
}

[$datos, $errores] = validarConfirmacion($entrada);
if ($errores) {
    fallar(422, 'Revisa los datos marcados.', ['campos' => $errores]);
}

// --- Guardar (o actualizar si el nombre ya existe) -----------------------------

$normalizado = normalizarNombre($datos['nombre'], $datos['apellido']);
$userAgent = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255);
if (!preg_match('//u', $userAgent)) {
    $userAgent = '';  // el recorte pudo partir un carácter
}

try {
    // Si ya existía, se conservan el nombre y apellido como se escribieron la primera vez.
    [$actualizado, $datos['nombre'], $datos['apellido']] = guardarConfirmacion($pdo, $datos, $normalizado, $ipHash, $userAgent);
} catch (PDOException $e) {
    registrarLog('error', 'rsvp guardar: ' . $e->getMessage());
    fallar(500, 'No pudimos guardar tu confirmación. Intenta de nuevo en unos minutos.');
}

try {
    enviarAviso(sprintf(
        '%s: %s %s',
        $actualizado ? 'Confirmación actualizada' : 'Nueva confirmación',
        $datos['nombre'],
        $datos['apellido']
    ));
} catch (Throwable $e) {
    registrarLog('error', 'aviso: ' . $e->getMessage());
}

responder($actualizado ? 200 : 201, [
    'ok' => true,
    'actualizado' => $actualizado,
    'nombre' => $datos['nombre'],
    'mensaje' => $actualizado
        ? sprintf('%s, ya teníamos tu confirmación: la actualizamos.', $datos['nombre'])
        : sprintf('¡Gracias, %s! Tu asistencia quedó confirmada.', $datos['nombre']),
]);

/**
 * Inserta, o si ya existe ese nombre normalizado actualiza la fila (el
 * mensaje, si trae uno nuevo; personas sigue en 1). Sin ON DUPLICATE KEY
 * para funcionar igual en MySQL y MariaDB.
 * @return array{0: bool, 1: string, 2: string} [actualizó, nombre, apellido guardados]
 */
function guardarConfirmacion(PDO $pdo, array $datos, string $normalizado, string $ipHash, string $userAgent): array
{
    for ($intento = 0; $intento < 2; $intento++) {
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare('SELECT id, nombre, apellido FROM confirmaciones WHERE nombre_normalizado = ? FOR UPDATE');
            $st->execute([$normalizado]);
            $existente = $st->fetch();
            if ($existente) {
                $pdo->prepare(
                    'UPDATE confirmaciones
                        SET personas = ?, mensaje = COALESCE(?, mensaje), ip_hash = ?, user_agent = ?,
                            actualizado_en = CURRENT_TIMESTAMP
                      WHERE id = ?'
                )->execute([$datos['personas'], $datos['mensaje'], $ipHash, $userAgent, $existente['id']]);
            } else {
                $pdo->prepare(
                    'INSERT INTO confirmaciones (nombre, apellido, nombre_normalizado, personas, mensaje, ip_hash, user_agent)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                )->execute([
                    $datos['nombre'], $datos['apellido'], $normalizado,
                    $datos['personas'], $datos['mensaje'], $ipHash, $userAgent,
                ]);
            }
            $pdo->commit();
            return $existente
                ? [true, $existente['nombre'], $existente['apellido']]
                : [false, $datos['nombre'], $datos['apellido']];
        } catch (PDOException $e) {
            $pdo->rollBack();
            // Dos envíos simultáneos con el mismo nombre: el segundo choca con
            // la clave única; se reintenta una vez y entonces actualiza.
            if ($intento === 0 && ($e->errorInfo[1] ?? null) === 1062) {
                continue;
            }
            throw $e;
        }
    }
    throw new PDOException('No se pudo guardar la confirmación');
}
