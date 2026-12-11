# Badante Admin

Explicación del archivo: presentación del proyecto y dónde está cada cosa.

App para celular para las directoras de una agencia de cuidadores domiciliarios. Reemplaza la planilla de Excel de guardias y pagos: cuidadores (con su CV en PDF o Word guardado en la app y la foto de perfil sacada del CV), pacientes y familias, guardias con horas y valor hora, pagos (tabla PAGOS), avisos de pagos pendientes e informes por quincena en PDF.

**Funciona sin depender del servidor.** Todo se guarda en el celular (SQLite) y se sincroniza en segundo plano con el backend de Render y la base MySQL de Clever Cloud, para que la información esté siempre igual en los dos celulares. Si Render está suspendido, la app sigue andando y sincroniza cuando despierta.

## Tecnologías

- **App**: Expo ~58 (React Native 0.88, React 19), React Navigation, expo-sqlite, expo-print, expo-sharing, expo-notifications, expo-document-picker, expo-file-system, react-native-webview, fflate, pdfjs-dist, mammoth.
- **Backend**: Node 20, Express 5 (ESM), mysql2, exceljs.
- **Base**: MySQL / MariaDB (Clever Cloud en producción, XAMPP en desarrollo).
- **Publicación**: Render (`render.yaml`) y APK con EAS (`eas.json`).

## Carpetas

| Carpeta | Contenido |
|---|---|
| `screens/` | Pantallas (Inicio, Cuidadores, Pacientes, Familias, Pagos, Guardia, Pago, Informes, Configuración…) |
| `components/` | Tema de colores, botones, tarjetas, selectores, encabezado y menú |
| `context/` | `DatosContext`: datos, acciones y sincronización |
| `services/` | Cálculos, base local, sincronización, API, avisos y PDF |
| `tests/` | Pruebas de cálculos y de sincronización con dos celulares |
| `backend/` | API Express: `BDD/` (SQL), `config/`, `middleware/`, `routes/`, `services/`, `scripts/`, `tests/` |
| `docs/` | Los 4 PDFs, diagramas, capturas, diccionario de datos y colección de Thunder Client |
| `texto/` | `LEEME-INSTALACION.md`: paso a paso de instalación y publicación |

## Inicio rápido (en la compu)

```bash
cd backend && npm install && cp .env.example .env
npm run db:datos-prueba && npm run dev
cd .. && npm install && cp .env.example .env   # poner la IPv4 de la compu en EXPO_PUBLIC_API_URL
npx expo start                                  # escanear el QR con Expo Go
```

En `backend/.env` poné una `CLAVE_APP` larga y en el `.env` de la raíz la misma en `EXPO_PUBLIC_CLAVE_APP`.

## APK y actualizaciones sin reinstalar

La app se instala una sola vez como APK. Los arreglos de código de la app (pantallas, cálculos, textos) se publican
con `eas update` y llegan solos a los celulares al abrir la app: **no hace falta mandar otra APK**.

```bash
npm install -g eas-cli
eas login
eas init                                   # copiá el id del proyecto en .env como EAS_PROJECT_ID
eas env:set --environment production --name EXPO_PUBLIC_API_URL --value https://TU-SERVICIO.onrender.com/api --visibility plaintext
eas env:set --environment production --name EAS_PROJECT_ID --value TU-ID --visibility plaintext
eas env:set --environment production --name EXPO_PUBLIC_CLAVE_APP --value LA-MISMA-CLAVE_APP --visibility sensitive

eas build -p android --profile production  # la APK (una sola vez, o cuando cambia algo nativo)
eas update --channel production --environment production --message "Arreglo de ..."   # cada arreglo
```

Hace falta **una APK nueva** solo si se agrega un módulo nativo (un paquete `expo-*` nuevo), se cambian permisos,
ícono o nombre del paquete. En ese caso subí `version` en `app.json` (1.0.0 → 1.1.0) y volvé a correr `eas build`:
las actualizaciones viejas no se mezclan con la APK nueva. Para probar antes, usá `--profile preview` y `--channel preview`.

La base del celular también se actualiza sola: al abrir, la app agrega las columnas nuevas que falten
(`services/baseLocal.js`), así que un `eas update` puede sumar campos sin borrar datos ni reinstalar.
El visor de documentos (pdf.js + mammoth) va dentro del código JS (`npm install` lo arma en `services/visorLibrerias.js`),
por eso también se puede mejorar con `eas update`.

## Sin cuentas (app compartida)

La app la usan dos personas con el mismo nivel de control, así que **no hay usuarios, contraseñas ni pantalla de ingreso**:
abre directo en el Inicio. Para que nadie más pueda leer los datos del servidor, cada pedido lleva una clave interna
(`EXPO_PUBLIC_CLAVE_APP` en la app, `CLAVE_APP` en el servidor; tienen que ser iguales). La clave no está en el repositorio:
va en los `.env` y en las variables de EAS y Render. Generala con
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Las pruebas usan una clave al azar.

## Documentación

- `docs/Relevamiento funcional y casos de uso.pdf`
- `docs/Diseño de la base de datos y DER.pdf`
- `docs/Informe técnico.pdf`
- `docs/Manual de usuario.pdf`
- `docs/diccionario_datos.md`, `docs/THUNDER_CLIENT.md`, `texto/LEEME-INSTALACION.md`

Autor: Luciano Trevissan.
