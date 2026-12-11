---
title: "Badante Admin"
subtitle: "Informe técnico"
author: "Luciano Trevissan"
date: "7 de diciembre de 2026"
---

# 1. Resumen

Badante Admin es una app móvil **offline-first** hecha con Expo (React Native). Todo lo que carga la directora se guarda primero en una base SQLite dentro del celular, así la app responde al instante aunque no haya internet o el backend de Render esté suspendido. En segundo plano, un sincronizador envía los cambios a una API Express publicada en Render, que los guarda en MySQL de Clever Cloud y devuelve lo que cargaron otros celulares. De esa forma la información queda vigente para todas las directoras sin que ninguna tenga que esperar.

# 2. Arquitectura

![Arquitectura de Badante Admin](../arquitectura.png){width=100%}

| Capa | Tecnología | Función |
|---|---|---|
| App | Expo ~58, React Native 0.88, React 19, React Navigation (native-stack) | Pantallas, formularios, cálculos, PDF y avisos |
| Datos locales | expo-sqlite | Copia completa de los datos y cola de cambios pendientes |
| Red | fetch con AbortController, expo-network | Llamadas a la API con espera larga y detección de conexión |
| PDF | expo-print + expo-sharing | Informe en A4 apaisado para compartir |
| Avisos | expo-notifications | Cierres de quincena y pagos pendientes |
| API | Node 20, Express 5 (ESM), jsonwebtoken, bcryptjs, cors | Ingreso, sincronización y consultas |
| Base central | MySQL (Clever Cloud) con mysql2/promise | Datos de todas las directoras |
| Publicación | Render (`render.yaml`) | Servicio web con chequeo de salud en `/api/salud` |
| Importación | exceljs | Pasa la planilla ELSA a la base |
| CV | expo-document-picker, expo-file-system, fflate | Elegir el PDF o Word, guardarlo, sacar la foto y abrirlo |

# 3. Estructura del proyecto

```text
badante-admin/
├── App.js, index.js, app.json, eas.json, metro.config.js
├── components/   tema, componentes de interfaz, encabezado y menú, selectores, CV y foto
├── context/      DatosContext: estado global, acciones y sincronización
├── screens/      15 pantallas (Login, Inicio, Cuidadores, Pacientes, Pagos, Informes…)
├── services/     calculos, baseLocal, esquema, sincronizacion, api, avisos, pdf, htmlInforme, ids,
│                 archivos, fotoCv, base64 (CV y foto)
├── tests/        pruebas de cálculos y de sincronización con dos celulares
├── docs/         documentación, diagramas y capturas
├── texto/        LEEME de instalación
└── backend/
    ├── index.js
    ├── BDD/        scripts SQL (+ clever/ listos para phpMyAdmin)
    ├── config/     conexión, errores y validaciones
    ├── middleware/ autenticar (JWT), limitar (intentos)
    ├── routes/     auth, sync, consultas
    ├── services/   esquema de tablas y sincronización
    ├── scripts/    instalar_bd, archivos_clever, crear_directora, importar_planilla
    └── tests/      pruebas de la API
```

# 4. Funcionamiento sin conexión y sincronización

## 4.1 Escritura local

Cada alta o cambio (`guardar`, `guardarVarios`, `eliminar`) hace, dentro de una transacción de SQLite:

1. Guarda la fila con `actualizado_en = Date.now()`.
2. Agrega o actualiza `(tabla, id)` en la cola `pendientes`.
3. Programa una sincronización para 3 segundos después (si llegan más cambios, se juntan).

La pantalla se actualiza en el momento: la directora nunca espera al servidor.

## 4.2 Protocolo `POST /api/sync`

Pedido:

```json
{ "desde": 120, "cambios": { "guardias": [ { "id": "…", "ingreso": "…", "actualizado_en": 1765100000000 } ] } }
```

Respuesta:

```json
{ "version": 134, "cambios": { "pacientes": [ … ] }, "aplicados": [ … ], "rechazados": [ { "tabla": "guardias", "id": "…", "motivo": "…", "reintentar": true } ] }
```

En el servidor, dentro de una transacción:

1. Las tablas se procesan en orden de dependencia: configuracion, cuidadores, pacientes, familiares, pagos, guardias, notas_informe, archivos.
2. Cada fila se valida y se guarda con un `SAVEPOINT`. Si ya existe una versión con `actualizado_en` mayor, se ignora (gana el cambio más reciente).
3. Cada fila guardada recibe una `version` nueva del `contador_sync` (`UPDATE … SET valor = LAST_INSERT_ID(valor + 1)`), que es atómica aunque haya varios celulares a la vez.
4. Si una fila falla (por ejemplo, la guardia llega antes que su cuidador), se vuelve al savepoint, se rechaza con `reintentar` y el resto sigue.
5. Se devuelven todas las filas con `version > desde`.

El celular aplica los cambios recibidos solo si son más nuevos que los suyos y no los tiene pendientes de enviar, quita de la cola lo aplicado (solo si no se volvió a modificar mientras viajaba) y guarda la nueva versión.

Se envían como máximo 2000 filas por pedido; si hay más, el sincronizador repite.

## 4.3 Cuándo se sincroniza

- al abrir la app y al volver del segundo plano;
- cuando vuelve la conexión;
- 3 segundos después de un cambio;
- cada 5 minutos;
- con el botón **Sincronizar ahora** del menú.

El pedido espera hasta **75 segundos**, el tiempo que puede tardar Render en despertar. Mientras tanto el encabezado muestra un punto de color con el estado (al día, sincronizando, sin conexión, con errores, sesión vencida) y la app sigue usable.

## 4.4 Conflictos

| Caso | Resultado |
|---|---|
| Dos directoras cambian el mismo dato | Queda el de `actualizado_en` más reciente. |
| Una borra y otra edita | Gana la acción más reciente (el borrado también es un cambio). |
| Celular sin conexión durante días | Al volver envía todo; lo más nuevo de cada registro prevalece. |
| Sesión vencida | Los cambios quedan en la cola hasta volver a ingresar. |

# 5. CV y foto de perfil

El CV se guarda **dentro de la base**, sin Drive ni otro servicio:

1. **Elegir** (`services/archivos.js`): un toque abre el selector del celular (PDF, Word .doc/.docx, .odt o .rtf, hasta 8 MB). El archivo se lee como base64.
2. **Sacar la foto** (`services/fotoCv.js`, en el celular y sin internet):
   - Word .docx / .odt: son un zip; se buscan las imágenes de `word/media/` o `Pictures/`.
   - PDF: se buscan los objetos `/Subtype /Image`. Las JPEG (`DCTDecode`) se copian tal cual; las comprimidas con `FlateDecode` (con o sin `ASCII85`) se convierten a PNG.
   - Word viejo (.doc) u otros: se buscan imágenes JPEG o PNG metidas en el archivo.
   - De todas, se elige la más grande que tenga forma de foto (más de 80 px y no más del doble de alta que de ancha), para no tomar logos ni líneas.
3. **Guardar**: tabla `archivos` (datos) y `archivos_contenido` (bytes) en el celular. Un CV nuevo marca como eliminado al anterior.
4. **Subir**: viaja en la misma sincronización, con sus bytes, de a 2 archivos por pedido para no armar pedidos gigantes. El servidor controla que el tamaño coincida (`El archivo llegó incompleto`) y lo guarda en `archivos.contenido` (MEDIUMBLOB). El contenido nunca se pisa.
5. **Bajar en los otros celulares**: `/api/sync` devuelve solo los datos del archivo (no los bytes). Después de cada sincronización el celular baja los que le faltan con `GET /api/archivos/:id` (primero las fotos), así quedan disponibles sin conexión.
6. **Ver / descargar**: se escribe el archivo con su nombre original en la memoria temporal y se abre el menú de compartir del celular (visor de PDF/Word, Descargas, WhatsApp). En la versión web se descarga directamente.

Se verificó que el archivo descargado es **idéntico byte por byte** al subido (pruebas de la API, prueba de dos celulares y prueba en el navegador con un .docx y un .pdf).

Espacio: el MySQL gratuito de Clever Cloud tiene poco espacio, por eso el límite por archivo se puede bajar con `MAX_ARCHIVO_MB` en el backend.

# 6. API

| Método | Ruta | Autenticación | Descripción |
|---|---|---|---|
| GET | `/api/salud` | No | Estado del servicio y de la base (lo usa Render y la app para "despertar"). |
| POST | `/api/auth/login` | No | Correo y contraseña → token JWT (90 días). Limitado a 10 intentos cada 5 minutos. |
| GET | `/api/auth/yo` | Sí | Datos de la directora del token. |
| POST | `/api/sync` | Sí | Sincronización (ver 4.2). |
| GET | `/api/datos/:tabla` | Sí | Filas activas de una tabla, con `?buscar=` opcional. |
| GET | `/api/guardias` | Sí | `vista_guardias_detalle`, con filtros `desde` y `hasta`. |
| GET | `/api/pagos/pendientes` | Sí | `vista_pagos_pendientes`. |
| GET | `/api/archivos/:id` | Sí | Bytes de un CV o foto en base64 (lo usa la app para bajarlos). |
| GET | `/api/archivos/:id/descargar` | Sí | El archivo tal cual, con su nombre original. |
| GET | `/api/informes` | Sí | Ejecuta `informe_periodo(desde, hasta)` y devuelve los pagos del período. |

La colección para probarla está en `docs/THUNDER_CLIENT.md`.

# 7. Cálculos

Están en `services/calculos.js`, sin dependencias de React, para poder probarlos en Node:

- `horasEntre(ingreso, salida)` = minutos / 60, con 2 decimales (igual que el trigger).
- `importeDeGuardia` = horas × valor hora (del cuidador o general).
- `leerNumero` acepta expresiones como `100000/24`.
- `periodoQuincena(año, mes, q, díaCorte)` → 1 al 16 o 17 a fin de mes.
- `resumenPeriodo` suma sin redondear y redondea el total al final, para que 174 h den exactamente $725.000 como en la planilla.
- `pagosPendientes`, `proximosCierres`, `estadoGuardia`, `estadoDePersona`.

# 8. Informe en PDF

`services/htmlInforme.js` arma un HTML con el encabezado verde de la app, los totales, el resumen por cuidador, el detalle de guardias (fecha, ingreso, salida, cuidador, paciente, tipo, localidad, horas, valor hora, total), la tabla PAGOS con las mismas columnas que la planilla y las notas de la quincena. `services/pdf.js` lo convierte con `expo-print` (A4 apaisado) y abre el menú de compartir.

# 9. Avisos

`services/avisos.js` pide permiso, programa un aviso a las 9:00 en los próximos dos cierres de quincena (el día de corte y el último día del mes; se reprograman cada vez que se abre la app) y, al abrir la app, avisa una vez por día si hay pagos pendientes con el total adeudado. Tocar el aviso abre la pantalla **A pagar**.

# 10. Seguridad

- Contraseñas con bcrypt (10 rondas); nunca se guardan ni se devuelven en texto.
- Token JWT firmado con `JWT_SECRET`, enviado como `Authorization: Bearer`.
- Límite de intentos de ingreso por IP.
- Validación de cada campo en el servidor (tipos, largos, rangos) antes de guardar; consultas con parámetros (`?`) para evitar inyección SQL.
- Las credenciales de Clever Cloud solo en variables de entorno de Render; el `.env` no se sube.
- El celular guarda el token en la tabla `meta` de su base local.

# 11. Pruebas

| Conjunto | Comando | Resultado |
|---|---|---|
| API (backend) | `cd backend && npm test` | 16 de 16 correctas |
| Cálculos (app) | `npm test` | 13 de 13 correctas |
| Archivos del CV (app) | `npm test` | 3 de 3 correctas |
| Sincronización de punta a punta (app) | `npm test` (con el backend andando) | 7 de 7 correctas |

Las pruebas de sincronización simulan **dos celulares** con SQLite real contra la API y MySQL: alta en uno y lectura en el otro, conflicto donde gana el más reciente, bajas, rechazo por dependencias con reintento, trabajo sin conexión y un CV de Word subido en un celular que llega idéntico al otro, con la foto sacada del CV.

Además se generó la versión web de la app y se recorrieron las 30 pantallas con un navegador automatizado (las capturas están en el manual), y se verificó que el bundle de Android compila con `npx expo export`.

Verificación con la planilla: con los datos de octubre, Ana suma 174 h = $725.000, igual que la planilla ELSA.

# 12. Publicación

1. **Base**: crear un MySQL en Clever Cloud y ejecutar los archivos de `backend/BDD/clever/` en orden.
2. **API**: crear el servicio en Render desde el repositorio (o con `render.yaml`), cargar las variables `MYSQL_ADDON_*` y `JWT_SECRET`.
3. **Directoras**: `npm run crear-directora` con el `.env` apuntando a Clever Cloud.
4. **App**: poner la dirección de Render en `EXPO_PUBLIC_API_URL` y compilar la APK con `eas build -p android --profile preview`.

El paso a paso completo está en `texto/LEEME-INSTALACION.md`.

# 13. Limitaciones y mejoras posibles

- No hay roles distintos entre directoras: todas ven y editan todo.
- Render gratuito se suspende a los 15 minutos sin uso; la app lo tolera, pero la primera sincronización del día puede tardar cerca de un minuto.
- Mejoras: historial de cambios por directora, envío del informe por correo desde el servidor, versión para iPhone (requiere cuenta de Apple).
