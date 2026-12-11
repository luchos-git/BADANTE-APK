---
title: "Badante Admin"
subtitle: "Relevamiento funcional y casos de uso"
author: "Luciano Trevissan"
date: "7 de diciembre de 2026"
---

# 1. Introducción

Badante Admin es una aplicación para celular pensada para las directoras de una agencia de cuidadores domiciliarios (badantes). Reemplaza la planilla de Excel ("ELSA plantilla actual") donde hoy se anotan los ingresos y salidas de cada guardia, las horas trabajadas y la tabla de PAGOS.

El objetivo es que las directoras puedan, desde el celular y sin complicaciones:

- tener a mano los datos de cuidadores, pacientes y familias;
- cargar cada guardia (quién, a quién, dónde, desde cuándo y hasta cuándo);
- saber en todo momento cuánto se le debe a cada cuidador y recibir un aviso cuando hay pagos pendientes;
- registrar cada pago con los mismos datos que la tabla PAGOS;
- generar el informe de la quincena o del mes en PDF para compartirlo.

# 2. Situación actual (relevamiento)

| Aspecto | Cómo se hace hoy | Problema |
|---|---|---|
| Registro de guardias | Planilla de Excel por paciente, con bloques INGRESO / CUIDADORA / SALIDA / HORAS | Hay que estar en la computadora; las fórmulas se rompen al copiar filas |
| Cálculo del pago | Fórmula `horas × 100000/24` | Se redondea a mano y aparecen diferencias de centavos |
| Pagos | Tabla PAGOS: TITULAR CUENTA, n° cuenta y banco, FECHA, $, horas, MEDIO, Concepto, CUENTA | No queda claro qué guardias cubre cada pago |
| Avisos | Memoria de las directoras | Se pasan fechas de cierre de quincena |
| CV de los cuidadores | Archivos sueltos en el celular o en Drive | Hay que buscarlos aparte y no se ven desde la ficha |
| Contactos | Agenda del teléfono | Los familiares de cada paciente no están vinculados |
| Informes | Copiar y pegar de la planilla | Lleva tiempo y no hay un formato fijo |

# 3. Requerimientos

## 3.1 Requerimientos funcionales

| Código | Requerimiento |
|---|---|
| RF01 | Ingresar con correo y contraseña de directora, o usar la app sin cuenta (solo en el celular). |
| RF02 | Alta, consulta, modificación y baja de cuidadores (nombre, edad, altura, teléfono, alias, titular y n° de cuenta, experiencia, localidad, género, descripción, valor hora propio). |
| RF03 | Buscar y filtrar cuidadores por nombre, localidad, género, experiencia y estado (Activa, Disponible, Finalizada, Inconclusa). |
| RF04 | Alta, consulta, modificación y baja de pacientes con su cuidador de referencia, condición/tratamiento y dirección. |
| RF05 | Cargar familiares de cada paciente, marcar el principal y llamarlos con un toque. |
| RF06 | Cargar guardias: cuidador, paciente, ingreso, salida, tipo de guardia, localidad, valor hora y notas. Las horas y el total se calculan solos. |
| RF07 | Calcular el estado de cada guardia por la hora: Disponible (todavía no empezó), Activa (en curso), Finalizada (terminó); Inconclusa se marca a mano. |
| RF08 | Listar lo que se debe a cada cuidador (guardias finalizadas sin pagar). |
| RF09 | Registrar un pago eligiendo las guardias que salda; horas y monto se suman solos y los datos de la cuenta se completan desde el perfil. |
| RF10 | Avisar a las directoras de los pagos pendientes y del cierre de cada quincena. |
| RF11 | Generar el informe por quincena (1 a 16 y 17 a fin de mes) o por mes, con: fecha y horario, lugar, cuidador, paciente, tipo de guardia, localidad, valor hora, horas, total y la tabla PAGOS. |
| RF12 | Exportar el informe a PDF y compartirlo (WhatsApp, correo, Drive). |
| RF13 | Agregar notas a cada informe. |
| RF14 | Configurar el valor hora general (acepta `100000/24`), el día de corte, el medio, el concepto y la cuenta de la agencia. |
| RF15 | Importar la planilla de Excel existente sin duplicar datos si se importa dos veces. |
| RF16 | Subir el CV de cada cuidador (PDF o Word) con un toque. El archivo se guarda en la propia base (sin servicios aparte) y al descargarlo se ve exactamente igual al original. |
| RF17 | Si el CV trae una foto, usarla automáticamente como foto de perfil del cuidador (se puede cambiar a mano). |

## 3.2 Requerimientos no funcionales

| Código | Requerimiento |
|---|---|
| RNF01 | **Funcionar sin conexión**: todo se guarda primero en el celular (SQLite). No se espera nunca al servidor para seguir trabajando. |
| RNF02 | **Información vigente**: los datos se sincronizan con la base MySQL de Clever Cloud a través del backend publicado en Render, en segundo plano. |
| RNF03 | Tolerar que Render esté "dormido": la sincronización espera hasta 75 segundos y reintenta sola, sin bloquear la app. |
| RNF04 | Varias directoras con varios celulares: si dos cambian lo mismo, queda el cambio más reciente. |
| RNF05 | Flujo corto e intuitivo: cada tarea frecuente se hace en una o dos pantallas, con los datos ya completados. |
| RNF06 | Diseño fiel a los mockups: encabezado verde oscuro, tarjetas verde claro y colores por estado. |
| RNF07 | Seguridad: contraseñas con bcrypt, sesión con JWT, límite de intentos de ingreso, credenciales solo en variables de entorno. |
| RNF08 | Precisión en el dinero: el valor hora se guarda con 6 decimales y el total se redondea una sola vez. |

# 4. Actores

| Actor | Descripción |
|---|---|
| Directora | Usa la app: carga datos, registra pagos y genera informes. |
| Sistema de sincronización | Proceso automático que envía y recibe cambios con el servidor. |
| Sistema de avisos | Notificaciones del celular para los pagos pendientes y los cierres de quincena. |
| Administrador técnico | Instala la base, publica el backend y crea las cuentas de directora. |

# 5. Diagrama de casos de uso

```text
                    +-------------------------------------------------+
                    |                 Badante Admin                   |
                    |                                                 |
                    |  (CU01 Ingresar)                                |
  Directora ------->|  (CU02 Gestionar cuidadores) <-- extiende:     |
                    |                     subir CV y sacar la foto    |
                    |  (CU03 Gestionar pacientes y familias)          |
                    |  (CU04 Llamar a un familiar)                    |
                    |  (CU05 Cargar guardia) <-- incluye: calcular    |
                    |                            horas y total        |
                    |  (CU06 Registrar pago) <-- incluye: elegir      |
                    |                            guardias a saldar    |
                    |  (CU07 Generar informe) <-- extiende: PDF       |
                    |  (CU08 Configurar valores)                      |
  Sistema de ------>|  (CU09 Sincronizar datos)                       |
  sincronización    |                                                 |
  Sistema de ------>|  (CU10 Avisar pagos pendientes)                 |
  avisos            |                                                 |
  Administrador --->|  (CU11 Importar planilla / crear directora)     |
                    +-------------------------------------------------+
```

# 6. Casos de uso

## CU01 – Ingresar

| | |
|---|---|
| **Actor** | Directora |
| **Precondición** | La directora tiene una cuenta creada, o decide usar la app sin cuenta. |
| **Flujo principal** | 1. Abre la app. 2. Escribe correo y contraseña. 3. Toca **Ingresar**. 4. La app valida contra el servidor, guarda la sesión y descarga los datos. 5. Muestra la pantalla de Inicio. |
| **Flujos alternativos** | 3a. Toca **Usar sin cuenta**: la app funciona solo con el celular. 4a. El servidor tarda (Render dormido): la app muestra "Despertando el servidor…" y espera. 4b. Datos incorrectos: muestra el error y no avanza. |
| **Postcondición** | La sesión queda guardada 90 días; no hace falta volver a ingresar aunque no haya internet. |

## CU02 – Gestionar cuidadores

| | |
|---|---|
| **Actor** | Directora |
| **Flujo principal** | 1. Entra a **Cuidadores**. 2. Ve la lista con su estado (Activa, Disponible, Finalizada, Inconclusa). 3. Busca o filtra. 4. Toca **Agregar** o un cuidador existente. 5. Completa o corrige los datos. 6. Guarda. |
| **Flujos alternativos** | 5a. Toca **AGREGAR CV (PDF o Word)** y elige el archivo: la app lo guarda y, si trae foto, la usa como foto de perfil. 6a. Falta el nombre: no deja guardar. 6b. Elimina un cuidador con guardias: queda dado de baja (no se borra, para no perder el historial). |
| **Postcondición** | El cambio queda en el celular y en la cola para sincronizar. |

## CU02b – Ver o cambiar el CV

| | |
|---|---|
| **Actor** | Directora |
| **Flujo principal** | 1. Abre el perfil del cuidador. 2. En **CV** toca **Ver / descargar**. 3. La app abre el menú del celular para verlo con el visor de PDF o Word, guardarlo o mandarlo por WhatsApp. |
| **Flujos alternativos** | 2a. **Cambiar**: elige otro archivo; el anterior queda reemplazado y la foto se actualiza si el nuevo CV trae. 2b. **Quitar**: borra el CV. 2c. **Cambiar foto**: elige una imagen JPG o PNG a mano. 3a. El CV lo subió otra directora y el celular no tiene internet: avisa que se baja cuando haya conexión. |
| **Regla** | Hasta 8 MB por archivo. El archivo descargado es idéntico al subido. |

## CU03 – Gestionar pacientes y familias

| | |
|---|---|
| **Actor** | Directora |
| **Flujo principal** | 1. Entra a **Pacientes**. 2. Agrega o abre un paciente. 3. Completa datos, condición/tratamiento y cuidador de referencia. 4. Agrega familiares en la misma pantalla y marca el principal. 5. Guarda. |
| **Flujo alternativo** | 1a. Entra por **Familias** para ver todos los familiares agrupados por paciente. |

## CU04 – Llamar a un familiar

| | |
|---|---|
| **Actor** | Directora |
| **Flujo principal** | 1. Desde la lista de pacientes toca el ícono de teléfono. 2. La app muestra los familiares con el principal primero. 3. Toca uno y se abre el marcador del teléfono. |

## CU05 – Cargar guardia

| | |
|---|---|
| **Actor** | Directora |
| **Precondición** | Existe el cuidador. |
| **Flujo principal** | 1. Entra a **Pagos → Guardias** y toca **Agregar** (o **Guardia rápida** desde el perfil del cuidador). 2. Elige cuidador y paciente; la localidad se completa desde el paciente. 3. Elige ingreso y salida. 4. La app calcula horas y total con el valor hora del cuidador o el general. 5. Guarda. |
| **Flujos alternativos** | 3a. Todavía no se sabe la salida: queda Activa y se completa después. 3b. La salida es anterior al ingreso: no deja guardar. 5a. Marca **Inconclusa** si la guardia se cortó. |
| **Postcondición** | La guardia aparece en "A pagar" cuando termina. |

## CU06 – Registrar pago

| | |
|---|---|
| **Actor** | Directora |
| **Precondición** | Hay guardias finalizadas sin pagar. |
| **Flujo principal** | 1. Entra a **Pagos → A pagar**; ve el total adeudado a cada cuidador. 2. Toca **Pagar**. 3. Las guardias pendientes vienen marcadas; puede desmarcar alguna. 4. Horas y monto se suman solos; titular y n° de cuenta salen del perfil; medio, concepto y cuenta de la configuración. 5. Ajusta la fecha si hace falta y guarda. |
| **Postcondición** | Las guardias quedan saldadas con ese pago y el pago aparece en **Pagos hechos** y en la tabla PAGOS del informe. |

## CU07 – Generar informe

| | |
|---|---|
| **Actor** | Directora |
| **Flujo principal** | 1. Entra a **Informes**. 2. Elige la quincena o el mes. 3. Ve totales, resumen por cuidador, detalle de guardias y la tabla PAGOS. 4. Agrega notas si quiere. 5. Toca **Compartir PDF**. |
| **Postcondición** | Se genera el PDF y se abre el menú para compartirlo. |

## CU08 – Configurar valores

| | |
|---|---|
| **Actor** | Directora |
| **Flujo principal** | 1. Entra a **Configuración**. 2. Cambia valor hora (acepta `100000/24`), día de corte, medio, concepto, cuenta de la agencia o dirección del servidor. 3. Guarda. |
| **Regla** | Cambiar el valor hora no modifica las guardias ya cargadas (cada una guarda el valor de su momento). |

## CU09 – Sincronizar datos

| | |
|---|---|
| **Actor** | Sistema de sincronización (o la directora con el botón **Sincronizar ahora**) |
| **Disparadores** | Al abrir la app, al volver internet, 3 segundos después de cada cambio, cada 5 minutos y a mano. |
| **Flujo principal** | 1. Toma los cambios pendientes del celular. 2. Los envía a `/api/sync` junto con la última versión recibida. 3. El servidor guarda cada cambio si es más nuevo que el que tiene y devuelve los cambios de otros celulares. 4. El celular los aplica y marca los enviados. |
| **Flujos alternativos** | 2a. Sin internet: queda "Sin conexión" y se reintenta más tarde. 3a. Una fila depende de otra que aún no llegó: se rechaza con "reintentar" y se envía de nuevo. 3b. Sesión vencida: pide volver a ingresar sin perder lo pendiente. |

## CU10 – Avisar pagos pendientes

| | |
|---|---|
| **Actor** | Sistema de avisos |
| **Flujo principal** | 1. La app programa un aviso a las 9 de la mañana de cada cierre de quincena. 2. Al abrir la app, si hay pagos pendientes, avisa una vez por día con el total adeudado. 3. Al tocar el aviso se abre **A pagar**. |

## CU11 – Importar planilla y crear directora

| | |
|---|---|
| **Actor** | Administrador técnico |
| **Flujo principal** | 1. Ejecuta `npm run crear-directora`. 2. Ejecuta `npm run importar-planilla` con el archivo de Excel y el paciente. 3. El script crea los cuidadores que falten, las guardias y los pagos. |
| **Regla** | Se puede repetir sin duplicar: cada fila importada tiene un identificador fijo. |

# 7. Reglas de negocio

| Código | Regla |
|---|---|
| RN01 | Valor hora general = 100.000 / 24 = $4.166,666667. Una guardia de 12 horas = $50.000; de 24 horas = $100.000. |
| RN02 | Un cuidador puede tener un valor hora propio que reemplaza al general. |
| RN03 | Total de una guardia = horas × valor hora. Los totales del informe se suman sin redondear y se redondean al final. |
| RN04 | Quincenas: del 1 al 16 y del 17 a fin de mes (el día de corte se puede cambiar). |
| RN05 | Una guardia está pendiente de pago si terminó, no es Inconclusa y no tiene pago asociado. |
| RN06 | Un cuidador o paciente con historial no se borra: se da de baja. |
| RN07 | Ante dos cambios sobre el mismo dato, queda el más reciente. |
| RN08 | Cada cuidador tiene un solo CV y una sola foto vigentes; un CV nuevo reemplaza al anterior. |

# 8. Pantallas (según los mockups)

Inicio, Cuidadores, Perfil de cuidador, Pacientes, Llamada, Perfil de paciente, Familias, Pagos (Guardias / A pagar / Pagos hechos), Guardia, Pago, Informes, Informe y Configuración. Las capturas de cada una están en el *Manual de usuario*.
