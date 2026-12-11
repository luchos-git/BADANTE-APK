# LEEME – Instalación de Badante Admin

Explicación del archivo: paso a paso para dejar andando la base, el backend y la app, primero en tu compu y después en la nube (Clever Cloud + Render) y en el celular.

## 0. Qué hace falta

- Node.js 20 o más nuevo.
- XAMPP (MySQL/MariaDB) para probar en la compu.
- Una cuenta en Clever Cloud (MySQL) y otra en Render (backend).
- Expo Go en el celular para probar, o una cuenta de Expo (EAS) para compilar la APK.

## 1. Base de datos en la compu (XAMPP)

1. Prendé MySQL en XAMPP.
2. En `backend/`, copiá `.env.example` como `.env` (ya trae `root` sin contraseña).
3. Ejecutá:

```bash
cd backend
npm install
npm run db:instalar          # crea la base badante_admin con tablas, vistas, procedimiento y triggers
npm run db:datos-prueba      # (opcional) lo mismo + datos de ejemplo
```

Los datos de prueba son inventados. La app no usa cuentas: solo hace falta poner una `CLAVE_APP` larga en `backend/.env`.

También se pueden ejecutar a mano en phpMyAdmin los archivos de `backend/BDD/` en este orden: `badante_admin.sql`, `vistas.sql`, `procedimientos.sql`, `triggers.sql`, `datos_prueba.sql`.

## 2. Backend en la compu

```bash
cd backend
npm run dev                  # http://localhost:3000/api/salud tiene que responder {"servidor":"ok","base":"ok",...}
```

## 3. Pasar la planilla de Excel

```bash
npm run importar-planilla -- "planilla.xlsx" --paciente "Nombre del paciente" --probar   # muestra lo que haría
npm run importar-planilla -- "planilla.xlsx" --paciente "Nombre del paciente"             # lo guarda
```

Se puede repetir sin duplicar. Los cuidadores que no existan se crean con el nombre de la planilla; después se completan sus datos en la app.

## 4. App en el celular con Expo Go

1. En la raíz del proyecto copiá `.env.example` como `.env` y poné en `EXPO_PUBLIC_API_URL` la IPv4 de tu compu (por ejemplo `http://192.168.1.100:3000/api`; no `localhost`) y en `EXPO_PUBLIC_CLAVE_APP` la misma clave que `CLAVE_APP` del backend.
2. Ejecutá:

```bash
npm install
npx expo start
```

3. Escaneá el QR con Expo Go (el celular y la compu en la misma red wifi).

## 5. Base en Clever Cloud

1. Creá un complemento **MySQL** en Clever Cloud. Te da `MYSQL_ADDON_HOST`, `PORT`, `USER`, `PASSWORD` y `DB`.
2. Clever Cloud no deja usar otro nombre de base, así que generá los archivos adaptados:

```bash
cd backend
npm run db:archivos-clever   # crea BDD/clever/1_tablas.sql ... 5_datos_prueba_opcional.sql
```

3. Entrá al phpMyAdmin de Clever Cloud y ejecutá `1`, `2`, `3` y `4` en orden (el `5` solo si querés datos de ejemplo).
4. Para importar la planilla contra Clever, poné en `backend/.env` las variables `MYSQL_ADDON_*` de Clever y repetí los comandos de los pasos 2 y 3.

## 6. Backend en Render

1. Subí el proyecto a GitHub (el `.env` NO se sube: ya está en `.gitignore`).
2. En Render: **New + → Blueprint** y elegí el repositorio (usa `render.yaml`), o **New + → Web Service** con:
   - Root directory: `backend`
   - Build: `npm install` · Start: `npm start`
   - Health check: `/api/salud`
3. En **Environment** cargá `MYSQL_ADDON_HOST`, `MYSQL_ADDON_PORT`, `MYSQL_ADDON_USER`, `MYSQL_ADDON_PASSWORD`, `MYSQL_ADDON_DB` (los de Clever) y `CLAVE_APP` (la misma clave que `EXPO_PUBLIC_CLAVE_APP` de la app).
4. Probá `https://TU-SERVICIO.onrender.com/api/salud`.

Opcional: `MAX_ARCHIVO_MB` (tamaño máximo de cada CV, 8 por defecto). Los CV se guardan dentro de MySQL: el plan gratuito de Clever Cloud tiene muy poco espacio, así que si se van a cargar muchos CV conviene un plan con más espacio o bajar este límite.

Render gratis se suspende después de 15 minutos sin uso. La app no se traba por eso: guarda todo en el celular y sincroniza cuando el servidor despierta (hasta ~1 minuto).

## 7. APK y actualizaciones

Ver la sección **APK y actualizaciones sin reinstalar** del `README.md`.

## 8. Pruebas

```bash
cd backend && npm test        # API (necesita la base de prueba del .env)
cd .. && npm test             # cálculos y sincronización con dos celulares (con el backend andando)
```

## 9. Problemas comunes

| Problema | Solución |
|---|---|
| `ECONNREFUSED` al instalar la base | MySQL de XAMPP apagado o puerto distinto en `.env`. |
| El celular no conecta con Expo Go | Usar la IPv4 de la compu, no `localhost`, y la misma red wifi. |
| "El servidor no acepta la clave de la app" | `CLAVE_APP` (backend/Render) y `EXPO_PUBLIC_CLAVE_APP` (app/EAS) tienen que ser iguales; lo cargado sin enviar no se pierde. |
| Clever: "Access denied for CREATE DATABASE" | Usar los archivos de `BDD/clever/`, no los originales. |
| "El archivo pesa más de 8 MB" | Guardar el CV como PDF más liviano (o subir `MAX_ARCHIVO_MB` en Render). |
| Clever: "Too many connections" | Dejar `DB_CONNECTION_LIMIT=3` (el plan gratis permite pocas). |
