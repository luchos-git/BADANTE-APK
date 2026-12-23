-- Badante Admin - Estructura de tablas.
-- Es segura de repetir: usa IF NOT EXISTS y nunca borra datos.
-- Importar desde phpMyAdmin (pestaña "Importar") o con: mysql -u root < badante_admin.sql
-- En Clever Cloud la base ya existe: usá `npm run db:instalar` (ignora CREATE DATABASE y USE)
-- o importá los archivos de la carpeta BDD/clever.
-- Orden de importación: este archivo, vistas.sql, procedimientos.sql, triggers.sql y (opcional) datos_prueba.sql
--
-- Cómo se sincroniza (resumen; el detalle está en docs/Informe técnico):
--   * Los registros se crean en el CELULAR, sin esperar al servidor. Por eso la clave primaria es un
--     identificador de texto (UUID) que inventa el propio celular y no un AUTO_INCREMENT.
--   * `actualizado_en` = momento (milisegundos) en que se hizo el último cambio. Si dos celulares
--     cambian lo mismo, gana el cambio más reciente.
--   * `version` = número que pone el SERVIDOR cada vez que guarda una fila. El celular pide "todo lo que
--     tenga version mayor a la última que vi" y así solo baja lo nuevo.
--   * `eliminado` = baja lógica. No se borra la fila para que la baja también viaje a los otros celulares.

CREATE DATABASE IF NOT EXISTS `badante_admin`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_spanish_ci;

USE `badante_admin`;

-- Contador único que numera cada cambio guardado en el servidor (ver `version`).
CREATE TABLE IF NOT EXISTS `contador_sync` (
  `id`    TINYINT UNSIGNED NOT NULL,
  `valor` BIGINT UNSIGNED  NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;
INSERT IGNORE INTO `contador_sync` (`id`, `valor`) VALUES (1, 0);

-- Cuidadoras y cuidadores (badantes).
CREATE TABLE IF NOT EXISTS `cuidadores` (
  `id`              CHAR(36)      NOT NULL,
  `nombre_completo` VARCHAR(120)  NOT NULL,
  `edad`            TINYINT UNSIGNED NULL,
  `altura`          DECIMAL(3,2)  NULL,               -- en metros (1.60)
  `telefono`        VARCHAR(30)   NULL,
  `alias_pago`      VARCHAR(80)   NULL,               -- alias o CBU para transferirle
  `titular_cuenta`  VARCHAR(120)  NULL,               -- a nombre de quién está la cuenta (columna TITULAR CUENTA)
  `cuenta_banco`    VARCHAR(80)   NULL,               -- n° de cuenta y banco (columna "n° cuenta y banco")
  `experiencia`     VARCHAR(30)   NULL,               -- "+ 5 años"
  `localidad`       VARCHAR(80)   NULL,
  `genero`          VARCHAR(20)   NULL,
  `cv_url`          VARCHAR(500)  NULL,               -- enlace a un CV externo (opcional, de antes): el archivo del CV va en la tabla `archivos`
  `descripcion`     TEXT          NULL,
  `valor_hora`      DECIMAL(14,6) NULL,               -- NULL = usa el valor general de `configuracion`
  `activo`          TINYINT(1)    NOT NULL DEFAULT 1,
  `forma_pago`      ENUM('semanal','al_terminar') NOT NULL DEFAULT 'semanal',   -- semanal: cierra el domingo; al_terminar: se paga cada guardia
  `actualizado_en`  BIGINT UNSIGNED NOT NULL,
  `version`         BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`       TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_cuidadores_version` (`version`),
  KEY `ix_cuidadores_nombre` (`nombre_completo`),
  CONSTRAINT `ck_cuidador_edad`   CHECK (`edad` IS NULL OR `edad` BETWEEN 16 AND 99),
  CONSTRAINT `ck_cuidador_altura` CHECK (`altura` IS NULL OR `altura` BETWEEN 0.50 AND 2.50)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Pacientes que reciben el cuidado.
CREATE TABLE IF NOT EXISTS `pacientes` (
  `id`                    CHAR(36)     NOT NULL,
  `nombre_completo`       VARCHAR(120) NOT NULL,
  `edad`                  TINYINT UNSIGNED NULL,
  `altura`                DECIMAL(3,2) NULL,
  `localidad`             VARCHAR(80)  NULL,
  `direccion`             VARCHAR(160) NULL,
  `genero`                VARCHAR(20)  NULL,
  `condicion_tratamiento` TEXT         NULL,
  `descripcion`           TEXT         NULL,
  `id_cuidador`           CHAR(36)     NULL,           -- cuidador/a de referencia
  `obra_social`           VARCHAR(120) NULL,           -- para saber a qué servicio de emergencias llamar
  `nro_afiliado`          VARCHAR(60)  NULL,
  `emergencia_servicio`   VARCHAR(120) NULL,           -- ambulancia / emergencias de su obra social
  `emergencia_telefono`   VARCHAR(30)  NULL,
  `jurisdiccion`          ENUM('CABA','Provincia') NULL,   -- qué feriados locales le tocan
  `actualizado_en`        BIGINT UNSIGNED NOT NULL,
  `version`               BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`             TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_pacientes_version` (`version`),
  KEY `ix_pacientes_nombre` (`nombre_completo`),
  CONSTRAINT `fk_paciente_cuidador` FOREIGN KEY (`id_cuidador`) REFERENCES `cuidadores` (`id`),
  CONSTRAINT `ck_paciente_edad` CHECK (`edad` IS NULL OR `edad` BETWEEN 0 AND 120)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Familiares de cada paciente (a quién se llama en una urgencia).
CREATE TABLE IF NOT EXISTS `familiares` (
  `id`              CHAR(36)     NOT NULL,
  `id_paciente`     CHAR(36)     NOT NULL,
  `nombre_completo` VARCHAR(120) NOT NULL,
  `rol_familiar`    VARCHAR(40)  NULL,                 -- hija, hijo, esposa, sobrino...
  `localidad`       VARCHAR(80)  NULL,
  `telefono`        VARCHAR(30)  NULL,
  `telefono_alt`    VARCHAR(30)  NULL,                 -- "Agregar otro num"
  `principal`       TINYINT(1)   NOT NULL DEFAULT 0,   -- familiar principal: el primero que se llama
  `actualizado_en`  BIGINT UNSIGNED NOT NULL,
  `version`         BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`       TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_familiares_version` (`version`),
  KEY `ix_familiares_paciente` (`id_paciente`),
  CONSTRAINT `fk_familiar_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `pacientes` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Tarifa de cada caso: lo que paga la familia por hora y qué porcentaje cobra la cuidadora, desde una fecha.
CREATE TABLE IF NOT EXISTS `tarifas` (
  `id`                   CHAR(36)      NOT NULL,
  `id_paciente`          CHAR(36)      NOT NULL,
  `id_cuidador`          CHAR(36)      NULL,                 -- NULL = vale para cualquier cuidador/a de ese paciente
  `tipo_guardia`         VARCHAR(30)   NULL,                 -- NULL = vale para cualquier tipo de guardia
  `valor_hora_familia`   DECIMAL(14,6) NOT NULL,             -- lo que paga la familia por cada hora
  `porcentaje_cuidadora` DECIMAL(5,2)  NOT NULL,             -- qué parte de eso cobra la cuidadora (el resto es de la agencia)
  `vigente_desde`        DATE          NOT NULL,             -- desde qué día vale (un aumento es una tarifa nueva)
  `notas`                VARCHAR(500)  NULL,
  `actualizado_en`       BIGINT UNSIGNED NOT NULL,
  `version`              BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`            TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_tarifas_version` (`version`),
  KEY `ix_tarifas_paciente` (`id_paciente`, `vigente_desde`),
  CONSTRAINT `fk_tarifa_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `pacientes` (`id`),
  CONSTRAINT `fk_tarifa_cuidador` FOREIGN KEY (`id_cuidador`) REFERENCES `cuidadores` (`id`),
  CONSTRAINT `ck_tarifa_valor` CHECK (`valor_hora_familia` >= 0),
  CONSTRAINT `ck_tarifa_porcentaje` CHECK (`porcentaje_cuidadora` BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Feriados y puentes (los dos se pagan x2). Nacionales, de CABA o de Provincia según el paciente.
CREATE TABLE IF NOT EXISTS `feriados` (
  `id`             CHAR(36)     NOT NULL,
  `fecha`          DATE         NOT NULL,
  `nombre`         VARCHAR(120) NOT NULL,
  `alcance`        ENUM('nacional','CABA','Provincia') NOT NULL DEFAULT 'nacional',
  `tipo`           ENUM('feriado','puente') NOT NULL DEFAULT 'feriado',   -- los dos se pagan x2
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_feriados_version` (`version`),
  KEY `ix_feriados_fecha` (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Pagos hechos (tabla PAGOS de la planilla): a quién, a qué cuenta, cuándo, cuánto y por cuántas horas.
CREATE TABLE IF NOT EXISTS `pagos` (
  `id`             CHAR(36)      NOT NULL,
  `id_cuidador`    CHAR(36)      NULL,                 -- NULL = pago que no es a un cuidador (gastos, viáticos...)
  `titular_cuenta` VARCHAR(120)  NOT NULL,
  `cuenta_banco`   VARCHAR(80)   NULL,                 -- n° cuenta y banco de destino
  `fecha`          DATE          NOT NULL,
  `monto`          DECIMAL(12,2) NOT NULL,
  `horas`          DECIMAL(6,2)  NULL,
  `medio`          VARCHAR(40)   NULL,                 -- Transf bancaria, efectivo...
  `concepto`       VARCHAR(60)   NULL,                 -- Honorarios, viáticos...
  `cuenta`         VARCHAR(80)   NULL,                 -- cuenta de la agencia desde la que se paga
  `notas`          VARCHAR(500)  NULL,
  `pagado_por`     VARCHAR(80)   NULL,                 -- qué directora hizo el pago (lo ve la cuidadora)
  `periodo_desde`  DATE          NULL,                 -- período que cubre el pago
  `periodo_hasta`  DATE          NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_pagos_version` (`version`),
  KEY `ix_pagos_fecha` (`fecha`),
  CONSTRAINT `fk_pago_cuidador` FOREIGN KEY (`id_cuidador`) REFERENCES `cuidadores` (`id`),
  CONSTRAINT `ck_pago_monto` CHECK (`monto` >= 0),
  CONSTRAINT `ck_pago_periodo` CHECK (`periodo_desde` IS NULL OR `periodo_hasta` IS NULL OR `periodo_desde` <= `periodo_hasta`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Guardias (turnos de trabajo): INGRESO y SALIDA de la planilla, con quién, dónde y a qué valor la hora.
CREATE TABLE IF NOT EXISTS `guardias` (
  `id`             CHAR(36)      NOT NULL,
  `id_cuidador`    CHAR(36)      NOT NULL,
  `id_paciente`    CHAR(36)      NULL,
  `ingreso`        DATETIME      NOT NULL,
  `salida`         DATETIME      NULL,                 -- NULL = todavía no se cargó la salida
  `tipo_guardia`   VARCHAR(30)   NOT NULL DEFAULT '12 horas',   -- 12 horas, 24 horas, por horas, reemplazo
  `estado`         ENUM('disponible','activa','finalizada','inconclusa') NOT NULL DEFAULT 'disponible',
  `localidad`      VARCHAR(80)   NULL,                 -- dónde se hizo
  `valor_hora`     DECIMAL(14,6) NOT NULL,             -- se guarda el valor del momento: si cambia la tarifa, lo viejo no cambia
  `horas`          DECIMAL(6,2)  NOT NULL DEFAULT 0,   -- la calcula el trigger a partir de ingreso y salida
  `notas`          VARCHAR(500)  NULL,
  `id_pago`        CHAR(36)      NULL,                 -- con qué pago se saldó (NULL = falta pagar)
  `valor_hora_familia`   DECIMAL(14,6) NULL,           -- lo que paga la familia por hora (copiado de la tarifa)
  `porcentaje_cuidadora` DECIMAL(5,2)  NULL,           -- % de eso que cobra la cuidadora: valor_hora = valor_hora_familia × % / 100
  `horas_dobles`   DECIMAL(6,2)  NOT NULL DEFAULT 0,   -- horas dentro de feriados: se pagan otra vez (x2)
  `pago_al_terminar` TINYINT(1)  NOT NULL DEFAULT 0,   -- 1 = se paga apenas termina (no espera el cierre semanal)
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_guardias_version` (`version`),
  KEY `ix_guardias_ingreso` (`ingreso`),
  KEY `ix_guardias_cuidador` (`id_cuidador`, `ingreso`),
  CONSTRAINT `fk_guardia_cuidador` FOREIGN KEY (`id_cuidador`) REFERENCES `cuidadores` (`id`),
  CONSTRAINT `fk_guardia_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `pacientes` (`id`),
  CONSTRAINT `fk_guardia_pago`     FOREIGN KEY (`id_pago`)     REFERENCES `pagos` (`id`),
  CONSTRAINT `ck_guardia_valor`    CHECK (`valor_hora` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Notas de cada informe quincenal. El id es "AAAA-MM-Q" (Q = 1 para el 1 al 16, 2 para el 17 a fin de mes).
CREATE TABLE IF NOT EXISTS `notas_informe` (
  `id`             VARCHAR(10)  NOT NULL,
  `anio`           SMALLINT UNSIGNED NOT NULL,
  `mes`            TINYINT UNSIGNED  NOT NULL,
  `quincena`       TINYINT UNSIGNED  NOT NULL,
  `notas`          TEXT         NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_notas_version` (`version`),
  CONSTRAINT `ck_notas_mes` CHECK (`mes` BETWEEN 1 AND 12),
  CONSTRAINT `ck_notas_quincena` CHECK (`quincena` IN (1, 2))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Archivos de cada cuidador/a: el CV (PDF o Word) tal cual se subió, la foto de perfil sacada del CV,
-- el certificado de antecedentes penales y las recomendaciones (con archivo o solo escritas).
-- El archivo se guarda entero dentro de la base (sin servicios aparte) y se descarga byte por byte igual.
-- El contenido no cambia nunca: un CV nuevo es otro registro y el anterior queda eliminado.
CREATE TABLE IF NOT EXISTS `archivos` (
  `id`             CHAR(36)      NOT NULL,
  `id_cuidador`    CHAR(36)      NOT NULL,
  `tipo`           ENUM('cv','foto','antecedentes','recomendacion') NOT NULL,
  `nombre`         VARCHAR(160)  NOT NULL,               -- nombre original del archivo (CV Maria.pdf)
  `mime`           VARCHAR(100)  NOT NULL,               -- tipo de archivo (application/pdf, image/jpeg...)
  `tamanio`        INT UNSIGNED  NOT NULL DEFAULT 0,     -- en bytes (0 = recomendación escrita, sin archivo)
  `descripcion`    VARCHAR(500)  NULL,                   -- quién recomienda y cómo contactarlo, aclaraciones
  `fecha`          DATE          NULL,                   -- fecha de emisión (antecedentes) o de la recomendación
  `contenido`      MEDIUMBLOB    NULL,                   -- los bytes del archivo (hasta 16 MB)
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_archivos_version` (`version`),
  KEY `ix_archivos_cuidador` (`id_cuidador`, `tipo`),
  CONSTRAINT `fk_archivo_cuidador` FOREIGN KEY (`id_cuidador`) REFERENCES `cuidadores` (`id`),
  CONSTRAINT `ck_archivo_tamanio` CHECK (`tamanio` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Comprobantes de pago (opcionales, siempre en PDF). Solo los ven las directoras y no se pueden cambiar.
CREATE TABLE IF NOT EXISTS `comprobantes` (
  `id`             CHAR(36)      NOT NULL,
  `id_pago`        CHAR(36)      NOT NULL,
  `nombre`         VARCHAR(160)  NOT NULL,
  `tamanio`        INT UNSIGNED  NOT NULL,             -- en bytes
  `subido_en`      BIGINT UNSIGNED NOT NULL,           -- cuándo se subió (milisegundos)
  `a_quien`        VARCHAR(120)  NOT NULL,             -- a quién se le pagó, como figuraba al subirlo
  `anulado_en`     BIGINT UNSIGNED NULL,               -- si se subió por error se anula: nunca se cambia ni se borra
  `contenido`      MEDIUMBLOB    NOT NULL,             -- siempre PDF
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_comprobantes_version` (`version`),
  KEY `ix_comprobantes_pago` (`id_pago`),
  CONSTRAINT `fk_comprobante_pago` FOREIGN KEY (`id_pago`) REFERENCES `pagos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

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

-- Valores generales que comparten todos los celulares (valor de la hora, cuenta de la agencia...).
CREATE TABLE IF NOT EXISTS `configuracion` (
  `id`             VARCHAR(40)  NOT NULL,              -- nombre del valor (valor_hora, cuenta_agencia...)
  `valor`          VARCHAR(255) NULL,
  `actualizado_en` BIGINT UNSIGNED NOT NULL,
  `version`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eliminado`      TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_configuracion_version` (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

-- Valores iniciales: la hora vale 100.000 / 24 (una guardia de 12 horas = $50.000), como en la planilla.
INSERT IGNORE INTO `configuracion` (`id`, `valor`, `actualizado_en`, `version`) VALUES
  ('valor_hora',      '4166.666667', 0, 0),
  ('dia_corte',       '16',        0, 0),
  ('medio_pago',      'Transf bancaria', 0, 0),
  ('concepto_pago',   'Honorarios', 0, 0),
  ('cuenta_agencia',  '',          0, 0);
