-- explicación del archivo: tablas de la sección Finanzas (también están dentro de badante_admin.sql y clever/1_tablas.sql).
-- El servidor las crea solo al arrancar (services/migraciones.js): no hace falta importarlo a mano.
-- ---------- Finanzas de la agencia (como una planilla de presupuesto) ----------
-- Categorías de gasto, con un tope por mes opcional (si se pasa, la app lo pone en rojo).
CREATE TABLE IF NOT EXISTS `categorias_gasto` (
  `id`             CHAR(36)      NOT NULL,
  `nombre`         VARCHAR(80)   NOT NULL,
  `icono`          VARCHAR(16)   NULL,
  `tope_mensual`   DECIMAL(14,2) NULL,                 -- NULL = sin tope
  `orden`          INT           NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_categorias_gasto_version` (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Gastos sueltos (cada uno a su categoría).
CREATE TABLE IF NOT EXISTS `gastos` (
  `id`             CHAR(36)      NOT NULL,
  `fecha`          DATE          NOT NULL,
  `concepto`       VARCHAR(160)  NOT NULL,
  `id_categoria`   CHAR(36)      NULL,
  `monto`          DECIMAL(14,2) NOT NULL,
  `medio`          VARCHAR(40)   NULL,
  `notas`          VARCHAR(500)  NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_gastos_version` (`version`),
  KEY `ix_gastos_fecha` (`fecha`),
  CONSTRAINT `fk_gasto_categoria` FOREIGN KEY (`id_categoria`) REFERENCES `categorias_gasto` (`id`),
  CONSTRAINT `ck_gasto_monto` CHECK (`monto` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Gastos fijos: se cargan una vez y valen todos los meses de desde_mes a hasta_mes (NULL = sin fin).
-- Un cambio de monto cierra la fila vieja y abre una nueva desde ese mes (los meses anteriores no cambian).
CREATE TABLE IF NOT EXISTS `gastos_fijos` (
  `id`             CHAR(36)      NOT NULL,
  `concepto`       VARCHAR(160)  NOT NULL,
  `id_categoria`   CHAR(36)      NULL,
  `monto`          DECIMAL(14,2) NOT NULL,
  `desde_mes`      CHAR(7)       NOT NULL,             -- 'AAAA-MM'
  `hasta_mes`      CHAR(7)       NULL,                 -- 'AAAA-MM' (incluido)
  `notas`          VARCHAR(500)  NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_gastos_fijos_version` (`version`),
  CONSTRAINT `fk_fijo_categoria` FOREIGN KEY (`id_categoria`) REFERENCES `categorias_gasto` (`id`),
  CONSTRAINT `ck_fijo_monto` CHECK (`monto` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Compras en cuotas: cada mes desde primer_mes toma una cuota, hasta completar cantidad_cuotas.
CREATE TABLE IF NOT EXISTS `cuotas` (
  `id`              CHAR(36)      NOT NULL,
  `concepto`        VARCHAR(160)  NOT NULL,
  `id_categoria`    CHAR(36)      NULL,
  `valor_cuota`     DECIMAL(14,2) NOT NULL,
  `cantidad_cuotas` SMALLINT UNSIGNED NOT NULL,
  `primer_mes`      CHAR(7)       NOT NULL,            -- 'AAAA-MM'
  `notas`           VARCHAR(500)  NULL,
  `actualizado_en`  BIGINT UNSIGNED NOT NULL,
  `version`         BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`       TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_cuotas_version` (`version`),
  CONSTRAINT `fk_cuota_categoria` FOREIGN KEY (`id_categoria`) REFERENCES `categorias_gasto` (`id`),
  CONSTRAINT `ck_cuota_cantidad` CHECK (`cantidad_cuotas` BETWEEN 1 AND 120)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Otros ingresos de la agencia (lo de las guardias se calcula solo con las tarifas).
CREATE TABLE IF NOT EXISTS `ingresos` (
  `id`             CHAR(36)      NOT NULL,
  `fecha`          DATE          NOT NULL,
  `concepto`       VARCHAR(160)  NOT NULL,
  `monto`          DECIMAL(14,2) NOT NULL,
  `notas`          VARCHAR(500)  NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_ingresos_version` (`version`),
  KEY `ix_ingresos_fecha` (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;
