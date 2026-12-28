<?php
// validacion.php — validación en servidor de la confirmación y fecha límite.
declare(strict_types=1);

require_once __DIR__ . '/comun.php';

const NOMBRE_MIN = 2;
const NOMBRE_MAX = 60;
const MENSAJE_MAX = 300;
const CAMPO_HONEYPOT = 'sitio_web';  // oculto en el formulario: solo un bot lo llena

/**
 * @return array{0: array, 1: array<string,string>} [datos limpios, errores por campo]
 */
function validarConfirmacion(array $entrada): array
{
    $errores = [];
    $datos = [];

    foreach (['nombre' => 'El nombre', 'apellido' => 'El apellido'] as $campo => $etiqueta) {
        $valor = limpiarEspacios(is_string($entrada[$campo] ?? null) ? $entrada[$campo] : '');
        $largo = largo($valor);
        if ($valor === '') {
            $errores[$campo] = "$etiqueta es obligatorio.";
        } elseif ($largo < NOMBRE_MIN || $largo > NOMBRE_MAX) {
            $errores[$campo] = sprintf('%s debe tener entre %d y %d letras.', $etiqueta, NOMBRE_MIN, NOMBRE_MAX);
        } elseif (!preg_match('/^[\p{L}\p{M}]+(?:[ \-][\p{L}\p{M}]+)*$/u', $valor)) {
            $errores[$campo] = "$etiqueta solo puede llevar letras, espacios y guiones.";
        }
        $datos[$campo] = $valor;
    }

    // Cada invitado confirma solo por sí mismo: `personas` siempre es 1 y
    // se ignora lo que llegue (así nadie suma acompañantes a mano).
    $datos['personas'] = 1;

    $mensaje = $entrada['mensaje'] ?? '';
    if (!is_string($mensaje) || !preg_match('//u', $mensaje)) {  // no es texto UTF-8
        $errores['mensaje'] = 'El mensaje no es válido.';
        $mensaje = '';
    }
    // Sin caracteres de control (salvo saltos de línea) ni más de una línea en blanco seguida.
    $mensaje = trim(preg_replace(['/\r\n?/', '/[\x00-\x09\x0B-\x1F\x7F]/u', '/\n{3,}/'], ["\n", '', "\n\n"], $mensaje) ?? '');
    if (largo($mensaje) > MENSAJE_MAX) {
        $errores['mensaje'] = sprintf('El mensaje puede tener hasta %d caracteres.', MENSAJE_MAX);
    }
    $datos['mensaje'] = $mensaje === '' ? null : $mensaje;

    return [$datos, $errores];
}

/** true si el campo trampa trae algo. */
function esBot(array $entrada): bool
{
    $valor = $entrada[CAMPO_HONEYPOT] ?? '';
    return !is_string($valor) || trim($valor) !== '';
}

/**
 * "María José  Pérez-López" → "maria jose perez lopez": minúsculas, sin
 * acentos, guiones como espacio y espacios simples. Es la clave única.
 */
function normalizarNombre(string $nombre, string $apellido): string
{
    $texto = "$nombre $apellido";
    $texto = strtr($texto, [
        'á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a',
        'Á' => 'a', 'À' => 'a', 'Ä' => 'a', 'Â' => 'a', 'Ã' => 'a', 'Å' => 'a',
        'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e', 'É' => 'e', 'È' => 'e', 'Ë' => 'e', 'Ê' => 'e',
        'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i', 'Í' => 'i', 'Ì' => 'i', 'Ï' => 'i', 'Î' => 'i',
        'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o', 'õ' => 'o', 'Ó' => 'o', 'Ò' => 'o', 'Ö' => 'o', 'Ô' => 'o', 'Õ' => 'o',
        'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u', 'Ú' => 'u', 'Ù' => 'u', 'Ü' => 'u', 'Û' => 'u',
        'ñ' => 'n', 'Ñ' => 'n', 'ç' => 'c', 'Ç' => 'c', 'ý' => 'y', 'ÿ' => 'y', 'Ý' => 'y',
    ]);
    $texto = preg_replace('/\p{M}/u', '', $texto) ?? '';  // acentos "sueltos" (é escrita como e + ´)
    $texto = strtolower(str_replace('-', ' ', $texto));
    return limpiarEspacios($texto);
}

/** Fecha límite (rsvp.fechaLimite de assets/js/config.js). */
function fechaLimiteRsvp(): DateTimeImmutable
{
    return new DateTimeImmutable(datoDeConfigJs("/fechaLimite:\\s*'([^']+)'/", 'rsvp.fechaLimite'));
}

/* --- Ayudantes ------------------------------------------------------------ */

function limpiarEspacios(string $texto): string
{
    return trim(preg_replace('/\s+/u', ' ', $texto) ?? '');
}

/** Largo en caracteres (no bytes) sin mbstring. */
function largo(string $texto): int
{
    return (int) preg_match_all('/./us', $texto);
}
