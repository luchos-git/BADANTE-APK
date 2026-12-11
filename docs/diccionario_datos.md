# Diccionario de datos

Generado a partir de `backend/BDD/badante_admin.sql`. Motor InnoDB, juego de caracteres utf8mb4 (utf8mb4_spanish_ci).

Todas las tablas que se sincronizan comparten tres columnas de control: `actualizado_en` (momento del último cambio, en milisegundos, decide qué cambio gana), `version` (número que asigna el servidor a cada cambio guardado) y `eliminado` (baja lógica: 1 = borrado).


## directoras

Personas que manejan la agencia y usan la app. Las cuentas se crean con `npm run crear-directora`.

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_directora` | INT UNSIGNED | No | PK | Identificador autonumérico |
| `nombre` | VARCHAR(80) | No |  | Nombre de la directora |
| `email` | VARCHAR(150) | No | UQ | Correo para ingresar (único) |
| `password_hash` | VARCHAR(100) | No |  | bcrypt, nunca la contraseña real |
| `activo` | TINYINT(1) | No |  | 1 = activo, 0 = dado de baja (por defecto 1) |
| `creado_en` | DATETIME | No |  | Fecha de alta (por defecto CURRENT_TIMESTAMP) |

## contador_sync

Contador único que numera cada cambio guardado en el servidor (ver `version`).

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | TINYINT UNSIGNED | No | PK | Identificador (UUID creado en el celular) |
| `valor` | BIGINT UNSIGNED | No |  | Valor guardado (por defecto 0) |

## cuidadores

Cuidadoras y cuidadores (badantes).

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | CHAR(36) | No | PK | Identificador (UUID creado en el celular) |
| `nombre_completo` | VARCHAR(120) | No |  | Nombre y apellido |
| `edad` | TINYINT UNSIGNED | Sí |  | Edad en años |
| `altura` | DECIMAL(3,2) | Sí |  | en metros (1.60) |
| `telefono` | VARCHAR(30) | Sí |  | Teléfono |
| `alias_pago` | VARCHAR(80) | Sí |  | alias o CBU para transferirle |
| `titular_cuenta` | VARCHAR(120) | Sí |  | a nombre de quién está la cuenta (columna TITULAR CUENTA) |
| `cuenta_banco` | VARCHAR(80) | Sí |  | n° de cuenta y banco (columna "n° cuenta y banco") |
| `experiencia` | VARCHAR(30) | Sí |  | "+ 5 años" |
| `localidad` | VARCHAR(80) | Sí |  | Localidad |
| `genero` | VARCHAR(20) | Sí |  | Género |
| `cv_url` | VARCHAR(500) | Sí |  | enlace a un CV externo (opcional, de antes): el archivo del CV va en la tabla `archivos` |
| `descripcion` | TEXT | Sí |  | Descripción libre |
| `valor_hora` | DECIMAL(14,6) | Sí |  | NULL = usa el valor general de `configuracion` |
| `activo` | TINYINT(1) | No |  | 1 = activo, 0 = dado de baja (por defecto 1) |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

Restricciones: `ck_cuidador_edad`: ``edad` IS NULL OR `edad` BETWEEN 16 AND 99`; `ck_cuidador_altura`: ``altura` IS NULL OR `altura` BETWEEN 0.50 AND 2.50`.

## pacientes

Pacientes que reciben el cuidado.

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | CHAR(36) | No | PK | Identificador (UUID creado en el celular) |
| `nombre_completo` | VARCHAR(120) | No |  | Nombre y apellido |
| `edad` | TINYINT UNSIGNED | Sí |  | Edad en años |
| `altura` | DECIMAL(3,2) | Sí |  | Altura en metros |
| `localidad` | VARCHAR(80) | Sí |  | Localidad |
| `direccion` | VARCHAR(160) | Sí |  | Dirección del domicilio |
| `genero` | VARCHAR(20) | Sí |  | Género |
| `condicion_tratamiento` | TEXT | Sí |  | Condición de salud y tratamiento |
| `descripcion` | TEXT | Sí |  | Descripción libre |
| `id_cuidador` | CHAR(36) | Sí | FK → cuidadores | cuidador/a de referencia |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

Restricciones: `ck_paciente_edad`: ``edad` IS NULL OR `edad` BETWEEN 0 AND 120`.

## familiares

Familiares de cada paciente (a quién se llama en una urgencia).

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | CHAR(36) | No | PK | Identificador (UUID creado en el celular) |
| `id_paciente` | CHAR(36) | No | FK → pacientes | Paciente |
| `nombre_completo` | VARCHAR(120) | No |  | Nombre y apellido |
| `rol_familiar` | VARCHAR(40) | Sí |  | hija, hijo, esposa, sobrino... |
| `localidad` | VARCHAR(80) | Sí |  | Localidad |
| `telefono` | VARCHAR(30) | Sí |  | Teléfono |
| `telefono_alt` | VARCHAR(30) | Sí |  | "Agregar otro num" |
| `principal` | TINYINT(1) | No |  | familiar principal: el primero que se llama (por defecto 0) |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

## pagos

Pagos hechos (tabla PAGOS de la planilla): a quién, a qué cuenta, cuándo, cuánto y por cuántas horas.

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | CHAR(36) | No | PK | Identificador (UUID creado en el celular) |
| `id_cuidador` | CHAR(36) | Sí | FK → cuidadores | NULL = pago que no es a un cuidador (gastos, viáticos...) |
| `titular_cuenta` | VARCHAR(120) | No |  | Titular de la cuenta de destino |
| `cuenta_banco` | VARCHAR(80) | Sí |  | n° cuenta y banco de destino |
| `fecha` | DATE | No |  | Fecha del pago |
| `monto` | DECIMAL(12,2) | No |  | Importe pagado ($) |
| `horas` | DECIMAL(6,2) | Sí |  | Horas trabajadas |
| `medio` | VARCHAR(40) | Sí |  | Transf bancaria, efectivo... |
| `concepto` | VARCHAR(60) | Sí |  | Honorarios, viáticos... |
| `cuenta` | VARCHAR(80) | Sí |  | cuenta de la agencia desde la que se paga |
| `notas` | VARCHAR(500) | Sí |  | Notas libres |
| `periodo_desde` | DATE | Sí |  | período que cubre el pago |
| `periodo_hasta` | DATE | Sí |  | Fin del período que cubre el pago |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

Restricciones: `ck_pago_monto`: ``monto` >= 0`; `ck_pago_periodo`: ``periodo_desde` IS NULL OR `periodo_hasta` IS NULL OR `periodo_desde` <= `periodo_hasta``.

## guardias

Guardias (turnos de trabajo): INGRESO y SALIDA de la planilla, con quién, dónde y a qué valor la hora.

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | CHAR(36) | No | PK | Identificador (UUID creado en el celular) |
| `id_cuidador` | CHAR(36) | No | FK → cuidadores | Cuidador/a |
| `id_paciente` | CHAR(36) | Sí | FK → pacientes | Paciente |
| `ingreso` | DATETIME | No |  | Fecha y hora de INGRESO |
| `salida` | DATETIME | Sí |  | NULL = todavía no se cargó la salida |
| `tipo_guardia` | VARCHAR(30) | No |  | 12 horas, 24 horas, por horas, reemplazo (por defecto '12) |
| `estado` | ENUM('disponible','activa','finalizada','inconclusa') | No |  | Estado de la guardia (por defecto 'disponible') |
| `localidad` | VARCHAR(80) | Sí |  | dónde se hizo |
| `valor_hora` | DECIMAL(14,6) | No |  | se guarda el valor del momento: si cambia la tarifa, lo viejo no cambia |
| `horas` | DECIMAL(6,2) | No |  | la calcula el trigger a partir de ingreso y salida (por defecto 0) |
| `notas` | VARCHAR(500) | Sí |  | Notas libres |
| `id_pago` | CHAR(36) | Sí |  | con qué pago se saldó (NULL = falta pagar) |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

Restricciones: `ck_guardia_valor`: ``valor_hora` >= 0`.

## notas_informe

Notas de cada informe quincenal. El id es "AAAA-MM-Q" (Q = 1 para el 1 al 16, 2 para el 17 a fin de mes).

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | VARCHAR(10) | No | PK | Identificador (UUID creado en el celular) |
| `anio` | SMALLINT UNSIGNED | No |  | Año |
| `mes` | TINYINT UNSIGNED | No |  | Mes (1 a 12) |
| `quincena` | TINYINT UNSIGNED | No |  | 1 = del 1 al 16, 2 = del 17 a fin de mes |
| `notas` | TEXT | Sí |  | Notas libres |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

Restricciones: `ck_notas_mes`: ``mes` BETWEEN 1 AND 12`; `ck_notas_quincena`: ``quincena` IN (1, 2)`.

## archivos

Archivos de cada cuidador/a: el CV (PDF o Word) tal cual se subió y la foto de perfil sacada del CV. El archivo se guarda entero dentro de la base (sin servicios aparte) y se descarga byte por byte igual. El contenido no cambia nunca: un CV nuevo es otro registro y el anterior queda eliminado.

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | CHAR(36) | No | PK | Identificador (UUID creado en el celular) |
| `id_cuidador` | CHAR(36) | No | FK → cuidadores | Cuidador/a |
| `tipo` | ENUM('cv','foto') | No |  | cv = el archivo subido, foto = la foto de perfil |
| `nombre` | VARCHAR(160) | No |  | nombre original del archivo (CV Maria.pdf) |
| `mime` | VARCHAR(100) | No |  | tipo de archivo (application/pdf, image/jpeg...) |
| `tamanio` | INT UNSIGNED | No |  | en bytes: se controla al recibirlo |
| `contenido` | MEDIUMBLOB | Sí |  | los bytes del archivo (hasta 16 MB) |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

Restricciones: `ck_archivo_tamanio`: ``tamanio` > 0`.

## configuracion

Valores generales que comparten todos los celulares (valor de la hora, cuenta de la agencia...).

| Campo | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id` | VARCHAR(40) | No | PK | nombre del valor (valor_hora, cuenta_agencia...) |
| `valor` | VARCHAR(255) | Sí |  | Valor guardado |
| `actualizado_en` | BIGINT UNSIGNED | No |  | Control de sincronización (ms) |
| `version` | BIGINT UNSIGNED | No |  | Control de sincronización (por defecto 0) |
| `eliminado` | TINYINT(1) | No |  | Baja lógica (por defecto 0) |

## Vistas

| Vista | Para qué sirve |
|---|---|
| `vista_guardias_detalle` | Cada guardia con el nombre del cuidador y del paciente, la localidad, el estado real según la hora actual, el importe (`horas × valor_hora`) y si está pagada. |
| `vista_pagos_pendientes` | Por cuidador: cantidad de guardias terminadas sin pago, horas, importe adeudado y período. Es la base de los avisos de pago. |
| `vista_resumen_mensual` | Por año, mes y cuidador: guardias, horas, importe y lo ya pagado. |

## Procedimiento almacenado

`informe_periodo(p_desde DATE, p_hasta DATE)`: devuelve, para el rango pedido, el resumen por cuidador (guardias, horas, importe, pagado y saldo). Rechaza un período inválido.

## Triggers

`trg_guardias_horas_insertar` y `trg_guardias_horas_actualizar` (BEFORE INSERT / BEFORE UPDATE en `guardias`): calculan `horas` a partir de `ingreso` y `salida` (en minutos / 60, con 2 decimales) y rechazan una salida anterior al ingreso.
