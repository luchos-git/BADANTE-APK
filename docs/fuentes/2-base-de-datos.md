---
title: "Badante Admin"
subtitle: "Diseño de la base de datos y DER"
author: "Luciano Trevissan"
date: "7 de diciembre de 2026"
---

# 1. Objetivo

Este documento describe la base de datos de Badante Admin: el modelo entidad-relación, las tablas, las reglas que garantizan los datos (claves, restricciones, triggers), las vistas y el procedimiento que arman los informes, y cómo se adapta el diseño para que la app trabaje sin conexión.

Hay **dos bases con la misma estructura**:

- **MySQL en Clever Cloud** (o XAMPP en desarrollo): la base central, la que mantiene la información vigente para todas las directoras.
- **SQLite en cada celular**: una copia local para trabajar sin depender de internet ni de que Render esté despierto.

# 2. Diagrama entidad-relación (DER)

![DER de Badante Admin](../DER.png){width=100%}

## 2.1 Entidades y relaciones

| Relación | Cardinalidad | Significado |
|---|---|---|
| cuidadores – guardias | 1 a N | Un cuidador hace muchas guardias; cada guardia es de un cuidador. |
| pacientes – guardias | 1 a N (opcional) | Una guardia se hace a un paciente (puede quedar sin paciente, por ejemplo un reemplazo general). |
| pacientes – familiares | 1 a N | Cada paciente tiene sus familiares; uno puede ser el principal. |
| cuidadores – pacientes | 1 a N (opcional) | Cuidador de referencia de cada paciente. |
| pagos – guardias | 1 a N (opcional) | Un pago salda varias guardias; una guardia sin pago está pendiente. |
| cuidadores – pagos | 1 a N (opcional) | A quién se le pagó (puede no ser un cuidador: gastos o viáticos). |
| cuidadores – archivos | 1 a N | El CV (PDF o Word) y la foto de perfil de cada cuidador. Solo uno de cada tipo está vigente; los anteriores quedan eliminados. |
| notas_informe | independiente | Notas de cada quincena (`AAAA-MM-Q`). |
| configuracion | independiente | Valores generales compartidos (valor hora, día de corte…). |
| directoras | independiente | Cuentas para ingresar; no se sincroniza a los celulares. |
| contador_sync | independiente | Numerador único de cambios del servidor. |

# 3. Decisiones de diseño

1. **Identificadores UUID creados en el celular.** Cada registro nace con un `CHAR(36)` generado en el teléfono. Así se puede crear una guardia sin conexión y no hay choques de numeración entre celulares.
2. **Columnas de sincronización** en todas las tablas que viajan: `actualizado_en` (milisegundos del último cambio), `version` (número asignado por el servidor) y `eliminado` (baja lógica).
3. **Bajas lógicas.** Nada se borra físicamente: un borrado es `eliminado = 1`, para que llegue a los otros celulares. Un cuidador con historial se da de baja con `activo = 0`.
4. **Valor hora guardado en cada guardia** (`DECIMAL(14,6)`). Si la tarifa cambia, las guardias viejas no cambian. Los 6 decimales permiten guardar 100000/24 = 4166,666667 sin perder centavos: 12 h dan exactamente $50.000.
5. **Horas calculadas por la base** con un trigger, para que nunca dependan de lo que mande el celular.
6. **La tabla `pagos` copia la tabla PAGOS de la planilla**: titular cuenta, n° cuenta y banco, fecha, $, horas, medio, concepto y cuenta; más el período que cubre.
7. **Estado de la guardia**: se guarda `inconclusa` (o `finalizada` forzada) cuando la directora lo marca; el resto (disponible, activa, finalizada) se calcula con la hora actual en las vistas y en la app.
8. **El CV se guarda dentro de la base** (tabla `archivos`, columna `contenido` MEDIUMBLOB), sin servicios externos: se descarga byte por byte igual al original. El contenido nunca cambia (un CV nuevo es otro registro), lo que simplifica la sincronización. La foto de perfil se saca del propio CV en el celular y se guarda como otro archivo de tipo `foto`.
9. **Juego de caracteres utf8mb4_spanish_ci** para ordenar bien nombres con tildes y ñ.

# 4. Correspondencia con la planilla ELSA

| Planilla | Base de datos |
|---|---|
| INGRESO (FECHA + HORA) | `guardias.ingreso` |
| CUIDADORA | `guardias.id_cuidador` → `cuidadores.nombre_completo` |
| SALIDA (FECHA + HORA) | `guardias.salida` |
| HORAS | `guardias.horas` (trigger) |
| SUMA de horas por cuidadora | `vista_resumen_mensual`, `informe_periodo` |
| VALOR HORA = 100000/24 | `configuracion.valor_hora` y `guardias.valor_hora` |
| TOTAL | `horas × valor_hora` |
| TITULAR CUENTA | `pagos.titular_cuenta` |
| n° cuenta y banco | `pagos.cuenta_banco` |
| FECHA | `pagos.fecha` |
| $ | `pagos.monto` |
| horas | `pagos.horas` |
| MEDIO | `pagos.medio` |
| Concepto | `pagos.concepto` |
| CUENTA | `pagos.cuenta` |

# 5. Diccionario de datos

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

# 6. Vistas

| Vista | Para qué sirve |
|---|---|
| `vista_guardias_detalle` | Cada guardia con el nombre del cuidador y del paciente, la localidad, el estado real según la hora actual, el importe (`horas × valor_hora`) y si está pagada. |
| `vista_pagos_pendientes` | Por cuidador: cantidad de guardias terminadas sin pago, horas, importe adeudado y período. Es la base de los avisos de pago. |
| `vista_resumen_mensual` | Por año, mes y cuidador: guardias, horas, importe y lo ya pagado. |

# 7. Procedimiento almacenado

`informe_periodo(p_desde DATE, p_hasta DATE)`: devuelve, para el rango pedido, el resumen por cuidador (guardias, horas, importe, pagado y saldo). Rechaza un período inválido.

# 8. Triggers

`trg_guardias_horas_insertar` y `trg_guardias_horas_actualizar` (BEFORE INSERT / BEFORE UPDATE en `guardias`): calculan `horas` a partir de `ingreso` y `salida` (en minutos / 60, con 2 decimales) y rechazan una salida anterior al ingreso.

# 9. Base local del celular (SQLite)

La app crea en el celular las mismas tablas (`configuracion`, `cuidadores`, `pacientes`, `familiares`, `pagos`, `guardias`, `notas_informe`, `archivos`) con tipos de SQLite, más tres tablas propias:

| Tabla | Para qué |
|---|---|
| `pendientes(tabla, id, marca, intentos, error)` | Cola de cambios hechos en el celular que todavía no llegaron al servidor. |
| `meta(clave, valor)` | Datos del celular: última versión recibida, sesión, último aviso. |
| `archivos_contenido(id, contenido)` | Bytes (en base64) de cada CV y foto. Va aparte para no cargar los archivos en memoria junto con el resto de los datos. |

Las horas de cada guardia se calculan también en el celular (misma fórmula que el trigger) para mostrarlas al instante; al sincronizar, el valor del servidor es el que queda.

# 10. Instalación de la base

Los scripts están en `backend/BDD/` y se ejecutan en este orden:

1. `badante_admin.sql` – tablas y valores iniciales.
2. `vistas.sql`
3. `procedimientos.sql`
4. `triggers.sql`
5. `datos_prueba.sql` – opcional.

Con `npm run db:instalar` (o `npm run db:datos-prueba`) se ejecutan todos solos contra la base que indique el `.env`. Para Clever Cloud, que no deja crear bases ni usar `USE` con otro nombre, `npm run db:archivos-clever` genera en `BDD/clever/` las versiones 1 a 5 listas para pegar en phpMyAdmin.
