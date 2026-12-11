---
title: "Badante Admin"
subtitle: "Manual de usuario"
author: "Luciano Trevissan"
date: "7 de diciembre de 2026"
---

# 1. Para qué sirve

Badante Admin reemplaza la planilla de guardias y pagos. Desde el celular se cargan cuidadores, pacientes y familias, se anotan las guardias, la app calcula las horas y lo que se debe, avisa cuando hay que pagar y arma el informe de la quincena en PDF.

**Funciona sin internet.** Todo se guarda primero en el celular. Cuando hay conexión, la app comparte los cambios con las demás directoras sola, en segundo plano. No hace falta esperar a que el servidor "se despierte".

El **punto de color** arriba a la derecha indica cómo está eso:

| Color | Significa |
|---|---|
| Verde | Todo sincronizado. |
| Amarillo | Enviando o recibiendo cambios (puede tardar hasta un minuto si el servidor estaba dormido). |
| Naranja | Sin conexión: se sigue trabajando normal y se envía después. |
| Gris claro | Usando la app sin cuenta: los datos quedan solo en este celular. |
| Rojo | Hay un problema (por ejemplo, hay que volver a ingresar). Abrí el menú para ver el detalle. |

# 2. Ingresar

![Ingreso](../capturas/01-ingreso.png){width=25%}

1. Escribí tu **correo** y **contraseña** y tocá **Ingresar**.
2. La primera vez se descargan todos los datos. Después la sesión queda guardada: no hace falta volver a ingresar aunque no haya internet.
3. **Usar sin cuenta por ahora** deja probar la app solo en ese celular. Más adelante se puede ingresar desde el menú y lo cargado se sube.

Las cuentas las crea el administrador (ver *LEEME de instalación*).

# 3. Inicio y menú

![Inicio](../capturas/02-inicio.png){width=25%} ![Menú](../capturas/03-menu.png){width=25%}

- El cartel amarillo **Pagos a realizar** muestra cuánto se debe y a cuántos cuidadores. Tocándolo se va directo a pagar.
- Los botones llevan a **Cuidadores**, **Pacientes**, **Pagos**, **Familias** e **Informes**.
- Abajo se ve cuántas guardias hay en curso y el estado de la sincronización.
- El menú (≡) tiene todas las secciones (incluida **Configuración**) y, abajo, **Sincronizar ahora** con el estado de la sincronización.

# 4. Cuidadores

![Lista](../capturas/04-cuidadores.png){width=25%} ![Agregar](../capturas/05-cuidador-agregar.png){width=25%} ![Filtrar](../capturas/06-cuidador-filtro.png){width=25%}

- La lista muestra cada cuidador con su **estado**: *Activa* (está de guardia ahora), *Disponible*, *Finalizada* o *Inconclusa*.
- **Agregar**: completá nombre, edad, altura, teléfono, alias de pago, titular y n° de cuenta, experiencia, localidad, género y descripción, y subí el CV (ver más abajo). Si cobra distinto, poné su **valor hora propio**; si lo dejás vacío usa el general.
- **Filtrar**: por localidad, género, edad, altura, experiencia o estado. **Buscar** por nombre en la barra de arriba.

![Filtrado](../capturas/07-cuidador-filtrado.png){width=25%} ![Perfil](../capturas/08-cuidador-perfil.png){width=25%} ![Guardia rápida](../capturas/09-cuidador-guardia-rapida.png){width=25%}

En el **perfil** del cuidador se ven sus datos, las guardias y lo que se le debe. Con **+ Nueva guardia** se carga una guardia rápida sin salir de la pantalla. **Editar** cambia los datos y **Eliminar** lo borra (si tiene guardias, queda dado de baja para no perder el historial).

## CV y foto de perfil

![Agregar CV](../capturas/31-cv-agregar.png){width=25%} ![CV en el perfil](../capturas/32-cv-perfil.png){width=25%}

- Al **agregar** o **editar** un cuidador, tocá **AGREGAR CV (PDF o Word)** y elegí el archivo del celular (PDF, Word .doc o .docx; hasta 8 MB).
- Si el CV trae **foto**, la app la toma sola y la usa como **foto de perfil**. Se ve en el perfil y en la lista de cuidadores. Si no trae, quedan las iniciales.
- En el perfil, el recuadro **CV** muestra el nombre del archivo y su tamaño:
  - **Ver / descargar**: abre el menú del celular para verlo con el visor de PDF o Word, guardarlo en Descargas o mandarlo por WhatsApp. El archivo es **exactamente el mismo** que se subió.
  - **Cambiar**: sube otro CV y reemplaza al anterior (la foto se actualiza si el nuevo trae).
  - **Quitar**: borra el CV.
- **Cambiar foto** permite elegir una foto JPG o PNG a mano.
- El CV se guarda en el celular y se comparte con las demás directoras al sincronizar, como el resto de los datos. No hace falta Drive ni otro servicio.

# 5. Pacientes y familias

![Pacientes](../capturas/10-pacientes.png){width=25%} ![Llamar](../capturas/11-llamada.png){width=25%} ![Agregar paciente](../capturas/12-paciente-agregar.png){width=25%}

- Cada paciente muestra con quién está de guardia. **LLAMAR A FAMILIA** abre los familiares con el principal primero; tocando el número se abre el teléfono.
- Al **agregar** un paciente se cargan sus datos, la condición y tratamiento, el cuidador de referencia y, en la misma pantalla, sus familiares (**Agregar otro Familiar**, **Agregar otro num**).

![Perfil paciente](../capturas/13-paciente-perfil.png){width=25%} ![Familias](../capturas/14-familias.png){width=25%} ![Familiar](../capturas/16-familia.png){width=25%}

**Familias** lista todos los familiares agrupados por paciente. Desde ahí también se agregan, se editan o se marcan como **principal**.

# 6. Guardias

![Guardias](../capturas/17-pagos-guardias.png){width=25%} ![Guardia](../capturas/18-guardia.png){width=25%} ![Guardia 2](../capturas/19-guardia-2.png){width=25%}

En **Pagos → Guardias** está la lista de guardias del mes (se cambia de mes arriba). Para cargar una:

1. Tocá **+ Nueva guardia**.
2. Elegí **Cuidador/a** y **Paciente** (la localidad se completa sola con la del paciente).
3. Elegí **Desde (ingreso)** y **Hasta (salida)**: mes y año, día, hora y minutos. Si todavía no terminó, dejá la salida para después.
4. Elegí la **Forma de guardia** (12 horas, 24 horas, por horas, reemplazo).
5. La app muestra **las horas y el total** con el valor hora. Tocá **Agregar**.

El estado se pone solo según la hora: *Disponible* antes de empezar, *Activa* durante y *Finalizada* al terminar. Si la guardia se cortó, elegí *Inconclusa*: no se cuenta para pagar.

![Notas](../capturas/20-notas.png){width=25%}

Con **Notas** se agrega un comentario a cualquier guardia.

# 7. Pagar

![A pagar](../capturas/21-a-pagar.png){width=25%} ![Pago](../capturas/22-pago.png){width=25%} ![Pago 2](../capturas/23-pago-2.png){width=25%}

1. En **Pagos → A pagar** está lo que se debe a cada cuidador (guardias terminadas sin pagar) y el total.
2. Tocá **Pagar**. Vienen marcadas todas sus guardias pendientes; desmarcá las que no entren en este pago.
3. **Horas** y **$ Monto** se calculan solos. **Titular de la cuenta** y **N° de cuenta y banco** salen del perfil del cuidador; **Medio**, **Concepto** y **Cuenta** de la configuración. Todo se puede corregir.
4. Revisá la **fecha** y tocá **Guardar**.

![Pagos hechos](../capturas/24-pagos-hechos.png){width=25%}

En **Pagos hechos** quedan todos los pagos con las mismas columnas que la tabla PAGOS de la planilla. **+ Registrar otro pago** sirve para pagos que no son de guardias (viáticos, gastos).

**Avisos:** la app avisa a las 9 de la mañana de cada cierre de quincena y, una vez por día, si hay pagos pendientes. Para eso hay que tocar **Permitir avisos** la primera vez (en Configuración).

# 8. Informes

![Informes](../capturas/25-informes.png){width=25%} ![Agregar](../capturas/26-informes-agregar.png){width=25%}

Arriba se elige el mes (o *Todos*). Hay un informe por quincena: **del 1 al 16** y **del 17 a fin de mes**. Cada tarjeta muestra guardias, horas, total y cuánto falta pagar.

- **Notas**: comentarios de esa quincena (salen en el PDF).
- **Agregar**: carga una guardia, un pago o una nota en esa quincena.
- **Más info**: abre el informe completo.

![Informe](../capturas/27-informe.png){width=25%} ![Informe 2](../capturas/28-informe-2.png){width=25%}

El informe muestra el resumen por cuidador y el detalle de cada guardia: fecha, ingreso, salida, cuidador, paciente, forma de guardia, localidad, horas, valor de la hora y total; además la tabla **PAGOS**. **Generar PDF y compartir** arma el PDF y abre el menú para mandarlo por WhatsApp, correo o guardarlo. Si en la lista de informes elegís un mes, aparece **PDF de todo el mes**, que junta las dos quincenas.

# 9. Configuración

![Configuración](../capturas/29-configuracion.png){width=25%} ![Configuración 2](../capturas/30-configuracion-2.png){width=25%}

- **Valor de la hora**: se puede escribir como cuenta, por ejemplo `100000/24` (12 h = $50.000). Cambiarlo no modifica las guardias ya cargadas.
- **Día de corte de la quincena** (16 por defecto), **Medio**, **Concepto** y **Cuenta de la agencia** que se usan al pagar.
- **Servidor**: dirección del backend (la deja lista el administrador).
- **Sincronizar ahora**, **Permitir avisos**, **Cerrar sesión** y **Borrar datos del celular** (solo borra la copia del teléfono; los datos siguen en el servidor).

# 10. Preguntas frecuentes

**¿Qué pasa si cargo algo sin internet?** Se guarda en el celular y se envía solo cuando vuelve la conexión. El punto se pone naranja mientras tanto.

**El punto está amarillo hace rato.** El servidor gratuito se duerme si nadie lo usa; tarda hasta un minuto en despertar. Se puede seguir trabajando.

**Dos directoras cambiaron lo mismo.** Queda el último cambio que se hizo.

**Me equivoqué en una guardia ya pagada.** Abrila desde **Guardias**, corregila y revisá el pago desde **Pagos hechos**.

**Otra directora subió un CV y no lo puedo abrir.** El celular lo baja solo al sincronizar; si justo no hay internet, abrilo cuando vuelva la conexión.

**Cambié de celular.** Instalá la app, ingresá con tu cuenta y se descargan todos los datos.
