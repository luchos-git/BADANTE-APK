# Probar la API con Thunder Client

Explicación del archivo: cómo probar los servicios del backend desde VS Code con la extensión Thunder Client.

1. Instalá la extensión **Thunder Client** en VS Code.
2. **Collections → menú ≡ → Import** y elegí `docs/thunder-collection_badante-admin.json`.
3. **Env → menú ≡ → Import** y elegí `docs/thunder-environment_badante-local.json`. Activalo.
   - `url`: `http://localhost:3000/api` (o la de Render: `https://TU-SERVICIO.onrender.com/api`).
4. Ejecutá **Ingresar** y copiá el `token` de la respuesta en la variable `token` del entorno.
5. Probá el resto de los pedidos.

| Pedido | Qué hace | Respuesta esperada |
|---|---|---|
| Salud | `GET /salud` | `{"servidor":"ok","base":"ok"}` |
| Ingresar | `POST /auth/login` | `{ token, directora }` (401 si la contraseña está mal) |
| Quién soy | `GET /auth/yo` | Datos de la directora del token |
| Sincronizar (traer todo) | `POST /sync` con `desde: 0` | Todas las tablas y la `version` actual |
| Sincronizar (subir un cuidador) | `POST /sync` con un cambio | El id aparece en `aplicados` |
| Cuidadores | `GET /datos/cuidadores` | Lista de cuidadores activos |
| Guardias del período | `GET /guardias?desde&hasta` | Guardias con nombres, estado e importe |
| Pagos pendientes | `GET /pagos/pendientes` | Lo que se debe a cada cuidador |
| Informe de quincena | `GET /informes?desde&hasta` | Resumen por cuidador y pagos del período |
| CV o foto (base64) | `GET /archivos/:id` | `{ nombre, mime, tamanio, contenido }` (el id sale de `GET /datos/archivos`) |
| Descargar CV | `GET /archivos/:id/descargar` | El archivo tal cual (en Thunder: *Save response*) |

Sin token, todo lo que no sea Salud e Ingresar responde **401**.
