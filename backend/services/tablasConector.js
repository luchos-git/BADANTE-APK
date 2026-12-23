// explicación del archivo: tablas del CONECTOR de cuidadoras (cuentas, llaves, consentimientos y alertas de seguridad).
// Se crean solas la primera vez que se usa el conector. Quedan solo en el servidor: no viajan a los celulares.
//   cuentas_cuidadoras   una por cuidadora: su PIN (solo el "hash"), el celular registrado y si está bloqueada
//   accesos_cuidadoras   códigos de un solo uso y llaves de sesión (solo el "hash")
//   consentimientos      quién aceptó el aviso de privacidad y cuándo
//   alertas_seguridad    lo sospechoso que detectó el servidor (gravedad "bloqueo" o "aviso")
import pool from '../config/conexion.js';

export const conectorActivo = () => String(process.env.CONECTOR_CUIDADORAS || '').toLowerCase() === 'activo';

export const SQL_TABLAS = [
  `CREATE TABLE IF NOT EXISTS \`cuentas_cuidadoras\` (
    \`id_cuidador\` CHAR(36) NOT NULL,
    \`pin_hash\` VARCHAR(160) NULL,
    \`pin_intentos\` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    \`dispositivo_hash\` CHAR(64) NULL,
    \`dispositivo\` VARCHAR(80) NULL,
    \`registrado\` DATETIME NULL,
    \`creada\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`bloqueada\` DATETIME NULL,
    \`motivo_bloqueo\` VARCHAR(40) NULL,
    PRIMARY KEY (\`id_cuidador\`),
    UNIQUE KEY \`ux_cuentas_dispositivo\` (\`dispositivo_hash\`),
    CONSTRAINT \`fk_cuenta_cuidador\` FOREIGN KEY (\`id_cuidador\`) REFERENCES \`cuidadores\` (\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`,
  `CREATE TABLE IF NOT EXISTS \`accesos_cuidadoras\` (
    \`id\` CHAR(36) NOT NULL,
    \`id_cuidador\` CHAR(36) NOT NULL,
    \`codigo_hash\` CHAR(64) NULL,
    \`codigo_vence\` DATETIME NULL,
    \`llave_hash\` CHAR(64) NULL,
    \`dispositivo\` VARCHAR(80) NULL,
    \`creado\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`vinculado\` DATETIME NULL,
    \`ultimo_uso\` DATETIME NULL,
    \`revocado\` DATETIME NULL,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`ux_accesos_llave\` (\`llave_hash\`),
    KEY \`ix_accesos_codigo\` (\`codigo_hash\`),
    KEY \`ix_accesos_cuidador\` (\`id_cuidador\`),
    CONSTRAINT \`fk_acceso_cuidador\` FOREIGN KEY (\`id_cuidador\`) REFERENCES \`cuidadores\` (\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`,
  `CREATE TABLE IF NOT EXISTS \`consentimientos\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`id_cuidador\` CHAR(36) NOT NULL,
    \`version_aviso\` VARCHAR(40) NOT NULL,
    \`aceptado\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`retirado\` DATETIME NULL,
    PRIMARY KEY (\`id\`),
    KEY \`ix_consentimientos_cuidador\` (\`id_cuidador\`),
    CONSTRAINT \`fk_consentimiento_cuidador\` FOREIGN KEY (\`id_cuidador\`) REFERENCES \`cuidadores\` (\`id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`,
  `CREATE TABLE IF NOT EXISTS \`alertas_seguridad\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`fecha\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`gravedad\` ENUM('bloqueo','aviso') NOT NULL,
    \`tipo\` VARCHAR(40) NOT NULL,
    \`id_cuidador\` CHAR(36) NULL,
    \`dispositivo\` VARCHAR(80) NULL,
    \`detalle\` VARCHAR(300) NULL,
    \`vista\` DATETIME NULL,
    \`mail_enviado\` DATETIME NULL,
    \`mail_intentos\` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`ix_alertas_vista\` (\`gravedad\`, \`vista\`),
    KEY \`ix_alertas_fecha\` (\`fecha\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`
];

let preparadas = null;
export const prepararConector = () => {
  preparadas ??= (async () => { for (const sql of SQL_TABLAS) await pool.query(sql); })().catch((e) => { preparadas = null; throw e; });
  return preparadas;
};
