# Conector para la app de cuidadoras

La app de cuidadoras todavía no existe. Ya están hechas la parte del servidor por donde va a pedir datos y las pantallas de las directoras para manejar las cuentas. Viene **apagada**.

> Esto es una guía técnica, no asesoramiento legal. Antes de usarlo con cuidadoras reales conviene que un/a abogado/a revise el aviso de privacidad y la forma de contratación.

## Cómo se prende

1. En Render → Environment: `CONECTOR_CUIDADORAS=activo`. Opcional: `ALERTAS_PARA` con el mail que recibe las alertas (vacío = el de `INFORME_PARA`).
2. Al primer uso el servidor crea solo sus tablas: `cuentas_cuidadoras`, `accesos_cuidadoras`, `consentimientos`, `alertas_seguridad` y `fichajes`. Quedan en el servidor y **no** viajan a los celulares.

Mientras esté apagado, las rutas responden 404 y la app de las directoras no muestra nada de cuentas.

## Cómo entra una cuidadora

1. La directora toca **Crear cuenta** en la ficha de la cuidadora (o en Menú → Cuentas de cuidadoras). Sale un código como `K7PM-3QXA`: sirve una vez, vence en 24 horas y uno nuevo anula el anterior.
2. En su app, la cuidadora escribe el código y elige un PIN de 6 números: `POST /api/cuidadora/v1/vincular { codigo, pin, dispositivo: { id, modelo } }`. Recibe **su llave**, que no vence: entra una sola vez.
3. El celular queda registrado a su nombre. Si reinstala, la app pregunta `POST /dispositivo` y, si está registrado, pide solo el PIN (`POST /reingresar`). Con otra cuenta en ese celular el servidor responde 409.
4. Acepta el aviso de privacidad (`POST /consentimiento`) y ve **solo lo suyo**: `GET /guardias` y `GET /pagos`.

En la base se guarda solo el hash del código, la llave, el PIN (scrypt) y el identificador del celular. Con 5 PIN equivocados hace falta un código nuevo. Si cambia de celular, un código nuevo registra el nuevo. "Liberar celular" lo deja libre para otra cuidadora.

El identificador del celular lo manda la app y se puede falsificar: por eso nunca alcanza solo, siempre va con el código, el PIN o la llave.

## Protocolo ante un ataque

Con la llave de una cuidadora, esto **bloquea la cuenta en el acto**:

| Qué detecta el servidor | tipo |
|---|---|
| Usan su sesión desde otro celular | `llave-copiada` |
| Piden datos de la API de las directoras | `zona-prohibida` |
| Mandan una inyección SQL | `inyeccion-sql` |
| Prueban 5 direcciones que no existen en 10 minutos | `rutas-inventadas` |
| La app avisa que fue modificada (`POST /alerta`) | `app-modificada` |

Al bloquear: se corta la sesión, sale un mail (si falla se reintenta) y la app de las directoras muestra la advertencia a pantalla completa en la próxima sincronización (al abrirla, o cada 5 minutos si está abierta). Una directora puede desbloquearla; la cuidadora vuelve a entrar con su PIN.

Quedan solo anotados, sin bloquear: querer usar otra cuenta en un celular registrado, agotar los PIN, celular con root, y los ataques sin llave (no se sabe quién fue; así nadie puede hacer bloquear a otra).

**Límite:** el servidor detecta lo que le llega. Si alguien abre la APK en su computadora y no la conecta, no se entera nadie. Por eso la APK de cuidadoras no tiene que llevar ninguna clave: ni `CLAVE_APP` ni datos de la base.

Las rutas de la cuidadora llevan `/v1`: si más adelante cambia algo, se hace un `/v2` sin romper las apps ya instaladas.

## Qué ve y qué no ve la cuidadora

| Ve | No ve (queda solo en la app de directoras) |
|---|---|
| Sus guardias: día, horario, tipo, estado, horas, horas x2, su valor hora | Guardias de otras cuidadoras |
| Del paciente: nombre, dirección, localidad, a quién llamar en una emergencia | Diagnóstico, condición o tratamiento, obra social, n° de afiliado |
| Sus pagos: fecha, monto, horas, medio, concepto, período | Familiares, lo que paga la familia, el % de la agencia |
| Su nombre, teléfono y forma de pago | CV, antecedentes y recomendaciones |

Si más adelante la cuidadora necesita la planilla de medicación o signos vitales, se agrega como ruta aparte y con su propio aviso (es información de salud del paciente).

## Leyes que se tuvieron en cuenta

**Ley 25.326 de Protección de Datos Personales** (nacional, vale en CABA y en Provincia):

- Consentimiento libre, expreso e informado (art. 5 y 6): el aviso dice quién es responsable, qué datos se usan, para qué y cómo ejercer los derechos. Queda registrado con versión y fecha. Si se cambia el texto, se sube la versión y se pide de nuevo.
- Datos sensibles (art. 2 y 7): los de salud del paciente no salen hacia la app de cuidadoras.
- Mínimo necesario y finalidad (art. 4): cada cuidadora ve solo lo que necesita para trabajar.
- Seguridad y confidencialidad (art. 9 y 10): llaves guardadas como hash, acceso que se puede cortar, HTTPS (Render) y clave interna para la app de directoras.
- Derechos de acceso, corrección y borrado (art. 14 a 16): el pedido de acceso se responde en 10 días corridos y el de corrección o borrado en 5 días hábiles. El aviso lo explica.
- **Pendiente de la agencia:** inscribir la base en el Registro Nacional de Bases de Datos de la AAIP (trámite gratuito por TAD) y poner en el aviso el nombre y contacto reales de la agencia.

**Ley 26.529 de Derechos del Paciente**: la información de salud es confidencial. Por eso el diagnóstico y el tratamiento no se mandan, y el aviso le recuerda a la cuidadora que lo que ve del paciente no se comparte.

**Ley 26.844 (Casas Particulares)**: incluye la "asistencia y cuidado no terapéutico de personas". La app solo registra horas y pagos. Que esos datos coincidan con los recibos y con la forma real de contratación (relación de dependencia, monotributo, etc.) lo resuelven la agencia y su contador/a. La app no lo decide.

**Ubicación (GPS)**: la AAIP recomienda que las apps de geolocalización de trabajadores tengan una finalidad clara, se usen solo en horario de trabajo y avisen al trabajador. La justicia laboral también protege la privacidad del celular del trabajador. La ubicación se toma **solo al tocar «Llegué» o «Me voy»**, con un permiso del celular aparte que se puede negar. Nunca seguimiento continuo. El punto se borra solo a los 90 días (`backend/services/fichajes.js`) y el aviso de privacidad lo explica.

**Nueva ley de datos personales**: hay un proyecto en el Congreso para reemplazar la 25.326 (1751-D-2026), pero todavía no es ley. Lo armado ya va en la línea de lo que pide (mínimo necesario, consentimiento registrado, derecho a retirarlo). Si se aprueba, hay que revisar el aviso.

## Lo que tiene que hacer la app de cuidadoras (fase 3)

- Expo, celestes y azules, APK privada. **Nunca** incluir `CLAVE_APP`.
- `dispositivo.id` = `Application.getAndroidId()` (`expo-application`): no cambia al reinstalar, sí al resetear de fábrica o si la APK se firma con otra clave. Mandarlo en cada pedido como `X-Dispositivo`.
- Guardar la llave con `expo-secure-store` (borrar el caché no la borra).
- Ofuscar la APK (R8 y Hermes) y avisar con `POST /alerta` si la firma no es la nuestra.
- Con `403` y `detalle.bloqueada`, mostrar "Tu acceso está en pausa. Comunicate con la agencia."
- Fichaje con ubicación al entrar y salir: `POST /api/cuidadora/v1/fichajes` (hecho). Las directoras lo ven en Llegadas y en cada guardia.
- **Capturas de pantalla bloqueadas en la app de cuidadoras** (pedido de las clientas, 2026-12): con `expo-screen-capture` (`preventScreenCaptureAsync()` al abrir la app). En Android la captura y la grabación salen en negro y en "apps recientes" se ve en blanco. Es nativo: va desde la primera APK de la app de cuidadoras. La app de directoras NO lo lleva.
- Revisión legal del aviso (ahora también nombra el identificador del celular y las alertas) y definición final de la seguridad con la clienta.
