-- Copia para Clever Cloud (generada con npm run db:archivos-clever). Importar en orden numérico.
-- Badante Admin - Datos de prueba (OPCIONAL, solo para probar en la compu).
-- Todos los datos son inventados (nombres de los diseños de Figma, teléfonos y cuentas falsos).
-- La app no usa cuentas (es compartida): el servidor solo pide la clave interna CLAVE_APP.

-- La versión 1..n hace que la app baje estos datos en la primera sincronización.
INSERT IGNORE INTO cuidadores (id, nombre_completo, edad, altura, telefono, alias_pago, titular_cuenta, cuenta_banco, experiencia, localidad, genero, descripcion, actualizado_en, version) VALUES
  ('0b6c2b1e-1a11-4c11-8a11-000000000001', 'Elena Suares Mendez', 35, 1.60, '+54 11 2345-5578', 'elena.suares', 'Elena Suares Mendez', '0000000-0 000-0 Banco Ejemplo', '+ 5 años', 'Jose C Paz', 'Femenino', 'Paciente, muy prolija con la medicación.', 1, 1),
  ('0b6c2b1e-1a11-4c11-8a11-000000000002', 'Ana Gonzales', 41, 1.65, '+54 11 3333-1111', 'ana.gonzales', 'Ana Gonzales', NULL, '+ 10 años', 'Jose C Paz', 'Femenino', NULL, 1, 2),
  ('0b6c2b1e-1a11-4c11-8a11-000000000003', 'Juan Perez Alvarez', 38, 1.78, '+54 11 4444-2222', 'juan.perez', 'Juan Perez Alvarez', NULL, '+ 3 años', 'San Miguel', 'Masculino', NULL, 1, 3),
  ('0b6c2b1e-1a11-4c11-8a11-000000000004', 'Martin Gomez', 30, 1.75, '+54 11 5555-3333', 'martin.gomez', 'Martin Gomez', NULL, '+ 1 año', 'Olivos', 'Masculino', NULL, 1, 4);

INSERT IGNORE INTO pacientes (id, nombre_completo, edad, altura, localidad, genero, condicion_tratamiento, descripcion, id_cuidador, actualizado_en, version) VALUES
  ('1c7d3c2f-2b22-4d22-9b22-000000000001', 'Aquiles Guemez Santos', 78, 1.60, 'Olivos', 'Masculino', 'Hipertensión. Medicación 8 y 20 hs.', 'Le gusta la radio y caminar por la mañana.', '0b6c2b1e-1a11-4c11-8a11-000000000001', 1, 5),
  ('1c7d3c2f-2b22-4d22-9b22-000000000002', 'Smeralda Escudero', 84, 1.55, 'Jose C Paz', 'Femenino', NULL, NULL, '0b6c2b1e-1a11-4c11-8a11-000000000002', 1, 6);

INSERT IGNORE INTO familiares (id, id_paciente, nombre_completo, rol_familiar, localidad, telefono, principal, actualizado_en, version) VALUES
  ('2d8e4d3a-3c33-4e33-ac33-000000000001', '1c7d3c2f-2b22-4d22-9b22-000000000001', 'Maria Almahara Santos', 'Hija', 'Olivos', '+54 11 6666-4444', 1, 1, 7),
  ('2d8e4d3a-3c33-4e33-ac33-000000000002', '1c7d3c2f-2b22-4d22-9b22-000000000002', 'Pedro Escudero', 'Hijo', 'Jose C Paz', '+54 11 7777-5555', 1, 1, 8);

INSERT IGNORE INTO guardias (id, id_cuidador, id_paciente, ingreso, salida, tipo_guardia, estado, localidad, valor_hora, actualizado_en, version) VALUES
  ('3e9f5e4b-4d44-4f44-bd44-000000000001', '0b6c2b1e-1a11-4c11-8a11-000000000002', '1c7d3c2f-2b22-4d22-9b22-000000000001', '2026-10-19 09:00', '2026-10-19 19:00', 'por horas', 'finalizada', 'Olivos', 4166.666667, 1, 9),
  ('3e9f5e4b-4d44-4f44-bd44-000000000002', '0b6c2b1e-1a11-4c11-8a11-000000000002', '1c7d3c2f-2b22-4d22-9b22-000000000001', '2026-10-19 19:00', '2026-10-20 07:00', '12 horas', 'finalizada', 'Olivos', 4166.666667, 1, 10),
  ('3e9f5e4b-4d44-4f44-bd44-000000000003', '0b6c2b1e-1a11-4c11-8a11-000000000001', '1c7d3c2f-2b22-4d22-9b22-000000000001', '2026-10-20 07:00', '2026-10-20 19:30', '12 horas', 'finalizada', 'Olivos', 4166.666667, 1, 11),
  ('3e9f5e4b-4d44-4f44-bd44-000000000004', '0b6c2b1e-1a11-4c11-8a11-000000000003', '1c7d3c2f-2b22-4d22-9b22-000000000002', '2026-10-20 19:30', '2026-10-21 07:00', '12 horas', 'inconclusa', 'Jose C Paz', 4166.666667, 1, 12);

-- Los pagos de una planilla real se cargan con: npm run importar-planilla

UPDATE contador_sync SET valor = GREATEST(valor, 14) WHERE id = 1;
