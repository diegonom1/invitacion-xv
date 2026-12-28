<?php
// config.example.php — PLANTILLA de config.php (esta sí va en git; config.php NO).
//
// 1. Copia este archivo como config.php en la raíz del proyecto (junto a
//    index.html) y llena los valores.
// 2. config.php está en .gitignore y el .htaccess de la raíz bloquea que
//    alguien lo abra desde el navegador.
// 3. Solo lo leen api/rsvp.php y la lista de confirmados (api/lib/comun.php).
declare(strict_types=1);

return [
    // --- Base de datos -----------------------------------------------------
    'db' => [
        'host'     => '127.0.0.1',
        'puerto'   => 3306,
        'nombre'   => 'tu_base_de_datos',
        'usuario'  => 'tu_usuario',
        'password' => 'tu_contraseña',
    ],

    // --- Seguridad ---------------------------------------------------------
    'seguridad' => [
        // Secreto para guardar la IP como hash (HMAC) en vez de la IP real.
        // Pon una cadena larga al azar, distinta en local y en producción:
        //   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
        // Si la cambias, el límite de envíos por IP se reinicia (nada más).
        'ip_salt' => 'cambia_esta_clave',
    ],

    // --- Lista privada (lista-privada/) --------------------------------------
    // Aquí va el HASH de la contraseña, nunca la contraseña. Genera el tuyo con:
    //   php -r "echo password_hash('tu_clave', PASSWORD_DEFAULT), PHP_EOL;"
    // y pégalo entre comillas simples (con comillas dobles PHP cambiaría los $).
    // El de abajo es solo un ejemplo: ninguna contraseña conocida lo abre.
    'lista' => [
        'password_hash'   => '$2y$10$TOIL4N.GX.UmpKKz4cCeSOsqH0WSKySj0dkU8fQVa4GwFs77jS7/G',
        'max_intentos'    => 5,   // contraseñas incorrectas por IP…
        'minutos_bloqueo' => 15,  // …dentro de este tiempo
    ],

    // --- Formulario de confirmación (api/rsvp.php) ---------------------------
    // La fecha límite NO va aquí: se lee de assets/js/config.js (rsvp.fechaLimite).
    'rsvp' => [
        'max_envios_por_ip_hora' => 5,
    ],

    // --- Aviso por Telegram (PENDIENTE: aún no se usa) -----------------------
    // Cuando se conecte, api/lib/notificador.php leerá estos datos.
    'telegram' => [
        'token'   => '',  // del bot, lo da @BotFather
        'chat_id' => '',  // chat o grupo que recibe los avisos
    ],
];
