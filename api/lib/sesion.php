<?php
// sesion.php — inicio de sesión de la lista privada.
//
// Una sola contraseña, guardada como hash en config.php (lista.password_hash).
// Los intentos fallidos se limitan por IP con la tabla `intentos` (tipo
// 'lista'), con el mismo HMAC de la IP que usa el formulario.
declare(strict_types=1);

require_once __DIR__ . '/comun.php';
require_once __DIR__ . '/db.php';

const TIPO_INTENTO_LISTA = 'lista';
const CLAVE_MAX_BYTES = 72;  // bcrypt ignora lo que pase de 72 bytes

/** Abre la sesión con una cookie limitada a la carpeta de la lista. */
function iniciarSesionSegura(string $rutaCookie): void
{
    $https = $_SERVER['HTTPS'] ?? '';
    session_name('xv_lista');
    session_set_cookie_params([
        'lifetime' => 0,  // se borra al cerrar el navegador
        'path'     => $rutaCookie,
        'secure'   => $https !== '' && strtolower($https) !== 'off',
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start([
        'use_strict_mode'  => 1,  // no acepta identificadores inventados por el cliente
        'use_only_cookies' => 1,
    ]);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function haySesion(): bool
{
    return ($_SESSION['autorizada'] ?? false) === true;
}

/** Compara el token oculto del formulario con el de la sesión. */
function csrfValido(): bool
{
    $token = $_POST['csrf'] ?? '';
    return is_string($token) && hash_equals($_SESSION['csrf'], $token);
}

/**
 * Revisa la contraseña. El intento se registra ANTES de verificarla, para que
 * varios envíos a la vez no se salten el límite; si es correcta se borran los
 * intentos de esa IP.
 * @return array{0: string, 1: int} ['ok' | 'incorrecta' | 'bloqueada', segundos de espera]
 */
function intentarEntrar(PDO $pdo, array $config, string $clave): array
{
    $lista = $config['lista'];
    $maximo = max(1, (int) ($lista['max_intentos'] ?? 5));
    $minutos = max(1, (int) ($lista['minutos_bloqueo'] ?? 15));
    $ipHash = hashIp($config);

    if (contarIntentos($pdo, TIPO_INTENTO_LISTA, $ipHash, $minutos) >= $maximo) {
        return ['bloqueada', segundosParaReintentar($pdo, TIPO_INTENTO_LISTA, $ipHash, $minutos, $maximo)];
    }
    registrarIntento($pdo, TIPO_INTENTO_LISTA, $ipHash);

    if (strlen($clave) > CLAVE_MAX_BYTES || !password_verify($clave, $lista['password_hash'])) {
        return ['incorrecta', 0];
    }

    borrarIntentos($pdo, TIPO_INTENTO_LISTA, $ipHash);
    session_regenerate_id(true);  // identificador nuevo: evita la fijación de sesión
    $_SESSION['autorizada'] = true;
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return ['ok', 0];
}

/** Borra la sesión en el servidor y su cookie. */
function cerrarSesion(): void
{
    $_SESSION = [];
    $c = session_get_cookie_params();
    unset($c['lifetime']);
    setcookie(session_name(), '', ['expires' => time() - 3600] + $c);
    session_destroy();
}
