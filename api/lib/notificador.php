<?php
// notificador.php — ÚNICO punto de aviso de nuevas confirmaciones.
//
// Pendiente: enviar el aviso con un bot de Telegram (token y chat_id en
// config.php → 'telegram'). Por ahora solo queda en logs/app.log.
// Para conectarlo basta con cambiar el cuerpo de esta función: rsvp.php
// ya la llama después de guardar y nunca deja que un error aquí haga
// fallar la confirmación.
declare(strict_types=1);

require_once __DIR__ . '/comun.php';

function enviarAviso(string $texto): void
{
    registrarLog('aviso', $texto);
}
