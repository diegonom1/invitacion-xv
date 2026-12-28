<?php
// db.php — conexión PDO a MySQL. Siempre consultas preparadas.
declare(strict_types=1);

require_once __DIR__ . '/comun.php';

/**
 * Conexión única por petición. La sesión de MySQL usa -06:00 (hora del
 * evento, sin horario de verano): NOW() y los TIMESTAMP salen en esa hora.
 */
function conexionBd(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $db = cargarConfig()['db'];
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $db['host'],
        (int) ($db['puerto'] ?? 3306),
        $db['nombre']
    );
    $pdo = new PDO($dsn, $db['usuario'], $db['password'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    $pdo->exec("SET time_zone = '-06:00'");
    return $pdo;
}

/* --- Intentos (límite por IP del formulario y del inicio de sesión) -------- */

/** Cuántos intentos de `tipo` hizo esta IP en los últimos `minutos`. */
function contarIntentos(PDO $pdo, string $tipo, string $ipHash, int $minutos): int
{
    $st = $pdo->prepare(
        'SELECT COUNT(*) FROM intentos
          WHERE tipo = ? AND ip_hash = ? AND creado_en > NOW() - INTERVAL ? MINUTE'
    );
    $st->execute([$tipo, $ipHash, $minutos]);
    return (int) $st->fetchColumn();
}

/** Segundos hasta que el intento más viejo de la ventana deje de contar. */
function segundosParaReintentar(PDO $pdo, string $tipo, string $ipHash, int $minutos, int $maximo): int
{
    // El intento que hay que esperar es el N-ésimo más reciente.
    $st = $pdo->prepare(
        'SELECT TIMESTAMPDIFF(SECOND, NOW(), creado_en + INTERVAL ? MINUTE) FROM intentos
          WHERE tipo = ? AND ip_hash = ? AND creado_en > NOW() - INTERVAL ? MINUTE
          ORDER BY creado_en DESC LIMIT 1 OFFSET ?'
    );
    // LIMIT/OFFSET deben ir como enteros en una consulta preparada nativa.
    $st->bindValue(1, $minutos, PDO::PARAM_INT);
    $st->bindValue(2, $tipo);
    $st->bindValue(3, $ipHash);
    $st->bindValue(4, $minutos, PDO::PARAM_INT);
    $st->bindValue(5, max(0, $maximo - 1), PDO::PARAM_INT);
    $st->execute();
    return max(1, (int) $st->fetchColumn());
}

function registrarIntento(PDO $pdo, string $tipo, string $ipHash): void
{
    $pdo->prepare('INSERT INTO intentos (tipo, ip_hash) VALUES (?, ?)')->execute([$tipo, $ipHash]);
    // Limpieza: la tabla solo sirve para ventanas cortas.
    $pdo->exec('DELETE FROM intentos WHERE creado_en < NOW() - INTERVAL 1 DAY');
}

function borrarIntentos(PDO $pdo, string $tipo, string $ipHash): void
{
    $pdo->prepare('DELETE FROM intentos WHERE tipo = ? AND ip_hash = ?')->execute([$tipo, $ipHash]);
}
