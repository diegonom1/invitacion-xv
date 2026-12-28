-- schema.sql — tablas de la invitación. Funciona en MySQL 8 y MariaDB 10.4+.
-- Importar dentro de una base ya creada (ver README.md).
-- Se puede correr más de una vez: no borra datos.

SET NAMES utf8mb4;

-- Confirmaciones de asistencia (api/rsvp.php). Una por persona y por nombre
-- normalizado: si alguien vuelve a confirmar con el mismo nombre se
-- actualiza su fila. Total de personas = número de filas.
CREATE TABLE IF NOT EXISTS confirmaciones (
  id                 INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  nombre             VARCHAR(60)      NOT NULL,
  apellido           VARCHAR(60)      NOT NULL,
  nombre_normalizado VARCHAR(121)     NOT NULL COMMENT 'nombre + apellido en minúsculas, sin acentos ni espacios dobles',
  personas           TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'siempre 1: cada invitado confirma solo por sí mismo',
  mensaje            VARCHAR(300)         NULL,
  ip_hash            CHAR(64)         NOT NULL COMMENT 'HMAC-SHA256 de la IP; nunca la IP real',
  user_agent         VARCHAR(255)         NULL,
  creado_en          TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nombre_normalizado (nombre_normalizado),
  CONSTRAINT chk_personas CHECK (personas = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Intentos recientes por IP: límite de envíos del formulario ('rsvp') y de
-- contraseñas incorrectas en la lista privada ('lista').
-- Las filas de más de un día se borran solas.
CREATE TABLE IF NOT EXISTS intentos (
  id        BIGINT UNSIGNED        NOT NULL AUTO_INCREMENT,
  tipo      ENUM('rsvp', 'lista')  NOT NULL,
  ip_hash   CHAR(64)               NOT NULL,
  creado_en TIMESTAMP              NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tipo_ip_fecha (tipo, ip_hash, creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Si la tabla ya existía de una versión anterior (sin el tipo 'lista'):
--   ALTER TABLE intentos MODIFY tipo ENUM('rsvp', 'lista') NOT NULL;
